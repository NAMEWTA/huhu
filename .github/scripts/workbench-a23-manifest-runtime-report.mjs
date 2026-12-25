// Accept only the original, exact pinned test cohort; keep raw reports private.
import fs from "node:fs";
import path from "node:path";
import { stripVTControlCharacters } from "node:util";

const frozen = JSON.parse(fs.readFileSync(new URL("./workbench-a23-cause-scope.json", import.meta.url),"utf8"));
export const cohorts = frozen.cohorts;

function failureKind(messages) {
  const text = Array.isArray(messages) ? messages.filter((x) => typeof x === "string").map(stripVTControlCharacters) : [];
  const first = (text[0] ?? "").split(/\r?\n/, 1)[0];
  return { kind: /Cannot find (?:module|package)|Failed to load url|ERR_MODULE_NOT_FOUND/i.test(text.join("\n"))
    ? "dependency-or-module-resolution" : /timed out|timeout/i.test(first) ? "test-timeout" :
      /^(TypeError|ReferenceError|SyntaxError|AssertionError):/.exec(first)?.[1] ?? "other-test-error" };
}

// Vitest 3.2.7's native JSON reporter omits the unhandled-error vector.
// This independent reporter observes BOTH documented real run-end events.
// Imported by the supervisor as a helper module without executing any hook.
export default class UnhandledReceiptReporter {
  onInit(ctx) {
    if (this.ctx) throw new Error("duplicate A12 reporter initialization");
    this.ctx = ctx;
  }

