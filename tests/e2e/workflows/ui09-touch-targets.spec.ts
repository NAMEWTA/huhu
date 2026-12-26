import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium, expect, test, type Browser, type CDPSession, type Locator, type Page } from "@playwright/test";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { withTouchMailAccount } from "../helpers/touch-mail-account.js";
import { enterMotionModule } from "../helpers/ux-motion-journeys.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

// Electron 的持久上下文通过 CDP 模拟触摸，不能使用要求 hasTouch 上下文的 Locator.tap。
async function touchCenter(cdp: CDPSession, target: Locator) {
  await target.click({ trial: true });
  const box = (await target.boundingBox())!;
  const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [point] });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
}

/** 先用键盘进入，再核对实际接收触摸的节点。边界取自按钮或分隔条自身，不计外层留白。 */
async function touchEdge(cdp: CDPSession, target: Locator, neighbor: Locator, edge: "left" | "right", drag = 0) {
  await expect(target).toBeVisible();
  // 日期网格只有选中日接受 Tab。先走真实入口，再单独量相邻日期的焦点环和触摸命中。
  const roving = (await target.getAttribute("data-date")) !== null;
  const entry = roving ? target.page().getByTestId("task-calendar").locator('button[data-date][tabindex="0"]') : target;
  await entry.press("Shift+Tab");
  await expect(entry).not.toBeFocused();
  await target.page().keyboard.press("Tab");
  await expect(entry).toBeFocused();
  if (roving) await target.focus();
  await expect(target).toBeFocused();
  await target.scrollIntoViewIfNeeded();
  const initialWidth = await target.evaluate((node) => getComputedStyle(node).outlineWidth);
  const changed = await target.page().addStyleTag({ content: ":root { --focus-width: 4px; }" });
  let changedWidth: string;
  try {
    changedWidth = await target.evaluate((node) => getComputedStyle(node).outlineWidth);
  } finally {
    await changed.evaluate((node) => {
      if (!(node instanceof HTMLStyleElement)) throw new Error("实际样式夹具元素身份无效");
      node.remove();
    });
  }
  const sample = await target.evaluate((node) => {
    const { left, right, top, bottom, width, height } = node.getBoundingClientRect();
    const style = getComputedStyle(node);
    const points = [left + 2, (left + right) / 2, right - 2].flatMap((x) =>
      [top + 2, (top + bottom) / 2, bottom - 2].map((y) => ({
        x,
        y,
        hit: node.contains(document.elementFromPoint(x, y)),
      })),
    );
    return {
      module: document.querySelector('[data-module-id][aria-current="page"]')?.getAttribute("data-module-id"),
      controls: node.getAttribute("aria-controls"),
      name: node.getAttribute("aria-label") ?? node.textContent?.trim(),
      pressed: node.getAttribute("aria-pressed"),
      value: node.getAttribute("aria-valuenow"),
      coarse: matchMedia("(pointer: coarse)").matches,
      bounds: { left, right, top, bottom, width, height },
      points,
      visibleFocus: node.matches(":focus-visible"),
      outline: style.outlineStyle,
      outlineWidth: style.outlineWidth,
      focusToken: getComputedStyle(document.documentElement).getPropertyValue("--focus-width").trim(),
      viewport: [innerWidth, innerHeight],
      overflow: document.documentElement.scrollWidth - innerWidth,
    };
  });
  const adjacent = await neighbor.boundingBox();
  const box = sample.bounds;
  const start = { x: edge === "left" ? box.left + 2 : box.right - 2, y: (box.top + box.bottom) / 2 };
  const trace = await target.evaluateHandle((node) => {
    const events: {
      event: string;
      pointer: string;
      trusted: boolean;
      hit: boolean;
      x: number;
      y: number;
      value: string | null;
    }[] = [];
    const listeners = new AbortController();
    function record(event: Event) {
      if (!(event instanceof PointerEvent)) return;
      events.push({
        event: event.type,
        pointer: event.pointerType,
        trusted: event.isTrusted,
        hit: event.target instanceof Node && node.contains(event.target),
        x: event.clientX,
        y: event.clientY,
        value: node.getAttribute("aria-valuenow"),
      });
    }
    for (const type of ["pointerdown", "pointerup", "pointercancel", "click"])
      document.addEventListener(type, record, { capture: true, passive: true, signal: listeners.signal });
    return { events, stop: () => listeners.abort() };
  });
  let events: object[];
  try {
    expect(sample.coarse).toBe(true);
    expect(sample.visibleFocus).toBe(true);
    expect(sample.outline).toBe("solid");
    expect([initialWidth, changedWidth, sample.outlineWidth]).toEqual(["2px", "4px", "2px"]);
    expect(sample.outlineWidth).toBe(sample.focusToken);
    expect(sample.overflow).toBe(0);
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(sample.points.filter((point) => !point.hit)).toEqual([]);
    expect(adjacent).not.toBeNull();
    if (edge === "left") expect(adjacent!.x + adjacent!.width).toBeLessThanOrEqual(box.left);
    else expect(adjacent!.x).toBeGreaterThanOrEqual(box.right);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [start] });
    try {
      if (drag) {
        await expect(target).toHaveAttribute("data-resizing", "true");
        await cdp.send("Input.dispatchTouchEvent", {
          type: "touchMove",
          touchPoints: [{ x: start.x + drag, y: start.y }],
        });
        // 受控栏在分隔条右侧时向右拖动会减小栏宽。
        await expect(target).toHaveAttribute(
          "aria-valuenow",
          String(Number(sample.value) + (edge === "left" ? drag : -drag)),
        );
      }
    } finally {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    }
    if (drag) await expect(target).not.toHaveAttribute("data-resizing", "true");
    else
      await expect
        .poll(() => trace.evaluate((probe) => probe.events.some(({ event }) => event === "click")))
        .toBe(true);
  } finally {
    events = await trace.evaluate((probe) => {
      probe.stop();
      return probe.events;
    });
    await trace.dispose();
    const label = sample.pressed === null ? sample.name : `${sample.name} · pressed=${sample.pressed}`;
    await test.info().attach(`${sample.module ?? "H5"} · ${label} · ${edge} · ${sample.viewport[0]}px`, {
      contentType: "application/json",
      body: JSON.stringify({ ...sample, initialWidth, changedWidth, adjacent, start, drag, events }, null, 2),
    });
  }
  const expected = drag ? ["pointerdown", "pointerup"] : ["pointerdown", "pointerup", "click"];
  expect(events).toMatchObject(expected.map((event) => ({ event, pointer: "touch", trusted: true, hit: true })));
}

