import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, mkdtempDisposableSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { pathToFileURL } from "node:url";
import { ledgerBusinessDayRange, type LedgerRecord } from "@huhu/contracts";
import { expect, test } from "vitest";
import { ledgerCachePath } from "../src/engine/derived-index.js";
import { bookPath, stateSchema } from "../src/engine/store.js";
import type { AccountsView, Attachment, RecordsPage } from "../src/shared/entries.js";
import { ledgerEngine } from "./fixture.js";

// tsx is a declared dev dependency of @huhu/vault, not of this package.
const vaultRequire = createRequire(createRequire(import.meta.url).resolve("@huhu/vault"));
const loader = pathToFileURL(vaultRequire.resolve("tsx")).href;
const script = path.resolve(import.meta.dirname, "fixtures/crash-ledger-projection.mjs");

test.each(["before", "after"] as const)(
  "真实账本写成功后派生事务 %s 提交进程退出，原转账附件/新账本版本恢复",
  async (phase) => {
    using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-ledger-process-crash-"));
    const root = dir.path;
    const session = (readOnly = false) => ledgerEngine(root, readOnly, undefined, { zone: () => "UTC" });
    const initial = await session();
    let bookId!: string;
    let attachment!: Attachment;
    let transfer!: LedgerRecord;
    try {
      ({ id: bookId } = await initial.call<{ id: string }>("ledger.books.create", {
        name: "Original book",
        defaultCurrency: "CNY",
        firstAccount: { name: "Bank" },
      }));
      const accounts = await initial.call<AccountsView>("ledger.accounts.list", { bookId });
      const second = await initial.call<{ id: string }>("ledger.accounts.create", {
        bookId,
        expectedRevision: accounts.book.revision,
        account: { name: "Cash", type: "wallet", currency: "CNY", labels: { accountTypeId: null, bankId: null } },
        openingMinor: "200",
        effectiveBusinessDate: accounts.businessDate,
      });
      const current = await initial.call<RecordsPage>("ledger.records.list", { bookId });
      transfer = await initial.call<LedgerRecord>("ledger.records.create", {
        bookId,
        expectedRevision: current.book.revision,
        title: "ordinary transfer",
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
      const actual = await initial.call<RecordsPage>("ledger.records.list", { bookId });
      attachment = await initial.call<Attachment>("ledger.attachments.upload", {
        bookId,
        expectedRevision: actual.book.revision,
        recordId: transfer.id,
        recordRevision: actual.rows[0]!.record.revision,
        fileName: "receipt.txt",
        mediaType: "text/plain",
        base64: Buffer.from("ordinary receipt").toString("base64"),
      });
      expect(
        (await initial.call<AccountsView>("ledger.accounts.list", { bookId })).accounts.map((row) => row.balanceMinor),
      ).toEqual(["-75", "275"]);
    } finally {
      await initial.close();
    }
    const cache = path.join(root, ledgerCachePath);
    const source = path.join(root, bookPath(bookId));
    expect(existsSync(cache)).toBe(true);
    const oldSource = readFileSync(source);
    const pid = path.join(root, ".huhu/writer.pid");
    const child = spawnSync(process.execPath, ["--import", loader, script, root, bookId, phase], {
      encoding: "utf8",
      timeout: 15_000,
    });
    expect(child.error).toBeUndefined();
    expect(child.signal).toBeNull();
    expect(child.status, child.stderr).toBe(7);
    expect(child.stdout.trim()).toBe(`ledger-${phase}-actual-source-and-projection`);
    expect(existsSync(pid)).toBe(true);
    const confirmedSource = readFileSync(source);
    expect(confirmedSource.equals(oldSource)).toBe(false);
    expect(stateSchema.parse(JSON.parse(confirmedSource.toString("utf8"))).book.name).toBe("Crash recovered book");
    const diskSnapshot = () =>
      ["", "-journal", "-wal", "-shm"].map((suffix) =>
        existsSync(cache + suffix) ? readFileSync(cache + suffix) : null,
      );
    const interrupted = diskSnapshot();
    const check = async (engine: Awaited<ReturnType<typeof session>>) => {
      const accounts = await engine.call<AccountsView>("ledger.accounts.list", { bookId });
      expect(accounts.book.name).toBe("Crash recovered book");
      expect(accounts.accounts.map((row) => row.balanceMinor)).toEqual(["-75", "275"]);
      const records = await engine.call<RecordsPage>("ledger.records.list", { bookId });
      expect(records.total).toBe(1);
      expect(records.rows[0]?.record).toMatchObject({
        id: transfer.id,
        fromAmountMinor: "75",
        toAmountMinor: "75",
        attachmentIds: [attachment.id],
      });
      expect(await engine.call("ledger.attachments.read", { bookId, attachmentId: attachment.id })).toEqual({
        status: "available",
        attachment,
        base64: Buffer.from("ordinary receipt").toString("base64"),
      });
      expect(readFileSync(source)).toEqual(confirmedSource);
    };
    const viewer = await session(true);
    try {
      await check(viewer);
      expect(diskSnapshot()).toEqual(interrupted);
    } finally {
      await viewer.close();
    }
    const restarted = await session();
    try {
      await check(restarted);
      const current = restarted.vault.files.read(bookPath(bookId))!;
      const db = new DatabaseSync(cache, { readOnly: true });
      try {
        const row = db
          .prepare("SELECT sourceVersion,payload FROM aggregates WHERE bookId=? AND query='accounts'")
          .get(bookId);
        expect(row?.sourceVersion).toBe(current.version);
        expect(JSON.parse(String(row?.payload)).book.name).toBe("Crash recovered book");
      } finally {
        db.close();
      }
    } finally {
      await restarted.close();
    }
    expect(existsSync(pid)).toBe(false);
  },
  30_000,
);