  onFinished(files, errors) {
    if (this.finished || !Array.isArray(files) || !Array.isArray(errors))
      throw new Error("missing or duplicate A12 onFinished observations");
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
      throw new Error("missing or duplicate A12 onTestRunEnd observations");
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
        !cohorts.some((cohort) => cohort.stage === env.HUHU_QA_CASE_STAGE && cohort.file === env.HUHU_QA_CASE_FILE) ||
        !/^[a-f0-9]{40}$/.test(env.HUHU_QA_CASE_SHA ?? "") ||
        destination !== path.join(env.HUHU_QA_REPORT_DIR, env.HUHU_QA_CASE_STAGE + "-vitest-receipt.json"))
      throw new Error("unverified A12 reporter version, scope or unhandled-error state");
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

export function summarizeManifest(reportFile, logFile, receiptFile, product, stage, sha, cohort, expectedRed, exitCode) {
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
  const selectedTitles=cohort.selectedTitles??cohort.titles;
  const selectedSet=new Set(selectedTitles);
  const selectedKnown=selectedTitles.length===selectedSet.size&&selectedTitles.length>0&&selectedTitles.every(name=>titleSet.has(name));
  const outside=cohort.titles.length-selectedSet.size;
  const exactNames =
    names.length === cohort.titles.length &&
    new Set(names).size === names.length &&
    names.every((name) => titleSet.has(name)) &&
    items.every((item) => Array.isArray(item.ancestorTitles) &&
      JSON.stringify(item.ancestorTitles.filter((title,index) => !(index===0 && title==="")))===JSON.stringify(cohort.ancestors) &&
      item.fullName === [...item.ancestorTitles, item.title].join(" "));
  // Emit only fixed source titles (never unexpected reporter text), case status,
  // timing, structured numeric totals, and categorized failure signals.
  const cases = items.filter((item) => titleSet.has(item.title)).map((item) => ({
    name: item.title,
    status: ["passed", "failed", "pending", "skipped", "todo"].includes(item.status) ? item.status : "unknown",
    durationMs: Number.isFinite(item.duration) && item.duration >= 0 ? item.duration : null,
    ...(item.status === "failed" && { failure: failureKind(item.failureMessages) }),
  }));
  // Vitest 3.2.7 getSuites includes the file task and each nested describe.
  // This frozen cohort registers one chain (or root only), not one suite per file.
  const expectedSuiteCount=1+cohort.ancestors.length;
  const suites={total:raw.numTotalTestSuites,passed:raw.numPassedTestSuites,
    failed:raw.numFailedTestSuites,pending:raw.numPendingTestSuites};
  const suiteTally=Object.values(suites).every(n=>Number.isSafeInteger(n)&&n>=0)&&
    suites.total===suites.passed+suites.failed+suites.pending;
  const exactSuiteInventory=suiteTally&&suites.total===expectedSuiteCount&&
    suites.passed===expectedSuiteCount&&suites.failed===0&&suites.pending===0;
  const actualJsonSuccess=typeof raw.success==="boolean"?raw.success:null;
  const fileStatus=["passed","failed"].includes(file?.status)?file.status:null;
  const fileMessagePresent=typeof file?.message==="string"&&file.message.length>0;
  const cleanFile=fileStatus==="passed"&&file?.message==="";
  const receipt = unhandledReceipt(receiptFile, stage, sha, cohort, expectedRed);
  const privateLog = stripVTControlCharacters(fs.readFileSync(logFile, "utf8"));
  const unhandled = !receipt.zeroUnhandled ||
    /Unhandled Errors|Unhandled Rejection|Uncaught Exception|Unhandled Reporter Error|Vitest caught \d+ unhandled error/i.test(privateLog);
  const complete = tally && fileMatches && exactNames && counts.total === cohort.titles.length &&
    selectedKnown && cases.every((item) => selectedSet.has(item.name)?item.durationMs!==null:["skipped","pending"].includes(item.status)) &&
    counts.skipped===outside && !counts.todo && !unhandled;
  // Old-red witness is valid only at the exact three source assertions, with
  // exact registration, the fourth case passing, zero unhandled and exit 1.
  const expected = cohort.oldRedLines ?? {};
  const stackLine = (item) => {
    const messages = Array.isArray(item.failureMessages) ? item.failureMessages.filter(x=>typeof x==="string") : [];
    const text = stripVTControlCharacters(messages.join("\n"));
    const token = cohort.file.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const match = new RegExp(token + ":(\\d+):\\d+").exec(text);
    return text.includes("AssertionError") && match ? Number(match[1]) : null;
  };
  const red = expectedRed && complete && raw.success === false && exitCode === 1 &&
    counts.failed === 3 && counts.passed === 1 && raw.numFailedTestSuites === 1 &&
    Object.keys(expected).length === 3 &&
    items.every(item=>Object.hasOwn(expected,item.title) ?
       item.status==="failed" && stackLine(item)===expected[item.title] : item.status==="passed");
  if(expectedRed)return {counts:tally?counts:null,expectedCount:cohort.titles.length,exactFiles:fileMatches,exactTitles:exactNames,
    unhandledReceipt:receipt,unhandled,file:cohort.file,cases:cases.map(item=>({...item,
      ...(item.status==="failed"&&{firstSourceAssertionLine:stackLine(items.find(rawItem=>rawItem.title===item.name))})})),
    verdict:red?"passed":"incomplete",reason:red?null:"exact expected three old source assertion failures and fourth pass not proved",expectedOldRed:true};
  const passed =
    !expectedRed && complete && exitCode === 0 && raw.success === true && !counts.failed &&
    counts.passed === selectedSet.size && exactSuiteInventory && cleanFile &&
    cases.every((item) => selectedSet.has(item.name)?item.status==="passed":["skipped","pending"].includes(item.status));
  return {
    counts: tally ? counts : null,
    expectedCount: cohort.titles.length,
    exactFiles: fileMatches,
    exactTitles: exactNames,
    selection:{expectedSelected:selectedSet.size,expectedOutside:outside,selectedPassed:cases.filter(item=>selectedSet.has(item.name)&&item.status==="passed").length,
      outsideObserved:cases.filter(item=>!selectedSet.has(item.name)&&["skipped","pending"].includes(item.status)).length,
      outsideMeaning:"not selected; not a passed test or host qualification"},
    expectedSuiteCount, suiteCounts:suiteTally?suites:null, exactSuiteInventory,
    actualJsonSuccess, fileStatus, fileMessagePresent, actualExitCode:exitCode,
    unhandledReceipt: receipt,
    unhandled,
    file: cohort.file,
    cases,
    ...(typeof file?.message === "string" && file.message && { suiteFailure: failureKind([file.message]) }),
    verdict: passed ? "passed" : "incomplete",
    reason:
      passed ? null :
      !receipt.verified ? "independent unhandled-error receipt missing or unverified" :
      unhandled ? "unhandled-error count or log is not clean" :
      !complete ? "original report incomplete or different selection" :
      !exactSuiteInventory ? "exact JSON suite hierarchy or state not verified" :
      !cleanFile ? "exact JSON file result or file error state not green" :
      "original test suite did not pass",
  };
}

export function unavailableManifest(logFile, cohort) {
  let failure = { kind: "no-structured-report" };
  try {
    const raw = fs.readFileSync(logFile, "utf8");
    failure = failureKind([raw]);
  } catch { /* An absent log does not establish a case or its failure class. */ }
  return {
    counts: null, expectedCount: cohort.titles.length, file: cohort.file, cases: [],
    verdict: "incomplete", reason: "original structured report absent or unreadable", failure,
  };
}
