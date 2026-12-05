import { seedPluginPreferences } from "../../../apps/engine/test/fixtures/plugin-preferences.js";
import { mcpRequest, mcpRpc, openMcpSession } from "../../../packages/kernel/test/fixtures/mcp-http.js";
import { createHash, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { errors, type CapabilityCatalogEntry, type PlanOccurrence, type PlanSummary, type PlanWrite, type TaskDto, type TaskRuleDispatch } from "@huhu/contracts";
import { GatewayTokens, NotificationStore, OperationReceipts, TokenTable, WebSessions, type HuhuApi, type WebSessionPrincipal } from "@huhu/kernel";
import { directoryInstance, exportPackage, filesystemIdentity, importPackage, machineId, VaultFiles } from "@huhu/vault";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { boot, type RunningEngine } from "../../../apps/engine/src/boot.js";
import { run as runCli } from "../../../apps/cli/src/main.js";
import { AgentDispatch } from "../../homecli/src/engine/dispatch.js";
import { AgentDetector } from "../../homecli/src/engine/detect.js";
import { createAgentDispatchExecutor } from "../../tasks/src/engine/agent-dispatch-executor.js";
import type { TaskDispatchExecutor } from "../../tasks/src/engine/dispatch.js";
import type { DispatchReceipt, DispatchRecord } from "../../tasks/src/engine/dispatch-store.js";
import { TasksService } from "../../tasks/src/engine/service.js";
import { externalEntries, externalToolEntry, type ExternalEntry } from "../../tasks/test/external-tool-entry.js";
import { DEFAULT_TASK_SCAN_RULE_ID } from "../src/engine/default-task-scan.js";
import { AutomationsService } from "../src/engine/service.js";
import { Scheduler } from "../src/engine/scheduler.js";
import { TaskReminderPlans } from "../src/engine/task-reminder-plans.js";
import { taskScanToolDescriptors } from "../src/engine/task-scan-tools.js";
import type { TaskScanOccurrences } from "../src/engine/task-scan-occurrences.js";
import { planReminderOccurrenceId, ReminderDeliveries } from "../src/engine/reminder-deliveries.js";

const fixture = {
  now: new Date(),
  realtime: false,
  schedule: false,
  scheduler: undefined as Scheduler | undefined,
  repo: undefined as HuhuApi["vault"]["repo"] | undefined,
  hold: undefined as ((taskId: string, inputHash: string) => void) | undefined,
  scans: undefined as TaskScanOccurrences | undefined,
  reminders: undefined as ReminderDeliveries | undefined,
  ready: vi.fn<TaskDispatchExecutor["ready"]>(),
  dispatch: vi.fn<TaskDispatchExecutor["dispatch"]>(),
  accept: vi.fn<TaskRuleDispatch["acceptRule"]>(),
  createFromRule: vi.fn<TaskRuleDispatch["createFromRule"]>(),
  refresh: vi.fn<() => Promise<void>>(),
};
const fixtureNow = () => (fixture.realtime ? new Date() : fixture.now);

vi.mock("@huhu/plugin-automations/engine", async (original) => {
  const automations = await original<typeof import("../src/engine/index.js")>();
  return {
    ...automations,
    apply: ((ctx, api, opts) => {
      fixture.repo = api.vault.repo;
      const applied = automations.apply(
        ctx,
        {
          ...api,
          provide(name, service) {
            api.provide(name, service);
            if (name === "taskScanOccurrences") fixture.scans = service as TaskScanOccurrences;
            if (name === "automationReminderDeliveries") fixture.reminders = service as ReminderDeliveries;
            if (name === "automations") fixture.hold = (service as { holdRestoredInput: typeof fixture.hold }).holdRestoredInput;
          },
        },
        {
          ...opts,
          schedule: fixture.schedule,
          now: fixtureNow,
          refreshClis: fixture.refresh,
          cliAvailable: () => true,
        },
      );
      fixture.scheduler = applied.scheduler;
      return applied;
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
            fixture.accept.mockImplementation(dispatch.acceptRule);
            fixture.createFromRule.mockImplementation(dispatch.createFromRule);
            api.provide(name, { ...dispatch, acceptRule: fixture.accept, createFromRule: fixture.createFromRule } satisfies TaskRuleDispatch);
          },
        },
        {
          ...opts,
          now: fixtureNow,
          dispatchCheckMs: 50,
          dispatchExecutor: {
            ready: fixture.ready,
            targetEligibility: createAgentDispatchExecutor(api, machineId()).targetEligibility!,
            dispatch: fixture.dispatch,
            inspect: async () => "unknown",
          },
        },
      )) satisfies typeof tasks.apply,
  };
});

const engines: RunningEngine[] = [];
const dirs: string[] = [];
const at = (value: string) => new Date(`2030-02-01T${value}Z`);
const trigger = { preset: "every15", cron: "*/15 * * * *" };
const scanDir = "automations/task-scan-occurrences/";

beforeEach(() => {
  fixture.now = at("01:00:00");
  fixture.realtime = false;
  fixture.schedule = false;
  fixture.ready.mockReset().mockResolvedValue("busy");
  fixture.dispatch.mockReset().mockResolvedValue("accepted");
  fixture.accept.mockReset();
  fixture.createFromRule.mockReset();
  fixture.refresh.mockReset().mockResolvedValue(undefined);
  vi.spyOn(AgentDetector.prototype, "detect").mockResolvedValue([]);
});

afterEach(async () => {
  for (const engine of engines.splice(0)) await engine.shutdown();
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  fixture.scans = undefined;
  fixture.reminders = undefined;
  fixture.scheduler = undefined;
  fixture.hold = undefined;
  vi.restoreAllMocks();
});

async function start(vaultPath?: string, readOnly = false, choices: Readonly<Record<string, boolean>> = {}) {
  const create = vaultPath === undefined;
  if (!vaultPath) {
    vaultPath = mkdtempSync(path.join(tmpdir(), "huhu-task-occurrences-"));
    dirs.push(vaultPath);
    seedPluginPreferences(vaultPath, choices);
  }
  fixture.scans = undefined;
  fixture.reminders = undefined;
  const engine = await boot({ vaultPath, create, readOnly });
  engines.push(engine);
  if (create && !readOnly) await invoke(engine, "settings.update", { patch: { dateTime: { zone: "Asia/Taipei" } } });
  expect(fixture.scans).toBeDefined();
  return { engine, scans: fixture.scans!, reminders: fixture.reminders! };
}

