import { chromium, expect, test, type Page } from "@playwright/test";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { enterMotionModule } from "../helpers/ux-motion-journeys.js";
import { openUxMotionApp, readUxMotionCounts, uxMotionRecordCount } from "../helpers/ux-motion-vault.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

interface Capture {
  id: string;
  title: string;
  body: string;
  status: "pending" | "processed" | "dismissed";
  source: string;
  version: string;
  result: { kind: string; id: string } | null;
}

const inbox = (page: Page) => page.getByTestId("inbox-module");
const row = (page: Page, title: string) =>
  inbox(page)
    .getByRole("tabpanel")
    .getByTestId("capture-item")
    .filter({ has: page.getByText(title, { exact: true }) });
const readInbox = (page: Page) => call<Capture[]>(page, "inbox.list", {});
const captureByTitle = async (page: Page, title: string) => {
  const candidates = await call<Capture[]>(page, "inbox.list", { query: title });
  const matches = candidates.filter((capture) => capture.title === title);
  expect(matches).toHaveLength(1);
  return matches[0]!;
};
const detailOf = (page: Page, capture: Capture) => inbox(page).locator(`[data-layer="active"] article[data-detail-capture-id="${capture.id}"]`);
const undoAction = (page: Page, message: string) => page.locator("[data-sonner-toast]").filter({ hasText: message }).getByRole("button", { name: "撤销", exact: true });

