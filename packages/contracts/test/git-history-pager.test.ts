import { expect, test } from "vitest";
import { GitHistoryPager } from "@huhu/contracts/git-history";

test("普通翻页只读当前图谱的游标，切回原图谱仍能继续，过期后只能刷新", () => {
  let time = 1000;
  const pager = new GitHistoryPager({ now: () => time, ttlMs: 20 });
  const original = pager.issue("first graph", 3, "third");
  const other = pager.issue("second graph", 4, "fourth");
  expect(pager.read(original, "first graph")).toEqual({
    snapshot: "first graph",
    offset: 3,
    anchor: "third",
    expiresAt: 1020,
  });
  expect(() => pager.read(original, "second graph")).toThrow("请刷新");
  expect(pager.read(other, "second graph").anchor).toBe("fourth");
  time = 1019;
  expect(pager.read(original, "first graph").offset).toBe(3);
  time = 1020;
  expect(() => pager.read(original, "first graph")).toThrow("请刷新");
});

test("到达自有游标上限时只释放最早一页，保留其后两个独立页位置", () => {
  const pager = new GitHistoryPager({ now: () => 42, capacity: 2 });
  const first = pager.issue("history", 1, "one");
  const second = pager.issue("history", 2, "two");
  expect(pager.read(first, "history").anchor).toBe("one");
  const third = pager.issue("history", 3, "three");
  expect(() => pager.read(first, "history")).toThrow("请刷新");
  expect(pager.read(second, "history").offset).toBe(2);
  expect(pager.read(third, "history").offset).toBe(3);
});
