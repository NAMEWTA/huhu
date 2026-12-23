import { describe, expect, test } from "vitest";
import { missedRun, nextRuns, validateSchedule } from "../src/shared/cron.js";

describe("cron", () => {
  test("校验与下三次激活（含时区）", () => {
    expect(() => validateSchedule("*/5 * * * *", "Asia/Taipei")).not.toThrow();
    expect(() => validateSchedule("not a cron", "Asia/Taipei")).toThrowError(/定时设置无效/);
    expect(() => validateSchedule("* * * * *", "Mars/Base")).toThrow();
    expect(nextRuns("0 9 * * *", "Asia/Taipei", 2, new Date("2026-11-10T00:00:00Z"))).toEqual([
      "2026-11-10T01:00:00.000Z",
      "2026-11-11T01:00:00.000Z",
    ]);
  });
  test("ACC-AU-09 每分钟、关闭 3 小时、宽限 30 分钟：只补最近一次；超出宽限不补", () => {
    const last = new Date("2026-11-10T06:00:00Z");
    const now = new Date("2026-11-10T09:00:20Z");
    expect(missedRun("* * * * *", "UTC", last, now, 30)?.toISOString()).toBe("2026-11-10T09:00:00.000Z");
    // 关闭更久：最近一次计划时间在宽限之外
    expect(missedRun("0 6 * * *", "UTC", last, new Date("2026-11-10T10:00:00Z"), 30)).toBeNull();
    // 宽限内
    expect(missedRun("0 9 * * *", "UTC", last, new Date("2026-11-10T09:10:00Z"), 30)?.toISOString()).toBe(
      "2026-11-10T09:00:00.000Z",
    );
    // 从未激活 / 没有错过
    expect(missedRun("* * * * *", "UTC", null, now, 30)).toBeNull();
    expect(missedRun("0 12 * * *", "UTC", last, now, 30)).toBeNull();
  });
  test("每分钟和每秒规则离线 70 天，仍找到最近的计划点", () => {
    const last = new Date("2026-08-25T00:00:00Z");
    const now = new Date("2026-11-03T00:00:12.555Z");
    expect(missedRun("* * * * *", "UTC", last, now, 30)).toEqual(new Date("2026-11-03T00:00:00Z"));
    expect(missedRun("* * * * * *", "UTC", last, now, 30)).toEqual(new Date("2026-11-03T00:00:12Z"));
  });
  test("宽限下界包含等号，受理/修订时刻排除等号", () => {
    const cron = "0 9 * * *";
    const slot = new Date("2026-11-10T09:00:00Z");
    const before = new Date(slot.getTime() - 1);
    expect(missedRun(cron, "UTC", before, new Date("2026-11-10T09:30:00Z"), 30)).toEqual(slot);
    expect(missedRun(cron, "UTC", before, new Date("2026-11-10T09:30:00.001Z"), 30)).toBeNull();
    expect(missedRun(cron, "UTC", before, slot, 0)).toEqual(slot);
    expect(missedRun(cron, "UTC", slot, slot, 0)).toBeNull();
  });
  test.each([
    ["30 2 * * *", "2026-03-08T00:00:00Z", "2026-03-08T07:12:00Z", "2026-03-08T07:00:00Z"],
    ["30 1 * * *", "2026-11-01T00:00:00Z", "2026-11-01T06:40:00Z", "2026-11-01T05:30:00Z"],
  ])("恢复与在线 Croner 的 DST 计划一致（%s）", (cron, start, end, slot) => {
    const zone = "America/New_York";
    const last = new Date(start);
    expect(nextRuns(cron, zone, 1, last)).toEqual([new Date(slot).toISOString()]);
    expect(missedRun(cron, zone, last, new Date(end), 90)).toEqual(new Date(slot));
  });
});