test("UX08 Electron 千条定位、归档撤销和任务／笔记／档案直达", async () => {
  const testInfo = test.info();
  test.setTimeout(150_000);
  const desktop = await openUxMotionApp();
  const { page } = desktop;
  const tracing = page.context().tracing;
  let tracingStarted = false;
  let complete = false;
  try {
    await tracing.start({ snapshots: true, screenshots: true });
    tracingStarted = true;
    const window = await desktop.app.browserWindow(page);
    await window.evaluate((native) => native.setContentSize(1280, 860));
    await engineReady(page);
    expect((await readUxMotionCounts(page)).inbox).toBe(uxMotionRecordCount);
    const destinations = [
      { label: "任务", kind: "task", record: "需要跟进", title: "真实验收任务" },
      { label: "笔记", kind: "note", record: "需要记录", title: "真实验收笔记" },
      { label: "档案", kind: "archive", record: "需要归档", title: "真实验收档案" },
    ];
    for (const { record } of destinations) await call(page, "inbox.capture", { title: record, body: "转换前原始正文" });
    const source = "来自终端的收集";
    await call(page, "inbox.capture", { title: source, body: "真实 Agent 终端来源", source: "homecli" });
    await enterMotionModule(page, "收件箱");
    const search = inbox(page).getByRole("textbox", { name: "搜索收集内容…" });
    await search.fill("需要归档");
    await row(page, "需要归档").click();
    await expect(inbox(page).getByRole("button", { name: "转为档案", exact: true })).toBeDisabled();
    await inbox(page).getByRole("button", { name: "打开档案类型", exact: true }).click();
    await expect(page.getByTestId("archives-home")).toBeVisible();
    const types = await call<{ path: string }>(page, "archives.types.save", { name: "整理资料", fields: [] });
    await enterMotionModule(page, "收件箱");
    const tail = await captureByTitle(page, "UX12 收件 0");
    await search.fill(tail.title);
    await expect(row(page, tail.title)).toBeInViewport();
    await row(page, tail.title).click();
    const tailDetail = detailOf(page, tail);
    await expect(tailDetail.getByRole("heading", { name: tail.title, exact: true })).toBeVisible();

    const receipt = page.waitForResponse(
      (response) => {
        const request = response.request();
        if (request.method() !== "POST" || new URL(request.url()).pathname !== "/api/v1/call") return false;
        const call = request.postDataJSON();
        return call?.capability === "inbox.dismiss" && call.input?.id === tail.id;
      },
      { timeout: 10_000 },
    );
    const [archived] = await Promise.all([receipt, tailDetail.getByRole("button", { name: "归档记录", exact: true }).click()]);
    expect(archived.request().postDataJSON().input).toEqual({ id: tail.id, expectedVersion: tail.version });
    expect(await archived.json()).toMatchObject({ ok: true, data: { id: tail.id, status: "dismissed", version: expect.any(String) } });
    expect(await captureByTitle(page, tail.title)).toMatchObject({ id: tail.id, status: "dismissed" });
    await expect(row(page, tail.title)).toHaveCount(0);
    await undoAction(page, "记录已归档").click();
    await expect(row(page, tail.title)).toBeVisible();
    expect(await captureByTitle(page, tail.title)).toMatchObject({ id: tail.id, status: "pending" });

    await search.clear();
    await inbox(page).getByRole("button", { name: "筛选", exact: true }).click();
    const filter = page.getByTestId("inbox-filter-dialog");
    await expect(filter.getByRole("option", { name: "Agent 终端", exact: true })).toHaveCount(1);
    await filter.getByRole("combobox", { name: "来源" }).selectOption({ label: "Agent 终端" });
    await filter.getByRole("button", { name: "应用筛选" }).click();
    await expect(row(page, source)).toBeVisible();
    await expect(row(page, "需要跟进")).toHaveCount(0);
    await inbox(page).getByRole("button", { name: "清除来源筛选：Agent 终端" }).click();
    await expect(search).toBeFocused();

    for (const { label, kind, record, title } of destinations) {
      await search.fill(record);
      const original = await captureByTitle(page, record);
      expect(original).toMatchObject({ status: "pending", result: null, body: "转换前原始正文" });
      const trigger = row(page, record).and(page.locator(`[data-record-id="${original.id}"] > [data-testid="capture-item"]`));
      const detail = detailOf(page, original);
      const pointer = await page.evaluateHandle(() => {
        const hits: { type: string; recordId: string | null; testId: string | null; target: string | null }[] = [];
        function observe(event: Event) {
          if (!event.isTrusted || !(event.target instanceof Element)) return;
          hits.push({
            type: event.type,
            recordId: event.target.closest("[data-record-id]")?.getAttribute("data-record-id") ?? null,
            testId: event.target.closest("button")?.getAttribute("data-testid") ?? null,
            target: event.target.localName,
          });
        }
        document.addEventListener("pointerdown", observe, true);
        document.addEventListener("click", observe, true);
        return {
          finish() {
            document.removeEventListener("pointerdown", observe, true);
            document.removeEventListener("click", observe, true);
            const activeDetail = document.querySelector('[data-layer="active"] article[data-detail-capture-id]');
            const currentRow = document.querySelector('[data-testid="capture-item"][aria-current="true"]');
            return {
              hits,
              detailId: activeDetail?.getAttribute("data-detail-capture-id") ?? null,
              detailTitle: activeDetail?.querySelector("h2")?.textContent ?? null,
              selectedId: currentRow?.closest("[data-record-id]")?.getAttribute("data-record-id") ?? null,
            };
          },
        };
      });
      let observation;
      try {
        await trigger.click();
        await expect(trigger).toHaveAttribute("aria-current", "true");
        await expect(detail.getByRole("heading", { name: record, exact: true })).toBeVisible();
      } finally {
        observation = await pointer.evaluate((listener) => listener.finish());
        await pointer.dispose();
        await testInfo.attach(`收件点击-${kind}`, { body: JSON.stringify({ expectedId: original.id, ...observation }), contentType: "application/json" });
      }
      expect(observation.hits).toEqual([expect.objectContaining({ type: "pointerdown", recordId: original.id, testId: "capture-item" }), expect.objectContaining({ type: "click", recordId: original.id, testId: "capture-item" })]);
      expect(observation).toMatchObject({ selectedId: original.id, detailId: original.id, detailTitle: record });
      await detail.getByRole("button", { name: `转为${label}`, exact: true }).click();
      const dialog = page.getByRole("dialog", { name: `转为${label}`, exact: true });
      await dialog.getByRole("textbox", { name: `${label}名称`, exact: true }).fill(title);
      const body = dialog.getByTestId("capture-body-input").getByLabel("内容", { exact: true });
      await expect(body).toBeEditable();
      await expect(body).toContainText("转换前原始正文");
      await body.fill(`${label}已编辑正文`);
      if (kind === "archive") await dialog.getByRole("combobox", { name: "档案类型" }).selectOption(types.path);
      await dialog.getByRole("button", { name: `创建${label}并完成处理` }).click();
      await expect(dialog).toBeHidden();
      const link = detail.getByRole("button", { name: `打开原${label}`, exact: true });
      await expect(link).toBeVisible();
      await expect(inbox(page).getByText(`已转为${label} · ${title}`, { exact: true })).toBeVisible();
      const converted = await captureByTitle(page, record);
      expect(converted).toMatchObject({ id: original.id, status: "processed", result: { kind, id: expect.any(String) } });
      expect(converted.body).toBe("转换前原始正文");
      await expect(inbox(page).getByText(converted.result!.id, { exact: true })).toHaveCount(0);
      await link.click();
      if (kind === "task") {
        await expect(page.getByTestId("detail-title")).toHaveText(title);
        expect(await call(page, "tasks.read", { id: converted.result!.id })).toMatchObject({ title, body: "任务已编辑正文" });
      } else if (kind === "note") {
        await expect(page.getByTestId("notes-module").getByTestId("markdown-editor")).toContainText("笔记已编辑正文");
        const note = await call<{ text: string }>(page, "notes.read", { path: `${title}.md` });
        expect(note.text.replace(/\n$/, "")).toBe("笔记已编辑正文");
      } else {
        await expect(page.getByTestId("archive-view").getByRole("heading", { name: title, exact: true })).toBeVisible();
        const archive = await call<{ name: string; body: string }>(page, "archives.read", { path: converted.result!.id });
        expect(archive.name).toBe(title);
        expect(archive.body.replace(/\n$/, "")).toBe("档案已编辑正文");
      }
      await enterMotionModule(page, "收件箱");
    }
    await inbox(page).getByRole("tab", { name: "已整理", exact: true }).click();
    await search.fill("需要跟进");
    const followUp = await captureByTitle(page, "需要跟进");
    const followUpRow = row(page, followUp.title);
    await followUpRow.click();
    await expect(followUpRow).toHaveAttribute("aria-current", "true");
    await detailOf(page, followUp).getByRole("button", { name: "撤销处理", exact: true }).click();
    await expect(page.getByText("已撤销处理，原内容仍保留", { exact: true })).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    const afterUndo = await readInbox(page);
    for (const { kind, record } of destinations) {
      const capture = afterUndo.find(({ title }) => title === record);
      if (kind === "task") expect(capture).toMatchObject({ id: followUp.id, status: "pending", result: null });
      else expect(capture).toMatchObject({ status: "processed", result: { kind } });
    }
    expect(await call(page, "tasks.list", {})).toEqual(expect.arrayContaining([expect.objectContaining({ title: "真实验收任务" })]));
    complete = true;
  } finally {
    try {
      if (tracingStarted) {
        const path = complete ? undefined : testInfo.outputPath("inbox-electron-renderer.zip");
        await tracing.stop(path ? { path } : undefined);
        if (path) await testInfo.attach("Electron 渲染端点击与 DOM", { path, contentType: "application/zip" });
      }
    } finally {
      await desktop.close();
    }
  }
});

