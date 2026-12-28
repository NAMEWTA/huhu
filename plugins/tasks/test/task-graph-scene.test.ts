import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { TaskFolder } from "@huhu/contracts";
import postcss from "postcss";
import ts from "typescript";
import { expect, test } from "vitest";
import { TaskFolderSnapshot } from "../src/engine/folders.js";
import { indexDependencies } from "../src/shared/dependency-index.js";
import { taskFolderScope } from "../src/shared/folders.js";
import { buildGraphScene } from "../src/shared/task-graph.js";
import { lineage, nodeSize, widest } from "../src/ui/graph-scene.js";
import { batchTaskSelection, folderTasksInScope } from "../src/ui/task-lists.js";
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
const workScope = new Set(["work"]);

const folder = (id: string, parentId: string | null, colorSlot: number, name = id): TaskFolder => ({
  id,
  parentId,
  name,
  order: 0,
  colorSlot,
  icon: null,
  createdAt: "2026-12-01T00:00:00Z",
  updatedAt: "2026-12-01T00:00:00Z",
  version: "v1",
});
const sampleTree = new TaskFolderSnapshot(
  "tree-v1",
  [
    folder("A", null, 0),
    folder("a1", "A", 1),
    folder("deep", "a1", 2),
    folder("a2", "A", 3),
    folder("a3", "A", 4),
    folder("B", null, 5),
    folder("b1", "B", 6, "a1"),
    folder("C", null, 7),
  ],
  8,
);
const t2 = makeTask("T2", { folderId: "a1", tags: ["待审"], order: 10 });
const sample = [
  makeTask("T1", { folderId: "A", prerequisiteIds: ["T2"] }),
  t2,
  makeTask("T3", { folderId: "deep", status: "completed", completedAt: "2026-12-03T00:00:00Z" }),
  makeTask("T4", { folderId: "a2", prerequisiteIds: ["T3", "T5"], readiness: "waiting" }),
  makeTask("T5", { folderId: "b1", prerequisiteIds: ["T6"] }),
  makeTask("T6"),
];

test.each([
  {
    selectedId: "A",
    openIds: ["T1", "T2", "T4"],
    doneIds: ["T3"],
    directOpenCount: 1,
    outsideIds: ["T5"],
    fullOutsideIds: ["T5"],
  },
  {
    selectedId: "a1",
    openIds: ["T2"],
    doneIds: ["T3"],
    directOpenCount: 1,
    outsideIds: ["T1"],
    fullOutsideIds: ["T1", "T4"],
  },
  { selectedId: "deep", openIds: [], doneIds: ["T3"], directOpenCount: 0, outsideIds: [], fullOutsideIds: ["T4"] },
  { selectedId: "a3", openIds: [], doneIds: [], directOpenCount: 0, outsideIds: [], fullOutsideIds: [] },
  { selectedId: "C", openIds: [], doneIds: [], directOpenCount: 0, outsideIds: [], fullOutsideIds: [] },
  {
    selectedId: null,
    openIds: ["T1", "T2", "T4", "T5", "T6"],
    doneIds: ["T3"],
    directOpenCount: 1,
    outsideIds: [],
    fullOutsideIds: [],
  },
])(
  "$selectedId 的列表、关系图内部节点和未完成数一致",
  ({ selectedId, openIds, doneIds, directOpenCount, outsideIds, fullOutsideIds }) => {
    const sampleIndex = indexDependencies([...sample, { ...t2 }]);
    const uniqueTasks = [...sampleIndex.byId.values()];
    const snapshot = sampleTree.list(
      uniqueTasks.filter(({ status }) => status === "open").map(({ folderId }) => folderId),
    );
    const { folderIds } = taskFolderScope(snapshot.folders, selectedId, uniqueTasks);
    const rows = folderTasksInScope(sampleIndex, folderIds);
    const nodeCount = selectedId === null ? snapshot.root : snapshot.folders.find(({ id }) => id === selectedId);
    const openGraph = buildGraphScene(sampleIndex, folderIds, false);
    const fullGraph = buildGraphScene(sampleIndex, folderIds, true);

    expect(rows.open.map(({ id }) => id).sort()).toEqual(openIds);
    expect(rows.done.map(({ id }) => id)).toEqual(doneIds);
    expect(nodeCount).toMatchObject({ openCount: rows.open.length, directOpenCount });
    expect(openGraph.tasks.filter(({ id }) => !openGraph.outside.has(id))).toEqual(rows.open);
    expect(fullGraph.tasks.filter(({ id }) => !fullGraph.outside.has(id))).toEqual([...rows.open, ...rows.done]);
    expect([...openGraph.outside]).toEqual(outsideIds);
    expect([...fullGraph.outside]).toEqual(fullOutsideIds);
  },
);

