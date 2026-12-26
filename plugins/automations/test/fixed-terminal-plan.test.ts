import { randomUUID } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  DOMAIN_AUTOMATION_ACTIONS,
  OccurrenceDetailSchema,
  PlanHistoryPageSchema,
  PlanMutationResultSchema,
  PluginManifestSchema,
  type Caller,
  type PlanRef,
  type PlanSchedule,
} from "@huhu/contracts";
import {
  bindCapability,
  CapabilityRegistry,
  createHuhuContext,
  Dispatcher,
  EventBus,
  GatewayAudit,
  IdempotencyStore,
  PluginManager,
} from "@huhu/kernel";
import { OperationLog, SemanticRepository, SystemDeletion, Vault, VaultIndex } from "@huhu/vault";
import { expect, test, vi } from "vitest";
import { mainAgentDescriptors } from "../../homecli/src/engine/capabilities.js";
import { SpaceStore, type Space } from "../../homecli/src/engine/spaces.js";
import { apply, automationToolDescriptors, terminalApprovalDescriptors } from "../src/engine/index.js";

const actionId = DOMAIN_AUTOMATION_ACTIONS.terminal;
const desktop = "desktop";
const launchCommand = "printf fixture";
const approvalName = "automations.terminal.approval.";
const planName = "automations.plans.";
const manifest = (id: string, permissions: string[] = []) =>
  PluginManifestSchema.parse({
    id,
    title: id,
    description: "",
    origin: "builtin",
    version: "1.0.0",
    defaultEnabled: true,
    permissions,
  });
const request = ({ planId, revision }: PlanRef) => ({ planId, expectedRevision: revision, intentId: randomUUID() });
const commandOwner = manifest("automations", ["homecli.sessions.terminal"]);
type Session = {
  id: string;
  requestId: string;
  spaceId: string;
  provider: "shell";
  state: "launching" | "exited";
  exitCode?: number;
};
type Launch = { requestId: string; spaceId: string; provider: "shell" };

