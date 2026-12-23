import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { HuhuError, PlanMutationResultSchema, type HcObservationTarget } from "@huhu/contracts";
import { withFakeCodex } from "../../../apps/engine/test/fixtures/fake-codex.js";
import { expect, onTestFinished, test, vi } from "vitest";
import { boot } from "../../../apps/engine/src/boot.js";
import { seedPluginPreferences } from "../../../apps/engine/test/fixtures/plugin-preferences.js";
import { HcMachines } from "../../homecli/src/engine/hc-machines.js";

test("观察只读原 Core、机器与进程世代，替换目标后不再采样", async () => {
  const vaultPath = mkdtempSync(path.join(tmpdir(), "huhu-hc-observation-"));
  seedPluginPreferences(vaultPath, { homecli: true });
  const box: HcObservationTarget = {
    kind: "hc-session",
    id: "same-view",
    coreId: "hub",
    machineId: "box",
    processGeneration: "first",
  };
  const targets = vi
    .spyOn(HcMachines.prototype, "observationTargets")
    .mockResolvedValue([{ target: box, title: "夹具" }]);
  const observe = vi.spyOn(HcMachines.prototype, "observe").mockResolvedValue("running");
  const engine = await boot({ vaultPath, create: true });
  try {
    async function call(name: string, input: object) {
      const response = await engine.dispatcher.call("desktop", {
        capability: "automations.plans." + name,
        input,
        requestId: randomUUID(),
        idempotencyKey: randomUUID(),
      });
      if (!response.ok) throw new Error(JSON.stringify(response.error));
      return response.data;
    }
    const result = PlanMutationResultSchema.parse(
      await call("createUser", {
        actionId: "homecli.observe.status",
        target: {
          kind: "homecli-observation",
          id: JSON.stringify([box.kind, box.id, box.coreId, box.machineId, box.processGeneration]),
        },
        params: { title: "状态" },
        trigger: { kind: "interval", every: 24, unit: "hours" },
        intent: "enabled",
        intentId: randomUUID(),
      }),
    );
    if (result.outcome !== "completed") throw new Error(JSON.stringify(result));
    const input = { planId: result.plan.planId, expectedRevision: result.plan.revision };
    expect(await call("runNow", { ...input, intentId: randomUUID() })).toMatchObject({ outcome: "admitted" });
    await expect.poll(() => observe.mock.calls.length).toBe(1);
    expect(observe).toHaveBeenCalledWith(box, expect.any(AbortSignal));
    await expect
      .poll(() => call("history", { planId: input.planId, limit: 1 }))
      .toMatchObject({ occurrences: [{ state: "no-change" }] });
    targets.mockResolvedValue([{ target: { ...box, processGeneration: "next" }, title: "新进程" }]);
    const retry = await call("runNow", { ...input, intentId: randomUUID() });
    if (PlanMutationResultSchema.parse(retry).outcome === "admitted")
      await expect
        .poll(() => call("history", { planId: input.planId, limit: 1 }))
        .toMatchObject({ occurrences: [{ state: "skipped" }] });
    expect(observe).toHaveBeenCalledTimes(1);
  } finally {
    await engine.shutdown();
    vi.restoreAllMocks();
    rmSync(vaultPath, { recursive: true, force: true });
  }
}, 25000);

test("桌面固定提示词用原发生查同一启动，Web 不能创建或立即运行", async () => {
  onTestFinished(withFakeCodex());
  const vaultPath = mkdtempSync(path.join(tmpdir(), "huhu-prompt-plan-"));
  seedPluginPreferences(vaultPath, { homecli: true });
  const engine = await boot({ vaultPath, create: true });
  try {
    const { SessionsService } = await import("../../homecli/src/engine/sessions.js");
    const record = {
      id: "fixture-session",
      spaceId: "local",
      provider: "codex" as const,
      model: null,
      state: "exited" as const,
      exitCode: 0,
      requestId: "",
      terminalId: null,
      name: "测试",
      cwd: vaultPath,
      createdAt: new Date().toISOString(),
    };
    const launch = vi.spyOn(SessionsService.prototype, "launch").mockImplementation(async (input) => {
      record.requestId = input.requestId;
      return record;
    });
    const inspect = vi
      .spyOn(SessionsService.prototype, "inspectPromptLaunch")
      .mockImplementation(async (ref) => (record.requestId === "plan-prompt-" + ref ? record : undefined));
    async function call<T>(name: string, input: object, caller: "desktop" | "web:local" = "desktop"): Promise<T> {
      const result = await engine.dispatcher.call(
        caller,
        { capability: name, input, requestId: randomUUID(), idempotencyKey: randomUUID() },
        undefined,
        caller,
      );
      if (!result.ok) throw new Error(JSON.stringify(result.error));
      return result.data as T;
    }
    const [space] = await call<{ id: string }[]>("homecli.workspaces.local.list", {});
    const draft = {
      actionId: "automations.agent.prompt",
      target: { kind: "space", id: space!.id },
      params: { provider: "codex", prompt: "原始提示词" },
      trigger: { kind: "interval", every: 24, unit: "hours" },
      intent: "enabled",
      intentId: randomUUID(),
    };
    expect(await call("automations.plans.createUser", draft, "web:local")).toMatchObject({ outcome: "not-accepted" });
    const created = PlanMutationResultSchema.parse(await call("automations.plans.createUser", draft));
    if (created.outcome !== "completed") throw new Error(JSON.stringify(created));
    const input = { planId: created.plan.planId, expectedRevision: created.plan.revision, intentId: randomUUID() };
    expect(await call("automations.plans.runNow", input, "web:local")).toMatchObject({ outcome: "not-accepted" });
    const admitted = PlanMutationResultSchema.parse(await call("automations.plans.runNow", input));
    if (admitted.outcome !== "admitted") throw new Error(JSON.stringify(admitted));
    expect(await call("automations.plans.runNow", input)).toEqual(admitted);
    await expect
      .poll(() => call("automations.plans.readOccurrence", { occurrenceId: admitted.occurrence.occurrenceId }))
      .toMatchObject({
        occurrence: { state: "completed" },
        effects: [{ domainRef: { kind: "homecli-session", id: record.id } }],
      });
    expect(launch).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        spaceId: space!.id,
        prompt: draft.params.prompt,
        requestId: "plan-prompt-" + admitted.occurrence.operationRef,
      }),
      expect.any(AbortSignal),
    );
    expect(inspect).toHaveBeenCalledWith(admitted.occurrence.operationRef, expect.any(AbortSignal));
    launch.mockRejectedValueOnce(new HuhuError("AGENT_NOT_FOUND", "测试 Agent 未安装"));
    const unavailable = PlanMutationResultSchema.parse(
      await call("automations.plans.runNow", { ...input, intentId: randomUUID() }),
    );
    if (unavailable.outcome !== "admitted") throw new Error(JSON.stringify(unavailable));
    await expect
      .poll(() => call("automations.plans.readOccurrence", { occurrenceId: unavailable.occurrence.occurrenceId }))
      .toMatchObject({
        occurrence: { state: "failed", reason: "AGENT_NOT_FOUND" },
        effects: [{ state: "failed", domainRef: null }],
      });
  } finally {
    await engine.shutdown();
    vi.restoreAllMocks();
    rmSync(vaultPath, { recursive: true, force: true });
  }
}, 25000);
