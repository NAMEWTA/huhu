import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { ledgerBusinessDayRange, type LedgerRecord } from "@huhu/contracts";
import { exportPackage, importPackage, OperationLog, readBoundedZip, writeBoundedZip } from "@huhu/vault";
import { afterEach, expect, test, vi } from "vitest";
import {
  exportScopeLedgerBackup,
  ledgerPackageSelection,
  ledgerScopeSelection,
  validateLedgerPackage,
  withLedgerSnapshot,
  type LedgerScopeRestoreGuard,
} from "../src/engine/index.js";
import { attachmentPath, bookPath, indexSchema, stateSchema } from "../src/engine/store.js";
import { backupModules, type BackupPreview, type ExportedBackup } from "../src/shared/backups.js";
import type { Book, BookList } from "../src/shared/books.js";
import type { BudgetOverview } from "../src/shared/budgets.js";
import type { AccountsView, Attachment, RecordsPage } from "../src/shared/entries.js";
import type { ImportPreview } from "../src/shared/imports.js";
import type { Loan, LoanHistory, LoanPayment } from "../src/shared/loans.js";
import type { MergePreview, OffsetPreview } from "../src/shared/reconciliation.js";
import type { Reference } from "../src/shared/references.js";
import { ledgerEngine } from "./fixture.js";
import { buildScopePreview } from "../../versioning/src/engine/sync-scope-preview.js";

const cleanup: Array<() => void | Promise<void>> = [];
afterEach(async () => {
  for (const close of cleanup.splice(0).reverse()) await close();
});
function root() {
  const directory = mkdtempSync(path.join(tmpdir(), "huhu-ledger-backup-"));
  cleanup.push(() => rmSync(directory, { recursive: true, force: true }));
  return directory;
}
async function open(directory = root(), notes = false) {
  const engine = await ledgerEngine(directory, false, undefined, { notes });
  cleanup.push(engine.close);
  return engine;
}
const allModules = [...backupModules];
const limits = {
  archiveBytes: 5 * 1024 * 1024,
  entryBytes: 16 * 1024 * 1024,
  totalBytes: 32 * 1024 * 1024,
  entries: 1024,
};

async function populate(notes = false) {
  const engine = await open(undefined, notes);
  const book = await engine.call<Book>("ledger.books.create", {
    name: "原账本",
    defaultCurrency: "CNY",
    firstAccount: { name: "银行" },
  });
  const ref = { bookId: book.id };
  const accounts = () => engine.call<AccountsView>("ledger.accounts.list", ref);
  const {
    accounts: [account],
    businessDate,
  } = await accounts();
  const version = async () => ({ ...ref, expectedRevision: (await accounts()).book.revision });
  const stamp = ledgerBusinessDayRange(businessDate, "Asia/Taipei").from;
  const { id: tagId } = await engine.call<{ id: string }>("ledger.dictionaries.save", {
    ...(await version()),
    kind: "tag",
    name: "旅行",
  });
  const create = async (type: "expense" | "income", title: string, amountMinor: string) =>
    engine.call<LedgerRecord>("ledger.records.create", {
      ...(await version()),
      title,
      intentKey: randomUUID(),
      record: {
        type,
        accountId: account!.id,
        currency: "CNY",
        amountMinor,
        occurredAt: stamp,
        categoryId: null,
        tagIds: [tagId],
        attachmentIds: [],
        payee: null,
        memo: null,
      },
    });
  const booked = await create("expense", "旅行车票", "12500");
  const offset = [await create("expense", "预付款", "5000"), await create("income", "预付款退回", "5000")];
  const offsetInput = {
    ...(await version()),
    members: offset.map(({ id, revision }) => ({ recordId: id, recordRevision: revision })),
  };
  const preview = await engine.call<OffsetPreview>("ledger.reconciliation.previewOffset", offsetInput);
  await engine.call("ledger.reconciliation.confirmOffset", { ...offsetInput, previewId: preview.previewId });
  const base64 = Buffer.from("small attachment").toString("base64");
  const file = await engine.call<Attachment>("ledger.attachments.upload", {
    ...(await version()),
    recordId: booked.id,
    recordRevision: booked.revision,
    fileName: "ticket.txt",
    mediaType: "text/plain",
    base64,
  });
  await engine.call("ledger.budgets.saveBatch", {
    ...(await version()),
    budgets: [{ definition: { name: "旅费", type: "free", tagIds: [tagId], currency: "CNY", limitMinor: "60000" } }],
  });
  await engine.call("ledger.mappings.save", {
    ...(await version()),
    rules: [{ source: "csv", kind: "account", original: "银行卡", targetId: account!.id }],
  });
  const loan = await engine.call<Loan>("ledger.loans.create", {
    ...(await version()),
    definition: {
      name: "设备",
      principalMinor: "1000",
      annualRatePercent: "0",
      months: 1,
      startOn: "2024-01-31",
      method: "equal-principal",
      currency: "CNY",
      accountId: account!.id,
    },
  });
  const loanHistory = await engine.call<LoanHistory>("ledger.loans.previewHistory", { ...ref, loanId: loan.id });
  const [payment] = await engine.call<LoanPayment[]>("ledger.loans.confirmHistory", {
    ...loanHistory.preview,
    selected: [1],
  });
  return {
    engine,
    book,
    file,
    ref,
    accounts,
    loan,
    base64,
    businessDate,
    account: account!,
    version,
    payment: payment!,
  };
}

