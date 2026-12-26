// Accept only the original, exact pinned test cohort; keep raw reports private.
import fs from "node:fs";
import path from "node:path";
import { stripVTControlCharacters } from "node:util";

const witnessTitles = new Set([
  "新建计划的未编辑离场许可在另一实际参与者等待期间收到新输入后失效（window）",
  "新建计划的未编辑离场许可在另一实际参与者等待期间收到新输入后失效（vault）"
]);
const witnessFile = "plugins/automations/test/motion-adoption.test.tsx";
export const cohorts = [{ key: "plan-exit", file: witnessFile, titles: [
  "计划表的名称、时间、结果与单元格留白都从右侧查看，关闭后保留列表",
  "窄屏打开计划后关闭抽屉，焦点回到原行，目录滚动位置不变",
  "最近触发复用计划抽屉，返回保留滚动和焦点，只读不可修改",
  "删除确认的初始焦点在取消上，且说明删除的是哪个计划",
  "核实和重试各自的原效果，已完成效果和只读详情没有写入口",
  "来源暂停提交确认时看到的原修订，只读来源没有写入口",
  "预览分别展示候选、真实跳过原因和超出展示范围的数量，预览不创建计划",
  "目录筛选用独立标签命名；专注注册在 kernel，入口返回 home 并保留原计划",
  "创建弹窗的动作、目标、排期与领域选择器由可见标签精确命名",
  "折起的动作选项收到校验错误后自动展开，聚焦并保留原输入",
  "固定条件可展开查看执行目标与锁定原因，不披露技术编号",
  "行操作菜单保留锚点，计划暂停的撤销绑定已获回执的新修订",
  "工作台保留有范围的触发记录，并在同一运行结果里切换执行与计划回执",
  "本页排序保留输入顺序和行标识，未排期和从未触发的计划排在末尾",
  "批量取消不发请求，确认时跳过修订已变化的计划并分别显示结果",
  "原计划或发生不符时不开放结果与重试入口",
  "整理回执分开表示等待、空材料、失败和提交，只报告本次已提交时间",
  "历史详情使用原发生的时间和结果（completed）",
  "历史详情使用原发生的时间和结果（skipped）",
  "历史详情使用原发生的时间和结果（failed）",
  "新建计划的未编辑离场许可在另一实际参与者等待期间收到新输入后失效（window）",
  "新建计划的未编辑离场许可在另一实际参与者等待期间收到新输入后失效（vault）",
  "采用当前修订后，仅写回本地修改，其他触发方式的必填项不阻止保存（固定触发方式）",
  "采用当前修订后，仅写回本地修改，其他触发方式的必填项不阻止保存（可编辑触发方式）"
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
  const linked =
    text.length === 1 && /^AssertionError:\s*expected true to be false(?:\s|$)/.test(first) && [...lines][0] === 731;
  return { kind: linked ? "stale-clean-approval-assertion" : "other-test-failure", lines: [...lines] };
}

// Vitest 3.2.7's native JSON reporter omits the unhandled-error vector.
// This independent reporter observes BOTH documented real run-end events.
// Imported by the supervisor as a helper module without executing any hook.
export default class UnhandledReceiptReporter {
  onInit(ctx) {
    if (this.ctx) throw new Error("duplicate plan-exit reporter initialization");
    this.ctx = ctx;
  }

  onFinished(files, errors) {
    if (this.finished || !Array.isArray(files) || !Array.isArray(errors))
      throw new Error("missing or duplicate plan-exit onFinished observations");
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
      throw new Error("missing or duplicate plan-exit onTestRunEnd observations");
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
        !/^(?:old|b)-plan-exit$/.test(env.HUHU_QA_CASE_STAGE ?? "") ||
        env.HUHU_QA_CASE_SHA !== ({
          "old-plan-exit": "0d7b733c3dfa1a6b0a00dc76dab4e7265b17ecf8",
          "b-plan-exit": "fde01b815233bf517be79a45d6699637b2574464",
        })[env.HUHU_QA_CASE_STAGE] ||
        destination !== path.join(env.HUHU_QA_REPORT_DIR, env.HUHU_QA_CASE_STAGE + "-vitest-receipt.json"))
      throw new Error("unverified plan-exit reporter version, scope or unhandled-error state");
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

export function summarizePlanExit(reportFile, logFile, receiptFile, product, stage, sha, cohort, expectedRed, exitCode) {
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
  const failedCases = cases.filter(({ status }) => status === "failed");
  const observedRed =
    expectedRed && complete && exitCode === 1 && raw.success === false &&
    counts.failed === witnessTitles.size && counts.passed === cohort.titles.length - witnessTitles.size &&
    raw.numFailedTestSuites === 1 && cases.length === cohort.titles.length &&
    failedCases.length === witnessTitles.size &&
    failedCases.every(({ name, failure }) =>
      witnessTitles.has(name) && failure?.kind === "stale-clean-approval-assertion",
    ) && cases.every((item) => witnessTitles.has(item.name) ? item.status === "failed" : item.status === "passed");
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
      expectedRed ? "both specified stale clean approval assertion failures not established" :
      "original test suite did not pass",
  };
}

export function unavailablePlanExit(_logFile, cohort) {
  return {
    counts: null, expectedCount: cohort.titles.length, file: cohort.file, cases: [],
    verdict: "incomplete", reason: "original structured report absent or unreadable",
  };
}
