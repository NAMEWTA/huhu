import { randomUUID } from "node:crypto";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test, vi } from "vitest";
import type { TaskDto } from "@huhu/contracts";
import { EngineClient } from "../../../packages/workbench/src/engine-client/client.js";
import { taskDraftStorage, taskReceipt } from "../src/ui/task-drafts.js";

import { boot, type RunningEngine } from "../../../apps/engine/src/boot.js";
import { seedPluginPreferences } from "../../../apps/engine/test/fixtures/plugin-preferences.js";
import { draftDescriptors } from "../src/engine/local-drafts.js";

vi.mock("@huhu/workbench", async () => ({
  ...(await import("../../../packages/workbench/src/state/browser-drafts.js")),
  ...(await import("../../../packages/workbench/src/engine-client/client.js")),
}));

async function call(engine: RunningEngine, capability: string, input: unknown, token = engine.rendererToken) {
  const response = await fetch(`http://127.0.0.1:${engine.port}/api/v1/call`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({ capability, input, requestId: randomUUID(), idempotencyKey: randomUUID() }),
  });
  return response.json();
}

test("仅桌面可在当前资料库的本机目录读写任务草稿，重启可恢复，外部和只读写入均拒绝", async () => {
  const vaultPath = mkdtempSync(path.join(tmpdir(), "huhu-local-task-"));
  const dir = path.join(vaultPath, ".huhu", "local", "task-drafts");
  const resource = "tasks/T2";
  const value = JSON.stringify({ taskId: "T2", inFlight: { intentKey: "original" } });
  let engine: RunningEngine | undefined;
  try {
    seedPluginPreferences(vaultPath, {});
    engine = await boot({ vaultPath, create: true });
    for (const descriptor of Object.values(draftDescriptors))
      expect(descriptor).toMatchObject({ desktopOnly: true, exposable: false, defaultExposed: false });
    expect(await call(engine, "tasks.drafts.read", { resource })).toMatchObject({ ok: true, data: { value: null } });
    expect(await call(engine, "tasks.drafts.write", { resource: "tasks/../../foreign", value })).toMatchObject({
      ok: false,
      error: { code: "INVALID_INPUT" },
    });
    expect(existsSync(dir)).toBe(false);
    expect(await call(engine, "tasks.drafts.write", { resource, value })).toMatchObject({ ok: true });
    const names = readdirSync(dir);
    expect(names).toHaveLength(1);
    expect(readFileSync(path.join(dir, names[0]!), "utf8")).toBe(value);
    expect(await call(engine, "tasks.drafts.read", { resource }, engine.cliToken)).toMatchObject({ ok: false });
    expect(await call(engine, "tasks.drafts.write", { resource, value: null }, engine.cliToken)).toMatchObject({
      ok: false,
    });
    await engine.shutdown();
    engine = await boot({ vaultPath, readOnly: true });
    expect(await call(engine, "tasks.drafts.read", { resource })).toMatchObject({ ok: true, data: { value } });
    expect(await call(engine, "tasks.drafts.write", { resource, value: null })).toMatchObject({
      ok: false,
      error: { code: "READ_ONLY_VAULT" },
    });
    await engine.shutdown();
    engine = await boot({ vaultPath });
    expect(await call(engine, "tasks.drafts.write", { resource, value: null })).toMatchObject({ ok: true });
    expect(readdirSync(dir)).toEqual([]);
    const urls: string[] = [];
    const client = new EngineClient(
      {
        baseUrl: "http://127.0.0.1:" + engine.port,
        vaultId: "fixture",
        host: { kind: "desktop", token: engine.rendererToken },
      },
      (input, init) => {
        urls.push(String(input));
        return fetch(input, init);
      },
    );
    const storage = taskDraftStorage(client, resource);
    const first = storage.write(value);
    const second = storage.write("next");
    expect(await storage.read()).toBe("next");
    await Promise.all([first, second]);
    await storage.write(null);
    const intentKey = randomUUID();
    const created = await client.call<TaskDto>("tasks.create", { title: "查询桌面回执" }, { write: true, intentKey });
    const updateKey = randomUUID();
    const saved = await client.call<TaskDto>(
      "tasks.update",
      { id: created.id, expectedVersion: created.version, patch: { title: "核对最新版本" } },
      { write: true, intentKey: updateKey },
    );
    for (const [capability, key] of [
      ["tasks.create", intentKey],
      ["tasks.update", updateKey],
    ] as const) {
      urls.length = 0;
      expect(await taskReceipt(client, capability, { intentKey: key }, created.id)).toMatchObject({
        version: saved.version,
        title: saved.title,
      });
      expect(urls.map((input) => new URL(input).pathname)).toEqual(["/api/v1/operations", "/api/v1/call"]);
      expect(Object.fromEntries(new URL(urls[0]!).searchParams)).toEqual({ capability, intentKey: key });
    }
  } finally {
    await engine?.shutdown();
    rmSync(vaultPath, { recursive: true, force: true, maxRetries: 10 });
  }
}, 60000);
