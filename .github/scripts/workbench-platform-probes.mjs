// Scoped disposable Linux joint ordinary CI. No version, release, deployment, or whole-ticket acceptance.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
import { platformResources, reason as resourceReason, samplePlatformResources } from "./workbench-admission.mjs";
import { bound, cohorts, nodeCohorts, witnesses, summarizeUnit, summarizeNode, summarizeBrowser, summarizeB15Phases, qualityDiagnostics } from "./workbench-scoped-ordinary-report.mjs";

const e = process.env;
const ref = "refs/heads/qa/workbench-delivery-joint-ordinary-r13-20261225";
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
  purpose:"Ordinary unit and native host witnesses on the single exact integration tree; not A24, release or specialized security reproduction",
  productSource:b,productTree:tree,sourceTips,expectedInventory:bound.expectedCounts,expectedPartitions:bound.partitions,
  candidate: e.GITHUB_SHA,
  ticketLabels:bound.ticketLabels,
  run: e.GITHUB_RUN_ID,
  attempt: e.GITHUB_RUN_ATTEMPT,
  thresholds: { startMemoryGiB: 10, startVolumeGiB: 40, stopMemoryGiB: 3, consecutiveLow: 2,
    stopVolumeGiB: 10, maximumUsedPercent: 85, maximumInodePercent: 90, sampleIntervalMs: 4000 },
  stages: [],
};
let own, publicDir, product, scratch, storeBase;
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
// Pure whole-scope admission, called before any resource or worktree setup.
function validateBoundScope() {
  if(bound.status!=="BOUND-REVIEWED"||bound.qualityInventoryReviewed!==true||![b,tree,...(sourceTips??[]),...(productParents??[])].every(x=>typeof x==="string"&&/^[a-f0-9]{40}$/.test(x))||!Array.isArray(sourceTips)||!sourceTips.length||!Array.isArray(productParents)||!productParents.length||typeof bound.version!=="string"||!/^\d+\.\d+\.\d+$/.test(bound.version)||bound.branch!==ref.slice("refs/heads/".length))throw fail("joint scope remains unbound or incomplete");
  const all=[...cohorts,...nodeCohorts,...witnesses];
  if(all.some(x=>!/^[a-z-]+$/.test(x.key)||!/^([a-z0-9_./-]+)\.(ts|tsx|mjs)$/.test(x.file)||x.file.includes("..")||!/^([a-f0-9]{64})$/.test(x.hash)||!Array.isArray(x.titles)||!x.titles.length||new Set(x.titles).size!==x.titles.length)||cohorts.some(x=>!["full","selected"].includes(x.mode)||x.count!==x.titles.length)||nodeCohorts.some(x=>x.count!==x.titles.length)||witnesses.some(x=>!Number.isSafeInteger(x.line)||x.line<1)||new Set(all.map(x=>x.key)).size!==all.length)throw fail("joint exact ordinary scope invalid");
  if(witnesses.some(w=>w.key==="dashboard-native-web")&&
    (Object.keys(bound.dashboardHelper??{}).sort().join(",")!=="file,hash"||
    bound.dashboardHelper.file!=="tests/e2e/helpers/dashboard-card-settings.ts"||
    !/^[a-f0-9]{64}$/.test(bound.dashboardHelper.hash)))throw fail("fixed B15 helper identity unverified");
  if(cohorts.some(c=>c.key==="file-tree-feedback")){
    const source=bound.dynamicRegistrations?.fileTreeSpriteSource;
    if(Object.keys(source??{}).sort().join(",")!=="file,hash"||
      source.file!=="packages/editor/src/vendor/open-knowledge/app/src/components/file-tree-icon-sprite.ts"||
      !/^[a-f0-9]{64}$/.test(source.hash))throw fail("fixed host dynamic title definition unverified");
  }
  const support=["apps/desktop/electron.vite.config.ts","scripts/check-asar-contents.mjs","scripts/write-build-info.mjs","tests/e2e/helpers/launch.ts","tests/e2e/helpers/owned-desktop-close.ts","tests/e2e/helpers/core-cleanup.ts","scripts/renderer-graph-plugin.ts","scripts/renderer-projection.mjs","packages/contracts/src/renderer-assets.ts","apps/desktop/src/main/index.ts","apps/desktop/src/main/renderer-assets.ts","apps/web/vite.config.ts","package.json","pnpm-lock.yaml","pnpm-workspace.yaml","patches/@pierre%2Ftrees@1.0.0-beta.4.patch","packages/ui/src/components/AnchoredPopover.tsx","plugins/tasks/src/ui/TaskReminderPlans.tsx","plugins/notes/src/ui/viewers/ImageAndUnknown.tsx","plugins/tasks/src/ui/TaskReferenceCreate.tsx","plugins/tasks/src/ui/TaskReferenceRows.tsx","packages/editor/src/host/editor-language-notice.tsx","packages/editor/src/vendor/open-knowledge/app/src/editor/components/NodePropertyPanel.tsx","packages/ui/package.json","packages/ui/src/styles/components/core-interactions.css","packages/ui/src/styles/components/core.css","packages/ui/src/styles/components/workspace-page-content.css","packages/ui/src/styles/index.css","packages/ui/src/styles/style-parts/workbench-control-interactions.css","packages/ui/src/styles/style-parts/workbench-workspace-page-content.css","packages/workbench-app/src/access-skin.tsx","packages/workbench-app/src/workspace-skin.ts","scripts/workbench-access-preloads.ts","packages/ui/src/components/ui.tsx","packages/ui/src/styles/components/btn.css","packages/ui/src/components/ContentButton.tsx","packages/ui/src/styles/components/content-controls.css","packages/workbench/src/notifications/NotificationList.tsx","packages/workbench/src/notifications/NotificationPanel.tsx","packages/ui/src/styles/components/overlays.css","packages/ui/src/components/Disclosure.tsx","packages/ui/src/controls.ts","packages/ui/src/index.ts","plugins/ssh/src/ui/FileTableDataRow.tsx","packages/editor/build/aliases.mjs","packages/editor/test/vendor-jsdom-setup.ts","packages/editor/tsconfig.host.json","packages/editor/tsconfig.vendor.json","patches/prosemirror-view@1.41.8.patch","apps/desktop/src/main/engine-supervisor.ts","packages/ui/src/components/Dialog.tsx","plugins/notes/src/ui/NotesModule.tsx","plugins/notes/src/ui/NoteDocument.tsx","plugins/notes/src/ui/documents/NoteEditorSurface.tsx","packages/editor/src/rich/EditorAssetMenu.tsx","packages/editor/src/rich/rich.d.ts","packages/editor/src/rich/index.ts","packages/editor/src/vendor/open-knowledge/app/src/editor/active-editor.ts","packages/editor/src/vendor/open-knowledge/app/src/editor/utils/get-editor-view.ts","packages/editor/vitest.config.ts","packages/editor/package.json","packages/editor/tsconfig.json","vitest.workspace.ts","packages/editor/build/check-host-types.mjs","packages/editor/build/typecheck-projects.test.mjs","scripts/check-ui-authors.mjs","packages/workbench/src/gateway/gateway.css","packages/workbench/src/launch/workbench-tour.css","packages/workbench/src/notifications/notification-list.css","plugins/ssh/src/ui/files.css","plugins/notes/src/ui/viewers/viewers.css","plugins/tasks/src/ui/tasks.css","tests/e2e/helpers/public-workbench.ts","tests/e2e/helpers/tree.ts","tests/e2e/knowledge/session-slow-bridge.ts","apps/desktop/test/renderer-style-slot-order.test.ts","apps/desktop/test/retired-renderer-css.test.ts","packages/ui/src/styles/components/workspace-separators.css","packages/ui/test/access-style-topology.test.ts","plugins/ledger/test/backup-engine.test.ts","plugins/notes/src/ui/archives/ArchiveBodyEditor.tsx","plugins/notes/src/ui/archives/ArchiveBrowser.tsx","plugins/notes/src/ui/archives/ArchiveRecordFields.tsx","plugins/notes/src/ui/archives/ArchiveTypeCollection.tsx","plugins/notes/src/ui/archives/ArchivesHome.tsx","plugins/notes/src/ui/archives/ArchivesViews.tsx","plugins/notes/src/ui/archives/archive-view-lifecycle.ts","plugins/notes/test/archive-browser.test.tsx","plugins/tasks/src/ui/TaskPages.tsx","plugins/tasks/test/service.test.ts","plugins/tasks/test/task-folder-copy.test.ts","plugins/tasks/test/task-folder-views.test.tsx","plugins/versioning/src/engine/sync-preview-reader.ts","plugins/versioning/src/engine/sync.ts","plugins/versioning/test/sync.test.ts","tests/e2e/helpers/access-skin-receipt.ts","packages/vault/src/index/vault-index.ts","packages/workbench/src/home/DashboardCatalog.tsx","packages/workbench/test/dashboard-catalog.test.tsx","plugins/ledger/src/ui/RecordActions.tsx","plugins/ledger/src/ui/Records.tsx","plugins/ledger/src/ui/financial-record-route.ts","plugins/ledger/test/financial-note-policy-boundary-repro.test.tsx","plugins/ledger/test/record-deletion.test.tsx","plugins/mcp/src/ui/CatalogFilter.tsx","plugins/mcp/src/ui/McpSection.tsx","plugins/mcp/src/ui/ToolPolicyCatalog.tsx","plugins/mcp/src/ui/public-catalog-view.ts","plugins/mcp/src/ui/use-public-catalog-route.ts","plugins/mcp/test/public-catalog-policy-boundary.test.tsx","plugins/notes/test/note-saved-timeline.test.tsx","plugins/notes/test/tree-path-actions.test.ts","plugins/versioning/src/engine/sync-transport.ts","packages/vault/src/operations.ts","tests/fixtures/owned-crash.ts"];
  if(!Array.isArray(bound.supportInputs)||bound.supportInputs.length!==support.length||bound.supportInputs.some((x,i)=>
    Object.keys(x??{}).sort().join(",")!=="file,hash"||x.file!==support[i]||!/^[a-f0-9]{64}$/.test(x.hash)))throw fail("exact R10 build, quality, editor and owned-close input scope unverified");
  const labels=bound.ticketLabels;
  const intended=["lint","typecheck","format","product-build","web-build",...cohorts.map(c=>"unit-"+c.key),...nodeCohorts.map(c=>"node-"+c.key),...witnesses.map(c=>"browser-"+c.key)];
  if(!labels||new Set(Object.keys(labels)).size!==intended.length||intended.some(k=>!Array.isArray(labels[k])||!labels[k].length||new Set(labels[k]).size!==labels[k].length||labels[k].some(t=>!/^A(?:0[1-9]|1[0-9]|2[0-4])$|^B(?:0[1-9]|1[0-5])$/.test(t))))throw fail("original ticket scope labels unverified");
  if(bound.expectedCounts.vitestIntended!==cohorts.reduce((n,c)=>n+c.count,0)||bound.expectedCounts.node!==nodeCohorts.reduce((n,c)=>n+c.count,0)||bound.expectedCounts.browser!==witnesses.reduce((n,c)=>n+c.titles.length,0))throw fail("bound expected counts inconsistent");
  const partitions=bound.partitions;
  const exactPartitions={"originalR8":{"unitKeys":["image-view","versioning-entry","file-viewer-routing","file-tree-feedback","workbench-baseline","workbench-discard","discard-ui","owned-close"],"witnessKeys":["attachment-in-flight","attachment-native-web","versioning-desktop","discard-native","tree-desktop-paths","task-links-narrow","dashboard-native-web"],"vitestIntended":102,"browser":7},"additionalB11":{"unitKeys":["b-eleven-create-parent","b-eleven-create-engine","b-eleven-create-ui"],"witnessKeys":["b-eleven-create-native"],"vitestIntended":5,"browser":1},"additionalB10MenuHandoff":{"unitKeys":["image-view-menu-handoff"],"witnessKeys":[],"vitestIntended":2,"browser":0},"additionalB09PointerShared":{"unitKeys":["file-tree-pointer-focus","file-tree-shared"],"witnessKeys":[],"vitestIntended":10,"browser":0},"additionalB12Dismissal":{"unitKeys":["anchored-popover","task-reminder-plans"],"witnessKeys":[],"vitestIntended":34,"browser":0},"additionalB11Focus":{"unitKeys":["b-eleven-create-focus"],"witnessKeys":[],"vitestIntended":7,"browser":0},"additionalB10DocumentHandoff":{"unitKeys":["image-view-document-handoff","editor-document-focus"],"witnessKeys":[],"vitestIntended":6,"browser":0},"additionalB09StableHitDiagnostic":{"unitKeys":[],"witnessKeys":["tree-desktop-stable-hit-control"],"vitestIntended":0,"browser":1},"additionalA23SharedMediaControls":{"unitKeys":[],"witnessKeys":["a-twenty-three-image-desktop","a-twenty-three-image-web"],"vitestIntended":0,"browser":2}};
  if(JSON.stringify(partitions)!==JSON.stringify(exactPartitions))throw fail("fixed R10 original and additional partitions differ");
  const fixedNativeWitnesses=[{"key":"attachment-in-flight","file":"knowledge/attachment-viewer.spec.ts","titles":["B10 原文图片在途读取后关闭并换图：真实桌面与独立 Web 保持原编辑位置"],"host":"real Electron and independent Chromium, wholly owned static SVG","selector":"review-line","hash":"16abd9d11d52633e1f9770d68950df9dff029ebe21f0b0caba2bf36dee694d0b","line":633,"ownedFixtureLaunch":"direct"},{"key":"attachment-native-web","file":"knowledge/attachment-viewer.spec.ts","titles":["B10 照片信息侧栏与脚本定位，真实桌面和独立 Web 只用合成静态文件"],"host":"real Electron and independent Chromium","selector":"review-line","hash":"16abd9d11d52633e1f9770d68950df9dff029ebe21f0b0caba2bf36dee694d0b","line":414,"ownedFixtureLaunch":"direct"},{"key":"versioning-desktop","file":"workflows/versioning-ux11.spec.ts","titles":["桌面版本历史打开原名笔记，Git 全部暂存、取消与提交后换色保留选择"],"host":"real Electron","selector":"review-line","hash":"37c61d4a6d35daf54a317f00c4b70a02dd601254df16e14b30005603adf4fbc1","line":116,"ownedFixtureLaunch":"alias"},{"key":"discard-native","file":"workflows/git-discard-worktree.spec.ts","titles":["B03/A22 普通工作区只放弃已核对未暂存内容，取消与晚到保存保留已暂存和所有邻项"],"host":"Linux ordinary real headed Electron, isolated synthetic Vault","ownedFixtureLaunch":"direct","hash":"9fb1aa61f0ccd948fd3e95499c9f9dd229a0741129b7eaef6214f34ed28aa171","line":12},{"key":"tree-desktop-paths","file":"knowledge/explorer-keyboard.spec.ts","titles":["B09 五项路径复制和锚点定位：真实跨虚拟视口父子选区、右键键盘一次写及拒绝"],"host":"real Electron","selector":"review-line","hash":"e44479e02e794443e36a7a7f2fde5239b6a4e1b8abcf8833c90d2d81a91378c9","line":429,"ownedFixtureLaunch":"direct"},{"key":"task-links-narrow","file":"workflows/task-journey.spec.ts","titles":["B11 已有笔记在正文和相关资源一致，返回仍保留同一任务"],"host":"actual narrow detail/authorized ordinary candidate on existing product host","selector":"review-line","hash":"be9429d338028561392aec2513b159cb57e454d3c55ebdea503d49a1392157e3","line":2957,"ownedFixtureLaunch":"direct"},{"key":"b-eleven-create-native","file":"workflows/task-reference-create.spec.ts","titles":["B11 普通明确md引用真缺失经确认新建、取消无写，回任务原正文保留"],"host":"Linux ordinary real headed Electron, isolated normal task-reference fixture","ownedFixtureLaunch":"direct","hash":"ed7f90205c6c882dab37b5c58322833c12acfd5344ae8112dd0fd9061fd57a8c","line":8},{"key":"dashboard-native-web","file":"workflows/b15-dashboard-card-settings.spec.ts","titles":["B15 卡片设置分区与整板撤销：真实桌面和独立 Web"],"host":"real Electron and independent Chromium","selector":"review-line","hash":"231145849f2b219ecf67d7c0e3d2257d206ababd8e46cacbb37d3722001af2f6","line":6,"ownedFixtureLaunch":"direct"},{"key":"tree-desktop-stable-hit-control","file":"knowledge/explorer-keyboard.spec.ts","titles":["B09 配对诊断：已稳定可命中的真实中段控制键点击与五项路径复制"],"host":"real Electron, independent stable-hit B09 comparison only","selector":"review-line","ownedFixtureLaunch":"direct","hash":"e44479e02e794443e36a7a7f2fde5239b6a4e1b8abcf8833c90d2d81a91378c9","line":1032},{"key":"a-twenty-three-image-desktop","file":"knowledge/a23-image-viewer-shared-controls.spec.ts","titles":["A23 共享图片Dialog布局、焦点和原生Summary：独立桌面旅程"],"host":"real Electron, independent A23 shared media controls","selector":"review-line","ownedFixtureLaunch":"direct","hash":"9850280df3fdb1aa856511e729891a52c4caf5428d008eab04aae5df677b6dd8","line":73},{"key":"a-twenty-three-image-web","file":"knowledge/a23-image-viewer-shared-controls.spec.ts","titles":["A23 共享图片Dialog布局、焦点和原生Summary：独立 Web 旅程"],"host":"real owned Electron host and independent Chromium Web, separate A23 shared media controls","selector":"review-line","ownedFixtureLaunch":"direct","hash":"9850280df3fdb1aa856511e729891a52c4caf5428d008eab04aae5df677b6dd8","line":93}];
  if(JSON.stringify(witnesses)!==JSON.stringify(fixedNativeWitnesses))throw fail("R11 exact original and independent native witness identities differ");
  const expectedOutside={"image-view":6,"image-view-menu-handoff":35,"image-view-document-handoff":33,"discard-ui":64,"b-eleven-create-ui":7,"b-eleven-create-focus":1};
  const extra=bound.additionalOutsideRegistration;
  const selectedDiscard=cohorts.find(c=>c.key==="discard-ui");
  if(!extra||extra.file!=="plugins/versioning/test/workbench-motion.test.tsx"||
    extra.titleId!=="55f633a35bf33fb25789a09e964fd00b83b63c9fc5aa787ce0f2ba5ea2997eb4"||
    digest(extra.title)!==extra.titleId||extra.source!=="d5b0972f78c79edbbae7a1a0881b46f18524ab32"||
    extra.actualOrdinaryQualificationSha256!=="defd5479111197fda9caf633c39e64dcec36fd66b3e3e8ab31f0ccf21dc4f642"||
    !sourceTips.includes(extra.source)||!selectedDiscard?.outsideTitleHashes?.includes(extra.titleId))
     throw fail("exact independently registered additional B03 outside identity unverified");
  const hashTitle=(title)=>digest(title);
  for(const c of cohorts){
    if(c.mode==="selected"){
      if(!Object.hasOwn(expectedOutside,c.key)||!Array.isArray(c.outsideTitleHashes)||c.outsideTitleHashes.length!==expectedOutside[c.key]||
        new Set(c.outsideTitleHashes).size!==c.outsideTitleHashes.length||c.outsideTitleHashes.some(h=>!/^[a-f0-9]{64}$/.test(h)||c.titles.map(hashTitle).includes(h)))
         throw fail("exact R10 outside-selection inventory missing or overlaps intended");
    }else if(c.outsideTitleHashes!==undefined||Object.hasOwn(expectedOutside,c.key))throw fail("R10 complete versus selected cohort differs");
  }
  for(const family of [["image-view","image-view-menu-handoff","image-view-document-handoff"],["b-eleven-create-ui","b-eleven-create-focus"]]){
    const group=family.map(key=>cohorts.find(c=>c.key===key));
    if(group.some(c=>!c||c.mode!=="selected")||group.some(c=>c.file!==group[0].file||c.hash!==group[0].hash))
      throw fail("R10 complementary selected cohorts are not the same actual file");
    const allTitles=group.flatMap(c=>c.titles.map(hashTitle));
    if(new Set(allTitles).size!==allTitles.length)throw fail("R10 selected cohorts overlap");
    for(const c of group){
      const expected=group.filter(peer=>peer!==c).flatMap(peer=>peer.titles.map(hashTitle)).sort();
      if(JSON.stringify(expected)!==JSON.stringify([...c.outsideTitleHashes].sort()))
        throw fail("R10 complementary selected cohorts do not form the exact whole-file inventory");
    }
  }
  const partitionUnitKeys=Object.values(partitions).flatMap(p=>p.unitKeys),partitionWitnessKeys=Object.values(partitions).flatMap(p=>p.witnessKeys);
  if(new Set(partitionUnitKeys).size!==cohorts.length||partitionUnitKeys.length!==cohorts.length||
     new Set(partitionWitnessKeys).size!==witnesses.length||partitionWitnessKeys.length!==witnesses.length||
     cohorts.some(c=>!partitionUnitKeys.includes(c.key))||witnesses.some(w=>!partitionWitnessKeys.includes(w.key)))
    throw fail("R10 partition ownership duplicated or omitted");
  for(const p of Object.values(partitions)){
    if(p.unitKeys.reduce((n,key)=>n+(cohorts.find(c=>c.key===key)?.count??-10000),0)!==p.vitestIntended||
       p.witnessKeys.reduce((n,key)=>n+(witnesses.find(w=>w.key===key)?.titles.length??-10000),0)!==p.browser)
      throw fail("separate partition actual inventory differs");
  }

}

