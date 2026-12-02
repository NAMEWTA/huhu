import { createRequire } from "node:module";
import { describe, expect, test } from "vitest";
import { addCalendarDays, categoryCount, inCategory, inputChanged, inputHash, isOverdue, processingKey, todayIn } from "../src/shared/index.js";

import { FOLDER_COLORS, FOLDER_ICONS, folderColorHex, isFolderIcon, normalizeFolderColor, parseFolderHex } from "../src/shared/folder-look.js";

test("分类外观采用 14 色与 40 图标，自定义色归一为 #rrggbb", () => {
  expect(new Set(FOLDER_COLORS.map(([id]) => id)).size).toBe(14);
  expect(new Set(FOLDER_ICONS.map(([id]) => id)).size).toBe(40);
  for (const [id, , hex] of FOLDER_COLORS) expect(folderColorHex(id)).toBe(hex);
  for (const [id] of FOLDER_ICONS) expect(isFolderIcon(id)).toBe(true);
  expect(isFolderIcon("unknown")).toBe(false);
  expect(normalizeFolderColor(" FF320B ")).toBe("#ff320b");
  expect(parseFolderHex("#ABCDEF")).toBe("#abcdef");
  expect(normalizeFolderColor("#abc")).toBeNull();
});

const T = "2026-11-10";
const t = (due: string | null, completed = false) => ({ due, status: completed ? ("completed" as const) : ("open" as const), readiness: completed ? "completed" : "ready" });

describe("分类", () => {
  test("today 使用自身截止，next 只匹配可做项，completed 筛选已完成项", () => {
    expect(inCategory(t(T), "today", T)).toBe(true);
    expect(inCategory(t("2026-11-11"), "today", T)).toBe(false);
    expect(inCategory(t(T, true), "today", T)).toBe(true);
    expect(inCategory(t(null, true), "completed", T)).toBe(true);
    expect(inCategory(t(null), "all", T)).toBe(true);
    expect(inCategory(t(null), "next", T)).toBe(true);
    expect(inCategory({ ...t(T), readiness: "waiting" }, "next", T)).toBe(false);
  });
  test("跨月、跨年及低位年份日历运算", () => {
    expect(addCalendarDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addCalendarDays("2026-02-28", 1)).toBe("2026-03-01");
    expect(addCalendarDays("0099-02-28", 1)).toBe("0099-03-01");
  });
  test("计数：已完成栏计完成项，其余仅计未完成项", () => {
    const tasks = [t(T), t(T, true), { ...t(T), readiness: "waiting" }, t(null, true), t(null)];
    expect(categoryCount(tasks, "today", T)).toBe(2);
    expect(categoryCount(tasks, "completed", T)).toBe(2);
    expect(categoryCount(tasks, "all", T)).toBe(3);
    expect(categoryCount(tasks, "next", T)).toBe(2);
  });
  test("时区：ACC-TK-04 当地 00:00 后今天变化", () => {
    const beforeMidnight = new Date("2026-11-11T07:59:00Z"); // 洛杉矶 23:59（UTC-8）
    const afterMidnight = new Date("2026-11-11T08:01:00Z");
    expect(todayIn("America/Los_Angeles", beforeMidnight)).toBe("2026-11-10");
    expect(todayIn("America/Los_Angeles", afterMidnight)).toBe("2026-11-11");
    expect(inCategory(t("2026-11-10"), "today", todayIn("America/Los_Angeles", afterMidnight))).toBe(false);
    expect(isOverdue(t("2026-11-10"), "2026-11-11")).toBe(true);
    expect(isOverdue(t("2026-11-10", true), "2026-11-11")).toBe(false);
  });
});

describe("输入版本", () => {
  const base = { body: "正文 [[设计/]]", execution: { spaceId: "s1", provider: "codex", model: null, effort: null, fast: false } };
  test("键顺序无关；长度 16", () => {
    expect(inputHash(base)).toBe(inputHash({ body: base.body, execution: { fast: false, effort: null, model: null, provider: "codex", spaceId: "s1" } }));
    expect(inputHash(base)).toHaveLength(16);
  });
  test("正文/执行任一变化 → 变化；标题不在输入里", () => {
    for (const next of [
      { ...base, body: "x" },
      { ...base, execution: null },
      { ...base, execution: { ...base.execution, provider: "claude" } },
    ])
      expect(inputChanged(base, next)).toBe(true);
    expect(inputChanged(base, { ...base })).toBe(false);
  });
  test("processingKey", () => {
    expect(processingKey("task-1", 2, "abc")).toBe("task-1:2:abc");
  });

  describe("审计回归", () => {
    test("正文与执行配置之间移动内容，inputHash 必须变化", () => {
      expect(inputChanged({ body: "ab", execution: null }, { body: "a", execution: "b" })).toBe(true);
    });
    test("日期运算与进程时区无关", async () => {
      const { execFileSync } = await import("node:child_process");
      const code = `import('${new URL("../src/shared/categories.ts", import.meta.url).href}').then(m=>console.log(JSON.stringify([m.inCategory({due:'2026-11-10',status:'open'},'today','2026-11-10'),m.addCalendarDays('2026-11-10',7)])))`;
      for (const tz of ["Pacific/Auckland", "America/Los_Angeles", "UTC"]) {
        const out = execFileSync(process.execPath, [createRequire(import.meta.url).resolve("tsx/cli"), "-e", code], { env: { ...process.env, TZ: tz }, encoding: "utf8" });
        expect(JSON.parse(out.trim().split("\n").pop() as string)).toEqual([true, "2026-11-17"]);
      }
    }, 60_000);
  });
});
