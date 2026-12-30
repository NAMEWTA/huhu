import { DatabaseSync } from "node:sqlite";
import path from "node:path";
import type { BuiltinPlanDefinition } from "@huhu/contracts";
import { AUTOMATION_DATABASE_PATH } from "@huhu/vault";
import { expect, test, vi } from "vitest";
import { durableIO } from "../../../tests/fixtures/durable-vault.js";
import { builtinAction, directory, everyMinute, first, open, second } from "./plan-runtime-fixture.js";

const definitionId = "fixture.prepare";
const builtin: BuiltinPlanDefinition = {
  definitionId,
  actionId: builtinAction.actionId,
  version: "1",
  instanceScope: "object",
  defaults: { trigger: everyMinute, params: {} },
  fixed: {},
  overridable: [],
  operations: ["runNow", "pause"],
};
const targets = [first, second].map((object) => ({ definitionId, object }));

function latch() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

test("同一来源首次登记多对象仅一次业务写入，按输入顺序回执，重开不改版本", durableIO, async () => {
  const root = directory();
  const { scoped, runtime, close } = await open(root, { builtin });
  const writes = vi.spyOn(runtime.plans.database, "write");
  const refs = await scoped.ensureBuiltins(targets);
  expect(writes).toHaveBeenCalledTimes(1);
  expect(refs).toHaveLength(2);
  expect(refs[0]!.planId).not.toBe(refs[1]!.planId);
  expect(await scoped.ensureBuiltin(definitionId, first)).toEqual(refs[0]);
  expect(await scoped.ensureBuiltins([...targets].reverse())).toEqual([...refs].reverse());
  expect(writes).toHaveBeenCalledTimes(1);
  await close();
  const next = await open(root, { builtin });
  const more = vi.spyOn(next.runtime.plans.database, "write");
  expect(await next.scoped.ensureBuiltins(targets)).toEqual(refs);
  expect(more).not.toHaveBeenCalled();
});

test("后一项被拒或清单重复时整组无写入，校验与写入不跨异步事务", async () => {
  const { scoped, runtime } = await open(directory(), { builtin });
  const writes = vi.spyOn(runtime.plans.database, "write");
  await expect(
    scoped.ensureBuiltins([targets[0]!, { definitionId, object: { ...second, id: "unknown" } }]),
  ).rejects.toMatchObject({ code: "PERMISSION_DENIED" });
  await expect(scoped.ensureBuiltins([...targets, targets[0]!])).rejects.toMatchObject({ code: "INVALID_INPUT" });
  expect(writes).not.toHaveBeenCalled();
  expect(scoped.builtins(definitionId)).toEqual([]);
});

