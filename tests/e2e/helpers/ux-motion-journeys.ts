import { expect, type Locator, type Page } from "@playwright/test";
import { setTimeout as delay } from "node:timers/promises";
import { randomUUID } from "node:crypto";
import type { TaskDto } from "../../../packages/contracts/src/index.js";
import { call } from "../knowledge/session-slow-bridge.js";
import { dateSegment, expectDate, fillDate } from "./date-fields.js";
import { sampleMotion } from "./motion-perf.js";
import { clickMotion, deliverMotionPointer, motionPoint, type MotionPointer, type UxMotionEvidence } from "./ux-motion-evidence.js";
import { uxMotionRecordCount } from "./ux-motion-vault.js";
import { openModuleFromDrawer } from "./workbench-navigation.js";

export async function enterMotionModule(page: Page, name: string) {
  const rail = page.getByRole("navigation", { name: "功能图标栏" });
  if (await rail.isVisible()) await rail.getByRole("button", { name, exact: true }).click();
  else await openModuleFromDrawer(page, name);
}

export async function sampleH5Inbox(page: Page, evidence: UxMotionEvidence) {
  await enterMotionModule(page, "收件箱");
  const pane = page.getByTestId("inbox-pane");
  const back = pane.getByTestId("inbox-pane-back");
  const animations = '[data-testid="inbox-pane"] > :is(.hu-master-detail-master, .hu-master-detail-detail)';
  const detailTitle = '[data-testid="inbox-pane"] .hu-master-detail-detail:not([inert]) [data-layer="active"] .inbox-knowledge-inbox-detail-title';
  const list = '[data-testid="inbox-pane"][data-detail="closed"] .hu-master-detail-master:not([inert])';
  await expect(pane).toHaveAttribute("data-layout", "stack");
  const search = pane.getByPlaceholder("搜索收集内容…");
  await search.fill("UX12 收件 999");
  await expect(pane.locator('[data-record-id="cap-uxmotionrr"]').getByTestId("capture-item")).toBeInViewport();
  await search.clear();
  const first = pane.locator('[data-record-id="cap-uxmotion0"]').getByTestId("capture-item");
  await first.scrollIntoViewIfNeeded();
  await expect(first).toBeInViewport();
  await evidence.measure(page, "h5-inbox-detail", async (record) => {
    for (const index of [0, 1, 2]) {
      const title = `UX12 收件 ${index}`;
      const row = pane.locator(`[data-record-id="cap-uxmotion${index.toString(36)}"]`).getByTestId("capture-item");
      await record(clickMotion(page, row, { label: `inbox-open-${index}`, feedback: { selector: detailTitle, text: title }, animations }, "touch"));
      await record(clickMotion(page, back, { label: `inbox-back-${index}`, feedback: { selector: list }, animations }, "touch"));
      await expect(row).toBeInViewport();
    }
  });
}

async function enterLedgerRecords(page: Page) {
  await enterMotionModule(page, "账本");
  const records = page.getByTestId("ledger-nav-records");
  const drawer = page.getByTestId("section-nav-button");
  // A wide layout shows both the section list and its collapse button.
  await expect.poll(async () => (await records.isVisible()) || (await drawer.isVisible())).toBe(true);
  if (!(await records.isVisible())) await drawer.click();
  await records.click();
  const ledger = page.getByTestId("ledger-module");
  await expect(ledger.getByText(`${uxMotionRecordCount} 笔`, { exact: true })).toBeVisible({ timeout: 30_000 });
  await expect(ledger.getByRole("table", { name: "流水明细", exact: true })).toBeVisible();
  return ledger;
}