function fixture() {
  const root = mkdtempSync(path.join(tmpdir(), "huhu-fixed-terminal-plan-"));
  const vaultPath = path.join(root, "vault");
  const localRoot = path.join(root, "local-approvals");
  let spaces: SpaceStore;
  let workspace: Space;
  const workspaceRoot = path.join(root, "space");
  const movedRoot = path.join(root, "moved");
  mkdirSync(vaultPath);
  mkdirSync(localRoot);
  mkdirSync(workspaceRoot);
  mkdirSync(movedRoot);
  const receiptsFile = path.join(root, "synthetic-receipts.json");
  writeFileSync(receiptsFile, "[]");
  const readReceipts = (): Session[] => JSON.parse(readFileSync(receiptsFile, "utf8"));
  const writeReceipt = (receipt: Session) =>
    writeFileSync(receiptsFile, JSON.stringify([...readReceipts().filter((old) => old.id !== receipt.id), receipt]));
  const launched = vi.fn(async (input: Launch, _signal: AbortSignal) => {
    writeReceipt({
      id: randomUUID(),
      requestId: input.requestId,
      spaceId: input.spaceId,
      provider: input.provider,
      state: "launching",
    });
    throw new Error("合成回执丢失");
  });
  const protection = {
    read: vi.fn(async () => {
      throw new Error("普通计划不可读凭据");
    }),
    create: vi.fn(async () => {
      throw new Error("普通计划不可写凭据");
    }),
    remove: vi.fn(async () => {
      throw new Error("普通计划不可删凭据");
    }),
  };
  let time = Date.UTC(2026, 0, 1);
  let dispose: (() => Promise<void>) | undefined;
  return {
    launched,
    protection,
    get workspace() {
      return workspace;
    },
    listWorkspace() {
      const listed = spaces.list().find(({ id }) => id === workspace.id)!;
      return spaces.validateForLaunch(listed.id, listed.revision);
    },
    moveWorkspace() {
      workspace = spaces.save({
        id: workspace.id,
        name: workspace.name,
        root: movedRoot,
        expectedRevision: workspace.revision,
      });
    },
    advance(ms: number) {
      time += ms;
    },
    finishOriginal() {
      const [receipt] = readReceipts();
      if (!receipt) throw new Error("无法核对原会话");
      writeReceipt({ ...receipt, state: "exited", exitCode: 0 });
      return receipt.id;
    },
    async close() {
      await dispose?.();
      dispose = undefined;
    },
    async cleanup() {
      await dispose?.();
      rmSync(root, { recursive: true, force: true });
    },
    async open(create = false) {
      const vault = await Vault.open(vaultPath, { create });
      spaces = new SpaceStore(
        path.join(vaultPath, ".huhu", "homecli", "spaces"),
        "fixture-machine",
        () => new Date(time),
        { vaultRoot: vaultPath },
      );
      workspace = spaces.list()[0] ?? spaces.save({ name: "本机测试工作区", root: workspaceRoot });
      const registry = new CapabilityRegistry();
      for (const descriptors of [automationToolDescriptors, terminalApprovalDescriptors])
        registry.declareDescriptors("automations", Object.values(descriptors));
      registry.declareDescriptors("homecli", [mainAgentDescriptors.sessionsList]);
      const events = new EventBus(() => vault.id);
      let dispatcher: Dispatcher;
      const invoke = (caller: Caller, capability: string, input: unknown, signal?: AbortSignal) =>
        dispatcher.call(
          caller,
          { capability, input, requestId: randomUUID(), idempotencyKey: randomUUID() },
          signal,
          caller,
        );
      const call = async (capability: string, input: unknown, caller: Caller = desktop, signal?: AbortSignal) => {
        const result = await invoke(caller, capability, input, signal);
        if (!result.ok) throw Object.assign(new Error(result.error.message), { code: result.error.code });
        return result.data;
      };
      const repo = new SemanticRepository(vault.files, new OperationLog(vault.files, path.join(vault.stateDir, "ops")));
      const context = createHuhuContext({
        registry,
        events,
        vault: {
          repo,
          vaultId: vault.id,
          files: vault.files,
          stateDir: vault.stateDir,
          index: new VaultIndex(vaultPath),
          deletion: new SystemDeletion(vault.files, async () => false),
        },
        call: (caller, capability, input, _idempotency, signal) => call(capability, input, caller, signal),
      });
      const manager = new PluginManager(context.root, context.facade, events, {
        selection: () => ({ source: "user", enabled: true }),
      });
      dispose = async () => {
        await manager.disposeAll();
        await vault.close();
      };
      const exposed = [
        planName + "createUser",
        planName + "runNow",
        planName + "readOccurrence",
        approvalName + "review",
      ];
      dispatcher = new Dispatcher({
        registry,
        audit: new GatewayAudit(),
        idempotency: new IdempotencyStore(),
        isPluginEnabled: (id) => manager.isEnabled(id),
        toolAccess: () => ({
          state: "ready",
          revision: 1,
          choices: Object.fromEntries(exposed.map((name) => [name, true])),
        }),
        grantedPermissions: (id) => (id === "automations" ? commandOwner.permissions : []),
        pluginOrigin: (id) => manager.originOf(id),
      });
      manager.register({
        manifest: manifest("homecli"),
        apply(_ctx, api) {
          api.provide("homecli", { spaces });
          api.provide("homecliTerminal", { launch: launched });
          api.defineCapability(
            bindCapability(mainAgentDescriptors.sessionsList, () =>
              readReceipts().map((item) => ({
                ...item,
                model: null,
                terminalId: null,
                name: "fixture",
                cwd: workspace.root,
                createdAt: new Date(time).toISOString(),
              })),
            ),
          );
        },
      });
      let runtime!: ReturnType<typeof apply>["runtime"];
      manager.register({
        manifest: commandOwner,
        apply(ctx, api) {
          ({ runtime } = apply(ctx, api, {
            schedule: false,
            now: () => new Date(time),
            zone: () => "UTC",
            taskScanPrincipalCurrent: () => true,
            localApprovals: { root: localRoot, vaultInstanceId: "fixture-vault" },
          }));
        },
      });
      expect(await manager.enable("homecli")).toBe("active");
      const state = await manager.enable("automations");
      expect(state, manager.status("automations")?.error).toBe("active");
      await vi.waitFor(() => expect(runtime.plans.registry.getAction(actionId)).toBeDefined());
      return {
        call,
        invoke,
        runtime,
        draft: (trigger: PlanSchedule = { kind: "interval", every: 1, unit: "hours" }) => ({
          actionId,
          target: { kind: "space", id: workspace.id },
          params: { command: launchCommand, shell: "sh" },
          trigger,
          intent: "enabled",
          intentId: randomUUID(),
        }),
        async approve(plan: PlanRef) {
          const review = (await call(approvalName + "review", { planId: plan.planId })) as {
            target: string;
            approvalId: string | null;
          };
          return call(approvalName + "approve", {
            planId: plan.planId,
            expectedRevision: plan.revision,
            target: review.target,
            expectedApprovalId: review.approvalId,
          });
        },
      };
    },
  };
}

function saved(result: unknown) {
  const mutation = PlanMutationResultSchema.parse(result);
  if (mutation.outcome !== "completed") throw new Error(JSON.stringify(mutation));
  return mutation.plan;
}

