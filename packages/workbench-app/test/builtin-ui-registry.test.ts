import { builtinPluginMeta } from "@huhu/contracts/builtin-plugin-meta";
import { createUiStore } from "@huhu/workbench";
import { expect, test } from "vitest";
import { builtinUiModules, BuiltinUiRegistry } from "../src/builtin-ui-registry.js";

test("all ten builtin UI modules resolve the declared component from named exports and share command state", async () => {
  const registry = new BuiltinUiRegistry();
  const entries = builtinUiModules(registry, createUiStore(), null, () => true);
  expect(entries.map(({ id }) => id).sort()).toEqual(Object.keys(builtinPluginMeta).sort());
  expect(entries).toHaveLength(10);
  for (const entry of entries) registry.registerBuiltin(entry);
  registry.setEnabledPlugins(Object.keys(builtinPluginMeta));
  const snapshot = registry.getSnapshot();
  for (const meta of Object.values(builtinPluginMeta)) {
    const { id } = meta;
    const module = snapshot.modules.find((m) => m.id === id);
    expect(module?.plugin).toBe(id);
    expect(module?.keepAlive).toBe(meta.keepAlive);
    expect(entries.find((entry) => entry.id === id)).toMatchObject({ title: module?.title, keepAlive: meta.keepAlive });
    expect((await registry.load(id))?.default, id).toBe(module?.component);
  }
  expect(snapshot.modules.find(({ id }) => id === "mail")?.badge).toBeTypeOf("function");
  expect(snapshot.commands.filter(({ plugin }) => plugin === "safe").map(({ id }) => id)).toEqual(["safe.lock"]);
  for (const { id } of entries) registry.removePlugin(id);
  expect(registry.getSnapshot()).toMatchObject({ modules: [], commands: [], settingsPages: [], homeWidgets: [] });
}, 30_000);
