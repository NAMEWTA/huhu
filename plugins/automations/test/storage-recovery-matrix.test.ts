import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { AUTOMATION_DATABASE_PATH } from "@huhu/vault";
import { expect, test, vi } from "vitest";
import { baseTime, directory, minute, open } from "./plan-runtime-fixture.js";

test.each(["writable", "read-only", "plain", "EBUSY", "ENOSPC", "interrupted", "restart"])(
  "原库计划与执行记录 · %s",
  async (fault) => {
    const root = directory();
    const file = path.join(root, AUTOMATION_DATABASE_PATH);
    if (fault === "plain") {
      const plain = await open(root, { readOnly: true });
      expect(await plain.history()).toEqual([]);
      await expect(plain.create()).rejects.toThrow(
        JSON.stringify({ outcome: "not-accepted", error: { kind: "read-only" } }),
      );
      expect(existsSync(file)).toBe(false);
      expect(existsSync(path.join(plain.vault.stateDir, "automations/automations.sqlite"))).toBe(false);
      return;
    }
    const initial = await open(root);
    const { planId } = await initial.create();
    initial.set(baseTime + minute);
    await initial.tick();
    expect(initial.callbacks.execute).toHaveBeenCalledTimes(1);
    const history = await initial.history(planId);
    expect(history).toMatchObject([{ state: "completed" }]);
    await initial.close();
    const before = readFileSync(file);
    const env = await open(root, { readOnly: fault === "read-only", at: baseTime + minute });
    const database = env.runtime.plans.database;
    expect(
      database.read(
        (db) => db.prepare("SELECT count(*) AS n FROM sqlite_schema WHERE type='index' AND sql IS NOT NULL").get()?.n,
      ),
    ).toBe(22);
    expect(database.read((db) => db.prepare("PRAGMA journal_mode").get()?.journal_mode)).toBe("delete");
    const pause = () =>
      database.write((db) => {
        db.prepare("UPDATE plans SET suspended=1 WHERE plan_id=?").run(planId);
        if (fault === "interrupted") throw new Error("cancelled before commit");
        if (fault === "ENOSPC") throw Object.assign(new Error("full"), { code: fault });
      });
    if (fault === "read-only") {
      expect(() => pause()).toThrow(expect.objectContaining({ code: "READ_ONLY_VAULT" }));
      expect(existsSync(path.join(root, ".huhu/writer.pid"))).toBe(false);
      expect(readFileSync(file).equals(before)).toBe(true);
    } else if (fault === "EBUSY") {
      const holder = new DatabaseSync(file);
      try {
        holder.exec("BEGIN IMMEDIATE");
        expect(pause).toThrow(expect.objectContaining({ details: { reason: "busy" } }));
      } finally {
        holder.close();
      }
    } else if (fault === "ENOSPC" || fault === "interrupted") {
      expect(pause).toThrow(
        expect.objectContaining({ details: { reason: fault === "ENOSPC" ? "disk-full" : "invalid-database" } }),
      );
    } else if (fault === "writable") pause();
    await env.close();
    const restored = await open(root, { at: baseTime + minute });
    expect(
      restored.runtime.plans.database.read(
        (db) => db.prepare("SELECT suspended FROM plans WHERE plan_id=?").get(planId)?.suspended,
      ),
    ).toBe(Number(fault === "writable"));
    await restored.tick();
    expect(await restored.history(planId)).toEqual(history);
    expect(restored.callbacks.execute).not.toHaveBeenCalled();
    expect(existsSync(file + "-wal")).toBe(false);
  },
);

test("同步领取发生重入时只扫描一次，下一次正常心跳仍能领取", async () => {
  const env = await open();
  await env.create();
  const now = env.runtime.plans.now.bind(env.runtime.plans);
  const reenter = vi.fn(() => void env.runtime.tick());
  const clock = vi.spyOn(env.runtime.plans, "now").mockImplementationOnce(() => {
    reenter();
    return now();
  });
  await env.tick();
  expect(reenter).toHaveBeenCalledOnce();
  expect(clock).toHaveBeenCalledOnce();
  clock.mockRestore();
  env.set(baseTime + minute);
  await env.tick();
  expect(env.callbacks.execute).toHaveBeenCalledOnce();
});
