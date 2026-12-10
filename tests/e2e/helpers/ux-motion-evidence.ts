import { expect, type Locator, type Page, type TestInfo } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { cpus, freemem, totalmem } from "node:os";
import path from "node:path";
import { sampleMotion, traceMotion } from "./motion-perf.js";
import { readUxMotionTrace, traceUxMotion, uxMotionWindows } from "./ux-motion-trace.js";

type Sample = Awaited<ReturnType<typeof sampleMotion>>;
type Probe = Parameters<typeof sampleMotion>[1];
type Evidence = ReturnType<typeof uxMotionEvidence>;
export type UxMotionEvidence = Evidence;
export type MotionPointer = "mouse" | "touch";

const repetitions = 20;
const budget = { feedbackP95Ms: 100, slowFrame60HzMs: 33.4, frame120HzMs: 8.3, slowFramesPct: 5, longTaskMs: 50 };
const output = path.resolve(process.env["HUHU_UX12_OUTPUT"] ?? "temp/dev/2026-12-06-whole-project-ux-and-apple-motion/ux12");

const percentile = (values: number[], rank: number) => [...values].sort((a, b) => a - b)[Math.ceil(values.length * rank) - 1] ?? null;

function availableMemoryKiB() {
  if (process.platform !== "linux") return null;
  return Number(readFileSync("/proc/meminfo", "utf8").match(/^MemAvailable:\s*(\d+)/m)?.[1]) || null;
}

export function uxMotionEvidence(testInfo: TestInfo, scenario: string) {
  const directory = path.join(output, `${scenario}-${Date.now()}-${process.pid}`);
  mkdirSync(directory, { recursive: true });
  const metricsPath = path.join(directory, "metrics.json");
  const stages: { theme: string; cadence?: Awaited<ReturnType<typeof rendererCadence>>; journeys: unknown[] }[] = [];
  const metrics = {
    harnessCommit: null as string | null,
    platform: process.platform,
    cpu: { model: cpus()[0]?.model, logical: cpus().length },
    memory: { totalBytes: totalmem(), freeBytes: freemem(), linuxAvailableKiB: availableMemoryKiB() },
    runtime: {} as Record<string, unknown>,
    fixtures: {} as Record<string, unknown>,
    budget,
    repetitions,
    method: {
      feedback: "可信 pointerdown 到 rAF 首次检测到可见业务反馈；不是 Event Timing INP 或显示器呈现时间",
      presentation:
        "同一 Chromium 渲染进程的 CDP 单调微秒时间轴。可信 pointerdown mark 与非零 interactionId 的 EventTiming 相差 ≤150µs；要求显式 EventPresentation 或具有帧身份的 AnimationFrame::Presentation 与 EventTiming 结束匹配（≤2µs），排除 EventFallbackTime。EventTimingEnd 为追踪原值，不等同呈现；业务反馈 rAF 另报",
      frames: "预算取 Chromium 相邻 AnimationFrame::Render 起点，包含输入前最后一帧至首个输入后帧，每个渲染间隔只计一次。另报输入前 rAF 至反馈 rAF 的实际执行间隔、旧探针间隔及预热 filmstrip",
      refresh: "静止且前台的 rAF 中位间隔推算渲染节拍；物理刷新率须另核对实际显示模式",
      longTasks: "同一渲染主线程采样窗口重叠的 >50ms RunTask；GC 占比至少 80% 单列，非 GC 任务保留供 trace 核对因果",
    },
    stages,
    failure: null as string | null,
  };
  let stage: (typeof stages)[number];
  async function save() {
    writeFileSync(metricsPath, JSON.stringify(metrics, null, 2) + "\n");
    await testInfo.attach("ux12-motion-metrics", { path: metricsPath, contentType: "application/json" });
    console.log(`[ux12] ${metricsPath}`);
  }
  return {
    metrics,
    start(theme: string) {
      stage = { theme, journeys: [] };
      stages.push(stage);
    },
    async capture(run: () => Promise<void>) {
      try {
        metrics.harnessCommit = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
        await run();
      } catch (error) {
        metrics.failure = error instanceof Error ? error.message : String(error);
        throw error;
      } finally {
        await save();
      }
    },
    async measure(page: Page, name: string, run: (record: (step: Promise<Sample>) => Promise<void>) => Promise<void>) {
      const warmupPath = path.join(directory, `${stage.theme}-${name}-filmstrip.trace.json`);
      const tracePath = path.join(directory, `${stage.theme}-${name}.trace.json`);
      const samples: { trial: number; step: Sample }[] = [];
      const warmup: Sample[] = [];
      const observation = { name, warmupPath, tracePath, warmup, samples, summary: undefined as unknown };
      stage.journeys.push(observation);
      await traceMotion(page, warmupPath, true, () =>
        run(async (step) => {
          warmup.push(await step);
        }),
      );

      const cadence = await rendererCadence(page);
      stage.cadence = cadence;
      let trial = 0;
      try {
        await traceUxMotion(page, tracePath, async () => {
          for (trial = 1; trial <= repetitions; trial++) {
            await run(async (step) => {
              samples.push({ trial, step: await step });
            });
          }
        });
        const readWindow = uxMotionWindows(tracePath);
        const grouped = new Map<string, (Sample & ReturnType<typeof readWindow>)[]>();
        for (const { step } of samples) {
          const label = step.mark.split(":")[1]!;
          const rows = grouped.get(label) ?? [];
          rows.push({ ...step, ...readWindow(step) });
          grouped.set(label, rows);
        }
        await expect.poll(() => page.evaluate(() => document.visibilityState)).toBe("visible");
        const actions = Array.from(grouped, ([label, rows]) => {
          const frameWindowsObserved = rows.filter(({ frameWindow }) => frameWindow.complete).length;
          const frames = rows.flatMap(({ frameWindow }) => frameWindow.gapsMs);
          const completeFrames = frameWindowsObserved === repetitions && frames.length > 0;
          const slow = (limit: number) => frames.filter((gap) => gap > limit).length;
          const at60Hz = cadence.band === 60 && completeFrames ? (100 * slow(budget.slowFrame60HzMs)) / frames.length : null;
          const at120Hz = cadence.band === 120 && completeFrames ? (100 * slow(budget.frame120HzMs)) / frames.length : null;
          const presented = rows.flatMap(({ presentation }) => presentation.inputToPresentationMs ?? []);
          const presentationP95Ms = percentile(presented, 0.95);
          const work = rows.flatMap(({ rendererTrace }) => rendererTrace);
          const layout = work.filter(({ name }) => name === "Layout");
          const styles = work.filter(({ name }) => name === "UpdateLayoutTree" || name === "RecalculateStyles");
          const workMs = (events: typeof work) => events.reduce((total, { dur }) => total + (dur ?? 0), 0) / 1_000;
          return {
            label,
            samples: rows,
            frameCount: frames.length,
            frameWindowsObserved,
            businessFeedbackP95Ms: percentile(
              rows.map(({ feedbackMs }) => feedbackMs),
              0.95,
            ),
            presentation: {
              observed: presented.length,
              expected: rows.length,
              p95Ms: presentationP95Ms,
              budgetMet: presented.length === repetitions && presentationP95Ms !== null ? presentationP95Ms <= budget.feedbackP95Ms : null,
            },
            slowFrames60HzPct: at60Hz,
            framesOver8_3MsAt120HzPct: at120Hz,
            traceWork: {
              layoutCount: layout.length,
              layoutMs: workMs(layout),
              styleCount: styles.length,
              styleMs: workMs(styles),
              paintCount: work.filter(({ name }) => name === "Paint").length,
              drawFrameCount: work.filter(({ name }) => name === "DrawFrame").length,
            },
            gcLongTasks: rows.flatMap((row) => row.longTasks).filter(({ cause }) => cause === "gc").length,
            nonGcLongTasks: rows.flatMap((row) => row.longTasks).filter(({ cause }) => cause !== "gc").length,
          };
        });
        observation.summary = { cadence, actions, filmstripFrames: readUxMotionTrace(warmupPath).filter(({ name }) => name === "Screenshot").length };
        expect(actions.length, name).toBeGreaterThan(0);
        for (const action of actions) {
          const label = `${stage.theme}/${name}/${action.label}`;
          expect.soft(action.samples, label).toHaveLength(repetitions);
          expect.soft(action.frameWindowsObserved, `${label} 有界渲染帧窗口`).toBe(repetitions);
          expect.soft(action.businessFeedbackP95Ms ?? Infinity, `${label} rAF 业务反馈`).toBeLessThanOrEqual(budget.feedbackP95Ms);
          if (action.presentation.budgetMet !== null) expect.soft(action.presentation.budgetMet, `${label} Chromium 输入到首个呈现帧`).toBe(true);
          if (action.slowFrames60HzPct !== null) expect.soft(action.slowFrames60HzPct, label).toBeLessThan(budget.slowFramesPct);
          expect.soft(action.nonGcLongTasks, `${label} 非 GC 长任务，因果见 trace`).toBe(0);
        }
      } finally {
        if (observation.summary === undefined) observation.summary = { incomplete: true, trial, cadence };
      }
    },
  };
}

