import type { BigIntStats } from "node:fs";
import path from "node:path";
import { folderNoteLinkTargets } from "../markdown/folder-note.js";
import { isIgnored, type takeSnapshot } from "../watch/snapshot.js";
import type { IndexSourceReader, NoteMeta } from "./index-file-source.js";
import type { SearchDoc, SearchIndex, SearchSource } from "./search.js";

export type Changes = { path: string; change: "created" | "modified" | "deleted" | "renamed"; from?: string }[];

export interface TreeEntry {
  path: string;
  type: "file" | "dir";
  size: number;
  mtimeMs: number;
}

export type PreparedCreation = {
  doc: SearchDoc;
  source: Extract<SearchSource, { kind: "text" }>;
  note?: NoteMeta;
  stat: BigIntStats;
};

export type PreparedCreationProjection = {
  rows: PreparedCreation[];
  sourceTree: Map<string, TreeEntry>;
  sourceNotes: Map<string, NoteMeta>;
  sourceFailures: Set<string>;
  revision: number;
  tree: Map<string, TreeEntry>;
  notes: Map<string, NoteMeta>;
};

/** Only the one current VaultIndex can supply these live operations. The
 * projection owns its in-memory structure, not a search or corpus writer. */
export interface ProjectionMutationPort {
  indexing(): boolean;
  search(): SearchIndex;
  withdrawn(): ReadonlySet<string>;
  trackLive(relative: string): void;
}

/** Exactly the previous live tree, notes, failure and ordering fields moved
 * under one structural owner. Staged maps are still the original private
 * containers; there is no second search index or persistent representation. */
export class IndexProjection {
  tree = new Map<string, TreeEntry>();
  sortedPaths: string[] | undefined;
  revision = 0;
  notes = new Map<string, NoteMeta>();
  failedPaths = new Set<string>();
  /** 重建期间被监听器/自写更新过的路径：新索引换上后按磁盘现状补一遍，避免这些更新被整体替换冲掉。 */
  dirty = new Set<string>();

  treeFrom(snap: ReturnType<typeof takeSnapshot>): Map<string, TreeEntry> {
    const t = new Map<string, TreeEntry>();
    for (const [p, info] of snap) {
      t.set(p, { path: p, type: "file", size: info.size, mtimeMs: info.mtimeMs });
      const parentEnd = p.lastIndexOf("/");
      // 目录条目建立时已登记其各级父目录，同目录下的后续文件可跳过这些前缀。
      if (parentEnd < 0 || t.get(p.slice(0, parentEnd))?.type === "dir") continue;
      for (let i = p.indexOf("/"); i !== -1; i = p.indexOf("/", i + 1)) {
        const d = p.slice(0, i);
        if (!t.has(d)) t.set(d, { path: d, type: "dir", size: 0, mtimeMs: 0 });
      }
    }
    return t;
  }

  snapshotChanges(snap: ReturnType<typeof takeSnapshot>) {
    const changes: { path: string; change: "created" | "modified" | "deleted" }[] = [];
    for (const [p, info] of snap) {
      const known = this.tree.get(p);
      if (!known || known.type !== "file") changes.push({ path: p, change: "created" });
      else if (known.size !== info.size || known.mtimeMs !== info.mtimeMs)
        changes.push({ path: p, change: "modified" });
    }
    for (const [p, e] of this.tree) if (e.type === "file" && !snap.has(p)) changes.push({ path: p, change: "deleted" });
    return changes;
  }

  updateTreePath(rel: string, stat: BigIntStats, tree = this.tree) {
    const old = tree.get(rel);
    const size = Number(stat.size);
    const mtimeMs = Number(stat.mtimeMs);
    let revision = 0;
    let added = false;
    if (old?.type !== "file" || old.size !== size || old.mtimeMs !== mtimeMs) {
      if (!old) added = true;
      tree.set(rel, { path: rel, type: "file", size, mtimeMs });
      revision++;
    }
    for (let i = rel.indexOf("/"); i !== -1; i = rel.indexOf("/", i + 1)) {
      const dir = rel.slice(0, i);
      if (!tree.has(dir)) {
        tree.set(dir, { path: dir, type: "dir", size: 0, mtimeMs: 0 });
        added = true;
        revision++;
      }
    }
    if (tree === this.tree) {
      if (added) this.sortedPaths = undefined;
      this.revision += revision;
    }
    return revision;
  }

