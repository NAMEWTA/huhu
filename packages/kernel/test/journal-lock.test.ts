import { mkdtempSync, rmSync, readFileSync, writeFileSync, openSync, appendFileSync } from "node:fs";
import path from "node:path";
import { tmpdir } from "node:os";
import { test, expect, vi, afterEach } from "vitest";
import { OperationReceipts } from "../src/operation-receipts.js";
import { IdempotencyStore } from "../src/idempotency.js";
vi.mock("node:fs", async (importOriginal) => {
  const fs = await importOriginal<typeof import("node:fs")>();
  return { ...fs, openSync: vi.fn(fs.openSync), appendFileSync: vi.fn(fs.appendFileSync) };
});
afterEach(() => {
  vi.clearAllMocks();
});
const locked = () => {
  throw Object.assign(new Error("sharing violation"), { code: "EBUSY" });
};
test("追加歧义后持久意图停写，重开核验原键，损坏不恢复写入", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "intent-"));
  const file = path.join(dir, "journal");
  try {
    const ledger = new OperationReceipts(file);
    const accepted = ledger.claim("a", "x", "key", {}).entry;
    if (accepted.phase !== "accepted") throw new Error();
    vi.mocked(appendFileSync).mockImplementationOnce(locked);
    expect(() => ledger.complete(accepted, "completed", { ok: true, data: 1 })).toThrow(/原意图/);
    expect(() => ledger.claim("a", "x", "new", {})).toThrow();
    expect(appendFileSync).toHaveBeenCalledTimes(2);
    const prior = readFileSync(file, "utf8");
    expect(new OperationReceipts(file).claim("a", "x", "key", {})).toMatchObject({ fresh: false, entry: accepted });
    writeFileSync(file, prior + "broken\n");
    expect(new OperationReceipts(file).available).toBe(false);
    expect(new IdempotencyStore(file).lookup("a", "x", "new", {})).toEqual({ hit: false });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
test.skipIf(process.platform !== "win32")("Windows 只在打开失败时有界探测，绝不重试已开始的 append", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "probe-")),
    file = path.join(dir, "journal");
  try {
    const ledger = new OperationReceipts(file);
    vi.mocked(openSync).mockImplementationOnce(locked).mockImplementationOnce(locked);
    expect(ledger.claim("a", "x", "key", {}).fresh).toBe(true);
    expect(openSync).toHaveBeenCalledTimes(3);
    expect(appendFileSync).toHaveBeenCalledOnce();
    vi.mocked(openSync).mockImplementationOnce(locked).mockImplementationOnce(locked).mockImplementationOnce(locked);
    expect(() => ledger.claim("a", "x", "other", {})).toThrow();
    expect(openSync).toHaveBeenCalledTimes(6);
    expect(appendFileSync).toHaveBeenCalledOnce();
    expect(ledger.available).toBe(false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
