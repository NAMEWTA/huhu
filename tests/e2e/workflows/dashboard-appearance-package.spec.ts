import type { DashboardBoard, DashboardView } from "@huhu/contracts";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { openCandidateDesktop, withFixtureCleanup } from "../helpers/candidate-desktop.js";
import { disposeCandidate } from "../helpers/candidate-package.js";
import { call } from "../knowledge/session-slow-bridge.js";

// Exercise the shipped controls. Tab traversal is observed, not replaced by DOM focus().
async function tabTo(page: Page, target: Locator, backwards = false) {
  for (let count = 0; count < 120; count++) {
    if (await target.evaluate((element) => element === document.activeElement)) return count;
    await page.keyboard.press(backwards ? "Shift+Tab" : "Tab");
  }
  throw new Error("键盘未能到达看板控件");
}

test.afterAll(disposeCandidate);
test("候选看板：四主题明暗、减少动效、放大与键盘移动保存", async () => {
  test.skip(process.env["HUHU_DASHBOARD_APPEARANCE_ACCEPTANCE"] !== "1", "需要固定候选包与隔离环境");
  test.setTimeout(180_000);
  const { app, page, vault, close } = await openCandidateDesktop({
    identityAttachment: "dashboard-appearance-candidate",
    disableProviderDetection: true,
  });
  const evidence: object[] = [];
  const layoutFile = path.join(vault, ".huhu/home/widgets.json");
  await withFixtureCleanup(async () => {
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setSize(1600, 1000));
    for (const theme of ["claude", "apple", "notion", "vercel"]) {
      for (const [mode, label] of [
        ["light", "浅色"],
        ["dark", "深色"],
      ] as const) {
        await page.getByRole("button", { name: "设置", exact: true }).first().click();
        await page.getByTestId("settings-nav-appearance").click();
        await page.getByTestId(`theme-${theme}`).click();
        await page.getByRole("tab", { name: label, exact: true }).click();
        await page.getByRole("tab", { name: "减少", exact: true }).click();
        await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
        await expect(page.locator("html")).toHaveAttribute("data-mode", mode);
        await expect(page.locator("html")).toHaveAttribute("data-motion", "reduced");
        await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.webContents.setZoomFactor(1.25));
        await page.getByRole("button", { name: "huhu workbench 首页", exact: true }).click();
        const customize = page.getByTestId("home-customize");
        const enterTabs = await tabTo(page, customize);
        await page.keyboard.press("Enter");
        const card = page.locator('[data-instance-id="default-focus"]');
        const move = card.getByRole("button", { name: "移动 专注", exact: true });
        const moveTabs = await tabTo(page, move);
        await expect(move).toBeFocused();
        const before = await card.getAttribute("style");
        const { board: current } = await call<DashboardView>(page, "home.dashboard.get", {});
        const focus = current.layout.find(({ instanceId }) => instanceId === "default-focus");
        if (!focus) throw new Error("当前看板缺少专注卡片");
        await page.keyboard.press("ArrowDown");
        await expect(page.getByTestId("home-dashboard").getByRole("status")).toHaveText(
          `专注，第 ${focus.x + 1} 列，第 ${focus.y + 2} 行，${focus.w} × ${focus.h}。`,
        );
        await expect(card).not.toHaveAttribute("style", before ?? "");
        const save = page.getByTestId("home-dashboard-save");
        const saveTabs = await tabTo(page, save, true);
        await expect(save).toBeEnabled();
        await page.keyboard.press("Enter");
        await expect(page.getByTestId("home-dashboard").getByRole("status")).toContainText("布局已保存");
        await expect(page.getByTestId("home-dashboard").getByRole("alert")).toHaveCount(0);
        const board = JSON.parse(readFileSync(layoutFile, "utf8")) as DashboardBoard;
        const savedFocus = board.layout.find(({ instanceId }) => instanceId === "default-focus");
        expect(savedFocus).toEqual({ ...focus, y: focus.y + 1 });
        const appearance = JSON.parse(readFileSync(path.join(vault, ".huhu/settings.json"), "utf8")).appearance;
        expect(appearance).toMatchObject({ theme, mode, motion: "reduced" });
        const metrics = await page.getByTestId("home-dashboard").evaluate((element) => ({
          width: element.clientWidth,
          scrollWidth: element.scrollWidth,
          left: element.getBoundingClientRect().left,
          right: element.getBoundingClientRect().right,
          viewport: window.innerWidth,
          animationDuration: getComputedStyle(element).animationDuration,
          transitionDuration: getComputedStyle(element).transitionDuration,
        }));
        expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.width + 1);
        expect(metrics.left).toBeGreaterThanOrEqual(0);
        expect(metrics.right).toBeLessThanOrEqual(metrics.viewport + 1);
        expect(metrics.animationDuration.split(",").every((value) => parseFloat(value) <= 0.001)).toBe(true);
        expect(metrics.transitionDuration.split(",").every((value) => parseFloat(value) <= 0.001)).toBe(true);
        const screenshot = await app.evaluate(async ({ BrowserWindow }) =>
          (await BrowserWindow.getAllWindows()[0]!.webContents.capturePage()).toPNG().toString("base64"),
        );
        writeFileSync(test.info().outputPath(`${theme}-${mode}.png`), Buffer.from(screenshot, "base64"));
        evidence.push({ theme, mode, zoom: 1.25, enterTabs, moveTabs, saveTabs, placement: savedFocus, metrics });
      }
    }
    expect(evidence).toHaveLength(8);
    // A genuine failed read must still be visible and retry must restore the saved board.
    const savedStyle = await page.locator('[data-instance-id="default-focus"]').getAttribute("style");
    await page.route("**/api/v1/call", async (route) => {
      if (route.request().postDataJSON()?.capability !== "home.dashboard.get") return route.continue();
      await route.fulfill({
        json: { ok: false, error: { code: "INTERNAL", message: "fixture read failed", retryable: false } },
      });
    });
    await page.reload();
    await expect(page.getByTestId("home-dashboard").getByRole("alert")).toContainText("无法读取首页布局");
    await page.unroute("**/api/v1/call");
    await page.getByTestId("home-dashboard").getByRole("button", { name: "重试", exact: true }).click();
    await expect(page.getByTestId("home-dashboard").getByRole("alert")).toHaveCount(0);
    await expect(page.locator('[data-instance-id="default-focus"]')).toHaveAttribute("style", savedStyle ?? "");
    await test
      .info()
      .attach("dashboard-appearance-matrix", { contentType: "application/json", body: JSON.stringify(evidence) });
  }, [
    [
      "取消未提交布局",
      async () => {
        if (page.isClosed()) return;
        const cancel = page.getByRole("button", { name: "取消编辑", exact: true });
        if (await cancel.isVisible()) await cancel.click();
      },
    ],
    ["关闭候选桌面", close],
  ]);
});

