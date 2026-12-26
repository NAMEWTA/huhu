// Serialized non-release diagnostic. Neither standalone model timings nor instrumented product calls certify the 25ms target.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { platformResources, reason as resourceReason, samplePlatformResources } from "./workbench-admission.mjs";


const e = process.env;
const ref = "refs/heads/qa/workbench-delivery-a12-live-physical-cost-20261225";
const b = "f7d9fd95a88d07b29976e79dd7fbd06c1000259e";
const approved=[".github/workflows/ci.yml",".github/scripts/workbench-admission.mjs",".github/scripts/workbench-owned-command.py",".github/scripts/workbench-platform-probes.mjs",".github/scripts/physical-path-cost.mjs",".github/scripts/run-ordinary-model.mjs",".github/scripts/ordinary-live-proof.c"].sort();
const fixed={
  "physical-path-cost.mjs": "a542b0881cd1280ee4ccf86755ca67d7ecd9c7ca0f0506d05fb73be4e4909536",
  "run-ordinary-model.mjs": "3179466eca607aec605bca8d84c6d4674a45135fe57c1adb97a26cf36b7d0a7c",
  "ordinary-live-proof.c": "b2b3e19508154117e263a454be662703f8d7d0d8693b5574704aa310dcb793dd"
};
const seedSha="3fe4c3c9cf3f52aabd0ea3ffea1d1f433146e36e9ec09abf620e110008570fb7";
const diskSha="6838f187c527f8a461e0232bb4f690e21b56df5aba9018e0ea5959b60935690f";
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
  purpose: "single current-SHA live file/root/source attribution; separate low-level regular-file cost experiment; NEVER a product acceptance",
  product:b, probes:fixed,
  candidate: e.GITHUB_SHA,
  run: e.GITHUB_RUN_ID,
  attempt: e.GITHUB_RUN_ATTEMPT,
  thresholds: { startMemoryGiB: 10, startVolumeGiB: 40, stopMemoryGiB: 3, consecutiveLow: 2,
    stopVolumeGiB: 10, maximumUsedPercent: 85, maximumInodePercent: 90, sampleIntervalMs: 4000 },
  stages: [],
};
let own, publicDir, product, scratch, storeBase, driver;
let verifiedHierarchy, previousOomCounters;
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
  requirePaths(b, e.GITHUB_SHA, approved);
  if(git(qa,"rev-parse","--is-shallow-repository")!=="false")throw fail("full monitored source history unverified");
  report.workflowOnlyPaths = approved;
  report.ancestry = [b, e.GITHUB_SHA];
  report.runner = { release: os.release(), imageOS: e.ImageOS, imageVersion: e.ImageVersion,
    node: process.version, sqlite: process.versions.sqlite };
}
function initDirectory(mode) {
  const base = fs.realpathSync.native(e.RUNNER_TEMP);
  own = path.join(base, `huhu-a12-live-physical-cost-${e.GITHUB_RUN_ID}-${e.GITHUB_RUN_ATTEMPT}`);
  publicDir = path.join(own, "public");
  product = path.join(own, "product");
  scratch = path.join(own, "scratch");
  driver = path.join(scratch,"physical-probes");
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
  e.HUHU_QA_E2_DRIVER_DIR = driver;
  e.npm_config_store_dir = storeBase;
  e.TMPDIR = scratch;
  e.TMP = scratch;
  e.TEMP = scratch;
  checkProduct(null);
}
function checkDriver() {
  if(fs.realpathSync.native(driver)!==driver || JSON.stringify(fs.readdirSync(driver).sort())!==JSON.stringify(Object.keys(fixed).sort()))
    throw fail("diagnostic inventory changed");
  for(const [name,expected] of Object.entries(fixed)){
    const file=path.join(driver,name);
    if(!fs.lstatSync(file).isFile() || fs.realpathSync.native(file)!==file || digest(fs.readFileSync(file))!==expected)
      throw fail("diagnostic file hash or identity differs");
  }
}
function copyDriver(){
  fs.mkdirSync(driver,{mode:0o700});
  for(const [name,expected] of Object.entries(fixed)){
    const src=path.join(qa,".github/scripts",name),data=fs.readFileSync(src);
    if(!fs.lstatSync(src).isFile() || fs.realpathSync.native(src)!==src || digest(data)!==expected)throw fail("pinned QA source differs");
    fs.writeFileSync(path.join(driver,name),data,{flag:"wx",mode:0o600});
  }
  checkDriver();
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
function stages() {
  const items = [
    { name: "create-product", before: null, after: b, args: ["git", "worktree", "add", "--detach", product, b],
      seconds: 120 },
    { name: "pnpm-version", before: b, after: b, args: ["pnpm", "--version"], seconds: 60 },
    { name: "pnpm-store", before: b, after: b, args: ["pnpm", "store", "path", "--store-dir=" + storeBase], seconds: 60 },
    { name: "frozen-install", before: b, after: b,
      args: ["pnpm", "install", "--frozen-lockfile", "--store-dir=" + storeBase], seconds: 40 * 60 },
  ];
  for(const [kind,name,entry] of [["live","live-physical","physical-path-cost.mjs"],["model","native-model","run-ordinary-model.mjs"]]){
    const out=path.join(scratch,name+".json");
    items.push({name,kind,out,before:b,after:b,seconds:12*60,
      args:["node","--import",path.join(product,"packages/vault/node_modules/tsx/dist/loader.mjs"),path.join(driver,entry),product,scratch,out]});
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
const validNumber = (v) => typeof v === "number" && Number.isFinite(v) && v >= 0;
const sourcePaths=["packages/kernel/src/knowledge-access.ts","packages/kernel/src/capabilities/vault.ts","packages/kernel/src/dispatcher.ts","packages/kernel/src/search-path-syntax.ts","packages/kernel/test/search-restricted-fixture.ts","packages/vault/src/index/search.ts","packages/vault/src/index/vault-index.ts","pnpm-lock.yaml"];
const check=(v,message)=>{if(!v)throw fail(message);};
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const exactKeys=(o,keys)=>o&&typeof o==="object"&&!Array.isArray(o)&&eq(Object.keys(o).sort(),[...keys].sort());
const count=(x)=>Number.isSafeInteger(x)&&x>=0;
const checkedSha=(source)=>digest(fs.readFileSync(path.join(product,source)));
function fileCounters(raw){
  check(exactKeys(raw,["native","plain","lstat"]),"physical syscall families differ");
  for(const group of Object.values(raw)){
    check(exactKeys(group,["root","doc","other"]),"physical syscall attribution differs");
    for(const t of Object.values(group))check(exactKeys(t,["calls","ms"])&&count(t.calls)&&validNumber(t.ms)&&(t.calls>0||t.ms===0),"physical timer invalid");
  }
  return raw;
}
function liveResult(r){
  check(r.version===1&&r.product===b&&r.corpusSha256===seedSha&&r.verifiedAudits===45&&r.versions?.node===process.version&&r.versions?.sqlite===process.versions.sqlite&&r.versions?.platform===process.platform&&r.versions?.arch===process.arch,"physical diagnostic identity, corpus or run count differs");
  check(exactKeys(r.sourceSha256,sourcePaths)&&sourcePaths.every(p=>r.sourceSha256[p]===checkedSha(p)),"physical product provenance differs");
  check(r.plan?.size===10000&&eq(r.plan.tiers,[0,1,10,50,100])&&eq(r.plan.queries,["rare","wide","miss"])&&r.plan.warmPerQuery===1&&r.plan.hotPerQuery===3&&r.plan.rows===45&&r.plan.guardVisitsPerRow===30000&&r.plan.allOriginalSourceChecks===true,"new diagnostic cohort differs");
  check(count(r.rootDepth)&&r.rootDepth>0&&count(r.rootByteLength)&&r.rootByteLength>0&&exactKeys(r.relativeShape,["depthMin","depthMax","byteMin","byteMax"])&&Object.values(r.relativeShape).every(count),"unknown diagnostic path shape");
  check(Array.isArray(r.rows)&&r.rows.length===45,"incomplete diagnostic rows");
  const seen=new Set(),families=["native","plain","lstat"],buckets=["root","doc","other"];
  const rows=r.rows.map(row=>{
    const {pct,kind,n,visible,hits,elapsedMs,cpuUs}=row;
    check([0,1,10,50,100].includes(pct)&&["rare","wide","miss"].includes(kind)&&[1,2,3].includes(n)&&visible===100*pct&&hits===(kind==="miss"||visible===0?0:kind==="rare"?1:5),"physical diagnostic row inputs or output count differs");
    const key=[pct,kind,n].join(":");check(!seen.has(key),"duplicate physical row");seen.add(key);
    check(validNumber(elapsedMs)&&elapsedMs>0&&exactKeys(cpuUs,["user","system"])&&Object.values(cpuUs).every(count),"invalid measured diagnostic wall/CPU");
    const files=fileCounters(row.files);check(Array.isArray(row.phases)&&row.phases.length===3,"ranking and both revalidation phases missing");
    const phases=row.phases.map((p,i)=>{
      check(exactKeys(p,["searchCalls","allowed","denied","rejected","searchInclusiveMs","confirmedCases","confirmedInclusiveMs","files"])&&p.searchCalls===10000&&p.allowed===visible&&p.denied===10000-visible&&p.rejected===0&&p.confirmedCases===visible&&validNumber(p.searchInclusiveMs)&&validNumber(p.confirmedInclusiveMs),"fresh per-file decision or source confirmation missing");
      const owned=fileCounters(p.files);check(owned.native.root.calls>=visible&&owned.native.doc.calls>=visible&&owned.lstat.doc.calls>=visible,"actual positive path/root/lstat not observed");
      if(!visible)for(const family of families)for(const bkt of buckets)check(owned[family][bkt].calls===0,"denied scope unexpectedly reached physical proof");
      return {position:i+1,...p};
    });
    for(const family of families)for(const bucket of buckets)
      check(phases.reduce((sum,p)=>sum+p.files[family][bucket].calls,0)<=files[family][bucket].calls,"per-phase operation count exceeds observed total");
    return {pct,kind,n,visible,hits,elapsedMs,cpuUs,files,phases};
  });
  const means=[0,1,10,50,100].map(pct=>{
    const v=rows.filter(x=>x.pct===pct);const mean=(f)=>v.reduce((s,x)=>s+f(x),0)/v.length;
    return {pct,samples:v.length,meanElapsedMs:mean(x=>x.elapsedMs),rootNativeMs:mean(x=>x.files.native.root.ms),docNativeMs:mean(x=>x.files.native.doc.ms),
      lstatDocMs:mean(x=>x.files.lstat.doc.ms),sourceConfirmMs:mean(x=>x.phases.reduce((s,p)=>s+p.confirmedInclusiveMs,0))};
  });
  return {product:b,corpusSha256:seedSha,sourceSha256:r.sourceSha256,versions:{node:process.version,sqlite:process.versions.sqlite,platform:process.platform,arch:process.arch},
    scope:"Actual instrumented dispatcher, 45 warm-phase samples; not acceptance. Source/guard and filesystem timings may overlap.",rootDepth:r.rootDepth,rootByteLength:r.rootByteLength,relativeShape:r.relativeShape,verifiedAudits:r.verifiedAudits,rows,means};
}
function modelResult(r){
  check(r.product===b&&r.seedSha256===seedSha&&r.diskSha256===diskSha&&r.fixtureSourceSha256===checkedSha("packages/kernel/test/search-restricted-fixture.ts")&&r.modelSourceSha256===fixed["ordinary-live-proof.c"]&&r.hostPlatform===process.platform&&r.arch===process.arch&&r.node===process.version&&r.libuv===process.versions.uv&&r.kernel===os.release()&&count(r.rootDepth)&&r.rootDepth>0&&count(r.absoluteRootBytes)&&r.absoluteRootBytes>0,"native model provenance differs");
  const meta={product:b,corpusSha256:seedSha,diskSha256:diskSha,fixtureSourceSha256:r.fixtureSourceSha256,modelSourceSha256:r.modelSourceSha256,platform:process.platform,arch:process.arch,node:process.version,libuv:process.versions.uv,kernel:os.release(),
    compilerVersion:typeof r.compilerVersion==="string"&&/^\d+(?:\.\d+){0,3}$/.test(r.compilerVersion)?r.compilerVersion:null,rootDepth:r.rootDepth,rootByteLength:r.absoluteRootBytes};
  if(r.status==="not-qualified"){
    const fixedReasons=new Set(["native-compiler-or-headers-unavailable","unsupported-or-unavailable-no-link-probe","no-unambiguous-comparison","preflight-metadata-not-equal","fresh-visit-or-metadata-disagreement","native-stage-unavailable","wrong-owned-fixture","name","allocate-name","allocate"]);
    check(Array.isArray(r.reason)&&r.reason.length===2&&fixedReasons.has(r.reason[0])&&(r.reason[1]===null||count(r.reason[1]))&&(r.code===null||Number.isInteger(r.code))&&(r.signal===null||typeof r.signal==="string"&&/^SIG[A-Z0-9]+$/.test(r.signal)),"unqualified model reason unverified");
    return {...meta,status:"not-qualified",reason:r.reason,code:r.code,signal:r.signal};
  }
  const m=r.raw;check(r.status==="measured-model-only"&&m?.docs===10000&&m.preflightMatched===10000&&m.passesPerRun===3&&m.warmPerVariant===1&&m.hotPerVariant===3&&m.rowCount===32&&Array.isArray(m.rows)&&m.rows.length===32,"native model population or runs incomplete");
  const seen=new Set(),positions=new Set();const rows=m.rows.map(row=>{
    const {pct,n,order,warm,variant,fileLookups,rootLookups,metadataLookups,elapsedNs}=row;
    check([1,10,50,100].includes(pct)&&[0,1,2,3].includes(n)&&[1,2].includes(order)&&warm===(n===0)&&["libc-realpath-now","kernel-no-link-now"].includes(variant)&&fileLookups===pct*300&&rootLookups===fileLookups&&metadataLookups===fileLookups&&count(elapsedNs)&&elapsedNs>0,"invalid native model row");
    const key=[pct,n,variant].join(":"),pos=[pct,n,order].join(":");check(!seen.has(key)&&!positions.has(pos),"duplicate model sample or execution order");seen.add(key);positions.add(pos);
    return {pct,n,order,warm,variant,fileLookups,rootLookups,metadataLookups,elapsedNs};
  });
  const groups=[];for(const pct of [1,10,50,100])for(const variant of ["libc-realpath-now","kernel-no-link-now"]){
    const ms=rows.filter(x=>x.pct===pct&&!x.warm&&x.variant===variant).map(x=>x.elapsedNs/1e6).sort((a,b)=>a-b);check(ms.length===3,"missing native trial");
    groups.push({pct,variant,minMs:ms[0],medianMs:ms[1],maxMs:ms[2],allModelSamplesWithin25:ms[2]<=25});}
  check(eq(groups,r.groups),"native model independent recalculation differs");
  return {...meta,status:"measured-model-only",scope:"Native regular-file model; NOT product access, openat2 portability or original 25ms qualification.",preflightMatched:m.preflightMatched,rows,groups};
}
function observeSide(stage,record,exitCode){
  check(path.dirname(stage.out)===scratch&&fs.lstatSync(stage.out).isFile()&&fs.realpathSync.native(stage.out)===stage.out&&fs.statSync(stage.out).size<=4*1024*1024,"private receipt absent or not canonical");
  const bytes=fs.readFileSync(stage.out),value=JSON.parse(bytes);
  const result=stage.kind==="live"?liveResult(value):modelResult(value);
  const qualified=exitCode===0&&(stage.kind==="live"||result.status==="measured-model-only");
  const name=stage.name+"-observations.json";writePublic(name,{...result,rawPrivateSha256:digest(bytes)});
  record.results={observations:name,rawPrivateSha256:digest(bytes),qualified,kind:stage.kind};
  if(stage.kind==="live")record.result={source:b,rows:result.rows.length,perRowVerifiedGuardVisits:30000,means:result.means};
  else record.result={source:b,status:result.status,groups:result.groups??null,reason:result.reason??null};
  return qualified;
}
async function runStage(stage) {
  const record = {
    name: stage.name, before: stage.before, expectedAfter: stage.after,
    kind: stage.kind ?? null, selection: stage.kind==="live"?"45 real unmodified-product dispatcher samples, fresh root and file provenance":stage.kind==="model"?"32 independent native ordinary-file comparisons":null,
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
    if (stage.before && report.lockfile &&
        digest(fs.readFileSync(path.join(product, "pnpm-lock.yaml"))) !== report.lockfile)
      throw fail("frozen product lockfile changed between revisions");
    if (stage.kind) {
      checkDriver();
      if(fs.existsSync(stage.out))throw fail("unexpected previous stage receipt");
    }
    if (!stage.args.every(safeToken)) throw fail("unexpected owned command token");
    preflight = admission(stage.name);
    previous = verifiedSample(preflight);
    sampleRecord(previous, "before");
    if (!initialFloor(previous)) throw fail("immediate resource floor not established");
    const fd = fs.openSync(log, "wx");
    try {
      child = spawn("python3", [path.join(qa, ".github/scripts/workbench-owned-command.py"), ...stage.args], {
        cwd: stage.before ? product : qa,
        env: { ...e, HUHU_QA_STOP_FILE: stopFile, HUHU_QA_SUPERVISOR_FILE: supervisorFile,
          HUHU_QA_SUPERVISOR_PARENT_PID: String(process.pid),
          HUHU_QA_E2_DRIVER_DIR: driver, ...(stage.kind?{NODE_ENV:"production",TSX_DISABLE_CACHE:"1",HOME:scratch,USERPROFILE:scratch,
            XDG_CACHE_HOME:scratch,XDG_CONFIG_HOME:scratch,XDG_DATA_HOME:scratch,XDG_STATE_HOME:scratch}:{}),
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
    record.observedAfter = stage.after;
    if (stage.kind) {
      checkDriver();
      try {
        const qualified=observeSide(stage,record,exit.code);
        record.status=qualified?"passed":"incomplete";
        if(!qualified) {record.reason="owned observation could not be independently qualified";hardStopped=true;}
      } catch(error){record.status="incomplete";record.reason=resourceReason(error);hardStopped=true;}
    } else {
      if (exit.code !== 0) throw fail("owned setup or git command failed");
      if (stage.name === "pnpm-version") {
        if (fs.readFileSync(log, "utf8").trim() !== "12.10.1") throw fail("pinned pnpm version unverified");
        report.pnpm = "12.10.1";
      }
      if (stage.name === "pnpm-store") configureStore(log);
      if (stage.name === "frozen-install") {
        if (!e.HUHU_QA_PNPM_STORE_PATH || !fs.existsSync(path.join(product, "node_modules/.modules.yaml")) ||
            !fs.existsSync(path.join(product, "packages/vault/node_modules/tsx/dist/loader.mjs")))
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
    if (stage.kind && exited && !record.results) {
      try { observeSide(stage,record,null); } catch { /* No trustworthy calibrated receipt is available. */ }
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
    const sample = verifiedSample(initial);
    writePublic("runner-periodic-probe.json", sample);
    if (performance.now() - at > 5000 || !initialFloor(sample)) throw fail("periodic initial resource floor unverified");
    report.status = "initial admission passed; not verification";
  } else {
    if (process.versions.node.split(".")[0] !== "24") throw fail("pinned Node major unverified");
    copyDriver();
    for (const stage of stages()) await runStage(stage);
    if (!hardStopped && !interrupted) checkProduct(b);
    const complete = !hardStopped && !interrupted && report.stages.length === stages().length &&
      report.stages.every((stage) => stage.status === "passed");
    const live=report.stages.find(x=>x.kind==="live")?.result,model=report.stages.find(x=>x.kind==="model")?.result;
    report.comparison={complete:!!(complete&&live?.rows===45&&model?.status==="measured-model-only"),product:b,live:live??null,model:model??null,
      acceptance:"None. This is a diagnostic run, not the fixed uninstrumented dispatcher or a same-SHA release test."};
    report.status=report.comparison.complete?"qualified diagnostics only; A12 product latency NOT accepted":"incomplete physical observations; see per-stage results";
    report.ownedWorktreeDisposition = "ephemeral hosted runner teardown, no other worktree touched";
    if (!report.comparison.complete) process.exitCode = 1;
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