export async function sampleLedgerOverlays(page: Page, evidence: UxMotionEvidence, pointer: MotionPointer) {
  const ledger = await enterLedgerRecords(page);
  const recordForm = 'dialog[data-testid="ledger-record-form"]';
  const openForm = ledger.getByRole("button", { name: "记一笔", exact: true });
  const closeForm = page.getByRole("dialog", { name: "记一笔", exact: true }).getByRole("button", { name: "取消", exact: true });
  await evidence.measure(page, "ledger-dialog", async (record) => {
    await record(clickMotion(page, openForm, { label: "ledger-dialog-open", feedback: { selector: `${recordForm}[open]` }, animations: recordForm }, pointer));
    await record(
      clickMotion(
        page,
        closeForm,
        {
          label: "ledger-dialog-cancel",
          feedback: { selector: `${recordForm}[open][data-closing]`, opacityBelow: 1 },
          settled: { selector: `${recordForm}[open]`, absent: true },
          animations: recordForm,
        },
        pointer,
      ),
    );
    await expect(page.locator(recordForm)).toBeHidden();
  });

  if (pointer === "touch") return; // H5 puts these controls in its filter dialog.
  const search = ledger.getByRole("search", { name: "筛选流水" }).getByLabel("搜索流水", { exact: true });
  for (const index of [0, uxMotionRecordCount - 1]) {
    await search.fill(`UX12 样本 ${index}`);
    await expect(ledger.getByRole("cell", { name: `UX12 流水 ${index}`, exact: true })).toBeInViewport();
  }
  await ledger.getByRole("button", { name: "清除筛选", exact: true }).click();
  await expect(ledger.getByText(`${uxMotionRecordCount} 笔`, { exact: true })).toBeVisible();
  const typeFilter = ledger.getByRole("button", { name: "按类型筛选", exact: true });
  const content = '[role="dialog"][aria-label="按类型筛选"]';
  const done = page.getByRole("dialog", { name: "按类型筛选", exact: true }).getByRole("button", { name: "完成", exact: true });
  await evidence.measure(page, "ledger-anchored-popover", async (record) => {
    await record(clickMotion(page, typeFilter, { label: "ledger-popover-open", feedback: { selector: content }, animations: content }));
    await record(
      clickMotion(page, done, {
        label: "ledger-popover-close",
        feedback: { selector: `.hu-anchored-popover[data-closing] > ${content}`, opacityBelow: 1 },
        settled: { selector: content, absent: true },
        animations: content,
      }),
    );
    await expect(typeFilter).toBeFocused();
  });
}

