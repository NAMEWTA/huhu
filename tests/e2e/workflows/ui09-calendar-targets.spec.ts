import { randomUUID } from "node:crypto";
import { chromium, expect, test, type Browser, type CDPSession, type Locator, type Page } from "@playwright/test";
import { calendarTrigger, dateSegment, expectDate, fillDate } from "../helpers/date-fields.js";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { enterMotionModule } from "../helpers/ux-motion-journeys.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

/** 逐个移入可视区再取样，不能把被裁掉的半个日期或相邻按钮的留白算进来。 */
async function targets(label: string, controls: Locator) {
  await expect(controls.first()).toBeVisible();
  await controls.first().scrollIntoViewIfNeeded();
  const samples = await controls.evaluateAll(async (nodes) => {
    const measurements = [];
    for (const node of nodes) {
      node.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
      // The rect updates synchronously. Give Chromium a paint before hit-testing the scrolled surface.
      await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      const { width, height, left, top, right, bottom } = node.getBoundingClientRect();
      const points = [left + 1, (left + right) / 2, right - 1].flatMap((x) =>
        [top + 1, (top + bottom) / 2, bottom - 1].map((y) => ({
          x,
          y,
          hit: node.contains(document.elementFromPoint(x, y)),
        })),
      );
      const scroll = node.closest(".hu-calendar-scroll, .hu-data-table-scroll");
      const surface = node.closest(".hu-date-popover, .hu-date-box, .hu-month-calendar, .ledger-calendar-grid");
      measurements.push({
        name:
          node.getAttribute("data-date") ??
          node.getAttribute("data-calendar-date") ??
          node.getAttribute("data-segment") ??
          node.getAttribute("aria-label") ??
          node.textContent,
        width,
        height,
        left,
        top,
        right,
        bottom,
        points,
        scrollLeft: scroll?.scrollLeft,
        viewport: [innerWidth, innerHeight],
        surfaceOverflow: surface ? surface.scrollWidth - surface.clientWidth : 0,
        pageOverflow: document.documentElement.scrollWidth - innerWidth,
      });
    }
    return measurements;
  });
  await test.info().attach(label, { contentType: "application/json", body: JSON.stringify(samples, null, 2) });
  expect(samples.length).toBeGreaterThan(0);
  expect(
    samples.filter(
      (sample) =>
        sample.width < 44 ||
        sample.height < 44 ||
        sample.points.some(({ hit }) => !hit) ||
        sample.pageOverflow > 0 ||
        sample.surfaceOverflow > 0,
    ),
  ).toEqual([]);
  return samples;
}

async function edgeTap(cdp: CDPSession, target: Locator, side: "left" | "right") {
  // 全月巡检会横向滚到末列，重新定位后等合成层同步，再在目标边缘落指。
  await target.evaluate(async (node) => {
    node.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
    await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  });
  const box = (await target.boundingBox())!;
  const point = { x: box.x + (side === "left" ? 2 : box.width - 2), y: box.y + box.height / 2 };
  const trace = await target.evaluateHandle((node) => {
    const events: string[] = [];
    const listeners = new AbortController();
    let clickTarget: string | null = null;
    const options = { capture: true, once: true, signal: listeners.signal };
    const recordClick = (event: Event) => {
      const hit = event.target instanceof Element ? event.target : null;
      clickTarget = node.contains(hit)
        ? "target"
        : (hit?.closest("button")?.getAttribute("data-date") ?? hit?.tagName ?? "other");
    };
    document.addEventListener("click", recordClick, options);
    for (const type of ["pointerdown", "pointerup", "click"]) {
      node.addEventListener(
        type,
        (event: Event) =>
          events.push(event instanceof PointerEvent && event.isTrusted ? `${type}:${event.pointerType}` : "untrusted"),
        options,
      );
    }
    return { read: () => ({ events, clickTarget }), stop: () => listeners.abort() };
  });
  try {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [point] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await expect
      .poll(() => trace.evaluate((probe) => probe.read()))
      .toEqual({ events: ["pointerdown:touch", "pointerup:touch", "click:touch"], clickTarget: "target" });
  } finally {
    await trace.evaluate((probe) => probe.stop());
    await trace.dispose();
  }
}