async function notes(page: Page, cdp: CDPSession, narrow: boolean) {
  await enterMotionModule(page, "知识库");
  const explorer = page.getByRole("complementary", { name: "知识库", exact: true });
  await explorer.getByRole("button", { name: "标签列表", exact: true }).press("Enter");
  await page.getByTestId("notes-tags-full-view").press("Enter");
  const all = explorer.getByRole("button", { name: "全部标签", exact: true });
  const tag = explorer.getByRole("button", { name: "短", exact: true });
  await expect(tag).toBeVisible();
  await expect(all).toHaveAttribute("aria-pressed", "true");
  await touchEdge(cdp, all, tag, "right");
  await expect(tag).toHaveAttribute("aria-pressed", "false");
  await touchEdge(cdp, tag, all, "left");
  await expect(tag).toHaveAttribute("aria-pressed", "true");
  await touchEdge(cdp, tag, all, "left");
  await expect(all).toHaveAttribute("aria-pressed", "false");
  await expect(tag).toHaveAttribute("aria-pressed", "true");

  await explorer.getByRole("tab", { name: "档案", exact: true }).press("Enter");
  if (narrow) {
    await expect(page.getByRole("dialog", { name: "笔记列表" })).toBeHidden();
    await page.getByRole("button", { name: "笔记列表", exact: true }).click();
  }
  const toggle = explorer.getByRole("button", { name: /^(展开|折叠) 通讯录$/ });
  const type = explorer.getByRole("button", { name: /^通讯录/ });
  const record = explorer.getByRole("button", { name: "张三", exact: true });
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await touchEdge(cdp, toggle, type, "right");
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(record).toBeVisible();
  await expect(type).not.toHaveAttribute("aria-current", "true");
  await touchEdge(cdp, toggle, type, "right");
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(record).toBeHidden();
  await expect(type).not.toHaveAttribute("aria-current", "true");
  if (narrow) {
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog", { name: "笔记列表" })).toBeHidden();
  }
}