async function stop(engine: RunningEngine) {
  await engine.shutdown();
  engines.splice(engines.indexOf(engine), 1);
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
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
const scanTools = Object.fromEntries(Object.entries(taskScanToolDescriptors).map(([key, descriptor]) => [key, descriptor.name])) as Record<keyof typeof taskScanToolDescriptors, string>;
const scanDraft = (title: string) => ({
  title,
  body: "扫描补充说明",
  trigger,
  action: { kind: "agent", input: { source: "tasks", tags: ["match"], includeUnscheduled: true } },
});

async function expose(engine: RunningEngine, ...capabilities: string[]) {
  for (const capability of capabilities) await invoke(engine, "gateway.update", { capability, exposed: true });
}

async function cli<T = unknown>(engine: RunningEngine, capability: string, input: unknown, args: string[] = []) {
  const output: string[] = [];
  await runCli(["call", capability, "--vault", engine.vault.root, "--json", "--input-json", JSON.stringify(input), ...args], {
    out: (line) => output.push(line),
    err: (line) => output.push(line),
  });
  return JSON.parse(output.join("")) as Awaited<ReturnType<typeof call<T>>>;
}

test("CLI 逐项开放任务扫描，写权限只保存和修改停用草稿", async () => {
  const { engine, scans } = await start();
  const draft = scanDraft("CLI 任务扫描草稿");
  const create = () => cli<Rule>(engine, scanTools.create, draft, ["--intent-key", "external-scan-create"]);
  expect(await create()).toMatchObject({ ok: false, error: { code: "CAPABILITY_NOT_EXPOSED" } });
  await expose(engine, scanTools.create, scanTools.update, "automations.setEnabled");
  const created = await create();
  expect(created).toMatchObject({ ok: true, data: { data: { enabled: false } } });
  expect(await create()).toEqual(created);
  await expose(engine, "automations.create", "automations.update");
  const generic = await cli<Rule>(engine, "automations.create", { ...draft, title: "通用入口保存扫描草稿" });
  expect(generic).toMatchObject({ ok: true, data: { body: "", data: { enabled: false } } });
  expect(await cli(engine, "automations.create", { ...draft, action: { kind: "terminal", shell: "powershell", command: "Write-Output fixture" } })).toMatchObject({
    ok: false,
    error: { code: "PERMISSION_DENIED" },
  });
  expect(await cli(engine, "automations.update", { id: generic.data.id, expectedVersion: generic.data.version, patch: {}, body: "通用入口更新" })).toMatchObject({ ok: true, data: { body: "" } });
  const target = { id: created.data.id, expectedVersion: created.data.version };
  expect(await cli(engine, scanTools.enable, target)).toMatchObject({ ok: false, error: { code: "CAPABILITY_NOT_EXPOSED" } });
  expect(await cli(engine, "automations.setEnabled", { ...target, enabled: true })).toMatchObject({ ok: false, error: { code: "PERMISSION_DENIED" } });
  for (const action of [
    { ...draft.action, input: { ...draft.action.input, env: { FIXTURE: "value" } } },
    { ...draft.action, input: { ...draft.action.input, spaceId: "caller-supplied" } },
    { ...draft.action, input: { source: "prompt", provider: "fixture", spaceId: "caller-supplied" } },
    { kind: "terminal", shell: "powershell", command: "Write-Output fixture" },
  ]) {
    expect(await cli(engine, scanTools.create, { ...draft, action })).toMatchObject({ ok: false, error: { code: "INVALID_INPUT" } });
  }
  const edited = await cli<Rule>(engine, scanTools.update, { ...target, patch: { title: "CLI 已编辑草稿" }, body: "版本化说明" });
  expect(edited).toMatchObject({ ok: true, data: { body: "版本化说明", data: { enabled: false } } });
  expect(await cli(engine, scanTools.update, { ...target, patch: { title: "陈旧更新" } })).toMatchObject({ ok: false, error: { code: "VERSION_CONFLICT" } });
  await expose(engine, scanTools.enable);
  expect(await cli(engine, scanTools.enable, target)).toMatchObject({ ok: false, error: { code: "VERSION_CONFLICT" } });
  const enabled = await cli<Rule>(engine, scanTools.enable, { ...target, expectedVersion: edited.data.version });
  expect(enabled).toMatchObject({ ok: true, data: { data: { enabled: true } } });
  expect(await cli(engine, scanTools.update, { ...target, expectedVersion: enabled.data.version, patch: { title: "活动规则改写" } })).toMatchObject({
    ok: false,
    error: { code: "INVALID_INPUT" },
  });
  expect(await cli(engine, scanTools.runNow, { ...target, expectedVersion: enabled.data.version, intentId: randomUUID() })).toMatchObject({
    ok: false,
    error: { code: "CAPABILITY_NOT_EXPOSED" },
  });
  expect(scans.list()).toEqual([]);
  expect(dispatchRecords(engine)).toEqual([]);
  await invoke(engine, "plugins.setEnabled", { id: "automations", enabled: false });
  const inactive = await invoke<CapabilityCatalogEntry[]>(engine, "capabilities.list", { includeInactive: true });
  for (const descriptor of Object.values(taskScanToolDescriptors)) {
    expect(inactive.find(({ name }) => name === descriptor.name)).toMatchObject({
      availability: "plugin-disabled",
      scope: descriptor.scope,
      risk: descriptor.risk,
      input: expect.any(Object),
      output: expect.any(Object),
    });
  }
  expect(await cli(engine, scanTools.create, draft)).toMatchObject({ ok: false, error: { code: "PLUGIN_DISABLED" } });
}, 20_000);

test("专用规则启用后触发真实计划，保护默认规则、已启用规则和恢复保留任务", async () => {
  fixture.schedule = true;
  const { engine, scans } = await start(undefined, false, { homecli: true });
  const scheduler = fixture.scheduler!;
  await invoke(engine, "automations.plans.defaultTaskScan", { action: "create" });
  const defaultRule = await invoke<Rule>(engine, "automations.read", { id: DEFAULT_TASK_SCAN_RULE_ID });
  const existing = await createRule(engine, "原已启用规则");
  const originalJobs = [DEFAULT_TASK_SCAN_RULE_ID, existing.id].sort();
  expect(scheduler.active().sort()).toEqual(originalJobs);
  fixture.realtime = true;
  const task = await createTask(engine, "下一计划点入队");
  const held = await createTask(engine, "恢复后保留原输入");
  fixture.hold!(held.id, held.inputHash);
  await expose(engine, scanTools.create, scanTools.update, scanTools.enable, scanTools.setEnabled, scanTools.delete);
  for (const rule of [defaultRule, existing]) {
    expect(await cli(engine, scanTools.update, { id: rule.id, expectedVersion: rule.version, patch: {}, body: "不应保存" })).toMatchObject({
      ok: false,
      error: { code: "INVALID_INPUT" },
    });
    expect(await invoke(engine, "automations.read", { id: rule.id })).toEqual(rule);
  }
  const created = await cli<Rule>(engine, scanTools.create, scanDraft("CLI 定时任务扫描"));
  expect(created).toMatchObject({ ok: true });
  const { id } = created.data;
  expect(scheduler.active().sort()).toEqual(originalJobs);
  const edited = await cli<Rule>(engine, scanTools.update, { id, expectedVersion: created.data.version, patch: { trigger: { ...trigger, cron: "* * * * * *" } } });
  expect(edited).toMatchObject({ ok: true });
  expect(scheduler.active().sort()).toEqual(originalJobs);
  expect(scans.lastScheduledFor(id)).toBeNull();
  const enabled = await cli<Rule>(engine, scanTools.enable, { id, expectedVersion: edited.data.version });
  expect(enabled).toMatchObject({ ok: true });
  expect(scheduler.active().sort()).toEqual([...originalJobs, id].sort());
  await vi.waitFor(
    () =>
      expect(scans.list()).toContainEqual(
        expect.objectContaining({
          ruleId: id,
          ruleVersion: enabled.data.version,
          scheduledForUTC: expect.any(String),
          finishedAt: expect.any(String),
          items: expect.arrayContaining([expect.objectContaining({ taskId: task.id, state: "accepted" }), expect.objectContaining({ taskId: held.id, state: "skipped", reason: "held-after-restore" })]),
        }),
      ),
    { timeout: 5000 },
  );
  const paused = await cli<Rule>(engine, scanTools.setEnabled, { id, expectedVersion: enabled.data.version, enabled: false });
  expect(paused).toMatchObject({ ok: true });
  expect(scheduler.active().sort()).toEqual(originalJobs);
  const count = scans.list().filter(({ ruleId }) => ruleId === id).length;
  expect(await cli(engine, scanTools.delete, { id, expectedVersion: paused.data.version })).toMatchObject({ ok: true });
  await createTask(engine, "规则删除后新增");
  await new Promise((resolve) => setTimeout(resolve, 2100));
  expect(scheduler.active().sort()).toEqual(originalJobs);
  expect(scans.list().filter(({ ruleId }) => ruleId === id)).toHaveLength(count);
  expect(dispatchRecords(engine).map(({ receipt }) => receipt.taskId)).toEqual([task.id]);
  expect(fixture.dispatch).not.toHaveBeenCalled();
}, 15_000);

test("同一 MCP HTTP 会话重交手动意图，Engine 重开后的新 HTTP 会话无法认领", async () => {
  const first = await start(undefined, false, { homecli: true, mcp: true });
  let { engine } = first;
  const task = await createTask(engine, "唯一应执行的合成任务");
  const rule = await createRule(engine, "MCP 扫描规则");
  const input = { id: rule.id, expectedVersion: rule.version, intentId: randomUUID() };
  const tool = scanTools.runNow.replaceAll(".", "_");
  const endpoint = () => `http://127.0.0.1:${engine.port}/mcp`;
  const { token } = await invoke<{ token: string }>(engine, "gateway.tokens.create", { name: "task-scan MCP fixture" });
  await invoke(engine, "gateway.mcp.update", { enabled: true });
  let session = await openMcpSession(endpoint(), token);
  const http = async (method: string, params: unknown) => {
    const response = await mcpRequest(endpoint(), token, mcpRpc(method, params), session);
    expect(response.status).toBe(200);
    return ((await response.json()) as { result: { structuredContent?: unknown; isError?: boolean; content?: { text: string }[]; tools?: { name: string; inputSchema: unknown; outputSchema: unknown }[] } }).result;
  };
  expect((await http("tools/list", {})).tools).toEqual([]);
  await expose(engine, scanTools.runNow, "automations.activations.dispatches", "automations.setEnabled", "automations.delete");
  const httpTool = (await http("tools/list", {})).tools?.find(({ name }) => name === tool);
  expect(httpTool).toMatchObject({ name: tool, inputSchema: { additionalProperties: false } });
  const callParams = { name: tool, arguments: input };
  const [accepted, duplicate] = await Promise.all([http("tools/call", callParams), http("tools/call", callParams)]);
  const receipt = accepted.structuredContent;
  expect(receipt).toMatchObject({ data: { activationId: expect.stringMatching(/^inv-ext-/), ruleVersion: rule.version, summary: { processed: 1, skipped: 0 } } });
  expect(duplicate.structuredContent).toEqual(receipt);
  expect(fixture.accept).toHaveBeenCalledTimes(1);
  const [occurrence] = first.scans.list();
  const { id: activationId } = occurrence!;
  expect(occurrence).toMatchObject({ ruleVersion: rule.version, scheduledForUTC: null, rule: { instructions: rule.body }, items: [{ taskId: task.id, state: "accepted" }] });
  expect(first.scans.lastScheduledFor(rule.id)).toBeNull();

  fixture.now = at("01:15:00");
  const paused = await cli<Rule>(engine, "automations.setEnabled", { id: rule.id, expectedVersion: rule.version, enabled: false });
  expect(paused).toMatchObject({ ok: true });
  fixture.now = at("01:30:00");
  expect(await first.scans.scheduled(rule.id, fixture.now)).toBeNull();
  expect(await cli(engine, "automations.delete", { id: rule.id, expectedVersion: paused.data.version })).toMatchObject({ ok: true });
  await createTask(engine, "删除规则后新增的合成任务");
  expect(await call(engine, scanTools.runNow, input, true)).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });

  expect((await http("tools/call", callParams)).structuredContent).toEqual(receipt);
  const mismatch = await http("tools/call", { ...callParams, arguments: { ...input, expectedVersion: paused.data.version } });
  expect(mismatch).toMatchObject({ isError: true, content: [expect.objectContaining({ text: expect.stringContaining("IDEMPOTENCY_MISMATCH") })] });
  const root = engine.vault.root;
  await stop(engine);
  ({ engine } = await start(root));
  expect((await mcpRequest(endpoint(), token, mcpRpc("tools/list"), session)).status).toBe(404);
  session = await openMcpSession(endpoint(), token);
  const reopenedTool = (await http("tools/list", {})).tools?.find(({ name }) => name === tool);
  expect(reopenedTool?.inputSchema).toEqual(httpTool?.inputSchema);
  expect(reopenedTool?.outputSchema).toEqual(httpTool?.outputSchema);
  expect(await http("tools/call", callParams)).toMatchObject({ isError: true, content: [expect.objectContaining({ text: expect.stringContaining("NOT_FOUND") })] });
  await invoke(engine, "gateway.update", { capability: scanTools.runNow, exposed: false });
  expect(await http("tools/call", callParams)).toMatchObject({ isError: true, content: [expect.objectContaining({ text: expect.stringContaining("CAPABILITY_NOT_EXPOSED") })] });
  expect(fixture.accept).toHaveBeenCalledTimes(1);
  expect(await cli(engine, "automations.activations.dispatches", { ruleId: rule.id, activationId })).toMatchObject({
    ok: true,
    data: { dispatches: [{ taskId: task.id, dispatchId: expect.any(String), state: "accepted" }] },
  });
  fixture.ready.mockResolvedValue("ready");
  await vi.waitFor(() => expect(fixture.dispatch).toHaveBeenCalledTimes(1));
  expect(dispatchRecords(engine)).toHaveLength(1);
}, 25_000);

test("两枚 HTTP bearer 隔离手动意图，等待后的撤权在落盘前生效", async () => {
  const { engine, scans } = await start(undefined, false, { homecli: true });
  const rule = await createRule(engine, "Bearer 扫描规则");
  const target = { id: rule.id, expectedVersion: rule.version };
  const input = { ...target, intentId: randomUUID() };
  const a = await invoke<{ id: string; token: string }>(engine, "gateway.tokens.create", { name: "synthetic-first" });
  const b = await invoke<{ id: string; token: string }>(engine, "gateway.tokens.create", { name: "synthetic-second" });
  await expose(engine, scanTools.runNow);
  const run = (token: string, request: object = input) => call<{ activationId: string }>(engine, scanTools.runNow, request, token);
  const [first, second] = await Promise.all([run(a.token), run(b.token)]);
  expect(first).toMatchObject({ ok: true, data: { ruleVersion: rule.version } });
  expect(second).toMatchObject({ ok: true, data: { ruleVersion: rule.version } });
  expect(second.data.activationId).not.toBe(first.data.activationId);
  expect(await run(a.token)).toEqual(first);
  expect(await run(b.token)).toEqual(second);
  expect(await run(a.token, { ...input, id: "different-rule" })).toMatchObject({ ok: false, error: { code: "IDEMPOTENCY_MISMATCH" } });
  expect(await run(a.token, { ...input, intentId: randomUUID(), expectedVersion: "stale" })).toMatchObject({ ok: false, error: { code: "VERSION_CONFLICT" } });
  expect(await run(a.token, { ...input, intentId: randomUUID(), dispatchId: "forged" })).toMatchObject({ ok: false, error: { code: "INVALID_INPUT" } });
  expect(await run(b.token, { ...input, intentId: randomUUID(), allowEarly: true })).toMatchObject({ ok: false, error: { code: "INVALID_INPUT" } });
  expect(await call(engine, "homecli.sessions.launch", {}, a.token)).toMatchObject({ ok: false, error: { code: "CAPABILITY_NOT_EXPOSED" } });
  const waits = fixture.refresh.mock.calls.length;
  let release = () => {};
  fixture.refresh.mockImplementationOnce(
    () =>
      new Promise<void>((resolve) => {
        release = resolve;
      }),
  );
  const inFlight = run(a.token, { ...input, intentId: randomUUID() });
  try {
    await vi.waitFor(() => expect(fixture.refresh).toHaveBeenCalledTimes(waits + 1));
    expect(await invoke(engine, "gateway.tokens.revoke", { id: a.id })).toEqual({ revoked: true });
  } finally {
    release();
  }
  expect(await inFlight).toMatchObject({ ok: false, error: { code: "PERMISSION_DENIED" } });
  expect(await run(b.token)).toEqual(second);
  expect(scans.list()).toHaveLength(2);

  let enteredPublication!: () => void;
  let continuePublication!: () => void;
  const entered = new Promise<void>((resolve) => {
    enteredPublication = resolve;
  });
  const proceed = new Promise<void>((resolve) => {
    continuePublication = resolve;
  });
  const originalWrite = VaultFiles.prototype.write;
  const pause = vi.spyOn(VaultFiles.prototype, "write").mockImplementation(async function (this: VaultFiles, rel, bytes, options) {
    if (rel.startsWith(`${scanDir}inv-ext-`) && options?.expectedVersion === null) {
      enteredPublication();
      await proceed;
    }
    return originalWrite.call(this, rel, bytes, options);
  });
  const atPublication = run(b.token, { ...input, intentId: randomUUID() });
  try {
    expect(await Promise.race([entered.then(() => "at-publication"), atPublication.then(() => "finished")])).toBe("at-publication");
    expect(await invoke(engine, "gateway.update", { capability: scanTools.runNow, exposed: false })).toMatchObject({ exposed: false });
  } finally {
    continuePublication();
    pause.mockRestore();
  }
  expect(await atPublication).toMatchObject({ ok: false, error: { code: "CAPABILITY_NOT_EXPOSED" } });
  expect(scans.list()).toHaveLength(2);
  expect(dispatchRecords(engine)).toEqual([]);
}, 20_000);

