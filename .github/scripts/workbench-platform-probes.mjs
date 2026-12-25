// One exact A23 source qualification lane. No release, GUI, deployment or whole-ticket certification.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {execFileSync,spawn} from "node:child_process";
import {createHash} from "node:crypto";
import {platformResources,reason as resourceReason,samplePlatformResources} from "./workbench-admission.mjs";
import {tapFacts,rootTrace} from "./workbench-a23-type-qualification.mjs";
import {qualityDiagnostics} from "./workbench-a23-quality-diagnostics.mjs";
const e=process.env;
const ref="refs/heads/qa/workbench-delivery-a23-49-projects-r2-20261225";
const bound=JSON.parse(fs.readFileSync(new URL("./workbench-joint-scope.json",import.meta.url),"utf8"));
const b=bound.productSource,tree=bound.productTree,productParents=bound.productParents;
const expectedScopeHash="db81bdfb9557baaa59cc5a288578be6f15236f799e06d342af7ba65395530303";
const approved=[...bound.workflowOnlyPaths].sort();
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
const report={
  purpose:"A23 exact project ownership, original root typecheck and independent bounded diagnostics; not A24, release or user journeys",
  productSource:b,productTree:tree,productParents,expected:bound.expected,candidate:e.GITHUB_SHA,run:e.GITHUB_RUN_ID,attempt:e.GITHUB_RUN_ATTEMPT,
  scopeSHA256:expectedScopeHash,originalRootCommand:"pnpm typecheck",thresholds:{startMemoryGiB:10,startVolumeGiB:40,stopMemoryGiB:3,consecutiveLow:2,stopVolumeGiB:10,maximumUsedPercent:85,maximumInodePercent:90,sampleIntervalMs:4000},
  stages:[],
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
      fs.realpathSync.native(product) !== product || head(product) !== expected || git(product,"show","-s","--format=%T",expected)!==tree || git(product,"rev-parse","--path-format=absolute","--git-common-dir")!==git(qa,"rev-parse","--path-format=absolute","--git-common-dir") || !clean(product))
    throw fail("exact detached product worktree, SHA or clean tree unverified");
}
function validate() {
  if(bound.status!=="BOUND-REVIEWED"||bound.qualityInventoryReviewed!==true||bound.qualificationOnly!==true||
     digest(fs.readFileSync(path.join(qa,".github/scripts/workbench-joint-scope.json")))!==expectedScopeHash||
     b!=="c33471e01bdcbe307ce84d62d1ce1b27adc70122"||tree!=="2649068a3a4ae89bde1f60d69d74b245bffbf39f")throw fail("frozen A23 source/manifest binding differs");
  if(Object.keys(bound.ordinary).length!==28||Object.keys(bound.supplemental).length!==21||Object.keys(bound.projectConfigs).length!==49||
     Object.keys(bound.ordinaryCallers).length!==26||Object.keys(bound.ordinary).some(p=>Object.hasOwn(bound.supplemental,p))||
     bound.expected.firstParty!==3481||bound.expected.upstream!==545||bound.fourDomains.combinedAncestry!==true||bound.fourDomains.priorityPaths.length!==16||bound.fourDomains.priorityPaths.some(f=>bound.formatCandidates[f]?.fourDomainPriority!==true)||Object.values(bound.tests).flat().length!==15)throw fail("frozen A23 scope cardinality differs");
  if (
    e.GITHUB_ACTIONS !== "true" || e.GITHUB_EVENT_NAME !== "push" || e.GITHUB_REF !== ref ||
    e.GITHUB_REPOSITORY?.toLowerCase() !== "namewta/huhu" || e.RUNNER_ENVIRONMENT !== "github-hosted" ||
    Object.hasOwn(e,"ELECTRON_RENDERER_URL") ||
    process.platform !== "linux" || process.arch !== "x64" || e.RUNNER_OS !== "Linux" || e.RUNNER_ARCH !== "X64" ||
    e.HUHU_ADMISSION_RUNNER_LABEL !== "ubuntu-22.04" || !e.ImageOS || !e.ImageVersion ||
    !/^[a-f0-9]{40}$/.test(e.GITHUB_SHA ?? "") || !/^\d+$/.test(e.GITHUB_RUN_ID ?? "") ||
    !/^\d+$/.test(e.GITHUB_RUN_ATTEMPT ?? "") || !path.isAbsolute(e.RUNNER_TEMP ?? "") ||
    fs.realpathSync.native(e.GITHUB_WORKSPACE) !== qa
  ) throw fail("exact hosted QA context unverified");
  checkQa();
  for(const [f,expected] of [
    [".github/scripts/workbench-a23-format-pair-diagnose.mjs",bound.historicalFormat.driverSHA256],
    [".github/scripts/workbench-a23-quality-diagnostics.mjs",bound.qualityDiagnosticsSHA256]
  ]){
    const p=path.join(qa,f);
    if(fs.realpathSync.native(p)!==p||!fs.lstatSync(p).isFile()||digest(fs.readFileSync(p))!==expected)throw fail("fixed QA helper identity differs");
  }
  parent(e.GITHUB_SHA,b);
  requirePaths(b,e.GITHUB_SHA,approved);
  if(git(qa,"show","-s","--format=%T",b)!==tree||JSON.stringify(git(qa,"show","-s","--format=%P",b).split(" "))!==JSON.stringify(productParents))throw fail("exact integrated source tree and recorded parents differ");
  for(const tip of [...productParents,bound.old.source])git(qa,"merge-base","--is-ancestor",tip,b);
  report.workflowOnlyPaths=approved;
  report.ancestry=[...productParents,bound.old.source,b,e.GITHUB_SHA];
  report.runner = { release: os.release(), imageOS: e.ImageOS, imageVersion: e.ImageVersion,
    node: process.version, sqlite: process.versions.sqlite };
}
function initDirectory(mode) {
  const base = fs.realpathSync.native(e.RUNNER_TEMP);
  own = path.join(base, `j0-${e.GITHUB_RUN_ID}-${e.GITHUB_RUN_ATTEMPT}`);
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
    if (fs.readdirSync(own).some((entry)=>entry!=="public"))throw fail("stale private run directory");
    const prior=JSON.parse(fs.readFileSync(path.join(publicDir,"summary.json"),"utf8"));
    if(prior.candidate!==e.GITHUB_SHA||prior.run!==e.GITHUB_RUN_ID||prior.attempt!==e.GITHUB_RUN_ATTEMPT||
      prior.productSource!==b||prior.productTree!==tree||prior.scopeSHA256!==expectedScopeHash||
      prior.status!=="initial admission passed; not verification")throw fail("initial admission record unverified for this run");
    fs.mkdirSync(scratch, { mode: 0o700 });
    if(fs.realpathSync.native(scratch)!==scratch||!fs.lstatSync(scratch).isDirectory())
      throw fail("owned fixture scratch is not canonical");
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
function configureStore(log) {
  const actual = fs.readFileSync(log, "utf8").trim();
  const relative = path.relative(storeBase, actual);
  if (!path.isAbsolute(actual) || /[\r\n]/.test(actual) || relative === ".." || relative.startsWith("../") ||
      path.isAbsolute(relative) || fs.realpathSync.native(storeBase) !== storeBase)
    throw fail("actual pnpm store not under owned store directory");
  e.HUHU_QA_PNPM_STORE_PATH = actual;
  report.dependencyStore = { owned: true, actualPathDigest: digest(actual) };
}

function stages() {
  const helper=path.join(qa,".github/scripts/workbench-a23-type-qualification.mjs"), list=[];
  const add=(name,before,after,args,seconds,needs=[],extra={})=>list.push({name,before,after,args,seconds,needs,...extra});
  const control=(name,seconds,needs,proof)=>add(name,b,b,["node",helper,name,product,own],seconds,needs,{proof});
  add("create-product",null,b,["git","worktree","add","--detach",product,b],120);
  add("pnpm-version",b,b,["pnpm","--version"],60,["create-product"]);
  add("pnpm-store",b,b,["pnpm","store","path","--store-dir="+storeBase],60,["pnpm-version"]);
  add("frozen-install",b,b,["pnpm","install","--frozen-lockfile","--store-dir="+storeBase],40*60,["pnpm-store"]);
  control("instrument-controls",120,["frozen-install"],"instrument-controls-proof");
  control("old-declaration",180,["instrument-controls"],"old-declaration-proof");
  add("new-controls",b,b,["node","--test","--test-concurrency=1","--test-reporter=tap",...Object.keys(bound.tests)],300,["old-declaration"]);
  control("membership",300,["new-controls"],"membership-proof");
  add("typecheck",b,b,["pnpm","typecheck"],30*60,["old-declaration","new-controls","membership"]);
  control("failure-location",240,["membership"],"failure-location-proof");
  add("format",b,b,["pnpm","format:check"],10*60,["membership"]);
  add("lint",b,b,["pnpm","lint"],15*60,["membership"]);
  control("format-pair-prepare",180,["membership"],"format-pair-prepare-proof");
  add("format-proof",b,b,["node",path.join(qa,".github/scripts/workbench-a23-format-pair-diagnose.mjs"),path.join(own,"format-pair","input"),product,path.join(own,"format-pair","after")],240,["format-pair-prepare"],{historicalPair:true});
  control("changed-format-proposal",720,["membership"],"changed-format-proposal-proof");
  if(JSON.stringify(list.map(s=>s.name))!==JSON.stringify(bound.stages))throw fail("unexpected stage list");
  return list;
}
function supportInputs() {
  const out={};
  for(const [f,v] of Object.entries({...bound.support,...bound.projectConfigs})) {
    const p=path.join(product,f);
    if(fs.realpathSync.native(p)!==p||!fs.lstatSync(p).isFile())throw fail("unsafe physical source input");
    const bytes=fs.readFileSync(p);
    if(bytes.length!==v.bytes||digest(bytes)!==v.sha256||git(product,"rev-parse","HEAD:"+f)!==v.blob)throw fail("bound source bytes changed");
    out[f]=v.sha256;
  }
  return out;
}

function fixedPrivate(root,file,hash,bytes){
  if(typeof file!=="string"||path.isAbsolute(file)||file.split("/").includes("..")||!/^[A-Za-z0-9_@./-]+$/.test(file))throw fail("unsafe bounded source path");
  const p=path.join(root,file);
  if(!fs.existsSync(p)||fs.realpathSync.native(p)!==p||!fs.lstatSync(p).isFile())throw fail("missing bounded physical source");
  const raw=fs.readFileSync(p);
  if(raw.length>16*1024*1024||raw.length!==bytes||digest(raw)!==hash)throw fail("bounded source digest differs");
  return raw;
}
function exportBytes(folder,file,raw){
  const p=path.join(publicDir,folder,file);
  if(!/^[A-Za-z0-9_@./-]+$/.test(file)||path.isAbsolute(file)||file.split("/").includes(".."))throw fail("unbound public source path");
  fs.mkdirSync(path.dirname(p),{recursive:true,mode:0o700});
  if(fs.realpathSync.native(path.dirname(p))!==path.dirname(p))throw fail("unsafe public source location");
  fs.writeFileSync(p,raw,{flag:"wx",mode:0o600});
}
function historicalFormatReceipt(code){
  const pair=path.join(own,"format-pair"), input=path.join(pair,"input"), after=path.join(pair,"after");
  const file=path.join(after,"format-pair-proof.json");
  if(!fs.existsSync(file))return {qualified:false,receiptMissing:true,diagnosticOnly:true};
  if(fs.realpathSync.native(file)!==file||!fs.lstatSync(file).isFile()||fs.statSync(file).size>256*1024)throw fail("unsafe historical format receipt");
  const value=JSON.parse(fs.readFileSync(file,"utf8"));
  if(value.product!==bound.historicalFormat.source||value.qa!==bound.historicalFormat.binding.qa||!Array.isArray(value.files)||value.files.length>2||
    new Set(value.files.map(x=>x.file)).size!==value.files.length||value.files.some(x=>!bound.formatFiles.includes(x.file)))throw fail("historical pair identity differs");
  const rows=[];
  for(const row of value.files){
    const prior=bound.historicalFormat.files[row.file],before=fixedPrivate(input,row.file,prior.sha256,prior.bytes);
    // Source after byte length isn't in the original driver; its digest
    // remains independently verified and its actual length is recorded.
    const afterFile=path.join(after,row.file);
    if(fs.realpathSync.native(afterFile)!==afterFile||!fs.lstatSync(afterFile).isFile()||fs.statSync(afterFile).size>256*1024)throw fail("unsafe formatted historical source");
    const formatted=fs.readFileSync(afterFile);
    if(row.beforeSHA256!==prior.sha256||digest(formatted)!==row.afterSHA256)throw fail("historical source identity differs");
    const base=path.basename(row.file);
    const e1=fixedPrivate(after,"emit/"+base+".before.js",row.emitBeforeSHA256,row.emitBeforeBytes);
    const e2=fixedPrivate(after,"emit/"+base+".after.js",row.emitAfterSHA256,row.emitAfterBytes);
    if(e1.equals(e2)!==row.emitEqual)throw fail("historical emit equality differs");
    exportBytes("historical-format/before",row.file,before);
    exportBytes("historical-format/after",row.file,formatted);
    exportBytes("historical-format/emit",base+".before.js",e1);
    exportBytes("historical-format/emit",base+".after.js",e2);
    rows.push({...row,beforeBytes:before.length,afterBytes:formatted.length});
  }
  const qualified=code===0&&value.qualified===true&&value.untouchedInput===true&&value.officialBaselineExact===true&&rows.length===2&&rows.every(r=>r.emitEqual&&r.astBeforeSHA256===r.astAfterSHA256&&r.diagnosticsBefore.length===0&&r.diagnosticsAfter.length===0);
  const result={...value,files:rows,qualified,diagnosticOnly:true,originalGateNotReplaced:true};
  writePublic("format-proof-proof.json",result);return result;
}
function changedProposalReceipt(value){
  if(!Array.isArray(value.files)||value.files.length>Object.keys(bound.formatCandidates).length||value.source!==b||value.productUnchanged!==true||
    new Set(value.files.map(x=>x.file)).size!==value.files.length)throw fail("changed format proposal identity differs");
  let exported=0;
  const priority=[];
  for(const row of value.files){
    const prior=bound.formatCandidates[row.file];
    if(!prior||row.beforeSHA256!==prior.sha256||row.beforeBytes!==prior.bytes||row.kind!==prior.kind)throw fail("format source outside exact candidate");
    const q=path.join(own,"changed-format-proposal");
    const a=fixedPrivate(path.join(q,"input"),row.file,row.beforeSHA256,row.beforeBytes);
    const z=fixedPrivate(path.join(q,"after"),row.file,row.afterSHA256,row.afterBytes);
    if((!a.equals(z))!==row.changed)throw fail("format difference mismatch");
    if(prior.fourDomainPriority===true){
      if(bound.fourDomains.currentInputs[row.file]?.current.sha256!==prior.sha256||
        ![0,1].includes(row.beforeCheckExit)||!Number.isSafeInteger(row.afterCheckExit)||row.afterCheckExit<0)throw fail("four-owner per-file phase unverified");
      priority.push({file:row.file,beforeCheckExit:row.beforeCheckExit,afterCheckExit:row.afterCheckExit,beforeSHA256:row.beforeSHA256,afterSHA256:row.afterSHA256,changed:row.changed,
        sameBytesAs557:bound.fourDomains.currentInputs[row.file].sameBytesAs557});
    }
    if(row.changed){exportBytes("changed-format/before",row.file,a);exportBytes("changed-format/after",row.file,z);exported++;}
  }
  const pathComplete=JSON.stringify(priority.map(x=>x.file).sort())===JSON.stringify([...bound.fourDomains.priorityPaths].sort());
  writePublic("four-owner-format-proposal.json",{priorSource:bound.fourDomains.priorNewSource,currentSource:b,priority,exactInventory:pathComplete,priorActualNotCurrent:true,diagnosticOnly:true,applied:false});
  return {exported,priorityFiles:priority.length,complete:value.files.length===Object.keys(bound.formatCandidates).length&&pathComplete&&priority.every(x=>x.afterCheckExit===0),diagnosticOnly:true,applied:false};
}

function copyProof(stage,success) {
  const p=path.join(own,stage.proof+".json");
  if(!fs.existsSync(p))return null;
  if(fs.realpathSync.native(p)!==p||!fs.lstatSync(p).isFile()||fs.statSync(p).size>2*1024*1024)throw fail("private structured receipt unsafe");
  const value=JSON.parse(fs.readFileSync(p,"utf8"));
  // Helper receipts contain fixed-path/coordinate/hashes only; no private raw log, token or stderr.
  writePublic(stage.name+"-proof.json",value);
  const proposal=stage.name==="changed-format-proposal"?changedProposalReceipt(value):null;
  return {receiptSHA256:digest(fs.readFileSync(p)),bytes:fs.statSync(p).size,
    ...(stage.name==="membership"&&{firstParty:value.membership?.firstPartyDirect,upstreamSeparate:value.membership?.upstreamExpected,distinctProjects:value.membership?.distinct,supplemental:value.membership?.supplemental,semanticCompilerRun:false}),
    ...(stage.name==="old-declaration"&&{realOldTestExit:value.trial?.code,oldMissing:value.membership?.missing,restored:value.preconditionRestored}),
    ...(proposal&&{proposal}),
    ...(stage.name==="instrument-controls"&&{checks:value.rows?.length,passed:value.passed}),
    ...(stage.name==="failure-location"&&{originalRootStillFailed:value.originalRootStillFailed,independent:value.independent?.status})};
}
function formatObserved(log,code) {
  const tracked=new Set(git(product,"ls-files","-z").split("\0").filter(Boolean));
  const bytes=fs.readFileSync(log);
  if(bytes.length>12*1024*1024)throw fail("original format log exceeds exact bound");
  const text=bytes.toString("utf8").replace(/\x1b\[[0-9;]*m/g,"");
  const files=text.split(/\r?\n/).flatMap(l=>{
    const f=/^\s*([A-Za-z0-9_@./-]+)\s+\(\d+(?:\.\d+)?ms\)\s*$/.exec(l)?.[1];
    return f&&tracked.has(f)?[f]:[];
  });
  return {originalExitCode:code,logBytes:bytes.length,logSHA256:digest(bytes),trackedFormatPaths:[...new Set(files)].sort(),diagnosticsOnly:true};
}
async function runStage(stage) {
  const record={name:stage.name,before:stage.before,expectedAfter:stage.after,status:"not run",at:new Date().toISOString()};
  report.stages.push(record); persist();
  if(hardStopped||interrupted){record.reason="hard stop or interruption";persist();return;}
  if(stage.needs?.some(n=>report.stages.find(v=>v.name===n)?.status!=="passed")){
    record.reason="failed prerequisite";persist();return;
  }
  if(stage.name==="failure-location"){
    const root=report.stages.find(s=>s.name==="typecheck");
    if(root?.exit?.code===0){record.status="not applicable";record.reason="original root exited zero; no additional compiler";}
    else if(root?.supervisor?.outcome!=="child-exit"||!root.supervisor.drained||!Number.isSafeInteger(root.exit?.code)||root.exit.code<1||root.exit.code>=124){record.reason="no naturally completed original nonzero root eligible for diagnosis";}
    if(record.reason){persist();return;}
  }
  const log=path.join(own,stage.name+".log"),stopFile=path.join(own,stage.name+".stop"),supervisorFile=path.join(own,stage.name+"-supervisor.json");
  const samples=path.join(publicDir,stage.name+"-resources.jsonl");
  const sampleRecord=(value,kind)=>fs.appendFileSync(samples,JSON.stringify({kind,at:new Date().toISOString(),...value})+"\n");
  let child,timer,killTimer,previous,preflight,exit,childError;
  let exited=false,reason,low=0;
  const kill=why=>{
    if(reason)return;
    reason=why;hardStopped=true;
    if(child?.pid&&!exited){
      try{fs.writeFileSync(stopFile,why,{flag:"wx"});}catch{process.exit(1);}
      killTimer=setTimeout(()=>{
        if(exited)return;
        record.status="failed";record.reason=why;record.cleanup="owned drain unconfirmed; hosted job teardown required";
        report.status="incomplete";try{persist();}finally{process.exit(1);}
      },7000);
    }
    sampleRecord({reason:why},"hard-stop");
  };
  try{
    checkProduct(stage.before);
    if(stage.before&&report.lockfile&&digest(fs.readFileSync(path.join(product,"pnpm-lock.yaml")))!==report.lockfile)throw fail("frozen product lockfile changed between stages");
    if(stage.before&&stage.name!=="pnpm-version"&&stage.name!=="pnpm-store"&&stage.name!=="frozen-install")record.supportInputs=supportInputs();
    if(!stage.args.every(safeToken))throw fail("unexpected owned command token");
    preflight=admission(stage.name);
    previous=samplePlatformResources(preflight);
    sampleRecord(previous,"before");
    if(!initialFloor(previous))throw fail("immediate resource floor not established");
    const fd=fs.openSync(log,"wx");
    try{
      child=spawn("python3",[path.join(qa,".github/scripts/workbench-owned-command.py"),...stage.args],{cwd:stage.before?product:qa,
        env:{...e,HUHU_QA_STOP_FILE:stopFile,HUHU_QA_SUPERVISOR_FILE:supervisorFile,HUHU_QA_SUPERVISOR_PARENT_PID:String(process.pid)},
        detached:true,stdio:["ignore",fd,fd]});
    }finally{fs.closeSync(fd);}
    const done=new Promise(resolve=>{
      child.once("error",error=>{childError=error;exited=true;resolve();});
      child.once("close",(code,signal)=>{exit={code,signal};exited=true;resolve();});
    });
    stopCurrent=kill;
    const started=performance.now();let lastSample=started;
    record.status="running";persist();
    const tick=()=>{
      if(exited||reason)return;
      const now=performance.now();
      try{
        if(now-started>=stage.seconds*1000)return kill("owned stage deadline");
        if(now-lastSample>5000)return kill("resource sample scheduling gap exceeded 5 s");
        lastSample=now;
        const current=samplePlatformResources(preflight);
        sampleRecord(current,"running");
        if(performance.now()-now>5000)return kill("resource sample missed hard-stop interval");
        if(!current.diskQualified)return kill("relevant volume crossed hard limit");
        if(!sameOom(previous.oomCounters,current.oomCounters))return kill("native OOM counter changed");
        previous=current;low=current.availableGiB<3?low+1:0;
        if(low>=2)return kill("two consecutive effective memory samples below 3 GiB");
        timer=setTimeout(tick,Math.max(0,4000-(performance.now()-now)));
      }catch{kill("runtime resource observation unverified");}
    };
    timer=setTimeout(tick,4000);
    await done;clearTimeout(timer);clearTimeout(killTimer);record.exit=exit??null;
    if(!childError&&!exit?.signal&&Number.isInteger(exit?.code)){
      if(!fs.existsSync(supervisorFile))throw fail("independent supervisor receipt missing; no stage can be certified");
      record.supervisor=readReceipt(supervisorFile,exit);
    }
    const final=samplePlatformResources(preflight);sampleRecord(final,"after");
    if(reason||!final.diskQualified||!sameOom(previous.oomCounters,final.oomCounters)||(low>=1&&final.availableGiB<3))throw fail(reason??"final resource/OOM hard stop");
    if(childError||exit?.signal||!Number.isInteger(exit?.code)||exit.code>=124||record.supervisor?.outcome!=="child-exit")throw fail("owned stage abnormal exit or supervision loss");
    checkProduct(stage.after);record.observedAfter=stage.after;
    if(stage.proof)record.proof=copyProof(stage,exit.code===0);
    if(stage.name==="format-proof"){
      record.historicalFormat=historicalFormatReceipt(exit.code);
      if(exit.code===0&&!record.historicalFormat.qualified){record.status="incomplete";record.reason="historical exact emit proof not qualified";return;}
    }
    if(stage.name==="changed-format-proposal"&&exit.code===0&&!record.proof?.proposal?.complete){record.status="incomplete";record.reason="changed source coverage not complete";return;}
    if(stage.name==="new-controls"){
      const raw=fs.readFileSync(log,"utf8"),expected=Object.values(bound.tests).flat();
      record.tests=tapFacts(raw,expected,true);writePublic("new-controls-cases.json",record.tests);
      if(!record.tests.qualified){record.status="failed";record.reason="original fifteen controls incomplete";return;}
    }
    if(stage.name==="typecheck"){
      record.originalRootExitCode=exit.code;
      record.semanticTrace=rootTrace(product,own,exit.code);
      writePublic("typecheck-original-trace.json",record.semanticTrace);
      if(exit.code===0&&!record.semanticTrace.qualified){record.status="incomplete";record.reason="original root exited zero but 49-project trace not fully verified";return;}
    }
    if(stage.name==="format"){
      record.quality=formatObserved(log,exit.code);writePublic("format-original-diagnostics.json",record.quality);
    }
    if(stage.name==="lint"){
      try{record.quality=qualityDiagnostics("lint",log,product,git(product,"ls-files","-z").split("\0").filter(Boolean),exit.code);}
      catch{record.quality={unavailable:true,commandExitCode:exit.code,diagnosticOnly:true};}
      writePublic("lint-original-diagnostics.json",record.quality);
    }
    if(exit.code!==0){
      if(["create-product","pnpm-version","pnpm-store","frozen-install"].includes(stage.name))throw fail("owned setup command failed");
      record.status="failed";record.reason="original bounded stage exited nonzero";return;
    }
    if(stage.proof&&!record.proof)throw fail("required structured qualification receipt absent");
    if(stage.name==="pnpm-version"){
      if(fs.readFileSync(log,"utf8").trim()!==bound.versions.pnpm)throw fail("pinned pnpm version unverified");
      report.pnpm=bound.versions.pnpm;
    }
    if(stage.name==="pnpm-store")configureStore(log);
    if(stage.name==="frozen-install"){
      if(!e.HUHU_QA_PNPM_STORE_PATH||!fs.existsSync(path.join(product,"node_modules")))throw fail("actual frozen dependency install unverified");
      report.lockfile=digest(fs.readFileSync(path.join(product,"pnpm-lock.yaml")));
      if(report.lockfile!==bound.support["pnpm-lock.yaml"].sha256)throw fail("frozen lock file differs");
    }
    record.status="passed";
  }catch(error){
    record.status=child?"failed":"blocked";record.reason=resourceReason(error);hardStopped=true;
    if(child&&!exited){
      kill(record.reason);const limit=Date.now()+9000;
      while(!exited&&Date.now()<limit)await sleep(100);
      if(!exited){record.cleanup="owned subreaper did not confirm exit";try{persist();}finally{process.exit(1);}}
    }
  }finally{
    clearTimeout(timer);clearTimeout(killTimer);stopCurrent=undefined;persist();console.log(stage.name,record.status,record.reason??"");
  }
}
try{
  validate();
  const mode=process.argv[2];if(mode!=="--preflight"&&mode!=="--run")throw fail("unexpected QA entry");
  initDirectory(mode);
  if(mode==="--preflight"){
    const initial=admission("runner"),at=performance.now(),sample=samplePlatformResources(initial);
    writePublic("runner-periodic-probe.json",sample);
    if(performance.now()-at>5000||!initialFloor(sample))throw fail("periodic initial resource floor unverified");
    report.status="initial admission passed; not verification";
  }else{
    if(process.versions.node!==bound.versions.nodeExact)throw fail("exact historical/current Node version unverified");
    for(const stage of stages())await runStage(stage);
    if(!hardStopped&&!interrupted)checkProduct(b);
    const root=report.stages.find(s=>s.name==="typecheck"), fmt=report.stages.find(s=>s.name==="format");
    const complete=!hardStopped&&!interrupted&&report.stages.length===stages().length&&report.stages.every(s=>s.status==="passed"||s.name==="failure-location"&&s.status==="not applicable");
    report.qualification={originalRootTypecheck:root?.status??"not run",originalRootExitCode:root?.originalRootExitCode??null,
      actual49Qualified:root?.status==="passed"&&root.semanticTrace?.qualified===true,originalFormat:fmt?.status??"not run",originalLint:report.stages.find(s=>s.name==="lint")?.status??"not run",historicalFormatGate:report.stages.find(s=>s.name==="format-proof")?.status??"not run",formatProposalOnly:report.stages.find(s=>s.name==="changed-format-proposal")?.status??"not run",independentDiagnosticsNeverReplaceRoot:true,wholeProductOrRelease:false};
    report.status=complete?"exact A23 qualification plus original root passed; not A24 or whole-ticket acceptance":"incomplete";
    report.ownedWorktreeDisposition="ephemeral hosted runner teardown, no other worktree touched";
    if(!complete)process.exitCode=1;
  }
}catch(error){
  report.status="blocked";report.reason=resourceReason(error);console.error(report.reason);process.exitCode=1;
}finally{
  if(publicDir){try{persist();}catch{process.exitCode=1;}}
}
