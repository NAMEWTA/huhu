// @vitest-environment jsdom
import { builtinPluginMeta } from "@huhu/contracts/builtin-plugin-meta";
import { createUiStore } from "@huhu/workbench";
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { builtinUiModules, BuiltinUiRegistry } from "../src/builtin-ui-registry.js";

const imports = vi.hoisted(() => [] as string[]);
vi.mock("@huhu/plugin-notes/ui", async (original) => {
  imports.push("notes");
  return original();
});
vi.mock("@huhu/plugin-tasks/ui", async (original) => {
  imports.push("tasks");
  return original();
});
vi.mock("@huhu/plugin-ledger/ui", async (original) => {
  imports.push("ledger");
  return original();
});
vi.mock("@huhu/plugin-mail/ui", async (original) => {
  imports.push("mail");
  return original();
});
vi.mock("@huhu/plugin-safe/ui", async (original) => {
  imports.push("safe");
  return original();
});
vi.mock("@huhu/plugin-homecli/ui", async (original) => {
  imports.push("homecli");
  return original();
});
vi.mock("@huhu/plugin-automations/ui", async (original) => {
  imports.push("automations");
  return original();
});
vi.mock("@huhu/plugin-ssh/ui", async (original) => {
  imports.push("ssh");
  return original();
});
vi.mock("@huhu/plugin-versioning/ui", async (original) => {
  imports.push("versioning");
  return original();
});
vi.mock("@huhu/plugin-tools/ui", async (original) => {
  imports.push("tools");
  return original();
});
vi.mock("@huhu/plugin-mcp/ui", async (original) => {
  imports.push("mcp");
  return original();
});

const requests: string[] = [];
const order = ["mcp", "mail", "notes", "tasks", "ledger", "homecli", "automations", "ssh", "tools", "versioning"];
const registry = new BuiltinUiRegistry();
const entries = builtinUiModules(registry, createUiStore(), null, () => true);

beforeAll(async () => {
  for (const entry of entries) registry.registerBuiltin(entry);
  const ids = Object.keys(builtinPluginMeta).sort();
  expect(entries.map(({ id }) => id).sort()).toEqual(ids);
  expect([...order, "safe"].sort()).toEqual(ids);
  expect(imports).toEqual([]);
  registry.setEnabledPlugins(Object.keys(builtinPluginMeta).filter((id) => id !== "safe"));
  expect(registry.pluginIcons().safe).toBeTruthy();
  expect(await registry.load("safe")).toBeUndefined();
  expect(imports).toEqual([]);
});
afterAll(() => {
  for (const { id } of entries) registry.removePlugin(id);
  expect(imports).toEqual(requests);
});

// A single registry records all eager and transitive imports, even when just one renderer is requested.
test.each([...order, "safe"])(
  "%s loads only its own renderer on first demand and reuses the pending request",
  async (id) => {
    const before = imports.length;
    if (id === "safe") {
      registry.setEnabledPlugins(Object.keys(builtinPluginMeta));
      expect(imports).toHaveLength(before);
    }
    requests.push(id);
    const first = registry.load(id);
    expect(registry.load(id)).toBe(first);
    expect((await first)?.default).toBe(registry.getSnapshot().modules.find((module) => module.id === id)?.component);
    expect(imports.slice(before)).toEqual([id]);
  },
  30_000,
);
