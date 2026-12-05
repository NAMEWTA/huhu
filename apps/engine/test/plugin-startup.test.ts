import { createHash } from "node:crypto";
import { appendFileSync, chmodSync, existsSync, mkdirSync, mkdtempDisposableSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import * as kernel from "@huhu/kernel";
import { afterEach, expect, test, vi } from "vitest";
import { boot, type RunningEngine } from "../src/boot.js";
import { seedPluginPreferences } from "./fixtures/plugin-preferences.js";

const cleanup: (() => void | Promise<void>)[] = [];

afterEach(async () => {
  for (const dispose of cleanup.splice(0).reverse()) await dispose();
  vi.restoreAllMocks();
});

function directory(): string {
  const root = mkdtempDisposableSync(path.join(tmpdir(), "huhu-plugin-startup-"));
  cleanup.push(root.remove);
  return root.path;
}

async function open(vaultPath: string, options: Partial<Parameters<typeof boot>[0]> = {}): Promise<RunningEngine> {
  const engine = await boot({ vaultPath, create: true, ...options });
  cleanup.push(() => engine.shutdown());
  return engine;
}

type FixtureManifest = { defaultEnabled?: boolean; activation?: "on-demand"; dependsOn?: string[] };

function preparePackages(vault: string, marker: string, packages: Record<string, FixtureManifest>): void {
  const state = path.join(vault, ".huhu");
  const records: Record<string, { version: string; grants: string[] }> = {};
  const trust: Record<string, string> = {};
  for (const [id, properties] of Object.entries(packages)) {
    const version = "1.0.0";
    const root = path.join(state, "plugins", "external", id, version);
    const manifest = JSON.stringify({ id, title: id, description: "", origin: "external", main: "main.mjs", version, ...properties });
    const script = `import { appendFileSync } from "node:fs";
      export function activate() { appendFileSync(${JSON.stringify(marker)}, ${JSON.stringify(id + "\n")}); }`;
    mkdirSync(root, { recursive: true });
    writeFileSync(path.join(root, "huhu-plugin.json"), manifest);
    writeFileSync(path.join(root, "main.mjs"), script);
    records[id] = { version, grants: [] };
    const digest = createHash("sha256").update("huhu-plugin.json\0").update(manifest).update("\0").update("main.mjs\0").update(script).update("\0").digest("hex");
    trust[id] = `${version}:${digest}`;
  }
  mkdirSync(path.join(state, "local"), { recursive: true });
  writeFileSync(path.join(state, "plugins", "external.json"), JSON.stringify(records));
  writeFileSync(path.join(state, "local", "external-trust.json"), JSON.stringify(trust));
}

function observeStartup(marker: string, extendTasks?: string): () => kernel.PluginManager {
  let plugins: kernel.PluginManager;
  const register = kernel.PluginManager.prototype.register;
  vi.spyOn(kernel.PluginManager.prototype, "register").mockImplementation(function (this: kernel.PluginManager, entry, pendingInstall) {
    plugins = this;
    if (entry.manifest.id !== "tasks" && entry.manifest.id !== "notes") return register.call(this, entry, pendingInstall);
    const dependsOn = entry.manifest.id === "tasks" && extendTasks ? [extendTasks] : entry.manifest.dependsOn;
    register.call(this, {
      ...entry,
      manifest: { ...entry.manifest, dependsOn },
      apply: (ctx, api) => {
        appendFileSync(marker, entry.manifest.id + "\n");
        return entry.apply(ctx, api);
      },
    }, pendingInstall);
  });
  const start = kernel.startEngineServer;
  vi.spyOn(kernel, "startEngineServer").mockImplementation(async (options) => {
    const server = await start(options);
    const ready = await fetch(`http://127.0.0.1:${server.port}/healthz`);
    expect(ready.status).toBe(200);
    await ready.text();
    appendFileSync(marker, "listener\n");
    return server;
  });
  return () => plugins;
}

const order = (marker: string) => readFileSync(marker, "utf8").trim().split("\n");
const preferencePath = (root: string) => path.join(root, kernel.PLUGIN_PREFERENCES_FILE);

test("starts builtins before the private listener and follows cross-origin hard dependencies after it", async () => {
  const vault = directory();
  const marker = path.join(directory(), "startup.log");
  preparePackages(vault, marker, {
    "external-true": { defaultEnabled: true, dependsOn: ["notes"] },
    "external-false": { defaultEnabled: false },
    "external-omitted": {},
    "external-demand": { defaultEnabled: true, activation: "on-demand" },
    "external-needs-closed": { defaultEnabled: true, dependsOn: ["ssh"] },
    "external-untrusted": { defaultEnabled: true },
    "external-replaced": { defaultEnabled: true },
  });
  const trustFile = path.join(vault, ".huhu/local/external-trust.json");
  const trust: Record<string, string> = JSON.parse(readFileSync(trustFile, "utf8"));
  delete trust["external-untrusted"];
  writeFileSync(trustFile, JSON.stringify(trust));
  appendFileSync(path.join(vault, ".huhu/plugins/external/external-replaced/1.0.0/main.mjs"), "\n// changed after trust was recorded\n");
  const manager = observeStartup(marker, "external-true");
  const engine = await open(vault);

  expect(order(marker)).toEqual(["notes", "listener", "external-true", "tasks"]);
  const plugins = manager();
  expect(plugins.list().filter(({ origin }) => origin === "external")).toHaveLength(7);
  expect(plugins.status("external-demand")).toMatchObject({ runtimeState: "inactive", reasonCode: "awaiting-activation" });
  expect(plugins.status("external-needs-closed")).toMatchObject({ runtimeState: "inactive", reasonCode: "dependency-disabled", missingOrDisabledDeps: ["ssh"] });
  expect(plugins.status("external-untrusted")).toMatchObject({ runtimeState: "inactive", reasonCode: "untrusted" });
  expect(plugins.status("external-replaced")).toMatchObject({ runtimeState: "inactive", reasonCode: "hash-mismatch" });
  expect(existsSync(preferencePath(vault))).toBe(false);

  await Promise.all([plugins.reconcile({ origin: "external" }), plugins.reconcile()]);
  const query = async (token: string) => {
    const reply = await fetch(`http://127.0.0.1:${engine.port}/api/v1/call`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ requestId: "test-client", capability: "tasks.list", input: {} }),
    });
    expect(await reply.json()).toMatchObject({ ok: token === engine.rendererToken });
  };
  await Promise.all([query(engine.rendererToken), query(engine.cliToken)]);
  expect(order(marker)).toEqual(["notes", "listener", "external-true", "tasks"]);
  expect(existsSync(preferencePath(vault))).toBe(false);

  const preferences = new kernel.PluginPreferences(engine.vault.files);
  await preferences.update(new Map([["external-true", false]]));
  await plugins.reconcile({ ids: ["external-true"] });
  expect(plugins.status("tasks")).toMatchObject({ desiredEnabled: true, runtimeState: "inactive", reasonCode: "dependency-disabled" });
  await preferences.update(new Map([["external-true", null]]));
  await plugins.reconcile({ ids: ["external-true"] });
  expect(plugins.status("external-true")).toMatchObject({ selectionSource: "default", runtimeState: "active" });
  expect(order(marker)).toEqual(["notes", "listener", "external-true", "tasks", "external-true", "tasks"]);
});