test("L9 portable backup remaps financial relationships and preserves outcomes on another Vault", async () => {
  const source = await populate();
  const category = await source.engine.call<{ id: string }>("ledger.dictionaries.save", {
    ...(await source.version()),
    kind: "category",
    name: "家庭保险",
  });
  await source.engine.call("ledger.reports.savePreferences", {
    ...(await source.version()),
    healthCategories: { passiveIncome: [], insurance: [category.id] },
  });
  expect(await source.engine.invoke("ledger.backups.export", { ...source.ref, modules: ["records"] })).toMatchObject({
    ok: false,
    error: { code: "INVALID_INPUT", details: { issues: { missing: ["accounts"] } } },
  });
  const archive = await source.engine.call<ExportedBackup>("ledger.backups.export", {
    ...source.ref,
    modules: allModules,
  });
  const files = readBoundedZip(Buffer.from(archive.base64, "base64"), limits);
  expect(files.has("attachments/" + source.file.id)).toBe(true);

  const directory = root();
  let target = await open(directory);
  const tampered = new Map(files);
  tampered.set("book.json", Buffer.from("{}"));
  expect(
    await target.invoke("ledger.backups.preview", {
      base64: Buffer.from(writeBoundedZip(tampered, limits)).toString("base64"),
    }),
  ).toMatchObject({ ok: false });
  expect(
    await target.invoke("ledger.backups.preview", { base64: Buffer.from("not a ZIP").toString("base64") }),
  ).toMatchObject({ ok: false });
  const preview = await target.call<BackupPreview>("ledger.backups.preview", { base64: archive.base64 });
  expect(preview).toMatchObject({ source: "huhu", counts: { accounts: 1, records: 4, attachments: 1 }, issues: [] });
  expect((await target.call<BookList>("ledger.books.list")).books).toHaveLength(0);
  const confirm = { previewId: preview.previewId, modules: allModules, name: "新账本" };
  const run = OperationLog.prototype.run;
  const failPublication = vi.spyOn(OperationLog.prototype, "run").mockImplementation(function (
    this: OperationLog,
    id,
    kind,
    steps,
    hooks,
  ) {
    return run.call(this, id, kind, steps, {
      ...hooks,
      afterPublish(index, creationPeer) {
        hooks?.afterPublish?.(index, creationPeer);
        if (kind === "ledger-restore" && index === steps.length - 2)
          throw new Error("fixture: interrupt before index publication");
      },
    });
  });
  try {
    expect(await target.invoke("ledger.backups.confirm", confirm)).toMatchObject({
      ok: false,
      error: { code: "WRITE_PARTIAL" },
    });
  } finally {
    failPublication.mockRestore();
  }
  expect((await target.call<BookList>("ledger.books.list")).books).toHaveLength(0);

  const restored = await target.call<Book>("ledger.backups.confirm", confirm);
  expect(restored.id).not.toBe(source.book.id);
  const targetRef = { bookId: restored.id };
  const {
    accounts: [raw],
    dictionary,
  } = await target.call<AccountsView>("ledger.accounts.list", targetRef);
  const restoredCategory = dictionary.find((row) => row.name === "家庭保险");
  expect(restoredCategory).toBeDefined();
  expect(restoredCategory?.id).not.toBe(category.id);
  expect(await target.call("ledger.reports.preferences", targetRef)).toMatchObject({
    healthCategories: { passiveIncome: [], insurance: [restoredCategory?.id] },
  });
  expect(raw?.id).not.toBe(source.account.id);
  expect(raw?.balanceMinor).toBe((await source.accounts()).accounts[0]?.balanceMinor);
  const records = await target.call<RecordsPage>("ledger.records.list", targetRef);
  expect(records.rows.filter(({ offset }) => offset)).toHaveLength(2);
  const ticket = records.rows.find(({ title }) => title === "旅行车票")!;
  expect(ticket.attachments[0]?.id).not.toBe(source.file.id);
  expect(
    await target.call("ledger.attachments.read", { ...targetRef, attachmentId: ticket.attachments[0]!.id }),
  ).toMatchObject({ status: "available", base64: source.base64 });
  expect(
    await target.call<BudgetOverview>("ledger.budgets.list", { ...targetRef, year: source.businessDate.slice(0, 4) }),
  ).toMatchObject({
    budgets: [{ actualMinor: "12500", count: 1 }],
  });
  expect(await target.call("ledger.mappings.list", targetRef)).toMatchObject({ rules: [{ targetId: raw?.id }] });
  const {
    rows: [loan],
  } = await target.call<{ rows: Loan[] }>("ledger.loans.list", targetRef);
  expect(loan?.id).not.toBe(source.loan.id);
  const history = await target.call<LoanHistory>("ledger.loans.previewHistory", { ...targetRef, loanId: loan!.id });
  expect(history.installments[0]).toMatchObject({
    status: "generated",
    recordId: expect.any(String),
    paymentMinor: "1000",
  });

  await target.close();
  target = await open(directory);
  expect(await target.call("ledger.backups.status", { previewId: preview.previewId })).toEqual(restored);
  expect(await target.call("ledger.backups.confirm", confirm)).toEqual(restored);
  expect((await target.call<BookList>("ledger.books.list")).books).toHaveLength(1);
  expect((await source.engine.call<BookList>("ledger.books.list")).books.map(({ id }) => id)).toEqual([source.book.id]);
});

