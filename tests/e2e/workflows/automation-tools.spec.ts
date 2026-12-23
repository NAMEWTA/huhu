import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { expect, test, type Page } from "@playwright/test";
import { z } from "zod";
import {
  PlanDetailSchema,
  PlanHistoryPageSchema,
  PlanListPageSchema,
  PlanMutationResultSchema,
  TASK_AUTOMATION_ACTIONS,
  type AccessKeyCreateResult,
  type TaskDto,
} from "../../../packages/contracts/src/index.js";
import { AUTOMATION_DATABASE_PATH } from "../../../packages/vault/src/paths.js";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

const cliPath = path.resolve(import.meta.dirname, "../../../apps/cli/dist/cli.mjs");
const envelope = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), data: z.unknown() }),
  z.object({ ok: z.literal(false), error: z.object({ code: z.string() }) }),
]);
type Invoke = (capability: string, input: Record<string, unknown>) => Promise<z.infer<typeof envelope>>;

async function exercise(page: Page, vault: string, invoke: Invoke, caller: "cli" | "http") {
  const task = await call<TaskDto>(page, "tasks.create", { type: "human", title: "协议验证用普通任务" });
  const prefix = "automations.plans.";
  const allow = (name: string) => call(page, "gateway.update", { capability: prefix + name, exposed: true });
  const send = (name: string, input: Record<string, unknown>) => invoke(prefix + name, input);
  async function data(name: string, input: Record<string, unknown>) {
    const response = await send(name, input);
    if (!response.ok) throw new Error(prefix + name + " 返回 " + response.error.code);
    return response.data;
  }
  await allow("list");
  await allow("read");
  await allow("history");
  const scope = { limit: 20, actionId: TASK_AUTOMATION_ACTIONS.scan, managementKind: "builtin", sourcePlugin: "tasks" };
  const { plans } = PlanListPageSchema.parse(await data("list", scope));
  expect(plans).toHaveLength(1);
  const { planId, revision, owner } = plans[0]!;
  if (owner.scope !== "device") throw new Error("内置 Tasks 扫描应归当前设备");
  const sourceDir = path.join(vault, ".huhu/runtime", owner.machineId, "task-automation");
  function sourceRows() {
    if (!existsSync(sourceDir)) return [];
    return readdirSync(sourceDir)
      .filter((file) => file.endsWith(".json"))
      .map((file) => JSON.parse(readFileSync(path.join(sourceDir, file), "utf8")))
      .filter((row) => row.occurrence.plan.planId === planId);
  }
  const read = async () => PlanDetailSchema.parse(await data("read", { planId }));
  const history = async () => PlanHistoryPageSchema.parse(await data("history", { planId, limit: 20 })).occurrences;
  const reference = (expectedRevision: string) => ({ planId, expectedRevision, intentId: randomUUID() });
  const db = new DatabaseSync(path.join(vault, AUTOMATION_DATABASE_PATH), { readOnly: true });
  try {
    const planRow = () => db.prepare("SELECT revision, payload FROM plans WHERE plan_id = ?").get(planId);
    const occurrences = () =>
      db.prepare("SELECT occurrence_id, operation_ref, revision, state FROM occurrences WHERE plan_id = ?").all(planId);
    const initialRow = planRow();
    expect(initialRow).toMatchObject({ revision });
    const initial = await read();
    expect(initial.action.externalUse).toBe("write");
    expect(initial.policy).toMatchObject({ allowedOperations: [], editableFields: [] });
    const update = { ...reference(revision), patch: { "trigger.every": 30 } };
    expect(await send("update", update)).toMatchObject({ ok: false, error: { code: "CAPABILITY_NOT_EXPOSED" } });
    await allow("update");
    await allow("runNow");
    const writable = await read();
    expect(writable.policy.allowedOperations.sort()).toEqual(["runNow", "update"]);
    expect(writable.policy.editableFields.map(({ path }) => path)).toEqual(["trigger.every"]);
    expect(writable.policy.fixedFields).toContainEqual({
      path: "trigger.unit",
      safeValue: "minutes",
      reason: "默认扫描以分钟计算",
    });
    expect(writable.policy.fieldValues["trigger.every"]).toEqual({ safeValue: 15, source: "default" });
    for (const patch of [{ "trigger.unit": "hours" }, { "trigger.every": 30, "trigger.unit": "hours" }]) {
      expect(await data("update", { ...reference(revision), patch })).toMatchObject({
        outcome: "not-accepted",
        error: { kind: "field-validation", fields: [{ path: "trigger.unit", reason: "fixed" }] },
      });
      expect(planRow()).toEqual(initialRow);
    }
    const saved = PlanMutationResultSchema.parse(await data("update", update));
    if (saved.outcome !== "completed") throw new Error(JSON.stringify(saved));
    expect(saved.plan.planId).toBe(planId);
    const next = saved.plan.revision;
    expect(next).not.toBe(revision);
    const updatedRow = planRow();
    expect(updatedRow).toMatchObject({ revision: next });
    expect((await read()).policy.fieldValues["trigger.every"]).toEqual({ safeValue: 30, source: "override" });
    expect(await data("update", update)).toEqual(saved);
    expect(await data("update", { ...update, patch: { "trigger.every": 60 } })).toMatchObject({
      outcome: "not-accepted",
      error: { kind: "intent-conflict" },
    });
    expect(await data("update", { ...reference(revision), patch: { "trigger.every": 60 } })).toMatchObject({
      outcome: "not-accepted",
      error: { kind: "revision-conflict", currentRevision: next },
    });
    expect(await data("runNow", reference(revision))).toMatchObject({
      outcome: "not-accepted",
      error: { kind: "revision-conflict", currentRevision: next },
    });
    expect(planRow()).toEqual(updatedRow);
    expect(occurrences()).toEqual([]);
    expect(await history()).toEqual([]);
    expect(sourceRows()).toEqual([]);

    const manual = reference(next);
    const admitted = PlanMutationResultSchema.parse(await data("runNow", manual));
    if (admitted.outcome !== "admitted") throw new Error(JSON.stringify(admitted));
    const { occurrenceId, operationRef } = admitted.occurrence;
    expect(admitted.occurrence.createdBy[1]).toBe(caller);
    expect(await data("runNow", manual)).toMatchObject({
      outcome: "admitted",
      occurrence: { occurrenceId, operationRef },
    });
    await expect.poll(history, { timeout: 20_000 }).toMatchObject([
      {
        occurrenceId,
        operationRef,
        phase: "acknowledged",
        state: "no-change",
        timing: { trigger: "manual", intentId: manual.intentId },
      },
    ]);
    expect(occurrences()).toEqual([
      { occurrence_id: occurrenceId, operation_ref: operationRef, revision: next, state: "no-change" },
    ]);
    expect(sourceRows()).toMatchObject([
      {
        occurrence: { occurrenceId, operationRef },
        pending: false,
        receipts: [],
        skipped: [{ taskId: task.id, reason: "not-agent" }],
      },
    ]);
    expect(await call(page, "tasks.automation.receipt", { operationRef })).toMatchObject({
      kind: "scan",
      executions: [],
      createdTaskId: null,
      skipped: [{ taskId: task.id, reason: "not-agent" }],
    });
    expect(await call(page, "tasks.dispatch.list", { taskId: task.id })).toEqual([]);
    expect(await call<TaskDto[]>(page, "tasks.list", {})).toMatchObject([{ id: task.id, version: task.version }]);
    expect(planRow()).toMatchObject({ revision: next });
  } finally {
    db.close();
  }
}

