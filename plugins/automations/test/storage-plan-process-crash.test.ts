import { forceOwnedCrash } from "../../../tests/fixtures/owned-crash.js";
import { existsSync, readFileSync } from "node:fs";
import { AutomationPlanSummarySchema } from "@huhu/contracts";
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { AUTOMATION_DATABASE_PATH } from "@huhu/vault";
import { expect, test } from "vitest";
import { baseTime, directory, minute, open, request } from "./plan-runtime-fixture.js";

// tsx is a declared dev dependency of @huhu/vault, not of this package.
const vaultRequire = createRequire(createRequire(import.meta.url).resolve("@huhu/vault"));
const loader = pathToFileURL(vaultRequire.resolve("tsx")).href;
const script = path.resolve(import.meta.dirname, "fixtures/crash-plan-db.mjs");

test.each(["before", "after"] as const)(
  "原计划库真实暂停事务 %s 提交退出，恢复原计划及已确认执行不重领",
  async (phase) => {
    const root = directory();
    const file = path.join(root, AUTOMATION_DATABASE_PATH);
    const pid = path.join(root, ".huhu/writer.pid");
    const initial = await open(root);
    const { planId } = await initial.create();
    initial.set(baseTime + minute);
    await initial.tick();
    const history = await initial.history(planId);
    expect(history).toMatchObject([{ state: "completed" }]);
    expect(initial.callbacks.execute).toHaveBeenCalledTimes(1);
    await initial.close();
    expect(existsSync(pid)).toBe(false);
    const original = readFileSync(file);
    const child = await forceOwnedCrash(loader, script, root, [planId, phase], `plan-${phase}-actual-suspension`);
    expect(child.stdout.trim()).toBe(`plan-${phase}-actual-suspension`);
    expect(existsSync(pid)).toBe(true);
    expect(existsSync(file + "-journal")).toBe(phase === "before");
    if (phase === "before") {
      // Verify the actual physical hot rollback journal after the native
      // writer termination and before any reader can trigger recovery.
      const journal = readFileSync(file + "-journal");
      expect(journal.length).toBeGreaterThan(512);
      expect(journal.subarray(0, 8).toString("hex")).toBe("d9d505f920a163d7");
      expect(readFileSync(file).equals(original)).toBe(false);
    }
    // Do not erase or backdate the previous writer. The regular actual Vault
    // and plan runtime reopens the same original database after the process dies.
    const reopened = await open(root, { at: baseTime + minute });
    try {
      const db = reopened.runtime.plans.database;
      expect(
        db.read((conn) => conn.prepare("SELECT suspended FROM plans WHERE plan_id=?").get(planId)?.suspended),
      ).toBe(Number(phase === "after"));
      expect(
        db.read(
          (conn) =>
            conn.prepare("SELECT COUNT(*) as n FROM sqlite_schema WHERE type='index' AND sql IS NOT NULL").get()?.n,
        ),
      ).toBe(22);
      expect(db.read((conn) => conn.prepare("PRAGMA journal_mode").get()?.journal_mode)).toBe("delete");
      await reopened.tick();
      expect(await reopened.history(planId)).toEqual(history);
      expect(reopened.callbacks.execute).not.toHaveBeenCalled();
      expect(existsSync(file + "-wal")).toBe(false);
      expect(existsSync(file + "-journal")).toBe(false);
    } finally {
      await reopened.close();
    }
    expect(existsSync(pid)).toBe(false);
  },
  30_000,
);

test("原计划库未落盘的合法非hot journal 可读，下一笔实际暂停事务提交并清理，重开不重领已确认执行", async () => {
  const root = directory();
  const file = path.join(root, AUTOMATION_DATABASE_PATH);
  const pid = path.join(root, ".huhu/writer.pid");
  const initial = await open(root);
  const { planId } = await initial.create();
  initial.set(baseTime + minute);
  await initial.tick();
  const history = await initial.history(planId);
  expect(history).toMatchObject([{ state: "completed" }]);
  expect(initial.callbacks.execute).toHaveBeenCalledTimes(1);
  await initial.close();
  expect(existsSync(pid)).toBe(false);
  const original = readFileSync(file);
  const child = await forceOwnedCrash(loader, script, root, [planId, "nonhot"], "plan-nonhot-actual-suspension");
  expect(child.stdout.trim()).toBe("plan-nonhot-actual-suspension");
  expect(existsSync(pid)).toBe(true);
  const journal = readFileSync(file + "-journal");
  expect(journal.length).toBeGreaterThan(512);
  expect(journal.subarray(0, 8).toString("hex")).toBe("0000000000000000");
  // The change existed in the terminated process's pager only; the
  // persistent main database has never contained that uncommitted update.
  expect(readFileSync(file)).toEqual(original);

  const reopened = await open(root, { at: baseTime + minute });
  try {
    const db = reopened.runtime.plans.database;
    expect(db.read((conn) => conn.prepare("SELECT suspended FROM plans WHERE plan_id=?").get(planId)?.suspended)).toBe(
      0,
    );
    expect(
      db.read(
        (conn) =>
          conn.prepare("SELECT COUNT(*) as n FROM sqlite_schema WHERE type='index' AND sql IS NOT NULL").get()?.n,
      ),
    ).toBe(22);
    expect(db.read((conn) => conn.prepare("PRAGMA journal_mode").get()?.journal_mode)).toBe("delete");
    await reopened.tick();
    expect(await reopened.history(planId)).toEqual(history);
    expect(reopened.callbacks.execute).not.toHaveBeenCalled();
    expect(existsSync(file + "-wal")).toBe(false);
    // A legal non-hot journal may survive an otherwise read-only transaction.
    // If SQLite retains it, it must still be the same non-hot bytes; actual
    // user writes (not a hand-written unlink) own the subsequent cleanup.
    if (existsSync(file + "-journal")) expect(readFileSync(file + "-journal")).toEqual(journal);
    const current = AutomationPlanSummarySchema.parse(await reopened.call("read", { planId }));
    expect(await reopened.call("pause", request(current))).toMatchObject({
      outcome: "completed",
      plan: { planId, intent: "paused", state: "paused" },
    });
    expect(existsSync(file + "-journal")).toBe(false);
    expect(existsSync(file + "-wal")).toBe(false);
    expect(await reopened.history(planId)).toEqual(history);
  } finally {
    await reopened.close();
  }
  expect(existsSync(pid)).toBe(false);

  const again = await open(root, { at: baseTime + 2 * minute });
  try {
    expect(await again.call("read", { planId })).toMatchObject({ planId, intent: "paused", state: "paused" });
    await again.tick();
    expect(await again.history(planId)).toEqual(history);
    expect(again.callbacks.execute).not.toHaveBeenCalled();
    expect(existsSync(file + "-journal")).toBe(false);
    expect(existsSync(file + "-wal")).toBe(false);
  } finally {
    await again.close();
  }
  expect(existsSync(pid)).toBe(false);
}, 30_000);
