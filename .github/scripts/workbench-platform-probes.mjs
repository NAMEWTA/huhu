// Scoped, disposable Linux QA; no release, no 10k performance, no final acceptance.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { platformResources, reason as resourceReason, samplePlatformResources } from "./workbench-admission.mjs";
import { bound, cohorts, summarizeUnit, qualityDiagnostics, verifyControlTapText, verifyOldCssTap } from "./workbench-scoped-ordinary-report.mjs";

const e = process.env;
const ref = "refs/heads/qa/workbench-delivery-five-owners-css-projection-r2-20261226";
const old = "0a57a4c58a8bb117644a2627048a5ad5709ff24d";
const b = "b1fc440b09eb7c0413239cd607887f9af6c937c8";
const origin = "c33471e01bdcbe307ce84d62d1ce1b27adc70122";
const scopeHash = "9e8dc0ded99b44ddd4f02f1249a086e9b5ebdc5c5d35f148211e9ed726c1e1e7";
const verifiedNames = new Set(bound.qualityCommands.map(q=>q.name));
const approved = [
  ".github/scripts/five-owner-compare-css-projections.mjs",
  ".github/scripts/five-owner-compare-mail-source.mjs",
  ".github/scripts/five-owner-guard-controls.py",
  ".github/scripts/five-owner-mail-css-projection.test.ts",
  ".github/scripts/five-owner-old-scale-driver-fragment.txt",
  ".github/scripts/five-owner-original-mail.css",
  ".github/scripts/five-owner-special.mjs",
  ".github/scripts/workbench-admission.mjs",
  ".github/scripts/workbench-four-owners-controls.test.mjs",
  ".github/scripts/workbench-joint-scope.json",
  ".github/scripts/workbench-owned-command.py",
  ".github/scripts/workbench-platform-probes.mjs",
  ".github/scripts/workbench-scoped-ordinary-report.mjs",
  ".github/workflows/ci.yml"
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
  purpose: "only old/new Mail emitted CSS projection registration repair, original cascade comparator; no repeated ordinary/quality/native/final acceptance",
  projectionRepairOnly:true, priorOrdinaryEvidence:bound.projectionRepair,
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
  if(fs.realpathSync.native(scopeFile)!==scopeFile||digest(fs.readFileSync(scopeFile))!==scopeHash||
    bound.status!=="BOUND-REVIEWED-STATIC"||bound.productSource!==b||bound.oldSource!==old||bound.origin!==origin||
    bound.branch!==ref.slice("refs/heads/".length)||bound.cohorts.length!==34||bound.cohorts.some(c=>c.mode!=="full"||c.count!==c.cases.length||c.count!==c.titles.length)||
    new Set(bound.cohorts.map(c=>c.file)).size!==34||bound.cohorts.reduce((n,c)=>n+c.count,0)!==498||
    bound.phaseOne.length!==5||bound.controlTitles.length!==12||bound.nodeCohorts.length!==2||bound.witnesses.length||
    bound.controlFile.file!==".github/scripts/workbench-four-owners-controls.test.mjs"||digest(fs.readFileSync(path.join(qa,bound.controlFile.file)))!==bound.controlFile.sha256)
    throw fail("unverified exact five-owner manifest");
  if(bound.projectionRepair.fixture!==bound.projectionProof.file||bound.projectionCohort.file!==bound.projectionProof.file||
     bound.projectionRepair.project!=="plugins/mail"||bound.projectionRepair.sourceTestHash!==bound.projectionProof.sha256||
     bound.projectionRepair.ordinaryCohortsNotRepeated!==true)throw fail("exact CSS registration repair scope differs");
  for(const sha of [origin,old,b]){
    if(git(qa,"ls-tree","-r","--name-only",sha,"--",bound.projectionProof.file)!=="")throw fail("temporary projection proof already tracked");
    if(git(qa,"ls-tree","-d","--name-only",sha,"--","plugins/mail/test")!=="plugins/mail/test")throw fail("registered Mail test parent differs");
  }
  requirePaths(b,e.GITHUB_SHA,approved);requirePaths(origin,b,bound.all43ChangedPaths);requirePaths(origin,old,["plugins/mail/test/motion-adoption.test.tsx","scripts/check-css-layers.test.mjs"]);
  if(git(qa,"show","-s","--format=%T",old)!==bound.oldTree||git(qa,"show","-s","--format=%T",b)!==bound.productTree||
    JSON.stringify(git(qa,"show","-s","--format=%P",old).split(" "))!==JSON.stringify(bound.oldParents)||
    JSON.stringify(git(qa,"show","-s","--format=%P",b).split(" "))!==JSON.stringify(bound.productParents))throw fail("exact product or old CSS test-first tree/parents differ");
  for(const m of bound.merges){if(git(qa,"show","-s","--format=%P",m.source)!==m.parents.join(" ")||git(qa,"show","-s","--format=%T",m.source)!==m.tree)throw fail("ordered merge differs");git(qa,"merge-base","--is-ancestor",m.source,b);}
  for(const tip of bound.preservedSources)git(qa,"merge-base","--is-ancestor",tip.tip,b);
  for(const [file,expected] of Object.entries(bound.fixedInputs))for(const sha of [origin,old,b])if(git(qa,"rev-parse",sha+":"+file)!==expected.blob)throw fail("same-lock fixed input differs");
  for(const [file,expected] of Object.entries(bound.changedFiles))if(git(qa,"rev-parse",b+":"+file)!==expected.blob)throw fail("combined source path differs");
  for(const c of bound.cohorts)if(git(qa,"rev-parse",b+":"+c.file)!==c.blob)throw fail("ordinary exact test source differs");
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
function expandArgs(args){const values={"$PRODUCT":product,"$QA":qa,"$SCRATCH":scratch};return args.map(a=>Object.entries(values).reduce((v,[k,r])=>v.replaceAll(k,r),a));}
function stages(){
 const items=[...bound.phaseOne.map(x=>({...x,before:null,after:null,phaseOne:true})),
   {name:"create-product",before:null,after:b,args:["git","worktree","add","--detach",product,b],seconds:120},
   {name:"pnpm-version",before:b,after:b,args:["pnpm","--version"],seconds:60},
   {name:"pnpm-store",before:b,after:b,args:["pnpm","store","path","--store-dir="+storeBase],seconds:60},
   {name:"frozen-install",before:b,after:b,args:["pnpm","install","--frozen-lockfile","--store-dir="+storeBase],seconds:40*60},
   {name:"vitest-version",before:b,after:b,args:["pnpm","exec","vitest","--version"],seconds:60}];
 const move=(name,before,after)=>items.push({name,before,after,args:["git","switch","--detach",after],seconds:120});
 const special=(name)=>{const s=bound.specialCommands.find(x=>x.name===name);items.push({...s,before:s.side==="old"?old:b,after:s.side==="old"?old:b,args:expandArgs(s.args),special:true});};
 const test=(label,sha,cohort)=>{const name=label+"-"+cohort.key;items.push({name,before:sha,after:sha,cohort,projection:true,seconds:8*60,
   args:["pnpm","exec","vitest","run",cohort.file,"--maxWorkers=1","--minWorkers=1","--reporter=default","--reporter=json","--reporter="+path.join(qa,".github/scripts/workbench-scoped-ordinary-report.mjs"),"--outputFile.json="+path.join(own,name+".json")],privateReport:path.join(own,name+".json"),receiptFile:path.join(own,name+"-vitest-receipt.json")});};
 move("switch-old",b,old);test("old",old,bound.projectionCohort);
 move("switch-new",old,b);special("css-comparator-controls");test("new",b,bound.projectionCohort);special("mail-emitted-cascade");
 if(JSON.stringify(items.map(x=>x.name))!==JSON.stringify(bound.projectionRepair.stageNames))throw fail("exact projection-only stage list differs");
 return items;
}
function projectionParentIdentity(parent){
 const st=fs.lstatSync(parent,{bigint:true});
 if(!st.isDirectory()||st.isSymbolicLink()||fs.realpathSync.native(parent)!==parent||
    st.uid!==BigInt(process.geteuid()))throw fail("owned Mail projection test parent not canonical");
 return {dev:st.dev.toString(),ino:st.ino.toString()};
}
function equalIdentity(a,b){return a.dev===b.dev&&a.ino===b.ino;}
function verifyProjectionLease(lease){
 if(!equalIdentity(projectionParentIdentity(lease.parent),lease.parentIdentity))throw fail("Mail projection test parent identity changed");
 const st=fs.lstatSync(lease.target,{bigint:true,throwIfNoEntry:false});
 if(!st?.isFile()||st.isSymbolicLink()||st.nlink!==1n||st.uid!==BigInt(process.geteuid())||
    (st.mode&0o777n)!==0o600n||st.dev.toString()!==lease.dev||st.ino.toString()!==lease.ino||
    st.size.toString()!==lease.bytes||fs.realpathSync.native(lease.target)!==lease.target||
    digest(fs.readFileSync(lease.target))!==lease.sha256||
    git(product,"ls-files","--",lease.file)!==""||
    git(product,"status","--porcelain","--untracked-files=normal")!=="?? "+lease.file)
   throw fail("exact exclusive owned Mail projection test file changed or product dirty");
}
function prepareProjection(stage){
 const side=stage.before===old?"old":"new", q=bound.projectionProof, target=path.join(product,q.file),source=path.join(qa,q.artifactPath);
 const parent=path.dirname(target), parentIdentity=projectionParentIdentity(parent);
 if(q.file!==bound.projectionRepair.fixture||parent!==path.join(product,"plugins/mail/test")||
    fs.realpathSync.native(source)!==source||!fs.lstatSync(source).isFile()||
    git(product,"ls-files","--",q.file)!==""||fs.lstatSync(target,{throwIfNoEntry:false})||
    !clean(product))throw fail("new Mail projection test path not exclusively owned");
 const bytes=fs.readFileSync(source);
 if(digest(bytes)!==q.sha256)throw fail("exact original CSS-only source differs");
 for(const [f,h] of Object.entries(bound.cssProofInputs[side]))if(digest(fs.readFileSync(path.join(product,f)))!==h)throw fail("real CSS graph source differs");
 const out=path.join(scratch,"mail-css-"+side);fs.mkdirSync(out,{mode:0o700});if(fs.realpathSync.native(out)!==out)throw fail("CSS-only output not canonical");
 if(!equalIdentity(projectionParentIdentity(parent),parentIdentity))throw fail("Mail projection parent changed before creation");
 const fd=fs.openSync(target,fs.constants.O_WRONLY|fs.constants.O_CREAT|fs.constants.O_EXCL|fs.constants.O_NOFOLLOW,0o600);
 let st;
 try { fs.writeFileSync(fd,bytes); st=fs.fstatSync(fd,{bigint:true}); }
 finally { fs.closeSync(fd); }
 const lease={file:q.file,target,parent,parentIdentity,side,dev:st.dev.toString(),ino:st.ino.toString(),bytes:st.size.toString(),sha256:q.sha256,released:false,
   env:{HUHU_CSS_OWNER_PROOF_FAMILY:"mail",HUHU_CSS_OWNER_PROOF_DIR:out}};
 verifyProjectionLease(lease);
 return lease;
}
function releaseProjection(lease){
 verifyProjectionLease(lease);
 fs.unlinkSync(lease.target);
 lease.released=true;
 if(fs.lstatSync(lease.target,{throwIfNoEntry:false})||!equalIdentity(projectionParentIdentity(lease.parent),lease.parentIdentity)||!clean(product))
   throw fail("temporary Mail projection test file cleanup not verified");
 return {file:lease.file,side:lease.side,sha256:lease.sha256,removed:true,productClean:true};
}
function observeSpecial(stage,exit,log){
 const raw=fs.readFileSync(log,"utf8");let evidence,ok=false;
 if(stage.name==="old-css-duplicate"){evidence=verifyOldCssTap(raw,product,exit);ok=evidence.ok;}
 else if(stage.name==="new-css-layers"){const n=bound.nodeCohorts.find(x=>x.key==="css-layers-complete");evidence=verifyControlTapText(raw,n.titles,exit);ok=evidence.ok;}
 else if(exit===0){try{
   const r=JSON.parse(raw);const h=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
   if(stage.name==="old-scale-body"){ok=r.bodySHA256===bound.oldScaleBody.bodySHA256&&r.cases===4&&r.oldDoubleErrorLossObserved===true&&JSON.stringify(r.rows)===JSON.stringify([{publishes:2,kind:"none"},{publishes:2,kind:"original-command"},{publishes:1,kind:"sample"},{publishes:2,kind:"publication"}]);evidence={syntheticOldOnly:true,cases:r.cases,bodySHA256:r.bodySHA256,rows:r.rows};}
   else if(stage.name==="new-mail-source"){ok=r.astEqual===true&&r.rawOriginalReconstructed===true&&r.sourceSha256===bound.qaFiles[".github/scripts/five-owner-original-mail.css"]&&h(r.canonicalSha256)&&r.negativeControls===8&&r.postcss==="8.5.32"&&r.members?.length===5&&r.declaredLayerOrders?.length===5;evidence={astEqual:r.astEqual,rawOriginalReconstructed:r.rawOriginalReconstructed,canonicalSha256:r.canonicalSha256,sourceSha256:r.sourceSha256,sheets:r.members?.length,negativeControls:r.negativeControls};}
   else if(stage.name==="css-comparator-controls"){ok=r.positive===1&&r.negative===12&&r.postcss==="8.5.32";evidence={positive:r.positive,negative:r.negative,postcss:r.postcss};}
   else if(stage.name==="mail-emitted-cascade"){ok=r.family==="mail"&&Array.isArray(r.rows)&&r.rows.length===2&&r.rows[0].projection==="standalone"&&r.rows[1].projection==="dual"&&r.rows.every(x=>x.lazyFeatureAssets===1&&x.hosts?.length===(x.projection==="dual"?2:1)&&h(x.semanticSha256)&&h(x.old?.featureSHA256)&&h(x.new?.featureSHA256)&&Number.isSafeInteger(x.old?.total)&&Number.isSafeInteger(x.new?.total)&&Number.isSafeInteger(x.rawDelta));evidence={scope:"actual CSS-only emitted projections; no full/native",rows:r.rows?.map(x=>({projection:x.projection,hosts:x.hosts,staticAssetCount:x.staticAssetCount,lazyFeatureAssets:x.lazyFeatureAssets,old:x.old,new:x.new,rawDelta:x.rawDelta,featureRawDelta:x.featureRawDelta,semanticSha256:x.semanticSha256,otherAssetsIdentical:x.otherAssetsIdentical,exactCSSAssetBytes:x.exactCSSAssetBytes}))};}
 }catch{ok=false;}}
 return {ok,detail:ok?evidence:null,exitCode:exit};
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
  let projectionLease, projectionResult;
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
    projectionLease=stage.projection?prepareProjection(stage):undefined;
    const projectionEnv=projectionLease?.env??{};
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
    if (!stage.args.every(safeToken)&&!(stage.quality&&bound.qualityCommands.some(q=>q.name===stage.name&&JSON.stringify(q.args)===JSON.stringify(stage.args)))&&!(stage.special&&bound.specialCommands.some(q=>q.name===stage.name&&JSON.stringify(expandArgs(q.args))===JSON.stringify(stage.args)))) throw fail("unexpected owned command token");
    preflight = admission(stage.name);
    previous = samplePlatformResources(preflight);
    sampleRecord(previous, "before");
    if (!initialFloor(previous)) throw fail("immediate resource floor not established");
    if(projectionLease)verifyProjectionLease(projectionLease);
    const fd = fs.openSync(log, "wx");
    try {
      child = spawn("python3", [path.join(qa, ".github/scripts/workbench-owned-command.py"), ...stage.args], {
        cwd: stage.before ? product : qa,
        env: { ...e, ...projectionEnv, HUHU_QA_STOP_FILE: stopFile, HUHU_QA_SUPERVISOR_FILE: supervisorFile,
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
    if(projectionLease){
      // Read real structured failure location while its verified fixture still
      // exists. No case is published before exact owned removal/cleanliness.
      verifyProjectionLease(projectionLease);
      try {projectionResult=summarizeUnit(stage,exit.code,log,product,stage.before);}
      catch {projectionResult={verdict:"incomplete",reason:"exact owned structured reports missing or unreadable",file:stage.cohort.file};}
      record.projectionFixture=releaseProjection(projectionLease);
    }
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
    if(stage.special){
      const x=observeSpecial(stage,exit.code,log);record.specialEvidence=x;record.status=x.ok?(stage.expectedRed?"specified-old-red-confirmed":"passed"):"failed";record.reason=x.ok?null:"owned exact special qualification evidence incomplete";writePublic(stage.name+"-receipt.json",x);return;
    }
    if (stage.cohort) {
      // Missing/malformed JSON cannot establish even the designated red.
      // Continue independent cohorts only because the owned child drained,
      // resource observations passed, and the precise product remains clean.
      try {
        record.tests = projectionResult??summarizeUnit(stage,exit.code,log,product,stage.before);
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
    if(projectionLease&&!projectionLease.released){
      if(!child||(exited&&record.supervisor?.outcome==="child-exit"&&record.supervisor?.drained===true)){
        try{record.projectionFixture=releaseProjection(projectionLease);}
        catch{record.projectionFixture={file:projectionLease.file,side:projectionLease.side,removed:false};record.status="failed";record.reason="owned Mail projection cleanup unverified";hardStopped=true;}
      }else{
        record.projectionFixture={file:projectionLease.file,side:projectionLease.side,removed:false,retainedForHostedTeardown:true};
        hardStopped=true;
      }
    }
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
    report.status=complete?"old/new actual emitted Mail CSS projection and cascade comparator verified; previous ordinary/quality not repeated, no native/performance or final acceptance":"incomplete";
    report.partitionReceipts=Object.fromEntries(Object.entries(bound.partitions).map(([name,p])=>[name,{registeredExpected:p.registered,stages:p.keys.map(key=>{const row=report.stages.find(r=>r.name==="new-"+key);return {key,status:row?.status??"not run",counts:row?.tests?.counts??null,exactInventory:row?.tests?.exactInventory??false,zeroUnhandled:row?.tests?.zeroUnhandled??false};})}]));
    const vc=report.stages.find(x=>x.name==="new-vault-1");report.vaultCountsWitnesses=bound.countWitnesses.map(x=>({line:x.line,titleId:x.titleId,passed:vc?.tests?.cases?.some(y=>y.titleId===x.titleId&&y.id===x.fullNameId&&y.status==="passed"&&y.sameTitle===true)??false}));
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
