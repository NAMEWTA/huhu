import { expect, test } from "vitest";
import type { WorkspaceLayout } from "../src/shared/workspace.js";
import { edge, workspaceGrid } from "../src/ui/workspace-grid.js";

const leaf = { kind: "pane" } as const;
const layout: WorkspaceLayout = {
  kind: "custom",
  tree: {
    kind: "split",
    axis: "row",
    firstPercent: 31,
    first: leaf,
    second: { kind: "split", axis: "column", firstPercent: 65, first: leaf, second: leaf },
  },
};

test("最大化暂时隐藏分栏，恢复原嵌套布局时保留拖动路径和终端顺序", () => {
  const before = workspaceGrid(layout, 3, false);
  expect(before.x).toEqual([0, 0.31, 1]);
  expect(before.y).toEqual([0, 0.65, 1]);
  expect(before.splitters).toMatchObject([
    { path: [], axis: "row", firstIndex: 0, firstCount: 1, size: 3 },
    { path: ["second"], axis: "column", firstIndex: 1, firstCount: 1, size: 2 },
  ]);
  const zoom = workspaceGrid(layout, 3, true);
  expect(zoom).toEqual(workspaceGrid({ kind: "tabs" }, 3, false));
  expect(zoom.splitters).toEqual([]);
  expect(zoom.rects).toEqual(Array(3).fill({ x: 0, y: 0, w: 1, h: 1 }));
  expect(workspaceGrid(layout, 3, false)).toEqual(before);
});

test("三列与主次布局共用边界，分数舍入不会留下幽灵轨道", () => {
  for (const kind of ["three", "main-right", "main-bottom"] as const) {
    const count = kind === "three" ? 9 : 8;
    const { rects, x, y } = workspaceGrid({ kind }, count, false);
    expect(rects).toHaveLength(count);
    expect([x.length, y.length]).toEqual(kind === "three" ? [4, 4] : kind === "main-right" ? [3, 8] : [8, 3]);
    for (const rect of rects) {
      expect(edge(x, rect.x)).toBeGreaterThan(0);
      expect(edge(y, rect.y)).toBeGreaterThan(0);
      expect(edge(x, rect.x + rect.w)).toBeGreaterThan(edge(x, rect.x));
      expect(edge(y, rect.y + rect.h)).toBeGreaterThan(edge(y, rect.y));
    }
  }
});