test("写入第二项失败时回滚首项，旁路观察与再次登记均无残留", async () => {
  const root = directory();
  const { runtime, scoped } = await open(root, { builtin });
  const plans = runtime.plans.database;
  plans.write((db) =>
    db.exec(`CREATE TEMP TRIGGER fail_second BEFORE INSERT ON main.plans
    WHEN NEW.object_id='second' BEGIN SELECT RAISE(ABORT, 'second rejected'); END`),
  );
  const other = new DatabaseSync(path.join(root, AUTOMATION_DATABASE_PATH), { readOnly: true });
  try {
    const count = () => other.prepare("SELECT count(*) AS n FROM plans").get()?.["n"];
    const during: unknown[] = [];
    plans.write((db) => {
      db.function("observe_count", () => {
        during.push(count());
        return 0;
      });
      db.exec(`CREATE TEMP TRIGGER see_first AFTER INSERT ON main.plans WHEN NEW.object_id='first'
        BEGIN SELECT observe_count(); END`);
    });
    await expect(scoped.ensureBuiltins(targets)).rejects.toMatchObject({ code: "INTERNAL" });
    expect(during).toEqual([0]);
    expect(count()).toBe(0);
    expect(scoped.builtins(definitionId)).toEqual([]);
    plans.write((db) => db.exec("DROP TRIGGER fail_second"));
    expect(await scoped.ensureBuiltins(targets)).toHaveLength(2);
    expect(during).toEqual([0, 0]);
    expect(count()).toBe(2);
    expect(other.prepare("PRAGMA integrity_check").get()).toMatchObject({ integrity_check: "ok" });
    expect(other.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
  } finally {
    other.close();
  }
});

test("校验期间来源被停用，不得以旧绑定写入首项", async () => {
  const { scoped, runtime, callbacks, manager, source } = await open(directory(), { builtin });
  const start = latch(),
    resume = latch();
  callbacks.verifyObject.mockImplementation(async (_, object) => {
    if (object.id === second.id) {
      start.resolve();
      await resume.promise;
    }
    return "allowed" as const;
  });
  const writes = vi.spyOn(runtime.plans.database, "write");
  const pending = scoped.ensureBuiltins(targets);
  await start.promise;
  try {
    await manager.disable(source.id);
  } finally {
    resume.resolve();
  }
  await expect(pending).rejects.toThrow();
  expect(writes).not.toHaveBeenCalled();
});

test("竞争登记复用并发确认的版本且不重复发出注册", async () => {
  const { scoped } = await open(directory(), { builtin });
  const [a, b, c] = await Promise.all([
    scoped.ensureBuiltins(targets),
    scoped.ensureBuiltins([...targets].reverse()),
    scoped.ensureBuiltin(definitionId, first),
  ]);
  expect(a).toEqual([...b].reverse());
  expect(a[0]).toEqual(c);
  expect(scoped.builtins(definitionId)).toHaveLength(2);
});

test("登记另一项时已有计划被暂停，整组回执采用竞争后的版本并保留暂停", async () => {
  const { scoped, runtime } = await open(directory(), { builtin });
  const initial = await scoped.ensureBuiltin(definitionId, first);
  const database = runtime.plans.database;
  const write = database.write.bind(database);
  vi.spyOn(database, "write").mockImplementationOnce((apply) => {
    scoped.configureBuiltins([{ ...initial, intent: "paused" }], { signal: new AbortController().signal });
    return write(apply);
  });
  const refs = await scoped.ensureBuiltins(targets);
  const paused = scoped.builtin(definitionId, first)!.detail;
  expect(paused).toMatchObject({ planId: initial.planId, intent: "paused", state: "paused" });
  expect(paused.revision).not.toBe(initial.revision);
  expect(refs[0]).toEqual({ planId: initial.planId, revision: paused.revision });
  expect(scoped.builtin(definitionId, second)?.detail).toMatchObject(refs[1]!);
  expect(scoped.builtins(definitionId)).toHaveLength(2);
});

test("只读源即使计划齐全也不能申请整组登记，原库保持相同版本", async () => {
  const root = directory();
  const writer = await open(root, { builtin });
  const expected = await writer.scoped.ensureBuiltins(targets);
  await writer.close();
  const reader = await open(root, { builtin, readOnly: true });
  await expect(reader.scoped.ensureBuiltins(targets)).rejects.toMatchObject({ code: "READ_ONLY_VAULT" });
  const after = targets.map(({ object }) => reader.scoped.builtin(definitionId, object)?.detail);
  expect(after).toMatchObject(expected);
});

test("登记等候对象判定时固定清单，不沿用调用方后来修改的对象", async () => {
  const { scoped, callbacks } = await open(directory(), { builtin });
  const start = latch(),
    resume = latch();
  callbacks.verifyObject.mockImplementationOnce(async () => {
    start.resolve();
    await resume.promise;
    return "allowed" as const;
  });
  const inputs = structuredClone(targets);
  const pending = scoped.ensureBuiltins(inputs);
  await start.promise;
  inputs[1]!.object.id = "other";
  resume.resolve();
  const result = await pending;
  expect(scoped.builtin(definitionId, second)?.detail).toMatchObject(result[1]!);
});
