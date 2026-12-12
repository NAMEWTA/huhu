import type { Page } from "@playwright/test";
import { closeSync, openSync, readFileSync, writeSync } from "node:fs";
import { indexWheelTrace, preserveWheelIds, type FrameReporter } from "./ux-motion-wheel-trace.ts";

type BeginFrameId = { sequence_number: number | string; source_id: number | string };

export type UxMotionTraceEvent = {
  name: string;
  ts: number;
  pid: number;
  tid: number;
  ph?: string;
  dur?: number;
  cat?: string;
  id2?: { local?: string };
  args?: {
    id?: string;
    begin_frame_id?: BeginFrameId;
    animation_frame_timing_info?: { begin_frame_id?: BeginFrameId };
    frame_reporter?: FrameReporter;
    layerTreeId?: number;
    frameSeqId?: number | string;
    frameId?: number;
    data?: {
      callTime?: number;
      type?: string;
      duration?: number;
      interactionId?: number;
      frame?: string;
      frameId?: number;
      layerTreeId?: number;
      nodeId?: number;
      nodeName?: string;
      displayName?: string;
      state?: string;
    };
  };
};

export function readUxMotionTrace(file: string, wheel?: boolean) {
  const source = readFileSync(file, "utf8");
  const hasWheel = wheel ?? source.includes('"wheel"');
  return (JSON.parse(hasWheel ? preserveWheelIds(source) : source) as { traceEvents: UxMotionTraceEvent[] }).traceEvents;
}

// The regular motion helper records filmstrips. This measured pass also needs
// Chromium's latency and compositor tracks to distinguish a presentation from a timing fallback.
export async function traceUxMotion(page: Page, file: string, run: () => Promise<void>) {
  const cdp = await page.context().newCDPSession(page);
  try {
    await cdp.send("Tracing.start", {
      categories: "devtools.timeline,disabled-by-default-devtools.timeline,disabled-by-default-devtools.timeline.frame,blink.user_timing,latency",
      transferMode: "ReturnAsStream",
    });
    try {
      await run();
      // Allow the final frame's asynchronous presentation feedback to reach the trace.
      await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    } finally {
      const complete = new Promise<string>((resolve, reject) => {
        cdp.once("Tracing.tracingComplete", ({ stream }) => (stream ? resolve(stream) : reject(new Error("Chromium trace 未返回数据流"))));
      });
      await cdp.send("Tracing.end");
      const handle = await complete;
      try {
        const fd = openSync(file, "wx");
        try {
          for (;;) {
            const chunk = await cdp.send("IO.read", { handle });
            writeSync(fd, Buffer.from(chunk.data, chunk.base64Encoded ? "base64" : "utf8"));
            if (chunk.eof) break;
          }
        } finally {
          closeSync(fd);
        }
      } finally {
        await cdp.send("IO.close", { handle });
      }
    }
  } finally {
    await cdp.detach();
  }
}

export const uxMotionRepetitions = 20;
export const uxMotionBudget = { feedbackP95Ms: 100, slowFrame60HzMs: 33.4, frame120HzMs: 8.3, slowFramesPct: 5, longTaskMs: 50 };
export const percentile = (values: number[], rank: number) => [...values].sort((a, b) => a - b)[Math.ceil(values.length * rank) - 1] ?? null;

type Event = UxMotionTraceEvent;
type Step = { mark: string; inputType: "mouse" | "touch" | "keyboard" | "wheel"; feedbackMs: number; departure?: string };
const sameThread = (left: Event, right: Event) => left.pid === right.pid && left.tid === right.tid;
const contains = (event: Event, ts: number) => event.ts <= ts && ts <= event.ts + (event.dur ?? 0);
const validFrame = (event: Event) => Boolean(event.args?.id && event.args.begin_frame_id?.source_id && event.args.begin_frame_id.sequence_number);
const missing = (status: string) => ({ status, inputToPresentationMs: null });

