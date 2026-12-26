// Exact correctness gates, original uninstrumented 2k then separate diagnostic on the same admitted host; no opt-in or release.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { platformResources, reason as resourceReason, samplePlatformResources } from "./workbench-admission.mjs";
import { envelope, qualifyWatch } from "./workbench-a12-watch-summary.mjs";
let qualifyStagedAttribution; // load the exact additional qualifier only after hosted QA validation
import { cohorts, redStages, summarizeUnit } from "./workbench-a12-unit-report.mjs";

const e = process.env;
const ref = "refs/heads/qa/workbench-delivery-a12-final-window-attribution-20261225-r6-1";
const previousProduct = "6adab7ab78ef91f369e5f40dc16827b5c7ab9260";
const previousProductTree = "4032109dee62883279027dfc7bf5941985f495ea";
const fanoutTests = "186ea1c40e4882d366437c83b9c9a49b9a230090";
const fanoutTestsTree = "1fe5f4bda7e4875202185baf6aaa88af34ef1d73";
const historicalFanoutProduct = "9f08e5c5a15cd69615e8c34070466ba6641f8a47";
const historicalFanoutProductTree = "785afb74d976d3ac9410b547ad0843abcdabfd3d";
const revisionBase = "7545820d7b78fb548f453dd570f92f4bcf262c89", revisionBaseTree = "f46db05f4b25a7164dff83a92baa00d22a7becc9";
const firstTests = "fdc21608b58e5b244bca727b7096e5fc604488f2", firstTestsTree = "42b4fc7f7caa9bb95612be5f4ab91d3869d200a7";
const redLeaf = "6da29d82ff9dd4402257a2eaa775e2484cdaaf93", redLeafTree = "810dd0cd2df72aa3eb43a42369221a46e8f1bf93";
const historicalR5Product = "4d58ef1028f2256c278c7db68e734c1a56f8ae46", historicalR5Tree = "5c9112a3187f23c8284f87dde6408820cbecfeb1";
const r6SourceChain = [{"commit":"4f312523a8ff449fedcb2c8bc3bc7bb735721f05","parents":["7dc0be3381df16a169cb160ef76a3d65bdae7543","99215ca1bc364acd81611f1dfe609ab3e3cd03bf"],"tree":"81b0ef41955a2c7d5dbd54e7217fc41e2da55902"},{"commit":"99215ca1bc364acd81611f1dfe609ab3e3cd03bf","parents":["4d58ef1028f2256c278c7db68e734c1a56f8ae46"],"tree":"e3871625b5e73391e28e39668b5acff17d992e32"},{"commit":"7dc0be3381df16a169cb160ef76a3d65bdae7543","parents":["d14a69c3ca8a4d5f072d76821a64e43eb8298df4","110e8f72480e6a8e2ef042722aac923ef21df176"],"tree":"f9104096c734f41e72dd48f0e396b9e92b6ccc15"},{"commit":"110e8f72480e6a8e2ef042722aac923ef21df176","parents":["927ea72cd9dccc1f97046ee0cd91c77f3c7c9d72"],"tree":"c3658c62e340b757f0a60815ffa38e54276eba36"},{"commit":"927ea72cd9dccc1f97046ee0cd91c77f3c7c9d72","parents":["4d58ef1028f2256c278c7db68e734c1a56f8ae46"],"tree":"88d79b78d0883ddd815829ec2426eddaf6f6b307"},{"commit":"d14a69c3ca8a4d5f072d76821a64e43eb8298df4","parents":["4d58ef1028f2256c278c7db68e734c1a56f8ae46","a24c63d346e6be66b389e9326ba661f65ef6e9ec"],"tree":"efc07437135bbf9df4b906b064b5b632771291a6"},{"commit":"a24c63d346e6be66b389e9326ba661f65ef6e9ec","parents":["a98f9bfa43fbf7cd7100a59e88244bdd9897eda6"],"tree":"efc07437135bbf9df4b906b064b5b632771291a6"},{"commit":"a98f9bfa43fbf7cd7100a59e88244bdd9897eda6","parents":["b062dcde4ee94b4abf6d533d32868a430e4ca874"],"tree":"9c1da60b8f87ffbb165194b4b29e191b29472d02"},{"commit":"b062dcde4ee94b4abf6d533d32868a430e4ca874","parents":["51e9f8b75a30ad5a9c64cf737b72f1f56eda5970"],"tree":"29259e34df1f1e1624071e9a8612af021eb40d98"},{"commit":"51e9f8b75a30ad5a9c64cf737b72f1f56eda5970","parents":["4d58ef1028f2256c278c7db68e734c1a56f8ae46"],"tree":"995d6339b2c4bef94e4b0b8b6e1d13a3d9af0435"}];
const r6Delta = ["packages/kernel/test/search-path-syntax-integration.test.ts","packages/vault/src/index/search.ts","packages/vault/src/index/vault-index.ts","packages/vault/src/receipts.ts","packages/vault/src/watch/snapshot.ts","packages/vault/src/watch/watcher.ts","packages/vault/test/watch-fresh-byte-bound.test.ts","packages/vault/test/watch-fresh-fts-multirow.test.ts","packages/vault/test/watch-native-fresh-snapshot.test.ts"];
const b = "4f312523a8ff449fedcb2c8bc3bc7bb735721f05";
const closeTests = "b1237526f2ea7da8bef74db8ce1e6b874456d2f9";
const closeTestsTree = "6426dae324d02fe3a90e8b7299c6811f09739f0c";
const stagedProduct = "771b782839eafc5a49a34d4544d472d10c7676c2";
const stagedProductTree = "c96d98cdc0af91f47f522ccc63fb03ec87edf949";
const testsCommit = "2dc2349314ed6ad242c1c71cdab491265fcc3275";
const baseCommit = "65a7f750ad18232c0d0f9fdcd48745c712bfd91f";
const productTree = "81b0ef41955a2c7d5dbd54e7217fc41e2da55902";
const testsTree = "fc22ced92f6513240fb38762c985db2b639d870e";
const baseTree = "65b2f2bb91b3acf532ebd18b58f394dcb8583f74";
const baseParents = "30a63b1bd1e849d6ddfce6153902c20893d80a5a 766f894be0ebf5bd7c86a11246e82352a75fff8b";
const prior496={qa:"60ffae8b8628a312959599251f295169a20c20ec",product:"5ebc8c50607fd9fdb75e03ff228a1d50f9712ed8",
  run:"51729708015",zipSha256:"6860f50981f27603ff69abe6d79f6b2da40f6395a5ed41890042244188629ccc",
  maxGapMs:917.3621110000004,maxLagBeyond20Ms:897.3621110000004};