test("固定终端只接受桌面批准，拒绝额外指令或环境，命令和工作区变化后原批准失效", async () => {
  const testVault = fixture();
  try {
    const { call, invoke, approve, draft, runtime } = await testVault.open(true);
    const input = draft();
    expect(await call(planName + "createUser", input, "mcp")).toMatchObject({ outcome: "not-accepted" });
    expect(await call(planName + "createUser", input, "web:fixture")).toMatchObject({ outcome: "not-accepted" });
    expect(
      await call(planName + "createUser", { ...input, params: { ...input.params, env: { FIXTURE: "synthetic" } } }),
    ).toMatchObject({ outcome: "not-accepted" });
    const plan = saved(await call(planName + "createUser", input));
    expect(plan).toMatchObject({ state: "blocked", intent: "enabled", owner: { scope: "device" } });
    expect(await call(planName + "runNow", request(plan))).toMatchObject({ outcome: "not-accepted" });
    const space = testVault.listWorkspace();
    expect(space).toMatchObject({ name: "本机测试工作区", machineId: "fixture-machine", hidden: false });
    const review = (await call(approvalName + "review", { planId: plan.planId })) as { space: unknown; target: string };
    expect(review).toMatchObject({ approved: false, revision: plan.revision, command: launchCommand });
    expect(review.space).toEqual({ id: space.id, revision: space.revision, root: space.root });
    expect(await invoke("mcp", approvalName + "review", { planId: plan.planId })).toMatchObject({ ok: false });
    expect(
      await invoke("web:fixture", approvalName + "approve", {
        planId: plan.planId,
        expectedRevision: plan.revision,
        target: review.target,
        expectedApprovalId: null,
      }),
    ).toMatchObject({ ok: false });
    const decision = {
      planId: plan.planId,
      expectedRevision: plan.revision,
      target: review.target,
      expectedApprovalId: null,
    };
    expect(await invoke("web:fixture", approvalName + "reject", decision)).toMatchObject({ ok: false });
    expect(await invoke(desktop, approvalName + "reject", { ...decision, target: "f".repeat(64) })).toMatchObject({
      ok: false,
    });
    const rejection = (await call(approvalName + "reject", decision)) as { approvalId: string };
    expect(rejection.approvalId).toBeTruthy();
    expect(await call(approvalName + "review", { planId: plan.planId })).toMatchObject({
      approved: false,
      rejected: true,
      approvalId: rejection.approvalId,
    });
    expect(await call(planName + "runNow", request(plan))).toMatchObject({ outcome: "not-accepted" });
    expect(await invoke(desktop, approvalName + "approve", decision)).toMatchObject({ ok: false });
    await approve(plan);
    expect(
      await invoke(desktop, approvalName + "reject", { ...decision, expectedApprovalId: rejection.approvalId }),
    ).toMatchObject({ ok: false });
    expect(await call(approvalName + "review", { planId: plan.planId })).toMatchObject({
      approved: true,
      rejected: false,
    });
    const permitted = request(plan);
    expect(await call(planName + "runNow", permitted, "mcp")).toMatchObject({ outcome: "not-accepted" });
    expect(await invoke(desktop, planName + "runNow", { ...permitted, command: "printf forged" })).toMatchObject({
      ok: false,
      error: { code: "INVALID_INPUT" },
    });
    const first = PlanMutationResultSchema.parse(await call(planName + "runNow", permitted));
    expect(first.outcome).toBe("admitted");
    const edited = saved(
      await call(planName + "update", { ...request(plan), patch: { "params.command": "printf replacement" } }),
    );
    expect(edited.state).toBe("blocked");
    expect(await call(planName + "runNow", request(edited))).toMatchObject({ outcome: "not-accepted" });
    const previousApproval = await call(approvalName + "review", { planId: edited.planId });
    expect(previousApproval).toMatchObject({ approved: false, command: "printf replacement" });
    await runtime.tick();
    expect(testVault.launched).not.toHaveBeenCalled();
    await approve(edited);
    testVault.moveWorkspace();
    expect(await call(approvalName + "review", { planId: edited.planId })).toMatchObject({ approved: false });
    expect(await call(planName + "runNow", request(edited))).toMatchObject({ outcome: "not-accepted" });
    const paused = saved(await call(planName + "pause", request(edited)));
    const resumed = saved(await call(planName + "resume", request(paused)));
    expect(resumed).toMatchObject({ state: "blocked", intent: "enabled" });
    const { approvalId } = (await approve(resumed)) as { approvalId: string };
    expect(await call(planName + "read", { planId: resumed.planId })).toMatchObject({ state: "scheduled" });
    expect(
      await call(approvalName + "revoke", {
        planId: resumed.planId,
        expectedRevision: resumed.revision,
        expectedApprovalId: approvalId,
      }),
    ).toEqual({ revoked: true });
    expect(await call(planName + "runNow", request(resumed))).toMatchObject({ outcome: "not-accepted" });
  } finally {
    await testVault.cleanup();
  }
});

