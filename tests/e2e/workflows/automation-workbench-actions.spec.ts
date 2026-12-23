import { randomUUID } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { OccurrenceDetailSchema, PlanMutationResultSchema } from "../../../packages/contracts/src/index.js";
import type { AgentSettingsFile } from "../../../plugins/homecli/src/shared/settings.js";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { caller } from "../helpers/task-codex.js";
import { engineReady } from "../knowledge/session-slow-bridge.js";

test("固定提示词只启动原工作区的一次 HomeCLI 会话，历史链接同一回执", async () => {
  test.skip(process.platform === "win32", "本地夹具使用 POSIX 可执行文件。");
  const desktop = await openApp({}, withPluginChoices({ homecli: true, automations: true }));
  try {
    await engineReady(desktop.page);
    const call = caller(desktop.page);
    const binary = path.join(desktop.vault, "fixture-provider");
    const record = path.join(desktop.vault, "fixture-prompt.jsonl");
    const prompt = "在当前工作区记录测试提示词";
    writeFileSync(
      binary,
      [
        "#!/usr/bin/env node",
        "const fs = require('node:fs');",
        "const args = process.argv.slice(2);",
        "if (args.includes('--version')) console.log('1.0.0');",
        `if (args.includes(${JSON.stringify(prompt)})) fs.appendFileSync(${JSON.stringify(record)}, JSON.stringify(args) + '\\n');`,
      ].join("\n"),
      { mode: 0o700 },
    );
    const [space] = await call<{ id: string }[]>("homecli.workspaces.local.list");
    const { settings } = await call<{ settings: AgentSettingsFile }>("homecli.runtime.settings.get");
    await call("homecli.runtime.settings.update", {
      ...settings,
      expectedRevision: settings.revision,
      agents: { ...settings.agents, codex: { command: binary, enabled: true, args: [] } },
    });
    const saved = PlanMutationResultSchema.parse(
      await call("automations.plans.createUser", {
        actionId: "automations.agent.prompt",
        target: { kind: "space", id: space!.id },
        trigger: { kind: "interval", every: 24, unit: "hours" },
        params: { provider: "codex", prompt },
        intent: "enabled",
        intentId: randomUUID(),
      }),
    );
    if (saved.outcome !== "completed") throw new Error(JSON.stringify(saved));
    const input = { planId: saved.plan.planId, expectedRevision: saved.plan.revision, intentId: randomUUID() };
    const admitted = PlanMutationResultSchema.parse(await call("automations.plans.runNow", input));
    if (admitted.outcome !== "admitted") throw new Error(JSON.stringify(admitted));
    expect(await call("automations.plans.runNow", input)).toEqual(admitted);
    const detail = async () =>
      OccurrenceDetailSchema.parse(
        await call("automations.plans.readOccurrence", { occurrenceId: admitted.occurrence.occurrenceId }),
      );
    await expect.poll(async () => (await detail()).occurrence.state, { timeout: 25000 }).toBe("completed");
    const session = (await detail()).effects[0]!.domainRef!;
    expect(session.kind).toBe("homecli-session");
    expect(await call("homecli.sessions.list", { spaceId: space!.id })).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: session.id, spaceId: space!.id })]),
    );
    expect(
      readFileSync(record, "utf8")
        .trim()
        .split("\n")
        .map((line) => JSON.parse(line)),
    ).toEqual([expect.arrayContaining([prompt])]);
  } finally {
    await desktop.close();
  }
});

test("首页专注与中心共享修订，双效果提醒建立的任务可以观察", async () => {
  const desktop = await openApp({}, withPluginChoices({ automations: true, tasks: true }));
  try {
    await engineReady(desktop.page);
    const call = caller(desktop.page);
    const { plan } = await call<{ plan: { planId: string; revision: string } }>("home.focus.update", {
      action: "start",
    });
    const rescheduled = PlanMutationResultSchema.parse(
      await call("automations.plans.update", {
        planId: plan.planId,
        expectedRevision: plan.revision,
        intentId: randomUUID(),
        patch: { "trigger.at": new Date(Date.now() + 3000).toISOString() },
      }),
    );
    if (rescheduled.outcome !== "completed") throw new Error(JSON.stringify(rescheduled));
    expect(await call("home.focus.get")).toMatchObject({
      plan: { planId: plan.planId, revision: rescheduled.plan.revision },
    });
    await expect
      .poll(() => call("home.focus.get"), { timeout: 15000 })
      .toMatchObject({ completedToday: 1, running: false });
    const directory = await call<{ plans: { owner: { vaultId: string } }[] }>("automations.plans.list", {
      actionId: "automations.focus.settle",
      limit: 1,
    });
    async function run(actionId: string, target: { kind: string; id: string }, params: object) {
      const saved = PlanMutationResultSchema.parse(
        await call("automations.plans.createUser", {
          actionId,
          target,
          params,
          trigger: { kind: "interval", every: 24, unit: "hours" },
          intent: "enabled",
          intentId: randomUUID(),
        }),
      );
      if (saved.outcome !== "completed") throw new Error(JSON.stringify(saved));
      const admitted = PlanMutationResultSchema.parse(
        await call("automations.plans.runNow", {
          planId: saved.plan.planId,
          expectedRevision: saved.plan.revision,
          intentId: randomUUID(),
        }),
      );
      if (admitted.outcome !== "admitted") throw new Error(JSON.stringify(admitted));
      const detail = async () =>
        OccurrenceDetailSchema.parse(
          await call("automations.plans.readOccurrence", { occurrenceId: admitted.occurrence.occurrenceId }),
        );
      await expect
        .poll(async () => (await detail()).occurrence.state)
        .toBe(actionId === "tasks.observe.activity" ? "no-change" : "completed");
      return detail();
    }
    const reminder = await run(
      "automations.reminder.notify",
      { kind: "vault", id: directory.plans[0]!.owner.vaultId },
      { mode: "both", text: "检查交付" },
    );
    const task = reminder.effects.find((effect) => effect.domainRef?.kind === "task")!.domainRef!;
    expect(reminder.effects).toHaveLength(2);
    expect(await call("tasks.read", { id: task.id })).toMatchObject({ title: "检查交付" });
    const observation = await run("tasks.observe.activity", task, { title: "检查交付状态" });
    expect(observation.effects).toMatchObject([{ domainRef: task }]);
  } finally {
    await desktop.close();
  }
});
