import { randomUUID } from "node:crypto";
import { cpSync, existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { pluginUninstallTarget, type Occurrence, type PluginStatus } from "../../../packages/contracts/src/index.js";
import { fixtureReceiptPath } from "../../fixtures/automation-action/receipts.js";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

const id = "automation-fixture";
const source = path.resolve(import.meta.dirname, "../../fixtures/automation-action/extension");
const grants = ["automations.register", "notes.read", "notes.write"];
const actionId = id + ".record";
const actions = async (page: Page) =>
  (await call<{ actions: { actionId: string }[] }>(page, "automations.plans.actions", {})).actions.filter(
    (action) => action.actionId === actionId,
  );
const install = async (page: Page, extension: string) => {
  const plugin = await call<PluginStatus>(page, "plugins.install", { source: extension, grants, enable: true });
  expect(plugin).toMatchObject({ id, runtimeState: "active" });
  await expect.poll(() => actions(page)).toHaveLength(1);
  return plugin;
};

test("已安装的登记扩展在真实时钟到期后交付一次笔记回执", async () => {
  test.setTimeout(75_000);
  const { page, vault, close } = await openApp({}, withPluginChoices({ notes: true, automations: true }));
  try {
    await engineReady(page);
    const plugin = await install(page, source);
    const target = { kind: "fixture-object", id: "first" };
    const at = new Date(Date.now() + 5_000).toISOString();
    const draft = { actionId, target, params: {}, intent: "enabled", trigger: { kind: "once", at } };
    expect(await call(page, "automations.plans.preview", draft)).toMatchObject({
      safeSummary: "Fixture target is available",
    });
    const created = await call<{ outcome: string; plan: { planId: string; revision: string } }>(
      page,
      "automations.plans.createUser",
      { ...draft, intentId: randomUUID() },
    );
    expect(created.outcome).toBe("completed");
    const { planId, revision } = created.plan;
    const history = async () =>
      (await call<{ occurrences: Occurrence[] }>(page, "automations.plans.history", { planId, limit: 10 })).occurrences;
    await expect
      .poll(history, { timeout: 35_000 })
      .toMatchObject([
        { phase: "acknowledged", plan: { planId, revision }, timing: { trigger: "scheduled", scheduledFor: at } },
      ]);
    const [occurrence] = await history();
    const receipt = fixtureReceiptPath(occurrence!.operationRef);
    expect(readdirSync(vault).filter((name) => name.startsWith("automation-fixture-"))).toEqual([receipt]);
    expect(JSON.parse(readFileSync(path.join(vault, receipt), "utf8"))).toEqual({
      format: 1,
      target,
      acceptedCount: 1,
      operationRef: occurrence!.operationRef,
    });
    expect(
      await call(page, "automations.plans.readOccurrence", { occurrenceId: occurrence!.occurrenceId }),
    ).toMatchObject({
      effects: [{ operationRef: occurrence!.operationRef, domainRef: { kind: "note", id: receipt } }],
    });
    await call(page, "plugins.setEnabled", { id, enabled: false });
    await expect.poll(() => actions(page)).toEqual([]);
    expect(await call(page, "automations.plans.read", { planId })).toMatchObject({
      revision,
      availability: { state: "blocked", reason: "plugin-disabled" },
    });
    await call(page, "plugins.setEnabled", { id, enabled: true });
    await expect.poll(() => actions(page)).toHaveLength(1);
    expect(await history()).toHaveLength(1);
    await call(page, "plugins.grants.update", { id, grants: grants.slice(1) });
    await expect.poll(() => actions(page)).toEqual([]);
    await call(page, "plugins.grants.update", { id, grants });
    await expect.poll(() => actions(page)).toHaveLength(1);
    await call(page, "plugins.uninstall", pluginUninstallTarget(plugin));
    await expect.poll(() => actions(page)).toEqual([]);
  } finally {
    await close();
  }
});

for (const cut of ["before", "after"] as const) {
  test(`登记扩展在笔记受理${cut === "before" ? "前" : "后"}中断引擎，重开原库按原发生核对`, async () => {
    const info = test.info();
    test.setTimeout(100_000);
    const extension = info.outputPath("extension");
    cpSync(source, extension, { recursive: true });
    const main = path.join(extension, "main.mjs");
    const handler = readFileSync(main, "utf8");
    const boundary =
      cut === "before" ? 'const note = await context.call("notes.create"' : "return effect(operationRef, note.path);";
    expect(handler.split(boundary)).toHaveLength(2);
    writeFileSync(main, handler.replace(boundary, "await new Promise(() => {});\n    " + boundary));

    const { page, vault, close } = await openApp({}, withPluginChoices({ notes: true, automations: true }));
    try {
      await engineReady(page);
      await install(page, extension);
      const { id: vaultId } = await call<{ id: string }>(page, "vault.info", {});
      const runtime = path.join(vault, ".huhu/runtime");
      const descriptors = readdirSync(runtime)
        .map((machine) => {
          const folder = path.join(runtime, machine);
          return {
            folder,
            engine: JSON.parse(readFileSync(path.join(folder, "engine.json"), "utf8")) as {
              pid: number;
              vaultId: string;
            },
          };
        })
        .filter(({ engine }) => engine.vaultId === vaultId);
      expect(descriptors).toHaveLength(1);
      const { folder, engine } = descriptors[0]!;
      const ledger = path.join(folder, "invocation-intents.ndjson");
      const executionReceipts = () =>
        existsSync(ledger)
          ? readFileSync(ledger, "utf8")
              .split("\n")
              .filter(Boolean)
              .map(
                (line) =>
                  JSON.parse(line) as {
                    capability: string;
                    phase: string;
                    operationId: string;
                    input: string;
                    owner: string;
                  },
              )
              .filter((row) => row.capability === "extensions.automation-fixture.execute")
          : [];
      const parentReceipts = () =>
        executionReceipts().filter((row) => {
          const [, caller, subject] = JSON.parse(row.owner) as string[];
          return caller === "plugin:" + id && subject === "automation:" + actionId;
        });
      const at = new Date(Date.now() + 4_000).toISOString();
      const { plan } = await call<{ plan: { planId: string; revision: string } }>(
        page,
        "automations.plans.createUser",
        {
          actionId,
          target: { kind: "fixture-object", id: "first" },
          params: {},
          intent: "enabled",
          trigger: { kind: "once", at },
          intentId: randomUUID(),
        },
      );
      await expect.poll(parentReceipts, { timeout: 35_000 }).toMatchObject([{ phase: "accepted" }]);
      const parents = parentReceipts();
      const history = async () =>
        (
          await call<{ occurrences: Occurrence[] }>(page, "automations.plans.history", {
            planId: plan.planId,
            limit: 2,
          })
        ).occurrences;
      const [occurrence] = await history();
      expect(occurrence).toMatchObject({
        phase: "dispatched",
        plan: { planId: plan.planId, revision: plan.revision },
        timing: { scheduledFor: at },
      });
      const receipt = fixtureReceiptPath(occurrence!.operationRef);
      const notes = () => readdirSync(vault).filter((name) => name.startsWith("automation-fixture-"));
      const expectedNotes = cut === "after" ? [receipt] : [];
      await expect.poll(notes).toEqual(expectedNotes);
      const stepReceipts = () =>
        executionReceipts().filter((row) => {
          const [kind, , parentId] = JSON.parse(row.owner) as string[];
          return kind === "extension-step" && parentId === parents[0]!.operationId;
        });
      if (cut === "after") {
        await expect.poll(stepReceipts).toMatchObject([{ phase: "accepted" }, { phase: "completed" }]);
      } else {
        expect(stepReceipts()).toEqual([]);
      }
      const steps = stepReceipts();
      expect(engine.pid).toBeGreaterThan(1);
      process.kill(engine.pid, "SIGKILL");
      await page.getByRole("button", { name: "重启引擎" }).click();
      await engineReady(page);
      expect(await call(page, "vault.info", {})).toMatchObject({ id: vaultId });
      const detail = () => call(page, "automations.plans.readOccurrence", { occurrenceId: occurrence!.occurrenceId });
      const expected = cut === "before" ? { state: "unknown" } : { phase: "acknowledged" };
      await expect.poll(detail, { timeout: 35_000 }).toMatchObject({
        occurrence: { ...expected, operationRef: occurrence!.operationRef },
        effects:
          cut === "before"
            ? []
            : [{ operationRef: occurrence!.operationRef, domainRef: { kind: "note", id: receipt } }],
      });
      expect(parentReceipts()).toEqual(parents);
      expect(stepReceipts()).toEqual(steps);
      expect(await history()).toHaveLength(1);
      expect(notes()).toEqual(expectedNotes);
      if (cut === "after")
        expect(JSON.parse(readFileSync(path.join(vault, receipt), "utf8"))).toMatchObject({
          operationRef: occurrence!.operationRef,
          acceptedCount: 1,
        });
      await info.attach("registration-recovery", {
        body: JSON.stringify({ cut, plan, parent: parents[0], occurrence: await detail(), notes: notes() }),
        contentType: "application/json",
      });
    } finally {
      await close();
    }
  });
}