test("L9 full Vault selection excludes journals and can omit ledger attachment bytes and their references", async () => {
  const source = await populate();
  const directory = root();
  const archive = path.join(directory, "vault.zip");
  await withLedgerSnapshot(source.engine.vault.files, () => {
    const selection = ledgerPackageSelection(source.engine.vault.files, false);
    const body = bookPath(source.book.id);
    const attachment = attachmentPath(source.book.id, source.file.id);
    expect(selection.paths).toContain(".huhu/ledger/books.json");
    expect(selection.paths).toContain(body);
    expect(selection.paths).not.toContain(attachment);
    expect(selection.attachmentPaths).toContain(attachment);
    expect(selection.computedFiles.has(body)).toBe(true);
    const full = ledgerPackageSelection(source.engine.vault.files, true);
    expect(full.paths).toContain(attachment);
    expect(full.attachmentPaths).toContain(attachment);
    expect(full.computedFiles.has(body)).toBe(false);
    expect(selection.revision).toMatch(/^[0-9a-f]{64}$/u);
    expect(full.revision).toMatch(/^[0-9a-f]{64}$/u);
    expect(full.revision).not.toBe(selection.revision);
    expect(selection.readSnapshotFile(body)).toEqual(Buffer.from(selection.computedFiles.get(body)!));
    expect(() => selection.readSnapshotFile(attachment)).toThrow();
    const restoredBody = stateSchema.parse(JSON.parse(full.readSnapshotFile(body).toString("utf8")));
    expect(restoredBody.attachments.some(({ id }) => id === source.file.id)).toBe(true);
    expect(full.readSnapshotFile(attachment)).toEqual(source.engine.vault.files.read(attachment)!.bytes);
    return exportPackage(source.engine.vault.root, archive, {
      includeAttachments: false,
      computedFiles: selection.computedFiles,
      includeFile: selection.includeFile,
      verifyFiles: (rows) => selection.verifyFiles(new Map(rows.map(({ path, sha256 }) => [path, sha256]))),
    });
  });
  const targetRoot = path.join(directory, "restored-vault");
  importPackage(archive, targetRoot, { regenerateId: true, validateStaging: validateLedgerPackage });
  const target = await open(targetRoot);
  expect(target.vault.id).not.toBe(source.engine.vault.id);
  expect(target.vault.files.exists(attachmentPath(source.book.id, source.file.id))).toBe(false);
  const state = stateSchema.parse(JSON.parse(target.vault.files.read(bookPath(source.book.id))!.bytes.toString()));
  expect(state.records).toHaveLength(4);
  expect(state.records.every(({ attachmentIds }) => attachmentIds.length === 0)).toBe(true);
  expect(state.budgets).toHaveLength(1);
  expect(state.loanPayments).toHaveLength(1);
});