test("外部手动受理在派遣前丢失确认，重开仅补原名单", async () => {
  const first = await start(undefined, false, { homecli: true });
  const rule = await createRule(first.engine, "发生已落盘的外部扫描");
  const task = await createTask(first.engine, "原冻结任务");
  await expose(first.engine, scanTools.runNow);
  const input = { id: rule.id, expectedVersion: rule.version, intentId: randomUUID() };
  fixture.accept.mockRejectedValueOnce(new Error("合成中断：落盘后派遣前失联"));
  expect(await cli(first.engine, scanTools.runNow, input)).toMatchObject({ ok: false, error: { code: "INTERNAL" } });
  const [stored] = first.scans.list();
  expect(stored).toMatchObject({ ruleVersion: rule.version, finishedAt: null, items: [{ taskId: task.id, state: "pending" }] });
  expect(dispatchRecords(first.engine)).toEqual([]);
  const added = await createTask(first.engine, "重开后新增任务");
  fixture.now = at("01:01:00");
  const paused = await invoke<Rule>(first.engine, "automations.setEnabled", { id: rule.id, enabled: false });
  const changed = await invoke<Rule>(first.engine, "automations.update", { id: rule.id, expectedVersion: paused.version, patch: {}, body: "后续版本说明" });
  await stop(first.engine);
  const { engine, scans } = await start(first.engine.vault.root);
  const recovered = await cli(engine, scanTools.runNow, input);
  expect(recovered).toMatchObject({ ok: true, data: { activationId: stored!.id, ruleVersion: rule.version, summary: { processed: 1, skipped: 0 } } });
  expect(await cli(engine, scanTools.runNow, input)).toEqual(recovered);
  expect(await cli(engine, scanTools.runNow, { ...input, expectedVersion: changed.version })).toMatchObject({ ok: false, error: { code: "IDEMPOTENCY_MISMATCH" } });
  expect(await cli(engine, scanTools.runNow, { ...input, intentId: randomUUID() })).toMatchObject({ ok: false, error: { code: "VERSION_CONFLICT" } });
  expect(scans.list()).toMatchObject([{ id: stored!.id, rule: { instructions: rule.body }, items: [{ taskId: task.id, state: "accepted" }] }]);
  expect(dispatchRecords(engine)).toHaveLength(1);
  expect(dispatchRecords(engine)[0]?.receipt.taskId).not.toBe(added.id);
  expect(fixture.refresh).toHaveBeenCalledTimes(1);
}, 20_000);

test("公开扫描明细保留停用或删除前的派遣身份，未提交的原派遣失效", async () => {
  const { engine, scans } = await start(undefined, false, { homecli: true });
  const task = await createTask(engine, "实测待派任务");
  const rule = await createRule(engine, "挂起扫描");
  fixture.now = at("01:15:00");
  const occurrence = await scans.scheduled(rule.id, fixture.now);
  expect(occurrence?.items).toHaveLength(1);
  const identity = { ruleId: rule.id, activationId: occurrence!.id };
  const cli = <T = unknown>(capability: string, input: unknown) => call<T>(engine, capability, input, true);
  expect(await cli("automations.activations.dispatches", identity)).toMatchObject({ ok: false, error: { code: "CAPABILITY_NOT_EXPOSED" } });
  for (const capability of ["automations.activations.dispatches", "automations.setEnabled", "automations.delete", "tasks.dispatch.read", "tasks.dispatch.cancel"]) {
    await invoke(engine, "gateway.update", { capability, exposed: true });
  }
  expect(await cli("automations.activations.dispatches", { ...identity, ruleId: "another-rule" })).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
  const result = await cli<{ dispatches: { taskId: string; dispatchId: string; state: string }[] }>("automations.activations.dispatches", identity);
  expect(result).toMatchObject({ ok: true, data: { dispatches: [{ taskId: task.id, dispatchId: expect.any(String), state: "accepted" }] } });
  const { taskId, dispatchId } = result.data.dispatches[0]!;
  const target = { taskId, dispatchId };
  expect(await cli("automations.setEnabled", { id: rule.id, enabled: false })).toMatchObject({ ok: false, error: { code: "INVALID_INPUT" } });
  expect(await cli("automations.delete", { id: rule.id })).toMatchObject({ ok: false, error: { code: "INVALID_INPUT" } });
  const paused = await cli<Rule>("automations.setEnabled", { id: rule.id, expectedVersion: rule.version, enabled: false });
  expect(paused).toMatchObject({ ok: true, data: { data: { enabled: false } } });
  expect(await cli("automations.delete", { id: rule.id, expectedVersion: rule.version })).toMatchObject({ ok: false, error: { code: "VERSION_CONFLICT" } });
  expect(await cli("automations.delete", { id: rule.id, expectedVersion: paused.data.version })).toMatchObject({ ok: true });
  expect(await cli("automations.activations.dispatches", identity)).toEqual(result);
  await vi.waitFor(async () => expect(await cli("tasks.dispatch.read", target)).toMatchObject({ ok: true, data: { state: "stale_input" } }));
  const cancelled = await cli("tasks.dispatch.cancel", target);
  expect(cancelled).toMatchObject({ ok: true, data: { state: "stale_input" } });
  expect(await cli("tasks.dispatch.cancel", target)).toEqual(cancelled);
  expect(fixture.dispatch).not.toHaveBeenCalled();
}, 20_000);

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
  const agent = await createRule(engine, "不能从提醒入口运行的 Agent 规则");
  expect(await cli("automations.runNow", { id: agent.id, expectedVersion: agent.version, intentId: randomUUID() })).toMatchObject({ ok: false, error: { code: "PERMISSION_DENIED" } });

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
  expect(fixture.dispatch).not.toHaveBeenCalled();
}, 20_000);

async function createRule(engine: RunningEngine, title: string) {
  const rule = await invoke<Rule>(engine, "automations.create", {
    title,
    body: "第一版补充指令",
    trigger,
    action: { kind: "agent", input: { source: "tasks", tags: ["match"], maxConcurrent: 1, window: { kind: "today" }, includeUnscheduled: true } },
  });
  return invoke<Rule>(engine, "automations.setEnabled", { id: rule.id, enabled: true });
}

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

test("启用提醒由引擎拒绝过去和恰好到期的时刻，已落盘原意图在到期后仍可读回", async () => {
  const { engine } = await start(undefined, false, { homecli: true });
  const task = await createTask(engine, "按引擎时钟校验的提醒");
  const create = vi.spyOn(TaskReminderPlans.prototype, "create");
  for (const scheduledFor of [at("00:59:59").toISOString(), fixture.now.toISOString()]) {
    const intentId = randomUUID();
    expect(await call(engine, "automations.plans.createTaskReminder", { taskId: task.id, scheduledFor, intentId }, false, intentId)).toMatchObject({
      ok: false,
      error: { code: "INVALID_INPUT", message: "请选择未来时刻。" },
    });
  }
  const atCommit = at("01:05:00");
  const originalWrite = VaultFiles.prototype.write;
  const delayed = vi.spyOn(VaultFiles.prototype, "write").mockImplementation(function (this: VaultFiles, file, bytes, options) {
    if (file === "automations/task-reminder-plans.json") fixture.now = atCommit;
    return originalWrite.call(this, file, bytes, options);
  });
  try {
    const intentId = randomUUID();
    expect(await call(engine, "automations.plans.createTaskReminder", { taskId: task.id, scheduledFor: atCommit.toISOString(), intentId }, false, intentId)).toMatchObject({
      ok: false,
      error: { code: "INVALID_INPUT", message: "请选择未来时刻。" },
    });
    expect(await invoke(engine, "automations.plans.read", { planId: `task-reminder-${intentId}` })).toBeNull();
  } finally {
    delayed.mockRestore();
  }
  const scheduledFor = at("01:15:00").toISOString();
  const missing = { planId: `task-reminder-${randomUUID()}`, taskReminderScheduledFor: scheduledFor };
  expect(await call(engine, "automations.plans.read", missing)).toMatchObject({ ok: false, error: { code: "INVALID_INPUT" } });
  const intentId = randomUUID();
  const input = { taskId: task.id, scheduledFor, intentId };
  const saved = await call<PlanSummary>(engine, "automations.plans.createTaskReminder", input, false, intentId);
  expect(saved).toMatchObject({ ok: true, data: { nextAt: scheduledFor, intent: "enabled" } });
  fixture.now = at("01:16:00");
  const reminderPlans = create.mock.contexts.at(-1);
  if (!(reminderPlans instanceof TaskReminderPlans)) throw new Error("未捕获提醒服务实例");
  const plan = await reminderPlans.create(input, new AbortController().signal);
  expect(plan).toMatchObject({ planId: saved.data.planId, revision: saved.data.revision });
  expect(await call(engine, "automations.plans.read", { ...missing, planId: plan.planId })).toMatchObject({ ok: true, data: { planId: plan.planId, revision: plan.revision } });
  expect(await call(engine, "automations.plans.read", missing)).toMatchObject({ ok: true, data: null });
});

