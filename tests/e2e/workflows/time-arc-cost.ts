import { expect, test, type ElectronApplication, type Locator, type Page, type Request } from "@playwright/test";
import { desktopProcessMemory } from "../helpers/desktop-process-memory.js";
import { percentile } from "../helpers/ux-motion-trace.js";

// Keep the real pointer captured through the preview. The first animation callback
// and the first callback with the new time may differ. Neither is an INP sample.
export async function dragTimeArc(page: Page, dial: Locator, end: boolean, checkPrevious: () => Promise<void>) {
  const rect = await dial.boundingBox();
  if (!rect || rect.width <= 10 || rect.height <= 0) throw new Error("时刻滑尺不可见");
  const edge = end ? "23:59" : "00:00";
  const y = rect.y + rect.height / 2;
  await page.mouse.move(rect.x + (end ? 3 : rect.width - 3), y);
  let result;
  const errors: unknown[] = [];
  await page.mouse.down();
  try {
    await expect
      .poll(() => dial.evaluate((el) => el.closest(".hu-time-arc")?.hasAttribute("data-dragging")))
      .toBe(true);
    await expect(dial).not.toHaveAttribute("aria-valuetext", edge);
    const observer = await dial.evaluateHandle((input, target) => {
      const card = input.closest(".hu-time-arc")!;
      const tasks: PerformanceEntry[] = [];
      const long = new PerformanceObserver((batch) => tasks.push(...batch.getEntries()));
      const supported = PerformanceObserver.supportedEntryTypes;
      for (const type of ["longtask", "long-animation-frame"]) {
        if (supported.includes(type)) long.observe({ type });
      }
      let origin: number | undefined;
      let next: number | undefined;
      let visible: number | undefined;
      let firstFrameHit = false;
      let raf = 0;
      let pending = 0;
      let count = 0;
      const poll = () => {
        if (origin === undefined) return;
        const now = performance.now();
        const hit = input.getAttribute("aria-valuetext") === target && card.hasAttribute("data-dragging");
        if (next === undefined) {
          next = now;
          firstFrameHit = hit;
        }
        if (hit) {
          visible = now;
        } else if (now - origin < 2000) raf = requestAnimationFrame(poll);
      };
      const move = (event: Event) => {
        if (!(event instanceof PointerEvent) || !event.isTrusted || !event.isPrimary || event.buttons !== 1) return;
        if (!input.hasPointerCapture(event.pointerId)) return;
        if (++count !== 1) return;
        origin = event.timeStamp;
        raf = requestAnimationFrame(poll);
      };
      input.addEventListener("pointermove", move, true);
      return {
        async read() {
          await new Promise<void>((done, reject) => {
            const timer = window.setTimeout(() => reject(new Error("拖动等待帧超时")), 2500);
            const afterPreview = () => {
              if (visible === undefined) {
                pending = requestAnimationFrame(afterPreview);
              } else {
                pending = requestAnimationFrame(() => {
                  clearTimeout(timer);
                  done();
                });
              }
            };
            afterPreview();
          });
          if (origin === undefined || next === undefined || visible === undefined || count !== 1)
            throw new Error("未收到唯一的真实拖动或目标时刻未出现");
          tasks.push(...long.takeRecords());
          const from = origin;
          const to = visible;
          const matching = tasks.filter((e) => e.startTime < to && e.startTime + e.duration > from);
          const longest = (kind: string) =>
            supported.includes(kind)
              ? Math.max(0, ...matching.filter((e) => e.entryType === kind).map((e) => e.duration))
              : null;
          const frames = matching.filter((e) => e.entryType === "long-animation-frame");
          const blocks = frames.map((e) => (e as PerformanceEntry & { blockingDuration?: number }).blockingDuration);
          return {
            firstFrameHit,
            firstFrameMs: next - origin,
            previewFrameMs: visible - origin,
            longestTaskMs: longest("longtask"),
            longestAnimationMs: longest("long-animation-frame"),
            longestBlockingMs:
              supported.includes("long-animation-frame") && blocks.every((x) => typeof x === "number")
                ? Math.max(0, ...blocks)
                : null,
            elements: card.querySelectorAll("*").length,
          };
        },
        dispose() {
          cancelAnimationFrame(raf);
          cancelAnimationFrame(pending);
          long.disconnect();
          input.removeEventListener("pointermove", move, true);
        },
      };
    }, edge);
    try {
      await page.mouse.move(rect.x + (end ? rect.width + 3 : -3), y);
      const metrics = await observer.evaluate((probe) => probe.read());
      expect(metrics.firstFrameMs).toBeGreaterThanOrEqual(0);
      expect(metrics.previewFrameMs).toBeGreaterThanOrEqual(metrics.firstFrameMs);
      await checkPrevious();
      result = { edge, ...metrics };
    } finally {
      await observer.evaluate((probe) => probe.dispose()).catch((error) => errors.push(error));
      await observer.dispose().catch((error) => errors.push(error));
    }
  } catch (error) {
    errors.unshift(error);
  } finally {
    await page.mouse.up().catch((error) => errors.push(error));
  }
  if (errors.length === 1) throw errors[0];
  if (errors.length > 1 || !result) throw new AggregateError(errors, "拖动与清理失败");
  return result;
}

