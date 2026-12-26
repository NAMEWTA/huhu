// Exact hosted A04 owner and native journey runner. Private JSON is never published.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { spawnSync, execFileSync } from "node:child_process";
import { stripVTControlCharacters } from "node:util";

export const bound = JSON.parse(fs.readFileSync(new URL("./workbench-a04-scope.json", import.meta.url), "utf8"));
const self = fileURLToPath(import.meta.url);
const hash = (v) => createHash("sha256").update(v).digest("hex");
const blob = (v) =>
  createHash("sha1")
    .update("blob " + v.length + "\0")
    .update(v)
    .digest("hex");
const host = () => (process.platform === "win32" ? "win32" : process.platform === "linux" ? "linux" : null);
const label = (h) => (h === "win32" ? "windows-2022" : "ubuntu-22.04");
export function a04OwnedRunName(h, run, attempt) {
  if (!["linux", "win32"].includes(h) || !/^\d+$/.test(run ?? "") || !/^\d+$/.test(attempt ?? ""))
    throw Error("A04 invalid owned run identity");
  return (h === "linux" ? "a4-" : "huhu-a04-native-cache-") + run + "-" + attempt;
}
/** Prospective actual mkdtemp width of the source helper on Linux. No alias
 * or path shortening by skipping the real Unix socket constraint. */
