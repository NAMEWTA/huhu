import { errors, HuhuError, isWorkbenchCaller } from "@huhu/contracts";
import { bindCapability, type HuhuApi } from "@huhu/kernel";
import type { z } from "zod";
import { isPublicMailFolder } from "../shared/mail-folder-visibility.js";
import type { sourceMessage } from "../shared/reply-context.js";
import type { AccountRemovals } from "./account-removals.js";
import type { openMailAccounts } from "./accounts.js";
import { parseMessageBody } from "./message-body.js";
import { forwardSource, newTopicRecipients, sourceDigest } from "./prepare-forward.js";
import { prepareReply } from "./prepare-reply.js";
import { loadRemoteImages } from "./remote-images.js";
import { searchableHtml } from "./search-text.js";
import {
  mailLatestMessageDescriptor,
  mailMessageSourceDescriptor,
  messageCacheDescriptors,
} from "./message-cache-descriptors.js";
import { pendingDownload, receivedLocation, type Mailbox } from "./message-cache-record.js";
import { findCachedMessage, readMailboxMetadata, readSnapshot, requireCachedMessage } from "./message-cache-store.js";

type ReaderPorts = {
  api: HuhuApi;
  accounts: ReturnType<typeof openMailAccounts> | undefined;
  lifetime: AbortSignal;
  removals: AccountRemovals;
  epochSignal: () => AbortSignal;
  authorize: (caller: string, name: string) => void;
  configured: (
    input: Mailbox,
    publicOnly?: boolean,
  ) => ReturnType<ReturnType<typeof openMailAccounts>["readDefinition"]>;
  noticeId: (localMessageId: string) => string;
};