async function rendererCadence(page: Page) {
  const sample = await page.evaluate(async () => {
    if (document.visibilityState !== "visible") throw new Error("UX12 采样页面需要保持前台");
    const frame = () => new Promise<number>((resolve) => requestAnimationFrame(resolve));
    const intervals = [];
    let previous = await frame();
    for (let index = 0; index < 90; index++) {
      const next = await frame();
      intervals.push(next - previous);
      previous = next;
    }
    return { intervals, visibility: document.visibilityState };
  });
  const medianMs = percentile(sample.intervals, 0.5);
  const hz = medianMs && sample.visibility === "visible" ? 1_000 / medianMs : null;
  const band = hz && hz >= 55 && hz <= 65 ? 60 : hz && hz >= 115 && hz <= 125 ? 120 : null;
  return { ...sample, medianMs, estimatedRendererHz: hz, band };
}

export async function motionPoint(locator: Locator) {
  await locator.scrollIntoViewIfNeeded();
  const box = await locator.boundingBox();
  if (!box) throw new Error("UX12 输入目标无可点击区域");
  const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  await expect.poll(() => locator.evaluate((node, { x, y }) => node.contains(document.elementFromPoint(x, y)), point)).toBe(true);
  return point;
}

export function deliverMotionPointer(page: Page, point: { x: number; y: number }, pointer: MotionPointer) {
  return pointer === "touch" ? page.touchscreen.tap(point.x, point.y) : page.mouse.click(point.x, point.y);
}

export async function clickMotion(page: Page, locator: Locator, probe: Probe, pointer: MotionPointer = "mouse") {
  const point = await motionPoint(locator);
  return sampleMotion(page, probe, () => deliverMotionPointer(page, point, pointer));
}
