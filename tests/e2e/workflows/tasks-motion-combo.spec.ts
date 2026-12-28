import { chromium, expect, test, type Browser, type Locator, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import {
  DOMAIN_AUTOMATION_ACTIONS,
  type OwnedAutomationPlan,
  type PlanRef,
  type TaskDto,
  type TaskFolderTree,
  type TaskFolderWriteResult,
} from "../../../packages/contracts/src/index.js";
import { calendarTrigger, expectDate, expectTime, fillDate, fillTime } from "../helpers/date-fields.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { openApp, openOwnedApp, stubSystemTrash, withPluginChoices } from "../helpers/launch.js";
import { openModuleFromDrawer } from "../helpers/workbench-navigation.js";
import { measureTimeArc } from "./time-arc-cost.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

async function expectCentered(dialog: Locator) {
  await expect(dialog).toBeVisible();
  await expect
    .poll(() =>
      dialog.evaluate((element) => {
        const box = element.getBoundingClientRect();
        return (
          element.matches(":modal") &&
          Math.abs(box.x + box.width / 2 - innerWidth / 2) <= 2 &&
          Math.abs(box.y + box.height / 2 - innerHeight / 2) <= 2
        );
      }),
    )
    .toBe(true);
}

test("阶段一组合：Tasks 窄屏转场、筛选、跨夹删除收行与新建待办即时入列", async ({
  browserName: _browserName,
}, testInfo) => {
  test.setTimeout(120_000);
  const { app, page, vault, close } = await openApp({}, withPluginChoices({ homecli: true }));
  try {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await engineReady(page);
    await call(page, "settings.update", { patch: { appearance: { motion: "system" } } });
    await app.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows()[0]!;
      win.setMinimumSize(640, 720);
      win.setContentSize(640, 720);
    });
    const trash = path.join(vault, ".huhu", "stage1-trash-fixture");
    await stubSystemTrash(app, trash);
    const folder = async (name: string) =>
      (await call<TaskFolderWriteResult>(page, "tasks.folders.create", { name, parentId: null })).folder;
    const remove = await folder("临时准备");
    const keep = await folder("正式交付");
    const create = (title: string, folderId: string, prerequisiteIds: string[] = []) =>
      call<TaskDto>(page, "tasks.create", { title, folderId, prerequisiteIds });
    const doomed = await create("临时准备原行", remove.id);
    const dependent = await create("待解锁的交付", keep.id, [doomed.id]);
    const retained = await create("保留的交付", keep.id);
    const [space] = await call<{ id: string }[]>(page, "homecli.workspaces.local.list", {});
    const agent = await call<TaskDto>(page, "tasks.agent.create", {
      title: "完成人工验收的 Agent 待办",
      body: "用于窄屏详情往返的历史项",
      folderId: keep.id,
      execution: { provider: "codex", spaceId: space!.id, target: { mode: "new" } },
    });
    const complete = (task: TaskDto) =>
      call(page, "tasks.setStatus", { id: task.id, expectedVersion: task.version, status: "completed" });
    await complete(agent);
    // 完成时间精确到秒，同秒按 ID 排序；跨过一秒，Agent 项稳定排在已完成列表底部。
    await page.waitForTimeout(1_100);
    for (let index = 1; index <= 14; index++) await complete(await create(`完成历史 ${index}`, keep.id));

    const enter = (name: string) => openModuleFromDrawer(page, name);
    await enter("任务");
    const workspace = page.getByTestId("task-workspace");
    await expect(workspace).toHaveAttribute("data-tier", "narrow");
    expect(await workspace.evaluate((element) => element.clientWidth)).toBeLessThan(680);
    const active = workspace.locator('.tasks-views > [data-layer="active"]');
    const list = active.getByTestId("task-list");
    const row = (id: string) => list.getByTestId("task-row").and(page.locator(`[data-task-id="${id}"]`));
    const nav = () => workspace.getByTestId("task-nav-toggle").click();
    const go = async (view: "next" | "completed") => {
      await nav();
      await workspace.getByTestId(`task-nav-${view}`).click();
    };

    await expect(active.getByTestId("task-page-title")).toHaveText("接下来");
    const [fade] = await Promise.all([
      page.waitForFunction(() => {
        const root = document.querySelector('.tasks-views[data-transition="peer"]');
        const incoming = root?.querySelector('[data-layer="active"][data-pane="completed"]');
        const outgoing = root?.querySelector('[data-layer="leaving"][data-pane="next"][inert]');
        if (!incoming || !outgoing) return;
        const duration = (layer: Element) => layer.getAnimations()[0]?.effect?.getTiming().duration;
        return { incoming: duration(incoming), outgoing: duration(outgoing) };
      }),
      go("completed"),
    ]);
    try {
      expect(await fade.jsonValue()).toEqual({ incoming: 200, outgoing: 200 });
    } finally {
      await fade.dispose();
    }
    await expect(workspace.locator('.tasks-views > [data-layer="leaving"]')).toHaveCount(0);
    await expect(active.getByTestId("task-page-title")).toHaveText("已完成");
    const trigger = row(agent.id).getByTestId("task-open");
    await trigger.scrollIntoViewIfNeeded();
    await expect(trigger).toBeInViewport();
    const scrollPosition = () => list.evaluate((element) => element.scrollTop);
    const originalScroll = await scrollPosition();
    expect(originalScroll).toBeGreaterThan(0);
    const pane = workspace.getByTestId("task-pane");
    await trigger.click();
    await expect(pane).toHaveAttribute("data-layout", "stack");
    await expect(pane).toHaveAttribute("data-detail", "open");
    await expect(pane.locator(".hu-master-detail-master")).toHaveAttribute("inert", "");
    await expect(pane.getByTestId("detail-title")).toHaveValue(agent.title);
    await expect(pane.getByTestId("detail-agent")).toBeVisible();
    await pane.getByTestId("task-pane-back").click();
    await expect(pane).toHaveAttribute("data-detail", "closed");
    await expect(trigger).toBeFocused();
    await expect.poll(scrollPosition).toBe(originalScroll);

    // The filter belongs to Next. The completed-history round trip stays on its own page.
    await go("next");
    await expect(row(doomed.id)).toBeVisible();
    await expect(row(retained.id)).toBeVisible();
    await expect(row(dependent.id)).toHaveCount(0);
    const filter = page.getByTestId("task-filter-dialog");
    const openFilter = () => active.getByTestId("task-filter-open").click();
    await openFilter();
    await expectCentered(filter);
    await filter.getByRole("checkbox", { name: keep.name, exact: true }).check();
    await filter.getByRole("button", { name: "取消", exact: true }).click();
    await expect(filter).toBeHidden();
    await expect(row(doomed.id)).toBeVisible();
    await openFilter();
    await expect(filter.getByRole("checkbox", { name: keep.name, exact: true })).not.toBeChecked();
    await filter.getByRole("checkbox", { name: keep.name, exact: true }).check();
    await filter.getByTestId("task-filter-apply").click();
    await expect(filter).toBeHidden();
    await expect(row(doomed.id)).toHaveCount(0);
    await expect(row(retained.id)).toBeVisible();

    const folderLink = workspace.getByTestId("task-folder-link").filter({ hasText: remove.name });
    await nav();
    await folderLink.click();
    await expect(row(doomed.id)).toBeVisible();
    const deletion = page.getByTestId("task-folder-delete-dialog");
    const openDelete = async () => {
      await active.getByTestId("task-folder-menu-open").click();
      await page.getByTestId("task-folder-menu").getByRole("menuitem", { name: "删除分类", exact: true }).click();
      await expectCentered(deletion);
      await expect(deletion).toContainText("1 个分类、1 项待办、1 条跨界关系");
    };
    const read = (id: string) => call<TaskDto>(page, "tasks.read", { id });
    const graph = () => call<{ graphVersion: string; edges: [string, string][] }>(page, "tasks.dependencies.graph", {});
    const before = await graph();
    expect(before.edges).toEqual([[doomed.id, dependent.id]]);
    const doomedFile = await readFile(path.join(vault, doomed.path), "utf8");
    const dependentFile = await readFile(path.join(vault, dependent.path), "utf8");
    await openDelete();
    await deletion.getByRole("button", { name: "取消", exact: true }).click();
    await expect(deletion).toBeHidden();
    await expect(row(doomed.id)).toBeVisible();
    expect(await call(page, "tasks.deletions.list", {})).toEqual([]);
    expect(await graph()).toEqual(before);
    expect(await readFile(path.join(vault, doomed.path), "utf8")).toBe(doomedFile);
    expect(await readFile(path.join(vault, dependent.path), "utf8")).toBe(dependentFile);

    await openDelete();
    await deletion.getByRole("button", { name: "确认", exact: true }).click();
    const receipt = page.getByTestId("task-delete-receipt");
    await expect(receipt.locator('[data-deletion-status="removed"]')).toContainText("已移入回收站");
    const operationId = await receipt.locator("[data-operation-id]").getAttribute("data-operation-id");
    expect(operationId).toBeTruthy();
    expect(await call(page, "tasks.deletions.list", {})).toMatchObject([
      {
        operationId,
        state: "complete",
        foldersRemoved: [remove.id],
        items: [{ id: doomed.id, result: { status: "removed", disposition: "trash" } }],
      },
    ]);
    await expect(row(doomed.id)).toHaveCount(0);
    expect(await readFile(path.join(trash, path.basename(doomed.path)), "utf8")).toBe(doomedFile);
    await expect(readFile(path.join(vault, doomed.path), "utf8")).rejects.toMatchObject({ code: "ENOENT" });
    expect((await graph()).edges).toEqual([]);
    expect(await read(dependent.id)).toMatchObject({
      id: dependent.id,
      folderId: keep.id,
      prerequisiteIds: [],
      readiness: "ready",
    });
    expect((await call<TaskFolderTree>(page, "tasks.folders.list", {})).folders.map(({ id }) => id)).toEqual([keep.id]);
    await receipt.locator(".hu-modal-footer").getByRole("button", { name: "关闭", exact: true }).click();
    await go("next");
    await expect(row(dependent.id)).toBeVisible();

    const title = "补充交付待办",
      body = "保留分类与正文。";
    await enter("任务");
    const { id: taskId } = await call<{ id: string }>(page, "tasks.create", { title, body, folderId: keep.id });
    await expect(row(taskId)).toContainText(title);
    await expect(row(taskId).getByTestId("task-path")).toHaveText(keep.name);
    expect(await read(taskId)).toMatchObject({ id: taskId, folderId: keep.id, body, origin: { kind: "desktop" } });
    await testInfo.attach("stage1-combo-identities", {
      body: JSON.stringify({ operationId, removedTaskId: doomed.id, dependentTaskId: dependent.id, taskId }),
      contentType: "application/json",
    });
  } finally {
    await close();
  }
});

// B13's approved prototype depicts 2026-12-23, Asia/Taipei; use that exact date for
// visual witnesses. Only a far-future isolated fixture can be submitted by a live scheduler.
const b13VisualDate = "2026-12-23";
const b13SaveDate = "2099-04-25";
type B13ClockPhase = "morning" | "day" | "evening" | "night";
const b13Sky = {
  morning: { label: "上午", color: "rgb(28, 32, 35)" },
  day: { label: "下午", color: "rgb(20, 43, 55)" },
  evening: { label: "傍晚", color: "rgb(38, 30, 44)" },
  night: { label: "夜间", color: "rgb(20, 27, 44)" },
} as const;

