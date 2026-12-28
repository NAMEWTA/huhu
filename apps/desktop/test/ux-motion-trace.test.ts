import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  summarizeUxMotionActions,
  uxMotionRepetitions,
  uxMotionWindows,
  type UxMotionTraceEvent as Event,
} from "../../../tests/e2e/helpers/ux-motion-trace.js";

const event = (name: string, ts: number, rest: Partial<Event> = {}): Event => ({ name, ts, pid: 1, tid: 2, ...rest });
const work = (name: string, ts: number, dur: number) => event(name, ts, { ph: "X", dur });
const render = (ts: number) => event("AnimationFrame::Render", ts, { ph: "b" });
const presented = (ts: number, id: string, source_id = 1) =>
  event("AnimationFrame::Presentation", ts, {
    ph: "n",
    args: { id, begin_frame_id: { sequence_number: 9, source_id } },
  });

function animation(
  local: string,
  nodeName: string,
  displayName: string,
  start: number,
  end: number,
  state = "finished",
) {
  const id2 = { local };
  return [
    event("Animation", start, {
      ph: "b",
      id2,
      args: { data: { displayName, nodeName, nodeId: 57, state: "running" }, endData: { state } },
    }),
    event("Animation", end, { ph: "e", id2 }),
  ];
}

const directories: string[] = [];
function trace(traceEvents: Event[]) {
  const directory = mkdtempSync(path.join(tmpdir(), "ux12-trace-"));
  directories.push(directory);
  const file = path.join(directory, "sample.trace.json");
  writeFileSync(file, JSON.stringify({ traceEvents }));
  return file;
}
afterEach(() => {
  for (const dir of directories.splice(0)) rmSync(dir, { recursive: true });
});

function fixture(inputType: "mouse" | "touch" | "wheel" | "keyboard" = "mouse", index = 1) {
  const mark = `mo11:task-complete-preview:${index}`;
  const departure = `ux12:task-departure:${index}`;
  const step = { mark, inputType, feedbackMs: 15, departure };
  const type = inputType === "keyboard" ? "keydown" : inputType === "wheel" ? "wheel" : "pointerdown";
  const id = `business-${index}`;
  const raw: Event[] = [
    render(1_000),
    work("FireAnimationFrame", 1_100, 100),
    event(`${mark}:input`, 10_000, { args: { data: { callTime: 11_000 } } }),
    { ...work("EventDispatch", 10_900, 300), args: { data: { type } } },
    event("EventTiming", 10_000, { ph: "b", args: { data: { type, interactionId: 73, duration: 8 } } }),
    event("EventCreation", 10_000),
    event("EventPresentation", 18_000),
    work("RunTask", 10_500, 20_000),
    work("Layout", 9_000, 4_000),
    work("UpdateLayoutTree", 12_000, 5_000),
    work("RecalculateStyles", 13_000, 2_000),
    event("AnimationFrame", 19_000, { ph: "b", args: { id } }),
    render(24_000),
    work("FireAnimationFrame", 24_900, 300),
    ...(inputType === "wheel" ? [event(`${mark}:image-position`, 24_999, { ph: "I" })] : []),
    event(`${mark}:feedback`, 25_000),
    event("AnimationFrame::Render", 26_000, { ph: "e" }),
    event("AnimationFrame", 26_000, { ph: "e" }),
    presented(27_000, "unrelated"),
    presented(32_000, id),
    event(`${mark}:settled`, 35_000),
    work("RunTask", 3_000_000, 1_000_000),
    work("Layout", 3_100_000, 600_000),
    event(`${departure}:start`, 6_000_000),
    event(`${departure}:animated`, 6_001_000),
    render(6_010_000),
    render(6_060_000),
    render(6_080_000),
    work("RunTask", 6_044_000, 60_000),
    work("Layout", 6_098_000, 10_000),
    work("RecalculateStyles", 6_062_000, 1_000),
    { ...work("RunTask", 6_020_000, 90_000), tid: 3 },
    event(`${departure}:finished`, 6_099_000),
    event(`${departure}:removed`, 6_100_000),
  ];
  const events = raw.map((e) => ({
    ...e,
    ts: e.ts + index * 10_000_000,
    ...(e.args?.data?.callTime && { args: { data: { callTime: e.args.data.callTime + index * 10_000_000 } } }),
  }));
  return { step, events };
}

