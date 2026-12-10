import { seedPluginPreferences } from "../../../apps/engine/test/fixtures/plugin-preferences.js";
import { createHash, randomUUID } from "node:crypto";
import { mkdirSync, mkdtempSync, readdirSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { errors, type PlanOccurrence, type PlanSummary, type TaskDto, type TaskRuleDispatch } from "@huhu/contracts";
import { NotificationStore, OperationReceipts, type HuhuApi } from "@huhu/kernel";
import { filesystemIdentity, machineId, VaultFiles } from "@huhu/vault";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { boot, type RunningEngine } from "../../../apps/engine/src/boot.js";
import { TasksService } from "../../tasks/src/engine/service.js";
import { externalEntries, externalToolEntry, type ExternalEntry } from "../../tasks/test/external-tool-entry.js";
import { AutomationsService } from "../src/engine/service.js";
import { planReminderOccurrenceId, ReminderDeliveries } from "../src/engine/reminder-deliveries.js";

const fixture = {
  now: new Date(),
  repo: undefined as HuhuApi["vault"]["repo"] | undefined,
  reminders: undefined as ReminderDeliveries | undefined,
  createFromRule: vi.fn<TaskRuleDispatch["createFromRule"]>(),
};

vi.mock("@huhu/plugin-automations/engine", async (original) => {
  const automations = await original<typeof import("../src/engine/index.js")>();
  return {
    ...automations,
    apply: ((ctx, api, opts) => {
      fixture.repo = api.vault.repo;
      return automations.apply(
        ctx,
        {
          ...api,
          provide(name, service) {
            api.provide(name, service);
            if (name === "automationReminderDeliveries") fixture.reminders = service as ReminderDeliveries;
          },
        },
        { ...opts, schedule: false, now: () => fixture.now },
      );
    }) satisfies typeof automations.apply,
  };
});
vi.mock("../../tasks/src/engine/index.js", async (original) => {
  const tasks = await original<typeof import("../../tasks/src/engine/index.js")>();
  return {
    ...tasks,
    apply: ((ctx, api, opts) =>
      tasks.apply(
        ctx,
        {
          ...api,
          provide(name, service) {
            if (name !== "taskDispatch") return api.provide(name, service);
            const dispatch = service as TaskRuleDispatch;
            fixture.createFromRule.mockImplementation(dispatch.createFromRule);
            api.provide(name, { ...dispatch, createFromRule: fixture.createFromRule } satisfies TaskRuleDispatch);
          },
        },
        { ...opts, dispatchExecutor: null },
      )) satisfies typeof tasks.apply,
  };
});

const engines: RunningEngine[] = [];
const dirs: string[] = [];
const at = (value: string) => new Date(`2030-02-01T${value}Z`);
const trigger = { preset: "every15", cron: "*/15 * * * *" };

beforeEach(() => {
  fixture.now = at("01:00:00");
  fixture.createFromRule.mockReset();
});
afterEach(async () => {
  for (const engine of engines.splice(0)) await engine.shutdown();
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  fixture.reminders = undefined;
  vi.restoreAllMocks();
});

async function start(vaultPath?: string, readOnly = false, choices: Readonly<Record<string, boolean>> = {}) {
  const create = vaultPath === undefined;
  if (!vaultPath) {
    vaultPath = mkdtempSync(path.join(tmpdir(), "huhu-task-occurrences-"));
    dirs.push(vaultPath);
    seedPluginPreferences(vaultPath, choices);
  }
  fixture.reminders = undefined;
  const engine = await boot({ vaultPath, create, readOnly });
  engines.push(engine);
  if (create && !readOnly) await invoke(engine, "settings.update", { patch: { dateTime: { zone: "Asia/Taipei" } } });
  expect(fixture.reminders).toBeDefined();
  return { engine, reminders: fixture.reminders! };
}

async function stop(engine: RunningEngine) {
  await engine.shutdown();
  engines.splice(engines.indexOf(engine), 1);
}

async function call<T = unknown>(engine: RunningEngine, capability: string, input: unknown, external: boolean | string = false, intentKey?: string) {
  const response = await fetch(`http://127.0.0.1:${engine.port}/api/v1/call`, {
    method: "POST",
    headers: { authorization: `Bearer ${typeof external === "string" ? external : external ? engine.cliToken : engine.rendererToken}`, "content-type": "application/json" },
    body: JSON.stringify({ capability, input, requestId: randomUUID(), idempotencyKey: randomUUID(), intentKey }),
  });
  return (await response.json()) as { ok: boolean; data: T; error?: { code: string; details?: Record<string, unknown> } };
}

async function invoke<T = unknown>(engine: RunningEngine, capability: string, input: unknown) {
  const result = await call<T>(engine, capability, input);
  expect(result).toMatchObject({ ok: true });
  return result.data;
}

async function createTask(engine: RunningEngine, title: string, tags = ["match"], availableAt?: string) {
  const [space] = await invoke<{ id: string }[]>(engine, "homecli.workspaces.local.list", {});
  return invoke<TaskDto>(engine, "tasks.create", { title, body: `${title}的原正文`, type: "agent", tags, availableAt, execution: { spaceId: space!.id, provider: "codex" } });
}

type Rule = { id: string; version: string; body: string; data: { updatedAt: string; enabled: boolean; missedRunGraceMinutes: number } };

async function expose(engine: RunningEngine, ...capabilities: string[]) {
  for (const capability of capabilities) await invoke(engine, "gateway.update", { capability, exposed: true });
}

test("外部提醒规则独立授权，固定版本的运行意图在重启后仍只交付一次", async () => {
  let { engine } = await start();
  const cli = <T = unknown>(capability: string, input: unknown) => call<T>(engine, capability, input, true);
  const draft = { title: "合成提醒草稿", trigger, action: { kind: "reminder", mode: "both", text: "合成提醒效果" } };
  expect(await cli("automations.create", draft)).toMatchObject({ ok: false, error: { code: "CAPABILITY_NOT_EXPOSED" } });
  for (const capability of ["automations.create", "automations.update", "automations.setEnabled", "automations.preview"]) {
    await invoke(engine, "gateway.update", { capability, exposed: true });
  }
  const created = await cli<Rule>("automations.create", draft);
  expect(created).toMatchObject({ ok: true, data: { data: { enabled: false } } });
  const { id, version } = created.data;
  const edited = await cli<Rule>("automations.update", { id, expectedVersion: version, patch: { title: "已编辑测试提醒" } });
  expect(edited).toMatchObject({ ok: true });
  const enabled = await cli<Rule>("automations.setEnabled", { id, expectedVersion: edited.data.version, enabled: true });
  expect(enabled).toMatchObject({ ok: true, data: { data: { enabled: true } } });
  expect(await cli("automations.preview", { id })).toMatchObject({ ok: true, data: { next: expect.any(Array) } });
  const input = { id, expectedVersion: enabled.data.version, intentId: randomUUID() };
  expect(await cli("automations.runNow", input)).toMatchObject({ ok: false, error: { code: "CAPABILITY_NOT_EXPOSED" } });
  await invoke(engine, "gateway.update", { capability: "automations.runNow", exposed: true });
  expect(await cli("automations.runNow", { ...input, expectedVersion: version })).toMatchObject({ ok: false, error: { code: "VERSION_CONFLICT" } });
  expect(await cli("automations.create", { ...draft, action: { kind: "agent", input: { source: "tasks" } } })).toMatchObject({ ok: false, error: { code: "INVALID_INPUT" } });

  const [accepted, duplicate] = await Promise.all([cli("automations.runNow", input), cli("automations.runNow", input)]);
  expect(accepted).toMatchObject({ ok: true, data: { activationId: expect.stringMatching(/^rem-/), summary: { state: "succeeded", notification: "sent", task: "created" } } });
  expect(duplicate).toEqual(accepted);
  expect(await cli("automations.runNow", { ...input, expectedVersion: version })).toMatchObject({ ok: false, error: { code: "IDEMPOTENCY_MISMATCH" } });

  const { root } = engine.vault.files;
  await stop(engine);
  ({ engine } = await start(root));
  expect(await cli("automations.runNow", input)).toEqual(accepted);
  const notices = await invoke<{ title: string }[]>(engine, "notifications.list", {});
  expect(notices.filter(({ title }) => title === draft.action.text)).toEqual([
    expect.objectContaining({
      occurrence: { planId: id, occurrenceId: (accepted.data as { activationId: string }).activationId },
    }),
  ]);
  expect(readdirSync(path.join(engine.vault.stateDir, "automations/reminder-deliveries"))).toHaveLength(1);
}, 20_000);

async function createReminder(engine: RunningEngine, text: string, mode: "notification" | "task" | "both") {
  const rule = await invoke<Rule>(engine, "automations.create", { title: text, trigger, action: { kind: "reminder", mode, text } });
  return invoke<Rule>(engine, "automations.setEnabled", { id: rule.id, enabled: true });
}

test("全局暂停跨 Engine 重启保留，恢复时跳过旧排期并保留原计划修订", async () => {
  type State = { revision: string; paused: boolean };
  const state = (engine: RunningEngine) => invoke<State>(engine, "automations.plans.automationState", {});
  const set = (engine: RunningEngine, paused: boolean, expectedRevision: string) => call<State>(engine, "automations.plans.setAutomationState", { paused, expectedRevision }, false, randomUUID());
  const first = await start();
  const rule = await createReminder(first.engine, "全局暂停的原规则", "notification");
  const initial = await state(first.engine);
  const paused = await set(first.engine, true, initial.revision);
  expect(paused).toMatchObject({ ok: true, data: { paused: true } });
  expect(paused.data.revision).not.toBe(initial.revision);
  expect(await set(first.engine, false, initial.revision)).toMatchObject({ ok: false, error: { code: "VERSION_CONFLICT" } });
  fixture.now = at("01:15:00");
  expect(await first.reminders.activate(rule.id, fixture.now)).toBeNull();
  expect(await first.reminders.activate(rule.id, null)).toMatchObject({ summary: { notification: "sent" } });
  await stop(first.engine);
  const reopened = await start(first.engine.vault.files.root);
  expect(await state(reopened.engine)).toEqual(paused.data);
  fixture.now = at("01:20:00");
  expect(await set(reopened.engine, false, paused.data.revision)).toMatchObject({ ok: true, data: { paused: false } });
  expect(await reopened.reminders.activate(rule.id, at("01:15:00"))).toBeNull();
  fixture.now = at("01:30:00");
  expect(await reopened.reminders.activate(rule.id, fixture.now)).toMatchObject({ summary: { notification: "sent" } });
  expect(await invoke(reopened.engine, "automations.read", { id: rule.id })).toMatchObject({ version: rule.version, data: { enabled: true } });
});

test("三种提醒效果对同一发生各自至多一次，重启保持任务、通知及发生关联", async () => {
  const { engine, reminders } = await start();
  const rules = await Promise.all([createReminder(engine, "仅通知", "notification"), createReminder(engine, "仅建任务", "task"), createReminder(engine, "两种提醒", "both")]);
  const root = engine.vault.root;
  const slot = (fixture.now = at("01:15:00"));
  for (const rule of rules) {
    const [first, duplicate] = await Promise.all([reminders.activate(rule.id, slot), reminders.activate(rule.id, slot)]);
    expect(first).toEqual(duplicate);
    expect(first?.summary).toMatchObject({ state: "succeeded" });
  }
  await stop(engine);
  const reopened = await start(root);
  await reopened.reminders.recover();
  const rows = await invoke<{ ruleId: string; activationId: string; summary: unknown }[]>(reopened.engine, "automations.activations", {});
  const [notification, task, both] = rules.map((rule) => rows.find(({ ruleId }) => ruleId === rule.id));
  expect(notification?.summary).toMatchObject({ notification: "sent", task: "disabled", notificationId: expect.any(String) });
  expect(task?.summary).toMatchObject({ notification: "disabled", task: "created", taskId: expect.any(String) });
  expect(both?.summary).toMatchObject({ notification: "sent", task: "created", notificationId: expect.any(String), taskId: expect.any(String) });
  const tasks = await invoke<TaskDto[]>(reopened.engine, "tasks.list", {});
  expect(tasks).toHaveLength(2);
  for (const row of [task, both])
    expect(tasks).toContainEqual(
      expect.objectContaining({
        type: "human",
        status: "open",
        origin: { kind: "automation", ruleId: row!.ruleId, activationId: row!.activationId },
      }),
    );
  const alerts = await invoke<{ title: string }[]>(reopened.engine, "notifications.list", {});
  expect(alerts.map(({ title }) => title).sort()).toEqual(["仅通知", "两种提醒"].sort());
  const manual = await invoke<{ activationId: string; summary: unknown }>(reopened.engine, "automations.runNow", { id: rules[0]!.id });
  expect(manual).toMatchObject({ activationId: expect.stringMatching(/^rem-/), summary: { state: "succeeded", notification: "sent", task: "disabled" } });
  expect(manual.activationId).not.toBe(notification!.activationId);
});

test("提醒任务创建后落盘失败，重启只读回原任务和已发通知", async () => {
  const { engine, reminders } = await start();
  const rule = await createReminder(engine, "保留确认身份", "both");
  const root = engine.vault.root;
  const slot = (fixture.now = at("01:15:00"));
  const original = VaultFiles.prototype.write;
  const write = vi.spyOn(VaultFiles.prototype, "write").mockImplementation(function (this: VaultFiles, name, bytes, options) {
    if (name.startsWith("automations/reminder-deliveries/") && JSON.parse(Buffer.from(bytes).toString("utf8")).task === "created") {
      throw new Error("合成中断：提醒任务已创建，确认未写入");
    }
    return original.call(this, name, bytes, options);
  });
  try {
    await expect(reminders.activate(rule.id, slot)).rejects.toThrow("确认未写入");
  } finally {
    write.mockRestore();
  }
  const [first] = await invoke<TaskDto[]>(engine, "tasks.list", {});
  expect(first).toMatchObject({ title: "保留确认身份", type: "human" });
  await stop(engine);
  const reopened = await start(root);
  await reopened.reminders.recover();
  expect((await reopened.reminders.activate(rule.id, slot))?.summary).toMatchObject({ notification: "sent", task: "created", taskId: first!.id });
  expect((await invoke<TaskDto[]>(reopened.engine, "tasks.list", {})).map(({ id }) => id)).toEqual([first!.id]);
  expect(await invoke(reopened.engine, "notifications.list", {})).toEqual([expect.objectContaining({ title: "保留确认身份" })]);
});

test.each(["before", "after"] as const)("观察评论在提交 %s 中断后按原效果核实，旧观察不补写", async (point) => {
  const { engine } = await start(undefined, false, { homecli: true });
  const task = await createTask(engine, "观察评论的原任务");
  const root = engine.vault.root;
  const intentId = randomUUID();
  const { data: plan } = await call<PlanSummary>(
    engine,
    "automations.plans.createObservation",
    {
      intentId,
      title: "原观察",
      target: { kind: "task", id: task.id },
      effect: "comment",
      everySeconds: 60,
      condition: { kind: "threshold", status: "open", seconds: 60 },
    },
    false,
    intentId,
  );
  expect(plan).toMatchObject({ intent: "enabled", nextAt: expect.any(String) });
  const stamp = plan.nextAt!;
  const comments = vi.spyOn(TasksService.prototype, "addComment");
  const originalWrite = VaultFiles.prototype.write;
  const write = vi.spyOn(VaultFiles.prototype, "write").mockImplementation(function (this: VaultFiles, name, bytes, options) {
    if (point === "after" && name.startsWith("automations/reminder-deliveries/") && JSON.parse(Buffer.from(bytes).toString("utf8")).comment === "written") {
      throw new Error("已提交评论，确认记录未写入");
    }
    return originalWrite.call(this, name, bytes, options);
  });
  if (point === "before") comments.mockRejectedValueOnce(new Error("评论提交前中断"));
  const activation = { ...plan, scheduledFor: stamp, source: "observation" as const, taskId: task.id, effect: "comment" as const };
  const occurrenceId = planReminderOccurrenceId(activation);
  fixture.now = new Date(stamp);
  try {
    await expect(fixture.reminders!.activatePlanReminder(activation)).rejects.toThrow(/评论/);
  } finally {
    write.mockRestore();
  }
  const read = (_running: RunningEngine) => Promise.resolve(fixture.reminders!.readPlanOccurrence(occurrenceId)!);
  const pending = await read(engine);
  const [effect] = pending.effects;
  expect(pending).toMatchObject({
    occurrenceId,
    plan: { planId: plan.planId, revision: plan.revision },
    state: "unknown",
    effects: [{ effectId: expect.any(String), kind: "task-comment", state: "unknown", recovery: "verify" }],
  });
  const observationComments = async (running: RunningEngine) => (await invoke<TaskDto>(running, "tasks.read", { id: task.id })).comments.filter(({ event }) => event === "observation");
  const actual = point === "after" ? [{ id: effect!.effectId, body: plan.title }] : [];
  expect(await observationComments(engine)).toMatchObject(actual);
  const pauseId = randomUUID();
  expect(
    await call(
      engine,
      "automations.plans.submit",
      {
        planId: plan.planId,
        expectedRevision: plan.revision,
        change: "set-intent",
        intent: "paused",
        intentId: pauseId,
      },
      false,
      pauseId,
    ),
  ).toMatchObject({ ok: true, data: { outcome: "completed" } });
  await stop(engine);
  const reopened = await start(root);
  await reopened.reminders.recover();
  // Restart recovery confirms a comment that actually landed; one that never landed stays for explicit verification.
  const recovered =
    point === "after"
      ? await read(reopened.engine)
      : (expect(await read(reopened.engine)).toEqual(pending), await invoke<PlanOccurrence>(reopened.engine, "automations.plans.recoverEffect", { planId: plan.planId, occurrenceId, effectId: effect!.effectId }));
  expect(recovered).toMatchObject({
    plan: pending.plan,
    occurrenceId,
    state: point === "after" ? "completed" : "cancelled",
    effects: [{ effectId: effect!.effectId, state: point === "after" ? "completed" : "not-accepted", receiptId: point === "after" ? effect!.effectId : null }],
  });
  await reopened.reminders.recover();
  expect(await read(reopened.engine)).toEqual(recovered);
  expect(await observationComments(reopened.engine)).toMatchObject(actual);
  expect(comments).toHaveBeenCalledTimes(1);
});

test("通知尝试无确认时只记录未知，并允许独立的建任务效果完成", async () => {
  const { engine, reminders } = await start();
  const rule = await createReminder(engine, "通知待核实", "both");
  const root = engine.vault.root;
  const slot = (fixture.now = at("01:15:00"));
  const notify = vi.spyOn(NotificationStore.prototype, "create").mockImplementationOnce(() => {
    throw new Error("无可读回的通知确认");
  });
  const first = await reminders.activate(rule.id, slot);
  expect(first?.summary).toMatchObject({ state: "unknown", notification: "unknown", task: "created", taskId: expect.any(String) });
  expect(notify).toHaveBeenCalledTimes(1);
  const occurrenceId = first!.activationId;
  const original = reminders.readPlanOccurrence(occurrenceId)!;
  const notification = original.effects.find(({ kind }) => kind === "notification")!;
  const recovery = { planId: rule.id, occurrenceId, effectId: notification.effectId };
  expect(notification.recovery).toBe("verify");
  expect(await invoke(engine, "automations.plans.recoverEffect", recovery)).toEqual(original);
  await stop(engine);
  const reopened = await start(root);
  await reopened.reminders.recover();
  expect(await reopened.reminders.activate(rule.id, slot)).toEqual(first);
  expect(await invoke(reopened.engine, "notifications.list", {})).toEqual([]);
  expect(notify).toHaveBeenCalledTimes(1);
});

test("只重试失败的建任务效果，并始终沿用原任务和原发生身份", async () => {
  const { engine, reminders } = await start();
  const rule = await createReminder(engine, "只重试失败的任务效果", "both");
  fixture.createFromRule.mockRejectedValueOnce(errors.notFound("暂不可访问"));
  const slot = (fixture.now = at("01:15:00"));
  const occurrenceId = (await reminders.activate(rule.id, slot))!.activationId;
  const original = reminders.readPlanOccurrence(occurrenceId)!;
  const effect = original.effects.find(({ kind }) => kind === "task-create")!;
  expect(effect).toMatchObject({ state: "failed", recovery: "retry" });
  const input = { planId: rule.id, occurrenceId, effectId: effect.effectId };
  const [a, b] = await Promise.all([invoke<PlanOccurrence>(engine, "automations.plans.recoverEffect", input), invoke<PlanOccurrence>(engine, "automations.plans.recoverEffect", input)]);
  expect(a).toEqual(b);
  expect(a.effects).toEqual([original.effects[0], expect.objectContaining({ effectId: effect.effectId, state: "completed", receiptId: effect.effectId })]);
  expect(fixture.createFromRule).toHaveBeenCalledTimes(2);
  expect(fixture.createFromRule.mock.calls[0]).toEqual(fixture.createFromRule.mock.calls[1]);
  expect(await invoke(engine, "notifications.list", {})).toHaveLength(1);
});

async function toolsFor(entry: ExternalEntry, engine: RunningEngine) {
  await invoke(engine, "plugins.setEnabled", { id: "mcp", enabled: true });
  const { token } = await invoke<{ token: string }>(engine, "access.keys.create", { purpose: "tool", name: "automations-domain-fixture" });
  await invoke(engine, "gateway.mcp.update", { enabled: true });
  return { external: await externalToolEntry(entry, engine, token), token };
}

test.each(externalEntries)("%s 取消规则只能作用于指定本机运行和发生", async (entry) => {
  let { engine } = await start();
  const { external, token } = await toolsFor(entry, engine);
  const capability = "automations.cancel";
  const rule = await invoke<Rule>(engine, "automations.create", { title: "取消夹具", trigger, action: { kind: "terminal", shell: "powershell", command: "Write-Output fixture" } });
  const state = statSync(engine.vault.stateDir, { bigint: true });
  const owner = createHash("sha256")
    .update(JSON.stringify([engine.vault.id, machineId(), filesystemIdentity(state), String(state.birthtimeNs)]))
    .digest("hex");
  const makeRun = (activationId: string, terminalOwner = owner) =>
    fixture.repo!.create("automation-run", { actionKind: "terminal", ruleId: rule.id, trigger: "manual", state: "running", startedAt: at("01:00:00").toISOString(), activationId, terminalOwner }, "");
  const original = await makeRun("act-original");
  const replacement = await makeRun("act-replacement");
  const foreign = await makeRun("act-foreign", "0".repeat(64));
  const cancelRun = vi.spyOn(AutomationsService.prototype, "cancelRun").mockReturnValue(true);
  const input = { id: rule.id, runId: original.id, activationId: "act-original", intentId: randomUUID() };
  const denied = { ok: false, error: { code: "CAPABILITY_NOT_EXPOSED" } };
  expect(await external.list()).not.toContain(capability);
  expect(await external.call(capability, input)).toMatchObject(denied);
  await expose(engine, capability);
  expect(await external.list()).toContain(capability);
  expect(await external.call(capability, { id: rule.id })).toMatchObject({ ok: false, error: { code: "INVALID_INPUT" } });
  for (const candidate of [
    { ...input, id: "wrong-rule" },
    { ...input, runId: replacement.id },
    { ...input, runId: foreign.id, activationId: "act-foreign" },
  ]) {
    expect(await external.call(capability, candidate)).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
  }
  const results = await Promise.all([external.call(capability, input), external.call(capability, input)]);
  expect(results).toEqual([
    { ok: true, data: { cancelled: true } },
    { ok: true, data: { cancelled: true } },
  ]);
  expect(await external.call(capability, { ...input, runId: replacement.id, activationId: "act-replacement" })).toMatchObject({ ok: false, error: { code: "IDEMPOTENCY_MISMATCH" } });
  expect(cancelRun).toHaveBeenCalledExactlyOnceWith(original.id);

  const interrupted = { ...input, runId: replacement.id, activationId: "act-replacement", intentId: randomUUID() };
  const completion = vi.spyOn(OperationReceipts.prototype, "complete").mockImplementationOnce(() => {
    throw new Error("取消已发出，回执写入中断");
  });
  try {
    expect(await external.call(capability, interrupted)).toMatchObject({ ok: false, error: { code: "INTERNAL" } });
  } finally {
    completion.mockRestore();
  }
  const unknown = { ok: false, error: { code: "RUN_UNKNOWN", details: { outcome: "unknown", operationId: expect.any(String) } } };
  expect(await external.call(capability, interrupted)).toMatchObject(unknown);
  expect(cancelRun.mock.calls).toEqual([[original.id], [replacement.id]]);
  await invoke(engine, "gateway.update", { capability, exposed: false });
  expect(await external.list()).not.toContain(capability);
  expect(await external.call(capability, input)).toMatchObject(denied);
  const root = engine.vault.root;
  await stop(engine);
  ({ engine } = await start(root));
  await expose(engine, capability);
  if (entry === "CLI") {
    const reopened = await externalToolEntry(entry, engine, token);
    expect(await reopened.call(capability, input)).toEqual(results[0]);
    expect(await reopened.call(capability, interrupted)).toMatchObject(unknown);
  }
  expect(cancelRun.mock.calls).toEqual([[original.id], [replacement.id]]);
});

test.each(externalEntries)("%s 终端环境与批准能力逐项开放，本机批准不能自签", async (entry) => {
  const dir = mkdtempSync(path.join(tmpdir(), "huhu-terminal-tools-"));
  dirs.push(dir);
  const desktopUserData = path.join(dir, "app");
  const vaultPath = path.join(dir, "vault");
  mkdirSync(desktopUserData);
  mkdirSync(vaultPath);
  const engine = await boot({ vaultPath, desktopUserData, create: true });
  engines.push(engine);
  const { external } = await toolsFor(entry, engine);
  const rule = await invoke<Rule>(engine, "automations.create", { title: "固定终端规则", trigger, action: { kind: "terminal", shell: "powershell", command: "Write-Output fixture" } });
  const ids = {
    get: "automations.terminal.environment.get",
    save: "automations.terminal.environment.save",
    review: "automations.terminal.approval.review",
    revoke: "automations.terminal.approval.revoke",
    approve: "automations.terminal.approval.approve",
  };
  const lookup = { ruleId: rule.id };
  const denied = { ok: false, error: { code: "CAPABILITY_NOT_EXPOSED" } };
  const name = "HUHU_RULE_SECRET_TEST";
  const unapproved = { ...lookup, expectedRevision: null, expectedRuleVersion: rule.version, names: [name], changes: [{ name, action: "keep" }], intentId: randomUUID() };
  let revoke = { ...lookup, expectedApprovalId: String(randomUUID()), expectedRuleVersion: rule.version, intentId: randomUUID() };

  expect(await external.list()).toEqual([]);
  for (const id of Object.values(ids)) expect(await external.call(id, lookup)).toMatchObject(denied);
  expect(
    await call(engine, "gateway.policy.preview", {
      changes: [
        { capability: ids.get, exposed: true },
        { capability: ids.approve, exposed: true },
      ],
    }),
  ).toMatchObject({ ok: false, error: { code: "INVALID_INPUT" } });
  await expose(engine, ids.get, ids.save, ids.review, ids.revoke);
  expect(new Set(await external.list())).toEqual(new Set([ids.get, ids.save, ids.review, ids.revoke]));
  expect(await external.call(ids.get, lookup)).toMatchObject({ ok: false, error: { code: "PERMISSION_DENIED" } });
  expect(await external.call(ids.save, unapproved)).toMatchObject({ ok: false, error: { code: "PERMISSION_DENIED" } });
  expect(await external.call(ids.approve, lookup)).toMatchObject(denied);

  const reviewed = await external.call<{ ruleVersion: string; target: string; names: string[]; approvalId: string | null }>(ids.review, lookup);
  if (process.platform === "win32") {
    expect(reviewed).toMatchObject({ ok: true, data: { command: "Write-Output fixture", approvalId: null } });
    if (!reviewed.ok) throw Error(reviewed.error.code);
    const approval = { ...lookup, expectedRuleVersion: reviewed.data.ruleVersion, target: reviewed.data.target, names: [name], expectedApprovalId: null };
    expect(await external.call(ids.approve, approval)).toMatchObject(denied);
    const { approvalId } = await invoke<{ approvalId: string }>(engine, ids.approve, approval);
    const writes = vi.spyOn(VaultFiles.prototype, "write");
    try {
      expect(await external.call(ids.review, lookup)).toMatchObject({ ok: true, data: { approvalId, names: [name] } });
      expect(await external.call(ids.get, lookup)).toMatchObject({ ok: true, data: { names: [name], states: { [name]: "unconfigured" } } });
      expect(writes).not.toHaveBeenCalled();
    } finally {
      writes.mockRestore();
    }
    expect(await external.call(ids.save, { ...unapproved, names: ["HUHU_RULE_SECRET_UNAPPROVED"] })).toMatchObject({ ok: false, error: { code: "PERMISSION_DENIED" } });
    const saved = await Promise.all([external.call(ids.save, unapproved), external.call(ids.save, unapproved)]);
    expect(saved[0]).toMatchObject({ ok: true, data: { revision: expect.any(String), names: [name] } });
    expect(saved[1]).toEqual(saved[0]);
    revoke = { ...revoke, expectedApprovalId: approvalId };
    const revoked = await Promise.all([external.call(ids.revoke, revoke), external.call(ids.revoke, revoke)]);
    expect(revoked).toEqual([
      { ok: true, data: { revoked: true } },
      { ok: true, data: { revoked: true } },
    ]);
    expect(await external.call(ids.get, lookup)).toMatchObject({ ok: false, error: { code: "PERMISSION_DENIED" } });
  } else {
    expect(reviewed).toMatchObject({ ok: false, error: { code: "PERMISSION_DENIED" } });
    expect(await external.call(ids.revoke, revoke)).toMatchObject({ ok: false, error: { code: "PERMISSION_DENIED" } });
  }

  for (const [id, input] of [
    [ids.get, lookup],
    [ids.save, unapproved],
    [ids.review, lookup],
    [ids.revoke, revoke],
  ] as const) {
    await invoke(engine, "gateway.update", { capability: id, exposed: false });
    expect(await external.list()).not.toContain(id);
    expect(await external.call(id, input)).toMatchObject(denied);
  }
});