test("UX08 公开 Web 窄屏命中、键盘返焦与批量撤销", async () => {
  test.setTimeout(90_000);
  const desktop = await openApp({}, withPluginChoices({ inbox: true }));
  try {
    await engineReady(desktop.page);
    for (const title of ["仅第一条归档", "仅第二条归档", "保留未勾选"]) await call(desktop.page, "inbox.capture", { title, body: `${title}的正文` });
    const access = await createWebAccess(desktop.page, await startLocalHost(desktop.page), "Inbox UX08 Web");
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: "zh-CN" });
      await connectWebWorkbench(page, access.link);
      await enterMotionModule(page, "收件箱");
      const pane = inbox(page).getByTestId("inbox-pane");
      await expect(pane).toHaveAttribute("data-layout", "stack");
      for (const width of [320, 390]) {
        await page.setViewportSize({ width, height: 844 });
        for (const control of [inbox(page).getByRole("button", { name: "收集", exact: true }), inbox(page).getByRole("button", { name: "筛选", exact: true }), inbox(page).getByRole("checkbox", { name: "选择收集记录 仅第一条归档" })]) {
          const bounds = await control.boundingBox();
          expect(bounds?.width).toBeGreaterThanOrEqual(44);
          expect(bounds?.height).toBeGreaterThanOrEqual(44);
        }
      }
      const selected = row(page, "保留未勾选");
      await inbox(page).getByRole("checkbox", { name: "选择收集记录 保留未勾选" }).focus();
      await page.keyboard.press("Tab");
      await expect(selected).toBeFocused();
      await selected.press("Enter");
      await expect(inbox(page).getByRole("heading", { name: "保留未勾选", exact: true })).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(selected).toBeFocused();
      const draft = inbox(page).getByRole("textbox", { name: "快速捕获想法" });
      await draft.fill("网页快速收集");
      await draft.press("Enter");
      await expect(row(page, "网页快速收集")).toBeVisible();
      await expect(draft).toHaveValue("");
      await expect(draft).toBeFocused();

      for (const title of ["仅第一条归档", "仅第二条归档"])
        await inbox(page)
          .getByRole("checkbox", { name: `选择收集记录 ${title}` })
          .tap();
      await inbox(page).getByRole("group", { name: "所选记录" }).getByRole("button", { name: "归档", exact: true }).tap();
      await expect(row(page, "仅第一条归档")).toHaveCount(0);
      await expect(row(page, "仅第二条归档")).toHaveCount(0);
      await expect(selected).toBeVisible();
      const statuses = async () => Object.fromEntries((await readInbox(desktop.page)).map(({ title, status }) => [title, status]));
      expect(await statuses()).toMatchObject({ 仅第一条归档: "dismissed", 仅第二条归档: "dismissed", 保留未勾选: "pending", 网页快速收集: "pending" });
      await undoAction(page, "已归档 2 条记录").tap();
      await expect(row(page, "仅第一条归档")).toBeVisible();
      await expect(row(page, "仅第二条归档")).toBeVisible();
      expect(await statuses()).toMatchObject({ 仅第一条归档: "pending", 仅第二条归档: "pending", 保留未勾选: "pending" });
    } finally {
      await browser.close();
    }
  } finally {
    await desktop.close();
  }
});

