import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  OccurrenceDetailSchema,
  PlanDetailSchema,
  PlanHistoryPageSchema,
  PlanListPageSchema,
  PlanMutationResultSchema,
  PlanPreviewSchema,
  PLAN_PREVIEW_ROW_LIMIT,
  TASK_AUTOMATION_ACTIONS,
  type Caller,
  type ExecutionBinding,
  type PlanDraft,
  type PlanRef,
  type TaskDto,
} from "@huhu/contracts";
import { KnowledgeAccessGate, NotificationStore } from "@huhu/kernel";
import { machineId } from "@huhu/vault";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { boot, type RunningEngine } from "../../../apps/engine/src/boot.js";
import { seedPluginPreferences } from "../../../apps/engine/test/fixtures/plugin-preferences.js";
import type { PlanScheduler } from "../../automations/src/engine/plan-scheduler.js";
import type { TaskDispatchExecutor } from "../src/engine/dispatch.js";
import { TaskAutomationReceiptView } from "../src/engine/automation-runs.js";
import { bulkWrites, durableIO, removeTestVaults } from "../../../tests/fixtures/durable-vault.js";

const time = Date.parse("2030-02-01T01:00:00.000Z");
const minute = 60_000;
const actions = TASK_AUTOMATION_ACTIONS;
const fixture = {
  now: time,
  zone: "UTC",
  runtime: undefined as PlanScheduler | undefined,
  refreshClis: vi.fn<() => Promise<void>>(),
  ready: vi.fn<TaskDispatchExecutor["ready"]>(),
  dispatch: vi.fn<TaskDispatchExecutor["dispatch"]>(),
  inspect: vi.fn<TaskDispatchExecutor["inspect"]>(),
};
const now = () => new Date(fixture.now);
const roots: string[] = [];
const engines = new Set<RunningEngine>();

vi.mock("../../automations/src/engine/index.js", async (original) => {
  const automations = await original<typeof import("../../automations/src/engine/index.js")>();
  return {
    ...automations,
    apply: ((ctx, api, options) => {
      const applied = automations.apply(ctx, api, {
        ...options,
        now,
        schedule: false,
        zone: () => fixture.zone,
        spaceState: () => ({ state: "ok" }),
        // Availability and discovery must both use the fixture. Advancing a day
        // also runs the default scan, which would probe this machine's tools.
        cliAvailable: () => true,
        refreshClis: fixture.refreshClis,
      });
      fixture.runtime = applied.runtime;
      return applied;
    }) satisfies typeof automations.apply,
  };
});
vi.mock("@huhu/plugin-tasks/engine", async (original) => {
  const tasks = await original<typeof import("../src/engine/index.js")>();
  return {
    ...tasks,
    apply: ((ctx, api, options) =>
      tasks.apply(ctx, api, {
        ...options,
        now,
        dispatchCheckMs: 25,
        dispatchExecutor: { ready: fixture.ready, dispatch: fixture.dispatch, inspect: fixture.inspect },
      })) satisfies typeof tasks.apply,
  };
});

beforeEach(() => {
  fixture.now = time;
  fixture.zone = "UTC";
  fixture.runtime = undefined;
  fixture.refreshClis.mockReset().mockResolvedValue(undefined);
  fixture.ready.mockReset().mockResolvedValue("ready");
  fixture.dispatch.mockReset().mockResolvedValue("accepted");
  fixture.inspect.mockReset().mockResolvedValue("unknown");
});
afterEach(async () => {
  for (const engine of engines) await engine.shutdown();
  engines.clear();
  vi.restoreAllMocks();
  await removeTestVaults(roots.splice(0));
});

async function open(root?: string) {
  const create = root === undefined;
  if (!root) {
    root = mkdtempSync(path.join(tmpdir(), "huhu-tasks-plans-"));
    roots.push(root);
    seedPluginPreferences(root, { tasks: true, automations: true, homecli: true });
  }
  const engine = await boot({ vaultPath: root, create });
  engines.add(engine);
  return engine;
}

async function close(engine: RunningEngine) {
  await engine.shutdown();
  engines.delete(engine);
}