test.each((["reschedule", "set-intent", "delete"] as const).flatMap((change) => (["selected", "claimed"] as const).map((point) => ({ change, point }))))("关联任务提醒在 $point 时 $change，旧排期不递送", async ({ change, point }) => {
  const { engine } = await start(undefined, false, { homecli: true });
  const task = await createTask(engine, "关联提醒的原任务");
  const selected = deferred<Parameters<ReminderDeliveries["activateTaskReminder"]>[0]>();
  const claimed = deferred<void>();
  const release = deferred<void>();
  const queued = deferred<void>();
  const dispatch = ReminderDeliveries.prototype.activateTaskReminder;
  let effect: Promise<void> | undefined;
  const boundary = vi.spyOn(ReminderDeliveries.prototype, "activateTaskReminder").mockImplementation(function (this: ReminderDeliveries, plan) {
    selected.resolve(plan);
    return (effect = point === "selected" ? release.promise.then(() => dispatch.call(this, plan)) : dispatch.call(this, plan));
  });
  const writeFile = VaultFiles.prototype.write;
  const writeBoundary = vi.spyOn(VaultFiles.prototype, "write").mockImplementation(async function (this: VaultFiles, name, bytes, options) {
    const result = await writeFile.call(this, name, bytes, options);
    if (point === "claimed" && name.startsWith("automations/reminder-deliveries/") && options?.expectedVersion === null) {
      claimed.resolve();
      await release.promise;
    }
    return result;
  });
  const changeReminder = TaskReminderPlans.prototype.change;
  const planBoundary = vi.spyOn(TaskReminderPlans.prototype, "change").mockImplementation(function (this: TaskReminderPlans, input, signal) {
    const pending = changeReminder.call(this, input, signal);
    queued.resolve();
    return pending;
  });
  const tick = vi.spyOn(TaskReminderPlans.prototype, "tick");
  const scheduledFor = at("01:15:00").toISOString();
  const intentId = randomUUID();
  const { data: original } = await call<PlanSummary>(
    engine,
    "automations.plans.createTaskReminder",
    {
      taskId: task.id,
      scheduledFor,
      intentId,
    },
    false,
    intentId,
  );
  try {
    expect(original).toMatchObject({ intent: "enabled", nextAt: scheduledFor });
    const reminderPlans = tick.mock.contexts.at(-1);
    if (!(reminderPlans instanceof TaskReminderPlans)) throw new Error("未捕获提醒服务实例");
    await reminderPlans.tick();
    fixture.now = at("01:15:00");
    void reminderPlans.tick();
    const candidate = await selected.promise;
    expect(candidate).toMatchObject({ planId: original.planId, revision: original.revision, taskId: task.id, scheduledFor });
    const ref = { planId: original.planId, expectedRevision: original.revision, intentId: randomUUID() };
    const write: PlanWrite = change === "reschedule" ? { ...ref, change, trigger: { kind: "once", scheduledFor: at("01:30:00").toISOString() } } : change === "set-intent" ? { ...ref, change, intent: "paused" } : { ...ref, change };
    if (point === "claimed") await claimed.promise;
    const changeResult = call(engine, "automations.plans.submit", write, false, ref.intentId);
    if (point === "claimed") {
      await queued.promise;
      release.resolve();
    }
    expect(await changeResult).toMatchObject({ ok: true, data: { outcome: "completed" } });
    release.resolve();
    await effect;
    expect(boundary).toHaveBeenCalledTimes(1);
    const occurrenceId = planReminderOccurrenceId(candidate);
    const originalOccurrence = await invoke(engine, "automations.plans.readOccurrence", { occurrenceId });
    if (point === "selected") expect(originalOccurrence).toBeNull();
    else
      expect(originalOccurrence).toMatchObject({
        occurrenceId,
        plan: { planId: original.planId, revision: original.revision },
        state: "cancelled",
        effects: [{ kind: "notification", state: "not-accepted" }],
      });
    expect(await invoke(engine, "notifications.list", {})).toEqual([]);
    expect((await invoke<TaskDto>(engine, "tasks.read", { id: task.id })).comments).toEqual([]);
  } finally {
    release.resolve();
    await effect;
    writeBoundary.mockRestore();
    planBoundary.mockRestore();
  }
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
  const read = (running: RunningEngine) => invoke<PlanOccurrence>(running, "automations.plans.readOccurrence", { occurrenceId });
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
  const original = await invoke<PlanOccurrence>(engine, "automations.plans.readOccurrence", { occurrenceId });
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
  const original = await invoke<PlanOccurrence>(engine, "automations.plans.readOccurrence", { occurrenceId });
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

test("待处理筛选找到较早发生的子运行，无需把派遣受理改写成执行失败", async () => {
  const { engine, scans } = await start(undefined, false, { homecli: true });
  const rule = await createRule(engine, "跨发生待处理");
  const task = await createTask(engine, "目标暂不可用");
  fixture.ready.mockResolvedValue("unavailable");
  const first = await scans.invoke(rule.id);
  const accepted = first.items.find((item) => item.taskId === task.id)!;
  expect(accepted.state).toBe("accepted");
  await vi.waitFor(async () => {
    expect(await invoke(engine, "tasks.dispatch.read", { taskId: task.id, dispatchId: accepted.dispatchId })).toMatchObject({ state: "blocked" });
  });
  const current = await invoke<TaskDto>(engine, "tasks.read", { id: task.id });
  await invoke(engine, "tasks.setStatus", { id: task.id, expectedVersion: current.version, status: "completed" });
  fixture.now = at("01:15:00");
  const latest = await scans.invoke(rule.id);
  expect(latest.items.filter(({ state }) => state === "accepted")).toHaveLength(0);
  expect(await invoke(engine, "automations.plans.history", { planId: rule.id, state: "attention" })).toMatchObject({
    rows: [{ id: first.id, state: "completed", needsAttention: true }],
  });
  expect(await invoke(engine, "automations.plans.list", { state: "attention" })).toMatchObject({
    plans: [{ planId: rule.id, needsAttention: true, lastOccurrence: { occurrenceId: latest.id } }],
  });
});

function dispatchRecords(engine: RunningEngine): DispatchRecord[] {
  const dir = path.join(engine.vault.stateDir, "tasks", "dispatches");
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((name) => name.endsWith(".json"))
    .map((name) => JSON.parse(readFileSync(path.join(dir, name), "utf8")) as DispatchRecord);
}

test("真实两规则和工作台争同一任务，重交沿用原版本，运行长任务期间可读发生", async () => {
  const { engine, scans } = await start(undefined, false, { homecli: true });
  const a = await createRule(engine, "扫描甲");
  const b = await createRule(engine, "扫描乙");
  const task = await createTask(engine, "同一个任务");
  fixture.now = at("01:15:00");
  const slot = fixture.now;
  const input = { taskId: task.id, dispatchId: randomUUID(), expectedVersion: task.version, inputRevision: task.inputRevision, inputHash: task.inputHash };

  const [first, duplicate, second, desktop] = await Promise.all([
    scans.scheduled(a.id, slot),
    scans.scheduled(a.id, new Date("2030-02-01T09:15:00+08:00")),
    scans.scheduled(b.id, slot),
    call<DispatchReceipt>(engine, "tasks.dispatch", input),
  ]);
  expect(first).toEqual(duplicate);
  expect([first?.items[0], second?.items[0]].filter((row) => row?.state === "accepted").length + Number(desktop.ok)).toBe(1);
  expect(fixture.accept).toHaveBeenCalledTimes(2);
  const [winner] = dispatchRecords(engine);
  expect(dispatchRecords(engine)).toHaveLength(1);
  for (const row of [first!, second!]) {
    expect(row.finishedAt).toEqual(expect.any(String));
    const result = row.items[0]!;
    if (result.state === "accepted") expect(result).toMatchObject({ eventId: winner!.receipt.eventId, runId: winner!.receipt.runId });
    else expect(result).toMatchObject({ state: "skipped", reason: "task_occupied", blockingRunId: winner!.receipt.runId });
  }
  if (!desktop.ok) expect(desktop.error).toMatchObject({ details: { reason: "task_occupied", runId: winner!.receipt.runId } });
  await vi.waitFor(() => expect(dispatchRecords(engine)[0]?.receipt).toMatchObject({ state: "pending", reason: "waiting_resource" }));
  expect(fixture.dispatch).not.toHaveBeenCalled();

  // Dispatch acceptance completes independently of the eventual task execution.
  fixture.dispatch.mockImplementation(
    async () =>
      new Promise((resolve) => {
        releaseDispatch = () => resolve("accepted");
      }),
  );
  let releaseDispatch: (() => void) | undefined;
  fixture.ready.mockResolvedValue("ready");
  try {
    await vi.waitFor(() => expect(fixture.dispatch).toHaveBeenCalledTimes(1));
    fixture.now = at("01:16:00");
    const edited = await invoke<Rule>(engine, "automations.update", { id: a.id, expectedVersion: a.version, patch: {}, body: "第二版补充指令" });
    expect(edited.body).toBe("第二版补充指令");
    const added = await createTask(engine, "下一次才入选");
    expect(await scans.scheduled(a.id, slot)).toEqual(first);
    expect(first).toMatchObject({ ruleVersion: a.version, rule: { instructions: "第一版补充指令" } });
    expect(first?.items.map((item) => item.taskId)).toEqual([task.id]);
    expect(scans.read(first!.id)).toEqual(first);
    expect(scans.read(first!.id)?.items.some((item) => item.taskId === added.id)).toBe(false);
  } finally {
    releaseDispatch?.();
  }
});

test("写入发送边界时停用计划，原派遣从未调用 Agent", async () => {
  const { engine, scans } = await start(undefined, false, { homecli: true });
  const rule = await createRule(engine, "发送边界计划");
  await createTask(engine, "发送边界任务");
  fixture.now = at("01:15:00");
  fixture.ready.mockResolvedValue("ready");
  let interrupted = false;
  const write = VaultFiles.prototype.write;
  const gate = vi.spyOn(VaultFiles.prototype, "write").mockImplementation(async function (this: VaultFiles, rel, bytes, options) {
    if (!interrupted && rel.startsWith("tasks/dispatches/") && Buffer.from(bytes).includes('"state": "sending"')) {
      interrupted = true;
      await invoke(engine, "automations.setEnabled", { id: rule.id, expectedVersion: rule.version, enabled: false });
    }
    return write.call(this, rel, bytes, options);
  });
  try {
    expect((await scans.scheduled(rule.id, fixture.now))?.items).toMatchObject([{ state: "accepted" }]);
    await vi.waitFor(() => expect(dispatchRecords(engine)[0]?.receipt).toMatchObject({ state: "stale_input" }));
    expect(interrupted).toBe(true);
    expect(fixture.dispatch).not.toHaveBeenCalled();
  } finally {
    gate.mockRestore();
  }
});

test("扫描预览、发生冻结和首次受理复核已有会话与原生历史资格", async () => {
  const { engine, scans } = await start(undefined, false, { homecli: true });
  const rule = await createRule(engine, "扫描绑定目标");
  const [space] = await invoke<{ id: string; revision: number }[]>(engine, "homecli.workspaces.local.list", {});
  const existingTarget = { mode: "existing", sessionId: "synthetic-session" } as const;
  const history = { machineId: machineId(), spaceId: space!.id, spaceRevision: space!.revision, historyId: "b".repeat(64), historyRevision: "c".repeat(64) };
  const resumeTarget = { mode: "resume", nativeSessionId: randomUUID(), history } as const;
  const available = { state: "available" } as const;
  const unsupported = { state: "unsupported", reason: "fixture" } as const;
  const targetInfo = {
    ...resumeTarget,
    provider: "codex",
    spaceId: space!.id,
    spaceRevision: space!.revision,
    binding: null,
    configurationId: "d".repeat(64),
    available: true,
    reason: null,
    profile: "read-only",
    capabilities: {
      interactive: available,
      dispatch: available,
      liveSession: unsupported,
      coldResume: available,
      structuredReply: unsupported,
      structuredResult: unsupported,
      stop: unsupported,
      workspaceRead: unsupported,
      workspaceWrite: unsupported,
      command: unsupported,
      mcp: unsupported,
    },
  } satisfies Awaited<ReturnType<AgentDispatch["targets"]>>[number];
  const liveSession = {
    ...targetInfo,
    ...existingTarget,
    history: undefined,
    nativeSessionId: "thread-existing",
    configurationId: null,
    binding: { machineId: machineId(), sessionId: existingTarget.sessionId, coreId: "test-core", coreAddress: "t1", processGeneration: "test-generation", provider: "codex", nativeSessionId: "thread-existing" },
  } satisfies Awaited<ReturnType<AgentDispatch["targets"]>>[number];
  const ended = { ...liveSession, binding: null, available: false, reason: "session_ended" };
  const targets = vi.spyOn(AgentDispatch.prototype, "targets").mockResolvedValue([targetInfo, liveSession]);
  const create = (title: string, execution: Omit<NonNullable<TaskDto["execution"]>, "spaceId" | "model" | "effort" | "fast">) =>
    invoke<TaskDto>(engine, "tasks.create", { title, body: title, type: "agent", tags: ["match"], execution: { spaceId: space!.id, ...execution } });
  const existing = await create("已有会话", { provider: null, target: existingTarget });
  const resume = await create("原生恢复", { provider: "codex", target: resumeTarget });
  await invoke(engine, "gateway.update", { capability: "automations.preview", exposed: true });
  const input = { id: rule.id, expectedVersion: rule.version };
  type Preview = { ruleVersion: string; candidates: { taskId: string }[]; skipped: { taskId: string; reason: string; detail?: string }[] };

  targets.mockResolvedValue([
    { ...targetInfo, available: false, reason: "input_owned" },
    { ...liveSession, available: false, reason: "input_owned" },
  ]);
  const busy = await call<Preview>(engine, "automations.preview", input, true);
  expect(busy.data).toMatchObject({
    ruleVersion: rule.version,
    candidates: [],
    skipped: expect.arrayContaining([expect.objectContaining({ taskId: existing.id, reason: "session-busy", detail: "input_owned" }), expect.objectContaining({ taskId: resume.id, reason: "history-busy", detail: "input_owned" })]),
  });
  expect(await call(engine, "automations.preview", { ...input, expectedVersion: "stale" }, true)).toMatchObject({ ok: false, error: { code: "VERSION_CONFLICT" } });
  expect(fixture.refresh).not.toHaveBeenCalled();
  expect(scans.list()).toEqual([]);
  expect(dispatchRecords(engine)).toEqual([]);

  targets.mockResolvedValue([targetInfo, liveSession]);
  expect((await call<Preview>(engine, "automations.preview", input, true)).data?.candidates.map(({ taskId }) => taskId)).toEqual(expect.arrayContaining([existing.id, resume.id]));
  targets.mockResolvedValue([{ ...targetInfo, history: { ...history, historyRevision: "e".repeat(64) } }, ended]);
  const skipped = [
    { taskId: resume.id, reason: "history-unavailable", detail: "history_selection_changed" },
    { taskId: existing.id, reason: "session-unavailable", detail: "session_ended" },
  ];
  expect((await call<Preview>(engine, "automations.preview", input, true)).data?.skipped).toEqual(expect.arrayContaining(skipped.map((item) => expect.objectContaining(item))));
  const row = await scans.invoke(rule.id);
  expect(row.items).toEqual(expect.arrayContaining(skipped.map((item) => expect.objectContaining({ ...item, state: "skipped" }))));
  expect(fixture.accept).not.toHaveBeenCalled();
  expect(dispatchRecords(engine)).toEqual([]);
  const manual = { taskId: existing.id, dispatchId: randomUUID(), expectedVersion: existing.version, inputRevision: existing.inputRevision, inputHash: existing.inputHash };
  const rejected = { ok: false, error: { message: "所选会话已结束", details: { reason: "target_unavailable" } } };
  expect(await call(engine, "tasks.dispatch", manual)).toMatchObject(rejected);
  await expose(engine, "tasks.dispatch");
  expect(await call(engine, "tasks.dispatch", { ...manual, dispatchId: randomUUID() }, true)).toMatchObject(rejected);
  expect(dispatchRecords(engine)).toEqual([]);

  targets.mockResolvedValue([liveSession]);
  const accept = fixture.accept.getMockImplementation()!;
  fixture.accept.mockImplementationOnce((...args) => {
    targets.mockResolvedValue([ended]);
    return accept(...args);
  });
  expect((await scans.invoke(rule.id)).items).toContainEqual(expect.objectContaining({ taskId: existing.id, state: "skipped", reason: "target_unavailable", detail: "所选会话已结束" }));
  expect(dispatchRecords(engine)).toEqual([]);

  targets.mockResolvedValue([targetInfo]);
  const ready = await call<Preview>(engine, "automations.preview", input, true);
  expect(ready.data?.candidates.map(({ taskId }) => taskId)).toContain(resume.id);
  const next = await scans.invoke(rule.id);
  expect(next.items).toContainEqual(expect.objectContaining({ taskId: resume.id, state: "accepted" }));
  expect(fixture.dispatch).not.toHaveBeenCalled();
});

function liveScanTarget(space: { id: string; revision: number }, sessionId: string): Awaited<ReturnType<AgentDispatch["targets"]>>[number] {
  const available = { state: "available" } as const;
  const unsupported = { state: "unsupported", reason: "fixture" } as const;
  return {
    mode: "existing",
    sessionId,
    provider: "codex",
    spaceId: space.id,
    spaceRevision: space.revision,
    configurationId: null,
    binding: { machineId: machineId(), sessionId, coreId: "test-core", coreAddress: "t1", processGeneration: "test-generation", provider: "codex", nativeSessionId: `thread-${sessionId}` },
    available: true,
    reason: null,
    profile: "read-only",
    capabilities: {
      interactive: available,
      dispatch: available,
      liveSession: available,
      coldResume: unsupported,
      structuredReply: unsupported,
      structuredResult: unsupported,
      stop: unsupported,
      workspaceRead: unsupported,
      workspaceWrite: unsupported,
      command: unsupported,
      mcp: unsupported,
    },
  };
}

test.each(["preview", "freeze", "accept", "retry", "rule-revoked"] as const)("慢会话预检允许并发写入并复核最新配置（%s）", async (phase) => {
  const { engine, scans } = await start(undefined, false, { homecli: true });
  const rule = await createRule(engine, "慢目标扫描");
  const [space] = await invoke<{ id: string; revision: number }[]>(engine, "homecli.workspaces.local.list", {});
  const target = { mode: "existing", sessionId: "slow-session" } as const;
  const create = (title: string) => invoke<TaskDto>(engine, "tasks.create", { title, body: title, type: "agent", tags: ["match"], execution: { spaceId: space!.id, provider: null, target } });
  const task = await create("预检时改绑");
  const other = await create("同工作区候选");
  const plain = await invoke<TaskDto>(engine, "tasks.create", { title: "并发普通任务" });
  const started = deferred<void>();
  const release = deferred<void>();
  const gateOnProbe = phase === "retry" || phase === "rule-revoked" ? 2 : 1;
  const live = liveScanTarget(space!, target.sessionId);
  const targets = vi.spyOn(AgentDispatch.prototype, "targets").mockImplementation(async () => {
    if (targets.mock.calls.length === gateOnProbe) {
      started.resolve();
      await release.promise;
    }
    return [live];
  });
  const dispatchInput = { taskId: task.id, dispatchId: randomUUID(), expectedVersion: task.version, inputRevision: task.inputRevision, inputHash: task.inputHash };
  if (phase === "retry") {
    fixture.ready.mockResolvedValue("unavailable");
    await invoke(engine, "tasks.dispatch", dispatchInput);
    await vi.waitFor(() => expect(dispatchRecords(engine)[0]?.receipt).toMatchObject({ state: "blocked", reason: "target_unavailable" }));
  }
  if (phase === "rule-revoked") fixture.now = at("01:15:00");

  const result =
    phase === "preview"
      ? invoke(engine, "automations.preview", { id: rule.id, expectedVersion: rule.version })
      : phase === "freeze"
        ? scans.invoke(rule.id)
        : phase === "rule-revoked"
          ? scans.scheduled(rule.id, fixture.now)
          : phase === "retry"
            ? call(engine, "tasks.dispatch.retry", { taskId: task.id, dispatchId: dispatchInput.dispatchId, retryId: randomUUID() })
            : call(engine, "tasks.dispatch", dispatchInput);
  let mutation: Promise<unknown> | undefined;
  try {
    await started.promise;
    let written = false;
    mutation = (async () => {
      await invoke(engine, "tasks.setStatus", { id: plain.id, status: "completed", expectedVersion: plain.version });
      const { graphVersion } = await invoke<{ graphVersion: string }>(engine, "tasks.dependencies.graph", {});
      await invoke(engine, "tasks.dependencies.add", { beforeId: plain.id, afterId: other.id, expectedGraphVersion: graphVersion });
      if (phase === "rule-revoked") await invoke(engine, "automations.setEnabled", { id: rule.id, expectedVersion: rule.version, enabled: false });
      else await invoke(engine, "tasks.update", { id: task.id, expectedVersion: task.version, patch: { execution: { ...task.execution!, target: { ...target, sessionId: "replacement-session" } } } });
      written = true;
    })();
    await vi.waitFor(() => expect(written).toBe(true));
    release.resolve();
    if (phase === "preview") {
      expect(await result).toMatchObject({ candidates: [{ taskId: other.id }], skipped: expect.arrayContaining([expect.objectContaining({ taskId: task.id, reason: "session-unavailable" })]) });
    } else if (phase === "freeze") {
      expect(await result).toMatchObject({
        items: expect.arrayContaining([expect.objectContaining({ taskId: task.id, state: "skipped", reason: "session-unavailable" }), expect.objectContaining({ taskId: other.id, state: "accepted" })]),
      });
    } else if (phase === "rule-revoked") {
      expect(await result).toMatchObject({
        items: expect.arrayContaining([task, other].map(({ id }) => expect.objectContaining({ taskId: id, state: "skipped", reason: "schedule-revoked" }))),
      });
    } else {
      expect(await result).toMatchObject({ ok: false, error: { code: "VERSION_CONFLICT", details: { reason: "stale_input" } } });
    }
    expect(targets).toHaveBeenCalledTimes(phase === "freeze" || gateOnProbe === 2 ? 2 : 1);
    expect(dispatchRecords(engine).filter(({ receipt }) => receipt.taskId === task.id)).toHaveLength(phase === "retry" ? 1 : 0);
    expect(fixture.dispatch).not.toHaveBeenCalled();
  } finally {
    release.resolve();
    await Promise.allSettled([result, mutation]);
  }
});

test("扫描为预检期间完成前置的新候选补证后再冻结", async () => {
  const { engine, scans } = await start(undefined, false, { homecli: true });
  const rule = await createRule(engine, "补查新候选");
  const [space] = await invoke<{ id: string; revision: number }[]>(engine, "homecli.workspaces.local.list", {});
  const prerequisite = await invoke<TaskDto>(engine, "tasks.create", { title: "前置任务" });
  const create = (title: string, sessionId: string, prerequisiteIds: string[] = []) =>
    invoke<TaskDto>(engine, "tasks.create", { title, body: title, type: "agent", tags: ["match"], prerequisiteIds, execution: { spaceId: space!.id, provider: null, target: { mode: "existing", sessionId } } });
  const first = await create("起初可派", "first-session");
  const late = await create("前置完成后可派", "late-session", [prerequisite.id]);
  const other = await create("同工作区的新候选", "other-session", [prerequisite.id]);
  const unrelated = await invoke<TaskDto>(engine, "tasks.create", { title: "补证期间可写的任务" });
  const started = deferred<void>();
  const release = deferred<void>();
  const supplementStarted = deferred<void>();
  const supplementRelease = deferred<void>();
  const beforeAccept = deferred<void>();
  const acceptRelease = deferred<void>();
  const accept = fixture.accept.getMockImplementation()!;
  fixture.accept.mockImplementationOnce(async (...args) => {
    beforeAccept.resolve();
    await acceptRelease.promise;
    return accept(...args);
  });
  const firstTarget = liveScanTarget(space!, "first-session");
  const lateTargets = [liveScanTarget(space!, "late-session"), liveScanTarget(space!, "other-session")];
  const targets = vi
    .spyOn(AgentDispatch.prototype, "targets")
    .mockResolvedValue([firstTarget, ...lateTargets])
    .mockImplementationOnce(async () => {
      started.resolve();
      await release.promise;
      return [firstTarget];
    })
    .mockImplementationOnce(async () => {
      supplementStarted.resolve();
      await supplementRelease.promise;
      return lateTargets;
    });
  const result = scans.invoke(rule.id);
  let mutation: Promise<unknown> | undefined;
  try {
    await started.promise;
    await invoke(engine, "tasks.setStatus", { id: prerequisite.id, expectedVersion: prerequisite.version, status: "completed" });
    release.resolve();
    await Promise.race([supplementStarted.promise, beforeAccept.promise, result]);
    expect(scans.list()).toEqual([]);
    let written = false;
    mutation = (async () => {
      await invoke(engine, "tasks.setStatus", { id: unrelated.id, expectedVersion: unrelated.version, status: "completed" });
      await createRule(engine, "补证期间可写的规则");
      written = true;
    })();
    await vi.waitFor(() => expect(written).toBe(true));
    supplementRelease.resolve();
    await Promise.race([beforeAccept.promise, result]);
    expect(scans.list()[0]?.items).toEqual(expect.arrayContaining([first, late, other].map(({ id }) => expect.objectContaining({ taskId: id, state: "pending" }))));
    expect(targets).toHaveBeenCalledTimes(2);
  } finally {
    release.resolve();
    supplementRelease.resolve();
    acceptRelease.resolve();
    await Promise.allSettled([result, mutation]);
  }
  await result;
});

test("目标预检达到轮数上限时区分未核实候选与不可用目标", async () => {
  const { engine } = await start(undefined, false, { homecli: true });
  const rule = await createRule(engine, "限制目标补查次数");
  const [space] = await invoke<{ id: string; revision: number }[]>(engine, "homecli.workspaces.local.list", {});
  const sessionId = "live-session";
  const live = liveScanTarget(space!, sessionId);
  const tasks: TaskDto[] = [];
  for (const minute of [0, 1, 2, 3]) {
    tasks.push(
      await invoke<TaskDto>(engine, "tasks.create", {
        title: `第 ${minute} 分钟可派`,
        body: "已有会话中的任务",
        type: "agent",
        tags: ["match"],
        availableAt: at(`01:0${minute}:00`).toISOString(),
        execution: { spaceId: space!.id, provider: null, target: { mode: "existing", sessionId } },
      }),
    );
  }
  const targets = vi.spyOn(AgentDispatch.prototype, "targets").mockImplementation(async () => {
    fixture.now = at(`01:0${targets.mock.calls.length}:00`);
    return [live];
  });
  expect(await invoke(engine, "automations.preview", { id: rule.id, expectedVersion: rule.version })).toMatchObject({
    candidates: tasks.slice(0, 3).map(({ id }) => ({ taskId: id })),
    skipped: [{ taskId: tasks[3]!.id, reason: "target-preflight-incomplete" }],
  });
  expect(targets).toHaveBeenCalledTimes(3);
});

test("tasks.list 接下来与真实扫描预览共用前置、开始时间和损坏文件的判定", async () => {
  const { engine } = await start(undefined, false, { homecli: true });
  const rule = await createRule(engine, "依赖扫描");
  const prerequisite = await invoke<TaskDto>(engine, "tasks.create", { title: "准备文件" });
  const [space] = await invoke<{ id: string }[]>(engine, "homecli.workspaces.local.list", {});
  const startAt = new Date(fixture.now.getTime() + 60_000).toISOString();
  const task = await invoke<TaskDto>(engine, "tasks.create", {
    title: "发送文件",
    body: "核对再发送",
    type: "agent",
    tags: ["match"],
    execution: { spaceId: space!.id, provider: "codex" },
    prerequisiteIds: [prerequisite.id],
    startAt,
  });
  type Preview = { candidates: { taskId: string }[]; skipped: { taskId: string; reason: string; detail?: string }[] };
  const preview = () => invoke<Preview>(engine, "automations.preview", { id: rule.id, expectedVersion: rule.version });
  const next = async () => (await invoke<TaskDto[]>(engine, "tasks.list", { category: "next", type: "agent" })).map(({ id }) => id);
  const skipped = async (reason: string) => {
    expect(await next()).toEqual([]);
    expect(await preview()).toMatchObject({ candidates: [], skipped: expect.arrayContaining([{ taskId: task.id, reason: "task-blocked", detail: expect.stringContaining(reason), title: task.title }]) });
  };
  await skipped("等待前置");
  const done = await invoke<TaskDto>(engine, "tasks.setStatus", { id: prerequisite.id, status: "completed", expectedVersion: prerequisite.version });
  await skipped("最早可做时间");
  fixture.now = new Date(startAt);
  expect(await next()).toEqual([task.id]);
  expect((await preview()).candidates).toMatchObject([{ taskId: task.id }]);

  const file = path.join(engine.vault.root, done.path);
  writeFileSync(file, readFileSync(file, "utf8").replace("<task>", "<broken>"));
  await skipped(prerequisite.id);
  rmSync(file);
  await skipped(prerequisite.id);
});

test("预览后的前置重开在冻结时跳过，冻结后的失效配置在受理时跳过", async () => {
  const { engine, scans } = await start(undefined, false, { homecli: true });
  const rule = await createRule(engine, "复核发生");
  const a = await invoke<TaskDto>(engine, "tasks.create", { title: "前置" });
  const b = await createTask(engine, "有前置的扫描任务");
  const graph = await invoke<{ graphVersion: string }>(engine, "tasks.dependencies.graph", {});
  await invoke(engine, "tasks.dependencies.add", { beforeId: a.id, afterId: b.id, expectedGraphVersion: graph.graphVersion });
  const status = (task: TaskDto, status: TaskDto["status"]) => invoke<TaskDto>(engine, "tasks.setStatus", { id: task.id, expectedVersion: task.version, status });
  const completed = await status(a, "completed");
  expect(await invoke(engine, "automations.preview", { id: rule.id, expectedVersion: rule.version })).toMatchObject({ candidates: [{ taskId: b.id }] });
  const reopened = await status(completed, "open");
  const waiting = await scans.invoke(rule.id);
  expect(waiting.items).toContainEqual(expect.objectContaining({ taskId: b.id, state: "skipped", reason: "task-blocked", detail: expect.stringContaining("等待前置") }));
  expect(fixture.accept).not.toHaveBeenCalled();
  const done = await status(reopened, "completed");
  expect(done.id).toBe(a.id);
  const original = fixture.accept.getMockImplementation()!;
  fixture.accept.mockImplementationOnce(async (...args) => {
    const current = await invoke<TaskDto>(engine, "tasks.read", { id: b.id });
    await invoke(engine, "tasks.update", { id: b.id, expectedVersion: current.version, patch: { execution: null } });
    return original(...args);
  });
  const revoked = await scans.invoke(rule.id);
  expect(revoked.items).toContainEqual(expect.objectContaining({ taskId: b.id, state: "skipped", reason: "stale_input" }));
  expect(fixture.dispatch).not.toHaveBeenCalled();
  expect(dispatchRecords(engine)).toEqual([]);
});

test("冻结候选后关闭任务会明确跳过，同输入的并发人工与扫描只留一条记录", async () => {
  const { engine, scans } = await start(undefined, false, { homecli: true });
  const rule = await createRule(engine, "冻结与人工竞争");
  const closed = await createTask(engine, "冻结后关闭");
  const original = fixture.accept.getMockImplementation()!;
  fixture.accept.mockImplementationOnce(async (...args) => {
    await invoke(engine, "tasks.setStatus", { id: closed.id, expectedVersion: closed.version, status: "completed" });
    return original(...args);
  });
  expect((await scans.invoke(rule.id)).items).toContainEqual(expect.objectContaining({ taskId: closed.id, state: "skipped", reason: "task_unavailable", detail: "任务已完成" }));
  const task = await createTask(engine, "工作台与计划的同一输入");
  const [occurrence, manual] = await Promise.all([
    scans.invoke(rule.id),
    call<DispatchReceipt>(engine, "tasks.dispatch", { taskId: task.id, dispatchId: randomUUID(), expectedVersion: task.version, inputRevision: task.inputRevision, inputHash: task.inputHash }),
  ]);
  const item = occurrence.items.find(({ taskId }) => taskId === task.id)!;
  expect(Number(manual.ok) + Number(item.state === "accepted")).toBe(1);
  expect(dispatchRecords(engine).filter(({ receipt }) => receipt.taskId === task.id)).toHaveLength(1);
  expect(fixture.dispatch).not.toHaveBeenCalled();
});

test("工作台立即运行绑定规则版本，编辑及重开后重传仍投影原发生与派遣", async () => {
  const first = await start(undefined, false, { homecli: true });
  const { engine } = first;
  const rule = await createRule(engine, "工作台可重查的扫描");
  const task = await createTask(engine, "工作台派遣");
  const run = { id: rule.id, expectedVersion: rule.version, intentId: randomUUID() };
  const cap = "automations.runNow";
  expect(await call(engine, cap, { ...run, expectedVersion: "stale" })).toMatchObject({ ok: false, error: { code: "VERSION_CONFLICT" } });
  expect(first.scans.list()).toEqual([]);
  const [accepted, replay] = await Promise.all([call(engine, cap, run), call(engine, cap, run)]);
  expect(accepted).toMatchObject({ ok: true, data: { activationId: expect.stringMatching(/^inv-wb-/), summary: { processed: 1 } } });
  expect(replay).toEqual(accepted);
  const [occurrence] = first.scans.list();
  expect(occurrence).toMatchObject({ ruleVersion: rule.version, scheduledForUTC: null, items: [{ taskId: task.id, state: "accepted" }] });

  const edited = await invoke<Rule>(engine, "automations.update", { id: rule.id, expectedVersion: rule.version, patch: { trigger: { preset: "custom", cron: "0 9 * * *" } }, body: "改期后的指令" });
  expect(edited.data.enabled).toBe(true);
  expect(await invoke(engine, "automations.preview", { id: rule.id, expectedVersion: edited.version })).toMatchObject({ ruleVersion: edited.version, next: expect.arrayContaining([expect.stringMatching(/T01:00:00.000Z$/)]) });
  expect(await call(engine, "automations.update", { id: rule.id, expectedVersion: rule.version, patch: { title: "过期编辑" } })).toMatchObject({ ok: false, error: { code: "VERSION_CONFLICT" } });
  expect(first.scans.list()).toEqual([occurrence]);
  const root = engine.vault.root;
  await stop(engine);
  const reopened = await start(root);
  expect(await call(reopened.engine, cap, run)).toEqual(accepted);
  expect(await invoke(reopened.engine, "automations.activations", {})).toEqual([expect.objectContaining({ activationId: occurrence!.id, ruleId: rule.id })]);
  expect(await invoke(reopened.engine, "automations.activations.dispatches", { ruleId: rule.id, activationId: occurrence!.id })).toMatchObject({
    dispatches: [{ taskId: task.id, dispatchId: occurrence!.items[0]!.dispatchId, state: "accepted" }],
  });
  expect(dispatchRecords(reopened.engine)).toHaveLength(1);
});

test("同一 Web Key 重登后取回原扫描与派遣，另一个 Key 的相同意图独立", async () => {
  const { engine, scans } = await start(undefined, false, { homecli: true });
  const rule = await createRule(engine, "Web 扫描");
  const task = await createTask(engine, "可核对的原派遣");
  const input = { id: rule.id, expectedVersion: rule.version, intentId: randomUUID() };
  const keys = new GatewayTokens(path.join(engine.vault.stateDir, "gateways.json"), new TokenTable());
  const firstKey = keys.create({ name: "A", purpose: "web" });
  const secondKey = keys.create({ name: "B", purpose: "web" });
  const vaultInstance = JSON.stringify([engine.vault.id, ...directoryInstance(engine.vault.root)!]);
  const sessions = new WebSessions({
    vaultId: engine.vault.id,
    vaultInstance,
    authenticateKey: (bearer) => keys.authenticateKey(bearer),
    policy: { ttlMs: 60_000, maxSessionsPerKey: 2, maxSessions: 4, failuresPerAddress: { attempts: 2, windowMs: 1000 }, failuresGlobal: { attempts: 4, windowMs: 1000 } },
  });
  const generation = sessions.openGeneration(randomUUID());
  const login = (key: string) => {
    const result = generation.login({ webKey: key, remoteAddress: "127.0.0.1" });
    if (!result.ok) throw new Error("测试会话未建立");
    return result;
  };
  const run = (p: WebSessionPrincipal) => engine.dispatcher.call(p.caller, { capability: "automations.runNow", input, requestId: randomUUID(), idempotencyKey: randomUUID() }, p.signal, p.subject);
  try {
    const before = login(firstKey.token);
    const accepted = await run(before.principal);
    expect(accepted).toMatchObject({ ok: true, data: { activationId: expect.stringMatching(/^inv-wb-/), summary: { processed: 1 } } });
    expect(generation.logout(before.token)).toBe(true);
    const after = login(firstKey.token);
    expect(after.principal.caller).not.toBe(before.principal.caller);
    expect(await run(after.principal)).toEqual(accepted);
    expect(scans.list()).toHaveLength(1);
    expect(dispatchRecords(engine).map(({ receipt }) => receipt.taskId)).toEqual([task.id]);
    expect(await run(login(secondKey.token).principal)).toMatchObject({ ok: true });
    expect(scans.list()).toHaveLength(2);
    expect(dispatchRecords(engine)).toHaveLength(1);
  } finally {
    sessions.close();
  }
});

test("工作台模板规则以原意图重查一次真实任务和一次派遣", async () => {
  const { engine, scans } = await start(undefined, false, { homecli: true });
  const [space] = await invoke<{ id: string }[]>(engine, "homecli.workspaces.local.list", {});
  const rule = await invoke<Rule>(engine, "automations.create", {
    title: "模板旅程",
    body: "模板的原始要求",
    trigger,
    action: { kind: "agent", input: { source: "prompt", provider: "codex", spaceId: space!.id } },
  });
  const intent = { id: rule.id, expectedVersion: rule.version, intentId: randomUUID() };
  const first = await invoke<{ activationId: string }>(engine, "automations.runNow", intent);
  expect(await invoke(engine, "automations.runNow", intent)).toEqual(first);
  const row = scans.read(first.activationId);
  expect(row).toMatchObject({ ruleVersion: rule.version, items: [{ state: "accepted" }] });
  expect(await invoke(engine, "tasks.read", { id: row!.template!.taskId })).toMatchObject({
    title: "模板旅程",
    body: "模板的原始要求",
    origin: { kind: "automation", ruleId: rule.id, activationId: first.activationId },
  });
  expect(dispatchRecords(engine)).toHaveLength(1);
});

test("刷新未完成时保留扫描资格，冻结完成后重交不再刷新", async () => {
  const { engine, scans } = await start(undefined, false, { homecli: true });
  const rule = await createRule(engine, "等待 CLI 探测");
  const task = await createTask(engine, "应当入选的任务");
  fixture.now = at("01:15:00");
  const failed = new Error("合成探测超时");
  fixture.refresh.mockRejectedValueOnce(failed);
  await expect(scans.scheduled(rule.id, fixture.now)).rejects.toBe(failed);
  expect(scans.list()).toEqual([]);
  expect(fixture.accept).not.toHaveBeenCalled();
  const captured = await scans.scheduled(rule.id, fixture.now);
  expect(captured?.items).toMatchObject([{ taskId: task.id, state: "accepted" }]);
  expect(await scans.scheduled(rule.id, fixture.now)).toEqual(captured);
  expect(fixture.refresh).toHaveBeenCalledTimes(2);
  expect(fixture.accept).toHaveBeenCalledTimes(1);
});

test("模板任务落盘后改期，恢复保留原任务并由新时点派遣新模板", async () => {
  const first = await start(undefined, false, { homecli: true });
  const [space] = await invoke<{ id: string }[]>(first.engine, "homecli.workspaces.local.list", {});
  const created = await invoke<Rule>(first.engine, "automations.create", {
    title: "独立模板任务",
    body: "第一版模板正文",
    trigger,
    action: { kind: "agent", input: { source: "prompt", spaceId: space!.id, provider: "codex", model: "fixture-model", effort: "high", fast: true } },
  });
  const rule = await invoke<Rule>(first.engine, "automations.setEnabled", { id: created.id, enabled: true });
  fixture.now = at("01:15:00");
  const slot = fixture.now;
  const write = VaultFiles.prototype.write;
  const interrupted = new Error("创建模板任务后中断");
  const injection = vi.spyOn(VaultFiles.prototype, "write").mockImplementation(async function (this: VaultFiles, rel, bytes, options) {
    const result = await write.call(this, rel, bytes, options);
    if (rel.startsWith("Tasks/") && options?.expectedVersion === null) throw interrupted;
    return result;
  });
  try {
    await expect(first.scans.scheduled(rule.id, slot)).rejects.toBe(interrupted);
  } finally {
    injection.mockRestore();
  }
  const [frozen] = first.scans.list();
  const [task] = await invoke<TaskDto[]>(first.engine, "tasks.list", {});
  expect(frozen).toMatchObject({ finishedAt: null, template: { taskId: task!.id }, items: [], ruleVersion: rule.version });
  expect(task).toMatchObject({ body: "第一版模板正文", execution: { model: "fixture-model", effort: "high", fast: true }, origin: { kind: "automation", ruleId: rule.id, activationId: frozen!.id } });
  expect(dispatchRecords(first.engine)).toEqual([]);

  fixture.now = at("01:16:00");
  const changed = await invoke<Rule>(first.engine, "automations.update", { id: rule.id, expectedVersion: rule.version, patch: {}, body: "第二版模板正文" });
  await stop(first.engine);
  const reopened = await start(first.engine.vault.root);
  await reopened.scans.recover();
  expect(await invoke<TaskDto[]>(reopened.engine, "tasks.list", {})).toHaveLength(1);
  expect(dispatchRecords(reopened.engine)).toEqual([]);
  expect(await reopened.scans.scheduled(rule.id, slot)).toMatchObject({ items: [], template: { taskId: task!.id, issue: "schedule-revoked" } });

  fixture.now = at("01:30:00");
  const next = await reopened.scans.scheduled(rule.id, fixture.now);
  expect(next?.template?.taskId).not.toBe(task!.id);
  expect(next).toMatchObject({ ruleVersion: changed.version, items: [{ state: "accepted", taskId: next?.template?.taskId }] });
  expect(dispatchRecords(reopened.engine)).toHaveLength(1);
  expect(dispatchRecords(reopened.engine).find(({ receipt }) => receipt.taskId === next?.template?.taskId)?.snapshot.body).toBe("第二版模板正文");
});

test("模板预检失败保存原因，且不会创建任务或运行", async () => {
  const { engine, scans } = await start();
  const rule = await invoke<Rule>(engine, "automations.create", {
    title: "空间缺失的模板",
    body: "模板正文",
    trigger,
    action: { kind: "agent", input: { source: "prompt", spaceId: "space-missing", provider: "codex" } },
  });
  const result = await scans.invoke(rule.id);
  expect(result).toMatchObject({ scheduledForUTC: null, finishedAt: expect.any(String), template: { issue: "missing-space" }, items: [] });
  expect(await invoke<TaskDto[]>(engine, "tasks.list", {})).toEqual([]);
  expect(dispatchRecords(engine)).toEqual([]);
});

test.each(["occurrence", "acceptance", "finish"] as const)("%s 写入边界中断后停用，重开只核对已受理项", async (stage) => {
  const first = await start(undefined, false, { homecli: true });
  const rule = await createRule(first.engine, "带恢复的扫描");
  const a = await createTask(first.engine, "候选甲");
  const b = await createTask(first.engine, "候选乙");
  const future = await createTask(first.engine, "未到时间", undefined, at("03:00:00").toISOString());
  fixture.now = at("01:15:00");
  const slot = fixture.now;
  const write = VaultFiles.prototype.write;
  const error = new Error(`injected ${stage} interruption`);
  const boundary = vi.spyOn(VaultFiles.prototype, "write").mockImplementation(async function (this: VaultFiles, rel, bytes, options) {
    if (rel.startsWith(scanDir)) {
      const row = JSON.parse(Buffer.from(bytes).toString("utf8")) as NonNullable<ReturnType<TaskScanOccurrences["read"]>>;
      if (stage === "occurrence" && options?.expectedVersion === null) {
        await write.call(this, rel, bytes, options);
        throw error;
      }
      if (stage === "acceptance" && row.items.some((item) => item.state === "accepted")) throw error;
      if (stage === "finish" && row.finishedAt) throw error;
    }
    return write.call(this, rel, bytes, options);
  });
  try {
    await expect(first.scans.scheduled(rule.id, slot)).rejects.toBe(error);
  } finally {
    boundary.mockRestore();
  }

  const [frozen] = first.scans.list();
  expect(frozen).toMatchObject({ finishedAt: null, ruleVersion: rule.version, rule: { instructions: "第一版补充指令" } });
  expect(frozen!.items).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ taskId: a.id, inputHash: a.inputHash, expectedVersion: a.version, dispatchId: expect.any(String) }),
      expect.objectContaining({ taskId: b.id, inputHash: b.inputHash, expectedVersion: b.version, dispatchId: expect.any(String) }),
      expect.objectContaining({ taskId: future.id, state: "skipped", reason: "not-due" }),
    ]),
  );
  expect(first.scans.lastScheduledFor(rule.id)).toEqual(slot);
  const before = dispatchRecords(first.engine);
  expect(before).toHaveLength({ occurrence: 0, acceptance: 1, finish: 2 }[stage]);
  expect(frozen!.items.filter((item) => item.state === "accepted")).toHaveLength(stage === "finish" ? 2 : 0);
  fixture.now = at("01:16:00");
  await invoke(first.engine, "automations.update", { id: rule.id, expectedVersion: rule.version, patch: {}, body: "更新后的指令" });
  const added = await createTask(first.engine, "中断后新增");
  if (stage === "occurrence") {
    await invoke(first.engine, "tasks.update", { id: a.id, expectedVersion: a.version, patch: { body: "中断后修改任务输入" } });
  }
  await invoke(first.engine, "automations.setEnabled", { id: rule.id, enabled: false });
  await stop(first.engine);

  const reopened = await start(first.engine.vault.root);
  fixture.accept.mockClear();
  await reopened.scans.recover();
  const completed = reopened.scans.read(frozen!.id)!;
  expect(completed).toMatchObject({ ruleVersion: rule.version, rule: frozen!.rule, scheduledForUTC: slot.toISOString(), finishedAt: expect.any(String) });
  expect(completed.items.map(({ taskId, dispatchId }) => ({ taskId, dispatchId }))).toEqual(frozen!.items.map(({ taskId, dispatchId }) => ({ taskId, dispatchId })));
  expect(completed.items.some((item) => item.taskId === added.id)).toBe(false);
  expect(fixture.accept).not.toHaveBeenCalled();
  const after = dispatchRecords(reopened.engine);
  expect(after).toHaveLength(before.length);
  if (stage === "occurrence") expect(completed.items.find((item) => item.taskId === a.id)).toMatchObject({ state: "skipped", reason: "schedule-revoked" });
  for (const record of after) {
    const { receipt, snapshot } = record;
    expect(snapshot.source).toMatchObject({ ruleId: rule.id, ruleVersion: rule.version, instructions: "第一版补充指令", occurrenceId: completed.id });
    expect(completed.items.find((item) => item.taskId === receipt.taskId)).toMatchObject({ state: "accepted", dispatchId: receipt.dispatchId, eventId: receipt.eventId, runId: receipt.runId });
  }
  for (const record of before) expect(after).toEqual(expect.arrayContaining([expect.objectContaining({ receipt: expect.objectContaining({ eventId: record.receipt.eventId, runId: record.receipt.runId }) })]));
  expect(await reopened.scans.scheduled(rule.id, slot)).toEqual(completed);
});

