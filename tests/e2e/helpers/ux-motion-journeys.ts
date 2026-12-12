import { expect, type Page } from "@playwright/test";
import { setTimeout as delay } from "node:timers/promises";
import { randomUUID } from "node:crypto";
import type { TaskDto } from "../../../packages/contracts/src/index.js";
import { call } from "../knowledge/session-slow-bridge.js";
import { fillDate } from "./date-fields.js";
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
  if (!(await records.isVisible())) await page.getByTestId("section-nav-button").click();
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

export async function sampleLedgerChart(page: Page, evidence: UxMotionEvidence) {
  const ledger = page.getByTestId("ledger-module");
  await page.getByTestId("ledger-nav-reports").click();
  const period = ledger.getByRole("group", { name: "报表期间", exact: true }).locator(".hu-date-segments");
  await expect(period).toHaveCount(2);
  await fillDate(period.first(), "2026-01-01");
  await fillDate(period.last(), "2026-03-01");
  const chart = ledger.getByTestId("ledger-chart-monthly-trend");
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
  const canvas = chart.locator("canvas").first();
  const pixels = () => canvas.evaluate((node: HTMLCanvasElement) => node.toDataURL());
  const before = await pixels();
  await evidence.filmstrip(page, "ledger-chart-period-change", async () => {
    await fillDate(period.first(), "2026-02-01");
    await expect.poll(pixels).not.toBe(before);
  });
  evidence.observe("ledgerChartPeriod", { before: "2026-01-01", after: "2026-02-01", end: "2026-03-01" });
}

export async function samplePalette(page: Page, evidence: UxMotionEvidence, pointer: MotionPointer) {
  const trigger = page.getByTestId("search-toggle");
  const selector = '[data-testid="command-palette"]';
  const palette = page.getByTestId("command-palette");
  await evidence.measure(page, "command-palette", async (record) => {
    await record(clickMotion(page, trigger, { label: "palette-open", feedback: { selector }, animations: selector }, pointer));
    await expect(palette.getByRole("combobox")).toBeFocused();
    await record(
      sampleMotion(
        page,
        {
          label: "palette-escape",
          inputType: "keyboard",
          feedback: { selector: `${selector}[data-closing]`, opacityBelow: 1 },
          settled: { selector, absent: true },
          animations: selector,
        },
        () => page.keyboard.press("Escape"),
      ),
    );
    await expect(palette).toBeHidden();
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
