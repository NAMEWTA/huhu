// Node >=24. Point each argument at one metrics run or its parent directory.
// --recompute <directory> re-cuts a single batch. stdout is the report.
// Original metrics, traces and filmstrips are never changed.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import {
  percentile,
  summarizeUxMotionActions,
  uxMotionActionPairs,
  uxMotionBudget,
  uxMotionRepetitions,
} from "../tests/e2e/helpers/ux-motion-trace.ts";

const [before, after, supplement] = process.argv.slice(2);
if (!before || !after || (before === "--recompute" && supplement))
  throw new Error(
    "node scripts/ux-motion-compare.mjs --recompute <原件目录> 或 <对照目录> <候选目录> [同版对照补录目录]",
  );

function distribution(values) {
  return {
    totalMs: values.reduce((sum, ms) => sum + Math.round(ms * 1000), 0) / 1000,
    medianMs: percentile(values, 0.5),
    p95Ms: percentile(values, 0.95),
  };
}

function readRuns(directory) {
  const root = path.resolve(directory);
  const dirs = existsSync(path.join(root, "metrics.json"))
    ? [root]
    : readdirSync(root)
        .sort()
        .map((name) => path.join(root, name))
        .filter((dir) => existsSync(path.join(dir, "metrics.json")));
  if (!dirs.length) throw new Error(`没有原件 ${root}`);
  const groups = new Map();
  const missing = [];
  const sourceFailures = [];
  const commits = new Set();
  for (const dir of dirs) {
    const scenario = path.basename(dir).replace(/-\d+-\d+$/, "");
    const metrics = JSON.parse(readFileSync(path.join(dir, "metrics.json"), "utf8"));
    const { stages, platform, cpu, runtime, fixtures, repetitions, harnessCommit } = metrics;
    const commit = runtime.build?.commit;
    if (
      !commit ||
      metrics.failure ||
      repetitions !== uxMotionRepetitions ||
      !["tasks", "ledger"].every((key) => fixtures[key] === 1000) ||
      !isDeepStrictEqual(stages.map((stage) => stage.theme).sort(), ["dark", "light"])
    )
      throw new Error(`不完整的测量 ${dir}`);
    commits.add(commit);
    if (metrics.assertionFailures?.length) sourceFailures.push({ dir, assertionFailures: metrics.assertionFailures });
    for (const { theme, journeys } of stages) {
      const { width, height, dpr, input, theme: appearance, mode, effectiveMotion } = runtime[theme];
      for (const journey of journeys) {
        const trace = path.join(dir, `${theme}-${journey.name}.trace.json`);
        const hz = journey.summary.cadence.band;
        if (![60, 120].includes(hz)) throw new Error(`刷新率未知 ${trace}`);
        const steps = journey.samples.map(({ trial, step }) => ({
          trial,
          ...step,
          inputType: step.inputType ?? input,
        }));
        if (journey.name === "image-original-wheel" && steps.some((step) => step.inputType !== "wheel"))
          throw new Error(`原图取样缺少滚轮输入 ${trace}`);
        const actions = summarizeUxMotionActions(trace, steps, hz);
        for (const action of actions) {
          const { samples, label, exit, ...entry } = action;
          const inputType = samples[0].inputType;
          const conditions = {
            platform,
            cpu,
            electron: runtime.electron,
            chromium: runtime.chromium,
            web: runtime.web,
            width,
            height,
            dpr,
            appearance,
            mode,
            effectiveMotion,
            inputType,
            hz,
            fixtures,
          };
          for (const phase of action.exit ? ["entry", "exit"] : ["entry"]) {
            const key = [scenario, theme, journey.name, label, phase].join("/");
            if (groups.has(key)) throw new Error(`重复测量，请选择单一批次 ${key}`);
            const costs = samples
              .map((sample) => {
                const window = phase === "entry" ? sample : sample.exit;
                if (!window) return null;
                const { pid, tid, startUs, endUs, traceWork, frameWindow, longTasks, taskCount } = window;
                return {
                  trial: sample.trial,
                  mark: sample.mark,
                  pid,
                  tid,
                  startUs,
                  endUs,
                  traceWork,
                  frameWindow,
                  longTasks,
                  taskCount,
                  ...(phase === "entry"
                    ? {
                        settledUs: sample.settledUs,
                        feedbackMs: sample.feedbackMs,
                        presentation: sample.presentation,
                        reconstructed: sample.reconstructed,
                        eventTiming: sample.eventTiming,
                        palette: sample.palette,
                        chart: sample.chart,
                        ledger: sample.ledger,
                      }
                    : { departure: sample.departure }),
                };
              })
              .filter(Boolean);
            const bounded =
              samples.length === repetitions &&
              new Set(samples.map((row) => row.mark)).size === repetitions &&
              samples.every((row) => row.inputType === inputType) &&
              costs.length === repetitions &&
              costs.every((row) => row.taskCount > 0 && row.frameWindow.complete) &&
              costs
                .map((row) => row.trial)
                .sort((a, b) => a - b)
                .every((trial, index) => trial === index + 1);
            const complete =
              bounded &&
              (phase === "exit" ||
                (action.presentation.observed === repetitions && !action.motionProofFailures.length));
            const detail = {
              commit,
              harnessCommit,
              trace,
              conditions,
              complete,
              samples: costs,
              assertionFailures: metrics.assertionFailures,
              ...(phase === "entry" ? entry : { exit }),
            };
            // Retain diagnostic costs for interrupted originals without treating
            // them as a comparable baseline for a normally completed opening.
            groups.set(key, {
              ...detail,
              layout: bounded ? distribution(costs.map((row) => row.traceWork.layoutMs)) : null,
              recalculateStyle: bounded ? distribution(costs.map((row) => row.traceWork.styleMs)) : null,
            });
          }
        }
      }
      // An original with just a chart filmstrip cannot supply the missing input marks.
      const expected = {
        "electron-image-original": "image-original-wheel",
        "electron-ledger": "ledger-chart-period-change",
        "electron-shell": "command-palette",
        "electron-palette-reverse": "command-palette-reverse",
        "electron-palette-reduced": "command-palette-reduced",
      }[scenario];
      for (const label of uxMotionActionPairs.get(expected) ?? []) {
        const key = [scenario, theme, expected, label, "entry"].join("/");
        if (!groups.has(key)) missing.push(key);
      }
    }
  }
  if (commits.size !== 1 || !groups.size) throw new Error(`构建 SHA 不唯一或未取得测量 ${root}`);
  return { groups, missing, sourceFailures, commit: [...commits][0] };
}

