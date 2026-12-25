// Prepare a sibling copy of the recorded Playwright probe so its relative imports
// and trace categories stay identical. Running the experiment is a separate step.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

/** @param {boolean} suppress */
async function configureSpanSelectors(suppress) {
  const selectors = [
    ".shell-recent-note > div:last-child > span",
    ".shell-recent-note > div:last-child > span:last-child",
    ".notes-document-status .row:last-child > span",
  ];
  /** @type {Set<string>} */
  const found = new Set();
  /** @param {CSSRuleList} rules */
  function visit(rules) {
    for (const rule of rules) {
      if (rule instanceof CSSStyleRule && selectors.includes(rule.selectorText)) {
        const selector = rule.selectorText;
        if (document.querySelector(selector)) throw new Error("Selector has a live subject: " + selector);
        found.add(selector);
        // Rewrite only the terminal type selector. The other last-child rules,
        // editor DOM operations, and button invalidation set remain in place.
        rule.selectorText = suppress ? selector.replace("> span", "> .ux12-absent-span-subject") : selector;
      } else if ("cssRules" in rule) {
        if (!(rule.cssRules instanceof CSSRuleList)) throw new Error("Expected native CSSRuleList");
        visit(rule.cssRules);
      }
    }
  }
  if (document.querySelector(".ux12-absent-span-subject")) throw new Error("Diagnostic class already in use");
  for (const sheet of document.styleSheets) visit(sheet.cssRules);
  if (found.size !== selectors.length)
    throw new Error("Expected three span selectors, found: " + [...found].join(", "));
  await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
  return { selectors: [...found], rootLastChild: document.querySelector("#root")?.matches(":last-child") };
}

