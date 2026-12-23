import type { TaskFolderTree } from "@huhu/contracts";
import { expect, test } from "vitest";
import { indexDependencies } from "../src/shared/dependency-index.js";
import { taskFolderScope } from "../src/shared/folders.js";
import {
  completedDays,
  folderTasksInScope,
  folderTree,
  isFiltered,
  nextCount,
  nextSections,
  NO_FILTER,
} from "../src/ui/task-lists.js";
import { makeTask } from "./ui-task-fixture.js";

const folder = (id: string, parentId: string | null, order: number): TaskFolderTree["folders"][number] => ({
  version: "v1",
  createdAt: "",
  updatedAt: "",
  colorSlot: order,
  icon: null,
  id,
  parentId,
  name: id,
  order,
  openCount: 0,
  directOpenCount: 0,
  path: [id],
});
const folders = [folder("work", null, 0), folder("home", null, 1), folder("work-a", "work", 0)];
const today = "2026-12-02";

test("接下来只列可做的未完成项，按已逾期、今天、7 天内、以后、无截止时间分五组且不出现空组", () => {
  const tasks = [
    makeTask("none"),
    makeTask("later", { effectiveDue: "2027-02-01" }),
    makeTask("week", { effectiveDue: "2026-12-08" }),
    makeTask("today", { effectiveDue: today }),
    makeTask("over", { effectiveDue: "2026-11-30" }),
    makeTask("waiting", { readiness: "waiting", effectiveDue: today }),
    makeTask("done", { status: "completed", completedAt: "2026-12-01T01:00:00Z", effectiveDue: today }),
  ];
  const sections = nextSections(tasks, today, NO_FILTER, folders);
  expect(sections.map((section) => [section.group, section.tasks.map(({ id }) => id)])).toEqual([
    ["overdue", ["over"]],
    ["today", ["today"]],
    ["week", ["week"]],
    ["later", ["later"]],
    ["none", ["none"]],
  ]);
  expect(nextCount(sections)).toBe(5);
  expect(
    nextSections([makeTask("only", { effectiveDue: today })], today, NO_FILTER, folders).map(({ group }) => group),
  ).toEqual(["today"]);
});

test("按工作台今天重新分组，不沿用服务端上一次推导的 nextGroup", () => {
  const stale = makeTask("stale", { effectiveDue: "2026-12-01", nextGroup: "today" });
  expect(nextSections([stale], today, NO_FILTER, folders)[0]?.group).toBe("overdue");
});

test("筛选按分类（含子树）、类型、标签组合，没有命中时得到空列表", () => {
  const tasks = [
    makeTask("a", { folderId: "work" }),
    makeTask("b", { folderId: "work-a", tags: ["发布"] }),
    makeTask("c", { folderId: "home", type: "agent" }),
  ];
  const ids = (filter: Parameters<typeof nextSections>[2]) =>
    nextSections(tasks, today, filter, folders).flatMap((section) => section.tasks.map(({ id }) => id));
  expect(ids({ ...NO_FILTER, folders: ["work"] }).sort()).toEqual(["a", "b"]);
  expect(ids({ ...NO_FILTER, type: "agent" })).toEqual(["c"]);
  expect(ids({ folders: ["work"], type: "", tags: ["发布"] })).toEqual(["b"]);
  expect(ids({ folders: ["home"], type: "human", tags: [] })).toEqual([]);
  expect(isFiltered(NO_FILTER)).toBe(false);
  expect(isFiltered({ ...NO_FILTER, tags: ["x"] })).toBe(true);
});

test("已完成按工作台时区的完成日分组，日期与组内都是新到旧", () => {
  const tasks = [
    makeTask("early", { status: "completed", completedAt: "2026-12-01T01:00:00Z" }),
    makeTask("late", { status: "completed", completedAt: "2026-12-01T10:00:00Z" }),
    // UTC 16:30 在台北已经是 12-02。
    makeTask("next-day", { status: "completed", completedAt: "2026-12-01T16:30:00Z" }),
    makeTask("open"),
  ];
  const taipei = completedDays(tasks, "Asia/Taipei");
  expect(taipei.map(({ day, tasks: rows }) => [day, rows.map(({ id }) => id)])).toEqual([
    ["2026-12-02", ["next-day"]],
    ["2026-12-01", ["late", "early"]],
  ]);
  expect(completedDays(tasks, "UTC").map(({ day }) => day)).toEqual(["2026-12-01"]);
});

test("文件夹树父优先、同级按顺序键排列", () => {
  const tree = folderTree([folder("b", null, 1), folder("a", null, 0), folder("a2", "a", 1), folder("a1", "a", 0)]);
  expect(tree.map(({ folder: { id } }) => id)).toEqual(["a", "b"]);
  expect(tree[0]?.children.map(({ folder: { id } }) => id)).toEqual(["a1", "a2"]);
});

test("分类列表保留已完成倒序和同时间 ID 顺序，空分类没有任务", () => {
  const tasks = [
    makeTask("older", { folderId: "work", status: "completed", completedAt: "2026-12-01T00:00:00Z" }),
    makeTask("tie-z", { folderId: "work", status: "completed", completedAt: "2026-12-02T00:00:00Z" }),
    makeTask("tie-a", { folderId: "work-a", status: "completed", completedAt: "2026-12-02T00:00:00Z" }),
  ];
  const index = indexDependencies(tasks);
  const work = taskFolderScope(folders, "work", tasks);
  const home = taskFolderScope(folders, "home", tasks);
  expect(folderTasksInScope(index, work.folderIds).done.map(({ id }) => id)).toEqual(["tie-a", "tie-z", "older"]);
  expect(folderTasksInScope(index, home.folderIds)).toEqual({ open: [], done: [] });
});

test("父优先的深层分类可直接聚合到祖先，保留任务的直属分类", () => {
  const folderIds = Array.from({ length: 20_000 }, (_, i) => `level-${i}`);
  const deepTree = folderIds.map((id, i) => folder(id, folderIds[i - 1] ?? null, 0));
  const task = makeTask("deep", { folderId: folderIds.at(-1)! });
  const scope = taskFolderScope(deepTree, folderIds[0]!, [task]);
  expect(scope.folderIds.size).toBe(folderIds.length);
  const rows = folderTasksInScope(indexDependencies([task]), scope.folderIds);
  expect(rows.open).toHaveLength(1);
  expect(rows.open[0]).toBe(task);
});
