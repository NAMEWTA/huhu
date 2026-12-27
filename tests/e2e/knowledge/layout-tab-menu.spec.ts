import { expect, test } from "@playwright/test";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { call, engineReady } from "./session-slow-bridge.js";
import { treeFolder, treeItem, treeSettled } from "../helpers/tree.js";

test("B01：标签页就地右键、键盘菜单、复制和定位", async () => {
  const { app, page, vault, close } = await openApp();
  try {
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.setSize(900, 700));
    writeFileSync(path.join(vault, "左边.md"), "# 左边\n");
    writeFileSync(path.join(vault, "编辑中.md"), "# 原文\n");
    mkdirSync(path.join(vault, "目录"));
    writeFileSync(path.join(vault, "目录/右边.md"), "# 右边\n");
    await engineReady(page);
    const rail = page.locator('[data-region="rail"]');
    await rail.getByRole("button", { name: "知识库", exact: true }).click();
    await treeSettled(page);
    await treeItem(page, "左边.md").click();
    await treeItem(page, "编辑中.md").click();
    await treeFolder(page, "目录").click();
    await treeItem(page, "目录/右边.md").click();
    const tab = (label: string) => page.getByTestId("document-tab").filter({ hasText: label });
    const menu = page.getByRole("menu", { name: "标签页操作" });

    await tab("左边").click({ button: "right" });
    await expect(menu.getByRole("menuitem", { name: "关闭左侧" })).toBeDisabled();
    await page.keyboard.press("Escape");
    await tab("右边").click({ button: "right" });
    await expect(menu.getByRole("menuitem", { name: "关闭右侧" })).toBeDisabled();
    const bounds = await menu.boundingBox();
    const viewport = await page.evaluate(() => ({ width: innerWidth, height: innerHeight }));
    expect(bounds).not.toBeNull();
    expect(bounds!.x).toBeGreaterThanOrEqual(0);
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(viewport.width);
    expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(viewport.height);
    await menu.getByRole("menuitem", { name: "复制路径" }).click();
    expect(await app.evaluate(({ clipboard }) => clipboard.readText())).toBe("目录/右边.md");

    await tab("右边").press("Shift+F10");
    await expect(menu.getByRole("menuitem", { name: "关闭", exact: true })).toBeFocused();
    await page.keyboard.press("End");
    await expect(menu.getByRole("menuitem", { name: "在文件树中显示" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(tab("右边")).toBeFocused();
    await tab("右边").press("ContextMenu");
    await menu.getByRole("menuitem", { name: "在文件树中显示" }).click();
    await expect(treeItem(page, "目录/右边.md")).toBeFocused();
    await tab("右边").click({ button: "middle" });
    await expect(tab("右边")).toHaveCount(0);
  } finally {
    await close();
  }
});

test("定位当前文件以活动标签为准，清除临时定位和多选，并将焦点交给文件行", async () => {
  const { page, vault, close } = await openApp();
  try {
    mkdirSync(path.join(vault, "归档"));
    writeFileSync(path.join(vault, "归档/55.md"), "# 五五\n\n仅此文件的内容\n");
    writeFileSync(path.join(vault, "归档/双链示例.md"), "# 双链示例\n");
    await engineReady(page);
    await page.locator('[data-region="rail"]').getByRole("button", { name: "知识库", exact: true }).click();
    await treeSettled(page);
    await treeFolder(page, "归档").click();
    const current = treeItem(page, "归档/55.md");
    const other = treeItem(page, "归档/双链示例.md");
    await other.click();
    await current.click();
    const tabs = page.getByTestId("document-tabs");
    const active = tabs.getByRole("tab", { name: "55", exact: true });
    const preview = tabs.getByRole("tab", { name: "双链示例", exact: true });
    const locate = page.getByRole("button", { name: "定位当前文件", exact: true });
    const checkCurrent = async () => {
      await expect(active).toHaveAttribute("aria-selected", "true");
      await expect(page.getByTestId("markdown-editor").locator(".ProseMirror")).toContainText("仅此文件的内容");
      await expect(current).toHaveAttribute("aria-selected", "true");
      await expect(other).not.toHaveAttribute("aria-selected", "true");
      await expect(current).toBeInViewport();
      await expect(current).toBeFocused();
    };
    const showOther = async () => {
      await preview.click({ button: "right" });
      await page.getByRole("menuitem", { name: "在文件树中显示" }).click();
      await expect(other).toBeFocused();
      await expect(active).toHaveAttribute("aria-selected", "true");
    };
    await expect(active).toHaveAttribute("aria-selected", "true");
    await showOther();
    await locate.click();
    await checkCurrent();

    await other.click({ modifiers: ["ControlOrMeta"] });
    await expect(other).toHaveAttribute("aria-selected", "true");
    await expect(current).toHaveAttribute("aria-selected", "true");
    await locate.press("Enter");
    await checkCurrent();

    await showOther();
    await preview.click();
    await active.click();
    await expect(current).toHaveAttribute("aria-selected", "true");
    await page.getByRole("button", { name: "全部收起" }).click();
    await expect(current).toHaveCount(0);
    await locate.click();
    await checkCurrent();
  } finally {
    await close();
  }
});

for (const autosave of [false, true]) {
  for (const action of ["关闭", "关闭其他", "关闭右侧", "关闭左侧", "全部关闭"]) {
    test(`B01 标签菜单 ${action}（${autosave ? "自动保存落盘" : "手动保存留草稿"}）`, async () => {
      const { page, vault, close } = await openApp();
      const file = path.join(vault, "编辑中.md");
      const original = "# 原文\n\n保留这行\n";
      const addition = "关闭前最后输入";
      const expected = original.replace("保留这行", `保留这行${addition}`);
      try {
        writeFileSync(path.join(vault, "左边.md"), "# 左边\n");
        writeFileSync(file, original);
        await engineReady(page);
        const rail = page.locator('[data-region="rail"]');
        if (!autosave) {
          await rail.getByRole("button", { name: "设置", exact: true }).click();
          await page.getByTestId("settings-nav-editor").click();
          const preference = page.getByRole("switch", { name: "自动保存" });
          await preference.click();
          await expect(preference).not.toBeChecked();
        }
        await rail.getByRole("button", { name: "知识库", exact: true }).click();
        await treeSettled(page);
        if (action === "关闭左侧") await treeItem(page, "编辑中.md").click();
        await treeItem(page, "左边.md").click();
        await treeItem(page, "编辑中.md").click();
        const dirtyTab = page.getByTestId("document-tab").and(page.getByRole("tab", { name: "编辑中", exact: true }));
        const otherTab = page.getByTestId("document-tab").and(page.getByRole("tab", { name: "左边", exact: true }));
        const editor = page.getByTestId("markdown-editor").locator(".ProseMirror");
        await expect(editor).toContainText("保留这行");
        await expect(otherTab).toBeVisible();
        await expect(dirtyTab).toHaveAttribute("aria-selected", "true");
        await editor.getByText("保留这行", { exact: true }).click();
        await page.keyboard.press("End");
        await page.keyboard.insertText(addition);
        await expect(editor.getByText(`保留这行${addition}`, { exact: true })).toBeVisible();
        const anchor = action === "关闭" ? dirtyTab : otherTab;
        async function invokeClose() {
          await anchor.click({ button: "right" });
          await page.getByRole("menuitem", { name: action, exact: true }).click();
        }
        const confirm = page.getByRole("dialog", {
          name: action === "全部关闭" ? "关闭 2 个标签？" : "关闭「编辑中」？",
        });
        if (!autosave) {
          await invokeClose();
          await expect(confirm.getByRole("listitem")).toHaveCount(1);
          await expect(confirm.getByRole("listitem")).toContainText("编辑中 · 有未保存的更改");
          await confirm.getByRole("button", { name: "取消" }).click();
          await expect(dirtyTab).toBeVisible();
          await expect(otherTab).toBeVisible();
          await expect(anchor).toBeFocused();
        }
        await invokeClose();
        // Autosave may have finished while the context menu was open.
        await expect.poll(async () => (await confirm.isVisible()) || (await dirtyTab.count()) === 0).toBe(true);
        if (await confirm.isVisible())
          await confirm
            .getByRole("button", { name: action === "全部关闭" ? "全部关闭" : "关闭", exact: true })
            .last()
            .click();
        await expect(dirtyTab).toHaveCount(0);
        await expect(otherTab).toHaveCount(action === "全部关闭" ? 0 : 1);
        if (autosave) {
          await expect.poll(() => readFileSync(file, "utf8")).toBe(expected);
        } else {
          expect(readFileSync(file, "utf8")).toBe(original);
          await expect
            .poll(
              async () => (await call<{ text: string } | null>(page, "notes.draft.get", { path: "编辑中.md" }))?.text,
            )
            .toBe(expected);
          await treeItem(page, "编辑中.md").click();
          await page.getByTestId("note-draft-restore").click();
          await expect(editor).toContainText(addition);
          expect(readFileSync(file, "utf8")).toBe(original);
        }
      } finally {
        await close();
      }
    });
  }
}

test("U01 工作台 12 个标签单行溢出、多行稳定与重开保留", async () => {
  const titles = [
    "工作台",
    "任务",
    "知识库",
    "账本",
    "保险箱",
    "自动化",
    "版本历史",
    "远程连接",
    "HomeCLI",
    "健康中心",
    "能力网关",
    "设置",
  ];
  const first = await openApp(
    {},
    withPluginChoices({ homecli: true, ledger: true, safe: true, ssh: true, versioning: true }),
  );
  try {
    const { app, page } = first;
    await engineReady(page);
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setContentSize(1280, 800));
    const strip = page.getByTestId("workbench-tabs");
    const layout = strip.getByRole("button", { name: "标签排列" });
    const rail = page.getByRole("navigation", { name: "功能图标栏" });
    await layout.click();
    await page.getByRole("menuitemradio", { name: /^单行/ }).click();
    for (const title of titles.slice(1)) {
      await rail.getByRole("button", { name: title, exact: true }).click();
      await expect(strip.getByRole("tab", { name: title, exact: true })).toHaveAttribute("aria-selected", "true");
    }
    const tabs = strip.getByRole("tab");
    const more = strip.getByRole("button", { name: /另有 \d+ 个标签被收起/ });
    await expect(tabs).toHaveCount(12);
    await expect(more).toBeVisible();
    await more.click();
    const filter = page.getByRole("combobox", { name: "过滤被收起的标签" });
    await expect(filter).toBeFocused();
    await filter.press("Escape");
    await expect(more).toBeFocused();
    await more.click();
    await filter.fill("工作台");
    await expect(page.getByRole("option", { name: "工作台", exact: true })).toBeVisible();
    await filter.press("Enter");
    const home = strip.getByRole("tab", { name: "工作台", exact: true });
    await expect(home).toBeFocused();
    await expect(home).toHaveAttribute("aria-selected", "true");
    const homeId = await home.getAttribute("id");
    await expect
      .poll(async () => (await strip.getByRole("tablist").getAttribute("aria-owns"))?.split(/\s+/))
      .toContain(homeId);
    await expect
      .poll(() =>
        home.evaluate((tab) => {
          const list = tab.closest(".hu-tabstrip-list")!.getBoundingClientRect();
          const bounds = tab.getBoundingClientRect();
          return bounds.left >= list.left - 1 && bounds.right <= list.right + 1;
        }),
      )
      .toBe(true);
    await layout.click();
    await page.getByRole("menuitemradio", { name: /^多行/ }).click();
    await expect(strip).toHaveAttribute("data-layout", "multi");
    await expect(more).toHaveCount(0);
    // 窄窗会滚动多行标签以露出当前项。比较滚动内容中的行位置，另验可见区域。
    const rowPositions = () =>
      tabs.evaluateAll((elements) => {
        const list = elements[0]!.closest(".hu-tabstrip-list")!;
        return {
          top: list.getBoundingClientRect().top,
          height: list.scrollHeight,
          rows: elements.map((element) => element.getBoundingClientRect().top + list.scrollTop),
        };
      });
    const before = await rowPositions();
    expect(new Set(before.rows).size).toBeGreaterThan(1);
    const settings = strip.getByRole("tab", { name: "设置", exact: true });
    await settings.click();
    await expect(settings).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("complementary", { name: "模块侧栏" })).toBeVisible();
    expect(await rowPositions()).toEqual(before);
    await expect(settings).toBeInViewport({ ratio: 0.99 });
    await settings.press("Shift+F10");
    await page.getByRole("menuitem", { name: "全部关闭" }).click();
    await expect(tabs).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "没有打开的功能", exact: true })).toBeVisible();
  } finally {
    await first.close();
  }

  const second = await openApp(
    {},
    withPluginChoices({ homecli: true, ledger: true, safe: true, ssh: true, versioning: true }),
  );
  try {
    await engineReady(second.page);
    const strip = second.page.getByTestId("workbench-tabs");
    await expect(strip).toHaveAttribute("data-layout", "multi");
    await second.page
      .getByRole("navigation", { name: "功能图标栏" })
      .getByRole("button", { name: "知识库", exact: true })
      .click();
    await expect(second.page.getByTestId("document-tabs")).toHaveAttribute("data-layout", "multi");
    await strip.getByRole("button", { name: "标签排列" }).click();
    await second.page.getByRole("menuitemradio", { name: /^单行/ }).click();
  } finally {
    await second.close();
  }
});