test.each([false, true])("还原的扫描名单双份 Vault ID 策略下都仅作历史 (%s)", async (regenerateId) => {
  const first = await start(undefined, false, { homecli: true });
  const rule = await createRule(first.engine, "归档中的扫描");
  const task = await createTask(first.engine, "尚未受理的任务");
  fixture.now = at("01:15:00");
  const slot = fixture.now;
  const write = VaultFiles.prototype.write;
  const interrupted = new Error("扫描写入后中断");
  const boundary = vi.spyOn(VaultFiles.prototype, "write").mockImplementation(async function (this: VaultFiles, rel, bytes, options) {
    const result = await write.call(this, rel, bytes, options);
    if (rel.startsWith(scanDir) && options?.expectedVersion === null) throw interrupted;
    return result;
  });
  try {
    await expect(first.scans.scheduled(rule.id, slot)).rejects.toBe(interrupted);
  } finally {
    boundary.mockRestore();
  }
  const [frozen] = first.scans.list();
  expect(frozen).toMatchObject({ finishedAt: null, items: [expect.objectContaining({ state: "pending", taskId: task.id })] });
  expect(fixture.accept).not.toHaveBeenCalled();

  const base = mkdtempSync(path.join(tmpdir(), "huhu-scan-restore-"));
  dirs.push(base);
  const archive = path.join(base, "frozen.zip");
  const restoredPath = path.join(base, "restored");
  await exportPackage(first.engine.vault.root, archive);
  importPackage(archive, restoredPath, { regenerateId });
  await stop(first.engine);
  const restored = await start(restoredPath);
  expect(restored.engine.vault.id === first.engine.vault.id).toBe(!regenerateId);
  expect(restored.scans.list()).toEqual([frozen]);
  expect(restored.scans.lastScheduledFor(rule.id)).toBeNull();
  await restored.scans.recover();
  expect(await restored.scans.scheduled(rule.id, slot)).toEqual(frozen);
  expect(restored.scans.read(frozen!.id)).toEqual(frozen);
  expect(dispatchRecords(restored.engine)).toHaveLength(0);
  expect(fixture.accept).not.toHaveBeenCalled();
});

