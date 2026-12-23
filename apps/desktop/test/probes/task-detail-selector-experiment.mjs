// Prepare a sibling copy of the recorded Playwright probe so its relative imports
// and trace categories stay identical. Running the experiment is a separate step.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

async function configureSpanSelectors(suppress) {
  const selectors = [
    ".shell-recent-note > div:last-child > span",
    ".shell-recent-note > div:last-child > span:last-child",
    ".notes-document-status .row:last-child > span",
  ];
  const found = new Set();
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

function summarize(directory) {
  const { traceEvents } = JSON.parse(readFileSync(join(directory, "trace.json"), "utf8"));
  const actions = JSON.parse(readFileSync(join(directory, "actions.json"), "utf8"));
  const marks = new Map(
    traceEvents.filter((event) => event.name.endsWith(":input")).map((event) => [event.name, event]),
  );
  const rootSchedules = traceEvents.filter(
    ({ name, args }) =>
      name === "ScheduleStyleInvalidationTracking" &&
      args.data?.nodeName === "DIV id='root'" &&
      args.data.changedPseudo === "last-child" &&
      args.data.stackTrace?.[0]?.functionName === "createLintTooltip",
  );
  const windows = actions.map(({ mark, feedbackMs }) => {
    const input = marks.get(mark + ":input");
    if (!input) throw new Error("Missing input mark: " + mark);
    return {
      action: mark.split(":")[1],
      pid: input.pid,
      tid: input.tid,
      start: input.ts,
      end: input.ts + feedbackMs * 1000,
    };
  });
  const batches = [];
  for (const root of rootSchedules) {
    const set = root.args.data.invalidationSet;
    const thread = traceEvents.filter((e) => e.pid === root.pid && e.tid === root.tid);
    const pending = thread.find(
      (e) =>
        e.ts >= root.ts &&
        e.name === "StyleInvalidatorInvalidationTracking" &&
        e.args.data.reason === "Element has pending invalidation list" &&
        e.args.data.nodeId === root.args.data.nodeId &&
        e.args.data.invalidationList?.some((entry) => entry.id === set),
    );
    if (!pending) continue;
    const layout = thread.find((e) => e.name === "UpdateLayoutTree" && e.ts <= pending.ts && pending.ts < e.ts + e.dur);
    if (!layout) throw new Error("Missing enclosing style update");
    const counts = {};
    const withinFeedback = {};
    for (const event of thread) {
      if (
        event.ts < pending.ts ||
        event.ts >= layout.ts + layout.dur ||
        event.name !== "StyleInvalidatorInvalidationTracking"
      )
        continue;
      const data = event.args.data;
      if (
        data.reason !== "Invalidation set matched tagName" ||
        !data.invalidationList?.some((entry) => entry.id === set)
      )
        continue;
      counts[data.selectorPart] = (counts[data.selectorPart] ?? 0) + 1;
      for (const window of windows) {
        if (window.pid === event.pid && window.tid === event.tid && event.ts >= window.start && event.ts < window.end)
          withinFeedback[window.action] = (withinFeedback[window.action] ?? 0) + 1;
      }
    }
    batches.push({ scheduleUs: root.ts, pendingUs: pending.ts, updateMs: layout.dur / 1000, counts, withinFeedback });
  }
  console.log(JSON.stringify({ rootSchedules: rootSchedules.length, batches }, null, 2));
}

if (process.argv[2] === "--summary") {
  summarize(resolve(process.argv[3]));
  process.exit(0);
}

const source = resolve(process.argv[2]);
const destination = resolve(process.argv[3]);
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
