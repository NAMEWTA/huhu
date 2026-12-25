import { isDeepStrictEqual } from "node:util";
import { lstatSync, unlinkSync } from "node:fs";
import { errors, HuhuError, isWorkbenchCaller } from "@huhu/contracts";
import { bindCapability, CredentialError, type HuhuApi } from "@huhu/kernel";
import type { z } from "zod";
import { isPublicMailFolder } from "../shared/mail-folder-visibility.js";
import type { AccountRemovals } from "./account-removals.js";
import type { openMailAccounts } from "./accounts.js";
import { MailAccountError } from "./discovery.js";
import type { MailDrafts } from "./drafts.js";
import { GmailHistoryError, type gmailFallback, type GmailPage } from "./gmail-history.js";
import { GraphMailError, type GraphPage } from "./graph-mail.js";
import {
  clearMailSearchProjections,
  mailSourceStamp,
  removeMailProjections,
  saveMailProjection,
} from "./mail-projection.js";
import { rootHeaders } from "./prepare-reply.js";
import { publicMailEnvelope, publicMailHeaders, readPublicMail } from "./public-mail.js";
import { preserveReadOverrides, readOverridePath, readOverrides } from "./read-overrides.js";
import type { makeMailSearchText } from "./search-text.js";
import { requireMailCaller } from "./tool-access.js";
import { mailUnknown, type MailIntents } from "./tool-intents.js";
import { mailRefreshDescriptor, messageCacheDescriptors, type MailCacheUsage } from "./message-cache-descriptors.js";
import {
  apiBindingId,
  budgetImapSources,
  cachePath,
  cacheRecord,
  digest,
  type imapEntry,
  maxCacheSourceChars,
  maxCachedMessages,
  messageId,
  nativeMessageId,
  type ApiEntry,
  type ApiTransport,
  type CacheEntry,
  type CacheRecord,
  type GmailSnapshot,
  type GraphSnapshot,
  type ImapSnapshot,
  type Mailbox,
  type Snapshot,
} from "./message-cache-record.js";
import {
  activeSnapshot,
  allSnapshots,
  cachedEntries,
  findCachedMessage,
  localReadIds,
  mailCacheFiles,
  projectMailbox,
  readSnapshot,
  snapshotStatus,
  visibleMailboxEntries,
} from "./message-cache-store.js";
import { registerCachedMessageReaders } from "./message-cache-readers.js";
import { registerCachedMessageMutations } from "./message-cache-mutations.js";

// Existing importers retain the same public schemas, descriptor objects and
// read functions. No wrapper or second registry/cache instance is introduced.
export {
  mailLatestMessageDescriptor,
  mailMessageSourceDescriptor,
  mailRefreshDescriptor,
  messageCacheDescriptors,
  type MailCacheUsage,
} from "./message-cache-descriptors.js";
export {
  cachedSummary,
  gmailSummary,
  graphSummary,
  imapSummary,
  portableLocalMessageId,
  receivedLocation,
  receivedTarget,
  type MailFolderSyncStatus,
} from "./message-cache-record.js";
export {
  accountMailboxSummaries,
  cachedMailboxMessages,
  cachedMessageLocations,
  readMailboxMetadata,
  readMailboxSearch,
  requireCachedMessage,
} from "./message-cache-store.js";

export type MailNotificationSink = (notice: { id: string; module: "mail"; title: string }) => void;

