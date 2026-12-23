import { KnowledgeLexicalIndex, knowledgeTerms, type VaultFiles } from "@huhu/vault";
import { policyLinkTargets } from "./document-policy.js";
import { documentFields } from "./documents.js";
import { hashKnowledgeBytes } from "./normalize-source.js";
import type { SearchDocument } from "./search.js";

// Keep only derived labels and offsets. The caller supplies newly read, hash-checked
// bytes even on a hit. In particular this must never act as a revision archive.
type Labels = Pick<ReturnType<typeof documentFields>, "title" | "aliases" | "tags" | "links"> & {
  offset: number;
  targets: string[];
};
type Parsed = { hash: string; labels?: Labels; header?: { stamp: string; offset: number } };

export class LexicalFields {
  readonly entries = new Map<string, Parsed>();
  expires = Infinity;
  unavailable = false;

  boundary(
    row: {
      validFrom: string | null;
      validTo: string | null;
      recordedAt?: string;
      supersededAt?: string | null | undefined;
    },
    now: string,
  ) {
    for (const time of [row.validFrom, row.validTo, row.recordedAt, row.supersededAt]) {
      if (time && Date.parse(time) > Date.parse(now)) this.expires = Math.min(this.expires, Date.parse(time));
    }
  }

  constructor(private readonly previous?: ReadonlyMap<string, Parsed>) {}

  private page(id: string, hash: string) {
    const old = this.entries.get(id) ?? this.previous?.get(id);
    const entry: Parsed = old?.hash === hash ? { ...old } : { hash };
    this.entries.set(id, entry);
    return entry;
  }

  // The header stamp covers all of the freshly decoded record's governed fields.
  memory(id: string, hash: string, stamp: string, offset?: number) {
    const entry = this.page(id, hash);
    if (offset !== undefined) entry.header = { stamp, offset };
    return entry.header?.stamp === stamp ? entry.header.offset : undefined;
  }

  title(id: string, hash: string) {
    return this.page(id, hash).labels?.title;
  }

  read(id: string, hash: string, text: string) {
    const entry = this.page(id, hash);
    if (!entry.labels) {
      const { title, aliases, tags, links, body } = documentFields(text);
      // Detach substring storage from the Markdown buffer.
      entry.labels = structuredClone({
        title,
        aliases,
        tags,
        links,
        targets: policyLinkTargets(body),
        offset: text.length - body.length,
      });
    }
    return { ...entry.labels, body: text.slice(entry.labels.offset) };
  }
}

type Member = { path: string; stamp: string; exact: string[]; bytes: number };
type Table = {
  index: KnowledgeLexicalIndex;
  members: Map<string, Member>;
  fields: Map<string, Parsed>;
  bytes: number;
  used: number;
  seq: number;
  expires: number;
};
export type LexicalScan = {
  key: string;
  seq: number;
  fields: LexicalFields;
  pool: KnowledgeTables;
  signal: AbortSignal;
};

// One 32 MiB scan budget across the vault, not per principal. Four slots cover
// the three current views plus one restricted scope. Larger scans stay transient.
const defaults = { bytes: 32 * 1024 * 1024, tables: 4, idleMs: 120_000 };
const expired = () => ({ hits: [], exact: new Set<string>(), partial: true, relaxed: false, failed: false });

// The host creates fresh guards outside the Notes plugin. They may reuse only
// syntax from identical bytes, with the same lifetime and byte cap as the table.
const resident = new WeakMap<VaultFiles, KnowledgeTables>();

export function residentTargets(files: VaultFiles, id: string, hash: string) {
  return resident.get(files)?.targets(id, hash);
}

export class KnowledgeTables {
  private readonly tables = new Map<string, Table>();
  private timer: ReturnType<typeof setTimeout> | undefined;
  private closed = false;
  private latest = 0;
  private peakBytes = 0;
  private peakTables = 0;

  constructor(private readonly limits = defaults) {}

  attach(files: VaultFiles, lifetime: AbortSignal) {
    resident.set(files, this);
    lifetime.addEventListener(
      "abort",
      () => {
        if (resident.get(files) === this) resident.delete(files);
      },
      { once: true },
    );
  }

  targets(id: string, hash: string): readonly string[] | undefined {
    for (const table of this.tables.values()) {
      const entry = table.fields.get(id);
      if (entry?.hash === hash && entry.labels) return entry.labels.targets;
    }
  }

  get stats() {
    let bytes = 0;
    for (const table of this.tables.values()) bytes += table.bytes;
    return { bytes, tables: this.tables.size, peakBytes: this.peakBytes, peakTables: this.peakTables };
  }

  published(seq: number, revoked: boolean) {
    this.latest = Math.max(this.latest, seq);
    if (revoked) this.clear();
  }

  scan(key: string, seq: number, signal: AbortSignal): LexicalScan {
    const table = this.tables.get(key);
    return { key, seq, fields: new LexicalFields(table?.fields), pool: this, signal };
  }