async function call<T = unknown>(
  engine: RunningEngine,
  capability: string,
  input: object,
  caller: Caller = "desktop",
  subject = String(caller),
): Promise<T> {
  const result = await engine.dispatcher.call(
    caller,
    { capability, input, requestId: randomUUID(), idempotencyKey: randomUUID() },
    undefined,
    subject,
  );
  if (!result.ok) throw Object.assign(new Error(result.error.message), result.error);
  return result.data as T;
}
const planCall = (engine: RunningEngine, operation: string, input: object) =>
  call(engine, `automations.plans.${operation}`, input);
const mutation = async (engine: RunningEngine, operation: string, input: object) =>
  PlanMutationResultSchema.parse(await planCall(engine, operation, input));
const draft = (
  actionId: string,
  target: PlanDraft["target"],
  trigger: PlanDraft["trigger"],
  params: PlanDraft["params"] = {},
): PlanDraft => ({ actionId, target, trigger, params, intent: "enabled" });
const once = (at: number) => ({ kind: "once", at: new Date(at).toISOString() }) as const;
const vaultTarget = (engine: RunningEngine) => ({ kind: "vault", id: engine.vault.id });
const taskTarget = (task: TaskDto) => ({ kind: "task", id: task.id });
const ref = (plan: PlanRef, intentId = randomUUID()) => ({
  planId: plan.planId,
  expectedRevision: plan.revision,
  intentId,
});

async function create(engine: RunningEngine, input: PlanDraft) {
  const result = await mutation(engine, "createUser", { ...input, intentId: randomUUID() });
  expect(result).toMatchObject({ outcome: "completed" });
  if (result.outcome !== "completed") throw new Error(JSON.stringify(result));
  return result.plan;
}

async function agent(engine: RunningEngine, title: string, tag?: string) {
  const [workspace] = await call<{ id: string }[]>(engine, "homecli.workspaces.local.list", {});
  return call<TaskDto>(engine, "tasks.create", {
    title,
    type: "agent",
    body: "从原模板保留的输入",
    ...(tag && { tags: [tag] }),
    execution: { spaceId: workspace!.id, provider: "codex" },
  });
}
const tick = () => fixture.runtime!.tick();
const history = async (engine: RunningEngine, plan: PlanRef) =>
  PlanHistoryPageSchema.parse(await planCall(engine, "history", { planId: plan.planId, limit: 100 })).occurrences;
const receipt = async (engine: RunningEngine, operationRef: string) =>
  TaskAutomationReceiptView.parse(await call(engine, "tasks.automation.receipt", { operationRef }));

test("默认扫描反复启动只登记一条，限制覆盖并能保持暂停恢复默认", durableIO, async () => {
  const engine = await open();
  const list = async (current: RunningEngine) =>
    PlanListPageSchema.parse(await planCall(current, "list", { sourcePlugin: "tasks", limit: 100 })).plans;
  const [builtin] = await list(engine);
  expect(builtin).toMatchObject({
    managementKind: "builtin",
    actionId: actions.scan,
    owner: { scope: "device", vaultId: engine.vault.id },
  });
  expect(await mutation(engine, "delete", ref(builtin!))).toMatchObject({ outcome: "not-accepted" });
  for (const patch of [
    { "trigger.every": 20 },
    { "trigger.every": 30, "params.tags": "替换" },
    { owner: vaultTarget(engine) },
  ]) {
    expect(await mutation(engine, "update", { ...ref(builtin!), patch })).toMatchObject({ outcome: "not-accepted" });
  }
  const changed = await mutation(engine, "update", { ...ref(builtin!), patch: { "trigger.every": 30 } });
  if (changed.outcome !== "completed") throw new Error(JSON.stringify(changed));
  const paused = await mutation(engine, "pause", ref(changed.plan));
  if (paused.outcome !== "completed") throw new Error(JSON.stringify(paused));
  const reset = await mutation(engine, "restoreDefaults", ref(paused.plan));
  expect(reset).toMatchObject({ outcome: "completed", plan: { intent: "paused" } });
  await create(
    engine,
    draft(actions.scan, vaultTarget(engine), { kind: "interval", every: 60, unit: "minutes" }, { tags: "fixtures" }),
  );
  const root = engine.vault.root;
  const oldMarker = path.join(engine.vault.stateDir, "automations", "default-task-scan.json");
  mkdirSync(path.dirname(oldMarker), { recursive: true });
  writeFileSync(oldMarker, "legacy marker");
  await close(engine);
  const reopened = await open(root);
  expect(await list(reopened)).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ planId: builtin!.planId, managementKind: "builtin" }),
      expect.objectContaining({ actionId: actions.scan, managementKind: "user" }),
    ]),
  );
  const detail = PlanDetailSchema.parse(await planCall(reopened, "read", { planId: builtin!.planId }));
  expect(detail.policy.fieldValues["trigger.every"]).toEqual({ safeValue: 15, source: "default" });
  expect(existsSync(oldMarker)).toBe(true);
  expect(reopened.registry.get("automations.taskScan.create")).toBeUndefined();
  expect(reopened.registry.get("automations.followUps.schedule")).toBeUndefined();
  expect(reopened.registry.get("automations.plans.createTaskReminder")).toBeUndefined();
});