test("跨分类前置排在后续之前，图只补直接外部邻居", () => {
  const sampleIndex = indexDependencies(sample);
  const { folderIds } = taskFolderScope(sampleTree.list([]).folders, "A", sample);
  const scene = buildGraphScene(sampleIndex, folderIds, false);
  expect(scene.tasks.map(({ id }) => id)).toEqual(["T4", "T2", "T1", "T5"]);
  expect([...scene.outside]).toEqual(["T5"]);
  expect(scene.edges).toEqual([
    ["T2", "T1"],
    ["T5", "T4"],
  ]);
  expect(buildGraphScene(sampleIndex, folderIds, true).edges).toContainEqual(["T3", "T4"]);
});

test("两个外部节点各自与范围内任务直连时，不绘制外部节点之间的边", () => {
  const scene = buildGraphScene(
    indexDependencies([...sample, makeTask("another-neighbor", { folderId: "C", prerequisiteIds: ["T2", "T5"] })]),
    new Set(["A", "a1", "a2", "a3", "deep"]),
    true,
  );
  expect([...scene.outside].sort()).toEqual(["T5", "another-neighbor"]);
  expect(scene.edges).toContainEqual(["T2", "another-neighbor"]);
  expect(scene.edges).not.toContainEqual(["T5", "another-neighbor"]);
});

test("批选只保留范围内、已渲染且当前可操作的勾选项", () => {
  const sampleIndex = indexDependencies(sample);
  const folders = sampleTree.list([]).folders;
  const scope = taskFolderScope(folders, "A", sample).folderIds;
  const scene = buildGraphScene(sampleIndex, scope, false);
  const checked = new Set(["T2", "T3", "T4", "T5"]);
  const canPick = ({ id }: { id: string }) => id !== "T4";
  const parent = batchTaskSelection([...scene.tasks, t2], scope, checked, canPick);
  expect(parent.visible.map(({ id }) => id)).toEqual(["T2", "T1"]);
  expect(parent.picked).toEqual([t2]);

  const parentPicks = new Set(parent.picked.map(({ id }) => id));
  const childScope = taskFolderScope(folders, "a1", sample).folderIds;
  const child = folderTasksInScope(sampleIndex, childScope);
  expect(batchTaskSelection([...child.open, ...child.done], childScope, parentPicks, canPick).picked).toEqual([t2]);

  const otherScope = taskFolderScope(folders, "B", sample).folderIds;
  const other = batchTaskSelection(scene.tasks, otherScope, parentPicks, canPick);
  expect(other.visible.map(({ id }) => id)).toEqual(["T5"]);
  expect(other.picked).toEqual([]);
});