  progress(key: string, now: number) {
    const entry = this.tables.get(key);
    return entry && now < entry.expires ? entry.seq : 0;
  }

  drop(key: string) {
    const table = this.tables.get(key);
    this.tables.delete(key);
    table?.index.close();
    if (!this.tables.size) {
      clearTimeout(this.timer);
      this.timer = undefined;
    }
  }

  clear() {
    for (const key of this.tables.keys()) this.drop(key);
  }

  close() {
    this.closed = true;
    this.clear();
  }

  private schedule() {
    if (this.timer || !this.tables.size) return;
    const first = this.tables.values().next().value!;
    // oxlint-disable-next-line huhu-scheduling/no-private-periodic-timer -- 按闲置索引的到期时间回收内存，关闭时撤销。
    this.timer = setTimeout(
      () => {
        this.timer = undefined;
        const cutoff = Date.now() - this.limits.idleMs;
        for (const [key, table] of this.tables) if (table.used <= cutoff) this.drop(key);
        this.schedule();
      },
      Math.max(1, first.used + this.limits.idleMs - Date.now()),
    );
    this.timer.unref?.();
  }

  // No await while the table is checked out. Concurrent scans may share immutable
  // parse hints but must reconcile against the last completed set of members.
  match(rows: ReadonlyMap<string, SearchDocument>, term: string, query: string, deadline: number, scan?: LexicalScan) {
    const old = scan && this.tables.get(scan.key);
    if (scan) this.tables.delete(scan.key);
    let index: KnowledgeLexicalIndex | undefined = old?.index;
    try {
      scan?.signal.throwIfAborted();
      if (this.closed || performance.now() >= deadline) return expired();
      if (!rows.size) return { ...expired(), partial: false };
      const members = new Map<string, Member>();
      const fields = new Map<string, Parsed>();
      const exact = new Set<string>();
      const additions: SearchDocument[] = [];
      let metadata = scan ? scan.key.length * 2 : 0;
      for (const row of rows.values()) {
        if (performance.now() >= deadline) return expired();
        const { item, tags, aliases = [], body } = row;
        const key = item.corpus + "/" + item.id;
        const path = item.path ?? item.ref;
        const prior = old?.members.get(key);
        const parsed = scan?.fields.entries.get(item.id);
        const stamp = hashKnowledgeBytes(
          JSON.stringify([
            item.ref,
            path,
            item.title,
            tags,
            aliases,
            item.time,
            item.applicability.scope,
            parsed?.hash,
            body,
          ]),
        );
        let member = prior;
        if (!member || member.stamp !== stamp) {
          const labels = [item.id, path, item.title, ...aliases].map(knowledgeTerms);
          // Include retained strings (up to two bytes/code unit), map keys and row overhead.
          const bytes =
            512 + 2 * (key.length + path.length * 2 + stamp.length + JSON.stringify([labels, parsed]).length);
          member = { path, stamp, exact: labels, bytes };
          additions.push(row);
        }
        members.set(key, member);
        if (member.exact.includes(term)) exact.add(item.ref);
        if (parsed) fields.set(item.id, parsed);
        metadata += member.bytes;
      }
      index ??= new KnowledgeLexicalIndex();
      // Remove *all* obsolete paths first, including both sides of a rename swap.
      if (old)
        for (const [key, member] of old.members) {
          if (members.get(key) !== member) index.removePath(member.path);
        }
      for (const { item, body, tags } of additions) {
        scan?.signal.throwIfAborted();
        if (performance.now() >= deadline) return expired();
        index.add({ path: item.path ?? item.ref, id: item.ref, body, kind: item.corpus, tags, title: item.title });
      }
      const result = index.search(query, rows.size);
      scan?.signal.throwIfAborted();
      if (performance.now() >= deadline) return expired();
      if (scan && !this.closed && scan.seq >= this.latest && this.limits.tables > 0) {
        const bytes = index.storageBytes + metadata;
        if (bytes <= this.limits.bytes) {
          while (this.tables.size >= this.limits.tables || this.stats.bytes + bytes > this.limits.bytes)
            this.drop(this.tables.keys().next().value!);
          this.tables.set(scan.key, {
            index,
            members,
            fields,
            bytes,
            used: Date.now(),
            seq: scan.seq,
            expires: scan.fields.expires,
          });
          index = undefined;
          this.peakBytes = Math.max(this.peakBytes, this.stats.bytes);
          this.peakTables = Math.max(this.peakTables, this.tables.size);
          this.schedule();
        }
      }
      return { ...result, exact, partial: false, failed: false };
    } catch {
      scan?.signal.throwIfAborted();
      return { ...expired(), failed: true };
    } finally {
      index?.close();
      if (!this.tables.size) {
        clearTimeout(this.timer);
        this.timer = undefined;
      }
    }
  }
}
