// Accept only the original, exact pinned test cohort; keep raw reports private.
import fs from "node:fs";
import path from "node:path";
import { stripVTControlCharacters } from "node:util";

export const cohorts = [
  {
    "key": "ui",
    "file": "plugins/versioning/test/workbench-motion.test.tsx",
    "titles": [
      "文件历史把含井号的确切路径交给 Notes 并在返回时保留所选修订",
      "桌面取消恢复后把焦点还给所选历史修订",
      "从无历史保存命名版本，首版没有前版，比较保留代码区位置，确认不覆盖外部修改",
      "Git 提交列出筛选外的暂存文件，取消保留草稿，分支变化需重新核对",
      "Git 图谱切提交中止旧路径的请求，迟到的旧内容不能替换选中提交",
      "只读资料库仍能浏览 Git 和同步图谱，不开放快照、索引、同步或冲突写入",
      "Git 全部暂存作用于搜索前的工作区，取消暂存覆盖重命名两侧",
      "一次保存远端及认证，认证失败后只重试原远端的认证",
      "版本历史与 Git、同步切换即时落位，历史草稿和冲突手工编辑保持同一节点",
      "同步对比按方向显示领先数和待同步文件，为受保护文件展示状态",
      "远端离线且未配置认证时显示服务状态，打开设置不会启动同步",
      "未配置同步时聚焦设置入口，配置后只有当前操作显示加载",
      "离开版本管理后恢复同步子页、原预览与非首个文件，另一 Vault 不使用该预览",
      "重开仍在预览中的同步页时共用原请求，旧配置的响应无法替换新配置的预览",
      "冲突选择删除文件时应用前先确认，取消保留选择且不提交",
      "Git 清除认证因查询刷新失效，只有重新确认才可提交最新修订",
      "Git 清除认证因远端切换失效，只有重新确认才可提交最新修订",
      "Git 清除认证因写入冲突失效，只有重新确认才可提交最新修订",
      "会话 A 的晚到 VERSION_CONFLICT 不影响会话 B 的删除确认",
      "会话 A 的晚到 INTERNAL 不影响会话 B 的删除确认",
      "会话 A 的 resolve 写入成功后，迟到的刷新回执保留 B 的文件与决策",
      "会话 A 的 cancel 写入成功后，迟到的刷新回执保留 B 的文件与决策",
      "文件历史同一真实正文只计算一次排序行，忽略空白与头部计数共用，读取失败不恢复旧缓存",
      "超原有双版本字数门槛时不计算也不提供恢复批准，即使切忽略空白",
      "正文差异计算超出精确预算后，空白视图的成功不得授予恢复权限",
      "只读资料库 仍可阅读和忽略空白，但不会提供恢复审批入口",
      "未确认权限 仍可阅读和忽略空白，但不会提供恢复审批入口",
      "权限读取失败 仍可阅读和忽略空白，但不会提供恢复审批入口"
    ],
    "seconds": 300
  },
  {
    "key": "graph",
    "file": "packages/ui/test/commit-graph.test.ts",
    "titles": [
      "真实 Git 提交图谱 空仓库的当前分支有名称而没有提交",
      "真实 Git 提交图谱 浅检出保留真实父 ID，并报告不可用的比较基线",
      "真实 Git 提交图谱 完整引用、父边、首父比较、改名、二进制和来源只读",
      "工作树补丁保留 Git 的增删行、不同 hunk 的原始行号和仅文件末尾换行的变化"
    ],
    "seconds": 1200
  },
  {
    "key": "history",
    "file": "plugins/versioning/test/history.test.ts",
    "titles": [
      "文件历史 受管历史同一时间按标识选择最新版本，且仍核验其余历史对象",
      "文件历史 记录版本；内容未变不产生新版本；时间线最新在前；读取历史内容",
      "文件历史 命名版本：内容未变也保留；标题与来源出现在时间线",
      "文件历史 ACC-VS-01 修改 3 次后改名：新路径的历史包含改名前的全部版本",
      "文件历史 改名后的时间线和遗忘清理不会追溯到正文相同的另一篇笔记",
      "文件历史 ACC-VS-02 恢复：先留下「恢复前」版本，内容等于所选旧版本；当前版本过期被拒",
      "文件历史 只记录文本文件；≥10 MiB 与 .huhu/ 下的不记录；不创建也不影响用户自己的 .git",
      "文件历史 没有历史的文件时间线为空；越界路径被拒",
      "恢复保护（ACC-VS-04） 恢复拒绝越界路径并核对任务的数据版本",
      "恢复保护（ACC-VS-04） restore 钩子：先 transform 再写入，写入后触发 afterWrite",
      "恢复保护（ACC-VS-04） 中文文件名：时间线路径不被转义，历史内容可读",
      "审计回归 history.read 拒绝以 -- 开头的 id（git 选项注入）",
      "审计回归 ACC-VS-03：任务恢复旧输入，但 status / completedAt / origin / <comments> 保持当前值",
      "审计回归 恢复到旧版（schema 1）任务文件被拒绝",
      "审计回归 恢复任务历史保留当前依赖，新恢复的文件不写入历史边"
    ],
    "seconds": 1200
  },
  {
    "key": "authorization",
    "file": "plugins/versioning/test/domain-exposure.engine.test.ts",
    "titles": [
      "cli Versioning and Safe audit catalog and 23 actions are default off, individually authorized, revoked and reconciled after restart",
      "mcp Versioning and Safe audit catalog and 23 actions are default off, individually authorized, revoked and reconciled after restart",
      "cli Versioning object guards rejects a different repository, protected paths, stale object versions and wrong network target",
      "mcp Versioning object guards rejects a different repository, protected paths, stale object versions and wrong network target",
      "a disabled Versioning plugin preserves the catalog and the selected policy"
    ],
    "seconds": 1200
  },
  {
    "key": "sync",
    "file": "plugins/versioning/test/sync.test.ts",
    "titles": [
      "两份有效离线任务图合出 cycle 时，阻止发布并按整文件解决冲突",
      "两份有效离线任务图合出 orphan 时，阻止发布并按整文件解决冲突",
      "拉取不改变任务图的提交，允许保留本地未提交的任务编辑",
      "纳入范围（ACC-VS-06） 同步只携带主机配置和密文，不携带本地目录中的任意文件",
      "纳入范围（ACC-VS-06） 旧 Vault 默认同步实际远端树不包含账本正文、附件与 MCP 配置",
      "纳入范围（ACC-VS-06） default sync exclusions keep private managed knowledge local and retain ordinary Wiki paths",
      "纳入范围（ACC-VS-06） Markdown/附件与白名单内的 .huhu 文件纳入；runtime/cache/drafts/operations/claims/history 跳过",
      "纳入范围（ACC-VS-06） 用户追加的排除规则：目录、通配符、锚定",
      "纳入范围（ACC-VS-06） 配置校验：模式、分支、以 - 开头的远端",
      "同步 同步预览的差异使用真实分叉基线，浏览保持文件与引用，过期来源被拒绝",
      "同步 待同步的受保护文件可查看预览状态，正文和排除文件仍不可读",
      "同步 预览：待推送与跳过分开列出；不是仓库 / 未配置远端时给出明确错误",
      "同步 A 推送，B 拉取：只带纳入范围的文件；用户自己的暂存区不被动",
      "同步 ACC-VS-05 两边改同一行：第二个副本同步 → GIT_CONFLICT，回退合并、本地文件不变、状态 conflict、附冲突文件",
      "同步 离线/远端不存在 → GIT_OFFLINE 或可读错误，状态标记；本地文件不变",
      "审计回归 暂存的重命名不会让同步失败（旧路径条目被跳过）",
      "审计回归 用户手动暂存的内容在同步后保留；没暂存过的路径与新 HEAD 对齐",
      "审计回归 合并被未纳入的脏文件拒绝时，不谎报为冲突",
      "审计回归 暂存重命名成被排除的新名字：旧文件在远端被删除，新文件不上传",
      "审计回归 配置校验：间隔 30–3600 整数；远端地址不能带用户名密码/令牌，但 ssh 用户名可以",
      "审计回归 配置文件里手改成非法间隔：读取时回退默认值",
      "审计回归 本机文件远端忽略旧引用，保存普通配置时清除旧字段",
      "审计回归 askpass 脚本：主机必须精确匹配（含端口、不分大小写）；名字相似的主机、不同端口、无法解析的提示都拒绝"
    ],
    "seconds": 1200
  }
];
const expectedRedLines = new Map([
["文件历史同一真实正文只计算一次排序行，忽略空白与头部计数共用，读取失败不恢复旧缓存", 774],
["正文差异计算超出精确预算后，空白视图的成功不得授予恢复权限", 860],
]);
function failureKind(messages, product, file) {
  const text = Array.isArray(messages) ? messages.filter((x) => typeof x === "string").map(stripVTControlCharacters) : [];
  if (!text.length) return { kind: "no-structured-failure", lines: [] };
  const absolute = path.join(product, file);
  const names = [absolute, "file://" + absolute, file];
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
  return { kind: text.length === 1 && /^AssertionError:/.test(first) ? "assertion" : "other-test-failure", lines: [...lines] };
}

