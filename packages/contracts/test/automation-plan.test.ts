import { expect, test } from "vitest";
import {
  AutomationInspectResultSchema,
  EffectSchema,
  errors,
  OccurrenceSchema,
  PlanAvailabilitySchema,
  PlanCreateInputSchema,
  PlanOccurrenceSchema,
  PlanPrincipalSchema,
  PlanScheduleSchema,
  PlanSummarySchema,
  PlanWriteResultSchema,
  PluginDiagnosticReasonCodeSchema,
  mcpSessionSubject,
  stablePrincipal,
  TaskActivitySchema,
  type PlanExecutionRef,
  type PlanOccurrence,
  type TaskActivityQuery,
} from "../src/index.js";
import { STABLE_PRINCIPAL_EXAMPLES } from "./fixtures/stable-principal.js";

const signal = new AbortController().signal;
const now = "2026-11-24T06:00:00.000Z";
const next = "2026-11-25T06:00:00.000Z";
const task = { kind: "task", id: "task-fixture" };
const source = { plugin: "tasks", object: task };
const rule = { kind: "automation-rule", id: "rule-fixture" };
const execution: PlanExecutionRef = {
  vaultId: "vault-fixture",
  taskId: task.id,
  runId: "run-fixture",
  attempt: 2,
  dispatchId: "dispatch-fixture",
  sessionBinding: {
    machineId: "machine-fixture",
    sessionId: "session-fixture",
    coreId: "core-fixture",
    processGeneration: "generation-2",
    provider: "fixture",
    nativeSessionId: "native-fixture",
  },
};

function example() {
  const cron = PlanSummarySchema.parse({
    planId: "plan-cron",
    revision: "rule-version-a",
    title: "每日提醒",
    source: { plugin: "automations", object: rule },
    owner: { scope: "vault", vaultId: execution.vaultId },
    action: { capability: "automations.runNow", object: rule, summary: "提醒" },
    intent: "paused",
    availability: { state: "ready" },
    trigger: { kind: "cron", expression: "0 14 * * *" },
    createdAt: now,
    updatedAt: now,
    nextAt: null,
    lastOccurrence: null,
    actions: ["resume", "delete"],
  });
  const followUp = PlanSummarySchema.parse({
    planId: "stable-follow-up-plan",
    revision: "rescheduled-b",
    title: "跟进任务",
    source,
    owner: { scope: "device", vaultId: execution.vaultId, machineId: execution.sessionBinding.machineId },
    action: { capability: "tasks.dispatch", object: task, summary: "跟进当前任务" },
    intent: "enabled",
    availability: { state: "blocked", reason: "connection-unavailable" },
    trigger: { kind: "once", scheduledFor: next },
    createdAt: now,
    updatedAt: now,
    nextAt: next,
    lastOccurrence: { occurrenceId: "original-follow-up-id", state: "unknown", at: now },
    actions: ["reschedule", "pause", "delete"],
  });
  const occurrence = PlanOccurrenceSchema.parse({
    occurrenceId: "original-follow-up-id",
    plan: { planId: followUp.planId, revision: "old-follow-up-revision" },
    timing: { trigger: "scheduled", scheduledFor: now },
    state: "unknown",
    acceptedAt: now,
    frozenInput: { revision: 1, digest: "original-task-input" },
    execution,
    effects: [
      {
        effectId: "effect-fixture",
        kind: "dispatch",
        target: task,
        operationId: "operation-fixture",
        state: "unknown",
        receiptId: null,
      },
    ],
  });
  const activity: TaskActivityQuery = {
    async readTaskActivity(taskId) {
      if (taskId !== task.id) return null;
      return TaskActivitySchema.parse({
        taskId,
        inputRevision: 2,
        inputHash: "current-task-input",
        status: "open",
        observedAt: next,
        execution: { state: "unknown", identity: execution },
      });
    },
  };
  const stored = PlanWriteResultSchema.parse({
    outcome: "unknown",
    intentId: "7707a84e-dc27-4888-a49d-fdb42f110892",
    operationId: "operation-fixture",
    occurrence,
  });
  if (stored.outcome !== "unknown") throw new Error("夹具需要未知回执");
  return { activity, cron, followUp, occurrence, stored };
}

