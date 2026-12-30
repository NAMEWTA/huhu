import { seedPluginPreferences } from "../../../apps/engine/test/fixtures/plugin-preferences.js";
import { randomUUID } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { ActionDirectorySchema, PlanMutationResultSchema } from "@huhu/contracts";
import { expect, test } from "vitest";
import { boot, type RunningEngine } from "../../../apps/engine/src/boot.js";
import { externalEntries, externalToolEntry, type ExternalEntry } from "../../tasks/test/external-tool-entry.js";
import { durableIO, removeTestVaults } from "../../../tests/fixtures/durable-vault.js";

// Keep the Vault with its owning operation, including a boot that finishes
// after a test deadline. Another test must never close this instance.
async function withEngine(
  choices: Readonly<Record<string, boolean>>,
  run: (engine: RunningEngine, reopen: () => Promise<RunningEngine>) => Promise<void>,
) {
  const vaultPath = mkdtempSync(path.join(tmpdir(), "huhu-task-occurrences-"));
  let active: RunningEngine | undefined;
  try {
    seedPluginPreferences(vaultPath, choices);
    active = await boot({ vaultPath, create: true, readOnly: false });
    await invoke(active, "settings.update", { patch: { dateTime: { zone: "Asia/Taipei" } } });
    await run(active, async () => {
      await active!.shutdown();
      active = undefined;
      active = await boot({ vaultPath, create: false, readOnly: false });
      return active;
    });
  } finally {
    await active?.shutdown();
    await removeTestVaults([vaultPath]);
  }
}

async function call<T = unknown>(
  engine: RunningEngine,
  capability: string,
  input: unknown,
  external: boolean | string = false,
  intentKey?: string,
) {
  const response = await fetch(`http://127.0.0.1:${engine.port}/api/v1/call`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${typeof external === "string" ? external : external ? engine.cliToken : engine.rendererToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ capability, input, requestId: randomUUID(), idempotencyKey: randomUUID(), intentKey }),
  });
  return (await response.json()) as {
    ok: boolean;
    data: T;
    error?: { code: string; details?: Record<string, unknown> };
  };
}

async function invoke<T = unknown>(engine: RunningEngine, capability: string, input: unknown) {
  const result = await call<T>(engine, capability, input);
  expect(result).toMatchObject({ ok: true });
  return result.data;
}

async function expose(engine: RunningEngine, ...capabilities: string[]) {
  for (const capability of capabilities) await invoke(engine, "gateway.update", { capability, exposed: true });
}

test("外部只读动作边界与提醒创建意图跨重启沿用原计划", durableIO, async () => {
  await withEngine({ homecli: true }, async (engine, reopen) => {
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
    engine = await reopen();
    expect(await call(engine, create, draft, true)).toEqual(initial);
    const [space] = await invoke<{ id: string }[]>(engine, "homecli.workspaces.local.list", {});
    const prompt = {
      ...draft,
      actionId: "automations.agent.prompt",
      target: { kind: "space", id: space!.id },
      params: { prompt: "fixture", provider: "codex" },
      intentId: randomUUID(),
    };
    const result = await call(engine, create, prompt, true);
    expect(PlanMutationResultSchema.parse(result.data)).toMatchObject({ outcome: "not-accepted" });
    expect(
      ActionDirectorySchema.parse(await invoke(engine, "automations.plans.actions", {})).actions.find(
        (entry) => entry.actionId === prompt.actionId,
      ),
    ).toMatchObject({ workbenchUse: "desktop", externalUse: "none" });
  });
});

async function toolsFor(entry: ExternalEntry, engine: RunningEngine) {
  await invoke(engine, "plugins.setEnabled", { id: "mcp", enabled: true });
  const { token } = await invoke<{ token: string }>(engine, "access.keys.create", {
    purpose: "tool",
    name: "automations-domain-fixture",
  });
  await invoke(engine, "gateway.mcp.update", { enabled: true });
  return { external: await externalToolEntry(entry, engine, token), token };
}

test.each(externalEntries)("%s 无专用凭据启动，也不能自行批准固定命令", durableIO, async (entry) => {
  await withEngine({}, async (engine) => {
    const { external } = await toolsFor(entry, engine);
    const available = await external.list();
    for (const capability of ["automations.terminal.environment.save", "automations.terminal.external.run"]) {
      expect(available).not.toContain(capability);
      if (entry === "HTTP MCP") await expect(external.call(capability, {})).rejects.toMatchObject({ code: -32602 });
      else expect(await external.call(capability, {})).toMatchObject({ ok: false });
    }
    for (const operation of ["review", "approve", "reject", "revoke"]) {
      const approval = "automations.terminal.approval." + operation;
      expect(available).not.toContain(approval);
      expect(await external.call(approval, {})).toMatchObject({ ok: false, error: { code: "CAPABILITY_NOT_EXPOSED" } });
    }
  });
});