async function keyboardFocus(target: Locator) {
  await expect(target).toBeFocused();
  expect(await target.evaluate((node) => node.matches(":focus-visible"))).toBe(true);
  await expect(target).toHaveCSS("outline-style", "solid");
  await expect(target).toHaveCSS("outline-width", "2px");
  const wider = await target.page().addStyleTag({ content: ":root { --focus-width: 4px; }" });
  try {
    await expect(target).toHaveCSS("outline-width", "4px");
  } finally {
    await wider.evaluate((style) => {
      if (!(style instanceof HTMLStyleElement)) throw new Error("实际样式夹具元素身份无效");
      style.remove();
    });
  }
  await expect(target).toHaveCSS("outline-width", "2px");
}

async function month(cdp: CDPSession, label: string, grid: Locator) {
  const days = grid.locator(
    "tbody :is(button[data-date], .hu-date-day:not([data-outside-month]), button[aria-pressed])",
  );
  const scroll = grid.locator("..");
  await expect(grid.locator("thead th")).toHaveCount(7);
  await grid.locator("thead th").nth(3).scrollIntoViewIfNeeded();
  const overflow = await scroll.evaluate((node) => {
    node.scrollLeft = 0;
    return node.scrollWidth - node.clientWidth;
  });
  // 从星期行发起触摸横滑，网格应移动到最后一列，抽屉保持打开。
  if (overflow > 0) {
    await expect(scroll).toHaveCSS("overflow-x", "auto");
    const head = (await grid.locator("thead th").nth(3).boundingBox())!;
    const point = { x: head.x + head.width / 2, y: head.y + head.height / 2 };
    // 逐帧拖到末列再松手。固定距离的快速甩动会越过短网格，让下一次点击只终止惯性滚动。
    const pan = await scroll.evaluateHandle((node) => {
      let end = -1;
      const recordEnd = () => {
        end = node.scrollLeft;
      };
      node.addEventListener("scrollend", recordEnd);
      return {
        async frame() {
          await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
          return node.scrollLeft;
        },
        position: () => end,
        stop: () => node.removeEventListener("scrollend", recordEnd),
      };
    });
    try {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [point] });
      try {
        let dx = 0;
        let remaining = overflow;
        while (remaining >= 1 && dx < overflow + 40) {
          dx += Math.min(8, remaining);
          await cdp.send("Input.dispatchTouchEvent", {
            type: "touchMove",
            touchPoints: [{ ...point, x: point.x - dx }],
          });
          remaining = overflow - (await pan.evaluate((probe) => probe.frame()));
        }
        expect(await pan.evaluate((probe) => probe.frame())).toBeGreaterThanOrEqual(overflow - 1);
      } finally {
        await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      }
      await expect.poll(() => pan.evaluate((probe) => probe.position())).toBeGreaterThanOrEqual(overflow - 1);
    } finally {
      await pan.evaluate((probe) => probe.stop());
      await pan.dispose();
    }
    await expect.poll(() => scroll.evaluate((node) => node.scrollLeft)).toBeGreaterThanOrEqual(overflow - 1);
    await expect(grid).toBeVisible();
  }
  const samples = await targets(label, days);
  const prefix = samples[0]!.name!.slice(0, 7);
  const count = new Date(Date.UTC(Number(prefix.slice(0, 4)), Number(prefix.slice(5)), 0)).getUTCDate();
  expect(samples.map(({ name }) => name)).toEqual(
    Array.from({ length: count }, (_, index) => `${prefix}-${String(index + 1).padStart(2, "0")}`),
  );
  return days;
}

