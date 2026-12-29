import { expect, test } from "vitest";
import type { ModuleContribution } from "../src/contributions.js";
import { mergePluginOrder, railGroups, sortPlugins } from "../src/plugins/plugin-order.js";

const builtins = [
  "tasks",
  "notes",
  "ledger",
  "mail",
  "safe",
  "homecli",
  "automations",
  "versioning",
  "ssh",
  "tools",
  "mcp",
];
const byId = (id: string) => id;

test("the directory and rail follow the same defaults independently of engine registration", () => {
  const loaded = [
    "mcp",
    "tools",
    "ssh",
    "tasks",
    "homecli",
    "notes",
    "automations",
    "mail",
    "safe",
    "ledger",
    "versioning",
  ];
  expect(sortPlugins(loaded, [], byId)).toEqual(builtins);
  const modules = loaded.map((plugin): ModuleContribution => ({
    id: plugin,
    plugin,
    title: plugin,
    group: "primary",
    order: 0,
    icon: null,
    component: () => null,
  }));
  const active = modules.filter(({ plugin }) => ["mcp", "automations", "notes", "tasks"].includes(plugin));
  expect(railGroups(active, []).main.map(({ plugin }) => plugin)).toEqual(["tasks", "notes", "automations", "mcp"]);
  expect(railGroups(active, ["mcp", "notes"]).main.map(({ plugin }) => plugin)).toEqual([
    "mcp",
    "notes",
    "tasks",
    "automations",
  ]);
  expect(loaded[0]).toBe("mcp");
});

test("a filtered move keeps hidden slots and absent extensions retain their saved rank", () => {
  const order = mergePluginOrder([...builtins, "extra"], ["mcp", "tasks"]);
  expect(sortPlugins(builtins, order, byId)).toEqual(["mcp", ...builtins.slice(1, -1), "tasks"]);
  expect(sortPlugins(["extra", "mcp", "tasks", "new-b", "new-a"], order, byId)).toEqual([
    "mcp",
    "tasks",
    "extra",
    "new-b",
    "new-a",
  ]);
});
