// Scoped disposable Linux and Windows A04 native owner verification. No version, release, deployment, or whole-ticket acceptance.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { stripVTControlCharacters } from "node:util";
import { platformResources, reason as resourceReason, samplePlatformResources } from "./workbench-admission.mjs";
import {
  bound,
  selectedGroups,
  summarizeStage,
  preflightLayoutReceipt,
  assertPreflightLayout,
  safeGuardLine,
  a04OwnedRunName,
  a04FixtureBudget,
  verifyControlTapText,
  verifyFormatSupply,
} from "./workbench-a04-run.mjs";
const e = process.env,
  win = process.platform === "win32",
  platform = win ? "win32" : "linux";
const label = win ? "windows-2022" : "ubuntu-22.04";
const ref = "refs/heads/qa/workbench-delivery-a04-source-qualification-r2-20261226";
const scopeHash = "29056bb9745002ad63f3915f6a04325429c3bbe1dc0456c4ee37d4e2f9cdc2bc";
const b = bound.productSource,
  tree = bound.productTree,
  sourceTips = bound.sourceTips,
  productParents = bound.productParents;
const slash = (v) => v.replaceAll("\\", "/");
const sameWorktree = (a, b) => (win ? slash(a).toLowerCase() === slash(b).toLowerCase() : a === b);
const approved = [
  ".github/workflows/ci.yml",
  ".github/scripts/workbench-admission.mjs",
  ".github/scripts/workbench-owned-command.py",
  ".github/scripts/workbench-platform-probes.mjs",
  ".github/scripts/workbench-a04-run.mjs",
  ".github/scripts/workbench-a04-source-controls.test.mjs",
  ".github/scripts/workbench-a04-scope.json",
].sort();
const qa = fs.realpathSync.native(process.cwd());
const fail = (message) => Object.assign(new Error(message), { admissionReason: message });
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const git = (cwd, ...args) =>
  execFileSync("git", args, {
    cwd,
    encoding: "utf8",
    timeout: 15_000,
    stdio: ["ignore", "pipe", "pipe"],
  })
    .trim()
    .replace(/\r\n/g, "\n");
const clean = (cwd) => !git(cwd, "status", "--porcelain", "--untracked-files=normal");
const head = (cwd) => git(cwd, "rev-parse", "HEAD");
const changes = (left, right) =>
  git(qa, "diff", "--name-only", "--no-renames", left, right).split("\n").filter(Boolean).sort();
function requirePaths(left, right, expected) {
  if (JSON.stringify(changes(left, right)) !== JSON.stringify([...expected].sort()))
    throw fail("pinned commit differs outside its exact allowed paths");
}
function parent(child, expected) {
  if (git(qa, "show", "-s", "--format=%P", child) !== expected) throw fail("pinned single-parent relation unverified");
}
const report = {
  purpose: "A04 Linux source qualification and 211 ordinary; native 26 explicitly not run; not A24 or release",
  scopeHash,
  platform,
  label,
  productSource: b,
  productTree: tree,
  sourceTips,
  expectedInventory: bound.hostNotes[platform],
  candidate: e.GITHUB_SHA,
  ticketLabels: bound.ticketLabels,
  run: e.GITHUB_RUN_ID,
  attempt: e.GITHUB_RUN_ATTEMPT,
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
let own, publicDir, product, scratch, storeBase;
let hardStopped = false;
let interrupted = false;
let stopCurrent;
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => {
    hardStopped = true;
    interrupted = true;
    stopCurrent?.("runner interrupted");
  });