// Event Timing measures the next paint, which can precede the first frame showing the requested state.
function eventPresentation(input: Event, type: string, events: Event[], feedbackTs: number) {
  if (type === "wheel") return missing("wheel-not-event-timing");
  const origins = events.filter(({ name, ts, args }) => name === "EventTiming" && args?.data?.type === type && Boolean(args.data.interactionId) && Math.abs(ts - input.ts) <= 150);
  if (origins.length !== 1) return missing(origins.length ? "event-timing-ambiguous" : "event-timing-missing");
  const origin = origins[0]!;
  const duration = origin.args?.data?.duration;
  if (duration === undefined || !Number.isFinite(duration) || duration <= 0) return missing("event-duration-missing");
  const end = origin.ts + duration * 1_000;
  const atEnd = events.filter(({ ts }) => Math.abs(ts - end) <= 2);
  if (atEnd.some(({ name }) => name === "EventFallbackTime")) return missing("chromium-fallback");
  const created = events.some((event) => event.name === "EventCreation" && Math.abs(event.ts - origin.ts) <= 2);
  const explicit = atEnd.filter(
    (event) =>
      (created && event.name === "EventPresentation") ||
      (event.name === "AnimationFrame::Presentation" && validFrame(event) && events.some((frame) => frame.name === "AnimationFrame" && frame.ph === "b" && frame.args?.id === event.args?.id && frame.ts <= end)),
  );
  if (new Set(explicit.map((event) => event.ts)).size !== 1) return missing(explicit.length ? "event-presentation-ambiguous" : "event-presentation-missing");
  const presented = explicit[0]!;
  return {
    status: "presented",
    inputToPresentationMs: (presented.ts - origin.ts) / 1_000,
    presentationTsUs: presented.ts,
    eventTimingEndMs: duration,
    interactionId: origin.args?.data?.interactionId,
    evidence: presented.name,
    beforeBusinessFeedback: presented.ts < feedbackTs,
  };
}

// Chromium reuses the async track id across renders. The enclosing AnimationFrame's args.id
// identifies the exact frame, even when its presentation arrives after the next render.
function feedbackPresentation(input: Event, type: string, events: Event[], feedbackTs: number, toleranceUs: number, wheel?: { resolve: ReturnType<typeof indexWheelTrace>; settled: Event }) {
  const callTime = input.args?.data?.callTime;
  if (callTime === undefined || callTime > feedbackTs + toleranceUs) return missing("input-call-time-missing-or-late");
  const dispatch = events.filter((event) => event.name === "EventDispatch" && event.ph === "X" && event.args?.data?.type === type && contains(event, callTime));
  if (dispatch.length !== 1) return missing(dispatch.length ? "dispatch-ambiguous" : "dispatch-missing");
  const callbacks = events.filter((event) => event.name === "FireAnimationFrame" && event.ph === "X" && event.ts >= callTime && event.ts <= feedbackTs + toleranceUs && event.ts + (event.dur ?? 0) >= feedbackTs - toleranceUs);
  if (!callbacks.length) return missing("feedback-raf-missing");
  const first = callbacks[0]!.ts;
  const last = callbacks.at(-1)!;
  const begin = events.findLast((event) => event.name === "AnimationFrame" && event.ph === "b" && event.ts <= first);
  const render = events.findLast((event) => event.name === "AnimationFrame::Render" && event.ph === "b" && event.ts <= first);
  const renderEnd = events.find((event) => event.name === "AnimationFrame::Render" && event.ph === "e" && event.ts >= (render?.ts ?? first));
  const frameEnd = events.find((event) => event.name === "AnimationFrame" && event.ph === "e" && event.ts >= (begin?.ts ?? first));
  if (!begin?.args?.id || !render || !renderEnd || !frameEnd || frameEnd.ts < renderEnd.ts || begin.ts > render.ts || renderEnd.ts < last.ts + (last.dur ?? 0)) return missing("feedback-render-missing-or-ambiguous");
  const frameId = begin.args.id;
  if (events.filter((event) => event.name === "AnimationFrame" && event.ph === "b" && event.args?.id === frameId).length !== 1) return missing("frame-id-ambiguous");
  const presents = events.filter((event) => event.name === "AnimationFrame::Presentation" && event.args?.id === frameId);
  if (presents.length !== 1) return missing(presents.length ? "frame-presentation-ambiguous" : "frame-presentation-missing");
  const presented = presents[0]!;
  const proof = validFrame(presented)
    ? { evidence: presented.name, beginFrame: presented.args!.begin_frame_id, presentationTsUs: presented.ts }
    : wheel?.resolve({ input, dispatch: dispatch[0]!, callbacks, begin, render, renderEnd, frameEnd, presented, settled: wheel.settled });
  if (!proof) return missing("frame-without-compositor-id");
  if (typeof proof === "string") return missing(proof);
  if (proof.presentationTsUs < renderEnd.ts || proof.presentationTsUs < feedbackTs) return missing("presentation-before-feedback");
  return {
    status: "presented",
    ...proof,
    dispatchTsUs: dispatch[0]!.ts,
    feedbackTsUs: feedbackTs,
    toleranceUs,
    renderTsUs: render.ts,
    frameId,
    inputToPresentationMs: (proof.presentationTsUs - input.ts) / 1_000,
  };
}

