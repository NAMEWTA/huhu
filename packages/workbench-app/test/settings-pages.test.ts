import homecliManifest from "@huhu/plugin-homecli/manifest" with { type: "json" };
import automationsManifest from "@huhu/plugin-automations/manifest" with { type: "json" };
import notesManifest from "@huhu/plugin-notes/manifest" with { type: "json" };
import safeManifest from "@huhu/plugin-safe/manifest" with { type: "json" };
import tasksManifest from "@huhu/plugin-tasks/manifest" with { type: "json" };
import versioningManifest from "@huhu/plugin-versioning/manifest" with { type: "json" };
import { ContributionRegistry, createUiStore } from "@huhu/workbench";
import { builtinUiModules, BuiltinUiRegistry } from "../src/builtin-ui-registry.js";
import { describe, expect, test } from "vitest";

const builtin = builtinUiModules(new BuiltinUiRegistry(), createUiStore(), null, () => true);
function registered(id: string) {
  return builtin.find((entry) => entry.id === id)!.contributions;
}
const safeUi = registered("safe");
const versioningUi = registered("versioning");
const plugins: {
  id: string;
  manifest: { id: string; contributes: { settingsPages: string[] } };
  ui: Parameters<ContributionRegistry["register"]>[0];
}[] = [
  { id: "homecli", manifest: homecliManifest, ui: registered("homecli") },
  { id: "automations", manifest: automationsManifest, ui: registered("automations") },
  { id: "notes", manifest: notesManifest, ui: registered("notes") },
  { id: "safe", manifest: safeManifest, ui: safeUi },
  { id: "tasks", manifest: tasksManifest, ui: registered("tasks") },
  { id: "versioning", manifest: versioningManifest, ui: versioningUi },
];

describe("设置页：清单与 UI 注册对齐（SF-06）", () => {
  test.each(plugins)("$id：清单声明的 settingsPages 与 UI 注册的 id 集合一致", ({ id, manifest, ui }) => {
    expect(manifest.id).toBe(id);
    const registered = (ui.settingsPages ?? []).map((p) => p.id).sort();
    expect(registered).toEqual([...manifest.contributes.settingsPages].sort());
    for (const p of ui.settingsPages ?? []) {
      expect(p.plugin).toBe(id);
      expect(p.icon).toBeTruthy();
    }
  });

  test("保险箱全局命令与清单对齐并随插件启停", () => {
    const registry = new ContributionRegistry();
    registry.register(safeUi);
    const commands = () => registry.getSnapshot().commands.map(({ id }) => id);
    expect(commands()).toEqual([]);
    registry.setEnabledPlugins(["safe"]);
    expect(commands()).toEqual(safeManifest.contributes.commands);
    registry.setEnabledPlugins([]);
    expect(commands()).toEqual([]);
  });

  test("插件页随插件启停出现 / 消失；系统页始终在前", () => {
    const r = new ContributionRegistry();
    r.register(safeUi);
    r.register(versioningUi);
    r.register({
      settingsPages: [
        { id: "appearance", plugin: "kernel", title: "外观", icon: null, order: 10, component: () => null },
      ],
    });
    expect(r.getSnapshot().settingsPages.map((p) => p.id)).toEqual(["appearance"]);
    r.setEnabledPlugins(["safe", "versioning"]);
    expect(r.getSnapshot().settingsPages.map((p) => p.id)).toEqual(["appearance", "safe", "versioning"]);
    r.setEnabledPlugins(["versioning"]);
    expect(r.getSnapshot().settingsPages.map((p) => p.id)).toEqual(["appearance", "versioning"]);
    r.setEnabledPlugins("pending");
    expect(r.getSnapshot().settingsPages.map((p) => p.id)).toEqual(["appearance"]);
    r.removePlugin("safe");
    r.setEnabledPlugins(["safe", "versioning"]);
    expect(r.getSnapshot().settingsPages.map((p) => p.id)).toEqual(["appearance", "versioning"]);
  });
});

test("授权面板跟随插件启停和移除，旧注册的清理不影响同名替换", () => {
  const registry = new ContributionRegistry();
  const panel = { id: "example.hosts", plugin: "example", component: () => null };
  const release = registry.register({ grantPanels: [panel] });
  expect(registry.getSnapshot().grantPanels).toEqual([]);
  registry.setEnabledPlugins(["example"]);
  const replacement = { ...panel, component: () => null };
  registry.register({ grantPanels: [replacement] });
  release();
  expect(registry.getSnapshot().grantPanels).toEqual([replacement]);
  registry.setEnabledPlugins([]);
  expect(registry.getSnapshot().grantPanels).toEqual([]);
  registry.setEnabledPlugins(["example"]);
  registry.removePlugin("example");
  expect(registry.getSnapshot().grantPanels).toEqual([]);
});

test("B07 知识库唯一设置页在启用时出现、停用时移除", () => {
  const registry = new ContributionRegistry();
  registry.register(registered("notes"));
  expect(registry.getSnapshot().settingsPages).toHaveLength(0);
  registry.setEnabledPlugins(["notes"]);
  expect(registry.getSnapshot().settingsPages.map((p) => ({ id: p.id, plugin: p.plugin, title: p.title }))).toEqual([
    { id: "notes", plugin: "notes", title: "知识库" },
  ]);
  registry.setEnabledPlugins([]);
  expect(registry.getSnapshot().settingsPages).toHaveLength(0);
});
