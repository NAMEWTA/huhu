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
