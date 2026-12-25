import { randomUUID } from "node:crypto";
import { existsSync, mkdtempDisposableSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { ledgerBusinessDayRange, type LedgerRecord } from "@huhu/contracts";
import { AUTOMATION_DATABASE_PATH, Vault, VaultIndex } from "@huhu/vault";
import { expect, test, vi } from "vitest";
import { withWindowsFileHold } from "../../../packages/vault/test/fixtures/windows-file-hold.js";
import { PlanDatabase } from "../../../plugins/automations/src/engine/plan-database.js";
import { baseTime, minute, open as planRuntime } from "../../../plugins/automations/test/plan-runtime-fixture.js";
import { ledgerEngine } from "../../../plugins/ledger/test/fixture.js";
import { ledgerCachePath } from "../../../plugins/ledger/src/engine/derived-index.js";
import { bookPath, stateSchema } from "../../../plugins/ledger/src/engine/store.js";
import type { AccountsView, Attachment, RecordsPage } from "../../../plugins/ledger/src/shared/entries.js";
import {
  connect as receiptDispatcher,
  file as receiptFile,
  request as originalRequest,
  key as originalKey,
} from "../../../packages/kernel/test/fixtures/receipt-crash-fixture.js";
import { durableFacts, mail, seed } from "../../../plugins/mail/test/fixtures/cache-crash-fixture.js";
import { draftsPath } from "../../../plugins/mail/src/engine/drafts.js";
import { outboxRecordPath } from "../../../plugins/mail/src/engine/outbox-storage.js";

const onWindows = test.skipIf(process.platform !== "win32");
const workspace = (domain: string) => mkdtempDisposableSync(path.join(tmpdir(), `huhu-actual-lock-${domain}-`));

onWindows(
  "Windows真实无共享计划库文件：普通修改明确拒绝，释放后正常暂停与原执行历史恢复",
  async () => {
    using dir = workspace("plan");
    const root = dir.path;
    const initial = await planRuntime(root);
    const { planId } = await initial.create();
    initial.set(baseTime + minute);
    await initial.tick();
    const history = await initial.history(planId);
    expect(history).toMatchObject([{ state: "completed" }]);
    expect(initial.callbacks.execute).toHaveBeenCalledTimes(1);
    await initial.close();
    const source = path.join(root, AUTOMATION_DATABASE_PATH);
    const bytes = readFileSync(source);
    const vault = await Vault.open(root);
    const database = new PlanDatabase(vault.files, () => false);
    try {
      const update = vi.fn(() => undefined);
      await withWindowsFileHold(root, AUTOMATION_DATABASE_PATH, "no-share", () => {
        expect(() => database.write(update)).toThrow(
          expect.objectContaining({
            code: "INTERNAL",
            details: { reason: expect.stringMatching(/^(busy|unreadable)$/) },
          }),
        );
        expect(update).not.toHaveBeenCalled();
      });
      expect(readFileSync(source)).toEqual(bytes);
      expect(
        database.read((conn) => conn.prepare("SELECT suspended FROM plans WHERE plan_id=?").get(planId)?.suspended),
      ).toBe(0);
      database.write((conn) => conn.prepare("UPDATE plans SET suspended=1 WHERE plan_id=?").run(planId));
      expect(
        database.read((conn) => conn.prepare("SELECT suspended FROM plans WHERE plan_id=?").get(planId)?.suspended),
      ).toBe(1);
    } finally {
      database.close();
      await vault.close();
    }
    const reopened = await planRuntime(root, { at: baseTime + minute });
    try {
      await reopened.tick();
      expect(await reopened.history(planId)).toEqual(history);
      expect(reopened.callbacks.execute).not.toHaveBeenCalled();
    } finally {
      await reopened.close();
    }
  },
  30_000,
);

onWindows(
  "Windows真实无共享FTS文件：真实当前内存检索不含旧字节，缓存错误可见且释放后重建",
  async () => {
    using dir = workspace("fts");
    const root = dir.path;
    const cache = ".huhu/cache/search.sqlite";
    const source = path.join(root, "note.md");
    writeFileSync(source, "beforeword ordinary\n");
    const vault = await Vault.open(root, { create: true });
    const first = new VaultIndex(root, vault.files);
    try {
      expect(await first.build()).toBe(true);
      expect(first.searchCacheFailure).toBeUndefined();
      expect(first.query("beforeword").hits).toMatchObject([{ path: "note.md" }]);
      await first.close();
      const persistence = readFileSync(path.join(root, cache));
      writeFileSync(source, "afterword ordinary\n");
      const index = new VaultIndex(root, vault.files);
      try {
        await withWindowsFileHold(root, cache, "no-share", async () => {
          expect(await index.build()).toBe(true);
          expect(index.searchCacheFailure).toBeDefined();
          expect(index.searchIncomplete).toBe(false);
          expect(index.query("beforeword", { allow: () => true }).hits).toEqual([]);
          expect(index.query("afterword", { allow: () => true }).hits).toMatchObject([{ path: "note.md" }]);
        });
        expect(readFileSync(path.join(root, cache))).toEqual(persistence);
        expect(await index.reindex()).toBe(true);
        expect(index.searchCacheFailure).toBeUndefined();
        const disk = new DatabaseSync(path.join(root, cache), { readOnly: true });
        try {
          const rows = disk.prepare("SELECT path, terms FROM corpus ORDER BY path").all();
          expect(rows.map((row) => row.path)).toEqual(["note.md"]);
          expect(rows[0]?.terms).toContain("afterword");
          expect(rows[0]?.terms).not.toContain("beforeword");
        } finally {
          disk.close();
        }
        expect(readFileSync(source, "utf8")).toBe("afterword ordinary\n");
      } finally {
        await index.close();
      }
    } finally {
      await first.close();
      await vault.close();
    }
  },
  30_000,
);

onWindows(
  "Windows真实无共享账本缓存文件：普通账本写入和真实转账附件不依赖缓存，释放后按当前版重建",
  async () => {
    using dir = workspace("ledger");
    const root = dir.path;
    const engine = await ledgerEngine(root, false, undefined, { zone: () => "UTC" });
    try {
      const { id: bookId } = await engine.call<{ id: string }>("ledger.books.create", {
        name: "Original",
        defaultCurrency: "CNY",
        firstAccount: { name: "Bank" },
      });
      const accounts = await engine.call<AccountsView>("ledger.accounts.list", { bookId });
      const second = await engine.call<{ id: string }>("ledger.accounts.create", {
        bookId,
        expectedRevision: accounts.book.revision,
        account: { name: "Cash", type: "wallet", currency: "CNY", labels: { accountTypeId: null, bankId: null } },
        openingMinor: "200",
        effectiveBusinessDate: accounts.businessDate,
      });
      const current = await engine.call<RecordsPage>("ledger.records.list", { bookId });
      const transfer = await engine.call<LedgerRecord>("ledger.records.create", {
        bookId,
        expectedRevision: current.book.revision,
        title: "ordinary",
        intentKey: randomUUID(),
        record: {
          type: "transfer",
          occurredAt: ledgerBusinessDayRange(accounts.businessDate, "UTC").from,
          fromAccountId: accounts.accounts[0]!.id,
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
      const actual = await engine.call<RecordsPage>("ledger.records.list", { bookId });
      const attachment = await engine.call<Attachment>("ledger.attachments.upload", {
        bookId,
        expectedRevision: actual.book.revision,
        recordId: transfer.id,
        recordRevision: actual.rows[0]!.record.revision,
        fileName: "receipt.txt",
        mediaType: "text/plain",
        base64: Buffer.from("receipt bytes").toString("base64"),
      });
      const initial = await engine.call<AccountsView>("ledger.accounts.list", { bookId });
      expect(initial.accounts.map((row) => row.balanceMinor)).toEqual(["-75", "275"]);
      const cache = path.join(root, ledgerCachePath),
        source = path.join(root, bookPath(bookId));
      const oldCache = readFileSync(cache);
      const check = async () => {
        const view = await engine.call<AccountsView>("ledger.accounts.list", { bookId });
        expect(view.book.name).toBe("Updated with cache held");
        expect(view.accounts.map((row) => row.balanceMinor)).toEqual(["-75", "275"]);
        const records = await engine.call<RecordsPage>("ledger.records.list", { bookId });
        expect(records.total).toBe(1);
        expect(records.rows[0]?.record).toMatchObject({ id: transfer.id, attachmentIds: [attachment.id] });
        expect(await engine.call("ledger.attachments.read", { bookId, attachmentId: attachment.id })).toEqual({
          status: "available",
          attachment,
          base64: Buffer.from("receipt bytes").toString("base64"),
        });
      };
      await withWindowsFileHold(root, ledgerCachePath, "no-share", async () => {
        await engine.call("ledger.books.update", {
          bookId,
          expectedRevision: initial.book.revision,
          name: "Updated with cache held",
        });
        await check();
      });
      expect(readFileSync(cache)).toEqual(oldCache);
      const saved = readFileSync(source);
      expect(stateSchema.parse(JSON.parse(saved.toString("utf8"))).book.name).toBe("Updated with cache held");
      await check();
      const disk = new DatabaseSync(cache, { readOnly: true });
      try {
        const row = disk
          .prepare("SELECT sourceVersion,payload FROM aggregates WHERE bookId=? AND query='accounts'")
          .get(bookId);
        expect(row?.sourceVersion).toBe(engine.vault.files.read(bookPath(bookId))?.version);
        expect(JSON.parse(String(row?.payload)).book.name).toBe("Updated with cache held");
      } finally {
        disk.close();
      }
      expect(readFileSync(source)).toEqual(saved);
    } finally {
      await engine.close();
    }
  },
  30_000,
);

onWindows(
  "Windows真实无共享原意图回执文件：受理前明确拒绝、保留原已确认记录、释放后按原键回读",
  async () => {
    using dir = workspace("receipt");
    const root = dir.path;
    const vault = await Vault.open(root, { create: true });
    try {
      const effect = vi.fn(() => ({ done: true as const }));
      const connected = receiptDispatcher(vault, effect);
      const initial = await connected.call("cli", originalRequest);
      expect(initial).toMatchObject({ ok: true, data: { done: true } });
      if (!initial.ok || !initial.opId) throw new Error("missing actual original receipt");
      expect(effect).toHaveBeenCalledTimes(1);
      const receipt = receiptFile(vault),
        bytes = readFileSync(receipt);
      const next = { ...originalRequest, intentKey: "next-ordinary-intent", requestId: "next" };
      await withWindowsFileHold(root, path.relative(root, receipt), "no-share", async () => {
        expect(await connected.call("cli", next)).toMatchObject({
          ok: false,
          error: { details: { outcome: "not-accepted" } },
        });
        const reopenedWhileHeld = receiptDispatcher(vault, effect);
        expect(await reopenedWhileHeld.call("cli", originalRequest)).toMatchObject({
          ok: false,
          error: { details: { outcome: "not-accepted" } },
        });
        expect(effect).toHaveBeenCalledTimes(1);
      });
      expect(readFileSync(receipt)).toEqual(bytes);
      const recovered = receiptDispatcher(vault, effect);
      expect(recovered.readOperation("cli", "cli", originalKey)).toMatchObject({
        ok: true,
        opId: initial.opId,
        data: { state: "completed" },
      });
      expect(await recovered.call("cli", originalRequest)).toMatchObject({ ok: true, data: { done: true } });
      expect(effect).toHaveBeenCalledTimes(1);
      expect(await recovered.call("cli", next)).toMatchObject({ ok: true, data: { done: true } });
      expect(effect).toHaveBeenCalledTimes(2);
      expect(readFileSync(receipt).subarray(0, bytes.length)).toEqual(bytes);
    } finally {
      await vault.close();
    }
  },
  30_000,
);

onWindows(
  "Windows真实禁止删除邮件缓存文件：已读覆盖先持久、拒绝可见，释放后保留草稿原发送事实",
  async () => {
    using dir = workspace("mail");
    const root = dir.path;
    const vault = await Vault.open(root, { create: true });
    try {
      const data = seed(root);
      const paths = [draftsPath, outboxRecordPath(data.intent.operationId)].map((relative) =>
        path.join(root, relative),
      );
      const original = paths.map((file) => readFileSync(file));
      const invoke = mail(vault.files);
      const check = () => {
        const facts = durableFacts(vault.files, data.accountId, data.draftId);
        expect(facts.draft).toMatchObject({ revision: data.revision, draft: data.draft });
        expect(facts.outbox).toEqual([data.intent]);
        expect(facts.marks).toEqual([data.localMessageId]);
        expect(paths.map((file) => readFileSync(file))).toEqual(original);
      };
      expect(await invoke("mail.cache.usage")).toMatchObject({ files: 1 });
      await withWindowsFileHold(root, data.cache, "deny-delete", async (code) => {
        await expect(invoke("mail.cache.clear")).rejects.toMatchObject({ code });
        expect(existsSync(path.join(root, data.cache))).toBe(true);
        check();
      });
      await expect(invoke("mail.cache.clear")).resolves.toMatchObject({ files: 1 });
      expect(await invoke("mail.cache.usage")).toMatchObject({ files: 0 });
      check();
    } finally {
      await vault.close();
    }
  },
  30_000,
);
