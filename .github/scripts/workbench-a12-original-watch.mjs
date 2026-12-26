// Exact correctness gates, original uninstrumented 2k then separate diagnostic on the same admitted host; no opt-in or release.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { platformResources, reason as resourceReason, samplePlatformResources } from "./workbench-admission.mjs";
import { envelope, qualifyWatch } from "./workbench-a12-watch-summary.mjs";

const e = process.env;
const ref = "refs/heads/qa/workbench-delivery-a12-joint-original-r1-20261226";
const b="7d43c621c56014a6c293248b75b13f67d6fba7df";
const productTree="d8a17a907e6680775840a0b2438ef5daf82c89f6";
const expectedLockfile="1af6ff021f9a7cc0d806a3e9c3fdfb2238ca1e66760c41997333a7221abe83a2";
const expectedVersioningManifest="5b7c1f4ddd1b3b9c4f8fbb0e156d7ba289e6db4b2dbf31ea0493b67d7007350c";
const requiredInput={
  inputSha256:"bceef959af1776977b9f474502b5cd2eeee9fcde2f0361349621678a6018ba2e",
  seedDiskSha256:"72e68a58b99ee567d36b822939a6c1708922e6ca1705995b4a9297360560e5a9",
  burstDiskSha256:"1f31acfaf33fc97998b292adfe4b520d34bab238e922beb70c6dd8248602cdc1"
};
const pinnedFiles = {".github/scripts/workbench-a12-watch-summary.mjs":"e54e2575db692b39a88b3c3e5d61482d95eaa0da04ec511ec475e07603d45ddf",".github/scripts/workbench-admission.mjs":"758dff97005e4742b90275ce2cc61450e20765eaa80db27c7b1b70556a777fb8"};
const approved=[".github/scripts/workbench-a12-e2-summary.mjs",".github/scripts/workbench-a12-matched-precontrol-guard.py",".github/scripts/workbench-a12-matched-precontrol-report.mjs",".github/scripts/workbench-a12-matched-precontrol.mjs",".github/scripts/workbench-a12-matched-scope.json",".github/scripts/workbench-a12-original-watch-guard.py",".github/scripts/workbench-a12-original-watch.mjs",".github/scripts/workbench-a12-renewal-precontrol-guard.py",".github/scripts/workbench-a12-renewal-precontrol-report.mjs",".github/scripts/workbench-a12-renewal-precontrol.mjs",".github/scripts/workbench-a12-renewal-scope.json",".github/scripts/workbench-a12-report.mjs",".github/scripts/workbench-a12-watch-summary.mjs",".github/scripts/workbench-admission.mjs",".github/scripts/workbench-owned-command.py",".github/scripts/workbench-platform-probes.mjs",".github/workflows/ci.yml"];
const dependencies=[{"file":".node-version","hash":"68ca3fba3b7e864770cb61aeb306d4bd4354b68ab4dd38450860c5d823e42a53"},{"file":"apps/cli/package.json","hash":"4427902b12cccb55c44e71958d621f0f59915572f423ef303770cfde0407a717"},{"file":"apps/desktop/package.json","hash":"3a3c2ab641fb208592f1638bdfcd51f563749d12813c98295d6e440393375705"},{"file":"apps/engine/package.json","hash":"aee3c654be6b3e1f7be8bc8b04f8b1e86d0e71311898f38a070d723293c64a45"},{"file":"apps/server/package.json","hash":"3b552e01f14900c4edc4f4d764aa3758fb587e9b349f24724d8e8712c408f699"},{"file":"apps/web/package.json","hash":"93cf9c241bba25872c7d312fe4b519f287060fa8556f35084b34a4a7dd31d76c"},{"file":"package.json","hash":"ce9548a9bdcaba097ca322f116edff7ab1bc95fabfd0e7eadd5a64d6770dea25"},{"file":"packages/contracts/package.json","hash":"c5b2ddce026d0022419a0aa39dcba63327f545d69f7fb31bfc3531f1c15fa37c"},{"file":"packages/editor/package.json","hash":"616b99fe2d990e2318c4ad8bb145c699722cc680d7cc9581d3aec3726ffdb5c8"},{"file":"packages/herdr-client/package.json","hash":"aba116d280eee235f7881a34b295e970a65f36f04418d1284ce6325599ae55f4"},{"file":"packages/kernel/package.json","hash":"79548abe7dfc68976b82648625562063ab1445135cbd0b0e8f9835a619fc27ad"},{"file":"packages/ui/package.json","hash":"175cf6b286ef18bcb7106ab5dacf6d9b2ac20f4c951afd41f8e7935c578e6a42"},{"file":"packages/vault/package.json","hash":"a82f45a1526362a2f8f3e5c43e0dd2e89e657eaf4bfbbf453ec7c6c9073cead0"},{"file":"packages/workbench-app/package.json","hash":"03b90844411712a67ae31b73f7b3526f6440e78f3c2a63b263a0f4265c2909e1"},{"file":"packages/workbench/package.json","hash":"a815b081b97b11e09195d8ce3efc78b27f3492579f7991a55e4f83dd08ad56ad"},{"file":"patches/@handlewithcare%2Fremark-prosemirror@0.1.5.patch","hash":"a6b60cc8640e04973be2c8123e0dbd73156b54388a57cd2b76191c2fd8ac2865"},{"file":"patches/@lingui%2Fcore@6.5.0.patch","hash":"126db40cb2224e90abf5f063d3aa005eb1bc84796d77216d5a9e52d5cd28a656"},{"file":"patches/@pierre%2Ftrees@1.0.0-beta.4.patch","hash":"2a1d0187dc55d3b066f106d145841de19640ef2417d331d3ca808ec8ac91d9fc"},{"file":"patches/@radix-ui__react-tooltip@1.2.8.patch","hash":"782d82d9e8abae7307ad4b4ab18b1680d374a2ff86f4aaa0a7a1528db1406693"},{"file":"patches/@tiptap%2Fcore@3.22.3.patch","hash":"619667101b0d5793ac96648288bb6c4b64be7916a816b733f973275dba62119d"},{"file":"patches/@tiptap%2Fextension-drag-handle@3.22.3.patch","hash":"1b9619bc7312665109e19145213057775714cfb21879fb32ab1237fbfbffcdc5"},{"file":"patches/@tiptap%2Fy-tiptap@3.0.3.patch","hash":"cf143fe8d2092247ec0d3e596841b684f9f84e37d0eff4a1b45eb89f1e791c43"},{"file":"patches/cmdk@1.1.1.patch","hash":"b06bc76a3813cc8142d7f75f85020a8ebff65a0ee84fac816da25986da6aa2a1"},{"file":"patches/pdfjs-dist@6.3.289.patch","hash":"424fde648e16c965ce45c55bdda49ecb3a4aa992c856900714c841c3f13f8415"},{"file":"patches/prosemirror-view@1.41.8.patch","hash":"d462fc3d252f64b879f0d1f951928c11629c14d84da3912015ae5b4d4cf45271"},{"file":"patches/react-aria@3.53.1.patch","hash":"f6e4186dcdcdbcf3a885f4db5f012ca4ec0332d98c7e0e89a927b55740cd8ad1"},{"file":"patches/react-medium-image-zoom@5.4.3.patch","hash":"d59ed459a6ae570e843d0829f844dde24c0697b883351b198034f47606766517"},{"file":"patches/ssh2@1.17.0.patch","hash":"40faf1f9cf66454e88cc3acc7e842a5f82acbace4255fd39b3171fe5997ec56e"},{"file":"patches/y-indexeddb@9.0.12.patch","hash":"bc95fab9af70f704280673eafabcb5a40cc180fd5122d62e6c44cac2f7076245"},{"file":"plugins/automations/package.json","hash":"3eeb0a205986cf4a3b77128fdb0024f078411408cec2a731772098a49be2da3b"},{"file":"plugins/homecli/package.json","hash":"4addf4969c333c29cc5e1ca49003a580796addf622378d4f079f3aafb7de3ff0"},{"file":"plugins/ledger/package.json","hash":"ae1a63aba3b26174241048b4aedb14de93c066e792210a3c90bf676250124a83"},{"file":"plugins/mail/package.json","hash":"996153add080af4154dd82656a58b7038de996349a94d8a0aa9f8d2687808690"},{"file":"plugins/mcp/package.json","hash":"07ea83acac15bf57a506c554d9ae2cf3e3a46e93fa1a3115a9cc162ec0bc7b47"},{"file":"plugins/notes/package.json","hash":"738153c2ecd6c885606292dad79eba15b49bf1096f38efabf6cfe0a2bf0a774f"},{"file":"plugins/safe/package.json","hash":"5f8233aece302880c53693373ac958cf6e28dc4a41c12e8e8bef9db54529de2e"},{"file":"plugins/ssh/package.json","hash":"7c04b161fd246c3cdafe6d450e55878eaafe7ebf3cfcf4d42b30e121812d2299"},{"file":"plugins/tasks/package.json","hash":"c0e16e87a8b907e79b810bece601c07be38b82d7d2b6937279e950aeb917bbd4"},{"file":"plugins/versioning/package.json","hash":"3c257f738c9ea01d2ec987065e38397cf8acf656973a7c1f378174b7801098f1"},{"file":"pnpm-lock.yaml","hash":"1af6ff021f9a7cc0d806a3e9c3fdfb2238ca1e66760c41997333a7221abe83a2"},{"file":"pnpm-workspace.yaml","hash":"f9e632d44c0311ff3317975488f9492496bf53029390315412d261b040404985"},{"file":"vendor/cordis/package.json","hash":"40e21346f493718059fbdce21feb2d97213675a5cc95bf901f4a479f5a81d1c5"},{"file":"vendor/cosmokit/package.json","hash":"b62a61317f2a5ce0207226f1ee89543b22c6434b73f006c4daabcb019a55ca74"},{"file":"vendor/timer/package.json","hash":"a6234146e48f78da4a9034d1e88654bc5954c0b1dac35cfa291e96124f9137f2"}];
const handoff = "cfc7c7ba3ddb0343b71a38b2c654ff1874086507";
const handoffRef = "refs/remotes/origin/handoff/workbench-delivery-2026-12-25";
const driverPath = ".agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/reproduction/e2";
const driverNames = ["browser.mjs", "editor.mjs", "engine.mjs", "external.mjs", "observations.mjs",
  "packages.mjs", "restricted.mjs", "run.mjs", "search.mjs", "sftp-entry.mjs", "worker.mjs"];
