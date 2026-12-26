import { paneCount, type SplitTree, type WorkspaceLayout } from "../shared/workspace.js";

type Cell = { x: number; y: number; w: number; h: number };
type SplitPath = ("first" | "second")[];
export type Splitter = {
  path: SplitPath;
  cell: Cell;
  axis: "row" | "column";
  percent: number;
  firstIndex: number;
  firstCount: number;
  size: number;
};
const canvas = { x: 0, y: 0, w: 1, h: 1 };
const fractions = (count: number) => Array.from({ length: count }, (_, index) => index / count);
const precision = (value: number) => Number(value.toFixed(12));

function customCells(node: SplitTree, cell: Cell, splitters: Splitter[], path: SplitPath = [], firstIndex = 0): Cell[] {
  if (node.kind === "pane") return [cell];
  const fraction = node.firstPercent / 100;
  const firstCount = paneCount(node.first);
  splitters.push({
    path,
    cell,
    axis: node.axis,
    percent: node.firstPercent,
    firstIndex,
    firstCount,
    size: firstCount + paneCount(node.second),
  });
  const children = (first: Cell, second: Cell) => [
    ...customCells(node.first, first, splitters, [...path, "first"], firstIndex),
    ...customCells(node.second, second, splitters, [...path, "second"], firstIndex + firstCount),
  ];
  if (node.axis === "row") {
    const w = cell.w * fraction;
    return children({ ...cell, w }, { ...cell, x: cell.x + w, w: cell.w - w });
  }
  const h = cell.h * fraction;
  return children({ ...cell, h }, { ...cell, y: cell.y + h, h: cell.h - h });
}

function cellsFor(layout: WorkspaceLayout, count: number, splitters: Splitter[]): Cell[] {
  if (layout.kind === "custom") return customCells(layout.tree, canvas, splitters);
  if (layout.kind === "tabs") return Array.from({ length: count }, () => canvas);
  if (count > 1 && layout.kind === "main-right")
    return [{ ...canvas, w: 0.6 }, ...fractions(count - 1).map((y) => ({ x: 0.6, y, w: 0.4, h: 1 / (count - 1) }))];
  if (count > 1 && layout.kind === "main-bottom")
    return [{ ...canvas, h: 0.6 }, ...fractions(count - 1).map((x) => ({ x, y: 0.6, w: 1 / (count - 1), h: 0.4 }))];
  const columns = Math.min(count, layout.kind === "three" ? 3 : layout.kind === "two" ? 2 : 1);
  const rows = Math.ceil(count / columns);
  return Array.from({ length: count }, (_, index) => ({
    x: (index % columns) / columns,
    y: Math.floor(index / columns) / rows,
    w: 1 / columns,
    h: 1 / rows,
  }));
}

function boundaries(cells: Cell[], start: "x" | "y", size: "w" | "h"): number[] {
  return [...new Set(cells.flatMap((cell) => [precision(cell[start]), precision(cell[start] + cell[size])]))].sort(
    (a, b) => a - b,
  );
}
export function tracks(edges: number[], type: "row" | "column"): string {
  return edges
    .slice(1)
    .map((edge, index) => {
      const fraction = precision(edge - edges[index]!);
      // 两个方向都要留出可按比例分配的空间，否则分栏到达最小尺寸时只会改变保存值。
      const base = type === "row" ? "18rem" : "var(--ssh-split-min, 0px)";
      const minimum =
        edges.length > 2 ? `calc(${base} + ${fraction} * var(--ssh-split-travel, 0px))` : type === "row" ? base : "0px";
      return `minmax(${minimum}, ${fraction}fr)`;
    })
    .join(" ");
}
export function edge(edges: number[], point: number): number {
  return edges.indexOf(precision(point)) + 1;
}

export function workspaceGrid(layout: WorkspaceLayout, count: number, maximized: boolean) {
  const splitters: Splitter[] = [];
  const rects = cellsFor(maximized ? { kind: "tabs" } : layout, count, splitters);
  return { rects, splitters, x: boundaries(rects, "x", "w"), y: boundaries(rects, "y", "h") };
}
