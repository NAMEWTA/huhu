// Accept only the original, exact pinned test cohort; keep raw reports private.
import fs from "node:fs";
import path from "node:path";
import { stripVTControlCharacters } from "node:util";

const witnessTitle = "真实 IMAP 缓存先归并再分页，保持公开联系人和原来源且零 SMTP";
const witnessFile = "plugins/mail/test/conversations-engine.test.ts";
export const cohorts = [{ key: "conversations", file: witnessFile, titles: [
  "公开地址过滤不能把多义 From 变成唯一发件人 From: a@example.test, second!tag@example.test",
  "公开地址过滤不能把多义 From 变成唯一发件人 From: a@example.test, \"other box\"@example.test",
  "公开地址过滤不能把多义 From 变成唯一发件人 From: a@example.test\r\nFrom: second!tag@example.test",
  "公开地址过滤不能把多义 From 变成唯一发件人 From: a@example.test\r\nFrom:",
  "公开地址过滤不能把多义 From 变成唯一发件人 From: a@example.test, Empty:;",
  "公开地址过滤不能把多义 From 变成唯一发件人 From: Empty:;\r\nFrom: a@example.test",
  "真实 IMAP 缓存先归并再分页，保持公开联系人和原来源且零 SMTP"
] }];

function failureKind(messages, product) {
  const text = Array.isArray(messages) ? messages.filter((x) => typeof x === "string").map(stripVTControlCharacters) : [];
  if (!text.length) return { kind: "no-structured-failure", lines: [] };
  const absolute = path.join(product, witnessFile);
  const names = [absolute, "file://" + absolute, witnessFile];
  const max = fs.readFileSync(absolute, "utf8").split(/\r?\n/).length;
  const lines = new Set();
  for (const failure of text) {
    for (const row of failure.split(/\r?\n/)) {
      const frame = row.trim();
      if (!frame.startsWith("at ")) continue;
      const end = /:(\d+):\d+\)?$/.exec(frame);
      if (!end) continue;
      const target = frame.slice(3, end.index);
      const line = Number(end[1]);
      if (
        Number.isSafeInteger(line) &&
        line > 0 &&
        line <= max &&
        names.some((name) => target === name || target === "async " + name || target.endsWith(" (" + name))
      )
        lines.add(line);
    }
  }
  const first = text[0].split(/\r?\n/, 1)[0];
  const linked = text.length === 1 && /^AssertionError:/.test(first) && [...lines][0] === 709;
  return { kind: linked ? "undated-batch-uid-order-assertion" : "other-test-failure", lines: [...lines] };
}

// Vitest 3.2.7's native JSON reporter omits the unhandled-error vector.
// This independent reporter observes BOTH documented real run-end events.
// Imported by the supervisor as a helper module without executing any hook.
export default class UnhandledReceiptReporter {
  onInit(ctx) {
    if (this.ctx) throw new Error("duplicate IMAP reporter initialization");
    this.ctx = ctx;
  }

  onFinished(files, errors) {
    if (this.finished || !Array.isArray(files) || !Array.isArray(errors))
      throw new Error("missing or duplicate IMAP onFinished observations");
    const expected = path.join(process.cwd(), process.env.HUHU_QA_CASE_FILE);
    this.finished = {
      fileCount: files.length,
      errors: errors.length,
      fileVerified: files.length === 1 && files[0].filepath === expected,
    };
    this.writeIfComplete();
  }

  onTestRunEnd(modules, errors, state) {
    if (this.ended || !Array.isArray(modules) || !Array.isArray(errors) ||
        !["passed", "failed", "interrupted"].includes(state))
      throw new Error("missing or duplicate IMAP onTestRunEnd observations");
    this.ended = { moduleCount: modules.length, errors: errors.length, state };
    this.writeIfComplete();
  }

  writeIfComplete() {
    if (!this.finished || !this.ended) return;
    const env = process.env;
    const version = JSON.parse(fs.readFileSync(path.resolve("node_modules/vitest/package.json"), "utf8")).version;
    const finalErrors = this.ctx?.state?.getUnhandledErrors();
    const destination = env.HUHU_QA_VITEST_RECEIPT;
    if (version !== "3.2.7" || !Array.isArray(finalErrors) ||
        !cohorts.some((cohort) => cohort.file === env.HUHU_QA_CASE_FILE) ||
        !/^(?:old|b)-conversations$/.test(env.HUHU_QA_CASE_STAGE ?? "") ||
        !/^[a-f0-9]{40}$/.test(env.HUHU_QA_CASE_SHA ?? "") ||
        destination !== path.join(env.HUHU_QA_REPORT_DIR, env.HUHU_QA_CASE_STAGE + "-vitest-receipt.json"))
      throw new Error("unverified IMAP reporter version, scope or unhandled-error state");
    fs.writeFileSync(destination, JSON.stringify({
      protocol: 1, version, stage: env.HUHU_QA_CASE_STAGE, sha: env.HUHU_QA_CASE_SHA,
      file: env.HUHU_QA_CASE_FILE, finished: this.finished, ended: this.ended,
      stateErrors: finalErrors.length,
    }) + "\n", { flag: "wx", mode: 0o600 });
  }
}

