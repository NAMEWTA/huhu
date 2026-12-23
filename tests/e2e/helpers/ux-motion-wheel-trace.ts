import type { UxMotionTraceEvent as Event } from "./ux-motion-trace.js";

export type FrameReporter = {
  frame_type?: string;
  frame_sequence: number | string;
  frame_source: number | string;
  layer_tree_host_id: number;
  scroll_state: string;
  state: string;
  has_missing_content: boolean;
  checkerboarded_needs_raster: boolean;
  checkerboarded_needs_record: boolean;
  surface_frame_trace_id?: string;
  display_trace_id?: string;
};
type Feedback = {
  input: Event;
  dispatch: Event;
  callbacks: Event[];
  begin: Event;
  render: Event;
  renderEnd: Event;
  frameEnd: Event;
  presented: Event;
  settled: Event;
};

// Chromium emits signed decimal trace IDs. Quote the original tokens before JSON.parse
// can round them together. Avoid a per-property reviver on multi-megabyte traces.
export function preserveWheelIds(source: string) {
  return source.replace(
    /("(surface_frame_trace_id|display_trace_id|frame_source|frame_sequence|source_id|sequence_number|frameSeqId)"\s*:\s*)(-?(?:0|[1-9]\d*))(?=\s*[,}])/g,
    (token, prefix, key, digits) =>
      key.endsWith("_trace_id") || digits.length >= 16 ? prefix + '"' + digits + '"' : token,
  );
}

function validTraceId(id: string | undefined) {
  if (typeof id !== "string" || !/^-?[1-9]\d{0,18}$/.test(id) || id === "-1") return false;
  const value = BigInt(id);
  return BigInt.asIntN(64, value) === value;
}

const positive = (id: number | string | undefined) =>
  typeof id === "number"
    ? Number.isSafeInteger(id) && id > 0
    : typeof id === "string" && /^[1-9]\d{0,19}$/.test(id) && BigInt(id) < 1n << 64n;
const only = <T>(items: T[]) => (items.length === 1 ? items[0] : undefined);
const pipeline = "cc,benchmark,disabled-by-default-devtools.timeline.frame";
const submitStage = "SubmitCompositorFrameToPresentationCompositorFrame";
const swapStage = "SwapEndToPresentationCompositorFrame";
type Point = Event & { index: number };
type Span = { start: Point; end?: Point; children: Span[] };

// Local async tracks are reused. A missing/mismatched end must never be supplied by
// the next report. Equal timestamps close inside out in the original trace order.
function pairReports(points: Point[]) {
  const tracks = new Map<string, Span[]>();
  const reports: Span[] = [];
  for (const point of points.sort((a, b) => a.ts - b.ts || a.index - b.index)) {
    const local = point.id2?.local;
    if (!local || !Number.isSafeInteger(point.ts)) continue;
    const key = [point.pid, point.tid, point.cat, local].join("/");
    const stack = tracks.get(key) ?? [];
    if (point.ph === "b") {
      const span: Span = { start: point, children: [] };
      if (point.name === "PipelineReporter") {
        reports.push(span);
        if (stack.length) {
          stack.length = 0;
          continue;
        }
        tracks.set(key, stack);
      } else if (!stack.length) continue;
      if (
        (point.name === submitStage && stack.length !== 1) ||
        (point.name === swapStage && stack.at(-1)?.start.name !== submitStage)
      ) {
        stack.length = 0;
        continue;
      }
      stack.at(-1)?.children.push(span);
      stack.push(span);
    } else {
      const span = stack.pop();
      if (span?.start.name === point.name) span.end = point;
      else stack.length = 0;
    }
  }
  return reports;
}

const frameEvents = new Set([
  "BeginFrame",
  "DroppedFrame",
  "BeginMainThreadFrame",
  "SetLayerTreeId",
  "ActivateLayerTree",
  "Commit",
  "ScrollLayer",
  "Animation",
  "AnimationFrame",
  "AnimationFrame::Presentation",
]);
const complete = (report: FrameReporter) =>
  report.scroll_state === "SCROLL_COMPOSITOR_THREAD" &&
  report.has_missing_content === false &&
  report.checkerboarded_needs_raster === false &&
  report.checkerboarded_needs_record === false;
