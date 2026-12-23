import { expect, test } from "vitest";
import type { PlanFieldPolicy } from "@huhu/contracts";
import { projectedScheduleSummary } from "../src/shared/schedule-summary.js";

const instant = "2026-12-01T04:05:00Z";

test("按资料库时区投影时间，不显示时区名称、偏移量或秒", () => {
  const summary = (at: string, zone: string) =>
    projectedScheduleSummary(
      {
        fixedFields: [
          { path: "trigger.kind", safeValue: "once", reason: "一次性" },
          { path: "trigger.at", safeValue: at, reason: "执行时刻" },
        ],
        fieldValues: {},
        editableFields: [],
        allowedOperations: [],
      },
      zone,
    );
  for (const [zone, expected] of [
    ["Asia/Taipei", "12月1日 12:05"],
    ["America/New_York", "11月30日 23:05"],
    ["Asia/Kolkata", "12月1日 09:35"],
    ["Pacific/Chatham", "12月1日 17:50"],
  ] as const) {
    expect(summary(instant, zone).replace("2026年", "")).toBe(`一次性 · ${expected}`);
  }
  expect(summary("2026-12-01T16:00:00Z", "Asia/Taipei")).toMatch(/12月2日 00:00$/);
  expect(summary(instant, "Not/AZone")).toBe("一次性 · 时间暂不可用");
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
