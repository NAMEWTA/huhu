import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import { indexDependencies } from "../src/shared/dependency-index.js";
import { lineage, nodeSize, sceneOf, widest } from "../src/ui/graph-scene.js";
import { makeTask } from "./ui-task-fixture.js";

const tasks = [
  makeTask("z", { folderId: "lib", folderPath: ["资料"], title: "外部前置" }),
  makeTask("a", { folderId: "work", prerequisiteIds: ["z"] }),
  makeTask("b", { folderId: "work", prerequisiteIds: ["a"] }),
  // a→c 被 a→b→c 隐含：图里不画。
  makeTask("c", { folderId: "work", prerequisiteIds: ["a", "b"] }),
  makeTask("d", { folderId: "work", status: "completed", completedAt: "2026-12-01T00:00:00Z" }),
  makeTask("far", { folderId: "elsewhere", prerequisiteIds: ["z"] }),
];
const index = indexDependencies(tasks);

test("关系图场景：文件夹节点加紧邻的跨夹节点，隐去传递冗余边，默认不含已完成", () => {
  const scene = sceneOf(index, "work", false);
  expect(scene.tasks.map(({ id }) => id).sort()).toEqual(["a", "b", "c", "z"]);
  expect([...scene.outside]).toEqual(["z"]);
  expect(scene.edges.map(([x, y]) => `${x}>${y}`).sort()).toEqual(["a>b", "b>c", "z>a"]);
  // 显式边没有丢：c 的前置仍有 a 和 b，详情面板逐一可见。
  expect(index.before.get("c")).toEqual(["a", "b"]);
});

test("显隐已完成项", () => {
  expect(sceneOf(index, "work", true).tasks.map(({ id }) => id)).toContain("d");
  expect(sceneOf(index, "work", false).tasks.map(({ id }) => id)).not.toContain("d");
});

test("选中节点的血缘：前置链与后续链，其余可淡化", () => {
  const edges = sceneOf(index, "work", false).edges;
  const chain = lineage(edges, "b");
  expect([...chain.up].sort()).toEqual(["a", "z"]);
  expect([...chain.down]).toEqual(["c"]);
});

test("竖排节点宽度随一层最多的节点数和容器宽度收窄，横排固定 184", () => {
  expect(nodeSize(true, 5, 300)).toEqual({ width: 184, height: 60 });
  expect(nodeSize(false, 1, 600).width).toBe(146);
  expect(nodeSize(false, 3, 480).width).toBe(Math.floor((480 - 48 - 2 * 12) / 3));
  expect(nodeSize(false, 9, 360).width).toBe(104);
  expect(
    widest(
      ["x", "y", "p"],
      [
        ["x", "p"],
        ["y", "p"],
      ],
    ),
  ).toBe(2);
});

test("React Flow 与 ELK 只被懒加载的关系图文件引用，首屏代码不静态导入", () => {
  const dir = new URL("../src/ui/", import.meta.url).pathname;
  const lazyOnly = new Set(["TaskGraphView.tsx", "graph-layout.ts", "task-graph.css"]);
  const offenders: string[] = [];
  for (const name of readdirSync(dir)) {
    if (lazyOnly.has(name) || !/\.(tsx?|css)$/.test(name)) continue;
    const text = readFileSync(join(dir, name), "utf8");
    for (const line of text.split("\n")) {
      // 只看导入语句（含多行导入的末行）；注释里提到包名不算。
      if (/^\s*(import\b.*\bfrom|import|export\b.*\bfrom)\s+["'](@xyflow\/|elkjs|\.\/graph-layout|\.\/task-graph\.css)/.test(line) || /\}\s*from\s+["'](@xyflow\/|elkjs|\.\/graph-layout)/.test(line)) offenders.push(`${name}: ${line}`);
      // TaskGraphView 只允许类型导入和动态 import。
      if (/^import\s+(?!type\b).*["']\.\/TaskGraphView\.js["']/.test(line)) offenders.push(`${name}: ${line}`);
    }
  }
  expect(offenders).toEqual([]);
  const views = readFileSync(join(dir, "TaskFolderViews.tsx"), "utf8");
  expect(views).toMatch(/lazy\(/);
  expect(views).toMatch(/import\("\.\/TaskGraphView\.js"\)/);
});

test("含环文件仍展示任务和显式边，超长链也无需递归", () => {
  const cyclic = indexDependencies([makeTask("a", { prerequisiteIds: ["b"] }), makeTask("b", { prerequisiteIds: ["a"] })]);
  const scene = sceneOf(cyclic, null, false);
  expect(scene.tasks.map(({ id }) => id).sort()).toEqual(["a", "b"]);
  expect(scene.edges).toEqual(
    expect.arrayContaining([
      ["a", "b"],
      ["b", "a"],
    ]),
  );
  expect(widest(["a", "b"], scene.edges)).toBe(2);
  const ids = Array.from({ length: 20_000 }, (_, i) => String(i));
  expect(
    widest(
      ids,
      ids.slice(1).map((id, i) => [ids[i]!, id]),
    ),
  ).toBe(1);
});