test("UX08 整理提醒从头部菜单打开，目录到达与草稿关闭均返焦", async () => {
  test.setTimeout(90_000);
  const { page, close } = await openApp({}, withPluginChoices({ inbox: true, automations: true }));
  let release = () => {};
  const directory = new Promise<void>((resolve) => {
    release = resolve;
  });
  try {
    await engineReady(page);
    await page.route("**/api/v1/call", async (route) => {
      if (route.request().method() === "POST" && route.request().postDataJSON()?.capability === "automations.plans.actions") await directory;
      await route.continue();
    });
    await enterMotionModule(page, "收件箱");
    const menu = inbox(page).getByRole("button", { name: "收件箱更多操作", exact: true });
    const entry = page.getByRole("menuitem", { name: "安排整理提醒", exact: true });
    await menu.focus();
    await menu.press("Enter");
    await expect(entry).toBeFocused();
    await entry.press("Enter");
    const waiting = page.getByRole("dialog", { name: "收件箱整理提醒", exact: true });
    await expect(waiting.getByText("正在读取动作目录…")).toBeVisible();
    await page.keyboard.press("Escape");
    release();
    await expect(waiting).toBeHidden();
    await expect(page.getByRole("dialog", { name: "新建计划" })).toBeHidden();
    await expect(menu).toBeFocused();

    await menu.press("Enter");
    await entry.press("Enter");
    const plan = page.getByRole("dialog", { name: "新建计划", exact: true });
    await expect(plan.getByRole("combobox", { name: "动作", exact: true })).toBeFocused();
    await plan.getByText("从模板填入", { exact: true }).click();
    await plan.getByRole("button", { name: "收件箱整理提醒", exact: true }).click();
    await page.keyboard.press("Escape");
    const confirmation = page.getByRole("dialog", { name: "放弃未保存的更改？", exact: true });
    await expect(confirmation.getByRole("button", { name: "继续编辑" })).toBeFocused();
    await confirmation.getByRole("button", { name: "继续编辑" }).click();
    await expect(confirmation).toBeHidden();
    await expect(plan).toBeVisible();
    await expect(plan.locator(":focus")).toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(confirmation.getByRole("button", { name: "继续编辑" })).toBeFocused();
    await confirmation.getByRole("button", { name: "放弃更改" }).click();
    await expect(plan).toBeHidden();
    await expect(menu).toBeFocused();
  } finally {
    release();
    await page.unrouteAll({ behavior: "wait" });
    await close();
  }
});