function delta(reference, candidate) {
  return Object.fromEntries(Object.keys(reference).map((key) => [key, candidate[key] - reference[key]]));
}

if (before === "--recompute") {
  const { groups, commit, missing, sourceFailures } = readRuns(after);
  const incomplete = [...missing];
  const failures = [];
  for (const [key, group] of groups) {
    if (!group.complete) incomplete.push(key);
    const window = group.exit ?? group;
    if (
      group.presentation?.budgetMet === false ||
      group.eventTiming?.budgetMet === false ||
      group.businessFeedbackP95Ms > uxMotionBudget.feedbackP95Ms ||
      window.nonGcLongTasks ||
      window.slowFramesWithBoundary60HzPct >= uxMotionBudget.slowFramesPct
    )
      failures.push(key);
  }
  console.log(
    JSON.stringify(
      { commit, budget: uxMotionBudget, incomplete, failures, sourceFailures, groups: Object.fromEntries(groups) },
      null,
      2,
    ),
  );
  if (incomplete.length || failures.length || sourceFailures.length) process.exitCode = 1;
} else {
  compare();
}

function compare() {
  const reference = readRuns(before);
  const candidate = readRuns(after);
  if (supplement) {
    const extra = readRuns(supplement);
    if (extra.commit !== reference.commit) throw new Error("补录须使用对照制品的 SHA");
    for (const [key, group] of extra.groups) if (!reference.groups.get(key)?.complete) reference.groups.set(key, group);
  }
  const comparisons = [];
  for (const key of new Set([
    ...reference.groups.keys(),
    ...candidate.groups.keys(),
    ...reference.missing,
    ...candidate.missing,
  ])) {
    const baseline = reference.groups.get(key);
    const current = candidate.groups.get(key);
    const reason = !baseline?.complete
      ? "reference-missing-or-incomplete"
      : !current?.complete
        ? "candidate-missing-or-incomplete"
        : !isDeepStrictEqual(baseline.conditions, current.conditions)
          ? "conditions-mismatch"
          : null;
    const difference = reason
      ? null
      : {
          layout: delta(baseline.layout, current.layout),
          recalculateStyle: delta(baseline.recalculateStyle, current.recalculateStyle),
        };
    const increases = difference
      ? Object.entries(difference).flatMap(([metric, values]) =>
          Object.keys(values)
            .filter((k) => values[k] > 0)
            .map((k) => `${metric}.${k}`),
        )
      : null;
    comparisons.push({ key, reason, difference, increases, baseline, current });
  }
  const incomplete = comparisons.filter((row) => row.reason).map((row) => row.key);
  const review = comparisons.filter((row) => row.increases?.length).map((row) => row.key);
  const layoutStatus = incomplete.length ? "incomplete" : review.length ? "review-increases" : "no-increase";
  console.log(
    JSON.stringify(
      { baseline: reference.commit, candidate: candidate.commit, layoutStatus, incomplete, review, comparisons },
      null,
      2,
    ),
  );
  if (incomplete.length) process.exitCode = 1;
  else if (review.length) process.exitCode = 2;
}
