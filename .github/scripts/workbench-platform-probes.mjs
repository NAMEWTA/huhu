// Explicitly authorized non-release QA refs. Never qualify final acceptance.
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { stripVTControlCharacters } from "node:util";
import { execFileSync, spawn } from "node:child_process";
import { platformResources, reason as resourceReason, samplePlatformResources } from "./workbench-admission.mjs";

const e = process.env;
const a04Ref = "refs/heads/qa/workbench-delivery-native-r3-20261225";
const a04Native = e.GITHUB_REF === a04Ref;
// Replace only this sentinel with the exact validated product source SHA before
// making the one workflow-only candidate commit. A sentinel cannot pass admission.
const a04Source = "79163c6d1e267bd68b934fa502fc456e6189023b";
const source = a04Native ? a04Source : "619869305d915367dc2c1cf361bfcbd86b486d09";
const qaOrigin = "a928b25fec3c32bae2b28f41d817ac585f369864";
const qaRef = a04Native ? a04Ref : "refs/heads/qa/workbench-delivery-w12-platform-probes";
const win = process.platform === "win32";
const guardError = (message) => Object.assign(new Error(message), { admissionReason: message });
const git = (...args) => execFileSync("git", args, { encoding: "utf8", timeout: 15_000 }).trim();
let reportDir;
let publicDir;
const report = {
  purpose: a04Native
    ? "complete A04 Windows native retest, not final acceptance"
    : "targeted native platform probes, not full verification",
  source,
  candidate: e.GITHUB_SHA,
  run: e.GITHUB_RUN_ID,
  attempt: e.GITHUB_RUN_ATTEMPT,
  label: e.HUHU_ADMISSION_RUNNER_LABEL,
  os: os.release(),
  thresholds: {
    startMemoryGiB: 10,
    startVolumeGiB: 40,
    stopMemoryGiB: 3,
    consecutiveLow: 2,
    stopVolumeGiB: 10,
    maximumUsedPercent: 85,
    maximumInodePercent: 90,
    sampleIntervalMs: 4000,
  },
  stages: [],
};
const allowed = new Set(
  a04Native
    ? [
        ".github/workflows/ci.yml",
        ".github/scripts/workbench-platform-probes.mjs",
        ".github/scripts/workbench-owned-command.ps1",
      ]
    : [
        ".github/workflows/ci.yml",
        ".github/scripts/workbench-admission.mjs",
        ".github/scripts/workbench-platform-probes.mjs",
        ".github/scripts/workbench-owned-command.ps1",
        ".github/scripts/workbench-owned-command.py",
      ],
);
const gitPaths = (...args) =>
  execFileSync("git", ["diff", "--name-only", "--no-renames", "-z", ...args], {
    encoding: "utf8",
    timeout: 15_000,
  })
    .split("\0")
    .filter(Boolean);

function verifyQaChain() {
  if (a04Native) {
    // No self-referential hash: the only candidate commit must have exactly the
    // pinned product source as its sole parent and change the three approved paths.
    // A later repair must use a separately pinned/authorized new candidate.
    if (!/^[a-f0-9]{40}$/.test(source) || git("show", "-s", "--format=%P", "HEAD") !== source)
      throw guardError("exact A04 candidate/source single-parent relation unverified");
    const changes = gitPaths(source, "HEAD");
    if (changes.length !== allowed.size || changes.some((name) => !allowed.has(name)))
      throw guardError("A04 candidate diff is not the three approved workflow/guard paths");
    report.qaChain = [e.GITHUB_SHA];
    report.qaOrigin = e.GITHUB_SHA;
    report.firstParent = source;
    report.workflowOnlyPaths = changes;
    return;
  }
  // First parent is a linear sequence of the original authorized QA commit and
  // repairs; even a product change later reverted is outside this scope.
  const firstParents = git("rev-list", "--first-parent", "HEAD").split("\n");
  const boundary = firstParents.indexOf(source);
  if (boundary < 1 || firstParents[boundary - 1] !== qaOrigin)
    throw guardError("exact authorized QA origin/source ancestry unverified");
  const chain = firstParents.slice(0, boundary);
  for (const [index, commit] of chain.entries()) {
    const parents = git("show", "-s", "--format=%P", commit);
    const parent = firstParents[index + 1];
    if (parents !== parent) throw guardError("QA history must be a single-parent chain");
    const changes = gitPaths(parent, commit);
    if (!changes.length || changes.some((name) => !allowed.has(name)))
      throw guardError("QA history contains a non-approved path");
  }
  const cumulative = gitPaths(source, "HEAD");
  if (cumulative.length !== allowed.size || cumulative.some((name) => !allowed.has(name)))
    throw guardError("QA cumulative diff is not the five approved paths");
  report.qaChain = [...chain].reverse();
}