async function changeLedgerMonth(page: Page, month: Locator, target: 1 | 2) {
  const key = target === 2 ? "ArrowUp" : "ArrowDown";
  const mark = `mo11:ledger-chart-period-${target === 2 ? "february" : "january"}:${randomUUID()}`;
  const probe = await month.evaluateHandle(
    (segment, { mark, key, target }) => {
      // The bundled chart isn't a window global. Read just the owning echarts-for-react
      // wrapper and subscribe to the live instance without replacing any drawing methods.
      type Chart = {
        getDom(): HTMLElement;
        getOption(): { animation: boolean; xAxis: { data: string[] }[] };
        on(name: string, listener: () => void): void;
        off(name: string, listener: () => void): void;
      };
      const host = document.querySelector<HTMLElement>('[data-testid="ledger-chart-monthly-trend"] .echarts-for-react');
      const fiber = host && Object.keys(host).find((key) => key.startsWith("__reactFiber$"));
      const owner = host && fiber && Reflect.get(host, fiber).return?.stateNode;
      const chart: Chart | undefined = owner?.getEchartsInstance?.();
      const canvas = host?.querySelector("canvas");
      if (!host || !canvas || !chart || chart.getDom() !== host) throw new Error("无法订阅实际月度趋势图");
      const months = (start: number) => ["2026-01", "2026-02", "2026-03"].slice(start - 1).join(",");
      const axes = () => chart.getOption().xAxis[0]?.data.join(",");
      const from = months(3 - target);
      const to = months(target);
      if (!chart.getOption().animation || axes() !== from || document.activeElement !== segment) throw new Error("图表动效、起始月份或输入焦点不符");
      // Read a copy, so repeated pixel checks don't switch the measured canvas to software rendering.
      const copy = document.createElement("canvas");
      copy.width = canvas.width;
      copy.height = canvas.height;
      const context = copy.getContext("2d", { willReadFrequently: true })!;
      context.globalCompositeOperation = "copy";
      const pixels = () => {
        context.drawImage(canvas, 0, 0);
        return new Uint32Array(context.getImageData(0, 0, copy.width, copy.height).data.buffer);
      };
      const before = pixels();
      const changed = (current: Uint32Array, other: Uint32Array) => current.some((pixel, i) => pixel !== 0 && pixel !== other[i]);
      let frame = 0;
      let previous: number | undefined;
      let inputAt: number | undefined;
      let feedbackAt: number | undefined;
      let firstPixels: Uint32Array | undefined;
      let finishedAt: number | undefined;
      let renders = 0;
      let stable = 0;
      const frameGapsMs: number[] = [];
      const { promise, resolve } = Promise.withResolvers<null | { feedbackMs: number; settledMs: number; frameGapsMs: number[]; chart: { from: string; to: string; key: string; renders: number } }>();
      const input = (event: KeyboardEvent) => {
        if (inputAt !== undefined || !event.isTrusted || event.repeat || event.key !== key || event.target !== segment) return;
        inputAt = event.timeStamp;
        performance.mark(`${mark}:input`, { startTime: inputAt });
      };
      const rendered = () => {
        if (inputAt === undefined || (!renders && axes() !== to)) return;
        if (++renders === 1) performance.mark(`${mark}:rendered`);
        finishedAt = undefined;
        stable = 0;
      };
      const finished = () => {
        if (renders > 1 && feedbackAt !== undefined && axes() === to) finishedAt = performance.now();
      };
      const watch = (now: number) => {
        if (inputAt !== undefined && previous !== undefined) frameGapsMs.push(now - previous);
        previous = now;
        if (inputAt !== undefined && renders && canvas.isConnected && canvas.checkVisibility({ opacityProperty: true, visibilityProperty: true })) {
          const box = canvas.getBoundingClientRect();
          if (box.bottom > 0 && box.top < innerHeight && box.right > 0 && box.left < innerWidth) {
            if (feedbackAt === undefined) {
              const current = pixels();
              if (changed(current, before)) {
                firstPixels = current;
                feedbackAt = performance.mark(`${mark}:feedback`).startTime;
              }
            } else if (finishedAt !== undefined && ++stable >= 2) {
              const final = pixels();
              if (axes() !== to || !changed(final, before) || !changed(final, firstPixels!)) return resolve(null);
              performance.mark(`${mark}:finished`, { startTime: finishedAt });
              const settled = performance.mark(`${mark}:settled`);
              return resolve({ feedbackMs: feedbackAt - inputAt, settledMs: settled.startTime - inputAt, frameGapsMs: frameGapsMs.slice(0, -1), chart: { from, to, key, renders } });
            }
          }
        }
        frame = requestAnimationFrame(watch);
      };
      document.addEventListener("keydown", input, true);
      chart.on("rendered", rendered);
      chart.on("finished", finished);
      frame = requestAnimationFrame(watch);
      return {
        promise,
        cancel() {
          document.removeEventListener("keydown", input, true);
          chart.off("rendered", rendered);
          chart.off("finished", finished);
          cancelAnimationFrame(frame);
          for (const phase of ["input", "rendered", "feedback", "finished", "settled"]) performance.clearMarks(`${mark}:${phase}`);
          resolve(null);
        },
      };
    },
    { mark, key, target },
  );
  try {
    await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())));
    await page.keyboard.press(key);
    const sample = await probe.evaluate(async ({ promise, cancel }) => {
      const deadline = setTimeout(cancel, 4_000);
      try {
        return await promise;
      } finally {
        clearTimeout(deadline);
      }
    });
    if (!sample) throw new Error(`${mark} 未观察到期间变化后的趋势图首帧、后续绘制和完成事件`);
    return { ...sample, mark, inputType: "keyboard" as const };
  } finally {
    await probe.evaluate(({ cancel }) => cancel()).catch(() => undefined);
    await probe.dispose();
  }
}

