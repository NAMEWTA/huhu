import { openWorkspaceTool } from "../helpers/homecli-tools.js";
import { randomUUID } from "node:crypto";
import { mkdirSync, realpathSync, writeFileSync } from "node:fs";
import path from "node:path";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { startHcHistoryCore } from "../../../plugins/homecli/test/fixtures/hc-history-core.js";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

test.use({ trace: "off" });

const title = "本机测试记录";

async function withWorkbench(
  run: (owner: Page, core: Awaited<ReturnType<typeof startHcHistoryCore>>) => Promise<void>,
) {
  const claude = test.info().outputPath("claude");
  const core = await startHcHistoryCore();
  try {
    const desktop = await openApp(
      {
        CLAUDE_CONFIG_DIR: claude,
        HUHU_HOMECLI_CORE_ENDPOINT: core.endpoint,
        HUHU_HOMECLI_CORE_SESSION: "e2e-borrowed",
      },
      withPluginChoices({ homecli: true }, (vault) => {
        const cwd = realpathSync(vault);
        const bucket = path.join(claude, "projects", cwd.replace(/[^a-zA-Z0-9]/g, "-"));
        mkdirSync(bucket, { recursive: true });
        const sessionId = randomUUID();
        const entry = { type: "user", cwd, sessionId, message: { role: "user", content: title } };
        writeFileSync(path.join(bucket, `${sessionId}.jsonl`), JSON.stringify(entry) + "\n");
      }),
    );
    try {
      await engineReady(desktop.page);
      await run(desktop.page, core);
    } finally {
      await desktop.close();
    }
  } finally {
    await core.close();
  }
}

async function themeColor(page: Page, role: "--muted-bg" | "--hover" | "--selection") {
  return page.evaluate((role) => {
    const probe = document.createElement("span");
    probe.style.backgroundColor = `var(${role})`;
    document.body.append(probe);
    const color = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return color;
  }, role);
}

async function expectKeyboardFocus(target: Locator) {
  await expect(target).toBeFocused();
  expect(await target.evaluate((node) => node.matches(":focus-visible"))).toBe(true);
  await expect(target).toHaveCSS("outline-style", "solid");
  await expect(target).toHaveCSS("outline-width", "2px");
  const change = await target.page().addStyleTag({ content: ":root { --focus-width: 4px; }" });
  try {
    await expect(target).toHaveCSS("outline-width", "4px");
  } finally {
    await change.evaluate((style) => {
      if (!(style instanceof HTMLStyleElement)) throw new Error("焦点夹具样式元素身份无效");
      style.remove();
    });
  }
  await expect(target).toHaveCSS("outline-width", "2px");
}

async function expectTouchTarget(target: Locator) {
  await expect(target).toBeVisible();
  await target.scrollIntoViewIfNeeded();
  await expect
    .poll(() =>
      target.evaluate((node) => {
        const { width, height, left, top, right, bottom } = node.getBoundingClientRect();
        const hit = [left + 1, right - 1].every((x) =>
          [top + 1, bottom - 1].every((y) => node.contains(document.elementFromPoint(x, y))),
        );
        return { coarse: matchMedia("(pointer: coarse)").matches, fits: width >= 44 && height >= 44, hit };
      }),
    )
    .toEqual({ coarse: true, fits: true, hit: true });
}

function historyPanel(page: Page, machine: "本机" | "目标机") {
  return page
    .getByRole("tabpanel", { name: "历史", exact: true })
    .getByRole("region", { name: machine + "会话历史", exact: true })
    .and(page.getByTestId("homecli-history"));
}

async function checkHistory(page: Page, machine: "本机" | "目标机", text: string) {
  await openWorkspaceTool(page, "历史");
  const history = historyPanel(page, machine);
  const search = history.getByRole("searchbox", { name: "搜索会话历史" });
  const row = history.getByTestId("history-item").filter({ hasText: text });
  const view = row.locator("button[aria-expanded]");
  const pin = row.locator("button[aria-pressed]");
  const transcript = history.getByTestId("history-transcript");
  const hover = await themeColor(page, "--muted-bg");
  await expect(view).toHaveAttribute("aria-expanded", "false");
  await expect(pin).toBeEnabled();
  await expect(pin).toHaveAttribute("aria-pressed", "false");
  await search.focus();
  await search.hover();
  const coarse = await page.evaluate(() => matchMedia("(pointer: coarse)").matches);
  await expect(pin).toHaveCSS("opacity", coarse ? "1" : "0");
  await view.hover();
  await expect(row).toHaveCSS("background-color", hover);
  await expect(pin).toHaveCSS("opacity", "1");
  await search.hover();
  await expect(row).not.toHaveCSS("background-color", hover);
  await pin.press("Shift+Tab");
  await expectKeyboardFocus(view);
  await page.keyboard.press("Tab");
  await expectKeyboardFocus(pin);
  await expect(row).toHaveCSS("background-color", hover);
  await expect(pin).toHaveCSS("opacity", "1");
  await pin.press("Space");
  await expect(pin).toHaveAttribute("aria-pressed", "true");
  await expect(view).toHaveAttribute("aria-expanded", "false");
  await expect(transcript).toHaveCount(0);

  await view.press("Enter");
  await expect(transcript.getByTestId("transcript-message").first()).toContainText(text);
  await search.click();
  await expect(search).toBeFocused();
  await expect(view).toHaveAttribute("aria-expanded", "true");
  await expect(view).toHaveCSS("background-color", await themeColor(page, "--selection"));
  await expect(row).toHaveCSS("background-color", hover);
  await pin.click();
  await expect(pin).toHaveAttribute("aria-pressed", "false");
  await expect(transcript).toBeVisible();
  await view.click();
  await expect(view).toHaveAttribute("aria-expanded", "false");
  await expect(transcript).toHaveCount(0);
}