test("任务提醒接受每日与每周，按资料库时区推进，完成后跳过且重开不补发", durableIO, async () => {
  fixture.zone = "Asia/Taipei";
  const engine = await open();
  const task = await call<TaskDto>(engine, "tasks.create", { title: "日程" });
  const target = taskTarget(task);
  const calendar = { kind: "calendar", startOn: "2030-02-01", time: "09:01" } as const;
  const weekly = { ...calendar, frequency: "weekly" as const, weekdays: [5] };
  const daily = { ...calendar, frequency: "daily" as const };
  for (const input of [
    draft(actions.reminder, target, { ...calendar, frequency: "monthly", dayOfMonth: 1 }),
    draft(actions.reminder, target, { ...weekly, weekdays: [3] }),
    draft(actions.followUp, target, daily),
  ]) {
    expect(await mutation(engine, "createUser", { ...input, intentId: randomUUID() })).toMatchObject({
      outcome: "not-accepted",
    });
  }
  const week = await create(engine, draft(actions.reminder, target, weekly));
  const day = await create(engine, draft(actions.reminder, target, daily));
  fixture.now = time + minute;
  await tick();
  await tick();
  for (const plan of [week, day])
    expect(await history(engine, plan)).toMatchObject([
      { timing: { scheduledFor: new Date(fixture.now).toISOString() } },
    ]);
  expect(await call(engine, "notifications.list", {})).toHaveLength(2);
  const done = await call<TaskDto>(engine, "tasks.setStatus", {
    id: task.id,
    status: "completed",
    expectedVersion: task.version,
  });
  fixture.now += 24 * 60 * minute;
  await tick();
  expect(fixture.refreshClis).toHaveBeenCalledTimes(1);
  expect(await history(engine, day)).toContainEqual(
    expect.objectContaining({ state: "skipped", reason: "task-completed" }),
  );
  await call(engine, "tasks.setStatus", { id: task.id, status: "open", expectedVersion: done.version });
  await tick();
  expect(await call(engine, "notifications.list", {})).toHaveLength(2);
});
test("完成与删除记不同跳过原因，丢失通知确认只保留同一个原通知", durableIO, async () => {
  const engine = await open();
  const complete = await call<TaskDto>(engine, "tasks.create", { title: "已完成", type: "human" });
  const deleted = await call<TaskDto>(engine, "tasks.create", { title: "已删除", type: "human" });
  const live = await call<TaskDto>(engine, "tasks.create", { title: "有效任务", type: "human" });
  const at = time + minute;
  const plans = [];
  for (const task of [complete, deleted, live])
    plans.push(await create(engine, draft(actions.reminder, taskTarget(task), once(at))));
  await call(engine, "tasks.setStatus", { id: complete.id, expectedVersion: complete.version, status: "completed" });
  rmSync(path.join(engine.vault.root, deleted.path));
  const original = NotificationStore.prototype.create;
  vi.spyOn(NotificationStore.prototype, "create").mockImplementationOnce(function (this: NotificationStore, input, id) {
    original.call(this, input, id);
    throw new Error("发送后确认丢失");
  });
  fixture.now = at;
  await Promise.all([tick(), tick()]);
  expect(await history(engine, plans[0]!)).toMatchObject([{ state: "skipped", reason: "task-completed" }]);
  expect(await history(engine, plans[1]!)).toMatchObject([{ state: "skipped", reason: "task-deleted" }]);
  const [delivery] = await history(engine, plans[2]!);
  const root = engine.vault.root;
  await close(engine);
  fixture.now += 6_000;
  const reopened = await open(root);
  await tick();
  const detail = OccurrenceDetailSchema.parse(
    await planCall(reopened, "readOccurrence", { occurrenceId: delivery!.occurrenceId }),
  );
  expect(detail.effects).toMatchObject([
    { state: "completed", domainRef: { kind: "notification", id: expect.any(String) } },
  ]);
  expect(await call(reopened, "notifications.list", {})).toMatchObject([
    { id: detail.effects[0]!.domainRef!.id, module: "tasks", occurrence: { occurrenceId: delivery!.occurrenceId } },
  ]);
});