async function tasks(page: Page, cdp: CDPSession, owner: Page) {
  await enterMotionModule(page, "任务");
  const name = "核对触摸边界";
  const title = page.getByRole("textbox", { name: "添加任务标题", exact: true });
  const folder = page.getByRole("button", { name: "添加到 根目录，点击更换" });
  const submit = page.getByRole("button", { name: "添加任务", exact: true });
  await title.fill(name);
  await expect(submit).toBeEnabled();
  await expect(submit).toHaveCSS("border-radius", "50%");
  await touchEdge(cdp, submit, folder, "left");
  await expect(title).toHaveValue("");
  await expect(folder).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByTestId("task-editor")).toBeHidden();
  const rows = await call<{ title: string }[]>(owner, "tasks.list", { category: "all" });
  expect(rows.filter((row) => row.title === name)).toHaveLength(1);

  const open = page.getByRole("button", { name: `打开任务 ${name}`, exact: true });
  const complete = page.getByRole("button", { name: `完成 ${name}`, exact: true });
  const undo = page.getByRole("button", { name: `撤销完成 ${name}`, exact: true });
  await expect(complete.locator(":scope > [aria-hidden]")).toHaveCSS("border-radius", "50%");
  await touchEdge(cdp, complete, open, "right");
  await expect(undo).toHaveAttribute("data-status", "completed");
  await expect(page.getByTestId("task-detail")).toBeHidden();
  await touchEdge(cdp, undo, open, "right");
  await expect(complete).toHaveAttribute("data-status", "open");
  await expect(page.getByTestId("task-detail")).toBeHidden();
}

/** 检查实际相邻的栏和控件，不能靠盖在正文或滚动条上的透明区域补足宽度。 */
async function checkTrack(left: Locator, separator: Locator, right: Locator) {
  const start = (await left.boundingBox())!;
  const track = (await separator.boundingBox())!;
  const end = (await right.boundingBox())!;
  const name = await separator.getAttribute("aria-label");
  const module = await separator
    .page()
    .locator('[data-region="rail"] [aria-current="page"]')
    .getAttribute("data-module-id");
  await test.info().attach(`${module} · ${name} · 两侧栏`, {
    contentType: "application/json",
    body: JSON.stringify({ left: start, track, right: end }),
  });
  expect(track.width).toBeGreaterThanOrEqual(44);
  expect(track.height).toBeGreaterThanOrEqual(44);
  expect(start.x + start.width).toBeLessThanOrEqual(track.x);
  expect(track.x + track.width).toBeLessThanOrEqual(end.x);
  return { left: start.width, right: end.width };
}

