import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, expect, test } from "vitest";
import { ScopeRestorePointerJournal } from "../src/engine/sync-scope-restore-journal.js";

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
});
test("新账本恢复只持久化原Ledger previewId和快照身份；重启和其他owner不能把未知重变成新恢复", () => {
  const root = mkdtempSync(path.join(tmpdir(), "huhu-scope-restore-pointer-"));
  dirs.push(root);
  const file = path.join(root, "original.ndjson");
  const pointer = {
    previewId: "11111111-1111-4111-8111-111111111111",
    remote: "https://example.invalid/fixture",
    ref: "refs/huhu/explicit-scope-v1/" + "a".repeat(64),
    commit: "b".repeat(40),
    sourceBookId: "22222222-2222-4222-8222-222222222222",
  };
  const original = new ScopeRestorePointerJournal(file);
  expect(original.track("desktop-A", pointer)).toEqual(pointer);
  const archived = readFileSync(file, "utf8");
  const reopened = new ScopeRestorePointerJournal(file);
  expect(reopened.current("desktop-A")).toEqual(pointer);
  expect(reopened.current("desktop-B")).toBeNull();
  expect(() =>
    reopened.track("desktop-A", { ...pointer, previewId: "33333333-3333-4333-8333-333333333333" }),
  ).toThrow();
  expect(() => reopened.clear("desktop-B", pointer.previewId)).toThrow();
  expect(reopened.track("desktop-A", pointer)).toEqual(pointer);
  expect(readFileSync(file, "utf8")).toBe(archived);
  expect(reopened.clear("desktop-A", pointer.previewId)).toEqual({ cleared: true });
  expect(new ScopeRestorePointerJournal(file).current("desktop-A")).toBeNull();
});