test("跟进过期记错过，重复领取和重开读取原 Task、派遣及运行", durableIO, async () => {
  const engine = await open();
  const task = await agent(engine, "原跟进任务");
  const expired = await create(engine, draft(actions.followUp, taskTarget(task), once(time + minute)));
  const eligible = await create(engine, draft(actions.followUp, taskTarget(task), once(time + minute * 2)));
  fixture.now = time + minute * 2;
  await Promise.all([tick(), tick()]);
  expect(await history(engine, expired)).toMatchObject([{ state: "missed" }]);
  const [occurrence] = await history(engine, eligible);
  const first = await receipt(engine, occurrence!.operationRef);
  expect(first.executions).toMatchObject([
    { receipt: { taskId: task.id, runId: expect.any(String), dispatchId: expect.any(String) } },
  ]);
  await vi.waitFor(() => expect(fixture.dispatch).toHaveBeenCalledTimes(1));
  const root = engine.vault.root;
  await close(engine);
  const reopened = await open(root);
  await tick();
  expect((await receipt(reopened, occurrence!.operationRef)).executions[0]?.receipt).toMatchObject({
    runId: first.executions[0]!.receipt.runId,
    dispatchId: first.executions[0]!.receipt.dispatchId,
  });
  expect(fixture.dispatch).toHaveBeenCalledTimes(1);
});

test("模板每个时隙只创建一份，保留模板版本并按原身份重读两份派遣", durableIO, async () => {
  const engine = await open();
  let delivery: ExecutionBinding | undefined;
  fixture.dispatch.mockImplementation(async ({ snapshot, dispatchId, runId, attempt }) => {
    delivery = {
      vaultId: engine.vault.id,
      taskId: snapshot.taskId,
      dispatchId,
      runId,
      attempt,
      sessionBinding: {
        machineId: machineId(),
        sessionId: runId,
        coreId: "fixture-core",
        coreAddress: "t2",
        processGeneration: runId,
        provider: "codex",
        nativeSessionId: runId,
      },
    };
    return { state: "accepted", execution: delivery };
  });
  const template = await agent(engine, "计划模板");
  const plan = await create(
    engine,
    draft(
      actions.template,
      vaultTarget(engine),
      { kind: "interval", unit: "minutes", every: 1 },
      { template: taskTarget(template) },
    ),
  );
  const firstIntent = ref(plan);
  const admitted = await mutation(engine, "runNow", firstIntent);
  expect(await mutation(engine, "runNow", firstIntent)).toEqual(admitted);
  await Promise.all([tick(), tick()]);
  if (admitted.outcome !== "admitted") throw new Error(JSON.stringify(admitted));
  const operationRef = admitted.occurrence.operationRef;
  await vi.waitFor(async () =>
    expect((await receipt(engine, operationRef)).executions[0]?.receipt.session?.id).toBeTruthy(),
  );
  const result = { version: 1, kind: "no_update", receiptId: randomUUID(), execution: delivery!, payload: {} };
  await call(engine, "tasks.receipts.consume", result, "plugin:homecli");
  await vi.waitFor(async () =>
    expect((await receipt(engine, operationRef)).executions[0]?.run?.finishedAt).toBeTruthy(),
  );
  fixture.now += 6_000;
  await tick();
  fixture.now = time + minute;
  await tick();
  const occurrences = await history(engine, plan);
  expect(occurrences).toHaveLength(2);
  const projection = await Promise.all(occurrences.map(({ operationRef }) => receipt(engine, operationRef)));
  for (const row of projection)
    expect(row).toMatchObject({
      kind: "template",
      template: { id: template.id, version: template.version, inputHash: template.inputHash },
      executions: [
        { receipt: { taskId: expect.any(String), dispatchId: expect.any(String), runId: expect.any(String) } },
      ],
    });
  expect(new Set(projection.map(({ executions }) => executions[0]!.receipt.taskId)).size).toBe(2);
  expect(await call(engine, "tasks.list", {})).toHaveLength(3);
  const bypass = await engine.dispatcher.call("desktop", {
    capability: "homecli.runs.dispatch",
    input: {},
    requestId: randomUUID(),
  });
  expect(bypass).toMatchObject({ ok: false });
});

