import { expect, test, type ElectronApplication, type Locator, type Page } from "@playwright/test";
import { calendarTrigger } from "../helpers/date-fields.js";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { engineReady } from "../knowledge/session-slow-bridge.js";

// P01：窗控叠层透明合成 + WCO 几何；全仓选择框垂直居中。判据见 v001-ux-repair spec §2 R1、§3 R2。
// Linux / 独立 Web 可运行；Windows 原生窗控命中见 tests/e2e/window-chrome.spec.ts。

const openTasks = (page: Page) =>
  page.getByRole("navigation", { name: "功能图标栏" }).getByRole("button", { name: "任务", exact: true }).click();

interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

const overlap = (a: Box, b: Box) =>
  Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) *
  Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));

/** 记录主进程对本窗口叠层的每次更新，建窗时的初值由 nativeTitleOptions 单测核对。 */
function trackOverlay(app: ElectronApplication) {
  return app.evaluate(({ BrowserWindow }) => {
    const win = BrowserWindow.getAllWindows()[0]!;
    const tracked = win as Electron.BrowserWindow & { overlayUpdates?: Electron.TitleBarOverlayOptions[] };
    tracked.overlayUpdates = [];
    const set = win.setTitleBarOverlay.bind(win);
    win.setTitleBarOverlay = (options) => {
      set(options);
      tracked.overlayUpdates!.push({ ...options });
    };
  });
}

const overlayUpdates = (app: ElectronApplication) =>
  app.evaluate(
    ({ BrowserWindow }) =>
      (
        BrowserWindow.getAllWindows()[0] as Electron.BrowserWindow & {
          overlayUpdates?: Electron.TitleBarOverlayOptions[];
        }
      ).overlayUpdates ?? [],
  );

/** 窗控热区（WCO 之外的右上角）与顶栏、下排标签栏控件的矩形交叠面积。 */
async function overlapAreas(page: Page) {
  return page.evaluate(() => {
    const wco = (
      navigator as Navigator & { windowControlsOverlay?: { visible: boolean; getTitlebarAreaRect(): DOMRect } }
    ).windowControlsOverlay;
    const area = wco?.visible ? wco.getTitlebarAreaRect() : null;
    const hot = area ? { left: area.x + area.width, right: innerWidth, top: 0, bottom: area.y + area.height } : null;
    const box = ({ left, right, top, bottom }: DOMRect) => ({ left, right, top, bottom });
    const controls = [
      ...document.querySelectorAll<HTMLElement>(
        '[data-testid="window-titlebar"] button, [data-testid="window-titlebar"] [role="button"], [data-testid="workbench-tabs"] button, [data-testid="workbench-tabs"] [role="tab"]',
      ),
    ].map((element) => ({
      name: element.getAttribute("aria-label") ?? element.textContent?.trim() ?? element.tagName,
      box: box(element.getBoundingClientRect()),
    }));
    const titlebar = document.querySelector<HTMLElement>('[data-testid="window-titlebar"]')!.getBoundingClientRect();
    return {
      visible: wco?.visible ?? false,
      area: area && { x: area.x, y: area.y, width: area.width, height: area.height },
      hot,
      controls,
      titlebarBottom: titlebar.bottom,
      viewport: innerWidth,
    };
  });
}

test("P01 模态窗控与两排操作的安全区", async () => {
  const { app, page, close } = await openApp({}, withPluginChoices({ safe: true }));
  try {
    await engineReady(page);
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setContentSize(1280, 800));
    await trackOverlay(app);
    await openTasks(page);

    for (const mode of ["dark", "light"] as const) {
      await page.emulateMedia({ colorScheme: mode });
      await expect(page.locator("html")).toHaveAttribute("data-mode", mode);
      // 叠层只换符号色，底色保持透明（由顶栏与 ::backdrop 合成）。
      await expect.poll(async () => (await overlayUpdates(app)).at(-1)?.color).toBe("#00000000");
    }

    const safe = await overlapAreas(page);
    if (safe.visible && safe.hot) {
      for (const control of safe.controls)
        expect(overlap(control.box, safe.hot), `${control.name} 与原生窗控热区交叠`).toBe(0);
      expect(safe.titlebarBottom).toBeGreaterThanOrEqual(safe.area!.y + safe.area!.height);
    }

    const trigger = page.getByTestId("task-new");
    await trigger.click();
    const editor = page.getByTestId("task-editor");
    await expect(editor).toBeVisible();
    // 原生 <dialog>.showModal()：背景惰性，::backdrop 铺满整个视口（含右上角窗控区）。
    const backdrop = await editor.evaluate((dialog) => {
      const style = getComputedStyle(dialog, "::backdrop");
      return {
        modal: dialog.matches(":modal"),
        position: style.position,
        inset: [style.top, style.right, style.bottom, style.left],
        alpha: Number(/rgba?\([^)]*?(?:,\s*|\/\s*)([\d.]+)\)$/.exec(style.backgroundColor)?.[1] ?? 1),
      };
    });
    expect(backdrop).toMatchObject({ modal: true, position: "fixed", inset: ["0px", "0px", "0px", "0px"] });
    expect(backdrop.alpha).toBeGreaterThan(0);
    const behind = await page.evaluate(() => {
      const button = document.querySelector<HTMLElement>('[data-testid="window-titlebar"] button')!;
      const { left, top, width, height } = button.getBoundingClientRect();
      return document.elementFromPoint(left + width / 2, top + height / 2) === button;
    });
    expect(behind, "模态打开时顶栏按钮不可被点击").toBe(false);
    expect((await overlayUpdates(app)).every((update) => update.color === "#00000000")).toBe(true);

    await page.keyboard.press("Escape");
    await expect(editor).toBeHidden();
    await expect(trigger).toBeFocused();
    const closed = await overlapAreas(page);
    if (closed.visible && closed.hot)
      for (const control of closed.controls) expect(overlap(control.box, closed.hot), control.name).toBe(0);
  } finally {
    await close();
  }
});