async function shellTracks(page: Page, cdp: CDPSession, web: boolean) {
  const separator = page.locator('.shell-module-row > [role="separator"]');
  const sidebar = page.getByRole("complementary", { name: "模块侧栏" });
  const content = page.locator('main[data-region="content"]');
  const toggle = page.getByTestId("section-nav-button");
  for (const [name, section] of [
    ["健康中心", "health-nav-logs"],
    ["账本", "ledger-nav-records"],
    ["设置", "settings-nav-shortcuts"],
  ] as const) {
    await enterMotionModule(page, name);
    const action = sidebar.getByTestId(section);
    await expect(action).toBeVisible();
    await expect(separator).toHaveAccessibleName("调整导航栏宽度");
    await separator.press("Home");
    await expect(separator).toHaveAttribute("aria-valuenow", "220");
    await touchEdge(cdp, separator, sidebar, "left", 28);
    await expect(separator).toHaveAttribute("aria-valuenow", "248");
    expect((await checkTrack(sidebar, separator, content)).left).toBe(248);
    await separator.press("ArrowRight");
    await expect(separator).toHaveAttribute("aria-valuenow", "260");
    await touchEdge(cdp, action, separator, "right");
    await expect(action).toHaveAttribute("aria-current", "page");
    await expect(separator).toHaveAttribute("aria-valuenow", "260");
    await touchCenter(cdp, toggle);
    await expect(separator).toHaveCount(0);
    await touchCenter(cdp, toggle);
    await expect(separator).toHaveAttribute("aria-valuenow", "260");
    await expect(action).toHaveAttribute("aria-current", "page");
  }
  if (!web) return;
  const viewport = page.viewportSize()!;
  await separator.focus();
  await page.setViewportSize({ ...viewport, width: 819 });
  await expect(separator).toHaveCount(0);
  await expect(toggle).toBeFocused();
  await touchCenter(cdp, toggle);
  const drawer = page.getByTestId("section-nav-drawer");
  await expect(drawer.getByTestId("settings-nav-shortcuts")).toBeFocused();
  await page.setViewportSize({ ...viewport, width: 820 });
  await expect(drawer.getByTestId("settings-nav-shortcuts")).toBeFocused();
  await page.setViewportSize({ ...viewport, width: 821 });
  await expect(drawer).toHaveCount(0);
  await expect(toggle).toBeFocused();
  await expect(separator).toHaveAttribute("aria-valuenow", "260");
  const selected = sidebar.getByTestId("settings-nav-shortcuts");
  await selected.focus();
  await page.setViewportSize({ ...viewport, width: 820 });
  await expect(toggle).toBeFocused();
  await expect(sidebar).toHaveCount(0);
  await touchCenter(cdp, toggle);
  const current = drawer.getByTestId("settings-nav-shortcuts");
  await expect(current).toBeFocused();
  await page.setViewportSize({ width: 819, height: 320 });
  await expect(current).toHaveAttribute("aria-current", "page");
  await expect(current).toBeFocused();
  await expect(current).toBeInViewport({ ratio: 1 });
  await touchCenter(cdp, current);
  await expect(toggle).toBeFocused();
  await page.setViewportSize({ ...viewport, width: 821 });
  await expect(selected).toHaveAttribute("aria-current", "page");
  await expect(separator).toHaveAttribute("aria-valuenow", "260");
  await separator.press("End");
  await expect(separator).toHaveAttribute("aria-valuenow", "300");
  expect((await checkTrack(sidebar, separator, content)).right).toBeGreaterThanOrEqual(320);
  await touchEdge(cdp, separator, sidebar, "left", -28);
  await expect(separator).toHaveAttribute("aria-valuenow", "272");
  await page.setViewportSize(viewport);
}