export async function sampleLedgerChart(page: Page, evidence: UxMotionEvidence) {
  const ledger = page.getByTestId("ledger-module");
  await page.getByTestId("ledger-nav-reports").click();
  const period = ledger.getByRole("group", { name: "报表期间", exact: true }).locator(".hu-date-segments");
  await expect(period).toHaveCount(2);
  // Load both query keys before the measured updates so the same chart stays mounted.
  await fillDate(period.first(), "2026-02-01");
  await fillDate(period.last(), "2026-03-01");
  const chart = ledger.getByTestId("ledger-chart-monthly-trend");
  const months = ledger.locator('[data-testid="ledger-chart-monthly-trend"] + details tbody th');
  const month = dateSegment(period.first(), "month");
  await expect(months).toHaveText(["2026-02", "2026-03"], { timeout: 20_000 });
  await month.press("ArrowDown");
  await expectDate(period.first(), "2026-01-01");
  await expect(months).toHaveText(["2026-01", "2026-02", "2026-03"], { timeout: 20_000 });
  await expect(chart.locator("canvas").first()).toBeVisible({ timeout: 20_000 });
  const income = ledger.getByRole("button", { name: "查看收入明细", exact: true });
  const drill = page.getByRole("dialog", { name: "收入明细", exact: true });
  const withTable = "dialog.hu-modal[open]:has(.ledger-chart-table table)";
  await evidence.measure(page, "ledger-chart-drill", async (record) => {
    await record(clickMotion(page, income, { label: "ledger-chart-drill-open", feedback: { selector: withTable }, animations: "dialog.hu-modal[open]" }));
    await expect(drill.getByRole("status")).toHaveText("500 笔");
    await expect(drill.getByRole("table", { name: "收入明细", exact: true })).toBeVisible();
    await record(
      clickMotion(page, drill.getByRole("button", { name: "关闭", exact: true }), {
        label: "ledger-chart-drill-close",
        feedback: { selector: `${withTable}:not([data-closing])`, absent: true },
        settled: { selector: withTable, absent: true },
        animations: "dialog.hu-modal[open]",
      }),
    );
    await expect(drill).toBeHidden();
  });
  await month.focus();
  await expect(chart.locator("canvas").first()).toBeInViewport();
  await evidence.measure(page, "ledger-chart-period-change", async (record) => {
    for (const target of [2, 1] as const) {
      await record(changeLedgerMonth(page, month, target));
      await expectDate(period.first(), `2026-0${target}-01`);
      await expectDate(period.last(), "2026-03-01");
      await expect(months).toHaveText(["2026-01", "2026-02", "2026-03"].slice(target - 1));
    }
  });
  evidence.observe("ledgerChartPeriod", { starts: ["2026-01-01", "2026-02-01"], end: "2026-03-01", input: "ArrowUp / ArrowDown", cache: "两个期间已读取" });
}

export async function samplePalette(page: Page, evidence: UxMotionEvidence, mode: "normal" | "reverse" | "reduced") {
  const trigger = page.getByTestId("search-toggle");
  const selector = '[data-testid="command-palette"]';
  const field = `${selector} > .hu-palette-search`;
  const surface = '.hu-anchored-surface[data-surface="search"]';
  const layer = `.hu-anchored-popover:has(> ${surface})`;
  const animations = [selector, field, layer, surface].join(", ");
  const closed = { selector: `${selector}, ${layer}`, absent: true };
  const palette = page.getByTestId("command-palette");
  const suffix = mode === "normal" ? "" : `-${mode}`;
  const label = `palette${suffix}`;
  const reduced = mode === "reduced";
  await expect(page.locator("html")).toHaveAttribute("data-motion", reduced ? "reduced" : "full");
  await evidence.measure(page, `command-${label}`, async (record) => {
    const escape = (act: () => Promise<void>) =>
      record(
        sampleMotion(
          page,
          {
            label: `${label}-escape`,
            inputType: "keyboard",
            feedback: { selector: `${selector}[data-closing]`, opacityBelow: 1 },
            settled: closed,
            animations,
          },
          act,
        ),
      );
    const open = { label: `${label}-open`, feedback: { selector: field }, animations };
    const input = palette.getByRole("combobox");
    if (mode === "reverse") {
      // The outer probe spans both inputs and the entire exit. The trace must
      // place the trusted Escape dispatch inside this field's expansion.
      const point = await motionPoint(trigger);
      await record(
        sampleMotion(page, { ...open, settled: closed }, async () => {
          const start = performance.now();
          await deliverMotionPointer(page, point, "mouse");
          await expect(input).toBeFocused();
          await escape(async () => {
            await delay(Math.max(0, 100 - (performance.now() - start)));
            await page.keyboard.press("Escape");
          });
        }),
      );
    } else {
      await record(clickMotion(page, trigger, { ...open, settled: { selector: `${surface} [role="listbox"]` } }));
      await expect(input).toBeFocused();
      if (reduced) {
        await expect(page.locator(field)).toHaveCSS("animation-name", "none");
        await expect(page.locator(surface)).toHaveCSS("transition-duration", "0.08s, 0.08s");
      }
      await escape(() => page.keyboard.press("Escape"));
    }
    await expect(palette).toHaveCount(0);
    await expect(page.locator(surface)).toHaveCount(0);
    await expect(trigger).toBeFocused();
  });
}

