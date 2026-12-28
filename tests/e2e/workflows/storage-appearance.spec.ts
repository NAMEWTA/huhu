import type { DashboardView } from "@huhu/contracts";
import { chromium, expect, test, type Browser, type Locator, type Page } from "@playwright/test";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { openOwnedApp, withPluginChoices } from "../helpers/launch.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import {
  expectWorkbenchAppearance,
  setWorkbenchAppearance,
  workbenchAppearanceSamples,
  type AppearanceSample,
} from "../helpers/workbench-appearance-matrix.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

test.use({ trace: "off", video: "off", screenshot: "off" });

const file = "普通资料库里的长中文文件名用来确认窄屏重排和焦点回读.md";
const original = "# 存储外观\n\n仅使用隔离测试资料库。\n";
type Measurements = Record<string, unknown>;

// The local tabs may scroll horizontally. The selected target
// must fit its actual scrollport and receive pointer events after scrolling.
async function reachable(control: Locator, label: string, results: Measurements) {
  await control.scrollIntoViewIfNeeded();
  await expect
    .poll(
      async () => {
        const value = await control.evaluate((node) => {
          const rect = node.getBoundingClientRect();
          // Inline paths can wrap. The bounding-box center can fall between lines.
          const fragments = [...node.getClientRects()].filter((box) => box.width && box.height);
          const hits = fragments.map((box) =>
            node.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)),
          );
          return {
            parent: node.parentElement!.getBoundingClientRect().toJSON(),
            control: rect.toJSON(),
            hit: hits.length > 0 && hits.every(Boolean),
            fragments: hits.length,
            pageOverflow: document.documentElement.scrollWidth - innerWidth,
          };
        });
        results[label] = value;
        return value.hit && value.pageOverflow <= 2;
      },
      { message: label },
    )
    .toBe(true);
  await expect(control, label).toBeInViewport({ ratio: 0.99 });
}

async function enter(page: Page, destination: string, toggle: string, drawer: string) {
  const entry = page.getByTestId(destination).filter({ visible: true });
  const button = page.getByTestId(toggle).filter({ visible: true });
  await expect(entry.or(button).first()).toBeVisible();
  if (!(await entry.isVisible())) await button.tap();
  await entry.tap();
  await expect(page.getByTestId(drawer)).toBeHidden();
}

