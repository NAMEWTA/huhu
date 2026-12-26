// Scoped disposable Linux B13 CI. No version, release, deployment, or whole-ticket acceptance.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { platformResources, reason as resourceReason, samplePlatformResources, qualityResourceDecision } from "./workbench-admission.mjs";
import { cohorts, witnesses, summarizeUnit, summarizeBrowser, verifyB13Identity } from "./workbench-b13-report.mjs";

const e = process.env;
const ref = "refs/heads/qa/workbench-delivery-b13-r10-native-metadata-qualification-20261225";
const b = "2ac7c17560fa0c099e5b0110bec15abd33350c8e";
const base = "29a3f401181e7b2727962b91ea2cabcde5919eb9";
const tree = "fed99568f49aace474cf2f01e5620e70c711cf47";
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
  }
];
const approved = [
  ".github/workflows/ci.yml",
  ".github/scripts/workbench-admission.mjs",
  ".github/scripts/workbench-owned-command.py",
  ".github/scripts/workbench-platform-probes.mjs",
  ".github/scripts/workbench-b13-report.mjs",
  ".github/scripts/run-native-metadata-qualification.py",
  ".github/scripts/b13-native-metadata-qualification-input.zip",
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
  purpose: "scoped B13 T2 Native metadata test-source qualification only; no native or final acceptance",
  productSource: b, productTree: tree, productBase: base,
  candidate: e.GITHUB_SHA,
  run: e.GITHUB_RUN_ID,
  attempt: e.GITHUB_RUN_ATTEMPT,
  thresholds: { startMemoryGiB: 10, startVolumeGiB: 40, stopMemoryGiB: 3, consecutiveLow: 2,
    stopVolumeGiB: 10, maximumUsedPercent: 85, maximumInodePercent: 90, sampleIntervalMs: 4000 },
  stages: [],
};
let own, publicDir, product, scratch, storeBase;
const qualityRunnerSHA = "34a2f742c5db7d7a14f37c59d7467329f2ecc7f30f3270bd582f273b1aeb297b";
const qualityInputSHA = "255f616c7424309ddb30eba981e9e15fddcaa35265ff1fa0e4a889e30c768aa7";
const qualityCssSHA = "60be82575ecdc9870344a264543e14e8c4bcfb70f8504640d498e45cc6eaaa13";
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
  if(git(qa,"show","-s","--format=%T",b)!==tree) throw fail("B13 source tree differs");
  const identity = {source:b,tree:git(qa,"show","-s","--format=%T",b),directParent:git(qa,"show","-s","--format=%P",b),
    lockSha256:digest(execFileSync("git",["show",b+":pnpm-lock.yaml"],{cwd:qa,timeout:15000}))};
  if(!verifyB13Identity(identity))throw fail("B13 fixed product, tree, parent or lock differs");
  if(git(qa,"show","-s","--format=%T", "3b773f5c1fc838d1fc82d766bdaabf19c734a1c8")!=="7b1fb1f25f88229b3bcb15bcf4248cd10c95ea3c"||
     git(qa,"show","-s","--format=%P", "3b773f5c1fc838d1fc82d766bdaabf19c734a1c8")!=="85905cac18b528dbca83be4cb17422c2b3115b71"||
     digest(execFileSync("git",["show",b+":tests/e2e/workflows/tasks-motion-combo.spec.ts"],{cwd:qa,timeout:15000}))!=="0e4737d4086507a738e4e9658b122e5d0ef292ae3f77c129e0a1b3bd8af6f5ab")
      throw fail("previous actual #552/T1 source lineage unverified");
  report.priorSourceQualification={qa:"3b773f5c1fc838d1fc82d766bdaabf19c734a1c8",product:"85905cac18b528dbca83be4cb17422c2b3115b71",qualifiedTestLeaf:"2ac7c17560fa0c099e5b0110bec15abd33350c8e",referenceArtifactSHA256:"8226c7e5da650de17f6bf8c420b62bf7a4adcc97fcbc64e4709a949d33e3ce74",referenceReceiptSHA256:"2b6b2da0de77b5e4f5e1bbbd966f3c7e65953cb08efe6cb38f4b7e6d9267873f",sourceSHA256:"0e4737d4086507a738e4e9658b122e5d0ef292ae3f77c129e0a1b3bd8af6f5ab",notRepeated:true};
  report.pinnedIdentity=identity;
  report.workflowOnlyPaths=approved;
  report.ancestry=[base,...chain.map(v=>v.child),e.GITHUB_SHA];
  report.prototypeFingerprint = "60eba7ee23bf905c95878a49f0a54a5000430a8b75bd9c0b4905ae5a4767ab30";
  report.runner = { release: os.release(), imageOS: e.ImageOS, imageVersion: e.ImageVersion,
    node: process.version, sqlite: process.versions.sqlite };
}
function initDirectory(mode) {
  const base = fs.realpathSync.native(e.RUNNER_TEMP);
  own = path.join(base, `huhu-b13-native-${e.GITHUB_RUN_ID}-${e.GITHUB_RUN_ATTEMPT}`);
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
    const testedPath=path.join(publicDir,"quality-resource-synthetic-controls.json");
    if(!fs.lstatSync(testedPath).isFile()||fs.realpathSync.native(testedPath)!==testedPath)throw fail("actual synthetic resource controls absent");
    const tested=JSON.parse(fs.readFileSync(testedPath,"utf8"));
    if(tested.candidate!==e.GITHUB_SHA||tested.run!==e.GITHUB_RUN_ID||tested.attempt!==e.GITHUB_RUN_ATTEMPT||
      tested.syntheticOnly!==true||tested.actuallyInvokedProductionProbePredicate!==true||tested.positive!==1||tested.negative!==12)
      throw fail("actual synthetic resource controls unverified");
    fs.mkdirSync(scratch, { mode: 0o700 });
    fs.mkdirSync(storeBase, { mode: 0o700 });
    for (const [file,hash] of [
      [".github/scripts/run-native-metadata-qualification.py",qualityRunnerSHA],
      [".github/scripts/b13-native-metadata-qualification-input.zip",qualityInputSHA],
    ]) {
      const src=path.join(qa,file),dst=path.join(scratch,path.basename(file));
      if(!fs.lstatSync(src).isFile()||fs.realpathSync.native(src)!==src||digest(fs.readFileSync(src))!==hash||fs.existsSync(dst))
        throw fail("exact source quality payload unverified");
      fs.copyFileSync(src,dst,fs.constants.COPYFILE_EXCL);
      if(digest(fs.readFileSync(dst))!==hash)throw fail("owned payload copy differs");
    }
    e.HUHU_B13_QUALITY_NODE=fs.realpathSync.native(process.execPath);
    if(process.version!=="v24.24.0")throw fail("source qualification pinned Node patch differs");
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
  return [
    {name:"create-product",before:null,after:b,args:["git","worktree","add","--detach",product,b],seconds:120},
    {name:"pnpm-version",before:b,after:b,args:["pnpm","--version"],seconds:60},
    {name:"pnpm-store",before:b,after:b,args:["pnpm","store","path","--store-dir="+storeBase],seconds:60},
    {name:"frozen-install",before:b,after:b,args:["pnpm","install","--frozen-lockfile","--store-dir="+storeBase],seconds:40*60},
    {name:"source-quality-only",before:b,after:b,needs:["frozen-install"],seconds:6*60,
      args:["python3",path.join(scratch,"run-native-metadata-qualification.py"),"--execute-owned-slot",product,e.HUHU_B13_QUALITY_NODE,qualityInputSHA]},
  ];
}
function collectQuality() {
  const names=fs.readdirSync(scratch).filter(x=>/^native-metadata-actual-[0-9]+$/.test(x));
  if(names.length!==1)throw fail("metadata source qualification run inventory differs");
  const root=path.join(scratch,names[0]);
  if(!fs.lstatSync(root).isDirectory()||fs.realpathSync.native(root)!==root)throw fail("metadata quality output owner differs");
  const read=(rel,limit)=>{
    const p=path.join(root,rel),s=fs.lstatSync(p);
    if(!p.startsWith(root+path.sep)||!s.isFile()||fs.realpathSync.native(p)!==p||s.size>limit)throw fail("metadata output outside owned exact source receipt");
    return fs.readFileSync(p);
  };
  const v=JSON.parse(read("metadata-qualified-summary.json",65536).toString("utf8"));
  const source=read("qualified/source-qualified.spec.ts",150000);
  const stages=JSON.parse(read("all-stage-receipts.json",250000).toString("utf8"));
  const expected=["node-version","fmt-version","lint-version","metadata-original-format"];
  if(stages.find(s=>s.stage==="metadata-original-format")?.exit===1)expected.push("metadata-format-write");
  expected.push("metadata-final-format","actual-locked-metadata-syntax-AST","metadata-actual-oxlint","actual-metadata-parser-six-controls");
  if(v.previousQualifiedSHA256!=="0e4737d4086507a738e4e9658b122e5d0ef292ae3f77c129e0a1b3bd8af6f5ab"||v.sourceSHA256!==digest(source)||v.oldGateLine!==480||
      !Array.isArray(v.registrations)||v.registrations.length!==2||v.registrations[0]!==365||v.registrations[1]!==1119||
      !v.oldOriginalSourceRecovered||!v.actualNormalizedAST||v.actualASTNegatives!==2||!v.actualLockedFormat||!v.actualLockedOxlint||
      v.actualParserCases!==6||v.actualParserPassed!==6||!v.allOwnedDrained||!v.noNativeRun||
      !Array.isArray(stages)||stages.length!==expected.length||v.stageCount!==expected.length||
      !stages.every((s,i)=>s.stage===expected[i]&&(s.exit===0||(s.stage==="metadata-original-format"&&s.exit===1))&&!s.reason&&s.ownedGroupDrained===true&&
          Array.isArray(s.samples)&&s.samples.length>=3&&s.samples.every(m=>m.physicalAvailableBytes>=6*2**30&&m.effectiveAvailableBytes>=6*2**30&&m.volumeFreeBytes>=6*2**30&&m.volumeUsedPercent<=85&&m.inodeUsedPercent<=90)&&
          Number.isFinite(s.maxRSSBytes)&&s.maxRSSBytes<=4*2**30))
    throw fail("complete metadata source-only qualification receipts unverified");
  const lines=source.toString("utf8").split(/\r?\n/), leading=lines.flatMap((line,i)=>line.trim()==="expect(observed.map((row) => row?.approvedCompactLeading ?? false)).toEqual([true, true, true]);"?[i+1]:[]);
  if(lines[479]?.trim()!=="expect([width, height]).toEqual([320, 276]);"||
     !lines[364]?.startsWith("test(\"B13 ")||!lines[1118]?.startsWith("test(\"B13 ")||leading.length!==1||
     lines.filter(x=>x.includes("B13-native-shortcut-layout-readback")).length!==1)
    throw fail("original gate and independent Native metadata/leading source unverified");
  fs.writeFileSync(path.join(publicDir,"source-qualified.spec.ts"),source,{flag:"wx",mode:0o600});
  const evidence={previousQualifiedSHA256:v.previousQualifiedSHA256,sourceSHA256:digest(source),oldGateLine:v.oldGateLine,registrations:v.registrations,
    leadingAssertionLine:leading[0],actualLockedFormat:true,actualNormalizedAST:true,actualASTNegatives:2,actualLockedOxlint:true,
    oldOriginalSourceRecovered:true,actualParserCases:6,actualParserPassed:6,noNativeRun:true,allOwnedDrained:true,
    previousQualificationReceiptSHA256:"2b6b2da0de77b5e4f5e1bbbd966f3c7e65953cb08efe6cb38f4b7e6d9267873f",previousActualArtifactSHA256:"8226c7e5da650de17f6bf8c420b62bf7a4adcc97fcbc64e4709a949d33e3ce74",exactPreviousT1NotRepeated:true,
    stages:stages.map(s=>({stage:s.stage,exit:s.exit,ownedGroupDrained:s.ownedGroupDrained,maxRSSBytes:s.maxRSSBytes,
      minEffectiveRAM:Math.min(...s.samples.map(x=>x.effectiveAvailableBytes)),minVolumeFree:Math.min(...s.samples.map(x=>x.volumeFreeBytes))})),
    sourceOnly:true,childStartedNoAdditionalCI:true,executionHost:"standard hosted Linux QA"};
  writePublic("metadata-qualified-summary.json",evidence);
  report.qualifiedSource=evidence;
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
    const qualityStrict=stage.name==="source-quality-only";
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
    clearTimeout(qualityTimer);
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
    if (stage.cohort || stage.witness) {
      try {record.tests=stage.cohort?summarizeUnit(stage,exit.code,log,product,b):summarizeBrowser(stage,exit.code,product,publicDir);}
      catch {record.tests={verdict:"incomplete",reason:"bound original structured test evidence absent or unreadable"};}
      record.status=record.tests.verdict; record.reason=record.tests.reason; writePublic(stage.name+"-cases.json",record.tests);
    } else {
      if (exit.code !== 0) {
        if(["product-build","chromium"].includes(stage.name)){ record.status="failed";record.reason="original bounded build or browser install failed";return; }
        throw fail("owned setup or git command failed");
      }
      if(stage.name==="product-build"){const f=path.join(product,"apps/desktop/out/build-info.json"); const info=JSON.parse(fs.readFileSync(f,"utf8")); if(info.commit!==b || info.version!=="0.0.23")throw fail("build-info does not identify the pinned product");record.productBuild=true;}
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
      if (stage.name === "source-quality-only") collectQuality();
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
    clearTimeout(qualityTimer);
    clearTimeout(killTimer);
    stopCurrent = undefined;
    persist();
    console.log(stage.name, record.status, record.reason ?? "");
  }
}
function verifyQualityResourceControls() {
  const floor=6*2**30;
  const good={availableGiB:6,qualityMemory:{effectiveBytes:String(floor),hostAvailableGiB:6,
    namespaceVerified:true,scope:"verified process membership through mounted hierarchy root",
    cgroups:[{version:2,depth:0,name:"memory.high",limitGiB:12,usedGiB:6,remainingGiB:6},
      {version:2,depth:0,name:"memory.max",limitGiB:14,usedGiB:6,remainingGiB:8},
      {version:2,depth:1,status:"visible-root-no-limit-files"}]},
    volumes:[{role:"owned-output",freeBytes:String(10*2**30),usedPercent:85,inode:90}],diskQualified:true};
  const cases=[["exact-six-effective",null,x=>x],
    ["one-byte-low-effective","memory-below-6GiB",x=>{x.qualityMemory.effectiveBytes=String(floor-1)}],
    ["finite-high-low","memory-below-6GiB",x=>{x.qualityMemory.cgroups[0].remainingGiB=6-1/2**30}],
    ["finite-max-low","memory-below-6GiB",x=>{x.qualityMemory.cgroups[1].remainingGiB=5.99}],
    ["physical-low","memory-below-6GiB",x=>{x.qualityMemory.hostAvailableGiB=5.99}],
    ["unknown-namespace","unverified-complete-memory-chain",x=>{x.qualityMemory.namespaceVerified=false}],
    ["unknown-chain","unverified-complete-memory-chain",x=>{x.qualityMemory.scope="unverified"}],
    ["empty-chain","unverified-complete-memory-chain",x=>{x.qualityMemory.cgroups=[]}],
    ["disk-one-byte-low","volume-below-6GiB",x=>{x.volumes[0].freeBytes=String(floor-1)}],
    ["disk85.01","volume-or-inode-hard-limit",x=>{x.volumes[0].usedPercent=85.01}],
    ["inode90.01","volume-or-inode-hard-limit",x=>{x.volumes[0].inode=90.01}],
    ["unknown-inode","unverified-volume",x=>{x.volumes[0].inode="unverified"}],
    ["original-10GiB-guard","volume-or-inode-hard-limit",x=>{x.diskQualified=false}]];
  for(const [name,expected,change] of cases){
    const fixture=structuredClone(good);change(fixture);
    if(qualityResourceDecision(fixture)!==expected)throw fail("synthetic resource decision disagreement: "+name);
  }
  return {syntheticOnly:true,positive:1,negative:cases.length-1,actuallyInvokedProductionProbePredicate:true};
}

