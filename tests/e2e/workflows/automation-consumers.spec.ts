import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import type { OwnedAutomationPlan } from "@huhu/contracts";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

type Plan = OwnedAutomationPlan["detail"];
const operation = ({ planId, revision }: Plan) => ({ planId, expectedRevision: revision, intentId: randomUUID() });

test("同步与知识运行 · Git 同步设置和中心共用两个内置计划", async () => {
  const { page, close } = await openApp({}, withPluginChoices({ versioning: true, automations: true }));
  try {
    await engineReady(page);
    const settings = () => call<{ periodics: { pull: Plan; sync: Plan }; mode: string; pullIntervalSec: number; revision: string }>(page, "sync.get", {});
    const before = await settings();
    expect(before.periodics.pull).toMatchObject({ managementKind: "builtin", intent: "paused", availability: { reason: "target-unavailable" } });
    await call(page, "sync.update", { expectedRevision: before.revision, mode: "follow", pullIntervalSec: 37 });
    const configured = await settings();
    const detail = await call<Plan>(page, "automations.plans.read", { planId: before.periodics.pull.planId });
    expect(detail).toMatchObject({ revision: configured.periodics.pull.revision, intent: "enabled", policy: { fieldValues: { "trigger.every": { safeValue: 37 } } } });
    await call(page, "automations.plans.pause", operation(detail));
    expect(await settings()).toMatchObject({ mode: "off", pullIntervalSec: 37, periodics: { sync: { planId: before.periodics.sync.planId } } });
  } finally {
    await close();
  }
});

test("同步与知识运行 · 索引阶段手动运行保留发生，Wiki 保持模型阻塞", async () => {
  const { page, close } = await openApp({}, withPluginChoices({ notes: true, automations: true }));
  try {
    await engineReady(page);
    const plans = async (actionId: string) => (await call<{ plans: Plan[] }>(page, "automations.plans.list", { actionId })).plans;
    const phases = await plans("notes.knowledge.run");
    expect(phases.map(({ target }) => target.id).sort()).toEqual(["consolidate", "extract", "index"]);
    expect(await plans("notes.wiki.compile")).toMatchObject([{ managementKind: "builtin", intent: "paused", availability: { reason: "credentials-unavailable" } }]);
    const index = phases.find(({ target }) => target.id === "index")!;
    const run = await call<{ occurrence: { occurrenceId: string } }>(page, "automations.plans.runNow", operation(index));
    await expect.poll(() => call(page, "automations.plans.readOccurrence", { occurrenceId: run.occurrence.occurrenceId })).toMatchObject({
      effects: [{ domainRef: { kind: "knowledge-run", id: run.occurrence.occurrenceId } }],
    });
    expect(await call(page, "knowledge.jobs.read", { jobId: run.occurrence.occurrenceId })).toMatchObject({ occurrenceId: run.occurrence.occurrenceId });
  } finally {
    await close();
  }
});