  private updatePath(rel: string, stat: BigIntStats, reader: IndexSourceReader, live: ProjectionMutationPort): boolean {
    this.updateTreePath(rel, stat);
    // 重写失败时不能保留上一个修订的正文、标签或反链。
    this.notes.delete(rel);
    this.failedPaths.add(rel);
    live.trackLive(rel);
    if (!reader.indexFile(rel, this.notes, live.search(), stat, live.withdrawn())) {
      live.search().withdraw(rel);
      return false;
    }
    this.failedPaths.delete(rel);
    return true;
  }

  private removePath(rel: string, removed: Set<string>, live: ProjectionMutationPort): void {
    removed.add(rel);
    this.failedPaths.delete(rel);
    if (this.tree.delete(rel)) {
      this.sortedPaths = undefined;
      this.revision++;
    }
    this.notes.delete(rel);
    live.search().removePath(rel);
  }

  applyBatch(changes: Changes, removed: Set<string>, reader: IndexSourceReader, live: ProjectionMutationPort) {
    if (live.indexing())
      for (const c of changes) {
        this.dirty.add(c.path);
        if (c.from) this.dirty.add(c.from);
      }
    for (const c of changes) {
      if (isIgnored(c.path)) continue;
      if (c.change === "deleted" || c.change === "renamed") {
        const gone = c.change === "deleted" ? c.path : (c.from as string);
        this.removePath(gone, removed, live);
      }
      if (c.change !== "deleted") {
        const stat = reader.statPath(c.path);
        if (stat?.isFile()) {
          if (this.updatePath(c.path, stat, reader, live) && !live.withdrawn().has(c.path)) removed.delete(c.path);
          else removed.add(c.path);
        } else {
          this.removePath(c.path, removed, live);
          if (stat === null) this.failedPaths.add(c.path);
        }
      }
    }
  }

  refreshBatch(paths: string[], removed: Set<string>, reader: IndexSourceReader, live: ProjectionMutationPort) {
    const failed = new Set<string>();
    const directoryNames = new Map<string, Set<string> | null>();
    const removedDirs = new Set<string>();
    for (const p of paths) {
      if (live.indexing()) this.dirty.add(p);
      if (isIgnored(p)) continue;
      const stat = reader.statPath(p);
      if (stat && !stat.isFile() && !stat.isDirectory()) {
        this.removePath(p, removed, live);
        continue;
      }
      const missing = stat === null ? null : reader.firstMissingPrefix(p, directoryNames);
      if (missing && this.tree.get(missing)?.type === "dir") removedDirs.add(missing);
      if (missing === undefined && stat?.isFile()) {
        if (!this.updatePath(p, stat, reader, live)) {
          removed.add(p);
          failed.add(p);
        } else if (!live.withdrawn().has(p)) removed.delete(p);
      } else {
        this.removePath(p, removed, live);
        if (stat === null || missing === null || (missing === undefined && !stat)) {
          this.failedPaths.add(p);
          failed.add(p);
        }
      }
    }

    if (removedDirs.size) {
      for (const rel of this.tree.keys()) {
        for (let prefix = rel; prefix !== "."; prefix = path.posix.dirname(prefix)) {
          if (!removedDirs.has(prefix)) continue;
          if (live.indexing()) this.dirty.add(rel);
          this.removePath(rel, removed, live);
          break;
        }
      }
    }
    return failed;
  }