test("受保护规则摘要和任务活动保留各自的状态与执行身份", async () => {
  const { activity, cron, followUp, occurrence } = example();
  expect(cron).toMatchObject({ intent: "paused", availability: { state: "ready" }, nextAt: null });
  expect(followUp).toMatchObject({
    intent: "enabled",
    availability: { state: "blocked", reason: "connection-unavailable" },
  });
  expect(followUp.planId).not.toBe(occurrence.occurrenceId);
  const taskState = await activity.readTaskActivity(task.id, signal);
  expect(taskState).toMatchObject({
    inputRevision: 2,
    status: "open",
    execution: { state: "unknown", identity: occurrence.execution },
  });
  expect(occurrence.frozenInput?.revision).toBe(1);
  expect(JSON.stringify(taskState)).not.toContain("coreAddress");
});

test("受保护规则写入区分未受理与结果未知", () => {
  const { followUp, occurrence, stored } = example();
  const stale = PlanWriteResultSchema.parse({
    outcome: "not-accepted",
    error: errors.versionConflict(followUp.revision).toJSON(),
  });
  expect(stale).not.toHaveProperty("operationId");
  expect(stored.occurrence).toEqual(occurrence);
});

test("PlanAPI 已受理的活动缺原始身份时无法解析", () => {
  const { occurrence } = example();
  for (const field of ["acceptedAt", "frozenInput"] as const) {
    expect(PlanOccurrenceSchema.safeParse({ ...occurrence, [field]: null }).success).toBe(false);
  }
  const pending: PlanOccurrence = {
    ...occurrence,
    state: "scheduled",
    acceptedAt: null,
    frozenInput: null,
    execution: null,
    effects: [],
  };
  expect(PlanOccurrenceSchema.parse(pending)).toEqual(pending);
});

test("通用计划排期仅接收四种严格格式及适用的日历字段", () => {
  for (const value of [
    { kind: "once", at: next },
    { kind: "interval", every: 2, unit: "hours" },
    { kind: "calendar", frequency: "daily", time: "09:15", startOn: "2026-12-07" },
    { kind: "calendar", frequency: "weekly", time: "09:15", startOn: "2026-12-07", weekdays: [1, 3] },
    { kind: "calendar", frequency: "monthly", time: "09:15", startOn: "2026-12-07", dayOfMonth: 31 },
    { kind: "cron", expression: "0 8 * * 1" },
  ])
    expect(PlanScheduleSchema.parse(value)).toEqual(value);
  for (const value of [
    { kind: "once", at: "2026-11-25T06:00:00+01:00" },
    { kind: "once", scheduledFor: next },
    { kind: "observe", everySeconds: 15 },
    { kind: "event", event: "entity.changed" },
    { kind: "calendar", frequency: "weekly", time: "09:15", startOn: "2026-12-07" },
    { kind: "calendar", frequency: "weekly", time: "09:15", startOn: "2026-12-07", weekdays: [2, 2] },
    { kind: "calendar", frequency: "daily", time: "09:15", startOn: "2026-12-07", dayOfMonth: 2 },
    { kind: "calendar", frequency: "monthly", time: "24:15", startOn: "2026-12-07", dayOfMonth: 1 },
  ])
    expect(PlanScheduleSchema.safeParse(value).success).toBe(false);
});