test("L11 真笔记和贷款期次随合并迁移，恢复保留导入行身份、关联及原期次", async () => {
  const source = await populate(true);
  const { call } = source.engine;
  const note = await call<{ path: string; id: string }>("notes.create", { name: "凭据说明", body: "# 凭据说明" });
  const sourceBudget = (
    await call<BudgetOverview>("ledger.budgets.list", { ...source.ref, year: source.businessDate.slice(0, 4) })
  ).budgets[0]!;
  async function link(owner: Reference["owner"]) {
    return call<Reference>("ledger.references.link", {
      ...(await source.version()),
      owner,
      resource: { kind: "note", path: note.path },
    });
  }
  const bookLink = await link({ kind: "book" });
  const budgetLink = await link({ kind: "budget", id: sourceBudget.id });
  const recordLink = await link({ kind: "record", id: source.payment.recordId });
  const { rows } = await call<RecordsPage>("ledger.records.list", source.ref);
  const generated = rows.find(({ record }) => record.id === source.payment.recordId)!.record;
  const kept = await call<LedgerRecord>("ledger.records.clone", {
    ...(await source.version()),
    recordId: generated.id,
    recordRevision: generated.revision,
  });
  const merge = {
    ...(await source.version()),
    keepRecordId: kept.id,
    members: [generated, kept].map(({ id, revision }) => ({ recordId: id, recordRevision: revision })),
  };
  const preview = await call<MergePreview>("ledger.reconciliation.previewMerge", merge);
  expect(preview.references).toMatchObject({ notes: 1, occurrences: 1, conflictingOccurrences: [] });
  await call("ledger.reconciliation.confirmMerge", { ...merge, previewId: preview.previewId });
  expect(await call("ledger.references.list", { ...source.ref, owner: { kind: "record", id: kept.id } })).toMatchObject(
    {
      rows: [{ id: recordLink.id, status: "available", resource: { documentId: note.id } }],
    },
  );
  const history = await call<LoanHistory>("ledger.loans.previewHistory", { ...source.ref, loanId: source.loan.id });
  expect(history.installments[0]).toMatchObject({ status: "generated", recordId: kept.id });

  const input = {
    source: "csv",
    fileName: "本月账单.csv",
    sourceTimeZone: "Asia/Taipei",
    base64: Buffer.from(
      `日期,事项,金额,类型,账户,交易单号\n${source.businessDate} 12:00:00,文具,6.10,支出,银行,paper-1\n`,
    ).toString("base64"),
  };
  const imported = await call<ImportPreview>("ledger.imports.preview", { ...source.ref, ...input });
  expect(imported.counts.ready).toBe(1);
  await call("ledger.imports.confirm", {
    ...source.ref,
    previewId: imported.previewId,
    expectedRevision: imported.expectedRevision,
    inputDigest: imported.inputDigest,
    mappingRevision: imported.mappingRevision,
    intentKey: randomUUID(),
    selectedRowIds: [imported.rows[0]!.rowId],
  });
  const archive = await call<ExportedBackup>("ledger.backups.export", { ...source.ref, modules: allModules });
  const restore = await call<BackupPreview>("ledger.backups.preview", { base64: archive.base64 });
  expect(restore.warnings).toContainEqual(expect.stringContaining("保留财务笔记与档案关联"));
  const restored = await call<Book>("ledger.backups.confirm", {
    previewId: restore.previewId,
    name: "带关联恢复账本",
    modules: allModules,
  });
  const restoredRef = { bookId: restored.id };
  const restoredBudget = (
    await call<BudgetOverview>("ledger.budgets.list", { ...restoredRef, year: source.businessDate.slice(0, 4) })
  ).budgets[0]!;
  const {
    rows: [restoredLoan],
  } = await call<{ rows: Loan[] }>("ledger.loans.list", restoredRef);
  const restoredHistory = await call<LoanHistory>("ledger.loans.previewHistory", {
    ...restoredRef,
    loanId: restoredLoan!.id,
  });
  expect(await call("ledger.overview.activity", restoredRef)).toMatchObject({
    loans: { count: 1, installments: 1, generated: 1 },
  });
  const paymentRecordId = restoredHistory.installments[0]!.recordId;
  expect(paymentRecordId).toEqual(expect.any(String));
  expect(paymentRecordId).not.toBe(kept.id);
  expect(restoredBudget.id).not.toBe(sourceBudget.id);
  for (const [owner, originalLink] of [
    [{ kind: "book" }, bookLink],
    [{ kind: "budget", id: restoredBudget.id }, budgetLink],
    [{ kind: "record", id: paymentRecordId }, recordLink],
  ] as const) {
    const { rows: references } = await call<{ rows: Reference[] }>("ledger.references.list", { ...restoredRef, owner });
    expect(references).toMatchObject([{ status: "available", resource: { documentId: note.id, path: note.path } }]);
    expect(references[0]!.id).not.toBe(originalLink.id);
  }
  expect((await call<ImportPreview>("ledger.imports.preview", { ...restoredRef, ...input })).counts.imported).toBe(1);
  const copied = await call<RecordsPage>("ledger.records.list", { ...restoredRef, filters: { query: "文具" } });
  expect(copied).toMatchObject({ total: 1, rows: [{ record: { amountMinor: "610" } }] });

  const directory = root();
  const full = path.join(directory, "vault.zip");
  await withLedgerSnapshot(source.engine.vault.files, () => {
    const selection = ledgerPackageSelection(source.engine.vault.files);
    return exportPackage(source.engine.vault.root, full, {
      computedFiles: selection.computedFiles,
      includeFile: selection.includeFile,
      verifyFiles: (rows) => selection.verifyFiles(new Map(rows.map(({ path, sha256 }) => [path, sha256]))),
    });
  });
  const targetRoot = path.join(directory, "restored-vault");
  importPackage(full, targetRoot, { regenerateId: true, validateStaging: validateLedgerPackage });
  const target = await open(targetRoot, true);
  expect(
    await target.call("ledger.references.open", { ...source.ref, owner: { kind: "book" }, referenceId: bookLink.id }),
  ).toMatchObject({
    status: "available",
    resource: { documentId: note.id, path: note.path },
  });
  expect(await target.call("notes.read", { path: note.path })).toMatchObject({ text: "# 凭据说明" });
});