function traffic() {
  return { calls: 0, listOrRead: 0, other: 0 };
}
export async function measureTimeArc(
  app: ElectronApplication,
  page: Page,
  vault: string,
  dial: Locator,
  checkParent: (time: string) => Promise<void>,
  checkPlans: () => Promise<void>,
) {
  const samples: (Awaited<ReturnType<typeof dragTimeArc>> & { traffic: ReturnType<typeof traffic> })[] = [];
  let requests = traffic();
  function request(item: Request) {
    if (item.method() !== "POST" || !item.url().endsWith("/api/v1/call")) {
      requests.other++;
      return;
    }
    requests.calls++;
    try {
      const { capability } = item.postDataJSON() as { capability: string };
      if (/\.(?:list|read)$/.test(capability)) requests.listOrRead++;
    } catch {
      // Retain the call count even if its body cannot be classified.
    }
  }
  let before: Awaited<ReturnType<typeof desktopProcessMemory>> | undefined;
  let stage = "memory";
  const started = performance.now();
  const missedFrameIndices: number[] = [];
  let failed: { stage: string; at: number; timeout: boolean; elapsedMs: number } | undefined;
  const errors: unknown[] = [];
  try {
    before = await desktopProcessMemory(app, page, vault);
    for (let i = 0; i <= 30; i++) {
      const previous = samples.at(-1)?.edge ?? "07:15";
      stage = "preview";
      requests = traffic();
      page.on("request", request);
      const sample = await dragTimeArc(page, dial, i % 2 === 0, () => checkParent(previous));
      stage = "released";
      await expect
        .poll(() => dial.evaluate((el) => el.closest(".hu-time-arc")?.hasAttribute("data-dragging")))
        .toBe(false);
      await expect(dial).toHaveAttribute("aria-valuetext", sample.edge);
      await checkParent(sample.edge);
      page.off("request", request);
      stage = "no-plan";
      await checkPlans();
      if (!sample.firstFrameHit) missedFrameIndices.push(i);
      samples.push({ ...sample, traffic: requests });
    }
  } catch (error) {
    errors.push(error);
    failed = {
      stage,
      at: samples.length,
      timeout: /timeout|timed out|超时/i.test(String(error)),
      elapsedMs: performance.now() - started,
    };
  } finally {
    page.off("request", request);
    const warm = samples.slice(1);
    const report = {
      first: samples[0] ?? null,
      warm,
      missedFrameIndices,
      firstFramePassed: samples.length === 31 && missedFrameIndices.length === 0,
      warmFirstFrameHits: warm.filter((item) => item.firstFrameHit).length,
      failed: failed ?? null,
      notRun: 31 - samples.length - Number(failed !== undefined && stage !== "memory"),
      nextP95Ms: percentile(
        warm.map((item) => item.firstFrameMs),
        0.95,
      ),
      previewP95Ms: percentile(
        warm.map((item) => item.previewFrameMs),
        0.95,
      ),
      before: before ?? null,
      after: await desktopProcessMemory(app, page, vault).catch((error) => {
        errors.push(error);
        return null;
      }),
    };
    await test
      .info()
      .attach("time-arc-cost", { body: JSON.stringify(report), contentType: "application/json" })
      .catch((error) => errors.push(error));
  }
  if (errors.length === 1) throw errors[0];
  if (errors.length > 1) throw new AggregateError(errors, "拖动与取证失败");
  // Keep every missed frame in the attachment before failing this journey.
  expect(samples).toHaveLength(31);
  expect(missedFrameIndices, "预览错过首帧的轮次（0 为首次）").toEqual([]);
}