async function b13CheckArc(card: Locator, minute: string, phase: B13ClockPhase) {
  const slider = card.getByRole("slider", { name: "时刻滑尺", exact: true });
  await expect(slider).toHaveAttribute("min", "0");
  await expect(slider).toHaveAttribute("max", "1439");
  await expect(slider).toHaveAttribute("step", "1");
  await expect(slider).toHaveAttribute("aria-valuetext", minute);
  await expect(card.locator(".hu-arc-heading strong")).toHaveText(b13Sky[phase].label);
  await expect(card).toHaveAttribute("data-phase", phase);
  await expect(card).toHaveCSS("background-color", b13Sky[phase].color);
  await expect(card.locator("svg.hu-arc-horizon text")).toHaveText(["00", "06", "12", "18", "24"]);
  await expect(card.locator(".hu-arc-sun .hu-arc-moon")).toHaveCount(phase === "night" ? 1 : 0);
  const [hh, mm] = minute.split(":").map(Number);
  const minutes = hh! * 60 + mm!;
  await expect(slider).toHaveValue(String(minutes));
  await expectTime(card, minute);
  // Read real projected SVG geometry; never assume a transform attribute proves what was drawn.
  await expect
    .poll(() =>
      card.evaluate((root, minutes) => {
        const svg = root.querySelector<SVGSVGElement>("svg.hu-arc-horizon")!;
        const orbit = svg.querySelector<SVGPathElement>(".hu-arc-orbit")!;
        const point = svg.querySelector<SVGGElement>(".hu-arc-sun")!;
        const projection = point.querySelector<SVGPathElement>("path[stroke-dasharray]")!;
        const actual = point.getScreenCTM()!;
        const curve = orbit.getScreenCTM()!;
        const from = orbit.getPointAtLength(0);
        const to = orbit.getPointAtLength(orbit.getTotalLength());
        const t = minutes === 1439 ? 1 : minutes / 1440;
        const expected = new DOMPoint(from.x + (to.x - from.x) * t, 0).matrixTransform(curve);
        const projected = projection
          .getPointAtLength(projection.getTotalLength())
          .matrixTransform(projection.getScreenCTM()!);
        const border = root.getBoundingClientRect();
        const outline = root.querySelector(".hu-arc-dial")!.getBoundingClientRect();
        const ids = [...svg.querySelectorAll("[id]")].map((el) => el.id);
        return {
          timePosition: Math.abs(actual.e - expected.x) <= 1.5,
          projection: Math.abs(projected.x - actual.e) <= 0.5 && projected.y >= actual.f,
          pointCoreInside: actual.e - 6 >= border.left && actual.e + 6 <= border.right,
          keyboardTargetInside: outline.left >= border.left && outline.right <= border.right,
          idsUnique:
            ids.length === new Set(ids).size &&
            ids.every((id) => document.querySelectorAll("#" + CSS.escape(id)).length === 1),
          noOverflow: root.scrollWidth <= root.clientWidth + 1,
        };
      }, minutes),
    )
    .toEqual({
      timePosition: true,
      projection: true,
      pointCoreInside: true,
      keyboardTargetInside: true,
      idsUnique: true,
      noOverflow: true,
    });
}

// Sample the rendered crescent and its hollow using local SVG coordinates, not a fixed window size.
// A moon path can still exist while the glare under it washes out the silhouette.
async function expectCrescent(card: Locator, png: Buffer) {
  const contrast = await card.evaluate(async (root, base64) => {
    const moon = root.querySelector<SVGGElement>(".hu-arc-moon")!.getScreenCTM()!;
    const card = root.getBoundingClientRect();
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    const bitmap = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
    try {
      const ctx = new OffscreenCanvas(bitmap.width, bitmap.height).getContext("2d")!;
      ctx.drawImage(bitmap, 0, 0);
      const luminance = (x: number, y: number) => {
        const point = new DOMPoint(x, y).matrixTransform(moon);
        const pixels = ctx.getImageData(
          Math.round(point.x - card.left) - 1,
          Math.round(point.y - card.top) - 1,
          3,
          3,
        ).data;
        const linear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
        const values = Array.from(
          { length: 9 },
          (_, i) =>
            0.2126 * linear(pixels[i * 4]! / 255) +
            0.7152 * linear(pixels[i * 4 + 1]! / 255) +
            0.0722 * linear(pixels[i * 4 + 2]! / 255),
        );
        return values.sort((a, b) => a - b)[4]!;
      };
      return (luminance(-4, 2) + 0.05) / (luminance(0, -2) + 0.05);
    } finally {
      bitmap.close();
    }
  }, png.toString("base64"));
  expect(contrast, "月牙与弧内天空之间的明暗对比").toBeGreaterThanOrEqual(3);
}

async function b13WaitIdle(card: Locator) {
  await expect
    .poll(() =>
      card.evaluate((root) => {
        const meter = root.querySelector(".hu-arc-pulse");
        const strip = root.querySelector(".hu-arc-shortcuts");
        return meter && strip
          ? [Number(getComputedStyle(meter).opacity), Number(getComputedStyle(strip, "::before").opacity)]
          : null;
      }),
    )
    .toEqual([0, 0]);
  await expect(card).not.toHaveAttribute("data-adjusting", "");
  await expect
    .poll(() =>
      card.evaluate(
        (el) => el.getAnimations({ subtree: true }).filter((a) => a.playState === "running" || a.pending).length,
      ),
    )
    .toBe(0);
}

async function b13OpenReminders(page: Page, task: TaskDto, describeNative = false) {
  // Native #480 stopped at navigation, before the actual selected task or reminder.
  // Keep the exact original rail/drawer choice, but expose each genuine entrance.
  const step = <T>(name: string, action: () => Promise<T>) =>
    describeNative ? test.step("B13-native-detail-26-" + name, action) : action();
  if (describeNative) {
    const rail = page.getByRole("navigation", { name: "功能图标栏" });
    if (await rail.isVisible()) {
      await step("rail-button", async () => {
        const nav = rail.getByRole("button", { name: "任务", exact: true });
        await expect(nav).toBeVisible();
        await expect(nav).toBeEnabled();
        await nav.click();
      });
    } else {
      await step("drawer-button", async () => {
        const button = page.getByTestId("workbench-nav-button");
        await expect(button).toBeVisible();
        await expect(button).toBeEnabled();
        await button.click();
        const drawer = page.getByTestId("workbench-drawer");
        const nav = drawer.getByRole("button", { name: "任务", exact: true });
        await expect(nav).toBeVisible();
        await expect(nav).toBeEnabled();
        await nav.click();
        await expect(drawer).toBeHidden();
      });
    }
    await step("task-module", () => expect(page.getByTestId("tasks-module")).toBeVisible());
  } else {
    await openModuleFromDrawer(page, "任务");
  }
  const row = page.getByRole("button", { name: "打开任务 " + task.title, exact: true });
  if (describeNative)
    await step("task-row-visible", async () => {
      await expect(row).toHaveCount(1);
      await expect(row).toBeVisible();
      await expect(row).toBeEnabled();
    });
  await step("task-row-click", () => row.click());
  if (describeNative)
    await step("task-detail", async () => {
      const detail = page.getByTestId("task-detail");
      await expect(detail).toBeVisible();
      await expect(detail).toHaveAttribute("data-detail-task-id", task.id);
    });
  await step("reminder-trigger", () => page.getByTestId("task-reminders").click());
  const reminders = page.getByTestId("detail-reminders");
  await step("reminder-panel", () => expect(reminders).toBeVisible());
  return reminders;
}

async function b13OpenArc(page: Page, field: Locator) {
  await calendarTrigger(field).click();
  const calendar = page.getByRole("dialog", { name: "选择提醒时间", exact: true });
  const card = calendar.locator(".hu-time-arc");
  await expect(card).toBeVisible();
  return { calendar, card, slider: card.getByRole("slider", { name: "时刻滑尺", exact: true }) };
}

async function b13CheckMinuteBoundaries(card: Locator, checkParent: (minute: string) => Promise<void>) {
  const slider = card.getByRole("slider", { name: "时刻滑尺", exact: true });
  for (const [before, from, after, to] of [
    ["05:59", "night", "06:00", "morning"],
    ["11:59", "morning", "12:00", "day"],
    ["16:59", "day", "17:00", "evening"],
    ["18:59", "evening", "19:00", "night"],
  ] as const) {
    await test.step(before + " → " + after, async () => {
      await fillTime(card, before);
      await b13CheckArc(card, before, from);
      await checkParent(before);
      await slider.press("ArrowRight");
      await b13CheckArc(card, after, to);
      await checkParent(after);
    });
  }
}

