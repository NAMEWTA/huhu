import { describe, expect, test } from "vitest";
import { nextRuns } from "../src/shared/cron.js";
import { describeCron } from "../src/shared/schedule-summary.js";

const zone = "Asia/Taipei";

describe("计划触发时间摘要", () => {
  test.each([
    ["*/5 * * * *", "每 5 分钟"],
    ["*/15 * * * *", "每 15 分钟"],
    ["0 * * * *", "每 60 分钟"],
    ["0 */2 * * *", "每 120 分钟"],
    ["30 9 * * *", "每天 09:30"],
    ["5 18 * * 1-5", "每个工作日 18:05"],
    ["0 0 * * 1", "每周一 00:00"],
    ["20 9 * * 1,3,5", "每周一、三、五 09:20"],
    ["20 9 1 * MON#2", "按自定义日程"],
    ["20 9 * * 5,1,3", "每周一、三、五 09:20"],
    ["20 9 * * 1,1", "按自定义日程"],
    ["61 9 * * *", "按自定义日程"],
    ["  0 18 1 * *  ", "按自定义日程"],
  ])("%s 使用业务时区显示人类可读摘要", (expression, summary) => {
    expect(describeCron(expression, zone)).toBe(`${summary}（${zone}）`);
    expect(describeCron(expression)).toBe(summary);
  });

  test("间隔摘要与跨夏令时实际激活时刻一致", () => {
    const from = new Date("2026-11-01T04:00:00Z");
    for (const minutes of [1, 2, 3, 4, 5, 6, 7, 10, 12, 15, 20, 30, 60, 90, 120, 180, 240, 360, 480, 720, 1440]) {
      const expression = `@every ${minutes}m`;
      expect(describeCron(expression, "America/New_York")).toBe(`每 ${minutes} 分钟（America/New_York）`);
      const [first, second, third] = nextRuns(expression, "America/New_York", 3, from).map(Date.parse);
      expect(second! - first!).toBe(minutes * 60_000);
      expect(third! - second!).toBe(minutes * 60_000);
    }
  });

  test("每周摘要与实际业务时区的三次日程一致", () => {
    const expression = "20 9 * * 5,1,3";
    expect(describeCron(expression, zone)).toBe("每周一、三、五 09:20（Asia/Taipei）");
    expect(nextRuns(expression, zone, 3, new Date("2026-12-01T00:00:00Z"))).toEqual(["2026-12-02T01:20:00.000Z", "2026-12-04T01:20:00.000Z", "2026-12-07T01:20:00.000Z"]);
  });
});
