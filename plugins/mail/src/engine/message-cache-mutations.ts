import { errors, isWorkbenchCaller } from "@huhu/contracts";
import { bindCapability, CredentialError, type HuhuApi } from "@huhu/kernel";
import type { AccountRemovals } from "./account-removals.js";
import type { openMailAccounts } from "./accounts.js";
import { MailAccountError } from "./discovery.js";
import type { MailDrafts } from "./drafts.js";
import { readPublicMail } from "./public-mail.js";
import { preserveReadOverrides, removeReadOverride } from "./read-overrides.js";
import type { MailIntents } from "./tool-intents.js";
import { messageCacheDescriptors } from "./message-cache-descriptors.js";
import { budgetImapSources, type CacheRecord, type Files, type Mailbox } from "./message-cache-record.js";
import { cachedEntries, findCachedMessage, readSnapshot } from "./message-cache-store.js";

type MutationPorts = {
  api: HuhuApi;
  accounts: ReturnType<typeof openMailAccounts> | undefined;
  lifetime: AbortSignal;
  removals: AccountRemovals;
  writer: Pick<MailDrafts, "serialize">;
  once: MailIntents;
  epochSignal: () => AbortSignal;
  authorize: (caller: string, name: string) => void;
  configured: (
    input: Mailbox,
    publicOnly?: boolean,
  ) => ReturnType<ReturnType<typeof openMailAccounts>["readDefinition"]>;
  requireMailboxRevision: (input: Mailbox, expectedRevision: string | undefined) => void;
  serialize: <T>(input: Mailbox, run: () => Promise<T>) => Promise<T>;
  write: (
    input: Mailbox,
    snapshot: CacheRecord,
    expectedVersion: string | null,
    signal: AbortSignal,
    validate?: () => void,
  ) => ReturnType<Files["write"]>;
};