function validate() {
  validateBoundScope();
  if (
    e.GITHUB_ACTIONS !== "true" || e.GITHUB_EVENT_NAME !== "push" || e.GITHUB_REF !== ref ||
    e.GITHUB_REPOSITORY?.toLowerCase() !== "namewta/huhu" || e.RUNNER_ENVIRONMENT !== "github-hosted" ||
    Object.hasOwn(e,"ELECTRON_RENDERER_URL") ||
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
  report.workflowOnlyPaths=approved;
  report.ancestry=[...sourceTips,b,e.GITHUB_SHA];
  report.runner = { release: os.release(), imageOS: e.ImageOS, imageVersion: e.ImageVersion,
    node: process.version, sqlite: process.versions.sqlite };
}
// Linux AF_UNIX Core holder path guard is source-bound to mkdtemp("b")
// + exactly six random bytes and runtime "r". Publish only numeric lengths.
function fixtureRuntimeBudget(scratch) {
  const projectedBytes=Buffer.byteLength(path.join(scratch,"b000000","r"),"utf8")+45;
  return {projectedBytes,maximumBytes:103,qualified:projectedBytes<=103};
}
function initDirectory(mode) {
  const base = fs.realpathSync.native(e.RUNNER_TEMP);
  own = path.join(base, `j0-${e.GITHUB_RUN_ID}-${e.GITHUB_RUN_ATTEMPT}`);
  publicDir = path.join(own, "public");
  product = path.join(own, "product");
  scratch = path.join(own, "s");
  storeBase = path.join(own, "pnpm-store");
  if (mode === "--preflight") {
    fs.mkdirSync(own, { mode: 0o700 });
    fs.mkdirSync(publicDir, { mode: 0o700 });
  }
  for (const directory of [own, publicDir]) {
    if (!fs.lstatSync(directory).isDirectory() || fs.realpathSync.native(directory) !== directory)
      throw fail("owned output directory is not canonical");
  }
  report.fixtureRuntimeBudget=fixtureRuntimeBudget(scratch);
  if(!report.fixtureRuntimeBudget.qualified)throw fail("owned fixture Unix runtime length exceeds 103-byte admission");
  if (mode === "--run") {
    if (fs.readdirSync(own).some((entry) => entry !== "public"))
      throw fail("stale private data in owned run directory");
    const prior = JSON.parse(fs.readFileSync(path.join(publicDir, "summary.json"), "utf8"));
    if (prior.candidate !== e.GITHUB_SHA || prior.run !== e.GITHUB_RUN_ID || prior.attempt !== e.GITHUB_RUN_ATTEMPT ||
        prior.status !== "initial admission passed; not verification" ||
        prior.fixtureRuntimeBudget?.qualified!==true ||
        prior.fixtureRuntimeBudget?.maximumBytes!==103 ||
        prior.fixtureRuntimeBudget?.projectedBytes!==report.fixtureRuntimeBudget.projectedBytes)
      throw fail("initial admission record unverified for this run");
    fs.mkdirSync(scratch, { mode: 0o700 });
    if(fs.realpathSync.native(scratch)!==scratch||!fs.lstatSync(scratch).isDirectory())
      throw fail("owned fixture scratch is not canonical");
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
const survivorKindKeys=["xvfb","dbus","electron","chromium","crashpad","node","pnpm","shell","core","python","other","unavailable"];
const survivorStateKeys=["running","sleeping","uninterruptible","stopped","zombie","dead","other","unavailable"];
const exactKeys=(value,keys)=>value!==null&&typeof value==="object"&&!Array.isArray(value)&&JSON.stringify(Object.keys(value).sort())===JSON.stringify([...keys].sort());
function survivorFacts(value) {
  if(!exactKeys(value,["observedCount","classifiedCount","capped","byKind","byState"])||
    !Number.isSafeInteger(value.observedCount)||value.observedCount<0||value.observedCount>1000000||
    value.classifiedCount!==Math.min(256,value.observedCount)||value.capped!==(value.observedCount>256))return null;
  const counts=(v,keys)=>exactKeys(v,keys)&&Object.values(v).every(n=>Number.isSafeInteger(n)&&n>=0&&n<=256)&&
    Object.values(v).reduce((a,n)=>a+n,0)===value.classifiedCount;
  return counts(value.byKind,survivorKindKeys)&&counts(value.byState,survivorStateKeys)?value:null;
}
function readReceipt(file, exit) {
  const value = JSON.parse(fs.readFileSync(file, "utf8"));
  const survives=value.survivors===null?null:survivorFacts(value.survivors);
  const censusRequired=["live-descendant","late-descendant"].includes(value.outcome);
  const censusOptional=value.outcome==="drain-unconfirmed";
  if (!exactKeys(value,["protocol","outcome","exitCode","rootExitCode","reaped","drained","survivors"])||
      (censusRequired?!survives:censusOptional?(value.survivors!==null&&!survives):value.survivors!==null)||
      value.protocol !== 1 || !linuxOutcomes.has(value.outcome) || value.exitCode !== exit?.code ||
      !Number.isSafeInteger(value.reaped) || value.reaped < 0 ||
      typeof value.drained !== "boolean" ||
      (value.rootExitCode !== null && !Number.isSafeInteger(value.rootExitCode)) ||
      (value.outcome === "child-exit" &&
        (!value.drained || value.rootExitCode === null ||
          value.exitCode !== (value.rootExitCode < 0 ? 128 - value.rootExitCode : value.rootExitCode))) ||
      (value.outcome !== "child-exit" && value.exitCode !== 124 && value.exitCode !== 125))
    throw fail("owned Linux supervision and drain receipt unverified");
  return { outcome: value.outcome, rootExitCode: value.rootExitCode, exitCode: value.exitCode,
    reaped: value.reaped, drained: value.drained, survivors: survives };
}
function verifiedSupportInputs(){
  return bound.supportInputs.map(item=>{
    const file=path.join(product,item.file);
    try{
      if(!fs.lstatSync(file).isFile()||fs.realpathSync.native(file)!==file||digest(fs.readFileSync(file))!==item.hash)throw Error("changed");
    }catch{throw fail("bound R7 support source missing or changed: "+item.file);}
    return {file:item.file,sha256:item.hash};
  });
}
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

function rendererEntrypointReceipt(native, standalone){
  if(Object.hasOwn(e,"ELECTRON_RENDERER_URL")||native?.commit!==b||standalone?.source!==b)
    throw fail("R10 browser renderer source or development URL unverified");
  const x=[native.projections?.desktop,native.projections?.dualWeb,native.projections?.packedDesktop,standalone.projection];
  const identities=[["apps/desktop/out/renderer","desktop","desktop.html"],["apps/web/dist","web","web.html"],["apps/desktop/dist/renderer","desktop","desktop.html"],["apps/web/out/standalone","web","web.html"]];
  return x.map((p,i)=>{
    const [directory,host,entry]=identities[i];
    if(!p||p.directory!==directory||p.host!==host||!/^[a-f0-9]{64}$/.test(p.manifestSha256??"")||
      !/^[a-f0-9]{64}$/.test(p.entrySha256??"")||!Number.isSafeInteger(p.entryBytes)||p.entryBytes<=0)
      throw fail("R10 declared renderer manifest or entry identity unverified");
    const manifest=readNativeFile(directory+"/renderer-assets.json"),html=readNativeFile(directory+"/"+entry);
    if(digest(manifest)!==p.manifestSha256||digest(html)!==p.entrySha256||html.length!==p.entryBytes)
      throw fail("R10 original renderer manifest or entry changed");
    return {directory,host,manifestSha256:p.manifestSha256,entrySha256:p.entrySha256,entryBytes:p.entryBytes};
  });
}

function stages() {
  const items=[];
  const add=(name,before,after,args,seconds,needs=[],extra={})=>items.push({name,before,after,args,seconds,needs,...extra});
  const browser=(w)=>{
    const phaseReceipt=w.key==="dashboard-native-web"?path.join(own,"browser-dashboard-native-web-phases.jsonl"):null;
    const args=["dbus-run-session","--","xvfb-run","-a","pnpm","e2e","tests/e2e/"+w.file+":"+w.line,"--workers=1","--reporter=list,json"+(phaseReceipt?","+path.join(qa,".github/scripts/workbench-scoped-ordinary-report.mjs"):"")];
    const title="browser-"+w.key;
    add(title,b,b,args,12*60,["chromium","product-build","web-build"],{witness:w,privateReport:path.join(own,title+".json"),...(phaseReceipt&&{phaseReceipt})});
  };
  add("create-product",null,b,["git","worktree","add","--detach",product,b],120);
  add("pnpm-version",b,b,["pnpm","--version"],60,["create-product"]);
  add("pnpm-store",b,b,["pnpm","store","path","--store-dir="+storeBase],60,["pnpm-version"]);
  add("frozen-install",b,b,["pnpm","install","--frozen-lockfile","--store-dir="+storeBase],40*60,["pnpm-store"]);
  add("lint",b,b,["pnpm","lint"],15*60,["frozen-install"]);
  add("typecheck",b,b,["pnpm","typecheck"],30*60,["frozen-install"]);
  add("format",b,b,["pnpm","format:check"],10*60,["frozen-install"]);
  add("chromium",b,b,["pnpm","exec","playwright","install","chromium"],25*60,["frozen-install"]);
  add("vitest-version",b,b,["pnpm","exec","vitest","--version"],60,["frozen-install"]);
  for(const c of cohorts){const name="unit-"+c.key;
    add(name,b,b,["pnpm","exec","vitest","run",c.file,"--maxWorkers=1","--minWorkers=1","--reporter=default","--reporter=json",
       "--reporter="+path.join(qa,".github/scripts/workbench-scoped-ordinary-report.mjs"),"--outputFile.json="+path.join(own,name+".json"),...(c.mode==="selected"?[selectedPattern(c)]:[])],12*60,["frozen-install","vitest-version"],
       {cohort:c,privateReport:path.join(own,name+".json"),receiptFile:path.join(own,name+"-vitest-receipt.json")});}
  for(const c of nodeCohorts)add("node-"+c.key,b,b,["node","--test","--test-concurrency=1","--test-reporter=tap",c.file],300,["frozen-install"],{node:c});
  add("product-build",b,b,["pnpm","build"],45*60,["frozen-install"]);
  add("web-build",b,b,["pnpm","--filter","@huhu/web","run","build"],25*60,["frozen-install"]);
  for(const w of witnesses)browser(w);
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
function qualificationPartition(stage){
  const key=stage.cohort?.key??stage.witness?.key;
  if(!key)return "shared-quality-and-admission";
  for(const [id,p] of Object.entries(bound.partitions))if((stage.cohort?p.unitKeys:p.witnessKeys).includes(key))return id;
  throw fail("stage lacks exact qualification partition");
}
function partitionReceipts(){
  const out={};
  for(const [id,p] of Object.entries(bound.partitions)){
    const stages=[...p.unitKeys.map(k=>["unit-"+k,"unit",cohorts.find(c=>c.key===k).count]),
      ...p.witnessKeys.map(k=>["browser-"+k,"browser",witnesses.find(w=>w.key===k).titles.length])].map(([name,kind,intended])=>{
        const record=report.stages.find(s=>s.name===name);
        return {name,kind,intended,stageStatus:record?.status??"not run",qualified:record?.status==="passed"?intended:0,
          observed:kind==="unit"?record?.tests?.counts?.total??null:record?.tests?.observed??null};
      });
    out[id]={expectedUnit:p.vitestIntended,expectedBrowser:p.browser,
      qualifiedUnit:stages.filter(s=>s.kind==="unit").reduce((n,s)=>n+s.qualified,0),
      qualifiedBrowser:stages.filter(s=>s.kind==="browser").reduce((n,s)=>n+s.qualified,0),stages};
  }
  return out;
}
async function runStage(stage) {
  const record = {
    name: stage.name, qualificationPartition:qualificationPartition(stage), ticketLabels:bound.ticketLabels[stage.name]??[], before: stage.before, expectedAfter: stage.after,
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
    if(["lint","typecheck","format","product-build","web-build"].includes(stage.name)||stage.witness||["image-view","image-view-menu-handoff","image-view-document-handoff","editor-document-focus"].includes(stage.cohort?.key))record.supportInputs=verifiedSupportInputs();
    if(stage.node){record.testSourceSha256=digest(fs.readFileSync(path.join(product,stage.node.file)));if(record.testSourceSha256!==stage.node.hash)throw fail("Node manifest source differs");}
    if (stage.cohort) {
      if (report.vitest !== "3.2.7" ||
          JSON.parse(fs.readFileSync(path.join(product, "node_modules/vitest/package.json"), "utf8")).version !== "3.2.7")
        throw fail("actual pinned Vitest version unverified before test");
      if (fs.existsSync(stage.privateReport) || fs.existsSync(stage.receiptFile))
        throw fail("unexpected previous private test report or receipt");
      record.testSourceSha256 = digest(fs.readFileSync(path.join(product, stage.cohort.file)));
      if(record.testSourceSha256!==stage.cohort.hash)throw fail("bound original unit file changed");
      if(stage.cohort.key==="file-tree-feedback"){
        const sprite=path.join(product,bound.dynamicRegistrations.fileTreeSpriteSource.file);
        if(!fs.lstatSync(sprite).isFile()||fs.realpathSync.native(sprite)!==sprite||
          (record.fileTreeSpriteSha256=digest(fs.readFileSync(sprite)))!==bound.dynamicRegistrations.fileTreeSpriteSource.hash)
          throw fail("bound original host dynamic registration source changed");
      }
    }
    if(stage.witness){
      const native=report.stages.find(s=>s.name==="product-build")?.desktopBuildInfo;
      const web=report.stages.find(s=>s.name==="web-build");
      const current=rendererEntrypointReceipt(native,web?.webBuild);
      if(JSON.stringify(current)!==JSON.stringify(web?.rendererEntries))throw fail("R10 browser renderer identity differs from post-build verification");
      record.rendererEntries=current;
      const file=path.join(product,"tests/e2e",stage.witness.file);
      const ordinary=fs.readFileSync(file,"utf8");
      if(fs.existsSync(stage.privateReport)||stage.phaseReceipt&&fs.existsSync(stage.phaseReceipt))throw fail("unexpected previous private browser result");
      record.testSourceSha256=digest(Buffer.from(ordinary));
      if(record.testSourceSha256!==stage.witness.hash)throw fail("bound original user-entry source changed");
      if(stage.witness.key==="dashboard-native-web"){
        const helper=path.join(product,bound.dashboardHelper.file);
        if(!fs.lstatSync(helper).isFile()||fs.realpathSync.native(helper)!==helper||
          (record.dashboardHelperSha256=digest(fs.readFileSync(helper)))!==bound.dashboardHelper.hash)
          throw fail("bound original B15 assertion helper changed");
      }
    }
    if (!stage.args.every(v=>safeToken(v)||(stage.cohort?.mode==="selected"&&v===selectedPattern(stage.cohort)))) throw fail("unexpected owned command token");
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
    // Observation survives a normal closed report or a child that later
    // fails supervisor qualification. It can never make a failed run pass.
    if(stage.phaseReceipt){
      record.phaseObservation=summarizeB15Phases(stage.phaseReceipt,b);
      writePublic(stage.name+"-phases.json",record.phaseObservation);
    }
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
        record.supervisor?.outcome !== "child-exit") {
      // A true root exit is not the same as an owned stage exit. An already
      // emitted case report can help diagnose a surviving owned descendant,
      // but it can never qualify this stage or lift the following hard stop.
      if(stage.witness && exit?.code===124 && !childError && !exit?.signal &&
        ["live-descendant","late-descendant"].includes(record.supervisor?.outcome) &&
        record.supervisor.drained && Number.isSafeInteger(record.supervisor.rootExitCode)) {
        checkProduct(stage.after);
        record.observedAfter=stage.after;
        try {
          const diagnostic=summarizeBrowser(stage,exit.code,product);
          if(diagnostic.verdict==="passed")throw fail("abnormal browser stage cannot qualify");
          record.tests={...diagnostic,verdict:"incomplete",reason:"original browser outcome is diagnostic only after failed owned shutdown",supervisionBlocked:true};
        } catch {
          record.tests={verdict:"incomplete",reason:"bound original structured browser evidence absent or unreadable after failed owned shutdown",supervisionBlocked:true};
        }
        writePublic(stage.name+"-cases.json",record.tests);
      }
      throw fail("owned stage abnormal exit or supervision loss");
    }
    // Even a true assertion failure requires the exact complete product
    // checkout and a normal owned child exit. No stale reports can qualify.
    checkProduct(stage.after);
    record.observedAfter = stage.after;
    if(stage.cohort || stage.witness || stage.node) {
      try {record.tests=stage.cohort?summarizeUnit(stage,exit.code,log,product,b):stage.node?summarizeNode(stage,exit.code,log):summarizeBrowser(stage,exit.code,product);}
      catch {record.tests={verdict:"incomplete",reason:"bound original structured test evidence absent or unreadable"};}
      record.status=record.tests.verdict; record.reason=record.tests.reason;
      writePublic(stage.name+"-cases.json",record.tests);
    } else {
      if (exit.code !== 0) {
        if(["product-build","web-build","chromium","lint","typecheck","format"].includes(stage.name)){
          record.status="failed";record.reason="original bounded "+stage.name+" exited nonzero";
          if(stage.name!=="chromium"){
            try{record.quality=qualityDiagnostics(stage.name,log,product,git(product,"ls-files","-z").split("\u0000").filter(Boolean),exit.code);}
            catch {record.quality={diagnostics:[{kind:"private-diagnostics-unavailable"}],firstProductError:null};}
            writePublic(stage.name+"-diagnostics.json",record.quality);
          }
          return;
        }
        throw fail("owned setup or git command failed");
      }
      if(["lint","typecheck","format"].includes(stage.name)){
        try{record.quality=qualityDiagnostics(stage.name,log,product,git(product,"ls-files","-z").split("\u0000").filter(Boolean),exit.code);}
        catch{record.quality={diagnostics:[{kind:"private-diagnostics-unavailable"}],firstProductError:null};}
        writePublic(stage.name+"-diagnostics.json",record.quality);
      }
      if(stage.name==="product-build"){record.desktopBuildInfo=await verifiedDesktopBuild();record.productBuild=true;}
      if(stage.name==="web-build"){
        record.webBuild=await verifiedStandaloneWebBuild();
        const previous=report.stages.find(s=>s.name==="product-build");
        if(previous?.status==="passed"){
          const repeated=await verifiedDesktopBuild();
          if(JSON.stringify(previous.desktopBuildInfo)!==JSON.stringify(repeated))throw fail("R10 standalone build changed the original verified native/dual projections");
          record.rendererEntries=rendererEntrypointReceipt(repeated,record.webBuild);
        }else record.rendererPairStatus="unavailable: native build did not qualify";
      }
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
    report.status = complete ? "joint exact selected ordinary scopes, full quality and both builds passed; not A24 or whole-ticket acceptance" : "incomplete";
    report.partitionReceipts=partitionReceipts();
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