function validate() {
  if (
    e.GITHUB_ACTIONS !== "true" ||
    e.GITHUB_EVENT_NAME !== "push" ||
    e.GITHUB_REF !== qaRef ||
    (a04Native && !win) ||
    e.GITHUB_REPOSITORY?.toLowerCase() !== "namewta/huhu" ||
    e.RUNNER_ENVIRONMENT !== "github-hosted" ||
    process.arch !== "x64" ||
    e.RUNNER_ARCH !== "X64" ||
    !(win
      ? e.RUNNER_OS === "Windows" && e.HUHU_ADMISSION_RUNNER_LABEL === "windows-2022"
      : process.platform === "linux" && e.RUNNER_OS === "Linux" && e.HUHU_ADMISSION_RUNNER_LABEL === "ubuntu-22.04") ||
    !e.ImageOS ||
    !e.ImageVersion ||
    !/^[a-f0-9]{40}$/.test(e.GITHUB_SHA ?? "") ||
    fs.realpathSync.native(e.GITHUB_WORKSPACE) !== fs.realpathSync.native(process.cwd()) ||
    git("rev-parse", "HEAD") !== e.GITHUB_SHA ||
    !/^\d+$/.test(e.GITHUB_RUN_ID ?? "") ||
    !/^\d+$/.test(e.GITHUB_RUN_ATTEMPT ?? "") ||
    !path.isAbsolute(e.RUNNER_TEMP ?? "") ||
    git("status", "--porcelain", "--untracked-files=no")
  )
    throw guardError("unverified exact QA context, checkout or product source");
  verifyQaChain();
  report.runner = { imageOS: e.ImageOS, imageVersion: e.ImageVersion, node: process.version };
}
function prepareReportDirectory(mode) {
  const root = fs.realpathSync.native(e.RUNNER_TEMP);
  const prefix = a04Native ? "huhu-a04-native" : "huhu-platform-probes";
  const own = path.join(root, `${prefix}-${e.GITHUB_RUN_ID}-${e.GITHUB_RUN_ATTEMPT}`);
  const publicPath = path.join(own, "public");
  if (mode === "--preflight") {
    // Exclusive per-run/attempt creation: never inherit stale evidence or follow a link.
    fs.mkdirSync(own, { mode: 0o700 });
    fs.mkdirSync(publicPath, { mode: 0o700 });
  }
  for (const dir of [own, publicPath]) {
    if (!fs.lstatSync(dir).isDirectory() || fs.realpathSync.native(dir) !== dir)
      throw guardError("owned probe output is not a canonical directory");
  }
  if (mode === "--run") {
    if (fs.readdirSync(own).some((entry) => entry !== "public"))
      throw guardError("unexpected previous raw probe files in this run");
    const prior = path.join(publicPath, "summary.json");
    if (!fs.lstatSync(prior).isFile()) throw guardError("initial admission record missing");
    const verified = JSON.parse(fs.readFileSync(prior, "utf8"));
    if (
      verified.source !== source ||
      verified.candidate !== e.GITHUB_SHA ||
      verified.run !== e.GITHUB_RUN_ID ||
      verified.attempt !== e.GITHUB_RUN_ATTEMPT ||
      verified.status !== "initial admission passed; not verification"
    )
      throw guardError("initial admission record belongs to another run");
  }
  reportDir = own;
  publicDir = publicPath;
  // Resolve the concrete private output and artifact directories on every admission/sample.
  e.HUHU_QA_REPORT_DIR = own;
  e.HUHU_QA_PUBLIC_DIR = publicPath;
}
function persist() {
  fs.writeFileSync(path.join(publicDir, "summary.json"), JSON.stringify(report, null, 2) + "\n");
}
function admission(label) {
  const sample = platformResources();
  fs.writeFileSync(path.join(publicDir, label + "-admission.json"), JSON.stringify(sample, null, 2) + "\n");
  console.log(
    label,
    "admission",
    JSON.stringify({
      qualified: sample.qualified,
      memory: sample.memory.availableGiB,
      volumes: sample.volumes.observed.map((v) => ({ id: v.volumeId, qualified: v.qualified })),
      unverifiedVolumes: sample.volumes.unverified,
    }),
  );
  if (!sample.qualified) throw guardError("real initial resource floor not established");
  return sample;
}
const mailNativeFile = "tests/e2e/workflows/mail.spec.ts";
const mailNativeTitles = [
  "邮件分栏等待写权限，离开模块等两笔保存且迟到设置读取不覆盖宽度",
  "邮件草稿保存失败时保留工作区，重试后可切换并继续编辑原草稿",
];
const sessionNativeFile = "tests/e2e/knowledge/session-flush.spec.ts";
const documentSessionFile = "plugins/notes/test/document-session.test.ts";
// Exact pinned file: 87 single declarations plus 21 literal tables (51 rows).
const documentSessionCount = 138;
const documentSessionWitnesses = [
  "载入后 saved；输入后 dirty，800 ms 自动保存",
  "版本冲突 → conflict；keepMine 以磁盘版本为基线，再保存覆盖",
  "首个活动租约恢复时读取停放期间错过通知的正文",
  ...["提交", "取消"].map((result) => `组合输入${result}前会话同步更新，自动保存只写结算后的正文`),
  "仅候选字从已确认正文开始，实时缓冲仍脏，结算时即使文本不变也结束候选提示",
  ...["dirty", "conflict"].map((before) => `进入组合前已有 ${before} 时不将其展示为已确认正文`),
  ...["另一个编辑器", "普通外部更新", "组合未结算再次开始"].map((source) => `同一组合中有独立内容来源（${source}）时不再显示仅候选字`),
  "显式保存改变确认版本和回执状态后不能重新显示仅候选字",
  "编辑器卸下后不保留上一次的候选状态，重开不丢缓冲",
  ...["提交", "取消"].flatMap((finish) =>
    ["先回执", "先结算"].map((order) => `同步候选在停放恢复期间${finish}，${order}仍重新取样而不提交候选`),
  ),
  ...["磁盘仍是外部新版", "磁盘恢复原字节"].map(
    (disk) => `组合结束后复读仍无回执而自动保存先到达：${disk}，以旧基线条件写且不接纳迟到读数`,
  ),
  "同步候选提交后确认外部新版本，保留原条件写基线直至用户明确选择",
];
const mailAttachmentTitle = "窄屏 Web 工作台流式上传 9 MiB 邮件附件，重开草稿验证哈希并可取消";
const sessionNativeTitles = [
  "C06 停放恢复读盘在途时保留富文本组合输入，条件保存仍保护磁盘新版",
  "C06 停放恢复读盘遇到组合输入时，磁盘回退也只自动保存提交后的文字",
];
function nativeWitnesses(file, titles) {
  const lines = fs.readFileSync(file, "utf8").split(/\r?\n/);
  return titles.map((name) => {
    const prefix = "test(" + JSON.stringify(name) + ",";
    const matches = lines.flatMap((line, index) => (line.trimStart().startsWith(prefix) ? [index + 1] : []));
    if (matches.length !== 1) throw guardError("native test title must identify one exact source declaration");
    return { file: path.posix.relative("tests/e2e", file), name, line: matches[0] };
  });
}
function a04MailFiles() {
  const files = execFileSync("git", ["ls-files", "-z", "plugins/mail"], {
    encoding: "utf8",
    timeout: 15_000,
  })
    .split("\0")
    .filter((name) => /\.(?:test|spec)\.[cm]?[jt]sx?$/.test(name))
    .sort();
  if (
    files.length !== 24 ||
    !["ai-selection-engine", "ai-settings-engine", "tool-exposure"].every((name) =>
      files.includes("plugins/mail/test/" + name + ".test.ts"),
    )
  )
    throw guardError("A04 pinned Mail test source inventory differs from the 24 original files");
  return files;
}
function makeStages() {
  const stages = [];
  function unit(name, file, expected) {
    stages.push({
      name,
      after: ["install"],
      seconds: 20 * 60,
      args: [
        "exec",
        "vitest",
        "run",
        file,
        "--maxWorkers=1",
        "--minWorkers=1",
        "--reporter=default",
        "--reporter=json",
        "--outputFile.json=" + path.join(reportDir, name + ".json").replaceAll("\\", "/"),
      ],
      report: "vitest",
      ...(expected && { expected }),
    });
  }
  stages.push({ name: "install", seconds: 40 * 60, args: ["install", "--frozen-lockfile"] });
  if (win) {
    stages.push({ name: "build", after: ["install"], seconds: 45 * 60, args: ["build"] });
    stages.push({
      name: "chromium",
      after: ["install"],
      seconds: 25 * 60,
      args: ["exec", "playwright", "install", "chromium"],
    });
    if (a04Native) {
      const witnesses = nativeWitnesses(mailNativeFile, mailNativeTitles);
      const mailFullWitnesses = [
        ...witnesses,
        ...nativeWitnesses(mailNativeFile, [mailAttachmentTitle, "桌面邮箱授权经主进程浏览器入口，取消后释放原回调"]),
      ];
      const sessionWitnesses = nativeWitnesses(sessionNativeFile, sessionNativeTitles);
      const files = a04MailFiles();
      function native(name, selectors, seconds, expected) {
        stages.push({
          name,
          after: ["build", "chromium"],
          seconds,
          args: ["e2e", ...selectors, "--workers=1", "--reporter=list,json"],
          report: "playwright",
          expected,
          env: { PLAYWRIGHT_JSON_OUTPUT_FILE: path.join(reportDir, name + ".json") },
        });
      }
      // Native positional locations are safer than passing Chinese titles or
      // regex metacharacters through the fixed Windows cmd-token guard. The
      // original JSON must independently confirm both exact titles and lines.
      native(
        "a04-native-witnesses",
        witnesses.map(({ line }) => mailNativeFile + ":" + line),
        10 * 60,
        {
          file: "workflows/mail.spec.ts",
          count: 2,
          witnesses,
          originalCount: 24,
          notSelectedByDesign: 22,
        },
      );
      native("a04-native-mail-full", [mailNativeFile], 75 * 60, {
        file: "workflows/mail.spec.ts",
        count: 24,
        witnesses: mailFullWitnesses,
        originalCount: 24,
        notSelectedByDesign: 0,
      });
      stages.push({
        name: "a04-mail-project-full",
        after: ["install"],
        seconds: 45 * 60,
        args: [
          "exec",
          "vitest",
          "run",
          "--project",
          "@huhu/plugin-mail",
          "--maxWorkers=1",
          "--minWorkers=1",
          "--reporter=default",
          "--reporter=json",
          "--outputFile.json=" + path.join(reportDir, "a04-mail-project-full.json").replaceAll("\\", "/"),
        ],
        report: "vitest",
        expected: {
          files,
          count: 182,
          originalCount: 181,
          originalCohortSha256: "204464da3898495e7ecccd1ef80de4848013a034814e50640e69c2fefd1c98e2",
          newWitness: {
            file: "plugins/mail/test/composer-attachments.test.tsx",
            name: "登记待回执时点击取消上传不发送原件，取消原句柄并允许新附件",
          },
          notSelectedByDesign: 0,
        },
      });
      unit("a13-notes-document-session", documentSessionFile, {
        singleFile: documentSessionFile,
        count: documentSessionCount,
        witnessTitles: documentSessionWitnesses,
      });
      native("a04-native-session-flush-full", [sessionNativeFile], 65 * 60, {
        file: "knowledge/session-flush.spec.ts",
        count: 35,
        witnesses: sessionWitnesses,
        originalCount: 35,
        notSelectedByDesign: 0,
      });
      return stages;
    }
    stages.push({
      name: "mail-native-a04",
      after: ["build", "chromium"],
      seconds: 75 * 60,
      args: ["e2e", "tests/e2e/workflows/mail.spec.ts", "--workers=1", "--reporter=list,json"],
      report: "playwright",
      env: { PLAYWRIGHT_JSON_OUTPUT_FILE: path.join(reportDir, "mail-native-a04.json") },
    });
    unit("windows-package", "packages/vault/test/package.test.ts");
    unit("windows-operations", "packages/vault/test/operations.test.ts");
    unit("windows-s1-pipe", "plugins/homecli/test/remote-task-dispatch.test.ts");
  } else {
    unit("linux-s1-af-unix", "plugins/homecli/test/remote-task-dispatch.test.ts");
    unit("linux-server-ipv6", "packages/kernel/test/server.test.ts");
    unit("linux-public-host-ipv6", "packages/kernel/test/public-host-config.test.ts");
    unit("linux-knowledge-jobs", "plugins/notes/test/knowledge-jobs.engine.test.ts");
  }
  return stages;
}
function summarizeTests(stage) {
  if (!stage.report) return undefined;
  const value = JSON.parse(fs.readFileSync(path.join(reportDir, stage.name + ".json"), "utf8"));
  const result =
    stage.report === "vitest"
      ? {
          passed: value.numPassedTests,
          failed: value.numFailedTests,
          skipped: value.numPendingTests,
          todo: value.numTodoTests ?? 0,
          total: value.numTotalTests,
        }
      : {
          passed: value.stats.expected,
          failed: value.stats.unexpected + value.stats.flaky,
          skipped: value.stats.skipped,
          todo: 0,
          total: value.stats.expected + value.stats.unexpected + value.stats.flaky + value.stats.skipped,
        };
  if (
    Object.values(result).some((x) => !Number.isSafeInteger(x) || x < 0) ||
    result.total !== result.passed + result.failed + result.skipped + result.todo
  )
    throw guardError("original per-test report incomplete");
  // Publish names/status/duration only. Raw reporter payloads, traces, stderr,
  // synthetic authentication data and fixture Vaults stay on this ephemeral runner.
  const cases = [];
  if (stage.report === "vitest") {
    for (const file of value.testResults ?? [])
      for (const item of file.assertionResults ?? [])
        cases.push({
          file: path.relative(process.cwd(), file.name),
          name: item.fullName,
          status: item.status,
          duration: item.duration ?? null,
          ...unitFailureLocation(stage, file.name, item),
        });
  } else {
    function collect(suite) {
      for (const spec of suite.specs ?? [])
        for (const test of spec.tests ?? [])
          cases.push({
            file: spec.file,
            line: spec.line,
            name: spec.title,
            status: test.status,
            outcomes: (test.results ?? []).map((outcome) => ({
              status: outcome.status,
              duration: outcome.duration,
              ...(outcome.status !== "passed" && { failureLines: publicFailureLines(spec.file, outcome) }),
            })),
          });
      for (const child of suite.suites ?? []) collect(child);
    }
    for (const suite of value.suites ?? []) collect(suite);
  }
  if (cases.length !== result.total) throw guardError("per-test case count differs from original summary");
  // The raw default reporter remains private. Exit status retains Vitest's
  // unhandled-error gate, and this additional conservative receipt detects
  // reported unhandled errors without exporting reporter text.
  const unhandledReported =
    stage.report === "vitest" &&
    /Unhandled Errors|Unhandled Rejection|Uncaught Exception|Unhandled Reporter Error|Vitest caught \d+ unhandled error/i.test(
      stripVTControlCharacters(fs.readFileSync(path.join(reportDir, stage.name + ".log"), "utf8")),
    );
  let coverage;
  if (stage.expected) {
    const expected = stage.expected;
    const normalized = (name) => name.replaceAll("\\", "/");
    if (expected.singleFile) {
      const files = (value.testResults ?? []).map((file) => normalized(path.relative(process.cwd(), file.name)));
      const uniqueCaseCount = new Set(cases.map(({ name }) => name)).size;
      const witnessesMatch = expected.witnessTitles.every(
        (title) => cases.filter(({ name }) => name === title || name.endsWith(" " + title)).length === 1,
      );
      coverage = {
        expectedFile: expected.singleFile,
        expectedCount: expected.count,
        actualFiles: files,
        actualCaseCount: result.total,
        uniqueCaseCount,
        notSelectedByDesign: 0,
        witnesses: expected.witnessTitles,
        witnessesMatch,
        verified:
          witnessesMatch &&
          files.length === 1 &&
          files[0] === expected.singleFile &&
          cases.every(({ file }) => normalized(file) === expected.singleFile) &&
          uniqueCaseCount === result.total &&
          result.total === expected.count,
      };
    } else if (expected.files) {
      const files = [
        ...new Set((value.testResults ?? []).map((file) => normalized(path.relative(process.cwd(), file.name)))),
      ].sort();
      // #446's 181 original test identities were unique (relative slash-normalized
      // file, exact reporter fullName). Hash sorted UTF-8 JSON pairs, LF joined
      // without a trailing newline, after removing only the new witness.
      const identity = ({ file, name }) => JSON.stringify([normalized(file), name]);
      const identities = cases.map(identity);
      const newWitnessIdentity = identity(expected.newWitness);
      const newWitnessCount = identities.filter((id) => id === newWitnessIdentity).length;
      const uniqueCaseCount = new Set(identities).size;
      const originals = identities
        .filter((id) => id !== newWitnessIdentity)
        .sort((a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b)));
      const originalCohortSha256 = createHash("sha256").update(originals.join("\n"), "utf8").digest("hex");
      coverage = {
        expectedFiles: expected.files,
        originalCount: expected.originalCount,
        expectedOriginalCohortSha256: expected.originalCohortSha256,
        actualOriginalCohortSha256: originalCohortSha256,
        newWitness: expected.newWitness,
        newWitnessCount,
        uniqueCaseCount,
        expectedCount: expected.count,
        actualFiles: files,
        actualCaseCount: result.total,
        notSelectedByDesign: expected.notSelectedByDesign,
        verified:
          result.total === expected.count &&
          uniqueCaseCount === result.total &&
          newWitnessCount === 1 &&
          originals.length === expected.originalCount &&
          originalCohortSha256 === expected.originalCohortSha256 &&
          files.length === expected.files.length &&
          files.every((name, index) => name === expected.files[index]),
      };
    } else {
      const witnessesMatch = (expected.witnesses ?? []).every(
        (witness) =>
          cases.filter(
            (item) =>
              normalized(item.file) === witness.file && item.name === witness.name && item.line === witness.line,
          ).length === 1,
      );
      coverage = {
        expectedCount: expected.count,
        originalCount: expected.originalCount,
        actualCaseCount: result.total,
        notSelectedByDesign: expected.notSelectedByDesign,
        witnesses: expected.witnesses ?? [],
        verified:
          result.total === expected.count &&
          cases.every((item) => normalized(item.file) === expected.file) &&
          witnessesMatch,
      };
    }
  }
  fs.writeFileSync(
    path.join(publicDir, stage.name + "-cases.json"),
    JSON.stringify({ result, cases, unhandledReported, ...(coverage && { coverage }) }, null, 2) + "\n",
  );
  return { ...result, unhandledReported, ...(coverage && { coverage }) };
}
// Only a trusted, explicitly selected source path may contribute bounded
// line numbers. Vitest 3.2.7 item.location is the declaration, not the failure.
function unitFailureLocation(stage, filename, item) {
  if (item.status !== "failed") return {};
  const spec = path.relative(process.cwd(), filename).replaceAll("\\", "/");
  const allowed = stage.expected?.files ?? [stage.expected?.singleFile ?? stage.args[3]];
  if (!allowed.includes(spec) || !/^[A-Za-z0-9_./-]+\.test\.[cm]?[jt]sx?$/.test(spec)) return {};
  const absolute = path.resolve(spec);
  const accepted = [absolute.replaceAll("\\", "/"), pathToFileURL(absolute).href, spec];
  const max = fs.readFileSync(absolute, "utf8").split(/\r?\n/).length;
  const lines = new Set();
  for (const failure of item.failureMessages ?? []) {
    if (typeof failure !== "string") continue;
    for (const row of failure.split(/\r?\n/)) {
      const frame = row.trim().replaceAll("\\", "/");
      if (!frame.startsWith("at ")) continue;
      const end = /:(\d+):\d+\)?$/.exec(frame);
      if (!end) continue;
      const target = frame.slice(3, end.index);
      const line = Number(end[1]);
      if (
        Number.isSafeInteger(line) &&
        line > 0 &&
        line <= max &&
        accepted.some((name) => target === name || target === "async " + name || target.endsWith(" (" + name))
      )
        lines.add(line);
    }
  }
  return { failureLines: [...lines] };
}
// Original reporter details stay on the ephemeral runner. Export only valid
// line numbers from this exact known spec. Never export stack text or local paths.
function publicFailureLines(file, outcome) {
  const normalized = file.replaceAll("\\", "/");
  if (!["workflows/mail.spec.ts", "knowledge/session-flush.spec.ts"].includes(normalized)) return [];
  const absolute = path.resolve("tests/e2e", normalized).replaceAll("\\", "/");
  const max = fs.readFileSync(absolute, "utf8").split(/\r?\n/).length;
  const lines = new Set();
  function remember(line) {
    if (Number.isSafeInteger(line) && line > 0 && line <= max) lines.add(line);
  }
  for (const loc of [outcome.errorLocation, outcome.error?.location]) {
    if (typeof loc?.file === "string" && path.resolve(loc.file).replaceAll("\\", "/") === absolute)
      remember(loc.line);
  }
  for (const row of String(outcome.error?.stack ?? "").split(/\r?\n/)) {
    const frame = row.trim().replaceAll("\\", "/");
    if (!frame.startsWith("at ")) continue;
    const start = frame.lastIndexOf(absolute + ":");
    if (start < 0 || !["(", " "].includes(frame[start - 1])) continue;
    const match = /^:(\d+):\d+\)?$/.exec(frame.slice(start + absolute.length));
    if (match) remember(Number(match[1]));
  }
  return [...lines];
}