/** Bind message writes to the service's single serialization/publication port. */
export function registerCachedMessageMutations({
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
}: MutationPorts) {
  const files = api.vault.files;
  api.defineCapability(
    bindCapability(messageCacheDescriptors.download, ({ caller, signal }, input) => {
      if (!isWorkbenchCaller(caller)) throw errors.permissionDenied(messageCacheDescriptors.download.name);
      files.assertWritable();
      const cancelled = AbortSignal.any([signal, lifetime, epochSignal(), removals.signal(input.accountId)]);
      return serialize(input, async () => {
        const stale = { state: "needs-refresh" as const };
        cancelled.throwIfAborted();
        if (!accounts || !configured(input)) return stale;
        await accounts.ensureOAuthAccess(input.accountId, cancelled);
        const generation = configured(input);
        const { record, snapshot, version } = readSnapshot(files, input);
        if (!generation || !record || !snapshot || !("uidValidity" in snapshot)) return stale;
        const entries = cachedEntries(snapshot);
        const entry = entries.find(
          ({ summary, deleted }) => !deleted && summary.localMessageId === input.localMessageId,
        );
        if (!entry) return stale;
        const { uid, uidValidity, pendingBytes } = entry.summary;
        if (!pendingBytes) return { state: "ready" as const };
        const validate = () => {
          cancelled.throwIfAborted();
          if (configured(input)?.revision !== generation.revision) throw new MailAccountError("mailbox-changed");
        };
        try {
          const source = await accounts.downloadMessage(
            input.accountId,
            input.folder,
            { uid, uidValidity, bytes: pendingBytes },
            cancelled,
          );
          validate();
          entry.publicMail = await readPublicMail(source).catch(() => entry.publicMail);
          entry.source = source.toString("base64");
          delete entry.summary.pendingBytes;
          budgetImapSources(entries, input.localMessageId);
          await write(input, record, version, cancelled, validate);
          api.events.publish("entity.changed", { kind: "mail-message", id: input.accountId, op: "updated" });
          return { state: "ready" as const };
        } catch (error) {
          cancelled.throwIfAborted();
          if (error instanceof MailAccountError && error.code === "mailbox-changed") return stale;
          throw errors.invalidInput("未能下载邮件，请检查网络连接或邮箱授权后重试。");
        }
      });
    }),
  );
  api.defineCapability(
    bindCapability(messageCacheDescriptors.messagesMarkUnread, ({ caller, signal }, input) => {
      if (!isWorkbenchCaller(caller)) throw errors.permissionDenied(messageCacheDescriptors.messagesMarkUnread.name);
      files.assertWritable();
      const cancelled = AbortSignal.any([signal, lifetime, epochSignal(), removals.signal(input.accountId)]);
      return serialize(input, async () => {
        cancelled.throwIfAborted();
        const { record, snapshot, version } = readSnapshot(files, input);
        const message = findCachedMessage(snapshot, input.localMessageId);
        const stale = { state: "needs-refresh" as const, remoteSynced: false };
        if (!record || !message || !accounts || !configured(input)) return stale;
        const summary = message.summary;
        let remoteSynced = false;
        if (summary.transport === "imap") {
          try {
            const result = await accounts.markRead(
              input.accountId,
              input.folder,
              summary.uidValidity,
              summary.uid,
              cancelled,
              false,
            );
            if (result === "needs-refresh") return stale;
            remoteSynced = result === "synced";
          } catch (error) {
            if (!(error instanceof CredentialError || error instanceof MailAccountError)) throw error;
          }
        }
        await writer.serialize(() => {
          cancelled.throwIfAborted();
          return removeReadOverride(files, input.accountId, input.localMessageId);
        });
        delete message.localRead;
        if (remoteSynced) delete message.localUnread;
        else message.localUnread = true;
        summary.readState = "unread";
        await write(input, record, version, cancelled);
        api.events.publish("entity.changed", { kind: "mail-message", id: input.accountId, op: "updated" });
        return { state: "unread" as const, remoteSynced };
      });
    }),
  );
  api.defineCapability(
    bindCapability(messageCacheDescriptors.messagesMarkRead, (context, { requestId, expectedRevision, ...input }) => {
      const { caller, signal } = context;
      const name = messageCacheDescriptors.messagesMarkRead.name;
      authorize(caller, name);
      files.assertWritable();
      const cancelled = AbortSignal.any([signal, lifetime, epochSignal(), removals.signal(input.accountId)]);
      cancelled.throwIfAborted();
      return once(
        context,
        name,
        requestId,
        { ...input, expectedRevision },
        () =>
          serialize(input, async () => {
            cancelled.throwIfAborted();
            if (!isWorkbenchCaller(caller)) requireMailboxRevision(input, expectedRevision);
            const { record, snapshot, version } = readSnapshot(files, input);
            const message = findCachedMessage(snapshot, input.localMessageId);
            if (
              !record ||
              !message ||
              !accounts?.readDefinition(input.accountId)?.definition.folders.some(({ path }) => path === input.folder)
            )
              return { state: "needs-refresh" as const, remoteSynced: false };
            if (message.summary.readState === "synced")
              return { state: "synced" as const, remoteSynced: message.summary.transport === "imap" };
            let expectedVersion = version;
            if (message.summary.readState !== "local") {
              await writer.serialize(() => {
                cancelled.throwIfAborted();
                return preserveReadOverrides(files, input.accountId, [input.localMessageId]);
              });
              message.summary.readState = "local";
              delete message.localUnread;
              message.localRead = true;
              expectedVersion = (await write(input, record, version, cancelled)).version;
              api.events.publish("entity.changed", { kind: "mail-message", id: input.accountId, op: "updated" });
            }
            cancelled.throwIfAborted();
            let state: "local" | "synced" | "needs-refresh" = "local";
            try {
              if (!isWorkbenchCaller(caller)) requireMailboxRevision(input, expectedRevision);
              if (message.summary.transport === "imap")
                state = await accounts.markRead(
                  input.accountId,
                  input.folder,
                  message.summary.uidValidity,
                  message.summary.uid,
                  cancelled,
                );
            } catch (error) {
              if (!(error instanceof CredentialError || error instanceof MailAccountError)) throw error;
            }
            cancelled.throwIfAborted();
            if (state === "synced") {
              message.summary.readState = state;
              await write(input, record, expectedVersion, cancelled);
            }
            return { state, remoteSynced: state === "synced" };
          }),
        (data) => data,
        (data) => data,
      );
    }),
  );
}