test("工作台预览复用候选与跳过原因，外部读取和运行历史仅返回安全摘要", durableIO, async () => {
  const engine = await open();
  const chosen = await agent(engine, "预览候选甲", "match");
  const excluded = await agent(engine, "预览跳过乙", "other");
  const human = await call<TaskDto>(engine, "tasks.create", { title: "人工任务 · 仅供预览" });
  const input = draft(actions.scan, vaultTarget(engine), once(time + minute), { tags: "match" });
  const capability = "automations.plans.preview";
  const catalog = () => planCall(engine, "list", { actionId: actions.scan, limit: 100 });
  const plansBefore = await catalog();
  const originalTasks = await call(engine, "tasks.list", {});
  for (const caller of ["desktop", "web:preview"] as const) {
    const projection = PlanPreviewSchema.parse(await call(engine, capability, input, caller));
    expect(projection.safeSummary).toBe("可派遣任务 1 项");
    expect(projection.details?.candidates).toEqual([{ title: chosen.title }]);
    expect(projection.details?.skipped).toHaveLength(2);
    expect(projection.details?.skipped).toEqual(
      expect.arrayContaining([
        { title: excluded.title, reason: "tag-mismatch" },
        { title: human.title, reason: "not-agent" },
      ]),
    );
  }
  await call(engine, "gateway.update", { capability, exposed: true });
  for (const caller of ["cli", "http", "mcp"] as const) {
    const preview = PlanPreviewSchema.parse(await call(engine, capability, input, caller));
    expect(preview.safeSummary).toBe("可派遣任务 1 项");
    expect(preview.details).toBeUndefined();
  }
  const delegated = {
    caller: "desktop",
    subject: "desktop",
    signal: new AbortController().signal,
    delegatedBy: {
      pluginId: "tasks",
      command: "tasks.fixture",
      caller: "desktop",
      subject: "desktop",
      vaultInstance: fixture.runtime!.plans.executionScope().instance,
    },
  };
  expect((await fixture.runtime!.plans.preview(delegated, input)).details).toBeUndefined();
  await expect(
    fixture.runtime!.plans.preview(
      { ...delegated, delegatedBy: { ...delegated.delegatedBy, pluginId: "notes" } },
      input,
    ),
  ).rejects.toThrow();
  const audit = await call<{ capability: string }[]>(engine, "gateway.audit.list", {});
  expect(audit.filter((row) => row.capability === capability)).toHaveLength(3);
  expect(JSON.stringify(audit)).not.toContain("预览候选甲");
  expect(JSON.stringify(audit)).not.toContain("预览跳过乙");
  expect(await catalog()).toEqual(plansBefore);
  expect(await planCall(engine, "history", { limit: 1 })).toMatchObject({ occurrences: [] });
  expect(await call(engine, "notifications.list", {})).toEqual([]);
  expect(await call(engine, "tasks.list", {})).toEqual(originalTasks);
  expect(fixture.dispatch).not.toHaveBeenCalled();

  const plan = await create(engine, input);
  await mutation(engine, "runNow", ref(plan));
  await tick();
  const [occurrence] = await history(engine, plan);
  const detail = OccurrenceDetailSchema.parse(
    await planCall(engine, "readOccurrence", { occurrenceId: occurrence!.occurrenceId }),
  );
  expect(detail.effects).toMatchObject([{ domainRef: { kind: "task-automation", id: occurrence!.operationRef } }]);
  expect(JSON.stringify(detail)).not.toContain(chosen.title);
  expect(JSON.stringify(detail)).not.toContain(excluded.title);
});