async function taskCalendar(page: Page, cdp: CDPSession, narrow: boolean) {
  const workspace = page.getByTestId("task-workspace");
  const active = workspace.locator('.tasks-views > [data-layer="active"]');
  const nav = workspace.getByTestId("task-nav-calendar");
  if (narrow) {
    await active.getByTestId("task-nav-toggle").tap();
    await nav.tap();
  } else {
    await touchEdge(cdp, nav, workspace.getByRole("separator", { name: "调整导航栏宽度" }), "right");
  }
  await expect(workspace.getByTestId("task-nav-drawer")).toBeHidden();
  if (narrow) await expect(active.getByTestId("task-page-title")).toBeFocused();
  const calendar = active.getByTestId("task-calendar");
  const month = calendar.getByTestId("calendar-month");
  const today = calendar.getByRole("button", { name: "今天", exact: true });
  const next = calendar.getByRole("button", { name: "下个月" });
  const before = await month.innerText();
  await touchEdge(cdp, next, today, "left");
  await expect(month).not.toHaveText(before);
  if (!narrow) {
    const quick = active.getByTestId("task-quick-title");
    await quick.fill("月历详情");
    await quick.press("Enter");
    await touchCenter(cdp, active.getByTestId("calendar-day").getByTestId("task-open"));
    await expect(workspace.getByTestId("detail-title")).toHaveValue("月历详情");
    await expect(page.locator("[data-sonner-toast]").filter({ hasText: "月历详情" })).toHaveCount(0);
  }
  const days = calendar.locator("button[data-date]");
  await days.first().scrollIntoViewIfNeeded();
  const samples = await days.evaluateAll((buttons) =>
    buttons.map((button) => {
      button.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
      const { left, top, right, bottom, width, height } = button.getBoundingClientRect();
      const corners = [left + 1, right - 1].flatMap((x) =>
        [top + 1, bottom - 1].map((y) => ({ x, y, hit: button.contains(document.elementFromPoint(x, y)) })),
      );
      return { date: button.getAttribute("data-date"), left, right, top, bottom, width, height, corners };
    }),
  );
  const list = await active
    .getByTestId("task-list")
    .evaluate((node) => ({ width: node.clientWidth, scrollWidth: node.scrollWidth }));
  await test
    .info()
    .attach("月历全部日期四角", { contentType: "application/json", body: JSON.stringify({ list, samples }, null, 2) });
  expect(list.scrollWidth).toBe(list.width);
  const prefix = samples[0]!.date!.slice(0, 7);
  const lastDay = new Date(Date.UTC(Number(prefix.slice(0, 4)), Number(prefix.slice(5)), 0)).getUTCDate();
  expect(samples.map(({ date }) => date)).toEqual(
    Array.from({ length: lastDay }, (_, i) => `${prefix}-${String(i + 1).padStart(2, "0")}`),
  );
  expect(
    samples.filter(({ width, height, corners }) => width < 44 || height < 44 || corners.some(({ hit }) => !hit)),
  ).toEqual([]);

  // 第二周固定为完整的一周，从相邻边缘点选两天，再用键盘选回第一天。
  const week = calendar.locator("tbody tr").nth(1).getByRole("button");
  const first = week.nth(0);
  const second = week.nth(1);
  for (const [date, neighbor, edge] of [
    [first, second, "right"],
    [second, first, "left"],
  ] as const) {
    await touchEdge(cdp, date, neighbor, edge);
    await expect(date).toHaveAttribute("aria-pressed", "true");
    await expect(neighbor).toHaveAttribute("aria-pressed", "false");
    await expect(active.getByTestId("calendar-day")).toContainText((await date.getAttribute("data-date"))!);
  }
  await expect(second).toHaveAttribute("tabindex", "0");
  await expect(first).toHaveAttribute("tabindex", "-1");
  await second.press("ArrowLeft");
  await expect(first).toBeFocused();
  await page.keyboard.press("Space");
  await expect(first).toHaveAttribute("aria-pressed", "true");
  await touchEdge(cdp, today, next, "right");
  await expect(month).toHaveText(before);
  await expect(calendar.locator('[aria-current="date"]')).toHaveAttribute("aria-pressed", "true");
}

