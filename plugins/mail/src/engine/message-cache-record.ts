import { createHash } from "node:crypto";
import type { HuhuApi } from "@huhu/kernel";
import { z } from "zod";
import type { MailAccountDefinition } from "./account-definition.js";
import { gmailFallback, gmailHistoryId, gmailNativeId, gmailRecovery } from "./gmail-history.js";
import { graphDeltaLink, graphNativeId, graphPending, graphProgress, graphRecovery } from "./graph-mail.js";
import { IMAP_WINDOW, MAX_IMAP_SOURCE_BYTES } from "./imap-message.js";
import { publicMail } from "./public-mail.js";
import {
  gmailMessageLocation,
  graphMessageLocation,
  imapMessageLocation,
  type PortableMessageLocation,
} from "./read-overrides.js";
import { sourceMessage } from "../shared/reply-context.js";

export const mailbox = sourceMessage.omit({ localMessageId: true });
const { uidValidity, uid } = imapMessageLocation.shape;
const readState = z.enum(["unread", "local", "synced"]);
const messageSummary = mailbox.extend({
  localMessageId: sourceMessage.shape.localMessageId,
  subject: z.string(),
  readState: readState.optional(),
});
export const imapSummary = messageSummary.extend({
  ...imapMessageLocation.shape,
  pendingBytes: z.int().positive().optional(),
});
export const gmailSummary = messageSummary.extend(gmailMessageLocation.shape);
export const graphSummary = messageSummary.extend(graphMessageLocation.shape);
export const cachedSummary = z.discriminatedUnion("transport", [imapSummary, gmailSummary, graphSummary]);
const gmailTarget = sourceMessage.extend({ source: z.literal("gmail"), nativeId: gmailNativeId });
const graphTarget = sourceMessage.extend({ source: z.literal("graph"), nativeId: graphNativeId });
const imapTarget = sourceMessage.extend({ source: z.literal("imap"), uidValidity, uid });
export const receivedTarget = z.discriminatedUnion("source", [imapTarget, gmailTarget, graphTarget]);
export function receivedLocation(item: z.infer<typeof cachedSummary>): z.infer<typeof receivedTarget> {
  const { accountId, folder, localMessageId } = item;
  return item.transport === "imap"
    ? { source: "imap", accountId, folder, localMessageId, uidValidity: item.uidValidity, uid: item.uid }
    : { source: item.transport, accountId, folder, localMessageId, nativeId: item.nativeId };
}
const cacheEntry = z.strictObject({
  summary: cachedSummary,
  source: z.base64().max(Math.ceil(MAX_IMAP_SOURCE_BYTES / 3) * 4),
  publicMail: publicMail.optional(),
  cachedAt: z.iso.datetime().optional(),
  receivedAt: z.iso.datetime().optional(),
  localRead: z.literal(true).optional(),
  localUnread: z.literal(true).optional(),
  deleted: z.literal(true).optional(),
});
export const messageKey = sourceMessage;
export const maxCachedMessages = IMAP_WINDOW;
export const maxCacheSourceChars = 24 * 1024 * 1024;
export const imapEntry = cacheEntry.omit({ receivedAt: true }).extend({ summary: imapSummary, source: z.base64() });

