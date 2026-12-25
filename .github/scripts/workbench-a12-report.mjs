// Accept only the original, exact pinned test cohort; keep raw reports private.
import fs from "node:fs";
import path from "node:path";
import { stripVTControlCharacters } from "node:util";

const witnessTitle = "已预热的排序语句按调用归属计数，实际授权复核与冷分区复制独立计量";
const witnessFile = "packages/kernel/test/search-restricted-stages.test.ts";
const restricted = [
  "检索身份逐次通过原生实际路径查询并保留普通文件核验",
  ...["current", "externalRestricted", "permits", "allowUnregistered"].map(
    (name) => `静态修订不变，${name} 在评分后撤权时整页失效`,
  ),
  "非命中行在评分后被同内容原子替换，授权不变也拒绝交付旧页",
  "显式开放、守卫分支、两主体各自的可见语料与合法空集",
  "对照会拒绝相同集合错序、错分、错字段、少行及错误状态",
  "同大小替换、硬链接、真实路径跨域和恢复均重验，撤权发生在扫描期间",
  "同一次外部检索的 499、500、501 条审计，保留最近窗口、失败码和重开顺序",
  ...[
    [0, "benchfixture00000000", 50, "current"],
    [21, "benchfixture00000000", 50, "replace"],
    [21, "common", 50, "static"],
    [0, "common", 100, "title"],
    [21, "common", 100, "kind"],
    [0, "benchfixture00000000", 50, "masked"],
    [0, "benchfixture00000000", 50, "callback"],
  ].map((fields) => "入库源不匹配时在评分前拒绝 " + fields.join(" ")),
  "入库源静态热查询不复读正文，弱身份仅核本路径，授权回调摘要不跨文档",
  "入库源不可见项变化不影响当前主体，移走和同域链接不能授权旧行",
  ...["cli", "http"].map((entry) => `S3 ${entry} 只关搜索工具，在途读取失效且审计拒绝，重新开放后恢复`),
  "相同可见语料按当前主体和政策描述隔离评分分区，仍逐次核验权限",
];
const rates = [0, 1, 10, 50, 100];
export const cohorts = [
  { key: "stages", file: witnessFile, titles: [witnessTitle] },
  { key: "dispatcher", file: "packages/kernel/test/search-restricted.test.ts", titles: restricted },
  {
    key: "path-syntax",
    file: "packages/kernel/test/search-path-syntax.test.ts",
    titles: [
      "路径描述只共享完全相同原字符串的纯规范化结果，保留大小写与 Unicode 语义",
      "路径描述缓存的条数及文本预算耗尽时仍走原语法核验",
      "一次真实检索的纯语法可跨 guard 复用，而普通文件和当前策略必须逐次核验",
    ],
  },
  {
    key: "fts",
    file: "packages/vault/test/search-restricted.test.ts",
    titles: [
      ...rates.map((pct) => `可见 ${pct}%，按可见语料计算词频、前缀交集和同分截断`),
      "全库前五均隐藏，更新隐藏词频不改可见分数，改名、删除、重插和撤权重排",
      ...rates.map((pct) => `异长文档可见 ${pct}% 与纯净 FTS5 逐项相等，缩权后旧分区清空`),
      "只复用实际FTS连接的两种排序语句，所有查询重新检查整个集合且缩权重建语句",
    ],
  },
  {
    key: "live-source-key",
    file: "packages/vault/test/search-source-key.test.ts",
    titles: [
      "排序来源验证返回本次文件键，包括同内容替换与回调摘要",
      "仅路径索引和超大文本也使用当前文件键，超大文本缩小后不再匹配旧来源",
    ],
  },
  ...[
  {
    "key": "scope",
    "file": "packages/kernel/test/search-scope-values.test.ts",
    "titles": [
      "实时范围等价保留双向扩展字段、即时修改和用途"
    ]
  },
  {
    "key": "syntax-parent",
    "file": "packages/kernel/test/search-path-syntax-parent.test.ts",
    "titles": [
      "可复用的仅是已验证的原始父路径；大小写、Unicode、Windows 保留名和异常须逐项与标准函数一致",
      "循环复用父路径时，整个一万条基准路径的描述、次序及新请求隔离与独立计算一致"
    ]
  },
  {
    "key": "policy-parity",
    "file": "packages/kernel/test/search-path-policy-parity.test.ts",
    "titles": [
      "仅复用纯路径描述：当前读者、原位策略变化、精确子项和树操作与无语法提示相同"
    ]
  },
  {
    "key": "stage-cost",
    "file": "packages/kernel/test/search-restricted-perf.test.ts",
    "titles": [
      "P02/P07 隔离万篇检索，分派与诊断独立运行"
    ]
  }
],
];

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
        !/^(?:old|a|b)-[a-z-]+$/.test(env.HUHU_QA_CASE_STAGE ?? "") ||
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

export function summarizeA12(reportFile, logFile, receiptFile, product, stage, sha, cohort, expectedRed, exitCode) {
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
    ...(item.status === "failed" && { failure: failureKind(item.failureMessages) }),
  }));
  const receipt = unhandledReceipt(receiptFile, stage, sha, cohort, expectedRed);
  const privateLog = stripVTControlCharacters(fs.readFileSync(logFile, "utf8"));
  const unhandled = !receipt.zeroUnhandled ||
    /Unhandled Errors|Unhandled Rejection|Uncaught Exception|Unhandled Reporter Error|Vitest caught \d+ unhandled error/i.test(privateLog);
  const complete = tally && fileMatches && exactNames && counts.total === cohort.titles.length &&
    cases.every((item) => item.durationMs !== null) &&
    !counts.skipped && !counts.todo && !unhandled;
  if (expectedRed) throw new Error("equivalence qualification never accepts a red as passing");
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
    ...(typeof file?.message === "string" && file.message && { suiteFailure: failureKind([file.message]) }),
    verdict: passed ? "passed" : "incomplete",
    reason:
      passed ? null :
      !receipt.verified ? "independent unhandled-error receipt missing or unverified" :
      unhandled ? "unhandled-error count or log is not clean" :
      !complete ? "original report incomplete or different selection" :
      "original test suite did not pass",
  };
}

export function unavailableA12(logFile, cohort) {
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
