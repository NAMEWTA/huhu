import { expect, test } from "vitest";
import { classifyTaskCompletions } from "../src/ui/task-row-completion-plan.js";

type Row = { id: string; status: "open" | "completed" };
const entry = (settled: boolean, view = "next") => ({ settled, view });

test("完成动画按原 Map 次序输出：已移页全部过期，已结算看首项，等待结算看任一完成项", () => {
  const rows: Row[] = [
    { id: "first-open", status: "open" },
    { id: "first-open", status: "completed" },
    { id: "first-done", status: "completed" },
    { id: "first-done", status: "open" },
    { id: "pending-any", status: "open" },
    { id: "pending-any", status: "completed" },
    { id: "pending-open", status: "open" },
  ];
  const transitions = new Map([
    ["first-done", entry(true)],
    ["pending-any", entry(false)],
    ["off-page", entry(false, "search")],
    ["first-open", entry(true)],
    ["missing", entry(true)],
    ["pending-open", entry(false)],
    ["pending-missing", entry(false)],
  ]);
  const { obsolete, active } = classifyTaskCompletions(transitions, "next", rows);
  expect(obsolete.map(([id]) => id)).toEqual(["first-done", "off-page", "missing"]);
  expect(active.map(([id]) => id)).toEqual(["pending-any"]);
  for (const [id, original] of [...obsolete, ...active]) expect(original).toBe(transitions.get(id));
  expect(transitions.size).toBe(7);
});

test("单一过渡仍使用首个已保存状态或任一已完成状态，不读其他页面", () => {
  const rows: Row[] = [
    { id: "x", status: "open" },
    { id: "x", status: "completed" },
  ];
  for (const settled of [true, false]) {
    const ref = entry(settled);
    const result = classifyTaskCompletions(new Map([["x", ref]]), "next", rows);
    expect(result.obsolete).toEqual([]);
    expect(result.active).toEqual(settled ? [] : [["x", ref]]);
  }
  let reads = 0;
  const unread: Row = {
    get id() {
      reads++;
      return "x";
    },
    status: "completed",
  };
  const oldView = new Map([
    ["x", entry(false, "folder")],
    ["y", entry(true, "search")],
  ]);
  expect(classifyTaskCompletions(oldView, "next", [unread]).obsolete.map(([id]) => id)).toEqual(["x", "y"]);
  expect(reads).toBe(0);
});

test("5000项与尾部128项同时收缩只访问一遍权威行，等待器输出仍按原交错次序", () => {
  let reads = 0;
  const rows: Row[] = Array.from({ length: 5000 }, (_, i) => ({
    get id() {
      reads++;
      return "task-" + i;
    },
    status: "completed",
  }));
  const ids = Array.from({ length: 128 }, (_, i) => "task-" + (4999 - i));
  const transitions = new Map(ids.map((id, i) => [id, entry(i % 2 === 0)]));
  const { obsolete, active } = classifyTaskCompletions(transitions, "next", rows);
  expect(removedIds(obsolete)).toEqual(ids.filter((_, i) => i % 2 === 0));
  expect(removedIds(active)).toEqual(ids.filter((_, i) => i % 2 !== 0));
  expect(reads).toBeLessThanOrEqual(rows.length);
});

function removedIds(entries: [string, unknown][]) {
  return entries.map(([id]) => id);
}

test("匹配到所有待结算的早期行后不读后续主数据", () => {
  let reads = 0;
  const rows: Row[] = Array.from({ length: 1000 }, (_, i) => ({
    get id() {
      reads++;
      return "task-" + i;
    },
    status: "completed",
  }));
  const transitions = new Map([
    ["task-1", entry(false)],
    ["task-0", entry(true)],
  ]);
  const { active, obsolete } = classifyTaskCompletions(transitions, "next", rows);
  expect(removedIds(active)).toEqual(["task-1"]);
  expect(removedIds(obsolete)).toEqual(["task-0"]);
  expect(reads).toBe(2);
});