test("停用期间撤回未提交的派遣，启用后只补最近一轮且手动有独立身份", async () => {
  const { engine, scans } = await start(undefined, false, { homecli: true });
  const rule = await createRule(engine, "可启停的扫描");
  const first = await createTask(engine, "首轮任务");
  fixture.now = at("01:15:00");
  const initial = await scans.scheduled(rule.id, fixture.now);
  const accepted = initial!.items.find((item) => item.taskId === first.id);
  expect(accepted?.state).toBe("accepted");
  fixture.now = at("01:20:00");
  await invoke(engine, "automations.setEnabled", { id: rule.id, enabled: false });
  fixture.now = at("02:00:00");
  expect(await scans.scheduled(rule.id, at("01:30:00"))).toBeNull();
  expect(scans.lastScheduledFor(rule.id)).toEqual(at("01:15:00"));
  await vi.waitFor(async () => expect(await invoke<DispatchReceipt>(engine, "tasks.dispatch.read", { taskId: first.id, dispatchId: accepted?.dispatchId })).toMatchObject({ state: "stale_input" }));

  fixture.now = at("02:01:00");
  await invoke(engine, "automations.setEnabled", { id: rule.id, enabled: true });
  expect(await scans.scheduled(rule.id, at("02:00:00"))).toBeNull();
  const task = await createTask(engine, "离线才可运行", undefined, at("03:03:00").toISOString());
  fixture.now = at("03:05:00");
  const current = await invoke<Rule>(engine, "automations.read", { id: rule.id });
  const callback = vi.fn(async (ruleId: string, scheduledFor: Date) => {
    await scans.scheduled(ruleId, scheduledFor);
  });
  const scheduler = new Scheduler({ activate: callback, lastActivatedFor: (id) => scans.lastScheduledFor(id), now: () => fixture.now });
  scheduler.sync([{ id: rule.id, ...trigger, ...current.data, zone: "Asia/Taipei" }]);
  scheduler.stop();
  await Promise.all(callback.mock.results.map((result) => result.value as Promise<void>));
  expect(callback).toHaveBeenCalledExactlyOnceWith(rule.id, at("03:00:00"), "schedule", expect.any(Function));
  expect(scans.list().find((row) => row.scheduledForUTC === at("03:00:00").toISOString())).toMatchObject({
    ruleVersion: current.version,
    items: expect.arrayContaining([expect.objectContaining({ taskId: task.id, state: "accepted" })]),
  });
  const [manual1, manual2] = await Promise.all([scans.invoke(rule.id), scans.invoke(rule.id)]);
  expect(manual1.id).not.toBe(manual2.id);
  expect([manual1.scheduledForUTC, manual2.scheduledForUTC]).toEqual([null, null]);
  expect(scans.lastScheduledFor(rule.id)).toEqual(at("03:00:00"));
  await invoke(engine, "automations.delete", { id: rule.id });
  expect(await scans.scheduled(rule.id, at("01:15:00"))).toEqual(initial);
});