test("根纳入分类不可用的任务且只计一次，直属根和其他分类的计数各自独立", () => {
  const missing = makeTask("missing-open", { folderId: "removed" });
  const missingDone = makeTask("missing-done", {
    folderId: "removed",
    status: "completed",
    completedAt: "2026-12-04T00:00:00Z",
  });
  const sampleIndex = indexDependencies([...sample, missing, missingDone, missing]);
  const uniqueTasks = [...sampleIndex.byId.values()];
  const snapshot = sampleTree.list(
    uniqueTasks.filter(({ status }) => status === "open").map(({ folderId }) => folderId),
  );
  const root = taskFolderScope(snapshot.folders, null, uniqueTasks);
  const rows = folderTasksInScope(sampleIndex, root.folderIds);
  const graph = buildGraphScene(sampleIndex, root.folderIds, true);
  const removed = taskFolderScope(snapshot.folders, "removed", uniqueTasks);

  expect(root.folderIds).toContain(null);
  expect(root.unavailableFolderIds).toEqual(new Set(["removed"]));
  expect(snapshot.root).toEqual({ id: null, openCount: 6, directOpenCount: 1 });
  expect(snapshot.folders.find(({ id }) => id === "A")).toMatchObject({ openCount: 3, directOpenCount: 1 });
  expect(rows.open).toHaveLength(snapshot.root.openCount);
  expect(rows.open.filter(({ id }) => id === missing.id)).toEqual([missing]);
  expect(rows.done.find(({ id }) => id === missingDone.id)).toBe(missingDone);
  expect(graph.tasks).toEqual([...rows.open, ...rows.done]);
  expect(graph.outside.size).toBe(0);
  expect(folderTasksInScope(sampleIndex, removed.folderIds)).toEqual({ open: [], done: [] });
  expect(buildGraphScene(sampleIndex, removed.folderIds, true).tasks).toEqual([]);
});

test("关系图场景：文件夹节点加紧邻的跨夹节点，隐去传递冗余边，默认不含已完成", () => {
  const scene = buildGraphScene(index, workScope, false);
  expect(scene.tasks.map(({ id }) => id).sort()).toEqual(["a", "b", "c", "z"]);
  expect([...scene.outside]).toEqual(["z"]);
  expect(scene.edges.map(([x, y]) => `${x}>${y}`).sort()).toEqual(["a>b", "b>c", "z>a"]);
  // 显式边没有丢：c 的前置仍有 a 和 b，详情面板逐一可见。
  expect(index.before.get("c")).toEqual(["a", "b"]);
});

test("显隐已完成项", () => {
  expect(buildGraphScene(index, workScope, true).tasks.map(({ id }) => id)).toContain("d");
  expect(buildGraphScene(index, workScope, false).tasks.map(({ id }) => id)).not.toContain("d");
});

test("选中节点的血缘：前置链与后续链，其余可淡化", () => {
  const edges = buildGraphScene(index, workScope, false).edges;
  const chain = lineage(edges, "b");
  expect([...chain.up].sort()).toEqual(["a", "z"]);
  expect([...chain.down]).toEqual(["c"]);
});

test("U05 星形图双向高亮保持 4000 条边的输入顺序，切换节点不残留旧集合", () => {
  const leaves = Array.from({ length: 4000 }, (_, i) => `leaf-${i}`);
  const edges = leaves.map((id): [string, string] => ["hub", id]);
  const root = lineage(edges, "hub");
  expect([...root.down]).toEqual(leaves);
  expect([...root.up]).toEqual([]);
  expect([...lineage(edges, "leaf-3999").up]).toEqual(["hub"]);
  expect([
    ...lineage(
      edges.map(([a, b]): [string, string] => [b, a]),
      "hub",
    ).up,
  ]).toEqual(leaves);
  expect(lineage(edges, "isolated")).toEqual({ up: new Set(), down: new Set() });
});