test("真实账本owner的索引和正文投影可由版本预览读取，正文与凭证分别选择、原资料不改", async () => {
  const engine = await open();
  const book = await engine.call<Book>("ledger.books.create", {
    name: "合成范围预览账本",
    defaultCurrency: "CNY",
    firstAccount: { name: "银行" },
  });
  const ref = { bookId: book.id };
  const accounts = () => engine.call<AccountsView>("ledger.accounts.list", ref);
  const first = await accounts();
  const record = await engine.call<LedgerRecord>("ledger.records.create", {
    ...ref,
    expectedRevision: first.book.revision,
    title: "合成普通支出",
    intentKey: randomUUID(),
    record: {
      type: "expense",
      accountId: first.accounts[0]!.id,
      currency: "CNY",
      amountMinor: "1200",
      occurredAt: ledgerBusinessDayRange(first.businessDate, first.zone).from,
      categoryId: null,
      tagIds: [],
      attachmentIds: [],
      payee: null,
      memo: null,
    },
  });
  const file = await engine.call<Attachment>("ledger.attachments.upload", {
    ...ref,
    expectedRevision: (await accounts()).book.revision,
    recordId: record.id,
    recordRevision: record.revision,
    fileName: "fixture.txt",
    mediaType: "text/plain",
    base64: Buffer.from("普通合成凭证").toString("base64"),
  });
  const files = engine.vault.files;
  const index = ".huhu/ledger/books.json";
  const state = bookPath(book.id);
  const attachment = attachmentPath(book.id, file.id);
  const before = [index, state, attachment].map((p) => Buffer.from(files.read(p)!.bytes));
  const mcp = vi.fn(async () => null);
  // Same DTO adapter as the production builtin-engine-registry: use the
  // actual owner snapshot and every computed key, not a fabricated path list.
  const ledger = (includeAttachments: boolean, signal: AbortSignal) =>
    withLedgerSnapshot(files, () => {
      signal.throwIfAborted();
      const owner = ledgerScopeSelection(files, includeAttachments);
      expect(owner.computedFiles.has(index)).toBe(true);
      expect(owner.computedFiles.has(state)).toBe(true);
      expect(indexSchema.parse(JSON.parse(owner.readSnapshotFile(index).toString("utf8"))).restores).toEqual({});
      return {
        revision: owner.revision,
        paths: owner.paths,
        attachmentPaths: owner.attachmentPaths,
        projectedPaths: [...owner.computedFiles.keys()],
      };
    });
  const preview = (includeLedgerRecords: boolean, includeLedgerAttachments: boolean, exclude?: string) =>
    buildScopePreview(
      { includeLedgerRecords, includeLedgerAttachments, includeMcpPortable: false },
      "fixture-config",
      null,
      { remote: "local-owned-fixture", branch: "main", status: "matched" },
      { push: [], skipped: [] },
      (path) => (path === exclude ? "fixture-exact-exclude" : undefined),
      { ledger, mcp },
      new AbortController().signal,
    );
  const defaults = await preview(false, false);
  expect(defaults.planned).toEqual([]);
  expect(defaults.sourceRevisions.ledger).toBeNull();
  const detached = await preview(true, false);
  expect(detached.planned).toEqual([
    expect.objectContaining({ path: index, category: "ledger-records", source: "projection" }),
    expect.objectContaining({ path: state, category: "ledger-records", source: "projection" }),
  ]);
  expect(detached.skipped).toContainEqual({ path: attachment, reason: "账本附件未勾选" });
  const onlyAttachment = await preview(false, true);
  expect(onlyAttachment.planned).toEqual([
    expect.objectContaining({ path: attachment, category: "ledger-attachments", source: "owner-snapshot" }),
  ]);
  const together = await preview(true, true);
  expect(together.planned.map((row) => row.path).sort()).toEqual([index, state, attachment].sort());
  expect(together.planned.find((row) => row.path === index)?.detail).toContain("不含本机恢复回执");
  const excluded = await preview(true, true, attachment);
  expect(excluded.planned.map((row) => row.path)).not.toContain(attachment);
  expect(excluded.notices.join(" ")).toContain("现有排除规则命中本次账本凭证");
  expect(JSON.stringify([detached, onlyAttachment, together, excluded])).not.toContain("普通合成凭证");
  expect([index, state, attachment].map((p) => Buffer.from(files.read(p)!.bytes))).toEqual(before);
  expect(mcp).not.toHaveBeenCalled();
});

