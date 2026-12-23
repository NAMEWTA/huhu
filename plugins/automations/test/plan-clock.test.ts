import { PlanPreviewSchema, PlanScheduleSchema, type PlanSchedule } from "@huhu/contracts";
import { expect, test, vi } from "vitest";
import { nextPlanSlot, planSlotsAfter, previewPlanSchedule, validatePlanCron } from "../src/engine/clock.js";
import { nextRuns } from "../src/shared/cron.js";

const previewContext = {
  target: { kind: "task", id: "task-1" },
  safeSummary: "任务存在且提醒仍有效时执行",
  missed: { kind: "skip" as const },
  policy: { editableFields: [], fixedFields: [], fieldValues: {}, allowedOperations: [] },
};

function preview(trigger: PlanSchedule, timeZone: string, after: string) {
  const schedule = PlanScheduleSchema.parse(trigger);
  const result = PlanPreviewSchema.parse(
    previewPlanSchedule(schedule, new Date(after), { ...previewContext, timeZone }),
  );
  expect(result).toMatchObject({ ...previewContext, timeZone });
  // Materializing one slot at a time gives the same instants as the single preview.
  let cursor = after;
  for (const at of result.next) {
    const slot = nextPlanSlot(schedule, timeZone, cursor);
    expect(slot?.scheduledFor).toBe(at);
    cursor = at;
  }
  if (result.next.length < 3) expect(nextPlanSlot(schedule, timeZone, cursor)).toBeNull();
  return result.next;
}

test("一次性排期只出现一次，以 UTC 固定且游标排除等号", () => {
  const at = "2026-12-05T04:00:00.000Z";
  const trigger = { kind: "once", at } as const;
  expect(preview(trigger, "Asia/Taipei", "2026-12-05T03:59:59.999Z")).toEqual([at]);
  expect(preview(trigger, "America/New_York", "2026-12-05T03:59:59.999Z")).toEqual([at]);
  expect(preview(trigger, "Asia/Taipei", at)).toEqual([]);
  expect(preview(trigger, "Asia/Taipei", "2026-12-05T05:00:00Z")).toEqual([]);
});

test("一次性排期保留契约允许的亚毫秒精度", () => {
  const at = "2026-12-05T04:00:00.0001Z";
  const trigger = PlanScheduleSchema.parse({ kind: "once", at });
  expect(nextPlanSlot(trigger, "UTC", new Date("2026-12-05T04:00:00.000Z"))).toEqual({ scheduledFor: at, slotKey: at });
  expect(nextPlanSlot(trigger, "UTC", at)).toBeNull();
  expect(nextPlanSlot(trigger, "UTC", "2026-12-05T04:00:00.00010Z")).toBeNull();
  expect(nextPlanSlot(trigger, "UTC", new Date("2026-12-05T04:00:00.001Z"))).toBeNull();
});

test.each([
  ["seconds", "1970-01-01T00:00:07.000Z"],
  ["minutes", "1970-01-01T00:07:00.000Z"],
  ["hours", "1970-01-01T07:00:00.000Z"],
] as const)("间隔 %s 对齐 UTC 纪元，执行耗时与工作台时区不改变相位", (unit, next) => {
  const trigger = { kind: "interval", unit, every: 7 } as const;
  const atEpoch = preview(trigger, "Asia/Taipei", "1970-01-01T00:00:00Z");
  expect(atEpoch[0]).toBe(next);
  expect(preview(trigger, "America/New_York", "1970-01-01T00:00:01.000Z")).toEqual(atEpoch);
  expect(nextPlanSlot(trigger, "UTC", new Date(-1))).toEqual({
    scheduledFor: "1970-01-01T00:00:00.000Z",
    slotKey: "1970-01-01T00:00:00.000Z",
  });
});

test("每周排期从指定本地日期起算，工作台改区只重算未来时刻", () => {
  const trigger: PlanSchedule = {
    kind: "calendar",
    frequency: "weekly",
    startOn: "2026-12-01",
    weekdays: [5, 1],
    time: "08:00",
  };
  const after = "2026-11-30T23:00:00.000Z";
  const taipei = nextPlanSlot(trigger, "Asia/Taipei", new Date(after));
  const ny = nextPlanSlot(trigger, "America/New_York", new Date(after));
  expect(taipei).toEqual({ scheduledFor: "2026-12-04T00:00:00.000Z", slotKey: "2026-12-04T08:00:00.000[Asia/Taipei]" });
  expect(ny).toEqual({
    scheduledFor: "2026-12-04T13:00:00.000Z",
    slotKey: "2026-12-04T08:00:00.000[America/New_York]",
  });
  expect(preview(trigger, "Asia/Taipei", after)).toEqual([
    "2026-12-04T00:00:00.000Z",
    "2026-12-07T00:00:00.000Z",
    "2026-12-11T00:00:00.000Z",
  ]);
});

