import { createHash, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, mkdtempDisposableSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { tmpdir } from "node:os";
import { DatabaseSync } from "node:sqlite";
import { ledgerBusinessDayRange } from "@huhu/contracts";
import { EventBus, type CapabilityDefinition, type HuhuApi } from "@huhu/kernel";
import { Vault, VaultFiles } from "@huhu/vault";
import { afterEach, expect, test, vi } from "vitest";
import { ledgerEngine } from "../../../plugins/ledger/test/fixture.js";
import { ledgerCachePath } from "../../../plugins/ledger/src/engine/derived-index.js";
import { bookPath } from "../../../plugins/ledger/src/engine/store.js";
import type { AccountsView } from "../../../plugins/ledger/src/shared/entries.js";
import { AccountRemovals } from "../../../plugins/mail/src/engine/account-removals.js";
import { draftsPath, MailDrafts, readDraftSnapshot } from "../../../plugins/mail/src/engine/drafts.js";
import { registerMessageCache } from "../../../plugins/mail/src/engine/message-cache.js";
import { operationIdFor, OutboxStorage, outboxRecordPath } from "../../../plugins/mail/src/engine/outbox-storage.js";
import { readOverrides } from "../../../plugins/mail/src/engine/read-overrides.js";
import { makeMailSearchText } from "../../../plugins/mail/src/engine/search-text.js";
import { mailIntents } from "../../../plugins/mail/src/engine/tool-intents.js";

const modes = ["writable", "read-only", "media", "EBUSY", "ENOSPC", "interrupted", "restart"];
const fault = vi.hoisted(() => ({ media: "", busy: "" }));
vi.mock("node:fs", async (load) => {
  const fs = await load<typeof import("node:fs")>();
  return {
    ...fs,
    accessSync(file: import("node:fs").PathLike, mode?: number) {
      if (fault.media && file === fault.media && mode === fs.constants.W_OK)
        throw Object.assign(new Error("read-only"), { code: "EROFS" });
      fs.accessSync(file, mode);
    },
    unlinkSync(file: import("node:fs").PathLike) {
      if (fault.busy && file === fault.busy) throw Object.assign(new Error("busy"), { code: "EBUSY" });
      fs.unlinkSync(file);
    },
  };
});
afterEach(() => {
  fault.media = "";
  fault.busy = "";
  vi.restoreAllMocks();
});

test.each(modes)(
  "账本 JSON 与可删投影 · %s",
  async (mode) => {
    using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-book-"));
    const root = dir.path;
    const open = (readOnly = false) => ledgerEngine(root, readOnly, undefined, { zone: () => "UTC" });
    let engine = await open();
    let holder: DatabaseSync | undefined;
    try {
      const { id: bookId, revision } = await engine.call<{ id: string; revision: string }>("ledger.books.create", {
        name: "投影",
        defaultCurrency: "CNY",
        firstAccount: { name: "银行" },
      });
      const accounts = () => engine.call<AccountsView>("ledger.accounts.list", { bookId });
      const {
        accounts: [first],
        businessDate: day,
      } = await accounts();
      const second = await engine.call<{ id: string }>("ledger.accounts.create", {
        bookId,
        expectedRevision: revision,
        account: { name: "钱包", type: "wallet", currency: "CNY", labels: { accountTypeId: null, bankId: null } },
        openingMinor: "200",
        effectiveBusinessDate: day,
      });
      const { book } = await engine.call<{ book: { revision: string } }>("ledger.records.list", { bookId });
      await engine.call("ledger.records.create", {
        bookId,
        expectedRevision: book.revision,
        title: "转账",
        intentKey: randomUUID(),
        record: {
          type: "transfer",
          occurredAt: ledgerBusinessDayRange(day, "UTC").from,
          fromAccountId: first!.id,
          toAccountId: second.id,
          fromCurrency: "CNY",
          toCurrency: "CNY",
          fromAmountMinor: "75",
          toAmountMinor: "75",
          payee: null,
          memo: null,
          categoryId: null,
          tagIds: [],
          attachmentIds: [],
        },
      });
      const source = path.join(root, bookPath(bookId));
      const bytes = readFileSync(source);
      const cache = path.join(root, ledgerCachePath);
      const check = async () => {
        expect((await accounts()).accounts.map((account) => account.balanceMinor)).toEqual(["-75", "275"]);
        expect(readFileSync(source).equals(bytes)).toBe(true);
      };
      await engine.close();
      rmSync(cache, { force: true });
      if (mode === "media") fault.media = path.join(root, ".huhu");
      const readOnly = mode === "read-only" || mode === "media";
      engine = await open(readOnly);
      if (readOnly) {
        expect(existsSync(path.join(root, ".huhu/writer.pid"))).toBe(false);
        expect(engine.vault.stateDir === path.join(root, ".huhu")).toBe(mode !== "media");
      }
      if (mode === "EBUSY") {
        holder = new DatabaseSync(cache);
        holder.exec("BEGIN EXCLUSIVE");
      }
      if (mode === "ENOSPC" || mode === "interrupted") {
        const exec = DatabaseSync.prototype.exec;
        const stop = vi.fn(() => {
          throw Object.assign(new Error(mode), { code: mode });
        });
        const inject = vi.spyOn(DatabaseSync.prototype, "exec").mockImplementation(function (
          this: DatabaseSync,
          sql: string,
        ) {
          if (sql === "COMMIT") stop();
          exec.call(this, sql);
        });
        await check();
        expect(stop).toHaveBeenCalledOnce();
        inject.mockRestore();
      } else await check();
      if (readOnly) expect(existsSync(cache)).toBe(false);
      holder?.close();
      holder = undefined;
      await engine.close();
      fault.media = "";
      engine = await open();
      await check();
      expect(existsSync(cache)).toBe(true);
      rmSync(cache);
      await check();
      expect(existsSync(cache)).toBe(true);
    } finally {
      holder?.close();
      await engine.close();
    }
  },
  30000,
);

function mail(files: VaultFiles, lifetime: AbortSignal) {
  const removals = new AccountRemovals(files);
  const drafts = new MailDrafts(files, undefined, lifetime, removals);
  const handlers = new Map<string, CapabilityDefinition>();
  const api = {
    vault: { files },
    events: new EventBus(() => "test"),
    defineCapability(def: CapabilityDefinition) {
      handlers.set(def.name, def);
    },
  } as unknown as HuhuApi;
  registerMessageCache(api, undefined, lifetime, removals, drafts, makeMailSearchText(), mailIntents(undefined));
  return async (name: string) =>
    handlers.get(name)!.handler({ caller: "desktop", signal: lifetime, requestId: randomUUID() }, { confirm: true });
}

test.each(modes)("清消息缓存保留草稿、原键未知投递与本地已读 · %s", async (mode) => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-messages-"));
  const root = dir.path;
  const readOnly = mode === "read-only" || mode === "media";
  const files = new VaultFiles(root);
  const accountId = randomUUID(),
    draftId = randomUUID(),
    revision = randomUUID(),
    now = new Date().toISOString();
  const draft = { accountId, to: ["one@example.invalid"], cc: [], bcc: [], subject: "draft", body: { type: "doc" } };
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
    text: "draft",
    result: null,
  };
  const put = (rel: string, content: unknown) => {
    const absolute = path.join(root, rel);
    mkdirSync(path.dirname(absolute), { recursive: true });
    writeFileSync(absolute, JSON.stringify(content));
  };
  put(draftsPath, { format: 1, drafts: { [draftId]: { revision, updatedAt: now, draft } } });
  put(outboxRecordPath(operationId), intent);
  const hash = (...values: unknown[]) => createHash("sha256").update(JSON.stringify(values)).digest("hex");
  const folder = "INBOX";
  const localMessageId = hash(accountId, folder, "1", 2);
  const cache = ".huhu/cache/mail/" + hash(accountId, folder) + ".json";
  put(cache, {
    format: 1,
    uidValidity: "1",
    through: 2,
    message: {
      summary: {
        transport: "imap",
        folder,
        accountId,
        localMessageId,
        uidValidity: "1",
        uid: 2,
        subject: "body",
        readState: "local",
      },
      source: Buffer.from("refetchable").toString("base64"),
    },
  });
  const controller = new AbortController();
  if (readOnly) {
    await (await Vault.open(root, { create: true })).close();
    if (mode === "media") fault.media = path.join(root, ".huhu");
    const viewer = await Vault.open(root, { readOnly: true });
    try {
      expect(viewer.stateDir === path.join(root, ".huhu")).toBe(mode !== "media");
      expect(existsSync(path.join(root, ".huhu/writer.pid"))).toBe(false);
      await expect(mail(viewer.files, controller.signal)("mail.cache.clear")).rejects.toMatchObject({
        code: "READ_ONLY_VAULT",
      });
      expect(viewer.files.exists(cache)).toBe(true);
      expect(readDraftSnapshot(viewer.files).snapshot.drafts[draftId]).toMatchObject({ revision, draft });
      expect([...new OutboxStorage(viewer.files).records()]).toEqual([intent]);
    } finally {
      await viewer.close();
    }
    return;
  }
  const call = mail(files, controller.signal);
  expect(await call("mail.cache.usage")).toMatchObject({ files: 1 });
  if (mode === "EBUSY") fault.busy = files.abs(cache);
  if (mode === "ENOSPC")
    vi.spyOn(files, "write").mockRejectedValueOnce(Object.assign(new Error("full"), { code: mode }));
  if (mode === "interrupted") {
    const write = files.write.bind(files);
    vi.spyOn(files, "write").mockImplementationOnce(async (...args) => {
      const result = await write(...args);
      controller.abort(new Error("cancelled"));
      return result;
    });
  }
  const clear = call("mail.cache.clear");
  if (mode === "interrupted") await expect(clear).rejects.toThrow("cancelled");
  else if (mode === "EBUSY" || mode === "ENOSPC") await expect(clear).rejects.toMatchObject({ code: mode });
  else await expect(clear).resolves.toMatchObject({ files: 1 });
  const retained = mode === "interrupted" || mode === "ENOSPC" || mode === "EBUSY";
  expect(files.exists(cache)).toBe(retained);
  expect(existsSync(path.join(root, ".huhu/writer.pid"))).toBe(false);
  fault.busy = "";
  const reopened = new VaultFiles(root);
  const verify = () => {
    expect(readDraftSnapshot(reopened).snapshot.drafts[draftId]).toMatchObject({ revision, draft });
    expect([...new OutboxStorage(reopened).records()]).toEqual([intent]);
  };
  verify();
  const retry = mail(reopened, new AbortController().signal);
  if (retained) await retry("mail.cache.clear");
  expect(await retry("mail.cache.usage")).toMatchObject({ files: 0 });
  expect(readOverrides(reopened, accountId).ids.has(localMessageId)).toBe(true);
  verify();
});
