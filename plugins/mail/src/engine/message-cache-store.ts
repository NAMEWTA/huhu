import { createHash } from "node:crypto";
import { lstatSync, readdirSync, statSync } from "node:fs";
import { errors } from "@huhu/contracts";
import { z } from "zod";
import { isPublicMailFolder } from "../shared/mail-folder-visibility.js";
import type { MailAccount } from "./accounts.js";
import { mailSourceStamp, readMailProjection, saveMailProjection } from "./mail-projection.js";
import {
  compareMailCopies,
  mailCopyIdentity,
  mailFolderRank,
  receivedMailDate,
  type MailCopyOrder,
} from "./mail-copies.js";
import { cachedPublicMail, publicMail } from "./public-mail.js";
import type { PortableMessageLocation } from "./read-overrides.js";
import type { sourceMessage } from "../shared/reply-context.js";
import type { makeMailSearchText } from "./search-text.js";
import {
  cacheDirectory,
  cachePath,
  cacheRecord,
  cachedSummary,
  maxCachedMessages,
  messageId,
  nativeMessageId,
  pendingDownload,
  type ApiTransport,
  type CacheEntry,
  type CacheRecord,
  type Files,
  type Mailbox,
  type MailFolderSyncStatus,
  type Snapshot,
} from "./message-cache-record.js";

