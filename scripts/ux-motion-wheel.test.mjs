import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { summarizeUxMotionActions } from "../tests/e2e/helpers/ux-motion-trace.ts";

// Retain timings, frame IDs and raw integer tokens from the frozen 2b6133af trace.
// The B10 viewer target and image-position marks are synthetic parser fixtures.
const pid = 3907239;
const compositor = 3907245;
const frame = "AEDE06CC851D8B9BE260EBA50A33D4C4";
const mark = "mo11:image-scroll-up:22284aa7-119e-419f-b528-bfaa2beacb00";
const beginId = (sequence_number) => ({ sequence_number, source_id: sequence_number ? 4294967296 : 0 });
const event = (name, ph, ts, args = {}) => ({ name, ph, ts, pid, tid: pid, args });
const timing = (name, ph, ts, args) => ({
  ...event(name, ph, ts, args),
  cat: "devtools.timeline",
  id2: { local: "0x18" },
});
const stage = (name, ph, ts, local = "0x1e", args) => ({
  ...event(name, ph, ts, args),
  tid: compositor,
  cat: "cc,benchmark,disabled-by-default-devtools.timeline.frame",
  id2: { local },
});
const submit = "SubmitCompositorFrameToPresentationCompositorFrame";
const swap = "SwapEndToPresentationCompositorFrame";

function originalImageScroll() {
  const id = "471f11e1cf019a00";
  const tree = { layerTreeId: 2, frameSeqId: 500 };
  const report = {
    frame_sequence: 500,
    frame_source: 4294967296,
    layer_tree_host_id: 2,
    scroll_state: "SCROLL_COMPOSITOR_THREAD",
    has_missing_content: false,
    checkerboarded_needs_raster: false,
    checkerboarded_needs_record: false,
    surface_frame_trace_id: 4626143439931389977n,
  };
  return {
    input: event(mark + ":input", "I", 106198021200, { data: { callTime: 106198053471 } }),
    impl: { ...event("BeginFrame", "I", 106198051908, { ...tree }), tid: compositor },
    scroll: {
      ...event("ScrollLayer", "X", 106198053053, {
        data: { frame, nodeId: 39, nodeName: "DIV class='notes-image-viewer-surface'" },
      }),
      dur: 92,
    },
    mainFrame: event("BeginMainThreadFrame", "I", 106198053176, { layerTreeId: 2, data: { frameId: 175 } }),
    dispatch: { ...event("EventDispatch", "X", 106198053332, { data: { type: "wheel" } }), dur: 189 },
    layer: event("SetLayerTreeId", "I", 106198053548, { data: { frame, layerTreeId: 2 } }),
    callback: { ...event("FireAnimationFrame", "X", 106198054097, { data: { frame } }), dur: 223 },
    position: event(mark + ":image-position", "I", 106198054286),
    feedback: event(mark + ":feedback", "I", 106198054287),
    commit: { ...event("Commit", "X", 106198054509, { ...tree }), dur: 93 },
    settled: event(mark + ":settled", "I", 106198069698),
    begin: timing("AnimationFrame", "b", 106198036346, {
      id,
      animation_frame_timing_info: { begin_frame_id: beginId(500) },
    }),
    main: stage("PipelineReporter", "b", 106198051908, "0x1", {
      frame_reporter: { ...report, state: "STATE_NO_UPDATE_DESIRED" },
    }),
    fork: stage("PipelineReporter", "b", 106198051908, "0x1e", {
      frame_reporter: {
        ...report,
        frame_type: "FORKED",
        state: "STATE_PRESENTED_ALL",
        display_trace_id: 4626143439931389979n,
      },
    }),
    submit: stage(submit, "b", 106198053105),
    render: timing("AnimationFrame::Render", "b", 106198053536),
    renderEnd: timing("AnimationFrame::Render", "e", 106198054480),
    frameEnd: timing("AnimationFrame", "e", 106198054480),
    swap: stage(swap, "b", 106198054563),
    presented: timing("AnimationFrame::Presentation", "n", 106198054619, { id, begin_frame_id: beginId(0) }),
    mainEnd: stage("PipelineReporter", "e", 106198054628, "0x1"),
    swapEnd: stage(swap, "e", 106198055066),
    submitEnd: stage(submit, "e", 106198055066),
    forkEnd: stage("PipelineReporter", "e", 106198055066),
  };
}