let hardStopped = false;
let stopCurrent;
let interrupted = false;
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => {
    interrupted = true;
    hardStopped = true;
    stopCurrent?.("runner interrupted");
  });
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const nativeToken = (token) => /^[A-Za-z0-9_./:,@=+-]+$/.test(token);
function pnpmQuery(...args) {
  if (!args.every(nativeToken)) throw guardError("unexpected command token");
  return execFileSync(win ? e.ComSpec : "pnpm", win ? ["/d", "/s", "/c", "pnpm " + args.join(" ")] : args, {
    encoding: "utf8",
    timeout: 15_000,
    windowsHide: true,
  }).trim();
}
function sameOomCounters(before, now) {
  const keys = Object.keys(before);
  return keys.length === Object.keys(now).length && keys.every((key) => now[key] === before[key]);
}
const linuxOutcomes = new Set([
  "child-exit",
  "stop-requested",
  "cgroup-changed",
  "live-descendant",
  "drain-unconfirmed",
  "interrupted-before-launch",
  "setup-failed",
  "supervision-error",
  "late-descendant",
]);
function linuxReceipt(file, exitResult) {
  const value = JSON.parse(fs.readFileSync(file, "utf8"));
  if (
    value.protocol !== 1 ||
    !linuxOutcomes.has(value.outcome) ||
    value.exitCode !== exitResult?.code ||
    !Number.isSafeInteger(value.reaped) ||
    value.reaped < 0 ||
    (value.rootExitCode !== null && !Number.isSafeInteger(value.rootExitCode)) ||
    typeof value.drained !== "boolean" ||
    (value.outcome === "child-exit" &&
      (!value.drained ||
        value.rootExitCode === null ||
        value.exitCode !== (value.rootExitCode < 0 ? 128 - value.rootExitCode : value.rootExitCode))) ||
    (value.outcome !== "child-exit" && value.exitCode !== 124 && value.exitCode !== 125)
  )
    throw guardError("owned Linux supervision receipt unverifiable");
  return {
    outcome: value.outcome,
    rootExitCode: value.rootExitCode,
    exitCode: value.exitCode,
    reaped: value.reaped,
    drained: value.drained,
  };
}
async function runStage(stage) {
  const record = {
    name: stage.name,
    status: "not run",
    command: ["pnpm", ...stage.args],
    at: new Date().toISOString(),
  };
  report.stages.push(record);
  persist();
  if (
    hardStopped ||
    interrupted ||
    stage.after?.some((name) => report.stages.find((r) => r.name === name)?.status !== "passed")
  ) {
    record.reason = hardStopped ? "resource hard stop / interruption" : "failed prerequisite";
    persist();
    return;
  }
  let child;
  let timer;
  let killTimer;
  let hardStopReason;
  let exited = false;
  let exitResult;
  let low = 0;
  let preflight;
  let previous;
  const log = path.join(reportDir, stage.name + ".log");
  const samples = path.join(publicDir, stage.name + "-resources.jsonl");
  const stopFile = path.join(reportDir, stage.name + ".stop");
  const supervisorFile = path.join(reportDir, stage.name + "-supervisor.json");
  const recordSample = (value, kind) =>
    fs.appendFileSync(samples, JSON.stringify({ at: new Date().toISOString(), kind, ...value }) + "\n");
  const terminateWindowsWrapper = () => {
    try {
      if (!child.kill("SIGKILL")) throw guardError("private wrapper termination unavailable");
    } catch (error) {
      record.cleanup = "private Windows Job wrapper did not confirm termination; hosted teardown required";
      record.status = "failed";
      record.reason = hardStopReason;
      report.status = "incomplete: resource stop cleanup unconfirmed";
      console.error("Windows wrapper stop unavailable", resourceReason(error));
      try {
        persist();
      } catch {
        console.error("resource stop evidence unavailable");
      }
      process.exit(1);
    }
  };
  const kill = (reason) => {
    if (hardStopReason) return;
    hardStopReason = reason;
    hardStopped = true;
    // Stop is independent of the evidence filesystem: write the control
    // request or use the wrapper's own native lifecycle, before logging anything.
    if (child?.pid && !exited) {
      try {
        fs.writeFileSync(stopFile, reason, { flag: "wx" });
      } catch (error) {
        console.error("owned stop file unavailable", resourceReason(error));
        // Windows retains the private Job handle until this wrapper terminates.
        // Linux parent death signals its subreaper; never kill a numeric reused PID.
        if (win) terminateWindowsWrapper();
        else {
          console.error("requesting Linux subreaper cleanup by parent death");
          process.exit(1);
        }
      }
      killTimer = setTimeout(() => {
        if (exited) return;
        if (win) terminateWindowsWrapper();
        else {
          record.status = "failed";
          record.reason = hardStopReason;
          record.cleanup = "owned wrapper did not confirm drain; hosted job teardown required";
          report.status = "incomplete: resource stop cleanup unconfirmed";
          try {
            persist();
          } catch {
            console.error("resource stop evidence unavailable");
          }
          process.exit(1);
        }
      }, 7000);
    }
    try {
      recordSample({ reason }, "hard-stop");
    } catch (error) {
      console.error("resource stop evidence unavailable", resourceReason(error));
    }
    console.error(stage.name, reason);
  };
  try {
    if (!stage.args.every(nativeToken)) throw guardError("unexpected stage argument");
    preflight = admission(stage.name);
    previous = samplePlatformResources(preflight);
    recordSample(previous, "before");
    if (previous.availableGiB < 10 || !previous.diskQualified || previous.volumes.some((v) => v.freeGiB < 40))
      throw guardError("immediate resource recheck below initial floor");
    const fd = fs.openSync(log, "w");
    let error;
    try {
      const commandEnv = { ...e, ...stage.env };
      const args = win
        ? ["-NoProfile", "-NonInteractive", "-File", path.resolve(".github/scripts/workbench-owned-command.ps1")]
        : [path.resolve(".github/scripts/workbench-owned-command.py"), ...stage.args];
      if (win) commandEnv.HUHU_QA_FIXED_COMMAND = "pnpm " + stage.args.join(" ");
      commandEnv.HUHU_QA_STOP_FILE = stopFile;
      if (!win) {
        commandEnv.HUHU_QA_SUPERVISOR_FILE = supervisorFile;
        commandEnv.HUHU_QA_SUPERVISOR_PARENT_PID = String(process.pid);
      }
      child = spawn(win ? "pwsh" : "python3", args, {
        env: commandEnv,
        cwd: process.cwd(),
        detached: !win,
        windowsHide: true,
        stdio: ["ignore", fd, fd],
      });
    } finally {
      fs.closeSync(fd);
    }
    const done = new Promise((resolve) => {
      child.once("error", (err) => {
        error = err;
        exited = true;
        resolve();
      });
      child.once("exit", (code, signal) => {
        exitResult = { code, signal };
        exited = true;
        resolve();
      });
    });
    stopCurrent = kill;
    const started = performance.now();
    let lastSample = started;
    record.status = "running";
    persist();
    const tick = () => {
      if (exited || hardStopReason) return;
      const at = performance.now();
      try {
        if (at - started >= stage.seconds * 1000) return kill("original scoped stage deadline");
        if (at - lastSample > 5000) return kill("resource sample scheduling gap exceeded 5 s");
        lastSample = at;
        const current = samplePlatformResources(preflight);
        recordSample(current, "running");
        if (performance.now() - at > 5000) return kill("resource sample missed hard-stop interval");
        if (!current.diskQualified) return kill("actual relevant volume crossed hard limit");
        if (!sameOomCounters(previous.oomCounters, current.oomCounters))
          return kill("native OOM counter changed; stop owned process tree");
        previous = current;
        low = current.availableGiB < 3 ? low + 1 : 0;
        if (low >= 2) return kill("two consecutive effective memory samples below 3 GiB");
        timer = setTimeout(tick, Math.max(0, 4000 - (performance.now() - at)));
      } catch (error) {
        kill("resource observation unavailable: " + resourceReason(error));
      }
    };
    timer = setTimeout(tick, 4000);
    await done;
    clearTimeout(timer);
    clearTimeout(killTimer);
    // The Linux wrapper reports success only after its own pidfd subreaper
    // verifies all descendants drained. Never probe/kill a numeric PGID after exit.
    // 124/125 are the wrappers' owned-tree stop/supervision results, and
    // signal-shaped exits also cannot prove a normal completed stage. Do not
    // start another independent slot even if later resource samples look good.
    if (!win && !error) {
      try {
        record.supervisor = linuxReceipt(supervisorFile, exitResult);
        console.log(stage.name, "owned Linux supervision", JSON.stringify(record.supervisor));
        if (record.supervisor.outcome !== "child-exit") {
          hardStopped = true;
          hardStopReason ??= "Linux supervisor: " + record.supervisor.outcome;
        }
      } catch {
        hardStopped = true;
        hardStopReason ??= "owned Linux supervision receipt missing or invalid";
      }
    }
    if (
      error ||
      exitResult?.signal ||
      exitResult?.code === 124 ||
      exitResult?.code === 125 ||
      (typeof exitResult?.code === "number" && exitResult.code >= 128)
    ) {
      hardStopped = true;
      hardStopReason ??= "owned stage supervision stop or abnormal exit";
    }
    const final = samplePlatformResources(preflight);
    recordSample(final, "after");
    if (!final.diskQualified || !sameOomCounters(previous.oomCounters, final.oomCounters)) {
      hardStopped = true;
      hardStopReason ??= "final resource/OOM observation crossed hard stop";
    }
    record.exit = exitResult;
    record.status = hardStopReason || error || exitResult?.code !== 0 ? "failed" : "passed";
    if (hardStopReason || error) record.reason = hardStopReason ?? resourceReason(error);
    if (stage.report) {
      try {
        record.tests = summarizeTests(stage);
        if (
          record.status === "passed" &&
          (!record.tests.passed ||
            record.tests.failed ||
            record.tests.skipped ||
            record.tests.todo ||
            record.tests.unhandledReported ||
            record.tests.coverage?.verified === false)
        ) {
          record.status = "incomplete";
          record.reason =
            record.tests.coverage?.verified === false
              ? "A04 original report does not establish the exact requested case/file selection"
              : "original test report contains skipped, failed, todo or zero passed";
        }
      } catch {
        if (record.status === "passed") record.status = "incomplete";
        record.testReportReason = "original structured report absent, incomplete or unreadable";
      }
    }
    if (git("status", "--porcelain", "--untracked-files=no")) {
      hardStopped = true;
      record.status = "failed";
      record.reason = "tracked product/workflow changed during stage; preserve evidence";
    }
  } catch (error) {
    record.status = child ? "failed" : "blocked";
    record.reason = resourceReason(error);
    hardStopped = true;
    if (child && !exited) {
      kill(record.reason);
      const limit = Date.now() + 9000;
      while (!exited && Date.now() < limit) await sleep(100);
      if (!exited) {
        record.cleanup = "owned wrapper did not confirm exit";
        try {
          persist();
        } catch {
          console.error("resource stop evidence unavailable");
        }
        process.exit(1);
      }
    }
  } finally {
    clearTimeout(timer);
    clearTimeout(killTimer);
    stopCurrent = undefined;
    persist();
    console.log(stage.name, record.status, record.reason ?? "", record.exit ?? "");
  }
}

