// Scoped disposable Linux and Windows A12 storage native CI. No version, release, deployment, or whole-ticket acceptance.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { platformResources, reason as resourceReason, samplePlatformResources } from "./workbench-admission.mjs";
import { bound, cohorts, summarizeStorage } from "./workbench-storage-report.mjs";
const e=process.env, win=process.platform==="win32", platform=win?"win32":"linux";
const label=win?"windows-2022":"ubuntu-22.04";
const ref="refs/heads/qa/workbench-delivery-a12-storage-native-r5-20261225";
const b=bound.productSource,tree=bound.productTree,sourceTips=bound.sourceTips,productParents=bound.productParents;
const slash=v=>v.replaceAll("\\","/");
const sameWorktree=(a,b)=>win?slash(a).toLowerCase()===slash(b).toLowerCase():a===b;
const approved = [
  ".github/workflows/ci.yml",
  ".github/scripts/workbench-admission.mjs",
  ".github/scripts/workbench-owned-command.py",
  ".github/scripts/workbench-platform-probes.mjs",
  ".github/scripts/workbench-storage-report.mjs",
  ".github/scripts/workbench-owned-command.ps1",
  ".github/scripts/workbench-storage-scope.json",
].sort();
const qa = fs.realpathSync.native(process.cwd());
const fail = (message) => Object.assign(new Error(message), { admissionReason: message });
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const git = (cwd, ...args) => execFileSync("git", args, {
  cwd, encoding: "utf8", timeout: 15_000, stdio: ["ignore", "pipe", "pipe"],
}).trim().replace(/\r\n/g,"\n");
const clean = (cwd) => !git(cwd, "status", "--porcelain", "--untracked-files=normal");
const head = (cwd) => git(cwd, "rev-parse", "HEAD");
const changes = (left, right) => git(qa, "diff", "--name-only", "--no-renames", left, right).split("\n").filter(Boolean).sort();
function requirePaths(left, right, expected) {
  if (JSON.stringify(changes(left, right)) !== JSON.stringify([...expected].sort()))
    throw fail("pinned commit differs outside its exact allowed paths");
}
function parent(child, expected) {
  if (git(qa, "show", "-s", "--format=%P", child) !== expected)
    throw fail("pinned single-parent relation unverified");
}
const report = {
  purpose:"A12 original storage fault matrix, actual owned hard terminations and Windows physical handles, distinct receipts; not A24 or release", platform, label,
  productSource:b,productTree:tree,sourceTips,expectedInventory:bound.expectedCounts,
  candidate: e.GITHUB_SHA,
  ticketLabels:bound.ticketLabels,
  run: e.GITHUB_RUN_ID,
  attempt: e.GITHUB_RUN_ATTEMPT,
  thresholds: { startMemoryGiB: 10, startVolumeGiB: 40, stopMemoryGiB: 3, consecutiveLow: 2,
    stopVolumeGiB: 10, maximumUsedPercent: 85, maximumInodePercent: 90, sampleIntervalMs: 4000 },
  stages: [],
};
let own, publicDir, product, scratch, storeBase;
let hardStopped = false;
let interrupted = false;
let stopCurrent;
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => {
  hardStopped = true;
  interrupted = true;
  stopCurrent?.("runner interrupted");
});
function checkQa() {
  if (head(qa) !== e.GITHUB_SHA || !clean(qa))
    throw fail("QA checkout changed or contains non-ignored files");
}
function checkProduct(expected) {
  checkQa();
  const records = git(qa, "worktree", "list", "--porcelain").split(/\n\n/u);
  if (!records.some((record) => record.startsWith("worktree ")&&sameWorktree(record.split("\n")[0].slice("worktree ".length),qa)))
    throw fail("QA worktree registration unverified");
  if (!expected) {
    if (records.length !== 1 || fs.existsSync(product))
      throw fail("unexpected worktree count or product directory already exists");
    return;
  }
  if (records.length !== 2 ||
      !records.some((record) => {
        const lines = record.split("\n");
        return lines[0].startsWith("worktree ")&&sameWorktree(lines[0].slice("worktree ".length),product) && lines[1] === "HEAD " + expected && lines.includes("detached");
      }) ||
      fs.realpathSync.native(product) !== product || head(product) !== expected || !clean(product))
    throw fail("exact detached product worktree, SHA or clean tree unverified");
}
function validate() {
  const counts=bound.expectedCounts;
  if(bound.status!=="BOUND-REVIEWED"||bound.qualityInventoryReviewed!==true||![b,tree,...sourceTips,...productParents].every(v=>/^[a-f0-9]{40}$/.test(v))||bound.branch!==ref.slice("refs/heads/".length)||productParents.length!==1||
    cohorts.length!==10||new Set(cohorts.map(c=>c.key)).size!==10||cohorts.some(c=>!/^[a-z-]+$/.test(c.key)||!/^([a-z0-9_./-]+)\.test\.ts$/.test(c.file)||c.file.includes("..")||! /^[a-f0-9]{64}$/.test(c.hash)||!["full","selected"].includes(c.mode)||c.titles.length!==c.count||c.registeredTitles.length!==c.registeredCount||new Set(c.registeredTitles).size!==c.registeredCount||new Set(c.titles).size!==c.count||!c.titles.every(x=>c.registeredTitles.includes(x))||
    !["original-matrix","owned-hard-termination","windows-native-file-hold"].includes(c.kind))||
    !Array.isArray(bound.fixtures)||bound.fixtures.length!==11||bound.fixtures.some(f=>!/^([a-zA-Z0-9_./-]+)\.(mjs|ts)$/.test(f.file)||f.file.includes("..")||! /^[a-f0-9]{64}$/.test(f.sha256))||
    new Set(bound.fixtures.map(f=>f.file)).size!==11||bound.hardTerminationContract?.helper!=="tests/fixtures/owned-crash.ts"||
    !/^[a-f0-9]{64}$/.test(bound.hardTerminationContract?.sha256??"")||
    !bound.fixtures.some(f=>f.file===bound.hardTerminationContract.helper&&f.sha256===bound.hardTerminationContract.sha256)||
    bound.hardTerminationContract.requiredNativeSignal!=="SIGKILL"||
    bound.hardTerminationContract.requiresOwnedChildAtActualBoundary!==true||
    bound.hardTerminationContract.requiresStaleLeaseIdentityAndBytes!==true||
    bound.hardTerminationContract.qualifiesFromExactPassedBoundCaseOnly!==true||
    counts.originalMatrix!==35||counts.ownedHardTermination!==11||counts.windowsNativeFileHold!==5||counts.selected!==51||counts.registered!==87||counts.notSelectedByDesign!==36||
    cohorts.filter(c=>c.kind==="original-matrix").reduce((n,c)=>n+c.count,0)!==35||
    cohorts.filter(c=>c.kind==="owned-hard-termination").reduce((n,c)=>n+c.count,0)!==11||
    cohorts.filter(c=>c.kind==="windows-native-file-hold").reduce((n,c)=>n+c.count,0)!==5||
    counts.linux.passed!==46||counts.linux.platformSkipped!==5||counts.win32.passed!==51||counts.win32.platformSkipped!==0||
    Object.keys(bound.planJournalBoundaries??{}).length!==3||!cohorts.find(c=>c.key==="plan-crash")?.titles.every(t=>Object.hasOwn(bound.planJournalBoundaries,t))||
    new Set(Object.values(bound.planJournalBoundaries)).size!==3||
    !["actual-spilled-hot-rollback","actual-committed-transaction","actual-unspilled-nonhot-then-owner-write"].every(v=>Object.values(bound.planJournalBoundaries).includes(v)))
    throw fail("storage exact manifest and native host expectation invalid");
  if (
    e.GITHUB_ACTIONS !== "true" || e.GITHUB_EVENT_NAME !== "push" || e.GITHUB_REF !== ref ||
    e.GITHUB_REPOSITORY?.toLowerCase() !== "namewta/huhu" || e.RUNNER_ENVIRONMENT !== "github-hosted" ||
    !["linux","win32"].includes(process.platform) || process.arch !== "x64" || e.RUNNER_OS !== (win?"Windows":"Linux") || e.RUNNER_ARCH !== "X64" ||
    e.HUHU_ADMISSION_RUNNER_LABEL !== label || !e.ImageOS || !e.ImageVersion ||
    !/^[a-f0-9]{40}$/.test(e.GITHUB_SHA ?? "") || !/^\d+$/.test(e.GITHUB_RUN_ID ?? "") ||
    !/^\d+$/.test(e.GITHUB_RUN_ATTEMPT ?? "") || !path.isAbsolute(e.RUNNER_TEMP ?? "") ||
    fs.realpathSync.native(e.GITHUB_WORKSPACE) !== qa
  ) throw fail("exact hosted QA context unverified");
  checkQa();
  parent(e.GITHUB_SHA,b);
  requirePaths(b,e.GITHUB_SHA,approved);
  if(git(qa,"show","-s","--format=%T",b)!==tree||JSON.stringify(git(qa,"show","-s","--format=%P",b).split(" "))!==JSON.stringify(productParents))throw fail("exact integrated source tree and recorded parents differ");
  for(const tip of sourceTips)git(qa,"merge-base","--is-ancestor",tip,b);
  report.workflowOnlyPaths=approved;
  report.ancestry=[...sourceTips,b,e.GITHUB_SHA];
  report.runner = { platform, label, release: os.release(), imageOS: e.ImageOS, imageVersion: e.ImageVersion,
    node: process.version, sqlite: process.versions.sqlite };
}
function snapshotRoot() {
  const names = fs.readdirSync(own);
  const known = ["public", "preflight-native-tmp", "scratch", "product", "pnpm-store", "browsers"];
  return { entries: names.length, unknown: names.filter((name) => !known.includes(name)).length,
    public: names.includes("public"), preflightNativeTemp: names.includes("preflight-native-tmp"),
    runtimeScratch: names.includes("scratch"), product: names.includes("product"),
    store: names.includes("pnpm-store"), browsers: names.includes("browsers") };
}
function intactPreflightLayout() {
  const shape = snapshotRoot();
  report.ownedRootLayout = shape;
  if (shape.entries !== 2 || !shape.public || !shape.preflightNativeTemp || shape.unknown !== 0)
    throw fail("stale private data in owned run directory");
}
function initDirectory(mode) {
  const base = fs.realpathSync.native(e.RUNNER_TEMP);
  own = path.join(base, `huhu-a12-storage-native-r5-${e.GITHUB_RUN_ID}-${e.GITHUB_RUN_ATTEMPT}`);
  publicDir = path.join(own, "public");
  product = path.join(own, "product");
  scratch = path.join(own, "scratch");
  storeBase = path.join(own, "pnpm-store");
  // Native resource probes may use TMP during preflight. They cannot create
  // or reuse the future test scratch/store, and their files are never read,
  // uploaded, or used to establish runtime ownership.
  const nativeTemp = path.join(own, "preflight-native-tmp");
  if (mode === "--preflight") {
    fs.mkdirSync(own, { mode: 0o700 });
    fs.mkdirSync(publicDir, { mode: 0o700 });
    fs.mkdirSync(nativeTemp, { mode: 0o700 });
  }
  for (const directory of [own, publicDir, nativeTemp]) {
    if (!fs.lstatSync(directory).isDirectory() || fs.realpathSync.native(directory) !== directory)
      throw fail("owned output directory is not canonical");
  }
  intactPreflightLayout();
  if (mode === "--run") {
    const prior = JSON.parse(fs.readFileSync(path.join(publicDir, "summary.json"), "utf8"));
    if (prior.candidate !== e.GITHUB_SHA || prior.run !== e.GITHUB_RUN_ID || prior.attempt !== e.GITHUB_RUN_ATTEMPT ||
        prior.status !== "initial admission passed; not verification")
      throw fail("initial admission record unverified for this run");
    fs.mkdirSync(scratch, { mode: 0o700 });
    fs.mkdirSync(storeBase, { mode: 0o700 });
  }
  e.HUHU_QA_REPORT_DIR = own;
  e.HUHU_QA_PUBLIC_DIR = publicDir;
  e.HUHU_QA_PRODUCT_DIR = product;
  e.HUHU_QA_SCRATCH_DIR = scratch;
  e.npm_config_store_dir = storeBase;
  const temp = mode === "--preflight" ? nativeTemp : scratch;
  e.TMPDIR = temp;
  e.TMP = temp;
  e.TEMP = temp;
  e.PLAYWRIGHT_BROWSERS_PATH = path.join(own,"browsers");
  checkProduct(null);
}
const writePublic = (name, value) => fs.writeFileSync(path.join(publicDir, name), JSON.stringify(value, null, 2) + "\n");
const persist = () => writePublic("summary.json", report);
// Admission keeps exact canonical paths privately for periodic comparison. The
// artifact includes role names, device/accounting counters, not absolute paths.
function redactAdmission(sample) {
  return {
    ...sample,
    volumes: {
      ...sample.volumes,
      observed: sample.volumes.observed.map((volume) => ({
        ...volume,
        paths: volume.paths.map(({ resolvedParent: _privatePath, ...row }) => row),
      })),
    },
  };
}
function admission(name) {
  const sample = platformResources();
  writePublic(name + "-admission.json", redactAdmission(sample));
  if (!sample.qualified) throw fail("actual initial resource floor not established");
  return sample;
}
const initialFloor = (sample) => sample.availableGiB >= 10 && sample.diskQualified &&
  sample.volumes.every((volume) => volume.freeGiB >= 40);