export async function sampleDrawerInterruption(page: Page, evidence: UxMotionEvidence, pointer: MotionPointer) {
  const trigger = page.getByTestId("bell");
  const selector = '[data-testid="notification-panel"]';
  const drawer = page.getByTestId("notification-panel");
  const rounds: { reversedAtMs: number; animationInProgress: boolean }[] = [];
  evidence.observe("drawerInterruptions", rounds);
  await evidence.measure(page, "drawer-100ms-reversal", async (record) => {
    const point = await motionPoint(trigger);
    await record(
      sampleMotion(
        page,
        {
          label: "drawer-open-and-reverse",
          inputType: pointer,
          feedback: { selector: `${selector}[open]` },
          settled: { selector: `${selector}[open]`, absent: true },
          animations: selector,
        },
        async () => {
          const start = performance.now();
          await deliverMotionPointer(page, point, pointer);
          await record(
            sampleMotion(
              page,
              {
                label: "drawer-escape",
                inputType: "keyboard",
                feedback: { selector: `${selector}[open][data-closing]` },
                settled: { selector: `${selector}[open]`, absent: true },
                animations: selector,
              },
              async () => {
                await delay(Math.max(0, 100 - (performance.now() - start)));
                const animationInProgress = await drawer.evaluate((node) => node.getAnimations({ subtree: true }).some((animation) => animation.playState === "running"));
                const reversedAtMs = performance.now() - start;
                await page.keyboard.press("Escape");
                rounds.push({ reversedAtMs, animationInProgress });
              },
            ),
          );
        },
      ),
    );
    await expect(drawer).toBeHidden();
    await expect(trigger).toBeFocused();
  });

  const point = await motionPoint(trigger);
  await deliverMotionPointer(page, point, pointer);
  const animationBeforeReduce = await drawer.evaluate((node) => node.getAnimations({ subtree: true }).some((animation) => animation.playState === "running"));
  try {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(page.locator("html")).toHaveAttribute("data-motion", "reduced");
    await expect(drawer).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(drawer).toBeHidden();
    evidence.observe("reducedMotionInterruption", { animationBeforeReduce, drawerClosed: true });
  } finally {
    await page.emulateMedia({ reducedMotion: "no-preference" });
  }
}