test("丢失启动响应只读原会话，重开 SQLite 后用原发生回执完成", async () => {
  const testVault = fixture();
  try {
    let engine = await testVault.open(true);
    const plan = saved(await engine.call(planName + "createUser", engine.draft()));
    await engine.approve(plan);
    const manual = request(plan);
    const result = PlanMutationResultSchema.parse(await engine.call(planName + "runNow", manual));
    if (result.outcome !== "admitted") throw new Error(JSON.stringify(result));
    const occurrence = result.occurrence;
    expect(await engine.call(planName + "runNow", manual)).toEqual(result);
    const detail = async () =>
      OccurrenceDetailSchema.parse(
        await engine.call(planName + "readOccurrence", { occurrenceId: occurrence.occurrenceId }),
      );
    await engine.runtime.tick();
    expect((await detail()).occurrence.state).toBe("unknown");
    expect(testVault.launched).toHaveBeenCalledTimes(1);
    expect(testVault.launched.mock.calls[0]?.[0]).toEqual({
      provider: "shell",
      requestId: `plan-terminal-${occurrence.operationRef}`,
      spaceId: testVault.workspace.id,
      spaceRevision: testVault.workspace.revision,
      cwd: testVault.workspace.root,
      command: launchCommand,
      shell: "sh",
    });
    testVault.advance(6_000);
    await engine.runtime.tick();
    expect((await detail()).occurrence.state).toBe("unknown");
    expect(testVault.launched).toHaveBeenCalledTimes(1);
    const revised = saved(
      await engine.call(planName + "update", { ...request(plan), patch: { "params.command": "printf later" } }),
    );
    expect(revised.state).toBe("blocked");
    await testVault.close();
    const sessionId = testVault.finishOriginal();
    engine = await testVault.open();
    testVault.advance(6_000);
    await engine.runtime.tick();
    const completed = await detail();
    expect(completed.occurrence).toMatchObject({
      state: "completed",
      operationRef: occurrence.operationRef,
      occurrenceId: occurrence.occurrenceId,
    });
    expect(completed.effects).toMatchObject([
      {
        operationRef: occurrence.operationRef,
        state: "completed",
        domainRef: { kind: "homecli-session", id: sessionId },
      },
    ]);
    expect(await engine.call(planName + "readOccurrence", { occurrenceId: occurrence.occurrenceId }, "mcp")).toBeNull();
    expect(testVault.launched).toHaveBeenCalledTimes(1);
    expect(testVault.protection.read).not.toHaveBeenCalled();
    expect(testVault.protection.create).not.toHaveBeenCalled();
  } finally {
    await testVault.cleanup();
  }
});

test("错过一次性槽只记 missed，旧无保护规则不能走第二条启动路径", async () => {
  const testVault = fixture();
  try {
    const { call, invoke, draft, approve, runtime } = await testVault.open(true);
    const due = new Date(Date.UTC(2026, 0, 1, 0, 1)).toISOString();
    const plan = saved(await call(planName + "createUser", draft({ kind: "once", at: due })));
    await approve(plan);
    testVault.advance(120_000);
    await runtime.tick();
    const history = PlanHistoryPageSchema.parse(await call(planName + "history", { planId: plan.planId, limit: 5 }));
    expect(history.occurrences).toMatchObject([{ state: "missed", reason: "outside-schedule-window" }]);
    for (const capability of [
      "automations.create",
      "automations.setEnabled",
      "automations.runNow",
      "automations.terminal.environment.save",
      "automations.terminal.external.run",
    ]) {
      expect(await invoke(desktop, capability, {})).toMatchObject({
        ok: false,
        error: { code: "CAPABILITY_NOT_FOUND" },
      });
    }
    expect(testVault.launched).not.toHaveBeenCalled();
    const next = saved(
      await call(
        planName + "createUser",
        draft({ kind: "once", at: new Date(Date.UTC(2026, 0, 1, 0, 3)).toISOString() }),
      ),
    );
    await approve(next);
    testVault.advance(60_000);
    await runtime.tick();
    const scheduled = PlanHistoryPageSchema.parse(
      await call(planName + "history", { planId: next.planId, limit: 5 }),
    ).occurrences;
    expect(scheduled).toMatchObject([{ timing: { trigger: "scheduled" }, state: "unknown" }]);
    expect(testVault.launched).toHaveBeenCalledTimes(1);
    expect(testVault.launched.mock.calls[0]?.[0].requestId).toBe(`plan-terminal-${scheduled[0]!.operationRef}`);
  } finally {
    await testVault.cleanup();
  }
});