/** @param {unknown} value @returns {value is Record<string,unknown>} */
function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** @param {unknown} value @returns {number | undefined} */
function numeric(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

/** @typedef {{name:string,pid:number|undefined,tid:number|undefined,ts:number|undefined,dur:number|undefined,args:Record<string,unknown>|undefined,data:Record<string,unknown>|undefined}} TraceEvent */
/** @param {unknown} value @returns {TraceEvent} */
function traceEvent(value) {
  if (!isRecord(value) || typeof value.name !== "string") throw new Error("Invalid real trace event");
  const args = isRecord(value.args) ? value.args : undefined;
  return {
    name: value.name,
    pid: numeric(value.pid),
    tid: numeric(value.tid),
    ts: numeric(value.ts),
    dur: numeric(value.dur),
    args,
    data: args && isRecord(args.data) ? args.data : undefined,
  };
}

/** @param {TraceEvent} event */
function requiredData(event) {
  if (!event.data) throw new Error("Missing real style invalidation payload");
  return event.data;
}

/** @param {unknown} value @param {unknown} id */
function hasInvalidation(value, id) {
  if (value == null) return false;
  if (!Array.isArray(value)) throw new Error("Invalid real invalidation list");
  return value.some((entry) => isRecord(entry) && entry.id === id);
}

/** @param {string} directory */
function summarize(directory) {
  /** @type {unknown} */
  const trace = JSON.parse(readFileSync(join(directory, "trace.json"), "utf8"));
  /** @type {unknown} */
  const rawActions = JSON.parse(readFileSync(join(directory, "actions.json"), "utf8"));
  if (!isRecord(trace) || !Array.isArray(trace.traceEvents) || !Array.isArray(rawActions))
    throw new Error("Missing real trace/actions arrays");
  const traceEvents = trace.traceEvents.map(traceEvent);
  const actions = rawActions.map((value) => {
    if (
      !isRecord(value) ||
      typeof value.mark !== "string" ||
      typeof value.feedbackMs !== "number" ||
      !Number.isFinite(value.feedbackMs)
    )
      throw new Error("Invalid recorded input feedback action");
    return { mark: value.mark, feedbackMs: value.feedbackMs };
  });
  const marks = new Map(
    traceEvents.filter((event) => event.name.endsWith(":input")).map((event) => [event.name, event]),
  );
  const rootSchedules = traceEvents.filter((event) => {
    if (event.name !== "ScheduleStyleInvalidationTracking") return false;
    if (!event.args) throw new Error("Missing style scheduling arguments");
    const data = event.data;
    const top = data && Array.isArray(data.stackTrace) ? data.stackTrace[0] : undefined;
    return (
      data?.nodeName === "DIV id='root'" &&
      data.changedPseudo === "last-child" &&
      isRecord(top) &&
      top.functionName === "createLintTooltip"
    );
  });
  const windows = actions.map(({ mark, feedbackMs }) => {
    const input = marks.get(mark + ":input");
    if (!input || input.pid === undefined || input.tid === undefined || input.ts === undefined)
      throw new Error("Missing input mark: " + mark);
    const [, action] = mark.split(":");
    if (action === undefined) throw new Error("Missing action identity: " + mark);
    return {
      action,
      pid: input.pid,
      tid: input.tid,
      start: input.ts,
      end: input.ts + feedbackMs * 1000,
    };
  });
  const batches = [];
  for (const root of rootSchedules) {
    const { pid, tid, ts: rootTs } = root;
    if (pid === undefined || tid === undefined || rootTs === undefined)
      throw new Error("Missing real scheduling coordinates");
    const data = requiredData(root);
    const set = data.invalidationSet;
    if (typeof set !== "string" && typeof set !== "number") throw new Error("Missing actual invalidation set identity");
    const thread = traceEvents.filter((event) => event.pid === pid && event.tid === tid);
    const pending = thread.find((event) => {
      if (event.ts === undefined || event.ts < rootTs || event.name !== "StyleInvalidatorInvalidationTracking")
        return false;
      const current = requiredData(event);
      return (
        current.reason === "Element has pending invalidation list" &&
        current.nodeId === data.nodeId &&
        hasInvalidation(current.invalidationList, set)
      );
    });
    if (!pending) continue;
    const pendingTs = pending.ts;
    if (pendingTs === undefined) throw new Error("Missing pending style invalidation timestamp");
    const layout = thread.find(
      (event) =>
        event.name === "UpdateLayoutTree" &&
        event.ts !== undefined &&
        event.dur !== undefined &&
        event.ts <= pendingTs &&
        pendingTs < event.ts + event.dur,
    );
    if (!layout || layout.ts === undefined || layout.dur === undefined)
      throw new Error("Missing enclosing style update");
    /** @type {Record<string,number>} */
    const counts = {};
    /** @type {Record<string,number>} */
    const withinFeedback = {};
    for (const event of thread) {
      if (
        event.ts === undefined ||
        event.ts < pendingTs ||
        event.ts >= layout.ts + layout.dur ||
        event.name !== "StyleInvalidatorInvalidationTracking"
      )
        continue;
      const current = requiredData(event);
      if (current.reason !== "Invalidation set matched tagName" || !hasInvalidation(current.invalidationList, set))
        continue;
      const selectorPart = current.selectorPart;
      if (typeof selectorPart !== "string") throw new Error("Missing actual invalidated selector part");
      counts[selectorPart] = (counts[selectorPart] ?? 0) + 1;
      for (const window of windows) {
        if (window.pid === event.pid && window.tid === event.tid && event.ts >= window.start && event.ts < window.end)
          withinFeedback[window.action] = (withinFeedback[window.action] ?? 0) + 1;
      }
    }
    batches.push({ scheduleUs: rootTs, pendingUs: pendingTs, updateMs: layout.dur / 1000, counts, withinFeedback });
  }
  console.log(JSON.stringify({ rootSchedules: rootSchedules.length, batches }, null, 2));
}

if (process.argv[2] === "--summary") {
  const target = process.argv[3];
  if (target === undefined) throw new Error("Missing diagnostic summary directory");
  summarize(resolve(target));
  process.exit(0);
}

const [, , sourceArg, destinationArg] = process.argv;
if (sourceArg === undefined || destinationArg === undefined) throw new Error("Missing diagnostic source/destination");
const source = resolve(sourceArg);
const destination = resolve(destinationArg);
if (dirname(source) !== dirname(destination))
  throw new Error("Use sibling directories so the recorded probe imports still resolve");
const file = "task-profile.spec.ts";
const original = readFileSync(join(source, file), "utf8");
const insertion = '    await cdp.send("Profiler.start");';
if (original.split(insertion).length !== 2) throw new Error("Profiler start point is ambiguous or missing");
const setup = `    const arm = process.env["HUHU_SELECTOR_ARM"];
    if (arm !== "control" && arm !== "span") throw new Error("Set HUHU_SELECTOR_ARM to control or span");
    const setup = await page.evaluate(${configureSpanSelectors.toString()}, arm === "span");
    if (!setup.rootLastChild) throw new Error("Cold root is already followed by an element");
    writeFileSync(path.join(base, "selector-arm.json"), JSON.stringify({ arm, ...setup }));`;
mkdirSync(destination);
for (const name of ["motion-invalidation.ts", "playwright.config.ts"])
  copyFileSync(join(source, name), join(destination, name));
writeFileSync(
  join(destination, file),
  original.replace(insertion, () => setup + "\n" + insertion),
);
