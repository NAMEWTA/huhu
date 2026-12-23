import homecliManifest from "@huhu/plugin-homecli/manifest" with { type: "json" };
import { contributions as homecliUi } from "@huhu/plugin-homecli/ui";
import automationsManifest from "@huhu/plugin-automations/manifest" with { type: "json" };
import { contributions as automationsUi } from "@huhu/plugin-automations/ui";
import notesManifest from "@huhu/plugin-notes/manifest" with { type: "json" };
import { createNotesContributions } from "@huhu/plugin-notes/ui";
import safeManifest from "@huhu/plugin-safe/manifest" with { type: "json" };
import { createSafeContributions } from "@huhu/plugin-safe/ui";
import tasksManifest from "@huhu/plugin-tasks/manifest" with { type: "json" };
import { createTasksContributions } from "@huhu/plugin-tasks/ui";
import versioningManifest from "@huhu/plugin-versioning/manifest" with { type: "json" };
import { contributions as versioningUi } from "@huhu/plugin-versioning/ui";
import { ContributionRegistry } from "@huhu/workbench";
import { describe, expect, test } from "vitest";

const safeUi = createSafeContributions(() => null);
const plugins: {
  id: string;
  manifest: { id: string; contributes: { settingsPages: string[] } };
  ui: Parameters<ContributionRegistry["register"]>[0];
}[] = [
  { id: "homecli", manifest: homecliManifest, ui: homecliUi },
  { id: "automations", manifest: automationsManifest, ui: automationsUi },
  { id: "notes", manifest: notesManifest, ui: createNotesContributions(() => {}) },
  { id: "safe", manifest: safeManifest, ui: safeUi },
  { id: "tasks", manifest: tasksManifest, ui: createTasksContributions(() => {}) },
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