/** Bind read/prepare operations once to the service's current cache lifetime. */
export function registerCachedMessageReaders({
  api,
  accounts,
  lifetime,
  removals,
  epochSignal,
  authorize,
  configured,
  noticeId,
}: ReaderPorts) {
  const files = api.vault.files;
  async function prepareRelated<T>(
    input: z.infer<typeof sourceMessage>,
    signal: AbortSignal,
    prepare: (bytes: Buffer, subject: string, sender: string | null, own: string[]) => Promise<T>,
  ) {
    const cancelled = AbortSignal.any([signal, lifetime, epochSignal(), removals.signal(input.accountId)]);
    cancelled.throwIfAborted();
    if (!configured(input)) throw errors.notFound("原邮件所属目录");
    const message = requireCachedMessage(files, input);
    const available = await accounts?.list();
    const sourceAccount = available?.find(({ accountId }) => accountId === input.accountId);
    if (!sourceAccount || !available) throw errors.notFound("原邮件所属邮箱不可用。");
    let seed: T;
    try {
      seed = await prepare(
        Buffer.from(message.source, "base64"),
        message.summary.subject,
        sourceAccount.definition.settings.smtpEnabled ? sourceAccount.accountId : null,
        available.map(({ definition }) => definition.settings.email),
      );
    } catch {
      throw errors.invalidInput("无法解析原邮件。");
    }
    cancelled.throwIfAborted();
    if (requireCachedMessage(files, input).source !== message.source)
      throw errors.notFound("原邮件缓存已变化，请重新打开。");
    return seed;
  }
  api.defineCapability(
    bindCapability(messageCacheDescriptors.notificationsTarget, async ({ caller, signal }, { id }) => {
      authorize(caller, "mail.notifications.target");
      const rows = (await accounts?.list()) ?? [];
      for (const account of rows) {
        signal.throwIfAborted();
        lifetime.throwIfAborted();
        if (
          removals.read(account.accountId) ||
          accounts?.readDefinition(account.accountId)?.revision !== account.revision
        )
          continue;
        for (const folder of account.definition.folders) {
          if (folder.path.toLowerCase() !== "inbox" || !isPublicMailFolder(folder)) continue;
          const { entries } = await readMailboxMetadata(files, { accountId: account.accountId, folder: folder.path });
          signal.throwIfAborted();
          if (
            removals.read(account.accountId) ||
            accounts?.readDefinition(account.accountId)?.revision !== account.revision
          )
            break;
          const entry = entries.find(({ summary }) => noticeId(summary.localMessageId) === id);
          if (entry) return receivedLocation(entry.summary);
        }
      }
      return null;
    }),
  );
  api.defineCapability(
    bindCapability(mailLatestMessageDescriptor, ({ caller }, input) => {
      authorize(caller, mailLatestMessageDescriptor.name);
      const message = configured(input) ? readSnapshot(files, input).snapshot?.message : null;
      return { message: message && !message.deleted ? message.summary : null };
    }),
  );
  api.defineCapability(
    bindCapability(mailMessageSourceDescriptor, ({ caller }, input) => {
      authorize(caller, mailMessageSourceDescriptor.name);
      const message = configured(input)
        ? findCachedMessage(readSnapshot(files, input).snapshot, input.localMessageId)
        : undefined;
      if (!message) return { state: "needs-refresh" as const };
      return pendingDownload(message) ?? { state: "ready" as const, message: message.summary, source: message.source };
    }),
  );
  api.defineCapability(
    bindCapability(messageCacheDescriptors.messagesPrepareReply, ({ caller, signal }, { mode, ...input }) => {
      authorize(caller, "mail.messages.prepareReply");
      return prepareRelated(input, signal, (bytes, subject, _sender, own) =>
        prepareReply(bytes, input, subject, mode, own),
      );
    }),
  );
  api.defineCapability(
    bindCapability(messageCacheDescriptors.messagesPrepareForward, ({ caller, signal }, input) => {
      authorize(caller, "mail.messages.prepareForward");
      return prepareRelated(input, signal, async (bytes, subject, accountId) => {
        const { forward } = await forwardSource(bytes, input, subject);
        return { accountId, subject: `转发：${forward.subject}`.slice(0, 8192), forward };
      });
    }),
  );
  api.defineCapability(
    bindCapability(messageCacheDescriptors.messagesPrepareNewTopic, ({ caller, signal }, input) => {
      authorize(caller, "mail.messages.prepareNewTopic");
      return prepareRelated(input, signal, async (bytes, _subject, accountId, own) => ({
        accountId,
        to: await newTopicRecipients(bytes, own),
      }));
    }),
  );
  for (const [descriptor, publicOnly] of [
    [messageCacheDescriptors.messagesLoadBody, false],
    [messageCacheDescriptors.conversationsLoadBody, true],
  ] as const) {
    api.defineCapability(
      bindCapability(descriptor, async ({ caller, signal }, input) => {
        authorize(caller, descriptor.name);
        const stale = { state: "needs-refresh" } as const;
        if (!configured(input, publicOnly)) return stale;
        const cancelled = AbortSignal.any([signal, lifetime, epochSignal(), removals.signal(input.accountId)]);
        cancelled.throwIfAborted();
        const message = findCachedMessage(readSnapshot(files, input).snapshot, input.localMessageId);
        if (!message) return stale;
        const pending = pendingDownload(message);
        if (pending) return pending;
        const bytes = Buffer.from(message.source, "base64");
        const body = await parseMessageBody(bytes).catch(() => null);
        if (!configured(input, publicOnly)) return stale;
        cancelled.throwIfAborted();
        const current = findCachedMessage(readSnapshot(files, input).snapshot, input.localMessageId);
        if (current?.source !== message.source) return stale;
        if (!body)
          throw new HuhuError("INVALID_INPUT", publicOnly ? "无法解析邮件正文。" : "无法解析邮件正文。仍可查看原文。", {
            details: { reason: "mime" },
          });
        const externalText =
          !isWorkbenchCaller(caller) && body.text === null && body.untrustedHtml
            ? searchableHtml(body.untrustedHtml)
            : body.text;
        return { state: "ready" as const, body: { ...body, text: externalText }, sourceDigest: sourceDigest(bytes) };
      }),
    );
  }
  api.defineCapability(
    bindCapability(
      messageCacheDescriptors.remoteImages,
      async ({ signal }, { sourceDigest: approved, view, ...input }) => {
        const publicOnly = view === "conversation";
        const current = () =>
          configured(input, publicOnly) && findCachedMessage(readSnapshot(files, input).snapshot, input.localMessageId);
        const message = current();
        if (!message || pendingDownload(message)) throw errors.notFound("该邮件已不在当前缓存。");
        const bytes = Buffer.from(message.source, "base64");
        if (sourceDigest(bytes) !== approved) throw errors.invalidInput("邮件正文已变化，请核对后重新加载图片。");
        const cancelled = AbortSignal.any([signal, lifetime, epochSignal(), removals.signal(input.accountId)]);
        cancelled.throwIfAborted();
        const body = await parseMessageBody(bytes);
        const assertCurrent = () => {
          cancelled.throwIfAborted();
          const latest = current();
          if (!latest || latest.source !== message.source)
            throw errors.invalidInput("邮件正文已变化，请核对后重新加载图片。");
        };
        assertCurrent();
        const result = body.untrustedHtml
          ? await loadRemoteImages(body.untrustedHtml, cancelled)
          : { images: [], failed: 0 };
        assertCurrent();
        return result;
      },
    ),
  );
}
