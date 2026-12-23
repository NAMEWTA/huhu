import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import {
  buildGraphScene,
  computeNextGroups,
  computeTaskBoard,
  findCycle,
  railLayout,
  reachableDependents,
  topologicalFolderTasks,
  transitiveReduction,
  wouldCreateCycle,
  type DependencyEdge,
  type TaskGraphNode,
} from "../src/shared/index.js";

// Direct excerpt of NextTodo fixtures/board.json at 6d9f93169e39d186b02be752bd1e374c4bd7dcb7.
interface Fixture {
  name: string;
  today?: string;
  folders: { id: string; key: string }[];
  tasks: { id: string; key: string; folder?: string; done_at?: number; due?: { date: string } }[];
  deps: DependencyEdge[];
  expect: {
    next?: string[];
    status?: Record<string, string>;
    unlocks?: Record<string, string[]>;
    steps?: Record<string, [number, number] | null>;
    order?: Record<string, string[]>;
    due_by?: Record<string, string>;
  };
}
const fixtures = JSON.parse(
  readFileSync(new URL("fixtures/nexttodo-board.json", import.meta.url), "utf8"),
) as Fixture[];
const next = (
  tasks: TaskGraphNode[],
  board: ReturnType<typeof computeTaskBoard>,
  folders: ReadonlyMap<string | null, number>,
) =>
  computeNextGroups(
    tasks.map((task) => ({ ...task, ...board.byId.get(task.id)! })),
    folders,
  ).flatMap(({ tasks }) => tasks.map(({ id }) => id));

test.each(fixtures)("NextTodo 样例 $name", (data) => {
  const now = new Date(`${data.today ?? "2026-11-10"}T12:00:00+08:00`);
  const tasks = data.tasks.map((row, order): TaskGraphNode => ({
    id: row.id,
    title: row.id,
    folderId: row.folder ?? null,
    order,
    status: row.done_at === undefined ? "open" : "completed",
    completedAt: row.done_at === undefined ? null : new Date(row.done_at * 1_000).toISOString(),
    due: row.due?.date ?? null,
    prerequisiteIds: data.deps.filter(([, after]) => after === row.id).map(([before]) => before),
  }));
  // Fixture key order is independent of the order in which the tasks were loaded.
  const orderedKeys = data.tasks.map(({ key }) => key).sort();
  for (const task of tasks) task.order = orderedKeys.indexOf(data.tasks.find(({ id }) => id === task.id)!.key);
  const board = computeTaskBoard(tasks, now, "Asia/Taipei");
  const ranks = new Map<string | null, number>([
    [null, 0],
    ...data.folders.map(({ id }, i): [string, number] => [id, i + 1]),
  ]);
  const expected = data.expect;
  for (const [id, status] of Object.entries(expected.status ?? {})) {
    const actual = board.byId.get(id)!;
    const waiting = status.match(/waiting (\d+)/)?.[1];
    expect(actual.readiness).toBe(status === "done" ? "completed" : status === "ready" ? "ready" : "waiting");
    expect(actual.waitingReasons.filter((reason) => reason.startsWith("等待前置"))).toHaveLength(Number(waiting ?? 0));
  }
  for (const [id, unlocks] of Object.entries(expected.unlocks ?? {}))
    expect(board.unlocks.get(id) ?? []).toEqual(unlocks);
  for (const [id, step] of Object.entries(expected.steps ?? {})) {
    expect(board.byId.get(id)!.chainProgress).toEqual(
      step ? { depth: step[0], total: step[1], ratio: step[0] / step[1] } : null,
    );
  }
  for (const [folder, ids] of Object.entries(expected.order ?? {})) {
    expect(
      topologicalFolderTasks(
        board.index,
        tasks.filter((task) => task.folderId === (folder === "/" ? null : folder)),
      ).map(({ id }) => id),
    ).toEqual(ids);
  }
  if (expected.due_by) {
    // The upstream case has timed deadlines. Huhu keeps the date and breaks the equal day by source ID.
    expect(board.byId.get("outline")).toMatchObject({
      effectiveDue: "2026-11-20",
      effectiveDueSourceId: expected.due_by["outline"],
    });
    expect(board.byId.get("draft")?.effectiveDueSourceId).toBe(expected.due_by["draft"]);
    expect(board.byId.get("late")?.effectiveDueSourceId).toBe(expected.due_by["late"]);
    expect(board.byId.get("prep")?.effectiveDueSourceId).toBe("day");
    expect(board.byId.get("past")?.effectiveDue).toBeNull();
    expect(next(tasks, board, ranks)).toEqual(["ahead", "late", "after_finished", "outline", "prep", "past", "alone"]);
  } else {
    expect(next(tasks, board, ranks)).toEqual(expected.next);
  }
});

const node = (id: string, patch: Partial<TaskGraphNode> = {}): TaskGraphNode => ({
  id,
  title: id,
  folderId: null,
  order: 0,
  status: "open",
  due: null,
  prerequisiteIds: [],
  ...patch,
});

test("有效截止相同按分类、内部顺序及稳定 ID 决胜", () => {
  const rows = [
    node("a", { folderId: "later", order: 0 }),
    node("b", { order: 5 }),
    node("d", { order: 2 }),
    node("c", { order: 2 }),
  ];
  const ranks = new Map<string | null, number>([
    [null, 0],
    ["later", 1],
  ]);
  for (const tasks of [rows, rows.toReversed()]) {
    expect(next(tasks, computeTaskBoard(tasks, new Date("2026-11-10T00:00:00Z"), "UTC"), ranks)).toEqual([
      "c",
      "d",
      "b",
      "a",
    ]);
  }
});