export function mailCacheFiles(files: Files) {
  try {
    return readdirSync(files.abs(cacheDirectory), { withFileTypes: true }).flatMap((entry) => {
      if (!entry.isFile() || !/^[0-9a-f]{64}\.json$/.test(entry.name)) return [];
      const relative = `${cacheDirectory}/${entry.name}`;
      const file = lstatSync(files.abs(relative));
      return file.isFile() ? [{ relative, bytes: file.size }] : [];
    });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
}

export function activeSnapshot(record: CacheRecord): Snapshot {
  if (record.format === 1) return record;
  if (record.active === "imap") return record.imap;
  return record.active === "gmail" ? record.gmail : record.graph;
}

export function snapshotStatus(record: CacheRecord): MailFolderSyncStatus {
  if (record.format === 2 && record.active === "gmail")
    return {
      transport: "gmail",
      range: "inbox",
      limit: maxCachedMessages,
      ...(record.gmail.recovery && { recovery: record.gmail.recovery }),
    };
  if (record.format === 3 && record.active === "graph")
    return {
      transport: "graph",
      range: "inbox",
      limit: maxCachedMessages,
      ...(record.graph.recovery && { recovery: record.graph.recovery }),
    };
  return {
    transport: "imap",
    range: "folder",
    limit: maxCachedMessages,
    ...(record.format === 2 && { fallback: record.fallback }),
  };
}

export function allSnapshots(record: CacheRecord): ["imap" | ApiTransport, Snapshot | undefined][] {
  if (record.format === 1) return [["imap", record]];
  return [["imap", record.imap], record.format === 2 ? ["gmail", record.gmail] : ["graph", record.graph]];
}

export function readSnapshot(
  files: Files,
  input: Mailbox,
): { record: CacheRecord | null; snapshot: Snapshot | null; version: string | null } {
  const current = files.read(cachePath(input));
  if (!current) return { record: null, snapshot: null, version: null };
  try {
    const record = cacheRecord.parse(JSON.parse(current.bytes.toString("utf8")));
    for (const [transport, snapshot] of allSnapshots(record)) {
      if (!snapshot) continue;
      const entries = cachedEntries<CacheEntry>(snapshot);
      if (new Set(entries.map(({ summary }) => summary.localMessageId)).size !== entries.length) throw new Error();
      for (const { summary } of entries) {
        if (summary.accountId !== input.accountId || summary.folder !== input.folder) throw new Error();
        const valid =
          "binding" in snapshot
            ? summary.transport !== "imap" &&
              summary.transport === transport &&
              summary.localMessageId === nativeMessageId(input, summary.transport, snapshot.binding, summary.nativeId)
            : summary.transport === "imap" &&
              summary.uidValidity === snapshot.uidValidity &&
              summary.localMessageId === messageId(input, summary.uidValidity, summary.uid);
        if (!valid) throw new Error();
      }
    }
    return { record, snapshot: activeSnapshot(record), version: current.version };
  } catch {
    // A subsequent refresh can replace this rebuildable record.
  }
  return { record: null, snapshot: null, version: current.version };
}

export function cachedEntries<T>(snapshot: { message: T | null; history?: T[] | undefined } | null): T[] {
  if (!snapshot) return [];
  return [...(snapshot.message ? [snapshot.message] : []), ...(snapshot.history ?? [])];
}

export function visibleMailboxEntries(snapshot: Snapshot | null) {
  return cachedEntries<CacheEntry>(snapshot).filter(({ deleted }) => !deleted);
}

export function cachedMailboxMessages(files: Files, input: Mailbox) {
  return visibleMailboxEntries(readSnapshot(files, input).snapshot);
}

const mailboxMetadata = z.array(
  z.strictObject({
    summary: cachedSummary,
    publicMail,
    date: z.iso.datetime().nullable(),
  }),
);
type MailboxMetadata = z.infer<typeof mailboxMetadata>;
const mailboxSearchIndex = z.array(
  z.strictObject({ localMessageId: z.string(), digest: z.hash("sha256", { enc: "hex" }), text: z.string() }),
);
type MailboxSearchIndex = z.infer<typeof mailboxSearchIndex>;

export async function projectMailbox(snapshot: Snapshot | null): Promise<MailboxMetadata> {
  const rows: MailboxMetadata = [];
  for (const entry of visibleMailboxEntries(snapshot)) {
    const info = await cachedPublicMail(entry, true);
    if (info) rows.push({ summary: entry.summary, publicMail: info, date: receivedMailDate(entry, info) });
  }
  return rows;
}

/** Conversation and notification reads share the same MIME-free projection. */
export async function readMailboxMetadata(
  files: Files,
  input: Mailbox,
): Promise<{ stamp: string; entries: MailboxMetadata }> {
  const source = cachePath(input);
  const stamp = mailSourceStamp(files, source);
  if (!stamp) return { stamp: "", entries: [] };
  const cached = readMailProjection(files, source, "received", mailboxMetadata);
  if (
    cached?.stamp === stamp &&
    cached.value.every(({ summary }) => summary.accountId === input.accountId && summary.folder === input.folder)
  ) {
    if (mailSourceStamp(files, source) === stamp) return { stamp, entries: cached.value };
    return { stamp: "", entries: [] };
  }
  const entries = await projectMailbox(readSnapshot(files, input).snapshot);
  if (mailSourceStamp(files, source) !== stamp) return { stamp: "", entries: [] };
  await saveMailProjection(files, source, "received", stamp, entries);
  return { stamp, entries };
}

/** Reuse extracted text for unchanged MIME across successive mailbox snapshots. */
export async function readMailboxSearch(
  files: Files,
  input: Mailbox,
  expectedStamp: string,
  search: ReturnType<typeof makeMailSearchText>,
  signal: AbortSignal,
  remember: boolean,
): Promise<ReadonlyMap<string, string>> {
  const source = cachePath(input);
  const stamp = mailSourceStamp(files, source);
  if (!stamp || stamp !== expectedStamp) return new Map();
  const cached = readMailProjection(files, source, "search", mailboxSearchIndex);
  if (cached?.stamp === stamp && mailSourceStamp(files, source) === stamp)
    return new Map(cached.value.map(({ localMessageId, text }) => [localMessageId, text]));
  const prior = new Map(cached?.value.map((entry) => [entry.localMessageId, entry]));
  const entries: MailboxSearchIndex = [];
  for (const entry of cachedMailboxMessages(files, input)) {
    signal.throwIfAborted();
    if (pendingDownload(entry)) continue;
    const localMessageId = entry.summary.localMessageId;
    const digest = createHash("sha256").update(entry.source).digest("hex");
    const old = prior.get(localMessageId);
    const text = old?.digest === digest ? old.text : await search.read(entry.source, signal, remember);
    entries.push({ localMessageId, digest, text });
  }
  if (mailSourceStamp(files, source) !== stamp) return new Map();
  if (remember) await saveMailProjection(files, source, "search", stamp, entries, signal);
  signal.throwIfAborted();
  return new Map(entries.map(({ localMessageId, text }) => [localMessageId, text]));
}

export function accountMailboxSummaries(files: Files) {
  type Copy = { message: MailCopyOrder; internetId?: string; unread: boolean };
  type FolderSummary = { stamp: string; messages: Copy[] | null };
  let cached = new Map<string, FolderSummary>();

  async function readFolder(input: Mailbox, stamp: string): Promise<FolderSummary> {
    const { snapshot } = readSnapshot(files, input);
    if (!snapshot) return { stamp, messages: null };
    const messages: Copy[] = [];
    for (const entry of visibleMailboxEntries(snapshot)) {
      const info = await cachedPublicMail(entry);
      if (!info) continue;
      const { summary } = entry;
      const order = {
        accountId: summary.accountId,
        localMessageId: summary.localMessageId,
        date: receivedMailDate(entry, info),
      };
      const message: MailCopyOrder =
        summary.transport === "imap"
          ? { ...order, source: summary.transport, uid: summary.uid }
          : { ...order, source: summary.transport };
      messages.push({
        message,
        unread: summary.readState === "unread",
        ...(info.internetId && { internetId: info.internetId }),
      });
    }
    return { stamp, messages };
  }

  return async (accounts: MailAccount[]) => {
    type RankedCopy = Copy & { rank: number };
    type Summary = { unread: number; synced: boolean };
    const active = new Map<string, FolderSummary>();
    const previous = cached;

    async function summarize(account: MailAccount): Promise<Summary | null> {
      const chosen = new Map<string, RankedCopy>();
      let synced = false;
      let failed = false;
      for (const folder of account.definition.folders.filter(isPublicMailFolder)) {
        const input = { accountId: account.accountId, folder: folder.path };
        const relative = cachePath(input);
        let summary: FolderSummary;
        try {
          const stat = statSync(files.abs(relative), { bigint: true, throwIfNoEntry: false });
          if (!stat) continue;
          if (!stat.isFile()) {
            failed = true;
            continue;
          }
          const stamp = `${stat.dev}:${stat.ino}:${stat.size}:${stat.mtimeNs}:${stat.ctimeNs}`;
          const prior = previous.get(relative);
          summary = prior?.stamp === stamp ? prior : await readFolder(input, stamp);
          active.set(relative, summary);
        } catch {
          // The cache is rebuildable. Its failure must not block account settings or authentication.
          failed = true;
          continue;
        }
        if (!summary.messages) {
          failed = true;
          continue;
        }
        synced = true;
        const rank = mailFolderRank(folder);
        for (const item of summary.messages) {
          const candidate = { ...item, rank };
          const id = mailCopyIdentity(candidate);
          const current = chosen.get(id);
          if (!current || compareMailCopies(candidate, current) < 0) chosen.set(id, candidate);
        }
      }
      if (failed) return null;
      let unread = 0;
      for (const item of chosen.values()) {
        if (item.unread) unread++;
      }
      return { unread, synced };
    }

    const rows: (MailAccount & { mailbox: Summary | null })[] = [];
    for (const account of accounts) rows.push({ ...account, mailbox: await summarize(account) });
    cached = active;
    return rows;
  };
}

export function localReadIds(record: CacheRecord) {
  return allSnapshots(record)
    .flatMap(([, snapshot]) => cachedEntries<CacheEntry>(snapshot ?? null))
    .flatMap((item) => (item.localRead || item.summary.readState === "local" ? [item.summary.localMessageId] : []));
}

export function cachedMessageLocations(files: Files, input: Mailbox) {
  const { record } = readSnapshot(files, input);
  return (record ? allSnapshots(record) : [])
    .flatMap(([, snapshot]) => cachedEntries<CacheEntry>(snapshot ?? null))
    .map(({ summary, localRead }) => {
      const { localMessageId, transport, folder } = summary;
      const location: PortableMessageLocation =
        transport === "imap"
          ? { transport, folder, uidValidity: summary.uidValidity, uid: summary.uid }
          : { transport, folder, nativeId: summary.nativeId };
      return {
        localMessageId,
        localRead: localRead || summary.readState === "local",
        location,
      };
    });
}

export function findCachedMessage(snapshot: Snapshot | null, localMessageId: string) {
  return cachedEntries<CacheEntry>(snapshot).find(
    ({ summary, deleted }) => !deleted && summary.localMessageId === localMessageId,
  );
}

export function requireCachedMessage(files: Files, input: z.infer<typeof sourceMessage>) {
  const message = findCachedMessage(readSnapshot(files, input).snapshot, input.localMessageId);
  if (message && pendingDownload(message)) throw errors.invalidInput("请先下载邮件正文。");
  if (!message) throw errors.notFound("原邮件已不在当前缓存，请同步后重新打开。");
  return message;
}
