import { createHash, randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { EventBus, type CapabilityDefinition, type HuhuApi } from "@huhu/kernel";
import type { VaultFiles } from "@huhu/vault";
import { AccountRemovals } from "../../src/engine/account-removals.js";
import { draftsPath, MailDrafts, readDraftSnapshot } from "../../src/engine/drafts.js";
import { registerMessageCache } from "../../src/engine/message-cache.js";
import { operationIdFor, OutboxStorage, outboxRecordPath } from "../../src/engine/outbox-storage.js";
import { readOverrides } from "../../src/engine/read-overrides.js";
import { makeMailSearchText } from "../../src/engine/search-text.js";
import { mailIntents } from "../../src/engine/tool-intents.js";

const hash = (...values: unknown[]) => createHash("sha256").update(JSON.stringify(values)).digest("hex");
export function identifiers(accountId: string, draftId: string) {
  return {
    cache: ".huhu/cache/mail/" + hash(accountId, "INBOX") + ".json",
    localMessageId: hash(accountId, "INBOX", "1", 2),
    draftId,
    accountId,
  };
}
export function seed(root: string) {
  const accountId = randomUUID(),
    draftId = randomUUID(),
    revision = randomUUID();
  const names = identifiers(accountId, draftId);
  const now = new Date().toISOString();
  const draft = {
    accountId,
    to: ["one@example.invalid"],
    cc: [],
    bcc: [],
    subject: "ordinary draft",
    body: { type: "doc" },
  };
  const operationId = operationIdFor(draftId, revision);
  const intent = {
    format: 1,
    operationId,
    draftId,
    revision,
    messageId: "<" + randomUUID() + "@example.invalid>",
    claimedAt: now,
    from: "user@example.invalid",
    auth: "password",
    smtp: { host: "example.invalid", security: "tls", port: 465 },
    draft,
    text: "ordinary draft",
    result: null,
  };
  const put = (relative: string, content: unknown) => {
    const absolute = path.join(root, relative);
    mkdirSync(path.dirname(absolute), { recursive: true });
    writeFileSync(absolute, JSON.stringify(content));
  };
  put(draftsPath, { format: 1, drafts: { [draftId]: { revision, updatedAt: now, draft } } });
  put(outboxRecordPath(operationId), intent);
  put(names.cache, {
    format: 1,
    uidValidity: "1",
    through: 2,
    message: {
      summary: {
        transport: "imap",
        folder: "INBOX",
        accountId,
        localMessageId: names.localMessageId,
        uidValidity: "1",
        uid: 2,
        subject: "ordinary cached body",
        readState: "local",
      },
      source: Buffer.from("ordinary refetchable bytes").toString("base64"),
    },
  });
  return { ...names, revision, draft, intent };
}
export function mail(files: VaultFiles) {
  const lifetime = new AbortController().signal;
  const removals = new AccountRemovals(files);
  const drafts = new MailDrafts(files, undefined, lifetime, removals);
  const handlers = new Map<string, CapabilityDefinition>();
  const api = {
    vault: { files },
    events: new EventBus(() => "synthetic-mail-crash"),
    defineCapability(def: CapabilityDefinition) {
      handlers.set(def.name, def);
    },
  } as unknown as HuhuApi;
  // The actual cache handlers only. No accounts, transports, password store,
  // mail worker, remote network or actual send path is initialized.
  registerMessageCache(api, undefined, lifetime, removals, drafts, makeMailSearchText(), mailIntents(undefined));
  return async (name: "mail.cache.usage" | "mail.cache.clear") =>
    handlers.get(name)!.handler({ caller: "desktop", signal: lifetime, requestId: randomUUID() }, { confirm: true });
}
export function durableFacts(files: VaultFiles, accountId: string, draftId: string) {
  return {
    draft: readDraftSnapshot(files).snapshot.drafts[draftId],
    outbox: [...new OutboxStorage(files).records()],
    marks: [...readOverrides(files, accountId).ids],
  };
}
