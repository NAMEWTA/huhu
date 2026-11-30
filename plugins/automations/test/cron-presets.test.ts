import { describe, expect, test } from "vitest";
import { nextRuns } from "../src/shared/cron.js";
import { cronFor, describeCron, minuteIntervals, scheduleDraft } from "../src/ui/cron-presets.js";

const zone = "Asia/Taipei";

describe("自动化表单日程", () => {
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
  ])("还原 %s，摘要与保存的表达式一致", (expression, summary) => {
    const draft = scheduleDraft(expression, zone);
    expect(cronFor(draft)).toBe(expression);
    expect(describeCron(cronFor(draft), zone)).toBe(`${summary}（${zone}）`);
  });

  test("分钟档位在普通日期生成实际等间隔的激活时刻", () => {
    const from = new Date("2026-12-01T00:00:00Z");
    const draft = scheduleDraft("*/5 * * * *", zone);
    for (const minutes of minuteIntervals) {
      const [first, second, third] = nextRuns(cronFor({ ...draft, minutes }), zone, 3, from).map(Date.parse);
      expect(second! - first!).toBe(minutes * 60_000);
      expect(third! - second!).toBe(minutes * 60_000);
    }
  });

  test("保存 90 分钟和自填间隔，重开与预览继续使用同一实际间隔", () => {
    const from = new Date("2026-11-01T04:00:00Z");
    const draft = scheduleDraft("*/5 * * * *", "America/New_York");
    for (const minutes of [7, 90, 1440]) {
      const saved = cronFor({ ...draft, minutes });
      expect(saved).toBe(`@every ${minutes}m`);
      expect(scheduleDraft(saved, draft.zone)).toMatchObject({ preset: "minutes", minutes });
      expect(describeCron(saved, draft.zone)).toBe(`每 ${minutes} 分钟（${draft.zone}）`);
      const [first, second, third] = nextRuns(saved, draft.zone, 3, from).map(Date.parse);
      expect(second! - first!).toBe(minutes * 60_000);
      expect(third! - second!).toBe(minutes * 60_000);
    }
    for (const minutes of [0, 2.5, 1441]) expect(cronFor({ ...draft, minutes })).toBe("");
  });

  test("勾选周几保持业务时区，清空星期或时间时不给出预设表达式", () => {
    const weekly = scheduleDraft("20 9 * * 1,3,5", zone);
    const candidate = cronFor({ ...weekly, days: [5, 1, 3] });
    const from = new Date("2026-12-01T00:00:00Z");
    expect(nextRuns(candidate, zone, 3, from)).toEqual(["2026-12-02T01:20:00.000Z", "2026-12-04T01:20:00.000Z", "2026-12-07T01:20:00.000Z"]);
    expect(cronFor({ ...weekly, days: [] })).toBe("");
    expect(cronFor({ ...weekly, time: "" })).toBe("");
  });

  test("自定义日程保留有效表达式和时区，且摘要不展示原文", () => {
    const draft = scheduleDraft("  0 18 1 * *  ", "America/New_York");
    expect(draft.preset).toBe("custom");
    expect(cronFor(draft)).toBe("0 18 1 * *");
    expect(describeCron(cronFor(draft), draft.zone)).toBe("按自定义日程（America/New_York）");
    expect(scheduleDraft("61 9 * * *", zone).preset).toBe("custom");
  });
});
