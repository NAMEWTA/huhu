// Scoped, disposable Linux QA; no release, no 10k performance, no final acceptance.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { platformResources, reason as resourceReason, samplePlatformResources } from "./workbench-admission.mjs";
import { bound, groups, summarizeUnit, qualityDiagnostics, verifyControlTapText } from "./workbench-four-owner-qualification.mjs";

const e = process.env;
const ref="refs/heads/qa/workbench-delivery-a23-four-owner-source-20261226";
const b="d059172211600152709acc1516ca5ca975349ebf";
const origin="e17992fa161f89bcf2bf6c0e6fa3643fd8b80fa4";
const scopeHash="cc2a7afb6bd6655f45328b53d74d348156995e82485e838aa49d99295c079271";
const approved=[".github/scripts/workbench-admission.mjs", ".github/scripts/workbench-four-owner-controls.test.mjs", ".github/scripts/workbench-four-owner-qualification.mjs", ".github/scripts/workbench-four-size-authority.mjs", ".github/scripts/workbench-four-task-css-ast.mjs", ".github/scripts/workbench-joint-scope.json", ".github/scripts/workbench-owned-command.py", ".github/scripts/workbench-platform-probes.mjs", ".github/workflows/ci.yml"];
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
  purpose: "A23 four owners exact old/new ordinary on hosted Linux; no native, stock renderer, or final acceptance",
  origin, b, scopeHash, productTree:bound.productTree, sourceTips:bound.sourceTips, partitions:bound.partitions, expectedCounts:bound.expectedCounts,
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
  for(const [p,v] of Object.entries(bound.fixedInputs)){
    const f=path.join(product,p);
    if(!fs.lstatSync(f).isFile()||fs.realpathSync.native(f)!==f||digest(fs.readFileSync(f))!==v.sha256)throw fail("exact dependency/config projection differs");
  }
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
    bound.status!=="BOUND-REVIEWED-STATIC"||bound.productSource!==b||bound.origin.source!==origin||
    bound.branch!==ref.slice("refs/heads/".length)||bound.old.length!==5||bound.new.length!==9||
    bound.old.reduce((n,c)=>n+c.count,0)!==40||bound.new.reduce((n,c)=>n+c.count,0)!==478||
    bound.qualityCommands.length!==15||bound.phaseOne.length!==8||bound.controlTitles.length!==2||
    groups.some(c=>c.count!==Object.values(c.files).reduce((n,f)=>n+f.count,0)||Object.values(c.files).some(f=>f.tests ? f.count!==f.tests.length : f.count!==f.staticCountEvidence.direct+f.staticCountEvidence.tableRows.reduce((n,x)=>n+x,0)))||
    [bound.controlFile,bound.qualificationFile,...Object.values(bound.authorities)].some(x=>digest(fs.readFileSync(path.join(qa,x.file)))!==x.sha256))
    throw fail("unverified exact A23 four owners manifest");
  requirePaths(b,e.GITHUB_SHA,approved);
  requirePaths(origin,b,Object.keys(bound.changed));
  const ownerPaths=[];
  for(const v of Object.values(bound.owners)){
    parent(v.testFirst.source,origin);
    parent(v.product.source,v.testFirst.source);
    requirePaths(origin,v.product.source,v.paths);
    for(const f of v.paths){
      if(ownerPaths.includes(f)||git(qa,"rev-parse",v.product.source+":"+f)!==git(qa,"rev-parse",b+":"+f))throw fail("four owner source overlap or changed provenance");
      ownerPaths.push(f);
    }
  }
  if(ownerPaths.length!==22)throw fail("four exact changed paths differ");
  for(const v of bound.orderedMerges) {
    if(git(qa,"show","-s","--format=%T",v.source)!==v.tree||git(qa,"show","-s","--format=%P",v.source)!==v.parents.join(" "))throw fail("ordered four merge provenance differs");
  }
  for(const prior of bound.size.prior)git(qa,"merge-base","--is-ancestor",prior,b);
  git(qa,"merge-base","--is-ancestor",bound.size.baseline,b);
  const exactRevision=(v)=>{if(git(qa,"show","-s","--format=%T",v.source)!==v.tree||git(qa,"show","-s","--format=%P",v.source)!==v.parents.join(" "))throw fail("pinned actual commit tree or parents differ");};
  exactRevision(bound.origin);exactRevision({source:b,tree:bound.productTree,parents:bound.productParents});
  const revisions=[bound.origin,...bound.sourceTips,{source:b,tree:bound.productTree,parents:bound.productParents}];
  for(const v of revisions){exactRevision(v);git(qa,"merge-base","--is-ancestor",v.source,b);}
  for(const [file,expected] of Object.entries(bound.fixedInputs))
    for(const rev of revisions)if(git(qa,"rev-parse",rev.source+":"+file)!==expected.blob)throw fail("same-lock fixed input differs");
  for(const c of groups){
    if(!revisions.some(v=>v.source===c.sha&&v.tree===c.tree))throw fail("unbound original test source revision");
    for(const [file,expected] of Object.entries(c.files))if(git(qa,"rev-parse",c.sha+":"+file)!==expected.blob)throw fail("old/new exact test source blob differs");
  }
  for(const [file,expected] of Object.entries(bound.changed))if(git(qa,"rev-parse",b+":"+file)!==expected.blob)throw fail("exact final changed source blob differs");
  report.workflowOnlyPaths=approved;
  report.ancestry=[origin,...bound.sourceTips.map(v=>v.source),b,e.GITHUB_SHA];
  report.runner = { release: os.release(), imageOS: e.ImageOS, imageVersion: e.ImageVersion,
    node: process.version, sqlite: process.versions.sqlite };
}
function initDirectory(mode) {
  const base = fs.realpathSync.native(e.RUNNER_TEMP);
  own = path.join(base, `f4-${e.GITHUB_RUN_ID}-${e.GITHUB_RUN_ATTEMPT}`);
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
function stages() {
  const items=[
    ...bound.phaseOne.map(q=>({...q,before:null,after:null,phaseOne:true})),
    {name:"create-product",before:null,after:b,args:["git","worktree","add","--detach",product,b],seconds:120},
    {name:"pnpm-version",before:b,after:b,args:["pnpm","--version"],seconds:60},
    {name:"pnpm-store",before:b,after:b,args:["pnpm","store","path","--store-dir="+storeBase],seconds:60},
    {name:"frozen-install",before:b,after:b,args:["pnpm","install","--frozen-lockfile","--store-dir="+storeBase],seconds:40*60},
    {name:"vitest-version",before:b,after:b,args:["pnpm","exec","vitest","--version"],seconds:60},
    {...bound.qualityCommands.find(q=>q.name==="vendor-types"),before:b,after:b,quality:true}
  ];
  let current=b;
  for(const c of groups){
    const name=c.side+"-"+c.key;
    if(current!==c.sha){items.push({name:"switch-"+name,before:current,after:c.sha,args:["git","switch","--detach",c.sha],seconds:120});current=c.sha;}
    items.push({name,before:c.sha,after:c.sha,cohort:c,expectedRed:c.side==="old"&&Object.keys(c.redExpectations).length>0,seconds: c.key.endsWith("neighbors")?25*60:12*60,
      needs:["vendor-types"],args:["node",path.join(qa,bound.qualificationFile.file),"--run",name],
      privateReport:path.join(own,name+".json"),receiptFile:path.join(own,name+"-vitest-receipt.json")});
  }
  if(current!==b)throw fail("invalid final revision sequence");
  for(const q of bound.qualityCommands.filter(q=>q.name!=="vendor-types"))items.push({...q,before:b,after:b,quality:true});
  for(const q of bound.proofStages)items.push({name:q.name,before:b,after:b,quality:true,args:["node",path.join(qa,bound.qualificationFile.file),q.flag],seconds:q.seconds});
  items.push({name:"format-proposals",before:b,after:b,quality:true,args:["node",path.join(qa,bound.qualificationFile.file),"--format-proposals"],seconds:300});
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
      record.testSourceSha256=Object.fromEntries(Object.entries(stage.cohort.files).map(([p,v])=>{const actual=digest(fs.readFileSync(path.join(product,p)));if(actual!==v.sha256)throw fail("exact source differs before collection");return [p,actual];}));
    }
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
            HUHU_QA_CASE_GROUP: stage.name, HUHU_QA_CASE_STAGE: stage.name, HUHU_QA_CASE_SHA: stage.before,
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
      if(stage.name==="node-version"&&fs.readFileSync(log,"utf8").trim()!=="v24.24.0")throw fail("exact configured Node version differs");
      if(stage.name==="controls"){
        const stat=fs.lstatSync(log);
        if(!stat.isFile()||fs.realpathSync.native(log)!==log||stat.size>256*1024)throw fail("bounded actual A23 control log unavailable");
        const actual=fs.readFileSync(log);
        const proof=verifyControlTapText(actual.toString("utf8"),bound.controlTitles,exit.code);
        record.controlEvidence=proof;writePublic("phase-one-reporter-controls.json",{...proof,observation:controlOutputObservation(actual,bound.controlTitles)});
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
        record.tests = {verdict:"incomplete",reason:"exact owned structured reports missing or unreadable",files:Object.keys(stage.cohort.files)};
      }
      record.status = record.tests.verdict;
      record.reason = record.tests.reason;
      writePublic(stage.name + "-cases.json", record.tests);
    } else {
      if(stage.quality){
        record.status=exit.code===0?"passed":"failed";
        record.reason=exit.code===0?null:"scoped original tool exited nonzero";
        try{record.quality=stage.name==="format-proposals"?{exitCode:exit.code,proposalIndexPresent:fs.existsSync(path.join(publicDir,"format-proposals/index.json")),formatGateIndependent:true}:qualityDiagnostics(stage.name,log,product,git(product,"ls-files","-z").split("\u0000").filter(Boolean),exit.code);}
        catch{record.quality={diagnostics:[],unavailable:true,exitCode:exit.code};}
        if(stage.name==="css-layer-tests"){
          const raw=fs.readFileSync(log,"utf8");
          record.controlEvidence=verifyControlTapText(raw,bound.cssLayerTitles,exit.code);
          if(!record.controlEvidence.ok){record.status="failed";record.reason="stock CSS layer inventory did not qualify";}
        }
        if(bound.proofStages.some(p=>p.name===stage.name)){
          const proofPath=path.join(publicDir,stage.name+".json");
          if(!fs.existsSync(proofPath)){record.status="failed";record.reason="exact source proof absent";}
          else record.quality={exitCode:exit.code,proofSha256:digest(fs.readFileSync(proofPath)),sourceProof:true};
        }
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
        const actualTools={};
        for(const [pkg,version] of Object.entries(bound.lockedTools)){
          const actual=JSON.parse(fs.readFileSync(path.join(product,"node_modules",pkg,"package.json"),"utf8")).version;
          if(actual!==version)throw fail("installed locked tool version differs");
          actualTools[pkg]=actual;
        }
        report.lockedTools=actualTools;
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
    if (process.version !== "v24.24.0") throw fail("pinned Node major unverified");
    for (const stage of stages()) await runStage(stage);
    if (!hardStopped && !interrupted) checkProduct(b);
    const complete = !hardStopped && !interrupted && report.stages.length === stages().length &&
      report.stages.every(stage=>stage.expectedRed?stage.status==="specified-old-red-confirmed":stage.status==="passed");
    report.status=complete?"A23 exact ordinary old/new and scoped quality verified; no native, stock renderer or final acceptance":"incomplete";
    report.partitionReceipts=Object.fromEntries(["old","new"].map(side=>[side,bound[side].map(c=>{const r=report.stages.find(v=>v.name===side+"-"+c.key);return {key:c.key,source:c.sha,intended:c.count,status:r?.status??"not run",counts:r?.tests?.counts??null,exactInventory:r?.tests?.exactInventory??false,zeroUnhandled:r?.tests?.zeroUnhandled??false};})]));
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
