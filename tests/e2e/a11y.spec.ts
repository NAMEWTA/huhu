import axe from "axe-core";
import { expect, test, type Page } from "@playwright/test";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { openApp, withPluginChoices } from "./helpers/launch.js";
import { treeItem } from "./helpers/tree.js";

/** 主要模块（rail 按钮名称）。每个都跑 axe，serious / critical 不允许出现。 */
const MODULES = [
  "工作台",
  "任务",
  "知识库",
  "保险箱",
  "自动化",
  "版本历史",
  "远程连接",
  "HomeCLI",
  "健康中心",
  "能力网关",
  "插件中心",
  "设置",
];

/** Electron 窗口不支持 @axe-core/playwright（它要新建页面）：直接把 axe-core 注入当前页面运行。 */
async function violations(page: Page): Promise<string[]> {
  await page.waitForTimeout(700); // 等入场动画结束：半透明过渡中的文字会被算成对比度不足（偶发误报）
  await page.evaluate(axe.source);
  const found = await page.evaluate(async () => {
    const run = (
      window as unknown as {
        axe: {
          run(
            ctx: Document,
            opts: unknown,
          ): Promise<{
            violations: {
              id: string;
              impact: string | null;
              nodes: { target: unknown[]; html: string; any: { message: string }[] }[];
            }[];
          }>;
        };
      }
    ).axe.run;
    const r = await run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa"] } });
    return r.violations
      .filter((v) => v.impact === "serious" || v.impact === "critical")
      .map(
        (v) =>
          `${v.id}（${v.impact}）：${v.nodes
            .slice(0, 3)
            .map((n) => `${n.target.join(" ")} ${n.html.slice(0, 120)} ${n.any[0]?.message ?? ""}`)
            .join(" | ")}`,
      );
  });
  return found;
}

test("axe：每个模块主页面没有 serious / critical 违规", async () => {
  const { page, close } = await openApp(
    {},
    withPluginChoices({ homecli: true, ledger: true, mail: true, safe: true, ssh: true, versioning: true }),
  );
  try {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    const found: Record<string, string[]> = {};
    for (const name of MODULES) {
      const rail = page.getByRole("button", { name, exact: true }).first();
      if ((await rail.count()) === 0) continue;
      await rail.click();
      await page.waitForTimeout(400);
      const v = await violations(page);
      if (v.length > 0) found[name] = v;
    }
    expect(found).toEqual({});
  } finally {
    await close();
  }
});

test("axe：顶栏搜索与速记对话框", async () => {
  const { page, close } = await openApp({}, withPluginChoices({}));
  try {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.keyboard.press("ControlOrMeta+K");
    await expect(
      page.getByTestId("window-titlebar").getByRole("search", { name: "搜索与命令" }).getByRole("combobox"),
    ).toBeFocused();
    expect(await violations(page)).toEqual([]);
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("window-titlebar").getByRole("button", { name: "搜索与命令" })).toBeFocused();
    await page.keyboard.press("ControlOrMeta+Shift+N");
    const quickNote = page.getByTestId("quick-new-note");
    await expect(quickNote.getByLabel("笔记名称")).toBeFocused();
    await expect(quickNote.getByLabel("笔记模板")).toHaveValue("quick-note");
    expect(await violations(page)).toEqual([]);
  } finally {
    await close();
  }
});

test("键盘：不碰鼠标新建笔记、新建任务并用空格勾选", async () => {
  const { page, vault, close } = await openApp();
  try {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    // 笔记：用键盘进入知识库并创建笔记。
    await page.getByRole("button", { name: "知识库", exact: true }).first().focus();
    await page.keyboard.press("Enter");
    await page.getByRole("button", { name: "从模板新建", exact: true }).first().focus();
    await page.keyboard.press("Enter");
    await page.getByTestId("new-note-dialog").getByLabel("文件名").fill("键盘笔记");
    await page.keyboard.press("Enter");
    await expect(treeItem(page, "键盘笔记")).toBeVisible();
    await expect(page.getByTestId("new-note-dialog")).toBeHidden();
    await expect(page.getByTestId("document-tab").filter({ hasText: "键盘笔记" })).toBeVisible();
    // 任务
    const tasks = page
      .getByRole("navigation", { name: "功能图标栏" })
      .getByRole("button", { name: "任务", exact: true });
    await tasks.focus();
    await expect(tasks).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("tasks-module")).toBeVisible();
    const quickTitle = page.getByTestId("task-quick-title");
    await quickTitle.focus();
    await page.keyboard.insertText("键盘任务");
    await quickTitle.press("Enter");
    await expect(page.getByTestId("task-row").filter({ hasText: "键盘任务" })).toBeVisible();
    const status = page.getByTestId("task-row").filter({ hasText: "键盘任务" }).getByTestId("task-status");
    await status.focus();
    await page.keyboard.press("Space");
    await expect(status).toHaveAccessibleName("撤销完成 键盘任务");
    await expect(status).toHaveCount(0, { timeout: 10_000 });
    await page.getByTestId("task-nav-completed").press("Enter");
    await expect(status).toHaveAttribute("data-status", "completed");
    const directory = path.join(vault, ".huhu/tasks/items");
    const files = readdirSync(directory);
    expect(files).toHaveLength(1);
    const saved = readFileSync(path.join(directory, files[0]!), "utf8");
    expect(saved).toContain("键盘任务");
    expect(saved).toContain("status: completed");
  } finally {
    await close();
  }
});

test("axe：知识库打开两篇笔记后（文档标签条 + 编辑器 + 详情面板）", async () => {
  const { page, vault, close } = await openApp();
  try {
    const fs = await import("node:fs");
    fs.writeFileSync(`${vault}/甲.md`, "# 甲\n正文\n");
    fs.writeFileSync(`${vault}/乙.md`, "# 乙\n正文\n");
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByRole("button", { name: "知识库", exact: true }).first().click();
    await treeItem(page, "甲").click();
    await treeItem(page, "乙").click();
    await expect(page.getByTestId("document-tab")).toHaveCount(2);
    await page.getByRole("button", { name: "文档详情" }).first().click();
    expect(await violations(page)).toEqual([]);
  } finally {
    await close();
  }
});
