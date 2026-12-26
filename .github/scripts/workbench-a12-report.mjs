// Accept only the original, exact pinned test cohort; keep raw reports private.
import fs from "node:fs";
import path from "node:path";
import { stripVTControlCharacters } from "node:util";

export const cohorts = [
  {
    "key": "health",
    "file": "apps/engine/test/watch-index-health.test.ts",
    "titles": [
      "真实 Engine 监听遇单文件读取失败时提示索引不完整，保留已知结果，重建后同源回读"
    ],
    "parents": {},
    "suiteCount": 1,
    "red": "health-incomplete-was-not-reported"
  },
  {
    "key": "retry",
    "file": "apps/engine/test/watch-index-read-retry.test.ts",
    "titles": [
      "原生文件事件后未读入的笔记自动恢复，连续读失败不替换已有成功索引也不重复文件事件"
    ],
    "parents": {},
    "suiteCount": 1,
    "red": "no-second-guarded-read"
  },
  {
    "key": "kernel-health",
    "file": "packages/kernel/test/index-health.test.ts",
    "titles": [
      "S4 只读同名根的索引健康状态单列告警，原实例回归重建才恢复",
      "S4 首次恢复摘要缺项时索引健康保持告警 poll",
      "S4 首次恢复摘要缺项时索引健康保持告警 manual",
      "S4 恢复交接摘要缺项只告警监听，保留已完成首建 retry",
      "S4 恢复交接摘要缺项只告警监听，保留已完成首建 root-loss",
      "S4 正文缺项时索引健康保持告警 once",
      "S4 正文缺项时索引健康保持告警 persistent",
      "S8 取消候选后按在用语料的持久进度报告 refresh",
      "S8 取消候选后按在用语料的持久进度报告 watch",
      "S8 取消候选后按在用语料的持久进度报告 pair",
      "S8 取消候选后按在用语料的持久进度报告 idle",
      "S8 取消候选后按在用语料的持久进度报告 echo",
      "S8 取消候选后按在用语料的持久进度报告 commit",
      "S8 取消候选后按在用语料的持久进度报告 purge",
      "S8 取消候选后按在用语料的持久进度报告 withdraw",
      "S8 取消候选后按在用语料的持久进度报告 readonly"
    ],
    "parents": {},
    "suiteCount": 1
  },
  {
    "key": "notes-service",
    "file": "plugins/notes/test/service.test.ts",
    "titles": [
      "系统回收站拒收时保留文件，确认后删除",
      "只索引 YAML 标签，字符串和数组均可用",
      "源码保存可编辑管理笔记正文和普通属性，不能覆盖治理键",
      "改名提交撞名后保留两份笔记及原有双链",
      "模板、嵌套文件夹、分配 id",
      "速记收集创建普通笔记，同名不会覆盖，编辑后重新索引仍能读回",
      "非法名称与大小写不敏感同名",
      "导入首次写入完整字节，写入失败后可重试且不留空模板",
      "并行导入同名模板分别写入且保留原有文件",
      "3 篇引用，其中一篇在代码块；改名后 2 处改写、代码块不变、Y 的反链为 2 篇",
      "目标已存在 → NAME_CONFLICT，文件不变",
      "A07/A08/E04：监听器交付前移动含新文件、二进制文件与空目录的混合子树",
      "A07：含受保护后代的目录整棵保留，避免部分搬迁",
      "A08：大小写改名的日志步骤失败时，恢复原名称、身份与草稿",
      "文件夹移动带后代，路径双链更新；禁止移入自身/后代；同名不合并",
      "裸标题存在多个同名文件 → 不改写并列出",
      "删除文件夹后外部写回可重新进入索引，字节与空目录完整",
      "空文件夹改名只改登记",
      "A07：选名后外部创建同名目标，保留两份原始字节",
      "复制：新 id、名称带副本、内容相同",
      "A07 复制文件夹：整棵子树（含非 Markdown 与空目录）按字节复制，原文件不变",
      "A07：复制和身份一步提交；非 Markdown 回收再恢复原字节",
      "OP-D10：真实列表到大小写改名保留中文、空格、Unicode 和磁盘元数据",
      "A07：越界写操作不改变库内外文件字节",
      "今天按 Vault 时区取纯日期",
      "ACC-KN-11 不存在则按模板创建，存在则直接打开；目录被删后重建",
      "同一天并发打开只创建一个日记文件",
      "星标与日记筛选",
      "名称含点号（v1.2 方案）仍补 .md，不会让笔记从列表消失",
      "仅大小写改名：内容不丢，双链改写，id 不变",
      "文件夹移动后不留空壳目录",
      "文件夹改名：.huhu/tasks/items/ 里 <task> 与评论中的 [[旧/]]、[[旧/a.md]] 同步更新；frontmatter 不动；笔记里的 [[旧/]] 也更新",
      "单个文件移动不会改写指向其所在文件夹的 [[目录/]]",
      "读写：规范化、去重、排序；越界路径被拒",
      "OP-D11：从现行偏好读取文件树规则，内部改名只更新对应路径",
      "内部改名 / 移动：规则与子树规则一起重定位；无关规则不动",
      "空文件夹改名也重定位",
      "隐藏规则不影响笔记列表 / 搜索语义（只是偏好数据）",
      "F02 普通保存拒绝非法 UTF-8，保留磁盘原字节",
      "F02 显式转换需要原字节版本，按所选编码解码后才允许保存",
      "HTML 源码可探测、读取和按版本保存（html）",
      "HTML 源码可探测、读取和按版本保存（htm）",
      "HTML 源码可探测、读取和按版本保存（HTML）",
      "HTML 保存按 UTF-8 字节上限拒绝超限正文并保留原文件",
      "编码探测和转换根据实际大小与真实目标拒绝读取",
      "编码转换在提交前遇到外部更新时保留外部文件和已预览字节",
      "可预览和确认 UTF-16LE（带 BOM：false）",
      "可预览和确认 UTF-16LE（带 BOM：true）",
      "移动前拒绝会失效的绝对目录链接，指向未移动目录的链接随目录保留",
      "移动前拒绝会改变指向的相对链接，内部链接随整目录保留"
    ],
    "parents": {
      "模板、嵌套文件夹、分配 id": [
        "新建与校验"
      ],
      "速记收集创建普通笔记，同名不会覆盖，编辑后重新索引仍能读回": [
        "新建与校验"
      ],
      "非法名称与大小写不敏感同名": [
        "新建与校验"
      ],
      "导入首次写入完整字节，写入失败后可重试且不留空模板": [
        "Vault 模板"
      ],
      "并行导入同名模板分别写入且保留原有文件": [
        "Vault 模板"
      ],
      "3 篇引用，其中一篇在代码块；改名后 2 处改写、代码块不变、Y 的反链为 2 篇": [
        "ACC-KN-06 重命名改写双链"
      ],
      "目标已存在 → NAME_CONFLICT，文件不变": [
        "ACC-KN-06 重命名改写双链"
      ],
      "A07/A08/E04：监听器交付前移动含新文件、二进制文件与空目录的混合子树": [
        "移动"
      ],
      "A07：含受保护后代的目录整棵保留，避免部分搬迁": [
        "移动"
      ],
      "A08：大小写改名的日志步骤失败时，恢复原名称、身份与草稿": [
        "移动"
      ],
      "文件夹移动带后代，路径双链更新；禁止移入自身/后代；同名不合并": [
        "移动"
      ],
      "裸标题存在多个同名文件 → 不改写并列出": [
        "移动"
      ],
      "删除文件夹后外部写回可重新进入索引，字节与空目录完整": [
        "移动"
      ],
      "空文件夹改名只改登记": [
        "移动"
      ],
      "A07：选名后外部创建同名目标，保留两份原始字节": [
        "复制、回收站"
      ],
      "复制：新 id、名称带副本、内容相同": [
        "复制、回收站"
      ],
      "A07 复制文件夹：整棵子树（含非 Markdown 与空目录）按字节复制，原文件不变": [
        "复制、回收站"
      ],
      "A07：复制和身份一步提交；非 Markdown 回收再恢复原字节": [
        "复制、回收站"
      ],
      "OP-D10：真实列表到大小写改名保留中文、空格、Unicode 和磁盘元数据": [
        "复制、回收站"
      ],
      "A07：越界写操作不改变库内外文件字节": [
        "复制、回收站"
      ],
      "今天按 Vault 时区取纯日期": [
        "日记与筛选"
      ],
      "ACC-KN-11 不存在则按模板创建，存在则直接打开；目录被删后重建": [
        "日记与筛选"
      ],
      "同一天并发打开只创建一个日记文件": [
        "日记与筛选"
      ],
      "星标与日记筛选": [
        "日记与筛选"
      ],
      "名称含点号（v1.2 方案）仍补 .md，不会让笔记从列表消失": [
        "审计回归"
      ],
      "仅大小写改名：内容不丢，双链改写，id 不变": [
        "审计回归"
      ],
      "文件夹移动后不留空壳目录": [
        "审计回归"
      ],
      "文件夹改名：.huhu/tasks/items/ 里 <task> 与评论中的 [[旧/]]、[[旧/a.md]] 同步更新；frontmatter 不动；笔记里的 [[旧/]] 也更新": [
        "任务文件与文件夹链接的改写（任务 spec §3.4）"
      ],
      "单个文件移动不会改写指向其所在文件夹的 [[目录/]]": [
        "任务文件与文件夹链接的改写（任务 spec §3.4）"
      ],
      "读写：规范化、去重、排序；越界路径被拒": [
        "hiddenPaths（OP-D11：仅文件树隐藏的偏好）"
      ],
      "OP-D11：从现行偏好读取文件树规则，内部改名只更新对应路径": [
        "hiddenPaths（OP-D11：仅文件树隐藏的偏好）"
      ],
      "内部改名 / 移动：规则与子树规则一起重定位；无关规则不动": [
        "hiddenPaths（OP-D11：仅文件树隐藏的偏好）"
      ],
      "空文件夹改名也重定位": [
        "hiddenPaths（OP-D11：仅文件树隐藏的偏好）"
      ],
      "隐藏规则不影响笔记列表 / 搜索语义（只是偏好数据）": [
        "hiddenPaths（OP-D11：仅文件树隐藏的偏好）"
      ]
    },
    "suiteCount": 10
  },
  {
    "key": "scope",
    "file": "packages/kernel/test/search-scope-values.test.ts",
    "titles": [
      "实时范围等价保留双向扩展字段、即时修改和用途"
    ],
    "parents": {},
    "suiteCount": 1
  },
  {
    "key": "source-key",
    "file": "packages/vault/test/search-source-key.test.ts",
    "titles": [
      "排序来源验证返回本次文件键，包括同内容替换与回调摘要",
      "仅路径索引和超大文本也使用当前文件键，超大文本缩小后不再匹配旧来源"
    ],
    "parents": {},
    "suiteCount": 1
  }
];

