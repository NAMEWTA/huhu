// Scoped disposable Linux joint ordinary CI. No version, release, deployment, or whole-ticket acceptance.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { platformResources, reason as resourceReason, samplePlatformResources } from "./workbench-admission.mjs";
import { bound, cohorts, nodeCohorts, witnesses, summarizeUnit, summarizeNode, summarizeBrowser, summarizeB15Phases, qualityDiagnostics } from "./workbench-scoped-ordinary-report.mjs";

const e = process.env;
const ref = "refs/heads/qa/workbench-delivery-joint-ordinary-r6-20261225";
const b=bound.productSource,tree=bound.productTree,sourceTips=bound.sourceTips,productParents=bound.productParents;
const escapeTitle=(s)=>[...s].map(c=>" .*+?^${}()|[]".slice(1).includes(c)||c===String.fromCharCode(92)?String.fromCharCode(92)+c:c).join("");
const selectedPattern=c=>"--testNamePattern=(?:^|[ >])(?:"+c.titles.map(escapeTitle).join("|")+")$";
const approved = [
  ".github/workflows/ci.yml",
  ".github/scripts/workbench-admission.mjs",
  ".github/scripts/workbench-owned-command.py",
  ".github/scripts/workbench-platform-probes.mjs",
  ".github/scripts/workbench-scoped-ordinary-report.mjs",
  ".github/scripts/workbench-joint-scope.json",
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
  purpose:"Ordinary unit and native host witnesses on the single exact integration tree; not A24, release or specialized security reproduction",
  productSource:b,productTree:tree,sourceTips,expectedInventory:bound.expectedCounts,
  candidate: e.GITHUB_SHA,
  ticketLabels:bound.ticketLabels,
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
  if(bound.status!=="BOUND-REVIEWED"||bound.qualityInventoryReviewed!==true||![b,tree,...(sourceTips??[]),...(productParents??[])].every(x=>typeof x==="string"&&/^[a-f0-9]{40}$/.test(x))||!Array.isArray(sourceTips)||!sourceTips.length||!Array.isArray(productParents)||!productParents.length||typeof bound.version!=="string"||!/^\d+\.\d+\.\d+$/.test(bound.version)||bound.branch!==ref.slice("refs/heads/".length))throw fail("joint scope remains unbound or incomplete");
  const all=[...cohorts,...nodeCohorts,...witnesses];
  if(all.some(x=>!/^[a-z-]+$/.test(x.key)||!/^([a-z0-9_./-]+)\.(ts|tsx|mjs)$/.test(x.file)||x.file.includes("..")||!/^([a-f0-9]{64})$/.test(x.hash)||!Array.isArray(x.titles)||!x.titles.length||new Set(x.titles).size!==x.titles.length)||cohorts.some(x=>!["full","selected"].includes(x.mode)||x.count!==x.titles.length)||nodeCohorts.some(x=>x.count!==x.titles.length)||witnesses.some(x=>!Number.isSafeInteger(x.line)||x.line<1)||new Set(all.map(x=>x.key)).size!==all.length)throw fail("joint exact ordinary scope invalid");
  if(witnesses.some(w=>w.key==="dashboard-native-web")&&
    (Object.keys(bound.dashboardHelper??{}).sort().join(",")!=="file,hash"||
    bound.dashboardHelper.file!=="tests/e2e/helpers/dashboard-card-settings.ts"||
    !/^[a-f0-9]{64}$/.test(bound.dashboardHelper.hash)))throw fail("fixed B15 helper identity unverified");
  if(cohorts.some(c=>c.key==="file-tree-feedback")){
    const source=bound.dynamicRegistrations?.fileTreeSpriteSource;
    if(Object.keys(source??{}).sort().join(",")!=="file,hash"||
      source.file!=="packages/editor/src/vendor/open-knowledge/app/src/components/file-tree-icon-sprite.ts"||
      !/^[a-f0-9]{64}$/.test(source.hash))throw fail("fixed host dynamic title definition unverified");
  }
  const labels=bound.ticketLabels;
  const intended=["lint","typecheck","format","product-build","web-build",...cohorts.map(c=>"unit-"+c.key),...nodeCohorts.map(c=>"node-"+c.key),...witnesses.map(c=>"browser-"+c.key)];
  if(!labels||new Set(Object.keys(labels)).size!==intended.length||intended.some(k=>!Array.isArray(labels[k])||!labels[k].length||new Set(labels[k]).size!==labels[k].length||labels[k].some(t=>!/^A(?:0[1-9]|1[0-9]|2[0-4])$|^B(?:0[1-9]|1[0-5])$/.test(t))))throw fail("original ticket scope labels unverified");
  if(bound.expectedCounts.vitestIntended!==cohorts.reduce((n,c)=>n+c.count,0)||bound.expectedCounts.node!==nodeCohorts.reduce((n,c)=>n+c.count,0)||bound.expectedCounts.browser!==witnesses.reduce((n,c)=>n+c.titles.length,0))throw fail("bound expected counts inconsistent");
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
  parent(e.GITHUB_SHA,b);
  requirePaths(b,e.GITHUB_SHA,approved);
  if(git(qa,"show","-s","--format=%T",b)!==tree||JSON.stringify(git(qa,"show","-s","--format=%P",b).split(" "))!==JSON.stringify(productParents))throw fail("exact integrated source tree and recorded parents differ");
  for(const tip of sourceTips)git(qa,"merge-base","--is-ancestor",tip,b);
  report.workflowOnlyPaths=approved;
  report.ancestry=[...sourceTips,b,e.GITHUB_SHA];
  report.runner = { release: os.release(), imageOS: e.ImageOS, imageVersion: e.ImageVersion,
    node: process.version, sqlite: process.versions.sqlite };
}
function initDirectory(mode) {
  const base = fs.realpathSync.native(e.RUNNER_TEMP);
  own = path.join(base, `huhu-joint-ordinary-r6-${e.GITHUB_RUN_ID}-${e.GITHUB_RUN_ATTEMPT}`);
  publicDir = path.join(own, "public");
  product = path.join(own, "product");
  scratch = path.join(own, "scratch");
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
function readReceipt(file, exit) {
  const value = JSON.parse(fs.readFileSync(file, "utf8"));
  if (value.protocol !== 1 || !linuxOutcomes.has(value.outcome) || value.exitCode !== exit?.code ||
      !Number.isSafeInteger(value.reaped) || value.reaped < 0 ||
      typeof value.drained !== "boolean" ||
      (value.rootExitCode !== null && !Number.isSafeInteger(value.rootExitCode)) ||
      (value.outcome === "child-exit" &&
        (!value.drained || value.rootExitCode === null ||
          value.exitCode !== (value.rootExitCode < 0 ? 128 - value.rootExitCode : value.rootExitCode))) ||
      (value.outcome !== "child-exit" && value.exitCode !== 124 && value.exitCode !== 125))
    throw fail("owned Linux supervision and drain receipt unverified");
  return { outcome: value.outcome, rootExitCode: value.rootExitCode, exitCode: value.exitCode,
    reaped: value.reaped, drained: value.drained };
}
function stages() {
  const items=[];
  const add=(name,before,after,args,seconds,needs=[],extra={})=>items.push({name,before,after,args,seconds,needs,...extra});
  const browser=(w)=>{
    const phaseReceipt=w.key==="dashboard-native-web"?path.join(own,"browser-dashboard-native-web-phases.jsonl"):null;
    const args=["dbus-run-session","--","xvfb-run","-a","pnpm","e2e","tests/e2e/"+w.file+":"+w.line,"--workers=1","--reporter=list,json"+(phaseReceipt?","+path.join(qa,".github/scripts/workbench-scoped-ordinary-report.mjs"):"")];
    const title="browser-"+w.key;
    add(title,b,b,args,12*60,["chromium","product-build","web-build"],{witness:w,privateReport:path.join(own,title+".json"),...(phaseReceipt&&{phaseReceipt})});
  };
  add("create-product",null,b,["git","worktree","add","--detach",product,b],120);
  add("pnpm-version",b,b,["pnpm","--version"],60,["create-product"]);
  add("pnpm-store",b,b,["pnpm","store","path","--store-dir="+storeBase],60,["pnpm-version"]);
  add("frozen-install",b,b,["pnpm","install","--frozen-lockfile","--store-dir="+storeBase],40*60,["pnpm-store"]);
  add("lint",b,b,["pnpm","lint"],15*60,["frozen-install"]);
  add("typecheck",b,b,["pnpm","typecheck"],30*60,["frozen-install"]);
  add("format",b,b,["pnpm","format:check"],10*60,["frozen-install"]);
  add("chromium",b,b,["pnpm","exec","playwright","install","chromium"],25*60,["frozen-install"]);
  add("vitest-version",b,b,["pnpm","exec","vitest","--version"],60,["frozen-install"]);
  for(const c of cohorts){const name="unit-"+c.key;
    add(name,b,b,["pnpm","exec","vitest","run",c.file,"--maxWorkers=1","--minWorkers=1","--reporter=default","--reporter=json",
       "--reporter="+path.join(qa,".github/scripts/workbench-scoped-ordinary-report.mjs"),"--outputFile.json="+path.join(own,name+".json"),...(c.mode==="selected"?[selectedPattern(c)]:[])],12*60,["frozen-install","vitest-version"],
       {cohort:c,privateReport:path.join(own,name+".json"),receiptFile:path.join(own,name+"-vitest-receipt.json")});}
  for(const c of nodeCohorts)add("node-"+c.key,b,b,["node","--test","--test-concurrency=1","--test-reporter=tap",c.file],300,["frozen-install"],{node:c});
  add("product-build",b,b,["pnpm","build"],45*60,["frozen-install"]);
  add("web-build",b,b,["pnpm","--filter","@huhu/web","run","build"],25*60,["frozen-install"]);
  for(const w of witnesses)browser(w);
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
    name: stage.name, ticketLabels:bound.ticketLabels[stage.name]??[], before: stage.before, expectedAfter: stage.after,
    selection: stage.cohort?.file ?? stage.witness?.file ?? (stage.node?.file??null),
    status: "not run", at: new Date().toISOString(),
  };
  report.stages.push(record);
  persist();
  if (hardStopped || interrupted) {
    record.reason = "hard stop or interruption";
    persist();
    return;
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
    if(stage.node){record.testSourceSha256=digest(fs.readFileSync(path.join(product,stage.node.file)));if(record.testSourceSha256!==stage.node.hash)throw fail("Node manifest source differs");}
    if (stage.cohort) {
      if (report.vitest !== "3.2.7" ||
          JSON.parse(fs.readFileSync(path.join(product, "node_modules/vitest/package.json"), "utf8")).version !== "3.2.7")
        throw fail("actual pinned Vitest version unverified before test");
      if (fs.existsSync(stage.privateReport) || fs.existsSync(stage.receiptFile))
        throw fail("unexpected previous private test report or receipt");
      record.testSourceSha256 = digest(fs.readFileSync(path.join(product, stage.cohort.file)));
      if(record.testSourceSha256!==stage.cohort.hash)throw fail("bound original unit file changed");
      if(stage.cohort.key==="file-tree-feedback"){
        const sprite=path.join(product,bound.dynamicRegistrations.fileTreeSpriteSource.file);
        if(!fs.lstatSync(sprite).isFile()||fs.realpathSync.native(sprite)!==sprite||
          (record.fileTreeSpriteSha256=digest(fs.readFileSync(sprite)))!==bound.dynamicRegistrations.fileTreeSpriteSource.hash)
          throw fail("bound original host dynamic registration source changed");
      }
    }
    if(stage.witness){
      const file=path.join(product,"tests/e2e",stage.witness.file);
      const ordinary=fs.readFileSync(file,"utf8");
      if(fs.existsSync(stage.privateReport)||stage.phaseReceipt&&fs.existsSync(stage.phaseReceipt))throw fail("unexpected previous private browser result");
      record.testSourceSha256=digest(Buffer.from(ordinary));
      if(record.testSourceSha256!==stage.witness.hash)throw fail("bound original user-entry source changed");
      if(stage.witness.key==="dashboard-native-web"){
        const helper=path.join(product,bound.dashboardHelper.file);
        if(!fs.lstatSync(helper).isFile()||fs.realpathSync.native(helper)!==helper||
          (record.dashboardHelperSha256=digest(fs.readFileSync(helper)))!==bound.dashboardHelper.hash)
          throw fail("bound original B15 assertion helper changed");
      }
    }
    if (!stage.args.every(v=>safeToken(v)||(stage.cohort?.mode==="selected"&&v===selectedPattern(stage.cohort)))) throw fail("unexpected owned command token");
    preflight = admission(stage.name);
    previous = samplePlatformResources(preflight);
    sampleRecord(previous, "before");
    if (!initialFloor(previous)) throw fail("immediate resource floor not established");
    const fd = fs.openSync(log, "wx");
    try {
      child = spawn("python3", [path.join(qa, ".github/scripts/workbench-owned-command.py"), ...stage.args], {
        cwd: stage.before ? product : qa,
        env: { ...e, HUHU_QA_STOP_FILE: stopFile, HUHU_QA_SUPERVISOR_FILE: supervisorFile,
          HUHU_QA_SUPERVISOR_PARENT_PID: String(process.pid),
          ...(stage.witness && { PLAYWRIGHT_JSON_OUTPUT_FILE:stage.privateReport }),
          ...(stage.phaseReceipt && { HUHU_QA_B15_PHASE_RECEIPT:stage.phaseReceipt }),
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
    // Observation survives a normal closed report or a child that later
    // fails supervisor qualification. It can never make a failed run pass.
    if(stage.phaseReceipt){
      record.phaseObservation=summarizeB15Phases(stage.phaseReceipt,b);
      writePublic(stage.name+"-phases.json",record.phaseObservation);
    }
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
    if(stage.cohort || stage.witness || stage.node) {
      try {record.tests=stage.cohort?summarizeUnit(stage,exit.code,log,product,b):stage.node?summarizeNode(stage,exit.code,log):summarizeBrowser(stage,exit.code,product);}
      catch {record.tests={verdict:"incomplete",reason:"bound original structured test evidence absent or unreadable"};}
      record.status=record.tests.verdict; record.reason=record.tests.reason;
      writePublic(stage.name+"-cases.json",record.tests);
    } else {
      if (exit.code !== 0) {
        if(["product-build","web-build","chromium","lint","typecheck","format"].includes(stage.name)){
          record.status="failed";record.reason="original bounded "+stage.name+" exited nonzero";
          if(stage.name!=="chromium"){
            try{record.quality=qualityDiagnostics(stage.name,log,product,git(product,"ls-files","-z").split("\u0000").filter(Boolean));}
            catch {record.quality={diagnostics:[{kind:"private-diagnostics-unavailable"}],firstProductError:null};}
            writePublic(stage.name+"-diagnostics.json",record.quality);
          }
          return;
        }
        throw fail("owned setup or git command failed");
      }
      if(stage.name==="product-build"){const f=path.join(product,"apps/desktop/out/build-info.json"); const info=JSON.parse(fs.readFileSync(f,"utf8")); if(info.commit!==stage.after || info.version!==bound.version)throw fail("build-info does not identify the pinned product");record.productBuild=true;record.desktopBuildInfo={commit:info.commit,version:info.version};}
      if(stage.name==="web-build"){const output=path.join(product,"apps/web/out/renderer-graph");const f=path.join(output,"web.html");if(fs.realpathSync.native(f)!==f||!fs.lstatSync(f).isFile())throw fail("fresh Web HTML output absent");const rows=fs.readdirSync(output,{recursive:true}).filter(x=>/\.(?:js|css)$/.test(x));if(!rows.some(x=>x.endsWith(".js"))||!rows.some(x=>x.endsWith(".css")))throw fail("fresh Web JS/CSS graph absent");record.webBuild={source:b,html:{bytes:fs.statSync(f).size,sha256:digest(fs.readFileSync(f))},assets:rows.sort().map(x=>{const p=path.join(output,x);if(fs.realpathSync.native(p)!==p||!fs.lstatSync(p).isFile())throw fail("noncanonical Web output");const buf=fs.readFileSync(p);return {file:x,bytes:buf.length,sha256:digest(buf)};})};}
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
      if (stage.name==="frozen-install") {
        if (!e.HUHU_QA_PNPM_STORE_PATH || !fs.existsSync(path.join(product, "node_modules")))
          throw fail("actual frozen dependency installation unverified");
        report.lockfile = digest(fs.readFileSync(path.join(product, "pnpm-lock.yaml")));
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
    const complete = !hardStopped && !interrupted && report.stages.length === stages().length &&
      report.stages.every((stage) => stage.status==="passed");
    report.status = complete ? "joint exact selected ordinary scopes, full quality and both builds passed; not A24 or whole-ticket acceptance" : "incomplete";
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
