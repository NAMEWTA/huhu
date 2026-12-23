import type { PlanSummary } from "@huhu/contracts";
import { expect, test } from "vitest";
import { nextTriggerText, reminderSchedule } from "../src/ui/plan-presentation.js";
import { filterPlanPage } from "../src/shared/plan-directory.js";
import { historyPage, type HistoryRow } from "../src/shared/occurrence-history.js";

test("下次触发使用资料库时区，跨年补年份，停止或受阻时不展示过期排期", () => {
  const scheduled = { state: "scheduled", nextAt: "2098-12-31T16:30:00.000Z" } as const;
  expect(nextTriggerText(scheduled, "Asia/Taipei")).toBe("2099年1月1日 00:30");
  expect(nextTriggerText(scheduled, null)).toBe("时间暂不可用");
  expect(nextTriggerText({ ...scheduled, nextAt: null }, "UTC")).toBe("暂无下次触发");
  expect(nextTriggerText({ ...scheduled, state: "paused" }, "UTC")).toContain("已暂停");
  expect(nextTriggerText({ ...scheduled, state: "finished" }, "UTC")).toContain("已结束");
  expect(nextTriggerText({ ...scheduled, state: "blocked" }, "UTC")).toContain("受阻");
  expect(nextTriggerText({ ...scheduled, state: "retired" }, "UTC")).toContain("已移除");
});

test("中心新建提醒保留一次性时刻，日历提醒按资料库当地日期和分钟生成", () => {
  const at = "2098-12-31T16:30:00.000Z";
  const daily = { kind: "calendar", startOn: "2099-01-01", time: "00:30", frequency: "daily" };
  expect(reminderSchedule(at, "once", "Asia/Taipei")).toEqual({ kind: "once", at });
  expect(reminderSchedule(at, "daily", "Asia/Taipei")).toEqual(daily);
  expect(reminderSchedule(at, "weekly", "Asia/Taipei")).toEqual({ ...daily, frequency: "weekly", weekdays: [4] });
  expect(reminderSchedule(at, "weekly", "America/New_York")).toEqual({
    kind: "calendar",
    startOn: "2098-12-31",
    time: "11:30",
    frequency: "weekly",
    weekdays: [3],
  });
});

function plan(planId: string, fields: Partial<PlanSummary> = {}): PlanSummary {
  const object = { kind: "task", id: `task-${planId}` };
  return {
    planId,
    title: "例行提醒",
    revision: "revision",
    source: { plugin: "tasks", object },
    owner: { scope: "vault", vaultId: "vault" },
    trigger: { kind: "once", scheduledFor: "2026-11-25T10:00:00Z" },
    action: { capability: "notifications.create", object, summary: "提醒 Team Alpha" },
    intent: "enabled",
    availability: { state: "ready" },
    nextAt: "2026-11-25T10:00:00Z",
    lastOccurrence: null,
    createdAt: "2026-11-24T10:00:00Z",
    updatedAt: "2026-11-24T10:00:00Z",
    actions: [],
    ...fields,
  };
}

test("combines text, source, action and occurrence filters without hiding blocked enabled plans", () => {
  const failed = { occurrenceId: "failed-occurrence", state: "failed", at: "2026-11-25T10:00:00Z" } as const;
  const ready = plan("ready");
  const blocked = plan("blocked", {
    availability: { state: "blocked", reason: "target-unavailable" },
    lastOccurrence: failed,
  });
  const deleted = plan("deleted", { intent: "deleted", lastOccurrence: failed });
  const filter = { plugin: "tasks", action: "notifications.create", query: "alpha", limit: 10 };
  expect(filterPlanPage([ready, blocked, deleted], { ...filter, state: "attention" }).plans).toEqual([blocked]);
  expect(filterPlanPage([ready, blocked, deleted], { ...filter, state: "enabled" }).plans).toEqual([blocked, ready]);
  expect(filterPlanPage([ready, blocked], { ...filter, state: "unrun" }).plans).toEqual([ready]);
  expect(filterPlanPage([ready, blocked], { ...filter, plugin: "mail" }).plans).toEqual([]);
});

test("continues the selected order after the preceding page's last plan disappears", () => {
  const first = plan("z", { title: "Alpha" });
  const second = plan("a", { title: "Beta" });
  const third = plan("b", { title: "Beta" });
  const input = { order: "title", limit: 2 } as const;
  const page = filterPlanPage([third, second, first], input);
  expect(page.plans).toEqual([first, second]);
  expect(filterPlanPage([first, third], { ...input, cursor: page.nextCursor! })).toEqual({
    plans: [third],
    nextCursor: null,
  });
});

test("AW5 occurrence pages preserve a stable boundary and distinguish filterable unknown effects", () => {
  const at = "2026-11-25T10:00:00.000Z";
  const seed = { planId: "plan", at, trigger: "manual", title: "原计划", source: "tasks", state: "unknown" } as const;
  const rows: HistoryRow[] = [
    { ...seed, id: "c" },
    { ...seed, id: "b", state: "failed" },
    { ...seed, id: "a" },
    { ...seed, id: "z", source: "mail" },
    { ...seed, id: "y", state: "completed" },
  ];
  const filter = { limit: 2, source: "tasks", state: "attention", from: at } as const;
  const first = historyPage(rows, filter);
  expect(first.rows.map(({ id }) => id)).toEqual(["c", "b"]);
  expect(
    historyPage(
      rows.filter(({ id }) => id !== "b"),
      { ...filter, cursor: first.next! },
    ).rows.map(({ id }) => id),
  ).toEqual(["a"]);
  expect(historyPage(rows, { ...filter, until: at }).rows).toEqual([]);
});
