import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { summarizeUxMotionActions, uxMotionRepetitions, uxMotionWindows, type UxMotionTraceEvent as Event } from "../../../tests/e2e/helpers/ux-motion-trace.js";

const event = (name: string, ts: number, rest: Partial<Event> = {}): Event => ({ name, ts, pid: 1, tid: 2, ...rest });
const work = (name: string, ts: number, dur: number) => event(name, ts, { ph: "X", dur });
const render = (ts: number) => event("AnimationFrame::Render", ts, { ph: "b" });
const presented = (ts: number, id: string, source_id = 1) => event("AnimationFrame::Presentation", ts, { ph: "n", args: { id, begin_frame_id: { sequence_number: 9, source_id } } });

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
  const events = raw.map((e) => ({ ...e, ts: e.ts + index * 10_000_000, ...(e.args?.data?.callTime && { args: { data: { callTime: e.args.data.callTime + index * 10_000_000 } } }) }));
  return { step, events };
}

describe("UX12 Chromium 动效预算", () => {
  it.each(["mouse", "touch", "keyboard", "wheel"] as const)("按 %s 可信分发与反馈渲染帧身份取呈现，排除更早输入绘制及无关帧", (inputType) => {
    const { events, step } = fixture(inputType);
    const result = uxMotionWindows(trace(events))(step);
    expect(result.presentation).toMatchObject({ status: "presented", inputToPresentationMs: 22, frameId: "business-1" });
    if (inputType === "wheel") expect(result.eventTiming.status).toBe("wheel-not-event-timing");
    else expect(result.eventTiming).toMatchObject({ inputToPresentationMs: 8, beforeBusinessFeedback: true });
    expect(result.traceWork).toMatchObject({ layoutMs: 3, styleMs: 5 });
    expect(result.longTasks).toHaveLength(0);
    expect(result.exit).toMatchObject({ durationMs: 100, traceWork: { layoutMs: 2, styleMs: 1 }, frameWindow: { gapsMs: [50, 20], edgesMs: [10, 20] }, longTasks: [{ durationMs: 60, cause: "script-or-render" }] });
  });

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
    const incomplete = events.filter((e) => e.name !== `${steps[0]!.departure}:start` && !(e.name === "AnimationFrame::Presentation" && e.args?.id === "business-1"));
    const [partial] = summarizeUxMotionActions(trace(incomplete), steps, 60);
    expect(partial).toMatchObject({ presentation: { observed: 19, budgetMet: null, p95Ms: null, missingByReason: { "frame-presentation-missing": 1 } }, exit: { sampleCount: 19, slowFrames60HzPct: null } });
    const [fast] = summarizeUxMotionActions(trace(events), steps, 120);
    expect(fast?.exit).toMatchObject({ slowFrames60HzPct: null, framesOver8_3MsAt120HzPct: 100 });
  });

  it("拒绝错配分发、错线程、零合成身份、重复呈现、回退和缺少真实动画的窗口", () => {
    const { events, step } = fixture("wheel");
    const read = (entries: Event[]) => uxMotionWindows(trace(entries))(step);
    const update = (patch: Partial<Event>) => events.map((event) => (event.name === "AnimationFrame::Presentation" && event.args?.id === "business-1" ? { ...event, ...patch } : event));
    expect(read(events).presentation.status).toBe("presented");
    expect(uxMotionWindows(trace(events))({ ...step, inputType: "keyboard" }).presentation.status).toBe("dispatch-missing");
    expect(read(update({ tid: 3 })).presentation.status).toBe("frame-presentation-missing");
    expect(read(update(presented(10_032_000, "business-1", 0))).presentation.status).toBe("frame-without-compositor-id");
    expect(read(update({ ts: 10_024_000 })).presentation.status).toBe("presentation-before-feedback");
    expect(read([...events, presented(10_034_000, "business-1")]).presentation.status).toBe("frame-presentation-ambiguous");
    expect(read(events.filter((event) => !event.name.endsWith(":animated"))).exit).toBeNull();
    expect(read(events.map((event) => (event.name.endsWith(":removed") ? { ...event, pid: 2 } : event))).exit).toBeNull();
    const keyboard = fixture("keyboard");
    expect(uxMotionWindows(trace([...keyboard.events, event("EventFallbackTime", 10_018_000)]))(keyboard.step).eventTiming.status).toBe("chromium-fallback");
    const diagnostic = read(events.filter((event) => !event.name.endsWith(":feedback")));
    expect(diagnostic.presentation.inputToPresentationMs).toBeNull();
    expect(diagnostic.reconstructed).toMatchObject({ inputToPresentationMs: 22, toleranceUs: 150 });
  });
});