interface SelectMetrics {
  name: string;
  display: string;
  alignItems: string;
  paddingTop: number;
  paddingBottom: number;
  paddingInlineEnd: number;
  iconDisplay: string;
  iconMarginStart: string;
  height: number;
  midline: number;
  /** 边框盒内上下两侧到内容盒的真实距离（边框 + 内边距），居中要求二者相等。 */
  insetTop: number;
  insetBottom: number;
  width: number;
}

/** 共享层的关闭态规则读 computed style；文字与箭头的中线偏差由 Lead 在同倍率截图上量取。 */
function metrics(select: Locator): Promise<SelectMetrics> {
  return select.evaluate((element) => {
    const style = getComputedStyle(element);
    const icon = getComputedStyle(element, "::picker-icon");
    const { top, height } = element.getBoundingClientRect();
    return {
      name: element.getAttribute("aria-label") ?? element.getAttribute("name") ?? element.id,
      display: style.display,
      alignItems: style.alignItems,
      paddingTop: parseFloat(style.paddingTop),
      paddingBottom: parseFloat(style.paddingBottom),
      paddingInlineEnd: parseFloat(style.paddingInlineEnd),
      iconDisplay: icon.display,
      iconMarginStart: icon.marginInlineStart,
      height,
      midline: top + height / 2,
      insetTop: parseFloat(style.borderTopWidth) + parseFloat(style.paddingTop),
      insetBottom: parseFloat(style.borderBottomWidth) + parseFloat(style.paddingBottom),
      width: element.getBoundingClientRect().width,
    };
  });
}

