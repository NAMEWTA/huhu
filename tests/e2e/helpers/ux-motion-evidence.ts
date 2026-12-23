import { expect, type Locator, type Page, type TestInfo } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { cpus, freemem, totalmem } from "node:os";
import path from "node:path";
import { sampleMotion, traceMotion } from "./motion-perf.js";
import {
  readUxMotionTrace,
  traceUxMotion,
  summarizeUxMotionActions,
  percentile,
  uxMotionActionPairs,
  uxMotionBudget as budget,
  uxMotionRepetitions as repetitions,
  type UxMotionStep,
} from "./ux-motion-trace.js";

type Sample = Omit<Awaited<ReturnType<typeof sampleMotion>>, "inputType"> & UxMotionStep;
type Probe = Parameters<typeof sampleMotion>[1];
type Evidence = ReturnType<typeof uxMotionEvidence>;
export type UxMotionEvidence = Evidence;
export type MotionPointer = "mouse" | "touch";

const output = path.resolve(
  process.env["HUHU_UX12_OUTPUT"] ?? "temp/skills-hub/dev/2026-12-06-whole-project-ux-and-apple-motion/ux12",
);

function availableMemoryKiB() {
  if (process.platform !== "linux") return null;
  return Number(readFileSync("/proc/meminfo", "utf8").match(/^MemAvailable:\s*(\d+)/m)?.[1]) || null;
}