const sameOom = (before, after) => {
  const keys = Object.keys(before);
  return keys.length === Object.keys(after).length && keys.every((key) => before[key] === after[key]);
};
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const safeToken = (token) => /^[A-Za-z0-9_./:,@=+-]+$/.test(token);
const linuxOutcomes = new Set([
  "child-exit", "stop-requested", "cgroup-changed", "live-descendant", "drain-unconfirmed",
  "interrupted-before-launch", "setup-failed", "supervision-error", "late-descendant",
]);
function readReceipt(file, exit) {
  const value = JSON.parse(fs.readFileSync(file, "utf8"));
  if (value.protocol !== 1 || !linuxOutcomes.has(value.outcome) || value.exitCode !== exit?.code ||
      !Number.isSafeInteger(value.reaped) || value.reaped < 0 ||
      typeof value.drained !== "boolean" ||
      (value.rootExitCode !== null && !Number.isSafeInteger(value.rootExitCode)) ||
      (value.outcome === "child-exit" &&
        (!value.drained || value.rootExitCode === null ||
          value.exitCode !== (value.rootExitCode < 0 ? 128 - value.rootExitCode : value.rootExitCode))) ||
      (value.outcome !== "child-exit" && value.exitCode !== 124 && value.exitCode !== 125))
    throw fail("owned Linux supervision and drain receipt unverified");
  return { outcome: value.outcome, rootExitCode: value.rootExitCode, exitCode: value.exitCode,
    reaped: value.reaped, drained: value.drained };
}
function stages() {
  const items=[];
  const add=(name,before,after,args,seconds,needs=[],extra={})=>items.push({name,before,after,args,seconds,needs,...extra});
  add("create-product",null,b,["git","worktree","add","--detach",slash(product),b],120);
  add("pnpm-version",b,b,["pnpm","--version"],60,["create-product"]);
  add("pnpm-store",b,b,["pnpm","store","path","--store-dir="+slash(storeBase)],60,["pnpm-version"]);
  add("frozen-install",b,b,["pnpm","install","--frozen-lockfile","--store-dir="+slash(storeBase)],40*60,["pnpm-store"]);
  const wrapper=slash(path.join(qa,".github/scripts/workbench-storage-report.mjs"));
  add("vitest-version",b,b,["node",wrapper,"--version"],60,["frozen-install"]);
  for(const c of cohorts){
    const name="unit-"+c.key;
    add(name,b,b,["node",wrapper,"--run",c.key],12*60,["frozen-install","vitest-version"],
      {cohort:c,privateReport:path.join(own,name+".json"),receiptFile:path.join(own,name+"-vitest-receipt.json")});
  }
  return items;
}
function configureStore(log) {
  const actual = fs.readFileSync(log, "utf8").trim();
  const relative = path.relative(storeBase, actual);
  if (!path.isAbsolute(actual) || /[\r\n]/.test(actual) || relative === ".." || relative.startsWith("../") ||
      path.isAbsolute(relative) || fs.realpathSync.native(storeBase) !== storeBase)
    throw fail("actual pnpm store not under owned store directory");
  e.HUHU_QA_PNPM_STORE_PATH = actual;
  report.dependencyStore = { owned: true, actualPathDigest: digest(actual) };
}
async function runStage(stage) {
  const record = {
    name: stage.name, ticketLabels:bound.ticketLabels[stage.name]??[], before: stage.before, expectedAfter: stage.after,
    selection: stage.cohort?.file ?? null,
    status: "not run", at: new Date().toISOString(),
  };
  report.stages.push(record);
  persist();
  if (hardStopped || interrupted) {
    record.reason = "hard stop or interruption";
    persist();
    return;
  }
  if(stage.needs?.some(n=>report.stages.find(v=>v.name===n)?.status!=="passed")){record.reason="failed prerequisite";persist();return;}
  const log = path.join(own, stage.name + ".log");
  const stopFile = path.join(own, stage.name + ".stop");
  const supervisorFile = path.join(own, stage.name + "-supervisor.json");
  const samples = path.join(publicDir, stage.name + "-resources.jsonl");
  const sampleRecord = (value, kind) => fs.appendFileSync(samples, JSON.stringify({ kind, at: new Date().toISOString(), ...value }) + "\n");
  let child, timer, killTimer, previous, preflight, exit, childError;
  let exited = false, reason, low = 0;
  const kill = (why) => {
    if (reason) return;
    reason = why;
    hardStopped = true;
    if (child?.pid && !exited) {
      try {
        fs.writeFileSync(stopFile, why, { flag: "wx" });
      } catch {
        // Parent death is covered by the existing Linux subreaper protocol.
        process.exit(1);
      }
      killTimer = setTimeout(() => {
        if (exited) return;
        record.status = "failed";
        record.reason = why;
        record.cleanup = "owned drain unconfirmed; hosted job teardown required";
        report.status = "incomplete";
        try { persist(); } finally { process.exit(1); }
      }, 7000);
    }
    sampleRecord({ reason: why }, "hard-stop");
  };
  try {
    checkProduct(stage.before);
    if (stage.before && report.lockfile &&
        digest(fs.readFileSync(path.join(product, "pnpm-lock.yaml"))) !== report.lockfile)
      throw fail("frozen product lockfile changed between revisions");
    if(stage.cohort){
      if(report.vitest!=="3.2.7"||JSON.parse(fs.readFileSync(path.join(product,"node_modules/vitest/package.json"),"utf8")).version!=="3.2.7"||
        fs.existsSync(stage.privateReport)||fs.existsSync(stage.receiptFile))throw fail("actual exact storage reporter or Vitest initialization unverified");
      record.testSourceSha256=digest(fs.readFileSync(path.join(product,stage.cohort.file)));
      if(record.testSourceSha256!==stage.cohort.hash||!bound.fixtures.every(f=>digest(fs.readFileSync(path.join(product,f.file)))===f.sha256))throw fail("bound actual storage fixture/test source changed");
    }
    if(!stage.args.every(safeToken))throw fail("unexpected owned command token");
    preflight = admission(stage.name);
    previous = samplePlatformResources(preflight);
    sampleRecord(previous, "before");
    if (!initialFloor(previous)) throw fail("immediate resource floor not established");
    const fd = fs.openSync(log, "wx");
    try {
      const env={...e,HUHU_QA_STOP_FILE:stopFile,HUHU_QA_SUPERVISOR_FILE:supervisorFile,
        HUHU_QA_SUPERVISOR_PARENT_PID:String(process.pid),HUHU_QA_CASE_SHA:b,HUHU_QA_COMMAND_STAGE:stage.name,
        ...(stage.cohort&&{HUHU_QA_CASE_FILE:stage.cohort.file,HUHU_QA_CASE_STAGE:stage.name,HUHU_QA_VITEST_RECEIPT:stage.receiptFile})};
      if(win)env.HUHU_QA_FIXED_COMMAND=stage.args.join(" ");
      child=spawn(win?"pwsh":"python3",win?["-NoProfile","-NonInteractive","-File",path.join(qa,".github/scripts/workbench-owned-command.ps1")]:[path.join(qa,".github/scripts/workbench-owned-command.py"),...stage.args],{
        cwd:stage.before?product:qa,env,detached:!win,windowsHide:true,stdio:["ignore",fd,fd],
      });
    } finally { fs.closeSync(fd); }
    const done = new Promise((resolve) => {
      child.once("error", (error) => { childError = error; exited = true; resolve(); });
      child.once("close", (code, signal) => { exit = { code, signal }; exited = true; resolve(); });
    });
    stopCurrent = kill;
    const started = performance.now();
    let lastSample = started;
    record.status = "running";
    persist();
    const tick = () => {
      if (exited || reason) return;
      const now = performance.now();
      try {
        if (now - started >= stage.seconds * 1000) return kill("owned stage deadline");
        if (now - lastSample > 5000) return kill("resource sample scheduling gap exceeded 5 s");
        lastSample = now;
        const current = samplePlatformResources(preflight);
        sampleRecord(current, "running");
        if (performance.now() - now > 5000) return kill("resource sample missed hard-stop interval");
        if (!current.diskQualified) return kill("relevant volume crossed hard limit");
        if (!sameOom(previous.oomCounters, current.oomCounters)) return kill("native OOM counter changed");
        previous = current;
        low = current.availableGiB < 3 ? low + 1 : 0;
        if (low >= 2) return kill("two consecutive effective memory samples below 3 GiB");
        timer = setTimeout(tick, Math.max(0, 4000 - (performance.now() - now)));
      } catch { kill("runtime resource observation unverified"); }
    };
    timer = setTimeout(tick, 4000);
    await done;
    clearTimeout(timer);
    clearTimeout(killTimer);
    record.exit = exit ?? null;
    if(!childError&&!exit?.signal&&Number.isInteger(exit?.code)){
      if(!fs.existsSync(supervisorFile))throw fail("independent supervisor receipt missing");
      if(win){
        const r=JSON.parse(fs.readFileSync(supervisorFile,"utf8"));
        if(r.protocol!==1||r.platform!=="win32"||r.exitCode!==exit.code||!["child-exit","stop-requested","supervision-error"].includes(r.outcome)||
          (r.outcome==="child-exit"&&(r.drained!==true||r.rootExitCode!==exit.code)))throw fail("Windows Job supervisor receipt unverified");
        record.supervisor={outcome:r.outcome,exitCode:r.exitCode,rootExitCode:r.rootExitCode,drained:r.drained,platform:r.platform};
      }else record.supervisor=readReceipt(supervisorFile,exit);
    }
    const final = samplePlatformResources(preflight);
    sampleRecord(final, "after");
    if (reason || !final.diskQualified || !sameOom(previous.oomCounters, final.oomCounters) ||
        (low >= 1 && final.availableGiB < 3))
      throw fail(reason ?? "final resource/OOM hard stop");
    if (childError || exit?.signal || !Number.isInteger(exit?.code) || exit.code >= 124 ||
        record.supervisor?.outcome !== "child-exit")
      throw fail("owned stage abnormal exit or supervision loss");
    // Even a true assertion failure requires the exact complete product
    // checkout and a normal owned child exit. No stale reports can qualify.
    checkProduct(stage.after);
    record.observedAfter = stage.after;
    if(stage.cohort){
      try{record.tests=summarizeStorage(stage,exit.code,log,product,b,platform);}catch{record.tests={verdict:"incomplete",reason:"bound storage structured evidence absent or unreadable"};}
      record.status=record.tests.verdict;record.reason=record.tests.reason;
      writePublic(stage.name+"-cases.json",record.tests);
    }else{
      if(exit.code!==0)throw fail("owned setup or git command failed");
      if (stage.name === "pnpm-version") {
        if (fs.readFileSync(log, "utf8").trim() !== "12.10.1") throw fail("pinned pnpm version unverified");
        report.pnpm = "12.10.1";
      }
      if (stage.name === "pnpm-store") configureStore(log);
      if (stage.name === "vitest-version") {
        const actual = fs.readFileSync(log, "utf8").trim();
        if (!/^vitest\/3\.2\.7(?: +[^\r\n]+)?$/.test(actual) ||
            JSON.parse(fs.readFileSync(path.join(product, "node_modules/vitest/package.json"), "utf8")).version !== "3.2.7")
          throw fail("executed and installed Vitest versions differ from 3.2.7");
        report.vitest = "3.2.7";
      }
      if (stage.name==="frozen-install") {
        if (!e.HUHU_QA_PNPM_STORE_PATH || !fs.existsSync(path.join(product, "node_modules")))
          throw fail("actual frozen dependency installation unverified");
        report.lockfile = digest(fs.readFileSync(path.join(product, "pnpm-lock.yaml")));
      }
      record.status = "passed";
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
        record.cleanup = "owned subreaper did not confirm exit";
        try { persist(); } finally { process.exit(1); }
      }
    }
  } finally {
    clearTimeout(timer);
    clearTimeout(killTimer);
    stopCurrent = undefined;
    persist();
    console.log(stage.name, record.status, record.reason ?? "");
  }
}
try {
  validate();
  const mode = process.argv[2];
  if (mode !== "--preflight" && mode !== "--run") throw fail("unexpected QA entry");
  initDirectory(mode);
  if (mode === "--preflight") {
    const initial = admission("runner");
    const at = performance.now();
    const sample = samplePlatformResources(initial);
    writePublic("runner-periodic-probe.json", sample);
    if (performance.now() - at > 5000 || !initialFloor(sample)) throw fail("periodic initial resource floor unverified");
    intactPreflightLayout();
    report.status = "initial admission passed; not verification";
  } else {
    if (process.versions.node.split(".")[0] !== "24") throw fail("pinned Node major unverified");
    for (const stage of stages()) await runStage(stage);
    if (!hardStopped && !interrupted) checkProduct(b);
    const complete = !hardStopped && !interrupted && report.stages.length === stages().length &&
      report.stages.every((stage) => stage.status==="passed");
    const sums=report.stages.filter(s=>s.tests?.counts).reduce((acc,s)=>{for(const k of ["registered","selected","passed","failed","platformSkipped","notSelectedRegistered","notSelectedSkipped"])acc[k]=(acc[k]??0)+s.tests.counts[k];return acc;},{});
    report.actualCounts=sums;
    report.actualOwnedHardTerminationQualified=report.stages.filter(s=>s.tests?.selection==="owned-hard-termination").reduce((n,s)=>n+(s.tests.hardTerminationEvidence?.qualifiedCases??0),0);
    const certified=complete&&report.actualOwnedHardTerminationQualified===bound.expectedCounts.ownedHardTermination&&sums.registered===87&&sums.selected===51&&sums.passed===bound.expectedCounts[platform].passed&&sums.platformSkipped===bound.expectedCounts[platform].platformSkipped&&sums.failed===0&&sums.notSelectedRegistered===36&&sums.notSelectedSkipped===36;
    report.status=certified?"host-specific A12 storage witnesses qualified; not A24 or whole-ticket acceptance":"incomplete";
    report.ownedWorktreeDisposition = "ephemeral hosted runner teardown, no other worktree touched";
    if (!certified) process.exitCode = 1;
  }
} catch (error) {
  report.status = "blocked";
  report.reason = resourceReason(error);
  console.error(report.reason);
  process.exitCode = 1;
} finally {
  if (publicDir) {
    try { persist(); } catch { process.exitCode = 1; }
  }
}