try {
  validate();
  const mode = process.argv[2];
  if(mode==="--quality-resource-controls"){
    const base=fs.realpathSync.native(e.RUNNER_TEMP), owned=path.join(base,`huhu-b13-native-${e.GITHUB_RUN_ID}-${e.GITHUB_RUN_ATTEMPT}`);
    const dir=path.join(owned,"public"),priorFile=path.join(dir,"summary.json"),out=path.join(dir,"quality-resource-synthetic-controls.json");
    if(!fs.lstatSync(dir).isDirectory()||fs.realpathSync.native(dir)!==dir||fs.realpathSync.native(priorFile)!==priorFile||fs.existsSync(out))throw fail("owned prior resource control context differs");
    const prior=JSON.parse(fs.readFileSync(priorFile,"utf8"));
    if(prior.candidate!==e.GITHUB_SHA||prior.run!==e.GITHUB_RUN_ID||prior.attempt!==e.GITHUB_RUN_ATTEMPT||prior.status!=="initial admission passed; not verification")throw fail("prior exact resource control context unverified");
    const control={...verifyQualityResourceControls(),candidate:e.GITHUB_SHA,run:e.GITHUB_RUN_ID,attempt:e.GITHUB_RUN_ATTEMPT};
    fs.writeFileSync(out,JSON.stringify(control,null,2)+"\n",{flag:"wx",mode:0o600});
    console.log(JSON.stringify(control));
    process.exit(0);
  }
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
    const complete=!hardStopped&&!interrupted&&report.stages.length===stages().length&&report.stages.every(x=>x.status==="passed")&&
      report.qualifiedSource?.sourceOnly===true;
    report.status=complete?"B13 source-only quality qualification; actual native not run":"incomplete";
    report.nativeNotRun=true;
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