test("U01 窄容器数据表保留表头语义和可键盘滚动的命名区域", async () => {
  const { app, page, close } = await openApp();
  try {
    await engineReady(page);
    await app.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows()[0]!;
      win.setMinimumSize(440, 560);
      win.setContentSize(500, 640);
    });
    await page.getByTestId("workbench-nav-button").click();
    await page.getByTestId("workbench-drawer").getByTestId("rail-module-settings").click();
    const section = page.getByTestId("section-nav-button");
    const drawer = page.getByTestId("section-nav-drawer");
    await section.click();
    await drawer.getByTestId("settings-nav-shortcuts").click();
    await expect(drawer).toHaveCount(0);
    await expect(section).toBeFocused();
    const panel = page.getByTestId("settings-shortcuts");
    const table = panel.getByRole("table");
    const label = await table.getAttribute("aria-label");
    const region = panel.getByRole("region", { name: `滚动查看${label}` });
    await expect(table.getByRole("columnheader")).toHaveCount(3);
    await expect(table.getByRole("columnheader").first()).toHaveAttribute("scope", "col");
    await expect(table.getByRole("cell").first()).toBeVisible();
    await page.keyboard.press("Tab");
    await region.focus();
    await expect(region).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect.poll(() => region.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0);
    await page.keyboard.press("Tab");
    await expect(table.getByTestId("shortcut-row").first()).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(table.getByTestId("shortcut-row").nth(1)).toBeFocused();
  } finally {
    await close();
  }
});