const driverSha256 = "ba5c052f88a3b5b6ef2eae9caa99ebb6dd24a6f8b360117506bc56d0df22f2ac";
const driverBudget = { kind: "explicit-per-run", ramStartGiB: 10, ramStopGiB: 3,
  diskStartGiB: 40, diskStopGiB: 10, diskUsedMax: 0.85, inodeUsedMax: 0.9 };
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
const report = {
  purpose: "original strictly uninstrumented 10k seed/2k watcher; no paired diagnosis or release",
  handoff, driverSha256,
  product: b, priorOriginal:{run:"51719094206",sha256:"943a1d2f8b90d7a4401d4285c96e3e9f608582b20bbf8d809997418411deb4ce",input:requiredInput},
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
    e.NODE_OPTIONS!=="--max-old-space-size=4096" || e.GITHUB_ACTIONS !== "true" || e.GITHUB_EVENT_NAME !== "push" || e.GITHUB_REF !== ref ||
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
  for (const row of [{"commit":"b1fc440b09eb7c0413239cd607887f9af6c937c8","tree":"63c501374e788015464753014173ee8a0ff72963","parents":["da9062402376a62cab88143e3ac59fcdab4de27c","a08d4acaea476232f3c70d72b80a13caf2e5a0a0"]},{"commit":"47d30839b47cca1e6c6037c3e6ee86e1065aaabe","tree":"563bb1552d4ee760c0da43aa5c633ecd3b899516","parents":["b1fc440b09eb7c0413239cd607887f9af6c937c8"]},{"commit":"888e12f33a56f058bb3d4955b417f1ab4529685e","tree":"8007c4c4149939dcbdb33e4288168913da54fa90","parents":["47d30839b47cca1e6c6037c3e6ee86e1065aaabe"]},{"commit":"d2f83f84bbc05f43b1aa15600bbbd1c0abb2c9a7","tree":"15a16d9fa5a8d5861ad78b2230ff7a51c456b86e","parents":["47d30839b47cca1e6c6037c3e6ee86e1065aaabe"]},{"commit":"803a3be776b42b1deec18888e6b951bfcd6f7ad0","tree":"ab1874b8b3b7674c9b1e112532828a523605cca8","parents":["888e12f33a56f058bb3d4955b417f1ab4529685e","d2f83f84bbc05f43b1aa15600bbbd1c0abb2c9a7"]},{"commit":"50f4a2a1d9edab1ac1e8aae064fb1624961d272f","tree":"e68d1b47579a2158c8a652f97a710f409df97954","parents":["888e12f33a56f058bb3d4955b417f1ab4529685e"]},{"commit":"b4c0652a33f84ce950db4e8239ceee4168ead9de","tree":"2ff4dd7f25575f73232ca6ddc5d8f2e5d977eb1b","parents":["50f4a2a1d9edab1ac1e8aae064fb1624961d272f"]},{"commit":"7d43c621c56014a6c293248b75b13f67d6fba7df","tree":"d8a17a907e6680775840a0b2438ef5daf82c89f6","parents":["803a3be776b42b1deec18888e6b951bfcd6f7ad0","b4c0652a33f84ce950db4e8239ceee4168ead9de"]}]) {
    parent(row.commit,row.parents.join(" "));
    if(git(qa,"show","-s","--format=%T",row.commit)!==row.tree)throw fail("fixed joint source tree differs");
  }
  for(const row of [{"from":"b1fc440b09eb7c0413239cd607887f9af6c937c8","to":"47d30839b47cca1e6c6037c3e6ee86e1065aaabe","paths":["packages/kernel/test/knowledge-matched-path-projection.test.ts"]},{"from":"47d30839b47cca1e6c6037c3e6ee86e1065aaabe","to":"888e12f33a56f058bb3d4955b417f1ab4529685e","paths":["packages/kernel/src/knowledge-access.ts"]},{"from":"47d30839b47cca1e6c6037c3e6ee86e1065aaabe","to":"d2f83f84bbc05f43b1aa15600bbbd1c0abb2c9a7","paths":["packages/kernel/test/knowledge-matched-path-projection.test.ts"]},{"from":"888e12f33a56f058bb3d4955b417f1ab4529685e","to":"803a3be776b42b1deec18888e6b951bfcd6f7ad0","paths":["packages/kernel/test/knowledge-matched-path-projection.test.ts"]},{"from":"d2f83f84bbc05f43b1aa15600bbbd1c0abb2c9a7","to":"803a3be776b42b1deec18888e6b951bfcd6f7ad0","paths":["packages/kernel/src/knowledge-access.ts"]},{"from":"888e12f33a56f058bb3d4955b417f1ab4529685e","to":"50f4a2a1d9edab1ac1e8aae064fb1624961d272f","paths":["packages/vault/test/watch-renewed-fresh-owner.test.ts"]},{"from":"50f4a2a1d9edab1ac1e8aae064fb1624961d272f","to":"b4c0652a33f84ce950db4e8239ceee4168ead9de","paths":["apps/engine/src/boot-vault.ts","packages/vault/src/index/vault-index.ts","packages/vault/src/watch/preparation-fence.ts","packages/vault/src/watch/watcher.ts"]},{"from":"803a3be776b42b1deec18888e6b951bfcd6f7ad0","to":"7d43c621c56014a6c293248b75b13f67d6fba7df","paths":["apps/engine/src/boot-vault.ts","packages/vault/src/index/vault-index.ts","packages/vault/src/watch/preparation-fence.ts","packages/vault/src/watch/watcher.ts","packages/vault/test/watch-renewed-fresh-owner.test.ts"]},{"from":"b4c0652a33f84ce950db4e8239ceee4168ead9de","to":"7d43c621c56014a6c293248b75b13f67d6fba7df","paths":["packages/kernel/test/knowledge-matched-path-projection.test.ts"]}])requirePaths(row.from,row.to,row.paths);
  if(git(qa,"show","-s","--format=%T",b)!==productTree)throw fail("fixed joint tree differs");
  for(const row of dependencies)if(digest(execFileSync("git",["show",b+":"+row.file],{cwd:qa,timeout:15000,maxBuffer:4*1024*1024}))!==row.hash)throw fail("fixed joint dependency bytes differ");
  for(const [name,expected] of Object.entries(pinnedFiles)){
    const file=path.join(qa,name);
    if(!fs.lstatSync(file).isFile()||fs.realpathSync.native(file)!==file||digest(fs.readFileSync(file))!==expected)
      throw fail("exact original guard or qualifier hash differs");
  }
  const manifest=execFileSync("git",["show",b+":plugins/versioning/huhu-plugin.json"],{cwd:qa,timeout:15000,maxBuffer:1024*1024,stdio:["ignore","pipe","pipe"]});
  if(digest(manifest)!==expectedVersioningManifest||JSON.parse(manifest).defaultEnabled!==false)
    throw fail("integrated Versioning default manifest differs");
  report.defaultConfiguration={manifestSha256:expectedVersioningManifest,prior496ManifestSha256:"7093328831a11f7dadab22de10f087864012dfee357bb872788df888d161a5f3",
    declaredDefaultEnabled:false,
    exactOriginalDriverUnmodified:true,explicitOptIn:false,livePluginStateIndependentlyQueried:false,
    qualification:"fresh fixture and exact original driver, declared default disabled; no extra live call in timed driver"};
  // Only the already-fetched, exact public handoff commit is eligible.
  if (git(qa, "rev-parse", "--is-shallow-repository") !== "false" ||
      git(qa, "cat-file", "-t", handoff) !== "commit" ||
      git(qa, "cat-file", "-t", "f5f3dffdc50ebf0f5f20c0ab55171cbfc08716b5") !== "commit")
    throw fail("fixed driver Git history unverified");
  git(qa, "merge-base", "--is-ancestor", handoff, handoffRef);
  const entries = git(qa, "ls-tree", handoff + ":" + driverPath).split("\n");
  const expectedEntries = entries.map((row) => {
    const match = /^100644 blob [a-f0-9]{40}\t([a-z0-9-]+\.mjs)$/.exec(row);
    if (!match) throw fail("fixed driver tree contains an unexpected entry type");
    return match[1];
  });
  if (JSON.stringify(expectedEntries) !== JSON.stringify(driverNames))
    throw fail("fixed 11-file driver inventory differs");
  report.workflowOnlyPaths = approved;
  report.ancestry = [b, e.GITHUB_SHA];
  report.runner = { release: os.release(), imageOS: e.ImageOS, imageVersion: e.ImageVersion,
    node: process.version, sqlite: process.versions.sqlite };
}
function initDirectory(mode) {
  const base = fs.realpathSync.native(e.RUNNER_TEMP);
  own = path.join(base, `huhu-a12-joint-original-watch-${e.GITHUB_RUN_ID}-${e.GITHUB_RUN_ATTEMPT}`);
  publicDir = path.join(own, "public");
  product = path.join(own, "product");
  scratch = path.join(own, "scratch");
  driver = path.join(scratch, "e2");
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
function checkDriver(kind = "original") {
  if(kind!=="original")throw fail("unrecognized driver kind");
  const directory=driver,list=driverNames,expected=driverSha256;
  const names = fs.readdirSync(directory).filter((name) => name.endsWith(".mjs")).sort();
  if (fs.realpathSync.native(directory) !== directory || JSON.stringify(names) !== JSON.stringify(list))
    throw fail("fixed driver directory or inventory changed");
  const hashes = Object.fromEntries(names.map((name) => {
    const file = path.join(directory, name);
    if (!fs.lstatSync(file).isFile() || fs.realpathSync.native(file) !== file)
      throw fail("fixed driver file identity changed");
    return [name, digest(fs.readFileSync(file))];
  }));
  if (digest(JSON.stringify(hashes)) !== expected) throw fail("fixed driver SHA-256 mismatch");
  return hashes;
}
function copyDriver() {
  fs.mkdirSync(driver, { mode: 0o700 });
  for (const name of driverNames) {
    const bytes = execFileSync("git", ["show", handoff + ":" + driverPath + "/" + name],
      { cwd: qa, timeout: 15_000, maxBuffer: 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] });
    fs.writeFileSync(path.join(driver, name), bytes, { mode: 0o600, flag: "wx" });
  }
  const original = checkDriver();
  report.driver = { source: handoff, files: original, sha256: driverSha256 };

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
  return [
    {name:"create-product",before:null,after:b,args:["git","worktree","add","--detach",product,b],seconds:120},
    {name:"pnpm-version",before:b,after:b,args:["pnpm","--version"],seconds:60},
    {name:"pnpm-store",before:b,after:b,args:["pnpm","store","path","--store-dir="+storeBase],seconds:60},
    {name:"frozen-install",before:b,after:b,args:["pnpm","install","--frozen-lockfile","--store-dir="+storeBase],seconds:40*60},
    {name:"wbase",kind:"original",label:"wbase",dir:driver,before:b,after:b,seconds:22*60,args:["node",path.join(driver,"run.mjs"),"--root",product,"--phase","watch","--label","wbase","--power","unknown","--idle","shared","--timeout-sec","1200","--resource-budget","10,3,40,10"]},
  ];
}
function stageEnvironment(stage,stopFile,supervisorFile) {
  return {...e,HUHU_QA_STOP_FILE:stopFile,HUHU_QA_SUPERVISOR_FILE:supervisorFile,
    HUHU_QA_SUPERVISOR_PARENT_PID:String(process.pid),HUHU_QA_E2_DRIVER_DIR:stage.dir??driver,
    HUHU_QA_STAGE:stage.name,HUHU_QA_STAGE_BEFORE:stage.before??"",HUHU_QA_STAGE_AFTER:stage.after};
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
function sideReport(stage) {
  const prefix = new RegExp("^" + stage.label + "-[0-9TZ]+-[0-9a-f]{8}$");
  const names = fs.readdirSync(stage.dir).filter((name) => prefix.test(name));
  if (names.length !== 1) throw fail("exact fresh driver report directory is not unique");
  const directory = path.join(stage.dir, names[0]);
  const file = path.join(directory, "report.json");
  if (!fs.lstatSync(directory).isDirectory() || fs.realpathSync.native(directory) !== directory ||
      !fs.lstatSync(file).isFile() || fs.realpathSync.native(file) !== file || fs.statSync(file).size > 16 * 1024 * 1024)
    throw fail("original report path or size unverified");
  return fs.readFileSync(file, "utf8");
}
function qualifyDriver(value, kind) {
  const st = value.stages[0];
  if (value.checkoutHash !== digest(product) || value.lockfile !== report.lockfile ||
      kind!=="original" || digest(JSON.stringify(value.driver)) !== driverSha256 ||
      JSON.stringify(value.resourceBudget) !== JSON.stringify(driverBudget) || value.timeoutSecondsPerWorker !== 1200 ||
      value.host?.platform !== "linux" || value.host.arch !== "x64" || value.host.release !== os.release() ||
      value.host.node !== process.version || value.host.sqlite !== process.versions.sqlite ||
      value.host.cpu !== os.cpus()[0]?.model || value.host.threads !== os.cpus().length ||
      value.host.total !== os.totalmem() || value.host.powerReported !== "unknown" || value.host.idleReported !== "shared")
    throw fail("inner original driver environment, source or budget differs");
  const finite = verifiedHierarchy.limits.filter((row) => typeof row.name === "string" && row.limitGiB !== null)
    .map(({ depth, name }) => depth + ":" + name).sort();
  const inner = [value.host.start, st.start, st.end, value.end];
  for (const [index, row] of inner.entries()) {
    const limits = row?.limitSamples;
    if (!row || row.memorySource !== "MemAvailable" || row.cgroupStatus !== "partially-visible" ||
        !Array.isArray(limits) || JSON.stringify(limits.map(({ depth, name }) => depth + ":" + name).sort()) !== JSON.stringify(finite) ||
        limits.some((lim) => !validNumber(lim.remaining)) ||
        !validNumber(row.available) || row.available < (index < 2 ? 10 : 3) * 1024 ** 3 ||
        !Array.isArray(row.volumes) || row.volumes.length === 0 ||
        row.volumes.some((v) => !validNumber(v.free) || v.free < (index < 2 ? 40 : 10) * 1024 ** 3 ||
          !validNumber(v.usedRatio) || v.usedRatio > 0.85 || !validNumber(v.inodeRatio) || v.inodeRatio > 0.9))
      throw fail("inner resource/finite hierarchy evidence is not covered by the verified root-only exception");
  }
  if (!validNumber(st.minAvailable) || st.minAvailable < 3 * 1024 ** 3 ||
      !validNumber(st.minVolumeFree) || st.minVolumeFree < 10 * 1024 ** 3)
    throw fail("inner retained resource minimum crossed the floor");
  return { innerCgroupStatus: "partially-visible", qualification: "full outer same-cgroup memory and OOM proof; only actual root has absent limit files",
    hierarchy: verifiedHierarchy, minAvailableBytes: st.minAvailable, minVolumeFreeBytes: st.minVolumeFree };
}
function observeSide(stage, record, qualify) {
  if(stage.kind!=="original")throw fail("unexpected side stage");
  const raw=sideReport(stage), expected=driverSha256;
  const {r,summary}=envelope(raw,stage.before,stage.kind,expected);
  if(r.id?.startsWith(stage.label+"-")!==true)throw fail("watch result label mismatch");
  writePublic(stage.name+"-observations.json",summary);
  record.results={observations:stage.name+"-observations.json",counts:summary.counts,rawReportSha256:summary.rawReportSha256};
  if(!qualify)return false;
  const resourceProof=qualifyDriver(r,stage.kind);
  try {
    const watch=qualifyWatch(raw,stage.before,"original",expected);
    const priorSameInput=Object.keys(requiredInput).every(key=>watch[key]===requiredInput[key]);
    writePublic(stage.name+"-qualified.json",{...watch,resourceProof,priorSameInput});
    const {ticks:_ticks,...small}=watch;
    record.result={...small,resourceProof,priorSameInput};
    if(!priorSameInput)record.reason="actual seed/input/burst digest differs from original #481";
    return priorSameInput;
  } catch {record.reason="exact original watch cases, ticks, current source or lifecycle were not fully established";return false;}
}
async function runStage(stage) {
  const record = {
    name: stage.name, before: stage.before, expectedAfter: stage.after,
    kind: stage.kind ?? null,expectedRed:stage.expectedRed===true,
    selection: stage.kind ? "real engine: 10k seed + 2k external new files" : stage.cohort?.file??null,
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
    if(stage.before)for(const row of dependencies){const p=path.join(product,row.file);if(!fs.lstatSync(p).isFile()||fs.realpathSync.native(p)!==p||digest(fs.readFileSync(p))!==row.hash)throw fail("frozen joint dependency changed");}
    if (stage.before && report.lockfile &&
        digest(fs.readFileSync(path.join(product, "pnpm-lock.yaml"))) !== report.lockfile)
      throw fail("frozen product lockfile changed between revisions");
    if (stage.kind) {
      checkDriver(stage.kind);
      if (fs.readdirSync(stage.dir).some((name) => !driverNames.includes(name)))
        throw fail("unexpected prior side report or extra driver entry");
    }
    if (!stage.args.every(safeToken)) throw fail("unexpected owned command token");
    preflight = admission(stage.name);
    previous = verifiedSample(preflight);
    sampleRecord(previous, "before");
    if (!initialFloor(previous)) throw fail("immediate resource floor not established");
    const fd = fs.openSync(log, "wx");
    try {
      child = spawn("python3", [path.join(qa, ".github/scripts/workbench-a12-original-watch-guard.py"), ...stage.args], {
        cwd: stage.before ? product : qa,
        env: stageEnvironment(stage,stopFile,supervisorFile),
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
    if (!childError && !exit?.signal && Number.isInteger(exit?.code)) {
      if (!fs.existsSync(supervisorFile)) {
        record.receiptPresence={supervisor:false,vitest:!!stage.receiptFile&&fs.existsSync(stage.receiptFile),json:!!stage.privateReport&&fs.existsSync(stage.privateReport)};
        throw fail("independent supervisor receipt missing; no case can be certified");
      }
      record.supervisor = readReceipt(supervisorFile, exit);
    }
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
      checkDriver(stage.kind);
      try {
        const qualified = observeSide(stage, record, exit.code === 0);
        record.status = qualified ? "passed" : "incomplete";
        if (exit.code !== 0) {
          record.reason = "original side returned nonzero";
          const value = JSON.parse(sideReport(stage));
          if (value.stopped || value.retainedScratch || value.supervisorError)
            throw fail("original side resource, cleanup or supervision stop");
        }
      } catch (error) {
        record.status = "incomplete";
        record.reason = resourceReason(error);
        hardStopped = true;
      }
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
        if (report.lockfile!==expectedLockfile) throw fail("exact bound product lockfile differs");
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
      try { observeSide(stage, record, false); } catch { /* No trusted side report is visible. */ }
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
    if (process.versions.node !== "24.24.0") throw fail("pinned Node major unverified");
    copyDriver();
    for (const stage of stages()) await runStage(stage);
    if (!hardStopped&&!interrupted)checkProduct(b);
    const complete=!hardStopped&&!interrupted&&report.stages.length===5&&report.stages.every(s=>s.status==="passed");
    const plain=report.stages.find(s=>s.kind==="original")?.result;
    const originalQualified=!!(complete&&plain&&plain.product===b&&plain.priorSameInput===true&&plain.driverSha256===driverSha256);
    const timingQualified=!!(originalQualified&&plain.absoluteIntervalUnder50Ms&&plain.maxLateBeyond20Under50Ms);
    report.watch={originalQualified,priorSameInput:plain?.priorSameInput===true,sameHostAsPrior:false,baselineUninstrumented:!!plain,
      caseCounts:plain?.counts??null,indexVerified:plain?.indexVerified??null,maximumEventTickIntervalMs:plain?.intervalMs?.max??null,
      maximumLagBeyond20Ms:plain?.lagMs?.max??null,originalIntervalStrictlyBelow50Ms:plain?.absoluteIntervalUnder50Ms??null,
      originalLagBeyond20StrictlyBelow50Ms:plain?.maxLateBeyond20Under50Ms??null,independentOrdinaryQualificationRequired:true};
    report.status=timingQualified?"original exact default 2k met both strict <50ms targets; candidate only":originalQualified?"original functional evidence retained; strict timing target unmet":"original evidence incomplete";
    report.ownedWorktreeDisposition="ephemeral hosted runner; owned child drains verified";
    if(!timingQualified)process.exitCode=1;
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