function measure(events, step = {}) {
  const dir = mkdtempSync(join(tmpdir(), "ux-motion-wheel-"));
  try {
    const file = join(dir, "trace.json");
    const json = JSON.stringify({ traceEvents: Object.values(events) }, (_, value) =>
      typeof value === "bigint" ? JSON.rawJSON(String(value)) : value,
    );
    writeFileSync(file, json);
    return summarizeUxMotionActions(file, [{ mark, inputType: "wheel", feedbackMs: 33.087, ...step }], 60)[0];
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("the zero-ID notification is retained but only the complete fork supplies wheel presentation", () => {
  const events = originalImageScroll();
  const action = measure(events);
  const { presentation, eventTiming } = action.samples[0];
  assert.equal(presentation.evidence, "PipelineReporter::FORKED");
  assert.equal(presentation.frameId, "471f11e1cf019a00");
  assert.deepEqual(presentation.beginFrame, beginId(500));
  assert.equal(presentation.presentationTsUs, 106198055066);
  assert.equal(presentation.imagePositionTsUs, events.position.ts);
  assert.equal(presentation.inputToPresentationMs, 33.866);
  const { mainPresentation, main, fork, submit, swap } = presentation.wheel;
  assert.deepEqual(mainPresentation.args.begin_frame_id, beginId(0));
  assert.equal(mainPresentation.ts, 106198054619);
  assert.equal(main.start.args.frame_reporter.surface_frame_trace_id, "4626143439931389977");
  assert.equal(fork.start.args.frame_reporter.display_trace_id, "4626143439931389979");
  assert.equal(fork.start.index, Object.keys(events).indexOf("fork"));
  assert.equal(submit.start.ts, 106198053105);
  assert.equal(swap.end.ts, fork.end.ts);
  assert.equal(eventTiming.status, "wheel-not-event-timing");
  assert.deepEqual(action.presentation, {
    observed: 1,
    expected: 20,
    missingByReason: {},
    p95Ms: null,
    budgetMet: null,
  });
});

test("image-scroll-down keeps the explicit main presentation 16.189 ms after the partial fork, even after settled", () => {
  const mark = "mo11:image-scroll-down:ad557457-e0a9-484f-8b4f-3ef37cf5e842";
  const id = "471f11e1cf019bfa";
  const events = [
    event(mark + ":input", "I", 106197904700, { data: { callTime: 106197936469 } }),
    { ...event("EventDispatch", "X", 106197936310, { data: { type: "wheel" } }), dur: 214 },
    { ...event("FireAnimationFrame", "X", 106197937048, { data: { frame } }), dur: 171 },
    event(mark + ":image-position", "I", 106197937193),
    event(mark + ":feedback", "I", 106197937194),
    event(mark + ":settled", "I", 106197953314),
    timing("AnimationFrame", "b", 106197920306, { id, animation_frame_timing_info: { begin_frame_id: beginId(493) } }),
    stage("PipelineReporter", "b", 106197935246, "0x1e", {
      frame_reporter: {
        frame_sequence: 493,
        frame_source: 4294967296,
        layer_tree_host_id: 2,
        frame_type: "FORKED",
        state: "STATE_PRESENTED_PARTIAL",
      },
    }),
    stage(submit, "b", 106197936043),
    timing("AnimationFrame::Render", "b", 106197936543),
    timing("AnimationFrame::Render", "e", 106197937338),
    timing("AnimationFrame", "e", 106197937338),
    stage(swap, "b", 106197938026),
    stage(swap, "e", 106197938497),
    stage(submit, "e", 106197938497),
    stage("PipelineReporter", "e", 106197938497),
    timing("AnimationFrame::Presentation", "n", 106197954686, { id, begin_frame_id: beginId(494) }),
  ];
  const { presentation } = measure(events, { mark, feedbackMs: 32.494 }).samples[0];
  assert.equal(presentation.evidence, "AnimationFrame::Presentation");
  assert.equal(presentation.presentationTsUs, 106197954686);
  assert.equal(presentation.inputToPresentationMs, 49.986);
  const missingPosition = events.filter((event) => event.name !== mark + ":image-position");
  assert.equal(measure(missingPosition, { mark, feedbackMs: 32.494 }).presentation.observed, 0);
});

test("track reuse, interleaved stages and signed 64-bit IDs preserve the exact report", () => {
  const events = originalImageScroll();
  events.main.args.frame_reporter.surface_frame_trace_id = events.fork.args.frame_reporter.surface_frame_trace_id =
    -6775454497348542635n;
  events.fork.args.frame_reporter.display_trace_id = -6775454497348542646n;
  events.previous = stage("PipelineReporter", "b", 106198001000);
  events.previousEnd = stage("PipelineReporter", "e", 106198002000);
  events.receive = stage("SubmitToReceiveCompositorFrame", "b", 106198053105);
  events.receiveEnd = stage("SubmitToReceiveCompositorFrame", "e", 106198053365);
  events.otherThread = { ...events.forkEnd, ts: 106198054900, tid: 42 };
  const { presentation } = measure(events).samples[0];
  assert.equal(presentation.inputToPresentationMs, 33.866);
  assert.equal(presentation.wheel.fork.start.args.frame_reporter.display_trace_id, "-6775454497348542646");
  assert.equal(presentation.wheel.main.start.args.frame_reporter.surface_frame_trace_id, "-6775454497348542635");
});

test("begin-frame sources are also compared before any rounding", () => {
  const e = originalImageScroll();
  const source = 18446744073709551610n;
  e.begin.args.animation_frame_timing_info.begin_frame_id.source_id = source;
  e.main.args.frame_reporter.frame_source = source;
  e.fork.args.frame_reporter.frame_source = source;
  assert.equal(measure(e).samples[0].presentation.beginFrame.source_id, String(source));
  e.fork.args.frame_reporter.frame_source++;
  assert.equal(measure(e).presentation.observed, 0);
});

for (const [reason, mutate] of [
  ["no input dispatch", (e) => delete e.dispatch],
  ["duplicate wheel dispatch", (e) => (e.extra = e.dispatch)],
  ["no measured feedback mark", (e) => delete e.feedback],
  ["feedback outside rAF", (e) => (e.feedback.ts = e.callback.ts + e.callback.dur + 1)],
  ["ambiguous callback", (e) => (e.extra = e.callback)],
  ["ambiguous frame ID", (e) => (e.extra = e.begin)],
  ["render on another track", (e) => (e.render.id2.local = "0x2")],
  ["missing presentation", (e) => delete e.presented],
  ["ambiguous presentation", (e) => (e.extra = e.presented)],
  ["partly zero presentation", (e) => (e.presented.args.begin_frame_id.source_id = 4294967296)],
  ["zero begin sequence", (e) => (e.begin.args.animation_frame_timing_info.begin_frame_id.sequence_number = 0)],
  ["another scroll target", (e) => (e.scroll.args.data.nodeName = "DIV class='notes-image-viewer-aside'")],
  ["wrong document", (e) => (e.layer.args.data.frame = "elsewhere")],
  ["conflicting layer trees", (e) => (e.extra = { ...e.layer, args: { data: { frame, layerTreeId: 3 } } })],
  ["no measured image displacement", (e) => delete e.position],
  ["another thread measured displacement", (e) => e.position.tid++],
  ["image moved before the feedback callback", (e) => (e.position.ts = e.callback.ts - 1)],
  ["image movement after feedback", (e) => (e.position.ts = e.feedback.ts + 1)],
  ["another commit", (e) => (e.commit.args.frameSeqId = 501)],
  [
    "matching activation",
    (e) => (e.extra = { ...e.impl, name: "ActivateLayerTree", args: { layerTreeId: 2, frameId: 175 } }),
  ],
  ["dropped frame", (e) => (e.extra = { ...e.impl, name: "DroppedFrame" })],
  ["main update", (e) => (e.main.args.frame_reporter.state = "STATE_PRESENTED_ALL")],
  ["incomplete main report", (e) => delete e.mainEnd],
  ["wrong process", (e) => (e.fork.pid = 42)],
  ["another tree", (e) => (e.fork.args.frame_reporter.layer_tree_host_id = 3)],
  ["another source", (e) => e.fork.args.frame_reporter.frame_source++],
  ["neighboring sequence", (e) => e.fork.args.frame_reporter.frame_sequence++],
  ["backfill", (e) => (e.fork.args.frame_reporter.frame_type = "BACKFILL")],
  ["partial", (e) => (e.fork.args.frame_reporter.state = "STATE_PRESENTED_PARTIAL")],
  ["dropped", (e) => (e.fork.args.frame_reporter.state = "STATE_DROPPED")],
  ["missing content", (e) => (e.fork.args.frame_reporter.has_missing_content = true)],
  ["checkerboard", (e) => (e.fork.args.frame_reporter.checkerboarded_needs_raster = true)],
  ["non-compositor scroll", (e) => (e.fork.args.frame_reporter.scroll_state = "SCROLL_NONE")],
  ["ambiguous fork", (e) => (e.extra = { ...e.fork, id2: { local: "0x3" } })],
  ["surface differs by one beyond Number precision", (e) => e.fork.args.frame_reporter.surface_frame_trace_id++],
  ["sentinel display ID", (e) => (e.fork.args.frame_reporter.display_trace_id = -1n)],
  ["no display ID", (e) => delete e.fork.args.frame_reporter.display_trace_id],
  ["out-of-range display ID", (e) => (e.fork.args.frame_reporter.display_trace_id = 9223372036854775808n)],
  ["bare DrawFrame", (e) => (e.fork = { ...e.impl, name: "DrawFrame" })],
  ["no swap", (e) => delete e.swap],
  ["wrong thread end", (e) => e.swapEnd.tid++],
  ["wrong category end", (e) => (e.submitEnd.cat = "other")],
  ["mismatched end times", (e) => e.swapEnd.ts--],
  ["crossed stages", (e) => ([e.swapEnd, e.submitEnd] = [e.submitEnd, e.swapEnd])],
  [
    "borrowed end from reused track",
    (e) => {
      e.forkEnd = stage("PipelineReporter", "b", e.swapEnd.ts);
      e.nextEnd = stage("PipelineReporter", "e", e.swapEnd.ts);
    },
  ],
  ["past settled", (e) => (e.settled.ts = e.forkEnd.ts)],
  [
    "before render end",
    (e) => {
      e.swap.ts = e.renderEnd.ts - 2;
      e.swapEnd.ts = e.submitEnd.ts = e.forkEnd.ts = e.renderEnd.ts - 1;
    },
  ],
]) {
  test("rejects " + reason, () => {
    const events = originalImageScroll();
    mutate(events);
    const action = measure(events);
    assert.equal(action.presentation.observed, 0);
    assert.equal(action.samples[0].presentation.inputToPresentationMs, null);
    assert.equal(action.presentation.p95Ms, null);
    assert.equal(action.presentation.budgetMet, null);
  });
}

test("non-wheel feedback cannot borrow a scroll presentation", () => {
  const events = originalImageScroll();
  events.dispatch.args.data.type = "pointerdown";
  const { presentation } = measure(events, { inputType: "mouse" }).samples[0];
  assert.equal(presentation.status, "frame-without-compositor-id");
});