test("two Vaults keep opposite choices and reopening or read-only startup respects the Vault root", async () => {
  const a = directory();
  const b = directory();
  const marker = path.join(directory(), "startup.log");
  const packages = { "external-choice": { defaultEnabled: true } };
  preparePackages(a, marker, packages);
  preparePackages(b, marker, packages);
  seedPluginPreferences(a, { tasks: false, "external-choice": true });
  seedPluginPreferences(b, { tasks: true, "external-choice": false });
  const firstBytes = readFileSync(preferencePath(a));
  const secondBytes = readFileSync(preferencePath(b));
  const manager = observeStartup(marker);

  for (let attempt = 0; attempt < 2; attempt++) {
    const first = await open(a);
    expect(manager().status("tasks")).toMatchObject({ selectionSource: "user", desiredEnabled: false, runtimeState: "inactive" });
    expect(manager().status("external-choice")).toMatchObject({ selectionSource: "user", desiredEnabled: true, runtimeState: "active" });
    const second = await open(b);
    expect(manager().status("tasks")).toMatchObject({ selectionSource: "user", desiredEnabled: true, runtimeState: "active" });
    expect(manager().status("external-choice")).toMatchObject({ selectionSource: "user", desiredEnabled: false, runtimeState: "inactive" });
    await first.shutdown();
    await second.shutdown();
  }

  const state = path.join(a, ".huhu");
  const mode = statSync(state).mode & 0o777;
  if (process.platform !== "win32" && process.getuid?.() !== 0) {
    chmodSync(state, 0o555);
    cleanup.push(() => chmodSync(state, mode));
  }
  const reader = await open(a, { create: false, readOnly: true });
  if (process.platform !== "win32" && process.getuid?.() !== 0) expect(reader.vault.stateDir).not.toBe(state);
  expect(manager().status("tasks")).toMatchObject({ selectionSource: "user", desiredEnabled: false, runtimeState: "inactive" });
  expect(manager().status("external-choice")).toMatchObject({ selectionSource: "user", desiredEnabled: true, runtimeState: "inactive", reasonCode: "read-only" });
  expect(order(marker).filter((id) => id === "external-choice")).toHaveLength(2);
  expect(order(marker).filter((id) => id === "tasks")).toHaveLength(2);
  expect(readFileSync(preferencePath(a))).toEqual(firstBytes);
  expect(readFileSync(preferencePath(b))).toEqual(secondBytes);
});

test("a conflicting preference write leaves the running Engine's resources untouched", async () => {
  const vault = directory();
  const marker = path.join(directory(), "startup.log");
  seedPluginPreferences(vault, { tasks: true, notes: true });
  const getManager = observeStartup(marker);
  const engine = await open(vault);
  const bytes = Buffer.from('{"formatVersion":1,"revision":2,"overrides":{"tasks":{"enabled":false},"notes":{"enabled":true}}}\n');
  const files = engine.vault.files;
  const write = files.write.bind(files);
  vi.spyOn(files, "write").mockImplementationOnce((relative, contents, options) =>
    write(relative, contents, {
      ...options,
      beforeCommit: () => {
        writeFileSync(preferencePath(vault), bytes);
        options?.beforeCommit?.();
      },
    }),
  );

  const result = await engine.dispatcher.call("desktop", {
    capability: "plugins.setEnabled",
    input: { id: "tasks", enabled: false },
    requestId: "concurrent-preferences",
    idempotencyKey: "concurrent-preferences",
  });
  expect(result).toMatchObject({ ok: false, error: { code: "VERSION_CONFLICT" } });
  expect(readFileSync(preferencePath(vault))).toEqual(bytes);
  expect(getManager().status("tasks")).toMatchObject({ desiredEnabled: false, runtimeState: "active" });
  expect(engine.registry.get("tasks.list")).toBeDefined();
  expect(order(marker).filter((id) => id === "tasks")).toEqual(["tasks"]);
});