export async function sampleTaskCompletion(page: Page, evidence: UxMotionEvidence) {
  await enterMotionModule(page, "任务");
  await page.getByTestId("task-nav-next").click();
  const rows = page.getByTestId("task-pane").getByTestId("task-row");
  const original = rows.first();
  await expect(original).toBeVisible();
  const id = await original.getAttribute("data-task-id");
  if (!id) throw new Error("UX12 缺少用于完成采样的真实任务");
  const rowSelector = `[data-testid="task-row"][data-task-id=${JSON.stringify(id)}]`;
  const row = page.locator(rowSelector);
  const status = row.getByTestId("task-status");
  const state = (value: string) => `${rowSelector} [data-testid="task-status"][data-status="${value}"]`;
  await evidence.measure(page, "task-completion", async (record) => {
    const departure = `ux12:task-departure:${randomUUID()}`;
    const watcher = await row.evaluateHandle((node, mark) => {
      const owner = node.closest(".hu-collapsible-row");
      if (!owner || owner.hasAttribute("data-collapsing")) throw new Error("缺少未折叠的任务行");
      let started = false;
      let animated = false;
      let finished = false;
      let cancel!: () => void;
      const result = new Promise<boolean>((resolve) => {
        const observer = new MutationObserver((changes) => {
          for (const change of changes) {
            if (change.target !== owner) continue;
            if (!started && change.attributeName === "data-collapsing" && owner.hasAttribute("data-collapsing") && node.isConnected) {
              performance.mark(`${mark}:start`);
              started = true;
            }
            if (started && !animated && change.attributeName === "data-collapse-detached" && owner.hasAttribute("data-collapse-detached")) {
              animated = owner.getAnimations().some((animation) => animation.pending || animation.playState === "running");
              if (animated) performance.mark(`${mark}:animated`);
            }
            if (animated && !finished && change.attributeName === "data-collapse-finished" && change.oldValue === null) {
              performance.mark(`${mark}:finished`);
              finished = true;
            }
          }
          if (node.isConnected) return;
          performance.mark(`${mark}:removed`);
          observer.disconnect();
          resolve(finished);
        });
        observer.observe(node.closest(".tasks-views") ?? document.body, { subtree: true, childList: true });
        observer.observe(owner, { attributes: true, attributeOldValue: true, attributeFilter: ["data-collapsing", "data-collapse-detached", "data-collapse-finished"] });
        cancel = () => {
          observer.disconnect();
          resolve(false);
        };
      });
      return { result, cancel };
    }, departure);
    try {
      const sample = await clickMotion(page, status, { label: "task-complete-preview", feedback: { selector: state("completed") }, animations: `${rowSelector} [data-testid="task-status"] *` });
      await record(Promise.resolve({ ...sample, departure }));
      const removed = await watcher.evaluate(async ({ result, cancel }) => {
        const timeout = setTimeout(cancel, 20_000);
        try {
          return await result;
        } finally {
          clearTimeout(timeout);
        }
      });
      expect.soft(removed, "撤销窗口结束后同一行必须实际播放折叠并完成移除").toBe(true);
      await expect(row).toHaveCount(0);
      const completed = await call<TaskDto>(page, "tasks.read", { id });
      expect(completed.status).toBe("completed");
      await call(page, "tasks.setStatus", { id, expectedVersion: completed.version, status: "open" });
      await expect(status).toHaveAttribute("data-status", "open", { timeout: 20_000 });
    } finally {
      await watcher.evaluate(({ cancel }) => cancel());
      await watcher.dispose();
    }
  });
}

export async function sampleWidthInterruption(page: Page, evidence: UxMotionEvidence, wide: { width: number; height: number }) {
  const narrow = { width: 390, height: 844 };
  await enterMotionModule(page, "收件箱");
  const pane = page.getByTestId("inbox-pane");
  const row = (index: number) => pane.locator(`[data-record-id="cap-uxmotion${index}"]`).getByTestId("capture-item");
  const detail = '[data-testid="inbox-pane"] .hu-master-detail-detail:not([inert]) [data-layer="active"] .inbox-knowledge-inbox-detail-title';
  const nextTitle = "UX12 收件 1";
  const resizes: { resizedAtMs: number; animationInProgress: boolean }[] = [];
  evidence.observe("inboxWidthInterruptions", resizes);
  await evidence.measure(page, "inbox-width-interruption", async (record) => {
    await expect(pane).toHaveAttribute("data-layout", "split");
    await row(0).click();
    await expect(page.locator(detail)).toHaveText("UX12 收件 0");
    const point = await motionPoint(row(1));
    try {
      await record(
        sampleMotion(
          page,
          {
            label: "inbox-open-while-resizing",
            feedback: { selector: detail, text: nextTitle },
            settled: { selector: '[data-testid="inbox-pane"][data-layout="stack"] .hu-master-detail-detail:not([inert]) [data-layer="active"] .inbox-knowledge-inbox-detail-title', text: nextTitle },
            animations: '[data-testid="inbox-pane"] > :is(.hu-master-detail-master, .hu-master-detail-detail)',
          },
          async () => {
            const start = performance.now();
            await deliverMotionPointer(page, point, "mouse");
            await delay(Math.max(0, 100 - (performance.now() - start)));
            const animationInProgress = await pane.evaluate((node) => node.getAnimations({ subtree: true }).some((animation) => animation.playState === "running"));
            const resizedAtMs = performance.now() - start;
            await page.setViewportSize(narrow);
            resizes.push({ resizedAtMs, animationInProgress });
          },
        ),
      );
      await expect(pane).toHaveAttribute("data-layout", "stack");
      await expect(page.locator(detail)).toHaveText(nextTitle);
    } finally {
      await page.setViewportSize(wide);
    }
  });
}
