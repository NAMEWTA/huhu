import { randomUUID } from "node:crypto";
import { mkdirSync, mkdtempDisposableSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { PluginManifestSchema } from "@huhu/contracts";
import {
  CapabilityRegistry,
  createHuhuContext,
  Dispatcher,
  EventBus,
  GatewayAudit,
  IdempotencyStore,
  PluginManager,
  type VaultServices,
} from "@huhu/kernel";
import { Vault } from "@huhu/vault";
import { expect, test, vi } from "vitest";
import { mainAgentDescriptors } from "../src/engine/capabilities.js";
import { AgentDetector, agentToolDescriptors, apply, HerdrCore } from "../src/engine/index.js";
import { WaitingWatcher } from "../src/engine/waiting.js";
import { startHcMachineCore } from "./fixtures/hc-machine-core.js";

test("A20 HomeCLI engine 组合根不超过950个LF，按职责拆分", () => {
  const source = readFileSync(new URL("../src/engine/index.ts", import.meta.url), "utf8");
  expect((source.match(/\n/g) ?? []).length).toBeLessThanOrEqual(950);
});

test("HomeCLI 历史读取范围与请求中的启动占用分开维护", () => {
  const actions = readFileSync(new URL("../src/engine/local-history-actions.ts", import.meta.url), "utf8");
  expect((actions.match(/\n/g) ?? []).length).toBeLessThanOrEqual(500);
  const scope = readFileSync(new URL("../src/engine/local-history-read-scope.ts", import.meta.url), "utf8");
  expect((scope.match(/\n/g) ?? []).length).toBeLessThanOrEqual(500);
  expect(actions).toContain("createLocalHistoryReadScope(");
  expect(scope).not.toContain("new HistoryProjection(");
  expect(scope).not.toContain("resuming");
});

test("HomeCLI 实际注册、历史和固定记录、普通会话查询在停用重启时只保留本代所有者", async () => {
  using directory = mkdtempDisposableSync(path.join(tmpdir(), "huhu-homecli-engine-owner-"));
  const root = realpathSync(directory.path);
  const vaultRoot = path.join(root, "vault");
  const historyRoot = path.join(root, "history");
  mkdirSync(vaultRoot);
  mkdirSync(historyRoot);
  const prompt = "Ordinary fixture history";
  const historyFile = path.join(historyRoot, "ordinary.jsonl");
  writeFileSync(
    historyFile,
    [
      { type: "session", version: 3, id: "ordinary-pi-session", cwd: vaultRoot },
      {
        type: "message",
        id: "prompt",
        parentId: null,
        message: { role: "user", content: [{ type: "text", text: prompt }] },
      },
    ]
      .map((row) => JSON.stringify(row))
      .join("\n") + "\n",
  );
  const borrowed = await startHcMachineCore();
  let vault: Vault | undefined;
  let manager: PluginManager | undefined;
  // Only the external executable version probe is replaced. The actual application,
  // registered Dispatcher handlers, history scanner, pin file and subscription all run.
  const detect = vi.spyOn(AgentDetector.prototype, "detect").mockImplementation(async function (this: AgentDetector) {
    return this.cached();
  });
  const start = vi.spyOn(WaitingWatcher.prototype, "start");
  const stop = vi.spyOn(WaitingWatcher.prototype, "stop");
  const dispose = vi.spyOn(HerdrCore.prototype, "dispose");
  try {
    vault = await Vault.open(vaultRoot, { create: true });
    const registry = new CapabilityRegistry();
    registry.declareDescriptors("homecli", agentToolDescriptors);
    const events = new EventBus(() => vault!.id);
    const dispatcher = new Dispatcher({
      registry,
      audit: new GatewayAudit(),
      idempotency: new IdempotencyStore(),
      isPluginEnabled: (id) => manager?.isEnabled(id) === true,
      toolAccess: () => ({ state: "ready", revision: 0, choices: {} }),
      grantedPermissions: () => [],
      pluginOrigin: () => "builtin",
    });
    const ctx = createHuhuContext({
      registry,
      events,
      vault: { files: vault.files, stateDir: vault.stateDir, vaultId: vault.id } as VaultServices,
      call: async () => {
        throw new Error("isolated ordinary fixture does not call other plugins");
      },
    });
    manager = new PluginManager(ctx.root, ctx.facade, events);
    manager.register({
      manifest: PluginManifestSchema.parse({
        id: "homecli",
        title: "homecli",
        description: "",
        version: "1.0.0",
        origin: "builtin",
        defaultEnabled: true,
      }),
      apply: (context, api) => {
        apply(context, api, {
          borrowedCore: { endpoint: borrowed.endpoint, session: "fixture-session" },
          history: { home: root, env: { PI_CODING_AGENT_SESSION_DIR: historyRoot } },
        });
      },
    });
    const request = async (capability: string, input: unknown = {}) => {
      const result = await dispatcher.call("desktop", {
        capability,
        input,
        requestId: randomUUID(),
        idempotencyKey: randomUUID(),
      });
      if (!result.ok) throw new Error(JSON.stringify(result.error));
      return result.data;
    };
    const active = () =>
      registry
        .list()
        .filter(({ plugin }) => plugin === "homecli")
        .map(({ name }) => name)
        .sort();
    const declared = agentToolDescriptors.map(({ name }) => name);
    const dispatchNames = [
      "homecli.workspaces.targets",
      "homecli.runs.dispatch",
      "homecli.runs.inspect",
      "homecli.runs.answer",
      "homecli.runs.answer.inspect",
      "homecli.runs.stop",
      "homecli.runs.stop.inspect",
    ];
    const subscribeCount = () => borrowed.calls.filter(({ method }) => method === "events.subscribe").length;
    const serviceNames = ["homecli", "homecliTerminal", "terminalBridge:homecli", "publicTerminalAccess:homecli"];

    expect(await manager.enable("homecli")).toBe("active");
    const names = active();
    expect(new Set(names).size).toBe(names.length);
    expect(names).toEqual(expect.arrayContaining([...declared, ...dispatchNames]));
    expect(Object.keys(mainAgentDescriptors)).toHaveLength(31);
    expect(declared.every((name) => registry.get(name)?.plugin === "homecli")).toBe(true);
    const firstServices = serviceNames.map((name) => ctx.getService<unknown>(name));
    expect(firstServices.every(Boolean)).toBe(true);
    await vi.waitFor(() => expect(subscribeCount()).toBe(1), { timeout: 3_000 });
    expect(start).toHaveBeenCalledTimes(1);

    const spaces = mainAgentDescriptors.spacesList.output.parse(await request(mainAgentDescriptors.spacesList.name));
    const space = spaces.find((row) => row.root === vaultRoot);
    expect(space).toBeDefined();
    const scope = { spaceId: space!.id, provider: "pi" as const };
    const historyList = async () =>
      mainAgentDescriptors.historyList.output.parse(await request(mainAgentDescriptors.historyList.name, scope));
    const firstHistory = await historyList();
    expect(firstHistory.entries).toHaveLength(1);
    const row = firstHistory.entries[0]!;
    // The two ordinary list shapes read the same isolated workspace/profile.
    const across = await request(mainAgentDescriptors.historyList.name, { ...scope, allSpaces: true });
    expect(mainAgentDescriptors.historyList.output.parse(across).entries.map((entry) => entry.historyId)).toEqual([
      row.historyId,
    ]);
    const conflictingScope = await dispatcher.call("desktop", {
      capability: mainAgentDescriptors.historyList.name,
      input: { ...scope, allSpaces: true, checkoutRoot: vaultRoot },
      requestId: randomUUID(),
    });
    expect(conflictingScope).toMatchObject({ ok: false, error: { code: "PERMISSION_DENIED" } });
    expect((await historyList()).entries.map((entry) => entry.historyId)).toEqual([row.historyId]);
    expect(row).toMatchObject({ title: prompt, provider: "pi", pinned: false });
    const reference = {
      ...scope,
      nativeSessionId: row.nativeSessionId,
      historyId: row.historyId,
      historyRevision: row.revision,
    };
    const read = async () =>
      mainAgentDescriptors.historyRead.output.parse(await request(mainAgentDescriptors.historyRead.name, reference));
    expect((await read()).messages).toContainEqual({ role: "user", text: prompt, at: null });
    expect(await request(mainAgentDescriptors.historyPin.name, { ...reference, pinned: true })).toEqual({
      pinned: true,
    });
    expect((await historyList()).entries[0]).toMatchObject({ historyId: row.historyId, pinned: true });
    expect(await request(mainAgentDescriptors.sessionsList.name, { spaceId: space!.id })).toEqual([]);
    expect(await request(mainAgentDescriptors.reviewDiff.name, { spaceId: space!.id })).toMatchObject({
      isRepo: false,
      files: [],
    });

    await manager.disable("homecli");
    expect(active()).toEqual([]);
    expect(serviceNames.every((name) => ctx.getService<unknown>(name) === undefined)).toBe(true);
    expect(stop).toHaveBeenCalledTimes(1);
    expect(dispose).toHaveBeenCalledTimes(1);
    const disabled = await dispatcher.call("desktop", {
      capability: mainAgentDescriptors.historyList.name,
      input: scope,
      requestId: randomUUID(),
    });
    expect(disabled).toMatchObject({ ok: false, error: { code: "PLUGIN_DISABLED" } });

    expect(await manager.enable("homecli")).toBe("active");
    expect(active()).toEqual(names);
    const secondServices = serviceNames.map((name) => ctx.getService<unknown>(name));
    expect(secondServices.every(Boolean)).toBe(true);
    for (const [index, service] of secondServices.entries()) expect(service).not.toBe(firstServices[index]);
    await vi.waitFor(() => expect(subscribeCount()).toBe(2), { timeout: 3_000 });
    expect(start).toHaveBeenCalledTimes(2);
    expect((await historyList()).entries[0]).toMatchObject({ historyId: row.historyId, pinned: true });
    expect((await read()).messages).toContainEqual({ role: "user", text: prompt, at: null });
    expect(await request(mainAgentDescriptors.sessionsList.name, { spaceId: space!.id })).toEqual([]);
    expect(await request(mainAgentDescriptors.reviewDiff.name, { spaceId: space!.id })).toMatchObject({
      isRepo: false,
      files: [],
    });
    await manager.disable("homecli");
    expect(active()).toEqual([]);
    expect(stop).toHaveBeenCalledTimes(2);
    expect(dispose).toHaveBeenCalledTimes(2);
  } finally {
    await manager?.disposeAll();
    await vault?.close();
    await borrowed.close();
    detect.mockRestore();
    start.mockRestore();
    stop.mockRestore();
    dispose.mockRestore();
  }
}, 20_000);
