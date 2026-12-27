import { expect, test, type Locator } from "@playwright/test";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { treeItem, treeSettled } from "../helpers/tree.js";
import { engineReady } from "../knowledge/session-slow-bridge.js";
import { sshSetting } from "../ssh/workbench.js";

test("T3 共享控件容器断点、焦点与粗指针命中", async () => {
  const { app, page, close } = await openApp({}, withPluginChoices({ ssh: true }));
  try {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await engineReady(page);
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setContentSize(1280, 800));
    const coarse = await page.evaluate(() => matchMedia("(pointer: coarse)").matches);
    const rail = page.getByRole("navigation", { name: "功能图标栏" });
    await rail.getByRole("button", { name: "远程连接", exact: true }).click();
    await sshSetting(page, "分组管理");
    const directory = page.getByRole("region", { name: "SSH 主机目录", exact: true });
    const rows = directory.locator(".ssh-directory-controls");
    const input = directory.getByTestId("ssh-directory-search");
    const search = directory.locator(".hu-search-box").filter({ has: page.getByTestId("ssh-directory-search") });
    const select = directory.getByRole("combobox", { name: "按主机分组筛选" });
    const create = directory.getByRole("button", { name: "新建分组", exact: true });
    await expect(create).toBeEnabled();

    // Use the live controls while independently varying the allocation from their enclosing layout.
    for (const width of [819, 820]) {
      await rows.evaluateAll((elements, size) => {
        for (const row of elements) {
          const toolbar = row as HTMLElement;
          toolbar.dataset.controlToolbar = "";
          toolbar.style.inlineSize = `${size}px`;
        }
      }, width);
      for (const field of [search, select]) await expect(field).toHaveCSS("height", coarse ? "44px" : "32px");
      await expect(create).toHaveCSS("height", coarse ? "44px" : "30px");
      await expect(search.locator(":scope > svg")).toHaveCSS("width", "16px");
    }
    const root = page.locator("html");
    const priorDensity = await root.getAttribute("data-density");
    await root.evaluate((element) => element.setAttribute("data-density", "compact"));
    for (const field of [search, select]) await expect(field).toHaveCSS("height", coarse ? "44px" : "30px");
    await expect(create).toHaveCSS("height", coarse ? "44px" : "28px");
    await root.evaluate((element) => element.setAttribute("data-density", "touch"));
    for (const control of [search, input, select, create]) await expect(control).toHaveCSS("height", "44px");
    await expect(search.locator(":scope > svg")).toHaveCSS("width", "16px");
    await root.evaluate((element, value) => {
      if (value === null) element.removeAttribute("data-density");
      else element.setAttribute("data-density", value);
    }, priorDensity);
    await input.fill("待清除");
    await input.press("Tab");
    const clear = search.getByRole("button", { name: "清空搜索" });
    await expect(clear).toBeFocused();
    await expect(clear).toHaveCSS("outline-width", "2px");
    await expect(clear).toHaveCSS("outline-offset", "-2px");
    await clear.press("Enter");
    await expect(input).toBeFocused();
    await expect(input).toHaveValue("");
    const heading = directory.getByRole("heading", { name: "分组管理", exact: true });
    await heading.evaluate((element) => {
      element.setAttribute("tabindex", "-1");
      (element as HTMLElement).focus();
    });
    await expect(heading).toBeFocused();
    await expect(heading).toHaveCSS("outline-style", "none");

    await create.hover();
    await page.mouse.down();
    await expect(create).toHaveCSS("scale", "none");
    await expect(create).toHaveCSS("height", coarse ? "44px" : "30px");
    await expect(create).toHaveCSS("transform", "none");
    await page.mouse.move(1, 1);
    await page.mouse.up();
    await expect(page.getByRole("dialog")).toHaveCount(0);

    const strip = page.getByTestId("workbench-tabs");
    const layout = strip.getByRole("button", { name: "标签排列", exact: true });
    const menu = page.getByRole("menu", { name: "标签排列" });
    await layout.hover();
    await page.mouse.down();
    await expect(layout).toHaveCSS("scale", "none");
    await expect(layout).toHaveCSS("transform", "none");
    await page.mouse.up();
    await expect(menu).toBeVisible();
    await page.keyboard.press("Escape");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await create.hover();
    await page.mouse.down();
    await expect(create).toHaveCSS("scale", "none");
    await page.mouse.move(1, 1);
    await page.mouse.up();
    const cdp = await page.context().newCDPSession(page);
    try {
      await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 1 });
      await expect.poll(() => page.evaluate(() => matchMedia("(pointer: coarse)").matches)).toBe(true);
      await expect(strip).toHaveCount(1);
      await expect(page.locator(".shell-title-tabs > .hu-tabstrip").and(strip)).toBeVisible();
      await expect(strip).toHaveCSS("padding-block-start", "1px");
      await expect(strip).toHaveCSS("padding-block-end", "1px");
      await expect(layout).toHaveCSS("height", "44px");
      await expect(layout).toHaveCSS("width", "44px");
      expect(await layout.evaluate((control) => getComputedStyle(control, "::before").blockSize)).toBe("28px");
      const hit = await layout.evaluate((control) => {
        const { x, y, width, height } = control.getBoundingClientRect();
        const points = [-21, 0, 21].flatMap((dx) =>
          [-21, 0, 21].map((dy) => ({ x: x + width / 2 + dx, y: y + height / 2 + dy })),
        );
        return {
          points,
          allPointsReachControl: points.every(
            (point) => document.elementFromPoint(point.x, point.y)?.closest("button") === control,
          ),
        };
      });
      expect(hit.allPointsReachControl).toBe(true);
      const adjacent = strip.getByRole("button", { name: "打开功能标签", exact: true });
      const targets = await Promise.all([layout.boundingBox(), adjacent.boundingBox()]);
      expect(
        Math.abs(targets[1]!.x + targets[1]!.width / 2 - (targets[0]!.x + targets[0]!.width / 2)),
      ).toBeGreaterThanOrEqual(44);
      const tapPoint = hit.points[0]!;
      const trace = await layout.evaluateHandle((button) => {
        const events: { type: string; target: string | null; pointerType: string | null }[] = [];
        const previousExpanded: (string | null)[] = [];
        const listeners = new AbortController();
        const observer = new MutationObserver((records) =>
          previousExpanded.push(...records.map((record) => record.oldValue)),
        );
        observer.observe(button, { attributes: true, attributeFilter: ["aria-expanded"], attributeOldValue: true });
        function record(event: Event) {
          const target = event.target instanceof Element ? (event.target.closest("button") ?? event.target) : null;
          events.push({
            type: event.type,
            target: target?.getAttribute("aria-label") ?? target?.tagName ?? null,
            pointerType: event instanceof PointerEvent ? event.pointerType : null,
          });
        }
        for (const type of [
          "pointerdown",
          "touchstart",
          "pointerup",
          "touchend",
          "pointercancel",
          "touchcancel",
          "click",
        ]) {
          document.addEventListener(type, record, { capture: true, passive: true, signal: listeners.signal });
        }
        return {
          result: () => ({
            events,
            previousExpanded,
            expanded: button.getAttribute("aria-expanded"),
            devicePixelRatio,
            viewportScale: visualViewport?.scale,
          }),
          stop: () => {
            listeners.abort();
            observer.disconnect();
          },
        };
      });
      try {
        await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [tapPoint] });
        await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
        await expect(layout).toHaveAttribute("aria-expanded", "true");
        await expect(menu).toBeVisible();
        await expect(page.getByTestId("search-toggle")).toHaveAttribute("aria-expanded", "false");
      } catch (error) {
        const result = await trace.evaluate((probe) => probe.result());
        await test.info().attach("标签排列触摸事件", {
          body: JSON.stringify({ tapPoint, ...result }, null, 2),
          contentType: "application/json",
        });
        throw error;
      } finally {
        await trace.evaluate((probe) => probe.stop());
        await trace.dispose();
      }
      await page.keyboard.press("Escape");
      await expect(layout).toBeFocused();
    } finally {
      await cdp.detach();
    }
  } finally {
    await close();
  }
});

