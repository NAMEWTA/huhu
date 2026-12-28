import { chromium, expect, test } from "@playwright/test";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { DisplayRulePreferences } from "../../../packages/contracts/src/index.js";
import { openOwnedApp, withPluginChoices } from "../helpers/launch.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { treeFolder, treeItem, treeSettled } from "../helpers/tree.js";
import { openModuleFromDrawer } from "../helpers/workbench-navigation.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

test("B07 B08 独立 Web 标签与逐行显示规则叠加，暂显不写，恢复后重新统计可见文件", async () => {
  test.setTimeout(150_000);
  const folder = "B08材料";
  const tagged = "---\ntags: [材料]\n---\n\n合成材料";
  const files = new Map([
    ["保留.md", tagged],
    ["隐藏.md", tagged],
    ["近似.md", "---\ntags: [材料库]\n---\n\n正文 #材料"],
  ]);
  const desktop = await openOwnedApp(
    {},
    withPluginChoices({ notes: true }, (vault) => {
      mkdirSync(path.join(vault, folder), { recursive: true });
      for (const [name, body] of files) writeFileSync(path.join(vault, folder, name), body);
    }),
  );
  try {
    await engineReady(desktop.page);
    const read = () => call<DisplayRulePreferences>(desktop.page, "notes.hidden.get", {});
    const before = await read();
    expect(before.displayIgnore).toBe("");
    const prefix = "# 首条说明\n\n";
    const rule = "/" + folder + "/隐藏.md";
    const suffix = "# 保留末行\n";
    const displayIgnore = prefix + rule + "\n" + suffix;
    await call(desktop.page, "notes.hidden.set", {
      kind: "displayRules",
      expectedVersion: before.version,
      displayIgnore,
    });
    const stored = await read();
    expect(stored.displayIgnore).toBe(displayIgnore);
    const access = await createWebAccess(desktop.page, await startLocalHost(desktop.page), "标签与显示规则");
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({
        viewport: { width: 1280, height: 840 },
        locale: "zh-CN",
        hasTouch: true,
        reducedMotion: "reduce",
      });
      await connectWebWorkbench(page, access.link);
      await openModuleFromDrawer(page, "知识库");
      await treeSettled(page);
      const parent = treeFolder(page, folder);
      const count = (n: number) =>
        expect(parent).toHaveAttribute("aria-description", String(n) + " 个文件（含子目录）");
      await parent.click();
      await expect(treeItem(page, "保留.md")).toBeVisible();
      await expect(treeItem(page, "近似.md")).toBeVisible();
      await expect(treeItem(page, "隐藏.md")).toHaveCount(0);
      await count(2);
      const trigger = page.getByTestId("notes-section-tags");
      const picker = page.getByRole("dialog", { name: "标签筛选", exact: true });
      await trigger.tap();
      await picker.getByRole("button", { name: "材料", exact: true }).tap();
      await expect(picker).toBeHidden();
      await expect(trigger).toHaveAccessibleName("标签列表 · 材料");
      await expect(treeItem(page, "近似.md")).toHaveCount(0);
      await count(1);
      const show = page.getByTestId("notes-hidden-toggle");
      await show.click();
      await expect(treeItem(page, "隐藏.md")).toBeVisible();
      await count(2);
      expect(await read()).toEqual(stored);
      await show.click();
      await count(1);
      await page.getByTestId("notes-hidden-manage").click();
      const list = page.getByTestId("notes-hidden-list");
      await expect(list.getByRole("listitem")).toHaveCount(1);
      await expect(list).toContainText("3. " + rule);
      await list.getByRole("button", { name: "移除此行", exact: true }).press("Enter");
      await expect.poll(async () => (await read()).displayIgnore).toBe(prefix + suffix);
      await expect(treeItem(page, "隐藏.md")).toBeVisible();
      await expect(treeItem(page, "近似.md")).toHaveCount(0);
      await count(2);
      await trigger.press("Enter");
      await expect(picker.getByRole("button", { name: "材料", exact: true })).toHaveAttribute("aria-pressed", "true");
      await page.keyboard.press("Escape");
      await expect(trigger).toBeFocused();
      await page.getByRole("button", { name: "清除标签", exact: true }).click();
      await count(3);
      await expect(treeItem(page, "近似.md")).toBeVisible();

      // Leave the Web tree open. The desktop write must reach this window via
      // the event stream, without navigating away or issuing a Web refresh.
      const removed = await read();
      expect(removed.displayIgnore).toBe(prefix + suffix);
      const writeFromDesktop = (expectedVersion: string, text: string) =>
        call<DisplayRulePreferences>(desktop.page, "notes.hidden.set", {
          kind: "displayRules",
          expectedVersion,
          displayIgnore: text,
        });
      const applied = await writeFromDesktop(removed.version, displayIgnore);
      await count(2);
      await expect(treeItem(page, "隐藏.md")).toHaveCount(0);
      await expect(treeItem(page, "保留.md")).toBeVisible();
      await expect(treeItem(page, "近似.md")).toBeVisible();
      const cleared = await writeFromDesktop(applied.version, removed.displayIgnore);
      await count(3);
      await expect(treeItem(page, "隐藏.md")).toBeVisible();
      expect(await read()).toEqual(cleared);
      for (const [name, body] of files) expect(readFileSync(path.join(desktop.vault, folder, name), "utf8")).toBe(body);
    } finally {
      await browser.close();
    }
  } finally {
    await desktop.close();
  }
});