export function a04FixtureBudget(scratch) {
  if (typeof scratch !== "string" || !path.isAbsolute(scratch)) throw Error("A04 invalid fixture runtime path");
  const runtimeBytes = Buffer.byteLength(path.join(scratch, "b000000", "r"));
  return { runtimeBytes, reserveBytes: 45, maxBytes: 103, qualified: runtimeBytes + 45 <= 103 };
}
const stageName = (key, g) => (g.kind === "vitest" ? "unit-" : "browser-") + key;
export const selectedGroups = (h) => Object.entries(bound.groups).filter(([, g]) => g.hosts.includes(h));
const equal = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());
const id = (f, t) => JSON.stringify([f, t]);
const skipped = (s) => ["pending", "skipped"].includes(s);
const knownStatus = (s) => ["passed", "failed", "pending", "skipped", "todo"].includes(s);
function fileName(value, files, product, playwright = false) {
  if (typeof value !== "string") throw Error("invalid report file");
  const relative = path.isAbsolute(value)
    ? path.relative(product, value).replaceAll("\\", "/")
    : value.replaceAll("\\", "/").replace(/^\.\//, "");
  const normalized = files.includes(relative)
    ? relative
    : playwright && files.includes("tests/e2e/" + relative)
      ? "tests/e2e/" + relative
      : null;
  if (!normalized) throw Error("report outside exact inventory");
  return normalized;
}
function privateJson(file) {
  const stat = fs.lstatSync(file);
  if (!stat.isFile() || stat.isSymbolicLink() || fs.realpathSync.native(file) !== file || stat.size > 64 * 1024 * 1024)
    throw Error("unverified private report");
  return JSON.parse(fs.readFileSync(file, "utf8"));
}
function exactContext() {
  const e = process.env,
    h = host(),
    product = e.HUHU_QA_PRODUCT_DIR,
    qa = e.GITHUB_WORKSPACE;
  if (
    h !== "linux" ||
    !bound.sourceOnly ||
    bound.status !== "BOUND-REVIEWED" ||
    !bound.qualityInventoryReviewed ||
    e.GITHUB_ACTIONS !== "true" ||
    e.GITHUB_REPOSITORY?.toLowerCase() !== "namewta/huhu" ||
    e.GITHUB_REF !== "refs/heads/" + bound.branch ||
    e.GITHUB_EVENT_NAME !== "push" ||
    e.RUNNER_ENVIRONMENT !== "github-hosted" ||
    e.RUNNER_ARCH !== "X64" ||
    e.RUNNER_OS !== (h === "win32" ? "Windows" : "Linux") ||
    e.HUHU_ADMISSION_RUNNER_LABEL !== label(h) ||
    e.HUHU_QA_CASE_SHA !== bound.productSource ||
    fs.realpathSync.native(process.cwd()) !== product ||
    fs.realpathSync.native(self) !== path.join(fs.realpathSync.native(qa), ".github/scripts/workbench-a04-run.mjs") ||
    e.HUHU_QA_REPORT_DIR !==
      path.join(fs.realpathSync.native(e.RUNNER_TEMP), a04OwnedRunName(h, e.GITHUB_RUN_ID, e.GITHUB_RUN_ATTEMPT)) ||
    product !== path.join(e.HUHU_QA_REPORT_DIR, "product")
  )
    throw Error("A04 exact host, product and owned run binding invalid");
  return { e, h, root: e.HUHU_QA_REPORT_DIR, product };
}
/**
 * Use only the audited exact file paths. Full-tree stdout exceeded the default
 * Node subprocess buffer in official #508 before Vitest was ever started.
 * The list and byte bound below remain independently checked.
 */
export function frozenInventory(git, revision, sources) {
  if (
    !/^[a-f0-9]{40}$/.test(revision) ||
    !Array.isArray(sources) ||
    !sources.length ||
    new Set(sources).size !== sources.length ||
    sources.some(
      (p) =>
        typeof p !== "string" ||
        !/^[A-Za-z0-9_./-]+$/.test(p) ||
        p.startsWith("/") ||
        p.split("/").some((part) => part === ".." || part === "." || part === ""),
    )
  )
    throw Error("A04 invalid frozen path inventory");
  const output = git("--literal-pathspecs", "ls-tree", "-r", "-z", revision, "--", ...sources);
  if (!Buffer.isBuffer(output) || output.length > 256 * 1024)
    throw Error("A04 frozen Git inventory exceeds byte limit");
  const tree = new Map(
    output
      .toString()
      .split("\0")
      .filter(Boolean)
      .map((row) => {
        const [prefix, file] = row.split("\t");
        const [mode, kind, oid] = prefix.split(" ");
        if (!file || kind !== "blob" || !["100644", "100755"].includes(mode) || !/^[a-f0-9]{40}$/.test(oid ?? ""))
          throw Error("A04 invalid frozen tree entry");
        return [file, oid];
      }),
  );
  if (tree.size !== sources.length || !sources.every((p) => tree.has(p)))
    throw Error("A04 missing or extra frozen tree entry");
  return tree;
}
function exactSource(product) {
  const git = (...args) =>
    execFileSync("git", args, {
      cwd: product,
      stdio: ["ignore", "pipe", "pipe"],
      timeout: 15000,
      maxBuffer: 256 * 1024,
    });
  if (
    git("rev-parse", "HEAD").toString().trim() !== bound.productSource ||
    git("rev-parse", "HEAD^{tree}").toString().trim() !== bound.productTree ||
    git("rev-parse", "--show-object-format").toString().trim() !== "sha1"
  )
    throw Error("A04 exact detached source differs");
  const tree = frozenInventory(git, bound.productSource, [
    ...Object.keys(bound.sourceBlobs),
    ...Object.keys(bound.e2eAdditions),
  ]);
  for (const [file, expected] of Object.entries(bound.sourceBlobs)) {
    if (tree.get(file) !== expected || blob(fs.readFileSync(path.join(product, file))) !== expected)
      throw Error("frozen A04 source differs");
  }
  for (const [file, record] of Object.entries(bound.changedSources)) {
    const bytes = fs.readFileSync(path.join(product,file));
    if(tree.get(file)!==record.blob||blob(bytes)!==record.blob||hash(bytes)!==record.sha256||bytes.length!==record.bytes)throw Error("frozen A04 source differs");
  }
  for (const [file, expected] of Object.entries(bound.e2eAdditions)) {
    const bytes = fs.readFileSync(path.join(product, file));
    if (hash(bytes) !== expected || blob(bytes) !== tree.get(file))
      throw Error("exact explicit-scope E2E source not committed");
  }
}
function directoryIdentity(directory) {
  const stat = fs.lstatSync(directory, { bigint: true });
  if (!stat.isDirectory() || stat.isSymbolicLink() || fs.realpathSync.native(directory) !== directory)
    throw Error("A04 preflight directory is not canonical");
  return hash([stat.dev, stat.ino, stat.birthtimeNs].map(String).join(":"));
}
export function preflightLayoutReceipt(own) {
  const expected = ["public", "preflight-scratch"];
  if (!equal(fs.readdirSync(own), expected)) throw Error("A04 unexpected preflight root entries");
  return Object.fromEntries(expected.map((name) => [name, directoryIdentity(path.join(own, name))]));
}
export function assertPreflightLayout(own, prior) {
  const actual = preflightLayoutReceipt(own);
  if (
    !prior ||
    !equal(Object.keys(prior), Object.keys(actual)) ||
    !Object.entries(actual).every(([key, value]) => prior[key] === value)
  )
    throw Error("A04 preflight directory identity differs");
}
const guardReasonCodes = Object.freeze({
  "A04 exact host, product and owned run binding invalid": "host-product-context",
  "A04 exact detached source differs": "product-head-tree",
  "A04 invalid owned run identity": "owned-run-identity",
  "A04 invalid fixture runtime path": "fixture-runtime-path",
  "A04 invalid frozen path inventory": "frozen-path-inventory",
  "A04 frozen Git inventory exceeds byte limit": "git-inventory-output-limit",
  "A04 invalid frozen tree entry": "git-inventory-entry",
  "A04 missing or extra frozen tree entry": "git-inventory-membership",
  "frozen A04 source differs": "frozen-source-bytes",
  "exact explicit-scope E2E source not committed": "frozen-native-spec-bytes",
  "installed native runners unverified": "runner-version",
  "native desktop and CLI build source unverified": "native-build-source",
  "unexpected chromium context": "chromium-stage-context",
  "unexpected keyring context": "keyring-stage-context",
  "unexpected A04 fixed group": "fixed-group-context",
  "stale A04 private output": "stale-group-output",
  "A04 preflight directory is not canonical": "preflight-directory-type",
  "A04 unexpected preflight root entries": "preflight-root-entries",
  "A04 preflight directory identity differs": "preflight-directory-identity",
});
const safeCodes = new Set([
  ...Object.values(guardReasonCodes),
  "git-inventory-output-limit",
  "missing-fixed-path",
  "access-fixed-path",
  "guard-unclassified",
]);
export function guardFailureCode(error) {
  if (error?.code === "ENOBUFS") return "git-inventory-output-limit";
  if (error?.code === "ENOENT") return "missing-fixed-path";
  if (["EACCES", "EPERM"].includes(error?.code)) return "access-fixed-path";
  return Object.hasOwn(guardReasonCodes, error?.message) ? guardReasonCodes[error.message] : "guard-unclassified";
}
export function safeGuardLine(log) {
  const matches = [...log.matchAll(/^A04 guard blocked: ([a-z-]+)\r?$/gm)].map((x) => x[1]);
  return matches.length === 1 && safeCodes.has(matches[0]) ? matches[0] : null;
}
function installed(product) {
  const v = JSON.parse(fs.readFileSync(path.join(product, "node_modules/vitest/package.json"), "utf8")).version;
  const pw = JSON.parse(
    fs.readFileSync(path.join(product, "node_modules/@playwright/test/package.json"), "utf8"),
  ).version;
  if (v !== "3.2.7" || pw !== "1.65.0") throw Error("installed native runners unverified");
  return {
    v,
    pw,
    vitest: path.join(product, "node_modules/vitest/vitest.mjs"),
    playwright: path.join(product, "node_modules/@playwright/test/cli.js"),
  };
}
function buildInfo(product) {
  const info = privateJson(path.join(product, "apps/desktop/out/build-info.json"));
  if (
    info.commit !== bound.productSource ||
    info.version !== privateJson(path.join(product, "package.json")).version ||
    !fs.existsSync(path.join(product, "apps/desktop/out/main/index.js")) ||
    !fs.existsSync(path.join(product, "apps/cli/dist")) ||
    !fs.existsSync(path.join(product, "apps/web/dist/index.html"))
  )
    throw Error("native desktop and CLI build source unverified");
  const web = path.join(product, "apps/web/dist/index.html");
  if(fs.realpathSync.native(web)!==web||!fs.lstatSync(web).isFile()||fs.statSync(web).size<=0)throw Error("native desktop and CLI build source unverified");
  return { commit: info.commit, version: info.version, webIndexSha256:hash(fs.readFileSync(web)) };
}
const resultCode = (v) => (Number.isInteger(v.status) && !v.signal && !v.error ? v.status : 125);
function processCall(bin, args, product, env) {
  return resultCode(spawnSync(bin, args, { cwd: product, env, stdio: "inherit", shell: false, windowsHide: true }));
}
function reportFiles(root, stage) {
  return {
    raw: path.join(root, stage + ".json"),
    collect: path.join(root, stage + "-collection.json"),
    independent: path.join(root, stage + "-vitest-receipt.json"),
    execution: path.join(root, stage + "-cases.json"),
  };
}
const writeNew = (file, value) => fs.writeFileSync(file, JSON.stringify(value) + "\n", { flag: "wx", mode: 0o600 });
function runCli() {
  const { e, h, root, product } = exactContext(),
    program = installed(product);
  exactSource(product);
  const args = process.argv.slice(2);
  if (args.length === 1 && args[0] === "--version") {
    process.exitCode = processCall(process.execPath, [program.vitest, "--version"], product, e);
    return;
  }
  if (args.length===1&&args[0]==="--format-proposals") {
    if(e.HUHU_QA_COMMAND_STAGE!=="format-proposals")throw Error("unexpected A04 formatter context");
    process.exitCode=produceFormatProposals(root,product);
    return;
  }
  const key = args[1],
    group = bound.groups[key],
    stage = group && stageName(key, group);
  if (
    args.length !== 2 ||
    args[0] !== "--run" ||
    !group ||
    group.kind !== "vitest" ||
    !group.hosts.includes(h) ||
    e.HUHU_QA_COMMAND_STAGE !== stage ||
    e.HUHU_QA_CASE_STAGE !== stage
  )
    throw Error("unexpected A04 fixed group");
  const r = reportFiles(root, stage);
  if (Object.values(r).some((f) => fs.existsSync(f))) throw Error("stale A04 private output");
  const childEnv = { ...e, HUHU_QA_CASE_GROUP: key, HUHU_QA_VITEST_RECEIPT: r.independent };
  let collectExit = null,
    runExit = null,
    build = null;
  if (group.kind === "vitest") {
    collectExit = processCall(
      process.execPath,
      [program.vitest, "list", ...group.files, "--maxWorkers=1", "--minWorkers=1", "--json=" + r.collect],
      product,
      childEnv,
    );
    if (collectExit === 0) {
      runExit = processCall(
        process.execPath,
        [
          program.vitest,
          "run",
          ...group.files,
          "--maxWorkers=1",
          "--minWorkers=1",
          "--reporter=default",
          "--reporter=json",
          "--reporter=" + self,
          "--outputFile.json=" + r.raw,
        ],
        product,
        childEnv,
      );
    }
  } else { throw Error("native execution outside source-only qualification"); }
  writeNew(r.execution, {
    protocol: 1,
    product: bound.productSource,
    platform: h,
    stage,
    key,
    collectExit,
    runExit,
    build,
    runner: { vitest: program.v, playwright: program.pw },
    raw: fs.existsSync(r.raw) ? hash(fs.readFileSync(r.raw)) : null,
    collection: fs.existsSync(r.collect) ? hash(fs.readFileSync(r.collect)) : null,
    independent: fs.existsSync(r.independent) ? hash(fs.readFileSync(r.independent)) : null,
  });
  process.exitCode = collectExit !== null && collectExit !== 0 ? collectExit : (runExit ?? 125);
}
// Preserve the proven independent Vitest reporter: actual registered modules,
// both official completion callbacks and the actual unhandled error state.
export default class A04UnhandledReporter {
  onInit(ctx) {
    if (this.ctx) throw Error("duplicate A04 reporter");
    this.ctx = ctx;
  }
  onFinished(files, errors) {
    if (this.finished || !Array.isArray(files) || !Array.isArray(errors)) throw Error("unverified Vitest onFinished");
    const { e, product } = exactContext(),
      g = bound.groups[e.HUHU_QA_CASE_GROUP];
    if (!g || g.kind !== "vitest") throw Error("unknown A04 report group");
    this.finished = {
      fileCount: files.length,
      errors: errors.length,
      fileVerified: equal(
        files.map((file) => fileName(file.filepath, g.files, product)),
        g.files,
      ),
    };
    this.writeIfComplete();
  }
  onTestRunEnd(modules, errors, state) {
    if (
      this.ended ||
      !Array.isArray(modules) ||
      !Array.isArray(errors) ||
      !["passed", "failed", "interrupted"].includes(state)
    )
      throw Error("unverified Vitest run end");
    this.ended = { moduleCount: modules.length, errors: errors.length, state };
    this.writeIfComplete();
  }
  writeIfComplete() {
    if (!this.finished || !this.ended) return;
    const { e, h, root, product } = exactContext(),
      g = bound.groups[e.HUHU_QA_CASE_GROUP],
      stage = e.HUHU_QA_CASE_STAGE;
    const errors = this.ctx?.state?.getUnhandledErrors(),
      dest = e.HUHU_QA_VITEST_RECEIPT;
    if (
      !g ||
      g.kind !== "vitest" ||
      stage !== stageName(e.HUHU_QA_CASE_GROUP, g) ||
      !Array.isArray(errors) ||
      dest !== reportFiles(root, stage).independent ||
      installed(product).v !== "3.2.7"
    )
      throw Error("independent A04 report binding failure");
    writeNew(dest, {
      protocol: 1,
      version: "3.2.7",
      platform: h,
      stage,
      product: bound.productSource,
      finished: this.finished,
      ended: this.ended,
      stateErrors: errors.length,
    });
  }
}
function a22Diagnostic(value) {
  const raw = stripVTControlCharacters(JSON.stringify(value ?? []));
  const ledger =
    /\bA04_LEDGER_LIST_DIAGNOSTIC (http|capability) (INVALID_INPUT|NOT_FOUND|VERSION_CONFLICT|READ_ONLY_VAULT|PLUGIN_DISABLED|CAPABILITY_NOT_FOUND|CAPABILITY_NOT_EXPOSED|PERMISSION_DENIED|ENGINE_CLOSING|INTERNAL)\b/.exec(
      raw,
    );
  if (ledger) return { area: "ledger.books.list", source: ledger[1], code: ledger[2] };
  const other =
    /\bA04_LEDGER_LIST_DIAGNOSTIC (renderer|transport|response-json|result-schema|unclassified) OTHER\b/.exec(raw);
  if (other) return { area: "ledger.books.list", source: other[1], code: "OTHER" };
  const manifest =
    /\bA04_MANIFEST_SETUP_DIAGNOSTIC (start|vite-import|vite-config|environment-create|environment-init|engine-registry|ui-registry|workbench-store|desktop-config|ui-construct|manifest-inventory|environment-close) (ERR_MODULE_NOT_FOUND|MODULE_NOT_FOUND|ERR_DLOPEN_FAILED|EACCES|EPERM|ENOENT|ERR_UNKNOWN_FILE_EXTENSION|MODULE_RESOLUTION|SYNTAX|TIMEOUT|OTHER)\b/.exec(
      raw,
    );
  if (manifest) return { area: "manifest-setup", source: manifest[1], code: manifest[2] };
  const mcp =
    /\bA04_MCP_SAVE_DIAGNOSTIC (conflict|unconfirmed|other-alert|saved|disabled|no-status|unavailable) (expected|seeded|earlier|later|unknown) (yes|no|unknown) (yes|no|unknown)\b/.exec(
      raw,
    );
  if (mcp)
    return { area: "mcp-host-save", source: mcp[1], revision: mcp[2], knowledgePresent: mcp[3], sshPresent: mcp[4] };
  const ledgerDisable =
    /\bA04_LEDGER_NOTES_DISABLE_DIAGNOSTIC (missing|failed|inactive-on|inactive-off|active-on|other) (missing|failed|inactive-on|inactive-off|active-on|other|unknown) (available|missing|notes-disabled|unknown) (disabled|unavailable-dialog|unavailable|directory|loading|no-status)(?=$|[\s"\\])/.exec(
      raw,
    );
  if (ledgerDisable)
    return {
      area: "ledger-notes-disable",
      desktopState: ledgerDisable[1],
      webState: ledgerDisable[2],
      ownerRow: ledgerDisable[3],
      ui: ledgerDisable[4],
    };
  const toggle =
    /\bA04_MCP_TOOL_TOGGLE_DIAGNOSTIC (pending|disabled|enabled|unavailable) (yes|no|unknown) (expected|host-saved|earlier|later|unknown) (yes|no|absent|unknown) (yes|no|unknown) (yes|no|unknown)(?=$|[\s"\\])/.exec(
      raw,
    );
  if (toggle)
    return {
      area: "mcp-tool-toggle",
      ui: toggle[1],
      checked: toggle[2],
      revision: toggle[3],
      choice: toggle[4],
      knowledgePresent: toggle[5],
      sshPresent: toggle[6],
    };
  return null;
}
// Only record fixed classes in the original two ordinary Windows receive files.
export function ordinaryScopeDiagnostic(file, value) {
  const observed = stripVTControlCharacters(JSON.stringify(value ?? []));
  if (file === "tests/e2e/workflows/versioning-explicit-scope.spec.ts") {
    const send =
      /\bA04_SCOPE_SEND_DIAGNOSTIC (confirmed|not-sent|unknown|sending|refreshing|no-original|other-alert|absent|unavailable) (confirmed|not-sent|unknown|absent|invalid|unavailable) (matches|mismatch|unknown) (initial|other-prior|unknown) (absent|invalid|candidate|prior|present-unbound|different|unavailable) (NONE|RESULT_SCHEMA|INVALID_INPUT|NOT_FOUND|VERSION_CONFLICT|READ_ONLY_VAULT|PLUGIN_DISABLED|CAPABILITY_NOT_FOUND|CAPABILITY_NOT_EXPOSED|PERMISSION_DENIED|ENGINE_CLOSING|INTERNAL|OTHER)(?=$|[\s"\\])/.exec(
        observed,
      );
    return send
      ? {
          area: "scope-native-send",
          ui: send[1],
          receiptPhase: send[2],
          binding: send[3],
          expected: send[4],
          tip: send[5],
          code: send[6],
        }
      : null;
  }
  if (file === "plugins/versioning/test/sync-scope-receive-session.test.ts") {
    const receive =
      /\bA04_SCOPE_RECEIVE_SESSION_DIAGNOSTIC (fixture|first-publish|first-preview|first-book|cancel|second-preview|second-publish|final-observation) (INVALID_INPUT|VERSION_CONFLICT|INTERNAL|NOT_FOUND|GIT_OFFLINE|GIT_AUTH_FAILED|GIT_NOT_REPOSITORY|PERMISSION_DENIED|READ_ONLY_VAULT|CAPABILITY_NOT_FOUND|CAPABILITY_NOT_EXPOSED|EBUSY|EPERM|EACCES|ENOENT|ENOSPC|ENOTEMPTY|ETIMEDOUT|ASSERTION|SCHEMA|OTHER) (unknown|unclassified) (unknown|initial|previous) (proposed|not-proposed) (absent|invalid|candidate|prior|present-unbound|different|unavailable) (not-started|not-confirmed|confirmed) (none|list-ok|list-error|fetch-ok|fetch-error|push-ok|push-error|other-ok|other-error) (NONE|INVALID_INPUT|VERSION_CONFLICT|INTERNAL|NOT_FOUND|GIT_OFFLINE|GIT_AUTH_FAILED|GIT_NOT_REPOSITORY|PERMISSION_DENIED|READ_ONLY_VAULT|CAPABILITY_NOT_FOUND|CAPABILITY_NOT_EXPOSED|EBUSY|EPERM|EACCES|ENOENT|ENOSPC|ENOTEMPTY|ETIMEDOUT|ASSERTION|SCHEMA|OTHER)(?=$|[\s"\\])/.exec(
        observed,
      );
    if (receive)
      return {
        area: "scope-receive-session",
        phase: receive[1],
        code: receive[2],
        outcome: receive[3],
        expected: receive[4],
        proposed: receive[5],
        tip: receive[6],
        confirmedReceipt: receive[7],
        transport: receive[8],
        transportCode: receive[9],
      };
  }
  if (
    ![
      "plugins/versioning/test/sync-scope-receive-session.test.ts",
      "plugins/versioning/test/sync-scope-snapshot.test.ts",
    ].includes(file)
  )
    return null;
  const raw = stripVTControlCharacters(JSON.stringify(value ?? []));
  for (const [message, code] of [
    ["Git 命令超时", "GIT_TIMEOUT"],
    ["Git 远端操作失败", "GIT_REMOTE_OPERATION"],
    ["无法连接 Git 远端", "GIT_OFFLINE"],
    ["Git 远端认证失败", "GIT_AUTH_FAILED"],
    ["没有找到 git", "GIT_MISSING"],
    ["此 Vault 不是 Git 仓库", "GIT_NOT_REPOSITORY"],
  ])
    if (raw.includes("Error: " + message)) return { area: "scope-receive-ordinary", source: "fixed-message", code };
  const errno = /(?:Error: |SystemError: )(EBUSY|EPERM|EACCES|ENOENT|ENOSPC):/.exec(raw);
  return errno ? { area: "scope-receive-ordinary", source: "errno", code: errno[1] } : null;
}
function safeFailure(caseValue, file, product, fallback = null) {
  const raw = stripVTControlCharacters(JSON.stringify(caseValue ?? [])).replaceAll("\\\\", "/");
  const escaped = file.replace(/[.*+?^$(){}|[\]\\]/g, "\\$&");
  const m = new RegExp(escaped + ":(\\d+):(\\d+)").exec(raw);
  const max = fs.readFileSync(path.join(product, file), "utf8").split(/\r?\n/).length;
  const line = m ? Number(m[1]) : null;
  const kind = /TimeoutError|timed out|test timeout/i.test(raw)
    ? "timeout"
    : /Cannot find module|ERR_MODULE_NOT_FOUND|Failed to load url/i.test(raw)
      ? "missing-module"
      : /AssertionError|expect\(/i.test(raw)
        ? "assertion"
        : /\bEBUSY\b/.test(raw)
          ? "busy"
          : /\bENOSPC\b/.test(raw)
            ? "no-space"
            : "other";
  return {
    file,
    sourceLine: Number.isSafeInteger(line) && line > 0 && line <= max ? line : null,
    declaredTestLine: Number.isSafeInteger(fallback) && fallback > 0 && fallback <= max ? fallback : null,
    kind,
    diagnostic: a22Diagnostic(caseValue) ?? ordinaryScopeDiagnostic(file, caseValue),
  };
}
function exactSkip(allowed) {
  return Object.entries(allowed ?? {}).flatMap(([file, titles]) => titles.map((title) => id(file, title)));
}
function counts(cases) {
  return {
    registered: cases.length,
    passed: cases.filter((x) => x.status === "passed").length,
    skipped: cases.filter((x) => skipped(x.status)).length,
    failed: cases.filter((x) => x.status === "failed").length,
    todo: cases.filter((x) => x.status === "todo").length,
  };
}
function grouped(cases) {
  const files = {};
  for (const c of cases) {
    const f = (files[c.file] ??= { registered: 0, passed: 0, skipped: 0, failed: 0, todo: 0 });
    f.registered++;
    if (c.status === "passed") f.passed++;
    if (skipped(c.status)) f.skipped++;
    if (c.status === "failed") f.failed++;
    if (c.status === "todo") f.todo++;
  }
  return files;
}
const versionActionFile = "tests/e2e/workflows/versioning-ux11.spec.ts";
const versionActionType = "huhu-ux11-before-action-v1";
const versionActionTitles = Object.freeze({
  "597ab15c9b59fbd2b6658f14f2a06dea51c18a2a7881377c4f39d2a3109cb602": "history",
  "1c25a75fd2a59e9aeca2b66886cdca5996b4311d51faea59ed17a53f2328372a": "refresh",
});
const versionActionTime = ["under-2s", "2-10s", "10-30s", "30-50s", "50-60s", "60-80s", "80s-plus"];
const versionActionHit = ["ready", "covered-or-clipped", "offscreen", "hidden", "unavailable"];
function actionMarker(annotations) {
  // An omitted representation is allowed; a present, conflicting or
  // malformed representation cannot certify a unique pre-action snapshot.
  if (annotations === undefined) return { absent: true };
  if (!Array.isArray(annotations) || annotations.length > 64) return null;
  let marker;
  for (const item of annotations) {
    if (!item || typeof item !== "object" || Array.isArray(item)) return null;
    if (item.type !== versionActionType) continue;
    if (marker !== undefined || typeof item.description !== "string" || item.description.length > 192) return null;
    marker = item.description;
  }
  return { absent: false, marker };
}
function versionActionObservation(file, title, test, attempts) {
  // Diagnostics are optional. Failure still fails on incomplete or bad
  // evidence, and private annotation content is never copied into a report.
  try {
    if (file !== versionActionFile || !Object.hasOwn(versionActionTitles, hash(title))) return undefined;
    if (
      test?.status !== "unexpected" ||
      test.expectedStatus !== "passed" ||
      !Array.isArray(attempts) ||
      attempts.length !== 1
    )
      return undefined;
    const attempt = attempts[0];
    if (!attempt || !["failed", "timedOut"].includes(attempt.status)) return undefined;
    const errors = attempt.errors;
    if (errors === undefined) {
      if (!attempt.error || typeof attempt.error !== "object" || Array.isArray(attempt.error)) return undefined;
    } else if (
      !Array.isArray(errors) ||
      errors.length !== 1 ||
      !errors[0] ||
      typeof errors[0] !== "object" ||
      Array.isArray(errors[0])
    )
      return undefined;
    const onTest = actionMarker(test.annotations),
      onAttempt = actionMarker(attempt.annotations);
    if (!onTest || !onAttempt) return undefined;
    if (!onTest.absent && !onAttempt.absent && onTest.marker !== onAttempt.marker) return undefined;
    const marker = onTest.marker ?? onAttempt.marker;
    if (marker === undefined) return undefined;
    const fields = marker.split("|");
    if (fields.length !== 7) return undefined;
    const [point, time, a, b, c, d, e] = fields;
    if (point !== versionActionTitles[hash(title)] || !versionActionTime.includes(time)) return undefined;
    if (point === "history") {
      if (
        !["query", "other", "missing", "multiple", "unavailable"].includes(a) ||
        !["open", "closed", "unmounted", "inert", "unavailable"].includes(b) ||
        !["none", "some", "unavailable"].includes(c) ||
        !["exact", "separator-only", "absent", "multiple", "unavailable"].includes(d) ||
        !versionActionHit.includes(e)
      )
        return undefined;
      return { protocol: 1, point, time, query: a, popup: b, options: c, target: d, hit: e };
    }
    if (point === "refresh") {
      if (
        !["split", "stack-open", "stack-closed", "unavailable"].includes(a) ||
        !["live", "inert", "hidden", "missing", "unavailable"].includes(b) ||
        !["enabled", "busy", "disabled", "absent", "multiple", "unavailable"].includes(c) ||
        !versionActionHit.includes(d) ||
        !["worktree", "staged", "graph", "other", "unavailable"].includes(e)
      )
        return undefined;
      return { protocol: 1, point, time, layout: a, master: b, button: c, hit: d, area: e };
    }
    return undefined;
  } catch {
    // No annotation decoder error may replace the actual test verdict.
    return undefined;
  }
}
function redact(cases, product) {
  const seen = new Set(),
    duplicates = new Set();
  for (const c of cases) {
    const identity = id(c.file, c.title);
    if (seen.has(identity)) duplicates.add(identity);
    seen.add(identity);
  }
  return cases.map((c) => ({
    file: c.file,
    titleId: hash(c.title),
    status: knownStatus(c.status) ? c.status : "unknown",
    ...(c.status === "failed" ? { failure: safeFailure(c.errors, c.file, product, c.line) } : {}),
    ...(c.status === "failed" && c.beforeAction && !duplicates.has(id(c.file, c.title))
      ? { beforeAction: c.beforeAction }
      : {}),
  }));
}
export function verifyVitest(g, product, collection, result, independent, execution, h, exit) {
  if (!Array.isArray(collection) || !collection.length || !Array.isArray(result.testResults))
    throw Error("missing official Vitest inventory");
  const collected = collection.map((c) => {
    if (typeof c.name !== "string") throw Error("invalid Vitest collection identity");
    return id(fileName(c.file, g.files, product), c.name);
  });
  const files = [],
    cases = [],
    suiteDiagnostics = [];
  for (const f of result.testResults) {
    const file = fileName(f.name, g.files, product);
    if (!Array.isArray(f.assertionResults) || !f.assertionResults.length || files.includes(file))
      throw Error("missing or duplicate actual Vitest file");
    files.push(file);
    const diagnostic = a22Diagnostic(f.message);
    if (diagnostic) suiteDiagnostics.push({ file, diagnostic });
    for (const c of f.assertionResults) {
      if (
        typeof c.title !== "string" ||
        !Array.isArray(c.ancestorTitles) ||
        !c.ancestorTitles.every((t) => typeof t === "string")
      )
        throw Error("invalid actual Vitest identity");
      const title = [...c.ancestorTitles, c.title].join(" > ");
      cases.push({ file, title, status: c.status, errors: c.failureMessages });
    }
  }
  const actual = cases.map((c) => id(c.file, c.title)),
    passInventory = cases.filter((c) => !skipped(c.status)).map((c) => id(c.file, c.title));
  const skips = cases.filter((c) => skipped(c.status)).map((c) => id(c.file, c.title));
  const exactAllowed = exactSkip(g.allowedSkips),
    c = counts(cases),
    byFile = grouped(cases);
  const inventoryComplete =
    equal(files, g.files) &&
    (equal(collected, actual) ||
      (exactAllowed.length > 0 && equal(skips, exactAllowed) && equal(collected, passInventory))) &&
    equal(skips, exactAllowed) &&
    Object.entries(g.static_exact_counts ?? {}).every(([f, n]) => byFile[f]?.registered === n);
  const clean =
    independent.protocol === 1 &&
    independent.version === "3.2.7" &&
    independent.platform === h &&
    independent.stage === execution.stage &&
    independent.product === bound.productSource &&
    independent.finished?.fileCount === g.files.length &&
    independent.finished.fileVerified === true &&
    independent.ended?.moduleCount === g.files.length &&
    independent.ended.state === (exit === 0 ? "passed" : "failed") &&
    [independent.finished.errors, independent.ended.errors, independent.stateErrors].every((n) => n === 0);
  const aggregates =
    result.numTotalTests === c.registered &&
    result.numPassedTests === c.passed &&
    result.numFailedTests === c.failed &&
    result.numPendingTests === c.skipped &&
    result.numTodoTests === c.todo &&
    result.numPendingTestSuites === 0;
  const passed =
    execution.collectExit === 0 &&
    execution.runExit === exit &&
    exit === 0 &&
    result.success === true &&
    inventoryComplete &&
    clean &&
    aggregates &&
    c.failed === 0 &&
    c.todo === 0 &&
    c.registered === c.passed + c.skipped &&
    new Set(actual).size === actual.length && new Set(collected).size === collected.length &&
    cases.every((x) => knownStatus(x.status)) &&
    result.numFailedTestSuites === 0 &&
    result.testResults.every((f) => f.status === "passed") &&
    cases.every((x) => !x.errors?.length);
  return {
    verdict: passed ? "passed" : "incomplete",
    reason: passed ? null : "actual Vitest exit, exact collection, original skip inventory or reporter did not qualify",
    counts: c,
    files: byFile,
    exactInventory: inventoryComplete,
    independentZeroUnhandled: clean,
    expectedSkipped: exactAllowed.length,
    suiteDiagnostics,
    cases: redact(cases, product),
    caseMultisetSha256: hash(JSON.stringify(actual.sort())),
  };
}
export function verifyPlaywright(g, product, result, execution, h, exit) {
  const expected = Object.entries(g.titles).flatMap(([f, titles]) => titles.map((title) => id(f, title)));
  const allowed = exactSkip(g.allowedSkipsByHost?.[h]),
    cases = [],
    suites = [...(result.suites ?? [])];
  let oneAttempt = true;
  while (suites.length) {
    const suite = suites.pop();
    suites.push(...(suite.suites ?? []));
    for (const spec of suite.specs ?? []) {
      const file = fileName(spec.file ?? suite.file, g.files, product, true);
      if (typeof spec.title !== "string" || !Array.isArray(spec.tests) || spec.tests.length !== 1)
        throw Error("unexpected Playwright project or test identity");
      const test = spec.tests[0],
        attempts = test.results ?? [],
        a = attempts[0];
      if (attempts.length !== 1 || !a) oneAttempt = false;
      const isSkip = test.status === "skipped" && a?.status === "skipped" && test.expectedStatus === "skipped";
      const isPass = test.status === "expected" && a?.status === "passed" && test.expectedStatus === "passed";
      const beforeAction =
        !isSkip &&
        !isPass &&
        exit !== 0 &&
        execution.runExit === exit &&
        execution.collectExit === null &&
        expected.filter((identity) => identity === id(file, spec.title)).length === 1 &&
        Array.isArray(result.errors) &&
        result.errors.length === 0
          ? versionActionObservation(file, spec.title, test, attempts)
          : undefined;
      cases.push({
        file,
        title: spec.title,
        status: isSkip ? "skipped" : isPass ? "passed" : "failed",
        errors: a?.errors ?? a?.error,
        line: spec.line,
        ...(beforeAction ? { beforeAction } : {}),
      });
    }
  }
  const actual = cases.map((x) => id(x.file, x.title)),
    observed = cases.filter((c) => skipped(c.status)).map((c) => id(c.file, c.title));
  const c = counts(cases),
    stats = result.stats ?? {};
  const inventoryComplete =
    equal(actual, expected) && equal(observed, allowed) && new Set(actual).size === actual.length;
  const passed =
    execution.runExit === exit &&
    execution.collectExit === null &&
    exit === 0 &&
    oneAttempt &&
    inventoryComplete &&
    Array.isArray(result.errors) &&
    result.errors.length === 0 &&
    stats.expected === c.passed &&
    stats.skipped === c.skipped &&
    stats.unexpected === 0 &&
    stats.flaky === 0 &&
    c.failed === 0 &&
    c.todo === 0 &&
    c.registered === c.passed + c.skipped;
  return {
    verdict: passed ? "passed" : "incomplete",
    reason: passed
      ? null
      : "actual Playwright exit, original exact identity, expected host skips or one-attempt evidence did not qualify",
    counts: c,
    files: grouped(cases),
    exactInventory: inventoryComplete,
    expectedSkipped: allowed.length,
    cases: redact(cases, product),
    caseMultisetSha256: hash(JSON.stringify(actual.sort())),
  };
}
export function summarizeStage(stage, exit, product, sha, h) {
  const r = reportFiles(process.env.HUHU_QA_REPORT_DIR, stage.name),
    g = bound.groups[stage.key],
    execution = privateJson(r.execution);
  if (
    !g ||
    execution.protocol !== 1 ||
    execution.product !== sha ||
    execution.platform !== h ||
    execution.stage !== stage.name ||
    execution.key !== stage.key ||
    execution.runner?.vitest !== "3.2.7" ||
    execution.runner?.playwright !== "1.65.0" ||
    execution.raw !== hash(fs.readFileSync(r.raw))
  )
    throw Error("private execution receipt does not bind official report");
  let summary;
  if (g.kind === "vitest") {
    if (
      execution.collection !== hash(fs.readFileSync(r.collect)) ||
      execution.independent !== hash(fs.readFileSync(r.independent))
    )
      throw Error("collection or independent raw receipt digest differs");
    summary = verifyVitest(
      g,
      product,
      privateJson(r.collect),
      privateJson(r.raw),
      privateJson(r.independent),
      execution,
      h,
      exit,
    );
    const log = path.join(process.env.HUHU_QA_REPORT_DIR, stage.name + ".log");
    if (
      fs.statSync(log).size > 64 * 1024 * 1024 ||
      /Unhandled Errors|Unhandled Rejection|Uncaught Exception|Unhandled Reporter Error|Vitest caught \d+ unhandled error/i.test(
        stripVTControlCharacters(fs.readFileSync(log, "utf8")),
      )
    ) {
      summary = {
        ...summary,
        independentZeroUnhandled: false,
        verdict: "incomplete",
        reason: "independent unhandled-error log did not qualify",
      };
    }
  } else {
    const actual = buildInfo(product);
    if (execution.build?.commit !== actual.commit || execution.build?.version !== actual.version || execution.build?.webIndexSha256 !== actual.webIndexSha256)
      throw Error("native build binding differs");
    summary = verifyPlaywright(g, product, privateJson(r.raw), execution, h, exit);
  }
  return {
    ...summary,
    product: sha,
    platform: h,
    stage: stage.name,
    officialReportSha256: execution.raw,
    collectionSha256: execution.collection ?? null,
    independentSha256: execution.independent ?? null,
    nativeBuild: execution.build,
  };
}
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(self))
  try {
    runCli();
  } catch (error) {
    console.error("A04 guard blocked: " + guardFailureCode(error));
    process.exitCode = 125;
  }

export function verifyFormatSupply(rows,expected,allow) {
  const files=Object.keys(expected);
  if(!Array.isArray(rows)||rows.length!==files.length||new Set(rows.map(r=>r.file)).size!==files.length||
    !equal(rows.map(r=>r.file),files)||!Array.isArray(allow)||new Set(allow).size!==allow.length||!allow.every(p=>Object.hasOwn(expected,p)))
    throw Error("invalid exact format supply inventory");
  for(const row of rows) {
    const old=expected[row.file];
    if(row.before!==old.sha256||row.beforeBytes!==old.bytes||!Number.isSafeInteger(row.afterBytes)||row.afterBytes<=0||
      !/^[a-f0-9]{64}$/.test(row.after)||row.idempotent!==true||row.changed!==(row.before!==row.after))
      throw Error("invalid exact format projection receipt");
  }
  const changes=rows.filter(r=>r.changed).map(r=>r.file);
  return {qualified:changes.every(f=>allow.includes(f)),changes:changes.sort(),unapproved:changes.filter(f=>!allow.includes(f)).sort()};
}
function produceFormatProposals(root,product){
  const expected=bound.changedSources,allow=bound.sourceQualification.formatSupplyPaths;
  if(Object.keys(expected).length!==13||allow.length!==9||bound.sourceQualification.oxfmtVersion!=="0.78.0")
    throw Error("invalid locked format projection inventory");
  const version=JSON.parse(fs.readFileSync(path.join(product,"node_modules/oxfmt/package.json"),"utf8")).version;
  if(version!==bound.sourceQualification.oxfmtVersion)throw Error("actual locked formatter version differs");
  const formatter=path.join(product,"node_modules/oxfmt/bin/oxfmt");
  const items=[];
  // Exact original stdin contract from scripts/check-ui-authors.mjs. Never use
  // --write or mutate the detached checkout; no unapproved source bytes upload.
  for(const p of Object.keys(expected).sort()){
    const f=path.join(product,p),stat=fs.lstatSync(f);
    if(!stat.isFile()||fs.realpathSync.native(f)!==f||stat.size>2*1024*1024)throw Error("invalid exact format source path");
    const original=fs.readFileSync(f);
    const format=(input)=>{
      const r=spawnSync(process.execPath,[formatter,"--stdin-filepath",p],{cwd:product,input,maxBuffer:4*1024*1024});
      if(r.error||r.signal||r.status!==0||!Buffer.isBuffer(r.stdout)||!r.stdout.length)throw Error("actual locked format projection unavailable");
      return r.stdout;
    };
    const canonical=format(original),again=format(canonical);
    const row={file:p,before:hash(original),after:hash(canonical),beforeBytes:original.length,afterBytes:canonical.length,changed:!canonical.equals(original),idempotent:canonical.equals(again)};
    items.push({row,canonical});
  }
  const rows=items.map(x=>x.row),verdict=verifyFormatSupply(rows,expected,allow);
  const target=path.join(root,"public","format-proposals");
  fs.mkdirSync(target,{mode:0o700});
  if(verdict.qualified)for(const x of items)if(x.row.changed){
    const f=path.join(target,x.row.file);
    fs.mkdirSync(path.dirname(f),{recursive:true,mode:0o700});
    fs.writeFileSync(f,x.canonical,{flag:"wx",mode:0o600});
  }
  writeNew(path.join(target,"index.json"),{protocol:1,source:bound.productSource,sourceTree:bound.productTree,version,applied:false,formatGateIndependent:true,expectedAllowlist:allow,...verdict,files:rows,sourceFilesPublished:verdict.qualified?verdict.changes:[]});
  return verdict.qualified?0:1;
}
export function verifyControlTapText(raw,names,code){
 const lines=raw.split(/\r?\n/);
const expectedCounts={tests:names.length,suites:0,pass:names.length,fail:0,cancelled:0,skipped:0,todo:0};
const counts=Object.fromEntries(Object.keys(expectedCounts).map(k=>[k,[]]));
const seen=names.map(()=>false);
let version=0, cursor=0, pending=null, plan=0, duration=0, valid=true;
for(const line of lines){
  if(line==="")continue;
  // Node 24's nested YAML timing/details are indented; they do not create a
  // top-level case/result or summary. The fixed stages are flat test files.
  if(/^[ \t]/.test(line)){
    if(/^[ \t]+(?:# Subtest:|(?:not )?ok \d+ - |\d+\.\.\d+)/.test(line))valid=false;
    continue;
  }
  if(line==="TAP version 13"){
    if(version!==0||cursor!==0||pending!==null||plan!==0)valid=false;
    version++;continue;
  }
  const header=/^# Subtest: (.+)$/.exec(line);
  if(header){
    if(version!==1||plan!==0||pending!==null||cursor>=names.length||header[1]!==names[cursor])valid=false;
    pending=header[1];continue;
  }
  const result=/^ok ([1-9]\d*) - (.+)$/.exec(line);
  if(result){
    if(version!==1||plan!==0||cursor>=names.length||pending===null||
       Number(result[1])!==cursor+1||result[2]!==names[cursor]||pending!==result[2]||seen[cursor])valid=false;
    else seen[cursor]=true;
    cursor++;pending=null;continue;
  }
  const planLine=/^1\.\.([1-9]\d*)$/.exec(line);
  if(planLine){
    if(version!==1||plan!==0||cursor!==names.length||pending!==null||Number(planLine[1])!==names.length)valid=false;
    plan++;continue;
  }
  const total=/^# (tests|suites|pass|fail|cancelled|skipped|todo) (0|[1-9]\d*)$/.exec(line);
  if(total){
    if(plan!==1||duration!==0||counts[total[1]].length!==0)valid=false;
    counts[total[1]].push(Number(total[2]));continue;
  }
  const elapsed=/^# duration_ms (\d+(?:\.\d+)?)$/.exec(line);
  if(elapsed){
    if(plan!==1||duration!==0||!Number.isFinite(Number(elapsed[1]))||
       Object.values(counts).some(list=>list.length!==1))valid=false;
    duration++;continue;
  }
  // Unexpected top-level registration/outcome/directive or malformed total.
  valid=false;
}
const count=k=>counts[k].length===1?counts[k][0]:null;
const ok=code===0&&valid&&version===1&&plan===1&&duration===1&&cursor===names.length&&pending===null&&
  seen.every(Boolean)&&Object.entries(expectedCounts).every(([key,value])=>count(key)===value);
 return {ok,count:count("tests"),passed:count("pass"),failed:count("fail"),skipped:count("skipped"),scope:"synthetic QA reporter controls; never product evidence"};
}