function rendererFrameWindow(start: Event, end: Event, events: Event[], feedbackTs?: number) {
  const renders = events.filter((event) => event.name === "AnimationFrame::Render" && event.ph === "b").map((event) => event.ts);
  const prior = renders.findLast((ts) => ts < start.ts);
  const inside = [...new Set(renders.filter((ts) => ts >= start.ts && ts <= end.ts))];
  const exit = feedbackTs === undefined;
  // The last pre-collapse render may be seconds away. Count only adjacent real renders
  // during exit, keeping the two partial intervals separate so they cannot dilute the ratio.
  const distinct = exit || prior === undefined ? inside : [prior, ...inside];
  const edgesMs = exit && inside.length ? [(inside[0]! - start.ts) / 1_000, (end.ts - inside.at(-1)!) / 1_000] : [];
  const gapsMs = distinct.slice(1).map((ts, index) => (ts - distinct[index]!) / 1_000);
  const callbacks = events.filter((event) => event.name === "FireAnimationFrame" && event.ph === "X");
  const priorCallback = callbacks.findLast(({ ts }) => ts < start.ts);
  const feedbackCallback = feedbackTs === undefined ? undefined : callbacks.find(({ ts, dur }) => ts >= start.ts && ts <= feedbackTs + 150 && ts + (dur ?? 0) >= feedbackTs - 150);
  return {
    complete: exit ? inside.length >= 2 : prior !== undefined && inside.length > 0 && Boolean(priorCallback && feedbackCallback),
    gapsMs,
    edgesMs,
    renderStartsUs: inside,
    inputCrossingFrameGapMs: !exit && prior !== undefined && inside[0] !== undefined ? (inside[0] - prior) / 1_000 : null,
    previousRafToFeedbackRafMs: priorCallback && feedbackCallback ? (feedbackCallback.ts - priorCallback.ts) / 1_000 : null,
  };
}

function measureWindow(start: Event, end: Event, work: Event[], timings: Event[], feedbackTs?: number) {
  const range = work.filter(
    (event) => event.pid === start.pid && (event.tid === start.tid || ["DrawFrame", "BeginFrame", "DroppedFrame"].includes(event.name)) && event.ts < end.ts && (event.ts >= start.ts || event.ts + (event.dur ?? 0) > start.ts),
  );
  const tasks = range.filter((event) => event.name === "RunTask" && event.ph === "X");
  const longTasks = tasks
    .filter((task) => (task.dur ?? 0) > uxMotionBudget.longTaskMs * 1_000)
    .map(({ ts, dur }) => {
      const gcUs = work
        .filter((event) => sameThread(start, event) && ["MajorGC", "MinorGC"].includes(event.name) && event.ph === "X" && event.dur && event.ts >= ts && event.ts + event.dur <= ts + dur!)
        .reduce((sum, event) => sum + event.dur!, 0);
      return { startedMsFromWindow: (ts - start.ts) / 1_000, durationMs: dur! / 1_000, cause: gcUs / dur! >= 0.8 ? "gc" : "script-or-render" };
    });
  const rendererTrace = range.filter((event) => !["RunTask", "MajorGC", "MinorGC"].includes(event.name));
  // Union nested style events and clip crossing work to [start, end). Keep full RunTask durations above.
  function cost(names: string[]) {
    const entries = rendererTrace.filter((event) => names.includes(event.name) && event.ph === "X").sort((a, b) => a.ts - b.ts);
    let through = start.ts;
    let us = 0;
    for (const { ts, dur } of entries) {
      const until = Math.min(ts + (dur ?? 0), end.ts);
      us += Math.max(0, until - Math.max(ts, through));
      through = Math.max(through, until);
    }
    return { count: entries.length, ms: us / 1_000 };
  }
  const layout = cost(["Layout"]);
  const style = cost(["UpdateLayoutTree", "RecalculateStyles", "RecalculateStyle"]);
  return {
    startUs: start.ts,
    endUs: end.ts,
    pid: start.pid,
    tid: start.tid,
    durationMs: (end.ts - start.ts) / 1_000,
    rendererTrace,
    longTasks,
    taskCount: tasks.length,
    frameWindow: rendererFrameWindow(start, end, timings, feedbackTs),
    traceWork: {
      layoutCount: layout.count,
      layoutMs: layout.ms,
      styleCount: style.count,
      styleMs: style.ms,
      paintCount: rendererTrace.filter((event) => event.name === "Paint").length,
      drawFrameCount: rendererTrace.filter((event) => event.name === "DrawFrame").length,
    },
  };
}

