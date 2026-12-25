import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { AUTOMATION_DATABASE_PATH } from "@huhu/vault";
import { expect, test } from "vitest";
import { baseTime, directory, minute, open } from "./plan-runtime-fixture.js";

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
    const child = spawnSync(process.execPath, ["--import", loader, script, root, planId, phase], {
      encoding: "utf8",
      timeout: 15_000,
    });
    expect(child.error).toBeUndefined();
    expect(child.signal).toBeNull();
    expect(child.status, child.stderr).toBe(7);
    expect(child.stdout.trim()).toBe(`plan-${phase}-actual-suspension`);
    expect(existsSync(pid)).toBe(true);
    expect(existsSync(file + "-journal")).toBe(phase === "before");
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
