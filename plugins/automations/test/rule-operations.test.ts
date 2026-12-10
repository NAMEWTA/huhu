import { seedPluginPreferences } from "../../../apps/engine/test/fixtures/plugin-preferences.js";
import { createHash, randomUUID } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { ActionDirectorySchema, PlanMutationResultSchema } from "@huhu/contracts";
import { OperationReceipts, type HuhuApi } from "@huhu/kernel";
import { filesystemIdentity, machineId, VaultFiles } from "@huhu/vault";
import { afterEach, expect, test, vi } from "vitest";
import { boot, type RunningEngine } from "../../../apps/engine/src/boot.js";
import { externalEntries, externalToolEntry, type ExternalEntry } from "../../tasks/test/external-tool-entry.js";
import { AutomationsService } from "../src/engine/service.js";
const fixture = { repo: undefined as HuhuApi["vault"]["repo"] | undefined };
vi.mock("@huhu/plugin-automations/engine", async (original) => {
  const plugin = await original<typeof import("../src/engine/index.js")>();
  return {
    ...plugin,
    apply: ((ctx, api, opts) => {
      fixture.repo = api.vault.repo;
      return plugin.apply(ctx, api, opts);
    }) satisfies typeof plugin.apply,
  };
});

const engines: RunningEngine[] = [];
const dirs: string[] = [];
const at = (value: string) => new Date(`2030-02-01T${value}Z`);
const trigger = { preset: "every15", cron: "*/15 * * * *" };

afterEach(async () => {
  for (const engine of engines.splice(0)) await engine.shutdown();
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  vi.restoreAllMocks();
});

async function start(vaultPath?: string, readOnly = false, choices: Readonly<Record<string, boolean>> = {}) {
  const create = vaultPath === undefined;
  if (!vaultPath) {
    vaultPath = mkdtempSync(path.join(tmpdir(), "huhu-task-occurrences-"));
    dirs.push(vaultPath);
    seedPluginPreferences(vaultPath, choices);
  }
  const engine = await boot({ vaultPath, create, readOnly });
  engines.push(engine);
  if (create && !readOnly) await invoke(engine, "settings.update", { patch: { dateTime: { zone: "Asia/Taipei" } } });
  return { engine };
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

type Rule = { id: string; version: string; body: string; data: { updatedAt: string; enabled: boolean; missedRunGraceMinutes: number } };

async function expose(engine: RunningEngine, ...capabilities: string[]) {
  for (const capability of capabilities) await invoke(engine, "gateway.update", { capability, exposed: true });
}

test("外部只读动作边界与提醒创建意图跨重启沿用原计划", async () => {
  let { engine } = await start(undefined, false, { homecli: true });
  const draft = {
    actionId: "automations.reminder.notify",
    target: { kind: "vault", id: engine.vault.id },
    params: { text: "通知测试", mode: "notification" },
    trigger: { kind: "interval", every: 1, unit: "hours" },
    intent: "enabled",
    intentId: randomUUID(),
  };
  const create = "automations.plans.createUser";
  expect(await call(engine, create, draft, true)).toMatchObject({ ok: false });
  await expose(engine, create, "automations.plans.preview");
  const initial = await call(engine, create, draft, true);
  expect(initial).toMatchObject({ ok: true, data: { outcome: "completed" } });
  const root = engine.vault.root;
  await stop(engine);
  ({ engine } = await start(root));
  expect(await call(engine, create, draft, true)).toEqual(initial);
  const [space] = await invoke<{ id: string }[]>(engine, "homecli.workspaces.local.list", {});
  const prompt = { ...draft, actionId: "automations.agent.prompt", target: { kind: "space", id: space!.id }, params: { prompt: "fixture", provider: "codex" }, intentId: randomUUID() };
  const result = await call(engine, create, prompt, true);
  expect(PlanMutationResultSchema.parse(result.data)).toMatchObject({ outcome: "not-accepted" });
  expect(ActionDirectorySchema.parse(await invoke(engine, "automations.plans.actions", {})).actions.find((entry) => entry.actionId === prompt.actionId)).toMatchObject({ workbenchUse: "desktop", externalUse: "none" });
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