function checkQa() {
  if (head(qa) !== e.GITHUB_SHA || !clean(qa)) throw fail("QA checkout changed or contains non-ignored files");
}
function checkProduct(expected) {
  checkQa();
  const records = git(qa, "worktree", "list", "--porcelain").split(/\n\n/u);
  if (
    !records.some(
      (record) => record.startsWith("worktree ") && sameWorktree(record.split("\n")[0].slice("worktree ".length), qa),
    )
  )
    throw fail("QA worktree registration unverified");
  if (!expected) {
    if (records.length !== 1 || fs.existsSync(product))
      throw fail("unexpected worktree count or product directory already exists");
    return;
  }
  if (
    records.length !== 2 ||
    !records.some((record) => {
      const lines = record.split("\n");
      return (
        lines[0].startsWith("worktree ") &&
        sameWorktree(lines[0].slice("worktree ".length), product) &&
        lines[1] === "HEAD " + expected &&
        lines.includes("detached")
      );
    }) ||
    fs.realpathSync.native(product) !== product ||
    head(product) !== expected ||
    !clean(product)
  )
    throw fail("exact detached product worktree, SHA or clean tree unverified");
}
function validate() {
  if (
    bound.status !== "BOUND-REVIEWED" ||
    bound.qualityInventoryReviewed !== true ||
    ![b, tree, ...sourceTips, ...productParents].every((v) => /^[a-f0-9]{40}$/.test(v)) ||
    bound.branch !== ref.slice("refs/heads/".length) ||
    !productParents.length ||
    bound.sourceOnly!==true || selectedGroups(platform).length !== 4 ||
    selectedGroups(platform).filter(([,g])=>g.kind==="vitest").length!==2 ||
    Object.values(bound.groups["mail-ordinary"].static_exact_counts).reduce((a,b)=>a+b,0)!==201 ||
    Object.values(bound.groups["owned-fixture-controls"].static_exact_counts).reduce((a,b)=>a+b,0)!==10 ||
    bound.phaseOne.length!==4||bound.controlTitles.length!==2||bound.sourceQualification.formatSupplyPaths.length!==9||
    Object.keys(bound.sourceQualification.a23Paths).length!==10||
    bound.qualityCommands.length!==7 || Object.keys(bound.changedSources).length!==13 ||
    Object.values(bound.groups).some(
      (c) =>
        !["vitest", "playwright"].includes(c.kind) ||
        !Array.isArray(c.files) ||
        !c.files.length ||
        new Set(c.files).size !== c.files.length ||
        c.files.some((f) => !/^([a-z0-9_./-]+)\.(test|spec)\.(ts|tsx|mjs)$/.test(f) || f.includes("..")) ||
        !Number.isSafeInteger(c.seconds) ||
        c.seconds < 1,
    ) ||
    Object.values(bound.sourceBlobs).some((v) => !/^[a-f0-9]{40}$/.test(v)) ||
    Object.values(bound.e2eAdditions).some((v) => !/^[a-f0-9]{64}$/.test(v))
  )
    throw fail("A04 exact frozen inventory invalid or awaiting product binding");
  if (
    e.GITHUB_ACTIONS !== "true" ||
    e.GITHUB_EVENT_NAME !== "push" ||
    e.GITHUB_REF !== ref ||
    e.GITHUB_REPOSITORY?.toLowerCase() !== "namewta/huhu" ||
    e.RUNNER_ENVIRONMENT !== "github-hosted" ||
    process.platform !== "linux" ||
    process.arch !== "x64" ||
    e.RUNNER_OS !== (win ? "Windows" : "Linux") ||
    e.RUNNER_ARCH !== "X64" ||
    e.HUHU_ADMISSION_RUNNER_LABEL !== label ||
    !e.ImageOS ||
    !e.ImageVersion ||
    !/^[a-f0-9]{40}$/.test(e.GITHUB_SHA ?? "") ||
    !/^\d+$/.test(e.GITHUB_RUN_ID ?? "") ||
    !/^\d+$/.test(e.GITHUB_RUN_ATTEMPT ?? "") ||
    !path.isAbsolute(e.RUNNER_TEMP ?? "") ||
    fs.realpathSync.native(e.GITHUB_WORKSPACE) !== qa
  )
    throw fail("exact hosted QA context unverified");
  checkQa();
  const scopeFile=path.join(qa,".github/scripts/workbench-a04-scope.json"), runnerFile=path.join(qa,".github/scripts/workbench-a04-run.mjs");
  if(fs.realpathSync.native(scopeFile)!==scopeFile||digest(fs.readFileSync(scopeFile))!==scopeHash||
    digest(fs.readFileSync(runnerFile))!==bound.wrapperSha256||
    digest(fs.readFileSync(path.join(qa,bound.controlFile.file)))!==bound.controlFile.sha256||b!=="417217ea36957391298168091a2be37808740374")throw fail("fixed A04 source-only scope/runner differs");
  parent(e.GITHUB_SHA,b);
  const x=bound.sourceQualification;
  parent(b,x.merge);
  requirePaths(x.merge,b,[x.cleanupPath]);
  if(git(qa,"show","-s","--format=%T",x.merge)!==x.mergeTree||git(qa,"show","-s","--format=%P",x.merge)!==x.mergeParents.join(" ")||
    git(qa,"show","-s","--format=%T",x.baseMail)!==x.baseMailTree||
    git(qa,"show","-s","--format=%T",x.a23Product)!==x.a23Tree)throw fail("exact integrated A04/A23 ancestry differs");
  requirePaths(x.baseMail,x.merge,Object.keys(x.a23Paths));
  requirePaths(x.a23Product,b,Object.keys(bound.changedSources));
  requirePaths(bound.composition.base,x.baseMail,Object.keys(bound.changedSources));
  parent(x.baseMail,bound.composition.merged);
  if(git(qa,"show","-s","--format=%T",bound.composition.merged)!==bound.composition.mergedTree||git(qa,"show","-s","--format=%P",bound.composition.merged)!==bound.composition.orderedParents.join(" "))throw fail("A04 original composition ancestry differs");
  for(let i=0;i<2;i++){
    parent(bound.composition.orderedParents[i],bound.composition.testFirstParents[i]);
    parent(bound.composition.testFirstParents[i],bound.composition.base);
    requirePaths(bound.composition.base,bound.composition.orderedParents[i],i===0?bound.composition.mailPaths:bound.composition.nativePaths);
  }
  requirePaths(bound.composition.merged,x.baseMail,bound.composition.moves);
  for(const [p,v] of Object.entries(x.a23Paths))if(git(qa,"rev-parse",b+":"+p)!==v.blob||git(qa,"rev-parse",x.a23Product+":"+p)!==v.blob)throw fail("exact A23 additional source blob differs");
  requirePaths(b, e.GITHUB_SHA, approved);
  if (
    git(qa, "show", "-s", "--format=%T", b) !== tree ||
    JSON.stringify(git(qa, "show", "-s", "--format=%P", b).split(" ")) !== JSON.stringify(productParents)
  )
    throw fail("exact integrated source tree and recorded parents differ");
  for (const tip of sourceTips) git(qa, "merge-base", "--is-ancestor", tip, b);
  report.workflowOnlyPaths = approved;
  report.ancestry = [...sourceTips, b, e.GITHUB_SHA];
  report.runner = {
    platform,
    label,
    release: os.release(),
    imageOS: e.ImageOS,
    imageVersion: e.ImageVersion,
    node: process.version,
    sqlite: process.versions.sqlite,
  };
}
function initDirectory(mode) {
  const base = fs.realpathSync.native(e.RUNNER_TEMP);
  own = path.join(base, a04OwnedRunName(platform, e.GITHUB_RUN_ID, e.GITHUB_RUN_ATTEMPT));
  publicDir = path.join(own, "public");
  product = path.join(own, "product");
  scratch = path.join(own, mode === "--preflight" ? "preflight-scratch" : win ? "scratch" : "s");
  storeBase = path.join(own, "pnpm-store");
  if (mode === "--preflight") {
    fs.mkdirSync(own, { mode: 0o700 });
    fs.mkdirSync(publicDir, { mode: 0o700 });
    fs.mkdirSync(scratch, { mode: 0o700 });
  }
  for (const directory of [own, publicDir]) {
    if (!fs.lstatSync(directory).isDirectory() || fs.realpathSync.native(directory) !== directory)
      throw fail("owned output directory is not canonical");
  }
  if (!win) {
    // Validate the prospective actual per-launch Linux runtime under this
    // canonical runner root before creating/starting any native fixture.
    const budget = a04FixtureBudget(path.join(own, "s"));
    report.fixtureSocketPathAdmission = budget;
    if (!budget.qualified) throw fail("owned Linux fixture runtime exceeds original socket path limit");
  }
  if (mode === "--run") {
    // The preflight may have created native helper temporary files. Keep
    // its exact directory private and unused, rather than permitting arbitrary
    // entries or deleting anything. The run obtains a separate fresh scratch.
    const preflightEntries = fs.readdirSync(own);
    if (
      preflightEntries.length !== 2 ||
      !preflightEntries.includes("public") ||
      !preflightEntries.includes("preflight-scratch")
    )
      throw fail("unexpected preflight root entries");
    const prior = JSON.parse(fs.readFileSync(path.join(publicDir, "summary.json"), "utf8"));
    if (
      prior.candidate !== e.GITHUB_SHA ||
      prior.run !== e.GITHUB_RUN_ID ||
      prior.attempt !== e.GITHUB_RUN_ATTEMPT ||
      prior.status !== "initial admission passed; not verification"
    )
      throw fail("initial admission record unverified for this run");
    assertPreflightLayout(own, prior.preflightLayout);
    if (!win && JSON.stringify(prior.fixtureSocketPathAdmission) !== JSON.stringify(report.fixtureSocketPathAdmission))
      throw fail("Linux fixture runtime admission differs from preflight");
    report.preflightScratchRetained = true;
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
  e.PLAYWRIGHT_BROWSERS_PATH = path.join(own, "browsers");
  checkProduct(null);
}
const writePublic = (name, value) =>
  fs.writeFileSync(path.join(publicDir, name), JSON.stringify(value, null, 2) + "\n");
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
const initialFloor = (sample) =>
  sample.availableGiB >= 10 && sample.diskQualified && sample.volumes.every((volume) => volume.freeGiB >= 40);
const sameOom = (before, after) => {
  const keys = Object.keys(before);
  return keys.length === Object.keys(after).length && keys.every((key) => before[key] === after[key]);
};
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const safeToken = (token) => /^[A-Za-z0-9_./:,@=+-]+$/.test(token);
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
function readReceipt(file, exit) {
  const value = JSON.parse(fs.readFileSync(file, "utf8"));
  if (
    value.protocol !== 1 ||
    !linuxOutcomes.has(value.outcome) ||
    value.exitCode !== exit?.code ||
    !Number.isSafeInteger(value.reaped) ||
    value.reaped < 0 ||
    typeof value.drained !== "boolean" ||
    (value.rootExitCode !== null && !Number.isSafeInteger(value.rootExitCode)) ||
    (value.outcome === "child-exit" &&
      (!value.drained ||
        value.rootExitCode === null ||
        value.exitCode !== (value.rootExitCode < 0 ? 128 - value.rootExitCode : value.rootExitCode))) ||
    (value.outcome !== "child-exit" && value.exitCode !== 124 && value.exitCode !== 125)
  )
    throw fail("owned Linux supervision and drain receipt unverified");
  return {
    outcome: value.outcome,
    rootExitCode: value.rootExitCode,
    exitCode: value.exitCode,
    reaped: value.reaped,
    drained: value.drained,
  };
}
function stages(){
  const items=[];
  const add=(name,before,after,args,seconds,needs=[],extra={})=>items.push({name,before,after,args,seconds,needs,...extra});
  for(const q of bound.phaseOne)add(q.name,null,null,q.args,q.seconds,[],{phaseOne:true});
  add("create-product",null,b,["git","worktree","add","--detach",slash(product),b],120,bound.phaseOne.map(q=>q.name));
  add("pnpm-version",b,b,["pnpm","--version"],60,["create-product"]);
  add("pnpm-store",b,b,["pnpm","store","path","--store-dir="+slash(storeBase)],60,["pnpm-version"]);
  add("frozen-install",b,b,["pnpm","install","--frozen-lockfile","--store-dir="+slash(storeBase)],40*60,["pnpm-store"]);
  const wrapper=slash(path.join(qa,".github/scripts/workbench-a04-run.mjs"));
  add("vitest-version",b,b,["node",wrapper,"--version"],60,["frozen-install"]);
  const quality=(name)=>{const q=bound.qualityCommands.find(x=>x.name===name);if(!q)throw fail("missing exact A04 quality owner");add(q.name,b,b,q.args,q.seconds,["frozen-install","vitest-version",...(q.needs??[])],{quality:q});};
  quality("format");
  add("format-proposals",b,b,["node",wrapper,"--format-proposals"],600,["frozen-install","vitest-version"],{quality:{name:"format-proposals"}});
  quality("lint");
  quality("vendor-types");
  // Actual ordinary groups are independently meaningful even if formatting is
  // red. Run them before any possible new root compiler abnormal exit.
  for(const [key,c] of selectedGroups(platform).filter(([,g])=>g.kind==="vitest")){
    const name="unit-"+key;
    add(name,b,b,["node",wrapper,"--run",key],c.seconds,["frozen-install","vitest-version","vendor-types"],{cohort:c,key,receiptFile:path.join(own,name+"-cases.json")});
  }
  quality("types-mail");quality("types-mail-engine");quality("types-mail-ui");quality("types-root");
  return items;
}
function configureStore(log) {
  const actual = fs.readFileSync(log, "utf8").trim();
  const relative = path.relative(storeBase, actual);
  if (
    !path.isAbsolute(actual) ||
    /[\r\n]/.test(actual) ||
    relative === ".." ||
    relative.startsWith("../") ||
    path.isAbsolute(relative) ||
    fs.realpathSync.native(storeBase) !== storeBase
  )
    throw fail("actual pnpm store not under owned store directory");
  e.HUHU_QA_PNPM_STORE_PATH = actual;
  report.dependencyStore = { owned: true, actualPathDigest: digest(actual) };
}
function qualityReceipt(stage,log,code){
  const stat=fs.lstatSync(log);
  if(!stat.isFile()||fs.realpathSync.native(log)!==log||stat.size>12*1024*1024)return {exitCode:code,unreadable:true};
  const raw=fs.readFileSync(log),lines=stripVTControlCharacters(raw.toString("utf8")).split(/\r?\n/u), found=[];
  const boundedFile=(value,workspace="")=>{
    const raw=slash(value),prefix=slash(product)+"/";
    if(raw.split("/").includes(".."))return null;
    const rooted=win?raw.toLowerCase().startsWith(prefix.toLowerCase()):raw.startsWith(prefix);
    const relative=rooted?raw.slice(prefix.length):path.posix.normalize((workspace?workspace+"/":"")+raw);
    if(Object.hasOwn(bound.sourceBlobs,relative)||Object.hasOwn(bound.e2eAdditions,relative))return relative;
    if(stage.name!=="types-root"||!["apps","packages","plugins","vendor","tests","scripts"].includes(relative.split("/")[0])||
       !/^[A-Za-z0-9_@./-]+$/.test(relative)||relative.split("/").some(v=>v===".."||v==="."||v===""))return null;
    try{return git(product,"--literal-pathspecs","ls-files","--error-unmatch","--",relative)===relative&&fs.realpathSync.native(path.join(product,relative))===path.join(product,relative)?relative:null;}catch{return null;}

  };
  for(const row of lines){
    if(stage.name==="format"){
      const hit=/^\s*([A-Za-z0-9_@./:\\-]+)\s+\(\d+(?:\.\d+)?ms\)\s*$/u.exec(row)?.[1];
      const file=hit?boundedFile(hit):null;
      if(file&&Object.hasOwn(bound.changedSources,file))found.push({file,kind:"format"});
    }else if(stage.name.startsWith("types-")){
      const hit=/^\s*([A-Za-z0-9_@./:\\-]+)\((\d+),(\d+)\): error (TS\d{4,5}):/u.exec(row);
      if(hit){
        const file=boundedFile(hit[1],stage.quality.workspace??"");
        const line=Number(hit[2]),column=Number(hit[3]);
        if(file&&Number.isSafeInteger(line)&&line>0&&Number.isSafeInteger(column)&&column>0)
          found.push({file,line,column,code:hit[4]});
        else found.push({code:hit[4],resolution:"unresolved"});
      }
    }else if(stage.name==="lint"){
      const hit=/\b(?:eslint|typescript-eslint|oxc|react|jsx-a11y|import|unicorn|jsdoc|vitest|huhu-scheduling|huhu-shared-layout|huhu-date-inputs|huhu-terminal|huhu-plugin-boundaries)\([a-z0-9-]{1,60}\)/u.exec(row)?.[0];
      if(hit)found.push({code:hit,kind:"lint"});
    }
  }
  return {exitCode:code,logSha256:digest(raw),logBytes:raw.length,diagnostics:found.slice(0,512),truncated:found.length>512,
    ...(stage.name.startsWith("types-")?{explicitNodeHeapFatal:/^FATAL ERROR: (?:Reached heap limit|Ineffective mark-compacts near heap limit) Allocation failed - JavaScript heap out of memory\s*$/m.test(raw.toString("utf8"))}:{}),
    ...(stage.name==="format-proposals"?{proposalIndexPresent:fs.existsSync(path.join(publicDir,"format-proposals/index.json")),formatGateIndependent:true}:{})};
}
function controlOutputObservation(raw,names) {
  const text=raw.toString("utf8"),lines=text.split(/\r?\n/);
  const result={bytes:raw.length,sha256:digest(raw),actualNode:process.version,totalLines:lines.length,
    tapVersions:0,knownHeaders:0,unknownHeaders:0,okRows:0,notOkRows:0,plans:0,summaryRows:0,
    nestedRows:0,indentedOther:0,nonTapReporterMarkers:0,unknownTopLevel:0,durationRows:0};
  for(const line of lines){
    if(line==="")continue;
    if(line==="TAP version 13")result.tapVersions++;
    else if(/^# Subtest: /.test(line)){if(names.includes(line.slice(11)))result.knownHeaders++;else result.unknownHeaders++;}
    else if(/^ok [1-9]\d* - /.test(line))result.okRows++;
    else if(/^not ok [1-9]\d* - /.test(line))result.notOkRows++;
    else if(/^1\.\.[1-9]\d*$/.test(line))result.plans++;
    else if(/^# (?:tests|suites|pass|fail|cancelled|skipped|todo) (?:0|[1-9]\d*)$/.test(line))result.summaryRows++;
    else if(/^# duration_ms /.test(line))result.durationRows++;
    else if(/^[ \t]+(?:# Subtest:|(?:not )?ok \d+ - |\d+\.\.\d+)/.test(line))result.nestedRows++;
    else if(/^[ \t]/.test(line))result.indentedOther++;
    else if(/^[ℹ✔✖﹣]/u.test(line))result.nonTapReporterMarkers++;
    else result.unknownTopLevel++;
  }
  return result;
}
function readFormatSupply(exit) {
  const dir=path.join(publicDir,"format-proposals"),index=path.join(dir,"index.json");
  if(fs.realpathSync.native(dir)!==dir||!fs.lstatSync(dir).isDirectory()||fs.realpathSync.native(index)!==index||!fs.lstatSync(index).isFile()||fs.statSync(index).size>128*1024)
    throw fail("independent canonical format proposal index missing");
  const raw=fs.readFileSync(index),v=JSON.parse(raw);
  if(v.protocol!==1||v.source!==b||v.sourceTree!==tree||v.version!==bound.sourceQualification.oxfmtVersion||v.applied!==false||
    v.formatGateIndependent!==true||JSON.stringify(v.expectedAllowlist)!==JSON.stringify(bound.sourceQualification.formatSupplyPaths))
    throw fail("independent canonical format proposal binding differs");
  const proof=verifyFormatSupply(v.files,bound.changedSources,bound.sourceQualification.formatSupplyPaths),intended=proof.qualified?proof.changes:[];
  if(v.qualified!==proof.qualified||JSON.stringify(v.changes)!==JSON.stringify(proof.changes)||
    JSON.stringify(v.unapproved)!==JSON.stringify(proof.unapproved)||JSON.stringify(v.sourceFilesPublished)!==JSON.stringify(intended)||
    exit!==(proof.qualified?0:1))throw fail("independent canonical format proposal verdict differs");
  const found=[];
  const visit=(parent,relative="")=>{
    for(const name of fs.readdirSync(parent)){
      const p=path.join(parent,name),r=relative?relative+"/"+name:name,stat=fs.lstatSync(p);
      if(fs.realpathSync.native(p)!==p||stat.isSymbolicLink())throw fail("unexpected format proposal link");
      if(stat.isDirectory()){
        if(!intended.some(f=>f.startsWith(r+"/")))throw fail("unexpected format proposal directory");
        visit(p,r);
      }else if(stat.isFile()){
        if(r!=="index.json"){
          const row=v.files.find(x=>x.file===r);
          if(!intended.includes(r)||!row||stat.size!==row.afterBytes||digest(fs.readFileSync(p))!==row.after)throw fail("canonical format proposal bytes differ");
          found.push(r);
        }
      }else throw fail("unexpected format proposal entry");
    }
  };
  visit(dir);
  if(JSON.stringify(found.sort())!==JSON.stringify(intended))throw fail("canonical format proposal exact membership differs");
  return {indexSha256:digest(raw),source:b,version:v.version,qualified:proof.qualified,changedPaths:proof.changes,publishedPaths:found.sort(),notApplied:true,formatGateIndependent:true};
}
async function runStage(stage) {
  const record = {
    name: stage.name,
    ticketLabels: bound.ticketLabels[stage.name] ?? [],
    before: stage.before,
    expectedAfter: stage.after,
    selection: stage.cohort?.files ?? null,
    status: "not run",
    at: new Date().toISOString(),
  };
  report.stages.push(record);
  persist();
  if (hardStopped || interrupted) {
    record.reason = "hard stop or interruption";
    persist();
    return;
  }
  if (stage.needs?.some((n) => report.stages.find((v) => v.name === n)?.status !== "passed")) {
    record.reason = "failed prerequisite";
    persist();
    return;
  }
  const log = path.join(own, stage.name + ".log");
  const stopFile = path.join(own, stage.name + ".stop");
  const supervisorFile = path.join(own, stage.name + "-supervisor.json");
  const samples = path.join(publicDir, stage.name + "-resources.jsonl");
  const sampleRecord = (value, kind) =>
    fs.appendFileSync(samples, JSON.stringify({ kind, at: new Date().toISOString(), ...value }) + "\n");
  let child, timer, killTimer, previous, preflight, exit, childError;
  let exited = false,
    reason,
    low = 0;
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
        try {
          persist();
        } finally {
          process.exit(1);
        }
      }, 7000);
    }
    sampleRecord({ reason: why }, "hard-stop");
  };
  try {
    checkProduct(stage.before);
    if (
      stage.before &&
      report.lockfile &&
      digest(fs.readFileSync(path.join(product, "pnpm-lock.yaml"))) !== report.lockfile
    )
      throw fail("frozen product lockfile changed between revisions");
    if (stage.cohort && fs.existsSync(stage.receiptFile)) throw fail("stale private group receipt");
    if (!stage.args.every(safeToken)&&!(stage.quality?.name==="vendor-types"&&
      JSON.stringify(stage.args)===JSON.stringify(bound.qualityCommands.find(q=>q.name==="vendor-types").args)))
      throw fail("unexpected owned command token");
    preflight = admission(stage.name);
    previous = samplePlatformResources(preflight);
    sampleRecord(previous, "before");
    if (!initialFloor(previous)) throw fail("immediate resource floor not established");
    const fd = fs.openSync(log, "wx");
    try {
      const env = {
        ...e,
        HUHU_QA_STOP_FILE: stopFile,
        HUHU_QA_SUPERVISOR_FILE: supervisorFile,
        HUHU_QA_SUPERVISOR_PARENT_PID: String(process.pid),
        HUHU_QA_CASE_SHA: b,
        HUHU_QA_COMMAND_STAGE: stage.name,
        ...(stage.cohort && { HUHU_QA_CASE_STAGE: stage.name }),
        ...(stage.name === "product-build" && { GITHUB_SHA: b }),
      };
      if (win) env.HUHU_QA_FIXED_COMMAND = stage.args.join(" ");
      child = spawn(
        win ? "pwsh" : "python3",
        win
          ? ["-NoProfile", "-NonInteractive", "-File", path.join(qa, ".github/scripts/workbench-owned-command.ps1")]
          : [path.join(qa, ".github/scripts/workbench-owned-command.py"), ...stage.args],
        {
          cwd: stage.before ? product : qa,
          env,
          detached: !win,
          windowsHide: true,
          stdio: ["ignore", fd, fd],
        },
      );
    } finally {
      fs.closeSync(fd);
    }
    const done = new Promise((resolve) => {
      child.once("error", (error) => {
        childError = error;
        exited = true;
        resolve();
      });
      child.once("close", (code, signal) => {
        exit = { code, signal };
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
      } catch {
        kill("runtime resource observation unverified");
      }
    };
    timer = setTimeout(tick, 4000);
    await done;
    clearTimeout(timer);
    clearTimeout(killTimer);
    record.exit = exit ?? null;
    if (!childError && !exit?.signal && Number.isInteger(exit?.code)) {
      if (!fs.existsSync(supervisorFile)) throw fail("independent supervisor receipt missing");
      if (win) {
        const r = JSON.parse(fs.readFileSync(supervisorFile, "utf8"));
        if (
          r.protocol !== 1 ||
          r.platform !== "win32" ||
          r.exitCode !== exit.code ||
          !["child-exit", "stop-requested", "supervision-error"].includes(r.outcome) ||
          (r.outcome === "child-exit" && (r.drained !== true || r.rootExitCode !== exit.code))
        )
          throw fail("Windows Job supervisor receipt unverified");
        record.supervisor = {
          outcome: r.outcome,
          exitCode: r.exitCode,
          rootExitCode: r.rootExitCode,
          drained: r.drained,
          platform: r.platform,
        };
      } else record.supervisor = readReceipt(supervisorFile, exit);
    }
    const final = samplePlatformResources(preflight);
    sampleRecord(final, "after");
    if (
      reason ||
      !final.diskQualified ||
      !sameOom(previous.oomCounters, final.oomCounters) ||
      (low >= 1 && final.availableGiB < 3)
    )
      throw fail(reason ?? "final resource/OOM hard stop");
    if (
      childError ||
      exit?.signal ||
      !Number.isInteger(exit?.code) ||
      exit.code >= 124 ||
      record.supervisor?.outcome !== "child-exit"
    ) {
      // Do not promote an abnormal exit. A single allowlisted fixed diagnostic
      // from the exact owned runner clarifies a setup failure without logs.
      if (
        exit?.code === 125 &&
        record.supervisor?.outcome === "child-exit" &&
        record.supervisor?.drained === true &&
        fs.statSync(log).size <= 64 * 1024 * 1024
      ) {
        const reason = safeGuardLine(fs.readFileSync(log, "utf8"));
        if (reason) {
          record.guardFailure = reason;
          throw fail("A04 fixed runner admission: " + reason);
        }
      }
      if(stage.quality&&record.supervisor?.outcome==="child-exit"&&record.supervisor.drained===true&&!reason&&Number.isInteger(exit?.code)){
        // This is a diagnostic only. The original abnormal-exit gate remains
        // red and no subsequent stage may proceed.
        try{record.quality=qualityReceipt(stage,log,exit.code);writePublic(stage.name+"-diagnostics.json",record.quality);}catch{}
      }
      throw fail("owned stage abnormal exit or supervision loss");
    }
    // Even a true assertion failure requires the exact complete product
    // checkout and a normal owned child exit. No stale reports can qualify.
    checkProduct(stage.after);
    record.observedAfter = stage.after;
    if(stage.phaseOne){
      if(exit.code!==0)throw fail("mandatory A04 source control failed");
      if(stage.name==="controls"){
        const stat=fs.lstatSync(log);
        if(!stat.isFile()||fs.realpathSync.native(log)!==log||stat.size>256*1024)throw fail("bounded actual A04 control log unavailable");
        const actual=fs.readFileSync(log);
        const proof=verifyControlTapText(actual.toString("utf8"),bound.controlTitles,exit.code);
        record.controlEvidence=proof;
        writePublic("phase-one-source-controls.json",{...proof,observation:controlOutputObservation(actual,bound.controlTitles)});

        if(!proof.ok)throw fail("exact actual A04 TAP controls inventory differs");
      }
      record.status="passed";return;
    }
    if (stage.cohort) {
      try {
        record.tests = summarizeStage(stage, exit.code, product, b, platform);
      } catch {
        record.tests = { verdict: "incomplete", reason: "bound A04 structured evidence absent or unreadable" };
      }
      record.status = record.tests.verdict;
      record.reason = record.tests.reason;
      writePublic(stage.name + "-cases.json", record.tests);
    } else {
      if(stage.quality){
        record.quality=qualityReceipt(stage,log,exit.code);
        if(stage.name==="format-proposals"){
          const supply=readFormatSupply(exit.code);record.quality.proposal=supply;report.formatSupplyReceipt=supply;
        }
        record.status=exit.code===0?"passed":"failed";
        record.reason=exit.code===0?null:"actual scoped quality command exited nonzero";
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
        if (
          !/^vitest\/3\.2\.7(?: +[^\r\n]+)?$/.test(actual) ||
          JSON.parse(fs.readFileSync(path.join(product, "node_modules/vitest/package.json"), "utf8")).version !==
            "3.2.7"
        )
          throw fail("executed and installed Vitest versions differ from 3.2.7");
        report.vitest = "3.2.7";
        report.sourceInventory={exact13:true,sourceFiles:Object.keys(bound.sourceBlobs).length+Object.keys(bound.e2eAdditions).length,changedSourceDigests:bound.changedSources};
      }
      if (stage.name === "product-build") {
        const info = JSON.parse(fs.readFileSync(path.join(product, "apps/desktop/out/build-info.json"), "utf8"));
        if (
          info.commit !== b ||
          info.version !== JSON.parse(fs.readFileSync(path.join(product, "package.json"), "utf8")).version
        )
          throw fail("actual desktop build metadata does not bind product");
        report.desktopBuild = { commit: info.commit, version: info.version };
      }
      if(stage.name==="web-build"){
        const f=path.join(product,"apps/web/dist/index.html");
        if(fs.realpathSync.native(f)!==f||!fs.lstatSync(f).isFile()||fs.statSync(f).size<=0)throw fail("actual standalone web index missing");
        report.webBuild={commit:b,indexSha256:digest(fs.readFileSync(f))};
      }
      if (stage.name === "frozen-install") {
        if (!e.HUHU_QA_PNPM_STORE_PATH || !fs.existsSync(path.join(product, "node_modules")))
          throw fail("actual frozen dependency installation unverified");
        report.lockfile = digest(fs.readFileSync(path.join(product, "pnpm-lock.yaml")));
        if(report.lockfile!=="1af6ff021f9a7cc0d806a3e9c3fdfb2238ca1e66760c41997333a7221abe83a2")throw fail("actual frozen lockfile differs");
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
        try {
          persist();
        } finally {
          process.exit(1);
        }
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
    if (performance.now() - at > 5000 || !initialFloor(sample))
      throw fail("periodic initial resource floor unverified");
    report.preflightLayout = preflightLayoutReceipt(own);
    report.status = "initial admission passed; not verification";
  } else {
    if (process.versions.node.split(".")[0] !== "24") throw fail("pinned Node major unverified");
    if(stages().length!==19)throw fail("exact A04 stage inventory differs");
    for (const stage of stages()) await runStage(stage);
    if (!hardStopped && !interrupted) checkProduct(b);
    const complete =
      !hardStopped &&
      !interrupted &&
      report.stages.length === stages().length &&
      report.stages.every((stage) => stage.status === "passed");
    const sums = report.stages
      .filter((s) => s.tests?.counts)
      .reduce((acc, s) => {
        for (const k of ["registered", "passed", "skipped", "failed", "todo"])
          acc[k] = (acc[k] ?? 0) + s.tests.counts[k];
        return acc;
      }, {});
    report.actualCounts = sums;
    report.partitionReceipts=Object.fromEntries(selectedGroups(platform).map(([key,g])=>{const name=(g.kind==="vitest"?"unit-":"browser-")+key,row=report.stages.find(r=>r.name===name);return [key,{expected:g.kind==="vitest"?Object.values(g.static_exact_counts).reduce((a,b)=>a+b,0):Object.values(g.titles).flat().length,status:row?.status??"not run",counts:row?.tests?.counts??null,exactInventory:row?.tests?.exactInventory??false,zeroUnhandled:g.kind==="vitest"?(row?.tests?.independentZeroUnhandled??false):null}];}));
    report.sourceQualityReceipts=bound.qualityCommands.map(q=>({name:q.name,status:report.stages.find(r=>r.name===q.name)?.status??"not run"}));
    report.sourceOnlyReceipt={ordinaryExpected:211,nativeExpectedIndependentLater:26,nativeActual:0,formatSupplyStatus:report.stages.find(r=>r.name==="format-proposals")?.status??"not run"};
    const certified =
      complete &&
      Object.keys(sums).length === 5 &&
      sums.failed === 0 &&
      sums.todo === 0 && sums.skipped===0 && sums.registered===211 && sums.passed===211;
    report.status = certified
      ? "host-specific A04 13-source/211 exact ordinary and strict source qualified; original native 26 not run; not A24 or release"
      : "incomplete";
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
    try {
      persist();
    } catch {
      process.exitCode = 1;
    }
  }
}
