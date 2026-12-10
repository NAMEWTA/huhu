import { expect, test } from "vitest";
import type { PlanFieldPolicy } from "@huhu/contracts";
import { formatMoment, projectedScheduleSummary } from "../src/shared/schedule-summary.js";

const instant = "2026-12-01T04:05:00Z";

test("日期时间与偏移量用括号分隔，任何 IANA 时区都不粘连", () => {
  expect(formatMoment(instant, "Asia/Taipei")).toBe("2026/12/1 12:05:00 (GMT+8)");
  expect(formatMoment(instant, "America/New_York")).toBe("2026/11/30 23:05:00 (GMT-5)");
  expect(formatMoment(instant, "Asia/Kolkata")).toBe("2026/12/1 09:35:00 (GMT+5:30)");
  expect(formatMoment(instant, "Pacific/Chatham")).toBe("2026/12/1 17:50:00 (GMT+13:45)");
  for (const zone of ["Asia/Taipei", "Asia/Tokyo", "Europe/London", "UTC", "Pacific/Kiritimati"]) {
    expect(formatMoment(instant, zone), zone).toMatch(/^\d{4}\/\d{1,2}\/\d{1,2} \d{2}:\d{2}:\d{2} \(GMT[+-]?\d{0,2}(:\d{2})?\)$/);
  }
});

test("午夜按 00 点显示，不出现 24 点", () => {
  expect(formatMoment("2026-12-01T16:00:00Z", "Asia/Taipei")).toBe("2026/12/2 00:00:00 (GMT+8)");
});

test("没有时区时保留原始值，无效时区给出说明", () => {
  expect(formatMoment(instant, null)).toBe(instant);
  expect(formatMoment(instant, "Not/AZone")).toBe(`${instant} · 时区不可用`);
});

test("目录根据当前可见字段显示内置计划覆盖后的间隔，只读到类型时只显示类型", () => {
  const policy: PlanFieldPolicy = {
    fixedFields: [
      { path: "trigger.kind", safeValue: "interval", reason: "固定间隔" },
      { path: "trigger.unit", safeValue: "minutes", reason: "按分钟检查" },
    ],
    fieldValues: { "trigger.every": { safeValue: 30, source: "override" } },
    editableFields: [],
    allowedOperations: [],
  };
  expect(projectedScheduleSummary(policy, "UTC")).toBe("每 30 分钟");
  expect(projectedScheduleSummary({ ...policy, fieldValues: {} }, "UTC")).toBe("间隔");
  expect(projectedScheduleSummary({ ...policy, fixedFields: [] }, "UTC")).toBe("计划");
});