test("U05 菱形和环按可见边顺序遍历，重复边不重复高亮", () => {
  const chain = lineage(
    [
      ["a", "b"],
      ["a", "c"],
      ["b", "d"],
      ["c", "d"],
      ["c", "d"],
      ["d", "a"],
      ["x", "y"],
    ],
    "a",
  );
  expect([...chain.down]).toEqual(["b", "c", "d", "a"]);
  expect([...chain.up]).toEqual(["d", "b", "c", "a"]);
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

function staticGraphImports(name: string, text: string): string[] {
  const imports: string[] = [];
  if (name.endsWith(".css")) {
    postcss.parse(text, { from: name }).walkAtRules("import", (rule) => {
      const value = /^(?:url\(\s*)?["']?([^"'\s)]+)/.exec(rule.params)?.[1];
      if (value) imports.push(value);
    });
  } else {
    const file = ts.createSourceFile(name, text, ts.ScriptTarget.Latest);
    for (const item of file.statements) {
      if (!ts.isImportDeclaration(item) && !ts.isExportDeclaration(item)) continue;
      if (ts.isImportDeclaration(item) ? item.importClause?.isTypeOnly : item.isTypeOnly) continue;
      if (item.moduleSpecifier && ts.isStringLiteral(item.moduleSpecifier)) imports.push(item.moduleSpecifier.text);
    }
  }
  return imports.filter((source) => {
    if (/^(?:@xyflow\/|elkjs(?:\/|$))/.test(source)) return true;
    if (!name.endsWith(".css") && !source.startsWith(".")) return false;
    const target = join(dirname(name), source.replace(/[?#].*$/, ""));
    return /^(?:(?:graph-layout|TaskGraphView)(?:\.[jt]sx?)?|task-graph\.css)$/.test(target);
  });
}

test("首屏允许整条类型导入和动态 import，拦截运行时导入、再导出与样式依赖", () => {
  expect(
    staticGraphImports(
      "ui.tsx",
      [
        'import type { Node } from "@xyflow/react";',
        'export type { Layout } from "./graph-layout.js";',
        'const view = lazy(() => import("./TaskGraphView.js"));',
        'import {\n ReactFlow,\n type Edge,\n} from "@xyflow/react";',
        'export {\n layout\n} from "./graph-layout.js";',
        'import "elkjs/lib/elk-api.js";',
        'export * from "./TaskGraphView.js";',
      ].join("\n"),
    ),
  ).toEqual(["@xyflow/react", "./graph-layout.js", "elkjs/lib/elk-api.js", "./TaskGraphView.js"]);
  expect(staticGraphImports("ui.css", '@import url("./task-graph.css") layer(modules);')).toEqual(["./task-graph.css"]);
  expect(staticGraphImports("ui.css", '@import "task-graph.css";')).toEqual(["task-graph.css"]);
  expect(staticGraphImports("nested/ui.css", '@import "../task-graph.css";')).toEqual(["../task-graph.css"]);
});

test("React Flow 与 ELK 只被懒加载的关系图文件引用，首屏代码不静态导入", () => {
  const dir = join(import.meta.dirname, "../src/ui");
  const lazyOnly = new Set(["TaskGraphView.tsx", "graph-layout.ts", "task-graph.css"]);
  const offenders: string[] = [];
  for (const name of readdirSync(dir, { recursive: true, encoding: "utf8" })) {
    if (lazyOnly.has(name) || !/\.(tsx?|css)$/.test(name)) continue;
    const text = readFileSync(join(dir, name), "utf8");
    for (const source of staticGraphImports(name, text)) offenders.push(name + ": " + source);
  }
  expect(offenders).toEqual([]);
  const views = readFileSync(join(dir, "TaskFolderViews.tsx"), "utf8");
  expect(views).toMatch(/lazy\(/);
  expect(views).toMatch(/import\("\.\/TaskGraphView\.js"\)/);
});

test("含环文件仍展示任务和显式边，超长链也无需递归", () => {
  const cyclic = indexDependencies([
    makeTask("a", { prerequisiteIds: ["b"] }),
    makeTask("b", { prerequisiteIds: ["a"] }),
  ]);
  const scene = buildGraphScene(cyclic, new Set([null]), false);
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
