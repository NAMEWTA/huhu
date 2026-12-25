// Scoped disposable Linux B13 CI. No version, release, deployment, or whole-ticket acceptance.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { platformResources, reason as resourceReason, samplePlatformResources, qualityResourceDecision } from "./workbench-admission.mjs";
import { cohorts, witnesses, summarizeUnit, summarizeBrowser, verifyB13Identity } from "./workbench-b13-report.mjs";

const e = process.env;
const ref = "refs/heads/qa/workbench-delivery-b13-r11-owned-native-source-assertion-inventory-r2-20261226";
const b = "2f1409183b45b6411e9dec84bad411a2e711f687";
const base = "29a3f401181e7b2727962b91ea2cabcde5919eb9";
const tree = "0cecbd82b3a06626a6f1a8790cf280c1f16a2219";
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
    "child": "2f1409183b45b6411e9dec84bad411a2e711f687",
    "parent": "a3a6700fa9853df2d3dddf3126a87966e8d8d1f8",
    "tree": "0cecbd82b3a06626a6f1a8790cf280c1f16a2219",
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
  purpose: "scoped B13 R11 owned Native fixture test-source qualification only; no native or final acceptance",
  productSource: b, productTree: tree, productBase: base,
  candidate: e.GITHUB_SHA,
  run: e.GITHUB_RUN_ID,
  attempt: e.GITHUB_RUN_ATTEMPT,
  thresholds: { startMemoryGiB: 10, startVolumeGiB: 40, stopMemoryGiB: 3, consecutiveLow: 2,
    stopVolumeGiB: 10, maximumUsedPercent: 85, maximumInodePercent: 90, sampleIntervalMs: 4000 },
  stages: [],
};
let own, publicDir, product, scratch, storeBase;
const qualityRunnerSHA = "2ead5d36ffdeb6a4b571360792c27f6538d66ed2b8f2f2c0e359131f98d5026f";
const qualityInputSHA = "c5502326e824b14973d3cac502e6e4e50ace5f628c87543b1573c72fc4c7c726";
const priorSpecSHA="39e1e7425fa12ce6776d7aa3920a4035463150d7e47a485589f8f046c86215db", rawSpecSHA="4d7e3d71a0d91ff48904f98cb716d9147ca0a5d4d81bf4a45352ce6730a2473b";
const metadataTitleHashes=["2e0cdeab7e312acd6e46efe0d919b0852fffe1a8298f13c7eca607b0f05868b2", "bbcee889c9f93939776695072a51fb1063d906ccff35fbc6abb3bc620097cddb", "a7d97dc44bc69330b4294e37f72554cba8bd9425d1071884847b49fc2921accf", "e381d080029674f2144cd3c0e20e07d8e0f8ccea27ba43624ed4b6d5d6896f54", "10d9991a036916f680ad182c7149d73e6fbea8c23a98bee2dacb97f1b18d0752", "2271fed2bef3dc2d52a0324302f9a0f3eeb27f6b44dd29f51af9c93ba42e3448"];
const cleanupTitleHashes=["c93ac5ac5d61a82cfa95556dcaabb23f79318628ffac0b9f0c47a3bfd165ae4f", "79f7deec3b96ed3e2000e16fee1bbf6c3c3a9e4c438bfa382c0e490ed581aa3b", "177c532e22547aa89023389d1e16abdee53011104ebdfe9bc38afe99a9e262d3", "14a0f949cbecc3f3a412e4da4f56156510eab834514c301f0001b22677c5a334", "1203ef88723258ac21936301b3234fc28630a5cb99d62bcc181603b2181e0e24", "c375ee7742cc7ae8fa85818bf335ed60386f1931d1aef38608e6411c40bd68e5", "7342518ab6edefc1d866e8a1136b6707f691db3ca9f6e478cecc7e8e5b7b7191", "9bdb83b640cd73951cdef4e86bdc0f5ae67307aadfdc5f910369dc9b31c244c6"];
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
  const t1="2ac7c17560fa0c099e5b0110bec15abd33350c8e",t2="a3a6700fa9853df2d3dddf3126a87966e8d8d1f8",t3="fa52e534f171fc2f69880c5ffa583ae9133e9d16",paired="b3f2a2e11d9fe6cb376f2be7af022cd24e72ba16",priorQA="d0b99782e4e16e6d8892b82f2e60b0cd896cd521",preserved="b673d9139b5bfc96a630ade92e1210b2ff85e39f";
  const spec="tests/e2e/workflows/tasks-motion-combo.spec.ts",css="packages/ui/src/styles/components/time-arc.css",lock="pnpm-lock.yaml";
  parent(priorQA,t1);
  if(git(qa,"show","-s","--format=%T",priorQA)!=="ac7f2a1e9967ef94e476bd00b6e36557793c976f"||git(qa,"show","-s","--format=%T",t2)!=="64d715a55d357b884b044c4df7f014cad1e0203f")throw fail("previous actual #555 source lineage unverified");
  parent(t3,t2);parent(paired,t3);requirePaths(t2,t3,[css]);requirePaths(t3,paired,[spec]);requirePaths(b,paired,[css]);
  if(git(qa,"show","-s","--format=%T",t3)!=="9bca013e165bdc3c441847c19810ebc263df5b7d"||git(qa,"show","-s","--format=%T",paired)!=="4862b3d4043f56d79645564c04c7c5bd29372184"||
     git(qa,"show","-s","--format=%P",preserved)!==paired+" "+b||git(qa,"show","-s","--format=%T",preserved)!=="4862b3d4043f56d79645564c04c7c5bd29372184")throw fail("exact two raw product leaves and preserved pair differ");
  const sourceDigest=(commit,file)=>digest(execFileSync("git",["show",commit+":"+file],{cwd:qa,timeout:15000}));
  if([t2,t3].some(c=>sourceDigest(c,spec)!==priorSpecSHA)||[b,paired].some(c=>sourceDigest(c,spec)!==rawSpecSHA)||
     [t1,t2,t3,b,paired].some(c=>sourceDigest(c,lock)!=="1af6ff021f9a7cc0d806a3e9c3fdfb2238ca1e66760c41997333a7221abe83a2")||
     git(qa,"rev-parse",b+":"+spec)!=="5ac685ea20564eb825637cc9d89237e3942bf9e2"||git(qa,"rev-parse",paired+":"+spec)!=="5ac685ea20564eb825637cc9d89237e3942bf9e2"||
     [t2,b].some(c=>sourceDigest(c,css)!=="08fc4d497871070dd3348110fa6b29d50c16b32cabbdd4cbaba464188e3cc5ff")||[t3,paired].some(c=>sourceDigest(c,css)!=="60be82575ecdc9870344a264543e14e8c4bcfb70f8504640d498e45cc6eaaa13"))throw fail("old/new exact test, lock or sole CSS delta unverified");
  report.priorSourceQualification={qa:priorQA,product:t1,qualifiedTestLeaf:t2,referenceArtifactSHA256:"2d90dddd08ad5af3b14c81413af5a3b364051b2b8174cb83fa1ced1faa4aeead",sourceSHA256:priorSpecSHA,notRepeated:true};
  report.pairedRawSource={old:b,oldParent:t2,new:paired,newParent:t3,preservedMerge:preserved,rawTestSHA256:rawSpecSHA,onlyExistingProductDelta:css};
  const prior566="2375fc32b7c0caf6579ddd659fa40c1d76fd106c";parent(prior566,b);if(git(qa,"show","-s","--format=%T",prior566)!=="e87102a7cb6fc2f4c7ae49e7377fb535815125b5")throw fail("actual prior #566 QA identity differs");
  report.priorFailedSourceQualification={qa:prior566,source:b,stage:"source-quality-only",exit:1,drained:true,exactInnerFailureUnknown:true,officialArtifactSHA256:"12da5fc046db5d824cee1e109c05f30bf6db4e3b6fccd061eedcfdad5d6a7e0b",notAdmittedAsQualification:true};
  const prior569="83cdf1005c33650e3d724ec0a9f92483b7168549";parent(prior569,b);if(git(qa,"show","-s","--format=%T",prior569)!=="6c3ee49d8074018fecdbc71aad0af320b5e176ea")throw fail("actual prior #569 QA identity differs");
  report.priorAssertionInventoryFailure={qa:prior569,source:b,actualStage:"actual-locked-metadata-syntax-AST",exit:1,drained:true,sourceLine:86,sourceColumn:9,officialArtifactSHA256:"444a76738c113d7f7884d8a9d5659d915fb78d6576484dd4446db4f14b5e2f52",notAdmittedAsQualification:true};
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
// A bounded diagnostic only, never the success collector. Public output has
// only fixed phase/stage names, enum categories, integral source lines/exits.
const qualityPhases=["startup", "args-canonical", "zip-bound", "zip-extracted", "self-bound", "guard-bound", "resolve-tools", "bind-original-source", "check-versions", "prepare-source-copies", "check-format", "check-formatted-source", "check-actual-AST", "lint-source", "check-metadata-controls", "check-cleanup-controls", "check-final-resources", "write-qualified-summary", "qualified-summary-written"];
const qualitySteps=["node-version", "fmt-version", "lint-version", "metadata-original-format", "metadata-format-write", "metadata-final-format", "actual-locked-metadata-syntax-AST", "metadata-actual-oxlint", "actual-metadata-parser-six-controls", "actual-owned-cleanup-parser-eight-controls"];
const qualityReasons=[null,"receipt-unavailable","admission","runtime-resource","rss","deadline","owned-group","final-resource","unexpected-exit","rss-unavailable","other"];
const qualityErrors=[null,"ERR_MODULE_NOT_FOUND","MODULE_NOT_FOUND","ERR_REQUIRE_ESM","ERR_UNSUPPORTED_DIR_IMPORT","AssertionError","SyntaxError","TypeError","ReferenceError","ENOENT","ENOMEM","ENOSPC","EACCES","EPERM"];
const qualityExceptions=["AssertionError","OSError","FileNotFoundError","PermissionError","RuntimeError","ValueError","KeyError","TypeError","JSONDecodeError","BadZipFile","UnicodeDecodeError","SystemExit","AttributeError","IndexError","NameError","other"];
function normalizeQualityProgress(text) {
  if(typeof text!=="string"||text.length>16384||!text.endsWith("\n"))throw Error("invalid diagnostic size or termination");
  const rows=text.slice(0,-1).split("\n").map(x=>JSON.parse(x));
  const keys=(x, names)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).sort().join(",")===[...names].sort().join(",");
  const line=x=>x===null||Number.isSafeInteger(x)&&x>0&&x<=100000;
  if(rows.length<1||rows.length>42||rows[0].kind!=="phase"||rows[0].name!=="startup")throw Error("invalid diagnostic inventory");
  let phase=-1,stage=-1,open=null,done=false;
  for(const r of rows){
    if(done||!r||Array.isArray(r))throw Error("diagnostic after exception");
    if(r.kind==="phase"){
      const i=qualityPhases.indexOf(r.name);
      if(!keys(r,["kind","name"])||i!==phase+1||open!==null)throw Error("invalid diagnostic phase");
      phase=i;
    } else if(r.kind==="start"){
      const i=qualitySteps.indexOf(r.name);
      if(!keys(r,["kind","name"])||open!==null||i<0||!(i===stage+1||stage===3&&i===5))throw Error("invalid diagnostic start");
      stage=i;open=r.name;
    } else if(r.kind==="result"){
      if(!keys(r,["kind","name","exit","drained","reason","childError","childLine","childColumn"])||open===null||r.name!==open||
        !(r.exit===null||Number.isSafeInteger(r.exit)&&r.exit>=-255&&r.exit<=255)||
        !(r.drained===null||typeof r.drained==="boolean")||!qualityReasons.includes(r.reason)||!qualityErrors.includes(r.childError)||!line(r.childLine)||!line(r.childColumn)||(r.childLine===null)!==(r.childColumn===null))throw Error("invalid diagnostic result");
      open=null;
    } else if(r.kind==="exception"){
      if(!keys(r,["kind","category","line"])||!qualityExceptions.includes(r.category)||!line(r.line))throw Error("invalid diagnostic exception");
      done=true;
    } else throw Error("invalid diagnostic event");
  }
  return {available:true,diagnosticOnly:true,events:rows};
}
// Preserve an actually produced and format-checked test source even if its
// later structural qualification is red. These bytes are not accepted source.
function collectFormatCandidate(record,progress){
 if(!progress.available)return;
 const completed=progress.events.filter(r=>r.kind==="result"&&r.name==="metadata-final-format"&&r.exit===0&&r.drained===true&&r.reason===null);
 if(completed.length!==1)return;
 try{
  const names=fs.readdirSync(scratch).filter(x=>/^native-metadata-actual-[0-9]+$/.test(x));
  if(names.length!==1)throw Error("format diagnostic root inventory");
  const root=path.join(scratch,names[0]),qualified=path.join(root,"qualified"),file=path.join(qualified,"source-qualified.spec.ts");
  if(!fs.lstatSync(root).isDirectory()||!fs.lstatSync(qualified).isDirectory()||fs.realpathSync.native(root)!==root||fs.realpathSync.native(qualified)!==qualified)throw Error("format diagnostic root owner");
  const stat=fs.lstatSync(file);if(!stat.isFile()||fs.realpathSync.native(file)!==file||stat.size===0||stat.size>150000)throw Error("format diagnostic file owner");
  const bytes=fs.readFileSync(file);
  fs.writeFileSync(path.join(publicDir,"source-format-candidate.spec.ts"),bytes,{flag:"wx",mode:0o600});
  writePublic("source-format-candidate.json",{source:b,pairedSource:"b3f2a2e11d9fe6cb376f2be7af022cd24e72ba16",candidate:e.GITHUB_SHA,run:e.GITHUB_RUN_ID,attempt:e.GITHUB_RUN_ATTEMPT,
   rawSourceSHA256:rawSpecSHA,actualFormattedSHA256:digest(bytes),bytes:bytes.length,actualFinalFormatExit:0,actualFinalFormatDrained:true,
   sourceOnly:true,diagnosticOnly:true,structuralQualificationNotInferred:true,nativeNotRun:true,rootExit:record.exit?.code??null});
  record.sourceFormatCandidate=true;
 }catch{record.sourceFormatCandidate=false;}
}