test("U01 125% 缩放下宽窄窗口的任务单栏表单、必填项与底栏可达", async () => {
  const { app, page, close } = await openApp();
  try {
    await engineReady(page);
    await app.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows()[0]!;
      win.setContentSize(1280, 800);
      win.webContents.setZoomFactor(1.25);
    });
    await expect
      .poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.webContents.getZoomFactor()))
      .toBe(1.25);
    await page
      .getByRole("navigation", { name: "功能图标栏" })
      .getByRole("button", { name: "任务", exact: true })
      .click();
    const trigger = page.getByTestId("task-new");
    const dialog = page.getByTestId("task-editor");
    const field = dialog.getByRole("textbox", { name: "任务名称" });
    const taskType = dialog.getByTestId("task-type");
    const save = dialog.getByTestId("task-save");
    const verifyForm = async () => {
      await trigger.click();
      await expect(field).toBeFocused();
      await expect(field).toBeInViewport({ ratio: 1 });
      await expect(save).toBeInViewport({ ratio: 1 });
      await expect(dialog.locator(".hu-form-aside")).toHaveCount(0);
      await expect
        .poll(async () => {
          const title = await field.boundingBox();
          const type = await taskType.boundingBox();
          return title !== null && type !== null && Math.abs(title.x - type.x) < 2 && type.y >= title.y + title.height;
        })
        .toBe(true);
      await expect
        .poll(() => dialog.locator(".hu-modal-body").evaluate((body) => body.scrollWidth - body.clientWidth))
        .toBeLessThanOrEqual(1);
      await save.click();
      await expect(field).toHaveAttribute("aria-invalid", "true");
      await expect(field).toHaveAccessibleDescription("请填写任务名称");
      await expect(field).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      await expect(trigger).toBeFocused();
    };
    await verifyForm();

    await app.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows()[0]!;
      win.setMinimumSize(440, 560);
      win.setContentSize(720, 800);
    });
    await verifyForm();
  } finally {
    await close();
  }
});
