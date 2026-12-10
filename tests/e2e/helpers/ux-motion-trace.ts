import type { Page } from "@playwright/test";
import { closeSync, openSync, readFileSync, writeSync } from "node:fs";

export type UxMotionTraceEvent = {
  name: string;
  ts: number;
  pid: number;
  tid: number;
  ph?: string;
  dur?: number;
  args?: {
    id?: string;
    begin_frame_id?: { sequence_number: number; source_id: number };
    data?: { type?: string; duration?: number; interactionId?: number };
  };
};

export function readUxMotionTrace(file: string) {
  return (JSON.parse(readFileSync(file, "utf8")) as { traceEvents: UxMotionTraceEvent[] }).traceEvents;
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

function presentation(input: UxMotionTraceEvent, events: UxMotionTraceEvent[], feedbackMs: number) {
  // Event.timeStamp can be rounded by the renderer. Require one unambiguous
  // pointerdown near the user-timing marker and an explicit EventPresentation at its end.
  const origins = events.filter(({ name, ts, args }) => name === "EventTiming" && args?.data?.type === "pointerdown" && Boolean(args.data.interactionId) && Math.abs(ts - input.ts) <= 150);
  if (origins.length !== 1) return { status: "event-timing-missing-or-ambiguous" as const, inputToPresentationMs: null };
  const origin = origins[0]!;
  const duration = origin.args?.data?.duration;
  if (duration === undefined || !Number.isFinite(duration) || duration <= 0) return { status: "event-duration-missing" as const, inputToPresentationMs: null };
  const end = origin.ts + duration * 1_000;
  const atEnd = events.filter(({ ts }) => Math.abs(ts - end) <= 2);
  if (atEnd.some(({ name }) => name === "EventFallbackTime")) return { status: "chromium-fallback" as const, inputToPresentationMs: null, eventTimingEndMs: duration };
  const eventPresents = atEnd.filter(({ name, tid }) => name === "EventPresentation" && events.some((event) => event.name === "EventCreation" && event.tid === tid && Math.abs(event.ts - origin.ts) <= 2));
  const animationPresents = atEnd.filter(
    ({ name, args, tid }) =>
      name === "AnimationFrame::Presentation" &&
      tid === input.tid &&
      args?.id &&
      args.begin_frame_id?.source_id &&
      args.begin_frame_id.sequence_number &&
      events.some((event) => event.name === "AnimationFrame" && event.ph === "b" && event.tid === tid && event.args?.id === args.id && event.ts <= end),
  );
  const presents = [...new Set([...eventPresents, ...animationPresents].map(({ ts }) => ts))];
  if (presents.length !== 1) return { status: "presentation-missing-or-ambiguous" as const, inputToPresentationMs: null, eventTimingEndMs: duration };
  const presented = presents[0]!;
  return {
    status: "presented" as const,
    inputToPresentationMs: (presented - origin.ts) / 1_000,
    presentationTsUs: presented,
    eventTimingEndMs: duration,
    interactionId: origin.args?.data?.interactionId,
    evidence: eventPresents.length ? "EventPresentation" : "AnimationFrame::Presentation",
    beforeBusinessFeedback: presented < input.ts + feedbackMs * 1_000,
  };
}

function rendererFrameWindow(input: UxMotionTraceEvent, end: UxMotionTraceEvent, feedbackMs: number, events: UxMotionTraceEvent[]) {
  const renders = events
    .filter(({ name, ph, pid, tid }) => name === "AnimationFrame::Render" && ph === "b" && pid === input.pid && tid === input.tid)
    .map(({ ts }) => ts)
    .sort((left, right) => left - right);
  const prior = renders.findLast((ts) => ts < input.ts);
  const after = renders.filter((ts) => ts >= input.ts && ts <= end.ts);
  const distinct = [...new Set(prior === undefined ? after : [prior, ...after])];
  const gapsMs = distinct.slice(1).map((ts, index) => (ts - distinct[index]!) / 1_000);
  const feedbackTs = input.ts + feedbackMs * 1_000;
  const callbacks = events.filter(({ name, ph, pid, tid }) => name === "FireAnimationFrame" && ph === "X" && pid === input.pid && tid === input.tid).sort((left, right) => left.ts - right.ts);
  const priorCallback = callbacks.findLast(({ ts }) => ts < input.ts);
  const feedbackCallback = callbacks.find(({ ts, dur }) => ts >= input.ts && ts <= feedbackTs + 150 && ts + (dur ?? 0) >= feedbackTs - 150);
  return {
    complete: prior !== undefined && after.length > 0 && Boolean(priorCallback && feedbackCallback),
    // Record the crossing interval once. Multiple rAF callbacks can belong to one render pass.
    gapsMs,
    inputCrossingFrameGapMs: prior !== undefined && after[0] !== undefined ? (after[0] - prior) / 1_000 : null,
    previousRafToFeedbackRafMs: priorCallback && feedbackCallback ? (feedbackCallback.ts - priorCallback.ts) / 1_000 : null,
  };
}

export function uxMotionWindows(file: string) {
  const events = readUxMotionTrace(file);
  const marks = new Map(events.filter(({ name }) => name.startsWith("mo11:")).map((event) => [event.name, event]));
  const work = events.filter(({ name }) => ["Layout", "UpdateLayoutTree", "RecalculateStyles", "Paint", "DrawFrame", "BeginFrame", "DroppedFrame", "RunTask", "MajorGC", "MinorGC"].includes(name));
  const timings = events.filter(({ name, ph }) => ["EventTiming", "EventCreation", "EventPresentation", "EventFallbackTime", "AnimationFrame::Presentation"].includes(name) || (name === "AnimationFrame" && ph === "b"));
  const frames = events.filter(({ name }) => name === "AnimationFrame::Render" || name === "FireAnimationFrame");
  return ({ mark, feedbackMs }: { mark: string; feedbackMs: number }) => {
    const input = marks.get(`${mark}:input`);
    const end = marks.get(`${mark}:settled`);
    if (!input || !end || input.pid !== end.pid || input.tid !== end.tid || input.ts >= end.ts) throw new Error(`Chromium trace 缺少有效采样边界: ${mark}`);
    const renderer = work.filter(({ pid, tid, name }) => pid === input.pid && (tid === input.tid || ["DrawFrame", "BeginFrame", "DroppedFrame"].includes(name)));
    if (!renderer.some(({ name, ph }) => name === "RunTask" && ph === "X")) throw new Error(`Chromium trace 缺少渲染主线程 RunTask: ${mark}`);
    const range = renderer.filter(({ ts, dur }) => ts < end.ts && ts + (dur ?? 0) >= input.ts);
    const longTasks = range
      .filter(({ name, ph, dur }) => name === "RunTask" && ph === "X" && (dur ?? 0) > 50_000)
      .map(({ ts, dur }) => {
        const gcUs = renderer.filter((event) => ["MajorGC", "MinorGC"].includes(event.name) && event.ph === "X" && event.dur && event.ts >= ts && event.ts + event.dur <= ts + dur!).reduce((sum, event) => sum + event.dur!, 0);
        return { startedMsFromInput: (ts - input.ts) / 1_000, durationMs: dur! / 1_000, cause: gcUs / dur! >= 0.8 ? "gc" : "script-or-render" };
      });
    const rendererTrace = range.filter(({ name }) => !["RunTask", "MajorGC", "MinorGC"].includes(name));
    return {
      rendererTrace,
      longTasks,
      frameWindow: rendererFrameWindow(input, end, feedbackMs, frames),
      presentation: presentation(
        input,
        timings.filter(({ pid }) => pid === input.pid),
        feedbackMs,
      ),
    };
  };
}