test("用户写入严拒伪造来源，发生与效果仅保留领域引用", () => {
  const create = {
    actionId: "sample.action",
    trigger: { kind: "once", at: next },
    target: task,
    params: {},
    intent: "enabled",
    intentId: "7707a84e-dc27-4888-a49d-fdb42f110892",
  };
  expect(PlanCreateInputSchema.parse(create)).toEqual(create);
  for (const extra of [
    { source },
    { managementKind: "builtin" },
    { createdBy: ["vault", "web", "webKey"] },
    { owner: {} },
  ]) {
    expect(PlanCreateInputSchema.safeParse({ ...create, ...extra }).success).toBe(false);
  }
  const item = {
    occurrenceId: "occurrence-a",
    plan: { planId: "plan-a", revision: "r1" },
    actionVersion: "a1",
    definitionVersion: null,
    createdBy: ["vault", "web", "webKey"],
    timing: { trigger: "manual", intentId: create.intentId },
    effectiveZone: "Asia/Taipei",
    actualAt: now,
    frozenInputRef: "inputs/1",
    phase: "acknowledged",
    state: "unknown",
    reason: null,
    operationRef: "operation-a",
  };
  const effect = {
    effectId: "effect-a",
    occurrenceId: "occurrence-a",
    operationRef: "operation-a",
    domainRef: task,
    state: "accepted",
    safeSummary: "已受理",
  };
  expect(OccurrenceSchema.parse(item)).toEqual(item);
  expect(EffectSchema.parse(effect)).toEqual(effect);
  expect(OccurrenceSchema.safeParse({ ...item, frozenInput: { credential: "secret" } }).success).toBe(false);
  expect(EffectSchema.safeParse({ ...effect, credentials: { token: "secret" } }).success).toBe(false);
  expect(AutomationInspectResultSchema.parse({ kind: "confirmed-not-accepted", reason: "领域已核对" }).kind).toBe(
    "confirmed-not-accepted",
  );
});

test("来源诊断与插件中心共享八项诊断码", () => {
  const blocked = { state: "blocked", reason: "plugin-disabled" };
  for (const sourceReason of PluginDiagnosticReasonCodeSchema.options) {
    expect(PlanAvailabilitySchema.parse({ ...blocked, sourceReason })).toEqual({ ...blocked, sourceReason });
  }
  for (const sourceReason of ["awaiting-activation", "cleanup-unconfirmed"]) {
    expect(PlanAvailabilitySchema.safeParse({ ...blocked, sourceReason }).success).toBe(false);
  }
});

test.each(STABLE_PRINCIPAL_EXAMPLES)("计划接受 #21 的 $caller 持久主体", ({ caller, subject, expected }) => {
  const vaultInstance = JSON.stringify(["vault-example", "32:100", "1000"]);
  expect(PlanPrincipalSchema.parse([vaultInstance, ...stablePrincipal(caller, subject)])).toEqual([
    vaultInstance,
    ...expected,
  ]);
});

test("计划完整保留绑定物理 Vault 的 MCP HTTP 复合主体", () => {
  const vaultId = `vault-${"v".repeat(228)}`;
  const vaultInstance = JSON.stringify([vaultId, "208:18446744073709551614", "1796474070781532923"]);
  const caller = "http";
  const subject = mcpSessionSubject({
    caller,
    entry: "mcp-http",
    vaultInstance,
    credentialId: "7707a84e-dc27-4888-a49d-fdb42f110892",
    clientSessionId: "5517c4a5-d50e-4c2b-969f-cb33dc6f62fa",
    serviceGeneration: "168b42a5-396f-4dec-9555-fd1feb98db33",
  });
  expect(vaultInstance.length).toBeGreaterThan(256);
  expect(subject.length).toBeGreaterThan(256);
  expect(PlanPrincipalSchema.parse([vaultInstance, ...stablePrincipal(caller, subject)])).toEqual([
    vaultInstance,
    caller,
    subject,
  ]);
});

test("计划仅接受带注册 ID 的插件 caller 和归一化后的 Web caller", () => {
  for (const caller of ["plugin", "plugin:", "plugin:tasks.other", "web:session-a"]) {
    expect(PlanPrincipalSchema.safeParse(["vault-instance", caller, "subject"]).success).toBe(false);
  }
});