test("私有 huhu call 核对 Tasks 计划权限、修订与幂等发生", async () => {
  test.setTimeout(90_000);
  const { page, vault, close } = await openApp();
  try {
    await engineReady(page);
    await exercise(
      page,
      vault,
      async (name, input) => {
        const args = [cliPath, "call", name, "--vault", vault, "--input-json", JSON.stringify(input), "--json"];
        const { stdout } = await promisify(execFile)(process.execPath, args).catch((error: unknown) => {
          if (error instanceof Error && "stdout" in error && typeof error.stdout === "string" && error.stdout.trim())
            return { stdout: error.stdout };
          throw error;
        });
        return envelope.parse(JSON.parse(stdout));
      },
      "cli",
    );
  } finally {
    await close();
  }
});

test("MCP SDK 工具核对 Tasks 计划权限、修订与幂等发生", async () => {
  test.setTimeout(90_000);
  const { page, vault, close } = await openApp({}, withPluginChoices({ mcp: true }));
  try {
    await engineReady(page);
    const key = await call<AccessKeyCreateResult>(page, "access.keys.create", {
      name: "合成计划工具验证",
      purpose: "tool",
    });
    await call(page, "gateway.mcp.update", { enabled: true });
    const resolve = createRequire(cliPath).resolve;
    const { Client } = await import(pathToFileURL(resolve("@modelcontextprotocol/sdk/client/index.js")).href);
    const { StreamableHTTPClientTransport } = await import(
      pathToFileURL(resolve("@modelcontextprotocol/sdk/client/streamableHttp.js")).href
    );
    const client = new Client({ name: "huhu-automation-tools", version: "1" });
    try {
      const endpoint = await page.evaluate(async () => (await window.huhuHost!.engine()).baseUrl);
      await client.connect(
        new StreamableHTTPClientTransport(new URL("/mcp", endpoint), {
          requestInit: { headers: { authorization: "Bearer " + key.token } },
        }),
      );
      await exercise(
        page,
        vault,
        async (name, input) => {
          const result = await client.callTool({ name: name.replaceAll(".", "_"), arguments: input });
          if (result.isError) return envelope.parse({ ok: false, error: JSON.parse(result.content[0].text) });
          return envelope.parse({ ok: true, data: result.structuredContent.data });
        },
        "http",
      );
    } finally {
      await client.close();
    }
  } finally {
    await close();
  }
});
