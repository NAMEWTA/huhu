import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, expect, test } from "vitest";
import { ScopeSendConfirmation, SCOPE_MANIFEST_PATH } from "../src/shared/sync-scope-confirmation.js";
import { ScopeSendJournal } from "../src/engine/sync-scope-journal.js";

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
});
const confirmation = (id: string) =>
  ScopeSendConfirmation.parse({
    id,
    revision: "config",
    remote: "https://example.invalid/fixture",
    ordinaryBranch: "main",
    ref: "refs/huhu/explicit-scope-v1/" + "a".repeat(64),
    previous: null,
    selection: { includeLedgerRecords: true, includeLedgerAttachments: false, includeMcpPortable: false },
    sourceRevisions: { ledger: "b".repeat(64), mcp: null },
    planned: [
      { path: ".huhu/ledger/books.json", category: "ledger-records", source: "owner-snapshot", detail: "fixture" },
    ],
    manifestPath: SCOPE_MANIFEST_PATH,
  });
const first = "11111111-1111-4111-8111-111111111111";
const next = "22222222-2222-4222-8222-222222222222";
const candidate = "c".repeat(40);

test("受理候选先持久收据，重启保持未知与原目标；不得重发或被其他owner读取", () => {
  const root = mkdtempSync(path.join(tmpdir(), "huhu-scope-receipt-"));
  dirs.push(root);
  const file = path.join(root, "receipt.ndjson");
  const original = new ScopeSendJournal(file);
  expect(original.receipt("desktop-A")).toBeNull();
  original.assertCanPrepare();
  const staged = original.stage("desktop-A", confirmation(first), candidate);
  expect(staged.phase).toBe("unknown");
  const bytes = readFileSync(file, "utf8");
  expect(bytes).toContain(candidate);
  expect(bytes).not.toContain("fixture-config");
  expect(bytes).not.toContain(".huhu/ledger/books.json");
  const reopened = new ScopeSendJournal(file);
  expect(reopened.receipt("desktop-A")).toEqual(staged);
  expect(reopened.receipt("desktop-B")).toBeNull();
  expect(() => reopened.assertCanPrepare()).toThrow();
  expect(() => reopened.stage("desktop-A", confirmation(next), candidate)).toThrow();
  expect(readFileSync(file, "utf8")).toBe(bytes);
  const confirmed = reopened.finish("desktop-A", first, "confirmed");
  expect(confirmed.phase).toBe("confirmed");
  const another = new ScopeSendJournal(file);
  another.assertCanPrepare();
  expect(() => another.stage("desktop-A", confirmation(first), candidate)).toThrow();
  expect(another.stage("desktop-A", confirmation(next), "d".repeat(40)).phase).toBe("unknown");
  another.finish("desktop-A", next, "not-sent");
  expect(new ScopeSendJournal(file).receipt("desktop-A")).toMatchObject({ id: next, phase: "not-sent" });
});