const expectedLockfile = "3fbd204f915191cbdf2ed06b8d973df70b3e3316ff6c241021f1c75264a6553c";
const priorQa="5db9548ca4a377d83238cdb9e1d96d0004f10632";
const priorProduct="f7d9fd95a88d07b29976e79dd7fbd06c1000259e";
const originalReceiptSha="943a1d2f8b90d7a4401d4285c96e3e9f608582b20bbf8d809997418411deb4ce";
const requiredInput={
  inputSha256:"bceef959af1776977b9f474502b5cd2eeee9fcde2f0361349621678a6018ba2e",
  seedDiskSha256:"72e68a58b99ee567d36b822939a6c1708922e6ca1705995b4a9297360560e5a9",
  burstDiskSha256:"1f31acfaf33fc97998b292adfe4b520d34bab238e922beb70c6dd8248602cdc1"
};
const expectedVersioningManifest="8024ce1d5bf907ecddfe6d5cbc69de59bb9e44cdaf9ebca423eb4f08a89444b4";
const pinnedFiles = {".github/scripts/workbench-a12-watch-summary.mjs":"e54e2575db692b39a88b3c3e5d61482d95eaa0da04ec511ec475e07603d45ddf",".github/scripts/workbench-admission.mjs":"758dff97005e4742b90275ce2cc61450e20765eaa80db27c7b1b70556a777fb8",".github/scripts/workbench-owned-command.py":"caee2ca36b139669c25e407a25d6e3581a2d3ed9d2f9a2a3ed228dd051d69eb0",".github/scripts/workbench-a12-unit-report.mjs":"1478b0685be58cc7e07e75a722a295509b2e37d049cb8bd7a96735210b49d023"};
const stagedAssets = {".github/scripts/a12-staged-attribution/driver-manifest.json":"bab94b3a9ef31570adc67a4bce4eb49eb2571c5a08ea63730d376be3532568b4",".github/scripts/a12-staged-attribution/driver-patches.json":"2458776a207d5b77f66a199a608a3c6c59e1cc4f6eeef11fd3505cd12638be59",".github/scripts/a12-staged-attribution/materialize-staged-driver.mjs":"45b9680c9907dd5226c6e706712bd0564a4482813389543b07b6743de404b338",".github/scripts/a12-staged-attribution/native-receipt-probe.mjs":"fa5bc77b3840729342051d43de5bdba2b3b250804cb2d6a16552076dd0f979f3",".github/scripts/a12-staged-attribution/qualify-native-receipt.mjs":"e431555a5e71e5bcd560cab042c5f16ea53bfcbbb02c131cc6d3232b59e306f4",".github/scripts/a12-staged-attribution/qualify-staged-attribution.mjs":"de2046d72356f35838656d7527e379d9b945bf3511f633b2e3f1b3a3518f6c62",".github/scripts/a12-staged-attribution/staged-index-probe.mjs":"04eac183191b4772292727e73d70d8ed0defb0773e1c4a81647c56f2fd0545fc",".github/scripts/a12-staged-attribution/workbench-a12-watch-summary.mjs":"e54e2575db692b39a88b3c3e5d61482d95eaa0da04ec511ec475e07603d45ddf"};
Object.assign(pinnedFiles,stagedAssets);
const prior505={qa:"3328d8f4d6c660ad14ca0eebc5b01f66aa31d738",product:previousProduct,run:"51736185488",zipSha256:"f04a41af8cb085fc7c5991e070d78f0251f65431b2213ebdbaac72a7b628e19a",maxGapMs:413.96224600000005,maxLagBeyond20Ms:393.96224600000005};
const prior505Approved = [
  ".github/workflows/ci.yml",
  ".github/scripts/workbench-admission.mjs",
  ".github/scripts/workbench-owned-command.py",
  ".github/scripts/workbench-platform-probes.mjs",
  ".github/scripts/workbench-a12-watch-summary.mjs",
  ".github/scripts/workbench-a12-unit-report.mjs",
].sort();
const priorApproved = prior505Approved.filter(name=>name!==".github/scripts/workbench-a12-unit-report.mjs");
const historicalApproved=[".github/scripts/a12-staged-attribution/driver-manifest.json",".github/scripts/a12-staged-attribution/driver-patches.json",".github/scripts/a12-staged-attribution/materialize-staged-driver.mjs",".github/scripts/a12-staged-attribution/qualify-staged-attribution.mjs",".github/scripts/a12-staged-attribution/staged-index-probe.mjs",".github/scripts/a12-staged-attribution/workbench-a12-watch-summary.mjs",".github/scripts/workbench-a12-unit-report.mjs",".github/scripts/workbench-a12-watch-summary.mjs",".github/scripts/workbench-admission.mjs",".github/scripts/workbench-owned-command.py",".github/scripts/workbench-platform-probes.mjs",".github/workflows/ci.yml"];
const approved=[...prior505Approved,...Object.keys(stagedAssets)].sort();
const prior519={qa:"1cf62800210ea0a680571b29fc01e90610868f17",product:historicalFanoutProduct,run:"51756578340",zipSha256:"fa6a6bea57d1a86f76cb8b2d5f219443f2a6389bf29c37e0158c18912088b2c2",originalMaxGapMs:178.862987,originalMaxLagBeyond20Ms:158.862987,historyOnly:true};
const prior527={qa:"86b7bb26390c7e7f60dd061003120ce963dda714",product:historicalR5Product,run:"51764421687",zipSha256:"76b45dec01661354e05dd5d61c7e823374df4afee841a5507cada9c10faca152",originalMaxGapMs:138.995229,originalMaxLagBeyond20Ms:118.995229,historyOnly:true};
const prior511={qa:"af895ce7111f4a8cf3f6cef5d377bb302d5ad5be",product:previousProduct,run:"51743599242",zipSha256:"4222fc11a2417154f05bff234dc5112fe9d93fea5090bfd06d634517bcaafb46",maxGapMs:653.1028910000005,maxLagBeyond20Ms:633.1028910000005,historyOnly:true};
const handoff = "cfc7c7ba3ddb0343b71a38b2c654ff1874086507";
const handoffRef = "refs/remotes/origin/handoff/workbench-delivery-2026-12-25";
const driverPath = ".agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/reproduction/e2";
const driverNames = ["browser.mjs", "editor.mjs", "engine.mjs", "external.mjs", "observations.mjs",
  "packages.mjs", "restricted.mjs", "run.mjs", "search.mjs", "sftp-entry.mjs", "worker.mjs"];
