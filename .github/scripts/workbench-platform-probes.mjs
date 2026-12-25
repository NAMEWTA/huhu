// Scoped, disposable Linux QA; unchanged original 10k E2 dispatcher A/B, no final acceptance.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { platformResources, reason as resourceReason, samplePlatformResources } from "./workbench-admission.mjs";
import { summarize } from "./workbench-a12-e2-summary.mjs";
import { cohorts, summarizeA12, unavailableA12 } from "./workbench-a12-report.mjs";

const e = process.env;
const ref = "refs/heads/qa/workbench-delivery-a12-joint-original-r1-20261226";
const a = "81ed9dc1d9374d785c8d5ae99cd5cb6b9af5c0e1";
const b = "7d43c621c56014a6c293248b75b13f67d6fba7df";
const originalMeasuredB = "51bb708c3c9afba8fa6f08689a234b6fe304677b";
const matchedParent = "d2f83f84bbc05f43b1aa15600bbbd1c0abb2c9a7";
const currentBase = "b1fc440b09eb7c0413239cd607887f9af6c937c8";
const historicalB = "ff8605994217f47c754b02c8da2093a92924cf9f";
const candidateDag = {"B":["51bb708c3c9afba8fa6f08689a234b6fe304677b","9cf51d2c4cba1899b0ea2a37d71840967cf86bd1","bffa0ea67f4c58fc764af2681a51ec4173700d8a","7b2912a97420bdc0bcaca71684faa0c1d270540b"],"merged":["bffa0ea67f4c58fc764af2681a51ec4173700d8a","e36bb4a3f243ef49aa1bd7537bbd82168b976b09","40dd0e33c1c8b712552e2078b5176e7c3bd5d899","c44728c1350919ab917236a47e68a2a2591da060"],"format":["7b2912a97420bdc0bcaca71684faa0c1d270540b","97a6b6f9d9773b2163fa810a7593bf6cee11bfdf","26099d040e81fa93523f62317cc8edd2ca946959"],"product":["26099d040e81fa93523f62317cc8edd2ca946959","24f786cf5a66589050ec0b51ea1aa6bfcb526f64","4602e167c60c707204c34fe7bd801c3275ca6f72"],"tests":["4602e167c60c707204c34fe7bd801c3275ca6f72","5fb87e26337a372d00c7a388bd7bc71d0ded4777","815ce5c25f26e8c4bee7366dc39cde707dcf692f"],"mail":["c44728c1350919ab917236a47e68a2a2591da060","dcfa8fc262a393e18858b687c26b6360672a4d4e","815ce5c25f26e8c4bee7366dc39cde707dcf692f"],"anchor":["815ce5c25f26e8c4bee7366dc39cde707dcf692f","609ac5695af6f860e8422016ed2a777e2e7c90ee","a4cb4bdcb7f621413acd83cb72ce25f4609ae0a7","d649fcb320d67fd8d3699fd5d56a56b02053b641"],"integration":["40dd0e33c1c8b712552e2078b5176e7c3bd5d899","14ccef06576e7a94647ab60f5281b8237d53b682","647a83f9b3e8b3e7eb515933148a8f0f50315d75","6612c1604e2f83112b2a188aa3c129e3729ee92e"],"priorB":["ff8605994217f47c754b02c8da2093a92924cf9f","710118c898d59846d84480ceab00574608b56916","455b3195d63e7847a650cdd29c8d5e280442aed2"]};
const testsFirst = "455b3195d63e7847a650cdd29c8d5e280442aed2";
const testParent = "fce78c3466550b9e3311a33bf8157d4d31aa62a6";
const originalBaselineAnchor = "f5f3dffdc50ebf0f5f20c0ab55171cbfc08716b5";
const sideBindings = {"A":{"product":"81ed9dc1d9374d785c8d5ae99cd5cb6b9af5c0e1","tree":"00d55d803d3b2d75d10ca13655785cd0faf0c598","parents":["30104cec0b6b4cbebab9f75a2ea8c8e550f1640a"],"dependencyInputs":[{"file":".node-version","hash":"68ca3fba3b7e864770cb61aeb306d4bd4354b68ab4dd38450860c5d823e42a53"},{"file":"apps/cli/package.json","hash":"6c762be0b42fc5171ac9f7c703a7aa73312e2f58519fb6615d83c3de96579c07"},{"file":"apps/desktop/package.json","hash":"c80e101f781418941de96ad2b68b72cbcc18dc1c6765cf8e22003d31ef09abaa"},{"file":"apps/engine/package.json","hash":"aee3c654be6b3e1f7be8bc8b04f8b1e86d0e71311898f38a070d723293c64a45"},{"file":"apps/server/package.json","hash":"d314434c9ee81933be0400ed3d95921b2820167fa958f995d3c45d377754a56e"},{"file":"apps/web/package.json","hash":"93cf9c241bba25872c7d312fe4b519f287060fa8556f35084b34a4a7dd31d76c"},{"file":"package.json","hash":"4ae79f24d91acf02b03578b8a1379068c69d1eb9955405def64f65e654922e7a"},{"file":"packages/contracts/package.json","hash":"3a9d87aa30bde0e0ba6ca594b7a83f4c21ae92630f5c80313c2daf85627d496e"},{"file":"packages/editor/package.json","hash":"f8531eae5a973ca10c40dba986b3961bad0734cb8f85ca0874175f8e9a873eda"},{"file":"packages/herdr-client/package.json","hash":"aba116d280eee235f7881a34b295e970a65f36f04418d1284ce6325599ae55f4"},{"file":"packages/kernel/package.json","hash":"79548abe7dfc68976b82648625562063ab1445135cbd0b0e8f9835a619fc27ad"},{"file":"packages/ui/package.json","hash":"f0d9ba5c7a80c9ee59335714aa9d7bd8f936221c6b0f8a78143418af7cfda038"},{"file":"packages/vault/package.json","hash":"22694546f4b0216fd28c2715d160d55a2ed8e052a6e391966a51fa5ddb194937"},{"file":"packages/workbench-app/package.json","hash":"77ed445901e3779518928191989b4edc89cc2ed12c0679bbddec0838598bd2d0"},{"file":"packages/workbench/package.json","hash":"63586d13b30e7e1bac78f975e78465e4626c3eeb2f763b88d6d7b0902d8e6845"},{"file":"patches/@handlewithcare%2Fremark-prosemirror@0.1.5.patch","hash":"a6b60cc8640e04973be2c8123e0dbd73156b54388a57cd2b76191c2fd8ac2865"},{"file":"patches/@lingui%2Fcore@6.5.0.patch","hash":"126db40cb2224e90abf5f063d3aa005eb1bc84796d77216d5a9e52d5cd28a656"},{"file":"patches/@pierre%2Ftrees@1.0.0-beta.4.patch","hash":"86ac804ac75d9f365ee9ef918460463a211ac5201ebc3cf04fc0534c5b3adf88"},{"file":"patches/@radix-ui__react-tooltip@1.2.8.patch","hash":"782d82d9e8abae7307ad4b4ab18b1680d374a2ff86f4aaa0a7a1528db1406693"},{"file":"patches/@tiptap%2Fcore@3.22.3.patch","hash":"619667101b0d5793ac96648288bb6c4b64be7916a816b733f973275dba62119d"},{"file":"patches/@tiptap%2Fextension-drag-handle@3.22.3.patch","hash":"1b9619bc7312665109e19145213057775714cfb21879fb32ab1237fbfbffcdc5"},{"file":"patches/@tiptap%2Fy-tiptap@3.0.3.patch","hash":"cf143fe8d2092247ec0d3e596841b684f9f84e37d0eff4a1b45eb89f1e791c43"},{"file":"patches/cmdk@1.1.1.patch","hash":"b06bc76a3813cc8142d7f75f85020a8ebff65a0ee84fac816da25986da6aa2a1"},{"file":"patches/pdfjs-dist@6.3.289.patch","hash":"424fde648e16c965ce45c55bdda49ecb3a4aa992c856900714c841c3f13f8415"},{"file":"patches/prosemirror-view@1.41.8.patch","hash":"d462fc3d252f64b879f0d1f951928c11629c14d84da3912015ae5b4d4cf45271"},{"file":"patches/react-aria@3.53.1.patch","hash":"f6e4186dcdcdbcf3a885f4db5f012ca4ec0332d98c7e0e89a927b55740cd8ad1"},{"file":"patches/react-medium-image-zoom@5.4.3.patch","hash":"d59ed459a6ae570e843d0829f844dde24c0697b883351b198034f47606766517"},{"file":"patches/ssh2@1.17.0.patch","hash":"40faf1f9cf66454e88cc3acc7e842a5f82acbace4255fd39b3171fe5997ec56e"},{"file":"patches/y-indexeddb@9.0.12.patch","hash":"bc95fab9af70f704280673eafabcb5a40cc180fd5122d62e6c44cac2f7076245"},{"file":"plugins/automations/package.json","hash":"ec92ca5dae657dfe0228b9792bf8fc5765981cf74f146f388dc2129f6828d67d"},{"file":"plugins/homecli/package.json","hash":"8c29f7d85efcb1986756378b595b0b0f80051d7232481274ff13bb84dff304fd"},{"file":"plugins/ledger/package.json","hash":"9a9b161925fba24a3025b3bdbbcd095f3290b643b2bf87984122137df43b95aa"},{"file":"plugins/mail/package.json","hash":"d8e606a56cea4eff2e4f9236123edb4c4b09779c1c7a94ada6e22889f3d8cc47"},{"file":"plugins/mcp/package.json","hash":"c9e23c69167d30b956b8566a5c2a56663400249f834401af967444fdd647b54d"},{"file":"plugins/notes/package.json","hash":"e0b56c2452b8e9bdf0ea5a3b6948fce778eb2fd2d2c4886eeb967ba724a6a247"},{"file":"plugins/safe/package.json","hash":"d94c72ecc070d0b06833510cfb51a3ccd12dc90e1d5394106c447a1f3e935990"},{"file":"plugins/ssh/package.json","hash":"4273fb07e03a77ce23f853f15b0e229547c2681601f45608781eb6de930e6078"},{"file":"plugins/tasks/package.json","hash":"30f640209f7b272a77d31ff2b452662481cb3cc75dff99303a7a5459604958bf"},{"file":"plugins/versioning/package.json","hash":"33197607b2d854035898d39bd26ccc9d5547cefd813e594017586ef8486db9dc"},{"file":"pnpm-lock.yaml","hash":"57108dbe532c90ba87807d0845784cbbc108a3d6fa166c34c292c714c003ea8e"},{"file":"pnpm-workspace.yaml","hash":"f9e632d44c0311ff3317975488f9492496bf53029390315412d261b040404985"},{"file":"vendor/cordis/package.json","hash":"40e21346f493718059fbdce21feb2d97213675a5cc95bf901f4a479f5a81d1c5"},{"file":"vendor/cosmokit/package.json","hash":"b62a61317f2a5ce0207226f1ee89543b22c6434b73f006c4daabcb019a55ca74"},{"file":"vendor/timer/package.json","hash":"a6234146e48f78da4a9034d1e88654bc5954c0b1dac35cfa291e96124f9137f2"}],"lockfile":"57108dbe532c90ba87807d0845784cbbc108a3d6fa166c34c292c714c003ea8e","fixtureSha256":"426f3f104e9cfd6478477b776393683a7998ec304a67bd8d61fb079df014aa4d","auditSha256":"98f993eebe4ceaba8d66bbc08ec9fd66d556cbae243b3fb3f7e1496e2e7a29e2"},"B":{"product":"7d43c621c56014a6c293248b75b13f67d6fba7df","tree":"d8a17a907e6680775840a0b2438ef5daf82c89f6","parents":["803a3be776b42b1deec18888e6b951bfcd6f7ad0","b4c0652a33f84ce950db4e8239ceee4168ead9de"],"dependencyInputs":[{"file":".node-version","hash":"68ca3fba3b7e864770cb61aeb306d4bd4354b68ab4dd38450860c5d823e42a53"},{"file":"apps/cli/package.json","hash":"4427902b12cccb55c44e71958d621f0f59915572f423ef303770cfde0407a717"},{"file":"apps/desktop/package.json","hash":"3a3c2ab641fb208592f1638bdfcd51f563749d12813c98295d6e440393375705"},{"file":"apps/engine/package.json","hash":"aee3c654be6b3e1f7be8bc8b04f8b1e86d0e71311898f38a070d723293c64a45"},{"file":"apps/server/package.json","hash":"3b552e01f14900c4edc4f4d764aa3758fb587e9b349f24724d8e8712c408f699"},{"file":"apps/web/package.json","hash":"93cf9c241bba25872c7d312fe4b519f287060fa8556f35084b34a4a7dd31d76c"},{"file":"package.json","hash":"ce9548a9bdcaba097ca322f116edff7ab1bc95fabfd0e7eadd5a64d6770dea25"},{"file":"packages/contracts/package.json","hash":"c5b2ddce026d0022419a0aa39dcba63327f545d69f7fb31bfc3531f1c15fa37c"},{"file":"packages/editor/package.json","hash":"616b99fe2d990e2318c4ad8bb145c699722cc680d7cc9581d3aec3726ffdb5c8"},{"file":"packages/herdr-client/package.json","hash":"aba116d280eee235f7881a34b295e970a65f36f04418d1284ce6325599ae55f4"},{"file":"packages/kernel/package.json","hash":"79548abe7dfc68976b82648625562063ab1445135cbd0b0e8f9835a619fc27ad"},{"file":"packages/ui/package.json","hash":"175cf6b286ef18bcb7106ab5dacf6d9b2ac20f4c951afd41f8e7935c578e6a42"},{"file":"packages/vault/package.json","hash":"a82f45a1526362a2f8f3e5c43e0dd2e89e657eaf4bfbbf453ec7c6c9073cead0"},{"file":"packages/workbench-app/package.json","hash":"03b90844411712a67ae31b73f7b3526f6440e78f3c2a63b263a0f4265c2909e1"},{"file":"packages/workbench/package.json","hash":"a815b081b97b11e09195d8ce3efc78b27f3492579f7991a55e4f83dd08ad56ad"},{"file":"patches/@handlewithcare%2Fremark-prosemirror@0.1.5.patch","hash":"a6b60cc8640e04973be2c8123e0dbd73156b54388a57cd2b76191c2fd8ac2865"},{"file":"patches/@lingui%2Fcore@6.5.0.patch","hash":"126db40cb2224e90abf5f063d3aa005eb1bc84796d77216d5a9e52d5cd28a656"},{"file":"patches/@pierre%2Ftrees@1.0.0-beta.4.patch","hash":"2a1d0187dc55d3b066f106d145841de19640ef2417d331d3ca808ec8ac91d9fc"},{"file":"patches/@radix-ui__react-tooltip@1.2.8.patch","hash":"782d82d9e8abae7307ad4b4ab18b1680d374a2ff86f4aaa0a7a1528db1406693"},{"file":"patches/@tiptap%2Fcore@3.22.3.patch","hash":"619667101b0d5793ac96648288bb6c4b64be7916a816b733f973275dba62119d"},{"file":"patches/@tiptap%2Fextension-drag-handle@3.22.3.patch","hash":"1b9619bc7312665109e19145213057775714cfb21879fb32ab1237fbfbffcdc5"},{"file":"patches/@tiptap%2Fy-tiptap@3.0.3.patch","hash":"cf143fe8d2092247ec0d3e596841b684f9f84e37d0eff4a1b45eb89f1e791c43"},{"file":"patches/cmdk@1.1.1.patch","hash":"b06bc76a3813cc8142d7f75f85020a8ebff65a0ee84fac816da25986da6aa2a1"},{"file":"patches/pdfjs-dist@6.3.289.patch","hash":"424fde648e16c965ce45c55bdda49ecb3a4aa992c856900714c841c3f13f8415"},{"file":"patches/prosemirror-view@1.41.8.patch","hash":"d462fc3d252f64b879f0d1f951928c11629c14d84da3912015ae5b4d4cf45271"},{"file":"patches/react-aria@3.53.1.patch","hash":"f6e4186dcdcdbcf3a885f4db5f012ca4ec0332d98c7e0e89a927b55740cd8ad1"},{"file":"patches/react-medium-image-zoom@5.4.3.patch","hash":"d59ed459a6ae570e843d0829f844dde24c0697b883351b198034f47606766517"},{"file":"patches/ssh2@1.17.0.patch","hash":"40faf1f9cf66454e88cc3acc7e842a5f82acbace4255fd39b3171fe5997ec56e"},{"file":"patches/y-indexeddb@9.0.12.patch","hash":"bc95fab9af70f704280673eafabcb5a40cc180fd5122d62e6c44cac2f7076245"},{"file":"plugins/automations/package.json","hash":"3eeb0a205986cf4a3b77128fdb0024f078411408cec2a731772098a49be2da3b"},{"file":"plugins/homecli/package.json","hash":"4addf4969c333c29cc5e1ca49003a580796addf622378d4f079f3aafb7de3ff0"},{"file":"plugins/ledger/package.json","hash":"ae1a63aba3b26174241048b4aedb14de93c066e792210a3c90bf676250124a83"},{"file":"plugins/mail/package.json","hash":"996153add080af4154dd82656a58b7038de996349a94d8a0aa9f8d2687808690"},{"file":"plugins/mcp/package.json","hash":"07ea83acac15bf57a506c554d9ae2cf3e3a46e93fa1a3115a9cc162ec0bc7b47"},{"file":"plugins/notes/package.json","hash":"738153c2ecd6c885606292dad79eba15b49bf1096f38efabf6cfe0a2bf0a774f"},{"file":"plugins/safe/package.json","hash":"5f8233aece302880c53693373ac958cf6e28dc4a41c12e8e8bef9db54529de2e"},{"file":"plugins/ssh/package.json","hash":"7c04b161fd246c3cdafe6d450e55878eaafe7ebf3cfcf4d42b30e121812d2299"},{"file":"plugins/tasks/package.json","hash":"c0e16e87a8b907e79b810bece601c07be38b82d7d2b6937279e950aeb917bbd4"},{"file":"plugins/versioning/package.json","hash":"3c257f738c9ea01d2ec987065e38397cf8acf656973a7c1f378174b7801098f1"},{"file":"pnpm-lock.yaml","hash":"1af6ff021f9a7cc0d806a3e9c3fdfb2238ca1e66760c41997333a7221abe83a2"},{"file":"pnpm-workspace.yaml","hash":"f9e632d44c0311ff3317975488f9492496bf53029390315412d261b040404985"},{"file":"vendor/cordis/package.json","hash":"40e21346f493718059fbdce21feb2d97213675a5cc95bf901f4a479f5a81d1c5"},{"file":"vendor/cosmokit/package.json","hash":"b62a61317f2a5ce0207226f1ee89543b22c6434b73f006c4daabcb019a55ca74"},{"file":"vendor/timer/package.json","hash":"a6234146e48f78da4a9034d1e88654bc5954c0b1dac35cfa291e96124f9137f2"}],"lockfile":"1af6ff021f9a7cc0d806a3e9c3fdfb2238ca1e66760c41997333a7221abe83a2","fixtureSha256":"306ea0ceb9a85a6760ec765d86bf54bcd54e23bfadec73a71651f6c31ebcdf95","auditSha256":"a7d847dcd0f22f3d32e8896a764674944e81decc4f63c1ea2c828adc3bf9a0e1"}};
const approved = [".github/scripts/workbench-a12-e2-summary.mjs",".github/scripts/workbench-a12-matched-precontrol-guard.py",".github/scripts/workbench-a12-matched-precontrol-report.mjs",".github/scripts/workbench-a12-matched-precontrol.mjs",".github/scripts/workbench-a12-matched-scope.json",".github/scripts/workbench-a12-original-watch-guard.py",".github/scripts/workbench-a12-original-watch.mjs",".github/scripts/workbench-a12-renewal-precontrol-guard.py",".github/scripts/workbench-a12-renewal-precontrol-report.mjs",".github/scripts/workbench-a12-renewal-precontrol.mjs",".github/scripts/workbench-a12-renewal-scope.json",".github/scripts/workbench-a12-report.mjs",".github/scripts/workbench-a12-watch-summary.mjs",".github/scripts/workbench-admission.mjs",".github/scripts/workbench-owned-command.py",".github/scripts/workbench-platform-probes.mjs",".github/workflows/ci.yml"].sort();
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
  purpose: "one original same-host E2 dispatcher pair; 10k authorized synthetic notes, 255 each; temporary batch profile; not final acceptance",
  handoff, driverSha256,
  a, testsFirst, testParent, historicalB, candidateDag, b, originalBaselineAnchor,
  originalA01Baseline: true,
  originalSampleAccounting:{densityCount:5,familiesPerDensity:8,hotRepeatsPerFamily:5,hotPerSide:200,warmupPerSide:40,firstAfterPolicyPerSide:5,fixtureAndControlsPerSide:10,originalCasesPerSide:255,independentPairedExperiments:1},
  intermediateHistoricalOnly: "f7d9fd95a88d07b29976e79dd7fbd06c1000259e",
  lockfiles: {}, dependencyBindings: {},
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
  parent(historicalB, testsFirst);
  parent(testsFirst, testParent);
  requirePaths(b, e.GITHUB_SHA, approved);
  git(qa, "merge-base", "--is-ancestor", originalMeasuredB, currentBase);
  for (const row of [{"commit":"b1fc440b09eb7c0413239cd607887f9af6c937c8","tree":"63c501374e788015464753014173ee8a0ff72963","parents":["da9062402376a62cab88143e3ac59fcdab4de27c","a08d4acaea476232f3c70d72b80a13caf2e5a0a0"]},{"commit":"47d30839b47cca1e6c6037c3e6ee86e1065aaabe","tree":"563bb1552d4ee760c0da43aa5c633ecd3b899516","parents":["b1fc440b09eb7c0413239cd607887f9af6c937c8"]},{"commit":"888e12f33a56f058bb3d4955b417f1ab4529685e","tree":"8007c4c4149939dcbdb33e4288168913da54fa90","parents":["47d30839b47cca1e6c6037c3e6ee86e1065aaabe"]},{"commit":"d2f83f84bbc05f43b1aa15600bbbd1c0abb2c9a7","tree":"15a16d9fa5a8d5861ad78b2230ff7a51c456b86e","parents":["47d30839b47cca1e6c6037c3e6ee86e1065aaabe"]},{"commit":"803a3be776b42b1deec18888e6b951bfcd6f7ad0","tree":"ab1874b8b3b7674c9b1e112532828a523605cca8","parents":["888e12f33a56f058bb3d4955b417f1ab4529685e","d2f83f84bbc05f43b1aa15600bbbd1c0abb2c9a7"]},{"commit":"50f4a2a1d9edab1ac1e8aae064fb1624961d272f","tree":"e68d1b47579a2158c8a652f97a710f409df97954","parents":["888e12f33a56f058bb3d4955b417f1ab4529685e"]},{"commit":"b4c0652a33f84ce950db4e8239ceee4168ead9de","tree":"2ff4dd7f25575f73232ca6ddc5d8f2e5d977eb1b","parents":["50f4a2a1d9edab1ac1e8aae064fb1624961d272f"]},{"commit":"7d43c621c56014a6c293248b75b13f67d6fba7df","tree":"d8a17a907e6680775840a0b2438ef5daf82c89f6","parents":["803a3be776b42b1deec18888e6b951bfcd6f7ad0","b4c0652a33f84ce950db4e8239ceee4168ead9de"]}]) {
    parent(row.commit,row.parents.join(" "));
    if(git(qa,"show","-s","--format=%T",row.commit)!==row.tree)throw fail("fixed joint source tree differs");
  }
  for(const row of [{"from":"b1fc440b09eb7c0413239cd607887f9af6c937c8","to":"47d30839b47cca1e6c6037c3e6ee86e1065aaabe","paths":["packages/kernel/test/knowledge-matched-path-projection.test.ts"]},{"from":"47d30839b47cca1e6c6037c3e6ee86e1065aaabe","to":"888e12f33a56f058bb3d4955b417f1ab4529685e","paths":["packages/kernel/src/knowledge-access.ts"]},{"from":"47d30839b47cca1e6c6037c3e6ee86e1065aaabe","to":"d2f83f84bbc05f43b1aa15600bbbd1c0abb2c9a7","paths":["packages/kernel/test/knowledge-matched-path-projection.test.ts"]},{"from":"888e12f33a56f058bb3d4955b417f1ab4529685e","to":"803a3be776b42b1deec18888e6b951bfcd6f7ad0","paths":["packages/kernel/test/knowledge-matched-path-projection.test.ts"]},{"from":"d2f83f84bbc05f43b1aa15600bbbd1c0abb2c9a7","to":"803a3be776b42b1deec18888e6b951bfcd6f7ad0","paths":["packages/kernel/src/knowledge-access.ts"]},{"from":"888e12f33a56f058bb3d4955b417f1ab4529685e","to":"50f4a2a1d9edab1ac1e8aae064fb1624961d272f","paths":["packages/vault/test/watch-renewed-fresh-owner.test.ts"]},{"from":"50f4a2a1d9edab1ac1e8aae064fb1624961d272f","to":"b4c0652a33f84ce950db4e8239ceee4168ead9de","paths":["apps/engine/src/boot-vault.ts","packages/vault/src/index/vault-index.ts","packages/vault/src/watch/preparation-fence.ts","packages/vault/src/watch/watcher.ts"]},{"from":"803a3be776b42b1deec18888e6b951bfcd6f7ad0","to":"7d43c621c56014a6c293248b75b13f67d6fba7df","paths":["apps/engine/src/boot-vault.ts","packages/vault/src/index/vault-index.ts","packages/vault/src/watch/preparation-fence.ts","packages/vault/src/watch/watcher.ts","packages/vault/test/watch-renewed-fresh-owner.test.ts"]},{"from":"b4c0652a33f84ce950db4e8239ceee4168ead9de","to":"7d43c621c56014a6c293248b75b13f67d6fba7df","paths":["packages/kernel/test/knowledge-matched-path-projection.test.ts"]}])requirePaths(row.from,row.to,row.paths);
  requirePaths(testParent, testsFirst, ["packages/kernel/test/search-confirmed-relative.test.ts"]);
  requirePaths(testsFirst, historicalB, ["packages/kernel/src/knowledge-access.ts"]);
  if (candidateDag.B[0] !== originalMeasuredB || candidateDag.priorB[0] !== historicalB)
    throw fail("candidate DAG root unverified");
  for (const [sha,tree,...parents] of Object.values(candidateDag)) {
    parent(sha, parents.join(" "));
    if (git(qa, "show", "-s", "--format=%T", sha) !== tree)
      throw fail("candidate DAG tree unverified");
  }
  git(qa, "merge-base", "--is-ancestor", historicalB, b);
  requirePaths(candidateDag.anchor[0], candidateDag.tests[0], ["packages/kernel/test/search-projected-hit-native.test.ts"]);
  requirePaths(candidateDag.tests[0], candidateDag.product[0], ["packages/kernel/src/knowledge-access.ts", "packages/kernel/src/knowledge-path-aliases.ts"]);
  requirePaths(candidateDag.product[0], candidateDag.format[0], ["packages/kernel/src/knowledge-access.ts", "packages/kernel/test/search-projected-hit-native.test.ts"]);
  requirePaths(candidateDag.anchor[0], candidateDag.mail[0], ["packages/kernel/test/agents-fresh-skill-workbench.test.ts", "packages/kernel/test/package-progress.test.ts"]);
  requirePaths(candidateDag.merged[0], candidateDag.B[0], ["packages/kernel/src/knowledge-access.ts", "packages/kernel/src/knowledge-path-aliases.ts", "packages/kernel/test/search-projected-hit-native.test.ts"]);
  requirePaths(candidateDag.integration[0], candidateDag.merged[0], ["packages/kernel/test/agents-fresh-skill-workbench.test.ts", "packages/kernel/test/package-progress.test.ts"]);
  if (git(qa, "diff", "--name-only", "--no-renames", a, originalBaselineAnchor, "--", ":!.agents/") !== "")
    throw fail("original A01 product baseline differs from its historical anchor");
  git(qa, "merge-base", "--is-ancestor", a, b);
  for (const [side, entry] of Object.entries(sideBindings)) {
    if (entry.product !== (side === "A" ? a : b) ||
        git(qa, "show", "-s", "--format=%T", entry.product) !== entry.tree ||
        JSON.stringify(git(qa, "show", "-s", "--format=%P", entry.product).split(" ")) !== JSON.stringify(entry.parents) ||
        entry.dependencyInputs.length !== 44)
      throw fail("exact independently frozen product or dependency scope unverified");
    if (JSON.stringify(dependencyInputs(git(qa, "ls-tree", "-r", "--name-only", entry.product).split("\n"))) !==
        JSON.stringify(entry.dependencyInputs.map(row => row.file)))
      throw fail("explicit workspace dependency manifest inventory differs");
  }
  if (sideBindings.A.lockfile === sideBindings.B.lockfile) throw fail("distinct historical dependency locks unverified");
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
  report.ancestry = { base:a, originalBaselineAnchor, testsFirst, testParent, product:b, qa:e.GITHUB_SHA, productParents:sideBindings.B.parents, historicalB, candidateDag };
  report.runner = { release: os.release(), imageOS: e.ImageOS, imageVersion: e.ImageVersion,
    node: process.version, sqlite: process.versions.sqlite };
}
function initDirectory(mode) {
  const base = fs.realpathSync.native(e.RUNNER_TEMP);
  own = path.join(base, `huhu-a12-dispatcher-original-pair-${e.GITHUB_RUN_ID}-${e.GITHUB_RUN_ATTEMPT}`);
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
function checkDriver() {
  const names = fs.readdirSync(driver).filter((name) => name.endsWith(".mjs")).sort();
  if (fs.realpathSync.native(driver) !== driver || JSON.stringify(names) !== JSON.stringify(driverNames))
    throw fail("fixed driver directory or inventory changed");
  const hashes = Object.fromEntries(names.map((name) => {
    const file = path.join(driver, name);
    if (!fs.lstatSync(file).isFile() || fs.realpathSync.native(file) !== file)
      throw fail("fixed driver file identity changed");
    return [name, digest(fs.readFileSync(file))];
  }));
  if (digest(JSON.stringify(hashes)) !== driverSha256) throw fail("fixed driver SHA-256 mismatch");
  return hashes;
}
function copyDriver() {
  fs.mkdirSync(driver, { mode: 0o700 });
  for (const name of driverNames) {
    const bytes = execFileSync("git", ["show", handoff + ":" + driverPath + "/" + name],
      { cwd: qa, timeout: 15_000, maxBuffer: 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] });
    fs.writeFileSync(path.join(driver, name), bytes, { mode: 0o600, flag: "wx" });
  }
  report.driver = { source: handoff, files: checkDriver(), sha256: driverSha256 };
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
const exactSide = expected => expected === a ? "A" : expected === b ? "B" : null;
function checkDependencyBinding(expected) {
  const side = exactSide(expected), binding = sideBindings[side];
  if (!binding || binding.product !== expected) throw fail("unexpected dependency product source");
  const names = git(product, "ls-files", "-z").split("\u0000").filter(Boolean);
  if (JSON.stringify(dependencyInputs(names)) !== JSON.stringify(binding.dependencyInputs.map(row => row.file)))
    throw fail("actual workspace dependency inputs differ from frozen source");
  for (const {file,hash} of binding.dependencyInputs) {
    const target = path.join(product, file);
    if (!fs.lstatSync(target).isFile() || fs.realpathSync.native(target) !== target || digest(fs.readFileSync(target)) !== hash)
      throw fail("actual source-bound dependency input bytes differ");
  }
  for (const [file,hash] of [["packages/kernel/test/search-restricted-fixture.ts",binding.fixtureSha256],
    ["packages/kernel/src/gateway-audit.ts",binding.auditSha256]]) {
    const target=path.join(product,file);
    if (!fs.lstatSync(target).isFile() || fs.realpathSync.native(target)!==target || digest(fs.readFileSync(target))!==hash)
      throw fail("actual ordinary fixture or audit source differs");
  }
  return binding;
}
function workspaceDependencyRoots(expected) {
  const binding = sideBindings[exactSide(expected)];
  if (!binding) throw fail("unknown workspace dependency source");
  const roots = binding.dependencyInputs.filter(({file}) => file === "package.json" || file.endsWith("/package.json"))
    .map(({file}) => file === "package.json" ? "node_modules" : path.posix.dirname(file) + "/node_modules");
  if (roots.length !== 27 || new Set(roots).size !== roots.length || !roots.includes("node_modules"))
    throw fail("exact 27 workspace dependency roots unverified");
  return roots.sort((a,b) => a === "node_modules" ? 1 : b === "node_modules" ? -1 : a < b ? -1 : a > b ? 1 : 0);
}
function optionalStat(file) {
  try { return fs.lstatSync(file,{bigint:true}); }
  catch (error) { if (error?.code === "ENOENT") return null; throw error; }
}
function currentDependencyRoots(expected) {
  const productStat=fs.lstatSync(product,{bigint:true});
  if (!productStat.isDirectory() || fs.realpathSync.native(product)!==product) throw fail("owned product dependency parent unverified");
  const found = [];
  for (const name of workspaceDependencyRoots(expected)) {
    const input=path.join(product,...name.split("/")), parent=path.dirname(input);
    const parentStat=fs.lstatSync(parent,{bigint:true});
    if (!parentStat.isDirectory() || fs.realpathSync.native(parent)!==parent || parentStat.dev!==productStat.dev)
      throw fail("fixed workspace parent is not canonical on owned product device");
    const stat=optionalStat(input);
    if (!stat) continue;
    if (!stat.isDirectory() || fs.realpathSync.native(input)!==input || stat.dev!==productStat.dev)
      throw fail("actual generated dependency root is not an owned canonical directory");
    found.push({name,input,stat});
  }
  // The installed package manifests define the complete allowed set. Ask Git
  // only for the owned product's ignored top-level matches; an unknown output
  // is a real refusal, never a cleanup target.
  const ignored=git(product,"status","--porcelain=v1","--ignored=matching","--untracked-files=normal","-z").split("\u0000").filter(Boolean);
  const names=ignored.map(row => row.startsWith("!! ") ? row.slice(3).replace(/\/$/,"") : null);
  if (names.some(name=>name===null) || new Set(names).size!==names.length ||
      JSON.stringify(names.sort())!==JSON.stringify(found.map(row=>row.name).sort()))
    throw fail("owned ignored-output inventory differs from fixed generated workspace dependencies");
  return found;
}
function verifyFreshDependencyRoots(expected) {
  if (currentDependencyRoots(expected).length!==0) throw fail("independent frozen install is not starting from absent generated dependency roots");
}
let retiredDependencyIdentity = null;
function installedDependencies(expected) {
  if (!e.HUHU_QA_PNPM_STORE_PATH) throw fail("no verified owned frozen dependency store");
  const found=currentDependencyRoots(expected);
  const modules=found.find(row=>row.name==="node_modules");
  if (!modules || (expected===b && (!retiredDependencyIdentity ||
      (modules.stat.dev===retiredDependencyIdentity.dev && modules.stat.ino===retiredDependencyIdentity.ino))))
    throw fail("new actual root dependencies are missing or not independent of the retired old root");
  const info=path.join(product,"node_modules/.modules.yaml");
  if (!fs.lstatSync(info).isFile() || fs.realpathSync.native(info)!==info) throw fail("actual pnpm modules metadata unverified");
  const loader=fs.realpathSync.native(path.join(product,"packages/vault/node_modules/tsx/dist/loader.mjs"));
  const relative=path.relative(path.join(product,"node_modules"),loader);
  if (!relative || path.isAbsolute(relative) || relative===".." || relative.startsWith(".."+path.sep) ||
      !fs.lstatSync(loader).isFile()) throw fail("actual loader is not inside this newly installed product dependency root");
  return { workspaceManifestCount:27, physicalDependencyRoots:found.length, rootInventorySha256:digest(JSON.stringify(found.map(row=>row.name))),
    modulesMetadataSha256:digest(fs.readFileSync(info)), loaderSha256:digest(fs.readFileSync(loader)),
    lockfile:sideBindings[exactSide(expected)].lockfile, freshSeparateInstall:true };
}
function roleTopology(admission) {
  const map=new Map();
  for (const volume of admission.volumes.observed)
    for (const row of volume.paths)
      for (const role of row.roles) {
        if (map.has(role.role)) throw fail("duplicate resource role");
        map.set(role.role,{device:row.device,volume:volume.volumeId,parent:row.resolvedParent});
      }
  return map;
}
function retirementVolumeProof(before, after) {
  const old=roleTopology(before), next=roleTopology(after);
  if (old.size!==next.size || !old.size) throw fail("resource roles changed across owned dependency retirement");
  let changed=0;
  for (const [role, row] of old) {
    const n=next.get(role);
    if (!n || n.device!==row.device || n.volume!==row.volume) throw fail("resource device changed across owned dependency retirement");
    if (n.parent!==row.parent) {
      if (role!=="probe-product-dependencies" || row.parent!==path.join(product,"node_modules") || n.parent!==product)
        throw fail("unexpected canonical resource parent changed");
      changed++;
    }
  }
  if (changed!==1) throw fail("expected exact retired root resource parent change unverified");
  return { comparedRoles:old.size, sameDevices:true, onlyExpectedOwnedParentChanged:true };
}
function retireOwnedDirectories(found) {
  const allowed=new Set(workspaceDependencyRoots(a));
  if (!Array.isArray(found) || !found.length || found.length>allowed.size ||
      new Set(found.map(row=>row.name)).size!==found.length ||
      found.some(row=>!allowed.has(row.name)||row.input!==path.join(product,...row.name.split("/"))))
    throw fail("retirement inventory is not the fixed product workspace dependency set");
  const root=path.join(own,"retired-a");
  const oldRoot=found.find(row=>row.name==="node_modules");
  const parentStat=fs.lstatSync(own,{bigint:true});
  const productStat=fs.lstatSync(product,{bigint:true});
  if (!oldRoot || !parentStat.isDirectory() || !productStat.isDirectory() ||
      fs.realpathSync.native(own)!==own || fs.realpathSync.native(product)!==product ||
      path.dirname(product)!==own || parentStat.dev!==productStat.dev || optionalStat(root))
    throw fail("exact private retirement destination or owned product root unverified");
  fs.mkdirSync(root,{mode:0o700});
  if (fs.realpathSync.native(root)!==root || fs.lstatSync(root,{bigint:true}).dev!==productStat.dev)
    throw fail("private retirement root changed device or parent");
  const rootIdentity=fs.lstatSync(root,{bigint:true});
  let count=0;
  for (const row of found) {
    const liveRoot=fs.lstatSync(root,{bigint:true});
    const sourceParent=path.dirname(row.input);
    if (liveRoot.dev!==rootIdentity.dev || liveRoot.ino!==rootIdentity.ino ||
        fs.realpathSync.native(root)!==root || fs.realpathSync.native(sourceParent)!==sourceParent)
      throw fail("retirement parent identity changed");
    const destination=path.join(root,"m"+String(count).padStart(2,"0"));
    const current=optionalStat(row.input);
    if (!current?.isDirectory() || current.dev!==row.stat.dev || current.ino!==row.stat.ino ||
        fs.realpathSync.native(row.input)!==row.input || optionalStat(destination))
      throw fail("known generated directory identity changed before retirement");
    fs.renameSync(row.input,destination); // same device, no copy, no following nested symlinks
    const moved=optionalStat(destination);
    if (optionalStat(row.input) || !moved?.isDirectory() || moved.dev!==row.stat.dev || moved.ino!==row.stat.ino ||
        fs.realpathSync.native(destination)!==destination)
      throw fail("owned retirement did not preserve exact physical identity");
    count++;
  }
  const finalProduct=fs.lstatSync(product,{bigint:true});
  if (finalProduct.ino!==productStat.ino || finalProduct.dev!==productStat.dev || fs.realpathSync.native(product)!==product)
    throw fail("registered product directory changed during dependency retirement");
  retiredDependencyIdentity={dev:oldRoot.stat.dev,ino:oldRoot.stat.ino};
  return { count, inventorySha256:digest(JSON.stringify(found.map(row=>row.name))), sameDevice:true,
    sourceDirectoriesAbsent:true, physicalIdentitiesPreserved:true, productIdentityUnchanged:true, generatedBytesRetained:true };
}
async function runRetirementStage(stage) {
  const record={name:stage.name,before:a,expectedAfter:a,status:"not run",at:new Date().toISOString()};
  report.stages.push(record); persist();
  if (hardStopped || interrupted) { record.reason="hard stop or interruption";persist();return; }
  try {
    const measure=report.stages.find(row=>row.name==="a12dispatcha");
    if (!measure || measure.supervisor?.outcome!=="child-exit" || measure.supervisor.drained!==true ||
        !["passed","incomplete"].includes(measure.status) || !report.dependencyBindings.A ||
        report.lockfiles.A!==sideBindings.A.lockfile)
      throw fail("prior owned A process tree or installed dependency scope not proved");
    checkProduct(a); checkDependencyBinding(a);
    const found=currentDependencyRoots(a);
    if (found.length!==report.dependencyBindings.A.physicalDependencyRoots ||
        digest(JSON.stringify(found.map(row=>row.name)))!==report.dependencyBindings.A.rootInventorySha256)
      throw fail("old generated workspace inventory changed during the actual measurement");
    const pre=admission(stage.name+"-before");
    const initial=verifiedSample(pre);
    if (!initialFloor(initial)) throw fail("resource floor before owned retirement unproved");
    const start=performance.now();
    record.retirement=retireOwnedDirectories(found);
    // Moving only the known root means this one role's nearest existing
    // parent intentionally changes. Do not sample it against a stale parent;
    // independently qualify BOTH sides and require every role/device to agree.
    const post=admission(stage.name+"-after");
    const final=verifiedSample(post);
    record.wallMs=performance.now()-start;
    if (record.wallMs>5000 || !initialFloor(final) || !sameOom(initial.oomCounters,final.oomCounters))
      throw fail("owned retirement crossed resource, time or OOM floor");
    record.volume=retirementVolumeProof(pre,post);
    verifyFreshDependencyRoots(a); checkProduct(a);
    record.observedAfter=a;record.status="passed";
  } catch (error) {
    record.status="failed";record.reason=resourceReason(error);hardStopped=true;
  } finally {
    persist();console.log(stage.name,record.status,record.reason??"");
  }
}

function stages() {
  const items = [
    { name: "create-product", before: null, after: a, args: ["git", "worktree", "add", "--detach", product, a], seconds: 120 },
    { name: "pnpm-version", before: a, after: a, args: ["pnpm", "--version"], seconds: 60 },
    { name: "pnpm-store", before: a, after: a, args: ["pnpm", "store", "path", "--store-dir=" + storeBase], seconds: 60 },
    { name: "frozen-install-a", before: a, after: a, args: ["pnpm", "install", "--frozen-lockfile", "--store-dir=" + storeBase], seconds: 40 * 60 },
  ];
  const measure = (side, sha, label) => items.push({
    name: label, side, label, before: sha, after: sha, seconds: 12 * 60,
    args: ["node", path.join(driver, "run.mjs"), "--root", product, "--phase", "dispatcher",
      "--label", label, "--power", "unknown", "--idle", "shared", "--timeout-sec", "600",
      "--resource-budget", "10,3,40,10"],
  });
  measure("A", a, "a12dispatcha");
  items.push({ name: "retire-a-dependencies", before: a, after: a, retirement: true });
  items.push({ name: "switch-b", before: a, after: b, args: ["git", "switch", "--detach", b], seconds: 120 });
  items.push({ name: "frozen-install-b", before: b, after: b,
    args: ["pnpm", "install", "--frozen-lockfile", "--store-dir=" + storeBase], seconds: 40 * 60 });
  measure("B", b, "a12dispatchb");
  items.push({ name: "vitest-version-b", before: b, after: b, args: ["pnpm", "exec", "vitest", "--version"], seconds: 60 });
  const cohort = cohorts[0], name = "b-confirmed-relative";
  if (cohorts.length !== 1 || cohort.file !== "packages/kernel/test/search-confirmed-relative.test.ts" || cohort.titles.length !== 3)
    throw fail("ordinary new equivalence cohort unverified");
  items.push({ name, before: b, after: b, cohort, seconds: 5 * 60,
    args: ["pnpm", "exec", "vitest", "run", cohort.file, "--maxWorkers=1", "--minWorkers=1",
      "--reporter=default", "--reporter=json", "--reporter=" + path.join(qa, ".github/scripts/workbench-a12-report.mjs"),
      "--outputFile.json=" + path.join(own, name + ".json")],
    privateReport: path.join(own, name + ".json"), receiptFile: path.join(own, name + "-vitest-receipt.json"),
  });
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
const tiers = [0, 1, 10, 50, 100];
const groups = ["rare", "wide", "miss", "prefix", "multi", "boundary", "wide1", "wide200"];
const sampleNames = new Set(["dispatcher.fixture", "control.revoked", "control.http.wide",
  "control.http.rare", "control.notExposed"]);
for (const pct of tiers) {
  sampleNames.add("control.members." + pct);
  sampleNames.add("dispatch." + pct + ".firstAfterPolicy.rare");
  for (const kind of groups) {
    sampleNames.add("dispatch." + pct + ".warmup." + kind);
    sampleNames.add("dispatch." + pct + ".hot." + kind);
  }
}
const statuses = new Set(["ok", "failed", "timeout", "skipped"]);
const validNumber = (v) => typeof v === "number" && Number.isFinite(v) && v >= 0;
const reasonCategories = new Set(["not-reached", "deadline", "resource-floor", "operation-over-budget",
  "audit-did-not-advance", "audit-physical-did-not-advance", "score-order-or-cutoff", "revoke-leak",
  "outside-visible-corpus", "independent-score-rank-or-fields", "confirm-cleanup", "confirm-tree-exit",
  "checkout-changed", "driver-changed", "interrupted", "unexpected-error"]);
function allowedReason(reason) {
  return reasonCategories.has(reason) ? reason : reason ? "other" : null;
}
function sideReport(stage) {
  const prefix = new RegExp("^" + stage.label + "-[0-9TZ]+-[0-9a-f]{8}$");
  const names = fs.readdirSync(driver).filter((name) => prefix.test(name));
  if (names.length !== 1) throw fail("exact fresh driver report directory is not unique");
  const directory = path.join(driver, names[0]);
  const file = path.join(directory, "report.json");
  if (!fs.lstatSync(directory).isDirectory() || fs.realpathSync.native(directory) !== directory ||
      !fs.lstatSync(file).isFile() || fs.realpathSync.native(file) !== file || fs.statSync(file).size > 16 * 1024 * 1024)
    throw fail("original report path or size unverified");
  return fs.readFileSync(file, "utf8");
}
function originalSampleUtc(value) {
  return typeof value==="string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString()===value ? value : null;
}
function originalSampleBoundary(sample) {
  const beginUtc=originalSampleUtc(sample.beginUtc),endUtc=originalSampleUtc(sample.endUtc);
  // Retain native original UTC fields, never manufacture from total elapsed or substitute clocks.
  return {beginUtc,endUtc,utcOrderEstablished:beginUtc!==null&&endUtc!==null&&Date.parse(endUtc)>=Date.parse(beginUtc)};
}
function partial(raw, stage) {
  const value = JSON.parse(raw);
  if (value.sha !== stage.before || value.id?.startsWith(stage.label + "-") !== true ||
      value.schema !== 2 || value.experiment !== "A01-E2-calibrated" ||
      JSON.stringify(value.phases) !== '["dispatcher"]' ||
      !Array.isArray(value.stages) || value.stages.length !== 1 ||
      !Array.isArray(value.stages[0].samples))
    throw fail("original side report identity unverified");
  const st = value.stages[0];
  if (st.name !== "dispatcher") throw fail("unexpected original phase");
  const rows = st.samples.map((sample) => ({
    name: sampleNames.has(sample.name) ? sample.name : "unplanned",
    status: statuses.has(sample.status) ? sample.status : "unverified",
    reason: allowedReason(sample.reason),
    ...(sampleNames.has(sample.name) && originalSampleBoundary(sample)),
    ...(validNumber(sample.ms) && { ms: sample.ms }),
    ...(validNumber(sample.wallMs) && { wallMs: sample.wallMs }),
    ...(validNumber(sample.verifyMs) && { verifyMs: sample.verifyMs }),
    ...(Number.isInteger(sample.meta?.n) && sample.meta.n >= 0 && sample.meta.n <= 5 && { ordinal: sample.meta.n }),
  }));
  const counts = Object.fromEntries([...statuses, "unverified"].map((status) =>
    [status, rows.filter((row) => row.status === status).length]));
  const hotByTier = tiers.map((pct) => {
    const hot = rows.filter((row) => row.name.startsWith("dispatch." + pct + ".hot."));
    const values = hot.filter((row) => row.status === "ok" && validNumber(row.ms)).map((row) => row.ms).sort((x,y) => x-y);
    return { pct, attempts: hot.length, valid: values.length, p95Ms: values[Math.ceil(values.length * 0.95) - 1] ?? null };
  });
  return { value, sanitized: { side: stage.side, product: stage.before, planned: 255,
    rawReportSha256: digest(raw), status: ["complete", "partial", "failed", "running"].includes(value.state) ? value.state : "unverified",
    reason: allowedReason(value.stopped), cases: rows, counts, hotByTier,
    originalUtcBoundaries:{expected:255,observed:rows.filter(row=>row.beginUtc!==null&&row.endUtc!==null&&row.utcOrderEstablished===true).length,
      clock:"original worker measurement UTC, durations remain original monotonic ms; this is not a second stopwatch"} } };
}
function qualifyDriver(value, stage) {
  const st = value.stages[0];
  if (value.checkoutHash !== digest(product) || value.lockfile !== sideBindings[stage.side].lockfile ||
      value.lockfile !== report.lockfiles[stage.side] ||
      digest(JSON.stringify(value.driver)) !== driverSha256 ||
      JSON.stringify(value.resourceBudget) !== JSON.stringify(driverBudget) || value.timeoutSecondsPerWorker !== 600 ||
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
  const raw = sideReport(stage);
  const { value, sanitized } = partial(raw, stage);
  const summaryName = stage.name + "-observations.json";
  writePublic(summaryName, sanitized);
  record.results = { observations: summaryName, counts: sanitized.counts, hotByTier: sanitized.hotByTier,
    rawReportSha256: sanitized.rawReportSha256,originalUtcBoundaries:sanitized.originalUtcBoundaries };
  if (!qualify) return false;
  const resourceProof = qualifyDriver(value, stage);
  let summary;
  try {
    summary = summarize(raw, stage.side);
    if(sanitized.originalUtcBoundaries.observed!==255)throw fail("original UTC sample boundaries incomplete");
  } catch {
    // Invalid substantive result cannot qualify the pair, but a fully
    // resource-qualified, drained, clean A may be followed by an independent B.
    record.reason = "original side did not establish all strict 255-case invariants";
    return false;
  }
  writePublic(stage.name + "-qualified.json", { ...summary, resourceProof });
  record.result = { ...summary, resourceProof };
  return true;
}

async function runStage(stage) {
  if (stage.retirement) return runRetirementStage(stage);
  const record = {
    name: stage.name, before: stage.before, expectedAfter: stage.after,
    side: stage.side ?? null, selection: stage.side ? "original dispatcher (255)" : stage.cohort?.file ?? null,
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
    if (stage.before) checkDependencyBinding(stage.before);
    if (["frozen-install-a", "frozen-install-b"].includes(stage.name)) verifyFreshDependencyRoots(stage.before);
    if (stage.side && (report.lockfiles[stage.side] !== sideBindings[stage.side].lockfile || !report.dependencyBindings[stage.side]))
      throw fail("side's independent frozen install receipt unverified");
    if (stage.cohort) {
      if (report.vitest !== "3.2.7" ||
          JSON.parse(fs.readFileSync(path.join(product, "node_modules/vitest/package.json"), "utf8")).version !== "3.2.7" ||
          fs.existsSync(stage.privateReport) || fs.existsSync(stage.receiptFile))
        throw fail("new exact ordinary test environment unverified");
      const file = path.join(product, stage.cohort.file);
      if (fs.realpathSync.native(file) !== file || digest(fs.readFileSync(file)) !== stage.cohort.hash)
        throw fail("new ordinary test source changed");
      record.testSourceSha256 = stage.cohort.hash;
    }
    if (stage.side) {
      checkDriver();
      if (fs.readdirSync(driver).some((name) => name.startsWith(stage.label + "-")))
        throw fail("unexpected prior side report");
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
          HUHU_QA_STAGE_NAME: stage.name, HUHU_RESTRICTED_PERF: "",
          ...(stage.cohort && { HUHU_QA_CASE_FILE: stage.cohort.file, HUHU_QA_CASE_STAGE: stage.name,
            HUHU_QA_CASE_SHA: stage.before, HUHU_QA_VITEST_RECEIPT: stage.receiptFile }),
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
    checkDependencyBinding(stage.after);
    record.observedAfter = stage.after;
    if (stage.side) {
      checkDriver();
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
      try { record.tests = summarizeA12(stage.privateReport, log, stage.receiptFile, product, stage.name,
        stage.before, stage.cohort, false, exit.code); }
      catch { record.tests = unavailableA12(log, stage.cohort); }
      record.status = record.tests.verdict;
      record.reason = record.tests.reason;
      writePublic(stage.name + "-cases.json", record.tests);
    } else {
      if (exit.code !== 0) throw fail("owned setup or git command failed");
      if (stage.name === "pnpm-version") {
        if (fs.readFileSync(log, "utf8").trim() !== "12.10.1") throw fail("pinned pnpm version unverified");
        report.pnpm = "12.10.1";
      }
      if (stage.name === "pnpm-store") configureStore(log);
      if (stage.name === "vitest-version-b") {
        const actual = fs.readFileSync(log, "utf8").trim();
        if (!/^vitest\/3\.2\.7(?: +[^\r\n]+)?$/.test(actual) ||
            JSON.parse(fs.readFileSync(path.join(product, "node_modules/vitest/package.json"), "utf8")).version !== "3.2.7")
          throw fail("actual Vitest and installed version differ from 3.2.7");
        report.vitest = "3.2.7";
      }
      if (["frozen-install-a", "frozen-install-b"].includes(stage.name)) {
        const side = stage.name.endsWith("-a") ? "A" : "B";
        report.dependencyBindings[side] = installedDependencies(stage.after);
        report.lockfiles[side] = sideBindings[side].lockfile;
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
    if (stage.side && exited && !record.results) {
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
    if (!hardStopped && !interrupted) checkProduct(b);
    const complete = !hardStopped && !interrupted && report.stages.length === stages().length &&
      report.stages.every((stage) => stage.status === "passed");
    const left = report.stages.find((stage) => stage.side === "A")?.result;
    const right = report.stages.find((stage) => stage.side === "B")?.result;
    const equal = (x,y) => JSON.stringify(x) === JSON.stringify(y);
    const pairDrained = ["A","B"].every((side) => { const item = report.stages.find((stage) => stage.side === side); return item?.status === "passed" && item.supervisor?.drained === true; });
    const comparable = !!(pairDrained && left && right && left.product === a && right.product === b &&
      left.inputDigest === right.inputDigest && left.driverSha256 === right.driverSha256 &&
      left.corpusSha256 === right.corpusSha256 && left.diskCorpusSha256 === right.diskCorpusSha256 &&
      left.checkoutHash === right.checkoutHash && left.lockfile === sideBindings.A.lockfile &&
      right.lockfile === sideBindings.B.lockfile && report.lockfiles.A === left.lockfile &&
      report.lockfiles.B === right.lockfile && report.stages.find(stage => stage.name === "retire-a-dependencies")?.status === "passed" &&
      equal(left.versions, right.versions) && equal(left.sourceBudget, right.sourceBudget) &&
      equal(left.resourceProof.hierarchy, right.resourceProof.hierarchy));
    report.pair = { comparable, pairedRuns: comparable ? 1 : 0,
      evidenceType: "single same-host unchanged driver, original A01 baseline and candidate independently frozen locks; not final acceptance",
      targetP95Ms: 25, BWithinTarget: comparable ? right.ratioP95WithinTarget && right.allKindsWithinTarget : null,
      ...(comparable && { inputDigest: left.inputDigest, lockfiles: { A: left.lockfile, B: right.lockfile },
        physicalAudit: { A: left.audit, B: right.audit }, hot: left.reports.map((row, i) => ({
        pct: row.pct, A: row.hot.p95, B: right.reports[i].hot.p95,
        perKind: row.perKind.map((kind, k) => ({ kind: kind.kind, A: kind.p95, B: right.reports[i].perKind[k].p95 })),
      })) }) };
    report.fullQualificationStagesComplete = complete;
    report.status = !complete ? "incomplete qualification; use individual recorded side status" : !comparable ? "incomplete or non-comparable pair" :
      report.pair.BWithinTarget ? "qualified single pair; B original dispatcher p95 targets met in this pair only" :
        "qualified single pair; performance target unmet";
    report.ownedWorktreeDisposition = "ephemeral hosted runner teardown, no other worktree touched";
    if (!complete || !comparable || !report.pair.BWithinTarget) process.exitCode = 1;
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
