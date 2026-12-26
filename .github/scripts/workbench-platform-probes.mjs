// Scoped disposable Linux A20 CI. No version, release, deployment, or whole-ticket acceptance.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { platformResources, reason as resourceReason, samplePlatformResources } from "./workbench-admission.mjs";
import { cohorts, witnesses, summarizeUnit, summarizeBrowser, summarizeE2 } from "./workbench-a20-report.mjs";

const e = process.env;
const ref = "refs/heads/qa/workbench-delivery-a20-sftp-r3-20261225";
const b = "611b32c5b0bef5431f46ec51aad2f62181526eb4";
const tree = "4ae5ec7a8912d6170079e1eadd2635cd721d73b5";
const expectedParents = ["c9403f52ba4a1751891f64f32e850de1731c7cb7"];
const firstJoint = "ab2c5b053170aae49867f03ace0ae68cd9cae229";
const firstJointTree = "86cd839f1eefc0efa3343881ae31c5c3a89dc560";
const firstJointParents = ["8ec9ed589a4a0cab3ac17efa50cec48854cff0c5", "e481647a8f565b766352d1d343da875d184f7529"];
const repairChain = [
  {
    "child": "754e45a74545f4de1a8d15216ec71d1121dd23cd",
    "parent": "ab2c5b053170aae49867f03ace0ae68cd9cae229",
    "paths": [
      "packages/ui/test/terminal-view.test.tsx",
      "tests/e2e/ssh/sftp-virtual-table.spec.ts"
    ]
  },
  {
    "child": "e4af7be0585c9a089521b8027ed5dfe9d8b50fd1",
    "parent": "754e45a74545f4de1a8d15216ec71d1121dd23cd",
    "paths": [
      "plugins/ssh/src/ui/files.css"
    ]
  },
  {
    "child": "f4d0a45edcc778ad57849107d0d8640072206268",
    "parent": "e4af7be0585c9a089521b8027ed5dfe9d8b50fd1",
    "paths": [
      "packages/ui/test/terminal-view.test.tsx"
    ]
  },
  {
    "child": "c9403f52ba4a1751891f64f32e850de1731c7cb7",
    "parent": "f4d0a45edcc778ad57849107d0d8640072206268",
    "paths": [
      "plugins/ssh/test/file-table-virtual.test.tsx"
    ]
  },
  {
    "child": "611b32c5b0bef5431f46ec51aad2f62181526eb4",
    "parent": "c9403f52ba4a1751891f64f32e850de1731c7cb7",
    "paths": [
      "plugins/ssh/src/ui/FileTable.tsx",
      "plugins/ssh/src/ui/FileTableDataRow.tsx"
    ]
  }
];
const base = "bbff88d86b7f402589d1eb0eace17f213f96b8b2";
const scopeFix = "b24244c15e5153a94f911e259b32e824f9b8bb8d";
const chain = [
  {
    "child": "be0b68cd17a81fd5f5fbc94402ea33f14c8659dd",
    "parent": "bbff88d86b7f402589d1eb0eace17f213f96b8b2",
    "paths": [
      "plugins/ssh/test/fake-server.ts",
      "plugins/ssh/test/file-table-virtual.test.tsx",
      "plugins/ssh/test/files-panel.test.tsx",
      "tests/e2e/ssh/sftp-virtual-table.spec.ts"
    ]
  },
  {
    "child": "df52c59e8c75d3a26aa0972c684fbbfc0c108ed6",
    "parent": "be0b68cd17a81fd5f5fbc94402ea33f14c8659dd",
    "paths": [
      "plugins/ssh/src/ui/FileTable.tsx",
      "plugins/ssh/src/ui/FileWorkspace.tsx",
      "plugins/ssh/src/ui/FilesPanel.tsx",
      "plugins/ssh/src/ui/file-table-window.ts",
      "plugins/ssh/src/ui/files.css"
    ]
  },
  {
    "child": "bcf92db7855b765ed3ef35baf3b016aa99092aa1",
    "parent": "df52c59e8c75d3a26aa0972c684fbbfc0c108ed6",
    "paths": [
      "plugins/ssh/test/file-table-menu-handoff.test.tsx",
      "tests/e2e/ssh/sftp-virtual-table.spec.ts"
    ]
  },
  {
    "child": "b24244c15e5153a94f911e259b32e824f9b8bb8d",
    "parent": "bcf92db7855b765ed3ef35baf3b016aa99092aa1",
    "paths": [
      "plugins/ssh/src/ui/FileTable.tsx",
      "plugins/ssh/src/ui/FileWorkspace.tsx",
      "plugins/ssh/src/ui/file-table-window.ts"
    ]
  }
];
const terminalChain = [
  {
    "child": "b9de10cf743c8fff8090c0d442cb4d19bc3725b0",
    "parent": "5ebc8c50607fd9fdb75e03ff228a1d50f9712ed8",
    "paths": [
      "packages/ui/test/terminal-view.test.tsx"
    ]
  },
  {
    "child": "f6007500f369a415234e9ab67076b738c0bfd987",
    "parent": "b9de10cf743c8fff8090c0d442cb4d19bc3725b0",
    "paths": [
      "packages/ui/src/components/TerminalView.tsx",
      "packages/ui/src/components/terminal-input-publication.ts"
    ]
  },
  {
    "child": "b39f4957060bf10b3bdde83b333df77b85f611d7",
    "parent": "f6007500f369a415234e9ab67076b738c0bfd987",
    "paths": [
      "packages/ui/test/terminal-view.test.tsx"
    ]
  },
  {
    "child": "e481647a8f565b766352d1d343da875d184f7529",
    "parent": "b39f4957060bf10b3bdde83b333df77b85f611d7",
    "paths": [
      "packages/ui/src/components/TerminalView.tsx",
      "packages/ui/src/components/terminal-input-publication.ts"
    ]
  }
];
const terminalBase = "5ebc8c50607fd9fdb75e03ff228a1d50f9712ed8";
const terminalLeaf = "e481647a8f565b766352d1d343da875d184f7529";
const driverBinding = {
  "source": "cfc7c7ba3ddb0343b71a38b2c654ff1874086507",
  "names": [
    "browser.mjs",
    "editor.mjs",
    "engine.mjs",
    "external.mjs",
    "observations.mjs",
    "packages.mjs",
    "restricted.mjs",
    "run.mjs",
    "search.mjs",
    "sftp-entry.mjs",
    "worker.mjs"
  ],
  "original": {
    "browser.mjs": "3e5b05ee857b5a64acadb3f47ead8267454a297751298f8678caf398de9252e0",
    "editor.mjs": "4a76ab40548b99f2ac247ffd44b89bea11d804806374933ec987ee437e0bd4a9",
    "engine.mjs": "91d58579294f1c096caec71520b943d14cae6a1fddcc08e8bdc067fe81d87a6b",
    "external.mjs": "a03001020b81c7f0baec08a55767c28cf96abda601b19d1735950f088e053416",
    "observations.mjs": "a4dd43d34a3a01860201c8db28a138ef2b53173ea5ffc4c969e935916ee2a4fe",
    "packages.mjs": "627f50a34ec7b32e2c8132f2c67cf4db689ddf5e0abb4fedcceaf416d8beb8d9",
    "restricted.mjs": "e1faf80ba764b1fc25a304ce4a89415a786ba225fb1a12618e670fd3ff40d008",
    "run.mjs": "74b12482238dc4677244ec5f0498a7850f32cdc3312680e70514c4b2a6349cfd",
    "search.mjs": "78f66c4eea64446875f15784af71bbe9c0f6b7a44defa4e1f043d3a40a40b476",
    "sftp-entry.mjs": "e5ffaeb24511f7b64b322fd5c49b8407da8f26b7152dcd15e4cf5507fa669f77",
    "worker.mjs": "55a93036ff9ae67b60165d1bcdb3a2d7067c4f48722608cdcc3f58a18c846b70"
  },
  "adapted": {
    "browser.mjs": "3e5b05ee857b5a64acadb3f47ead8267454a297751298f8678caf398de9252e0",
    "editor.mjs": "4a76ab40548b99f2ac247ffd44b89bea11d804806374933ec987ee437e0bd4a9",
    "engine.mjs": "91d58579294f1c096caec71520b943d14cae6a1fddcc08e8bdc067fe81d87a6b",
    "external.mjs": "a03001020b81c7f0baec08a55767c28cf96abda601b19d1735950f088e053416",
    "observations.mjs": "a4dd43d34a3a01860201c8db28a138ef2b53173ea5ffc4c969e935916ee2a4fe",
    "packages.mjs": "627f50a34ec7b32e2c8132f2c67cf4db689ddf5e0abb4fedcceaf416d8beb8d9",
    "restricted.mjs": "e1faf80ba764b1fc25a304ce4a89415a786ba225fb1a12618e670fd3ff40d008",
    "run.mjs": "74b12482238dc4677244ec5f0498a7850f32cdc3312680e70514c4b2a6349cfd",
    "search.mjs": "78f66c4eea64446875f15784af71bbe9c0f6b7a44defa4e1f043d3a40a40b476",
    "sftp-entry.mjs": "0f056f9e5c47f59fb085a14d092772dacc364e52c9f2786c5bdbfc0509eb2f4b",
    "worker.mjs": "55a93036ff9ae67b60165d1bcdb3a2d7067c4f48722608cdcc3f58a18c846b70"
  },
  "originalDigest": "ba5c052f88a3b5b6ef2eae9caa99ebb6dd24a6f8b360117506bc56d0df22f2ac",
  "adaptedDigest": "7fcaad253fe4b6fee5fc24572943c6543dd4a0f2671e3a58d5239211db8b36bc"
};
const driverPath = ".agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/reproduction/e2";
const adapterPath = ".github/scripts/workbench-a20-sftp-entry.mjs";
const approved = [
  ".github/workflows/ci.yml",
  ".github/scripts/workbench-admission.mjs",
  ".github/scripts/workbench-owned-command.py",
  ".github/scripts/workbench-platform-probes.mjs",
  ".github/scripts/workbench-a20-report.mjs",
  ".github/scripts/workbench-a20-sftp-entry.mjs",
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
  purpose: "A20 original complete A01 E2 SFTP repro, real local synthetic SFTP renderer and exact units; no final acceptance",
  productSource: b, productTree: tree, productBase: base,
  candidate: e.GITHUB_SHA,
  run: e.GITHUB_RUN_ID,
  attempt: e.GITHUB_RUN_ATTEMPT,
  thresholds: { startMemoryGiB: 10, startVolumeGiB: 40, stopMemoryGiB: 3, consecutiveLow: 2,
    stopVolumeGiB: 10, maximumUsedPercent: 85, maximumInodePercent: 90, sampleIntervalMs: 4000 },
  stages: [],
};
let own, publicDir, product, scratch, storeBase, driver, nativeHome;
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
  parent(e.GITHUB_SHA,b);
  requirePaths(b,e.GITHUB_SHA,approved);
  for (const stage of chain) { parent(stage.child,stage.parent); requirePaths(stage.parent,stage.child,stage.paths); }
  if(git(qa,"show","-s","--format=%T",firstJoint)!==firstJointTree ||
      git(qa,"show","-s","--format=%P",firstJoint)!==firstJointParents.join(" "))
    throw fail("A20 original exact joint tree or two-parent relation differs");
  for (const stage of repairChain) { parent(stage.child,stage.parent); requirePaths(stage.parent,stage.child,stage.paths); }
  if(git(qa,"show","-s","--format=%T",b)!==tree ||
      git(qa,"show","-s","--format=%P",b)!==expectedParents.join(" "))
    throw fail("A20 exact product tree or parent relation differs");
  git(qa,"merge-base","--is-ancestor",scopeFix,b);
  for (const stage of terminalChain) { parent(stage.child,stage.parent); requirePaths(stage.parent,stage.child,stage.paths); }
  git(qa,"merge-base","--is-ancestor",terminalLeaf,b);
  if (git(qa,"rev-parse","--is-shallow-repository")!=="false" ||
      git(qa,"cat-file","-t",driverBinding.source)!=="commit")
    throw fail("original calibrated driver Git history unverified");
  const driverEntries=git(qa,"ls-tree",driverBinding.source+":"+driverPath).split("\n").map(row=>{
    const match=/^100644 blob [a-f0-9]{40}\t([a-z0-9-]+\.mjs)$/.exec(row);
    if(!match)throw fail("unknown original driver entry");return match[1];
  });
  if(JSON.stringify(driverEntries)!==JSON.stringify(driverBinding.names))throw fail("original driver inventory differs");
  report.workflowOnlyPaths=approved;
  report.ancestry=[base,...chain.map(v=>v.child),firstJoint,...repairChain.map(v=>v.child),e.GITHUB_SHA];
  report.repairAncestry=repairChain;
  report.firstJointParents=firstJointParents;
  report.exactProductParents=expectedParents;
  report.terminalAncestry=[terminalBase,...terminalChain.map(v=>v.child),firstJoint,...repairChain.map(v=>v.child),e.GITHUB_SHA];
  report.prototypeFingerprint = "32a9bf4df833071f688711a08a8be862de0bc1465cc7a1dffd575562f0be9edd";
  report.runner = { release: os.release(), imageOS: e.ImageOS, imageVersion: e.ImageVersion,
    node: process.version, sqlite: process.versions.sqlite };
}
function initDirectory(mode) {
  const base = fs.realpathSync.native(e.RUNNER_TEMP);
  own = path.join(base, `huhu-a20-sftp-${e.GITHUB_RUN_ID}-${e.GITHUB_RUN_ATTEMPT}`);
  publicDir = path.join(own, "public");
  product = path.join(own, "product");
  scratch = path.join(own, "scratch");
  storeBase = path.join(own, "pnpm-store");
  driver = path.join(scratch,"e2");
  nativeHome = path.join(scratch,"native-home");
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
    fs.mkdirSync(nativeHome, { mode: 0o700 });
    for(const name of ["config","cache","data","state","runtime"])
      fs.mkdirSync(path.join(nativeHome,name),{mode:0o700});
    copyDriver();
  }
  e.HUHU_QA_REPORT_DIR = own;
  e.HUHU_QA_PUBLIC_DIR = publicDir;
  e.HUHU_QA_PRODUCT_DIR = product;
  e.HUHU_QA_SCRATCH_DIR = scratch;
  e.HUHU_QA_E2_DRIVER_DIR = driver;
  e.npm_config_store_dir = storeBase;
  e.TMPDIR = scratch;
  e.TMP = scratch;
  e.TEMP = scratch;
  e.PLAYWRIGHT_BROWSERS_PATH = path.join(own,"browsers");
  checkProduct(null);
}
function checkDriver(){
  if(fs.realpathSync.native(driver)!==driver)throw fail("noncanonical A01 E2 private driver");
  const names=fs.readdirSync(driver).filter(n=>n.endsWith(".mjs")).sort();
  if(JSON.stringify(names)!==JSON.stringify(driverBinding.names))throw fail("copied driver inventory changed");
  const actual=Object.fromEntries(names.map(n=>{
    const file=path.join(driver,n);
    if(!fs.lstatSync(file).isFile()||fs.realpathSync.native(file)!==file)throw fail("copied driver file identity changed");
    return [n,digest(fs.readFileSync(file))];
  }));
  if(digest(JSON.stringify(actual))!==driverBinding.adaptedDigest||
      !names.every(n=>actual[n]===driverBinding.adapted[n]))throw fail("adapted driver digest changed");
  return actual;
}
function copyDriver(){
  const adapter=path.join(qa,adapterPath);
  if(!fs.lstatSync(adapter).isFile()||fs.realpathSync.native(adapter)!==adapter||
     digest(fs.readFileSync(adapter))!==driverBinding.adapted["sftp-entry.mjs"])
    throw fail("exact SFTP ABI, 600px and production-font adapter unverified");
  fs.mkdirSync(driver,{mode:0o700});
  const original={};
  for(const n of driverBinding.names){
    const bytes=execFileSync("git",["show",driverBinding.source+":"+driverPath+"/"+n],{cwd:qa,timeout:15000,maxBuffer:1048576,stdio:["ignore","pipe","pipe"]});
    original[n]=digest(bytes);
    if(original[n]!==driverBinding.original[n])throw fail("original E2 file hash differs");
    fs.writeFileSync(path.join(driver,n),n==="sftp-entry.mjs"?fs.readFileSync(adapter):bytes,{flag:"wx",mode:0o600});
  }
  if(digest(JSON.stringify(original))!==driverBinding.originalDigest)throw fail("original complete driver digest differs");
  report.driver={source:driverBinding.source,original,adapted:checkDriver(),originalDigest:driverBinding.originalDigest,adaptedDigest:driverBinding.adaptedDigest};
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
  const items = [
    { name: "create-product", before: null, after: b, args: ["git", "worktree", "add", "--detach", product, b],
      seconds: 120 },
    { name: "pnpm-version", before: b, after: b, args: ["pnpm", "--version"], seconds: 60 },
    { name: "pnpm-store", before: b, after: b, args: ["pnpm", "store", "path", "--store-dir=" + storeBase], seconds: 60 },
    { name: "frozen-install", before: b, after: b,
      args: ["pnpm", "install", "--frozen-lockfile", "--store-dir=" + storeBase], seconds: 40 * 60 },
    { name: "vitest-version", before: b, after: b, args: ["pnpm", "exec", "vitest", "--version"], seconds: 60 },
  ];
  const setup=(name,args,seconds,needs=[])=>items.push({name,args,before:b,after:b,seconds,needs});
  for(const cohort of cohorts){
    const name="unit-"+cohort.key;
    items.push({name,before:b,after:b,seconds:8*60,cohort,needs:["frozen-install","vitest-version"],
      args:["pnpm","exec","vitest","run",cohort.file,"--maxWorkers=1","--minWorkers=1","--reporter=default","--reporter=json",
        "--reporter="+path.join(qa,".github/scripts/workbench-a20-report.mjs"),"--outputFile.json="+path.join(own,name+".json")],
      privateReport:path.join(own,name+".json"),receiptFile:path.join(own,name+"-vitest-receipt.json")});
  }
  setup("product-build",["pnpm","build"],45*60,["frozen-install"]);
  setup("chromium",["pnpm","exec","playwright","install","chromium"],25*60,["frozen-install"]);
  items.push({name:"e2-sftp",before:b,after:b,seconds:30*60,e2:true,needs:["chromium","frozen-install"],
    args:["node",path.join(driver,"run.mjs"),"--root",product,"--phase","sftp","--label","a20sftp","--power","unknown",
      "--idle","shared","--timeout-sec","1200","--resource-budget","10,3,40,10"]});
  for(const witness of witnesses){
    const name="browser-"+witness.key;
    const args=["pnpm","e2e","tests/e2e/"+witness.file+":"+witness.line,"--workers=1","--reporter=list,json"];
    args.unshift("dbus-run-session","--","xvfb-run","-a");
    items.push({name,before:b,after:b,seconds:12*60,witness,
      needs:["chromium","product-build"],args,
      privateReport:path.join(own,name+".json")});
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
async function runStage(stage) {
  const record = {
    name: stage.name, before: stage.before, expectedAfter: stage.after,
    selection: stage.cohort?.file ?? stage.witness?.file ?? (stage.e2?"original A01 E2 sftp":null),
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
    if(stage.e2){
      checkDriver();
      if(fs.readdirSync(driver).some(n=>!driverBinding.names.includes(n)))throw fail("stale E2 private report or unexpected file");
    }
    if (!stage.args.every(safeToken)) throw fail("unexpected owned command token");
    preflight = admission(stage.name);
    previous = samplePlatformResources(preflight);
    sampleRecord(previous, "before");
    if (!initialFloor(previous)) throw fail("immediate resource floor not established");
    const fd = fs.openSync(log, "wx");
    try {
      child = spawn("python3", [path.join(qa, ".github/scripts/workbench-owned-command.py"), ...stage.args], {
        cwd: stage.before ? product : qa,
        env: { ...e, HUHU_QA_STOP_FILE: stopFile, HUHU_QA_SUPERVISOR_FILE: supervisorFile,
          HUHU_QA_STAGE: stage.name, HUHU_QA_STAGE_BEFORE: stage.before ?? "", HUHU_QA_STAGE_AFTER: stage.after,
          HUHU_QA_SUPERVISOR_PARENT_PID: String(process.pid),
          ...(stage.witness && { PLAYWRIGHT_JSON_OUTPUT_FILE:stage.privateReport,
            HOME:nativeHome, XDG_CONFIG_HOME:path.join(nativeHome,"config"), XDG_CACHE_HOME:path.join(nativeHome,"cache"),
            XDG_DATA_HOME:path.join(nativeHome,"data"), XDG_STATE_HOME:path.join(nativeHome,"state"),
            XDG_RUNTIME_DIR:path.join(nativeHome,"runtime") }),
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
    if (stage.e2) {
      try {record.tests=summarizeE2(driver,exit.code,b,checkDriver(),report.lockfile);}
      catch {record.tests={verdict:"incomplete",reason:"complete original E2 structured report or immutable driver missing"};}
      record.status=record.tests.verdict;record.reason=record.tests.reason;writePublic(stage.name+"-cases.json",record.tests);
    } else if (stage.cohort || stage.witness) {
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
      report.stages.every((stage) => stage.status === "passed");
    report.status = complete ? "original five A01 E2 frames, exact SFTP units and real local synthetic SFTP journey collected; other A20 and final acceptance remain separate" : "incomplete";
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