async function taskTracks(page: Page, cdp: CDPSession, web: boolean) {
  const workspace = page.getByTestId("task-workspace");
  const sidebar = workspace.locator(".tasks-sidebar");
  const master = workspace.locator(".tasks-master");
  const detail = workspace.locator(".tasks-detail-pane");
  const left = workspace.getByRole("separator", { name: "调整导航栏宽度" });
  const right = workspace.getByRole("separator", { name: "调整详情栏宽度" });
  const toggle = workspace.getByTestId("task-nav-toggle");
  await expect(workspace).toHaveAttribute("data-tier", "wide");
  await touchCenter(cdp, master.getByTestId("task-open"));
  await expect(right).toHaveAttribute("aria-valuenow", "400");
  await expect(page.locator("[data-sonner-toast]").filter({ hasText: "核对触摸边界" })).toHaveCount(0);
  // 从真实默认值先往右拖。直接左移 28px 会碰到 200px 下限，无法核对完整位移。
  await expect(left).toHaveAttribute("aria-valuemin", "200");
  await expect(left).toHaveAttribute("aria-valuenow", "220");
  await touchEdge(cdp, left, sidebar, "left", 52);
  expect((await checkTrack(sidebar, left, master)).left).toBe(272);
  await touchEdge(cdp, left, sidebar, "left", -28);
  expect((await checkTrack(sidebar, left, master)).left).toBe(244);
  await left.press("ArrowRight");
  await expect(left).toHaveAttribute("aria-valuenow", "260");
  await touchEdge(cdp, right, detail, "right", 28);
  expect((await checkTrack(master, right, detail)).right).toBe(372);
  await right.press("ArrowLeft");
  await expect(right).toHaveAttribute("aria-valuenow", "388");
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("huhu.tasks.columns")!))).toEqual({
    sidebar: 260,
    detail: 388,
  });
  await touchEdge(cdp, toggle, left, "left");
  await expect(left).toHaveCount(0);
  await expect(right).toHaveAttribute("aria-valuenow", "388");
  await touchCenter(cdp, toggle);
  await expect(left).toHaveAttribute("aria-valuenow", "260");
  await touchEdge(cdp, detail.getByTestId("detail-close"), right, "left");
  await expect(right).toHaveCount(0);
  const viewport = page.viewportSize()!;
  if (web) {
    const width = viewport.width - Math.round((await workspace.boundingBox())!.width) + 980;
    await page.setViewportSize({ ...viewport, width });
    await expect.poll(async () => (await workspace.boundingBox())?.width).toBe(980);
  }
  await taskCalendar(page, cdp, false);
  await left.press("End");
  if (web) {
    await expect(left).toHaveAttribute("aria-valuenow", "252");
    await expect(right).toHaveAttribute("aria-valuenow", "320");
    const wider = await page.addStyleTag({ content: ":root { --pane-separator-size: 48px; }" });
    try {
      await expect(left).toHaveAttribute("aria-valuemax", "244");
      await expect(left).toHaveAttribute("aria-valuenow", "244");
      await expect(right).toHaveCSS("width", "48px");
      expect((await checkTrack(master, right, detail)).left).toBe(320);
    } finally {
      await wider.evaluate((node) => {
        if (!(node instanceof HTMLStyleElement)) throw new Error("实际样式夹具元素身份无效");
        node.remove();
      });
    }
    await expect(left).toHaveAttribute("aria-valuenow", "252");
  }
  expect((await checkTrack(sidebar, left, master)).right).toBeGreaterThanOrEqual(320);
  expect((await checkTrack(master, right, detail)).left).toBeGreaterThanOrEqual(320);
  if (web) {
    const width = page.viewportSize()!.width;
    await page.setViewportSize({ ...viewport, width: width - 1 });
    await expect(workspace).toHaveAttribute("data-tier", "mid");
    await expect(workspace.getByRole("separator")).toHaveCount(0);
    await expect(workspace.getByTestId("task-pane")).toHaveAttribute("data-layout", "stack");
    await expect(workspace.getByTestId("detail-title")).toHaveValue("月历详情");
    await expect(workspace.getByTestId("detail-title")).toBeFocused();
    await page.setViewportSize(viewport);
    await expect(right).toHaveAttribute("aria-valuenow", "388");
  }
}

