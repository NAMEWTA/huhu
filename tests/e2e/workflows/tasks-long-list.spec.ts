import { expect, test, type Locator, type Page } from "@playwright/test";
import { enterMotionModule } from "../helpers/ux-motion-journeys.js";
import { openUxMotionApp, readUxMotionCounts, uxMotionRecordCount } from "../helpers/ux-motion-vault.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

const activeView = '.tasks-views > [data-layer="active"]';
const openTask = '[data-testid="task-open"]';

function taskTitle(list: Locator, title: string) {
  return list.getByTestId("task-open").and(list.getByTitle(title, { exact: true }));
}

async function tabToAdjacentTitle(page: Page, expected: Locator, direction: "Tab" | "Shift+Tab") {
  for (let attempt = 0; attempt < 8; attempt++) {
    await page.keyboard.press(direction);
    if (await page.locator(`${openTask}:focus`).count()) break;
  }
  await expect(expected).toBeFocused();
}

async function wheelToEnd(page: Page, list: Locator) {
  await list.hover();
  await expect
    .poll(async () => {
      const { remaining, viewport } = await list.evaluate((element) => ({
        remaining: element.scrollHeight - element.clientHeight - element.scrollTop,
        viewport: element.clientHeight,
      }));
      if (remaining > 2) await page.mouse.wheel(0, remaining + viewport);
      return remaining;
    })
    .toBeLessThanOrEqual(2);
}

function rowGeometry(row: Locator) {
  return row.evaluate((element) => {
    const list = element.closest('[data-testid="task-list"]')!;
    const bounds = element.getBoundingClientRect();
    return { top: Math.round(bounds.top - list.getBoundingClientRect().top), height: Math.round(bounds.height) };
  });
}

async function chromiumAxNode(page: Page, selector: string) {
  const cdp = await page.context().newCDPSession(page);
  try {
    const { root } = await cdp.send("DOM.getDocument", { depth: 0 });
    const { nodeId } = await cdp.send("DOM.querySelector", { nodeId: root.nodeId, selector });
    expect(nodeId).toBeGreaterThan(0);
    const { nodes } = await cdp.send("Accessibility.getPartialAXTree", { nodeId, fetchRelatives: false });
    return nodes[0];
  } finally {
    await cdp.detach();
  }
}

