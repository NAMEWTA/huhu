import { cpSync, mkdtempDisposableSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test, type Locator, type Page } from "@playwright/test";
import type { TaskDto } from "../../../packages/contracts/src/index.js";
import { seedTaskRailVault } from "../../perf/scale-vault.js";
import { openOwnedApp, withPluginChoices } from "../helpers/launch.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

const activeView = '.tasks-views > [data-layer="active"]';
const activeList = '[data-testid="task-list"]:not(.tasks-folder-views > [data-layer="leaving"] *)';
const rowAt = (list: Locator, position: number) => list.locator(`[role="listitem"][aria-posinset="${position}"]`);
const titleAt = (list: Locator, position: number) =>
  list.locator(`[aria-posinset="${position}"]`).getByTestId("task-open");

/** Navigate by actual wheel input from the present visible window. The first
 * estimated jump can land beside the target because measured rows vary. Use
 * logical ordinals of physically visible rows, never mount/scroll a row using
 * product state or synthetic DOM events. */
async function wheelToRow(page: Page, list: Locator, position: number) {
  await list.hover();
  for (let i = 0; i < 8; i++) {
    const sample = await list.evaluate((scroll, target) => {
      const viewport = scroll.getBoundingClientRect();
      const rows = [...scroll.querySelectorAll<HTMLElement>('[role="listitem"][aria-posinset]')].map((row) => ({
        ordinal: Number(row.getAttribute("aria-posinset")),
        box: row.getBoundingClientRect(),
      }));
      const exact = rows.find(({ ordinal }) => ordinal === target);
      const visible = rows.filter(({ box }) => box.bottom > viewport.top && box.top < viewport.bottom);
      if (!visible.length) throw new Error("dependency rail has no physically visible row");
      const center = (viewport.top + viewport.bottom) / 2;
      const nearest = visible.reduce((a, b) => (Math.abs(a.ordinal - target) <= Math.abs(b.ordinal - target) ? a : b));
      const delta = exact
        ? (exact.box.top + exact.box.bottom) / 2 - center
        : (target - nearest.ordinal) * Math.max(58, nearest.box.height);
      return {
        delta,
        top: scroll.scrollTop,
        exactFits: exact && exact.box.top >= viewport.top && exact.box.bottom <= viewport.bottom,
      };
    }, position);
    if (sample.exactFits) break;
    await page.mouse.wheel(0, sample.delta);
    await expect.poll(() => list.evaluate((scroll) => scroll.scrollTop)).not.toBe(sample.top);
  }
  await expect(rowAt(list, position)).toBeInViewport({ ratio: 0.9 });
}

async function nativeGeometry(rail: Locator, position: number) {
  return rail.evaluate((element, target) => {
    const row = element.querySelector<HTMLElement>(`[aria-posinset="${target}"]`)!;
    const peer = element.querySelector<HTMLElement>(`[aria-posinset="${target - 1}"]`)!;
    const circle = row.querySelector(".hu-completion-indicator")!.getBoundingClientRect();
    const root = element.querySelector('[aria-posinset="1"] .hu-completion-indicator')!.getBoundingClientRect();
    const x = circle.left + circle.width / 2;
    const y = circle.top + circle.height / 2;
    const sourceX = root.left + root.width / 2;
    const paths = [...element.querySelectorAll<SVGPathElement>("svg.tasks-rail path.is-live")];
    const endpoints = paths.map((curve) => {
      const ctm = curve.getScreenCTM()!;
      return [
        curve.getPointAtLength(0).matrixTransform(ctm),
        curve.getPointAtLength(curve.getTotalLength()).matrixTransform(ctm),
      ] as const;
    });
    const tagLines = new Set(
      [...row.querySelectorAll('[data-testid="task-tag-badge"]')].map((tag) =>
        Math.round(tag.getBoundingClientRect().top),
      ),
    );
    return {
      endpoint: endpoints.some(([, end]) => Math.abs(end.x - x) < 1 && Math.abs(end.y - y) < 2),
      trunk: endpoints.some(
        ([start, end]) =>
          Math.abs(start.x - sourceX) < 1 && Math.abs(end.x - sourceX) < 1 && start.y <= y && y <= end.y,
      ),
      wraps: tagLines.size > 1,
      taller: row.getBoundingClientRect().height > peer.getBoundingClientRect().height + 4,
      visiblePaths: paths.length,
    };
  }, position);
}

async function tabAdjacent(page: Page, expected: Locator, direction: "Tab" | "Shift+Tab") {
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press(direction);
    if (await page.locator('[data-testid="task-open"]:focus').count()) break;
  }
  await expect(expected).toBeFocused();
}