function collectQualityProgress(record) {
  let output={available:false,diagnosticOnly:true,reason:"missing"};
  const f=path.join(scratch,"source-only-progress.jsonl");
  try {
    if(fs.existsSync(f)){
      const s=fs.lstatSync(f);
      if(!s.isFile()||s.size>16384||fs.realpathSync.native(f)!==f)throw Error("invalid diagnostic owner");
      output=normalizeQualityProgress(fs.readFileSync(f,"utf8"));
    }
  } catch {output={available:false,diagnosticOnly:true,reason:"invalid"};}
  output={...output,source:b,pairedSource:"b3f2a2e11d9fe6cb376f2be7af022cd24e72ba16",candidate:e.GITHUB_SHA,run:e.GITHUB_RUN_ID,attempt:e.GITHUB_RUN_ATTEMPT,rootExit:record.exit?.code??null,supervisorDrained:record.supervisor?.drained===true};
  writePublic("source-quality-progress.json",output);
  record.sourceQualityProgress=output.available;
  collectFormatCandidate(record,output);
}
function verifyQualityProgressControls(){
  const phase={kind:"phase",name:"startup"},start={kind:"start",name:"node-version"},result={kind:"result",name:"node-version",exit:1,drained:true,reason:"unexpected-exit",childError:"AssertionError",childLine:12,childColumn:9},exc={kind:"exception",category:"RuntimeError",line:89};
  const asText=x=>x.map(v=>JSON.stringify(v)).join("\n")+"\n";
  const good=[[phase],[phase,start],[phase,start,result,exc]];
  for(const rows of good)if(normalizeQualityProgress(asText(rows)).events.length!==rows.length)throw fail("quality diagnostic positive control failed");
  const bad=[[phase,phase],[phase,{...start,name:"foreign"}],[phase,result],[phase,start,{...result,path:"not allowed"}],[phase,start,{...result,childError:"unlisted"}],[phase,start,{...result,childLine:-2}],[phase,exc,start],[phase,start,{...result,exit:500}],[phase,{kind:"phase",name:"zip-bound"}],[phase,start,{...result,childLine:null}],[phase,start,{...result,childColumn:0}]];
  for(const rows of bad){let rejected=false;try{normalizeQualityProgress(asText(rows));}catch{rejected=true;}if(!rejected)throw fail("quality diagnostic negative control failed");}
  return {syntheticOnly:true,positive:good.length,negative:bad.length,actualPublisherPredicate:true};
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
  const actualStructure=JSON.parse(read("qualified/structure-receipt.json",65536));
  const stages=JSON.parse(read("all-stage-receipts.json",250000).toString("utf8"));
  const expected=["node-version","fmt-version","lint-version","metadata-original-format"];
  if(stages.find(s=>s.stage==="metadata-original-format")?.exit===1)expected.push("metadata-format-write");
  expected.push("metadata-final-format","actual-locked-metadata-syntax-AST","metadata-actual-oxlint","actual-metadata-parser-six-controls","actual-owned-cleanup-parser-eight-controls");
  const exact=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  const o=actualStructure.observation;
  if(v.previousQualifiedSHA256!==priorSpecSHA||v.rawSHA256!==rawSpecSHA||v.sourceSHA256!==digest(source)||v.oldGateLine!==480||
      !Array.isArray(v.registrations)||v.registrations.length!==2||v.registrations[0]!==365||v.registrations[1]!==o?.registrationLine||
      !exact(v.registrations,actualStructure.registrations)||!exact(v.structure,actualStructure)||actualStructure.typescript!=="5.9.3"||
      actualStructure.originalSHA256!==priorSpecSHA||actualStructure.rawSHA256!==rawSpecSHA||actualStructure.formattedSHA256!==digest(source)||
      actualStructure.originalLayoutLexicalExpect!==6||actualStructure.originalLayoutDirectExpectations!==5||actualStructure.originalLayoutPollExpectations!==1||actualStructure.leadingAssertionNegativeControls!==3||!exact(actualStructure.leadingAssertionInventory,{original:{direct:5,poll:1,total:6},candidate:{direct:5,poll:1,total:6}})||actualStructure.originalNativeDetailExpected!==10||actualStructure.oldGateLine!==480||actualStructure.assertionClassNegativeControls!==4||
      actualStructure.normalizedRawFormattedAst!==true||actualStructure.unchangedOriginalNativeContract!==true||actualStructure.noNativeRun!==true||
      o?.originalDirectNamed!==46||o.originalNative42!==42||o.originalDirectDetail!==3||o.originalNativeAssertions!==41||o.originalNativeDirectExpectations!==39||o.originalNativePollExpectations!==2||!exact(o.assertionInventory,{original:{direct:39,poll:2,total:41},candidate:{direct:39,poll:2,total:41}})||o.originalDateTimeCalls!==3||
      o.historicalDynamicDetailHelperUnchanged!==true||o.originalLeadingLine!==1589||!Number.isSafeInteger(o.newLeadingLine)||o.newLeadingLine<1589||
      v.unchangedOriginalNativeContract!==true||v.actualNormalizedAST!==true||v.actualASTNegatives!==8||actualStructure.negativeControls!==8||
      v.fixtureASTNegatives!==5||actualStructure.fixtureNegativeControls!==5||v.assertionClassASTNegatives!==4||v.leadingAssertionASTNegatives!==3||v.actualLockedFormat!==true||v.actualLockedOxlint!==true||
      v.actualParserCases!==6||v.actualParserPassed!==6||v.cleanupParserCases!==8||v.cleanupParserPassed!==8||v.allOwnedDrained!==true||v.noNativeRun!==true||
      !Array.isArray(stages)||stages.length!==expected.length||v.stageCount!==expected.length||
      !stages.every((s,i)=>s.stage===expected[i]&&(s.exit===0||(s.stage==="metadata-original-format"&&s.exit===1))&&!s.reason&&s.ownedGroupDrained===true&&
          Array.isArray(s.samples)&&s.samples.length>=3&&s.samples.every(m=>m.physicalAvailableBytes>=6*2**30&&m.effectiveAvailableBytes>=6*2**30&&m.volumeFreeBytes>=6*2**30&&m.volumeUsedPercent<=85&&m.inodeUsedPercent<=90)&&
          Number.isFinite(s.maxRSSBytes)&&s.maxRSSBytes<=4*2**30))
    throw fail("complete owned fixture source-only qualification receipts unverified");
  for(const [key,name,count,titles] of [["metadata","actual-metadata-parser-six-controls",6,metadataTitleHashes],["cleanup","actual-owned-cleanup-parser-eight-controls",8,cleanupTitleHashes]]){
    const p=v.parserControls?.[key],stage=stages.find(s=>s.stage===name);
    if(p?.caseCount!==count||p.passed!==count||!exact(p.titleHashes,titles)||p.actualStdoutSHA256!==stage?.stdoutSha256||! /^[a-f0-9]{64}$/.test(p.actualStdoutSHA256??""))throw fail("strict parser source-only controls unverified");
  }
  const lines=source.toString("utf8").split(/\r?\n/), leading=lines.flatMap((line,i)=>line.trim()==="expect(observed.map((row) => row?.approvedCompactLeading ?? false)).toEqual([true, true, true]);"?[i+1]:[]);
  if(lines[479]?.trim()!=="expect([width, height]).toEqual([320, 276]);"||leading.length!==1||leading[0]!==o.newLeadingLine||
     !lines[364]?.startsWith("test(\"B13 ")||!lines[o.registrationLine-1]?.startsWith("test(\"B13 ")||
     lines.filter(x=>x.includes("B13-native-shortcut-layout-readback")).length!==1||lines.filter(x=>x.includes("B13-native-failed-layout-cleanup")).length!==1)
    throw fail("original gate and independent Native metadata/leading source unverified");
  fs.writeFileSync(path.join(publicDir,"source-qualified.spec.ts"),source,{flag:"wx",mode:0o600});
  const evidence={previousQualifiedSHA256:v.previousQualifiedSHA256,rawSHA256:v.rawSHA256,sourceSHA256:digest(source),oldGateLine:v.oldGateLine,registrations:v.registrations,
    leadingAssertionLine:leading[0],actualLockedFormat:true,actualNormalizedAST:true,actualASTNegatives:8,fixtureASTNegatives:5,actualLockedOxlint:true,unchangedOriginalNativeContract:true,
    originalNative42:42,originalNativeDetailsExpected:10,originalNativeLexicalAssertions:41,originalNativeDirectExpectations:39,originalNativePollExpectations:2,originalDateTimeCalls:3,originalLayoutExpectations:6,originalLayoutDirectExpectations:5,originalLayoutPollExpectations:1,assertionClassASTNegatives:4,leadingAssertionASTNegatives:3,
    actualParserCases:6,actualParserPassed:6,cleanupParserCases:8,cleanupParserPassed:8,parserControls:v.parserControls,actualStructure,
    noNativeRun:true,allOwnedDrained:true,previousActualArtifactSHA256:"2d90dddd08ad5af3b14c81413af5a3b364051b2b8174cb83fa1ced1faa4aeead",exactPreviousT2NotRepeated:true,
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
    if (stage.name === "source-quality-only") collectQualityProgress(record);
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
    const control={...verifyQualityResourceControls(),diagnosticPublisher:verifyQualityProgressControls(),candidate:e.GITHUB_SHA,run:e.GITHUB_RUN_ID,attempt:e.GITHUB_RUN_ATTEMPT};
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
