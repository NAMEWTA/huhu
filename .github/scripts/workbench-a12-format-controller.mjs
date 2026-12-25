// Exact ordinary A12 gate preceding the separate original A/B job.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import {platformResources, reason as resourceReason, samplePlatformResources} from "./workbench-admission.mjs";

const e=process.env;
const ref="refs/heads/qa/workbench-delivery-a12-matched-format-supplier-20261226";
const scope=JSON.parse(fs.readFileSync(new URL("./workbench-a12-format-scope.json",import.meta.url),"utf8"));
const b=scope.product,t=scope.testParent,base=scope.base;
const expectedScopeHash="01a96bf01413868f04b11a39409d9b84a1b7ec6219dd6b59413be0dee0572803";
const approved=[...scope.approvedPaths].sort();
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
    throw fail("pinned exact parent relation unverified");
}
const report={purpose:"exact two-file locked format generation and structural source proof only; not product acceptance",
  product:b,testParent:t,base,candidate:e.GITHUB_SHA,run:e.GITHUB_RUN_ID,attempt:e.GITHUB_RUN_ATTEMPT,scopeSHA256:expectedScopeHash,
  thresholds:{startMemoryGiB:10,startVolumeGiB:40,stopMemoryGiB:3,consecutiveLow:2,stopVolumeGiB:10,maximumUsedPercent:85,maximumInodePercent:90,sampleIntervalMs:4000},
  stages:[],originalPairRanHere:false};