function failureKind(messages) {
  const text = Array.isArray(messages) ? messages.filter((x) => typeof x === "string").map(stripVTControlCharacters) : [];
  if (!text.length) return { kind: "no-structured-failure" };
  const joined = text.join("\n");
  const first = text[0].split(/\r?\n/, 1)[0].trim();
  const health = (line) => joined.includes("apps/engine/test/watch-index-health.test.ts:" + line + ":");
  if (text.length === 1 && first.startsWith("AssertionError:") && health(43) && health(68))
    return { kind: "health-incomplete-was-not-reported", lines: [43, 68] };
  if (text.length === 1 && first === "Error: 未观察到第二次受控读取" &&
      joined.includes("apps/engine/test/watch-index-read-retry.test.ts:79:"))
    return { kind: "no-second-guarded-read", line: 79 };
  return { kind: /Cannot find (?:module|package)|Failed to load url|ERR_MODULE_NOT_FOUND/i.test(joined)
    ? "dependency-or-module-resolution" : /timed out|timeout/i.test(first) ? "test-timeout" : "other-test-error" };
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
    items.every((item) => {
      if (!Array.isArray(item.ancestorTitles)) return false;
      const actual = item.ancestorTitles[0] === "" ? item.ancestorTitles.slice(1) : item.ancestorTitles;
      return JSON.stringify(actual) === JSON.stringify(cohort.parents[item.title] ?? []) &&
        item.fullName === [...item.ancestorTitles, item.title].join(" ");
    });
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
  const observedRed =
    expectedRed && complete && exitCode === 1 && raw.success === false && counts.failed === 1 &&
    counts.passed === 0 && raw.numFailedTestSuites === 1 &&
    cases.length === 1 && cases[0].status === "failed" &&
    cases[0].failure?.kind === cohort.red;
  const passed =
    !expectedRed && complete && exitCode === 0 && raw.success === true && !counts.failed &&
    counts.passed === cohort.titles.length && raw.numPassedTestSuites === cohort.suiteCount && raw.numFailedTestSuites === 0 &&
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
    verdict: observedRed ? "specified-old-red-confirmed" : passed ? "passed" : "incomplete",
    reason:
      observedRed || passed ? null :
      !receipt.verified ? "independent unhandled-error receipt missing or unverified" :
      unhandled ? "unhandled-error count or log is not clean" :
      !complete ? "original report incomplete or different selection" :
      expectedRed ? "specified source-located watcher assertion not established" :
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