test("P01 选择框中线、月年导航与原生回退", async ({ browserName: _browserName }, testInfo) => {
  const { page, close } = await openApp({}, withPluginChoices({ notes: true }));
  try {
    await engineReady(page);
    await openTasks(page);
    await page.getByTestId("task-new").click();
    const editor = page.getByTestId("task-editor");
    await expect(editor).toBeVisible();

    const supported = await page.evaluate(() => CSS.supports("appearance", "base-select"));
    const type = editor.getByTestId("task-type");
    const dropdowns = [type, ...(await editor.locator("select:visible").all())];
    for (const select of dropdowns) {
      const measured = await metrics(select);
      if (supported) {
        // customizable select：关闭态 flex 容器（Chromium 152 在 flex/grid 子项内把 inline-flex 化为 flex），块向居中，上下内边距对称，箭头贴末端，不再叠加原生的 25px 右留白。
        // getComputedStyle 把 margin-inline-start: auto 解析为像素值，故接受 "auto" 或非负像素。
        expect(measured, measured.name).toMatchObject({ alignItems: "center", paddingTop: 0, paddingBottom: 0 });
        expect(measured.display, measured.name).toMatch(/^(inline-)?flex$/);
        expect(measured.iconDisplay, measured.name).toMatch(/^(inline-)?flex$/);
        expect(
          measured.iconMarginStart === "auto" || parseFloat(measured.iconMarginStart) >= 0,
          `${measured.name} 箭头 margin-inline-start=${measured.iconMarginStart}`,
        ).toBe(true);
        expect(measured.paddingInlineEnd, measured.name).toBeLessThan(25);
      } else {
        expect(measured.paddingInlineEnd, measured.name).toBe(25);
      }
      expect(measured.height).toBeGreaterThanOrEqual(28);
      // 盒坐标居中：内容盒在边框盒内上下留白相等，文字与箭头（同在内容盒的块向居中 flex 行）因此落在边框盒中线。
      expect(measured.insetTop, measured.name).toBe(measured.insetBottom);
    }
    await testInfo.attach("select-closed", { body: await type.screenshot(), contentType: "image/png" });

    // 展开后选中值可识别，关闭后仍居中。
    await type.focus();
    await type.selectOption("agent");
    await expect(type).toHaveValue("agent");
    await expect(type).toBeFocused();

    // 日历月/年导航：专用 28px 行高，跨年选月后选日并返回表单。
    const due = editor.getByTestId("task-due");
    await calendarTrigger(due).click();
    const month = page.locator(".hu-date-navigation select.hu-date-month-picker");
    await expect(month).toBeVisible();
    await expect
      .poll(() => month.evaluate((element) => element.getBoundingClientRect().height))
      .toBeGreaterThanOrEqual(28);
    const nav = await month.evaluate((element) => {
      const style = getComputedStyle(element);
      return {
        alignItems: style.alignItems,
        paddingTop: parseFloat(style.paddingTop),
        paddingBottom: parseFloat(style.paddingBottom),
      };
    });
    if (supported) expect(nav).toMatchObject({ alignItems: "center", paddingTop: 0, paddingBottom: 0 });
    const yearOf = (select: Locator) =>
      select.evaluate((element) =>
        Number((element as HTMLSelectElement).selectedOptions[0]!.textContent!.match(/\d{4}/)![0]),
      );
    const currentYear = await yearOf(month);
    const lastOption = await month.evaluate(
      (element) => (element as HTMLSelectElement).options[(element as HTMLSelectElement).options.length - 1]!.value,
    );
    // 月份下拉只列出当前显示年份的 12 个月（React Aria CalendarMonthPicker），跨年只能靠「下个月」按钮：
    // 先选该年最后一个月，再翻到下一年，与运行日期（含 12 月）无关。
    await month.selectOption(lastOption);
    expect(await yearOf(month)).toBe(currentYear);
    await page.locator('.hu-date-navigation button[slot="next"]').click();
    const shownYear = await yearOf(month);
    expect(shownYear).toBe(currentYear + 1);
    await page.locator(".hu-date-day:not([data-outside-month])").nth(9).click();
    await expect(page.locator(".hu-date-navigation select.hu-date-month-picker")).toBeHidden();
    await expect(due.locator('[data-segment="year"]')).toHaveAttribute("aria-valuenow", String(shownYear));
    await page.keyboard.press("Escape");
    await expect(editor).toBeHidden();
    await page.getByTestId("task-new").click();
    await expect(type).toHaveValue("agent");
    await expect(due.locator('[data-segment="year"]')).toHaveAttribute("aria-valuenow", String(shownYear));
    await page.keyboard.press("Escape");
    await expect(editor).toBeHidden();

    // Enter the owner first so its lazy stylesheet has actually loaded.
    await page.getByTestId("rail-module-notes").click();
    await expect(page.getByTestId("notes-module")).toBeVisible();
    // 窄栏保留两个汉字的位置，文字与箭头的实际间距另由 narrow-note-mode 双端验证。
    const narrow = await page.evaluate(() => {
      const host = document.createElement("div");
      host.style.cssText =
        "container: notes-doc / inline-size; width: 300px; position: fixed; inset-block-start: 8px; inset-inline-start: 8px;";
      host.innerHTML =
        '<div class="notes-document-toolbar"><div class="notes-toolbar-mode-select"><select class="hu-select" data-control-size="compact" aria-label="窄容器模式"><option>编辑</option><option>预览</option></select></div></div>';
      document.body.append(host);
      const select = host.querySelector("select")!;
      const style = getComputedStyle(select);
      const box = select.getBoundingClientRect();
      const result = {
        display: style.display,
        alignItems: style.alignItems,
        unit: parseFloat(getComputedStyle(select.parentElement!).fontSize),
        width: box.width,
        height: box.height,
        insetTop: parseFloat(style.borderTopWidth) + parseFloat(style.paddingTop),
        insetBottom: parseFloat(style.borderBottomWidth) + parseFloat(style.paddingBottom),
        overflowX: select.scrollWidth - select.clientWidth,
      };
      host.remove();
      return result;
    });
    expect(narrow.display).not.toBe("none");
    expect(narrow.width).toBeCloseTo(44 + 2 * narrow.unit, 1);
    expect(narrow.overflowX).toBeLessThanOrEqual(1);
    expect(narrow.height).toBeGreaterThanOrEqual(28);
    expect(narrow.insetTop).toBe(narrow.insetBottom);
    if (supported) expect(narrow.alignItems).toBe("center");

    // 原生回退路径：强制回退到 appearance: auto，核对同一类名的选择框在表单中键盘改值、聚焦、提交。
    const submitted = await page.evaluate(() => {
      const form = document.createElement("form");
      form.innerHTML =
        '<select class="hu-select" style="appearance: auto" name="mode" aria-label="回退检查"><option value="a">甲</option><option value="b">乙</option><option value="c">丙</option></select>';
      document.body.append(form);
      const select = form.querySelector("select")!;
      select.focus();
      return { focused: document.activeElement === select, before: new FormData(form).get("mode") };
    });
    expect(submitted).toEqual({ focused: true, before: "a" });
    const fallback = page.getByLabel("回退检查");
    await fallback.press("ArrowDown");
    await expect(fallback).toHaveValue("b");
    expect(await fallback.evaluate((select) => new FormData(select.closest("form")!).get("mode"))).toBe("b");
  } finally {
    await close();
  }
});