export function uxMotionWindows(file: string, hasWheel?: boolean) {
  const events = readUxMotionTrace(file, hasWheel);
  let wheel: ReturnType<typeof indexWheelTrace> | undefined;
  const marks = new Map<string, Event>();
  for (const event of events) {
    if (!event.name.startsWith("mo11:") && !event.name.startsWith("ux12:")) continue;
    if (marks.has(event.name)) throw new Error(`重复的采样标记 ${event.name}`);
    marks.set(event.name, event);
  }
  const work = events.filter(({ name }) => ["Layout", "UpdateLayoutTree", "RecalculateStyles", "RecalculateStyle", "Paint", "DrawFrame", "BeginFrame", "DroppedFrame", "RunTask", "MajorGC", "MinorGC"].includes(name));
  const timings = events
    .filter(({ name }) => ["EventTiming", "EventCreation", "EventPresentation", "EventFallbackTime", "EventDispatch", "AnimationFrame::Presentation", "AnimationFrame", "AnimationFrame::Render", "FireAnimationFrame"].includes(name))
    .sort((a, b) => a.ts - b.ts);
  return ({ mark, inputType, feedbackMs, departure }: Step) => {
    const input = marks.get(`${mark}:input`);
    const end = marks.get(`${mark}:settled`);
    if (!input || !end || !sameThread(input, end) || input.ts >= end.ts) throw new Error(`Chromium trace 缺少有效采样边界: ${mark}`);
    const thread = timings.filter((event) => sameThread(input, event));
    const feedback = marks.get(`${mark}:feedback`);
    const feedbackTs = feedback?.ts ?? input.ts + feedbackMs * 1_000;
    const type = inputType === "wheel" ? "wheel" : inputType === "keyboard" ? "keydown" : "pointerdown";
    const presentation =
      !feedback || !sameThread(input, feedback) || feedbackTs < input.ts || feedbackTs >= end.ts
        ? missing("feedback-mark-missing-or-invalid")
        : feedbackPresentation(input, type, thread, feedbackTs, 0, type === "wheel" ? { resolve: (wheel ??= indexWheelTrace(events)), settled: end } : undefined);
    const start = marks.get(`${departure}:start`);
    const animated = marks.get(`${departure}:animated`);
    const finished = marks.get(`${departure}:finished`);
    const removed = marks.get(`${departure}:removed`);
    const exit =
      departure &&
      start &&
      animated &&
      finished &&
      removed &&
      [start, animated, finished, removed].every((event) => sameThread(input, event)) &&
      end.ts < start.ts &&
      start.ts <= animated.ts &&
      animated.ts < finished.ts &&
      finished.ts <= removed.ts
        ? { ...measureWindow(start, removed, work, thread), animatedUs: animated.ts, finishedUs: finished.ts, startFromInputMs: (start.ts - input.ts) / 1_000, removedFromInputMs: (removed.ts - input.ts) / 1_000 }
        : null;
    return {
      ...measureWindow(input, end, work, thread, feedbackTs),
      presentation,
      // Offline diagnostics from rounded rAF times are never accepted by the live presentation gate.
      reconstructed: !feedback ? feedbackPresentation(input, type, thread, feedbackTs, 150) : null,
      eventTiming: eventPresentation(input, type, thread, feedbackTs),
      exit,
    };
  };
}