// A requested message may itself exceed the automatic window budget. Keep that one
// source plus the normal budget, dropping only refetchable bytes, never metadata.
export function budgetImapSources(entries: z.infer<typeof imapEntry>[], requested?: string) {
  const pinned =
    entries.find(({ summary }) => summary.localMessageId === requested) ??
    entries.find(({ source }) => source.length > maxCacheSourceChars);
  let remaining = maxCacheSourceChars;
  if (pinned && pinned.source.length <= maxCacheSourceChars) remaining -= pinned.source.length;
  for (const entry of entries) {
    if (entry === pinned) continue;
    if (entry.source.length > remaining) {
      entry.summary.pendingBytes = Buffer.byteLength(entry.source, "base64");
      entry.source = "";
    } else remaining -= entry.source.length;
  }
}
const gmailEntry = cacheEntry.extend({ summary: gmailSummary, receivedAt: z.iso.datetime() });
const graphEntry = gmailEntry.extend({ summary: graphSummary });
const noticeKeys = z.array(sourceMessage.shape.localMessageId).max(maxCachedMessages).optional();
const imapSnapshot = z.strictObject({
  format: z.literal(1),
  uidValidity,
  through: z.int().nonnegative().optional(),
  pendingNotices: noticeKeys,
  message: imapEntry.nullable(),
  history: z
    .array(imapEntry)
    .max(maxCachedMessages - 1)
    .optional(),
});
const gmailSnapshot = z.strictObject({
  cursor: gmailHistoryId,
  binding: z.hash("sha256", { enc: "hex" }),
  recovery: gmailRecovery.optional(),
  pendingNotices: noticeKeys,
  message: gmailEntry.nullable(),
  history: z
    .array(gmailEntry)
    .max(maxCachedMessages - 1)
    .optional(),
});
const gmailMailbox = z.strictObject({
  format: z.literal(2),
  active: z.literal("gmail"),
  gmail: gmailSnapshot,
  imap: imapSnapshot.optional(),
});
const imapMailbox = z.strictObject({
  format: z.literal(2),
  active: z.literal("imap"),
  imap: imapSnapshot,
  gmail: gmailSnapshot.optional(),
  fallback: gmailFallback,
});
const graphSnapshot = gmailSnapshot.extend({
  cursor: graphDeltaLink.nullable(),
  progress: graphProgress.optional(),
  pending: graphPending.optional(),
  awaitingDelta: z
    .array(graphNativeId)
    .max(2 * maxCachedMessages)
    .optional(),
  observedMessageIds: z.array(sourceMessage.shape.localMessageId).optional(),
  deferredNoticeIds: z.array(sourceMessage.shape.localMessageId).optional(),
  arrivalWatermark: z.iso.datetime().optional(),
  recovery: graphRecovery.optional(),
  message: graphEntry.nullable(),
  history: z
    .array(graphEntry)
    .max(maxCachedMessages - 1)
    .optional(),
});
const graphMailbox = z.strictObject({
  format: z.literal(3),
  active: z.literal("graph"),
  graph: graphSnapshot,
  imap: imapSnapshot.optional(),
});
const exchangeMailbox = z.strictObject({
  format: z.literal(3),
  active: z.literal("imap"),
  graph: graphSnapshot,
  imap: imapSnapshot,
});
export const cacheRecord = z.union([imapSnapshot, gmailMailbox, imapMailbox, graphMailbox, exchangeMailbox]);
export const syncStatus = z.discriminatedUnion("transport", [
  z.strictObject({
    transport: z.literal("imap"),
    range: z.literal("folder"),
    limit: z.literal(maxCachedMessages),
    fallback: gmailFallback.optional(),
  }),
  z.strictObject({
    transport: z.literal("gmail"),
    range: z.literal("inbox"),
    limit: z.literal(maxCachedMessages),
    recovery: gmailRecovery.optional(),
  }),
  z.strictObject({
    transport: z.literal("graph"),
    range: z.literal("inbox"),
    limit: z.literal(maxCachedMessages),
    recovery: graphRecovery.optional(),
  }),
]);

export type Mailbox = z.infer<typeof mailbox>;
export type CacheRecord = z.infer<typeof cacheRecord>;
export type ImapSnapshot = z.infer<typeof imapSnapshot>;
export type GmailSnapshot = z.infer<typeof gmailSnapshot>;
export type GraphSnapshot = z.infer<typeof graphSnapshot>;
export type Snapshot = ImapSnapshot | GmailSnapshot | GraphSnapshot;
export type CacheEntry = z.infer<typeof cacheEntry>;
type GmailEntry = z.infer<typeof gmailEntry>;
export type ApiTransport = "gmail" | "graph";
export type ApiEntry<T extends ApiTransport> = Omit<GmailEntry, "summary"> & {
  summary: Omit<GmailEntry["summary"], "transport"> & { transport: T };
};
export type Files = HuhuApi["vault"]["files"];
export type MailFolderSyncStatus = z.infer<typeof syncStatus>;

export function pendingDownload({ summary }: CacheEntry) {
  if (summary.transport === "imap" && summary.pendingBytes)
    return { state: "download-required" as const, bytes: summary.pendingBytes };
}

export const digest = (parts: unknown[]) => createHash("sha256").update(JSON.stringify(parts)).digest("hex");
export const cacheDirectory = ".huhu/cache/mail";
export const cachePath = ({ accountId, folder }: Mailbox) => `${cacheDirectory}/${digest([accountId, folder])}.json`;
export const messageId = ({ accountId, folder }: Mailbox, validity: string, uid: number) =>
  digest([accountId, folder, validity, uid]);
export const nativeMessageId = ({ accountId, folder }: Mailbox, transport: ApiTransport, binding: string, id: string) =>
  digest([accountId, folder, transport, binding, id]);
export const apiBindingId = ({ clientId, subject }: { clientId: string; subject: string }, email: string) =>
  digest([clientId, subject, email.toLowerCase()]);

export function portableLocalMessageId(
  accountId: string,
  location: PortableMessageLocation,
  { settings, oauth }: MailAccountDefinition,
) {
  const mailbox = { accountId, folder: location.folder };
  if (location.transport === "imap") return messageId(mailbox, location.uidValidity, location.uid);
  if (
    oauth &&
    location.folder === "INBOX" &&
    (location.transport === "gmail" ? settings.provider === "gmail" : settings.provider === "outlook")
  )
    return nativeMessageId(mailbox, location.transport, apiBindingId(oauth, settings.email), location.nativeId);
}