async function mail(page: Page, cdp: CDPSession, owner: Page, narrow: boolean) {
  await enterMotionModule(page, "邮件");
  const workspace = page.getByTestId("mail-workspace");
  const pane = workspace.getByTestId("mail-pane");
  const accounts = workspace.getByRole("complementary", { name: "邮箱账号" });
  const contacts = workspace.getByRole("complementary", { name: "联系人对话" });
  const accountSeparator = workspace.getByRole("separator", { name: "调整账号栏宽度" });
  const contactSeparator = workspace.getByRole("separator", { name: "调整联系人栏宽度" });
  if (narrow) {
    await expect(pane).toHaveAttribute("data-layout", "stack");
    await expect(accountSeparator).toBeHidden();
    await expect(contactSeparator).toBeHidden();
    await workspace.getByRole("button", { name: "切换邮箱" }).tap();
    const drawer = page.getByRole("dialog", { name: "邮箱账号" });
    await drawer.getByRole("button", { name: "触控邮箱", exact: true }).tap();
    await expect(drawer).toBeHidden();
    await expect(contacts.getByRole("heading", { name: "触控邮箱" })).toBeVisible();
    return;
  }

  await expect(pane).toHaveAttribute("data-layout", "split");
  const all = accounts.getByRole("button", { name: "全部账号", exact: true });
  await expect(all).toHaveAttribute("aria-pressed", "true");
  for (const [separator, column, key] of [
    [accountSeparator, accounts, "accountWidth"],
    [contactSeparator, contacts, "contactWidth"],
  ] as const) {
    const before = Number(await separator.getAttribute("aria-valuenow"));
    await expect.poll(async () => (await column.boundingBox())?.width).toBe(before);
    await touchEdge(cdp, separator, column, "left", -28);
    const after = before - 28;
    await expect(separator).toHaveAttribute("aria-valuenow", String(after));
    await expect.poll(async () => (await column.boundingBox())?.width).toBe(after);
    await expect.poll(() => call(owner, "settings.get", {})).toMatchObject({ mail: { [key]: after } });
    await separator.press("ArrowRight");
    await expect(separator).toHaveAttribute("aria-valuenow", String(after + 12));
    await expect.poll(() => call(owner, "settings.get", {})).toMatchObject({ mail: { [key]: after + 12 } });
    await expect(all).toHaveAttribute("aria-pressed", "true");
    await expect(workspace.getByRole("dialog")).toHaveCount(0);
  }
  const accountBox = (await accountSeparator.boundingBox())!;
  const contactBox = (await contactSeparator.boundingBox())!;
  const split = (await pane.boundingBox())!;
  expect(accountBox.x + accountBox.width).toBeLessThanOrEqual((await contacts.boundingBox())!.x);
  expect(split.x + split.width - contactBox.x - contactBox.width).toBeGreaterThanOrEqual(320);

  // 把账号栏拉到上限，检查受限空间里两条轨道仍完整保留，并且不挤掉联系人栏和阅读栏。
  if (page !== owner) {
    const width = page.viewportSize()!.width - Math.round((await workspace.boundingBox())!.width) + 950;
    await page.setViewportSize({ width, height: 844 });
    await expect.poll(async () => Number(await accountSeparator.getAttribute("aria-valuemax"))).toBeLessThan(440);
    await accountSeparator.press("End");
    await expect(contactSeparator).toHaveAttribute("aria-valuenow", "160");
    await expect.poll(async () => (await contacts.boundingBox())?.width).toBe(160);
    const available = (await pane.boundingBox())!;
    const divider = (await contactSeparator.boundingBox())!;
    expect((await accountSeparator.boundingBox())!.width).toBeGreaterThanOrEqual(44);
    expect(divider.width).toBeGreaterThanOrEqual(44);
    expect(available.x + available.width - divider.x - divider.width).toBeGreaterThanOrEqual(320);
  }
}

const touchCases = [
  ["H5", 320],
  ["H5", 390],
  ["Web", 1280],
  ["Electron", 1280],
] as const;

function touchPlugins(host: (typeof touchCases)[number][0], seed?: (vault: string) => void) {
  return withPluginChoices({ mail: true, ledger: host === "Web" || host === "Electron" }, seed);
}

async function withTouchSurface(
  [host, width]: (typeof touchCases)[number],
  desktop: Pick<Awaited<ReturnType<typeof openApp>>, "app" | "page">,
  run: (page: Page, cdp: CDPSession, owner: Page, narrow: boolean) => Promise<void>,
) {
  let browser: Browser | undefined;
  try {
    const owner = desktop.page;
    const narrow = host === "H5";
    const viewport = { width, height: 844 };
    let page = owner;
    if (host === "Electron") {
      const native = await desktop.app.browserWindow(page);
      try {
        await native.evaluate((win, size) => win.setContentSize(size.width, size.height), viewport);
      } finally {
        await native.dispose();
      }
    } else {
      const { link } = await createWebAccess(owner, await startLocalHost(owner), "UI09 触控验收");
      browser = await chromium.launch();
      page = await browser.newPage({ viewport, isMobile: narrow, hasTouch: true, locale: "zh-CN" });
      await connectWebWorkbench(page, link);
    }
    const cdp = await page.context().newCDPSession(page);
    try {
      if (host === "Electron")
        await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 1 });
      await expect
        .poll(() =>
          page.evaluate(() => ({
            width: innerWidth,
            coarse: matchMedia("(pointer: coarse)").matches,
            touch: navigator.maxTouchPoints > 0,
          })),
        )
        .toEqual({ width, coarse: true, touch: true });
      await run(page, cdp, owner, narrow);
    } finally {
      await cdp.detach();
    }
  } finally {
    await browser?.close();
  }
}