const driverSha256 = "ba5c052f88a3b5b6ef2eae9caa99ebb6dd24a6f8b360117506bc56d0df22f2ac";
const derivedFiles = {"browser.mjs":"3e5b05ee857b5a64acadb3f47ead8267454a297751298f8678caf398de9252e0","editor.mjs":"4a76ab40548b99f2ac247ffd44b89bea11d804806374933ec987ee437e0bd4a9","engine.mjs":"9898ac35404a068e437883120c70d3e01204fa6b7faed0d976d19b233cb53cd8","external.mjs":"a03001020b81c7f0baec08a55767c28cf96abda601b19d1735950f088e053416","native-receipt-probe.mjs":"fa5bc77b3840729342051d43de5bdba2b3b250804cb2d6a16552076dd0f979f3","observations.mjs":"a4dd43d34a3a01860201c8db28a138ef2b53173ea5ffc4c969e935916ee2a4fe","packages.mjs":"627f50a34ec7b32e2c8132f2c67cf4db689ddf5e0abb4fedcceaf416d8beb8d9","restricted.mjs":"e1faf80ba764b1fc25a304ce4a89415a786ba225fb1a12618e670fd3ff40d008","run.mjs":"74b12482238dc4677244ec5f0498a7850f32cdc3312680e70514c4b2a6349cfd","search.mjs":"78f66c4eea64446875f15784af71bbe9c0f6b7a44defa4e1f043d3a40a40b476","sftp-entry.mjs":"e5ffaeb24511f7b64b322fd5c49b8407da8f26b7152dcd15e4cf5507fa669f77","staged-index-probe.mjs":"04eac183191b4772292727e73d70d8ed0defb0773e1c4a81647c56f2fd0545fc","worker.mjs":"55a93036ff9ae67b60165d1bcdb3a2d7067c4f48722608cdcc3f58a18c846b70"};
const derivedSha256 = "387d2f8436dcd5b023239a290c5b6aebf22b0ebf475afb48d51a77c899d1de85";
const derivedNames=Object.keys(derivedFiles);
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
  purpose: "3 exact old final-window failures plus 5 ordinary old passes, 63 final Linux correctness (original R5 55 plus four precise new 8 cases), same-host original 11-case default 2k then independent staged/native/map attribution 11-case; original timing gate unchanged",
  handoff, driverSha256,
  product: b, prior496, prior505, prior511, prior519, prior527, priorOriginal:{product:priorProduct,qa:priorQa,run:"51719094206",zipSha256:originalReceiptSha,input:requiredInput},
  candidate: e.GITHUB_SHA,
  run: e.GITHUB_RUN_ID,
  attempt: e.GITHUB_RUN_ATTEMPT,
  thresholds: { startMemoryGiB: 10, startVolumeGiB: 40, stopMemoryGiB: 3, consecutiveLow: 2,
    stopVolumeGiB: 10, maximumUsedPercent: 85, maximumInodePercent: 90, sampleIntervalMs: 4000 },
  stages: [],
};
let own, publicDir, product, scratch, storeBase, driver, stagedDriver;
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
  parent(prior505.qa,previousProduct);
  requirePaths(previousProduct,prior505.qa,prior505Approved);
  parent(prior511.qa,previousProduct);
  requirePaths(previousProduct,prior511.qa,historicalApproved);
  parent(prior519.qa,historicalFanoutProduct);
  requirePaths(historicalFanoutProduct,prior519.qa,historicalApproved);
  parent(priorQa,priorProduct);
  requirePaths(priorProduct,priorQa,[...priorApproved,".github/scripts/workbench-a12-watch-probe.mjs"]);
  parent(prior496.qa,prior496.product);
  requirePaths(prior496.product,prior496.qa,priorApproved);
  parent(historicalR5Product,redLeaf);
  if(git(qa,"rev-parse",historicalR5Product+"^{tree}")!==historicalR5Tree)throw fail("historical R5 source tree differs");
  git(qa,"merge-base","--is-ancestor",historicalR5Product,b);
  for(const row of r6SourceChain){parent(row.commit,row.parents.join(" "));if(git(qa,"rev-parse",row.commit+"^{tree}")!==row.tree)throw fail("pinned R6 ancestry tree differs");git(qa,"merge-base","--is-ancestor",row.commit,b);}
  requirePaths(historicalR5Product,b,r6Delta);
  parent(prior527.qa,historicalR5Product);requirePaths(historicalR5Product,prior527.qa,approved);
  parent(redLeaf,firstTests);
  parent(firstTests,revisionBase);
  git(qa,"merge-base","--is-ancestor",historicalFanoutProduct,revisionBase);
  parent(historicalFanoutProduct,fanoutTests);
  parent(fanoutTests,previousProduct);
  parent(previousProduct,closeTests);
  parent(closeTests,stagedProduct);
  parent(stagedProduct,testsCommit);
  parent(testsCommit,baseCommit);
  parent(baseCommit,baseParents);
  for (const [commit,tree] of [[b,productTree],[redLeaf,redLeafTree],[firstTests,firstTestsTree],[revisionBase,revisionBaseTree],[historicalFanoutProduct,historicalFanoutProductTree],[fanoutTests,fanoutTestsTree],[previousProduct,previousProductTree],[closeTests,closeTestsTree],[stagedProduct,stagedProductTree],[testsCommit,testsTree],[baseCommit,baseTree]])
    if (git(qa,"rev-parse",commit+"^{tree}")!==tree) throw fail("exact product ancestry tree differs");
  git(qa,"merge-base","--is-ancestor",prior496.product,b);
  requirePaths(baseCommit,testsCommit,["packages/kernel/test/index-health.test.ts","packages/vault/test/watch-prepared-lane.test.ts","packages/vault/test/watch-staged-creation.test.ts"]);
  requirePaths(testsCommit,stagedProduct,["apps/engine/src/boot-vault.ts","apps/engine/src/boot.ts","packages/kernel/src/capabilities/health.ts",
    "packages/vault/src/index/search.ts","packages/vault/src/index/vault-index.ts","packages/vault/src/watch/watcher.ts"]);
  requirePaths(stagedProduct,closeTests,["packages/vault/test/watch-prepared-lane.test.ts"]);
  requirePaths(closeTests,previousProduct,["apps/engine/src/boot.ts","packages/vault/src/watch/watcher.ts"]);
  requirePaths(previousProduct,fanoutTests,["apps/engine/test/watch-prepared-fanout.test.ts"]);
  requirePaths(fanoutTests,historicalFanoutProduct,["apps/engine/src/boot-vault.ts","packages/kernel/src/context.ts","plugins/notes/src/engine/index.ts","plugins/notes/src/engine/knowledge/jobs.ts"]);
  requirePaths(revisionBase,firstTests,["packages/vault/test/watch-staged-creation.test.ts"]);
  requirePaths(firstTests,redLeaf,["packages/vault/test/watch-final-relative.test.ts"]);
  requirePaths(redLeaf,historicalR5Product,["packages/vault/src/index/vault-index.ts"]);
  const sourceBytes=(name,revision=b)=>execFileSync("git",["show",revision+":"+name],{cwd:qa,timeout:15000,maxBuffer:4*1024*1024,stdio:["ignore","pipe","pipe"]});
  if (digest(sourceBytes("pnpm-lock.yaml"))!==expectedLockfile ||
      digest(sourceBytes("pnpm-lock.yaml",redLeaf))!==expectedLockfile ||
      cohorts.length!==13||cohorts.reduce((n,c)=>n+c.count,0)!==63||
      !cohorts.every(c=>c.titles.length===c.count&&new Set(c.titles).size===c.count&&digest(sourceBytes(c.file))===c.sha)||
      redStages.length!==2||redStages.reduce((n,r)=>n+r.expected.length,0)!==3||
      !redStages.every(r=>cohorts.some(c=>c.key===r.key&&digest(sourceBytes(c.file,redLeaf))===c.sha&&r.expected.every(e=>c.titles.includes(e.title)))))
    throw fail("exact red and green source inventory or frozen lockfile differs");
  report.sourceChain={base:baseCommit,baseTree,baseParents:baseParents.split(" "),tests:testsCommit,testsTree,
    stagedProduct,stagedProductTree,closeTests,closeTestsTree,previousProduct,previousProductTree,fanoutTests,fanoutTestsTree,historicalFanoutProduct,historicalFanoutProductTree,revisionBase,revisionBaseTree,firstTests,firstTestsTree,redLeaf,redLeafTree,historicalR5Product,historicalR5Tree,r6SourceChain,r6Delta,product:b,productTree};
  report.correctnessInventory=cohorts.map(({key,file,count,sha})=>({key,file,count,sha}));
  report.redWitnessInventory=redStages.map(({key,name,expected})=>({key,name,count:cohorts.find(c=>c.key===key).count,
    expected:expected.map(({classification,line})=>({classification,line}))}));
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
  own = path.join(base, `huhu-a12-final-window-attribution-r6-1-${e.GITHUB_RUN_ID}-${e.GITHUB_RUN_ATTEMPT}`);
  publicDir = path.join(own, "public");
  product = path.join(own, "product");
  scratch = path.join(own, "scratch");
  driver = path.join(scratch, "e2");
  stagedDriver = path.join(scratch,"e2staged");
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
  if(!["original","staged-diagnostic"].includes(kind))throw fail("unrecognized driver kind");
  const directory=kind==="original"?driver:stagedDriver,list=kind==="original"?driverNames:derivedNames,expected=kind==="original"?driverSha256:derivedSha256;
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
  const red=redLeaf;
  const items = [
    { name: "create-product", before: null, after: red, args: ["git", "worktree", "add", "--detach", product, red],
      seconds: 120 },
    { name: "pnpm-version", before: red, after: red, args: ["pnpm", "--version"], seconds: 60 },
    { name: "pnpm-store", before: red, after: red, args: ["pnpm", "store", "path", "--store-dir=" + storeBase], seconds: 60 },
    { name: "frozen-install", before: red, after: red,
      args: ["pnpm", "install", "--frozen-lockfile", "--store-dir=" + storeBase], seconds: 40 * 60 },
    { name:"vitest-version",before:red,after:red,args:["pnpm","exec","vitest","--version"],seconds:60 },
  ];
  const unit=(name,cohort,target,expectedRed=false)=>items.push({name,before:target,after:target,seconds:8*60,cohort,expectedRed,
      args:["pnpm","exec","vitest","run",cohort.file,"--maxWorkers=1","--minWorkers=1","--reporter=default","--reporter=json",
        "--reporter="+path.join(qa,".github/scripts/workbench-a12-unit-report.mjs"),"--outputFile.json="+path.join(own,name+".json")],
      privateReport:path.join(own,name+".json"),receiptFile:path.join(own,name+"-vitest-receipt.json")});
  for(const witness of redStages)unit(witness.name,cohorts.find(c=>c.key===witness.key),red,true);
  items.push({name:"checkout-product",before:red,after:b,args:["git","checkout","--detach",b],seconds:120});
  for (const cohort of cohorts) unit("unit-"+cohort.key,cohort,b);
  items.push({name:"materialize-staged",before:b,after:b,seconds:120,args:["node",path.join(qa,".github/scripts/a12-staged-attribution/materialize-staged-driver.mjs"),qa,scratch]});
  for (const [kind, label, dir] of [["original","wbase",driver],["staged-diagnostic","wstagedprofile",stagedDriver]]) {
    items.push({name:label,kind,label,dir,before:b,after:b,seconds:22*60,
      args:["node",path.join(dir,"run.mjs"),"--root",product,"--phase","watch",
        "--label",label,"--power","unknown","--idle","shared","--timeout-sec","1200","--resource-budget","10,3,40,10"]});
  }
  return items;
}
function stageEnvironment(stage,stopFile,supervisorFile) {
  return {...e,HUHU_QA_STOP_FILE:stopFile,HUHU_QA_SUPERVISOR_FILE:supervisorFile,
    HUHU_QA_SUPERVISOR_PARENT_PID:String(process.pid),HUHU_QA_E2_DRIVER_DIR:stage.dir??driver,
    HUHU_QA_STAGE:stage.name,HUHU_QA_STAGE_BEFORE:stage.before??"",HUHU_QA_STAGE_AFTER:stage.after,
    ...(stage.cohort&&{HUHU_QA_CASE_FILE:stage.cohort.file,HUHU_QA_CASE_STAGE:stage.name,
      HUHU_QA_CASE_SHA:stage.before,HUHU_QA_VITEST_RECEIPT:stage.receiptFile})};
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
      !["original","staged-diagnostic"].includes(kind) || digest(JSON.stringify(value.driver)) !== (kind==="original"?driverSha256:derivedSha256) ||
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
  if(!["original","staged-diagnostic"].includes(stage.kind))throw fail("unexpected side stage");
  const raw=sideReport(stage), expected=stage.kind==="original"?driverSha256:derivedSha256;
  const {r,summary}=envelope(raw,stage.before,stage.kind,expected);
  if(r.id?.startsWith(stage.label+"-")!==true)throw fail("watch result label mismatch");
  writePublic(stage.name+"-observations.json",summary);
  record.results={observations:stage.name+"-observations.json",counts:summary.counts,rawReportSha256:summary.rawReportSha256};
  if(!qualify)return false;
  const resourceProof=qualifyDriver(r,stage.kind);
  try {
    const watch=stage.kind==="original"?qualifyWatch(raw,stage.before,"original",expected):qualifyStagedAttribution(raw,stage.before,expected);
    const priorSameInput=Object.keys(requiredInput).every(key=>watch[key]===requiredInput[key]);
    writePublic(stage.name+"-qualified.json",{...watch,resourceProof,priorSameInput});
    const {ticks:_ticks,...small}=watch;
    record.result={...small,resourceProof,priorSameInput};
    if(stage.kind==="staged-diagnostic") record.result.attributionOnly=true;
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
  if (stage.name==="checkout-product"&&redStages.some(r=>report.stages.find(row=>row.name===r.name)?.status!=="expected-red")) {
    record.reason="specific old final-window failure not established; not switching to green product";
    persist();return;
  }
  if (stage.before===b&&report.stages.find(row=>row.name==="checkout-product")?.status!=="passed") {
    record.reason="exact green checkout prerequisite not established";persist();return;
  }
  if ((stage.kind||stage.name==="materialize-staged") && cohorts.some(c=>report.stages.find(row=>row.name==="unit-"+c.key)?.status!=="passed")) {
    record.reason="exact complete correctness gate missing or failed; original timed engine not run";
    persist(); return;
  }
  if (stage.kind && report.stages.find(row=>row.name==="materialize-staged")?.status!=="passed") {
    record.reason="staged copy did not pass exact materialization before paired run";persist();return;
  }
  if (stage.kind==="staged-diagnostic" && report.stages.find(row=>row.kind==="original")?.status!=="passed") {
    record.reason="original complete functional evidence not confirmed; paired diagnostic not run";persist();return;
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
      checkDriver(stage.kind);
      if (fs.readdirSync(stage.dir).some((name) => !(stage.kind==="original"?driverNames:derivedNames).includes(name)))
        throw fail("unexpected prior side report or extra driver entry");
    }
    if (stage.cohort) {
      if (report.vitest!=="3.2.7"||JSON.parse(fs.readFileSync(path.join(product,"node_modules/vitest/package.json"),"utf8")).version!=="3.2.7"||
          fs.existsSync(stage.privateReport)||fs.existsSync(stage.receiptFile))
        throw fail("fresh exact installed Vitest/receipt boundary unverified");
      const file=path.join(product,stage.cohort.file);
      if (!fs.lstatSync(file).isFile()||fs.realpathSync.native(file)!==file||digest(fs.readFileSync(file))!==stage.cohort.sha)
        throw fail("actual original unit test source identity differs");
      record.testSourceSha256=stage.cohort.sha;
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
    } else if (stage.cohort) {
      try {record.tests=summarizeUnit(stage,exit.code,log,product,stage.before);}
      catch {record.tests={verdict:"incomplete",reason:"bound original structured test evidence absent or unreadable"};}
      record.status=record.tests.verdict;
      record.reason=record.tests.reason;
      writePublic(stage.name+"-cases.json",record.tests);
    } else {
      if (exit.code !== 0) throw fail("owned setup or git command failed");
      if (stage.name === "pnpm-version") {
        if (fs.readFileSync(log, "utf8").trim() !== "12.10.1") throw fail("pinned pnpm version unverified");
        report.pnpm = "12.10.1";
      }
      if (stage.name === "materialize-staged") {
        const observed=JSON.parse(fs.readFileSync(log,"utf8"));
        if(observed.source!==handoff||observed.original!==driverSha256||observed.derived!==derivedSha256||JSON.stringify(observed.derivedFiles)!==JSON.stringify(["engine.mjs","native-receipt-probe.mjs","staged-index-probe.mjs"]))
          throw fail("fixed staged materialization receipt differs");
        report.stagedDriver={source:handoff,files:checkDriver("staged-diagnostic"),sha256:derivedSha256};
      }
      if (stage.name === "pnpm-store") configureStore(log);
      if (stage.name === "vitest-version") {
        if (!/^vitest\/3\.2\.7(?: +[^\r\n]+)?$/.test(fs.readFileSync(log,"utf8").trim()) ||
            JSON.parse(fs.readFileSync(path.join(product,"node_modules/vitest/package.json"),"utf8")).version!=="3.2.7")
          throw fail("executed and installed Vitest differ from pinned 3.2.7");
        report.vitest="3.2.7";
      }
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
    if (process.versions.node.split(".")[0] !== "24") throw fail("pinned Node major unverified");
    qualifyStagedAttribution=(await import("./a12-staged-attribution/qualify-staged-attribution.mjs")).qualifyStagedAttribution;
    if(typeof qualifyStagedAttribution!=="function")throw fail("pinned staged diagnostic qualifier not callable");
    copyDriver();
    for (const stage of stages()) await runStage(stage);
    const switched=report.stages.find(row=>row.name==="checkout-product")?.status==="passed";
    if (!hardStopped && !interrupted) checkProduct(switched?b:redLeaf);
    const complete = !hardStopped && !interrupted && report.stages.length === stages().length &&
      report.stages.every((stage) => stage.expectedRed?stage.status==="expected-red":stage.status==="passed");
    const actualReds=report.stages.filter(s=>s.expectedRed&&s.status==="expected-red").flatMap(s=>s.tests.redProof??[]);
    report.redWitness={expectedCases:3,qualifiedSuites:report.stages.filter(s=>s.expectedRed&&s.status==="expected-red").length,
      directBehaviorRed:actualReds.filter(s=>s.reasonVerified&&s.classification.startsWith("direct-")).length,
      missingApiOnlyRed:actualReds.filter(s=>s.reasonVerified&&s.classification==="new-wait-api-missing-not-behavior-proof").length,
      actualProof:actualReds,notProductPass:true};
    const verifiedUnits=report.stages.filter(s=>s.name.startsWith("unit-")&&s.tests&&s.status==="passed");
    const observedUnits=report.stages.filter(s=>s.name.startsWith("unit-")&&s.tests?.exactFile&&s.tests?.exactTitles&&s.tests?.zeroUnhandled&&s.tests?.counts);
    report.correctness={expected:63,passedInFullyPassingSuites:verifiedUnits.reduce((sum,s)=>sum+s.tests.counts.passed,0),
      exactObserved:{total:observedUnits.reduce((sum,s)=>sum+s.tests.counts.total,0),
        passed:observedUnits.reduce((sum,s)=>sum+s.tests.counts.passed,0),
        failed:observedUnits.reduce((sum,s)=>sum+s.tests.counts.failed,0),
        skippedOrOther:observedUnits.reduce((sum,s)=>sum+s.tests.counts.skippedOrOther,0)},
      notRunSuites:report.stages.filter(s=>cohorts.some(c=>s.name==="unit-"+c.key)&&s.status==="not run").length,
      expectedSuites:13,verifiedSuites:verifiedUnits.length,zeroSkippedOrUnhandled:verifiedUnits.length===13&&
        verifiedUnits.every(s=>s.tests.zeroUnhandled&&s.tests.counts.skippedOrOther===0)};
    const plain=report.stages.find(s=>s.kind==="original")?.result;
    const stageOrdinary=report.stages.filter(s=>s.name!=="materialize-staged"&&s.kind!=="staged-diagnostic");
    const ordinaryComplete=stageOrdinary.length===22&&stageOrdinary.every(s=>s.expectedRed?s.status==="expected-red":s.status==="passed");
    const originalQualified=!!(ordinaryComplete&&plain&&plain.product===b&&plain.priorSameInput===true&&plain.driverSha256===driverSha256);
    const diagnostic=report.stages.find(s=>s.kind==="staged-diagnostic")?.result;
    const diagnosticQualified=!!(complete&&originalQualified&&diagnostic?.attributionOnly&&diagnostic.product===b&&diagnostic.priorSameInput===true&&diagnostic.driverSha256===derivedSha256);
    report.attribution={qualified:diagnosticQualified,sameHostAsPairedOriginal:diagnosticQualified,attributionOnly:true,derivedDriverSha256:derivedSha256,baselineDriverSha256:driverSha256,
      caseCounts:diagnostic?.counts??null,indexVerified:diagnostic?.indexVerified??null,diagnosticPeakBytes:diagnostic?.workerPeakBytes??null,
      maximumEventTickIntervalMs:diagnostic?.intervalMs?.max??null,maximumLagBeyond20Ms:diagnostic?.lagMs?.max??null,
      qualification:"same owned runner/cgroup and exact product/input; two independent fixture scratch roots, serial original then instrumented diagnostic; only original is performance evidence, no speed-up claim"};
    report.watch={
      originalQualified,priorSameInput:plain?.priorSameInput===true,sameHostAsPrior:false,
      baselineUninstrumented:!!plain,attributionOnly:false,pairedDiagnosticQualified:diagnosticQualified,baselineConfiguration:plain?.configuration??null,
      caseCounts:plain?.counts??null,indexVerified:plain?.indexVerified??null,
      maximumEventTickIntervalMs:plain?.intervalMs?.max??null,maximumLagBeyond20Ms:plain?.lagMs?.max??null,
      originalIntervalStrictlyBelow50Ms:plain?.absoluteIntervalUnder50Ms??null,originalLagBeyond20StrictlyBelow50Ms:plain?.maxLateBeyond20Under50Ms??null,
      note:"One original 20ms heartbeat measures interval and lag. Input hashes are matched to #481, but different hosted run and integrated product: no cross-host percentage speed-up claim. Paired instrumented attribution is separate and never qualifies performance."
    };
    const timingQualified=!!(originalQualified&&plain.absoluteIntervalUnder50Ms&&plain.maxLateBeyond20Under50Ms);
    report.status=!originalQualified?"incomplete original watcher or correctness evidence; see cases":
      !diagnosticQualified?"original functional evidence retained; paired attribution not complete":
      timingQualified?"original exact default 2k met both strict <50ms targets; separate diagnostic qualified, candidate-only":
        "original exact default 2k has an unmet strict heartbeat target; separate diagnostic qualified, not performance acceptance";
    report.ownedWorktreeDisposition = "ephemeral hosted runner teardown, no other worktree touched; per-stage child drains independently verified when receipts present";
    if (!timingQualified || !diagnosticQualified || report.correctness.passedInFullyPassingSuites!==63 || !report.correctness.zeroSkippedOrUnhandled||
        report.redWitness.directBehaviorRed!==3||report.redWitness.missingApiOnlyRed!==0) process.exitCode = 1;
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