test("T3 标签关闭槽、390px 滚入与取消归焦", async () => {
  const names = ["左边", "编辑中的长标题用来检查超出时只截断文字", "右边"];
  const dirty = names[1]!;
  const original = "# 原始内容\n\n保留这行\n";
  const change = "暂存中的手动草稿";
  const { app, page, vault, close } = await openApp({}, (vault) => {
    for (const name of names) writeFileSync(path.join(vault, `${name}.md`), original);
  });
  try {
    await engineReady(page);
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setContentSize(1280, 800));
    const rail = page.getByRole("navigation", { name: "功能图标栏" });
    await rail.getByRole("button", { name: "设置", exact: true }).click();
    await page.getByTestId("settings-nav-editor").click();
    const autosave = page.getByRole("switch", { name: "自动保存" });
    if (await autosave.isChecked()) await autosave.click();
    await expect(autosave).not.toBeChecked();
    await rail.getByRole("button", { name: "知识库", exact: true }).click();
    await treeSettled(page);
    for (const name of names) await treeItem(page, name).click();

    const tabs = page.getByTestId("document-tabs");
    const edited = page.getByRole("tab", { name: dirty, exact: true });
    const editedTab = tabs.locator(edited);
    const next = tabs.getByRole("tab", { name: names[2]!, exact: true });
    const layout = tabs.getByRole("button", { name: "标签排列", exact: true });
    await layout.click();
    await page.getByRole("menuitemradio", { name: /^单行/ }).click();
    await editedTab.click();
    await expect(editedTab).toHaveAttribute("aria-selected", "true");
    const editor = page.getByTestId("markdown-editor").locator(".ProseMirror");
    await editor.getByText("保留这行", { exact: true }).click();
    await page.keyboard.press("End");
    await page.keyboard.insertText(change);
    await expect(editor).toContainText(change);
    await expect(page.getByTestId("save-state")).toHaveText("未保存修改");
    await next.click();
    await expect(next).toHaveAttribute("aria-selected", "true");
    await editedTab.click();
    // 手动保存的笔记切出时停放草稿，切回后从恢复入口继续编辑。
    await page.getByTestId("note-draft-restore").click();
    await expect(editor).toContainText(change);
    expect(readFileSync(path.join(vault, `${dirty}.md`), "utf8")).toBe(original);

    await page.setViewportSize({ width: 390, height: 800 });
    await expect.poll(() => page.evaluate(() => innerWidth)).toBe(390);
    await expect(editedTab).toHaveAttribute("aria-selected", "true");
    const item = tabs.locator(".hu-tabstrip-item").filter({ has: edited });
    const closeTab = item.getByRole("button", { name: `关闭 ${dirty}`, exact: true });
    await expect
      .poll(() =>
        item.evaluate((selected) => {
          const list = selected.closest(".hu-tabstrip-list")!.getBoundingClientRect();
          const bounds = selected.getBoundingClientRect();
          const slot = selected.querySelector(".hu-tabstrip-close")!.getBoundingClientRect();
          return (
            bounds.left >= list.left - 1 &&
            bounds.right <= list.right + 1 &&
            slot.left >= bounds.left &&
            slot.right <= bounds.right &&
            slot.bottom <= bounds.bottom
          );
        }),
      )
      .toBe(true);
    const bounds = await item.boundingBox();
    await item.hover();
    expect(await item.boundingBox()).toEqual(bounds);
    await expect(closeTab.locator("svg")).toHaveCSS("opacity", "1");
    await closeTab.click();
    const confirm = page.getByRole("dialog", { name: `关闭「${dirty}」？`, exact: true });
    const cancel = confirm.getByRole("button", { name: "取消", exact: true });
    await expect(cancel).toBeFocused();
    await cancel.click();
    await expect(confirm).toBeHidden();
    await expect(closeTab).toBeFocused();
    await expect(editor).toContainText(change);
    await closeTab.click();
    await confirm.getByRole("button", { name: "关闭", exact: true }).last().click();
    await expect(editedTab).toHaveCount(0);
    await expect(next).toBeFocused();
  } finally {
    await close();
  }
});