type WindowMetrics = ReturnType<typeof measureWindow>;
function summarizeWindows(rows: WindowMetrics[], refreshBand: number | null) {
  const frameWindowsObserved = rows.filter((row) => row.frameWindow.complete && row.taskCount > 0).length;
  const frames = rows.flatMap((row) => row.frameWindow.gapsMs);
  const edges = rows.flatMap((row) => row.frameWindow.edgesMs);
  const complete = rows.length === uxMotionRepetitions && frameWindowsObserved === rows.length && frames.length > 0;
  const slow = (limit: number) => frames.filter((gap) => gap > limit).length;
  const slow60 = slow(uxMotionBudget.slowFrame60HzMs);
  const total = (key: keyof WindowMetrics["traceWork"]) => rows.reduce((sum, row) => sum + row.traceWork[key], 0);
  const tasks = rows.flatMap((row) => row.longTasks);
  return {
    frameCount: frames.length,
    frameWindowsObserved,
    sampleCount: rows.length,
    boundaryGapsOverBudget: complete && refreshBand !== null ? edges.filter((ms) => ms > (refreshBand === 60 ? uxMotionBudget.slowFrame60HzMs : uxMotionBudget.frame120HzMs)).length : null,
    slowFrameCount60Hz: refreshBand === 60 && complete ? slow60 : null,
    slowFrames60HzPct: refreshBand === 60 && complete ? (100 * slow60) / frames.length : null,
    framesOver8_3MsAt120HzPct: refreshBand === 120 && complete ? (100 * slow(uxMotionBudget.frame120HzMs)) / frames.length : null,
    traceWork: {
      layoutCount: total("layoutCount"),
      layoutMs: total("layoutMs"),
      styleCount: total("styleCount"),
      styleMs: total("styleMs"),
      paintCount: total("paintCount"),
      drawFrameCount: total("drawFrameCount"),
    },
    gcLongTasks: tasks.filter((task) => task.cause === "gc").length,
    nonGcLongTasks: tasks.filter((task) => task.cause !== "gc").length,
  };
}

function summarizePresentation(results: { status: string; inputToPresentationMs: number | null }[]) {
  const presented = results.flatMap((result) => result.inputToPresentationMs ?? []);
  const missingByReason: Record<string, number> = {};
  for (const result of results) {
    if (result.inputToPresentationMs === null) missingByReason[result.status] = (missingByReason[result.status] ?? 0) + 1;
  }
  const complete = results.length === uxMotionRepetitions && presented.length === results.length;
  const p95Ms = complete ? percentile(presented, 0.95) : null;
  return { observed: presented.length, expected: uxMotionRepetitions, missingByReason, p95Ms, budgetMet: p95Ms === null ? null : p95Ms <= uxMotionBudget.feedbackP95Ms };
}

export function summarizeUxMotionActions<T extends Step>(tracePath: string, samples: T[], refreshBand: number | null) {
  const readWindow = uxMotionWindows(
    tracePath,
    samples.some((step) => step.inputType === "wheel"),
  );
  const grouped = new Map<string, (T & ReturnType<typeof readWindow>)[]>();
  for (const step of samples) {
    const label = step.mark.split(":")[1]!;
    const rows = grouped.get(label) ?? [];
    if (rows.some((row) => row.mark === step.mark || row.inputType !== step.inputType || (step.departure && row.departure === step.departure))) throw new Error(`采样重复或输入类型不一致 ${step.mark}`);
    rows.push({ ...step, ...readWindow(step) });
    grouped.set(label, rows);
  }
  return Array.from(grouped, ([label, rows]) => {
    const exits = rows.flatMap((row) => row.exit ?? []);
    return {
      label,
      samples: rows,
      ...summarizeWindows(rows, refreshBand),
      inputCrossingFrameP95Ms: percentile(
        rows.flatMap((row) => row.frameWindow.inputCrossingFrameGapMs ?? []),
        0.95,
      ),
      businessFeedbackP95Ms: percentile(
        rows.map((row) => row.feedbackMs),
        0.95,
      ),
      presentation: summarizePresentation(rows.map((row) => row.presentation)),
      eventTiming: summarizePresentation(rows.map((row) => row.eventTiming)),
      exit:
        label === "task-complete-preview"
          ? {
              ...summarizeWindows(exits, refreshBand),
              durationP95Ms: percentile(
                exits.map((exit) => exit.durationMs),
                0.95,
              ),
            }
          : null,
    };
  });
}