test("UX06 千条任务在三种密度下可滚动、顺序键盘导航和批选", async () => {
  const testInfo = test.info();
  test.setTimeout(180_000);
  const { app, page, close } = await openUxMotionApp();
  try {
    const window = await app.browserWindow(page);
    await window.evaluate((native) => native.setContentSize(1280, 800));
    await engineReady(page);
    expect((await readUxMotionCounts(page)).tasks).toBe(uxMotionRecordCount);
    const pane = page.getByTestId("task-pane");
    const active = pane.locator(activeView);
    const list = active.locator('[data-testid="task-list"]:not(.tasks-folder-views > [data-layer="leaving"] *)');
    const titles = list.getByTestId("task-open");
    const detail = pane.getByTestId("task-detail");

    const calls: string[] = [];
    page.on("request", (request) => {
      if (request.method() !== "POST" || !request.url().endsWith("/api/v1/call")) return;
      const { capability } = request.postDataJSON() as { capability: string };
      if (capability.startsWith("tasks.")) calls.push(capability);
    });
    for (const density of ["compact", "default", "touch"] as const) {
      await test.step(density, async () => {
        await call(page, "settings.update", {
          patch: { appearance: { theme: "apple", mode: "light", motion: "reduced", fontSize: 14, density } },
        });
        calls.length = 0;
        await page.reload();
        await engineReady(page);
        await page.bringToFront();
        await expect(page.locator("html")).toHaveAttribute("data-density", density);
        await enterMotionModule(page, "任务");
        await expect(pane).toHaveAttribute("data-layout", "split");
        await expect(titles.first()).toBeInViewport();

        const boundary = await list.evaluate((scroll, titleSelector) => {
          const bottom = scroll.getBoundingClientRect().bottom;
          let previous = "";
          for (const title of scroll.querySelectorAll<HTMLButtonElement>(titleSelector)) {
            if (title.getBoundingClientRect().top >= bottom && previous) return { previous, next: title.title };
            previous = title.title;
          }
          throw new Error("千条任务列表未找到首屏边界的相邻标题");
        }, openTask);
        const previous = taskTitle(list, boundary.previous);
        const next = taskTitle(list, boundary.next);
        await expect(previous).toBeInViewport();
        await previous.evaluate((button) => button.focus({ preventScroll: true }));
        await expect(next).not.toBeInViewport();
        await tabToAdjacentTitle(page, next, "Tab");
        await expect(next).toBeInViewport();
        await tabToAdjacentTitle(page, previous, "Shift+Tab");

        const batches = list.locator(".tasks-next-row-batch");
        const beforeBatchBoundary = batches.first().getByTestId("task-open").last();
        const afterBatchBoundary = batches.nth(1).getByTestId("task-open").first();
        const boundaryTitle = await afterBatchBoundary.getAttribute("title");
        expect(boundaryTitle).toBeTruthy();
        const afterBoundaryAx = await chromiumAxNode(
          page,
          `${activeView} .tasks-next-row-batch + .tasks-next-row-batch ${openTask}`,
        );
        expect(afterBoundaryAx).toMatchObject({
          ignored: false,
          role: { value: "button" },
          name: { value: `打开任务 ${boundaryTitle}` },
        });

        await beforeBatchBoundary.evaluate((button) => {
          const scroll = button.closest('[data-testid="task-list"]')!;
          button.focus();
          scroll.scrollTop += button.getBoundingClientRect().bottom - scroll.getBoundingClientRect().bottom + 2;
        });
        await expect(beforeBatchBoundary).toBeInViewport();
        await tabToAdjacentTitle(page, afterBatchBoundary, "Tab");
        await expect(afterBatchBoundary).toBeInViewport();
        await tabToAdjacentTitle(page, beforeBatchBoundary, "Shift+Tab");

        await wheelToEnd(page, list);
        await expect
          .poll(() => list.evaluate((element) => element.scrollTop / element.clientHeight))
          .toBeGreaterThan(20);
        const tail = titles.last();
        const preceding = titles.nth(-2);
        await expect(tail).toBeInViewport();
        await expect(preceding).toBeInViewport();
        const title = await tail.getAttribute("title");
        const id = await tail.evaluate(
          (button) => button.closest<HTMLElement>('[data-testid="task-row"]')?.dataset["taskId"],
        );
        if (!title || !id) throw new Error("千条任务列表末项缺少标题或 ID");
        const rowSelector = `[data-testid="task-row"][data-task-id=${JSON.stringify(id)}]`;
        const row = list.locator(rowSelector);
        const beforeDetail = await rowGeometry(row);
        const initialLists = calls.filter((name) => name === "tasks.list").length;
        expect(initialLists).toBeGreaterThan(0);
        const beforeOpen = calls.length;
        expect(beforeDetail.height).toBeGreaterThan(0);

        await tail.focus();
        await page.keyboard.press("Enter");
        await expect(detail).toHaveAttribute("data-detail-task-id", id);
        await expect(tail).toHaveAttribute("aria-current", "true");
        const opened = calls.slice(beforeOpen);
        await test.info().attach("listed-task-" + density, {
          body: JSON.stringify({ id, initialLists, opened }),
          contentType: "application/json",
        });
        expect(opened).not.toContain("tasks.read");
        await expect.poll(() => rowGeometry(row)).toEqual(beforeDetail);
        await detail.getByTestId("detail-close").click();
        await expect(detail).toBeHidden();
        await expect(tail).toBeFocused();
        await expect.poll(() => rowGeometry(row)).toEqual(beforeDetail);
        await tabToAdjacentTitle(page, preceding, "Shift+Tab");
        await tabToAdjacentTitle(page, tail, "Tab");

        await page.getByTestId("task-nav").locator('[data-folder-id="@root"]').getByTestId("task-folder-link").click();
        await active.getByRole("button", { name: "批量选择", exact: true }).click();
        const checkboxName = `选择 ${title}`;
        const checkbox = row.getByRole("checkbox", { name: checkboxName, exact: true });
        await wheelToEnd(page, list);
        await expect(checkbox).toBeInViewport();
        const beforeBatch = await rowGeometry(row);
        await checkbox.focus();
        await page.keyboard.press("Space");
        await expect(checkbox).toBeChecked();
        await expect(active.getByTestId("task-page-title")).toHaveText("已选 1 项");
        await expect.poll(() => rowGeometry(row)).toEqual(beforeBatch);

        // Sample Chromium's own accessibility tree after input, outside UX12's performance recording.
        const activeRow = `${activeView} ${rowSelector}`;
        const buttonAx = await chromiumAxNode(page, `${activeRow} ${openTask}`);
        const checkboxAx = await chromiumAxNode(page, `${activeRow} input[type="checkbox"]`);
        expect(buttonAx).toMatchObject({
          ignored: false,
          role: { value: "button" },
          name: { value: `打开任务 ${title}` },
        });
        expect(checkboxAx).toMatchObject({
          ignored: false,
          role: { value: "checkbox" },
          name: { value: checkboxName },
        });
        const checked = checkboxAx?.properties?.find((property) => property.name === "checked")?.value.value;
        expect(checked).toBe("true");
        await testInfo.attach(`chromium-ax-${density}`, {
          body: JSON.stringify({ id, afterBoundary: afterBoundaryAx, button: buttonAx, checkbox: checkboxAx }, null, 2),
          contentType: "application/json",
        });

        await page.keyboard.press("Space");
        await expect(checkbox).not.toBeChecked();
        await expect.poll(() => rowGeometry(row)).toEqual(beforeBatch);
      });
    }
  } finally {
    await close();
  }
});