test("显式Git账本投影剔除本机操作回执，真实收到的完整/脱附账本只恢复为新账本，不覆盖任何旧账本", async () => {
  const source = await populate();
  const call = source.engine.call;
  const input = {
    source: "csv",
    fileName: "本月账单.csv",
    sourceTimeZone: "Asia/Taipei",
    base64: Buffer.from(
      "日期,事项,金额,类型,账户,交易单号\n" + source.businessDate + " 12:00:00,文具,6.10,支出,银行,scope-paper-1\n",
    ).toString("base64"),
  };
  const preview = await call<ImportPreview>("ledger.imports.preview", { ...source.ref, ...input });
  await call("ledger.imports.confirm", {
    ...source.ref,
    previewId: preview.previewId,
    expectedRevision: preview.expectedRevision,
    inputDigest: preview.inputDigest,
    mappingRevision: preview.mappingRevision,
    intentKey: randomUUID(),
    selectedRowIds: [preview.rows[0]!.rowId],
  });
  const usual = await call<ExportedBackup>("ledger.backups.export", { ...source.ref, modules: allModules });
  const restored = await call<BackupPreview>("ledger.backups.preview", { base64: usual.base64 });
  await call<Book>("ledger.backups.confirm", {
    previewId: restored.previewId,
    name: "本地旧恢复账本",
    modules: allModules,
  });
  const file = bookPath(source.book.id);
  const originalIndex = Buffer.from(source.engine.vault.files.read(".huhu/ledger/books.json")!.bytes);
  const originalState = Buffer.from(source.engine.vault.files.read(file)!.bytes);
  expect(Object.keys(indexSchema.parse(JSON.parse(originalIndex.toString("utf8"))).restores).length).toBeGreaterThan(0);
  const original = stateSchema.parse(JSON.parse(originalState.toString("utf8")));
  expect(original.importReceipts.length).toBeGreaterThan(0);

  const captures = await withLedgerSnapshot(source.engine.vault.files, () => {
    const old = ledgerPackageSelection(source.engine.vault.files, true);
    expect(old.readSnapshotFile(".huhu/ledger/books.json")).toEqual(originalIndex);
    expect(old.readSnapshotFile(file)).toEqual(originalState);
    const full = ledgerScopeSelection(source.engine.vault.files, true);
    const detached = ledgerScopeSelection(source.engine.vault.files, false);
    const capture = (selection: typeof full) => new Map(selection.paths.map((p) => [p, selection.readSnapshotFile(p)]));
    const a = capture(full),
      b = capture(detached);
    for (const files of [a, b]) {
      expect(indexSchema.parse(JSON.parse(files.get(".huhu/ledger/books.json")!.toString("utf8"))).restores).toEqual(
        {},
      );
      const state = stateSchema.parse(JSON.parse(files.get(file)!.toString("utf8")));
      expect(state.importReceipts).toEqual([]);
      expect(state.records.map((r) => r.id)).toEqual(original.records.map((r) => r.id));
    }
    expect(a.has(attachmentPath(source.book.id, source.file.id))).toBe(true);
    expect(b.has(attachmentPath(source.book.id, source.file.id))).toBe(false);
    expect(stateSchema.parse(JSON.parse(b.get(file)!.toString("utf8"))).attachments).toEqual([]);
    return { a, b };
  });
  const target = await open();
  const oldBook = await target.call<Book>("ledger.books.create", {
    name: "目标已有账本",
    defaultCurrency: "CNY",
    firstAccount: { name: "已有账户" },
  });
  const oldBytes = Buffer.from(target.vault.files.read(bookPath(oldBook.id))!.bytes);
  for (const [files, includeAttachments, name] of [
    [captures.a, true, "显式仓库恢复完整"],
    [captures.b, false, "显式仓库恢复脱附"],
  ] as const) {
    const archive = exportScopeLedgerBackup(files, source.book.id, includeAttachments);
    const prior = await target.call<BackupPreview>("ledger.backups.preview", { base64: archive.base64 });
    expect(prior.counts.records).toBe(original.records.length);
    expect(prior.modules.includes("attachments")).toBe(includeAttachments);
    const imported = await target.call<Book>("ledger.backups.confirm", {
      previewId: prior.previewId,
      name,
      modules: prior.modules,
    });
    expect(imported.id).not.toBe(source.book.id);
    expect(imported.id).not.toBe(oldBook.id);
    const state = stateSchema.parse(JSON.parse(target.vault.files.read(bookPath(imported.id))!.bytes.toString("utf8")));
    expect(state.records).toHaveLength(original.records.length);
    expect(state.attachments).toHaveLength(includeAttachments ? 1 : 0);
    if (includeAttachments)
      expect(
        target.vault.files.read(attachmentPath(imported.id, state.attachments[0]!.id))!.bytes.toString("utf8"),
      ).toBe("small attachment");
    expect(target.vault.files.read(bookPath(oldBook.id))!.bytes).toEqual(oldBytes);
  }
  const attachmentOnly = new Map([
    [attachmentPath(source.book.id, source.file.id), captures.a.get(attachmentPath(source.book.id, source.file.id))!],
  ]);
  expect(() => exportScopeLedgerBackup(attachmentOnly, source.book.id, true)).toThrow();
  expect(source.engine.vault.files.read(".huhu/ledger/books.json")!.bytes).toEqual(originalIndex);
  expect(source.engine.vault.files.read(file)!.bytes).toEqual(originalState);
});

