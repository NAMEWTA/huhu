// One exact A23 source qualification lane. No release, GUI, deployment or whole-ticket certification.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {execFileSync,spawn} from "node:child_process";
import {createHash} from "node:crypto";
import {platformResources,reason as resourceReason,samplePlatformResources} from "./workbench-admission.mjs";
const e=process.env;
const ref="refs/heads/qa/workbench-delivery-a23-root-cause-graph-r3-20261226";
const bound=JSON.parse(fs.readFileSync(new URL("./workbench-a23-cause-scope.json",import.meta.url),"utf8"));
const b=bound.newProduct,old=bound.oldProduct,tree=bound.sources[b].tree,productParents=bound.sources[b].parents;
const expectedScopeHash="e1669ad67b6ede3ba4a6f233f7a2e97272b63ff44f02b2b0d7efdd53715d4903";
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
  purpose:"A23 independent root-compiler cause and graph diagnosis; not the original 49-project aggregate, A24, or release",
  productSource:b,productTree:tree,productParents,expectedStages:bound.stages,comparisonSource:old,comparisonTree:bound.sources[old].tree,candidate:e.GITHUB_SHA,run:e.GITHUB_RUN_ID,attempt:e.GITHUB_RUN_ATTEMPT,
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
      fs.realpathSync.native(product) !== product || head(product) !== expected || git(product,"show","-s","--format=%T",expected)!==bound.sources[expected].tree || git(product,"rev-parse","--path-format=absolute","--git-common-dir")!==git(qa,"rev-parse","--path-format=absolute","--git-common-dir") || !clean(product))
    throw fail("exact detached product worktree, SHA or clean tree unverified");
}
function validate() {
  if(bound.status!=="BOUND-REVIEWED"||bound.qualificationOnly!==true||bound.qaRef!==ref||
     digest(fs.readFileSync(path.join(qa,".github/scripts/workbench-a23-cause-scope.json")))!==expectedScopeHash||
     b!=="c33471e01bdcbe307ce84d62d1ce1b27adc70122"||old!=="c63e6204d6f1df169d263eb97dc3bd438d88f520"||e.NODE_OPTIONS!==bound.nodeOptions)throw fail("frozen A23 diagnosis binding differs");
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
  const driver=path.join(qa,".github/scripts/workbench-a23-cause-graph.mjs");
  if(fs.realpathSync.native(driver)!==driver||!fs.lstatSync(driver).isFile()||digest(fs.readFileSync(driver))!==bound.diagnosticSHA256)throw fail("fixed compiler observer differs");
  parent(e.GITHUB_SHA,b);
  requirePaths(b,e.GITHUB_SHA,approved);
  for(const revision of [b,old]){
    const source=bound.sources[revision];
    if(git(qa,"show","-s","--format=%T",revision)!==source.tree||JSON.stringify(git(qa,"show","-s","--format=%P",revision).split(" "))!==JSON.stringify(source.parents))throw fail("exact product tree or parents differ");
    // #562: the full frozen tree is over Node's default 1 MiB child output buffer.
    // Keep a narrow 2 MiB bound for this exact command only, verify every byte
    // and record count before filtering the shared install-input inventory.
    const fullTreeProof = {"c33471e01bdcbe307ce84d62d1ce1b27adc70122":{"bytes":1554023,"sha256":"b26316e3c25dc4bb23cc54a43c8faa6460da647dac964ea4b649fcf417e1861e","records":11682},"c63e6204d6f1df169d263eb97dc3bd438d88f520":{"bytes":1552613,"sha256":"5061d4270ef438e9bddce96fb6777c0eb50f063cb7f1d284725bffcadd8a344f","records":11668}}[revision];
    const rawTree = execFileSync("git", ["ls-tree", "-rz", "--full-tree", revision], {
      cwd: qa, timeout: 15_000, maxBuffer: 2 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"],
    });
    if (!fullTreeProof || rawTree.length !== fullTreeProof.bytes || digest(rawTree) !== fullTreeProof.sha256)
      throw fail("frozen full tree inventory bytes differ");
    const records = rawTree.toString("utf8").split("\0").filter(Boolean);
    if (records.length !== fullTreeProof.records) throw fail("frozen full tree inventory record count differs");
    report.fullTreeInventory ??= {};
    report.fullTreeInventory[revision] = fullTreeProof;
    const inventory={};
    for(const item of records){
      const at=item.indexOf("\t"),meta=item.slice(0,at),name=item.slice(at+1);
      if(name.startsWith("vendor/")||name.startsWith("patches/")||["package.json","pnpm-lock.yaml","pnpm-workspace.yaml",".npmrc",".pnpmfile.cjs","pnpmfile.cjs",".node-version"].includes(name.split("/").at(-1)))inventory[name]=meta;
    }
    if(JSON.stringify(inventory)!==JSON.stringify(bound.sharedInstallInventory)||digest(JSON.stringify(inventory))!==bound.sharedInstallInventorySHA256||git(qa,"rev-parse",revision+":vendor")!==bound.sharedVendorTree)throw fail("shared install/declaration source inventory differs");
    for(const [file,hash] of Object.entries(source.files))if(digest(execFileSync("git",["show",revision+":"+file],{cwd:qa,stdio:["ignore","pipe","pipe"]}))!==hash)throw fail("frozen diagnostic source differs");
  }
  git(qa,"merge-base","--is-ancestor",old,b);
  report.workflowOnlyPaths=approved;
  report.ancestry=[old,...productParents,b,e.GITHUB_SHA];
  report.sharedInstallInventorySHA256=bound.sharedInstallInventorySHA256;
  report.originalAggregateReexecuted=false;
  report.runner = { release: os.release(), imageOS: e.ImageOS, imageVersion: e.ImageVersion,
    node: process.version, sqlite: process.versions.sqlite };
}
function initDirectory(mode) {
  const base = fs.realpathSync.native(e.RUNNER_TEMP);
  own = path.join(base, `ac23-${e.GITHUB_RUN_ID}-${e.GITHUB_RUN_ATTEMPT}`);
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
  const driver=path.join(qa,".github/scripts/workbench-a23-cause-graph.mjs"), scope=path.join(qa,".github/scripts/workbench-a23-cause-scope.json"),list=[];
  const add=(name,before,after,args,seconds,extra={})=>list.push({name,before,after,args,seconds,...extra});
  const observe=(name,revision,mode)=>add(name,revision,revision,["node",driver,product,mode,scope,path.join(own,name+".json")],30*60,{mode});
  add("create-product",null,b,["git","worktree","add","--detach",product,b],120);
  add("pnpm-version",b,b,["pnpm","--version"],60);
  add("pnpm-store",b,b,["pnpm","store","path","--store-dir="+storeBase],60);
  add("frozen-install",b,b,["pnpm","install","--frozen-lockfile","--store-dir="+storeBase],40*60);
  add("vendor-types",b,b,["pnpm","--workspace-concurrency=1","--filter","./vendor/*","run","build:types"],30*60);
  observe("new-plain",b,"plain");
  observe("new-graph",b,"graph");
  add("switch-old",b,old,["git","checkout","--detach",old],120);
  observe("old-graph",old,"graph");
  add("switch-new",old,b,["git","checkout","--detach",b],120);
  observe("new-extended",b,"extended");
  if(JSON.stringify(list.map(s=>s.name))!==JSON.stringify(bound.stages))throw fail("unexpected stage list");
  return list;
}
function copyDiagnostic(stage,exit) {
  const p=path.join(own,stage.name+".json");
  if(!fs.existsSync(p)||fs.realpathSync.native(p)!==p||!fs.lstatSync(p).isFile()||fs.statSync(p).size>4*1024*1024)throw fail("missing or unbounded compiler receipt");
  const proof=JSON.parse(fs.readFileSync(p,"utf8"));
  if(proof.mode!==stage.mode||proof.product!==stage.before||proof.tree!==bound.sources[stage.before].tree||
     proof.node!==bound.node||proof.compiler!==bound.typescript||proof.nodeOptions!==bound.nodeOptions||
     proof.exactOriginalFlags!==(stage.mode==="plain")||JSON.stringify(proof.additionalFlags)!==JSON.stringify(bound.modeDefinitions[stage.mode])||
     (exit.code===0)!==(proof.exit.code===0&&proof.exit.signal===null&&proof.launchError===null)||![0,1].includes(exit.code)||
     !Number.isFinite(proof.elapsedMs)||proof.elapsedMs<0)throw fail("compiler observer identity or transport differs");
  for(const stream of Object.values(proof.streams))if(!Number.isSafeInteger(stream.bytes)||stream.bytes<0||!/^([a-f0-9]{64})$/.test(stream.SHA256))throw fail("compiler stream proof differs");
  if(stage.mode==="graph"){
    const names=proof.graph.trackedRepoRelative, tracked=new Set(git(product,"ls-files","-z").split("\0").filter(Boolean));
    if(!Array.isArray(names)||names.some(f=>typeof f!=="string"||!tracked.has(f))||
       JSON.stringify(names)!==JSON.stringify([...new Set(names)].sort())||
       names.length!==proof.graph.trackedListed||digest(JSON.stringify(names))!==proof.graph.trackedSHA256||
       !exactKeys(proof.graph.requiredTrackedMembersObserved,bound.requiredTrackedGraphMembers)||
       bound.requiredTrackedGraphMembers.some(f=>proof.graph.requiredTrackedMembersObserved[f]!==names.includes(f))||
       (proof.graph.complete&&(!bound.requiredTrackedGraphMembers.every(f=>names.includes(f))||Object.keys(proof.diagnosticsByCode).length!==0||
         proof.exit.code!==0||proof.exit.signal!==null||proof.markers.cappedLineCount!==0||proof.markers.graphUnexpectedLines!==0)))throw fail("tracked compiler graph unverified");
  }
  writePublic(stage.name+".json",proof);
  return {compilerExit:proof.exit,cause:proof.cause,diagnosticsByCode:proof.diagnosticsByCode,graphComplete:proof.graph?.complete??null,
    receiptSHA256:digest(fs.readFileSync(path.join(publicDir,stage.name+".json"))),compilerFiles:proof.compilerFiles};
}
function compareGraphs() {
  const get=(name)=>report.stages.find(s=>s.name===name);
  const left=get("old-graph"),right=get("new-graph");
  if(left?.status!=="observed"||right?.status!=="observed"||!left.observation.graphComplete||!right.observation.graphComplete)return {complete:false,reason:"two naturally complete source graphs absent"};
  const a=JSON.parse(fs.readFileSync(path.join(publicDir,"old-graph.json"),"utf8")), z=JSON.parse(fs.readFileSync(path.join(publicDir,"new-graph.json"),"utf8"));
  if(JSON.stringify(a.compilerFiles)!==JSON.stringify(z.compilerFiles))return {complete:false,reason:"actual compiler bytes differ"};
  const A=new Set(a.graph.trackedRepoRelative),B=new Set(z.graph.trackedRepoRelative);
  const added=[...B].filter(f=>!A.has(f)),removed=[...A].filter(f=>!B.has(f));
  return {complete:true,old:{tracked:A.size,owners:a.graph.byOwner},new:{tracked:B.size,owners:z.graph.byOwner},added,removed,
    sameTrackedClosure:added.length===0&&removed.length===0,scope:"compiler-listed tracked paths, not semantic correctness or proof of one edge causing the difference"};
}
async function runStage(stage) {
  const record={name:stage.name,before:stage.before,expectedAfter:stage.after,status:"not run",at:new Date().toISOString()};
  report.stages.push(record); persist();
  if(hardStopped||interrupted){record.reason="hard stop or interruption";persist();return;}
  if(stage.needs?.some(n=>report.stages.find(v=>v.name===n)?.status!=="passed")){
    record.reason="failed prerequisite";persist();return;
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
    if(!stage.args.every(t=>safeToken(t)||t==="./vendor/*"))throw fail("unexpected owned command token");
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
    if(stage.mode&&!childError&&!exit?.signal&&[0,1].includes(exit?.code)&&record.supervisor?.outcome==="child-exit"&&record.supervisor.drained&&fs.existsSync(path.join(own,stage.name+".json"))){
      try{record.provisionalObservation=copyDiagnostic(stage,exit);}
      catch{record.provisionalObservationUnavailable=true;}
    }
    const final=samplePlatformResources(preflight);sampleRecord(final,"after");
    if(reason||!final.diskQualified||!sameOom(previous.oomCounters,final.oomCounters)||(low>=1&&final.availableGiB<3))throw fail(reason??"final resource/OOM hard stop");
    if(childError||exit?.signal||!Number.isInteger(exit?.code)||exit.code>=124||record.supervisor?.outcome!=="child-exit")throw fail("owned stage abnormal exit or supervision loss");
    checkProduct(stage.after);record.observedAfter=stage.after;
    if(stage.mode){
      record.observation=record.provisionalObservation??copyDiagnostic(stage,exit);
      record.status="observed"; // independent compiler status lives in observation
      return;
    }
    if(exit.code!==0)throw fail("owned setup or source transition failed");
    if(stage.name==="pnpm-version"){
      if(fs.readFileSync(log,"utf8").trim()!==bound.pnpm)throw fail("pinned pnpm version unverified");
      report.pnpm=bound.pnpm;
    }
    if(stage.name==="pnpm-store")configureStore(log);
    if(stage.name==="frozen-install"){
      if(!e.HUHU_QA_PNPM_STORE_PATH||!fs.existsSync(path.join(product,"node_modules")))throw fail("actual frozen dependency install unverified");
      report.lockfile=digest(fs.readFileSync(path.join(product,"pnpm-lock.yaml")));
      if(report.lockfile!==bound.lockSHA256)throw fail("frozen lock file differs");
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
}try {
  validate();
  const mode=process.argv[2];if(mode!=="--preflight"&&mode!=="--run")throw fail("unexpected QA entry");
  initDirectory(mode);
  if(mode==="--preflight"){
    const initial=admission("runner"),at=performance.now(),sample=samplePlatformResources(initial);
    writePublic("runner-periodic-probe.json",sample);
    if(performance.now()-at>5000||!initialFloor(sample))throw fail("periodic initial resource floor unverified");
    report.status="initial admission passed; not verification";
  }else{
    if(process.versions.node!==bound.node)throw fail("exact Node version unverified");
    for(const stage of stages())await runStage(stage);
    if(!hardStopped&&!interrupted)checkProduct(b);
    const comparison=compareGraphs();writePublic("graph-comparison.json",comparison);report.graphComparison=comparison;
    const allObserved=!hardStopped&&!interrupted&&report.stages.length===stages().length&&report.stages.every(s=>["passed","observed"].includes(s.status));
    report.qualification={originalRootTypecheck:"not run in this diagnostic",original49Qualified:false,A24:false,release:false,allDiagnosticStagesObserved:allObserved,graphComparisonComplete:comparison.complete};
    report.status=allObserved&&comparison.complete?"independent diagnosis observed; original aggregate remains unqualified":"incomplete diagnosis";
    report.ownedWorktreeDisposition="ephemeral hosted runner teardown; one exact product worktree switched serially; no other worktree touched";
    if(!allObserved||!comparison.complete)process.exitCode=1;
  }
}catch(error){report.status="blocked";report.reason=resourceReason(error);console.error(report.reason);process.exitCode=1;}
finally{if(publicDir){try{persist();}catch{process.exitCode=1;}}}