test("P7 工作台普通、图标和微型操作分档，按压只缩图形，触摸保持九点命中", async () => {
  const { page, close } = await openApp({}, withPluginChoices({ notes: true, automations: true }));
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
    await engineReady(page);
    const coarse = await page.evaluate(() => matchMedia("(pointer: coarse)").matches);
    const home = page.getByTestId("home-module");
    const edit = home.getByTestId("home-customize");
    await expect(page.getByTestId("global-create")).toBeEnabled();
    await expect(edit).toBeEnabled();
    await expect(edit).toHaveCSS("height", coarse ? "44px" : "30px");
    await expect(edit.locator("svg")).toHaveCSS("width", "15px");
    const closeWelcome = home.getByRole("button", { name: "关闭欢迎卡片" });
    await expect(closeWelcome).toHaveCSS("height", coarse ? "44px" : "24px");
    await expect(closeWelcome.locator("svg")).toHaveCSS("width", "13px");
    // Task quick-add uses an icon button. The plan header has a labelled primary with an icon.
    await page.getByTestId("rail-module-automations").click();
    const create = page.getByTestId("plan-directory").getByRole("button", { name: "新建计划", exact: true });
    await expect(create).toBeEnabled();
    await expect(create).toHaveCSS("background-color", "rgb(169, 88, 62)");
    await create.hover();
    const hover = await create.evaluate((button) => getComputedStyle(button).getPropertyValue("--accent-hover").trim());
    const pressed = await create.evaluate((button) =>
      getComputedStyle(button).getPropertyValue("--accent-pressed").trim(),
    );
    const rgb = (hex: string) => `rgb(${[1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16)).join(", ")})`;
    await expect(create).toHaveCSS("background-color", rgb(hover));
    const box = await create.boundingBox();
    await page.mouse.down();
    await expect(create).toHaveCSS("background-color", rgb(pressed));
    await expect(create.locator("svg")).toHaveCSS("scale", "0.86");
    expect(await create.boundingBox()).toEqual(box);
    await page.mouse.move(1, 1);
    await page.mouse.up();
    const checkTouch = async (button: Locator) => {
      await expect(button).toHaveCSS("height", "44px");
      await button.scrollIntoViewIfNeeded();
      await expect
        .poll(() =>
          button.evaluate((node) => {
            const rect = node.getBoundingClientRect();
            return (
              rect.width >= 44 &&
              [rect.left + 1, rect.left + rect.width / 2, rect.right - 1].every((x) =>
                [rect.top + 1, rect.top + rect.height / 2, rect.bottom - 1].every((y) =>
                  node.contains(document.elementFromPoint(x, y)),
                ),
              )
            );
          }),
        )
        .toBe(true);
    };
    const root = page.locator("html");
    const density = await root.getAttribute("data-density");
    await root.evaluate((element) => element.setAttribute("data-density", "touch"));
    await checkTouch(create);
    await page.getByTestId("rail-module-home").click();
    await checkTouch(closeWelcome);
    await root.evaluate(
      (element, value) =>
        value === null ? element.removeAttribute("data-density") : element.setAttribute("data-density", value),
      density,
    );
    await edit.click();
    const micro = home.locator("[data-dashboard-drag]").first();
    await expect(micro).toHaveCSS("height", coarse ? "44px" : "24px");
    await expect(micro.locator("svg")).toHaveCSS("width", "13px");
    await root.evaluate((element) => element.setAttribute("data-density", "touch"));
    await checkTouch(micro);
  } finally {
    await close();
  }
});