async function toolsFor(entry: ExternalEntry, engine: RunningEngine) {
  await invoke(engine, "plugins.setEnabled", { id: "mcp", enabled: true });
  const { token } = await invoke<{ token: string }>(engine, "gateway.tokens.create", { name: "automations-domain-fixture" });
  await invoke(engine, "gateway.mcp.update", { enabled: true });
  return { external: await externalToolEntry(entry, engine, token), token };
}

test.each(externalEntries)("%s 逐项开放、撤销和重查任务跟进", async (entry) => {
  let { engine } = await start(undefined, false, { homecli: true });
  const task = await createTask(engine, "跟进领域测试任务");
  const { external, token } = await toolsFor(entry, engine);
  const ids = { get: "automations.followUps.get", schedule: "automations.followUps.schedule", cancel: "automations.followUps.cancel" };
  const lookup = { taskId: task.id };
  const input = { ...lookup, expectedTaskVersion: task.version, scheduledFor: at("02:00:00").toISOString(), expectedRevision: null, intentId: randomUUID() };
  const denied = { ok: false, error: { code: "CAPABILITY_NOT_EXPOSED" } };
  expect(await external.list()).toEqual([]);
  expect(await external.call(ids.get, lookup)).toMatchObject(denied);
  expect(await external.call(ids.schedule, input)).toMatchObject(denied);
  expect(await external.call(ids.cancel, lookup)).toMatchObject(denied);

  await expose(engine, ids.get);
  expect(await external.list()).toEqual([ids.get]);
  const writes = vi.spyOn(VaultFiles.prototype, "write");
  try {
    expect(await external.call(ids.get, lookup)).toEqual({ ok: true, data: null });
    expect(await external.call(ids.get, { taskId: "task-wrong" })).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
    expect(writes).not.toHaveBeenCalled();
    expect(fixture.dispatch).not.toHaveBeenCalled();
  } finally {
    writes.mockRestore();
  }

  await expose(engine, ids.schedule);
  expect(await external.list()).toContain(ids.schedule);
  expect(await external.call(ids.schedule, { ...input, expectedTaskVersion: "stale" })).toMatchObject({ ok: false, error: { code: "VERSION_CONFLICT" } });
  const pending = () => external.call<{ revision: string }>(ids.schedule, input);
  const [first, repeat] = await Promise.all([pending(), pending()]);
  expect(first).toMatchObject({ ok: true, data: { state: "scheduled", scheduledFor: input.scheduledFor } });
  expect(repeat).toEqual(first);
  if (!first.ok) throw Error(first.error.code);
  expect(await pending()).toEqual(first);
  expect(await external.call(ids.schedule, { ...input, scheduledFor: at("03:00:00").toISOString() })).toMatchObject({ ok: false, error: { code: "IDEMPOTENCY_MISMATCH" } });

  await expose(engine, ids.cancel);
  const cancel = { ...lookup, expectedRevision: first.data.revision, intentId: randomUUID() };
  if (entry === "HTTP MCP") {
    const other = await externalToolEntry(entry, engine, token);
    expect(await other.call(ids.get, lookup)).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
    expect(await other.call(ids.cancel, cancel)).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
  }
  const calls = await Promise.all([external.call(ids.cancel, cancel), external.call(ids.cancel, cancel)]);
  expect(calls[0]).toMatchObject({ ok: true, data: { state: "cancelled" } });
  expect(calls[1]).toEqual(calls[0]);
  expect(await external.call(ids.cancel, { ...cancel, intentId: randomUUID() })).toMatchObject({ ok: false, error: { code: "VERSION_CONFLICT" } });
  expect(await external.call(ids.get, lookup)).toEqual(calls[0]);

  for (const [id, args] of [
    [ids.get, lookup],
    [ids.schedule, input],
    [ids.cancel, cancel],
  ] as const) {
    await invoke(engine, "gateway.update", { capability: id, exposed: false });
    expect(await external.list()).not.toContain(id);
    expect(await external.call(id, args)).toMatchObject(denied);
  }
  const root = engine.vault.root;
  await stop(engine);
  ({ engine } = await start(root));
  await expose(engine, ids.get, ids.schedule, ids.cancel);
  const reopened = await externalToolEntry(entry, engine, token);
  if (entry === "CLI") {
    expect(await reopened.call(ids.schedule, input)).toEqual(first);
    expect(await reopened.call(ids.cancel, cancel)).toEqual(calls[0]);
  } else {
    expect(await reopened.call(ids.schedule, input)).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
    expect(await reopened.call(ids.cancel, cancel)).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
  }
  expect(await call(engine, ids.get, lookup)).toEqual(calls[0]);
  expect(dispatchRecords(engine)).toEqual([]);
});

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

