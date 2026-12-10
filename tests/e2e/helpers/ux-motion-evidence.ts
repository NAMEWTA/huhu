import { expect, type Locator, type Page, type TestInfo } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { cpus, freemem, totalmem } from "node:os";
import path from "node:path";
import { sampleMotion, traceMotion } from "./motion-perf.js";

type Sample = Awaited<ReturnType<typeof sampleMotion>>;
type Probe = Parameters<typeof sampleMotion>[1];
type TraceEvent = { name: string; ts: number; pid: number; tid: number; ph?: string; dur?: number };
type Evidence = ReturnType<typeof uxMotionEvidence>;
export type UxMotionEvidence = Evidence;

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
      frames: "业务窗口内的相邻 rAF 时间戳差；另记录同窗 Chromium 渲染事件与预热 filmstrip",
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
      await traceMotion(page, warmupPath, true, () => run(async (step) => { warmup.push(await step); }));

      const cadence = await rendererCadence(page);
      stage.cadence = cadence;
      let trial = 0;
      try {
        const longTasks = await traceMotion(page, tracePath, false, async () => {
          for (trial = 1; trial <= repetitions; trial++) {
            await run(async (step) => { samples.push({ trial, step: await step }); });
          }
        });
        const windows = renderWindows(tracePath, samples.map(({ step }) => step));
        const byAction = Object.groupBy(samples.map(({ step }, index) => ({ ...step, ...windows[index], longTasks: longTasks(step) })), ({ mark }) => mark.split(":")[1]!);
        const actions = Object.entries(byAction).map(([label, rows]) => {
          const frames = rows.flatMap(({ frameGapsMs }) => frameGapsMs);
          const slow = (limit: number) => frames.filter((gap) => gap > limit).length;
          const at60Hz = cadence.band === 60 && frames.length ? (100 * slow(budget.slowFrame60HzMs)) / frames.length : null;
          const at120Hz = cadence.band === 120 && frames.length ? (100 * slow(budget.frame120HzMs)) / frames.length : null;
          return {
            label, samples: rows, frameCount: frames.length,
            firstFeedbackP95Ms: percentile(rows.map(({ feedbackMs }) => feedbackMs), 0.95),
            slowFrames60HzPct: at60Hz, framesOver8_3MsAt120HzPct: at120Hz,
            gcLongTasks: rows.flatMap((row) => row.longTasks).filter(({ cause }) => cause === "gc").length,
            nonGcLongTasks: rows.flatMap((row) => row.longTasks).filter(({ cause }) => cause !== "gc").length,
          };
        });
        observation.summary = { cadence, actions, filmstripFrames: readTrace(warmupPath).filter(({ name }) => name === "Screenshot").length };
        expect(actions.length, name).toBeGreaterThan(0);
        for (const action of actions) {
          const label = `${stage.theme}/${name}/${action.label}`;
          expect.soft(action.samples, label).toHaveLength(repetitions);
          expect.soft(action.frameCount, label).toBeGreaterThan(0);
          expect.soft(action.firstFeedbackP95Ms ?? Infinity, label).toBeLessThanOrEqual(budget.feedbackP95Ms);
          if (action.slowFrames60HzPct !== null) expect.soft(action.slowFrames60HzPct, label).toBeLessThan(budget.slowFramesPct);
          expect.soft(action.nonGcLongTasks, `${label} 非 GC 长任务，因果见 trace`).toBe(0);
        }
      } finally {
        if (observation.summary === undefined) observation.summary = { incomplete: true, trial, cadence };
      }
    },
  };
}

function readTrace(file: string) {
  return (JSON.parse(readFileSync(file, "utf8")) as { traceEvents: TraceEvent[] }).traceEvents;
}

function renderWindows(file: string, samples: Sample[]) {
  const events = readTrace(file);
  const marks = new Map(events.filter(({ name }) => name.startsWith("mo11:")).map((event) => [event.name, event]));
  const work = events.filter(({ name }) => ["Layout", "UpdateLayoutTree", "RecalculateStyles", "Paint", "DrawFrame"].includes(name));
  return samples.map(({ mark }) => {
    const start = marks.get(`${mark}:input`);
    const end = marks.get(`${mark}:settled`);
    if (!start || !end) return { rendererTrace: null };
    const range = work.filter((event) => event.pid === start.pid && (event.tid === start.tid || event.name === "DrawFrame") && event.ts < end.ts && event.ts + (event.dur ?? 0) >= start.ts);
    return { rendererTrace: Object.groupBy(range, ({ name }) => name) };
  });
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

export async function clickMotion(page: Page, locator: Locator, probe: Probe) {
  const point = await motionPoint(locator);
  return sampleMotion(page, probe, () => page.mouse.click(point.x, point.y));
}
