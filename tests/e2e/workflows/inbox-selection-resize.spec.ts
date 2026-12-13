import { chromium, expect, test, type Page } from "@playwright/test";
import { appendFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { VaultFiles } from "../../../packages/vault/src/index.js";
import { observeInboxSelection } from "../helpers/inbox-selection-probe.js";
import { sampleMotion } from "../helpers/motion-perf.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { deliverMotionPointer, motionPoint } from "../helpers/ux-motion-evidence.js";
import { enterMotionModule } from "../helpers/ux-motion-journeys.js";
import { uxMotionRepetitions } from "../helpers/ux-motion-trace.js";
import { openUxMotionApp, readUxMotionCounts, uxMotionRecordCount } from "../helpers/ux-motion-vault.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

test.use({ trace: "off", screenshot: "off", video: "off" });

const wide = { width: 1280, height: 800 };
const narrow = { width: 390, height: 844 };
const id = (index: number) => `cap-uxmotion${index}`;
const title = (index: number) => `UX12 收件 ${index}`;
const body = (index: number) => `样本正文 ${index}。`;
const paneSelector = '[data-testid="inbox-pane"]';
const headingSelector = '.hu-master-detail-detail:not([inert]) [data-layer="active"] .inbox-knowledge-inbox-detail-title';
const detail = `${paneSelector} ${headingSelector}`;

type Desktop = Awaited<ReturnType<typeof openUxMotionApp>>;
type Capture = { id: string; title: string; body: string; path: string; version: string; status: string };

async function readPair(desktop: Desktop) {
  const rows = await call<Capture[]>(desktop.page, "inbox.list", { status: "pending" });
  const files = new VaultFiles(desktop.vault);
  return [0, 1].map((index) => {
    const item = rows.find((row) => row.id === id(index));
    return {
      id: id(index),
      position: item ? rows.indexOf(item) + 1 : null,
      matches: item?.title === title(index) && item.body.trim() === body(index) && item.status === "pending",
      persisted: !!item && files.currentVersion(item.path) === item.version,
    };
  });
}

async function replay(page: Page, first: number, next: number, save: (data: unknown) => void) {
  const pane = page.getByTestId("inbox-pane");
  const row = (index: number) => pane.locator(`[data-record-id="${id(index)}"]`).getByTestId("capture-item");
  const heading = page.locator(detail);
  const master = pane.locator(".hu-master-detail-master");
  async function expectSelection(index: number) {
    await expect(heading).toHaveText(title(index));
    await expect(heading).toBeVisible();
    await expect(heading).toBeInViewport();
    await expect(heading).toHaveAccessibleName(title(index));
    await expect(pane.locator('[data-testid="capture-item"][aria-current="true"]')).toHaveCount(1);
    await expect(row(index)).toHaveAttribute("aria-current", "true");
    const active = pane.locator('.hu-master-detail-detail [data-layer="active"] article[data-detail-capture-id]');
    await expect(active).toHaveAttribute("data-detail-capture-id", id(index));
    await expect(active.locator(".inbox-knowledge-inbox-note")).toHaveText(body(index));
    await expect.poll(() => page.evaluate(() => location.pathname)).toBe(`/inbox/${id(index)}`);
  }

  await expect(pane).toHaveAttribute("data-layout", "split");
  const probe = await observeInboxSelection(pane);
  let stage = "preselect";
  let point: { x: number; y: number } | undefined;
  let resizedAtMs: number | undefined;
  let observation;
  try {
    // Keep steady5's locator click and title assertion ahead of the second point lookup.
    await row(first).click();
    await expectSelection(first);
    await expect(row(first)).toBeFocused();
    await probe.evaluate((listener) => listener.snapshot("preselected"));
    stage = "point";
    const target = await motionPoint(row(next));
    point = target;
    stage = "interrupt";
    await sampleMotion(
      page,
      {
        label: "inbox-open-while-resizing",
        feedback: { selector: detail, text: title(next) },
        settled: { selector: `${paneSelector}[data-layout="stack"] ${headingSelector}`, text: title(next) },
        animations: `${paneSelector} > :is(.hu-master-detail-master, .hu-master-detail-detail)`,
      },
      async () => {
        const start = performance.now();
        await deliverMotionPointer(page, target, "mouse");
        await delay(Math.max(0, 100 - (performance.now() - start)));
        await probe.evaluate((listener) => listener.snapshot("before-resize"));
        resizedAtMs = performance.now() - start;
        await page.setViewportSize(narrow);
      },
    );
    stage = "stack";
    await expect(pane).toHaveAttribute("data-layout", "stack");
    await expect(pane).toHaveAttribute("data-detail", "open");
    await expectSelection(next);
    await expect(master).toHaveAttribute("inert", "");
    await expect(heading).toBeFocused();
    await probe.evaluate((listener) => listener.snapshot("stack"));
    stage = "restore";
    await page.setViewportSize(wide);
    await expect(pane).toHaveAttribute("data-layout", "split");
    await expect(master).not.toHaveAttribute("inert", "");
    await expectSelection(next);
    await expect(heading).toBeFocused();
    await expect(pane.locator('.hu-master-detail-detail [data-layer="leaving"]')).toHaveCount(0);
    stage = "restored";
  } finally {
    // Preserve the failing layout before cleanup even when the first assertion aborts.
    try {
      observation = await probe.evaluate((listener) => listener.finish());
      // Inspect names even after a failed preselection, without recording date or body text.
      const names = [];
      for (const index of [0, 1]) {
        const named = page.getByRole("button", { name: new RegExp(`UX12 收件 ${index}(?![0-9])`) });
        names.push({ index, matches: (await row(index).and(named).count()) === 1 });
      }
      save({ first, next, stage, point, resizedAtMs, names, ...observation });
      if (stage === "restored") expect(names).toEqual([0, 1].map((index) => ({ index, matches: true })));
    } finally {
      await probe.dispose();
      if (page.viewportSize()?.width !== wide.width) await page.setViewportSize(wide);
    }
  }

  const expected = [first, next].flatMap((index) =>
    ["pointerdown", "click"].map((type) => ({
      type,
      trusted: true,
      target: { row: id(index), preview: true, inert: false },
      point: { row: id(index), preview: true, inert: false },
    })),
  );
  expect(observation.hits).toMatchObject(expected);
  expect(observation.checkpoints.find(({ phase }) => phase === "before-resize")).toMatchObject({
    layout: "split",
    selected: [id(next)],
    focus: { row: id(next), preview: true },
    layers: expect.arrayContaining([expect.objectContaining({ id: id(next), layer: "active", blocked: false })]),
    detailMoving: true,
  });
  expect(observation.checkpoints.find(({ phase }) => phase === "stack")).toMatchObject({
    viewport: [narrow.width, narrow.height],
    visibleTitles: expect.arrayContaining([String(next)]),
  });
  expect(observation.checkpoints.at(-1)).toMatchObject({ viewport: [wide.width, wide.height], visibleTitles: [String(next)] });
  for (const hit of observation.hits) {
    if (hit.type === "pointerdown") expect(hit.pointer).toBe("mouse");
    else expect(hit.prevented).toBe(false);
    // The virtual list can mount the neighbour during the first pointerdown.
    // By the second click both must be present, in reverse service order.
    if (hit.target.row === id(next) || hit.order.length > 1) {
      expect(hit.order).toMatchObject([1, 0].map((index) => ({ id: id(index), position: uxMotionRecordCount - index, title: String(index) })));
    }
  }
}

test("V01 Web 1280 · 收件预选、反向切换与 100ms 缩窄打断", async () => {
  test.setTimeout(240_000);
  const output = test.info().outputPath("inbox-selection.jsonl");
  const save = (data: unknown) => appendFileSync(output, JSON.stringify(data) + "\n");
  const desktop = await openUxMotionApp();
  try {
    await engineReady(desktop.page);
    expect(await readUxMotionCounts(desktop.page)).toEqual({ tasks: uxMotionRecordCount, inbox: uxMotionRecordCount, ledger: uxMotionRecordCount });
    const baseline = await readPair(desktop);
    save({ baseline });
    expect(baseline).toEqual([0, 1].map((index) => ({ id: id(index), position: index + 1, matches: true, persisted: true })));
    const access = await createWebAccess(desktop.page, await startLocalHost(desktop.page), "V01 收件选择");
    const browser = await chromium.launch({ headless: false });
    try {
      const page = await browser.newPage({ viewport: wide, isMobile: false, hasTouch: false, deviceScaleFactor: 1 });
      await connectWebWorkbench(page, access.link);
      for (const mode of ["light", "dark"]) {
        await call(desktop.page, "settings.update", { patch: { appearance: { theme: "apple", mode, motion: "system", density: "default", fontSize: 14 } } });
        await page.reload();
        await engineReady(page);
        await page.emulateMedia({ reducedMotion: "no-preference" });
        await page.bringToFront();
        const html = page.locator("html");
        await expect(html).toHaveAttribute("data-theme", "apple");
        await expect(html).toHaveAttribute("data-mode", mode);
        await expect(html).toHaveAttribute("data-motion", "full");
        await expect.poll(() => page.evaluate(() => ({ width: innerWidth, height: innerHeight }))).toEqual(wide);
        expect(await page.evaluate(() => matchMedia("(pointer: fine) and (hover: hover)").matches && document.visibilityState === "visible")).toBe(true);
        // Re-enter from Ledger. The previous theme ends on 1 so dark restores its deep link.
        await enterMotionModule(page, "账本");
        await expect(page.getByTestId("ledger-module")).toBeVisible();
        await enterMotionModule(page, "收件箱");
        try {
          for (let round = 0; round <= uxMotionRepetitions; round++) {
            const first = round % 4 < 2 ? 0 : 1;
            const next = 1 - first;
            await test.step(`${mode} #${round} · ${first} → ${next}`, () => replay(page, first, next, (data) => save({ mode, round, data })));
          }
          // Exercise return from the covered virtual list separately from the timed interruptions.
          const pane = page.getByTestId("inbox-pane");
          const selected = pane.locator('[data-testid="capture-item"][aria-current="true"]');
          const trigger = await selected.elementHandle();
          await page.setViewportSize(narrow);
          await expect(pane).toHaveAttribute("data-detail", "open");
          await expect(page.locator(detail)).toBeFocused();
          await page.keyboard.press("Escape");
          await expect(pane).toHaveAttribute("data-detail", "closed");
          await expect(pane).not.toHaveAttribute("data-moving");
          await expect.poll(() => trigger.evaluate((node) => node.isConnected && node === document.activeElement)).toBe(true);
          const origin = pane.locator('[data-testid="capture-item"]:focus');
          await expect(origin).toBeInViewport();
          await origin.click();
          await expect(page.locator(detail)).toBeFocused();
          await page.setViewportSize(wide);
          await expect(pane).toHaveAttribute("data-layout", "split");
          await trigger.dispose();
        } finally {
          const readback = await readPair(desktop);
          save({ mode, readback });
          expect.soft(readback).toEqual(baseline);
        }
      }
    } finally {
      await browser.close();
    }
  } finally {
    await desktop.close();
  }
});