const record = ({ start, end }: Span) => ({ start, end });

export function indexWheelTrace(events: Event[]) {
  const points: Point[] = [];
  const frames: Event[] = [];
  const indices = new Map<Event, number>();
  events.forEach((event, index) => {
    if (event.cat === pipeline && (event.ph === "b" || event.ph === "e")) points.push({ ...event, index });
    if (frameEvents.has(event.name)) {
      indices.set(event, index);
      frames.push(event);
    }
  });
  const reports = pairReports(points);
  return ({ input, dispatch, callbacks, begin, render, renderEnd, frameEnd, presented, settled }: Feedback) => {
    const zero = presented.args?.begin_frame_id;
    if (presented.ph !== "n" || zero?.source_id !== 0 || zero.sequence_number !== 0)
      return "frame-without-compositor-id";
    const beginFrame = begin.args?.animation_frame_timing_info?.begin_frame_id;
    const callback = only(callbacks);
    const frame = callback?.args?.data?.frame;
    const local = begin.id2?.local;
    if (
      !beginFrame ||
      !positive(beginFrame.source_id) ||
      !positive(beginFrame.sequence_number) ||
      !callback ||
      !frame ||
      !local ||
      !Number.isSafeInteger(presented.ts)
    )
      return "wheel-frame-missing-or-ambiguous";
    if ([render, renderEnd, frameEnd, presented].some((event) => event.cat !== begin.cat || event.id2?.local !== local))
      return "wheel-frame-track-mismatch";
    if (
      dispatch.ts < begin.ts ||
      dispatch.ts + (dispatch.dur ?? 0) > render.ts ||
      presented.ts < frameEnd.ts ||
      presented.ts >= settled.ts
    )
      return "wheel-frame-mismatch";

    const inFrame = frames.filter(
      (event) => event.pid === input.pid && event.tid === input.tid && event.ts >= begin.ts && event.ts <= renderEnd.ts,
    );
    if (inFrame.some((event) => event !== begin && event.name === "AnimationFrame" && event.ph === "b"))
      return "wheel-frame-missing-or-ambiguous";
    const layers = inFrame.filter(
      (event) => event.name === "SetLayerTreeId" && event.ph === "I" && event.ts >= render.ts,
    );
    const tree = layers[0]?.args?.data?.layerTreeId;
    if (
      !tree ||
      !positive(tree) ||
      layers.some(({ args }) => args?.data?.frame !== frame || args.data.layerTreeId !== tree)
    )
      return "wheel-layer-tree-mismatch";
    const scroll = only(inFrame.filter((event) => event.name === "ScrollLayer" && event.ph === "X"));
    const cover = only(
      inFrame.filter(
        (event) =>
          event.name === "Animation" && event.ph === "b" && event.args?.data?.displayName === "hu-collapsible-cover",
      ),
    );
    if (
      !scroll ||
      scroll.ts < input.ts ||
      scroll.ts + (scroll.dur ?? 0) > dispatch.ts ||
      scroll.args?.data?.frame !== frame ||
      scroll.args.data.nodeName !== "DIV class='hu-collapsible-header'" ||
      !positive(scroll.args.data.nodeId)
    )
      return "wheel-scroll-target-mismatch";
    if (
      !cover ||
      cover.ts < render.ts ||
      cover.ts > callback.ts ||
      cover.args?.data?.nodeName !== "DIV class='hu-collapsible-header-cover'" ||
      !positive(cover.args.data.nodeId) ||
      cover.args.data.state !== "running"
    )
      return "wheel-cover-animation-mismatch";

    const mainFrame = only(
      inFrame.filter((event) => event.name === "BeginMainThreadFrame" && event.ph === "I" && event.ts <= render.ts),
    );
    const frameId = mainFrame?.args?.data?.frameId;
    if (!mainFrame || mainFrame.args?.layerTreeId !== tree || !positive(frameId)) return "wheel-main-frame-mismatch";
    const sameTree = frames.filter((event) => event.pid === input.pid && event.args?.layerTreeId === tree);
    if (sameTree.some((event) => event.name === "ActivateLayerTree" && event.args?.frameId === frameId))
      return "wheel-layer-activated";
    const sequence = sameTree.filter((event) => event.args?.frameSeqId === beginFrame.sequence_number);
    const impl = only(sequence.filter((event) => event.name === "BeginFrame" && event.ph === "I"));
    const commit = only(
      sequence.filter((event) => event.name === "Commit" && event.ph === "X" && event.tid === input.tid),
    );
    if (
      !impl ||
      impl.tid === input.tid ||
      impl.ts < input.ts ||
      impl.ts > scroll.ts ||
      impl.ts > mainFrame.ts ||
      sequence.some((event) => event.name === "DroppedFrame")
    )
      return "wheel-begin-frame-invalid";
    if (!commit || !Number.isSafeInteger(commit.ts) || commit.ts < renderEnd.ts || commit.ts >= settled.ts)
      return "wheel-commit-mismatch";

    const matching = reports.filter(({ start }) => {
      const data = start.args?.frame_reporter;
      return (
        start.pid === input.pid &&
        data?.layer_tree_host_id === tree &&
        data.frame_source === beginFrame.source_id &&
        data.frame_sequence === beginFrame.sequence_number
      );
    });
    const main = only(matching.filter(({ start }) => start.args?.frame_reporter?.frame_type === undefined));
    const fork = only(matching.filter(({ start }) => start.args?.frame_reporter?.frame_type === "FORKED"));
    if (
      matching.length !== 2 ||
      !main?.end ||
      !fork?.end ||
      matching.some(({ start }) => start.ts !== impl.ts || start.tid !== impl.tid)
    )
      return "wheel-reports-missing-or-ambiguous";
    const parent = main.start.args!.frame_reporter!;
    const child = fork.start.args!.frame_reporter!;
    if (
      parent.state !== "STATE_NO_UPDATE_DESIRED" ||
      !complete(parent) ||
      parent.display_trace_id !== undefined ||
      main.end.ts < commit.ts ||
      main.children.some(({ start }) => start.name === submitStage || start.name === "Activation")
    )
      return "wheel-main-update-conflict";
    if (child.state !== "STATE_PRESENTED_ALL" || !complete(child)) return "wheel-fork-incomplete";
    if (
      !validTraceId(child.surface_frame_trace_id) ||
      parent.surface_frame_trace_id !== child.surface_frame_trace_id ||
      !validTraceId(child.display_trace_id) ||
      child.surface_frame_trace_id === child.display_trace_id
    )
      return "wheel-trace-id-invalid";

    // Submission can precede wheel dispatch. Only the nested presentation end
    // proves the compositor presented this scroll after the feedback render.
    const submit = only(fork.children.filter(({ start }) => start.name === submitStage));
    const swap = submit && only(submit.children.filter(({ start }) => start.name === swapStage));
    const presentationTsUs = fork.end.ts;
    if (
      !submit?.end ||
      !swap?.end ||
      submit.end.ts !== presentationTsUs ||
      swap.end.ts !== presentationTsUs ||
      submit.start.ts >= presentationTsUs ||
      swap.start.ts >= presentationTsUs
    )
      return "wheel-presentation-stage-invalid";
    if (presentationTsUs >= settled.ts) return "wheel-presentation-outside-window";
    return {
      evidence: "PipelineReporter::FORKED",
      beginFrame,
      presentationTsUs,
      wheel: {
        frameIndex: indices.get(begin),
        mainPresentation: { ...presented, index: indices.get(presented) },
        scrollIndex: indices.get(scroll),
        coverIndex: indices.get(cover),
        beginFrameIndex: indices.get(impl),
        mainFrameIndex: indices.get(mainFrame),
        commitIndex: indices.get(commit),
        main: record(main),
        fork: record(fork),
        submit: record(submit),
        swap: record(swap),
      },
    };
  };
}