test("B13 全天拖动与夜间月亮：Web真实指针、四时段、准确输入和两端保存回读", async ({
  browserName: _browserName,
}, testInfo) => {
  test.setTimeout(180_000);
  const { page: desktop, close } = await openApp();
  let browser: Browser | undefined;
  try {
    await engineReady(desktop);
    await call(desktop, "settings.update", {
      patch: {
        appearance: { motion: "system" },
        dateTime: { zone: "Asia/Taipei" },
      },
    });
    const task = await call<TaskDto>(desktop, "tasks.create", { title: "B13 独立全天提醒夹具" });
    const list = async () =>
      (
        await call<{ plans: PlanRef[] }>(desktop, "automations.plans.list", {
          limit: 10,
          reminderTaskId: task.id,
        })
      ).plans;
    expect(await list()).toHaveLength(0);
    const access = await createWebAccess(desktop, await startLocalHost(desktop), "B13 独立验收");
    // Run under the CI runner's isolated X display, not a desktop or user's real session.
    browser = await chromium.launch({ headless: false });
    const context = await browser.newContext({
      viewport: { width: 1340, height: 840 },
      timezoneId: "America/Los_Angeles",
      locale: "zh-CN",
      deviceScaleFactor: 2,
      hasTouch: true,
      colorScheme: "light",
      reducedMotion: "no-preference",
    });
    const web = await context.newPage();
    await connectWebWorkbench(web, access.link);
    expect(await web.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone)).toBe("America/Los_Angeles");
    const reminders = await b13OpenReminders(web, task);
    await reminders.getByRole("button", { name: "添加提醒", exact: true }).click();
    const field = reminders.locator(".tasks-reminder-form > .hu-date-control");
    await expect(field).toHaveCount(1);
    await fillDate(field, b13VisualDate + "T07:15");
    const { calendar, card, slider } = await b13OpenArc(web, field);
    const snap = card.getByRole("switch", { name: "按 5 分钟吸附" });
    await expect(snap).toBeChecked();
    await slider.scrollIntoViewIfNeeded();
    const capture = async (label: string) => {
      const png = await card.screenshot({ animations: "allow", scale: "css" });
      await testInfo.attach(label, { body: png, contentType: "image/png" });
      return png;
    };
    await b13CheckArc(card, "07:15", "morning");
    await b13WaitIdle(card);
    const morningReference = await capture("B2-07-15-web-morning-idle");

    const cdp = await context.newCDPSession(web);
    // Capture the actual current compositor viewport without a CDP clip or
    // capture-time scaling: #489 lost trusted pointer ownership while the
    // clipped 0.5-scale screenshot was in flight. Crop only those already
    // rendered PNG pixels in a detached canvas; never scroll, resize, focus,
    // dispatch input or change the product. Retain the exact CSS-card bounds.
    let calibration: { factor: number; physicalWidth: number; physicalHeight: number } | undefined;
    const captureHeldCard = async (reference?: Buffer) => {
      const rect = await card.boundingBox();
      if (!rect) throw new Error("实际时刻卡片不可见");
      const viewport = await web.evaluate(() => ({
        scrollX,
        scrollY,
        width: innerWidth,
        height: innerHeight,
        dpr: devicePixelRatio,
        scale: visualViewport?.scale,
      }));
      expect(viewport.dpr).toBe(2);
      expect(viewport.scale).toBe(1);
      const left = Math.floor(rect.x + viewport.scrollX + 1e-3);
      const top = Math.floor(rect.y + viewport.scrollY + 1e-3);
      const right = Math.ceil(rect.x + viewport.scrollX + rect.width - 1e-3);
      const bottom = Math.ceil(rect.y + viewport.scrollY + rect.height - 1e-3);
      const width = right - left;
      const height = bottom - top;
      if (reference && (width !== 320 || height !== 276)) {
        try {
          const observed = await b13CalibrationGeometry(card);
          const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
          const pngSize =
            reference.length >= 24 && reference.subarray(0, 8).equals(signature)
              ? [reference.readUInt32BE(16), reference.readUInt32BE(20)]
              : null;
          await testInfo.attach("B13-initial-calibration-layout", {
            body: JSON.stringify({
              protocol: 1,
              gate: {
                rect: [rect.x, rect.y, rect.width, rect.height],
                viewport: [
                  viewport.scrollX,
                  viewport.scrollY,
                  viewport.width,
                  viewport.height,
                  viewport.dpr,
                  viewport.scale,
                ],
                edges: [left, top, right, bottom],
                size: [width, height],
                pngSize,
              },
              observed,
            }),
            contentType: "application/json",
          });
        } catch {
          // Diagnostic only; the original dimension assertion below still fails.
        }
      }
      expect([width, height]).toEqual([320, 276]);
      expect(left).toBeGreaterThanOrEqual(viewport.scrollX);
      expect(top).toBeGreaterThanOrEqual(viewport.scrollY);
      expect(right).toBeLessThanOrEqual(viewport.scrollX + viewport.width);
      expect(bottom).toBeLessThanOrEqual(viewport.scrollY + viewport.height);
      const shot = await cdp.send("Page.captureScreenshot", {
        format: "png",
        fromSurface: true,
        captureBeyondViewport: false,
      });
      const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
      const full = Buffer.from(shot.data, "base64");
      expect(full.subarray(0, 8)).toEqual(signature);
      const physicalWidth = full.readUInt32BE(16);
      const physicalHeight = full.readUInt32BE(20);
      expect(full.length).toBeLessThan(24 * 1024 * 1024);
      expect(physicalWidth).toBeGreaterThanOrEqual(width);
      expect(physicalHeight).toBeGreaterThanOrEqual(height);
      expect(Math.max(physicalWidth, physicalHeight)).toBeLessThanOrEqual(4096);
      if (reference) {
        // Headed Chromium's compositor and its emulated page need not have the same
        // physical framebuffer dimensions. Identify the actual CSS→captured-pixel
        // transform before any input, using the genuine idle locator screenshot as
        // an independent reference. Refuse missing or ambiguous image matches.
        expect(reference.subarray(0, 8)).toEqual(signature);
        expect([reference.readUInt32BE(16), reference.readUInt32BE(20)]).toEqual([width, height]);
        const scores = await web.evaluate(
          async ({ reference, screen, physicalWidth, physicalHeight, left, top, width, height, dpr }) => {
            const decode = async (value: string) => {
              const bytes = Uint8Array.from(atob(value), (v) => v.charCodeAt(0));
              return createImageBitmap(new Blob([bytes], { type: "image/png" }));
            };
            const source = await decode(screen);
            let anchor: ImageBitmap | undefined;
            try {
              anchor = await decode(reference);
              if (
                source.width !== physicalWidth ||
                source.height !== physicalHeight ||
                anchor.width !== width ||
                anchor.height !== height
              )
                throw new Error("原始卡片或合成器尺寸与 PNG 报头不一致");
              const canvas = new OffscreenCanvas(width, height);
              const ctx = canvas.getContext("2d", { willReadFrequently: true });
              if (!ctx) throw new Error("无法读取本次真实截图");
              ctx.drawImage(anchor, 0, 0);
              const real = ctx.getImageData(0, 0, width, height).data;
              return [...new Set([1, dpr])].map((factor) => {
                const x = left * factor,
                  y = top * factor,
                  w = width * factor,
                  h = height * factor;
                if (
                  ![x, y, w, h].every(Number.isInteger) ||
                  x < 0 ||
                  y < 0 ||
                  x + w > source.width ||
                  y + h > source.height
                )
                  return { factor, inside: false, samples: 0, mean: 255, close: 0, distinct: 0 };
                ctx.clearRect(0, 0, width, height);
                ctx.drawImage(source, x, y, w, h, 0, 0, width, height);
                const pixels = ctx.getImageData(0, 0, width, height).data;
                const colors = new Set<number>();
                let samples = 0,
                  total = 0,
                  close = 0;
                // Interior samples cover the real digits, ruler, icons and gradient.
                // No test marker, overlaid pixel, app event or generated frame.
                for (let row = 4; row < height - 4; row += 2)
                  for (let col = 4; col < width - 4; col += 2) {
                    const n = (row * width + col) * 4;
                    const r = Math.abs(real[n]! - pixels[n]!),
                      g = Math.abs(real[n + 1]! - pixels[n + 1]!),
                      b = Math.abs(real[n + 2]! - pixels[n + 2]!);
                    colors.add((real[n]! >> 4) * 256 + (real[n + 1]! >> 4) * 16 + (real[n + 2]! >> 4));
                    total += r + g + b;
                    samples++;
                    if (Math.max(r, g, b) <= 18) close++;
                  }
                return {
                  factor,
                  inside: true,
                  samples,
                  mean: total / (3 * samples),
                  close: close / samples,
                  distinct: colors.size,
                };
              });
            } finally {
              anchor?.close();
              source.close();
            }
          },
          {
            reference: reference.toString("base64"),
            screen: shot.data,
            physicalWidth,
            physicalHeight,
            left: left - viewport.scrollX,
            top: top - viewport.scrollY,
            width,
            height,
            dpr: viewport.dpr,
          },
        );
        await testInfo.attach("B13-compositor-reference", {
          body: JSON.stringify({
            physicalWidth,
            physicalHeight,
            viewport: { width: viewport.width, height: viewport.height, dpr: viewport.dpr },
            scores,
          }),
          contentType: "application/json",
        });
        const qualified = scores.filter(
          (x) => x.inside && x.samples > 16000 && x.distinct >= 24 && x.mean <= 5 && x.close >= 0.965,
        );
        expect(qualified).toHaveLength(1);
        calibration = { factor: qualified[0]!.factor, physicalWidth, physicalHeight };
      }
      if (!calibration) throw new Error("没有可核验的初始真实卡片截图映射");
      expect([physicalWidth, physicalHeight]).toEqual([calibration.physicalWidth, calibration.physicalHeight]);
      const physical = {
        x: (left - viewport.scrollX) * calibration.factor,
        y: (top - viewport.scrollY) * calibration.factor,
        width: width * calibration.factor,
        height: height * calibration.factor,
      };
      expect(Object.values(physical).every(Number.isInteger)).toBe(true);
      expect(physical.x).toBeGreaterThanOrEqual(0);
      expect(physical.y).toBeGreaterThanOrEqual(0);
      expect(physical.x + physical.width).toBeLessThanOrEqual(physicalWidth);
      expect(physical.y + physical.height).toBeLessThanOrEqual(physicalHeight);
      const cropped = await web.evaluate(
        async ({ screenshot, physical, width, height, physicalWidth, physicalHeight }) => {
          // This canvas is never attached to the document. Decode/crop actual
          // browser screenshot bytes, with no access to app state or elements.
          const binary = Uint8Array.from(atob(screenshot), (byte) => byte.charCodeAt(0));
          const bitmap = await createImageBitmap(new Blob([binary], { type: "image/png" }));
          try {
            if (bitmap.width !== physicalWidth || bitmap.height !== physicalHeight)
              throw new Error("实际全视口截图尺寸不符");
            const canvas = new OffscreenCanvas(width, height);
            const context = canvas.getContext("2d");
            if (!context) throw new Error("独立截图裁切画布不可用");
            context.drawImage(bitmap, physical.x, physical.y, physical.width, physical.height, 0, 0, width, height);
            return Array.from(new Uint8Array(await (await canvas.convertToBlob({ type: "image/png" })).arrayBuffer()));
          } finally {
            bitmap.close();
          }
        },
        { screenshot: shot.data, physical, width, height, physicalWidth, physicalHeight },
      );
      const png = Buffer.from(cropped);
      expect(png.subarray(0, 8)).toEqual(signature);
      expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([width, height]);
      return png;
    };
    await test.step("B13-web-00-calibrate-actual-compositor", async () => {
      await captureHeldCard(morningReference);
    });
    await b13ExpectReadableShortcutTargets(card);
    const box = await slider.boundingBox();
    if (!box) throw new Error("实际全天滑尺不可见");
    const y = box.y + box.height / 2;
    const x = (minute: number) => box.x + (box.width * minute) / 1440;
    // Use Playwright's real mouse state machine. Locked 1.65.0 forwards the
    // held left button, mask and pressure on moves. The old hand-written CDP
    // witness lost capture on its first move (#469/#473); that remains a
    // recorded failed witness, not a passing gesture. CDP stays for real touch.
    let nativeX: number | undefined;
    let nativeHeld = false;
    // A locator click, or an independent touch interaction, can move the real
    // cursor outside this gesture. Mark the next physical approach unknown.
    const forgetMousePosition = () => {
      expect(nativeHeld).toBe(false);
      nativeX = undefined;
    };
    const nativeMouse = async (type: "mousePressed" | "mouseMoved" | "mouseReleased", px: number) => {
      if (type === "mousePressed") {
        expect(nativeHeld).toBe(false);
        if (nativeX !== px) await web.mouse.move(px, y);
        nativeX = px;
        await web.mouse.down({ button: "left" });
        nativeHeld = true;
      } else if (type === "mouseMoved") {
        expect(nativeHeld).toBe(true);
        await web.mouse.move(px, y);
        nativeX = px;
      } else {
        // Every original release is exactly at its last real move/down. An
        // unexpected coordinate change is a failing witness, not a new move.
        expect(nativeHeld).toBe(true);
        expect(nativeX).toBe(px);
        await web.mouse.up({ button: "left" });
        nativeHeld = false;
      }
    };
    try {
      // Watch real Chromium pointer ownership only; no synthetic input or product mutator.
      await slider.evaluate((el) => {
        el.addEventListener("pointerdown", (event) => {
          const pointer = event as PointerEvent;
          (el as HTMLElement).dataset.b13Pointer = pointer.isTrusted ? String(pointer.pointerId) : "untrusted";
        });
      });
      const ownsCapture = () =>
        slider.evaluate((node) => {
          const el = node as HTMLElement;
          return !!el.dataset.b13Pointer && el.hasPointerCapture(Number(el.dataset.b13Pointer));
        });
      // Record only synthetic-target categories and capture/geometry booleans. This
      // observes browser events; it does not dispatch events or change app state.
      const witness = await slider.evaluateHandle((target) => {
        const input = target as HTMLInputElement;
        const owner = input.closest(".hu-time-arc")!;
        const initial = input.getBoundingClientRect();
        const startValue = input.getAttribute("aria-valuetext");
        const events: {
          kind: string;
          trusted: boolean;
          primary: boolean;
          slider: boolean;
          samePointer: boolean;
          captures: boolean;
          previewing: boolean;
          disabled: boolean;
          leftHeld: boolean;
          mouse: boolean;
          pressurePositive: boolean;
          defaultPrevented: boolean;
          bubbleObserved: boolean;
          captureAfterBubble: boolean;
        }[] = [];
        type PointerObservation = (typeof events)[number];
        const observed = new WeakMap<Event, PointerObservation>();
        const releases: {
          samePointer: boolean;
          captures: boolean;
          previewing: boolean;
          disabled: boolean;
          connected: boolean;
        }[] = [];
        let id: number | undefined;
        // Observe calls made by the pinned production code on this exact
        // input only. Forward the same `this`, id, return value and exceptions
        // to the original browser method. Never call it on the product's
        // behalf, and never install any setPointerCapture replacement.
        const previousRelease = Object.getOwnPropertyDescriptor(input, "releasePointerCapture");
        const nativeRelease = input.releasePointerCapture;
        Object.defineProperty(input, "releasePointerCapture", {
          configurable: true,
          writable: true,
          value: function (this: HTMLInputElement, pointer: number) {
            if (this === input && releases.length < 8)
              releases.push({
                samePointer: pointer === id,
                captures: input.hasPointerCapture(pointer),
                previewing: owner.hasAttribute("data-dragging"),
                disabled: input.disabled,
                connected: input.isConnected,
              });
            return Reflect.apply(nativeRelease, this, [pointer]);
          },
        });
        let lastRulerMinute: number | null = null;
        const observation = (event: Event) => {
          if (events.length >= 24) return;
          const p = event as PointerEvent;
          if (p.type === "pointerdown" && id === undefined) id = p.pointerId;
          if (p.pointerId === id && p.isTrusted && ["pointerdown", "pointermove", "pointerup"].includes(p.type)) {
            const bounds = input.getBoundingClientRect();
            if (bounds.width > 0)
              lastRulerMinute = Math.round(
                Math.min(1439, Math.max(0, ((p.clientX - bounds.left) * 1440) / bounds.width)),
              );
          }
          const row = {
            kind: p.type,
            trusted: p.isTrusted,
            primary: p.isPrimary,
            slider: p.target === input,
            samePointer: p.pointerId === id,
            captures: input.isConnected && input.hasPointerCapture(p.pointerId),
            previewing: owner.hasAttribute("data-dragging"),
            disabled: input.disabled,
            leftHeld: (p.buttons & 1) === 1,
            mouse: p.pointerType === "mouse",
            pressurePositive: p.pressure > 0,
            defaultPrevented: p.defaultPrevented,
            bubbleObserved: false,
            captureAfterBubble: false,
          };
          events.push(row);
          observed.set(event, row);
        };
        const afterBubble = (event: Event) => {
          const row = observed.get(event);
          if (row) {
            row.bubbleObserved = true;
            row.defaultPrevented = event.defaultPrevented;
            row.captureAfterBubble = input.isConnected && input.hasPointerCapture((event as PointerEvent).pointerId);
          }
        };
        const kinds = [
          "pointerdown",
          "gotpointercapture",
          "pointermove",
          "lostpointercapture",
          "pointercancel",
          "pointerup",
        ];
        const doc = input.ownerDocument;
        kinds.forEach((kind) => {
          doc.addEventListener(kind, observation, { capture: true, passive: true });
          doc.addEventListener(kind, afterBubble, { passive: true });
        });
        const hit = (point: { x: number; y: number }) => {
          const at = doc.elementFromPoint(point.x, point.y);
          return at === input
            ? "slider"
            : owner.contains(at)
              ? "card"
              : at?.closest(".hu-date-popover")
                ? "calendar"
                : "outside";
        };
        return {
          sample: (points: { x: number; y: number }[]) => {
            const rect = input.getBoundingClientRect();
            return {
              hit: points.map(hit),
              connected: input.isConnected,
              enabled: !input.disabled,
              boxStable:
                Math.abs(rect.x - initial.x) <= 1 &&
                Math.abs(rect.y - initial.y) <= 1 &&
                Math.abs(rect.width - initial.width) <= 1 &&
                Math.abs(rect.height - initial.height) <= 1,
              captures: id !== undefined && input.isConnected && input.hasPointerCapture(id),
              previewing: owner.hasAttribute("data-dragging"),
              ariaChanged: input.getAttribute("aria-valuetext") !== startValue,
              // Only a bounded numeric minute from this synthetic slider is returned.
              ariaMinute: (() => {
                const value = input.getAttribute("aria-valuetext") ?? "";
                if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)) return null;
                const [hour, minute] = value.split(":").map(Number);
                return hour! * 60 + minute!;
              })(),
              lastRulerMinute,
              events: events.slice(),
              explicitReleases: releases.slice(),
            };
          },
          dispose: () => {
            kinds.forEach((kind) => {
              doc.removeEventListener(kind, observation, true);
              doc.removeEventListener(kind, afterBubble);
            });
            if (previousRelease) Object.defineProperty(input, "releasePointerCapture", previousRelease);
            else Reflect.deleteProperty(input, "releasePointerCapture");
          },
        };
      });
      type PointerPhase =
        | "before-press"
        | "after-press"
        | "after-move"
        | "after-capture-check"
        | "before-day-image"
        | "after-day-image"
        | "after-evening-move"
        | "after-evening-assert"
        | "after-night-move"
        | "after-night-assert"
        | "after-release"
        | "after-release-commit";
      const sample = async (name: PointerPhase, targets: readonly [number, number] = [435, 810]) => {
        const data = await witness.evaluate(
          (w, points) => w.sample(points),
          targets.map((minute) => ({ x: x(minute), y })),
        );
        await testInfo.attach("B13-pointer-" + name, { body: JSON.stringify(data), contentType: "application/json" });
        return data;
      };
      try {
        try {
          await sample("before-press");
          await nativeMouse("mousePressed", x(435));
          await sample("after-press");
          await expect.poll(ownsCapture).toBe(true);
          await nativeMouse("mouseMoved", x(810));
          await sample("after-move");
          await expect.poll(ownsCapture).toBe(true);
        } finally {
          await sample("after-capture-check").catch(() => undefined);
        }
        await test.step("B13-web-01-day-check", async () => {
          await b13CheckArc(card, "13:30", "day");
          await expect(card).toHaveAttribute("data-adjusting", "");
          await expectDate(field, b13VisualDate + "T07:15");
        });
        const beforeImage = await sample("before-day-image", [810, 1080]);
        await test.step("B13-web-02-day-image", async () => {
          let png: Buffer;
          let afterImage: Awaited<ReturnType<typeof sample>>;
          try {
            expect(beforeImage).toMatchObject({
              captures: true,
              connected: true,
              enabled: true,
              previewing: true,
              boxStable: true,
              ariaMinute: 810,
              lastRulerMinute: 810,
              explicitReleases: [],
            });
            expect(beforeImage.events.at(-1)).toMatchObject({
              kind: "pointermove",
              trusted: true,
              samePointer: true,
              leftHeld: true,
            });
            png = await captureHeldCard();
          } finally {
            // Always record the actual after sample, even if PNG decoding/capture
            // fails. An assertion here would hide the original screenshot error.
            afterImage = await sample("after-day-image", [810, 1080]);
          }
          // Preserve the whole observed gesture unchanged across capture/crop.
          // Only a qualifying held image is attached; a lost capture remains red.
          expect(afterImage).toEqual(beforeImage);
          await testInfo.attach("B2-13-30-web-day-drag", { body: png, contentType: "image/png" });
        });
        await test.step("B13-web-03-evening-move", () => nativeMouse("mouseMoved", x(1080)));
        await sample("after-evening-move", [1080, 1140]);
        await test.step("B13-web-04-evening-check", () => b13CheckArc(card, "18:00", "evening"));
        await sample("after-evening-assert", [1080, 1140]);
        await test.step("B13-web-05-night-move", () => nativeMouse("mouseMoved", x(1140)));
        await sample("after-night-move", [1080, 1140]);
        await test.step("B13-web-06-night-check", async () => {
          await b13CheckArc(card, "19:00", "night");
          await expectDate(field, b13VisualDate + "T07:15");
          expect(await list()).toHaveLength(0);
        });
        await sample("after-night-assert", [1080, 1140]);
        await test.step("B13-web-07-release", () => nativeMouse("mouseReleased", x(1140)));
        await sample("after-release", [1080, 1140]);
        await test.step("B13-web-08-commit", async () => {
          await expectDate(field, b13VisualDate + "T19:00");
          await b13WaitIdle(card);
        });
        await sample("after-release-commit", [1080, 1140]);
      } finally {
        await witness.evaluate((w) => w.dispose()).catch(() => undefined);
        await witness.dispose().catch(() => undefined);
      }
      await expectCrescent(card, await capture("B2-19-00-web-night-idle"));

      await test.step("B13-web-09-reverse-and-reduce-during-drag", async () => {
        const orbit = card.locator(".hu-arc-orbit");
        const original = await orbit.evaluateHandle((node) => node);
        try {
          await nativeMouse("mousePressed", x(1140));
          // Reverse outside both ends without releasing or waiting for digit animations.
          await nativeMouse("mouseMoved", box.x + box.width + 16);
          await expect(slider).toHaveAttribute("aria-valuetext", "23:59");
          await nativeMouse("mouseMoved", box.x - 16);
          await expect(slider).toHaveAttribute("aria-valuetext", "00:00");
          const digits = card.locator(".hu-arc-digit > span");
          await expect(digits).toHaveText(["0", "0", "0", "0"]);
          expect(
            await digits.evaluateAll((nodes) =>
              nodes.every((digit) => digit.hasAttribute("data-backward") && digit.getAnimations().length <= 1),
            ),
          ).toBe(true);
          await expect(card).toHaveAttribute("data-adjusting", "");
          await expectDate(field, b13VisualDate + "T19:00");

          await web.emulateMedia({ reducedMotion: "reduce" });
          await b13WaitIdle(card);
          expect(await ownsCapture()).toBe(true);
          await nativeMouse("mouseMoved", x(810));
          await expect(slider).toHaveAttribute("aria-valuetext", "13:30");
          await expect(digits).toHaveText(["1", "3", "3", "0"]);
          const motion = await card.evaluate((node) =>
            node.getAnimations({ subtree: true }).map((animation) => {
              const effect = animation.effect;
              const target = effect instanceof KeyframeEffect ? effect.target : null;
              return {
                target: target?.getAttribute("class"),
                type:
                  animation instanceof CSSTransition
                    ? animation.transitionProperty
                    : animation instanceof CSSAnimation
                      ? animation.animationName
                      : "animation",
                state: animation.playState,
                pending: animation.pending,
                duration: effect?.getTiming().duration,
              };
            }),
          );
          expect(motion).toEqual([]);
          await expectDate(field, b13VisualDate + "T19:00");
          await nativeMouse("mouseReleased", x(810));
          await expectDate(field, b13VisualDate + "T13:30");
          await b13CheckArc(card, "13:30", "day");
          expect(await orbit.evaluate((node, previous) => node === previous, original)).toBe(true);
          expect(await list()).toHaveLength(0);
        } finally {
          await original.dispose();
          await web.emulateMedia({ reducedMotion: "no-preference" });
        }
      });

      await snap.click();
      forgetMousePosition();
      await expect(snap).not.toBeChecked();
      const tick18 = await card
        .locator("svg.hu-arc-horizon text")
        .filter({ hasText: /^18$/ })
        .evaluate((node) => {
          const tick = node as SVGTextElement;
          return new DOMPoint(tick.x.baseVal.getItem(0).value, tick.y.baseVal.getItem(0).value).matrixTransform(
            tick.getScreenCTM()!,
          ).x;
        });
      await nativeMouse("mousePressed", tick18);
      await nativeMouse("mouseReleased", tick18);
      // The real rendered 18-hour tick must map to exactly 18:00 with snapping off.
      await expectDate(field, b13VisualDate + "T18:00");
      await b13CheckArc(card, "18:00", "evening");
      // The approved still image has snapping on, after independently verifying the exact off-state mark.
      await snap.click();
      await expect(snap).toBeChecked();
      await b13WaitIdle(card);
      await capture("B2-18-00-web-evening-idle");
      await snap.click();
      forgetMousePosition();
      await expect(snap).not.toBeChecked();

      // Actual lostpointercapture while a trusted mouse drag is in progress.
      await nativeMouse("mousePressed", x(1080));
      await nativeMouse("mouseMoved", x(810));
      expect(await ownsCapture()).toBe(true);
      await slider.evaluate((el) => {
        const node = el as HTMLElement;
        node.releasePointerCapture(Number(node.dataset.b13Pointer));
      });
      await nativeMouse("mouseMoved", x(1140));
      await nativeMouse("mouseReleased", x(1140));
      await expectDate(field, b13VisualDate + "T18:00");
      await expect(slider).toHaveAttribute("aria-valuetext", "18:00");

      // Trusted native touch cancellation; preview must roll back before a later input.
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints: [{ x: x(1080), y, id: 1 }],
      });
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x: x(810), y, id: 1 }],
      });
      await expect(slider).toHaveAttribute("aria-valuetext", "13:30");
      await cdp.send("Input.dispatchTouchEvent", { type: "touchCancel", touchPoints: [] });
      await expectDate(field, b13VisualDate + "T18:00");
      await expect(slider).toHaveAttribute("aria-valuetext", "18:00");

      await test.step("B13-web-minute-boundaries", () =>
        b13CheckMinuteBoundaries(card, (minute) => expectDate(field, b13VisualDate + "T" + minute)));

      // Segmented text receives real key presses. Snap controls the pointer, not exact input.
      await fillTime(card, "19:03");
      await expectTime(card, "19:03");
      await expectDate(field, b13VisualDate + "T19:03");
      for (const name of ["提前 15 分 18:48", "整点 19:00", "推后 15 分 19:18"]) {
        await expect(card.getByRole("button", { name, exact: true })).toBeEnabled();
      }
      await card.getByRole("button", { name: "推后 15 分 19:18", exact: true }).click();
      await slider.press("ArrowLeft");
      await expectDate(field, b13VisualDate + "T19:17");
      await slider.press("PageDown");
      await expectDate(field, b13VisualDate + "T18:17");
      await slider.press("Home");
      await expectDate(field, b13VisualDate + "T00:00");
      await b13CheckArc(card, "00:00", "night");
      await expect(card.getByRole("button", { name: "提前 15 分 超出当天", exact: true })).toBeDisabled();
      await slider.press("ArrowLeft");
      await expect(slider).toHaveAttribute("aria-valuetext", "00:00");
      await slider.press("End");
      await expectDate(field, b13VisualDate + "T23:59");
      await b13CheckArc(card, "23:59", "night");
      await expect(card.getByRole("button", { name: "推后 15 分 超出当天", exact: true })).toBeDisabled();
      await slider.press("ArrowRight");
      await expect(slider).toHaveAttribute("aria-valuetext", "23:59");

      await web.emulateMedia({ forcedColors: "active", reducedMotion: "reduce" });
      await expect(slider).toHaveCSS("opacity", "1");
      await expect(slider).not.toHaveCSS("appearance", "none");
      await slider.press("ArrowLeft");
      await expectDate(field, b13VisualDate + "T23:58");
      // The OS slider uses its native track/thumb geometry. Assert its actual preview and commit,
      // not the decorative SVG coordinate while the high-contrast replacement is visible.
      // The real touch and shortcut/button clicks intervened since the last
      // mouse gesture, so make the next approach explicit; retain original coordinates.
      forgetMousePosition();
      await nativeMouse("mousePressed", x(1439));
      await nativeMouse("mouseMoved", x(720));
      await expect.poll(async () => Number(await slider.inputValue())).toBeLessThan(1439);
      const nativeMinute = Number(await slider.inputValue());
      expect(nativeMinute).toBeGreaterThan(0);
      const nativeClock = [Math.floor(nativeMinute / 60), nativeMinute % 60]
        .map((part) => String(part).padStart(2, "0"))
        .join(":");
      await expect(slider).toHaveAttribute("aria-valuetext", nativeClock);
      await expectDate(field, b13VisualDate + "T23:58");
      await nativeMouse("mouseReleased", x(720));
      await expectDate(field, b13VisualDate + "T" + nativeClock);
      await expect(card).not.toHaveAttribute("data-adjusting", "");
      await b13WaitIdle(card);
      await capture("B13-web-native-slider-forced-colors-reduced");
      // Forced colors replaces the range, not the printed day scale. Its five
      // labels must use the user's actual system ink, not the phase palette.
      const axis = card.locator("svg.hu-arc-horizon");
      const hourLabels = axis.locator("text");
      await expect(hourLabels).toHaveText(["00", "06", "12", "18", "24"]);
      const systemInk = await axis.evaluate((node) => getComputedStyle(node).color);
      for (const label of await hourLabels.all()) await expect(label).toHaveCSS("fill", systemInk);
      await b13ExpectReadableShortcutTargets(card);
      await web.emulateMedia({ forcedColors: "none", reducedMotion: "reduce" });
      await fillTime(card, "19:03");
      await expectDate(field, b13VisualDate + "T19:03");
    } finally {
      await cdp.detach();
    }

    await calendar.getByRole("button", { name: "完成", exact: true }).click();
    await expect(calendarTrigger(field)).toBeFocused();
    await web.setViewportSize({ width: 390, height: 568 });
    const narrow = await b13OpenArc(web, field);
    await expect(narrow.slider).toHaveAttribute("aria-valuetext", "19:03");
    await expect.poll(() => narrow.card.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    await b13ExpectReadableShortcutTargets(narrow.card);
    await test.step("B13-web-narrow-touch-scroll", async () => {
      await narrow.slider.scrollIntoViewIfNeeded();
      await expect(narrow.slider).toBeInViewport({ ratio: 1 });
      const pan = await narrow.slider.evaluateHandle((node) => {
        const surface = node.closest(".hu-date-popover")!;
        const bounds = node.getBoundingClientRect();
        const before = surface.scrollTop;
        // Start on the ruler, choosing the direction with more room in this popover.
        const direction = before > (surface.scrollHeight - surface.clientHeight) / 2 ? 1 : -1;
        const point = { x: bounds.left + bounds.width / 2, y: bounds.top + bounds.height / 2 };
        let cancelled = false;
        let ended = false;
        const cancel = (event: Event) => {
          cancelled = event.isTrusted && (event as PointerEvent).pointerType === "touch";
        };
        const end = () => {
          if (surface.scrollTop !== before) ended = true;
        };
        node.addEventListener("pointercancel", cancel);
        surface.addEventListener("scrollend", end);
        return {
          point,
          direction,
          read: () => ({ before, after: surface.scrollTop, cancelled, ended }),
          stop: () => {
            node.removeEventListener("pointercancel", cancel);
            surface.removeEventListener("scrollend", end);
          },
        };
      });
      const touch = await context.newCDPSession(web);
      try {
        const { point, direction } = await pan.evaluate(({ point, direction }) => ({ point, direction }));
        await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [point] });
        try {
          await expect(narrow.card).toHaveAttribute("data-dragging");
          await expect(narrow.slider).not.toHaveAttribute("aria-valuetext", "19:03");
          for (const distance of [16, 32, 48, 60, 64]) {
            await touch.send("Input.dispatchTouchEvent", {
              type: "touchMove",
              touchPoints: [{ x: point.x, y: point.y + direction * distance }],
            });
          }
        } finally {
          await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
        }
        await expect.poll(() => pan.evaluate((probe) => probe.read())).toMatchObject({ cancelled: true, ended: true });
        const { before, after } = await pan.evaluate((probe) => probe.read());
        expect((before - after) * direction).toBeGreaterThan(0);
        await expect(narrow.card).not.toHaveAttribute("data-dragging");
        await expect(narrow.slider).toHaveAttribute("aria-valuetext", "19:03");
        await expectDate(field, b13VisualDate + "T19:03");
        expect(await list()).toHaveLength(0);
      } finally {
        const result = await pan.evaluate((probe) => {
          probe.stop();
          return probe.read();
        });
        await pan.dispose();
        await touch.detach();
        await testInfo.attach("B13-web-vertical-pan", {
          body: JSON.stringify(result),
          contentType: "application/json",
        });
      }
    });
    const narrowDone = narrow.calendar.getByRole("button", { name: "完成", exact: true });
    await narrowDone.scrollIntoViewIfNeeded();
    await expect(narrowDone).toBeInViewport({ ratio: 1 });
    await narrowDone.click();
    await expect(calendarTrigger(field)).toBeFocused();
    await web.setViewportSize({ width: 1340, height: 840 });
    await fillDate(field, b13SaveDate + "T19:03");
    const reopened = await b13OpenArc(web, field);
    await expect(reopened.slider).toHaveAttribute("aria-valuetext", "19:03");
    await reopened.calendar.getByRole("button", { name: "完成", exact: true }).click();
    expect(await list()).toHaveLength(0);
    await reminders.getByRole("button", { name: "保存提醒", exact: true }).click();
    await expect.poll(async () => (await list()).length).toBe(1);
    const [saved] = await list();
    const read = () =>
      call<OwnedAutomationPlan["detail"]>(desktop, "automations.plans.read", {
        planId: saved!.planId,
      });
    // Browser timezone differs by 15/16 h; saved instant must be the Vault's +08:00.
    const instant = b13SaveDate + "T11:03:00.000Z";
    expect(await read()).toMatchObject({ policy: { fieldValues: { "trigger.at": { safeValue: instant } } } });
    const revision = (await read()).revision;
    await reminders.locator(`[data-plan-id="${saved!.planId}"]`).getByRole("button", { name: "编辑提醒" }).click();
    const webAgain = await b13OpenArc(web, field);
    await expect(webAgain.slider).toHaveAttribute("aria-valuetext", "19:03");
    await webAgain.calendar.getByRole("button", { name: "完成", exact: true }).click();
    await reminders.getByRole("button", { name: "返回", exact: true }).click();

    const desktopReminders = await b13OpenReminders(desktop, task);
    await desktopReminders
      .locator(`[data-plan-id="${saved!.planId}"]`)
      .getByRole("button", { name: "编辑提醒" })
      .click();
    const nativeField = desktopReminders.locator(".tasks-reminder-form > .hu-date-control");
    await expectDate(nativeField, b13SaveDate + "T19:03");
    const desktopArc = await b13OpenArc(desktop, nativeField);
    await expect(desktopArc.slider).toHaveAttribute("aria-valuetext", "19:03");
    await b13WaitIdle(desktopArc.card);
    const reopenedPng = await desktopArc.card.screenshot({ animations: "allow", scale: "css" });
    await testInfo.attach("B13-desktop-19-03-reopen", { body: reopenedPng, contentType: "image/png" });
    await expectCrescent(desktopArc.card, reopenedPng);
    await b13ExpectReadableShortcutTargets(desktopArc.card);
    await desktopArc.calendar.getByRole("button", { name: "完成", exact: true }).click();
    await desktopReminders.getByRole("button", { name: "返回", exact: true }).click();
    expect(await read()).toMatchObject({ revision, policy: { fieldValues: { "trigger.at": { safeValue: instant } } } });
    expect(await list()).toHaveLength(1);
  } finally {
    await browser?.close();
    await close();
  }
});

