import { randomUUID } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync, truncateSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { ledgerBusinessDayRange, type LedgerRecord } from "@huhu/contracts";
import { afterEach, expect, test, vi } from "vitest";
import { ledgerCachePath } from "../src/engine/derived-index.js";
import { attachmentPath, bookPath, LedgerStore, stateSchema } from "../src/engine/store.js";
import type { Book } from "../src/shared/books.js";
import type { AccountsView, Attachment, RecordsPage } from "../src/shared/entries.js";
import type { ReportView } from "../src/shared/reports.js";
import { ledgerEngine } from "./fixture.js";

const cleanup: (() => void | Promise<void>)[] = [];
afterEach(async () => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  for (const fn of cleanup.splice(0).reverse()) await fn();
});

function inspect<T>(file: string, fn: (db: DatabaseSync) => T) {
  const db = new DatabaseSync(file);
  try {
    return fn(db);
  } finally {
    db.close();
  }
}

async function setup() {
  const root = mkdtempSync(path.join(tmpdir(), "huhu-ledger-projection-"));
  cleanup.push(() => rmSync(root, { recursive: true, force: true }));
  let zone = "UTC";
  const open = async (readOnly = false) => {
    const session = await ledgerEngine(root, readOnly, undefined, { zone: () => zone });
    cleanup.push(session.close);
    return session;
  };
  let engine = await open();
  const { id: bookId } = await engine.call<Book>("ledger.books.create", {
    name: "投影",
    defaultCurrency: "CNY",
    firstAccount: { name: "银行" },
  });
  const accounts = () => engine.call<AccountsView>("ledger.accounts.list", { bookId });
  const version = async () => ({
    bookId,
    expectedRevision: (await engine.call<RecordsPage>("ledger.records.list", { bookId })).book.revision,
  });
  const {
    accounts: [first],
    businessDate: day,
  } = await accounts();
  const second = await engine.call<{ id: string }>("ledger.accounts.create", {
    ...(await version()),
    account: { name: "钱包", type: "wallet", currency: "CNY", labels: { accountTypeId: null, bankId: null } },
    openingMinor: "200",
    effectiveBusinessDate: day,
  });
  const transfer = await engine.call<LedgerRecord>("ledger.records.create", {
    ...(await version()),
    title: "有凭证的转账",
    intentKey: randomUUID(),
    record: {
      type: "transfer",
      occurredAt: ledgerBusinessDayRange(day, zone).from,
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
  const receipts: Attachment[] = [];
  for (const fileName of ["汇出.txt", "汇入.txt"]) {
    const { book, rows } = await engine.call<RecordsPage>("ledger.records.list", { bookId });
    receipts.push(
      await engine.call<Attachment>("ledger.attachments.upload", {
        bookId,
        expectedRevision: book.revision,
        recordId: transfer.id,
        recordRevision: rows[0]!.record.revision,
        fileName,
        mediaType: "text/plain",
        base64: Buffer.from(fileName).toString("base64"),
      }),
    );
  }
  const file = engine.vault.files.abs(ledgerCachePath);
  const source = engine.vault.files.abs(bookPath(bookId));
  const original = readFileSync(source);
  const read = async () => ({
    balances: await accounts(),
    report: await engine.call<ReportView>("ledger.reports.query", { bookId, from: day, to: day, chartDetail: true }),
    activity: await engine.call("ledger.overview.activity", { bookId }),
    receipts: await Promise.all(
      receipts.map(({ id }) => engine.call("ledger.attachments.read", { bookId, attachmentId: id })),
    ),
  });
  const reopen = async (readOnly = false) => {
    await engine.close();
    engine = await open(readOnly);
  };
  rmSync(file);
  await reopen(true);
  const expected = await read();
  expect(expected.balances.accounts.map((row) => row.balanceMinor)).toEqual(["-75", "275"]);
  expect(expected.report.series[0]).toMatchObject({ transferInMinor: "75", transferOutMinor: "75" });
  expect(expected.receipts).toEqual(
    receipts.map((attachment) => ({
      status: "available",
      attachment,
      base64: Buffer.from(attachment.fileName).toString("base64"),
    })),
  );
  expect(existsSync(file)).toBe(false);
  await reopen();
  const verify = async () => {
    expect(await read()).toEqual(expected);
    expect(readFileSync(source).equals(original)).toBe(true);
  };
  return {
    get engine() {
      return engine;
    },
    bookId,
    file,
    source,
    day,
    receipts,
    read,
    verify,
    accounts,
    reopen,
    version,
    setZone: (value: string) => {
      zone = value;
    },
  };
}

const rows = (file: string) =>
  inspect(file, (db) =>
    db
      .prepare(
        "SELECT rowid, vaultId, bookId, sourceVersion, businessDay, timeZone, query FROM aggregates ORDER BY rowid",
      )
      .all(),
  );

test("可写库复用同一版本的内存快照与三类聚合，删索引后从原账本重建", async () => {
  const f = await setup();
  const store = new LedgerStore(f.engine.vault.files, f.engine.events, () => "UTC");
  const before = store.readModel(f.bookId);
  expect(store.snapshot(f.bookId).records).toBe(before.state.records);
  expect(Object.isFrozen(before.state.records[0])).toBe(true);
  await f.verify();
  const cached = rows(f.file);
  expect(cached).toHaveLength(3);
  for (const entry of cached)
    expect(entry).toMatchObject({
      vaultId: f.engine.vault.id,
      bookId: f.bookId,
      sourceVersion: before.sourceVersion,
      timeZone: "UTC",
      businessDay: f.day,
    });
  await f.verify();
  expect(rows(f.file)).toEqual(cached);
  rmSync(f.file);
  await f.verify();
  expect(rows(f.file)).toHaveLength(3);
  const changed = stateSchema.parse(JSON.parse(readFileSync(f.source, "utf8")));
  changed.accounts[0]!.name = "外部更新";
  writeFileSync(f.source, JSON.stringify(changed));
  expect(store.readModel(f.bookId).sourceVersion).not.toBe(before.sourceVersion);
  expect((await f.accounts()).accounts[0]?.name).toBe("外部更新");
  expect(rows(f.file)).toHaveLength(1);
});

test("只读库即使已有可写缓存也不访问索引，附件缺失按原文件报告", async () => {
  const f = await setup();
  await f.verify();
  const bytes = readFileSync(f.file);
  await f.reopen(true);
  const access = vi.spyOn(f.engine.vault.files, "abs");
  await f.verify();
  expect(access.mock.calls.some(([name]) => name.startsWith(".huhu/cache"))).toBe(false);
  expect(readFileSync(f.file).equals(bytes)).toBe(true);
  rmSync(f.engine.vault.files.abs(attachmentPath(f.bookId, f.receipts[0]!.id)));
  expect((await f.read()).receipts).toMatchObject([{ status: "missing" }, { status: "available" }]);
});

test.each([
  ["EROFS", ".huhu/cache"],
  ["EBUSY", ledgerCachePath],
])("%s 介质只读或 Windows 文件句柄占用时从真源计算", async (code, blocked) => {
  const f = await setup();
  const abs = f.engine.vault.files.abs.bind(f.engine.vault.files);
  const access = vi.spyOn(f.engine.vault.files, "abs").mockImplementation((name) => {
    if (name === blocked) throw Object.assign(new Error(code), { code });
    return abs(name);
  });
  await f.verify();
  expect(access).toHaveBeenCalledWith(blocked);
  expect(existsSync(f.file)).toBe(false);
});

test("SQLite 独占锁期间直接回退，锁释放后原缓存仍能复用", async () => {
  const f = await setup();
  await f.verify();
  const cached = rows(f.file);
  const locked = new DatabaseSync(f.file);
  try {
    locked.exec("BEGIN EXCLUSIVE");
    await f.verify();
    expect(locked.isTransaction).toBe(true);
  } finally {
    locked.close();
  }
  await f.verify();
  expect(rows(f.file)).toEqual(cached);
});

test("ENOSPC 在聚合提交时回滚，已成功的账本修改可立即回读且不污染真源", async () => {
  const f = await setup();
  await f.verify();
  const previous = rows(f.file);
  await f.engine.call("ledger.books.update", { ...(await f.version()), name: "满盘前写入" });
  const saved = readFileSync(f.source);
  const exec = DatabaseSync.prototype.exec;
  let failures = 0;
  const fault = vi.spyOn(DatabaseSync.prototype, "exec").mockImplementation(function (this: DatabaseSync, sql) {
    if (sql === "COMMIT") {
      failures++;
      throw Object.assign(new Error("ENOSPC"), { code: "ENOSPC" });
    }
    return exec.call(this, sql);
  });
  const result = await f.read();
  expect(failures).toBe(3);
  expect(result.balances.book.name).toBe("满盘前写入");
  expect(rows(f.file)).toEqual(previous);
  expect(readFileSync(f.source).equals(saved)).toBe(true);
  fault.mockRestore();
  await f.reopen(true);
  expect(await f.read()).toEqual(result);
});

test("崩溃截断、旧 schema、损坏行均从事实重建，未影响票据与余额", async () => {
  const f = await setup();
  await f.verify();
  truncateSync(f.file, 75);
  await f.verify();
  expect(rows(f.file)).toHaveLength(3);
  inspect(f.file, (db) =>
    db.exec("PRAGMA user_version=999; DROP TABLE aggregates; CREATE TABLE aggregates (broken TEXT)"),
  );
  await f.verify();
  expect(rows(f.file)).toHaveLength(3);
  inspect(f.file, (db) => db.exec("UPDATE aggregates SET payload='{}'"));
  await f.verify();
  expect(inspect(f.file, (db) => db.prepare("SELECT rowid FROM aggregates WHERE payload='{}'").all())).toHaveLength(0);
});

test("重启冷开复用原库索引，换库、换账本、切时区或跨业务日均失效", async () => {
  const f = await setup();
  await f.verify();
  const original = rows(f.file);
  await f.reopen();
  await f.verify();
  expect(rows(f.file)).toEqual(original);
  inspect(f.file, (db) =>
    db.exec(
      "UPDATE aggregates SET vaultId='another' WHERE query='accounts'; UPDATE aggregates SET bookId='other' WHERE query='budgetTotals'",
    ),
  );
  await f.verify();
  expect(rows(f.file)).toHaveLength(5);
  f.setZone("Asia/Taipei");
  expect((await f.accounts()).zone).toBe("Asia/Taipei");
  expect(rows(f.file).some((row) => row["timeZone"] === "Asia/Taipei")).toBe(true);
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(Date.now() + 2 * 86_400_000);
  const tomorrow = (await f.accounts()).businessDate;
  expect(tomorrow).not.toBe(f.day);
  expect(rows(f.file).some((row) => row["businessDay"] === tomorrow && row["timeZone"] === "Asia/Taipei")).toBe(true);
});
