import { expect, test } from "vitest";
import { deepestCheckout } from "../src/engine/external-session-ownership.js";
import { agentBranches, sessionGroups, type AgentBranch, type WorkbenchAgent } from "../src/shared/workbench-agents.js";

test("按目标系统匹配完整路径，等深冲突与前缀邻居进入未归类", () => {
  const root = { spaceId: "project", root: "/work/app", repository: "/work/app/.git" };
  const nested = { spaceId: "nested", root: "/work/app/src", repository: null };
  expect(deepestCheckout("linux", [root, nested], "/work/app/src/module")).toEqual(nested);
  expect(deepestCheckout("linux", [root, { ...nested, spaceId: "duplicate" }, nested], "/work/app/src/module")).toBeUndefined();
  expect(deepestCheckout("linux", [root], "/work/app2")).toBeUndefined();
  const windows = { ...root, root: "C:\\Work\\App" };
  expect(deepestCheckout("win32", [windows], "c:\\work\\app\\src")).toEqual(windows);
  expect(deepestCheckout("win32", [windows], "D:\\work\\app")).toBeUndefined();
});

const row = (id: string, fields: Partial<WorkbenchAgent> = {}): WorkbenchAgent => ({
  id,
  title: `修订 ${id}`,
  address: `box/${id}`,
  sessionId: null,
  parentId: null,
  provider: "codex",
  machineId: "box",
  machine: "Box",
  spaceId: "box-project",
  activity: "running",
  ...fields,
});
const ids = (branches: AgentBranch[]): string[] => branches.flatMap(({ agent, children }) => [agent.id, ...ids(children)]);
const names = new Map([
  ["box-project", "同名项目"],
  ["lab-project", "同名项目"],
]);

test("父子按最高可见优先级计数一次，离线待核对，机器和 Space 区分同名项", () => {
  const parent = row("t1", { activity: "action" });
  const child = row("t2", { activity: "waiting", parentId: parent.id });
  const agents = [
    parent,
    child,
    child,
    row("t3", { activity: "waiting" }),
    row("t4"),
    row("t5", { offline: true }),
    row("t7", { machine: "Lab", machineId: "lab", spaceId: "lab-project", activity: "action" }),
    row("t8", { activity: "ended" }),
  ];
  const options = { query: "", machine: "", attention: false, grouping: "priority" as const };
  const priority = sessionGroups(agents, names, options);
  expect(priority.map(({ title, count }) => [title, count])).toEqual([
    ["需要处理", 3],
    ["运行中", 1],
    ["待命", 1],
    ["待核对", 1],
  ]);
  expect(priority[0]?.branches[0]?.children[0]?.agent.activity).toBe("waiting");
  const bySpace = sessionGroups(agents, names, { ...options, grouping: "space" });
  expect(bySpace.map(({ title, count }) => [title, count])).toEqual([
    ["Box / 同名项目", 5],
    ["Lab / 同名项目", 1],
  ]);
  expect(priority.flatMap(({ branches }) => ids(branches)).sort()).toEqual(bySpace.flatMap(({ branches }) => ids(branches)).sort());

  const filtered = { ...options, query: " 修订 ", machine: "box", attention: true };
  for (const grouping of ["priority", "space"] as const) {
    const result = sessionGroups(agents, names, { ...filtered, grouping });
    expect(result.map(({ branches, count }) => [ids(branches), count])).toEqual([[["t1"], 1]]);
  }
  expect(sessionGroups(agents, names, { ...options, query: "t2" }).map(({ title, count }) => [title, count])).toEqual([["待命", 1]]);
  expect(sessionGroups(agents, names, { ...options, query: "无结果" })).toEqual([]);
  const restored = [{ ...agents[4]!, offline: false }];
  expect(sessionGroups(restored, names, options)[0]?.title).toBe("运行中");
});

test("同一代进程只保留一行，异常父环和深层父子仍能列出", () => {
  const cycle = [row("a", { parentId: "b" }), row("b", { parentId: "a" })];
  const depth = Array.from({ length: 19 }, (_, index) => row(`node${index}`, { parentId: index ? `node${index - 1}` : null }));
  const branches = agentBranches([...cycle, ...depth, cycle[0]!], true);
  expect(ids(branches).sort()).toEqual([...cycle, ...depth].map(({ id }) => id).sort());
});
