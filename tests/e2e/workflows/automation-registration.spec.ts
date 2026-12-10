import { randomUUID } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import type { Occurrence } from "../../../packages/contracts/src/index.js";
import { fixtureReceiptPath } from "../../fixtures/automation-action/receipts.js";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

test("已安装的登记扩展在真实时钟到期后交付一次笔记回执", async () => {
  test.setTimeout(75_000);
  const { page, vault, close } = await openApp({}, withPluginChoices({ notes: true, automations: true }));
  try {
    await engineReady(page);
    const id = "automation-fixture";
    const source = path.resolve(import.meta.dirname, "../../fixtures/automation-action/extension");
    expect(await call(page, "plugins.install", { source, grants: ["automations.register", "notes.read", "notes.write"], enable: true })).toMatchObject({ id, runtimeState: "active" });
    const actions = () => call<{ actions: { actionId: string }[] }>(page, "automations.plans.actions", {});
    const actionId = id + ".record";
    await expect.poll(async () => (await actions()).actions.filter((action) => action.actionId === actionId)).toHaveLength(1);
    const target = { kind: "fixture-object", id: "first" };
    const at = new Date(Date.now() + 5_000).toISOString();
    const draft = { actionId, target, params: {}, intent: "enabled", trigger: { kind: "once", at } };
    expect(await call(page, "automations.plans.preview", draft)).toMatchObject({ safeSummary: "Fixture target is available" });
    const created = await call<{ outcome: string; plan: { planId: string; revision: string } }>(page, "automations.plans.createUser", { ...draft, intentId: randomUUID() });
    expect(created.outcome).toBe("completed");
    const { planId, revision } = created.plan;
    const history = async () => (await call<{ occurrences: Occurrence[] }>(page, "automations.plans.history", { planId, limit: 10 })).occurrences;
    await expect.poll(history, { timeout: 35_000 }).toMatchObject([{ phase: "acknowledged", plan: { planId, revision }, timing: { trigger: "scheduled", scheduledFor: at } }]);
    const [occurrence] = await history();
    const receipt = fixtureReceiptPath(occurrence!.operationRef);
    expect(readdirSync(vault).filter((name) => name.startsWith("automation-fixture-"))).toEqual([receipt]);
    expect(JSON.parse(readFileSync(path.join(vault, receipt), "utf8"))).toEqual({ format: 1, target, acceptedCount: 1, operationRef: occurrence!.operationRef });
    expect(await call(page, "automations.plans.readOccurrence", { occurrenceId: occurrence!.occurrenceId })).toMatchObject({ effects: [{ operationRef: occurrence!.operationRef, domainRef: { kind: "note", id: receipt } }] });
    await call(page, "plugins.setEnabled", { id, enabled: false });
    await expect.poll(async () => (await actions()).actions.filter((action) => action.actionId === actionId)).toEqual([]);
    expect(await call(page, "automations.plans.read", { planId })).toMatchObject({ revision, availability: { state: "blocked", reason: "plugin-disabled" } });
    await call(page, "plugins.setEnabled", { id, enabled: true });
    await expect.poll(async () => (await actions()).actions.filter((action) => action.actionId === actionId)).toHaveLength(1);
    expect(await history()).toHaveLength(1);
  } finally {
    await close();
  }
});