try {
  validate();
  const mode = process.argv[2];
  if (mode !== "--preflight" && mode !== "--run") throw guardError("unknown platform probe mode");
  prepareReportDirectory(mode);
  if (process.argv[2] === "--preflight") {
    const initial = admission("runner");
    const at = performance.now();
    const sample = samplePlatformResources(initial);
    fs.writeFileSync(path.join(publicDir, "runner-periodic-probe.json"), JSON.stringify(sample, null, 2) + "\n");
    if (
      performance.now() - at > 5000 ||
      sample.availableGiB < 10 ||
      !sample.diskQualified ||
      sample.volumes.some((v) => v.freeGiB < 40)
    )
      throw guardError("periodic guard cannot establish initial floors in 5 s");
    report.status = "initial admission passed; not verification";
  } else if (process.argv[2] === "--run") {
    if (process.versions.node.split(".")[0] !== "24" || pnpmQuery("--version") !== "12.10.1")
      throw guardError("Node/pnpm version differs from locked project baseline");
    if (win) {
      const directory = path.join(e.RUNNER_TEMP, "huhu");
      fs.mkdirSync(directory, { recursive: true });
      e.TEMP = e.TMP = fs.realpathSync.native(directory);
    }
    const store = pnpmQuery("store", "path");
    if (!path.isAbsolute(store) || /[\r\n]/.test(store)) throw guardError("pnpm actual store path unverified");
    e.HUHU_QA_PNPM_STORE_PATH = store;
    for (const stage of makeStages()) await runStage(stage);
    report.status = report.stages.every((s) => s.status === "passed")
      ? "scoped commands and original per-test reports passed; not final acceptance"
      : "incomplete";
    if (report.stages.some((s) => s.status !== "passed")) process.exitCode = 1;
  } else throw guardError("unknown platform probe mode");
} catch (error) {
  report.status = "blocked";
  report.reason = resourceReason(error);
  process.exitCode = 1;
  console.error(report.reason);
} finally {
  if (publicDir) {
    try {
      persist();
    } catch (error) {
      console.error("probe summary unavailable", resourceReason(error));
      process.exitCode = 1;
    }
  }
}
