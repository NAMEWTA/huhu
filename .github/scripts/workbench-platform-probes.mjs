// Scoped, disposable Linux QA; no release, no 10k performance, no final acceptance.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { platformResources, reason as resourceReason, samplePlatformResources } from "./workbench-admission.mjs";
import { bound, cohorts, summarizeUnit, qualityDiagnostics, verifyControlTapText, qualifyHistoricalOld } from "./workbench-scoped-ordinary-report.mjs";

const e = process.env;
const ref = "refs/heads/qa/workbench-delivery-ordinary-four-owners-format-20261225";
const old = "ada2f957157ec2b453057ffb3d6004abd622fb54";
const b = "9b1a4119737212362cedbeb3165f8ebc5565af3a";
const prior = "213b9a3c57c477e684f42ebe28b16316f5480b45";
const origin = "c63e6204d6f1df169d263eb97dc3bd438d88f520";
const scopeHash = "dc4058376725d4e16aaecc8169e81669e41e2b895728e88a94de24d89ba9c4ee";
const verifiedNames = new Set(bound.qualityCommands.map(q=>q.name));
const approved = [
  ".github/workflows/ci.yml",
  ".github/scripts/workbench-admission.mjs",
  ".github/scripts/workbench-owned-command.py",
  ".github/scripts/workbench-platform-probes.mjs",
  ".github/scripts/workbench-scoped-ordinary-report.mjs",
  ".github/scripts/workbench-joint-scope.json",
  ".github/scripts/workbench-four-owners-controls.test.mjs",
  ".github/scripts/workbench-four-format-proof.mjs",
].sort();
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
  purpose: "four owners: official historical #557 old custody; real new-only comparison and format proof; not native or final acceptance",
  origin, old, b, scopeHash, productTree:bound.productTree, oldTree:bound.oldTree, partitions:bound.partitions, expectedCounts:bound.expectedCounts,
  candidate: e.GITHUB_SHA,
  run: e.GITHUB_RUN_ID,
  attempt: e.GITHUB_RUN_ATTEMPT,
  thresholds: { startMemoryGiB: 10, startVolumeGiB: 40, stopMemoryGiB: 3, consecutiveLow: 2,
    stopVolumeGiB: 10, maximumUsedPercent: 85, maximumInodePercent: 90, sampleIntervalMs: 4000 },
  actualOldExecutedThisRun: false,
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
  if(fs.realpathSync.native(scopeFile)!==scopeFile||digest(fs.readFileSync(scopeFile))!==scopeHash||
    bound.status!=="BOUND-REVIEWED-STATIC"||bound.productSource!==b||bound.oldSource!==old||bound.origin!==origin||
    bound.branch!==ref.slice("refs/heads/".length)||bound.cohorts.length!==14||bound.cohorts.some(c=>c.mode!=="full"||c.count!==c.cases.length||c.count!==c.titles.length)||
    new Set(bound.cohorts.map(c=>c.file)).size!==14||cohorts.reduce((n,c)=>n+c.count,0)!==298||
    bound.qualityCommands.length!==10||bound.phaseOne.length!==5||bound.controlTitles.length!==78||bound.nodeCohorts.length||bound.witnesses.length||
    bound.controlFile.file!==".github/scripts/workbench-four-owners-controls.test.mjs"||digest(fs.readFileSync(path.join(qa,bound.controlFile.file)))!==bound.controlFile.sha256)
    throw fail("unverified exact four-owner manifest");
  requirePaths(b,e.GITHUB_SHA,approved);
  requirePaths(origin,old,bound.testDelta);
  if(bound.priorProductSource!==prior||bound.productParents.length!==1||bound.productParents[0]!==prior||
     bound.formatOnlyPaths.length!==2||bound.currentExecution.stageCount!==35||
     bound.formatSourceProof.file!==".github/scripts/workbench-four-format-proof.mjs"||
     digest(fs.readFileSync(path.join(qa,bound.formatSourceProof.file)))!==bound.formatSourceProof.sha256)
    throw fail("unverified format-only source binding");
  requirePaths(old,prior,bound.productDelta);
  parent(b,prior);
  requirePaths(prior,b,bound.formatOnlyPaths);
  if(git(qa,"show","-s","--format=%T",prior)!==bound.priorProductTree||
     JSON.stringify(git(qa,"show","-s","--format=%P",prior).split(" "))!==JSON.stringify(bound.priorProductParents))
    throw fail("prior official product identity differs");
  const objectBytes=(sha,file)=>execFileSync("git",["show",sha+":"+file],{cwd:qa,timeout:15000,maxBuffer:2*1024*1024,stdio:["ignore","pipe","pipe"]});
  for(const c of cohorts) {
    if(digest(objectBytes(b,c.file))!==c.hash||digest(objectBytes(old,c.file))!==c.oldHash)throw fail("old/new test object binding differs");
  }
  for(const p of bound.formatSourceProof.pairs) {
    if(digest(objectBytes(prior,p.file))!==p.beforeSha256||digest(objectBytes(b,p.file))!==p.afterSha256)
      throw fail("exact format source pair differs");
  }
  const historical=qualifyHistoricalOld(bound.historicalOld,Object.fromEntries(cohorts.map(c=>[c.key,digest(objectBytes(old,c.file))])));
  if(!historical)throw fail("historical official old-side custody unqualified");
  report.historicalOld=historical;
  if(git(qa,"show","-s","--format=%T",old)!==bound.oldTree||
    git(qa,"show","-s","--format=%T",b)!==bound.productTree||
    JSON.stringify(git(qa,"show","-s","--format=%P",old).split(" "))!==JSON.stringify(bound.oldParents)||
    JSON.stringify(git(qa,"show","-s","--format=%P",b).split(" "))!==JSON.stringify(bound.productParents))
    throw fail("exact revision tree or parents differ");
  for(const seq of Object.values(bound.merges))for(const m of seq){
    if(git(qa,"show","-s","--format=%P",m.result)!==m.left+" "+m.right)throw fail("ordered merge differs");
    git(qa,"merge-base","--is-ancestor",m.result,b);
  }
  for(const tip of bound.sourceTips)git(qa,"merge-base","--is-ancestor",tip,b);
  for(const [file,expected] of Object.entries(bound.fixedInputs)){
    for(const sha of [origin,old,prior,b])if(git(qa,"rev-parse",sha+":"+file)!==expected.blob)throw fail("same-lock fixed input differs");
  }
  report.workflowOnlyPaths = approved;
  report.ancestry = [origin, old, prior, b, e.GITHUB_SHA];
  report.runner = { release: os.release(), imageOS: e.ImageOS, imageVersion: e.ImageVersion,
    node: process.version, sqlite: process.versions.sqlite };
}
function initDirectory(mode) {
  const base = fs.realpathSync.native(e.RUNNER_TEMP);
  own = path.join(base, `h4-${e.GITHUB_RUN_ID}-${e.GITHUB_RUN_ATTEMPT}`);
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
function stages() {
  const items = [
    ...bound.phaseOne.map(stage=>({...stage,before:null,after:null,phaseOne:true})),
    { name:"create-product",before:null,after:b,args:["git","worktree","add","--detach",product,b],seconds:120 },
    { name:"pnpm-version",before:b,after:b,args:["pnpm","--version"],seconds:60 },
    { name:"pnpm-store",before:b,after:b,args:["pnpm","store","path","--store-dir="+storeBase],seconds:60 },
    { name:"frozen-install",before:b,after:b,args:["pnpm","install","--frozen-lockfile","--store-dir="+storeBase],seconds:40*60 },
    { name:"vitest-version",before:b,after:b,args:["pnpm","exec","vitest","--version"],seconds:60 }
  ];
  items.push({ name:"format-source-proof",before:b,after:b,args:["node",path.join(qa,bound.formatSourceProof.file)],seconds:120,sourceProof:true });
  const vendor = bound.qualityCommands.find(q=>q.name==="vendor-types");
  items.push({ ...vendor,before:b,after:b,quality:true });
  const tests=(label,sha)=>{for(const cohort of cohorts){
    const name=label+"-"+cohort.key;
    items.push({name,before:sha,after:sha,cohort,expectedRed:label==="old"&&cohort.cases.some(c=>c.oldExpected==="failed"),seconds:12*60,
      args:["pnpm","exec","vitest","run",cohort.file,"--maxWorkers=1","--minWorkers=1","--reporter=default","--reporter=json",
        "--reporter="+path.join(qa,".github/scripts/workbench-scoped-ordinary-report.mjs"),"--outputFile.json="+path.join(own,name+".json")],
      privateReport:path.join(own,name+".json"),receiptFile:path.join(own,name+"-vitest-receipt.json")});
  }};
  tests("new",b);
  for(const q of bound.qualityCommands.filter(x=>x.name!=="vendor-types"))items.push({...q,before:b,after:b,quality:true});
  return items;
}
function qualifiedFormatProof(v) {
  const f=bound.formatSourceProof, sha=(x)=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  if(!exactKeys(v,["protocol","source","previousSource","typescript","controls","files","qualified"])||
    v.protocol!==1||v.source!==b||v.previousSource!==prior||v.qualified!==true||
    !same(v.typescript,{version:f.typescript.version,...f.typescript.hashes})||
    !Array.isArray(v.controls)||!same(v.controls,f.controlNames.map(name=>({name,passed:true})))||
    !Array.isArray(v.files)||!same(v.files.map(x=>x.file),f.pairs.map(x=>x.file)))return null;
  const compare=(s,kind)=>{
    const common=["valid","astEqual","commentsEqual","pass","beforeAstSha256","afterAstSha256",
      "beforeTokenSha256","afterTokenSha256","beforeCommentsSha256","afterCommentsSha256",
      "beforeParserDiagnostics","afterParserDiagnostics","beforeScannerDiagnostics","afterScannerDiagnostics"];
    if(!exactKeys(s,[...common,...(kind==="source"?["exactComma"]:["tokenEqual","oneComma"])])||
      s.pass!==true||s.valid!==true||s.astEqual!==true||s.commentsEqual!==true||
      [s.beforeParserDiagnostics,s.afterParserDiagnostics,s.beforeScannerDiagnostics,s.afterScannerDiagnostics].some(x=>x!==0)||
      ![s.beforeAstSha256,s.afterAstSha256,s.beforeTokenSha256,s.afterTokenSha256,s.beforeCommentsSha256,s.afterCommentsSha256].every(sha)||
      s.beforeAstSha256!==s.afterAstSha256||s.beforeCommentsSha256!==s.afterCommentsSha256)return false;
    return kind==="source"?s.exactComma===true&&s.beforeTokenSha256!==s.afterTokenSha256:
      typeof s.tokenEqual==="boolean"&&typeof s.oneComma==="boolean"&&(Number(s.tokenEqual)+Number(s.oneComma)===1)&&
      s.tokenEqual===(s.beforeTokenSha256===s.afterTokenSha256);
  };
  for(const p of f.pairs){
    const row=v.files.find(r=>r.file===p.file);
    if(!exactKeys(row,["file","beforeSha256","afterSha256","source","emit"])||
      row.beforeSha256!==p.beforeSha256||row.afterSha256!==p.afterSha256||!compare(row.source,"source"))return null;
    const e=row.emit,d=e?.difference;
    if(!exactKeys(e,["compilerOptionsSha256","baseConfigSha256","projectConfigSha256","beforeDiagnostics","afterDiagnostics","beforeSha256","afterSha256","difference","semantic"])||
      e.baseConfigSha256!==f.baseConfigSha256||e.projectConfigSha256!==p.configSha256||e.beforeDiagnostics!==0||e.afterDiagnostics!==0||
      ![e.compilerOptionsSha256,e.beforeSha256,e.afterSha256].every(sha)||!compare(e.semantic,"emit")||
      !exactKeys(d,["equal","beforeBytes","afterBytes","prefixBytes","suffixBytes","beforeDifferenceBytes","afterDifferenceBytes","beforeDifferenceSha256","afterDifferenceSha256"])||
      ![d.beforeBytes,d.afterBytes,d.prefixBytes,d.suffixBytes,d.beforeDifferenceBytes,d.afterDifferenceBytes].every(x=>Number.isSafeInteger(x)&&x>=0&&x<8*1024*1024)||
      d.beforeBytes!==d.prefixBytes+d.suffixBytes+d.beforeDifferenceBytes||d.afterBytes!==d.prefixBytes+d.suffixBytes+d.afterDifferenceBytes||
      ![d.beforeDifferenceSha256,d.afterDifferenceSha256].every(sha)||typeof d.equal!=="boolean"||
      d.equal!==(e.beforeSha256===e.afterSha256)||d.equal!==(d.beforeDifferenceBytes===0&&d.afterDifferenceBytes===0))return null;
  }
  // All nested values are now exact known keys, fixed booleans, bounded numbers,
  // fixed identifiers or hex digests. No raw compiler or source text is exported.
  return v;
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
    if(stage.sourceProof&&fs.existsSync(path.join(own,"format-source-proof-result.json")))throw fail("stale format proof");
    if (!stage.args.every(safeToken)&&!(stage.quality&&bound.qualityCommands.some(q=>q.name===stage.name&&JSON.stringify(q.args)===JSON.stringify(stage.args)))) throw fail("unexpected owned command token");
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
    if(stage.sourceProof){
      const proofFile=path.join(own,"format-source-proof-result.json");
      const failureProof=(kind,value)=> {
        const reasons=["context","source-file-identity","source-identity","lock-identity","typescript-location","typescript-fingerprint","typescript-version","parser-controls","pair-source","pair-rule","pair-utf8","source-ast-or-token-difference","tsconfig-identity","tsconfig-parse","tsconfig-conversion","emitted-ast-or-token-difference","pair-completeness"];
        const pairs=bound.formatSourceProof.pairs.map(p=> {
          const row=Array.isArray(value?.files)?value.files.find(r=>r?.file===p.file):null;
          const boolean=(v)=>typeof v==="boolean"?v:null;
          const number=(v)=>Number.isSafeInteger(v)&&v>=0&&v<=100000?v:null;
          return {file:p.file,sourceSeen:!!row,sourceAstEqual:boolean(row?.source?.astEqual),sourceComma:boolean(row?.source?.exactComma),
            sourceBeforeDiagnostics:number(row?.source?.beforeParserDiagnostics),sourceAfterDiagnostics:number(row?.source?.afterParserDiagnostics),
            sourceBeforeScannerDiagnostics:number(row?.source?.beforeScannerDiagnostics),sourceAfterScannerDiagnostics:number(row?.source?.afterScannerDiagnostics),
            emitSeen:!!row?.emit,emitBeforeDiagnostics:number(row?.emit?.beforeDiagnostics),emitAfterDiagnostics:number(row?.emit?.afterDiagnostics),
            emitAstEqual:boolean(row?.emit?.semantic?.astEqual)};
        });
        const result={qualified:false,kind,reason:reasons.includes(value?.failure)?value.failure:null,pairs,
          controls:bound.formatSourceProof.controlNames.map(name=>({name,passed:Array.isArray(value?.controls)?value.controls.find(c=>c?.name===name)?.passed===true:null}))};
        record.sourceProof=result;writePublic("format-source-proof.json",result);
      };
      if(!fs.existsSync(proofFile)){failureProof("receipt-missing",null);throw fail("actual locked TypeScript source proof failed");}
      const info=fs.lstatSync(proofFile);
      if(!info.isFile()||fs.realpathSync.native(proofFile)!==proofFile||info.size>65536){
        failureProof("receipt-file-unqualified",null);throw fail("unqualified proof receipt file");
      }
      let value;try{value=JSON.parse(fs.readFileSync(proofFile,"utf8"));}catch{failureProof("receipt-json-unqualified",null);throw fail("unreadable format proof receipt");}
      if(exit.code!==0){failureProof("proof-command-nonzero",value);throw fail("actual locked TypeScript source proof failed");}
      const qualified=qualifiedFormatProof(value);
      if(!qualified){failureProof("receipt-content-unqualified",value);throw fail("actual locked TypeScript source/emit receipt unqualified");}
      record.sourceProof=qualified;
      writePublic("format-source-proof.json",qualified);
      record.status="passed";return;
    }
    if(stage.phaseOne){
      if(exit.code!==0)throw fail("mandatory phase-one command failed");
      if(stage.name==="controls"){
        const proof=verifyControlTapText(fs.readFileSync(log,"utf8"),bound.controlTitles,exit.code);
        record.controlEvidence=proof;writePublic("phase-one-reporter-controls.json",proof);
        if(!proof.ok)throw fail("actual phase-one TAP inventory does not qualify");
      }
      record.status="passed";return;
    }
    if (stage.cohort) {
      // Missing/malformed JSON cannot establish even the designated red.
      // Continue independent cohorts only because the owned child drained,
      // resource observations passed, and the precise product remains clean.
      try {
        record.tests = summarizeUnit(stage,exit.code,log,product,stage.before);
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
    if (process.versions.node.split(".")[0] !== "24") throw fail("pinned Node major unverified");
    for (const stage of stages()) await runStage(stage);
    if (!hardStopped && !interrupted) checkProduct(b);
    const complete = !hardStopped && !interrupted && report.stages.length === 35 && report.stages.length === stages().length &&
      report.stages.every(stage=>stage.expectedRed?stage.status==="specified-old-red-confirmed":stage.status==="passed");
    report.status = complete ? "official historical #557 old custody and this-run new-only four-owner exact ordinary scopes/format/quality verified; no native or final acceptance" : "incomplete";
    report.partitionReceipts=Object.fromEntries(Object.entries(bound.partitions).map(([name,p])=>[name,Object.fromEntries(["new"].map(side=>[side,{
      registeredExpected:p.registered,
      stages:p.keys.map(key=>{const row=report.stages.find(r=>r.name===side+"-"+key);return {key,status:row?.status??"not run",counts:row?.tests?.counts??null,exactInventory:row?.tests?.exactInventory??false,zeroUnhandled:row?.tests?.zeroUnhandled??false};})
    }]))]));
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
