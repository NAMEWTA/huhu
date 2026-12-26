// Scoped, disposable Linux QA; no release, no 10k performance, no final acceptance.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { platformResources, reason as resourceReason, samplePlatformResources } from "./workbench-admission.mjs";
import { bound, cohorts, summarizeUnit, qualityDiagnostics, verifyControlTapText, summarizeDiagnostic } from "./workbench-scoped-ordinary-report.mjs";

const e = process.env;
const ref = "refs/heads/qa/workbench-delivery-homecli-vault-567-r2-20261226";
const old = "b4b17fc3aefd38c0da78f2d3d0b3eef88e6e8216";
const b = "1e852c0bed4ca17084aa9764623c1ff4a3f9d8d0";
const origin = "b1fc440b09eb7c0413239cd607887f9af6c937c8";
const scopeHash = "0180a3e313d3a3dbd4cb915aee561b746aff0ad3984a549baa269d3dc2e66a8f";
const approved = [".github/scripts/five-owner-guard-controls.py", ".github/scripts/workbench-admission.mjs", ".github/scripts/workbench-four-owners-controls.test.mjs", ".github/scripts/workbench-joint-scope.json", ".github/scripts/workbench-owned-command.py", ".github/scripts/workbench-platform-probes.mjs", ".github/scripts/workbench-scoped-ordinary-report.mjs", ".github/workflows/ci.yml"];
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
const report = {
  purpose: "homecli/vault #567 exact old single diagnostic + new 84/6 and scoped types; no native/performance or final acceptance",
  origin, old, b, scopeHash, productTree:bound.productTree, oldTree:bound.oldTree, partitions:bound.partitions, expectedCounts:bound.expectedCounts,
  candidate: e.GITHUB_SHA,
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
}
function validate() {
  if (
    e.GITHUB_ACTIONS !== "true" || e.GITHUB_EVENT_NAME !== "push" || e.GITHUB_REF !== ref ||
    e.GITHUB_REPOSITORY?.toLowerCase() !== "namewta/huhu" || e.RUNNER_ENVIRONMENT !== "github-hosted" ||
    process.platform !== "linux" || process.arch !== "x64" || e.RUNNER_OS !== "Linux" || e.RUNNER_ARCH !== "X64" ||
    e.HUHU_ADMISSION_RUNNER_LABEL !== "ubuntu-22.04" || !e.ImageOS || !e.ImageVersion ||
    !/^[a-f0-9]{40}$/.test(e.GITHUB_SHA ?? "") || !/^\d+$/.test(e.GITHUB_RUN_ID ?? "") ||
    !/^\d+$/.test(e.GITHUB_RUN_ATTEMPT ?? "") || !path.isAbsolute(e.RUNNER_TEMP ?? "") ||
    fs.realpathSync.native(e.GITHUB_WORKSPACE) !== qa
  ) throw fail("exact hosted QA context unverified");
  checkQa();
  parent(e.GITHUB_SHA, b);
  const scopeFile=path.join(qa,".github/scripts/workbench-joint-scope.json");
  const d=bound.diagnosticCohort;
  if(fs.realpathSync.native(scopeFile)!==scopeFile||digest(fs.readFileSync(scopeFile))!==scopeHash||
    bound.status!=="BOUND-REVIEWED-STATIC"||bound.productSource!==b||bound.oldSource!==old||bound.origin!==origin||
    bound.branch!==ref.slice("refs/heads/".length)||bound.cohorts.length!==2||
    bound.cohorts.some(c=>c.mode!=="full"||c.count!==c.cases.length||c.count!==c.titles.length)||
    new Set(bound.cohorts.map(c=>c.file)).size!==2||bound.cohorts.reduce((n,c)=>n+c.count,0)!==90||
    bound.cohorts[0].key!=="homecli-3"||bound.cohorts[0].count!==84||bound.cohorts[1].key!=="vault-12"||bound.cohorts[1].count!==6||
    d.mode!=="single-diagnostic"||d.count!==84||d.unselected!==83||d.count!==d.cases.length||d.count!==d.titles.length||
    d.file!==bound.cohorts[0].file||d.selectedPattern!=="^"+d.selectedTitle+"$"||digest(d.selectedTitle)!==d.selectedTitleId||
    d.cases.filter(x=>x.title===d.selectedTitle&&x.titleId===d.selectedTitleId).length!==1||
    JSON.stringify(d.cases)!==JSON.stringify(bound.cohorts[0].cases)||
    bound.phaseOne.length!==4||bound.qualityCommands.length!==5||
    bound.controlFile.file!==".github/scripts/workbench-four-owners-controls.test.mjs"||digest(fs.readFileSync(path.join(qa,bound.controlFile.file)))!==bound.controlFile.sha256)
    throw fail("unverified exact HomeCLI/Vault manifest");
  requirePaths(b,e.GITHUB_SHA,approved);requirePaths(origin,b,Object.keys(bound.changedFiles));requirePaths(origin,old,[d.file]);
  if(git(qa,"show","-s","--format=%T",origin)!==bound.originTree||git(qa,"show","-s","--format=%T",old)!==bound.oldTree||git(qa,"show","-s","--format=%T",b)!==bound.productTree||
    bound.oldParents.length!==1||bound.oldParents[0]!==origin||bound.productParents.length!==2||
    JSON.stringify(git(qa,"show","-s","--format=%P",old).split(" "))!==JSON.stringify(bound.oldParents)||
    JSON.stringify(git(qa,"show","-s","--format=%P",b).split(" "))!==JSON.stringify(bound.productParents))throw fail("exact new or diagnostic tree/parents differ");
  for(const p of bound.productParents){if(git(qa,"show","-s","--format=%P",p)!==origin)throw fail("base parents differ");git(qa,"merge-base","--is-ancestor",p,b);}
  for(const [file,expected] of Object.entries(bound.fixedInputs))for(const sha of [origin,old,b])if(git(qa,"rev-parse",sha+":"+file)!==expected.blob)throw fail("same-lock fixed input differs");
  for(const [file,expected] of Object.entries(bound.changedFiles))if(git(qa,"rev-parse",b+":"+file)!==expected.blob)throw fail("combined source path differs");
  for(const c of bound.cohorts)if(git(qa,"rev-parse",b+":"+c.file)!==c.blob)throw fail("ordinary exact test source differs");
  if(git(qa,"rev-parse",old+":"+d.file)!==d.blob||git(qa,"rev-parse",origin+":"+d.file)!==bound.oldChangedFiles[d.file].originalBlob||d.blob===bound.oldChangedFiles[d.file].originalBlob)throw fail("old diagnostic source differs");
  for(const [f,expected] of Object.entries(bound.qaFiles)){const p=path.join(qa,f);if(fs.realpathSync.native(p)!==p||digest(fs.readFileSync(p))!==expected)throw fail("QA-only static proof bytes differ");}
  report.workflowOnlyPaths=approved;report.ancestry=[origin,old,b,e.GITHUB_SHA];
  report.runner = { release: os.release(), imageOS: e.ImageOS, imageVersion: e.ImageVersion,
    node: process.version, sqlite: process.versions.sqlite };
}
function initDirectory(mode) {
  const base = fs.realpathSync.native(e.RUNNER_TEMP);
  own = path.join(base, `h5-${e.GITHUB_RUN_ID}-${e.GITHUB_RUN_ATTEMPT}`);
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
 const items=[...bound.phaseOne.map(x=>({...x,before:null,after:null,phaseOne:true})),
   {name:"create-product",before:null,after:b,args:["git","worktree","add","--detach",product,b],seconds:120},
   {name:"pnpm-version",before:b,after:b,args:["pnpm","--version"],seconds:60},
   {name:"pnpm-store",before:b,after:b,args:["pnpm","store","path","--store-dir="+storeBase],seconds:60},
   {name:"frozen-install",before:b,after:b,args:["pnpm","install","--frozen-lockfile","--store-dir="+storeBase],seconds:40*60},
   {name:"vitest-version",before:b,after:b,args:["pnpm","exec","vitest","--version"],seconds:60}];
 const vendor=bound.qualityCommands.find(q=>q.name==="vendor-types");items.push({...vendor,before:b,after:b,quality:true});
 const move=(name,before,after)=>items.push({name,before,after,args:["git","switch","--detach",after],seconds:120});
 const test=(label,sha,cohort,diagnostic=false)=>{const name=label+"-"+cohort.key;items.push({name,before:sha,after:sha,cohort,diagnostic,expectedRed:diagnostic,seconds:12*60,
   args:["pnpm","exec","vitest","run",cohort.file,...(diagnostic?["-t",cohort.selectedPattern]:[]),"--maxWorkers=1","--minWorkers=1","--reporter=default","--reporter=json","--reporter="+path.join(qa,".github/scripts/workbench-scoped-ordinary-report.mjs"),"--outputFile.json="+path.join(own,name+".json")],privateReport:path.join(own,name+".json"),receiptFile:path.join(own,name+"-vitest-receipt.json")});};
 move("switch-old",b,old);test("old",old,bound.diagnosticCohort,true);
 move("switch-new",old,b);for(const c of bound.cohorts)test("new",b,c);
 for(const q of bound.qualityCommands.filter(x=>x.name!=="vendor-types"))items.push({...q,before:b,after:b,quality:true,...(q.name.startsWith("type-owner-")?{needs:["vendor-types"]}:{})});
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
    name: stage.name, before: stage.before, expectedAfter: stage.after,
    selection: stage.cohort?.file ?? null, expectedRed: !!stage.expectedRed,
    status: "not run", at: new Date().toISOString(),
  };
  report.stages.push(record);
  persist();
  if (hardStopped || interrupted) {
    record.reason = "hard stop or interruption";
    persist();
    return;
  }
  if(!stage.phaseOne&&bound.phaseOne.some(q=>report.stages.find(r=>r.name===q.name)?.status!=="passed")){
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
    if (stage.cohort) {
      if (report.vitest !== "3.2.7" ||
          JSON.parse(fs.readFileSync(path.join(product, "node_modules/vitest/package.json"), "utf8")).version !== "3.2.7")
        throw fail("actual pinned Vitest version unverified before test");
      if (fs.existsSync(stage.privateReport) || fs.existsSync(stage.receiptFile))
        throw fail("unexpected previous private test report or receipt");
      record.testSourceSha256 = digest(fs.readFileSync(path.join(product, stage.cohort.file)));
      if (record.testSourceSha256 !== stage.cohort.hash)
        throw fail("exact test source bytes differ from the pinned witness");
    }
    const diagnosticArgs = ["pnpm","exec","vitest","run",bound.diagnosticCohort.file,"-t",bound.diagnosticCohort.selectedPattern,"--maxWorkers=1","--minWorkers=1","--reporter=default","--reporter=json","--reporter="+path.join(qa,".github/scripts/workbench-scoped-ordinary-report.mjs"),"--outputFile.json="+path.join(own,stage.name+".json")];
    const exactDiagnostic = stage.diagnostic && stage.name==="old-"+bound.diagnosticCohort.key && stage.before===old && stage.after===old && JSON.stringify(stage.args)===JSON.stringify(diagnosticArgs);
    const exactQuality = stage.quality && bound.qualityCommands.some(q=>q.name===stage.name&&JSON.stringify(q.args)===JSON.stringify(stage.args));
    if (!stage.args.every(safeToken) && !exactQuality && !exactDiagnostic) throw fail("unexpected owned command token");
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
          ...(stage.cohort && {
            HUHU_QA_CASE_FILE: stage.cohort.file, HUHU_QA_CASE_STAGE: stage.name, HUHU_QA_CASE_SHA: stage.before,
            HUHU_QA_VITEST_RECEIPT: stage.receiptFile,
          }),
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
      if(exit.code!==0)throw fail("mandatory phase-one command failed");
      if(stage.name==="controls"){
        const proof=verifyControlTapText(fs.readFileSync(log,"utf8"),bound.controlTitles,exit.code);
        record.controlEvidence=proof;writePublic("phase-one-reporter-controls.json",proof);
        if(!proof.ok)throw fail("actual phase-one TAP inventory does not qualify");
      }
      if(stage.name==="guard-controls"){
        const x=JSON.parse(fs.readFileSync(log,"utf8"));if(x.positive!==bound.guardExpectedPositive||x.negative!==bound.guardExpectedNegative||x.syntheticOnly!==true||x.actualGuardPredicate!==true)throw fail("actual command predicate controls unqualified");
        writePublic("actual-guard-controls.json",x);
      }
      record.status="passed";return;
    }
    if (stage.cohort) {
      // Missing/malformed JSON cannot establish even the designated red.
      // Continue independent cohorts only because the owned child drained,
      // resource observations passed, and the precise product remains clean.
      try {
        record.tests = stage.diagnostic ? summarizeDiagnostic(stage,exit.code,log,product,stage.before) : summarizeUnit(stage,exit.code,log,product,stage.before);
      } catch {
        record.tests = {verdict:"incomplete",reason:"exact owned structured reports missing or unreadable",file:stage.cohort.file};
      }
      record.status = record.tests.verdict;
      record.reason = record.tests.reason;
      writePublic(stage.name + "-cases.json", record.tests);
    } else {
      if(stage.quality){
        record.status=exit.code===0?"passed":"failed";
        record.reason=exit.code===0?null:"scoped original tool exited nonzero";
        try{record.quality=qualityDiagnostics(stage.name,log,product,git(product,"ls-files","-z").split("\u0000").filter(Boolean),exit.code);}
        catch{record.quality={diagnostics:[],unavailable:true,exitCode:exit.code};}
        writePublic(stage.name+"-diagnostics.json",record.quality);
        return;
      }
      if (exit.code !== 0) throw fail("owned setup or git command failed");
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
      if (stage.name === "frozen-install") {
        if (!e.HUHU_QA_PNPM_STORE_PATH || !fs.existsSync(path.join(product, "node_modules")))
          throw fail("actual frozen dependency installation unverified");
        report.lockfile = digest(fs.readFileSync(path.join(product, "pnpm-lock.yaml")));
        if(report.lockfile!==bound.fixedInputs["pnpm-lock.yaml"].sha256)throw fail("actual fixed installed lock differs");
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
    report.status = "initial admission passed; not verification";
  } else {
    if (process.versions.node !== bound.toolchain.node) throw fail("pinned Node patch unverified");
    for (const stage of stages()) await runStage(stage);
    if (!hardStopped && !interrupted) checkProduct(b);
    const complete = !hardStopped && !interrupted && report.stages.length === stages().length &&
      report.stages.every(stage=>stage.expectedRed?stage.status==="specified-old-red-confirmed":stage.status==="passed");
    report.status=complete?"old diagnostic qualified, new exact 84/6 and scoped quality verified; no native/performance or final acceptance":"incomplete";
    report.partitionReceipts=Object.fromEntries(Object.entries(bound.partitions).map(([name,p])=>[name,{registeredExpected:p.registered,stages:p.keys.map(key=>{const row=report.stages.find(r=>r.name==="new-"+key);return {key,status:row?.status??"not run",counts:row?.tests?.counts??null,exactInventory:row?.tests?.exactInventory??false,zeroUnhandled:row?.tests?.zeroUnhandled??false};})}]));
    report.oldDiagnostic=report.stages.find(r=>r.name==="old-homecli-diagnostic")?.tests??null;
    report.scopeBoundedNoNativeOrPerf=true;
    report.qualityReceipts=bound.qualityCommands.map(q=>({name:q.name,package:q.package??null,status:report.stages.find(r=>r.name===q.name)?.status??"not run"}));
    report.ownedWorktreeDisposition = "ephemeral hosted runner teardown, no other worktree touched";
    if (!complete) process.exitCode = 1;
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