// Vitest 3.2.7's native JSON reporter omits the unhandled-error vector.
// This independent reporter observes BOTH documented real run-end events.
// Imported by the supervisor as a helper module without executing any hook.
export default class UnhandledReceiptReporter {
  onInit(ctx) {
    if (this.ctx) throw new Error("duplicate A22 reporter initialization");
    this.ctx = ctx;
  }

  onFinished(files, errors) {
    if (this.finished || !Array.isArray(files) || !Array.isArray(errors))
      throw new Error("missing or duplicate A22 onFinished observations");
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
      throw new Error("missing or duplicate A22 onTestRunEnd observations");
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
        !cohorts.some((cohort) =>
          cohort.file === env.HUHU_QA_CASE_FILE &&
          (env.HUHU_QA_CASE_STAGE === "b-" + cohort.key || (cohort.key === "ui" && env.HUHU_QA_CASE_STAGE === "old-ui"))) ||
        !/^[a-f0-9]{40}$/.test(env.HUHU_QA_CASE_SHA ?? "") ||
        destination !== path.join(env.HUHU_QA_REPORT_DIR, env.HUHU_QA_CASE_STAGE + "-vitest-receipt.json"))
      throw new Error("unverified A22 reporter version, scope or unhandled-error state");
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

export function summarizeA22(reportFile, logFile, receiptFile, product, stage, sha, cohort, expectedRed, exitCode) {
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
  const identity = (item) =>
    Array.isArray(item.ancestorTitles) &&
    item.ancestorTitles.every((title) => typeof title === "string") &&
    typeof item.title === "string" &&
    item.fullName === [...item.ancestorTitles, item.title].join(" ")
      ? [...item.ancestorTitles, item.title].filter(Boolean).join(" ")
      : null;
  const names = items.map(identity);
  const titleSet = new Set(cohort.titles);
  const exactNames =
    names.length === cohort.titles.length &&
    new Set(names).size === names.length &&
    names.every((name) => titleSet.has(name));
  // Emit only fixed source titles (never unexpected reporter text), case status,
  // timing, structured numeric totals, and categorized failure signals.
  const cases = items.filter((item) => titleSet.has(identity(item))).map((item) => ({
    name: identity(item),
    status: ["passed", "failed", "pending", "skipped", "todo"].includes(item.status) ? item.status : "unknown",
    durationMs: Number.isFinite(item.duration) && item.duration >= 0 ? item.duration : null,
    ...(item.status === "failed" && { failure: failureKind(item.failureMessages, product, cohort.file) }),
  }));
  const receipt = unhandledReceipt(receiptFile, stage, sha, cohort, raw.success === false);
  const privateLog = stripVTControlCharacters(fs.readFileSync(logFile, "utf8"));
  const unhandled = !receipt.zeroUnhandled ||
    /Unhandled Errors|Unhandled Rejection|Uncaught Exception|Unhandled Reporter Error|Vitest caught \d+ unhandled error/i.test(privateLog);
  const complete = tally && fileMatches && exactNames && typeof raw.success === "boolean" && counts.total === cohort.titles.length &&
    cases.every((item) => item.durationMs !== null) &&
    !counts.skipped && !counts.todo && !unhandled;
  const failures = cases.filter(({ status }) => status === "failed");
  const observedRed =
    expectedRed && complete && exitCode === 1 && raw.success === false &&
    counts.failed === expectedRedLines.size && counts.passed === cohort.titles.length - expectedRedLines.size &&
    raw.numFailedTestSuites === 1 && cases.length === cohort.titles.length &&
    failures.length === expectedRedLines.size &&
    failures.every(({ name, failure }) =>
      expectedRedLines.has(name) && failure?.kind === "assertion" && failure.lines[0] === expectedRedLines.get(name),
    );
  const passed =
    !expectedRed && complete && exitCode === 0 && raw.success === true && !counts.failed &&
    counts.passed === cohort.titles.length && raw.numFailedTestSuites === 0 &&
    raw.numPendingTestSuites === 0 && Number.isSafeInteger(raw.numPassedTestSuites) && raw.numPassedTestSuites >= 1 &&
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
    ...(typeof file?.message === "string" && file.message && { suiteFailure: failureKind([file.message], product, cohort.file) }),
    verdict: observedRed ? "specified-old-red-confirmed" : passed ? "passed" : "incomplete",
    reason:
      observedRed || passed ? null :
      !receipt.verified ? "independent unhandled-error receipt missing or unverified" :
      unhandled ? "unhandled-error count or log is not clean" :
      !complete ? "original report incomplete or different selection" :
      expectedRed ? "specified duplicate diff / view statistics assertions not established" :
      "original test suite did not pass",
  };
}

export function unavailableA22(_logFile, cohort) {
  return {
    counts: null, expectedCount: cohort.titles.length, file: cohort.file, cases: [],
    verdict: "incomplete", reason: "original structured report absent or unreadable",
  };
}
