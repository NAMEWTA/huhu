// Scoped, disposable Linux QA; no release, no 10k performance, no final acceptance.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { platformResources, reason as resourceReason, samplePlatformResources } from "./workbench-admission.mjs";
import { bound, cohorts, summarizeUnit, qualityDiagnostics, verifyControlTapText, summarizeSelected } from "./workbench-scoped-ordinary-report.mjs";

const e = process.env;
const ref = "refs/heads/qa/workbench-delivery-homecli-connected-overlay-owner-20261226";
const old = "f8cbfc862ae3999f73f6cdd56b447bd045bf3d71";
const overlayOld = "185b755abbe91a5628082e133a27f75c39449ff3";
const b = "be13b8cc6ceb030451e0afb9673348efe090ac66";
const origin = "1e852c0bed4ca17084aa9764623c1ff4a3f9d8d0";
const scopeHash = "89e6169adffe09fbdd6d118de6c5b2a677a22133d19fb4309b568986ec39a11c";
const approved = [".github/scripts/five-owner-guard-controls.py", ".github/scripts/workbench-admission.mjs", ".github/scripts/workbench-four-owners-controls.test.mjs", ".github/scripts/workbench-joint-scope.json", ".github/scripts/workbench-owned-command.py", ".github/scripts/workbench-platform-probes.mjs", ".github/scripts/workbench-pre-attach-format.py", ".github/scripts/workbench-scoped-ordinary-report.mjs", ".github/workflows/ci.yml"];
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
  purpose: "HomeCLI #574 (historical immutable proof), three new old negatives, two independent overlay witnesses (architecture red and behavior green), complete 90 plus 27 ordinary; no native/performance or release",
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
  const [c,o]=bound.oldCohorts,newCases=bound.cohorts;
  if(fs.realpathSync.native(scopeFile)!==scopeFile||digest(fs.readFileSync(scopeFile))!==scopeHash||
    bound.status!=="BOUND-REVIEWED-STATIC"||bound.productSource!==b||bound.oldSource!==old||bound.origin!==origin||
    bound.branch!==ref.slice("refs/heads/".length)||bound.oldCohorts.length!==2||bound.overlayOldSource!==overlayOld||newCases.length!==5||
    JSON.stringify(newCases.map(x=>x.count))!==JSON.stringify([90,3,2,4,18])||c.side!=="old"||c.mode!=="selected-three"||c.sha!==old||
    c.count!==87||c.cases.length!==87||c.titles.length!==87||c.expectedSelectedPass!==0||c.expectedSelectedFail!==3||c.unselected!==84||c.selectedTitleIds.length!==3||new Set(c.selectedTitleIds).size!==3||
    c.cases.filter(x=>c.selectedTitleIds.includes(x.titleId)&&x.oldExpected==="failed"&&!x.expectedOldAssertion.historicalActualRedRun).length!==3||
    c.selectedPattern!=="^(?:"+c.cases.filter(x=>c.selectedTitleIds.includes(x.titleId)).map(x=>x.title).join("|")+")$"||
    c.cases.filter(x=>x.expectedOldAssertion?.historicalActualRedRun==="51830364824"&&!c.selectedTitleIds.includes(x.titleId)).length!==1||
    o.side!=="old"||o.mode!=="selected-overlay"||o.sha!==overlayOld||o.count!==90||o.cases.length!==90||o.titles.length!==90||o.unselected!==88||o.expectedSelectedPass!==1||o.expectedSelectedFail!==1||o.selectedTitleIds.length!==2||new Set(o.selectedTitleIds).size!==2||
    JSON.stringify(o.cases)!==JSON.stringify(newCases[0].cases)||o.file!==c.file||o.hash!==newCases[0].hash||o.blob!==newCases[0].blob||
    JSON.stringify(o.selectedTitleIds)!==JSON.stringify(o.cases.slice(88).map(x=>x.titleId))||o.cases[88].oldExpected!=="failed"||o.cases[88].expectedOldAssertion?.kind!=="six-inline-presences-not-zero"||o.cases[88].expectedOldAssertion?.line!==4121||o.cases[89].oldExpected!=="passed"||
    o.selectedPattern!=="^(?:"+o.cases.slice(88).map(x=>x.title).join("|")+")$"||
    newCases.some(x=>x.side!=="new"||x.sha!==b||x.mode!=="full"||x.count!==x.cases.length||x.count!==x.titles.length||new Set(x.titles).size!==x.count)||
    c.file!==newCases[0].file||JSON.stringify(c.cases)!==JSON.stringify(newCases[0].cases.slice(0,87))||
    bound.history.length!==6||bound.history[0].sha!==old||bound.history[4].sha!==overlayOld||bound.history[5].sha!==b||bound.phaseOne.length!==4||
    JSON.stringify(bound.phaseOne[3].args)!==JSON.stringify(["node","--test","--test-concurrency=1","--test-reporter=tap",".github/scripts/workbench-four-owners-controls.test.mjs"])||
    bound.qualityCommands.length!==5||Object.keys(bound.changedFiles).length!==5||
    bound.controlFile.file!==".github/scripts/workbench-four-owners-controls.test.mjs"||digest(fs.readFileSync(path.join(qa,bound.controlFile.file)))!==bound.controlFile.sha256)
      throw fail("unverified exact HomeCLI connected/tool owner manifest");
  const p=bound.historicalActualProof;
  if(p.run!=="51830364824"||p.zipSHA256!=="e425634f407b6ce2fd03ac39e5598b6fe1fd6a09718300221e8e9828f1b4b589"||
    p.actualHistoricalHomecli.total!==84||p.actualHistoricalHomecli.passed!==83||p.actualHistoricalHomecli.failed!==1||
    p.marker.valid!==true||p.marker.markerRecords!==1||p.marker.summary.beforeSelection.total!==1||
    p.marker.summary.beforeSelection.byCapability["homecli.runtime.prepare"]!==1||p.marker.summary.afterSelection.total!==0)
      throw fail("separate frozen #574 proof manifest mismatch");
  requirePaths(b,e.GITHUB_SHA,approved);requirePaths(origin,b,Object.keys(bound.changedFiles));
  if(git(qa,"show","-s","--format=%T",origin)!==bound.originTree||git(qa,"show","-s","--format=%T",old)!==bound.oldTree||git(qa,"show","-s","--format=%T",overlayOld)!==bound.overlayOldTree||git(qa,"show","-s","--format=%T",b)!==bound.productTree)
    throw fail("exact old and new trees differ");
  let prior=origin;
  for(const x of bound.history){if(x.parent!==prior||git(qa,"show","-s","--format=%T",x.sha)!==x.tree)throw fail("history tree or sequence differs");parent(x.sha,prior);requirePaths(prior,x.sha,x.paths);prior=x.sha;}
  for(const [file,expected] of Object.entries(bound.fixedInputs))for(const sha of [origin,...bound.history.map(x=>x.sha)])if(git(qa,"rev-parse",sha+":"+file)!==expected.blob)throw fail("same-lock fixed input differs");
  for(const [file,expected] of Object.entries(bound.changedFiles))if(git(qa,"rev-parse",b+":"+file)!==expected.blob)throw fail("combined source path differs");
  for(const cohort of [c,o,...newCases])if(git(qa,"rev-parse",cohort.sha+":"+cohort.file)!==cohort.blob)throw fail("ordinary exact test source differs");
  for(const [f,expected] of Object.entries(bound.qaFiles)){const p=path.join(qa,f);if(fs.realpathSync.native(p)!==p||digest(fs.readFileSync(p))!==expected)throw fail("QA-only static proof bytes differ");}
  report.workflowOnlyPaths=approved;report.ancestry=[origin,...bound.history.map(x=>x.sha),e.GITHUB_SHA];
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
function expandQuality(q){return q.args.map(x=>x===q.qaAbsoluteArg?path.join(qa,x):x);}
function stages(){
 const items=[...bound.phaseOne.map(x=>({...x,before:null,after:null,phaseOne:true})),
   {name:"create-product",before:null,after:b,args:["git","worktree","add","--detach",product,b],seconds:120},
   {name:"pnpm-version",before:b,after:b,args:["pnpm","--version"],seconds:60},
   {name:"pnpm-store",before:b,after:b,args:["pnpm","store","path","--store-dir="+storeBase],seconds:60},
   {name:"frozen-install",before:b,after:b,args:["pnpm","install","--frozen-lockfile","--store-dir="+storeBase],seconds:40*60},
   {name:"vitest-version",before:b,after:b,args:["pnpm","exec","vitest","--version"],seconds:60}];
 const vendor=bound.qualityCommands.find(q=>q.name==="vendor-types");items.push({...vendor,before:b,after:b,quality:true});
 const move=(name,before,after)=>items.push({name,before,after,args:["git","switch","--detach",after],seconds:120});
 const test=(cohort)=>{const sha=cohort.sha,name=cohort.side+"-"+cohort.key;
   items.push({name,before:sha,after:sha,cohort,expectedRed:cohort.mode!=="full",seconds:12*60,
   args:["pnpm","exec","vitest","run",cohort.file,...(cohort.mode!=="full"?["-t",cohort.selectedPattern]:[]),"--maxWorkers=1","--minWorkers=1","--reporter=default","--reporter=json","--reporter="+path.join(qa,".github/scripts/workbench-scoped-ordinary-report.mjs"),"--outputFile.json="+path.join(own,name+".json")],privateReport:path.join(own,name+".json"),receiptFile:path.join(own,name+"-vitest-receipt.json")});};
 move("switch-old",b,old);test(bound.oldCohorts[0]);
 move("switch-overlay",old,overlayOld);test(bound.oldCohorts[1]);
 move("switch-new",overlayOld,b);for(const c of bound.cohorts)test(c);
 for(const q of bound.qualityCommands.filter(x=>x.name!=="vendor-types"))items.push({...q,args:expandQuality(q),before:b,after:b,quality:true,...(q.name.startsWith("type-owner-")?{needs:["vendor-types"]}:{})});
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
function collectFormatCandidate(record, exitCode) {
 const manifest=path.join(scratch,"exact-five-format-result.json");
 const exactFile=(f,max)=>{const st=fs.lstatSync(f);if(!st.isFile()||fs.realpathSync.native(f)!==f||st.size>max)throw fail("formatter receipt owner unverified");return fs.readFileSync(f);};
 try {
   const r=JSON.parse(exactFile(manifest,15000));
   if(r.protocol!==1||r.sha!==b||r.tool!=="oxfmt@0.78.0"||r.originalCheckExit!==exitCode||
      r.sourceConfigSHA256!==bound.fixedInputs[".oxfmtrc.json"].sha256||![0,1].includes(exitCode))
     throw fail("exact format result unverified");
   if(exitCode===0){
     if(r.actualFormattingCandidate!==false||r.entries.length!==0)throw fail("unexpected formatter candidate on green");
     writePublic("locked-format-evidence.json",{...r,sourceOnly:true,qualificationNotInferred:true});record.actualLockedFormat=true;return;
   }
   if(r.actualFormattingCandidate!==true||r.idempotent!==true||![r.firstWriteExit,r.firstCheckExit,r.secondWriteExit,r.secondCheckExit].every(x=>x===0)||
      r.entries.length!==5||JSON.stringify(r.entries.map(x=>x.path))!==JSON.stringify(Object.keys(bound.changedFiles).sort())||!r.entries.some(x=>x.changed===true))
     throw fail("exact format derivative incomplete");
   const owner=path.join(scratch,"exact-five-format-shadow");
   if(fs.realpathSync.native(owner)!==owner||!fs.lstatSync(owner).isDirectory())throw fail("format shadow owner unverified");
   const candidates=r.entries.map((x,i)=>{
      const f=exactFile(path.join(owner,x.path),500000),original=exactFile(path.join(product,x.path),500000);
      if(digest(original)!==bound.changedFiles[x.path].sha256||digest(original)!==x.sourceSHA256||digest(f)!==x.outputSHA256||f.length!==x.bytes||x.changed!==(x.outputSHA256!==x.sourceSHA256))
        throw fail("format source/output byte custody differs");
      return {file:"format-candidate-"+(i+1)+path.extname(x.path),bytes:f,entry:x};
   });
   for(const f of candidates)fs.writeFileSync(path.join(publicDir,f.file),f.bytes,{flag:"wx",mode:0o600});
   writePublic("locked-format-evidence.json",{...r,entries:candidates.map(f=>({...f.entry,artifactName:f.file})),sourceOnly:true,qualificationNotInferred:true});
   record.actualLockedFormat=true;record.formatDerivativeQualified=true;
 } catch {
   record.actualLockedFormat=false;
   record.status="failed";record.reason="actual format check or exact derivative custody unverified";
 }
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
    const exactQuality = stage.quality && bound.qualityCommands.some(q=>q.name===stage.name&&JSON.stringify(expandQuality(q))===JSON.stringify(stage.args));
    const c=bound.oldCohorts.find(x=>stage.name==="old-"+x.key);
    const selectedArgs=c?["pnpm","exec","vitest","run",c.file,"-t",c.selectedPattern,"--maxWorkers=1","--minWorkers=1","--reporter=default","--reporter=json","--reporter="+path.join(qa,".github/scripts/workbench-scoped-ordinary-report.mjs"),"--outputFile.json="+path.join(own,"old-"+c.key+".json")]:null;
    const exactSelected=!!c&&stage.cohort?.mode===c.mode&&stage.before===c.sha&&stage.after===c.sha&&stage.name==="old-"+c.key&&JSON.stringify(stage.args)===JSON.stringify(selectedArgs);
    if (!stage.args.every(safeToken) && !exactQuality && !exactSelected) throw fail("unexpected owned command token");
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
        record.tests = stage.cohort.mode!=="full"?summarizeSelected(stage,exit.code,log,product,stage.before):summarizeUnit(stage,exit.code,log,product,stage.before);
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
        if(stage.name==="format") collectFormatCandidate(record,exit.code);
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
    report.status=complete?"exact historical #574 proof, selected three old negatives, separate old architecture red and behavioral green, 117 new ordinary registrations, scoped quality; no native/performance or final acceptance":"incomplete";
    report.partitionReceipts=Object.fromEntries(Object.entries(bound.partitions).map(([name,p])=>[name,{registeredExpected:p.registered,stages:p.keys.map(key=>{const row=report.stages.find(r=>r.name==="new-"+key);return {key,status:row?.status??"not run",counts:row?.tests?.counts??null,exactInventory:row?.tests?.exactInventory??false,zeroUnhandled:row?.tests?.zeroUnhandled??false};})}]));
    report.oldEvidence=bound.oldCohorts.map(c=>({key:c.key,source:c.sha,tests:report.stages.find(r=>r.name==="old-"+c.key)?.tests??null}));
    report.historicalActualProof=bound.historicalActualProof;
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
