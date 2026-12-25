// Scoped disposable Linux B13 CI. No version, release, deployment, or whole-ticket acceptance.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { platformResources, reason as resourceReason, samplePlatformResources, qualityResourceDecision } from "./workbench-admission.mjs";
import { cohorts, witnesses, summarizeUnit, summarizeBrowser, verifyB13Identity } from "./workbench-b13-report.mjs";

const e = process.env;
const ref = "refs/heads/qa/workbench-delivery-b13-ordinary-reporter-r1-20261226";
const b = "fe0c94ccde145060d04be987678c9ab2fb8d9753";
const base = "29a3f401181e7b2727962b91ea2cabcde5919eb9";
const tree = "6dcf4a629a2fec8b4f8d4d2983d5e09eb0260c4d";
const chain = [
  {
    "child": "8c5fc7241c48996fcb625a702e9e9237a45cf49a",
    "parent": "29a3f401181e7b2727962b91ea2cabcde5919eb9",
    "tree": "2714d10bd4c0e9a02600f9a7db428e1b996ec8ae",
    "paths": [
      "tests/e2e/workflows/tasks-motion-combo.spec.ts"
    ]
  },
  {
    "child": "a85004c4d6b55a5c5c756caf407468e13abc1a07",
    "parent": "8c5fc7241c48996fcb625a702e9e9237a45cf49a",
    "tree": "cba91e9829a6713f194fa90ab52286b5c05d79ea",
    "paths": [
      "packages/ui/src/styles/components/time-arc.css"
    ]
  },
  {
    "child": "85905cac18b528dbca83be4cb17422c2b3115b71",
    "parent": "a85004c4d6b55a5c5c756caf407468e13abc1a07",
    "tree": "fbb538f9ffeb47d4a3522433e147a0576503792d",
    "paths": [
      "tests/e2e/workflows/tasks-motion-combo.spec.ts"
    ]
  },
  {
    "child": "2ac7c17560fa0c099e5b0110bec15abd33350c8e",
    "parent": "85905cac18b528dbca83be4cb17422c2b3115b71",
    "tree": "fed99568f49aace474cf2f01e5620e70c711cf47",
    "paths": [
      "tests/e2e/workflows/tasks-motion-combo.spec.ts"
    ]
  },
  {
    "child": "a3a6700fa9853df2d3dddf3126a87966e8d8d1f8",
    "parent": "2ac7c17560fa0c099e5b0110bec15abd33350c8e",
    "tree": "64d715a55d357b884b044c4df7f014cad1e0203f",
    "paths": [
      "tests/e2e/workflows/tasks-motion-combo.spec.ts"
    ]
  },
  {
    "child": "fa52e534f171fc2f69880c5ffa583ae9133e9d16",
    "parent": "a3a6700fa9853df2d3dddf3126a87966e8d8d1f8",
    "tree": "9bca013e165bdc3c441847c19810ebc263df5b7d",
    "paths": [
      "packages/ui/src/styles/components/time-arc.css"
    ]
  }
];
const approved = [".github/scripts/cleanup-readback-fragment.mjs", ".github/scripts/native-shortcut-readback-fragment.mjs", ".github/scripts/owned-layout-journey.mjs", ".github/scripts/workbench-admission.mjs", ".github/scripts/workbench-b13-report.mjs", ".github/scripts/workbench-b13-reporter-lifecycle-controls.mjs", ".github/scripts/workbench-owned-command.py", ".github/scripts/workbench-platform-probes.mjs", ".github/workflows/ci.yml"].sort();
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
  purpose: "B13 #578 two ordinary suites only after reporter identity correction; no new browser, build or release",
  productSource: b, productTree: tree, productBase: base,
  candidate: e.GITHUB_SHA,
  run: e.GITHUB_RUN_ID,
  attempt: e.GITHUB_RUN_ATTEMPT,
  thresholds: { completeHierarchyMinGiB:6, completeVolumeMinGiB:6, completeSampleMs:1000, maxCompleteGapMs:1500, startMemoryGiB: 10, startVolumeGiB: 40, stopMemoryGiB: 3, consecutiveLow: 2,
    stopVolumeGiB: 10, maximumUsedPercent: 85, maximumInodePercent: 90, sampleIntervalMs: 4000 },
  historicalNative578:{run:"51832880933",qa:"38ce6e51ea424198ff705c4b99c170367d89ee5e",oldZipSHA256:"c7bdff6fc45ac5b1c84477fdb88ef69b076116d0b4dc6a8e007fd8e814527af9",newZipSHA256:"b11c4ceebf96af9934284fa18156c9899e0567ef76613689508651934e2a6b93",nativeRerun:false},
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
      fs.realpathSync.native(product) !== product || head(product) !== expected || !clean(product) ||
      git(product,"show","-s","--format=%T",expected)!==tree)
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
  parent(e.GITHUB_SHA,b);
  requirePaths(b,e.GITHUB_SHA,approved);
  for (const stage of chain) { parent(stage.child,stage.parent); requirePaths(stage.parent,stage.child,stage.paths);
    if (git(qa,"show","-s","--format=%T",stage.child)!==stage.tree) throw fail("B13 ordered leaf tree differs");
  }
  const additional=[["2f1409183b45b6411e9dec84bad411a2e711f687","0cecbd82b3a06626a6f1a8790cf280c1f16a2219",["a3a6700fa9853df2d3dddf3126a87966e8d8d1f8"],[["tests/e2e/workflows/tasks-motion-combo.spec.ts"]]],["b3f2a2e11d9fe6cb376f2be7af022cd24e72ba16","4862b3d4043f56d79645564c04c7c5bd29372184",["fa52e534f171fc2f69880c5ffa583ae9133e9d16"],[["tests/e2e/workflows/tasks-motion-combo.spec.ts"]]],["b673d9139b5bfc96a630ade92e1210b2ff85e39f","4862b3d4043f56d79645564c04c7c5bd29372184",["b3f2a2e11d9fe6cb376f2be7af022cd24e72ba16","2f1409183b45b6411e9dec84bad411a2e711f687"],[[],["packages/ui/src/styles/components/time-arc.css"]]],["e212521f96b4d3c8b8e545dd16c9161d5d6b115f","18bc5660c04d7cef2a4e72bf773869c3456c716c",["2f1409183b45b6411e9dec84bad411a2e711f687"],[["tests/e2e/workflows/tasks-motion-combo.spec.ts"]]],["fe0c94ccde145060d04be987678c9ab2fb8d9753","6dcf4a629a2fec8b4f8d4d2983d5e09eb0260c4d",["b673d9139b5bfc96a630ade92e1210b2ff85e39f","e212521f96b4d3c8b8e545dd16c9161d5d6b115f"],[["tests/e2e/workflows/tasks-motion-combo.spec.ts"],["packages/ui/src/styles/components/time-arc.css"]]]];
  for(const [child,t,parents,diffs] of additional){
    if(git(qa,"show","-s","--format=%T %P",child)!==[t,...parents].join(" ")) throw fail("B13 product tree or ordered original parents differ");
    parents.forEach((p,i)=>requirePaths(p,child,diffs[i]));
  }
  const testFile="tests/e2e/workflows/tasks-motion-combo.spec.ts", cssFile="packages/ui/src/styles/components/time-arc.css";
  for(const [c,v] of [["e212521f96b4d3c8b8e545dd16c9161d5d6b115f","0d84fc713dcf239143d177782af37ad268239895"],["fe0c94ccde145060d04be987678c9ab2fb8d9753","7e4416b1323dfd76b5ac6cad4574f41ed338924a"]]){
    if(git(qa,"rev-parse",c+":"+cssFile)!==v||git(qa,"rev-parse",c+":"+testFile)!=="0c82622bb935a29b4d581167d57223c3eab36b1d"||digest(execFileSync("git",["show",c+":"+testFile],{cwd:qa,timeout:15000}))!=="29bcafaee2b6f1cbca1c1da5542230b7448dcb198bb72ca1d136102e7ce7bd1d")throw fail("B13 actual test fixture or product CSS differs from qualified pair");
  }
  if(git(qa,"show","-s","--format=%T",b)!==tree) throw fail("B13 source tree differs");
  const identity = {source:b,tree:git(qa,"show","-s","--format=%T",b),directParent:git(qa,"show","-s","--format=%P",b),
    lockSha256:digest(execFileSync("git",["show",b+":pnpm-lock.yaml"],{cwd:qa,timeout:15000}))};
  if(!verifyB13Identity(identity))throw fail("B13 fixed product, tree, parent or lock differs");
  report.pinnedIdentity=identity;
  report.workflowOnlyPaths=approved;
  report.ancestry=[base,...chain.map(v=>v.child),...additional.map(v=>v[0]),e.GITHUB_SHA];
  report.prototypeFingerprint = "60eba7ee23bf905c95878a49f0a54a5000430a8b75bd9c0b4905ae5a4767ab30";
  report.runner = { release: os.release(), imageOS: e.ImageOS, imageVersion: e.ImageVersion,
    node: process.version, sqlite: process.versions.sqlite };
}
function initDirectory(mode) {
  const base = fs.realpathSync.native(e.RUNNER_TEMP);
  own = path.join(base, `b1-${e.GITHUB_RUN_ID}-${e.GITHUB_RUN_ATTEMPT}`);
  publicDir = path.join(own, "public");
  product = path.join(own, "product");
  scratch = path.join(own, "s");
  const socketPathBytes=Buffer.byteLength(path.join(scratch,"b000000","r"),"utf8")+45;
  if(socketPathBytes>103) throw fail("owned native socket bound exceeds 103 bytes");
  report.socketAdmission={socketPathBytes,max:103};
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
  const items=[
    {name:"create-product",before:null,after:b,args:["git","worktree","add","--detach",product,b],seconds:120},
    {name:"pnpm-version",before:b,after:b,args:["pnpm","--version"],seconds:60},
    {name:"pnpm-store",before:b,after:b,args:["pnpm","store","path","--store-dir="+storeBase],seconds:60},
    {name:"frozen-install",before:b,after:b,args:["pnpm","install","--frozen-lockfile","--store-dir="+storeBase],seconds:40*60},
    {name:"vitest-version",before:b,after:b,args:["pnpm","exec","vitest","--version"],seconds:60},
    {name:"reporter-controls",before:b,after:b,args:["node",path.join(qa,".github/scripts/workbench-b13-reporter-lifecycle-controls.mjs")],seconds:120,needs:["frozen-install","vitest-version"]},
  ];
  for(const cohort of cohorts){
    const name="unit-"+cohort.key;
    items.push({name,before:b,after:b,seconds:8*60,cohort,needs:["frozen-install","vitest-version","reporter-controls"],
      args:["pnpm","exec","vitest","run",cohort.file,"--maxWorkers=1","--minWorkers=1","--reporter=default","--reporter=json",
        "--reporter="+path.join(qa,".github/scripts/workbench-b13-report.mjs"),"--outputFile.json="+path.join(own,name+".json")],
      privateReport:path.join(own,name+".json"),receiptFile:path.join(own,name+"-vitest-receipt.json")});
  }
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
function ordinaryDiagnostic(stage,log,exit) {
  const c=stage.cohort;
  function ownedFile(file,limit,decode=false){
    try{
      const s=fs.lstatSync(file);
      if(!s.isFile()||s.isSymbolicLink()||fs.realpathSync.native(file)!==file||s.size>limit)
        return {public:{present:true,canonicalBounded:false},value:null};
      const bytes=fs.readFileSync(file);
      let value=null;
      if(decode)try{value=JSON.parse(bytes.toString("utf8"));}catch{/* presence, not a parsed receipt */}
      return {public:{present:true,canonicalBounded:true,bytes:bytes.length,SHA256:digest(bytes),...(decode&&{parsed:value!==null})},value};
    }catch(error){
      return {public:{present:error?.code==="ENOENT"?false:null,canonicalBounded:false},value:null};
    }
  }
  const json=ownedFile(stage.privateReport,24*1024*1024);
  const receipt=ownedFile(stage.receiptFile,64*1024,true);
  const finished=ownedFile(path.join(own,stage.name+"-hook-finished.json"),4096,true);
  const ended=ownedFile(path.join(own,stage.name+"-hook-ended.json"),4096,true);
  const keys=(v,n)=>v!==null&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===n.length&&n.every(k=>Object.hasOwn(v,k));
  const count=n=>Number.isSafeInteger(n)&&n>=0&&n<=1000000;
  function verifiedHook(v,hook){
    if(!keys(v,["protocol","sha","stage","file","hook","observation"])||v.protocol!==1||v.sha!==b||v.stage!==stage.name||v.file!==c.file||v.hook!==hook)return null;
    const a=v.observation;
    if(hook==="finished"&&keys(a,["fileCount","errors","fileVerified"])&&count(a.fileCount)&&count(a.errors)&&typeof a.fileVerified==="boolean")return a;
    if(hook==="ended"&&keys(a,["moduleCount","errors","state"])&&count(a.moduleCount)&&count(a.errors)&&["passed","failed","interrupted"].includes(a.state))return a;
    return null;
  }
  const a=verifiedHook(finished.value,"finished"),z=verifiedHook(ended.value,"ended");
  const matchingHooks=!!a&&!!z&&receipt.value?.sha===b&&receipt.value?.stage===stage.name&&receipt.value?.file===c.file&&
    JSON.stringify(a)===JSON.stringify(receipt.value?.finished)&&JSON.stringify(z)===JSON.stringify(receipt.value?.ended);
  let logInfo={available:false,combinedStdoutStderr:true};
  try{
    const stat=fs.lstatSync(log);
    if(stat.isFile()&&fs.realpathSync.native(log)===log&&stat.size<=12*1024*1024){
      const raw=fs.readFileSync(log);const lines=raw.toString("utf8").replace(/\x1b\[[0-9;]*[A-Za-z]/g,"").split(/\r?\n/u);
      const categories={
        reporterScope:0,duplicateHook:0,unhandledError:0,missingDependency:0,timeout:0,heap:0,assertion:0
      };
      for(const line of lines){
        if(/unverified B13 reporter version, scope or unhandled-error state/.test(line))categories.reporterScope++;
        if(/missing or duplicate B13 (?:onFinished|onTestRunEnd)|duplicate B13 reporter initialization/.test(line))categories.duplicateHook++;
        if(/Unhandled Errors|Unhandled Rejection|Uncaught Exception|Unhandled Reporter Error|Vitest caught \d+ unhandled error/i.test(line))categories.unhandledError++;
        if(/Cannot find module|ERR_MODULE_NOT_FOUND|Failed to load url/i.test(line))categories.missingDependency++;
        if(/TimeoutError|timed out|test timeout/i.test(line))categories.timeout++;
        if(/FATAL ERROR:.*(?:heap out of memory|Reached heap limit|Ineffective mark-compacts)/i.test(line))categories.heap++;
        if(/AssertionError|expect\(/i.test(line))categories.assertion++;
      }
      logInfo={available:true,combinedStdoutStderr:true,bytes:raw.length,SHA256:digest(raw),categories};
    }
  }catch{/* no text or paths exported */}
  return {source:b,sourceFile:c.file,sourceSHA256:c.sha,reporterSHA256:digest(fs.readFileSync(path.join(qa,".github/scripts/workbench-b13-report.mjs"))),
    actualExit:exit,privateJson:json.public,privateReceipt:receipt.public,finishedMarker:finished.public,endedMarker:ended.public,
    hooks:{finished:a,ended:z},matchingHooks,log:logInfo,note:"absence is unknown observation, not zero errors or product pass"};
}

async function runStage(stage) {
  const record = {
    name: stage.name, before: stage.before, expectedAfter: stage.after,
    selection: stage.cohort?.file ?? stage.witness?.file ?? null,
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
  let child, timer, qualityTimer, killTimer, previous, preflight, exit, childError;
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
    if(stage.cohort){
      const source=path.join(product,stage.cohort.file);
      if(fs.realpathSync.native(source)!==source||!fs.lstatSync(source).isFile()||digest(fs.readFileSync(source))!==stage.cohort.sha)throw fail("exact ordinary source bytes differ");
      record.sourceSHA256=stage.cohort.sha;
      record.reporterSHA256=digest(fs.readFileSync(path.join(qa,".github/scripts/workbench-b13-report.mjs")));
    }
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
      if (record.testSourceSha256 !== stage.cohort.sha) throw fail("original unit source hash differs");
    }
    if(stage.witness){
      const file=path.join(product,"tests/e2e",stage.witness.file);
      const ordinary=fs.readFileSync(file,"utf8");
      if(!ordinary.split(/\r?\n/)[stage.witness.line-1]?.startsWith("test("+JSON.stringify(stage.witness.title)+",") || fs.existsSync(stage.privateReport))
        throw fail("source lines or original browser report unverified");
      record.testSourceSha256=digest(Buffer.from(ordinary));
      if (record.testSourceSha256 !== stage.witness.sha) throw fail("original journey source hash differs");
    }
    if (!stage.args.every(safeToken)) throw fail("unexpected owned command token");
    preflight = admission(stage.name);
    previous = samplePlatformResources(preflight);
    sampleRecord(previous, "before");
    if (!initialFloor(previous)) throw fail("immediate resource floor not established");
    const qualityStrict=true;
    const qualitySample=(kind)=>{
      const observed=samplePlatformResources(preflight,true);
      const failure=qualityResourceDecision(observed);
      // Actual hierarchy detail has numeric depths and known limit labels,
      // not private cgroup paths. Existing volume roles are from R9.
      sampleRecord({ ...observed, qualityDecision:failure },kind);
      if(failure)return failure;
      if(!sameOom(previous.oomCounters,observed.oomCounters))return "quality native OOM counter changed";
      return null;
    };
    if(qualityStrict){
      const why=qualitySample("quality-before");
      if(why)throw fail(why);
    }
    const fd = fs.openSync(log, "wx");
    try {
      child = spawn("python3", [path.join(qa, ".github/scripts/workbench-owned-command.py"), ...stage.args], {
        cwd: stage.before ? product : qa,
        env: { ...e, HUHU_QA_STOP_FILE: stopFile, HUHU_QA_SUPERVISOR_FILE: supervisorFile,
          HUHU_QA_STAGE: stage.name, HUHU_QA_STAGE_BEFORE: stage.before ?? "", HUHU_QA_STAGE_AFTER: stage.after,
          HUHU_QA_SUPERVISOR_PARENT_PID: String(process.pid),
          ...(stage.witness && { PLAYWRIGHT_JSON_OUTPUT_FILE:stage.privateReport }),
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
    let qualityLast=performance.now();
    const qualityTick=()=>{
      if(exited||reason)return;
      const now=performance.now();
      try{
        if(now-qualityLast>1500)return kill("quality complete memory sampling gap");
        qualityLast=now;
        const why=qualitySample("quality-running");
        if(why)return kill(why);
        if(performance.now()-now>=1000)return kill("quality complete memory sampling missed one second");
        qualityTimer=setTimeout(qualityTick,Math.max(0,1000-(performance.now()-now)));
      }catch{return kill("quality complete memory chain or volume unverified");}
    };
    if(qualityStrict)qualityTimer=setTimeout(qualityTick,1000);
    await done;
    clearTimeout(qualityTimer);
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
    if(qualityStrict){ const why=qualitySample("quality-after"); if(why)throw fail(why); }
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
    record.observedTree = tree;
    if (stage.cohort) {
      record.unitDiagnostic=ordinaryDiagnostic(stage,log,exit);
      if(!record.unitDiagnostic.log.available){
        record.tests={verdict:"incomplete",reason:"owned combined test log unavailable or exceeds bounded observation"};
      }else{
        try {record.tests=summarizeUnit(stage,exit.code,log,product,b);}
        catch {record.tests={verdict:"incomplete",reason:"bound original structured test evidence absent or unreadable"};}
      }
      if(!record.unitDiagnostic.matchingHooks&&record.tests.verdict==="passed"){
        record.tests.verdict="incomplete";record.tests.reason="matching independent end-hook markers missing or inconsistent";
      }
      record.status=record.tests.verdict;record.reason=record.tests.reason;
      writePublic(stage.name+"-cases.json",record.tests);
      writePublic(stage.name+"-bounded-diagnostic.json",record.unitDiagnostic);
    } else {
      if (exit.code !== 0) {
        if(["product-build","chromium"].includes(stage.name)){ record.status="failed";record.reason="original bounded build or browser install failed";return; }
        throw fail("owned setup or git command failed");
      }
      if(stage.name==="product-build"){const f=path.join(product,"apps/desktop/out/build-info.json"); const info=JSON.parse(fs.readFileSync(f,"utf8")); if(info.commit!==b || info.version!=="0.0.23")throw fail("build-info does not identify the pinned product");record.productBuild=true;}
      if(stage.name==="reporter-controls"){
        const x=JSON.parse(fs.readFileSync(log,"utf8"));
        const reporterSHA256=digest(fs.readFileSync(path.join(qa,".github/scripts/workbench-b13-report.mjs")));
        if(x.count!==12||x.oldRejected!==2||x.wrongRejected!==2||x.validPassed!==2||x.validFailed!==2||x.oneHookOnly!==2||x.duplicatesRejected!==2||
          x.oldSHA256!=="a5478cf5f185ea08eac5b3437776c85cef12f1d06a8dee1acadd4a129802f6c3"||x.newSHA256!==reporterSHA256||x.source!==b||x.qualification!==false)throw fail("exact actual ordinary reporter lifecycle control failed");
        record.reporterLifecycleControls=x;writePublic("reporter-lifecycle-controls.json",x);
      }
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
    clearTimeout(qualityTimer);
    clearTimeout(timer);
    clearTimeout(killTimer);
    stopCurrent = undefined;
    if(stage.cohort&&!record.unitDiagnostic&&exited&&fs.existsSync(log)){
      try {record.unitDiagnostic={...ordinaryDiagnostic(stage,log,exit??null),provisional:true};writePublic(stage.name+"-bounded-diagnostic.json",record.unitDiagnostic);}
      catch{/* absent marker remains unknown; no artifact or test qualified */}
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
    if (process.versions.node.split(".")[0] !== "24") throw fail("pinned Node major unverified");
    for (const stage of stages()) await runStage(stage);
    if (!hardStopped && !interrupted) checkProduct(b);
    const originalComplete = !hardStopped && !interrupted && report.stages.length === stages().length &&
      report.stages.every((stage) => stage.status === "passed");
    report.originalOrdinary28Complete=originalComplete;
    report.nativeRerun=false;
    const complete=originalComplete;
    report.status=complete?"B13 original ordinary 24+4 and exact reporter controls qualified; no new native or final acceptance":"incomplete";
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