function unhandledReceipt(filename, stage, sha, cohort, expectedRed) {
  try {
    const value = JSON.parse(fs.readFileSync(filename, "utf8"));
    const counts = [value.finished?.errors, value.ended?.errors, value.stateErrors];
    const validCounts = counts.every((count) => Number.isSafeInteger(count) && count >= 0);
    const valid = value.protocol === 1 && value.version === "3.2.7" &&
      value.stage === stage && value.sha === sha && value.file === cohort.file &&
      validCounts && value.finished?.fileCount === 1 && value.finished.fileVerified === true &&
      value.ended?.moduleCount === 1 &&
      value.ended.state === (expectedRed ? "failed" : "passed");
    return {
      verified: valid,
      zeroUnhandled: valid && counts.every((count) => count === 0),
      counts: validCounts ? { onFinished: counts[0], onTestRunEnd: counts[1], finalState: counts[2] } : null,
    };
  } catch {
    return { verified: false, zeroUnhandled: false, counts: null };
  }
}

export function summarizeImap(reportFile, logFile, receiptFile, product, stage, sha, cohort, expectedRed, exitCode) {
  const raw = JSON.parse(fs.readFileSync(reportFile, "utf8"));
  const counts = {
    passed: raw.numPassedTests,
    failed: raw.numFailedTests,
    skipped: raw.numPendingTests,
    todo: raw.numTodoTests ?? 0,
    total: raw.numTotalTests,
  };
  const tally = Object.values(counts).every((n) => Number.isSafeInteger(n) && n >= 0) &&
    counts.total === counts.passed + counts.failed + counts.skipped + counts.todo;
  const files = raw.testResults ?? [];
  const file = files[0];
  const fileMatches =
    Array.isArray(files) &&
    files.length === 1 &&
    typeof file?.name === "string" &&
    path.resolve(product, file.name) === path.join(product, cohort.file);
  const items = fileMatches && Array.isArray(file.assertionResults) ? file.assertionResults : [];
  const names = items.map((item) => item.title);
  const titleSet = new Set(cohort.titles);
  const exactNames =
    names.length === cohort.titles.length &&
    new Set(names).size === names.length &&
    names.every((name) => titleSet.has(name)) &&
    items.every((item) => Array.isArray(item.ancestorTitles) &&
      item.ancestorTitles.length <= 1 && item.ancestorTitles.every((title) => title === "") &&
      item.fullName === [...item.ancestorTitles, item.title].join(" "));
  // Emit only fixed source titles (never unexpected reporter text), case status,
  // timing, structured numeric totals, and categorized failure signals.
  const cases = items.filter((item) => titleSet.has(item.title)).map((item) => ({
    name: item.title,
    status: ["passed", "failed", "pending", "skipped", "todo"].includes(item.status) ? item.status : "unknown",
    durationMs: Number.isFinite(item.duration) && item.duration >= 0 ? item.duration : null,
    ...(item.status === "failed" && { failure: failureKind(item.failureMessages, product) }),
  }));
  const receipt = unhandledReceipt(receiptFile, stage, sha, cohort, expectedRed);
  const privateLog = stripVTControlCharacters(fs.readFileSync(logFile, "utf8"));
  const unhandled = !receipt.zeroUnhandled ||
    /Unhandled Errors|Unhandled Rejection|Uncaught Exception|Unhandled Reporter Error|Vitest caught \d+ unhandled error/i.test(privateLog);
  const complete = tally && fileMatches && exactNames && counts.total === cohort.titles.length &&
    cases.every((item) => item.durationMs !== null) &&
    !counts.skipped && !counts.todo && !unhandled;
  const observedRed =
    expectedRed && complete && exitCode === 1 && raw.success === false && counts.failed === 1 &&
    counts.passed === cohort.titles.length - 1 && raw.numFailedTestSuites === 1 &&
    cases.length === cohort.titles.length &&
    cases.filter(({ status }) => status === "failed").length === 1 &&
    cases.some(({ name, status, failure }) =>
      name === witnessTitle && status === "failed" && failure?.kind === "undated-batch-uid-order-assertion",
    );
  const passed =
    !expectedRed && complete && exitCode === 0 && raw.success === true && !counts.failed &&
    counts.passed === cohort.titles.length && raw.numPassedTestSuites === 1 &&
    cases.every((item) => item.status === "passed");
  return {
    counts: tally ? counts : null,
    expectedCount: cohort.titles.length,
    exactFiles: fileMatches,
    exactTitles: exactNames,
    unhandledReceipt: receipt,
    unhandled,
    file: cohort.file,
    cases,
    ...(typeof file?.message === "string" && file.message && { suiteFailure: failureKind([file.message], product) }),
    verdict: observedRed ? "specified-old-red-confirmed" : passed ? "passed" : "incomplete",
    reason:
      observedRed || passed ? null :
      !receipt.verified ? "independent unhandled-error receipt missing or unverified" :
      unhandled ? "unhandled-error count or log is not clean" :
      !complete ? "original report incomplete or different selection" :
      expectedRed ? "specified undated UID ordering assertion not established" :
      "original test suite did not pass",
  };
}

export function unavailableImap(_logFile, cohort) {
  return {
    counts: null, expectedCount: cohort.titles.length, file: cohort.file, cases: [],
    verdict: "incomplete", reason: "original structured report absent or unreadable",
  };
}