describe("UX12 Chromium 动效预算", () => {
  it("显式呈现晚于 settled 时扩展同一成本窗口，覆盖新增帧、裁边布局、跨界长任务和未满一帧的末段", () => {
    const { events, step } = fixture("mouse", 0);
    const extended = [
      ...events.filter((e) => e.name !== "AnimationFrame::Presentation" || e.args?.id !== "business-0"),
      render(62_000),
      work("RunTask", 36_000, 80_000),
      work("UpdateLayoutTree", 37_000, 2_000),
      work("Layout", 95_000, 12_000),
      work("Layout", 100_000, 1_000),
      presented(100_000, "business-0"),
    ];
    const read = (entries: Event[]) => uxMotionWindows(trace(entries))(step);
    expect(read(extended)).toMatchObject({
      settledUs: 35_000,
      endUs: 100_000,
      durationMs: 90,
      frameWindow: { gapsMs: [23, 38], edgesMs: [38] },
      traceWork: { layoutMs: 8, styleMs: 7 },
      longTasks: [{ durationMs: 80 }],
    });
    expect(read([...extended, presented(102_000, "business-0")])).toMatchObject({ endUs: 35_000, longTasks: [] });
    expect(read(extended.filter((e) => !e.name.endsWith(":feedback")))).toMatchObject({
      endUs: 35_000,
      reconstructed: { inputToPresentationMs: 90 },
    });
  });

  it("区分正常展开和 Escape 打断，要求反向按键在模态层入场动画内分发", () => {
    const surface = "DIALOG class='hu-modal'";
    function palette(prefix: string, settled: number, escape: number, reduced = false) {
      const motion = reduced ? "fade" : "move";
      const mark = `mo11:${prefix}-open:1`;
      const close = `mo11:${prefix}-escape:2`;
      const events = [
        event(`${mark}:input`, 10_000, { args: { data: { callTime: 11_000 } } }),
        event(`${mark}:settled`, settled),
        event(`${close}:input`, escape, { args: { data: { callTime: escape + 500 } } }),
        event(`${close}:settled`, escape + 170_000),
        ...animation(
          "backdrop",
          "::backdrop",
          "palette-" + motion + "-enter-backdrop",
          14_000,
          reduced ? 94_000 : Math.min(200_000, escape + 900),
        ),
        ...animation(
          "exit",
          surface,
          "palette-" + motion + "-exit",
          escape + 800,
          escape + (reduced ? 80_800 : 150_000),
        ),
        ...animation(
          "backdrop-exit",
          "::backdrop",
          "palette-" + motion + "-exit-backdrop",
          escape + 800,
          escape + (reduced ? 80_800 : 150_000),
        ),
        ...animation(
          reduced ? "fade" : "expand",
          surface,
          "palette-" + motion + "-enter",
          13_000,
          reduced ? 93_000 : 195_000,
        ),
        work("Layout", 52_000, 3_000),
        work("RunTask", 60_000, 60_000),
      ];
      const read = (entries = events) => uxMotionWindows(trace(entries))({ mark, inputType: "mouse", feedbackMs: 15 });
      return { events, read };
    }
    const original = palette("palette", 40_000, 59_000);
    expect(original.read()).toMatchObject({
      settledUs: 40_000,
      endUs: 229_000,
      traceWork: { layoutMs: 3 },
      longTasks: [{ durationMs: 60 }],
      palette: {
        requested: "normal",
        observed: "reverse",
        valid: false,
        escapeFromOpenMs: 49,
        expansion: { endUs: 195_000 },
      },
    });
    const normal = palette("palette", 211_000, 240_000);
    expect(normal.read().palette).toMatchObject({ observed: "normal", valid: true });
    for (const id of ["backdrop", "backdrop-exit"])
      expect(normal.read(normal.events.filter((e) => e.id2?.local !== id)).palette?.valid).toBe(false);
    expect(
      normal.read(
        normal.events.map((e) =>
          e.id2?.local === "exit" && e.ph === "b"
            ? { ...e, args: { ...e.args, data: { ...e.args?.data, nodeId: 58 } } }
            : e,
        ),
      ).palette?.valid,
    ).toBe(false);
    expect(normal.read(normal.events.filter((e) => e.id2?.local !== "exit")).palette?.valid).toBe(false);
    expect(
      normal.read(
        normal.events.map((e) =>
          e.id2?.local === "expand" && e.ph === "b" ? { ...e, args: { ...e.args, endData: { state: "idle" } } } : e,
        ),
      ).palette?.valid,
    ).toBe(false);
    expect(normal.read(normal.events.filter((e) => e.id2?.local !== "expand")).palette?.valid).toBe(false);
    expect(
      normal.read(normal.events.map((e) => (e.id2?.local === "expand" && e.ph === "e" ? { ...e, tid: 5 } : e))).palette
        ?.valid,
    ).toBe(false);
    expect(
      normal.read([...normal.events, ...animation("expand", "other", "opacity", 55_000, 65_000)]).palette?.valid,
    ).toBe(false);
    expect(palette("palette", 190_000, 240_000).read().palette?.valid).toBe(false);
    expect(palette("palette-reverse", 279_900, 110_000).read().palette).toMatchObject({
      observed: "reverse",
      valid: true,
    });
    expect(palette("palette-reverse", 370_000, 194_800).read().palette?.valid).toBe(false);
    expect(palette("palette-reduced", 211_000, 240_000, true).read().palette).toMatchObject({
      observed: "reduced",
      valid: true,
    });
    expect(palette("palette-reduced", 211_000, 240_000).read().palette?.valid).toBe(false);
  });

  it("期间切换要求正确方向、月份、重复绘制及同线程完成标记，缺一轮不计算完成 P95", () => {
    const rounds = Array.from({ length: uxMotionRepetitions }, (_, index) => {
      const { events, step } = fixture("keyboard", index);
      const mark = `mo11:ledger-chart-period-february:${index}`;
      const chart = { key: "ArrowUp", from: "2026-01,2026-02,2026-03", to: "2026-02,2026-03", renders: 9 };
      return {
        step: { mark, inputType: step.inputType, feedbackMs: 15, chart },
        events: [
          ...events.map((e) => ({ ...e, name: e.name.replace(step.mark, mark) })),
          event(`${mark}:rendered`, index * 10_000_000 + 23_000),
          event(`${mark}:finished`, index * 10_000_000 + 33_000),
        ],
      };
    });
    const events = rounds.flatMap((round) => round.events);
    const steps = rounds.map((round) => round.step);
    const summarize = (entries: Event[]) => summarizeUxMotionActions(trace(entries), steps, 60)[0];
    expect(summarize(events)).toMatchObject({ chartFinishedP95Ms: 23, motionProofFailures: [] });
    const first = steps[0]!;
    const finished = `${first.mark}:finished`;
    expect(summarize(events.filter((e) => e.name !== finished))).toMatchObject({
      chartFinishedP95Ms: null,
      motionProofFailures: [first.mark],
    });
    for (const patch of [{ tid: 5 }, { ts: 24_000 }, { ts: 36_000 }]) {
      expect(
        summarize(events.map((e) => (e.name === finished ? { ...e, ...patch } : e)))?.chartFinishedP95Ms,
      ).toBeNull();
    }
    const read = uxMotionWindows(trace(events));
    for (const patch of [{ renders: 1 }, { key: "ArrowDown" }, { to: first.chart.from }])
      expect(read({ ...first, chart: { ...first.chart, ...patch } }).ledger?.valid).toBe(false);
  });

  it.each(["mouse", "touch", "keyboard", "wheel"] as const)(
    "按 %s 可信分发与反馈渲染帧身份取呈现，排除更早输入绘制及无关帧",
    (inputType) => {
      const { events, step } = fixture(inputType);
      const result = uxMotionWindows(trace(events))(step);
      expect(result.presentation).toMatchObject({
        status: "presented",
        inputToPresentationMs: 22,
        frameId: "business-1",
      });
      if (inputType === "wheel") expect(result.eventTiming.status).toBe("wheel-not-event-timing");
      else expect(result.eventTiming).toMatchObject({ inputToPresentationMs: 8, beforeBusinessFeedback: true });
      expect(result.traceWork).toMatchObject({ layoutMs: 3, styleMs: 5 });
      expect(result.longTasks).toHaveLength(0);
      expect(result.exit).toMatchObject({
        durationMs: 100,
        traceWork: { layoutMs: 2, styleMs: 1 },
        frameWindow: { gapsMs: [50, 20], edgesMs: [10, 20] },
        longTasks: [{ durationMs: 60, cause: "script-or-render" }],
      });
    },
  );

  it("独立判定完整 20 轮退场，入口正常也保留退场慢帧和跨边界长任务", () => {
    const rounds = Array.from({ length: uxMotionRepetitions }, (_, i) => fixture("mouse", i + 1));
    const events = rounds.flatMap((round) => round.events);
    const steps = rounds.map((round) => round.step);
    const [action] = summarizeUxMotionActions(trace(events), steps, 60);
    expect(action).toMatchObject({
      sampleCount: 20,
      nonGcLongTasks: 0,
      slowFrames60HzPct: 0,
      presentation: { observed: 20, p95Ms: 22, budgetMet: true },
      exit: { sampleCount: 20, frameWindowsObserved: 20, slowFrames60HzPct: 50, nonGcLongTasks: 20 },
    });
    const late = events.map((e) =>
      e.name === "AnimationFrame::Presentation" && e.args?.id?.startsWith("business-")
        ? { ...e, ts: e.ts + 35_000 }
        : e,
    );
    expect(summarizeUxMotionActions(trace(late), steps, 60)[0]).toMatchObject({
      extendedWindows: 20,
      slowFrames60HzPct: 0,
      boundaryGapsOverBudget: 20,
      slowFramesWithBoundary60HzPct: 50,
    });
    const incomplete = events.filter(
      (e) =>
        e.name !== `${steps[0]!.departure}:start` &&
        !(e.name === "AnimationFrame::Presentation" && e.args?.id === "business-1"),
    );
    const [partial] = summarizeUxMotionActions(trace(incomplete), steps, 60);
    expect(partial).toMatchObject({
      presentation: {
        observed: 19,
        budgetMet: null,
        p95Ms: null,
        missingByReason: { "frame-presentation-missing": 1 },
      },
      exit: { sampleCount: 19, slowFrames60HzPct: null },
    });
    const [fast] = summarizeUxMotionActions(trace(events), steps, 120);
    expect(fast?.exit).toMatchObject({ slowFrames60HzPct: null, framesOver8_3MsAt120HzPct: 100 });
  });

  it("拒绝错配分发、错线程、零合成身份、重复呈现、回退和缺少真实动画的窗口", () => {
    const { events, step } = fixture("wheel");
    const read = (entries: Event[]) => uxMotionWindows(trace(entries))(step);
    const update = (patch: Partial<Event>) =>
      events.map((event) =>
        event.name === "AnimationFrame::Presentation" && event.args?.id === "business-1"
          ? { ...event, ...patch }
          : event,
      );
    expect(read(events).presentation).toMatchObject({ status: "presented", imagePositionTsUs: 10_024_999 });
    expect(read(events.filter((event) => event.name !== `${step.mark}:image-position`)).presentation.status).toBe(
      "wheel-image-position-mismatch",
    );
    expect(uxMotionWindows(trace(events))({ ...step, inputType: "keyboard" }).presentation.status).toBe(
      "dispatch-missing",
    );
    expect(read(update({ tid: 3 })).presentation.status).toBe("frame-presentation-missing");
    expect(read(update(presented(10_032_000, "business-1", 0))).presentation.status).toBe(
      "frame-without-compositor-id",
    );
    expect(read(update({ ts: 10_024_000 })).presentation.status).toBe("presentation-before-feedback");
    expect(read([...events, presented(10_034_000, "business-1")]).presentation.status).toBe(
      "frame-presentation-ambiguous",
    );
    expect(read(events.filter((event) => !event.name.endsWith(":animated"))).exit).toBeNull();
    expect(
      read(events.map((event) => (event.name.endsWith(":removed") ? { ...event, pid: 2 } : event))).exit,
    ).toBeNull();
    const keyboard = fixture("keyboard");
    expect(
      uxMotionWindows(trace([...keyboard.events, event("EventFallbackTime", 10_018_000)]))(keyboard.step).eventTiming
        .status,
    ).toBe("chromium-fallback");
    const diagnostic = read(events.filter((event) => !event.name.endsWith(":feedback")));
    expect(diagnostic.presentation.inputToPresentationMs).toBeNull();
    expect(diagnostic.reconstructed).toMatchObject({ inputToPresentationMs: 22, toleranceUs: 150 });
  });
});