test("日历月末始终沿用原锚点，cron 指定 31 日则跳过短月", () => {
  const trigger: PlanSchedule = {
    kind: "calendar",
    frequency: "monthly",
    startOn: "2027-01-31",
    dayOfMonth: 31,
    time: "09:00",
  };
  const after = "2027-01-01T00:00:00Z";
  expect(preview(trigger, "Asia/Taipei", after)).toEqual([
    "2027-01-31T01:00:00.000Z",
    "2027-02-28T01:00:00.000Z",
    "2027-03-31T01:00:00.000Z",
  ]);
  expect(preview({ ...trigger, startOn: "2028-01-01" }, "UTC", "2028-01-01T00:00:00Z")).toEqual([
    "2028-01-31T09:00:00.000Z",
    "2028-02-29T09:00:00.000Z",
    "2028-03-31T09:00:00.000Z",
  ]);
  expect(preview({ kind: "cron", expression: "0 9 31 * *" }, "Asia/Taipei", after)).toEqual([
    "2027-01-31T01:00:00.000Z",
    "2027-03-31T01:00:00.000Z",
    "2027-05-31T01:00:00.000Z",
  ]);
});

test("春季缺口跳过，日历和 Cron 与下一有效墙上时刻一致", () => {
  const zone = "America/New_York";
  const after = "2026-03-08T00:00:00Z";
  const calendar: PlanSchedule = { kind: "calendar", frequency: "daily", startOn: "2026-03-01", time: "02:30" };
  const cron: PlanSchedule = { kind: "cron", expression: "30 2 * * *" };
  const legacy = nextRuns(cron.expression, zone, 3, new Date(after));
  expect(legacy).toEqual(["2026-03-08T07:00:00.000Z", "2026-03-09T06:30:00.000Z", "2026-03-10T06:30:00.000Z"]);
  const expected = [...legacy.slice(1), "2026-03-11T06:30:00.000Z"];
  expect(preview(calendar, zone, after)).toEqual(expected);
  expect(preview(cron, zone, after)).toEqual(expected);
});

test("秋季重叠只取较早时刻，查询经过第二次本地时刻时也不重复", () => {
  const zone = "America/New_York";
  const after = "2026-11-01T05:00:00Z";
  const repeated = "2026-11-01T05:30:00.000Z";
  const calendar: PlanSchedule = { kind: "calendar", frequency: "daily", startOn: "2026-11-01", time: "01:30" };
  const fixed: PlanSchedule = { kind: "cron", expression: "30 1 * * *" };
  const hourly: PlanSchedule = { kind: "cron", expression: "30 * * * *" };
  expect(preview(calendar, zone, after)).toEqual(nextRuns(fixed.expression, zone, 3, new Date(after)));
  expect(preview(fixed, zone, after)[0]).toBe(repeated);
  expect(nextRuns(hourly.expression, zone, 2, new Date(after))).toEqual([repeated, "2026-11-01T06:30:00.000Z"]);
  expect(preview(hourly, zone, after)).toEqual([repeated, "2026-11-01T07:30:00.000Z", "2026-11-01T08:30:00.000Z"]);
  expect(nextPlanSlot(hourly, zone, new Date("2026-11-01T06:10:00Z"))).toEqual({
    scheduledFor: "2026-11-01T07:30:00.000Z",
    slotKey: "2026-11-01T02:30:00.000[America/New_York]",
  });
});

test("半小时夏令时重叠也只取先出现的一次", () => {
  const zone = "Australia/Lord_Howe";
  const schedule: PlanSchedule = { kind: "calendar", frequency: "daily", startOn: "2026-04-05", time: "01:45" };
  expect(nextPlanSlot(schedule, zone, "2026-04-04T14:00:00Z")?.scheduledFor).toBe("2026-04-04T14:45:00.000Z");
  expect(nextPlanSlot(schedule, zone, "2026-04-04T15:10:00Z")?.scheduledFor).toBe("2026-04-05T15:15:00.000Z");
});

test("无后续时刻返回空预览，Cron 校验复用同一表达式入口", () => {
  const trigger = { kind: "cron", expression: "0 30 2 8 3 * 2026" } as const;
  expect(preview(trigger, "America/New_York", "2026-03-08T00:00:00Z")).toEqual([]);
  expect(preview(trigger, "Asia/Taipei", "2026-03-09T00:00:00Z")).toEqual([]);
  expect(() => validatePlanCron(trigger.expression)).not.toThrow();
  expect(() => validatePlanCron("@every 5m")).toThrow();
  expect(() => validatePlanCron("2026-12-15T00:00:00Z")).toThrow();
  expect([
    ...planSlotsAfter({ kind: "interval", every: Number.MAX_SAFE_INTEGER, unit: "hours" }, "UTC", new Date(100)),
  ]).toEqual([]);
});

test("Cron 预览与求下一槽均不创建心跳", () => {
  vi.useFakeTimers();
  try {
    expect(preview({ kind: "cron", expression: "* * * * *" }, "UTC", "2026-12-04T00:00:00Z")).toHaveLength(3);
    expect(vi.getTimerCount()).toBe(0);
  } finally {
    vi.useRealTimers();
  }
});