async function prepareArchives(owner: Page) {
  await call(owner, "archives.types.save", { name: "通讯录", fields: [{ name: "电话", type: "text" }] });
  await call(owner, "archives.create", { type: "通讯录", name: "张三", fields: { 电话: "123" } });
}

async function shellButtons(page: Page, narrow: boolean) {
  const footer = page.locator(narrow ? ".shell-window-titlebar" : "footer.shell-status-bar");
  if (narrow) {
    await expect(footer.getByTestId("theme-toggle")).toBeVisible();
    await expect(footer.getByTestId("bell")).toBeVisible();
  } else await expect(footer.getByRole("button", { name: "快捷键" })).toBeVisible();
  for (const button of await footer.getByRole("button").all()) {
    const rect = await button.evaluate((node) => {
      const { left, right, top, bottom, width, height } = node.getBoundingClientRect();
      const corners = [left + 2, right - 2].flatMap((x) =>
        [top + 2, bottom - 2].map((y) => ({ x, y, hit: node.contains(document.elementFromPoint(x, y)) })),
      );
      return {
        width,
        height,
        corners,
        left,
        right,
        top,
        bottom,
        innerHeight,
        label: node.getAttribute("aria-label") || node.textContent,
      };
    });
    await test.info().attach(`底栏 · ${rect.label}`, { contentType: "application/json", body: JSON.stringify(rect) });
    expect(rect.width).toBeGreaterThanOrEqual(44);
    expect(rect.height).toBeGreaterThanOrEqual(44);
    expect(
      rect.corners.every(({ hit }) => hit),
      JSON.stringify(rect),
    ).toBe(true);
  }
}

for (const target of touchCases) {
  const [host, width] = target;
  test(`UI09 ${host} ${width}px 粗指针边缘命中、相邻操作与键盘焦点`, async () => {
    test.setTimeout(120_000);
    const desktop = await openApp(
      {},
      touchPlugins(host, (vault) => {
        writeFileSync(join(vault, "触控笔记.md"), "---\ntags: [短]\n---\n\n标签筛选\n");
      }),
    );
    try {
      await engineReady(desktop.page);
      await prepareArchives(desktop.page);
      await withTouchSurface(target, desktop, async (page, cdp, owner, narrow) => {
        await test.step("顶栏和底栏的触控范围完整留在视口内", () => shellButtons(page, narrow));
        await test.step("知识库选中标签与档案展开", () => notes(page, cdp, narrow));
        if (!narrow)
          await test.step("壳层分隔条、相邻导航及 819/820/821 切换", () => shellTracks(page, cdp, host === "Web"));
        await test.step("任务圆形提交、完成和撤销", () => tasks(page, cdp, owner));
        if (narrow) await test.step("月历全月日期四角与相邻选择", () => taskCalendar(page, cdp, true));
        else await test.step("任务双向分隔条与三栏月历", () => taskTracks(page, cdp, host === "Web"));
      });
    } finally {
      await desktop.close();
    }
  });
}

for (const target of touchCases) {
  const [host, width] = target;
  test(`UI09 ${host} ${width}px 邮件分隔条与单栏切换`, async () => {
    test.setTimeout(120_000);
    await withTouchMailAccount(touchPlugins(host), (desktop) =>
      withTouchSurface(target, desktop, async (page, cdp, owner, narrow) => {
        await test.step("从任务工作区进入邮件", async () => {
          await enterMotionModule(page, "任务");
          await expect(page.getByTestId("task-workspace")).toBeVisible();
          await expect(page.getByRole("textbox", { name: "添加任务标题", exact: true })).toBeVisible();
        });
        await test.step("邮件分隔条与单栏切换", () => mail(page, cdp, owner, narrow));
      }),
    );
  });
}
