import { builtinPluginMeta } from "@huhu/contracts/builtin-plugin-meta";
import { createUiStore } from "@huhu/workbench";
import { afterAll, beforeAll, expect, test } from "vitest";
import { builtinUiModules, BuiltinUiRegistry } from "../src/builtin-ui-registry.js";

const registry = new BuiltinUiRegistry();
const entries = builtinUiModules(registry, createUiStore(), null, () => true);
beforeAll(() => {
  for (const entry of entries) registry.registerBuiltin(entry);
  registry.setEnabledPlugins(Object.keys(builtinPluginMeta));
});
afterAll(() => {
  for (const { id } of entries) registry.removePlugin(id);
  expect(registry.getSnapshot()).toMatchObject({ modules: [], commands: [], settingsPages: [], homeWidgets: [] });
});

test("builtin UI entries match the plugin catalog and share command state", () => {
  expect(entries.map(({ id }) => id).sort()).toEqual(Object.keys(builtinPluginMeta).sort());
  expect(entries.find(({ id }) => id === "tools")?.keepAlive).toBe("while-tab-open");
  const snapshot = registry.getSnapshot();
  expect(snapshot.modules.find(({ id }) => id === "mail")?.badge).toBeTypeOf("function");
  expect(snapshot.commands.filter(({ plugin }) => plugin === "safe").map(({ id }) => id)).toEqual(["safe.lock"]);
});

// Each import traverses a different Vite graph. Keep one enabled registry and check each actual owner.
test.each(Object.values(builtinPluginMeta))(
  "$id resolves its declared component from named exports",
  async ({ id, keepAlive }) => {
    const module = registry.getSnapshot().modules.find((m) => m.id === id);
    expect(module?.plugin).toBe(id);
    expect(module?.keepAlive).toBe(keepAlive);
    expect(entries.find((entry) => entry.id === id)).toMatchObject({ title: module?.title, keepAlive });
    expect((await registry.load(id))?.default, id).toBe(module?.component);
  },
  30_000,
);