test("工作台详情遵循知识可见范围并限制两类列表的长度", bulkWrites, async () => {
  const engine = await open();
  const hidden = await agent(engine, "不可见候选");
  for (let i = 0; i <= PLAN_PREVIEW_ROW_LIMIT; i++) {
    await agent(engine, "限量候选 " + i);
    await call(engine, "tasks.create", { title: "限量跳过 " + i });
  }
  const input = draft(actions.scan, vaultTarget(engine), once(time + minute));
  const caller = "web:limited";
  const gate = new KnowledgeAccessGate(
    engine.vault.root,
    () => ({
      active: true,
      available: true,
      revision: 1,
      roots: [hidden.path],
      grants: [],
      paths: [],
    }),
    () => [],
  );
  const preview = await fixture.runtime!.plans.preview(
    {
      caller,
      subject: caller,
      signal: new AbortController().signal,
      currentKnowledge: () => gate.guard({ caller, subject: caller }),
    },
    input,
  );
  expect(preview.details).toMatchObject({
    candidateCount: PLAN_PREVIEW_ROW_LIMIT + 1,
    skippedCount: PLAN_PREVIEW_ROW_LIMIT + 1,
  });
  expect(preview.details?.candidates).toHaveLength(PLAN_PREVIEW_ROW_LIMIT);
  expect(preview.details?.skipped).toHaveLength(PLAN_PREVIEW_ROW_LIMIT);
  expect(JSON.stringify(preview)).not.toContain(hidden.title);
  expect(preview.details?.skipped.every((row) => row.reason === "not-agent" && row.detail === undefined)).toBe(true);
});

const revocations = ["关闭工具", "撤销 Key"] as const;
test.each(revocations)("带标签扫描保留原派遣，发送前%s阻止最后一次领取", durableIO, async (revoke) => {
  const engine = await open();
  const included = await agent(engine, "匹配扫描的任务", "match");
  const excluded = await agent(engine, "其他任务", "outside");
  fixture.ready.mockResolvedValue("busy");
  const { id, token } = await call<{ id: string; token: string }>(engine, "access.keys.create", {
    purpose: "tool",
    name: "计划执行夹具",
  });
  const capability = "automations.plans.runNow";
  await call(engine, "gateway.update", { capability, exposed: true });
  const plan = await create(engine, draft(actions.scan, vaultTarget(engine), once(time + minute), { tags: "match" }));
  const input = ref(plan);
  const run = async () => {
    const response = await fetch(`http://127.0.0.1:${engine.port}/api/v1/call`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ capability, input, requestId: randomUUID(), idempotencyKey: randomUUID() }),
    });
    const result = await response.json();
    if (!result.ok) throw new Error(JSON.stringify(result.error));
    return PlanMutationResultSchema.parse(result.data);
  };
  const admitted = await run();
  expect(await run()).toEqual(admitted);
  if (admitted.outcome !== "admitted") throw new Error(JSON.stringify(admitted));
  await tick();
  const refId = admitted.occurrence.operationRef;
  expect(await receipt(engine, refId)).toMatchObject({
    executions: [{ receipt: { taskId: included.id, dispatchId: expect.any(String) } }],
    skipped: expect.arrayContaining([{ taskId: excluded.id, reason: "tag-mismatch" }]),
  });
  if (revoke === "关闭工具") await call(engine, "gateway.update", { capability, exposed: false });
  else expect(await call(engine, "access.keys.revoke", { id })).toMatchObject({ revoked: true });
  fixture.ready.mockResolvedValue("ready");
  await vi.waitFor(async () =>
    expect(await receipt(engine, refId)).toMatchObject({
      executions: [{ receipt: { state: "stale_input", reason: "waiting_schedule" } }],
    }),
  );
  expect(fixture.dispatch).not.toHaveBeenCalled();
});