// 候选包中的首页交互：目录翻卡（12）与单列长按排序（14）。只写不跑，由 Lead 按用例名在固定候选包上运行。
test("候选看板：卡片目录翻卡与单列长按排序、取消、保存失败重试和重开读回", async () => {
  test.skip(process.env["HUHU_DASHBOARD_APPEARANCE_ACCEPTANCE"] !== "1", "需要固定候选包与隔离环境");
  test.setTimeout(240_000);
  const { app, page, vault, close } = await openCandidateDesktop({
    identityAttachment: "dashboard-motion-candidate",
    disableProviderDetection: true,
  });
  const layoutFile = path.join(vault, ".huhu/home/widgets.json");
  const board = page.getByTestId("home-dashboard");
  const domOrder = () =>
    board
      .locator("[data-instance-id]")
      .evaluateAll((tiles) => tiles.map((tile) => tile.getAttribute("data-instance-id")));
  const savedOrder = () =>
    (JSON.parse(readFileSync(layoutFile, "utf8")).layout as { instanceId: string; x: number; y: number }[])
      .sort((a, b) => a.y - b.y || a.x - b.x)
      .map((item) => item.instanceId);
  const handle = (id: string) => board.locator(`[data-instance-id="${id}"] [data-sortable-handle]`);
  const lifted = board.locator("[data-sortable-lifted]");
  const status = board.getByRole("status");
  const initial = ["default-metrics", "default-tasks", "default-notes", "default-focus"];
  await withFixtureCleanup(async () => {
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setSize(1600, 1000));
    // 新 Vault 已打开首页，再次激活会收起设置页共用的侧栏。
    await expect.poll(domOrder).toEqual(initial);

    // 12：翻卡。触发器在两个面之外，焦点不随翻转移动；读屏只读当前面。
    await page.getByTestId("home-customize").click();
    await board.getByRole("button", { name: "添加卡片", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "添加卡片" });
    const focusCard = dialog.getByRole("article", { name: "专注", exact: true });
    const flip = focusCard.getByRole("button", { name: "查看 专注 的参数", exact: true });
    const inner = focusCard.locator(".hu-dashboard-flip-inner");
    const faces = focusCard.locator(".hu-dashboard-flip-face");
    await expect(flip).toHaveAttribute("aria-pressed", "false");
    await expect(faces.nth(0)).not.toHaveAttribute("inert", /.*/u);
    await expect(faces.nth(1)).toHaveAttribute("inert", /.*/u);
    await flip.focus();
    await page.keyboard.press("Space");
    await expect(flip).toHaveAttribute("aria-pressed", "true");
    await expect(flip).toBeFocused();
    await expect(faces.nth(1)).not.toHaveAttribute("inert", /.*/u);
    await expect(faces.nth(0)).toHaveAttribute("aria-hidden", "true");
    const back = faces.nth(1);
    await expect(back.locator("strong")).toHaveText("专注 · 参数");
    await expect(back).toContainText("推荐尺寸 3 × 2");
    await expect(back).toContainText("来源 工作台");
    await expect.poll(() => inner.evaluate((element) => getComputedStyle(element).transform)).not.toBe("none");
    // 再次激活返回；转动中途连按立即反向，最后一次点击决定朝向。
    await page.keyboard.press("Enter");
    await expect(flip).toHaveAttribute("aria-pressed", "false");
    await flip.click();
    await flip.click();
    await flip.click();
    await expect(flip).toHaveAttribute("aria-pressed", "true");
    await flip.click();
    await expect(flip).toHaveAttribute("aria-pressed", "false");
    await expect(flip).toBeFocused();
    // 翻到背面时，添加类生产操作仍然可达。
    await flip.click();
    await expect(focusCard.getByRole("button", { name: "已添加 专注", exact: true })).toBeDisabled();
    await expect(dialog.getByRole("button", { name: /^(添加|再添加一个) /u }).first()).toBeVisible();
    // 减少动效：不做 3D 旋转，两面直接切换。
    await dialog.getByRole("button", { name: "关闭", exact: true }).click();
    await page.getByRole("button", { name: "取消编辑", exact: true }).click();
    await page
      .getByRole("navigation", { name: "功能图标栏" })
      .getByRole("button", { name: "设置", exact: true })
      .click();
    await page.getByTestId("settings-nav-appearance").click();
    await page.getByRole("tab", { name: "减少", exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("data-motion", "reduced");
    await page.getByRole("button", { name: "huhu workbench 首页", exact: true }).click();
    await page.getByTestId("home-customize").click();
    await board.getByRole("button", { name: "添加卡片", exact: true }).click();
    await expect(focusCard).toHaveAttribute("data-reduced", "true");
    await flip.click();
    await expect(faces.nth(1)).not.toHaveAttribute("inert", /.*/u);
    await expect(inner).toHaveCSS("transform", "none");
    await expect(inner).toHaveCSS("transition-duration", /^0s$/u);
    await dialog.getByRole("button", { name: "关闭", exact: true }).click();
    await page.getByRole("button", { name: "取消编辑", exact: true }).click();

    // 14：单列编辑。用窗口最小宽度加页面缩放把看板容器收窄到单列。
    await app.evaluate(({ BrowserWindow }) => {
      const window = BrowserWindow.getAllWindows()[0]!;
      window.setSize(800, 900);
      window.webContents.setZoomFactor(1.5);
    });
    await expect(board.locator(".hu-dashboard-canvas")).toHaveAttribute("data-dashboard-narrow", "true");
    await page.getByTestId("home-customize").click();

    // 键盘、上/下移按钮得到同一份草稿顺序，焦点留在原控件。
    await handle("default-focus").focus();
    await page.keyboard.press("ArrowUp");
    await expect.poll(domOrder).toEqual(["default-metrics", "default-tasks", "default-focus", "default-notes"]);
    await expect(handle("default-focus")).toBeFocused();
    await board.getByRole("button", { name: "下移 专注", exact: true }).click();
    await expect.poll(domOrder).toEqual(initial);
    expect(existsSync(layoutFile)).toBe(false);

    // 鼠标在手柄上直接拖动：释放前真实顺序不变，释放后落到目标位。
    // 单列放大后，首页滚动区（约 377px）矮于「我的任务」顶边到笔记手柄的距离。拖动段临时加高窗口（宽度不变，仍为单列），
    // 再让目标卡片顶边落在滚动区顶部稍下方，起点手柄和落点同在视口内，真实指针事件才能送达；拖动后恢复原高度。
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setSize(800, 1200));
    await expect.poll(() => page.evaluate(() => window.innerHeight)).toBeGreaterThan(780);
    await expect(board.locator(".hu-dashboard-canvas")).toHaveAttribute("data-dashboard-narrow", "true");
    const box = async (id: string) => (await board.locator(`[data-instance-id="${id}"]`).boundingBox())!;
    // 拖到滚动区上缘会触发自动滚动，因此每次拖动前重新定位并量取起点与落点。
    const placeDrag = async () => {
      await board.locator('[data-instance-id="default-tasks"]').evaluate((element) => {
        element.scrollIntoView({ block: "start", behavior: "instant" });
        for (let node = element.parentElement; node; node = node.parentElement) {
          if (node.scrollHeight > node.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(node).overflowY)) {
            node.scrollTo({ top: node.scrollTop - 24, behavior: "instant" });
            break;
          }
        }
      });
      const grip = (await handle("default-notes").boundingBox())!;
      const target = await box("default-tasks");
      const viewportHeight = await page.evaluate(() => window.innerHeight);
      expect(target.y).toBeGreaterThan(0);
      expect(grip.y + grip.height).toBeLessThan(viewportHeight);
      return { grip, target };
    };
    let { grip, target } = await placeDrag();
    await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
    await page.mouse.down();
    await page.mouse.move(grip.x + grip.width / 2, grip.y - 20, { steps: 4 });
    await page.mouse.move(grip.x + grip.width / 2, target.y - 4, { steps: 8 });
    await expect(lifted).toHaveCount(1);
    expect(await domOrder()).toEqual(initial);
    // 拖动中 Esc：立即取消并恢复原顺序，之后释放也不写入草稿。
    await page.keyboard.press("Escape");
    await expect(lifted).toHaveCount(0);
    await page.mouse.up();
    expect(await domOrder()).toEqual(initial);

    ({ grip, target } = await placeDrag());
    await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
    await page.mouse.down();
    await page.mouse.move(grip.x + grip.width / 2, grip.y - 20, { steps: 4 });
    await page.mouse.move(grip.x + grip.width / 2, target.y - 4, { steps: 8 });
    await page.mouse.up();
    await expect.poll(domOrder).toEqual(["default-metrics", "default-notes", "default-tasks", "default-focus"]);
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setSize(800, 900));
    await expect.poll(() => page.evaluate(() => window.innerHeight)).toBe(600);

    // 触屏：长按手柄 280ms 才拾起；提前滑动取消并交还滚动；pointercancel 回位。
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: "touchStart" | "touchMove" | "touchEnd" | "touchCancel", x = 0, y = 0) =>
      cdp.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: type === "touchEnd" || type === "touchCancel" ? [] : [{ x, y }],
      });
    async function focusHandleCenter() {
      const focusHandle = handle("default-focus");
      await focusHandle.scrollIntoViewIfNeeded();
      const { x, y, width, height } = (await focusHandle.boundingBox())!;
      return { x: x + width / 2, y: y + height / 2 };
    }
    // 手柄在拾起前必须允许原生纵向滚动，而不是 touch-action: none。
    expect(await handle("default-focus").evaluate((element) => getComputedStyle(element).touchAction)).toBe("pan-y");
    const scrolled = () =>
      handle("default-focus").evaluate((element) => {
        let total = 0;
        for (let node: HTMLElement | null = element; node; node = node.parentElement) total += node.scrollTop;
        return {
          total,
          scrollable:
            [...document.querySelectorAll<HTMLElement>("*")].some(
              (node) =>
                node.contains(element) &&
                node.scrollHeight > node.clientHeight + 4 &&
                /auto|scroll/.test(getComputedStyle(node).overflowY),
            ) || document.documentElement.scrollHeight > window.innerHeight + 4,
        };
      });
    const start = await focusHandleCenter();
    const before = await scrolled();
    const direction = before.total > 4 ? 1 : -1;
    await touch("touchStart", start.x, start.y);
    await page.waitForTimeout(100);
    for (let step = 1; step <= 5; step++) await touch("touchMove", start.x, start.y + direction * step * 12);
    await page.waitForTimeout(400);
    await expect(lifted).toHaveCount(0);
    // 提前滑动交还了滚动：能滚动的页面里，滚动位置真的变了。
    if (before.scrollable) expect((await scrolled()).total).not.toBe(before.total);
    await touch("touchEnd");
    expect(await domOrder()).toEqual(["default-metrics", "default-notes", "default-tasks", "default-focus"]);

    const cancelled = await focusHandleCenter();
    await touch("touchStart", cancelled.x, cancelled.y);
    await page.waitForTimeout(350);
    await expect(lifted).toHaveCount(1);
    await touch("touchMove", cancelled.x, cancelled.y - 40);
    await touch("touchCancel");
    await expect(lifted).toHaveCount(0);
    expect(await domOrder()).toEqual(["default-metrics", "default-notes", "default-tasks", "default-focus"]);

    const dragged = await focusHandleCenter();
    await touch("touchStart", dragged.x, dragged.y);
    await page.waitForTimeout(350);
    await expect(lifted).toHaveCount(1);
    const tasksBox = await box("default-tasks");
    for (let step = 1; step <= 8; step++)
      await touch("touchMove", dragged.x, dragged.y + ((tasksBox.y - 4 - dragged.y) * step) / 8);
    await touch("touchEnd");
    await expect
      .poll(async () => {
        const order = await domOrder();
        return order.indexOf("default-focus") < order.indexOf("default-tasks") && order[0] === "default-metrics";
      })
      .toBe(true);

    // 取消编辑恢复初始顺序，且没有任何写入。
    await page.getByRole("button", { name: "取消编辑", exact: true }).click();
    await expect.poll(domOrder).toEqual(initial);
    expect(existsSync(layoutFile)).toBe(false);

    // 保存失败：草稿与顺序保留并提示可重试；重试只提交当前草稿。
    await page.getByTestId("home-customize").click();
    await handle("default-focus").focus();
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("ArrowUp");
    const draft = ["default-metrics", "default-focus", "default-tasks", "default-notes"];
    await expect.poll(domOrder).toEqual(draft);
    const submitted: string[][] = [];
    await page.route("**/api/v1/call", async (route) => {
      const request = route.request().postDataJSON() as {
        capability?: string;
        input?: { layout: { instanceId: string; x: number; y: number }[] };
      };
      if (request.capability !== "home.dashboard.update") return route.continue();
      submitted.push([...request.input!.layout].sort((a, b) => a.y - b.y || a.x - b.x).map((item) => item.instanceId));
      if (submitted.length === 1) {
        await route.fulfill({
          json: { ok: false, error: { code: "VALIDATION", message: "fixture write failed", retryable: true } },
        });
        return;
      }
      await route.continue();
    });
    await page.getByTestId("home-dashboard-save").click();
    await expect(status).toContainText("草稿仍在");
    await expect.poll(domOrder).toEqual(draft);
    expect(existsSync(layoutFile)).toBe(false);
    await page.getByTestId("home-dashboard-save").click();
    await expect(status).toContainText("布局已保存");
    expect(submitted).toEqual([draft, draft]);
    expect(savedOrder()).toEqual(draft);

    // 保存成功后重开：按实例 ID 读回同一顺序。
    await page.unroute("**/api/v1/call");
    await page.reload();
    await expect.poll(domOrder).toEqual(draft);
    await page.getByTestId("home-customize").click();
    await expect.poll(domOrder).toEqual(draft);
    expect(savedOrder()).toEqual(draft);
  }, [
    [
      "取消未提交布局",
      async () => {
        if (page.isClosed()) return;
        const cancel = page.getByRole("button", { name: "取消编辑", exact: true });
        if (await cancel.isVisible()) await cancel.click();
      },
    ],
    ["关闭候选桌面", close],
  ]);
});

test("B15 卡片设置分区与整板撤销：候选安装包", async () => {
  test.skip(process.env["HUHU_DASHBOARD_APPEARANCE_ACCEPTANCE"] !== "1", "需要固定候选包与隔离环境");
  test.setTimeout(180_000);
  const { cardSettingsJourney } = await import("../helpers/dashboard-card-settings.js");
  const { withPluginChoices } = await import("../helpers/launch.js");
  const { app, page, close } = await openCandidateDesktop({
    identityAttachment: "B15-dashboard-package-identity",
    prepareVault: withPluginChoices({ tasks: true, notes: true }),
  });
  try {
    await cardSettingsJourney(
      page,
      async (width, height) => {
        await app.evaluate(
          ({ BrowserWindow }, [width, height]) => {
            const win = BrowserWindow.getAllWindows()[0]!;
            win.setMinimumSize(320, 500);
            win.setContentSize(width, height);
          },
          [width, height] as const,
        );
        await expect.poll(() => page.evaluate(() => innerWidth)).toBe(width);
      },
      "候选包",
    );
  } finally {
    await close();
  }
});