test("HomeCLI 本机与目标机历史行的悬停、焦点与独立固定，机器展开和相邻触控", async () => {
  test.setTimeout(120_000);
  await withWorkbench(async (page, core) => {
    await call(page, "homecli.machines.add", {
      id: `hc-terminal-${randomUUID()}`,
      target: { kind: "via", name: "box", command: "/fixture" },
      interactive: false,
    });
    await call(page, "homecli.workspaces.save", { machineId: "host-box", name: "目标项目", directory: "/srv/app" });
    await page.getByRole("button", { name: "HomeCLI", exact: true }).first().click();
    await checkHistory(page, "本机", title);
    const navigation = page.getByRole("complementary", { name: "Home CLI 导航" });
    const project = navigation.getByTestId("homecli-space-item").filter({ hasText: "目标项目" });
    await project.click();
    await expect(project).toHaveAttribute("aria-pressed", "true");
    await checkHistory(page, "目标机", "host-box 原句");

    core.machines.get("box")!.state = "disconnected";
    await navigation.getByRole("button", { name: "机器管理", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "机器管理" });
    const local = dialog.locator('[data-machine-id="local"]');
    const machine = dialog.locator('[data-machine-id="host-box"]');
    const summary = local.locator(".homecli-machine-summary button");
    const arrow = summary.locator(":scope > .hu-motion-chevron");
    const details = local.getByText(/服务版本 0\.1\.22/);
    await expect(summary).toContainText("本机终端服务");
    await expect(details).toBeHidden();
    await summary.hover();
    await expect(summary).toHaveCSS("background-color", await themeColor(page, "--hover"));
    await dialog.getByRole("button", { name: "添加机器" }).hover();
    await summary.press("Tab");
    await expect(local.getByRole("button", { name: "检测与更新" })).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expectKeyboardFocus(summary);
    await expect(arrow).toHaveCSS("rotate", "0deg");
    await summary.press("Enter");
    await expect(details).toBeVisible();
    await expect(summary).toHaveCSS("background-color", await themeColor(page, "--selection"));
    await expect(arrow).toHaveCSS("rotate", "90deg");
    await summary.press("Space");
    await expect(details).toBeHidden();
    await expect(arrow).toHaveCSS("rotate", "0deg");
    await summary.click();
    await expect(details).toBeVisible();
    const remoteSummary = machine.locator(".homecli-machine-summary button");
    await remoteSummary.click();
    await expect(remoteSummary).toHaveAttribute("aria-expanded", "true");
    await expect(machine.locator(".homecli-machine-details").getByText("/fixture", { exact: true })).toBeVisible();
    await expect(details).toBeHidden();

    const cdp = await page.context().newCDPSession(page);
    try {
      await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 1 });
      await expectTouchTarget(remoteSummary);
      const overview = machine.locator(".homecli-machine-overview");
      await expectTouchTarget(overview.getByRole("button", { name: "连接 box" }));
      await expectTouchTarget(overview.getByRole("button", { name: "检测与更新", exact: true }));
      await expectTouchTarget(
        machine.locator(".homecli-machine-details").getByRole("button", { name: "检测与更新", exact: true }),
      );
    } finally {
      await cdp.detach();
    }
  });
});

test.describe("HomeCLI 触屏", () => {
  test.use({ hasTouch: true, isMobile: true, locale: "zh-CN" });
  for (const width of [320, 390]) {
    test(`H5 ${width}px 历史查看、固定和设置页机器展开的实际命中`, async ({ page }) => {
      await withWorkbench(async (owner) => {
        const access = await createWebAccess(owner, await startLocalHost(owner), "HomeCLI 触控");
        await page.setViewportSize({ width, height: 844 });
        await connectWebWorkbench(page, access.link);
        await page.goto(new URL("/homecli", access.origin).href);
        await engineReady(page);
        expect(await page.evaluate(() => innerWidth)).toBe(width);
        await page.getByRole("button", { name: "工作区工具", exact: true }).tap();
        await page.getByRole("tab", { name: "历史", exact: true }).tap();
        const item = historyPanel(page, "本机").getByTestId("history-item").filter({ hasText: title });
        const view = item.getByTestId("history-view");
        const pin = item.getByTestId("history-pin");
        await expect(pin).toBeEnabled();
        await expect(pin).toHaveCSS("opacity", "1");
        await expectTouchTarget(view);
        await expectTouchTarget(pin);
        await pin.tap({ position: { x: 2, y: 2 } });
        await expect(pin).toHaveAttribute("aria-pressed", "true");
        await expect(view).toHaveAttribute("aria-expanded", "false");
        await view.tap();
        await expect(page.getByTestId("transcript-message").first()).toContainText(title);
        await expect(view).toHaveAttribute("aria-expanded", "true");

        await page.goto(new URL("/settings", access.origin).href);
        await engineReady(page);
        await page.getByTestId("section-nav-button").tap();
        const drawer = page.getByTestId("section-nav-drawer");
        await drawer.getByTestId("settings-nav-homecli").tap();
        await expect(drawer).toBeHidden();
        const local = page.getByTestId("homecli-settings").locator('[data-machine-id="local"]');
        const summary = local.locator(".homecli-machine-summary button");
        await expect(summary).toContainText("本机终端服务");
        await expect(summary).toHaveAttribute("aria-expanded", "false");
        await expectTouchTarget(summary);
        await summary.tap({ position: { x: 2, y: 2 } });
        await expect(local.getByText(/服务版本 0\.1\.22/)).toBeVisible();
        await summary.tap();
        await expect(summary).toHaveAttribute("aria-expanded", "false");
      });
    });
  }
});