/** Record, rather than poll away, the first rendered usable owner frame. */
async function firstVisibleDisplay(page: Page, selector: string, expected: string, reveal: () => Promise<unknown>) {
  const trace = await page.evaluateHandle((selector) => {
    let first: string | null = null;
    let frame = 0;
    const tick = () => {
      const visible = [...document.querySelectorAll<HTMLElement>(selector)].find((node) => {
        const box = node.getBoundingClientRect();
        const style = getComputedStyle(node);
        return (
          box.width > 0 &&
          box.height > 0 &&
          box.right > 0 &&
          box.left < innerWidth &&
          box.bottom > 0 &&
          box.top < innerHeight &&
          style.visibility === "visible" &&
          style.display !== "none" &&
          !node.closest('[inert], [aria-hidden="true"]')
        );
      });
      if (visible) first = getComputedStyle(visible).display;
      else frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return { read: () => first, stop: () => cancelAnimationFrame(frame) };
  }, selector);
  try {
    await reveal();
    await expect.poll(() => trace.evaluate((probe) => probe.read())).toBe(expected);
  } finally {
    await trace.evaluate((probe) => probe.stop());
    await trace.dispose();
  }
}

async function notes(page: Page, cdp: CDPSession, narrow: boolean) {
  await enterMotionModule(page, "知识库");
  const list = page.getByRole("complementary", { name: "知识库", exact: true });
  const daily = list.getByRole("tab", { name: "日记", exact: true });
  await expect(list.locator(".hu-month-calendar")).toHaveCount(0);
  if (!narrow) {
    const all = list.getByTestId("notes-section-all");
    const favorites = list.getByTestId("notes-section-favorites");
    await all.focus();
    await all.press("ArrowRight");
    await expect(favorites).toBeFocused();
    await favorites.press("ArrowRight");
    await expect(daily).toBeFocused();
    await expect(all).toHaveAttribute("aria-selected", "true");
  }
  await firstVisibleDisplay(page, 'aside[aria-label="知识库"] .hu-month-calendar', "grid", () =>
    narrow ? daily.click() : daily.press("Enter"),
  );
  await expect(daily).toHaveAttribute("aria-selected", "true");
  if (!narrow) await expect(daily).toBeFocused();
  const calendar = list.locator(".hu-month-calendar");
  const grid = calendar.getByRole("grid");
  const title = calendar.getByRole("status");
  const original = await title.innerText();
  await targets("日记翻月和今天", calendar.locator("button:not([data-date])"));
  await edgeTap(cdp, calendar.getByRole("button", { name: "下个月" }), "left");
  await expect(title).not.toHaveText(original);
  await edgeTap(cdp, calendar.getByRole("button", { name: "上个月" }), "right");
  await expect(title).toHaveText(original);
  await month(cdp, "日记全月", grid);
  const week = grid.locator("tbody tr").nth(1).getByRole("button");
  const first = week.first();
  const second = week.nth(1);
  const firstDate = (await first.getAttribute("data-date"))!;
  const secondDate = (await second.getAttribute("data-date"))!;
  const dialog = page.getByTestId("create-daily-note");
  await edgeTap(cdp, first, "right");
  await expect(dialog).toContainText(firstDate);
  await dialog.getByRole("button", { name: "取消" }).click();
  await expect(dialog).toBeHidden();
  await first.press("ArrowRight");
  await keyboardFocus(second);
  await page.keyboard.press("Enter");
  await expect(dialog).toContainText(secondDate);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  if (narrow) {
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog", { name: "笔记列表" })).toBeHidden();
  }
}

const segments = '[data-segment]:not([data-segment="literal"])';

async function dateFields(page: Page, cdp: CDPSession) {
  await enterMotionModule(page, "任务");
  await firstVisibleDisplay(page, '[data-testid="task-editor"] .hu-date-box', "flex", () =>
    page.getByTestId("task-new").click(),
  );
  const editor = page.getByTestId("task-editor");
  const due = editor.getByTestId("task-due");
  const popup = editor.locator(".hu-date-popup");

  await expect(calendarTrigger(due)).toBeEnabled();
  await fillDate(due, "2028-02-10");
  await expectDate(due, "2028-02-10");
  await targets("截止日期的字段、清除和入口", due.locator(`${segments}, button`));
  await edgeTap(cdp, calendarTrigger(due), "left");
  const days = await month(cdp, "截止日期闰月", popup.getByRole("grid"));
  await targets("截止日期翻月和操作", popup.locator(".hu-date-navigation button, .hu-date-actions button"));
  const picker = popup.locator("select.hu-date-month-picker");
  await expect(picker.locator("option:checked")).toHaveText("2028年2月");
  const monthTarget = await picker.evaluate((node) => {
    const { width, height, x, y } = node.getBoundingClientRect();
    const corners = [-21, 21].flatMap((dx) =>
      [-21, 21].map((dy) => node.contains(document.elementFromPoint(x + width / 2 + dx, y + height / 2 + dy))),
    );
    return { width, height, corners };
  });
  expect(Math.min(monthTarget.width, monthTarget.height)).toBeGreaterThanOrEqual(44);
  expect(monthTarget.corners).toEqual([true, true, true, true]);
  await edgeTap(cdp, days.nth(27), "right");
  await expect(popup).toBeHidden();
  await expectDate(due, "2028-02-28");
  await calendarTrigger(due).press("Enter");
  await expect(days.nth(27)).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await keyboardFocus(days.nth(28));
  await page.keyboard.press("Enter");
  await expect(popup).toBeHidden();
  await expectDate(due, "2028-02-29");
  await edgeTap(cdp, due.getByRole("button", { name: "清除截止日期" }), "right");
  await expect(dateSegment(due, "year")).toHaveAttribute("data-placeholder", "true");
  await expect(popup).toBeHidden();
  await page.keyboard.press("Escape");
  await expect(editor).toBeHidden();
}

async function ledger(page: Page, cdp: CDPSession, narrow: boolean) {
  await enterMotionModule(page, "账本");
  const active = page.getByTestId("ledger-module").locator('.ledger-sections > [data-layer="active"]');
  async function navigate(section: string) {
    if (narrow) await page.getByTestId("section-nav-button").click();
    await page.getByTestId(`ledger-nav-${section}`).click();
    await expect(page.getByTestId("section-nav-drawer")).toBeHidden();
  }

  await navigate("calendar");
  const grid = active.getByRole("table", { name: /业务日历/ });
  const today = grid.locator('[aria-current="date"]');
  await expect(today).toHaveAttribute("aria-pressed", "true");
  await targets(
    "账本翻月和本月",
    active.locator(".ledger-calendar-navigation button").or(active.getByRole("button", { name: "本月", exact: true })),
  );
  await edgeTap(cdp, active.getByRole("button", { name: "下个月" }), "left");
  await expect(today).toHaveCount(0);
  await month(cdp, "账本业务日历全月", grid);
  const week = grid.locator("tbody tr").nth(1).getByRole("button");
  const first = week.first();
  const second = week.nth(1);
  for (const [day, other, edge] of [
    [first, second, "right"],
    [second, first, "left"],
  ] as const) {
    await edgeTap(cdp, day, edge);
    await expect(day).toHaveAttribute("aria-pressed", "true");
    await expect(other).toHaveAttribute("aria-pressed", "false");
    await expect(
      active.getByRole("heading", { name: `${await day.getAttribute("aria-label")} 流水`, exact: true }),
    ).toBeVisible();
  }
  await second.press("Shift+Tab");
  await keyboardFocus(first);
  await page.keyboard.press("Space");
  await expect(first).toHaveAttribute("aria-pressed", "true");
  await edgeTap(cdp, active.getByRole("button", { name: "本月", exact: true }), "left");
  await expect(today).toHaveAttribute("aria-pressed", "true");
  const details = active.getByRole("button", { name: "查看当日完整流水" });
  const drill = page.getByRole("dialog", { name: `${await today.getAttribute("aria-label")} 流水` });
  await targets("账本当日流水入口", details);
  await edgeTap(cdp, details, "right");
  await expect(drill.getByRole("rowheader")).toHaveText("日历车票");
  await page.keyboard.press("Escape");
  await expect(drill).toBeHidden();

  await navigate("reports");
  const period = active.getByRole("group", { name: "报表期间", exact: true });
  await targets("报表期间起止字段和入口", period.locator(`${segments}, button`));
  await edgeTap(cdp, calendarTrigger(period), "left");
  const range = page.getByRole("dialog", { name: "选择报表期间" });
  const grids = range.getByRole("grid");
  await expect(grids).toHaveCount(2);
  await targets(
    "报表期间预设、翻月和操作",
    range.locator(".hu-date-presets button, .hu-date-navigation button, .hu-date-actions button"),
  );
  const from = (await month(cdp, "报表期间首月", grids.first())).nth(12);
  const to = (await month(cdp, "报表期间次月", grids.last())).nth(1);
  const firstDate = (await from.getAttribute("data-calendar-date"))!;
  const lastDate = (await to.getAttribute("data-calendar-date"))!;
  expect(firstDate.slice(0, 7)).not.toBe(lastDate.slice(0, 7));
  await edgeTap(cdp, from, "right");
  await edgeTap(cdp, to, "left");
  await expect(range).toBeHidden();
  await expectDate(period.locator(".hu-date-segments").first(), firstDate);
  await expectDate(period.locator(".hu-date-segments").last(), lastDate);
  await expect(calendarTrigger(period)).toBeFocused();
}

for (const [host, width] of [
  ["H5", 320],
  ["H5", 390],
  ["Web", 820],
  ["Web", 1280],
  ["Electron", 1280],
] as const) {
  test(`UI09 ${host} ${width}px 日记、日期字段和账本日历的触控区域与键盘操作`, async () => {
    test.setTimeout(120_000);
    const desktop = await openApp({}, withPluginChoices({ ledger: true }));
    let browser: Browser | undefined;
    try {
      const owner = desktop.page;
      await engineReady(owner);
      const book = await call<{ id: string; revision: string }>(owner, "ledger.books.create", {
        name: "日历验收",
        defaultCurrency: "CNY",
        firstAccount: { name: "现金" },
      });
      const { accounts } = await call<{ accounts: { id: string }[] }>(owner, "ledger.accounts.list", {
        bookId: book.id,
      });
      await call(owner, "ledger.records.create", {
        bookId: book.id,
        expectedRevision: book.revision,
        intentKey: randomUUID(),
        title: "日历车票",
        record: {
          type: "expense",
          accountId: accounts[0]!.id,
          currency: "CNY",
          amountMinor: "123",
          occurredAt: new Date().toISOString(),
          categoryId: null,
          tagIds: [],
          payee: null,
          memo: null,
          attachmentIds: [],
        },
      });
      const narrow = width <= 820;
      const viewport = { width, height: 844 };
      let page = owner;
      if (host === "Electron") {
        const window = await desktop.app.browserWindow(owner);
        await window.evaluate((win, size) => win.setContentSize(size.width, size.height), viewport);
      } else {
        const { link } = await createWebAccess(owner, await startLocalHost(owner), "UI09 日历");
        browser = await chromium.launch();
        page = await browser.newPage({ viewport, hasTouch: true, isMobile: host === "H5", locale: "zh-CN" });
        await connectWebWorkbench(page, link);
      }
      const cdp = await page.context().newCDPSession(page);
      try {
        if (host === "Electron")
          await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 1 });
        await expect
          .poll(() => page.evaluate(() => ({ width: innerWidth, coarse: matchMedia("(any-pointer: coarse)").matches })))
          .toEqual({ width, coarse: true });
        await test.step("日记日期、翻月与创建确认", () => notes(page, cdp, narrow));
        await test.step("新建任务的时刻、闰日和清除", () => dateFields(page, cdp));
        await test.step("业务日流水和跨月报表期间", () => ledger(page, cdp, narrow));
      } finally {
        await cdp.detach();
      }
    } finally {
      try {
        await browser?.close();
      } finally {
        await desktop.close();
      }
    }
  });
}
