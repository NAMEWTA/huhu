// One exact A23 source qualification lane. No release, GUI, deployment or whole-ticket certification.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {execFileSync,spawn} from "node:child_process";
import {createHash} from "node:crypto";
import {platformResources,reason as resourceReason,samplePlatformResources} from "./workbench-admission.mjs";
import {summarizeManifest,unavailableManifest} from "./workbench-a23-manifest-runtime-report.mjs";
const e=process.env;
const ref="refs/heads/qa/workbench-delivery-a23-homecli-d263-aggregate-r2-20261226";
const bound=JSON.parse(fs.readFileSync(new URL("./workbench-a23-cause-scope.json",import.meta.url),"utf8"));
const b=bound.newProduct,old=bound.oldProduct,tree=bound.sources[b].tree,productParents=bound.sources[b].parents;
const expectedScopeHash="698536bd782732a3629779bd45ca9643e0c9db80ecac4ad15d291f87c54a4e67";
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
  purpose:"A23 #580 remaining HomeCLI owner fixes; exact engine project first, then original aggregate; ordinary synthetic provider fixtures only",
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
     b!=="d2634ce68af82dfa3ba9e640b6660fa18bc3e333"||old!=="f12cae71ebab1c0ddeed0865780778f5ca1a4782"||e.NODE_OPTIONS!==bound.nodeOptions)throw fail("frozen A23 diagnosis binding differs");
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
    const fullTreeProof = source.fullTree;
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
  git(qa,"merge-base","--is-ancestor",bound.historical575.product,old);
  git(qa,"merge-base","--is-ancestor",old,b);
  requirePaths(old,b,bound.expectedProductDelta);
  if(digest(fs.readFileSync(path.join(qa,".github/scripts/workbench-a23-manifest-runtime-report.mjs")))!==bound.runtimeReporterSHA256)throw fail("runtime reporter bytes unverified");
  report.workflowOnlyPaths=approved;
  report.ancestry=[old,...productParents,b,e.GITHUB_SHA];
  report.sharedInstallInventorySHA256=bound.sharedInstallInventorySHA256;
  report.originalAggregateReexecuted=false; report.historical575=bound.historical575; report.historical580=bound.historical580;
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
  const reporter=path.join(qa,".github/scripts/workbench-a23-manifest-runtime-report.mjs");
  const test=(name,cohort)=>add(name,b,b,["pnpm","exec","vitest","run",cohort.file,...(cohort.selectedTitles?["--testNamePattern",cohort.testPattern]:[]),"--maxWorkers=1","--minWorkers=1","--reporter=default","--reporter=json","--reporter="+reporter,"--outputFile.json="+path.join(own,name+".json")],10*60,{cohort});
  add("create-product",null,b,["git","worktree","add","--detach",product,b],120);
  add("parser-controls",b,b,["node",path.join(qa,".github/scripts/workbench-a23-aggregate-parser-controls.mjs")],120);
  add("pnpm-version",b,b,["pnpm","--version"],60);
  add("pnpm-store",b,b,["pnpm","store","path","--store-dir="+storeBase],60);
  add("frozen-install",b,b,["pnpm","install","--frozen-lockfile","--store-dir="+storeBase],40*60);
  add("vendor-types",b,b,["pnpm","--workspace-concurrency=1","--filter","./vendor/*","run","build:types"],30*60);
  observe("homecli-engine",b,"homecli-engine");
  add("aggregate",b,b,["pnpm","typecheck"],90*60,{needs:["homecli-engine"],aggregate:true});
  for(const cohort of bound.cohorts)test(cohort.stage,cohort);
  if(JSON.stringify(list.map(s=>s.name))!==JSON.stringify(bound.stages))throw fail("unexpected stage list");
  return list;
}
function copyDiagnostic(stage,exit) {
  const p=path.join(own,stage.name+".json");
  if(!fs.existsSync(p)||fs.realpathSync.native(p)!==p||!fs.lstatSync(p).isFile()||fs.statSync(p).size>4*1024*1024)throw fail("missing or unbounded compiler receipt");
  const proof=JSON.parse(fs.readFileSync(p,"utf8"));
  if(proof.mode!==stage.mode||proof.product!==stage.before||proof.tree!==bound.sources[stage.before].tree||
     proof.node!==bound.node||proof.compiler!==bound.typescript||proof.nodeOptions!==bound.nodeOptions||
     JSON.stringify(proof.compilerFiles)!==JSON.stringify(bound.historical575.rootCompilerFiles)||
     proof.project!=="plugins/homecli/tsconfig.engine.json"||proof.exactOriginalFlags!==true||JSON.stringify(proof.additionalFlags)!==JSON.stringify(bound.modeDefinitions[stage.mode])||
     (exit.code===0)!==(proof.exit.code===0&&proof.exit.signal===null&&proof.launchError===null)||![0,1].includes(exit.code)||
     !Number.isFinite(proof.elapsedMs)||proof.elapsedMs<0)throw fail("compiler observer identity or transport differs");
  for(const stream of Object.values(proof.streams))if(!Number.isSafeInteger(stream.bytes)||stream.bytes<0||!/^([a-f0-9]{64})$/.test(stream.SHA256))throw fail("compiler stream proof differs");
  if(stage.mode==="graph"||stage.mode==="owner-graph"){
    const names=proof.graph.trackedRepoRelative, tracked=new Set(git(product,"ls-files","-z").split("\0").filter(Boolean));
    if(!Array.isArray(names)||names.some(f=>typeof f!=="string"||!tracked.has(f))||
       JSON.stringify(names)!==JSON.stringify([...new Set(names)].sort())||
       names.length!==proof.graph.trackedListed||digest(JSON.stringify(names))!==proof.graph.trackedSHA256||
       !exactKeys(proof.graph.requiredTrackedMembersObserved,bound.requiredTrackedGraphMembers[stage.mode])||
       bound.requiredTrackedGraphMembers[stage.mode].some(f=>proof.graph.requiredTrackedMembersObserved[f]!==names.includes(f))||
       (proof.graph.complete&&(!bound.requiredTrackedGraphMembers[stage.mode].every(f=>names.includes(f))||Object.keys(proof.diagnosticsByCode).length!==0||
         proof.exit.code!==0||proof.exit.signal!==null||proof.markers.cappedLineCount!==0||proof.markers.graphUnexpectedLines!==0)))throw fail("tracked compiler graph unverified");
  }
  if(!Array.isArray(proof.diagnosticRows)||proof.diagnosticRows.some(row=>!exactKeys(row,["file","line","column","code","registryMention","contractRegistryMention"])||
     (row.file!==null&&!git(product,"ls-files","--",row.file))||typeof row.registryMention!=="boolean"||typeof row.contractRegistryMention!=="boolean"||
     !/^TS[0-9]+$/.test(row.code)))throw fail("compiler diagnostic source projection unverified");
  if(!Number.isSafeInteger(proof.markers.diagnosticRowsOmitted)||proof.markers.diagnosticRowsOmitted<0||proof.diagnosticRows.length>1024||
    proof.diagnosticRows.length+proof.markers.diagnosticRowsOmitted!==Object.values(proof.diagnosticsByCode).reduce((a,v)=>a+v,0))throw fail("compiler diagnostic count differs");
  const perFile=Object.fromEntries(Object.keys(bound.historical575.byFile).map(file=>[file,proof.diagnosticRows.filter(row=>row.file===file).length]));
  const comparison={historicalByFile:bound.historical575.byFile,previous580ByFile:bound.historical580.byFile,previous580DiagnosticCount:bound.historical580.total,currentObservedByFile:perFile,totalCurrent:Object.values(proof.diagnosticsByCode).reduce((a,v)=>a+v,0),
    omitted:proof.markers.diagnosticRowsOmitted,otherOrUnresolved:proof.diagnosticRows.filter(row=>!Object.hasOwn(perFile,row.file)).length,
    oldDiagnosticCount:518,scope:"fresh direct single exact project; historical source different; rows not aligned by modified line number"};
  writePublic("homecli-engine-comparison.json",comparison);
  writePublic(stage.name+".json",proof);
  return {compilerExit:proof.exit,cause:proof.cause,diagnosticsByCode:proof.diagnosticsByCode,graphComplete:proof.graph?.complete??null,
    receiptSHA256:digest(fs.readFileSync(path.join(publicDir,stage.name+".json"))),compilerFiles:proof.compilerFiles,
    diagnosticRows:proof.diagnosticRows,markers:proof.markers,launchError:proof.launchError,homecliMembership:proof.homecliMembership};
}
function compilerStagePassed(stage,observation){
  const noAbnormal=observation.compilerExit.signal===null&&observation.launchError===null&&observation.markers.heapFatal===0&&observation.markers.cappedLineCount===0&&observation.markers.diagnosticRowsOmitted===0;
  if(!noAbnormal)return false;
  const m=observation.homecliMembership;
  const membership=m?.configurationReadable===true&&m.errorCount===0&&Number.isSafeInteger(m.rootFiles)&&m.rootFiles===bound.homecliExpectedRootFiles&&
    exactKeys(m.required,bound.homecliRequiredPaths)&&Object.values(m.required).every(v=>v===true)&&
    exactKeys(m.strict,["strict","noUncheckedIndexedAccess","exactOptionalPropertyTypes","noImplicitOverride","noEmit","allowJs","checkJs","noCheckForbidden"])&&Object.values(m.strict).every(v=>v===true);
  return membership&&observation.compilerExit.code===0&&observation.diagnosticRows.length===0&&
    (!(stage.mode==="graph"||stage.mode==="owner-graph")||observation.graphComplete===true);
}
// The actual original stock command is never replaced. Parse only bounded
// known stage names and known workspace markers; private log stays private.
function aggregateReceipt(log,exit){
  const size=fs.statSync(log).size;
  if(size>12*1024*1024)return {verified:false,bytes:size,reason:"aggregate log exceeds observation bound"};
  const raw=fs.readFileSync(log), text=raw.toString("utf8").replace(/\x1b\[[0-9;]*[A-Za-z]/g,"");
  const direct=[...text.matchAll(/^TypeScript directly owned roots:\s*(\d+)\s*\/\s*(\d+)\s*$/gm)].map(m=>[Number(m[1]),Number(m[2])]);
  const upstream=[...text.matchAll(/^Upstream editor tests without direct typecheck \(not certified\):\s*(\d+)\s*$/gm)].map(m=>Number(m[1]));
  const known=new Set(bound.supplementalConfigs),supp=[...text.matchAll(/^TypeScript:\s*(\S+)\s*$/gm)].map(m=>m[1]);
  const exactSupp=JSON.stringify(supp)===JSON.stringify(bound.supplementalConfigs);
  const lines=text.split(/\r?\n/u).map(line=>line.trim());
  const scopes=lines.map((line,index)=>{
    const match=/^Scope: (\d+) of (\d+) workspace projects$/u.exec(line);
    return match?{index,count:Number(match[1]),total:Number(match[2])}:null;
  }).filter(Boolean);
  const workspaceTotal=bound.workspaceInventory.length+1;
  const expectedScopes=[[Object.keys(bound.vendorBuildCommands).length,workspaceTotal],[bound.workspaceInventory.length,workspaceTotal]];
  const scopeVerified=JSON.stringify(scopes.map(({count,total})=>[count,total]))===JSON.stringify(expectedScopes);
  const rootBanner=lines.indexOf("$ "+bound.rootTypecheckScript),sourceBanner=lines.indexOf("$ "+bound.sourceTypecheckScript);
  const fixedRootBanners=lines.filter(line=>line==="$ "+bound.rootTypecheckScript).length===1&&
    lines.filter(line=>line==="$ "+bound.sourceTypecheckScript).length===1;
  const commands=(slice)=>slice.filter(line=>line.startsWith("$ ")).map(line=>line.slice(2));
  const counts=(list)=>Object.fromEntries([...new Set(list)].sort().map(command=>[command,list.filter(x=>x===command).length]));
  const expectedVendor=counts(Object.values(bound.vendorBuildCommands)),expectedWorkspace=counts(Object.values(bound.workspaceTypecheckCommands));
  const hasBoundaries=scopeVerified&&fixedRootBanners&&rootBanner<scopes[0].index&&scopes[0].index<sourceBanner&&sourceBanner<scopes[1].index;
  const vendorObserved=hasBoundaries?commands(lines.slice(scopes[0].index+1,sourceBanner)):[];
  const workspaceObserved=hasBoundaries?commands(lines.slice(scopes[1].index+1)):[];
  const exactVendor=JSON.stringify(counts(vendorObserved))===JSON.stringify(expectedVendor);
  const exactWorkspace=JSON.stringify(counts(workspaceObserved))===JSON.stringify(expectedWorkspace);
  // A named reporter must prove the exact owner, phase, complete command and
  // ordered natural completion marker, not a recognizable owner prefix.
  // Unknown/malformed markers are counted only, never emitted.
  const namedRows=lines.flatMap((line,index)=>{
    const m=/^(.*?) (typecheck|build:types)(\$.*|: Done.*)$/u.exec(line);
    if(!m)return [];
    const start=m[3].startsWith("$");
    return [{owner:m[1],phase:m[2],index,start,
      command:start&&m[3].startsWith("$ ")?m[3].slice(2):null,
      exactDone:!start&&m[3]===": Done"}];
  });
  const commandFor=(row)=>row.phase==="build:types"?bound.vendorBuildCommands:bound.workspaceTypecheckCommands;
  const unknownNamedCount=namedRows.filter(row=>!Object.hasOwn(commandFor(row),row.owner)).length;
  const inPhase=(row)=>hasBoundaries&&(row.phase==="build:types"
    ? row.index>scopes[0].index&&row.index<sourceBanner
    : row.index>scopes[1].index);
  function namedPhase(commandMap,phase){
    return Object.entries(commandMap).map(([owner,command])=>{
      const rows=namedRows.filter(row=>row.owner===owner&&row.phase===phase);
      const starts=rows.filter(row=>row.start),dones=rows.filter(row=>!row.start);
      return {owner,started:starts.length,done:dones.length,
        exactCommand:starts.length===1&&starts[0].command===command,
        exactDone:dones.length===1&&dones[0].exactDone,
        correctPhase:rows.length===2&&rows.every(inPhase),
        ordered:starts.length===1&&dones.length===1&&starts[0].index<dones[0].index};
    });
  }
  const namedWorkspaces=namedPhase(bound.workspaceTypecheckCommands,"typecheck");
  const namedVendors=namedPhase(bound.vendorBuildCommands,"build:types");
  const validNamedRow=row=>row.started===1&&row.done===1&&row.exactCommand&&row.exactDone&&row.correctPhase&&row.ordered;
  const namedVendorCommands=namedRows.filter(row=>row.start&&row.phase==="build:types").map(row=>row.command);
  const namedWorkspaceCommands=namedRows.filter(row=>row.start&&row.phase==="typecheck").map(row=>row.command);
  // Check known values before constructing the multiset, avoiding any arbitrary
  // output keys in the sanitized receipt.
  const namedVendorExact=namedVendorCommands.every(command=>typeof command==="string"&&Object.hasOwn(expectedVendor,command))&&
    JSON.stringify(counts(namedVendorCommands))===JSON.stringify(expectedVendor);
  const namedWorkspaceExact=namedWorkspaceCommands.every(command=>typeof command==="string"&&Object.hasOwn(expectedWorkspace,command))&&
    JSON.stringify(counts(namedWorkspaceCommands))===JSON.stringify(expectedWorkspace);
  const extraAnonymousCount=lines.filter(line=>line.startsWith("$ ")&&line!=="$ "+bound.rootTypecheckScript&&line!=="$ "+bound.sourceTypecheckScript).length;
  const namedVerified=hasBoundaries&&unknownNamedCount===0&&extraAnonymousCount===0&&namedVendorExact&&namedWorkspaceExact&&
    namedRows.length===2*(namedWorkspaces.length+namedVendors.length)&&namedWorkspaces.every(validNamedRow)&&namedVendors.every(validNamedRow);
  // For the actual pnpm 12 anonymous serial format there is deliberately no
  // per-owner trace claim. Scope + complete exact command multiset and real stock
  // aggregate exit zero verify the original invocation, not individual timing.
  const anonymousVerified=hasBoundaries&&exactVendor&&exactWorkspace&&
    namedRows.length===0;
  const format=namedVerified?"named":anonymousVerified?"anonymous-serial-exact-multisets":"unreconciled";
  const knownCounts=(list,allowed)=>Object.fromEntries(Object.entries(counts(list)).filter(([command])=>Object.hasOwn(allowed,command)));

  const directVerified=direct.length===1&&direct[0][0]===bound.expectedDirectTyped&&direct[0][1]===bound.expectedDirectTyped;
  const upstreamVerified=upstream.length===1&&upstream[0]===bound.expectedUpstreamTests;
  const workspaceVerified=namedVerified||anonymousVerified;
  return {verified:exit.code===0&&directVerified&&upstreamVerified&&exactSupp&&workspaceVerified,
    actualExit:exit,bytes:raw.length,SHA256:digest(raw),direct,upstream,directVerified,upstreamVerified,
    observedSupplemental:supp.filter(n=>known.has(n)),unknownSupplementalCount:supp.filter(n=>!known.has(n)).length,exactSupp,
    scopeCounts:scopes.map(({count,total})=>[count,total]),scopeVerified,format,workspaceVerified,
    namedWorkspaceObservations:namedWorkspaces,namedVendorObservations:namedVendors,
    namedFormat:{rowCount:namedRows.length,unknownNamedCount,extraAnonymousCount,namedVendorExact,namedWorkspaceExact,namedVerified},
    anonymousSerial:{exactVendor,exactWorkspace,expectedVendor,expectedWorkspace,
      observedVendor:knownCounts(vendorObserved,expectedVendor),observedWorkspace:knownCounts(workspaceObserved,expectedWorkspace),
      unknownVendorCount:vendorObserved.filter(v=>!Object.hasOwn(expectedVendor,v)).length,
      unknownWorkspaceCount:workspaceObserved.filter(v=>!Object.hasOwn(expectedWorkspace,v)).length,
      perOwnerAttribution:"unobserved; exact stock command aggregate and fixed full owner inventory only"},
    declaredWorkspaceOwners:bound.workspaceInventory,
    aggregateReturnedZero:exit.code===0,heapFatalCount:[...text.matchAll(/FATAL ERROR:.*(?:heap out of memory|Reached heap limit|Ineffective mark-compacts)/gi)].length};
}
function aggregateBoundary(log, exit, supervision, product, tracked) {
  const state = { actualSupervisorExit: exit, supervision, qualification: false,
    note: "bounded observation only; the unchanged complete aggregate parser remains mandatory" };
  const size = fs.statSync(log).size;
  if (size > 12*1024*1024) return {...state, bytes:size, reason:"aggregate log exceeds observation bound"};
  const raw = fs.readFileSync(log);
  const lines = raw.toString("utf8").replace(/\x1b\[[0-9;]*[A-Za-z]/g,"").split(/\r?\n/u).map(line=>line.trim());
  const unique = (token) => {
    const matches=lines.flatMap((line,index)=>line===token?[index]:[]);
    return matches.length===1?matches[0]:-1;
  };
  const roots = unique("$ "+bound.rootTypecheckScript);
  const source = unique("$ "+bound.sourceTypecheckScript);
  const scopes = lines.flatMap((line,index)=>{
    const m=/^Scope: (\d+) of (\d+) workspace projects$/u.exec(line);
    return m?[{index,n:Number(m[1]),total:Number(m[2])}]:[];
  });
  const total=bound.workspaceInventory.length+1, vCount=Object.keys(bound.vendorBuildCommands).length;
  const correct=(s,n)=>s?.n===n&&s?.total===total;
  const vendorIndex=roots>=0&&scopes.length<=2&&correct(scopes[0],vCount)&&scopes[0].index>roots?scopes[0].index:-1;
  const sourceIndex=vendorIndex>=0&&source>vendorIndex&&(!scopes[1]||scopes[1].index>source)?source:-1;
  function phase(map, kind, from, limit, nextBoundary) {
    const expected=Object.values(map);
    const named=[],anonymous=[];
    let malformed=0;
    if(from<0)return {observed:false,format:"unreconciled",started:null,completedAtLeast:null,ownedCompleted:[],lastCommandIndex:null};
    for(let i=from+1;i<limit;i++){
      const l=lines[i];
      const m=/^(.*?) (typecheck|build:types)(\$.*|: Done.*)$/u.exec(l);
      if(m){
        if(m[2]!==kind||!Object.hasOwn(map,m[1]))malformed++;
        else named.push({owner:m[1],index:i,start:m[3].startsWith("$"),
          valid:m[3]==="$ "+map[m[1]]||m[3]===": Done"});
      }else if(l.startsWith("$ "))anonymous.push({command:l.slice(2),index:i});
    }
    const counts=new Map();
    for(const row of anonymous)counts.set(row.command,(counts.get(row.command)??0)+1);
    const validAnon=malformed===0&&!named.length&&anonymous.length>0&&
      [...counts].every(([cmd,n])=>expected.includes(cmd)&&n<=expected.filter(c=>c===cmd).length);
    if(validAnon){
      // Original pnpm command is --workspace-concurrency=1. A later exact
      // serial start proves the previous invocation returned successfully;
      // the last start alone does not identify its owner or completion.
      const complete=nextBoundary===true&&anonymous.length===expected.length;
      return {observed:true,format:"anonymous-serial",started:anonymous.length,
        completedAtLeast:complete?anonymous.length:Math.max(0,anonymous.length-1),ownedCompleted:[],
        lastCommandIndex:anonymous.at(-1).index};
    }
    const completed=[],started=[];
    let active=null,validNamed=malformed===0&&!anonymous.length&&named.length>0;
    for(const n of named){
      if(!n.valid)validNamed=false;
      if(n.start){
        if(active!==null||started.includes(n.owner))validNamed=false;
        active=n.owner;started.push(n.owner);
      }else{
        if(active!==n.owner||completed.includes(n.owner))validNamed=false;
        else completed.push(n.owner);
        active=null;
      }
    }
    if(validNamed)return {observed:true,format:"named-serial",started:started.length,completedAtLeast:completed.length,
      ownedCompleted:completed,activeOwner:active,lastCommandIndex:named.filter(n=>n.start).at(-1)?.index??null};
    // Do not emit command payload, malformed owner names, or guessed counts.
    return {observed:true,format:"unreconciled",started:null,completedAtLeast:null,ownedCompleted:[],lastCommandIndex:null};
  }
  const vendor=phase(bound.vendorBuildCommands,"build:types",vendorIndex,sourceIndex>=0?sourceIndex:lines.length,sourceIndex>=0);
  const sourceVerified=sourceIndex>=0&&vendor.completedAtLeast===vCount;
  const member=unique("TypeScript directly owned roots: "+bound.expectedDirectTyped+" / "+bound.expectedDirectTyped);
  const upstream=unique("Upstream editor tests without direct typecheck (not certified): "+bound.expectedUpstreamTests);
  const supp=lines.flatMap((line,index)=>{
    const m=/^TypeScript:\s*(\S+)\s*$/u.exec(line);
    return m?[{config:m[1],index}]:[];
  });
  const prefix=sourceVerified&&member>sourceIndex&&upstream>member&&
    supp.length<=bound.supplementalConfigs.length&&supp.every((s,i)=>s.config===bound.supplementalConfigs[i]&&s.index>upstream);
  const workspaceIndex=prefix&&supp.length===bound.supplementalConfigs.length&&correct(scopes[1],bound.workspaceInventory.length)&&
    scopes[1].index>supp.at(-1).index&&scopes.length===2?scopes[1].index:-1;
  const completedSupp=prefix?(workspaceIndex>=0?supp.length:Math.max(0,supp.length-1)):null;
  const fullNatural=exit?.code===0&&exit.signal===null&&supervision?.outcome==="child-exit"&&supervision.drained===true;
  const workspace=phase(bound.workspaceTypecheckCommands,"typecheck",workspaceIndex,lines.length,fullNatural);
  // For serial anonymous pnpm output, preserve only the unique, exact official
  // failure footer for the still-active known owner. Never invent attribution
  // from a relative source filename or a similar-looking package command.
  function failureFooter() {
    if(!["anonymous-serial","named-serial"].includes(workspace.format)||workspaceIndex<0||fullNatural)return null;
    const first=unique("Error: ERR_PNPM_RECURSIVE_RUN_FIRST_FAIL");
    const tail=lines.flatMap((line,index)=>line.startsWith('× "pnpm recursive run" failed in ')?[index]:[]);
    if(first<=workspaceIndex||tail.length!==1||tail[0]<=first)return null;
    const k=tail[0];let ownerPath=lines[k].slice('× "pnpm recursive run" failed in '.length),j=k+1;
    while(j<lines.length&&lines[j].startsWith("│ ")){ownerPath+=lines[j].slice(2);j++;}
    const owner=bound.workspaceInventory.find(name=>path.join(product,name)===ownerPath);
    if(!owner||workspace.lastCommandIndex===null||workspace.lastCommandIndex<=workspaceIndex||workspace.lastCommandIndex>=first||
      (workspace.format==="named-serial"&&workspace.activeOwner!==owner))return null;
    const exactLast=workspace.format==="anonymous-serial"?"$ "+bound.workspaceTypecheckCommands[owner]:
      owner+" typecheck$ "+bound.workspaceTypecheckCommands[owner];
    if(lines[workspace.lastCommandIndex]!==exactLast)return null;
    const childExit=lines.slice(workspace.lastCommandIndex+1,first).flatMap(l=>{
      const m=/^\[ELIFECYCLE\] Command failed with exit code (\d+)\.$/u.exec(l);
      return m?[Number(m[1])]:[];
    });
    const rootExit=lines.slice(j).filter(l=>l!=="");
    if(childExit.length!==1||childExit[0]<1||childExit[0]>255||rootExit.length!==1||
       !/^\[ELIFECYCLE\] Command failed with exit code [1-9]\d*\.$/u.test(rootExit[0]))return null;
    return {owner,childExit:childExit[0],startIndex:workspace.lastCommandIndex,footerIndex:first};
  }
  const footer=failureFooter();
  const diagnostics=[];
  let codeCount=0;
  const knownFile=(base,value)=>{
    if(!base||typeof value!=="string"||value.includes("\0"))return null;
    const rel=path.relative(product,path.resolve(base,value)).split(path.sep).join("/");
    return tracked.has(rel)?rel:null;
  };
  for(let i=0;i<lines.length;i++){
    const line=lines[i],tag=/\berror (TS\d+):/u.exec(line);
    if(!tag)continue;
    codeCount++;
    if(diagnostics.length>=1024)continue;
    let body=line,owner=null,emitterEvidence=null,base=null,config=null;
    if(prefix&&supp.length&&i>supp[0].index&&(workspaceIndex<0||i<workspaceIndex)){
      config=supp.filter(s=>s.index<i).at(-1)?.config??null;
      base=product;
    }else if(footer&&i>footer.startIndex&&i<footer.footerIndex){
      owner=footer.owner;emitterEvidence="verified-last-serial-command-and-failure-footer";base=path.join(product,owner);
      if(body.startsWith(owner+" typecheck: "))body=body.slice((owner+" typecheck: ").length);
    }else if(/^\//u.test(body)){
      // An absolute tracked path can be mapped without identifying an owner.
      base=product;
    }
    const pos=/^(.*)\((\d+),(\d+)\): error TS\d+:/u.exec(body);
    const file=pos?knownFile(base,pos[1]):null;
    const integer=(n)=>Number.isSafeInteger(n)&&n>0&&n<=10000000;
    diagnostics.push({ordinal:codeCount,code:tag[1],file,line:pos&&integer(Number(pos[2]))?Number(pos[2]):null,
      column:pos&&integer(Number(pos[3]))?Number(pos[3]):null,config,owner,emitterEvidence});
  }
  const markerCounts={heapFatal:0,workerOutOfMemory:0,signalTextAbort:0,signalTextKill:0,killedText:0,recursiveFirstFail:0};
  for(const l of lines){
    if(/FATAL ERROR:.*(?:heap out of memory|Reached heap limit|Ineffective mark-compacts)/i.test(l))markerCounts.heapFatal++;
    if(/\bERR_WORKER_OUT_OF_MEMORY\b/.test(l))markerCounts.workerOutOfMemory++;
    if(/\bSIGABRT\b/.test(l))markerCounts.signalTextAbort++;
    if(/\bSIGKILL\b/.test(l))markerCounts.signalTextKill++;
    if(/\bKilled\b/.test(l))markerCounts.killedText++;
    if(l==="Error: ERR_PNPM_RECURSIVE_RUN_FIRST_FAIL")markerCounts.recursiveFirstFail++;
  }
  return {...state,bytes:raw.length,SHA256:digest(raw),rootBannerVerified:roots>=0,
    vendorScopeVerified:vendorIndex>=0,sourceBoundaryVerified:sourceVerified,
    supplemental:{prefixVerified:prefix,expected:bound.supplementalConfigs.length,started:prefix?supp.length:null,
      completed:completedSupp,completedConfigs:prefix?bound.supplementalConfigs.slice(0,completedSupp):[],
      lastStarted:prefix?supp.at(-1)?.config??null:null,followingRecursiveBoundaryVerified:workspaceIndex>=0},
    vendor,workspace,workspaceFailure:footer?{owner:footer.owner,childExit:footer.childExit}:null,
    markerCounts,diagnosticCount:codeCount,diagnostics,diagnosticsCapped:codeCount>diagnostics.length};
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
    if(!stage.args.every((t,i)=>safeToken(t)||t==="./vendor/*"||
      (stage.cohort?.selectedTitles&&stage.args[i-1]==="--testNamePattern"&&t===stage.cohort.testPattern)))throw fail("unexpected owned command token");
    preflight=admission(stage.name);
    previous=samplePlatformResources(preflight);
    sampleRecord(previous,"before");
    if(!initialFloor(previous))throw fail("immediate resource floor not established");
    let childEnv=e;
    if(stage.cohort?.selectedTitles){
      const privateHome=path.join(scratch,stage.name+"-isolated-profile");
      fs.mkdirSync(privateHome,{mode:0o700});
      childEnv={...e};
      for(const key of bound.providerForbiddenEnvironment)delete childEnv[key];
      for(const [key,dir] of Object.entries(bound.providerProfileNames)){
        const target=path.join(privateHome,dir);fs.mkdirSync(target,{mode:0o700});
        if(fs.realpathSync.native(target)!==target||!fs.lstatSync(target).isDirectory())throw fail("provider owned profile unverified");
        childEnv[key]=target;
      }
      record.providerIsolation={privateProfile:true,externalProviderNotSelected:true,scope:stage.cohort.evidenceScope};
    }
    const fd=fs.openSync(log,"wx");
    try{
      child=spawn("python3",[path.join(qa,".github/scripts/workbench-owned-command.py"),...stage.args],{cwd:stage.before?product:qa,
        env:{...childEnv,...(stage.cohort&&{HUHU_QA_CASE_FILE:stage.cohort.file,HUHU_QA_CASE_STAGE:stage.name,
          HUHU_QA_CASE_SHA:stage.before,HUHU_QA_VITEST_RECEIPT:path.join(own,stage.name+"-vitest-receipt.json")}),HUHU_QA_STOP_FILE:stopFile,HUHU_QA_SUPERVISOR_FILE:supervisorFile,HUHU_QA_SUPERVISOR_PARENT_PID:String(process.pid)},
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
    if(stage.aggregate){
      // Retain even a stopped/failed run's bounded observations, never upgrade
      // them to successful projects absent their actual completion boundary.
      report.originalAggregateReexecuted=!!record.supervisor&&record.supervisor.rootExitCode!==null;
      const tracked=new Set(execFileSync("git",["ls-files","-z"],{cwd:product,encoding:"utf8",maxBuffer:16*1024*1024}).split("\0").filter(Boolean));
      record.aggregateBoundary=aggregateBoundary(log,exit,record.supervisor??null,product,tracked);
      writePublic("aggregate-boundary.json",record.aggregateBoundary);
      if(record.supervisor?.outcome==="child-exit"&&record.supervisor.drained&&!childError&&!exit?.signal){
        record.aggregate=aggregateReceipt(log,exit);
        writePublic("aggregate-receipt.json",record.aggregate);
      }
    }
    const final=samplePlatformResources(preflight);sampleRecord(final,"after");
    if(reason||!final.diskQualified||!sameOom(previous.oomCounters,final.oomCounters)||(low>=1&&final.availableGiB<3))throw fail(reason??"final resource/OOM hard stop");
    if(childError||exit?.signal||!Number.isInteger(exit?.code)||exit.code>=124||record.supervisor?.outcome!=="child-exit")throw fail("owned stage abnormal exit or supervision loss");
    checkProduct(stage.after);record.observedAfter=stage.after;
    if(stage.mode){
      record.observation=record.provisionalObservation??copyDiagnostic(stage,exit);
      record.status=compilerStagePassed(stage,record.observation)?"passed":"failed";
      if(record.status==="failed")record.reason="actual exact compiler or source graph criterion unmet";
      return;
    }
    if(stage.cohort){
      const privateReport=path.join(own,stage.name+".json"),receipt=path.join(own,stage.name+"-vitest-receipt.json");
      try{record.tests=summarizeManifest(privateReport,log,receipt,product,stage.name,stage.before,stage.cohort,false,exit.code);}
      catch{record.tests=unavailableManifest(log,stage.cohort);}
      record.status=record.tests.verdict==="passed"?"passed":"failed";
      if(record.status==="failed")record.reason="exact runtime registration or unhandled-error criterion unmet";
      writePublic(stage.name+"-cases.json",record.tests);return;
    }
    if(stage.aggregate){
      report.originalAggregateReexecuted=true;
      record.aggregate=record.aggregate??aggregateReceipt(log,exit);
      writePublic("aggregate-receipt.json",record.aggregate);
      record.status=record.aggregate.verified?"passed":"failed";
      if(record.status==="failed")record.reason="stock aggregate or observed exact inventory criterion unmet";
      return;
    }
    if(exit.code!==0)throw fail("owned setup or source transition failed");
    if(stage.name==="parser-controls"){
      const receipt=JSON.parse(fs.readFileSync(log,"utf8"));
      if(!exactKeys(receipt,["syntheticControlCount","actualSourceSHA256","note","boundaryControlCount","suiteInventory","providerSelection"])||
        receipt.suiteInventory?.positive!==3||receipt.suiteInventory?.negative!==54||receipt.providerSelection?.positive!==4||receipt.providerSelection?.negative!==44||
        receipt.syntheticControlCount!==25||receipt.boundaryControlCount!==bound.boundaryControlCount||
        receipt.actualSourceSHA256!==digest(fs.readFileSync(path.join(qa,".github/scripts/workbench-a23-cause-controller.mjs")))||
        receipt.note!=="pure parser controls only; no source or compiler launched")throw fail("aggregate parser control receipt unverified");
      writePublic("aggregate-parser-controls.json",receipt);
    }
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
    const get=(n)=>report.stages.find(s=>s.name===n);
    const allObserved=!hardStopped&&!interrupted&&report.stages.length===stages().length&&report.stages.every(s=>s.status==="passed");
    report.qualification={homecliEngineOriginalFlagsStrict:get("homecli-engine")?.status==="passed",historical575RootStrictOnly:true,historical580EngineRedOnly:true,
      original49Qualified:get("aggregate")?.status==="passed",
      actualOrdinaryConsumerFixtures:bound.cohorts.map(c=>({file:c.file,expected:c.titles.length,status:get(c.stage)?.status??"not run"})),
      historicManifest77Only:true,oldRootNotRerun:true,allStagesPassed:allObserved,A24:false,release:false};
    report.status=allObserved?"exact Linux HomeCLI engine, stock aggregate and ordinary fixture consumers qualified; not A24":"incomplete or failed qualification";
    report.ownedWorktreeDisposition="ephemeral hosted runner teardown; one exact product worktree, no source transition; no other worktree touched";
    if(!allObserved)process.exitCode=1;
  }
}catch(error){report.status="blocked";report.reason=resourceReason(error);console.error(report.reason);process.exitCode=1;}
finally{if(publicDir){try{persist();}catch{process.exitCode=1;}}}