  commitCreationBatch(
    changes: Changes,
    removed: Set<string>,
    reader: IndexSourceReader,
    live: ProjectionMutationPort,
    prepared?: PreparedCreationProjection,
  ) {
    const admitted =
      prepared &&
      prepared.sourceTree === this.tree &&
      prepared.sourceNotes === this.notes &&
      prepared.sourceFailures === this.failedPaths &&
      prepared.revision === this.revision &&
      !this.failedPaths.size &&
      prepared.rows.length === changes.length &&
      prepared.rows.every((row, i) => row.doc.path === changes[i]!.path)
        ? prepared
        : undefined;
    // Prepare complete replacement map values before the FTS transaction.
    // No allocation/parsing or user callback follows the committed FTS
    // other than the same original separate durable cache bookkeeping.
    let next:
      | { tree: Map<string, TreeEntry>; notes: Map<string, NoteMeta>; failures: Set<string>; revision: number }
      | undefined;
    if (admitted) {
      const { tree, notes } = admitted;
      const failures = new Set<string>(); // the admitted failed-path set is still exactly empty
      let revision = this.revision;
      for (const row of admitted.rows) {
        const relative = row.doc.path;
        revision += this.updateTreePath(relative, row.stat, tree);
        notes.delete(relative);
        if (row.note) notes.set(relative, row.note);
        failures.delete(relative);
      }
      next = { tree, notes, failures, revision };
    }
    live.search().commitCreationBatch(
      () => {
        if (admitted) {
          for (const row of admitted.rows) live.search().upsert(row.doc, row.source);
        } else this.applyBatch(changes, removed, reader, live);
        return undefined;
      },
      admitted ? changes : undefined,
    );
    // A rejected FTS commit leaves the previous complete live maps; the
    // FTS connection's existing quarantine prevents partial search. The
    // successful case swaps only prepared fields, with no intervening await.
    if (next) {
      this.tree = next.tree;
      this.notes = next.notes;
      this.failedPaths = next.failures;
      this.revision = next.revision;
      this.sortedPaths = undefined;
    }
    // The checked empty refresh has no additional paths to apply.
  }

  entry(path: string, rootUnavailable: () => boolean): TreeEntry | undefined {
    return rootUnavailable() ? undefined : this.tree.get(path);
  }

  entries(prefix: string, rootUnavailable: () => boolean): TreeEntry[] {
    if (rootUnavailable()) return [];
    const paths = (this.sortedPaths ??= [...this.tree.keys()].sort((a, b) => a.localeCompare(b)));
    const selected = prefix ? paths.filter((path) => path === prefix || path.startsWith(`${prefix}/`)) : paths;
    return selected.map((path) => this.tree.get(path)!);
  }

  /** 对一组文档解析笔记别名，附件使用完整的 Vault 相对路径。 */
  backlinksTo(
    notePaths: readonly string[],
    assetPaths: readonly string[],
    rootUnavailable: () => boolean,
  ): { path: string; title: string }[] {
    if (rootUnavailable()) return [];
    const targets = new Set([...notePaths, ...assetPaths]);
    const matches = new Set(assetPaths);
    for (const target of notePaths) {
      const forms = folderNoteLinkTargets(target);
      if (forms) {
        for (const form of forms) matches.add(form);
      } else {
        matches.add(target);
        matches.add(target.replace(/\.[^./]+$/, ""));
        matches.add(path.basename(target, path.extname(target)));
      }
    }
    return [...this.notes.values()]
      .filter((n) => !targets.has(n.path) && n.links.some((l) => matches.has(l.target)))
      .map((n) => ({ path: n.path, title: n.title }));
  }

  /** 全部标签及出现的笔记数（标签云用）。 */
  allTags(rootUnavailable: () => boolean, allow?: (path: string) => boolean): { tag: string; count: number }[] {
    if (rootUnavailable()) return [];
    const m = new Map<string, number>();
    for (const n of this.notes.values()) {
      if (!n.tags.length) continue;
      if (allow && !allow(n.path)) continue;
      for (const t of new Set(n.tags)) m.set(t, (m.get(t) ?? 0) + 1);
    }
    if (rootUnavailable()) return [];
    return [...m.entries()]
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
  }

  tagsOf(rel: string, rootUnavailable: () => boolean): string[] {
    return rootUnavailable() ? [] : (this.notes.get(rel)?.tags ?? []);
  }

  counts(rootUnavailable: () => boolean, allow?: (path: string) => boolean): { files: number; notes: number } {
    if (rootUnavailable()) return { files: 0, notes: 0 };
    let files = 0;
    for (const e of this.tree.values()) if (e.type === "file" && (!allow || allow(e.path))) files++;
    let notes = this.notes.size;
    if (allow) {
      notes = 0;
      for (const path of this.notes.keys()) if (allow(path)) notes++;
    }
    return rootUnavailable() ? { files: 0, notes: 0 } : { files, notes };
  }
}