async function inspectStorage(page: Page, sample: AppearanceSample, results: Measurements) {
  await enter(page, "settings-nav-data", "section-nav-button", "section-nav-drawer");
  const storage = page.getByTestId("settings-storage");
  await expect(storage).toBeVisible();
  await expectWorkbenchAppearance(page, sample);
  for (const [part, name] of [
    ["files", "文件结构"],
    ["index", "索引与恢复"],
    ["export", "导出与迁移"],
    ["rules", "存储规则"],
  ] as const) {
    const tab = storage.getByRole("tab", { name, exact: true });
    await reachable(tab, name + "分区", results);
    await tab.tap();
    await expect(tab).toHaveAttribute("aria-selected", "true");
    await expect(tab).toBeFocused();
    const pane = storage.locator(
      ':scope > .hu-crossfade:not([data-transition]) > [data-layer="active"][data-pane="' + part + '"]',
    );
    await expect(pane).toBeVisible();
    if (part === "files") {
      const row = pane.getByTestId("storage-file").filter({ hasText: file });
      await reachable(row, "长文件名", results);
      await row.tap();
      await expect(pane.getByTestId("storage-preview")).toContainText("仅使用隔离测试资料库");
      const origin = pane.locator("code[title]").filter({ hasText: file });
      await origin.focus();
      await expect(origin).toBeFocused();
      await reachable(origin, "预览路径", results);
      expect(await origin.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(2);
    } else if (part === "index") {
      await expect(pane.getByTestId("storage-pending-ops")).toBeVisible();
      const clear = pane.getByTestId("storage-index-clear");
      await expect(clear).toBeEnabled();
      await reachable(clear, "清除索引", results);
      await clear.press("Enter");
      const dialog = page.getByRole("dialog", { name: "清除搜索索引？", exact: true });
      const cancel = dialog.getByRole("button", { name: "取消", exact: true });
      await expect(cancel).toBeFocused();
      await reachable(dialog.getByRole("button", { name: "确认清除" }), "确认清除", results);
      await reachable(cancel, "取消清除", results);
      await cancel.tap();
      await expect(dialog).toBeHidden();
      await expect(clear).toBeFocused();
    } else if (part === "export") {
      await expect(pane).toContainText("SSH 主机配置和加密的凭据");
      await expect(pane).toContainText("包内没有 SSH 解锁密钥");
      await expect(pane).toContainText("持有原加密口令的人仍可解锁");
      await expect(pane).not.toContainText("本机备份会带走模块凭据");
      const filename = pane.getByTestId("package-filename");
      await reachable(filename, "下载文件名", results);
      await filename.fill("外观矩阵回读.zip");
      const download = pane.getByRole("button", { name: "下载到本机", exact: true });
      await expect(download).toBeEnabled();
      await reachable(download, "下载到本机", results);
      await reachable(pane.getByTestId("package-restore-name"), "导入目录名", results);
      await expect(pane.getByRole("button", { name: "导入到服务器新 Vault" })).toBeDisabled();
    } else {
      const rules = pane.getByTestId("storage-rules");
      await expect(rules).toContainText("恢复文件");
      const structure = await rules.evaluate((table) => {
        const columns = [...table.querySelectorAll("th")].map((th) => th.textContent);
        const stacked = getComputedStyle(table.querySelector("thead")!).display === "none";
        const rows = [...table.querySelectorAll("tbody tr")].map((row) => {
          const cells = [...row.querySelectorAll("td")];
          const style = getComputedStyle(row);
          return {
            available: row.clientWidth - parseFloat(style.paddingInlineStart) - parseFloat(style.paddingInlineEnd),
            labels: cells.flatMap((cell) =>
              [...cell.querySelectorAll("span")].filter((el) => el.clientWidth > 0).map((el) => el.textContent),
            ),
            widths: cells.map((cell) => cell.clientWidth),
            excess: Math.max(...cells.map((cell) => cell.scrollWidth - cell.clientWidth)),
          };
        });
        return { width: table.clientWidth, overflow: table.scrollWidth - table.clientWidth, stacked, columns, rows };
      });
      results["规则排列"] = structure;
      expect(structure.columns).toEqual(["类别", "例子", "位置", "可删除"]);
      if (sample.width <= 390) expect(structure.stacked).toBe(true);
      if (sample.width >= 1280) expect(structure.stacked).toBe(false);
      expect(structure.overflow).toBeLessThanOrEqual(1);
      for (const row of structure.rows) {
        expect(row.excess).toBeLessThanOrEqual(1);
        expect(row.labels).toEqual(structure.stacked ? structure.columns : []);
        if (structure.stacked) {
          expect(row.available).toBeGreaterThanOrEqual(structure.width * 0.8);
          for (const width of row.widths) expect(Math.abs(width - row.available)).toBeLessThanOrEqual(1);
        }
      }
      await reachable(rules.locator("code").filter({ hasText: ".huhu/operations/" }), "恢复文件路径", results);
      await reachable(rules.locator("tbody tr:last-child td:last-child"), "规则末格", results);
    }

    const geometry = await pane.evaluate((active) => {
      const region = active.closest<HTMLElement>('[data-settings-page] > [role="region"][tabindex="0"]')!;
      const box = active.closest<HTMLElement>(".shell-settings-content")!;
      const style = getComputedStyle(box);
      const stage = active.parentElement!;
      const content = active.querySelector(":scope > .hu-settings-stack") ?? active.firstElementChild!;
      const rect = (node: Element) => {
        const { x, y, width, height } = node.getBoundingClientRect();
        return { x, y, width, height };
      };
      return {
        allocation: box.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight),
        rem: parseFloat(getComputedStyle(document.documentElement).fontSize),
        scroll: rect(region),
        scrollTop: region.scrollTop,
        overflowY: getComputedStyle(region).overflowY,
        overflow: active.scrollWidth - active.clientWidth,
        containers: [stage.parentElement!, stage, active, content].map(rect),
        cards: [...active.querySelectorAll(".shell-storage-two-cards > section")].map(rect),
      };
    });
    results[name] = geometry;
    const { allocation, cards } = geometry;
    expect(allocation).toBeGreaterThan(200);
    expect(geometry.overflow).toBeLessThanOrEqual(2);
    expect(["auto", "scroll", "overlay"]).toContain(geometry.overflowY);
    for (const rect of geometry.containers) expect(Math.abs(rect.width - allocation), name).toBeLessThanOrEqual(2);
    if (part === "index") {
      expect(cards).toHaveLength(3);
      const [first, second, last] = cards;
      if (allocation > 40 * geometry.rem) {
        expect(Math.abs(first!.y - second!.y)).toBeLessThanOrEqual(2);
        expect(second!.x).toBeGreaterThan(first!.x + first!.width);
      } else {
        expect(second!.y).toBeGreaterThan(first!.y + first!.height - 1);
        expect(Math.abs(first!.width - allocation)).toBeLessThanOrEqual(2);
      }
      expect(Math.abs(first!.width - second!.width)).toBeLessThanOrEqual(2);
      expect(Math.abs(last!.width - allocation)).toBeLessThanOrEqual(2);
      expect(last!.y).toBeGreaterThan(second!.y + second!.height - 1);
    }
    if (part === "rules" && sample.width === 320) expect(geometry.scrollTop).toBeGreaterThan(0);
  }
}