test("AW6 AU17 同一计划区分源插件停用和只读，外部只发现批准的领域能力", async () => {
  let { engine } = await start(undefined, false, { homecli: true });
  const task = await createTask(engine, "AW6 原任务");
  const reminderIntent = randomUUID();
  const created = await call<PlanSummary>(
    engine,
    "automations.plans.createTaskReminder",
    {
      taskId: task.id,
      scheduledFor: at("23:00:00").toISOString(),
      intentId: reminderIntent,
      startPaused: true,
    },
    false,
    reminderIntent,
  );
  expect(created).toMatchObject({ ok: true, data: { availability: { state: "ready" }, intent: "paused" } });
  const observeIntent = randomUUID();
  const observation = await call<PlanSummary>(
    engine,
    "automations.plans.createObservation",
    {
      title: "AW6 原任务状态",
      target: { kind: "task", id: task.id },
      condition: { kind: "change" },
      everySeconds: 60,
      intentId: observeIntent,
      startPaused: true,
    },
    false,
    observeIntent,
  );
  expect(observation).toMatchObject({ ok: true, data: { availability: { state: "ready" }, intent: "paused" } });

  const { planId, revision } = created.data;
  const read = (id: string) => invoke<PlanSummary>(engine, "automations.plans.read", { planId: id });
  const allowed = "automations.followUps.get";
  await expose(engine, allowed);
  for (const entry of externalEntries) {
    const { external } = await toolsFor(entry, engine);
    expect(await external.list()).toEqual([allowed]);
    expect(await external.call(allowed, { taskId: task.id })).toMatchObject({ ok: true, data: null });
    expect(await external.call("automations.plans.list", {})).toMatchObject({ ok: false, error: { code: "CAPABILITY_NOT_EXPOSED" } });
  }

  await invoke(engine, "plugins.setEnabled", { id: "tasks", enabled: false });
  for (const before of [created.data, observation.data]) {
    const unavailable = await read(before.planId);
    expect(unavailable).toMatchObject({
      planId: before.planId,
      revision: before.revision,
      nextAt: null,
      intent: "paused",
      availability: { state: "blocked", reason: "plugin-disabled" },
    });
    expect(unavailable.actions).not.toContain("resume");
  }
  const update = async (plan: PlanSummary, intent: "enabled" | "paused") => {
    const intentId = randomUUID();
    return call(
      engine,
      "automations.plans.submit",
      {
        planId: plan.planId,
        expectedRevision: plan.revision,
        intentId,
        change: "set-intent",
        intent,
      },
      false,
      intentId,
    );
  };
  expect(await update(observation.data, "enabled")).toMatchObject({ ok: true, data: { outcome: "not-accepted", error: { code: "INVALID_INPUT" } } });
  await invoke(engine, "plugins.setEnabled", { id: "tasks", enabled: true });
  expect(await read(planId)).toMatchObject({ planId, revision, intent: "paused", availability: { state: "ready" } });
  expect((await read(planId)).actions).toContain("resume");

  const vault = engine.vault.root;
  await stop(engine);
  ({ engine } = await start(vault, true));
  const readonly = await read(planId);
  expect(readonly).toMatchObject({ planId, revision, actions: [], nextAt: null, availability: { state: "blocked", reason: "read-only" } });
  expect(await update(readonly, "enabled")).toMatchObject({
    ok: false,
    error: { code: "READ_ONLY_VAULT", message: "Vault 以只读方式打开" },
  });
  expect(await read(planId)).toEqual(readonly);
});

test("切换设置时区改变任务扫描的今天和 00:15 预览，已受理项保持原身份", async () => {
  fixture.now = new Date("2026-12-01T15:00:00Z");
  const { engine, scans } = await start(undefined, false, { homecli: true });
  const changeZone = (zone: string) => invoke(engine, "settings.update", { patch: { dateTime: { zone } } });
  await changeZone("UTC");
  const draft = await invoke<Rule>(engine, "automations.create", {
    ...scanDraft("工作台时区跟随扫描"),
    trigger: { preset: "daily", cron: "15 0 * * *" },
    action: { kind: "agent", input: { source: "tasks", window: { kind: "today" }, includeUnscheduled: false } },
  });
  const rule = await invoke<Rule>(engine, "automations.setEnabled", { id: draft.id, enabled: true, expectedVersion: draft.version });
  const first = await createTask(engine, "台北 12 月 1 日", [], "2026-12-01T15:30:00Z");
  const second = await createTask(engine, "台北 12 月 2 日", [], "2026-12-01T16:01:00Z");
  fixture.now = new Date("2026-12-01T16:30:00Z");
  const preview = () => invoke(engine, "automations.preview", { id: rule.id, expectedVersion: rule.version });
  expect(await preview()).toMatchObject({
    next: ["2026-12-02T00:15:00.000Z", "2026-12-03T00:15:00.000Z", "2026-12-04T00:15:00.000Z"],
    candidates: expect.arrayContaining([expect.objectContaining({ taskId: first.id }), expect.objectContaining({ taskId: second.id })]),
  });
  const accepted = await scans.invoke(rule.id);
  await changeZone("Asia/Taipei");
  expect(await preview()).toMatchObject({
    next: ["2026-12-02T16:15:00.000Z", "2026-12-03T16:15:00.000Z", "2026-12-04T16:15:00.000Z"],
    candidates: [],
    skipped: expect.arrayContaining([expect.objectContaining({ taskId: first.id, reason: "outside-window" }), expect.objectContaining({ taskId: second.id, reason: "task-occupied" })]),
  });
  expect(scans.list()).toContainEqual(accepted);
  const plan = await invoke<{ nextAt: string }>(engine, "automations.plans.read", { planId: rule.id });
  expect(plan.nextAt).toBe("2026-12-02T16:15:00.000Z");
});