test("当地午夜与 T−1/T/T+1/T+7/T+8/无截止五组，跨夹继承后再筛", () => {
  const tasks = [
    node("a", { due: "2026-11-09" }),
    node("b", { folderId: "f" }),
    node("c", { due: "2026-11-10", prerequisiteIds: ["b"], folderId: "g" }),
    node("d", { due: "2026-11-11" }),
    node("e", { due: "2026-11-17" }),
    node("f", { due: "2026-11-18" }),
    node("g"),
  ];
  const board = computeTaskBoard(tasks, new Date("2026-11-11T07:59:00Z"), "America/Los_Angeles");
  expect(board.today).toBe("2026-11-10");
  expect(next(tasks, board, new Map())).toEqual(["a", "b", "d", "e", "f", "g"]);
  const scoped = tasks
    .filter(({ folderId }) => folderId === "f")
    .map((task) => ({ ...task, ...board.byId.get(task.id)! }));
  expect(scoped).toMatchObject([
    { id: "b", effectiveDue: "2026-11-10", effectiveDueSourceId: "c", nextGroup: "today" },
  ]);
  expect(["a", "b", "d", "e", "f", "g"].map((id) => board.byId.get(id)?.nextGroup)).toEqual([
    "overdue",
    "today",
    "week",
    "week",
    "later",
    "none",
  ]);
  const midnight = computeTaskBoard(tasks, new Date("2026-11-11T08:00:00Z"), "America/Los_Angeles");
  expect(midnight.today).toBe("2026-11-11");
  expect(["b", "d", "f"].map((id) => midnight.byId.get(id)?.nextGroup)).toEqual(["overdue", "today", "week"]);
});

test("菱形可达后续去重，截止同日优先自身，轨道和图只隐藏冗余展示边", () => {
  const tasks = [
    node("a", { due: "2026-11-10", folderId: "f" }),
    node("b", { order: 1, prerequisiteIds: ["a"], due: "2026-11-10", folderId: "f" }),
    node("c", { order: 2, prerequisiteIds: ["a"], folderId: "f" }),
    node("d", { order: 3, prerequisiteIds: ["a", "b", "c"], folderId: "f" }),
    node("x", { prerequisiteIds: ["d"], folderId: "g" }),
  ];
  const board = computeTaskBoard(tasks, new Date("2026-11-10T12:00:00Z"), "UTC");
  expect(board.byId.get("a")).toMatchObject({ effectiveDueSourceId: "a", unlocksCount: 2 });
  const reachable = reachableDependents(board, "a");
  expect(reachable.map(({ id, unlocksOnCompletion }) => [id, unlocksOnCompletion])).toEqual([
    ["b", true],
    ["c", true],
    ["d", false],
    ["x", false],
  ]);
  expect(reachable.find(({ id }) => id === "d")?.reasons).toEqual(["另需前置「b」（b）", "另需前置「c」（c）"]);
  expect(transitiveReduction(board.index.edges)).not.toContainEqual(["a", "d"]);
  expect(board.index.edges).toContainEqual(["a", "d"]);
  const scene = buildGraphScene(board.index, new Set(["f"]));
  expect(scene.outside).toEqual(new Set(["x"]));
  expect(scene.edges).not.toContainEqual(["a", "d"]);
  const rail = railLayout(
    topologicalFolderTasks(board.index, tasks.slice(0, 4)).map((task) => ({
      ...task,
      readiness: board.byId.get(task.id)!.readiness,
    })),
    board.index,
    5,
  );
  expect(rail?.paths).toHaveLength(4);
  expect(
    railLayout(
      tasks.slice(0, 4).map((task) => ({ ...task, readiness: board.byId.get(task.id)!.readiness })),
      board.index,
      0,
    ),
  ).toBeNull();
});

test("环路径、悬空前置、损坏前置及其后续关闭可做准入", () => {
  const now = new Date("2026-11-10T12:00:00Z");
  const valid = computeTaskBoard(
    [node("a"), node("b", { prerequisiteIds: ["a"] }), node("c", { prerequisiteIds: ["b"] })],
    now,
    "UTC",
  );
  expect(wouldCreateCycle(valid.index, "c", "a")).toEqual(["c", "a", "b", "c"]);
  expect(wouldCreateCycle(valid.index, "b", "b")).toEqual(["b", "b"]);
  expect(findCycle(valid.index)).toBeUndefined();
  const broken = computeTaskBoard(
    [
      node("a", { prerequisiteIds: ["b"] }),
      node("b", { prerequisiteIds: ["a"] }),
      node("c", { prerequisiteIds: ["b"] }),
      node("d", { prerequisiteIds: ["missing"] }),
      node("e", { status: "completed", problem: "任务文件损坏" }),
      node("f", { prerequisiteIds: ["e"] }),
    ],
    now,
    "UTC",
  );
  expect(findCycle(broken.index)).toEqual(["a", "b", "a"]);
  expect(broken.byId.get("c")?.readiness).toBe("broken");
  expect(broken.byId.get("d")?.dependencyProblems.join()).toContain("missing");
  expect(broken.byId.get("f")?.dependencyProblems.join()).toContain("（e）");
});
