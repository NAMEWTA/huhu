// Scoped, disposable Linux QA; exact historical Web Notes E1 plus passive original worker clock witness, no E2 or final acceptance.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { platformResources, reason as resourceReason, samplePlatformResources } from "./workbench-admission.mjs";
import { instrument, e1Report } from "./workbench-a01-legacy-summary.mjs";

const e = process.env;
const ref = "refs/heads/qa/workbench-delivery-a01-e1-owned-worker-r4-2-1-20261225";
const b="81ed9dc1d9374d785c8d5ae99cd5cb6b9af5c0e1";
const baseline="f5f3dffdc50ebf0f5f20c0ab55171cbfc08716b5";
const historicalApproved = [
  ".github/workflows/ci.yml",
  ".github/scripts/workbench-admission.mjs",
  ".github/scripts/workbench-owned-command.py",
  ".github/scripts/workbench-platform-probes.mjs",
  ".github/scripts/workbench-a01-legacy-summary.mjs",
].sort();
const witnessPath=".github/scripts/a01-e1-clock-witness";
const witnessFiles={".github/scripts/a01-e1-clock-witness/driver-manifest.json":"3cba3df191ca270ec98c0dc456fcd8b6dce5def66109310d5b791257889e622e",".github/scripts/a01-e1-clock-witness/driver/assets.mjs":"4a86cf417bda2ad13e02e0bb6c215dd8674a88f52e5ff5de2da1b23b77ddbda9",".github/scripts/a01-e1-clock-witness/driver/common.mjs":"502d289fd843b2aed5f42fbd64c090f3d7947f2851b61a4321b464d67ee4f2ed",".github/scripts/a01-e1-clock-witness/driver/hosts.mjs":"14096e2b74e395b73cb8cc7b04e7c1c5c6503cf4505ef4e363136139341f123e",".github/scripts/a01-e1-clock-witness/driver/original-worker-clock.mjs":"1369548e40d9a56152e46f21ca72c4102b26e935001afabbc47dda5e84469308",".github/scripts/a01-e1-clock-witness/driver/original-worker-clock.test.mjs":"ce1a8a538bd0f1c1f82eeeaba4dd7c0088487090778fd2a4a0d8233ce5fce945",".github/scripts/a01-e1-clock-witness/driver/owned-linux-memory.mjs":"cc1a9193ebbcb92997f0a335db1c5eb1dbe9b8e3af0477839cce6ce3e0448226",".github/scripts/a01-e1-clock-witness/driver/passive-worker-protocol.mjs":"0511b437fb4d5f351ed334494413711a33692fddce1a1ee9a93b4bfe988e5282",".github/scripts/a01-e1-clock-witness/driver/scoped-worker-custody.mjs":"ae0fc062b3809951b0b49b54e584c2cb5e999ebea5531c52a759a988f368efb4",".github/scripts/a01-e1-clock-witness/driver/scoped-worker-custody.test.mjs":"1e4ebb5288924d7fbc7953962bd65f2917f62423d6411a8e3c9246ca03475695",".github/scripts/a01-e1-clock-witness/driver/trace.mjs":"a6af07d8ccbb62d0d3d9e5d47523bab970205c5a4cb90346091b425017d20773",".github/scripts/a01-e1-clock-witness/materialize-e1-clock.mjs":"a5e2de635a2db6661565e08f4150abf9ccf492378ec12e5c5b568ec46be5e769"};
const pinnedAdditional={".github/scripts/workbench-a01-legacy-summary.mjs":"1f78c80c1920dbb27ab91f0e03f3a417bb3dba9f18ce9b52d7393219186ad60e",".github/scripts/workbench-admission.mjs":"d16d04c469c68f39ea14648e0e3862decaacb83090783bb43c3beb8c7ee2f8f0",".github/scripts/workbench-owned-command.py":"e0bf9e58c7132769921a941cf8c2db7fbe4c70c2234182e4a04cfc17c04fe17b"};
const approved=[...historicalApproved,...Object.keys(witnessFiles)].sort();
const handoff="f7ca63fd7fcd8fcba3fb8c2f4ab2da3f77df1551";
const source={"folder":"e1-calibrated","source":"e2b67e11a11b1a745145b4e68b2e136a295342cf","names":["assets.mjs","common.mjs","hosts.mjs","idle.mjs","interactions.mjs","measure-e1.mjs","original-worker-clock.mjs","original-worker-clock.test.mjs","owned-linux-memory.mjs","passive-worker-protocol.mjs","renderer-build.mjs","renderer-build.test.mjs","run.mjs","scoped-worker-custody.mjs","scoped-worker-custody.test.mjs","states.mjs","trace.mjs","worker-response.mjs","worker-response.test.mjs"],"sha":"6f6264a723e59632396df3110c41cc05833b086fd3d26926c7d4e52b11d88825","runtime":"c4dd31a352660a2c8cca3d3f3a87718e3eb31d810c0304b847b5903e342dee5a"};
const originalDriverNames=["assets.mjs","common.mjs","hosts.mjs","idle.mjs","interactions.mjs","measure-e1.mjs","renderer-build.mjs","renderer-build.test.mjs","run.mjs","states.mjs","trace.mjs","worker-response.mjs","worker-response.test.mjs"];
const driverRoot=".agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/reproduction";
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
  purpose:"one original historical Web Notes E1 with passive original worker clock witness; unchanged original qualification, no E2 or cross-host performance comparison",
  oldDriver:handoff,calibratedDriver:source.source,derivedDriver:source.sha,productSource:b,baseline,
  candidate: e.GITHUB_SHA,
  run: e.GITHUB_RUN_ID,
  attempt: e.GITHUB_RUN_ATTEMPT,
  thresholds: { startMemoryGiB: 10, startVolumeGiB: 40, stopMemoryGiB: 3, consecutiveLow: 2,
    stopVolumeGiB: 10, maximumUsedPercent: 85, maximumInodePercent: 90, sampleIntervalMs: 4000 },
  stages: [],
};
let own, publicDir, product, scratch, storeBase;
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
  parent(e.GITHUB_SHA,b);requirePaths(b,e.GITHUB_SHA,approved);
  const oldQa="e5e7bf05ed870f7b3c3e55bfa228c57502a37977",probe="e13-assets-d7";
  parent(oldQa,b);requirePaths(b,oldQa,historicalApproved);
  const priorQa="2f5bd9930ad4e0991b3de63c51df1887f2909cae";
  parent(priorQa,b);requirePaths(b,priorQa,historicalApproved);
  if(git(qa,"show","-s","--format=%T",priorQa)!=="945c57f2dba33548936b519795b7350fb45ec159")throw fail("prior official QA tree differs");
  const lastQa="25c19988fbd833493c854f217ca9fced95c759f7";parent(lastQa,b);if(git(qa,"show","-s","--format=%T",lastQa)!=="8bc7db79e874b19f914b51f9c97fee7698568aab")throw fail("last official original clock tree differs");
  for(const [name,expected] of Object.entries({...witnessFiles,...pinnedAdditional})) {
    const file=path.join(qa,name);
    if(!fs.lstatSync(file).isFile()||fs.realpathSync.native(file)!==file||digest(fs.readFileSync(file))!==expected)
      throw fail("exact pinned witness/summary/guard asset differs");
  }
  parent("5dd4a7863d631f4c9d136e0dfa157d29aae08056",handoff);
  parent("126d9ebb3d02d3928f955ebf446058309c73427c","5dd4a7863d631f4c9d136e0dfa157d29aae08056");
  parent(source.source,"126d9ebb3d02d3928f955ebf446058309c73427c");
  requirePaths(handoff,source.source,["assets.mjs","common.mjs","worker-response.mjs","worker-response.test.mjs"].map(n=>driverRoot+"/"+probe+"/"+n));
  if(git(qa,"show","-s","--format=%T",source.source)!=="42de4ba4e4946aff583e376969853e4e904a6bb1")throw fail("calibrated source tree differs");
  report.historicalEvidence={old:{run:"51708986853",qa:oldQa,zipSha256:"2b170fa9c72a880a608e540888dba9eb319b3d4056e2460e4eff6fb29609a803"},pair:{run:"51717695773",qa:priorQa,zipSha256:"c241b5169d20ac4b7f2fd36241a5545c79d94e72bbf23ff1df6b3e4968b38383"},scope:"prior hosts only; not paired with this sample"};
  if(git(qa,"rev-parse","--is-shallow-repository")!=="false" || git(qa,"show","-s","--format=%T",b)!=="00d55d803d3b2d75d10ca13655785cd0faf0c598" || git(qa,"cat-file","-t",handoff)!=="commit" || git(qa,"diff","--name-only",b,baseline,"--",".",":(exclude).agents/"))throw fail("exact historical product and equivalent calibration base unverified");
  const files=git(qa,"ls-tree",source.source+":"+driverRoot+"/e13-assets-d7").split("\n").map(row=>{const match=/^100644 blob [a-f0-9]{40}\t([a-z0-9.-]+\.mjs)$/.exec(row);if(!match)throw fail("non-regular historical driver item");return match[1];}).sort();
  if(JSON.stringify(files)!==JSON.stringify(originalDriverNames))throw fail("exact original driver inventory differs");
  report.workflowOnlyPaths=approved;report.ancestry=[b,e.GITHUB_SHA];
  report.runner = { release: os.release(), imageOS: e.ImageOS, imageVersion: e.ImageVersion,
    node: process.version, sqlite: process.versions.sqlite };
}
function initDirectory(mode) {
  const base = fs.realpathSync.native(e.RUNNER_TEMP);
  own = path.join(base, `huhu-a01-e1-original-clock-${e.GITHUB_RUN_ID}-${e.GITHUB_RUN_ATTEMPT}`);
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
  e.PLAYWRIGHT_BROWSERS_PATH=path.join(own,"browsers");
  for(const [name,sub] of Object.entries({XDG_CACHE_HOME:"xdg-cache",PNPM_HOME:"pnpm-home",COREPACK_HOME:"corepack",ELECTRON_CACHE:"electron",ELECTRON_BUILDER_CACHE:"electron-builder",npm_config_cache:"npm-cache"})){
    e[name]=path.join(own,sub);if(mode==="--run")fs.mkdirSync(e[name],{mode:0o700});
  }
  checkProduct(null);
}
function checkDriver(){
  const dir=path.join(scratch,source.folder);
  const names=fs.readdirSync(dir).filter(n=>n.endsWith(".mjs")).sort();
  if(fs.realpathSync.native(dir)!==dir||JSON.stringify(names)!==JSON.stringify(source.names))
    throw fail("derived witness driver inventory changed");
  const hashes=Object.fromEntries(names.map(n=>{
    const f=path.join(dir,n);
    if(!fs.lstatSync(f).isFile()||fs.realpathSync.native(f)!==f)throw fail("derived driver file changed");
    return [n,digest(fs.readFileSync(f))];
  }));
  if(digest(JSON.stringify(hashes))!==source.sha)throw fail("derived driver content differs");
  return {[source.folder]:{hashes,sha256:source.sha,runtime:source.runtime}};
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
    { name: "materialize-clock-driver", before: null, after: null,
      args: ["node", path.join(qa,witnessPath,"materialize-e1-clock.mjs"),qa,scratch], seconds: 120 },
    { name: "create-product", before: null, after: b, args: ["git", "worktree", "add", "--detach", product, b],
      seconds: 120 },
    { name: "pnpm-version", before: b, after: b, args: ["pnpm", "--version"], seconds: 60 },
    { name: "pnpm-store", before: b, after: b, args: ["pnpm", "store", "path", "--store-dir=" + storeBase], seconds: 60 },
    { name: "frozen-install", before: b, after: b,
      args: ["pnpm", "install", "--frozen-lockfile", "--store-dir=" + storeBase], seconds: 40 * 60 },
  ];
  const step=(name,args,seconds,needs=[],probe)=>items.push({name,args,seconds,needs,probe,before:b,after:b});
  const newProbe=path.join(scratch,source.folder);
  const unit=(name,file)=>step(name,["node","--test","--test-reporter=tap","--test-concurrency=1",file],180,[],"instrument");
  unit("instrument-renderer",path.join(newProbe,"renderer-build.test.mjs"));
  unit("instrument-worker",path.join(newProbe,"worker-response.test.mjs"));
  unit("instrument-clock",path.join(newProbe,"original-worker-clock.test.mjs"));
  unit("instrument-custody",path.join(newProbe,"scoped-worker-custody.test.mjs"));
  step("legacy-build",["pnpm","build"],45*60,["frozen-install","instrument-renderer","instrument-worker","instrument-clock","instrument-custody"]);
  step("chromium",["pnpm","exec","playwright","install","chromium"],25*60,["legacy-build"]);
  const original=(name,folder)=>step(name,["node",path.join(folder,"run.mjs"),"--root",product,"--mode","diagnostic","--suite","assets","--host","web","--case","notes","--runs","1","--power","unknown","--load","unknown","--hz","unknown","--tier","L1"],15*60,["instrument-renderer","instrument-worker","instrument-clock","instrument-custody","legacy-build","chromium"],"web-notes");
  original("original-clock-web-notes",newProbe);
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
    selection:stage.probe??null,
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
    const instrumentSource = source;
    if(stage.probe){checkDriver();if(stage.probe==="web-notes"&&fs.existsSync(path.join(scratch,instrumentSource.folder,"results")))throw fail("stale Web Notes result for this instrument");}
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
    if(stage.probe){
      checkDriver();
      let v;
      try{v=stage.probe==="instrument"?instrument(stage,log,exit.code):e1Report(path.join(scratch,instrumentSource.folder),b,exit.code,instrumentSource,digest(product));}
      catch{v={ok:false,unverified:true,reason:"original structured evidence/driver resource qualification absent or incomplete"};}
      record.status=v.ok?"passed":"incomplete";record.reason=v.ok?null:(v.reason??"original probe incomplete");record.results=v;writePublic(stage.name+"-observation.json",v);
      if((v.unverified&&stage.probe!=="instrument")||v.retainedScratch||v.supervisorLost||v.stop||v.cleanup===false)throw fail("original probe cleanup, resource or supervision unresolved");
    }else{
      if(exit.code!==0){if(["legacy-build","chromium"].includes(stage.name)){record.status="failed";record.reason="original setup stage returned nonzero";return;}throw fail("owned setup command failed");}
      if(stage.name==="materialize-clock-driver"){report.drivers=checkDriver();report.driverSources=[source.source];}
      if(stage.name==="legacy-build"){const info=JSON.parse(fs.readFileSync(path.join(product,"apps/desktop/out/build-info.json"),"utf8"));if(info.version!=="0.0.23"||info.commit!==b)throw fail("old build identifies another product");record.version=info.version;record.builtCommit=info.commit;}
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
    for (const stage of stages()) await runStage(stage);
    if (!hardStopped && !interrupted) checkProduct(b);
    const fresh=report.stages.find(s=>s.name==="original-clock-web-notes"), observed=fresh?.results;
    const originalQualified=!hardStopped&&!interrupted&&report.stages.length===stages().length&&report.stages.every(s=>s.status==="passed")&&
      !!observed?.sameBuild&&observed.driverHash===source.runtime&&observed.eligible===true&&observed.metric!==null;
    report.comparison={
      source:source.source,derivedSource:source.sha,actualOriginalWebNotesObservation:fresh?.status??"not run",
      actualOriginalDriverRuntimeMatches:observed?.driverHash===source.runtime,originalStrictMetricQualified:originalQualified,
      nativeClockWitnesses:(observed?.coverage?.offDocument??[]).map(row=>row.originalClockWitness).filter(Boolean),
      priorSameMachineComparison:false,
      qualification:"one exploratory measurement on the exact original product; native clock witness cannot replace the original worker receipt or qualify any missing metric"
    };
    report.status=originalQualified?"one original clock witnessed E1 sample passed unchanged worker gate; not A01-wide acceptance":"incomplete strict original E1 worker measurement (diagnostic clock recorded when available)";
    report.ownedWorktreeDisposition = "ephemeral hosted runner teardown, no other worktree touched";
    if (!originalQualified) process.exitCode = 1;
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