async function inspectCard(page: Page, sample: AppearanceSample, results: Measurements) {
  await enter(page, "rail-module-home", "workbench-nav-button", "workbench-drawer");
  const board = page.getByTestId("home-dashboard");
  const customize = page.getByTestId("home-customize");
  await reachable(customize, "编辑看板", results);
  await customize.tap();
  await expectWorkbenchAppearance(page, sample);
  const trigger = board.locator(
    '.hu-dashboard-tile[data-instance-id="default-tasks"] [data-dashboard-settings-trigger]',
  );
  await reachable(trigger, "任务卡片设置", results);
  await trigger.tap();
  const dialog = page.getByTestId("home-dashboard-card-settings");
  const title = dialog.getByRole("textbox", { name: "卡片标题" });
  await expect(title).toBeFocused();
  await expect(dialog.locator("fieldset > legend")).toHaveText([
    "标题",
    "插件配置",
    "卡片尺寸",
    "常用操作",
    "移除实例",
  ]);
  await reachable(title, "卡片标题", results);
  await title.fill("仅在首页草稿中使用的长中文任务卡片标题");
  const remove = dialog.getByRole("button", { name: "移除卡片", exact: true });
  for (let step = 0; step < 32; step++) {
    if (await remove.evaluate((el) => el === document.activeElement)) break;
    await page.keyboard.press("Tab");
  }
  await expect(remove).toBeFocused();
  await expect(remove).toBeInViewport();
  await reachable(remove, "移除卡片", results);
  const layout = await dialog.evaluate((root) => {
    const body = root.querySelector<HTMLElement>(".hu-modal-body")!;
    const field = root.querySelector('input[aria-label="卡片标题"]')!.getBoundingClientRect();
    const common = root.querySelector('[data-testid="home-dashboard-card-common"]')!;
    const danger = root.querySelector('[data-testid="home-dashboard-card-danger"]')!.getBoundingClientRect();
    const actions = common.getBoundingClientRect();
    return {
      body: body.getBoundingClientRect().toJSON(),
      scrollTop: body.scrollTop,
      overflow: Math.max(body.scrollWidth - body.clientWidth, root.scrollWidth - root.clientWidth),
      gap: Math.min(actions.top - field.bottom, danger.top - actions.bottom),
      spacing: parseFloat(getComputedStyle(common).getPropertyValue("--space-3")),
    };
  });
  results["看板设置"] = layout;
  expect(layout.overflow).toBeLessThanOrEqual(1);
  expect(layout.spacing).toBeGreaterThan(0);
  expect(layout.gap + 0.5).toBeGreaterThanOrEqual(layout.spacing);
  if (sample.width === 320) expect(layout.scrollTop).toBeGreaterThan(0);
  const finish = dialog.getByRole("button", { name: "完成", exact: true });
  await expect(finish).toBeInViewport({ ratio: 0.99 });
  await reachable(finish, "完成", results);
  await finish.tap();
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
  await expect(board.getByTestId("home-dashboard-save")).toBeEnabled();
  const cancel = board.getByRole("button", { name: "取消编辑", exact: true });
  await reachable(cancel, "取消编辑", results);
  await cancel.tap();
  await expect(customize).toBeVisible();
}

test("B14 B15 受邀 Web 八组外观下触控存储四区与首页卡片设置，滚动、键盘回焦和取消回读", async () => {
  test.setTimeout(240_000);
  const desktop = await openOwnedApp(
    {},
    withPluginChoices({ tasks: true, notes: true }, (root) =>
      writeFileSync(join(root, file), original, { flag: "wx" }),
    ),
  );
  let browser: Browser | undefined;
  try {
    await engineReady(desktop.page);
    const access = await createWebAccess(desktop.page, await startLocalHost(desktop.page), "存储与看板外观");
    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage({ locale: "zh-CN", hasTouch: true, viewport: { width: 1440, height: 900 } });
    await connectWebWorkbench(page, access.link);
    expect(await page.evaluate(() => navigator.maxTouchPoints)).toBeGreaterThan(0);
    const fetchBoard = async () => (await call<DashboardView>(page, "home.dashboard.get", {})).board;
    const initial = await fetchBoard();
    const writes: string[] = [];
    page.on("request", (request) => {
      if (request.method() !== "POST" || !request.url().endsWith("/api/v1/call")) return;
      const { capability } = request.postDataJSON();
      if (["home.dashboard.update", "vault.clearIndex", "vault.reindex"].includes(capability)) writes.push(capability);
    });
    for (const sample of workbenchAppearanceSamples) {
      const { theme, mode, width, height, fontSize, density } = sample;
      await test.step(`${theme} ${mode} ${width}×${height} ${density} ${fontSize}px`, async () => {
        const results: Measurements = { sample };
        try {
          await setWorkbenchAppearance(page, sample);
          await inspectStorage(page, sample, results);
          await inspectCard(page, sample, results);
          expect(await fetchBoard()).toEqual(initial);
          expect(writes).toEqual([]);
          expect(readFileSync(join(desktop.vault, file), "utf8")).toBe(original);
        } finally {
          await test.info().attach(`storage-card-${theme}-${mode}.json`, {
            body: JSON.stringify(results),
            contentType: "application/json",
          });
        }
      });
    }
  } finally {
    await browser?.close();
    await desktop.close();
  }
});
