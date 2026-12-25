// Scoped, disposable Linux QA; no release, no 10k performance, no final acceptance.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { platformResources, reason as resourceReason, samplePlatformResources } from "./workbench-admission.mjs";
import { bound } from "./workbench-a23-workspace-attribution.mjs";

const e = process.env;
const ref="refs/heads/qa/workbench-delivery-a23-workspace-tail-583-20261226";
const b="d2634ce68af82dfa3ba9e640b6660fa18bc3e333";
const scopeHash="447356800cd2ecf3175c9d2590bd7652fe465adf755cdfa1d6e1ac51483ac951";
const approved=[".github/scripts/workbench-a23-workspace-attribution.mjs", ".github/scripts/workbench-admission.mjs", ".github/scripts/workbench-owned-command.py", ".github/scripts/workbench-platform-probes.mjs", ".github/scripts/workbench-workspace-scope.json", ".github/workflows/ci.yml"];
const qa = fs.realpathSync.native(process.cwd());
const fail = (message) => Object.assign(new Error(message), { admissionReason: message });
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const git = (cwd, ...args) => execFileSync("git", args, {
  cwd, encoding: "utf8", timeout: 15_000, stdio: ["ignore", "pipe", "pipe"],
}).trim();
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
const report={purpose:"A23 #583 workspace tail diagnostic only; no aggregate49 acceptance",productSource:b,productTree:bound.productTree,scopeHash,originalFailure:bound.originalFailure,candidate:e.GITHUB_SHA,run:e.GITHUB_RUN_ID,attempt:e.GITHUB_RUN_ATTEMPT,thresholds:{startMemoryGiB:10,startVolumeGiB:40,stopMemoryGiB:3,consecutiveLow:2,stopVolumeGiB:10,maximumUsedPercent:85,maximumInodePercent:90,sampleIntervalMs:4000},stages:[],aggregate49Qualified:false};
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
  if (!records.some((record) => record.split("\n")[0] === "worktree " + qa))
    throw fail("QA worktree registration unverified");
  if (!expected) {
    if (records.length !== 1 || fs.existsSync(product))
      throw fail("unexpected worktree count or product directory already exists");
    return;
  }
  if (records.length !== 2 ||
      !records.some((record) => {
        const lines = record.split("\n");
        return lines[0] === "worktree " + product && lines[1] === "HEAD " + expected && lines.includes("detached");
      }) ||
      fs.realpathSync.native(product) !== product || head(product) !== expected || !clean(product))
    throw fail("exact detached product worktree, SHA or clean tree unverified");
  if(expected!==b||git(product,"rev-parse","HEAD^{tree}")!==bound.productTree)throw fail("wrong exact diagnostic source");
  for(const [p,v] of Object.entries(bound.fixedInputs)){
    const file=path.join(product,p);
    if(!fs.lstatSync(file).isFile()||fs.realpathSync.native(file)!==file||digest(fs.readFileSync(file))!==v.sha256)throw fail("exact source dependency/config differs");
  }
}
function validate(){
  if(e.GITHUB_ACTIONS!=="true"||e.GITHUB_EVENT_NAME!=="push"||e.GITHUB_REF!==ref||e.GITHUB_REPOSITORY?.toLowerCase()!=="namewta/huhu"||e.RUNNER_ENVIRONMENT!=="github-hosted"||process.platform!=="linux"||process.arch!=="x64"||e.RUNNER_OS!=="Linux"||e.RUNNER_ARCH!=="X64"||e.HUHU_ADMISSION_RUNNER_LABEL!=="ubuntu-22.04"||!e.ImageOS||!e.ImageVersion||!/^[a-f0-9]{40}$/.test(e.GITHUB_SHA??"")||!/^\d+$/.test(e.GITHUB_RUN_ID??"")||!/^\d+$/.test(e.GITHUB_RUN_ATTEMPT??"")||!path.isAbsolute(e.RUNNER_TEMP??"")||fs.realpathSync.native(e.GITHUB_WORKSPACE)!==qa)throw fail("exact hosted diagnosis context differs");
  checkQa();parent(e.GITHUB_SHA,b);requirePaths(b,e.GITHUB_SHA,approved);
  const scopeFile=path.join(qa,".github/scripts/workbench-workspace-scope.json"),script=path.join(qa,bound.runnerFile.file);
  if(digest(fs.readFileSync(scopeFile))!==scopeHash||digest(fs.readFileSync(script))!==bound.runnerFile.sha256||bound.status!=="BOUND-DIAGNOSTIC-STATIC"||bound.productSource!==b||bound.branch!==ref.slice(11)||git(qa,"show","-s","--format=%T",b)!==bound.productTree||git(qa,"show","-s","--format=%P",b)!==bound.productParents.join(" ")||Object.keys(bound.commands).length!==26||Object.keys(bound.vendorCommands).length!==3||bound.originalFailure.codes.length!==6)throw fail("exact diagnostic scope/source binding differs");
  for(const [file,v] of Object.entries(bound.fixedInputs))if(git(qa,"rev-parse",b+":"+file)!==v.blob)throw fail("exact fixed dependency source differs");
  const root=JSON.parse(git(qa,"show",b+":package.json"));
  if(root.scripts.typecheck!==bound.originalRoot||root.scripts["typecheck:source"]!==bound.originalTail||!bound.originalTail.endsWith("pnpm -r --workspace-concurrency=1 run typecheck"))throw fail("original root tail command differs");
  for(const [p,cmd] of Object.entries(bound.commands))if(JSON.parse(git(qa,"show",b+":"+p+"/package.json")).scripts.typecheck!==cmd)throw fail("actual original member command differs");
  for(const [p,cmd] of Object.entries(bound.vendorCommands))if(JSON.parse(git(qa,"show",b+":"+p+"/package.json")).scripts["build:types"]!==cmd)throw fail("actual vendor prerequisite command differs");
  report.workflowOnlyPaths=approved;report.runner={release:os.release(),imageOS:e.ImageOS,imageVersion:e.ImageVersion,node:process.version,sqlite:process.versions.sqlite};
}
function initDirectory(mode) {
  const base = fs.realpathSync.native(e.RUNNER_TEMP);
  own = path.join(base, `w6-${e.GITHUB_RUN_ID}-${e.GITHUB_RUN_ATTEMPT}`);
  publicDir = path.join(own, "public");
  product = path.join(own, "product");
  scratch = path.join(own, "s");
  storeBase = path.join(own, "pnpm-store");
  if (mode === "--preflight") {
    fs.mkdirSync(own, { mode: 0o700 });
    fs.mkdirSync(publicDir, { mode: 0o700 });
  }
  for (const directory of [own, publicDir]) {
    if (!fs.lstatSync(directory).isDirectory() || fs.realpathSync.native(directory) !== directory)
      throw fail("owned output directory is not canonical");
  }
  if (mode === "--run") {
    if (fs.readdirSync(own).some((entry) => entry !== "public"))
      throw fail("stale private data in owned run directory");
    const prior = JSON.parse(fs.readFileSync(path.join(publicDir, "summary.json"), "utf8"));
    if (prior.candidate !== e.GITHUB_SHA || prior.run !== e.GITHUB_RUN_ID || prior.attempt !== e.GITHUB_RUN_ATTEMPT ||
        prior.status !== "initial admission passed; not verification")
      throw fail("initial admission record unverified for this run");
    fs.mkdirSync(scratch, { mode: 0o700 });
    fs.mkdirSync(storeBase, { mode: 0o700 });
    fs.mkdirSync(path.join(own,"home"),{mode:0o700});
  }
  e.HUHU_QA_REPORT_DIR = own;
  e.HUHU_QA_PUBLIC_DIR = publicDir;
  e.HUHU_QA_PRODUCT_DIR = product;
  e.HUHU_QA_SCRATCH_DIR = scratch;
  e.npm_config_store_dir = storeBase;
  e.TMPDIR = scratch;
  e.TMP = scratch;
  e.TEMP = scratch;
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
const survivorKindKeys=["xvfb","dbus","electron","chromium","crashpad","node","pnpm","shell","core","python","other","unavailable"];
const survivorStateKeys=["running","sleeping","uninterruptible","stopped","zombie","dead","other","unavailable"];
const exactKeys=(value,keys)=>value!==null&&typeof value==="object"&&!Array.isArray(value)&&JSON.stringify(Object.keys(value).sort())===JSON.stringify([...keys].sort());
function survivorFacts(value) {
  if(!exactKeys(value,["observedCount","classifiedCount","capped","byKind","byState"])||
    !Number.isSafeInteger(value.observedCount)||value.observedCount<0||value.observedCount>1000000||
    value.classifiedCount!==Math.min(256,value.observedCount)||value.capped!==(value.observedCount>256))return null;
  const counts=(v,keys)=>exactKeys(v,keys)&&Object.values(v).every(n=>Number.isSafeInteger(n)&&n>=0&&n<=256)&&
    Object.values(v).reduce((a,n)=>a+n,0)===value.classifiedCount;
  return counts(value.byKind,survivorKindKeys)&&counts(value.byState,survivorStateKeys)?value:null;
}
function readReceipt(file, exit) {
  const value = JSON.parse(fs.readFileSync(file, "utf8"));
  const survives=value.survivors===null?null:survivorFacts(value.survivors);
  const censusRequired=["live-descendant","late-descendant"].includes(value.outcome);
  const censusOptional=value.outcome==="drain-unconfirmed";
  if (!exactKeys(value,["protocol","outcome","exitCode","rootExitCode","reaped","drained","survivors"])||
      (censusRequired?!survives:censusOptional?(value.survivors!==null&&!survives):value.survivors!==null)||
      value.protocol !== 1 || !linuxOutcomes.has(value.outcome) || value.exitCode !== exit?.code ||
      !Number.isSafeInteger(value.reaped) || value.reaped < 0 ||
      typeof value.drained !== "boolean" ||
      (value.rootExitCode !== null && !Number.isSafeInteger(value.rootExitCode)) ||
      (value.outcome === "child-exit" &&
        (!value.drained || value.rootExitCode === null ||
          value.exitCode !== (value.rootExitCode < 0 ? 128 - value.rootExitCode : value.rootExitCode))) ||
      (value.outcome !== "child-exit" && value.exitCode !== 124 && value.exitCode !== 125))
    throw fail("owned Linux supervision and drain receipt unverified");
  return { outcome: value.outcome, rootExitCode: value.rootExitCode, exitCode: value.exitCode,
    reaped: value.reaped, drained: value.drained, survivors: survives };
}
function stages(){
 const wrapper=path.join(qa,bound.runnerFile.file);
 return [
  ...bound.phases.map(q=>({...q,before:null,after:null,phaseOne:true})),
  {name:"reporter-controls",before:null,after:null,args:["node",wrapper,"--controls"],seconds:180,phaseOne:true},
  {name:"create-product",before:null,after:b,args:["git","worktree","add","--detach",product,b],seconds:120},
  {name:"pnpm-version",before:b,after:b,args:["pnpm","--version"],seconds:60},
  {name:"pnpm-store",before:b,after:b,args:["pnpm","store","path","--store-dir="+storeBase],seconds:60},
  {name:"frozen-install",before:b,after:b,args:["pnpm","install","--frozen-lockfile","--store-dir="+storeBase],seconds:40*60},
  {name:"vendor-types",before:b,after:b,args:["pnpm","--workspace-concurrency=1","--filter","./vendor/*","run","build:types"],seconds:20*60},
  {name:"workspace-tail",before:b,after:b,args:["node",wrapper,"--diagnose"],seconds:65*60}
 ];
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
    name: stage.name, before: stage.before, expectedAfter: stage.after,
    selection: stage.cohort ? Object.keys(stage.cohort.files) : null, expectedRed: !!stage.expectedRed,
    status: "not run", at: new Date().toISOString(),
  };
  report.stages.push(record);
  persist();
  if (hardStopped || interrupted) {
    record.reason = "hard stop or interruption";
    persist();
    return;
  }
  if(!stage.phaseOne&&[...bound.phases.map(q=>q.name),"reporter-controls"].some(name=>report.stages.find(r=>r.name===name)?.status!=="passed")){
    record.reason="mandatory phase-one controls unqualified";persist();return;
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
    if (!stage.args.every(safeToken)&&stage.name!=="vendor-types") throw fail("unexpected diagnosis command token");
    preflight = admission(stage.name);
    previous = samplePlatformResources(preflight);
    sampleRecord(previous, "before");
    if (!initialFloor(previous)) throw fail("immediate resource floor not established");
    const fd = fs.openSync(log, "wx");
    try {
      child = spawn("python3", [path.join(qa, ".github/scripts/workbench-owned-command.py"), ...stage.args], {
        cwd: stage.before ? product : qa,
        env: { ...e, HUHU_QA_STOP_FILE: stopFile, HUHU_QA_SUPERVISOR_FILE: supervisorFile,
          HUHU_QA_STAGE: stage.name, HUHU_QA_STAGE_BEFORE: stage.before ?? "", HUHU_QA_STAGE_AFTER: stage.after ?? "",
          HUHU_QA_SUPERVISOR_PARENT_PID: String(process.pid),
        },
        detached: true,
        stdio: ["ignore", fd, fd],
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
    if (!childError && !exit?.signal && Number.isInteger(exit?.code)) {
      if (!fs.existsSync(supervisorFile)) {
        record.receiptPresence = { supervisor: false, vitest: !!stage.receiptFile && fs.existsSync(stage.receiptFile),
          json: !!stage.privateReport && fs.existsSync(stage.privateReport) };
        throw fail("independent supervisor receipt missing; no case can be certified");
      }
      record.supervisor = readReceipt(supervisorFile, exit);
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
    if(stage.phaseOne){
      if(exit.code!==0)throw fail("mandatory exact precontrol failed");
      if(stage.name==="node-version"&&fs.readFileSync(log,"utf8").trim()!=="v24.24.0")throw fail("exact Node version differs");
      if(stage.name==="reporter-controls"){
        const file=path.join(publicDir,"reporter-controls.json"),proof=JSON.parse(fs.readFileSync(file,"utf8"));
        if(proof.protocol!==1||proof.source!==b||proof.pnpm!=="12.10.1"||!["ndjson","append-only"].includes(proof.selected)||proof.actualSyntheticReporterOnly!==true||JSON.stringify(proof.pureControls)!==JSON.stringify(bound.expectedPureControls)||proof.attempts.filter(r=>r.qualified&&r.mode===proof.selected).length!==1)throw fail("actual reporter control did not qualify");
        record.reporterControl={mode:proof.selected,sha256:digest(fs.readFileSync(file)),pureControls:proof.pureControls};
      }
      record.status="passed";return;
    }
    if(stage.name==="workspace-tail"){
      const file=path.join(publicDir,"workspace-tail-attribution.json"),proof=JSON.parse(fs.readFileSync(file,"utf8"));
      if(proof.source!==b||proof.tree!==bound.productTree||proof.diagnosticOnly!==true||proof.aggregate49Qualified!==false||proof.actualExit!==exit.code||proof.originalRun!==bound.originalFailure.run)throw fail("exact tail attribution receipt differs");
      record.attribution={sha256:digest(fs.readFileSync(file)),located:proof.located,qualified:proof.qualified,diagnosticCount:proof.diagnostics.length,firstFail:proof.firstFail,actualExit:exit.code};
      record.status=proof.located?"located-original-red":exit.code===0&&proof.qualified===true&&proof.otherBytes===0&&proof.started.length===26?"not-reproduced":"diagnosis-incomplete";
      return;
    }
    if(exit.code!==0)throw fail("owned setup or vendor prerequisite failed");
    if(stage.name==="pnpm-version"){
      if(fs.readFileSync(log,"utf8").trim()!=="12.10.1")throw fail("pinned pnpm version differs");report.pnpm="12.10.1";
    }
    if(stage.name==="pnpm-store")configureStore(log);
    if(stage.name==="frozen-install"){
      if(!e.HUHU_QA_PNPM_STORE_PATH||!fs.existsSync(path.join(product,"node_modules")))throw fail("frozen installation unverified");
      report.lockfile=digest(fs.readFileSync(path.join(product,"pnpm-lock.yaml")));
      if(report.lockfile!==bound.fixedInputs["pnpm-lock.yaml"].sha256||JSON.parse(fs.readFileSync(path.join(product,"node_modules/typescript/package.json"),"utf8")).version!=="5.9.3")throw fail("exact installed lock or TypeScript differs");
      report.typescript="5.9.3";
    }
    record.status="passed";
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
    report.status = "initial admission passed; not verification";
  } else {
    if(process.version!=="v24.24.0")throw fail("pinned Node version differs");
    for(const stage of stages())await runStage(stage);
    if(!hardStopped&&!interrupted)checkProduct(b);
    const tail=report.stages.find(x=>x.name==="workspace-tail");
    report.status=tail?.status==="located-original-red"?"original six diagnostics located; original stock aggregate red, not acceptance":tail?.status==="not-reproduced"?"workspace-tail red not reproduced; original aggregate still unqualified":"diagnosis incomplete or blocked";
    report.aggregate49Qualified=false;
    process.exitCode=1;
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