let own,publicDir,product,scratch,storeBase;
let verifiedHierarchy,previousOomCounters;
let hardStopped=false,interrupted=false,stopCurrent;
for(const signal of ["SIGINT","SIGTERM"])process.on(signal,()=>{hardStopped=true;interrupted=true;stopCurrent?.("runner interrupted");});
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
      fs.realpathSync.native(product) !== product || head(product) !== expected || git(product,"show","-s","--format=%T","HEAD")!==scope.trees[expected] || !clean(product))
    throw fail("exact detached product worktree, SHA or clean tree unverified");
}
function validate(){
  if(scope.status!=="BOUND-REVIEWED"||scope.supplierOnly!==true||scope.qaRef!==ref||e.NODE_OPTIONS!=="--max-old-space-size=4096"||
    digest(fs.readFileSync(path.join(qa,".github/scripts/workbench-a12-format-scope.json")))!==expectedScopeHash||
    b!=="888e12f33a56f058bb3d4955b417f1ab4529685e"||t!=="47d30839b47cca1e6c6037c3e6ee86e1065aaabe"||base!=="b1fc440b09eb7c0413239cd607887f9af6c937c8")throw fail("fixed matched-rule scope differs");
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
  parent(e.GITHUB_SHA,b);parent(b,t);parent(t,base);
  requirePaths(b,e.GITHUB_SHA,approved);requirePaths(base,t,[scope.testFile]);requirePaths(t,b,[scope.productFile]);
  for(const rev of [base,t,b])if(git(qa,"show","-s","--format=%T",rev)!==scope.trees[rev]||
      JSON.stringify(git(qa,"show","-s","--format=%P",rev).split(" "))!==JSON.stringify(scope.parents[rev]))throw fail("exact matched-rule product tree or parents differ");
  const names=git(qa,"ls-tree","-r","--name-only",b).split("\n");
  if(JSON.stringify(dependencyInputs(names))!==JSON.stringify(scope.dependencyInputs.map(r=>r.file))||scope.dependencyInputs.length!==44)throw fail("exact dependency input paths differ");
  for(const row of [...scope.dependencyInputs,...scope.formatFiles])if(digest(execFileSync("git",["show",b+":"+row.file],{cwd:qa}))!==row.hash)throw fail("fixed source bytes differ");
  const supplier=path.join(qa,".github/scripts/workbench-a12-format-supplier.mjs");
  if(fs.realpathSync.native(supplier)!==supplier||digest(fs.readFileSync(supplier))!==scope.supplierSHA256)throw fail("fixed supplier bytes differ");
  if(Object.hasOwn(e,"ELECTRON_RENDERER_URL"))throw fail("unexpected external renderer");
  report.runner={release:os.release(),imageOS:e.ImageOS,imageVersion:e.ImageVersion,node:process.version,sqlite:process.versions.sqlite};
}
function initDirectory(mode) {
  const base = fs.realpathSync.native(e.RUNNER_TEMP);
  own = path.join(base, `huhu-a12-format-supplier-${e.GITHUB_RUN_ID}-${e.GITHUB_RUN_ATTEMPT}`);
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
        prior.status !== "initial admission passed; not verification" || prior.scopeSHA256 !== expectedScopeHash || prior.product !== b || prior.testParent !== t)
      throw fail("initial admission record unverified for this run");
    const preflightSample = JSON.parse(fs.readFileSync(path.join(publicDir, "runner-periodic-probe.json"), "utf8"));
    verifiedHierarchy = hierarchy(preflightSample.linuxHierarchy, preflightSample.oomCounters);
    if (!initialFloor(preflightSample)) throw fail("saved initial periodic resource proof unqualified");
    previousOomCounters = preflightSample.oomCounters;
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
// The original driver cannot read the actual kernel cgroup root's absent
// memory limits. Qualify only when independent outer sampling proves each
// non-root controller and both OOM counters, with no disabled/hidden level.
function hierarchy(detail, counters) {
  if (detail?.namespace?.verified !== true ||
      detail.cgroupScope !== "verified process membership through mounted hierarchy root" ||
      !Array.isArray(detail.cgroups) || !detail.cgroups.length)
    throw fail("complete outer cgroup hierarchy not established");
  const rows = detail.cgroups;
  const root = Math.max(...rows.map((row) => row.depth));
  const proof = [];
  if (!Number.isSafeInteger(root) || root < 0) throw fail("invalid outer cgroup depth");
  for (let depth = 0; depth <= root; depth++) {
    const group = rows.filter((row) => row.depth === depth);
    if (depth === root) {
      if (group.length !== 1 || group[0].version !== 2 || group[0].status !== "visible-root-no-limit-files" ||
          !Array.isArray(group[0].absent) || !["memory.high", "memory.max"].every((name) => group[0].absent.includes(name)) ||
          group[0].absent.some((name) => !["memory.high", "memory.max", "memory.current"].includes(name)))
        throw fail("the only absent memory limits must be the actual fully visible root");
      proof.push({ depth, status: group[0].status, absent: group[0].absent });

      continue;
    }
    if (group.length !== 2 || !["oom", "oom_kill"].every((key) => /^\d+$/.test(counters[depth + ":" + key] ?? "")))
      throw fail("non-root cgroup memory or OOM evidence missing");
    for (const name of ["memory.high", "memory.max"]) {
      const row = group.find((entry) => entry.name === name);
      if (!row || row.version !== 2 || !Number.isFinite(row.usedGiB) || row.usedGiB < 0 ||
          !(row.limitGiB === null || (Number.isFinite(row.limitGiB) && row.limitGiB >= 0)))
        throw fail("non-root cgroup limit value not proved");
      proof.push({ depth, name, limitGiB: row.limitGiB });
    }
  }
  if (!/^\d+$/.test(counters.host ?? "")) throw fail("host OOM counter missing");
  return { rootDepth: root, limits: proof };
}
// Reproduce the original driver's mount-selection rule, then verify that
// exact view is the full root view already audited by the outer resource guard.
// A different subtree mount cannot be normalized to a root-only exception.
function proveDriverMount(expected) {
  const read = (file) => fs.readFileSync(file, "utf8").trim();
  const own = read("/proc/self/cgroup").split("\n").find((line) => line.startsWith("0::"))?.slice(3);
  const unescape = (value) => value.replace(/\\(\d{3})/g, (_, octal) => String.fromCharCode(parseInt(octal, 8)));
  if (!own || !own.startsWith("/") || own.split("/").includes(".."))
    throw fail("original driver unified membership is unverified");
  for (const line of read("/proc/self/mountinfo").split("\n")) {
    const [info, tail] = line.split(" - ");
    if (!tail?.startsWith("cgroup2 ")) continue;
    const fields = info.split(" ");
    const root = unescape(fields[3]), mount = unescape(fields[4]);
    const relative = path.posix.relative(root, own);
    if (relative === ".." || relative.startsWith("../")) continue;
    if (root !== "/") throw fail("original driver would select a hidden subtree mount");
    const base = fs.realpathSync.native(mount);
    let current = path.join(base, relative);
    if (!read(path.join(current, "cgroup.procs")).split(/\s+/u).includes(String(process.pid)))
      throw fail("original driver view cannot prove actual process membership");
    let depth = 0;
    for (;;) {
      const row = expected.limits.filter((item) => item.depth === depth);
      if (current === base) {
        if (depth !== expected.rootDepth || row.length !== 1 || !row[0].absent)
          throw fail("original driver selected root does not match outer proof");
        for (const name of row[0].absent) {
          try {
            fs.lstatSync(path.join(current, name));
            throw fail("root memory file absence changed");
          } catch (error) {
            if (error?.code !== "ENOENT") throw error;
          }
        }
        return;
      }
      if (depth >= expected.rootDepth || !/^\d+$/.test(read(path.join(current, "memory.current"))))
        throw fail("original driver would lack a non-root current counter");
      for (const name of ["memory.high", "memory.max"]) {
        const raw = read(path.join(current, name));
        const limit = raw === "max" ? null : /^\d+$/.test(raw) ? Number(BigInt(raw)) / 1024 ** 3 : undefined;
        if (row.find((item) => item.name === name)?.limitGiB !== limit || limit === undefined)
          throw fail("original driver non-root quota differs from outer proof");
      }
      const parent = path.dirname(current);
      if (parent === current) throw fail("original driver hierarchy root unreachable");
      current = parent;
      depth++;
    }
  }
  throw fail("original driver cgroup2 mount missing");
}
function verifiedSample(preflight) {
  const sample = samplePlatformResources(preflight);
  const observed = hierarchy(sample.linuxHierarchy, sample.oomCounters);
  proveDriverMount(observed);
  if (!verifiedHierarchy) verifiedHierarchy = observed;
  if (JSON.stringify(observed) !== JSON.stringify(verifiedHierarchy))
    throw fail("outer cgroup levels or limits changed");
  if (previousOomCounters && !sameOom(previousOomCounters, sample.oomCounters))
    throw fail("native OOM counter changed across stages or tool setup");
  previousOomCounters = sample.oomCounters;
  return sample;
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
const dependencyInputName = name => ["package.json","pnpm-workspace.yaml","pnpm-lock.yaml",".npmrc",".node-version","pnpmfile.cjs",".pnpmfile.cjs"].includes(name) ||
  /^(?:(?:apps|packages|plugins|vendor)\/[^/]+\/package\.json|examples\/plugins\/[^/]+\/package\.json|patches\/[^/]+\.patch)$/.test(name);
const dependencyInputs = names => names.filter(dependencyInputName).sort();
function checkBinding(expected) {
  if(expected!==b)throw fail("unexpected supplier source");
  const names=git(product,"ls-files","-z").split("\0").filter(Boolean);
  if(JSON.stringify(dependencyInputs(names))!==JSON.stringify(scope.dependencyInputs.map(row=>row.file)))throw fail("owned dependency paths differ");
  for(const row of [...scope.dependencyInputs,...scope.formatFiles]){
    const p=path.join(product,row.file);
    if(!fs.lstatSync(p).isFile()||fs.realpathSync.native(p)!==p||digest(fs.readFileSync(p))!==row.hash)throw fail("owned frozen format source differs");
  }
}
function versions(){
  for(const [name,expected] of Object.entries({typescript:scope.typescript,oxfmt:scope.oxfmt})){
    const p=path.join(product,"node_modules",name,"package.json");
    if(JSON.parse(fs.readFileSync(p,"utf8")).version!==expected)throw fail("exact installed quality tool version differs");
  }
  return {typescript:scope.typescript,oxfmt:scope.oxfmt};
}
function stages(){
  const items=[],add=(name,before,after,args,seconds)=>items.push({name,before,after,args,seconds});
  add("create-product",null,b,["git","worktree","add","--detach",product,b],120);
  add("pnpm-version",b,b,["pnpm","--version"],60);
  add("pnpm-store",b,b,["pnpm","store","path","--store-dir="+storeBase],60);
  add("frozen-install",b,b,["pnpm","install","--frozen-lockfile","--store-dir="+storeBase],40*60);
  add("format-supplier",b,b,["node",path.join(qa,".github/scripts/workbench-a12-format-supplier.mjs"),product,path.join(qa,".github/scripts/workbench-a12-format-scope.json"),path.join(own,"format-supplier")],180);
  if(JSON.stringify(items.map(s=>s.name))!==JSON.stringify(scope.stageNames))throw fail("unexpected supplier stage list");
  return items;
}
// Pure receipt predicate, independently controlled. Actual bytes are re-read
// and hashed by the controller after the original supervisor has drained.
export function verifySupplierReceipt(scope,proof,actual,scopeSHA){
  const isHash=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
  const files=[scope.testFile,scope.productFile],keys=o=>Object.keys(o??{}).sort().join("\n");
  if(proof?.protocol!==1||proof.product!==scope.product||proof.tree!==scope.trees[scope.product]||proof.scopeSHA256!==scopeSHA||
    proof.qualifying!==false||proof.parserControls!==5||proof.idempotent!==true||proof.sourceCheckoutUnchanged!==true||
    proof.versions?.node!==scope.node||proof.versions?.typescript!==scope.typescript||proof.versions?.oxfmt!==scope.oxfmt||proof.versions?.binding!==scope.oxfmt||
    keys(proof.files)!==[...files].sort().join("\n")||keys(actual)!==[...files].sort().join("\n")||
    keys(proof.tools)!==["bindingPackageSHA256","cliSHA256","oxfmtPackageSHA256","platformBindingSHA256","typescriptPackageSHA256"].join("\n")||
    !Object.values(proof.tools).every(isHash))return false;
  const expectedStages=["tool-version","before-file-1","before-file-2","before-original-pair","format-only","after-original-pair","format-idempotence","after-idempotent-pair"];
  if(!Array.isArray(proof.stages)||proof.stages.length!==expectedStages.length||!proof.stages.every((s,i)=>
    s.name===expectedStages[i]&&s.exit===(i===1?proof.files[files[0]].oldCheck:i===2?proof.files[files[1]].oldCheck:i===3?1:0)&&
    isHash(s.stdoutSHA256)&&isHash(s.stderrSHA256)&&Number.isSafeInteger(s.stdoutBytes)&&Number.isSafeInteger(s.stderrBytes)&&
    s.stdoutBytes>=0&&s.stdoutBytes<=65536&&s.stderrBytes>=0&&s.stderrBytes<=65536))return false;
  const changed=[];
  for(const f of files){
    const row=proof.files[f],source=scope.formatFiles.find(x=>x.file===f),observed=actual[f];
    if(!row||!source||![0,1].includes(row.oldCheck)||row.oldSHA256!==source.hash||
      row.newSHA256!==observed.sha256||row.newBytes!==observed.bytes||row.blob!==observed.blob||
      !isHash(row.newSHA256)||!Number.isSafeInteger(row.newBytes)||row.newBytes<=0||row.newBytes>source.bytes+65536||
      !/^[a-f0-9]{40}$/.test(row.blob)||!isHash(row.oldAST)||row.oldAST!==row.newAST||!isHash(row.oldComments)||row.oldComments!==row.newComments||
      !isHash(row.oldEmitAST)||row.oldEmitAST!==row.newEmitAST||!isHash(row.oldEmitBytes)||!isHash(row.newEmitBytes)||
      (row.oldSHA256!==row.newSHA256)!==(row.oldCheck===1))return false;
    if(row.oldCheck===1)changed.push(f);
  }
  return changed.length>0&&JSON.stringify(changed)===JSON.stringify(proof.changed);
}
function publishSupplier(){
  const ready=path.join(own,"format-supplier","ready"),receipt=path.join(ready,"receipt.json");
  const walk=(dir,relative="")=>fs.readdirSync(dir,{withFileTypes:true}).flatMap(entry=>{
    const p=path.join(dir,entry.name),rel=relative?relative+"/"+entry.name:entry.name;
    if(entry.isSymbolicLink()||fs.realpathSync.native(p)!==p)throw fail("unexpected supplier link");
    if(entry.isDirectory())return walk(p,rel);
    if(!entry.isFile())throw fail("unexpected supplier member");return [rel];
  }).sort();
  const names=["receipt.json",...scope.formatFiles.filter(r=>r.file!==".oxfmtrc.json").map(r=>"formatted/"+r.file)].sort();
  if(fs.realpathSync.native(ready)!==ready||JSON.stringify(walk(ready))!==JSON.stringify(names)||fs.statSync(receipt).size>65536)throw fail("exact supplier output inventory unverified");
  const proof=JSON.parse(fs.readFileSync(receipt,"utf8")),actual={},data={};
  for(const file of [scope.testFile,scope.productFile]){
    const p=path.join(ready,"formatted",file),source=scope.formatFiles.find(r=>r.file===file);
    if(fs.statSync(p).size>source.bytes+65536)throw fail("supplier output exceeds bound");
    const bytes=fs.readFileSync(p);data[file]=bytes;
    actual[file]={sha256:digest(bytes),bytes:bytes.length,blob:createHash("sha1").update(Buffer.from("blob "+bytes.length+"\0")).update(bytes).digest("hex")};
  }
  if(!verifySupplierReceipt(scope,proof,actual,expectedScopeHash))throw fail("actual format/AST/idempotent supplier receipt failed");
  // Do not upload the formatted bytes until actual resource checks and
  // product clean-tree readback are complete. Only the two allowlisted files.
  for(const [file,bytes] of Object.entries(data)){
    const dest=path.join(publicDir,"formatted",file);
    fs.mkdirSync(path.dirname(dest),{recursive:true,mode:0o700});fs.writeFileSync(dest,bytes,{flag:"wx",mode:0o600});
  }
  writePublic("format-receipt.json",proof);
  return {receiptSHA256:digest(fs.readFileSync(path.join(publicDir,"format-receipt.json"))),files:actual,changed:proof.changed};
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
    selection: stage.name,
    status: "not run", at: new Date().toISOString(),
  };
  report.stages.push(record);
  persist();
  if (hardStopped || interrupted) {
    record.reason = "hard stop or interruption";
    persist();
    return;
  }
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
    if (stage.before) checkBinding(stage.before);
    if(stage.name==="frozen-install"&&fs.existsSync(path.join(product,"node_modules")))throw fail("owned install did not start absent");
    if (!stage.args.every(token=>safeToken(token)||token==="./vendor/*")) throw fail("unexpected owned command token");
    preflight = admission(stage.name);
    previous = verifiedSample(preflight);
    sampleRecord(previous, "before");
    if (!initialFloor(previous)) throw fail("immediate resource floor not established");
    const fd = fs.openSync(log, "wx");
    try {
      child = spawn("python3", [path.join(qa, ".github/scripts/workbench-a12-format-guard.py"), ...stage.args], {
        cwd: stage.before ? product : qa,
        env: { ...e, HUHU_QA_STOP_FILE: stopFile, HUHU_QA_SUPERVISOR_FILE: supervisorFile,
          HUHU_QA_SUPERVISOR_PARENT_PID: String(process.pid),
          HUHU_QA_STAGE_NAME: stage.name, HUHU_RESTRICTED_PERF: "",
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
        const current = verifiedSample(preflight);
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
    record.wallMs = performance.now() - started;
    clearTimeout(timer);
    clearTimeout(killTimer);
    record.exit = exit ?? null;
    if (!childError && !exit?.signal && Number.isInteger(exit?.code))
      record.supervisor = readReceipt(supervisorFile, exit);
    const final = verifiedSample(preflight);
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
    checkBinding(stage.after);
    record.observedAfter = stage.after;
    if (exit.code !== 0) throw fail("owned setup or supplier failed");
    if (stage.name === "pnpm-version") {
      if (fs.readFileSync(log,"utf8").trim() !== scope.pnpm) throw fail("pinned pnpm version unverified");
      report.pnpm=scope.pnpm;
    }
    if(stage.name==="pnpm-store")configureStore(log);
    if(stage.name==="frozen-install"){
      if(!e.HUHU_QA_PNPM_STORE_PATH||!fs.existsSync(path.join(product,"node_modules/.modules.yaml")))throw fail("actual independent owned frozen install unverified");
      report.tools=versions();
    }
    if(stage.name==="format-supplier")record.supplier=publishSupplier();
    record.status="passed";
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
}try {
  validate();
  const mode=process.argv[2];if(mode!=="--preflight"&&mode!=="--run")throw fail("unexpected QA entry");
  initDirectory(mode);
  if(mode==="--preflight"){
    const initial=admission("runner"),at=performance.now(),sample=verifiedSample(initial);
    writePublic("runner-periodic-probe.json",sample);
    if(performance.now()-at>5000||!initialFloor(sample))throw fail("periodic initial resource floor unverified");
    report.status="initial admission passed; not verification";
  }else{
    if(process.versions.node!==scope.node)throw fail("exact Node version differs");
    for(const stage of stages())await runStage(stage);
    if(!hardStopped&&!interrupted)checkProduct(b);
    const complete=!hardStopped&&!interrupted&&report.stages.length===stages().length&&report.stages.every(s=>s.status==="passed");
    report.formatSupplierSucceeded=complete;
    report.status=complete?"actual exact format supplier generated; immutable product still unqualified":"incomplete format supplier";
    report.productAndScopeOnly=true;report.ordinary43Rerun=false;report.original49Qualified=false;report.originalPerformanceQualified=false;report.release=false;
    if(!complete)process.exitCode=1;
  }
}catch(error){report.status="blocked";report.reason=resourceReason(error);console.error(report.reason);process.exitCode=1;}
finally{if(publicDir){try{persist();}catch{process.exitCode=1;}}}
