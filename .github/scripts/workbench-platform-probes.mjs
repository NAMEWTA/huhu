// Scoped disposable Linux joint ordinary CI. No version, release, deployment, or whole-ticket acceptance.
import fs from "node:fs";
import { pathToFileURL } from "node:url";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { platformResources, reason as resourceReason, samplePlatformResources } from "./workbench-admission.mjs";
import { bound, cohorts, nodeCohorts, witnesses, summarizeUnit, summarizeNode, summarizeBrowser, qualityDiagnostics } from "./workbench-scoped-ordinary-report.mjs";

import { inspectNativeRuntime, checkEnvironment, verifyPreparedRuntime } from "./workbench-electron-runtime.mjs";
const e = process.env;
const ref = "refs/heads/qa/workbench-delivery-a19-b05-native-linux-r5-20261225";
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
  ".github/scripts/workbench-electron-runtime.mjs",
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
  purpose:"A19 task list and rail plus B05 in-place note comparisons, hosted Linux on one exact source tree; not A24 or release",
  productSource:b,productTree:tree,sourceTips,expectedInventory:bound.expectedCounts,
  candidate: e.GITHUB_SHA,
  ticketLabels:bound.ticketLabels,
  run: e.GITHUB_RUN_ID,
  attempt: e.GITHUB_RUN_ATTEMPT,
  thresholds: { startMemoryGiB: 10, startVolumeGiB: 40, stopMemoryGiB: 3, consecutiveLow: 2,
    stopVolumeGiB: 10, maximumUsedPercent: 85, maximumInodePercent: 90, sampleIntervalMs: 4000 },
  stages: [],
};
let own, publicDir, product, scratch, storeBase, electronCache, electronHome;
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
  if(bound.status!=="BOUND-REVIEWED"||bound.a19InventoryReviewed!==true||bound.a19B05InventoryReviewed!==true||![b,tree,...(sourceTips??[]),...(productParents??[])].every(x=>typeof x==="string"&&/^[a-f0-9]{40}$/.test(x))||!Array.isArray(sourceTips)||!sourceTips.length||!Array.isArray(productParents)||!productParents.length||typeof bound.version!=="string"||!/^\d+\.\d+\.\d+$/.test(bound.version)||bound.branch!==ref.slice("refs/heads/".length))throw fail("joint scope remains unbound or incomplete");
  const all=[...cohorts,...nodeCohorts,...witnesses];
  if(all.some(x=>!/^[a-z-]+$/.test(x.key)||!/^([a-z0-9_./-]+)\.(ts|tsx|mjs)$/.test(x.file)||x.file.includes("..")||!/^([a-f0-9]{64})$/.test(x.hash)||!Array.isArray(x.titles)||!x.titles.length||new Set(x.titles).size!==x.titles.length)||cohorts.some(x=>!["full","selected"].includes(x.mode)||x.count!==x.titles.length)||nodeCohorts.some(x=>x.count!==x.titles.length)||witnesses.some(x=>!Number.isSafeInteger(x.line)||x.line<1)||new Set(all.map(x=>x.key)).size!==all.length)throw fail("joint exact ordinary scope invalid");
  const exactInputs=["package.json","pnpm-lock.yaml","playwright.config.ts","tests/perf/scale-vault.ts","tests/e2e/helpers/launch.ts","tests/e2e/helpers/core-cleanup.ts","tests/e2e/helpers/ux-motion-journeys.ts","tests/e2e/knowledge/session-slow-bridge.ts","apps/engine/test/fixtures/plugin-preferences.ts","plugins/tasks/src/engine/service.ts","packages/contracts/src/dto/task.ts","packages/ui/src/components/VirtualRowGroups.tsx","plugins/tasks/src/ui/TaskFolderViews.tsx","plugins/tasks/src/ui/TaskPages.tsx","plugins/tasks/src/ui/TaskGraphView.tsx","plugins/tasks/src/ui/TaskDispatchPanel.tsx","plugins/tasks/src/ui/TasksModule.tsx","apps/desktop/package.json","scripts/write-build-info.mjs","apps/desktop/electron.vite.config.ts","scripts/check-asar-contents.mjs","packages/contracts/src/git-history/read.ts","packages/editor/src/rich/RichMarkdownEditor.tsx","packages/editor/src/rich/rich.d.ts","plugins/notes/src/ui/NoteInspector.tsx","plugins/notes/src/ui/NoteProjectTimeline.tsx","plugins/notes/src/ui/NoteSavedTimeline.tsx","plugins/notes/src/ui/NoteTimelineCompare.tsx","plugins/notes/src/ui/NotesModule.tsx","plugins/notes/src/ui/documents/DocumentSession.ts","plugins/notes/src/ui/documents/comparison-focus.ts","plugins/notes/test/note-saved-timeline.test.tsx","plugins/notes/test/note-timeline.test.tsx","plugins/versioning/src/engine/descriptors.ts","plugins/versioning/src/engine/document-commits.ts","plugins/versioning/src/engine/history.ts","plugins/versioning/src/engine/index.ts","plugins/versioning/src/engine/repo.ts","plugins/versioning/src/engine/selected-note-checkpoint.ts","plugins/versioning/test/document-commits.test.ts","tests/e2e/knowledge/note-timeline.spec.ts","tests/e2e/helpers/owned-desktop-close.ts","tests/e2e/helpers/owned-desktop-close.test.ts","tests/e2e/helpers/tree.ts","scripts/renderer-graph-plugin.ts","scripts/renderer-projection.mjs","packages/contracts/src/renderer-assets.ts","apps/desktop/src/main/index.ts","apps/desktop/src/main/renderer-assets.ts"];
  if(!Array.isArray(bound.sourceInputs)||bound.sourceInputs.length!==exactInputs.length||bound.sourceInputs.some((x,i)=>
    Object.keys(x??{}).sort().join(",")!=="file,hash"||x.file!==exactInputs[i]||!/^[a-f0-9]{64}$/.test(x.hash)))throw fail("A19 exact support/seed source input inventory unverified");
  const expectedShapes=[["virtual-row-groups","full",1],["task-folder-views","full",12],["task-lists","full",7],["tasks-module-window","selected",5],["dispatch-summary","selected",1],["task-graph-memo","selected",2],["notes-session","full",138],["notes-saved-versions","full",7],["notes-compare","full",3],["git-document-history","full",2]], nativeShapes=[["completed-many-dates",{"dates":450,"tasks":675,"densities":["compact","default","touch"],"groupsLimitExclusive":36,"rowsLimitExclusive":72}],["rail-window",{"tasks":1000,"dependencies":999,"middleTags":14,"rowsLimitExclusive":40,"pathsLimitExclusive":100,"syntheticScreenshot":"a19-middle-real-rail"}],["note-rich",{"mode":"实时预览","unchangedGitAndDisk":true,"hostedOwnerOnly":true,"unsavedBuffer":true}],["note-source",{"mode":"源码","unchangedGitAndDisk":true,"hostedOwnerOnly":true,"unsavedBuffer":true}],["note-read",{"mode":"阅读","unchangedGitAndDisk":true,"hostedOwnerOnly":true,"unsavedBuffer":false}]], exactLabels={"electron-runtime":["A19","B05"],"product-build":["A19","B05"],"unit-virtual-row-groups":["A19"],"unit-task-folder-views":["A19"],"unit-task-lists":["A19"],"unit-tasks-module-window":["A19"],"unit-dispatch-summary":["A19"],"unit-task-graph-memo":["A19"],"browser-completed-many-dates":["A19"],"browser-rail-window":["A19"],"unit-notes-session":["B05"],"unit-notes-saved-versions":["B05"],"unit-notes-compare":["B05"],"unit-git-document-history":["B05"],"browser-note-rich":["B05"],"browser-note-source":["B05"],"browser-note-read":["B05"]};
  if(JSON.stringify(cohorts.map(c=>[c.key,c.mode,c.count]))!==JSON.stringify(expectedShapes)||
    JSON.stringify(witnesses.map(w=>[w.key,w.nativeContract]))!==JSON.stringify(nativeShapes)||
    witnesses.some(w=>w.host!=="desktop-linux-x64-headed-Xvfb"||w.titles.length!==1||
      (w.modeTitle!==undefined&&(w.file!=="knowledge/note-timeline.spec.ts"||w.titles[0]!=="文档详情原位比较草稿与提交 · "+w.nativeContract.mode||w.modeTitle!==w.nativeContract.mode)))||
    bound.expectedCounts.vitestIntended!==178||bound.expectedCounts.browser!==5||bound.expectedCounts.node!==0||
    JSON.stringify(bound.nativeRuntime)!==JSON.stringify({electron:"44.9.1",playwright:"1.65.0"})||
    JSON.stringify(bound.ticketLabels)!==JSON.stringify(exactLabels))throw fail("exact combined original A19/B05 source or labels changed");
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
  if(b!=="c0b86639ea701726839359caa319d809b90824a1"||tree!=="8a67a5ccb5b0466c3b9c5e02a001938b849657c2"||JSON.stringify(productParents)!==JSON.stringify(["19a9719d15156e377104ac61960f9b2780ef189e"]))throw fail("exact A19 navigation-only follow-up source unverified");
  parent(b,"19a9719d15156e377104ac61960f9b2780ef189e");
  requirePaths("19a9719d15156e377104ac61960f9b2780ef189e",b,["tests/e2e/workflows/tasks-completed-many-dates.spec.ts"]);
  report.historical525=bound.historical525;
  report.historical529=bound.historical529;
  report.workflowOnlyPaths=approved;
  report.ancestry=[...sourceTips,b,e.GITHUB_SHA];
  report.runner = { release: os.release(), imageOS: e.ImageOS, imageVersion: e.ImageVersion,
    node: process.version, sqlite: process.versions.sqlite };
}
function nativeRuntimeBudget(scratch) {
  const projectedBytes=Buffer.byteLength(path.join(scratch,"b000000","r"))+45;
  return { projectedBytes, capBytes:103, qualified:projectedBytes<=103 };
}
function initDirectory(mode) {
  const base = fs.realpathSync.native(e.RUNNER_TEMP);
  own = path.join(base, `h9g-${e.GITHUB_RUN_ID}-${e.GITHUB_RUN_ATTEMPT}`);
  publicDir = path.join(own, "public");
  product = path.join(own, "product");
  scratch = path.join(own, "s");
  storeBase = path.join(own, "pnpm-store");
  electronCache=path.join(own,"electron-cache");
  electronHome=path.join(own,"electron-home");
  try{checkEnvironment(e);}catch(error){throw fail(error.runtimeReason??"runtime-config-unverified");}
  if (mode === "--preflight") {
    fs.mkdirSync(own, { mode: 0o700 });
    fs.mkdirSync(publicDir, { mode: 0o700 });
  }
  for (const directory of [own, publicDir]) {
    if (!fs.lstatSync(directory).isDirectory() || fs.realpathSync.native(directory) !== directory)
      throw fail("owned output directory is not canonical");
  }
  report.nativeRuntimeBudget=nativeRuntimeBudget(scratch);
  if(!report.nativeRuntimeBudget.qualified)throw fail("fixture-owned socket path exceeds its actual byte budget");
  if (mode === "--run") {
    if (fs.readdirSync(own).some((entry) => entry !== "public"))
      throw fail("stale private data in owned run directory");
    const prior = JSON.parse(fs.readFileSync(path.join(publicDir, "summary.json"), "utf8"));
    if (prior.candidate !== e.GITHUB_SHA || prior.run !== e.GITHUB_RUN_ID || prior.attempt !== e.GITHUB_RUN_ATTEMPT ||
        prior.status !== "initial admission passed; not verification")
      throw fail("initial admission record unverified for this run");
    fs.mkdirSync(scratch, { mode: 0o700 });
    fs.mkdirSync(storeBase, { mode: 0o700 });
    fs.mkdirSync(electronCache,{mode:0o700});
    fs.mkdirSync(electronHome,{mode:0o700});
  }
  e.HUHU_QA_REPORT_DIR = own;
  e.HUHU_QA_PUBLIC_DIR = publicDir;
  e.HUHU_QA_PRODUCT_DIR = product;
  e.HUHU_QA_SCRATCH_DIR = scratch;
  e.npm_config_store_dir = storeBase;
  e.electron_config_cache=electronCache;
  e.HUHU_QA_ELECTRON_HOME=electronHome;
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
function readRuntimeOwner(file, outer) {
  const raw=JSON.parse(fs.readFileSync(file,"utf8"));
  const owner=readReceipt(file,{code:outer.rootExitCode});
  const close=raw.runtimeClose;
  if(!close||JSON.stringify(Object.keys(close).sort())!==JSON.stringify(["elapsedMs","lateObserved","state"])||
      !["not-started","interrupted","timeout","membership-changed","naturally-closed"].includes(close.state)||
      typeof close.lateObserved!=="boolean"||!Number.isFinite(close.elapsedMs)||close.elapsedMs<0||
      (owner.outcome==="child-exit"&&(close.state!=="naturally-closed"||close.elapsedMs>5000)))
    throw fail("private runtime owner's natural-close proof unverified");
  return {...owner,runtimeClose:{state:close.state,lateObserved:close.lateObserved,elapsedMs:close.elapsedMs}};
}
function stages() {
  const items=[];
  const add=(name,before,after,args,seconds,needs=[],extra={})=>items.push({name,before,after,args,seconds,needs,...extra});
  const browser=(w)=>{
    const args=["dbus-run-session","--","xvfb-run","-a","pnpm","e2e","tests/e2e/"+w.file+":"+w.line,"--workers=1","--reporter=list,json"];
    if(w.modeTitle!==undefined)args.push("--grep",escapeTitle(w.titles[0])+"$");
    const title="browser-"+w.key;
    add(title,b,b,args,12*60,["product-build","electron-runtime"],{witness:w,privateReport:path.join(own,title+".json")});
  };
  add("create-product",null,b,["git","worktree","add","--detach",product,b],120);
  add("pnpm-version",b,b,["pnpm","--version"],60,["create-product"]);
  add("pnpm-store",b,b,["pnpm","store","path","--store-dir="+storeBase],60,["pnpm-version"]);
  add("frozen-install",b,b,["pnpm","install","--frozen-lockfile","--store-dir="+storeBase],40*60,["pnpm-store"]);
  add("vitest-version",b,b,["pnpm","exec","vitest","--version"],60,["frozen-install"]);
  for(const c of cohorts){const name="unit-"+c.key;
    add(name,b,b,["pnpm","exec","vitest","run",c.file,"--maxWorkers=1","--minWorkers=1","--reporter=default","--reporter=json",
       "--reporter="+path.join(qa,".github/scripts/workbench-scoped-ordinary-report.mjs"),"--outputFile.json="+path.join(own,name+".json"),...(c.mode==="selected"?[selectedPattern(c)]:[])],12*60,["frozen-install","vitest-version"],
       {cohort:c,privateReport:path.join(own,name+".json"),receiptFile:path.join(own,name+"-vitest-receipt.json")});}
  for(const c of nodeCohorts)add("node-"+c.key,b,b,["node","--test","--test-concurrency=1","--test-reporter=tap",c.file],300,["frozen-install"],{node:c});
  add("electron-runtime",b,b,["python3",path.join(qa,".github/scripts/workbench-owned-command.py"),"--runtime-close-owner"],25*60,["frozen-install"],{runtimeReceipt:path.join(own,"electron-runtime.json")});
  add("product-build",b,b,["pnpm","build"],45*60,["frozen-install","electron-runtime"]);
  for(const w of witnesses)browser(w);
  return items;
}
function verifyA19Inputs(){
  return bound.sourceInputs.map(item=>{
    const file=path.join(product,item.file);
    if(!fs.lstatSync(file).isFile()||fs.realpathSync.native(file)!==file||digest(fs.readFileSync(file))!==item.hash)throw fail("bound A19 support source or real seed changed");
    return {file:item.file,sha256:item.hash};
  });
}
function verifiedSupportInputs(){ return verifyA19Inputs(); }
async function loadRendererProofContracts() {
  // The detached product SHA and these exact tracked sources have been
  // checked before this import. The modules only use node builtins.
  verifiedSupportInputs();
  const contracts = await import(pathToFileURL(path.join(product, "packages/contracts/src/renderer-assets.ts")).href);
  const projection = await import(pathToFileURL(path.join(product, "scripts/renderer-projection.mjs")).href);
  return { ...contracts, listRendererFiles: projection.listRendererFiles };
}
function readNativeFile(relative) {
  const file = path.join(product, relative);
  try {
    const stat = fs.lstatSync(file);
    if (!stat.isFile() || fs.realpathSync.native(file) !== file || stat.size <= 0) throw Error("invalid output");
    const bytes = fs.readFileSync(file);
    if (bytes.length !== stat.size) throw Error("changed output");
    return bytes;
  } catch {
    throw fail("compiled native source artifact missing or noncanonical: " + relative);
  }
}
function verifiedRendererGraph(relativeRoot, expectedEntries, contracts) {
  const root = path.join(product, relativeRoot);
  try {
    if (fs.realpathSync.native(root) !== root || !fs.lstatSync(root).isDirectory()) throw Error("invalid graph");
    const names = contracts.listRendererFiles(root);
    const namesSet = new Set(names);
    const ledgerBytes = readNativeFile(relativeRoot + "/renderer-graph.json");
    const ledger = JSON.parse(ledgerBytes);
    if (!ledger || Object.keys(ledger).sort().join(",") !== "entries,graph,runtimeAssets" ||
        !ledger.entries || Object.keys(ledger.entries).sort().join(",") !== Object.keys(expectedEntries).sort().join(",") ||
        Object.entries(expectedEntries).some(([host, name]) => ledger.entries[host] !== name) ||
        !ledger.graph || typeof ledger.graph !== "object" || Array.isArray(ledger.graph) ||
        !Object.keys(ledger.graph).length || !Array.isArray(ledger.runtimeAssets) ||
        new Set(ledger.runtimeAssets).size !== ledger.runtimeAssets.length ||
        [...Object.keys(ledger.graph), ...ledger.runtimeAssets].some(name => typeof name !== "string" || !namesSet.has(name)) ||
        Object.values(ledger.graph).some(node => !node || ["modules", "imports", "dynamicImports", "assets"].some(key =>
          !Array.isArray(node[key]) || node[key].some(name => typeof name !== "string")))) throw Error("invalid graph ledger");
    const entries = Object.fromEntries(Object.entries(expectedEntries).map(([host, name]) => {
      const bytes = readNativeFile(relativeRoot + "/" + name);
      return [host, { bytes: bytes.length, sha256: digest(bytes) }];
    }));
    const compiled = names.filter(name => /\.(?:js|css)$/.test(name));
    if (!compiled.some(name => name.endsWith(".js")) || !compiled.some(name => name.endsWith(".css"))) throw Error("missing js or css");
    const rows = compiled.map(name => {
      const target = path.join(root, ...name.split("/"));
      const stat = fs.lstatSync(target);
      if (!stat.isFile() || fs.realpathSync.native(target) !== target) throw Error("invalid output");
      const bytes = fs.readFileSync(target);
      if (bytes.length !== stat.size) throw Error("changed output");
      return { file: name, bytes: bytes.length, sha256: digest(bytes) };
    });
    if (!rows.some(row => row.file.endsWith(".js") && row.bytes > 0) || !rows.some(row => row.file.endsWith(".css") && row.bytes > 0)) throw Error("empty js or css graph");
    return { root, expectedEntries, entries, ledger, rows, receipt: {
      entries, ledgerSha256: digest(ledgerBytes), graphNodes: Object.keys(ledger.graph).length,
      runtimeAssets: ledger.runtimeAssets.length, count: rows.length,
      bytes: rows.reduce((n, row) => n + row.bytes, 0), sha256: digest(JSON.stringify(rows)),
    } };
  } catch {
    // Generated paths and module IDs remain private.
    throw fail("compiled renderer graph or ledger missing, inconsistent or noncanonical: " + relativeRoot);
  }
}
function verifiedRendererProjection(relativeRoot, host, graph, contracts, sparse = false) {
  const root = path.join(product, relativeRoot);
  try {
    if (fs.realpathSync.native(root) !== root || !fs.lstatSync(root).isDirectory()) throw Error("invalid projection");
    const manifestBytes = readNativeFile(relativeRoot + "/" + contracts.RENDERER_MANIFEST);
    const manifest = contracts.loadRendererManifest(root, host);
    const rows = Object.entries(manifest.files);
    // Sparse packaged Desktop deliberately omits shared bytes. The full
    // development and Web projections must each contain every declared file.
    const expected = [contracts.RENDERER_MANIFEST, ...rows.filter(([, item]) => !sparse || !item.shared).map(([name]) => name)].sort();
    if (JSON.stringify(contracts.listRendererFiles(root)) !== JSON.stringify(expected)) throw Error("projection inventory differs");
    let physicalBytes = 0;
    for (const [name, item] of rows) {
      if (sparse && item.shared) continue;
      const file = contracts.rendererAssetFile(root, name, item);
      const bytes = fs.readFileSync(file);
      if (bytes.length !== item.size || contracts.rendererDigest(bytes) !== item.sha256) throw Error("projection digest differs");
      physicalBytes += bytes.length;
      if (!sparse) {
        const graphName = name === manifest.entry ? graph.expectedEntries[host] : name;
        const source = contracts.rendererAssetFile(graph.root, graphName, item);
        const sourceBytes = fs.readFileSync(source);
        if (sourceBytes.length !== item.size || contracts.rendererDigest(sourceBytes) !== item.sha256) throw Error("graph and projection differ");
      }
    }
    const entry = contracts.rendererAssetFile(root, manifest.entry, manifest.files[manifest.entry]);
    const refs = contracts.rendererHtmlReferences(fs.readFileSync(entry, "utf8"));
    if (!refs.module || !refs.firstPaint || refs.files.some(name => !manifest.files[name]?.required)) throw Error("entry reference contract differs");
    return { manifest, manifestBytes, receipt: {
      directory: relativeRoot, host, sparse, manifestSha256: digest(manifestBytes),
      entrySha256: manifest.files[manifest.entry].sha256, entryBytes: manifest.files[manifest.entry].size,
      declared: rows.length, physical: expected.length - 1, physicalBytes,
      required: rows.filter(([, item]) => item.required).length,
      shared: rows.filter(([, item]) => item.shared).length,
    } };
  } catch {
    throw fail("compiled renderer projection or manifest missing, inconsistent or noncanonical: " + relativeRoot);
  }
}
async function verifiedDesktopBuild() {
  const buildInfo = readNativeFile("apps/desktop/out/build-info.json");
  let info;
  try { info = JSON.parse(buildInfo); } catch { throw fail("native build-info is not valid JSON"); }
  if (info.commit !== b || info.version !== bound.version || !Number.isFinite(Date.parse(info.builtAt))) throw fail("build-info does not identify the pinned product");
  // Unchanged native outputs; the dual graph HTML uses the source-root
  // relative name, whereas the actual runtime consumes its full projection.
  const required = ["apps/desktop/out/main/index.js", "apps/desktop/out/main/engine.js", "apps/desktop/out/main/serve.js",
    "apps/desktop/out/preload/index.cjs", "apps/desktop/out/renderer-graph/desktop/src/renderer/desktop.html"];
  const nativeFiles = required.map(relative => {
    const bytes = readNativeFile(relative);
    return { file: relative, bytes: bytes.length, sha256: digest(bytes) };
  });
  const contracts = await loadRendererProofContracts();
  const graph = verifiedRendererGraph("apps/desktop/out/renderer-graph", {
    desktop: "desktop/src/renderer/desktop.html", web: "web/web.html",
  }, contracts);
  const desktop = verifiedRendererProjection("apps/desktop/out/renderer", "desktop", graph, contracts);
  const web = verifiedRendererProjection("apps/web/dist", "web", graph, contracts);
  const packed = verifiedRendererProjection("apps/desktop/dist/renderer", "desktop", graph, contracts, true);
  if (!desktop.manifestBytes.equals(packed.manifestBytes)) throw fail("compiled Desktop projection manifests differ");
  // Match actual shared membership in both directions and hash/size equality.
  // Required flags may legitimately differ between hosts.
  const sharedNames = new Set([...Object.keys(desktop.manifest.files), ...Object.keys(web.manifest.files)]);
  for (const name of sharedNames) {
    const d = desktop.manifest.files[name], w = web.manifest.files[name];
    if (!!d?.shared !== !!w?.shared || (!!d && !!w) !== !!d?.shared ||
        (d?.shared && (d.size !== w.size || d.sha256 !== w.sha256))) throw fail("compiled shared renderer manifest membership or bytes differ");
  }
  return { commit: info.commit, version: info.version, sha256: digest(buildInfo),
    nativeFiles, rendererGraph: graph.receipt,
    projections: { desktop: desktop.receipt, dualWeb: web.receipt, packedDesktop: packed.receipt },
    runtimeProjection: { file: "apps/desktop/out/renderer/desktop.html", bytes: desktop.receipt.entryBytes, sha256: desktop.receipt.entrySha256 },
  };
}
async function verifiedStandaloneWebBuild() {
  const contracts = await loadRendererProofContracts();
  const graph = verifiedRendererGraph("apps/web/out/renderer-graph", { web: "web.html" }, contracts);
  const standalone = verifiedRendererProjection("apps/web/out/standalone", "web", graph, contracts);
  if (standalone.receipt.shared !== 0) throw fail("standalone Web renderer unexpectedly references shared projection files");
  return { source: b, html: graph.entries.web, assets: graph.rows,
    rendererGraph: graph.receipt, projection: standalone.receipt };
}

function readRuntimeReceipt(file){
  if(file!==path.join(own,"electron-runtime.json")||fs.realpathSync.native(file)!==file||
    !fs.lstatSync(file).isFile()||fs.statSync(file).size>8192)throw fail("owned runtime receipt missing or invalid");
  const value=JSON.parse(fs.readFileSync(file,"utf8"));
  const hex=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
  const reason=x=>typeof x==="string"&&/^[a-z0-9-]{1,100}$/.test(x);
  const info=v=>v?.kind==="ready"&&v.electron==="44.9.1"&&v.playwright==="1.65.0"&&Number.isSafeInteger(v.executableBytes)&&v.executableBytes>0&&hex(v.identity)
    ?{kind:v.kind,electron:v.electron,playwright:v.playwright,executableBytes:v.executableBytes,identity:v.identity}:
    ["missing-runtime","missing-dependency","invalid"].includes(v?.kind)&&reason(v.reason)?{kind:v.kind,reason:v.reason}:null;
  const before=info(value.before),after=value.after===undefined?undefined:info(value.after);
  if(value.protocol!==1||!before||after===null||!["incomplete","prepared"].includes(value.result)||
    !["not-run","installed-once","already-materialized-from-owned-cache"].includes(value.installAction)||
    (value.installExit!==undefined&&value.installExit!==null&&!Number.isSafeInteger(value.installExit)))throw fail("owned runtime receipt schema invalid");
  const out={protocol:1,result:value.result,before,installAction:value.installAction,...(after&&{after}),
    ...(value.installExit!==undefined&&{installExit:value.installExit})};
  if(value.result==="incomplete"){if(!reason(value.reason))throw fail("owned runtime failure reason invalid");return {...out,reason:value.reason};}
  const runtime=info(value.runtime);
  if(!runtime||runtime.kind!=="ready"||!after||JSON.stringify(after)!==JSON.stringify(runtime)||
    value.actualVersion!=="44.9.1"||value.versionExit!==0||
    !hex(value.archiveSha256)||!hex(value.binarySha256)||value.memberSha256!==value.binarySha256||
    (value.installAction==="installed-once"&&(before.kind!=="missing-runtime"||value.installExit!==0))||
    (value.installAction==="already-materialized-from-owned-cache"&&before.kind!=="ready")||value.installAction==="not-run")
    throw fail("owned runtime prepared receipt schema invalid");
  return {...out,runtime,archiveSha256:value.archiveSha256,binarySha256:value.binarySha256,
    memberSha256:value.memberSha256,actualVersion:value.actualVersion,versionExit:value.versionExit};
}
async function verifiedNativeRuntime(){
  const prior=report.stages.find(v=>v.name==="electron-runtime"&&v.status==="passed");
  if(!prior)throw fail("owned runtime preparation stage not passed");
  const current=readRuntimeReceipt(path.join(own,"electron-runtime.json"));
  if(JSON.stringify(current)!==JSON.stringify(prior.runtimePreparation))throw fail("owned runtime receipt changed");
  try{return await verifyPreparedRuntime(product,electronCache,current);}
  catch(error){throw fail(error.runtimeReason??"owned native runtime proof changed");}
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
    if(stage.cohort||stage.witness||stage.runtimeReceipt||stage.name==="product-build")record.boundA19Inputs=verifyA19Inputs();
    if(stage.node){record.testSourceSha256=digest(fs.readFileSync(path.join(product,stage.node.file)));if(record.testSourceSha256!==stage.node.hash)throw fail("Node manifest source differs");}
    if (stage.cohort) {
      if (report.vitest !== "3.2.7" ||
          JSON.parse(fs.readFileSync(path.join(product, "node_modules/vitest/package.json"), "utf8")).version !== "3.2.7")
        throw fail("actual pinned Vitest version unverified before test");
      if (fs.existsSync(stage.privateReport) || fs.existsSync(stage.receiptFile))
        throw fail("unexpected previous private test report or receipt");
      record.testSourceSha256 = digest(fs.readFileSync(path.join(product, stage.cohort.file)));
      if(record.testSourceSha256!==stage.cohort.hash)throw fail("bound original unit file changed");

    }
    if(stage.runtimeReceipt){
      if(fs.existsSync(stage.runtimeReceipt))throw fail("unexpected previous runtime receipt");
      record.runtimeBefore=inspectNativeRuntime(product);
    }
    if(stage.name==="product-build")record.nativeRuntime=await verifiedNativeRuntime();
    if(stage.witness){
      const preceding=report.stages.find(v=>v.name==="product-build"&&v.status==="passed");
      record.desktopBuildInfo=await verifiedDesktopBuild();
      if(!preceding||JSON.stringify(preceding.desktopBuildInfo)!==JSON.stringify(record.desktopBuildInfo))throw fail("native test cannot bind unchanged prior current desktop build");
      record.nativeRuntime=await verifiedNativeRuntime();
      if(JSON.stringify(preceding.nativeRuntime)!==JSON.stringify(record.nativeRuntime))throw fail("native runtime differs from prior product build");
      const file=path.join(product,"tests/e2e",stage.witness.file);
      const ordinary=fs.readFileSync(file,"utf8");
      if(fs.existsSync(stage.privateReport)||stage.phaseReceipt&&fs.existsSync(stage.phaseReceipt))throw fail("unexpected previous private browser result");
      record.testSourceSha256=digest(Buffer.from(ordinary));
      if(record.testSourceSha256!==stage.witness.hash)throw fail("bound original user-entry source changed");

    }
    if (!stage.args.every(v=>safeToken(v)||(stage.cohort?.mode==="selected"&&v===selectedPattern(stage.cohort))||(stage.witness?.modeTitle!==undefined&&v===escapeTitle(stage.witness.titles[0])+"$"))) throw fail("unexpected owned command token");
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
          ...(stage.runtimeReceipt && { HUHU_QA_RUNTIME_RECEIPT:stage.runtimeReceipt, HUHU_QA_RUNTIME_SHA:stage.before }),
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
    if (!childError && !exit?.signal && Number.isInteger(exit?.code)) {
      if (!fs.existsSync(supervisorFile)) {
        record.receiptPresence = { supervisor: false, vitest: !!stage.receiptFile && fs.existsSync(stage.receiptFile),
          json: !!stage.privateReport && fs.existsSync(stage.privateReport) };
        throw fail("independent supervisor receipt missing; no case can be certified");
      }
      record.supervisor = readReceipt(supervisorFile, exit);
      if(stage.runtimeReceipt){
        const ownerFile=path.join(own,"electron-runtime-owner.json");
        record.runtimeOwnerReceiptPresent=fs.existsSync(ownerFile);
        if(record.runtimeOwnerReceiptPresent)record.runtimeOwner=readRuntimeOwner(ownerFile,record.supervisor);
        if(exit.code===0&&(!record.runtimeOwner||record.runtimeOwner.outcome!=="child-exit"||
             record.runtimeOwner.exitCode!==0||!record.runtimeOwner.drained||record.runtimeOwner.runtimeClose.state!=="naturally-closed"))
          throw fail("runtime root must prove actual natural owned close before stage success");
      }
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
    if(stage.runtimeReceipt){
      if(!fs.existsSync(stage.runtimeReceipt))throw fail("owned runtime stage receipt absent");
      record.runtimePreparation=readRuntimeReceipt(stage.runtimeReceipt);
      if(JSON.stringify(record.runtimeBefore)!==JSON.stringify(record.runtimePreparation.before))throw fail("read-only runtime inspection changed before guarded process");
      if(exit.code!==0||record.runtimePreparation.result!=="prepared"){
        record.status="failed";record.reason=record.runtimePreparation.reason??"owned runtime preparation exited nonzero";return;
      }
      try{record.nativeRuntime=await verifyPreparedRuntime(product,electronCache,record.runtimePreparation);}
      catch(error){throw fail(error.runtimeReason??"owned native runtime proof unverified");}
      record.status="passed";return;
    }
    if(stage.cohort || stage.witness || stage.node) {
      try {record.tests=stage.cohort?summarizeUnit(stage,exit.code,log,product,b):stage.node?summarizeNode(stage,exit.code,log):summarizeBrowser(stage,exit.code,product,publicDir);}
      catch {record.tests={verdict:"incomplete",reason:"bound original structured test evidence absent or unreadable"};}
      record.status=record.tests.verdict; record.reason=record.tests.reason;
      writePublic(stage.name+"-cases.json",record.tests);
    } else {
      if (exit.code !== 0) {
        if(stage.name==="product-build"){
          record.status="failed";record.reason="original bounded "+stage.name+" exited nonzero";
          try{record.quality=qualityDiagnostics(stage.name,log,product,git(product,"ls-files","-z").split("\u0000").filter(Boolean));}
          catch {record.quality={diagnostics:[{kind:"private-diagnostics-unavailable"}],firstProductError:null};}
          writePublic(stage.name+"-diagnostics.json",record.quality);
          return;
        }
        throw fail("owned setup or git command failed");
      }
      if(stage.name==="product-build"){record.desktopBuildInfo=await verifiedDesktopBuild();record.productBuild=true;}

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
    report.status = complete ? "A19 28 selected and B05 150 ordinary cases, exact unchanged desktop build, two task and three note Linux journeys passed; not whole tickets, A24 or release" : "incomplete";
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