export function registerMessageCache(
  api: HuhuApi,
  accounts: ReturnType<typeof openMailAccounts> | undefined,
  lifetime: AbortSignal,
  removals: AccountRemovals,
  writer: Pick<MailDrafts, "serialize">,
  search: Pick<ReturnType<typeof makeMailSearchText>, "clear" | "usage">,
  once: MailIntents,
  notify?: MailNotificationSink,
) {
  const files = api.vault.files;
  let epoch = new AbortController();
  let clearing: Promise<MailCacheUsage> | undefined;
  const writes = new Map<string, { accountId: string; task: Promise<unknown> }>();
  const authorize = (caller: string, name: string) => {
    requireMailCaller(caller, name);
  };
  function configured({ accountId, folder }: Mailbox, publicOnly = false) {
    if (removals.read(accountId)) return;
    const account = accounts?.readDefinition(accountId);
    if (account?.definition.folders.some((row) => row.path === folder && (!publicOnly || isPublicMailFolder(row))))
      return account;
  }

  function requireMailboxRevision(input: Mailbox, expectedRevision: string | undefined) {
    const account = configured(input);
    if (!account) throw errors.notFound("邮箱或已选目录");
    if (!expectedRevision) throw errors.invalidInput("此操作需要当前邮箱版本。");
    if (account.revision !== expectedRevision) throw errors.versionConflict(account.revision);
  }
  function serialize<T>(input: Mailbox, run: () => Promise<T>): Promise<T> {
    const key = cachePath(input);
    const task = (writes.get(key)?.task ?? Promise.resolve()).catch(() => undefined).then(run);
    writes.set(key, { accountId: input.accountId, task });
    return task.finally(() => {
      if (writes.get(key)?.task === task) writes.delete(key);
    });
  }
  function write(
    input: Mailbox,
    snapshot: CacheRecord,
    expectedVersion: string | null,
    signal: AbortSignal,
    validate?: () => void,
  ) {
    return writer.serialize(async () => {
      const beforeCommit = () => {
        signal.throwIfAborted();
        removals.assertActive(input.accountId);
        validate?.();
      };
      const source = cachePath(input);
      beforeCommit();
      const result = await files.write(source, Buffer.from(JSON.stringify(snapshot) + "\n"), {
        expectedVersion,
        beforeCommit,
      });
      try {
        const stamp = mailSourceStamp(files, source);
        if (stamp && files.currentVersion(source) === result.version) {
          const rows = await projectMailbox(activeSnapshot(snapshot));
          await saveMailProjection(files, source, "received", stamp, rows);
        }
      } catch {
        // The committed source is authoritative. A later consumer can rebuild the projection.
      }
      return result;
    });
  }

  function noticeId(localMessageId: string) {
    return `ntf-mail-${digest([api.vault.vaultId, files.root, localMessageId])}`;
  }

  function mailboxRoute(accountId: string) {
    const definition = accounts?.readDefinition(accountId)?.definition;
    return definition && (definition.oauth?.route ?? "imap");
  }

  type SyncJob = {
    accountId: string;
    route: ReturnType<typeof mailboxRoute>;
    controller: AbortController;
    waiters: number;
    task: ReturnType<typeof syncMailbox>;
  };
  const jobs = new Map<string, SyncJob>();
  const accountTails = new Map<string, Promise<unknown>>();

  function cancelRetiredRoute(job: SyncJob, route: SyncJob["route"]) {
    if (job.route !== route && !job.controller.signal.aborted)
      job.controller.abort(new MailAccountError("mailbox-changed"));
  }

  api.events.subscribe((event) => {
    if (event.type !== "entity.changed" || !("kind" in event.payload) || event.payload.kind !== "mail-account") return;
    const accountId = event.payload.id;
    if (!accountId) return;
    const route = mailboxRoute(accountId);
    // Renewing a grant can change the revision without retiring the current transport.
    for (const job of jobs.values()) if (job.accountId === accountId) cancelRetiredRoute(job, route);
  });

  async function publishSync(
    input: Mailbox,
    next: CacheRecord,
    before: CacheRecord | null,
    version: string | null,
    signal: AbortSignal,
    assertCurrent: () => void,
    changed: boolean,
  ) {
    if (JSON.stringify(before) !== JSON.stringify(next)) {
      ({ version } = await write(input, next, version, signal, assertCurrent));
      assertCurrent();
      api.events.publish("entity.changed", {
        kind: changed ? "mail-mailbox" : "mail-message",
        id: input.accountId,
        op: "updated",
      });
    }
    const snapshot = activeSnapshot(next);
    const pending = snapshot.pendingNotices;
    if (notify && pending?.length) {
      const failed = [];
      for (const localMessageId of pending) {
        assertCurrent();
        try {
          // oxlint-disable-next-line huhu-scheduling/no-direct-notification-fallback -- 已持久化的收件事件按邮件 ID 递送，手动和计划同步共用。
          notify({ id: noticeId(localMessageId), module: "mail", title: "收到新邮件" });
        } catch {
          failed.push(localMessageId);
        }
      }
      if (failed.length !== pending.length) {
        delete snapshot.pendingNotices;
        if (failed.length) snapshot.pendingNotices = failed;
        await write(input, next, version, signal, assertCurrent);
      }
    }
  }

  async function apiEntries<T extends ApiTransport>(
    input: Mailbox,
    transport: T,
    result: GmailPage | GraphPage,
    binding: string,
    oldEntries: ApiEntry<T>[],
    marked: ReadonlySet<string>,
  ) {
    const old = new Map(oldEntries.map((entry) => [entry.summary.nativeId, entry]));
    const rows = result.initial ? new Map<string, ApiEntry<T>>() : new Map(old);
    for (const row of result.rows) {
      if ("removed" in row) {
        rows.delete(row.id);
        continue;
      }
      const existing = old.get(row.id);
      const localMessageId = nativeMessageId(input, transport, binding, row.id);
      const localRead = existing?.localRead || existing?.summary.readState === "local" || marked.has(localMessageId);
      const state =
        existing?.localUnread && !localRead ? "unread" : row.seen ? "synced" : localRead ? "local" : "unread";
      if (row.bytes && row.receivedAt) {
        const headers = await rootHeaders(row.bytes).catch(() => undefined);
        rows.set(row.id, {
          summary: {
            ...input,
            transport,
            nativeId: row.id,
            localMessageId,
            subject: headers?.getDecoded("Subject")[0]?.value ?? "",
            readState: state,
          },
          source: row.bytes.toString("base64"),
          ...(headers && { publicMail: publicMailHeaders(headers) }),
          ...(localRead && { localRead: true }),
          ...(existing?.localUnread && !localRead && row.seen && { localUnread: true }),
          receivedAt: row.receivedAt,
          cachedAt: existing?.cachedAt ?? new Date().toISOString(),
        });
      } else if (existing) {
        if (!row.seen || localRead) delete existing.localUnread;
        rows.set(row.id, { ...existing, summary: { ...existing.summary, readState: state } });
      }
    }
    let size = 0;
    return [...rows.values()]
      .sort((a, b) => b.receivedAt.localeCompare(a.receivedAt) || a.summary.nativeId.localeCompare(b.summary.nativeId))
      .slice(0, maxCachedMessages)
      .filter((entry) => {
        if (size + entry.source.length > maxCacheSourceChars) return false;
        size += entry.source.length;
        return true;
      });
  }

  async function syncMailbox(input: Mailbox, signal: AbortSignal) {
    signal.throwIfAborted();
    await accounts!.ensureOAuthAccess(input.accountId, signal);
    const generation = accounts!.readDefinition(input.accountId);
    if (!generation?.definition.folders.some(({ path }) => path === input.folder))
      throw new MailAccountError("invalid-selection");
    const assertCurrent = () => {
      signal.throwIfAborted();
      removals.assertActive(input.accountId);
      if (accounts!.readDefinition(input.accountId)?.revision !== generation.revision)
        throw new MailAccountError("mailbox-changed");
    };
    const before = readSnapshot(files, input);
    // A cursor or UIDVALIDITY change is distinct from messages appearing, changing or disappearing.
    const contentChanged = (snapshot: Snapshot) => {
      const previous = visibleMailboxEntries(before.snapshot);
      const current = visibleMailboxEntries(snapshot);
      return (
        previous.length !== current.length ||
        current.some((entry, index) => {
          const old = previous[index]!;
          return old.source !== entry.source || !isDeepStrictEqual(old.summary, entry.summary);
        })
      );
    };
    const marked = readOverrides(files, input.accountId).ids;
    const oldImap = before.record?.format === 1 ? before.record : before.record?.imap;
    const cachedGmail = before.record?.format === 2 ? before.record.gmail : undefined;
    const cachedGraph = before.record?.format === 3 ? before.record.graph : undefined;
    const activeGmail = before.record?.format === 2 && before.record.active === "gmail";
    const activeGraph = before.record?.format === 3 && before.record.active === "graph";
    const activeApi = activeGmail || activeGraph;
    let fallback: z.infer<typeof gmailFallback> | undefined;
    const identity = generation.definition.oauth;
    if (identity && generation.definition.settings.provider === "gmail") {
      const binding = apiBindingId(identity, generation.definition.settings.email);
      const previous = cachedGmail?.binding === binding ? cachedGmail : undefined;
      const cached = new Set(cachedEntries(previous ?? null).map(({ summary }) => summary.nativeId));
      const fetch = accounts!.fetchGmailHistory(
        input.accountId,
        input.folder,
        previous && { cursor: previous.cursor, cached },
        signal,
      );
      const gmail = await fetch?.catch((error: unknown) => {
        if (!(error instanceof GmailHistoryError)) throw error;
        if (error.reason === "gmail-api-account" || error.reason === "gmail-api-unavailable")
          throw new HuhuError("INVALID_INPUT", "无法刷新 Gmail 收件箱", { details: { reason: error.reason } });
        fallback = error.reason;
      });
      if (gmail) {
        const entries = await apiEntries(input, "gmail", gmail, binding, cachedEntries(previous ?? null), marked);
        assertCurrent();
        const carried = new Set(previous?.pendingNotices);
        const arrivals = new Set(gmail.rows.filter((row) => !("removed" in row) && row.added).map(({ id }) => id));
        const pending = entries
          .filter(
            ({ summary, publicMail }) =>
              publicMail &&
              (carried.has(summary.localMessageId) ||
                (notify &&
                  activeGmail &&
                  !gmail.initial &&
                  arrivals.has(summary.nativeId) &&
                  !cached.has(summary.nativeId) &&
                  summary.readState === "unread")),
          )
          .map(({ summary }) => summary.localMessageId);
        const snapshot: GmailSnapshot = {
          cursor: gmail.cursor,
          binding,
          message: entries[0] ?? null,
          history: entries.slice(1),
          ...(gmail.recovery && { recovery: gmail.recovery }),
          ...(pending.length && { pendingNotices: pending }),
        };
        const next: CacheRecord = { format: 2, active: "gmail", gmail: snapshot, ...(oldImap && { imap: oldImap }) };
        const mailboxChanged = Boolean(before.snapshot && (!activeGmail || !previous || gmail.initial));
        await publishSync(input, next, before.record, before.version, signal, assertCurrent, mailboxChanged);
        return {
          message: snapshot.message?.summary ?? null,
          mailboxChanged,
          contentChanged: contentChanged(snapshot),
          sync: snapshotStatus(next),
          more: false,
          idle: undefined,
        };
      }
    }
    if (identity?.route === "graph") {
      const binding = apiBindingId(identity, generation.definition.settings.email);
      const previous = cachedGraph?.binding === binding ? cachedGraph : undefined;
      const oldEntries = cachedEntries(previous ?? null);
      const cached = new Map(
        oldEntries.map(({ summary }) => [summary.nativeId, { seen: summary.readState === "synced" }]),
      );
      const graph = await accounts!
        .fetchGraphDelta(
          input.accountId,
          input.folder,
          previous && {
            cursor: previous.cursor,
            cached,
            progress: previous.progress,
            pending: previous.pending,
            recovery: previous.recovery,
            awaitingDelta: previous.awaitingDelta,
            arrivalWatermark: previous.arrivalWatermark ?? previous.message?.receivedAt,
          },
          signal,
        )
        .catch((error: unknown) => {
          if (!(error instanceof GraphMailError)) throw error;
          const message =
            error.reason === "graph-api-permission"
              ? "Microsoft Graph 拒绝访问收件箱，已同步邮件仍可查看。"
              : "无法刷新 Microsoft Graph 收件箱";
          throw new HuhuError("INVALID_INPUT", message, { details: { reason: error.reason } });
        });
      const observed = new Set(previous?.observedMessageIds);
      if (!previous?.observedMessageIds) {
        // Older snapshots only have retained messages and the original list-ahead marker.
        const previouslyAwaitingDelta = new Set(previous?.awaitingDelta);
        for (const { summary } of oldEntries) {
          if (!previouslyAwaitingDelta.has(summary.nativeId)) observed.add(summary.localMessageId);
        }
      }
      const deferred = new Set(previous?.deferredNoticeIds);
      for (const id of deferred) if (marked.has(id)) deferred.delete(id);
      for (const id of graph.historicalIds) observed.add(nativeMessageId(input, "graph", binding, id));
      for (const id of graph.removedIds) {
        const key = nativeMessageId(input, "graph", binding, id);
        observed.add(key);
        deferred.delete(key);
      }
      if ("progress" in graph) {
        const snapshot: GraphSnapshot = {
          ...(previous ?? { cursor: null, binding, message: null }),
          progress: graph.progress,
          observedMessageIds: [...observed],
        };
        if (deferred.size) snapshot.deferredNoticeIds = [...deferred];
        else delete snapshot.deferredNoticeIds;
        const checkpoint: CacheRecord =
          oldImap && !activeGraph
            ? { format: 3, active: "imap", imap: oldImap, graph: snapshot }
            : { format: 3, active: "graph", graph: snapshot, ...(oldImap && { imap: oldImap }) };
        await write(input, checkpoint, before.version, signal, assertCurrent);
        assertCurrent();
        return {
          message: activeSnapshot(checkpoint).message?.summary ?? null,
          mailboxChanged: false,
          contentChanged: false,
          sync: snapshotStatus(checkpoint),
          more: true,
          idle: undefined,
        };
      }
      const entries = await apiEntries(input, "graph", graph, binding, oldEntries, marked);
      const carried = new Set(previous?.pendingNotices);
      const canNotify = notify && activeGraph && !graph.initial;
      for (const [id, { arrived, seen }] of graph.noticeEvidence) {
        const key = nativeMessageId(input, "graph", binding, id);
        if (seen) deferred.delete(key);
        if (arrived) {
          if (!seen && canNotify && !observed.has(key) && !marked.has(key)) deferred.add(key);
          observed.add(key);
        }
      }
      for (const row of graph.rows) {
        // A MIME source from the independent list is not delta evidence.
        if (!("removed" in row) && (row.confirmed || row.added))
          observed.add(nativeMessageId(input, "graph", binding, row.id));
      }
      const pending: string[] = [];
      for (const {
        summary: { localMessageId, readState },
        publicMail,
      } of entries) {
        if (readState !== "unread") deferred.delete(localMessageId);
        if (!publicMail) continue;
        const ready = canNotify && deferred.delete(localMessageId);
        if (ready || carried.has(localMessageId)) pending.push(localMessageId);
      }
      const retained = new Set([
        ...entries.map(({ summary }) => summary.nativeId),
        ...graph.pending.map(({ id }) => id),
      ]);
      const awaitingDelta = [...graph.awaitingDelta].filter((id) => retained.has(id));
      const snapshot: GraphSnapshot = {
        cursor: graph.cursor,
        binding,
        message: entries[0] ?? null,
        history: entries.slice(1),
        ...(graph.pending.length && { pending: graph.pending }),
        ...(awaitingDelta.length && { awaitingDelta }),
        observedMessageIds: [...observed],
        ...(deferred.size && { deferredNoticeIds: [...deferred] }),
        ...(graph.arrivalWatermark && { arrivalWatermark: graph.arrivalWatermark }),
        ...(graph.recovery && { recovery: graph.recovery }),
        ...(pending.length && { pendingNotices: pending }),
      };
      const next: CacheRecord = { format: 3, active: "graph", graph: snapshot, ...(oldImap && { imap: oldImap }) };
      const mailboxChanged = Boolean(before.snapshot && (!activeGraph || !previous || graph.initial));
      assertCurrent();
      await publishSync(input, next, before.record, before.version, signal, assertCurrent, mailboxChanged);
      return {
        message: snapshot.message?.summary ?? null,
        mailboxChanged,
        contentChanged: contentChanged(snapshot),
        sync: snapshotStatus(next),
        more: graph.pending.length > 0,
        idle: undefined,
      };
    }
    const makeRecord = (snapshot: ImapSnapshot): CacheRecord => {
      if (fallback)
        return { format: 2, active: "imap", imap: snapshot, ...(cachedGmail && { gmail: cachedGmail }), fallback };
      if (cachedGraph) return { format: 3, active: "imap", imap: snapshot, graph: cachedGraph };
      return snapshot;
    };
    let version = before.version;
    let mailboxChanged = false;
    const result = await accounts!.fetchMessages(
      input.accountId,
      input.folder,
      oldImap
        ? {
            uidValidity: oldImap.uidValidity,
            ...(oldImap.through !== undefined && { through: oldImap.through }),
            cached: cachedEntries(oldImap).map(({ summary, source }) => ({
              uid: summary.uid,
              size: summary.pendingBytes ?? Buffer.byteLength(source, "base64"),
            })),
          }
        : undefined,
      async (validity) => {
        assertCurrent();
        mailboxChanged = true;
        if (!activeApi) {
          ({ version } = await write(
            input,
            makeRecord({ format: 1, uidValidity: validity, message: null }),
            version,
            signal,
            assertCurrent,
          ));
          api.events.publish("entity.changed", { kind: "mail-mailbox", id: input.accountId, op: "updated" });
        }
      },
      signal,
    );
    assertCurrent();
    const previous = new Map(
      mailboxChanged ? [] : cachedEntries(oldImap ?? null).map((entry) => [entry.summary.uid, entry]),
    );
    const entries: z.infer<typeof imapEntry>[] = [];
    // Newly observed undated mail in one fetch shares one fallback timestamp.
    // Otherwise processing a later row can make an older UID look newer.
    const observedAt = new Date().toISOString();
    for (const row of result.messages.sort((a, b) => b.uid - a.uid)) {
      const existing = previous.get(row.uid);
      if (row.deleted || entries.length >= maxCachedMessages || (!existing && !row.source && !row.pending)) continue;
      const pendingBytes = row.pending?.bytes ?? (row.source ? undefined : existing?.summary.pendingBytes);
      const source = pendingBytes ? "" : (row.source?.toString("base64") ?? existing!.source);
      const projection = row.pending
        ? publicMailEnvelope(row.pending.envelope)
        : row.source
          ? await readPublicMail(row.source).catch(() => undefined)
          : existing?.publicMail;
      const localMessageId = messageId(input, result.uidValidity, row.uid);
      const localRead = existing?.localRead || existing?.summary.readState === "local" || marked.has(localMessageId);
      const state =
        existing?.localUnread && !localRead ? "unread" : row.seen ? "synced" : localRead ? "local" : "unread";
      entries.push({
        summary: {
          ...input,
          uidValidity: result.uidValidity,
          uid: row.uid,
          localMessageId,
          subject: row.subject,
          transport: "imap",
          readState: state,
          ...(pendingBytes && { pendingBytes }),
        },
        source,
        ...(projection && { publicMail: projection }),
        ...(localRead && { localRead: true }),
        ...(existing?.localUnread && !localRead && row.seen && { localUnread: true }),
        cachedAt: existing?.cachedAt ?? observedAt,
      });
    }
    budgetImapSources(entries);
    assertCurrent();
    const unacknowledged = new Set(mailboxChanged ? [] : oldImap?.pendingNotices);
    const pending = entries
      .filter(({ summary, publicMail }) => {
        if (!publicMail) return false;
        if (unacknowledged.has(summary.localMessageId)) return true;
        return (
          notify &&
          !activeApi &&
          !result.initial &&
          input.folder.toLowerCase() === "inbox" &&
          summary.uid > (oldImap?.through ?? 0) &&
          summary.readState === "unread"
        );
      })
      .map(({ summary }) => summary.localMessageId);
    const snapshot: ImapSnapshot = {
      format: 1,
      uidValidity: result.uidValidity,
      through: result.through,
      message: entries[0] ?? null,
      history: entries.slice(1),
      ...(pending.length && { pendingNotices: pending }),
    };
    const next = makeRecord(snapshot);
    await publishSync(input, next, before.record, version, signal, assertCurrent, activeApi);
    const idle =
      result.canIdle && !result.more && input.folder.toLowerCase() === "inbox"
        ? { folder: input.folder, uidValidity: result.uidValidity, through: result.through }
        : undefined;
    return {
      message: snapshot.message?.summary ?? null,
      mailboxChanged: mailboxChanged || activeApi,
      contentChanged: contentChanged(snapshot),
      sync: snapshotStatus(next),
      more: result.more,
      idle,
    };
  }

  function refresh(input: Mailbox, signal: AbortSignal, expectedRevision?: string) {
    files.assertWritable();
    epoch.signal.throwIfAborted();
    if (!accounts) throw errors.invalidInput("此 Vault 的本机邮箱凭据不可用");
    signal.throwIfAborted();
    if (expectedRevision !== undefined) requireMailboxRevision(input, expectedRevision);
    const key = cachePath(input);
    const route = mailboxRoute(input.accountId);
    let active = jobs.get(key);
    // The committed route can become readable before its account event is published.
    if (active) cancelRetiredRoute(active, route);
    if (!active || active.controller.signal.aborted) {
      const controller = new AbortController();
      const cancelled = AbortSignal.any([controller.signal, lifetime, epoch.signal, removals.signal(input.accountId)]);
      const task = (accountTails.get(input.accountId) ?? Promise.resolve())
        .catch(() => undefined)
        .then(() =>
          serialize(input, () => {
            if (expectedRevision !== undefined) requireMailboxRevision(input, expectedRevision);
            return syncMailbox(input, cancelled);
          }),
        );
      active = { accountId: input.accountId, route, controller, task, waiters: 0 };
      jobs.set(key, active);
      accountTails.set(input.accountId, task);
      const clear = () => {
        if (jobs.get(key)?.task === task) jobs.delete(key);
        if (accountTails.get(input.accountId) === task) accountTails.delete(input.accountId);
      };
      void task.then(clear, clear);
    }
    const job = active;
    job.waiters++;
    return new Promise<Awaited<typeof job.task>>((resolve, reject) => {
      let waiting = true;
      const leave = () => {
        if (!waiting) return;
        waiting = false;
        signal.removeEventListener("abort", abort);
        if (--job.waiters === 0 && jobs.get(key) === job) job.controller.abort();
      };
      const abort = () => {
        leave();
        reject(signal.reason);
      };
      signal.addEventListener("abort", abort, { once: true });
      void job.task.then(
        (result) => {
          leave();
          resolve(result);
        },
        (error: unknown) => {
          leave();
          reject(error);
        },
      );
    });
  }

  function usage(): MailCacheUsage {
    const found = mailCacheFiles(files);
    const index = search.usage();
    return {
      files: found.length,
      bytes: found.reduce((sum, item) => sum + item.bytes, 0),
      indexEntries: index.entries,
      indexBytes: index.bytes,
    };
  }

  function drainCacheWork() {
    return Promise.allSettled([...accountTails.values(), ...[...writes.values()].map(({ task }) => task)]);
  }

  function cacheRevision() {
    return digest(
      mailCacheFiles(files)
        .map(({ relative }) => [relative, files.currentVersion(relative)])
        .sort(),
    );
  }

  async function clearCache(signal: AbortSignal, expectedRevision?: string) {
    files.assertWritable();
    signal.throwIfAborted();
    lifetime.throwIfAborted();
    if (clearing) {
      if (expectedRevision !== undefined) throw errors.invalidInput("邮件缓存正在清理，请读取最新范围。");
      return clearing;
    }
    epoch.abort(errors.invalidInput("邮件缓存正在清理。"));
    clearing = (async () => {
      await drainCacheWork();
      return writer.serialize(async () => {
        lifetime.throwIfAborted();
        if (expectedRevision !== undefined) {
          const current = cacheRevision();
          if (current !== expectedRevision) throw errors.versionConflict(current);
        }
        const found = mailCacheFiles(files);
        const removed = usage();
        const marked = new Map<string, Set<string>>();
        for (const { relative } of found) {
          const content = files.read(relative);
          if (!content) continue;
          let parsed: CacheRecord;
          try {
            parsed = cacheRecord.parse(JSON.parse(content.bytes.toString("utf8")));
          } catch {
            // Corrupt cache is rebuildable and cannot supply a verified local mark.
            continue;
          }
          const entries = allSnapshots(parsed).flatMap(([, snapshot]) => cachedEntries<CacheEntry>(snapshot ?? null));
          const summary = entries[0]?.summary;
          if (
            !summary ||
            cachePath(summary) !== relative ||
            !readSnapshot(files, summary).record ||
            removals.read(summary.accountId)
          )
            continue;
          const ids = marked.get(summary.accountId) ?? new Set<string>();
          for (const id of localReadIds(parsed)) ids.add(id);
          if (ids.size) marked.set(summary.accountId, ids);
        }
        for (const [accountId, ids] of marked) await preserveReadOverrides(files, accountId, ids);
        lifetime.throwIfAborted();
        search.clear();
        clearMailSearchProjections(files);
        for (const { relative } of found) {
          const abs = files.abs(relative);
          if (lstatSync(abs, { throwIfNoEntry: false })?.isFile()) unlinkSync(abs);
          removeMailProjections(files, relative, ["received", "search"]);
        }
        return removed;
      });
    })().finally(() => {
      epoch = new AbortController();
      clearing = undefined;
      if (!lifetime.aborted) api.events.publish("entity.changed", { kind: "mail-cache", id: "all", op: "updated" });
    });
    return clearing;
  }

  api.defineCapability(
    bindCapability(messageCacheDescriptors.cacheUsage, ({ caller }) => {
      authorize(caller, "mail.cache.usage");
      return { ...usage(), ...(!isWorkbenchCaller(caller) && { revision: cacheRevision() }) };
    }),
  );
  api.defineCapability(
    bindCapability(messageCacheDescriptors.cacheClear, (context, input) => {
      const name = messageCacheDescriptors.cacheClear.name;
      authorize(context.caller, name);
      if (!isWorkbenchCaller(context.caller) && !input.expectedRevision)
        throw errors.invalidInput("请先获取邮件缓存范围版本。");
      return once(
        context,
        name,
        input.expectedRevision,
        input,
        () => clearCache(context.signal, input.expectedRevision),
        (data) => data,
        (data) => data,
      );
    }),
  );

  api.defineCapability(
    bindCapability(mailRefreshDescriptor, (context, { expectedRevision, requestId, ...input }) => {
      const { caller, signal } = context;
      authorize(caller, mailRefreshDescriptor.name);
      return once(
        context,
        mailRefreshDescriptor.name,
        requestId,
        { ...input, expectedRevision },
        async () => {
          try {
            if (!isWorkbenchCaller(caller)) requireMailboxRevision(input, expectedRevision);
            const { message, mailboxChanged, sync } = await refresh(input, signal, expectedRevision);
            return { message, mailboxChanged, sync };
          } catch (error) {
            if (!lifetime.aborted && error instanceof MailAccountError && error.code === "oauth-reauthorize")
              api.events.publish("entity.changed", { kind: "mail-account", id: input.accountId, op: "updated" });
            if (error instanceof MailAccountError || error instanceof CredentialError)
              throw new HuhuError("INVALID_INPUT", "无法刷新邮箱目录", { details: { reason: error.code } });
            throw error;
          }
        },
        ({ message, mailboxChanged, sync }) => ({
          messageId: message?.localMessageId ?? null,
          mailboxChanged,
          sync,
          version: files.currentVersion(cachePath(input)),
        }),
        ({ messageId, mailboxChanged, sync, version }) => {
          if (!configured(input)) throw errors.notFound("邮箱或已选目录");
          const cached = readSnapshot(files, input);
          if (cached.version !== version) throw mailUnknown();
          const message = messageId ? findCachedMessage(cached.snapshot, messageId)?.summary : null;
          if (message === undefined) throw mailUnknown();
          return { message, mailboxChanged, sync };
        },
      );
    }),
  );
  api.defineCapability(
    bindCapability(messageCacheDescriptors.syncStatus, ({ caller }, input) => {
      authorize(caller, "mail.sync.status");
      if (!configured(input)) return null;
      const record = readSnapshot(files, input).record;
      return record ? snapshotStatus(record) : null;
    }),
  );
  // Only this owner creates or retires the epoch, queue and writer. Each
  // handler obtains the current epoch at invocation, including after clear.
  const epochSignal = () => epoch.signal;
  registerCachedMessageReaders({
    api,
    accounts,
    lifetime,
    removals,
    epochSignal,
    authorize,
    configured,
    noticeId,
  });
  registerCachedMessageMutations({
    api,
    accounts,
    lifetime,
    removals,
    writer,
    once,
    epochSignal,
    authorize,
    configured,
    requireMailboxRevision,
    serialize,
    write,
  });
  return {
    refresh,
    signal: () => epoch.signal,
    versions: (accountId: string, folders: string[]) =>
      folders.map((folder) => [folder, files.currentVersion(cachePath({ accountId, folder }))] as const),
    async drainAccount(accountId: string) {
      await Promise.allSettled([
        accountTails.get(accountId),
        ...[...writes.values()].filter((entry) => entry.accountId === accountId).map(({ task }) => task),
      ]);
    },
    retireAccount(accountId: string, folders: string[]) {
      files.assertWritable();
      for (const relative of [
        readOverridePath(accountId),
        ...folders.map((folder) => cachePath({ accountId, folder })),
      ]) {
        try {
          unlinkSync(files.abs(relative));
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
        }
        removeMailProjections(files, relative, ["received", "search"]);
      }
    },
    async drain() {
      await Promise.allSettled([drainCacheWork(), clearing]);
    },
  };
}