test("同一 Web Key 换会话可重传，另一主体的相同意图独立", durableIO, async () => {
  const engine = await open();
  const intentId = randomUUID();
  const capability = "automations.plans.createUser";
  const input = { ...draft(actions.scan, vaultTarget(engine), once(time + minute)), intentId };
  const first = await call(engine, capability, input, "web:before", "web-key-one");
  const replay = await call(engine, capability, input, "web:after", "web-key-one");
  const another = await call(engine, capability, input, "web:after", "web-key-two");
  expect(replay).toEqual(first);
  expect(first).toMatchObject({ outcome: "completed", plan: { managementKind: "user" } });
  expect(another).toMatchObject({ outcome: "completed", plan: { managementKind: "user" } });
  expect(another).not.toEqual(first);
});

test("已运行的任务跟进等待原轮结束，重开后沿同一原生会话继续", durableIO, async () => {
  const engine = await open();
  const task = await agent(engine, "沿用原会话的跟进");
  let binding: ExecutionBinding | undefined;
  fixture.dispatch.mockImplementation(async ({ snapshot, dispatchId, runId, attempt, agentTarget }) => {
    const sessionBinding = {
      machineId: machineId(),
      sessionId: "shared-session",
      coreId: "fixture-core",
      coreAddress: "t2",
      processGeneration: "fixture-process",
      provider: "codex",
      nativeSessionId: "fixture-thread",
    };
    if (binding) expect(agentTarget).toMatchObject({ binding: binding.sessionBinding });
    const execution = { vaultId: engine.vault.id, taskId: snapshot.taskId, dispatchId, runId, attempt, sessionBinding };
    binding ??= execution;
    return { state: "accepted", execution };
  });
  await call(engine, "tasks.dispatch", {
    taskId: task.id,
    expectedVersion: task.version,
    inputRevision: task.inputRevision,
    inputHash: task.inputHash,
    dispatchId: randomUUID(),
  });
  await vi.waitFor(() => expect(binding).toBeDefined());
  await vi.waitFor(async () =>
    expect(await call(engine, "tasks.dispatch.list", { taskId: task.id })).toMatchObject([{ state: "running" }]),
  );
  const plan = await create(engine, draft(actions.followUp, taskTarget(task), once(time + minute)));
  fixture.now += minute;
  await tick();
  const [occurrence] = await history(engine, plan);
  expect((await receipt(engine, occurrence!.operationRef)).executions).toMatchObject([
    { receipt: { taskId: task.id, parentRunId: binding!.runId } },
  ]);
  expect(fixture.dispatch).toHaveBeenCalledTimes(1);
  const root = engine.vault.root;
  await close(engine);
  const reopened = await open(root);
  await call(
    reopened,
    "tasks.receipts.consume",
    { version: 1, kind: "no_update", receiptId: randomUUID(), execution: binding!, payload: {} },
    "plugin:homecli",
  );
  await vi.waitFor(async () =>
    expect((await receipt(reopened, occurrence!.operationRef)).executions).toMatchObject([
      { receipt: { taskId: task.id, parentRunId: binding!.runId, session: { id: binding!.sessionBinding.sessionId } } },
    ]),
  );
  expect(fixture.dispatch).toHaveBeenCalledTimes(2);
});

test("新启用的一次性提醒需要未来时刻，原创建意图到期后仍返回原计划", durableIO, async () => {
  const engine = await open();
  const task = await call<TaskDto>(engine, "tasks.create", { title: "临界时刻", type: "human" });
  const request = { ...draft(actions.reminder, taskTarget(task), once(time + 1_000)), intentId: randomUUID() };
  const created = await mutation(engine, "createUser", request);
  expect(created).toMatchObject({ outcome: "completed" });
  fixture.now = time + 1_000;
  expect(await mutation(engine, "createUser", request)).toEqual(created);
  expect(await mutation(engine, "createUser", { ...request, intentId: randomUUID() })).toMatchObject({
    outcome: "not-accepted",
    error: { kind: "field-validation", fields: [{ path: "trigger.at", reason: "out-of-range" }] },
  });
});