test("A19 原生依赖轨道千条窗口、折行实际圆心、读屏和批选", async () => {
  test.setTimeout(180_000);
  using fixture = mkdtempDisposableSync(path.join(tmpdir(), "huhu-a19-rail-"));
  await seedTaskRailVault(fixture.path);
  const { app, page, close } = await openOwnedApp(
    {},
    withPluginChoices({ tasks: true }, (vault) => cpSync(fixture.path, vault, { recursive: true })),
  );
  try {
    const native = await app.browserWindow(page);
    await native.evaluate((window) => {
      window.setContentSize(1280, 800);
      if (!window.isVisible()) window.show();
      window.focus();
    });
    await engineReady(page);
    const projected = await call<TaskDto[]>(page, "tasks.list", { status: ["open"] });
    expect(projected).toHaveLength(1000);
    expect(new Set(projected.map((task) => task.id)).size).toBe(1000);
    const taskAt = (i: number) => projected.find((task) => task.title === `轨道 ${String(i).padStart(4, "0")}`)!;
    const source = taskAt(0);
    expect(source.prerequisiteIds).toEqual([]);
    for (let i = 1; i < 1000; i++) expect(taskAt(i).prerequisiteIds).toEqual([source.id]);
    expect(taskAt(500).tags).toHaveLength(14);
    await page
      .getByRole("navigation", { name: "功能图标栏" })
      .getByRole("button", { name: "任务", exact: true })
      .click();
    const active = page.locator(activeView);
    const list = active.locator(activeList);
    await page.getByTestId("task-nav").locator('[data-folder-id="@root"]').getByTestId("task-folder-link").click();
    const rail = list.getByTestId("task-rail-list");
    await expect(rail).toHaveAttribute("data-rail", "lines");
    expect(await rail.getByTestId("task-row").count()).toBeLessThan(40);
    await expect(rowAt(list, 1)).toBeInViewport();
    expect(await rail.locator("svg.tasks-rail path").count()).toBeLessThan(100);
    await expect(rowAt(list, 501)).toHaveCount(0);
    await wheelToRow(page, list, 501);
    await expect(titleAt(list, 501)).toHaveAttribute("title", taskAt(500).title);
    await expect(rowAt(list, 501)).toHaveAttribute("aria-setsize", "1000");
    await expect
      .poll(() => nativeGeometry(rail, 501))
      .toMatchObject({
        endpoint: true,
        trunk: true,
        wraps: true,
        taller: true,
      });
    const measured = await nativeGeometry(rail, 501);
    expect(measured.visiblePaths).toBeGreaterThan(0);
    expect(measured.visiblePaths).toBeLessThan(100);
    expect(await rail.getByTestId("task-row").count()).toBeLessThan(40);
    await test.info().attach("a19-middle-real-rail", { body: await page.screenshot(), contentType: "image/png" });

    const middle = titleAt(list, 501);
    await middle.focus();
    await tabAdjacent(page, titleAt(list, 502), "Tab");
    await tabAdjacent(page, middle, "Shift+Tab");
    const cdp = await page.context().newCDPSession(page);
    try {
      const { root } = await cdp.send("DOM.getDocument", { depth: 0 });
      const selector = `${activeView} [data-testid="task-rail-list"] [aria-posinset="501"]`;
      for (const [suffix, role, name] of [
        ["", "listitem", undefined],
        [' [data-testid="task-open"]', "button", `打开任务 ${taskAt(500).title}`],
      ] as const) {
        const { nodeId } = await cdp.send("DOM.querySelector", { nodeId: root.nodeId, selector: selector + suffix });
        expect(nodeId).toBeGreaterThan(0);
        const { nodes } = await cdp.send("Accessibility.getPartialAXTree", { nodeId, fetchRelatives: false });
        expect(nodes[0]).toMatchObject({
          ignored: false,
          role: { value: role },
          ...(name ? { name: { value: name } } : {}),
        });
      }
    } finally {
      await cdp.detach();
    }
    await page.keyboard.press("Enter");
    const detail = page.getByTestId("task-detail");
    await expect(detail).toHaveAttribute("data-detail-task-id", taskAt(500).id);
    await expect(middle).toHaveAttribute("aria-current", "true");
    await detail.getByTestId("detail-close").click();
    await expect(detail).toBeHidden();
    await expect(middle).toBeFocused();
    await expect.poll(async () => (await nativeGeometry(rail, 501)).endpoint).toBe(true);

    await wheelToRow(page, list, 1000);
    await expect(titleAt(list, 1000)).toHaveAttribute("title", taskAt(999).title);
    await expect(middle).toBeFocused();
    await expect(rowAt(list, 501)).toHaveCount(1);
    await expect(rowAt(list, 751)).toHaveCount(0);
    expect(await rail.getByTestId("task-row").count()).toBeLessThan(40);
    await active.getByRole("button", { name: "批量选择", exact: true }).click();
    await expect(list.locator("svg.tasks-rail")).toHaveCount(0);
    await wheelToRow(page, list, 501);
    const checkbox = rowAt(list, 501).getByRole("checkbox", { name: `选择 ${taskAt(500).title}`, exact: true });
    await checkbox.focus();
    await page.keyboard.press("Space");
    await expect(checkbox).toBeChecked();
    await expect(active.getByTestId("task-page-title")).toHaveText("已选 1 项");
    await wheelToRow(page, list, 1000);
    await expect(checkbox).toBeFocused();
    await expect(checkbox).toBeChecked();
    await expect(rowAt(list, 751)).toHaveCount(0);
    expect(await list.getByTestId("task-row").count()).toBeLessThan(40);
    await page.keyboard.press("Space");
    await expect(checkbox).not.toBeChecked();
    expect(await call<TaskDto[]>(page, "tasks.list", { status: ["open"] })).toHaveLength(1000);
  } finally {
    await close();
  }
});