export function uxMotionEvidence(testInfo: TestInfo, scenario: string) {
  const directory = path.join(output, `${scenario}-${Date.now()}-${process.pid}`);
  mkdirSync(directory, { recursive: true });
  const metricsPath = path.join(directory, "metrics.json");
  const stages: {
    theme: string;
    cadence?: Awaited<ReturnType<typeof rendererCadence>>;
    journeys: unknown[];
    observations: Record<string, unknown>;
  }[] = [];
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
      feedback:
        "可信输入时间到 rAF 首次检测到可见业务反馈。鼠标与触摸区分 pointerType，键盘取 Escape 或报表起始月份的方向键，滚轮检查方向、滚动位置及封面透明度",
      palette:
        "正常开合等待搜索框和结果浮层播完，快速反向须在搜索框展开期间分发 Escape，减动单列淡变。反向动作包含整个开合，另列 Escape 子窗口，两者不相加",
      chart:
        "预载两期间后切换起始月份。以目标横轴首次 rendered 后可见画布像素变化为反馈，后续绘制及 finished 事件后确认终态像素，再结束采样",
      window:
        "保留原始 settled，帧、布局、样式和长任务窗口延伸至已关联的显式业务呈现或实际动画结束，取最晚者。末段不足一帧时单列",
      presentation:
        "同一渲染线程上输入标记 callTime 落在对应 EventDispatch，首个反馈标记落在 FireAnimationFrame，按包围它的 AnimationFrame 的唯一帧 ID 关联有合成帧身份的显式呈现。缺失或歧义不计算整组 P95。Event Timing 的下一次绘制另列，滚轮不属 Event Timing",
      frames:
        "入口取相邻 AnimationFrame::Render 起点，包含输入前最后一帧至首个输入后帧。退场单独取同一行 data-collapsing 开始至移除并确认实际播放，相邻真实帧计比例，首尾片段单列，排除撤销等待",
      layout:
        "同一渲染主线程 Layout、Recalculate Style（UpdateLayoutTree 或 RecalculateStyles）分别在各窗口裁边，同类重叠去重",
      refresh: "静止且前台的 rAF 中位间隔推算渲染节拍；物理刷新率须另核对实际显示模式",
      longTasks: "同一渲染主线程采样窗口重叠的 >50ms RunTask；GC 占比至少 80% 单列，非 GC 任务保留供 trace 核对因果",
    },
    stages,
    failure: null as string | null,
    assertionFailures: [] as string[],
  };
  let stage: (typeof stages)[number];
  async function save() {
    metrics.assertionFailures = testInfo.errors.map((error) => error.message ?? String(error));
    writeFileSync(metricsPath, JSON.stringify(metrics, null, 2) + "\n");
    await testInfo.attach("ux12-motion-metrics", { path: metricsPath, contentType: "application/json" });
    console.log(`[ux12] ${metricsPath}`);
  }
  return {
    metrics,
    start(theme: string) {
      stage = { theme, journeys: [], observations: {} };
      stages.push(stage);
    },
    observe(name: string, value: unknown) {
      stage.observations[name] = value;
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
        await expect.poll(() => page.evaluate(() => document.visibilityState)).toBe("visible");
        const actions = summarizeUxMotionActions(
          tracePath,
          samples.map(({ trial, step }) => ({ ...step, trial })),
          cadence.band,
        );
        const filmstripFrames = readUxMotionTrace(warmupPath).filter(({ name }) => name === "Screenshot").length;
        observation.summary = { cadence, actions, filmstripFrames };
        expect(actions.length, name).toBeGreaterThan(0);
        const pair = uxMotionActionPairs.get(name);
        if (pair) {
          expect.soft(filmstripFrames, `${name} 连续播放帧`).toBeGreaterThan(1);
          expect.soft(actions.map((action) => action.label).sort(), `${name} 双向采样`).toEqual([...pair].sort());
        }
        expect.soft([60, 120], `${name} 渲染节拍`).toContain(cadence.band);
        if (name === "task-completion") expect(actions.some((action) => action.exit !== null)).toBe(true);
        for (const action of actions) {
          const label = `${stage.theme}/${name}/${action.label}`;
          expect.soft(action.samples, label).toHaveLength(repetitions);
          expect.soft(new Set(action.samples.map((sample) => sample.trial)).size, label).toBe(repetitions);
          expect.soft(action.motionProofFailures, `${label} 动画起止与可信输入顺序`).toEqual([]);
          if (name === "ledger-chart-period-change")
            expect.soft(action.chartFinishedP95Ms, `${label} ECharts 完成时间`).not.toBeNull();
          expect
            .soft(action.businessFeedbackP95Ms ?? Infinity, `${label} rAF 业务反馈`)
            .toBeLessThanOrEqual(budget.feedbackP95Ms);
          expect
            .soft(
              action.presentation.observed,
              `${label} 显式反馈呈现 ${JSON.stringify(action.presentation.missingByReason)}`,
            )
            .toBe(repetitions);
          expect.soft(action.presentation.budgetMet, `${label} 输入到首个业务反馈帧呈现`).toBe(true);
          if (action.eventTiming.budgetMet !== null)
            expect.soft(action.eventTiming.budgetMet, `${label} Event Timing 下一次绘制`).toBe(true);
          for (const window of [action, action.exit]) {
            if (!window) continue;
            const phase = window === action ? label : `${label}/延迟退场`;
            expect.soft(window.sampleCount, phase).toBe(repetitions);
            expect.soft(window.frameWindowsObserved, `${phase} 有界渲染帧窗口`).toBe(repetitions);
            if (cadence.band === 60) {
              expect.soft(window.slowFrames60HzPct ?? Infinity, phase).toBeLessThan(budget.slowFramesPct);
              expect
                .soft(window.slowFramesWithBoundary60HzPct ?? Infinity, `${phase} 含超预算边界`)
                .toBeLessThan(budget.slowFramesPct);
            }
            if (cadence.band === 120) expect.soft(window.framesOver8_3MsAt120HzPct, phase).not.toBeNull();
            expect.soft(window.nonGcLongTasks, `${phase} 非 GC 长任务，因果见 trace`).toBe(0);
          }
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
  await expect
    .poll(() => locator.evaluate((node, { x, y }) => node.contains(document.elementFromPoint(x, y)), point))
    .toBe(true);
  return point;
}

export function deliverMotionPointer(page: Page, point: { x: number; y: number }, pointer: MotionPointer) {
  return pointer === "touch" ? page.touchscreen.tap(point.x, point.y) : page.mouse.click(point.x, point.y);
}

export async function clickMotion(page: Page, locator: Locator, probe: Probe, pointer: MotionPointer = "mouse") {
  const point = await motionPoint(locator);
  return sampleMotion(page, { ...probe, inputType: pointer }, () => deliverMotionPointer(page, point, pointer));
}