test("显式恢复原指针只能以Ledger owner真实历史回执清除，或在同一恢复队列明确取消未提交preview", async () => {
  const source = await populate();
  const archive = await source.engine.call<ExportedBackup>("ledger.backups.export", {
    ...source.ref,
    modules: allModules,
  });
  let guard: LedgerScopeRestoreGuard | undefined;
  const target = await ledgerEngine(root(), false, undefined, {
    scopeRestoreGuard: (current) => {
      guard = current;
      return () => {
        if (guard === current) guard = undefined;
      };
    },
  });
  cleanup.push(target.close);
  const context = {
    caller: "desktop",
    subject: "desktop",
    signal: new AbortController().signal,
    requestId: randomUUID(),
  };
  const current = () => {};
  expect(guard).toBeDefined();
  const cancelled = await target.call<BackupPreview>("ledger.backups.preview", { base64: archive.base64 });
  expect(await guard!(context, cancelled.previewId, "confirmed", current)).toBeNull();
  expect(await target.call("ledger.backups.status", { previewId: cancelled.previewId })).toBeNull();
  // Ordinary second identity must not be able to cancel a still-owned preview.
  await expect(
    guard!({ ...context, subject: "another-desktop" }, cancelled.previewId, "abandon", current),
  ).rejects.toThrow();
  await expect(
    guard!(context, cancelled.previewId, "abandon", () => {
      throw new Error("fixture scope revoked");
    }),
  ).rejects.toThrow();
  expect(await guard!(context, cancelled.previewId, "abandon", current)).toBe("cancelled");
  expect(
    await target.invoke("ledger.backups.confirm", {
      previewId: cancelled.previewId,
      name: "不应恢复",
      modules: allModules,
    }),
  ).toMatchObject({ ok: false });
  expect(await target.call("ledger.backups.status", { previewId: cancelled.previewId })).toBeNull();

  // Both actions are ordinary calls on the exact same owner's preview. Whichever
  // enters the Ledger queue first wins; never report cancelled if a restore did commit.
  const competing = await target.call<BackupPreview>("ledger.backups.preview", { base64: archive.base64 });
  const confirm = target.call<Book>("ledger.backups.confirm", {
    previewId: competing.previewId,
    name: "正常竞争恢复",
    modules: allModules,
  });
  const disposition = guard!(context, competing.previewId, "abandon", current);
  const [finalRestore, finalDisposition] = await Promise.allSettled([confirm, disposition]);
  expect(finalDisposition.status).toBe("fulfilled");
  if (finalDisposition.status !== "fulfilled") throw finalDisposition.reason;
  const actual = await target.call<Book | null>("ledger.backups.status", { previewId: competing.previewId });
  if (finalDisposition.value === "confirmed") {
    expect(finalRestore.status).toBe("fulfilled");
    expect(actual).not.toBeNull();
  } else {
    expect(finalDisposition.value).toBe("cancelled");
    expect(finalRestore.status).toBe("rejected");
    expect(actual).toBeNull();
  }
  const committed = await target.call<BackupPreview>("ledger.backups.preview", { base64: archive.base64 });
  const restored = await target.call<Book>("ledger.backups.confirm", {
    previewId: committed.previewId,
    name: "已确认恢复",
    modules: allModules,
  });
  expect(await guard!(context, committed.previewId, "confirmed", current)).toBe("confirmed");
  expect(await guard!(context, committed.previewId, "abandon", current)).toBe("confirmed");
  expect(
    await target.call<Book>("ledger.backups.confirm", {
      previewId: committed.previewId,
      name: "已确认恢复",
      modules: allModules,
    }),
  ).toEqual(restored);
});