test("B12 B13 受邀 Web 触控末行编辑与取消回焦，连续横拖四时段到 19:00 后直接保存并双端重开", async () => {
  test.setTimeout(150_000);
  const { page: desktop, close } = await openOwnedApp({}, withPluginChoices({ tasks: true, automations: true }));
  let browser: Browser | undefined;
  try {
    await engineReady(desktop);
    await call(desktop, "settings.update", {
      patch: { dateTime: { zone: "Asia/Taipei" }, appearance: { motion: "reduced" } },
    });
    const task = await call<TaskDto>(desktop, "tasks.create", { title: "窄屏长列表触控编辑提醒并核对同一计划" });
    const count = 12;
    for (let day = 1; day <= count; day++) {
      await call(desktop, "automations.plans.createUser", {
        actionId: "tasks.todo.remind",
        target: { kind: "task", id: task.id },
        trigger: { kind: "once", at: `2099-04-${String(day).padStart(2, "0")}T01:30:00.000Z` },
        params: {},
        intent: "enabled",
        intentId: randomUUID(),
      });
    }
    const list = async () =>
      (
        await call<{ plans: PlanRef[] }>(desktop, "automations.plans.list", {
          reminderTaskId: task.id,
          limit: 100,
        })
      ).plans;
    const initial = await list();
    expect(initial).toHaveLength(count);
    const access = await createWebAccess(desktop, await startLocalHost(desktop), "窄屏触控提醒");
    browser = await chromium.launch({ headless: true });
    const web = await browser.newPage({
      hasTouch: true,
      locale: "zh-CN",
      timezoneId: "America/Los_Angeles",
      viewport: { width: 390, height: 568 },
    });
    await connectWebWorkbench(web, access.link);
    const writes: unknown[] = [];
    web.on("request", (request) => {
      if (request.method() !== "POST" || !request.url().endsWith("/api/v1/call")) return;
      const { capability, input } = request.postDataJSON();
      if (/^automations\.plans\.(createUser|update|delete|pause|resume)$/.test(capability))
        writes.push({ capability, input });
    });
    await web.getByTestId("workbench-nav-button").tap();
    await web.getByTestId("workbench-drawer").getByRole("button", { name: "任务", exact: true }).tap();
    await web.getByRole("button", { name: "打开任务 " + task.title, exact: true }).tap();
    const detail = web.getByTestId("task-detail");
    await expect(detail).toHaveAttribute("data-detail-task-id", task.id);
    const trigger = detail.getByTestId("task-reminders");
    await trigger.tap();
    const panel = web.getByTestId("detail-reminders");
    const rows = panel.locator("[data-plan-id]");
    const scroll = panel.locator(".tasks-reminder-body");
    const button = (name: string) => panel.getByRole("button", { name, exact: true });
    await expect(rows).toHaveCount(count);
    const cdp = await web.context().newCDPSession(web);
    const touch = (type: "touchStart" | "touchMove", x: number, y: number) =>
      cdp.send("Input.dispatchTouchEvent", { type, touchPoints: [{ id: 1, x, y }] });
    const release = (type: "touchEnd" | "touchCancel") =>
      cdp.send("Input.dispatchTouchEvent", { type, touchPoints: [] });

    await test.step("触控滚到底部，标题和末行编辑按钮仍在视口内", async () => {
      const header = panel.locator("header");
      await expect(scroll).toBeInViewport({ ratio: 1 });
      const top = (await header.boundingBox())!.y;
      const box = (await scroll.boundingBox())!;
      const remaining = () => scroll.evaluate((el) => el.scrollHeight - el.clientHeight - el.scrollTop);
      expect(await remaining()).toBeGreaterThan(1);
      for (let swipe = 0; swipe < count; swipe++) {
        const before = await remaining();
        if (before <= 1) break;
        // Reaching the last pixel does not finish a kinetic scroll. A tap
        // during that gesture stops the fling instead of activating the row.
        const gesture = await scroll.evaluateHandle((node) => {
          const controller = new AbortController();
          const events: string[] = [];
          for (const type of ["scroll", "scrollend", "touchend", "touchcancel"]) {
            node.addEventListener(type, () => events.push(type), { signal: controller.signal, passive: true });
          }
          return {
            read: () => ({ events, connected: node.isConnected, top: node.scrollTop }),
            stop: () => controller.abort(),
          };
        });
        try {
          const x = box.x + box.width / 4;
          await touch("touchStart", x, box.y + box.height * 0.85);
          try {
            for (const fraction of [0.7, 0.55, 0.4, 0.25, 0.16, 0.151, 0.15]) {
              await touch("touchMove", x, box.y + box.height * fraction);
              if ((await remaining()) <= 1) break;
            }
            // Hold contact briefly at rest before lifting, to end the gesture
            // deliberately rather than flinging over the scroll boundary.
            await web.evaluate(async () => {
              for (let n = 0; n < 8; n++) await new Promise(requestAnimationFrame);
            });
          } finally {
            await release("touchEnd");
          }
          await expect.poll(remaining).toBeLessThan(before);
          // At the physical edge Chromium can deliver touchend without scrollend.
          await expect.poll(() => gesture.evaluate((probe) => probe.read().events)).toContain("touchend");
          if ((await remaining()) > 1)
            await expect.poll(() => gesture.evaluate((probe) => probe.read().events)).toContain("scrollend");
        } finally {
          const result = await gesture.evaluate((probe) => {
            probe.stop();
            return probe.read();
          });
          await gesture.dispose();
          await test.info().attach("reminder-swipe-" + swipe, {
            body: JSON.stringify({ before, ...result }),
            contentType: "application/json",
          });
        }
      }
      await expect.poll(remaining).toBeLessThanOrEqual(1);
      await expect(header).toBeInViewport({ ratio: 1 });
      expect(Math.abs((await header.boundingBox())!.y - top)).toBeLessThanOrEqual(1);
      expect(await panel.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    });

    const planId = (await rows.last().getAttribute("data-plan-id"))!;
    const row = (owner: Locator) => owner.locator(`[data-plan-id="${planId}"]`);
    const edit = (owner: Locator) => row(owner).getByRole("button", { name: "编辑提醒", exact: true });
    const read = () => call<OwnedAutomationPlan["detail"]>(desktop, "automations.plans.read", { planId });
    const before = await read();
    expect(before.nextAt).toMatch(/^2099-04-\d\dT01:30:00\.000Z$/);
    const date = before.nextAt!.slice(0, 10);
    const field = panel.locator(".tasks-reminder-form > .hu-date-control");
    const picker = calendarTrigger(field);
    const calendar = web.getByRole("dialog", { name: "选择提醒时间", exact: true });
    const offset = await scroll.evaluate((el) => el.scrollTop);
    await test.step("取消内层日历和末行草稿，回到原按钮与滚动位置", async () => {
      await expect(edit(panel)).toBeInViewport({ ratio: 1 });
      await edit(panel).tap();
      await expectDate(field, date + "T09:30");
      await picker.tap();
      await expect(calendar).toBeVisible();
      await web.keyboard.press("Escape");
      await expect(calendar).toBeHidden();
      await expect(picker).toBeFocused();
      await button("返回").tap();
      await expect(edit(panel)).toBeFocused();
      await expect.poll(() => scroll.evaluate((el) => el.scrollTop)).toBe(offset);
      await expect(edit(panel)).toBeInViewport({ ratio: 1 });
      expect(writes).toEqual([]);
      expect(await list()).toEqual(initial);
    });

    await edit(panel).tap();
    await picker.tap();
    const card = calendar.locator(".hu-time-arc");
    const slider = card.getByRole("slider", { name: "时刻滑尺", exact: true });
    await expect(card.getByRole("switch", { name: "按 5 分钟吸附" })).toBeChecked();
    await slider.scrollIntoViewIfNeeded();
    await expect(slider).toBeInViewport({ ratio: 1 });
    const box = (await slider.boundingBox())!;
    const events = await slider.evaluateHandle((el) => {
      const sequence: { type: string; id: number }[] = [];
      const controller = new AbortController();
      for (const type of ["pointerdown", "pointermove", "pointercancel", "pointerup"]) {
        el.addEventListener(
          type,
          (event) => {
            if (event instanceof PointerEvent && event.isTrusted && event.pointerType === "touch")
              sequence.push({ type, id: event.pointerId });
          },
          { signal: controller.signal },
        );
      }
      return { sequence, stop: () => controller.abort() };
    });
    await test.step("同一触点横拖四时段，松手前保持原表单值", async () => {
      let held = false;
      try {
        for (const [minute, time, phase] of [
          [435, "07:15", "morning"],
          [810, "13:30", "day"],
          [1080, "18:00", "evening"],
          [1140, "19:00", "night"],
        ] as const) {
          await touch(held ? "touchMove" : "touchStart", box.x + (box.width * minute) / 1440, box.y + box.height / 2);
          held = true;
          await expect(card).toHaveAttribute("data-dragging");
          await b13CheckArc(card, time, phase);
          await expectDate(field, date + "T09:30");
        }
        await release("touchEnd");
        held = false;
        await expect(card).not.toHaveAttribute("data-dragging");
        await expectDate(field, date + "T19:00");
        const sequence = await events.evaluate((probe) => probe.sequence);
        expect(new Set(sequence.map((event) => event.id)).size).toBe(1);
        expect(sequence.map((event) => event.type).join(" ")).toMatch(/^pointerdown( pointermove){3,} pointerup$/);
        await test.info().attach("reminder-touch.json", {
          body: JSON.stringify({ box, sequence, offset }),
          contentType: "application/json",
        });
      } finally {
        if (held) await release("touchCancel");
        await events.evaluate((probe) => probe.stop());
        await events.dispose();
        await cdp.detach();
      }
    });

    await calendar.getByRole("button", { name: "完成", exact: true }).tap();
    await expect(picker).toBeFocused();
    await expectDate(field, date + "T19:00");
    expect(writes).toEqual([]);
    await button("应用更改").tap();
    const utc = date + "T11:00:00.000Z";
    await expect(row(panel).locator("time")).toHaveAttribute("datetime", utc);
    const saved = await read();
    expect(saved.revision).not.toBe(before.revision);
    expect(saved).toMatchObject({ planId, nextAt: utc, policy: { fieldValues: { "trigger.at": { safeValue: utc } } } });
    await web.keyboard.press("Escape");
    await expect(panel).toBeHidden();
    await expect(trigger).toBeFocused();
    await web.reload();
    await engineReady(web);
    await expect(detail).toHaveAttribute("data-detail-task-id", task.id);
    await trigger.tap();
    const native = await b13OpenReminders(desktop, task);
    for (const owner of [panel, native]) {
      await expect(owner.locator("[data-plan-id]")).toHaveCount(count);
      await expect(row(owner)).toHaveAttribute("data-plan-revision", saved.revision);
      await expect(row(owner).locator("time")).toHaveAttribute("datetime", utc);
      if (owner === panel) await edit(owner).tap();
      else await edit(owner).click();
      await expectDate(owner.locator(".tasks-reminder-form > .hu-date-control"), date + "T19:00");
    }
    const others = (plans: PlanRef[]) =>
      plans.filter((plan) => plan.planId !== planId).map(({ planId, revision }) => ({ planId, revision }));
    expect(others(await list())).toEqual(others(initial));
    expect(writes).toMatchObject([
      {
        capability: "automations.plans.update",
        input: { planId, expectedRevision: before.revision, patch: { "trigger.at": utc } },
      },
    ]);
  } finally {
    await browser?.close();
    await close();
  }
});

test("B13 全天拖动与夜间月亮：原 ClockField 与 DST 日期的真实入口", async () => {
  test.setTimeout(150_000);
  const { app, page, vault, close } = await test.step("B13-native-01-open-app", () => openOwnedApp());
  let firstFailure: { error: unknown } | undefined;
  let disposeFailedLayout: (() => Promise<void>) | undefined;
  try {
    await test.step("B13-native-02-engine-ready", () => engineReady(page));
    await test.step("B13-native-03-workbench-zone", () =>
      call(page, "settings.update", { patch: { dateTime: { zone: "Asia/Taipei" } } }));
    await test.step("B13-native-04-open-automations", () => openModuleFromDrawer(page, "自动化"));
    const dir = page.getByTestId("plan-directory");
    await test.step("B13-native-05-plan-directory", async () => {
      if (!(await dir.isVisible())) await page.getByRole("button", { name: "计划", exact: true }).click();
    });
    const list = () =>
      call<{ plans: PlanRef[] }>(page, "automations.plans.list", {
        actionId: DOMAIN_AUTOMATION_ACTIONS.reminder,
        managementKind: "user",
        limit: 10,
      });
    await test.step("B13-native-06-open-create", () =>
      dir.getByRole("button", { name: "新建计划", exact: true }).click());
    const dialog = page.getByRole("dialog", { name: "新建计划", exact: true });
    await test.step("B13-native-07-action", () =>
      dialog.getByRole("combobox", { name: "动作", exact: true }).selectOption(DOMAIN_AUTOMATION_ACTIONS.reminder));
    await test.step("B13-native-08-input-text", () =>
      dialog.getByRole("textbox", { name: "提醒文本", exact: true }).fill("B13 本地时间夹具"));
    await test.step("B13-native-09-trigger", () =>
      dialog.getByRole("combobox", { name: "触发方式", exact: true }).selectOption({ label: "日历" }));
    await test.step("B13-native-10-frequency", () =>
      dialog.getByRole("combobox", { name: "周期", exact: true }).selectOption({ label: "每天" }));
    const startOn = dialog.getByRole("group", { name: "起始日期", exact: true });
    const time = dialog.getByRole("group", { name: "本地时间", exact: true });
    await test.step("B13-native-11-start-on", () => fillDate(startOn, "2099-04-13"));
    await test.step("B13-native-12-fill-time", () => fillTime(time, "07:15"));
    // React Aria's actual named TimeField group is the DateInput segment
    // container. The real clock button is its sibling inside this same field.
    const clockField = dialog.locator(".hu-date-control").filter({
      has: page.getByRole("group", { name: "本地时间", exact: true }),
    });
    const trigger = clockField.getByRole("button", { name: "选择本地时间", exact: true });
    await test.step("B13-native-13-open-clock", async () => {
      await expect(clockField).toHaveCount(1);
      await expect(clockField.getByRole("group", { name: "本地时间", exact: true })).toHaveCount(1);
      await expect(trigger).toHaveCount(1);
      await expect(trigger).toBeVisible();
      await expect(trigger).toBeEnabled();
      await trigger.click();
    });
    const clock = page.getByRole("dialog", { name: "选择本地时间", exact: true });
    const dial = clock.getByRole("slider", { name: "时刻滑尺", exact: true });
    await test.step("B13-native-14-clock-value", () => expect(dial).toHaveAttribute("aria-valuetext", "07:15"));
    // The fixture still owns this uncommitted plan and its clock only until
    // the layout and optional pointer measurements complete. No later journey may use this disposer.
    disposeFailedLayout = () => b13DisposeFailedNativeLayout(page, clock, dialog, list);
    await test.step("B13-layout-native-shortcut-targets", async () => {
      const runtime = await app.evaluate(() => ({
        electron: process.versions.electron ?? "",
        chromium: process.versions.chrome ?? "",
      }));
      expect(runtime.electron).toMatch(/^\d{1,3}\.\d{1,4}\.\d{1,8}$/);
      expect(runtime.chromium).toMatch(/^\d{1,3}\.\d{1,4}\.\d{1,8}\.\d{1,8}$/);
      await b13ExpectReadableShortcutTargets(clock.locator(".hu-time-arc"), runtime);
    });
    if (process.env["HUHU_TIME_ARC_PERF"] === "1") {
      await test.step("B13 时刻滑尺首拖与 30 次热拖动", () =>
        measureTimeArc(
          app,
          page,
          vault,
          dial,
          async (minute) => {
            await expectTime(time, minute);
            await expectDate(startOn, "2099-04-13");
          },
          async () => {
            expect((await list()).plans).toHaveLength(0);
          },
        ));
    }
    disposeFailedLayout = undefined;
    await test.step("B13-native-minute-boundaries", () =>
      b13CheckMinuteBoundaries(clock.locator(".hu-time-arc"), async (minute) => {
        await expectTime(time, minute);
        await expectDate(startOn, "2099-04-13");
      }));
    await test.step("B13-native-15-keyboard-end", async () => {
      await dial.press("End");
      await expectTime(time, "23:59");
    });
    await test.step("B13-native-16-close-return-focus", async () => {
      await clock.getByRole("button", { name: "完成", exact: true }).click();
      await expect(trigger).toBeFocused();
    });
    await test.step("B13-native-17-clock-reopen", async () => {
      await trigger.click();
      await expect(dial).toHaveAttribute("aria-valuetext", "23:59");
    });
    await test.step("B13-native-18-exact-segments", async () => {
      await fillTime(clock.locator(".hu-time-arc"), "19:03");
      await expectTime(time, "19:03");
      await expectDate(startOn, "2099-04-13");
    });
    await test.step("B13-native-19-uncommitted", async () => {
      await clock.getByRole("button", { name: "完成", exact: true }).click();
      expect((await list()).plans).toHaveLength(0);
    });
    await test.step("B13-native-20-preview", () =>
      dialog.getByRole("button", { name: "预览计划", exact: true }).click());
    await test.step("B13-native-21-save", async () => {
      await dialog.getByRole("button", { name: "保存计划", exact: true }).click();
      await expect(dialog).toBeHidden();
    });
    const [plan] = (await test.step("B13-native-22-read-list", () => list())).plans;
    expect(plan).toBeDefined();
    const detail = await test.step("B13-native-23-read-plan", () =>
      call<OwnedAutomationPlan["detail"]>(page, "automations.plans.read", { planId: plan!.planId }));
    expect(detail).toMatchObject({
      policy: {
        fieldValues: {
          "trigger.startOn": { safeValue: "2099-04-13" },
          "trigger.time": { safeValue: "19:03" },
        },
      },
    });

    await test.step("B13-native-24-dst-zone", () =>
      call(page, "settings.update", { patch: { dateTime: { zone: "America/New_York" } } }));
    const task = await test.step("B13-native-25-create-task", () =>
      call<TaskDto>(page, "tasks.create", { title: "B13 夏令时提醒夹具" }));
    const reminders = await test.step("B13-native-26-open-reminders", async () => {
      await test.step("B13-native-detail-26-plan-closed", () => expect(dialog).toBeHidden());
      // Saving selects the newly persisted plan and opens its native modal
      // details drawer. Closing the creation dialog alone does not unblock
      // the background navigation; dismiss the actual details like a user.
      const planPane = page.getByTestId("plan-pane");
      const savedRow = dir.locator(`[data-plan-id="${plan!.planId}"]`);
      await test.step("B13-native-detail-26-saved-plan-open", async () => {
        await expect(planPane).toBeVisible();
        await expect(page.locator('dialog:modal[data-testid="plan-pane"]')).toHaveCount(1);
        await expect(savedRow).toHaveAttribute("data-selected", "true");
        const heading = planPane.getByTestId("rule-detail").getByRole("heading", {
          level: 2,
          name: detail.title,
          exact: true,
        });
        await expect(heading).toBeVisible();
        await expect(heading).toBeFocused();
      });
      await test.step("B13-native-detail-26-saved-plan-dismissed", async () => {
        await planPane.getByRole("button", { name: "关闭详情", exact: true }).click();
        await expect(page.locator('dialog[open][data-testid="plan-pane"]')).toHaveCount(0);
        await expect(page.locator("dialog:modal")).toHaveCount(0);
        await expect(savedRow.getByTestId("rule-row")).toBeVisible();
        await expect(savedRow).not.toHaveAttribute("data-selected", "true");
        // The newly created plan now has its own opener, which takes precedence over the search fallback.
        await expect(savedRow.locator('button[aria-haspopup="dialog"]')).toBeFocused();
        expect(
          await call<OwnedAutomationPlan["detail"]>(page, "automations.plans.read", { planId: plan!.planId }),
        ).toMatchObject({ planId: plan!.planId, revision: detail.revision });
      });
      return b13OpenReminders(page, task, true);
    });
    await test.step("B13-native-27-add-reminder", () =>
      reminders.getByRole("button", { name: "添加提醒", exact: true }).click());
    const field = reminders.locator(".tasks-reminder-form > .hu-date-control");
    await test.step("B13-native-28-gap-date", () => fillDate(field, "2099-03-08T01:30"));
    const gap = await test.step("B13-native-29-gap-open", () => b13OpenArc(page, field));
    await test.step("B13-native-30-gap-invalid", async () => {
      await fillTime(gap.card, "02:30");
      await expect(gap.calendar).toContainText("此时区没有这个时间");
    });
    const save = reminders.getByRole("button", { name: "保存提醒", exact: true });
    await test.step("B13-native-31-gap-save-block", async () => {
      await expect(save).toBeDisabled();
      await gap.calendar.getByRole("button", { name: "完成" }).click();
    });
    await test.step("B13-native-32-overlap-date", () => fillDate(field, "2099-11-01T00:30"));
    const overlap = await test.step("B13-native-33-overlap-open", () => b13OpenArc(page, field));
    await test.step("B13-native-34-overlap-block", async () => {
      await fillTime(overlap.card, "01:30");
      await expect(overlap.calendar.getByRole("radiogroup", { name: "该时刻出现两次" })).toBeVisible();
      await expect(save).toBeDisabled();
    });
    await test.step("B13-native-35-overlap-resolve", async () => {
      const choices = overlap.calendar.getByRole("radiogroup", { name: "该时刻出现两次" });
      const later = choices.getByRole("radio", { name: "较晚（第二次）", exact: true });
      const laterLabel = choices.locator("label").filter({
        has: page.getByRole("radio", { name: "较晚（第二次）", exact: true }),
      });
      // React Aria's actual native radio is visually hidden inside this visible, styled label.
      // Use the real pointer target instead of forcing a click on its clipped input.
      await expect(later).toHaveCount(1);
      await expect(later).toBeEnabled();
      await expect(later).not.toBeChecked();
      await expect(laterLabel).toHaveCount(1);
      await expect(laterLabel).toBeVisible();
      await laterLabel.click();
      await expect(later).toBeChecked();
      await overlap.calendar.getByRole("button", { name: "完成" }).click();
      await expect(save).toBeEnabled();
    });
    await test.step("B13-native-36-save-reminder", () => save.click());
    const plans = async () =>
      (
        await call<{ plans: PlanRef[] }>(page, "automations.plans.list", {
          limit: 10,
          reminderTaskId: task.id,
        })
      ).plans;
    await test.step("B13-native-37-read-reminder", () => expect.poll(async () => (await plans()).length).toBe(1));
    const [created] = await plans();
    const saved = await call<OwnedAutomationPlan["detail"]>(page, "automations.plans.read", {
      planId: created!.planId,
    });
    expect(saved).toMatchObject({
      policy: { fieldValues: { "trigger.at": { safeValue: "2099-11-01T06:30:00.000Z" } } },
    });
    await test.step("B13-native-38-edit-reminder", () =>
      reminders.locator(`[data-plan-id="${created!.planId}"]`).getByRole("button", { name: "编辑提醒" }).click());
    const again = await test.step("B13-native-39-overlap-reopen", () => b13OpenArc(page, field));
    await test.step("B13-native-40-reopen-value", async () => {
      await expect(again.slider).toHaveAttribute("aria-valuetext", "01:30");
      await expect(again.calendar.getByRole("radio", { name: "较晚（第二次）" })).toBeChecked();
    });
    await test.step("B13-native-41-return-list", async () => {
      await again.calendar.getByRole("button", { name: "完成" }).click();
      await reminders.getByRole("button", { name: "返回", exact: true }).click();
    });
  } catch (error) {
    firstFailure = { error };
    throw error;
  } finally {
    await test.step("B13-native-42-close-app", async () => {
      if (!firstFailure || !disposeFailedLayout) {
        // The ordinary successful (or later failed) journey retains its original close.
        await close();
        return;
      }

      const cleanupFailures: unknown[] = [];
      try {
        await disposeFailedLayout();
      } catch (error) {
        cleanupFailures.push(new Error("B13 failed-layout dialog cleanup", { cause: error }));
      }
      try {
        // A bounded step within the existing 150 s case, not a replacement
        // for the externally supervised natural owned close.
        await test.step("B13-native-cleanup-05-owned-close", () => close(), { timeout: 30_000 });
      } catch (error) {
        cleanupFailures.push(new Error("B13 failed-layout owned application close", { cause: error }));
      }
      if (cleanupFailures.length) {
        throw new AggregateError([firstFailure.error, ...cleanupFailures], "B13 original failure and cleanup");
      }
    });
  }
});

// Only an early layout or pointer measurement failure of the isolated Native fixture calls this.
// Use the existing user-facing dismissal sequence; never accept a save or
// mutate another page, and never silently claim that an unknown draft is gone.
async function b13DisposeFailedNativeLayout(
  page: Page,
  clock: Locator,
  editor: Locator,
  list: () => Promise<{ plans: PlanRef[] }>,
) {
  // A nested modal may make its still-open parent aria-hidden: identify the
  // known owner physically, but issue actions only through the original active
  // accessible controls in the same private page.
  const clockOwner = page.getByRole("dialog", { name: "选择本地时间", exact: true, includeHidden: true });
  const editorOwner = page.getByRole("dialog", { name: "新建计划", exact: true, includeHidden: true });
  const discardOwner = page.getByRole("dialog", { name: "放弃未保存的更改？", exact: true, includeHidden: true });
  const discardDialog = page.getByRole("dialog", { name: "放弃未保存的更改？", exact: true });
  const proof = {
    protocol: 1,
    earlyFailedLayout: true,
    clockWasVisible: false,
    clockDismissed: false,
    editorWasVisible: false,
    editorDismissRequested: false,
    discardWasVisible: false,
    discardConfirmed: false,
    editorGone: false,
    planCount: null as number | null,
    zeroUncommittedProven: false,
    cleanupComplete: false,
  };
  try {
    await test.step(
      "B13-native-cleanup-01-clock",
      async () => {
        const count = await clockOwner.count();
        if (count > 1) throw new Error("B13 original clock fixture is not unique");
        proof.clockWasVisible = count === 1 && (await clockOwner.isVisible());
        if (!proof.clockWasVisible) return;
        if (
          (await editorOwner.count()) !== 1 ||
          !(await editorOwner.evaluate(
            (element) => element.isConnected && element instanceof HTMLDialogElement && element.open,
          )) ||
          (await clock.count()) !== 1 ||
          !(await clock.isVisible())
        ) {
          throw new Error("B13 original plan owner is not visible");
        }
        await clock.getByRole("button", { name: "完成", exact: true }).click({ timeout: 5_000 });
        await expect(clockOwner).toBeHidden({ timeout: 5_000 });
        proof.clockDismissed = true;
      },
      { timeout: 12_000 },
    );
    await test.step(
      "B13-native-cleanup-02-editor",
      async () => {
        const count = await editorOwner.count();
        if (count > 1 || (await discardOwner.count()) > 1) {
          throw new Error("B13 original plan fixture is not unique");
        }
        proof.editorWasVisible = count === 1 && (await editorOwner.isVisible());
        if (!proof.editorWasVisible) {
          if (await discardOwner.isVisible()) throw new Error("B13 discard dialog has no proven original editor");
          return;
        }
        if (!(await discardOwner.isVisible())) {
          if ((await editor.count()) !== 1 || !(await editor.isVisible()))
            throw new Error("B13 original plan is not the active dialog");
          await editor.getByRole("button", { name: "关闭", exact: true }).click({ timeout: 5_000 });
          proof.editorDismissRequested = true;
        }
        await expect
          .poll(async () => (await discardOwner.isVisible()) || !(await editorOwner.isVisible()), { timeout: 5_000 })
          .toBe(true);
      },
      { timeout: 12_000 },
    );
    await test.step(
      "B13-native-cleanup-03-discard",
      async () => {
        if ((await discardOwner.count()) > 1) throw new Error("B13 original discard fixture is not unique");
        proof.discardWasVisible = await discardOwner.isVisible();
        if (proof.discardWasVisible) {
          if (!proof.editorWasVisible || (await discardDialog.count()) !== 1 || !(await discardDialog.isVisible())) {
            throw new Error("B13 discard has no proven original plan");
          }
          await discardDialog.getByRole("button", { name: "放弃更改", exact: true }).click({ timeout: 5_000 });
          await expect(discardOwner).toBeHidden({ timeout: 5_000 });
          proof.discardConfirmed = true;
        }
        await expect(editorOwner).toBeHidden({ timeout: 5_000 });
        proof.editorGone = true;
      },
      { timeout: 12_000 },
    );
    await test.step(
      "B13-native-cleanup-04-uncommitted",
      async () => {
        const result = await list();
        proof.planCount = result.plans.length;
        expect(result.plans).toHaveLength(0);
        proof.zeroUncommittedProven = true;
      },
      { timeout: 8_000 },
    );
    proof.cleanupComplete = true;
  } finally {
    await test.info().attach("B13-native-failed-layout-cleanup", {
      contentType: "application/json",
      body: JSON.stringify(proof),
    });
  }
}

// Read only the known synthetic card and its fixed layout ancestors. No text,
// arbitrary selectors, font names, source paths, URLs, network, input, or layout mutation.
async function b13CalibrationGeometry(card: Locator) {
  return card.evaluate(
    (root) => {
      const base = root.getBoundingClientRect();
      const px = (value: string) => (/^-?\d+(?:\.\d+)?px$/.test(value) ? Number.parseFloat(value) : null);
      const take = (node: Element | null) => {
        if (!node) return null;
        const r = node.getBoundingClientRect();
        const style = getComputedStyle(node);
        const family = style.fontFamily.includes("Noto Sans SC Variable")
          ? "noto-sc"
          : style.fontFamily.includes("JetBrains Mono Variable")
            ? "jetbrains-mono"
            : "other";
        const display = [
          "block",
          "flex",
          "grid",
          "inline",
          "inline-flex",
          "inline-grid",
          "inline-block",
          "contents",
          "none",
        ].includes(style.display)
          ? style.display
          : "other";
        const direction = ["row", "row-reverse", "column", "column-reverse"].includes(style.flexDirection)
          ? style.flexDirection
          : "other";
        const rows = style.gridTemplateRows.split(" ");
        const gridRows = rows.length <= 8 && rows.every((value) => px(value) !== null) ? rows.map(px) : null;
        return {
          rect: [r.x - base.x, r.y - base.y, r.width, r.height],
          font: [
            px(style.fontSize),
            px(style.lineHeight),
            /^\d{1,4}$/.test(style.fontWeight) ? Number(style.fontWeight) : null,
            px(style.letterSpacing),
          ],
          family,
          height: px(style.height),
          padding: [px(style.paddingBlockStart), px(style.paddingBlockEnd)],
          margin: [px(style.marginBlockStart), px(style.marginBlockEnd)],
          border: [px(style.borderBlockStartWidth), px(style.borderBlockEndWidth)],
          overflow: [node.clientHeight, node.scrollHeight, node instanceof HTMLElement ? node.offsetHeight : null],
          gap: [px(style.rowGap), px(style.columnGap)],
          display,
          flexDirection: direction,
          gridRows,
          boxSizing:
            style.boxSizing === "border-box"
              ? "border-box"
              : style.boxSizing === "content-box"
                ? "content-box"
                : "other",
        };
      };
      const one = (selector: string) => {
        const matched = root.querySelectorAll(selector);
        return matched.length === 1 ? take(matched[0]!) : null;
      };
      const buttons = root.querySelectorAll(".hu-arc-shortcuts > button");
      const shortcuts =
        buttons.length === 3
          ? Array.from(buttons, (button) => ({
              button: take(button),
              caption: take(button.querySelector(":scope > span")),
              target: take(button.querySelector(":scope > span > strong")),
            }))
          : null;
      const axes = root.querySelectorAll("svg.hu-arc-horizon");
      const axis = axes.length === 1 && axes[0] instanceof SVGSVGElement ? axes[0] : null;
      const labelNodes = axis?.querySelectorAll("text");
      const vb = axis?.viewBox.baseVal;
      const fontRows = { unloaded: 0, loading: 0, loaded: 0, error: 0 };
      document.fonts.forEach((face) => {
        if (face.family.replace(/^["']|["']$/g, "") === "Noto Sans SC Variable") fontRows[face.status]++;
      });
      return {
        cardViewport: [base.x, base.y, base.width, base.height],
        nodes: {
          card: take(root),
          heading: one(".hu-arc-heading"),
          headingTitle: one(".hu-arc-heading > strong"),
          switch: one(".hu-arc-heading .hu-switch"),
          readout: one(".hu-arc-readout"),
          segments: one(".hu-arc-readout .hu-date-segments"),
          dial: one(".hu-arc-dial"),
          horizon: take(axis),
          shortcuts: one(".hu-arc-shortcuts"),
          layout: take(root.closest(".hu-date-time-layout")),
          popover: take(root.closest(".hu-date-popover")),
        },
        shortcutCount: buttons.length,
        shortcuts,
        svg: {
          viewBox: vb ? [vb.x, vb.y, vb.width, vb.height] : null,
          labelCount: labelNodes?.length ?? 0,
          labels: labelNodes?.length === 5 ? Array.from(labelNodes, take) : null,
        },
        fonts: {
          status: document.fonts.status === "loaded" ? "loaded" : "loading",
          notoFaces: fontRows,
          rootSize: px(getComputedStyle(document.documentElement).fontSize),
          bodySize: px(getComputedStyle(document.body).fontSize),
        },
      };
    },
    undefined,
    { timeout: 1000 },
  );
}

// S13's approved two-line shortcut typography (prototype/time-arc.css) uses
// unitless 1.45 leading. Accent and target font sizes remain independent A15
// roles. Inspect real visible controls and their content, never the screenshot
// or invented dimensions. This does not run while a trusted gesture is held.
async function b13ExpectReadableShortcutTargets(card: Locator, nativeRuntime?: { electron: string; chromium: string }) {
  await expect(card.locator(".hu-arc-shortcuts > button")).toHaveCount(3);
  for (const button of await card.locator(".hu-arc-shortcuts > button").all()) {
    await expect(button).toBeVisible();
    await expect(button.locator(":scope > span")).toBeVisible();
    await expect(button.locator(":scope > span > strong")).toBeVisible();
  }
  const readRenderedLayout = () =>
    card.evaluate((root) => {
      const inside = (outer: DOMRect, inner: DOMRect) =>
        inner.top >= outer.top &&
        inner.bottom <= outer.bottom &&
        inner.left >= outer.left &&
        inner.right <= outer.right;
      const directTextRects = (element: HTMLElement) =>
        Array.from(element.childNodes)
          .filter((node) => node.nodeType === Node.TEXT_NODE)
          .flatMap((node) => {
            const range = element.ownerDocument.createRange();
            range.selectNodeContents(node);
            return Array.from(range.getClientRects()).filter((rect) => rect.width > 0 && rect.height > 0);
          });
      const ratio = (element: HTMLElement) => {
        const style = getComputedStyle(element);
        return Number.parseFloat(style.lineHeight) / Number.parseFloat(style.fontSize);
      };
      const hasReadableLeading = (element: HTMLElement) => Math.abs(ratio(element) - 1.45) < 0.005;
      const cardBounds = root.getBoundingClientRect();
      return Array.from(root.querySelectorAll<HTMLButtonElement>(".hu-arc-shortcuts > button"), (button) => {
        const caption = button.querySelector<HTMLElement>(":scope > span");
        const target = caption?.querySelector<HTMLElement>(":scope > strong");
        if (!caption || !target) return null;
        const bounds = button.getBoundingClientRect();
        const captionRects = directTextRects(caption);
        const targetRects = directTextRects(target);
        const visibleTextRects = [...captionRects, ...targetRects];
        return {
          hitTargetAtLeast44: bounds.width >= 44 && bounds.height >= 44,
          approvedCompactLeading: hasReadableLeading(caption) && hasReadableLeading(target),
          separateTextSizes:
            Number.parseFloat(getComputedStyle(target).fontSize) >
            Number.parseFloat(getComputedStyle(caption).fontSize),
          contentInsideTarget:
            inside(bounds, caption.getBoundingClientRect()) && inside(bounds, target.getBoundingClientRect()),
          textRectsInsideTarget:
            captionRects.length > 0 &&
            targetRects.length > 0 &&
            visibleTextRects.every((rect) => inside(bounds, rect) && inside(cardBounds, rect)),
          targetInsideCard: inside(cardBounds, bounds),
          noContentClipping:
            button.scrollHeight <= button.clientHeight + 1 && button.scrollWidth <= button.clientWidth + 1,
        };
      });
    });
  let observed: Awaited<ReturnType<typeof readRenderedLayout>> = [];
  // First prove normal geometry and rendered text boxes. The subsequent
  // prototype-leading assertion applies to the same actual successful sample;
  // a failure of physical visibility cannot stand in for the expected old
  // inherited-leading regression.
  await expect
    .poll(async () => {
      observed = await readRenderedLayout();
      return observed.map(
        (row) =>
          row && {
            hitTargetAtLeast44: row.hitTargetAtLeast44,
            separateTextSizes: row.separateTextSizes,
            contentInsideTarget: row.contentInsideTarget,
            textRectsInsideTarget: row.textRectsInsideTarget,
            targetInsideCard: row.targetInsideCard,
            noContentClipping: row.noContentClipping,
          },
      );
    })
    .toEqual(
      Array.from({ length: 3 }, () => ({
        hitTargetAtLeast44: true,
        separateTextSizes: true,
        contentInsideTarget: true,
        textRectsInsideTarget: true,
        targetInsideCard: true,
        noContentClipping: true,
      })),
    );
  if (nativeRuntime) {
    const layout = await card.evaluate((root) => {
      const box = (element: Element) => {
        const r = element.getBoundingClientRect();
        return [r.width, r.height];
      };
      const font = (element: Element) => {
        const css = getComputedStyle(element);
        return {
          size: Number.parseFloat(css.fontSize),
          leading: Number.parseFloat(css.lineHeight),
          family: css.fontFamily.includes("Noto Sans SC Variable") ? "noto-sc" : "other",
        };
      };
      const notoFaces = { unloaded: 0, loading: 0, loaded: 0, error: 0 };
      document.fonts.forEach((face) => {
        if (face.family.replace(/^["']|["']$/g, "") === "Noto Sans SC Variable") notoFaces[face.status]++;
      });
      return {
        viewport: [innerWidth, innerHeight],
        display: [screen.width, screen.height],
        dpr: devicePixelRatio,
        scale: visualViewport?.scale ?? null,
        fontStatus: document.fonts.status,
        notoFaces,
        card: box(root),
        shortcuts: Array.from(root.querySelectorAll<HTMLButtonElement>(".hu-arc-shortcuts > button"), (button) => {
          const caption = button.querySelector<HTMLElement>(":scope > span");
          const target = caption?.querySelector<HTMLElement>(":scope > strong");
          if (!caption || !target) return null;
          return {
            button: box(button),
            caption: { box: box(caption), ...font(caption) },
            target: { box: box(target), ...font(target) },
          };
        }),
      };
    });
    await test.info().attach("B13-native-shortcut-layout-readback", {
      contentType: "application/json",
      body: JSON.stringify({
        protocol: 1,
        runtime: nativeRuntime,
        afterPhysicalAssertions: true,
        separateRendererSample: true,
        priorSampleLeading: observed.map((row) => row?.approvedCompactLeading ?? false),
        layout,
      }),
    });
  }
  expect(observed.map((row) => row?.approvedCompactLeading ?? false)).toEqual([true, true, true]);
}
