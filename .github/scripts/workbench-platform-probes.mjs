// Scoped disposable Linux A20 CI. No version, release, deployment, or whole-ticket acceptance.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
import { platformResources, reason as resourceReason, samplePlatformResources } from "./workbench-admission.mjs";
import { a20Source, cohorts, witnesses, summarizeUnit, summarizeBrowser, summarizeE2, readOwnedE2, assessE2 } from "./workbench-a20-report.mjs";

const e = process.env;
const ref = "refs/heads/qa/workbench-delivery-a20-sftp-r8-header-owner-20261225";
const bound=a20Source;
const b=bound.product;
const tree=bound.tree;
const expectedParents=bound.headerProductParents;
const a=bound.headerOld;
const pairBinding={
  "diagnosticOnly": true,
  "baseline": "a5cc6e01ec5bc1aaaccc99e72ac1e78602890491",
  "baselineTree": "94545c3fed68ef0a54178c81b6442fbc268c514c",
  "product": "601b16f851603b842ecc65cd9b742a064592b2b5",
  "productTree": "85103b0bb4bb39f3d408ad835aa84a0b704a5bf3",
  "sides": {
    "A": {
      "source": "a5cc6e01ec5bc1aaaccc99e72ac1e78602890491",
      "tree": "94545c3fed68ef0a54178c81b6442fbc268c514c",
      "files": {
        "plugins/ssh/src/ui/FileTable.tsx": "d55cb3a76c76ef0212cae6d48f5a6c2659ae66dbe7c8bbf841e0d20aedeb5ca8",
        "plugins/ssh/src/ui/FileTableColumnHeader.tsx": null
      },
      "hits": {
        "plugins/ssh/src/ui/FileTable.tsx": 1,
        "plugins/ssh/src/ui/FileTableColumnHeader.tsx": 0
      }
    },
    "B": {
      "source": "601b16f851603b842ecc65cd9b742a064592b2b5",
      "tree": "85103b0bb4bb39f3d408ad835aa84a0b704a5bf3",
      "files": {
        "plugins/ssh/src/ui/FileTable.tsx": "8acc3fce3ef36682e65ceaa3413a2194cec62c225e829f482fd8d5b9f540de75",
        "plugins/ssh/src/ui/FileTableColumnHeader.tsx": "1554381421fd1ca320cc654a20663e06c9c771f6e217e12a14f4fed7c33d5d75"
      },
      "hits": {
        "plugins/ssh/src/ui/FileTable.tsx": 1,
        "plugins/ssh/src/ui/FileTableColumnHeader.tsx": 1
      }
    }
  },
  "driverHashes": {
    "browser.mjs": "9f800ac89a810b73f123b841cb668888566525f2a09e2d8ad01555903a778c75",
    "editor.mjs": "4a76ab40548b99f2ac247ffd44b89bea11d804806374933ec987ee437e0bd4a9",
    "engine.mjs": "91d58579294f1c096caec71520b943d14cae6a1fddcc08e8bdc067fe81d87a6b",
    "external.mjs": "a03001020b81c7f0baec08a55767c28cf96abda601b19d1735950f088e053416",
    "observations.mjs": "a4dd43d34a3a01860201c8db28a138ef2b53173ea5ffc4c969e935916ee2a4fe",
    "packages.mjs": "627f50a34ec7b32e2c8132f2c67cf4db689ddf5e0abb4fedcceaf416d8beb8d9",
    "restricted.mjs": "e1faf80ba764b1fc25a304ce4a89415a786ba225fb1a12618e670fd3ff40d008",
    "run.mjs": "ab8032000597105a00783736e4220b87fa89520e210171e38fab5d11a9ddd97d",
    "search.mjs": "78f66c4eea64446875f15784af71bbe9c0f6b7a44defa4e1f043d3a40a40b476",
    "sftp-entry.mjs": "938bc253c7e1f4c200d3555da58d6cf5ed26bbfe44f4495cbd817dc8f3083f77",
    "worker.mjs": "55a93036ff9ae67b60165d1bcdb3a2d7067c4f48722608cdcc3f58a18c846b70"
  },
  "qaFiles": {
    "browser.mjs": ".github/scripts/workbench-a20-sftp-paired-browser.mjs",
    "run.mjs": ".github/scripts/workbench-a20-sftp-paired-run.mjs",
    "sftp-entry.mjs": ".github/scripts/workbench-a20-sftp-paired-entry.mjs"
  },
  "lockfile": "1af6ff021f9a7cc0d806a3e9c3fdfb2238ca1e66760c41997333a7221abe83a2",
  "summarySha256": "d1c441a34966b7d58a6b9aaf5956cf23b14edaf05b108a2d961b6bec2ace6f9f",
  "boundariesSha256": "1544241492bce3b24ccd74ea4bff234bb4f120fb3da82937ccadd3e18d94e392",
  "controlsSha256": "b3f5ee15512990e894805c59019c8f7203cc3c6aab628e222923e8c2ae194866",
  "driverDigest": "c1dd88143550bc12a4491136d6b7bac3144620097ee87730022e36d616e9efdd"
};
const diagnosticBinding={
  "product": "601b16f851603b842ecc65cd9b742a064592b2b5",
  "lockfile": "1af6ff021f9a7cc0d806a3e9c3fdfb2238ca1e66760c41997333a7221abe83a2",
  "driverHashes": {
    "browser.mjs": "dfbc8f9ef014a4c612a37307d535f2c9b6c480d11da6aa5c814da803d8485118",
    "editor.mjs": "4a76ab40548b99f2ac247ffd44b89bea11d804806374933ec987ee437e0bd4a9",
    "engine.mjs": "91d58579294f1c096caec71520b943d14cae6a1fddcc08e8bdc067fe81d87a6b",
    "external.mjs": "a03001020b81c7f0baec08a55767c28cf96abda601b19d1735950f088e053416",
    "observations.mjs": "a4dd43d34a3a01860201c8db28a138ef2b53173ea5ffc4c969e935916ee2a4fe",
    "packages.mjs": "627f50a34ec7b32e2c8132f2c67cf4db689ddf5e0abb4fedcceaf416d8beb8d9",
    "restricted.mjs": "e1faf80ba764b1fc25a304ce4a89415a786ba225fb1a12618e670fd3ff40d008",
    "run.mjs": "74b12482238dc4677244ec5f0498a7850f32cdc3312680e70514c4b2a6349cfd",
    "search.mjs": "78f66c4eea64446875f15784af71bbe9c0f6b7a44defa4e1f043d3a40a40b476",
    "sftp-entry.mjs": "8ebd0fb4e2c4e6b83168620f9dc6eca2c3c75db991970aadc0379ab4272505c8",
    "worker.mjs": "55a93036ff9ae67b60165d1bcdb3a2d7067c4f48722608cdcc3f58a18c846b70"
  },
  "driverDigest": "2bed1f9efb252b77ce17c9c19bd0d9113942b2036c6b85374ff68ea841b81448",
  "qaFiles": {
    "browser.mjs": ".github/scripts/workbench-a20-sftp-diagnostic-browser.mjs",
    "sftp-entry.mjs": ".github/scripts/workbench-a20-sftp-diagnostic-entry.mjs"
  },
  "summarizer": ".github/scripts/workbench-a20-sftp-segment-summary.mjs",
  "summarizerSha256": "f142f5f4a14dd751987c04ab7356e25083e18da336621fc0b2b48e87b5daddd8"
};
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
  ".github/scripts/workbench-a20-sftp-diagnostic-browser.mjs",
  ".github/scripts/workbench-a20-sftp-diagnostic-entry.mjs",
  ".github/scripts/workbench-a20-sftp-segment-summary.mjs",
  ".github/scripts/workbench-a20-sftp-paired-browser.mjs",
  ".github/scripts/workbench-a20-sftp-paired-run.mjs",
  ".github/scripts/workbench-a20-sftp-paired-summary.mjs",
  ".github/scripts/workbench-a20-sftp-paired-entry.mjs",
  ".github/scripts/workbench-a20-header-pair-boundaries.mjs",
  ".github/scripts/workbench-a20-header-pair-boundaries.test.mjs",
  ".github/scripts/workbench-a20-preflight-runner.mjs",
  ".github/scripts/workbench-a20-preflight-js.mjs",
  ".github/scripts/workbench-a20-preflight-py.py",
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
let own, publicDir, product, scratch, storeBase, driver, diagnosticDriver, pairedDriver, nativeHome, prefsHome;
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
  if(e.HUHU_A20_QUALIFICATION_JOB!=="main"||e.HUHU_A20_PREFLIGHT_SHA!==e.GITHUB_SHA||e.HUHU_A20_PREFLIGHT_PRODUCT!==b||
     e.HUHU_A20_PREFLIGHT_TREE!==tree||e.HUHU_A20_PREFLIGHT_CASES!=="5"||!/^[a-f0-9]{64}$/.test(e.HUHU_A20_PREFLIGHT_DIGEST??""))
    throw fail("exact successful same-workflow independent source qualification missing");
  report.preflightQualification={sameWorkflow:true,separateHostedJob:true,candidate:e.HUHU_A20_PREFLIGHT_SHA,
    product:b,productTree:tree,controls:5,receiptSha256:e.HUHU_A20_PREFLIGHT_DIGEST};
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
  if(![b,tree,bound.windowOwnerTests,bound.windowOwnerProduct].every(v=>/^[a-f0-9]{40}$/.test(v)) ||
      bound.firstRowProduct!=="595944e228a0abdfc7c0055566fc874cc748d103"||bound.windowOwnerProduct!=="dfb20e2daebadabe0df26011e07da2b1de31744d"||pairBinding.baseline!==a||pairBinding.product!==b||pairBinding.productTree!==tree||bound.version!=="0.0.23"||
      diagnosticBinding.product!==b||bound.strictR4Source!=="559dc7028f9fbd05fc045c7388ca51c2c7289417"||
      bound.strictR4Tree!=="a70c5de58f48714b056e6bd73871471ad7bf875d"||
      git(qa,"show","-s","--format=%T",bound.strictR4Source)!==bound.strictR4Tree||
      git(qa,"show","-s","--format=%P",bound.merge)!==bound.mergeParents.join(" "))
    throw fail("exact A20 historical and current owner source or two-parent relation differs");
  parent(bound.productChange,bound.testsFirst);
  parent(bound.testsFirst,bound.testsParent);
  requirePaths(bound.testsParent,bound.testsFirst,["plugins/ssh/test/file-table-virtual.test.tsx"]);
  requirePaths(bound.testsFirst,bound.productChange,["plugins/ssh/src/ui/FileTable.tsx"]);
  parent(bound.strictR4Source,bound.merge);
  requirePaths(bound.merge,bound.strictR4Source,["tests/e2e/ssh/sftp-virtual-table.spec.ts"]);
  if(bound.integration!=="4cf46349553351d630df3f3aed0234b4c6b15ac7"||bound.integrationTree!=="aaad2cb857fa1bc0b4ccabfb5e9dc4b23f786730"||
    git(qa,"show","-s","--format=%T",bound.integration)!==bound.integrationTree||
    git(qa,"show","-s","--format=%P",bound.integration)!==bound.integrationParents.join(" "))
    throw fail("exact integrated R8 parent and tree differ");
  parent(bound.windowOwnerTests,bound.integration);
  requirePaths(bound.integration,bound.windowOwnerTests,["plugins/ssh/test/file-table-window-lifecycle.test.tsx"]);
  parent(bound.windowOwnerProduct,bound.windowOwnerTests);
  requirePaths(bound.windowOwnerTests,bound.windowOwnerProduct,["plugins/ssh/src/ui/FileTable.tsx","plugins/ssh/src/ui/FileTableDataRow.tsx","plugins/ssh/src/ui/file-table-window.ts"]);
  if(git(qa,"show","-s","--format=%T",bound.windowOwnerProduct)!==bound.r7OriginalOwnerTree||
      git(qa,"show","-s","--format=%T",bound.firstRowProduct)!==bound.r7OriginalWindowTree)
    throw fail("historic R5/R6 exact source tree differs");
  parent(bound.firstRowTests,bound.windowOwnerProduct);
  requirePaths(bound.windowOwnerProduct,bound.firstRowTests,["plugins/ssh/test/file-table-virtual.test.tsx","plugins/ssh/test/file-table-window-lifecycle.test.tsx"]);
  parent(bound.firstRowProduct,bound.firstRowTests);
  requirePaths(bound.firstRowTests,bound.firstRowProduct,["plugins/ssh/src/ui/file-table-window.ts"]);
  requirePaths(bound.windowOwnerProduct,bound.firstRowProduct,["plugins/ssh/src/ui/file-table-window.ts","plugins/ssh/test/file-table-virtual.test.tsx","plugins/ssh/test/file-table-window-lifecycle.test.tsx"]);
  git(qa,"merge-base","--is-ancestor",bound.firstRowProduct,b);
  parent(bound.r7PrefTests,bound.r7PrefBase);
  requirePaths(bound.r7PrefBase,bound.r7PrefTests,[bound.r7PreferenceTest]);
  parent(bound.r7PrefProduct,bound.r7PrefTests);
  requirePaths(bound.r7PrefTests,bound.r7PrefProduct,[bound.r7PreferenceFile]);
  parent(bound.r7Gesture,bound.r7PrefProduct);
  requirePaths(bound.r7PrefProduct,bound.r7Gesture,[bound.r7GestureFile]);
  if(git(qa,"show","-s","--format=%P",bound.r7Final)!==bound.r7ProductParents.join(" "))
    throw fail("R7 exact previous merge parent relation differs");
  requirePaths(bound.r7BeforeMerge,bound.r7Final,[bound.r7PreferenceFile,bound.r7PreferenceTest,bound.r7GestureFile]);
  for(const f of [bound.r7PreferenceFile,bound.r7PreferenceTest,bound.r7GestureFile]){
    if(git(qa,"rev-parse",bound.r7Gesture+":"+f)!==git(qa,"rev-parse",bound.r7Final+":"+f))
      throw fail("R7 original qualified owner blob was lost from actual prior leaf");
  }
  git(qa,"merge-base","--is-ancestor",bound.r7Gesture,b);
  git(qa,"merge-base","--is-ancestor",bound.r7Final,b);
  parent(a,bound.headerBase); requirePaths(bound.headerBase,a,[bound.headerTestFile]);
  parent(b,a); requirePaths(a,b,Object.keys(pairBinding.sides.B.files));
  if(git(qa,"show","-s","--format=%T",a)!==pairBinding.baselineTree||
     pairBinding.sides.A.source!==a||pairBinding.sides.B.source!==b||
     pairBinding.sides.A.tree!==bound.headerOldTree||pairBinding.sides.B.tree!==tree||
     git(qa,"rev-parse",a+":"+bound.headerTestFile)!==git(qa,"rev-parse",b+":"+bound.headerTestFile))
    throw fail("exact new test-first source and tree differs");
  for(const side of Object.values(pairBinding.sides)){
    for(const [file,pin] of Object.entries(side.files)){
      if(pin===null){
        if(git(qa,"ls-tree",side.source,"--",file)!==""||side.hits[file]!==0)throw fail("old source did not lack header");
      }else{
        const bytes=execFileSync("git",["show",side.source+":"+file],{cwd:qa,timeout:15000,maxBuffer:1048576,stdio:["ignore","pipe","pipe"]});
        if(digest(bytes)!==pin||side.hits[file]!==1)throw fail("exact projected header-owner source differs");
      }
    }
  }
  for(const [file,pin] of [["workbench-a20-header-pair-boundaries.mjs",pairBinding.boundariesSha256],["workbench-a20-header-pair-boundaries.test.mjs",pairBinding.controlsSha256]]){
    const full=path.join(qa,".github/scripts",file);
    if(!fs.lstatSync(full).isFile()||fs.realpathSync.native(full)!==full||digest(fs.readFileSync(full))!==pin)throw fail("exact paired boundary source differs");
  }
  if(![pairBinding.baseline,b].every(ref=>digest(execFileSync("git",["show",ref+":pnpm-lock.yaml"],{cwd:qa,timeout:15000,maxBuffer:8*1024*1024,stdio:["ignore","pipe","pipe"]}))===pairBinding.lockfile))
    throw fail("paired exact lockfile differs");
  const pairedSummary=path.join(qa,".github/scripts/workbench-a20-sftp-paired-summary.mjs");
  if(!fs.lstatSync(pairedSummary).isFile()||fs.realpathSync.native(pairedSummary)!==pairedSummary||digest(fs.readFileSync(pairedSummary))!==pairBinding.summarySha256)
    throw fail("fixed pair summarizer differs");
  for(const tip of [bound.strictR4Source,bound.oldR3,bound.productChange,bound.integration])git(qa,"merge-base","--is-ancestor",tip,b);
  if(cohorts.length!==9||cohorts.reduce((n,c)=>n+c.count,0)!==59||
    JSON.stringify(cohorts.map(c=>[c.key,c.count]))!==JSON.stringify([["window",7],["window-lifecycle",10],["menu-handoff",2],["files-panel",22],["terminal-view",5],["device-preferences",3],["host-sidebar",6],["vault-preferences",2],["column-header",2]])||
    witnesses.length!==1||bound.supportInputs.length!==46||
    [...cohorts.map(c=>c.sha),...witnesses.map(w=>w.sha),...bound.supportInputs.map(v=>v.hash)].some(v=>!(/^[a-f0-9]{64}$/.test(v))))
    throw fail("exact nine ordinary cohorts and strict one native witness unverified");
  const summaryFile=path.join(qa,diagnosticBinding.summarizer);
  if(!fs.lstatSync(summaryFile).isFile()||fs.realpathSync.native(summaryFile)!==summaryFile||
      digest(fs.readFileSync(summaryFile))!==diagnosticBinding.summarizerSha256)
    throw fail("fixed diagnostic summarizer source differs");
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
  report.latestProductAncestry={merge:bound.merge,parents:bound.mergeParents,testsFirst:bound.testsFirst,productChange:bound.productChange,strictSource:bound.strictR4Source,
    integration:bound.integration,integrationParents:bound.integrationParents,windowOwnerTests:bound.windowOwnerTests,windowOwnerProduct:bound.windowOwnerProduct,firstRowTests:bound.firstRowTests,firstRowProduct:bound.firstRowProduct,r7PrefBase:bound.r7PrefBase,r7PrefTests:bound.r7PrefTests,r7PrefProduct:bound.r7PrefProduct,r7Gesture:bound.r7Gesture,r7BeforeMerge:bound.r7BeforeMerge,r7Final:bound.r7Final,headerOld:a,headerBase:bound.headerBase,headerFinal:b};
  report.historical537=bound.historical537;
  report.historical530=bound.historical530;
  report.historical504=bound.historicalReceipt;
  report.historical522=bound.historical522;
  report.terminalAncestry=[terminalBase,...terminalChain.map(v=>v.child),firstJoint,...repairChain.map(v=>v.child),e.GITHUB_SHA];
  report.prototypeFingerprint = "32a9bf4df833071f688711a08a8be862de0bc1465cc7a1dffd575562f0be9edd";
  report.runner = { release: os.release(), imageOS: e.ImageOS, imageVersion: e.ImageVersion,
    node: process.version, sqlite: process.versions.sqlite };
}
function fixtureRuntimeBudget(scratch) {
  const projectedBytes=Buffer.byteLength(path.join(scratch,"b000000","r"),"utf8")+45;
  return {projectedBytes,maximumBytes:103,qualified:projectedBytes<=103};
}
function initDirectory(mode) {
  const base = fs.realpathSync.native(e.RUNNER_TEMP);
  own = path.join(base, `s6-${e.GITHUB_RUN_ID}-${e.GITHUB_RUN_ATTEMPT}`);
  publicDir = path.join(own, "public");
  product = path.join(own, "product");
  scratch = path.join(own, "s");
  storeBase = path.join(own, "pnpm-store");
  driver = path.join(scratch,"e2");
  diagnosticDriver=path.join(scratch,"segments");
  pairedDriver=path.join(scratch,"paired");
  nativeHome = path.join(scratch,"native-home");
  prefsHome = path.join(scratch,"prefs-home");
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
        prior.status !== "initial admission passed; not verification" || prior.fixtureRuntimeBudget?.qualified!==true ||
        prior.fixtureRuntimeBudget?.maximumBytes!==103 || prior.fixtureRuntimeBudget?.projectedBytes!==report.fixtureRuntimeBudget.projectedBytes)
      throw fail("initial admission record unverified for this run");
    fs.mkdirSync(scratch, { mode: 0o700 });
    if(fs.realpathSync.native(scratch)!==scratch||!fs.lstatSync(scratch).isDirectory())throw fail("owned native scratch is not canonical");
    fs.mkdirSync(storeBase, { mode: 0o700 });
    fs.mkdirSync(nativeHome, { mode: 0o700 });
    for(const name of ["config","cache","data","state","runtime"])
      fs.mkdirSync(path.join(nativeHome,name),{mode:0o700});
    fs.mkdirSync(prefsHome,{mode:0o700});
    for(const name of ["config","cache","data","state","runtime"])
      fs.mkdirSync(path.join(prefsHome,name),{mode:0o700});
    copyDriver();
  }
  e.HUHU_QA_REPORT_DIR = own;
  e.HUHU_QA_PUBLIC_DIR = publicDir;
  e.HUHU_QA_PRODUCT_DIR = product;
  e.HUHU_QA_SCRATCH_DIR = scratch;
  e.HUHU_QA_E2_DRIVER_DIR = driver;
  e.HUHU_QA_E2_DIAGNOSTIC_DIR=diagnosticDriver;
  e.HUHU_QA_E2_PAIRED_DIR=pairedDriver;
  e.npm_config_store_dir = storeBase;
  e.TMPDIR = scratch;
  e.TMP = scratch;
  e.TEMP = scratch;
  e.PLAYWRIGHT_BROWSERS_PATH = path.join(own,"browsers");
  checkProduct(null);
}
function checkDriver(dir=driver, expected=driverBinding.adapted, expectedDigest=driverBinding.adaptedDigest){
  if(fs.realpathSync.native(dir)!==dir||!fs.lstatSync(dir).isDirectory())throw fail("noncanonical A20 private driver");
  const names=fs.readdirSync(dir).filter(n=>n.endsWith(".mjs")).sort();
  if(JSON.stringify(names)!==JSON.stringify(driverBinding.names))throw fail("copied driver inventory changed");
  const actual=Object.fromEntries(names.map(n=>{
    const file=path.join(dir,n);
    if(!fs.lstatSync(file).isFile()||fs.realpathSync.native(file)!==file)throw fail("copied driver file identity changed");
    return [n,digest(fs.readFileSync(file))];
  }));
  if(digest(JSON.stringify(actual))!==expectedDigest||!names.every(n=>actual[n]===expected[n]))
    throw fail("fixed adapted or separate diagnostic driver digest changed");
  return actual;
}
function copyDriver(){
  const adapter=path.join(qa,adapterPath);
  if(!fs.lstatSync(adapter).isFile()||fs.realpathSync.native(adapter)!==adapter||
     digest(fs.readFileSync(adapter))!==driverBinding.adapted["sftp-entry.mjs"])
    throw fail("exact SFTP ABI, 600px and production-font adapter unverified");
  fs.mkdirSync(driver,{mode:0o700});
  fs.mkdirSync(diagnosticDriver,{mode:0o700});
  fs.mkdirSync(pairedDriver,{mode:0o700});
  if (new Set([driver,diagnosticDriver,pairedDriver]).size!==3||[driver,diagnosticDriver,pairedDriver].some(v=>fs.realpathSync.native(v)!==v))
    throw fail("original and diagnostic scratch roots are not distinct canonical owned directories");
  const original={};
  for(const n of driverBinding.names){
    const bytes=execFileSync("git",["show",driverBinding.source+":"+driverPath+"/"+n],{cwd:qa,timeout:15000,maxBuffer:1048576,stdio:["ignore","pipe","pipe"]});
    original[n]=digest(bytes);
    if(original[n]!==driverBinding.original[n])throw fail("original E2 file hash differs");
    fs.writeFileSync(path.join(driver,n),n==="sftp-entry.mjs"?fs.readFileSync(adapter):bytes,{flag:"wx",mode:0o600});
    let segment=bytes;
    if(Object.hasOwn(diagnosticBinding.qaFiles,n)){
      const f=path.join(qa,diagnosticBinding.qaFiles[n]);
      if(!fs.lstatSync(f).isFile()||fs.realpathSync.native(f)!==f)throw fail("diagnostic source is noncanonical");
      segment=fs.readFileSync(f);
      if(digest(segment)!==diagnosticBinding.driverHashes[n])throw fail("diagnostic source digest differs");
    }
    fs.writeFileSync(path.join(diagnosticDriver,n),segment,{flag:"wx",mode:0o600});
    let paired=n==="sftp-entry.mjs"?fs.readFileSync(adapter):bytes;
    if(Object.hasOwn(pairBinding.qaFiles,n)){
      const f=path.join(qa,pairBinding.qaFiles[n]);
      if(!fs.lstatSync(f).isFile()||fs.realpathSync.native(f)!==f)throw fail("paired source is noncanonical");
      paired=fs.readFileSync(f);
    }
    if(digest(paired)!==pairBinding.driverHashes[n])throw fail("paired immutable source digest differs");
    fs.writeFileSync(path.join(pairedDriver,n),paired,{flag:"wx",mode:0o600});
  }
  if(digest(JSON.stringify(original))!==driverBinding.originalDigest)throw fail("original complete driver digest differs");
  report.driver={source:driverBinding.source,original,adapted:checkDriver(),originalDigest:driverBinding.originalDigest,adaptedDigest:driverBinding.adaptedDigest};
  report.pairedDriver={diagnosticOnly:true,binding:pairBinding,hashes:checkDriver(pairedDriver,pairBinding.driverHashes,pairBinding.driverDigest)};
  report.diagnosticDriver={diagnosticOnly:true,hashes:checkDriver(diagnosticDriver,diagnosticBinding.driverHashes,diagnosticBinding.driverDigest),
    digest:diagnosticBinding.driverDigest,product:b,lockfile:diagnosticBinding.lockfile,changesComparedWithOriginal:["browser.mjs","sftp-entry.mjs"]};
}
function verifiedSupportInputs(){
  return bound.supportInputs.map(item=>{
    const file=path.join(product,item.file);
    if(!fs.lstatSync(file).isFile()||fs.realpathSync.native(file)!==file||digest(fs.readFileSync(file))!==item.hash)
      throw fail("bound A20 normal fixture, ABI or build source changed: "+item.file);
    return {file:item.file,sha256:item.hash};
  });
}
function segmentPrerequisite(primary){
  return primary?.observedAfter===b&&primary.supervisor?.outcome==="child-exit"&&primary.supervisor?.drained===true&&
    primary.exit?.code===0&&primary.tests?.qualified===true&&primary.tests?.counts?.ok===11&&
    primary.tests?.cases?.length===5&&primary.tests.cases.every(c=>c.valid===true);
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
function readNativeOwner(file, outer) {
  if(!fs.lstatSync(file).isFile()||fs.realpathSync.native(file)!==file||fs.statSync(file).size>4096)throw fail("noncanonical private native owner receipt");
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
  items.push({name:"e2-sftp-segments",before:b,after:b,seconds:30*60,diagnostic:true,needs:["chromium","frozen-install"],
    args:["node",path.join(diagnosticDriver,"run.mjs"),"--root",product,"--phase","sftp","--label","a20segments","--power","unknown",
      "--idle","shared","--timeout-sec","1200","--resource-budget","10,3,40,10"]});
  items.push({name:"e2-sftp-paired",before:b,after:b,seconds:40*60,paired:true,needs:["chromium","frozen-install"],
    args:["node",path.join(pairedDriver,"run.mjs"),"--root",product,"--phase","sftp","--label","a20paired","--power","unknown",
      "--idle","shared","--timeout-sec","1200","--resource-budget","10,3,40,10"]});
  for(const witness of witnesses){
    const name="browser-"+witness.key;
    const args=["python3",path.join(qa,".github/scripts/workbench-owned-command.py"),"--native-close-owner"];
    items.push({name,before:b,after:b,seconds:12*60,witness,
      needs:["chromium","product-build"],args,
      privateReport:path.join(own,name+".json"),nativeOwnerReceipt:path.join(own,name+"-owner.json")});
  }
  setup("header-format",["pnpm","exec","oxfmt","--check","plugins/ssh/test/file-table-column-header.test.tsx","plugins/ssh/src/ui/FileTable.tsx","plugins/ssh/src/ui/FileTableColumnHeader.tsx"],120,["frozen-install"]);
  setup("header-lint",["pnpm","exec","oxlint","-c","oxlint.json","plugins/ssh/test/file-table-column-header.test.tsx","plugins/ssh/src/ui/FileTable.tsx","plugins/ssh/src/ui/FileTableColumnHeader.tsx"],120,["frozen-install"]);
  setup("header-vendor-types",["pnpm","--workspace-concurrency=1","--filter","./vendor/*","run","build:types"],600,["frozen-install"]);
  setup("header-scoped-types",["pnpm","--filter","@huhu/plugin-ssh","run","typecheck"],900,["header-vendor-types"]);
  items.push({name:"header-checkout-old",before:b,after:a,seconds:120,needs:["frozen-install","vitest-version"],args:["git","checkout","--detach",a]});
  const oldCohort=cohorts.find(c=>c.key==="column-header"),name="unit-column-header-old";
  items.push({name,before:a,after:a,seconds:480,cohort:oldCohort,needs:["header-checkout-old"],
    args:["pnpm","exec","vitest","run",oldCohort.file,"--maxWorkers=1","--minWorkers=1","--reporter=default","--reporter=json",
      "--reporter="+path.join(qa,".github/scripts/workbench-a20-report.mjs"),"--outputFile.json="+path.join(own,name+".json")],
    privateReport:path.join(own,name+".json"),receiptFile:path.join(own,name+"-vitest-receipt.json")});
  items.push({name:"header-restore-product",before:a,after:b,seconds:120,needs:["header-checkout-old"],args:["git","checkout","--detach",b]});
  return items;
}
function verifyBoundaryControlTAP(log) {
  const text=fs.readFileSync(log,"utf8");
  if(Buffer.byteLength(text)>131072)throw fail("boundary control output exceeds bounded size");
  const lines=text.split(/\r?\n/);
  const titles=["exact ordered ten real-shape samples retain three phase and separate idle control","wrong order, lost direct numeric timestamp or inconsistent original evidence fails","reject reversed, nonfinite and out-of-window samples","idle mutation is not quiet; unavailable is retained explicitly without fabricating zero","invalid idle/host or surprising field is not accepted"];
  const root=lines.filter(s=>/^ok [1-9][0-9]* - /.test(s));
  const summaries={tests:5,pass:5,fail:0,cancelled:0,skipped:0,todo:0};
  if(lines[0]!=="TAP version 13"||lines.filter(s=>s==="1..5").length!==1||
     root.length!==5||!titles.every((title,i)=>root[i]==="ok "+(i+1)+" - "+title)||
     lines.some(s=>/^not ok /.test(s))||Object.entries(summaries).some(([k,v])=>{
       const rows=lines.filter(s=>s.startsWith("# "+k+" "));
       return rows.length!==1||rows[0]!=="# "+k+" "+v;
     }))throw fail("all five fixed boundary test titles and TAP terminal counts not established");
  return {scope:"exact pure boundary-control Node tests",titlesVerified:true,...summaries};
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
    selection: stage.cohort?.file ?? stage.witness?.file ?? (stage.e2?"original A01 E2 sftp":stage.diagnostic?"independent post-primary segment diagnostic":stage.paired?"same-host exact two-source-file header projection AB/BA diagnostic":null),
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
  if((stage.diagnostic||stage.paired)&&!segmentPrerequisite(report.stages.find(v=>v.name==="e2-sftp"))){record.reason="primary full five observed samples not established";persist();return;}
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
      const previousBuild=report.stages.find(v=>v.name==="product-build"&&v.status==="passed");
      record.desktopBuildInfo=await verifiedDesktopBuild();
      if(!previousBuild||JSON.stringify(previousBuild.desktopBuildInfo)!==JSON.stringify(record.desktopBuildInfo))
        throw fail("native witness cannot bind unchanged exact product desktop build");
      const file=path.join(product,"tests/e2e",stage.witness.file);
      const ordinary=fs.readFileSync(file,"utf8");
      if(!ordinary.split(/\r?\n/)[stage.witness.line-1]?.startsWith("test("+JSON.stringify(stage.witness.title)+",") || fs.existsSync(stage.privateReport))
        throw fail("source lines or original browser report unverified");
      record.testSourceSha256=digest(Buffer.from(ordinary));
      if (record.testSourceSha256 !== stage.witness.sha) throw fail("original journey source hash differs");
    }
    if(stage.name==="product-build"||stage.witness||stage.e2||stage.diagnostic||stage.paired)record.supportInputs=verifiedSupportInputs();
    if(stage.witness&&(!report.fixtureRuntimeBudget.qualified||!fixtureRuntimeBudget(scratch).qualified))
      throw fail("owned fixture runtime length not verified");
    if(stage.e2||stage.diagnostic||stage.paired){
      const dir=stage.paired?pairedDriver:stage.diagnostic?diagnosticDriver:driver;
      checkDriver();checkDriver(diagnosticDriver,diagnosticBinding.driverHashes,diagnosticBinding.driverDigest);checkDriver(pairedDriver,pairBinding.driverHashes,pairBinding.driverDigest);
      if(fs.readdirSync(dir).some(n=>!driverBinding.names.includes(n)))throw fail("stale E2 private report or unexpected file");
    }
    if (!stage.args.every((token,i)=>safeToken(token)||(stage.name==="header-vendor-types"&&i===3&&token==="./vendor/*"))) throw fail("unexpected owned command token");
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
          ...(stage.cohort?.key==="vault-preferences" && {
            HOME:prefsHome, USERPROFILE:prefsHome,
            XDG_CONFIG_HOME:path.join(prefsHome,"config"),XDG_CACHE_HOME:path.join(prefsHome,"cache"),
            XDG_DATA_HOME:path.join(prefsHome,"data"),XDG_STATE_HOME:path.join(prefsHome,"state"),
            XDG_RUNTIME_DIR:path.join(prefsHome,"runtime"),
          }),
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
      if(stage.witness){
        record.nativeOwnerReceiptPresent=fs.existsSync(stage.nativeOwnerReceipt);
        if(record.nativeOwnerReceiptPresent)record.nativeOwner=readNativeOwner(stage.nativeOwnerReceipt,record.supervisor);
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
    if(stage.witness&&(!record.nativeOwnerReceiptPresent||record.nativeOwner?.outcome!=="child-exit"||record.nativeOwner.drained!==true||
       record.nativeOwner.runtimeClose?.state!=="naturally-closed"||record.nativeOwner.exitCode!==exit.code))
      throw fail("nested native owner did not establish true natural close");
    // Even a true assertion failure requires the exact complete product
    // checkout and a normal owned child exit. No stale reports can qualify.
    checkProduct(stage.after);
    record.observedAfter = stage.after;
    if (stage.e2) {
      try {record.tests=summarizeE2(driver,exit.code,b,checkDriver(),report.lockfile,product);}
      catch {record.tests={verdict:"incomplete",reason:"complete original E2 structured report or immutable driver missing"};}
      record.status=record.tests.verdict;record.reason=record.tests.reason;writePublic(stage.name+"-cases.json",record.tests);
    } else if (stage.diagnostic) {
      try {
        checkDriver();
        const hashes=checkDriver(diagnosticDriver,diagnosticBinding.driverHashes,diagnosticBinding.driverDigest);
        const raw=readOwnedE2(diagnosticDriver,"a20segments",product);
        const shape=assessE2(raw,exit.code,b,hashes,report.lockfile);
        if(!shape.qualified||!shape.cases.every(c=>c.valid)||report.lockfile!==diagnosticBinding.lockfile)
          throw fail("separate diagnostic full original fixture shape not established");
        const file=path.join(qa,diagnosticBinding.summarizer);
        if(fs.realpathSync.native(file)!==file||digest(fs.readFileSync(file))!==diagnosticBinding.summarizerSha256)
          throw fail("fixed segment summarizer changed");
        const {summarizeSegmentObservations}=await import(pathToFileURL(file).href);
        const segment=summarizeSegmentObservations(raw,diagnosticBinding);
        record.tests={...segment,primaryShapeQualified:shape.qualified,diagnosticFrameDistribution:shape.distribution,diagnosticOnly:true,
          originalThresholdCertified:false,verdict:segment.complete?"passed":"incomplete"};
      }catch{record.tests={diagnosticOnly:true,complete:false,originalThresholdCertified:false,verdict:"incomplete",reason:"fixed segment evidence incomplete"};}
      record.status=record.tests.verdict;record.reason=record.tests.reason;writePublic(stage.name+"-cases.json",record.tests);
    } else if (stage.paired) {
      try{
        checkDriver();
        checkDriver(pairedDriver,pairBinding.driverHashes,pairBinding.driverDigest);
        const raw=readOwnedE2(pairedDriver,"a20paired",product);
        const file=path.join(qa,".github/scripts/workbench-a20-sftp-paired-summary.mjs");
        if(fs.realpathSync.native(file)!==file||digest(fs.readFileSync(file))!==pairBinding.summarySha256||report.lockfile!==pairBinding.lockfile)
          throw fail("exact pair summary/source differs");
        const {summarizePaired}=await import(pathToFileURL(file).href);
        record.tests=summarizePaired(raw,exit.code,pairBinding);
      }catch{record.tests={diagnosticOnly:true,originalThresholdCertified:false,verdict:"incomplete",reason:"fixed pair evidence incomplete"};}
      record.status=record.tests.verdict;record.reason=record.tests.reason;writePublic(stage.name+"-cases.json",record.tests);
    } else if (stage.cohort || stage.witness) {
      try {record.tests=stage.cohort?summarizeUnit(stage,exit.code,log,product,stage.before):summarizeBrowser(stage,exit.code,product,publicDir);}
      catch {record.tests={verdict:"incomplete",reason:"bound original structured test evidence absent or unreadable"};}
      record.status=record.tests.verdict; record.reason=record.tests.reason; writePublic(stage.name+"-cases.json",record.tests);
    } else {
      if (exit.code !== 0) {
        if(["product-build","chromium","header-format","header-lint","header-vendor-types","header-scoped-types","header-boundary-controls"].includes(stage.name)){ record.status="failed";record.reason=["product-build","chromium"].includes(stage.name)?"original bounded build or browser install failed":"bounded header qualification command failed";return; }
        throw fail("owned setup or git command failed");
      }
      if(stage.name==="product-build"){try {record.desktopBuildInfo=await verifiedDesktopBuild();record.productBuild=true;} catch (error) {const why=resourceReason(error); if(!/^(compiled |native build-info |build-info )/.test(why))throw error;record.status="failed";record.reason=why;record.productBuild=false;return;}}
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
        if(report.lockfile!==diagnosticBinding.lockfile)throw fail("fixed original and diagnostic lockfile differs");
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
    const additional=new Set(["header-format","header-lint","header-vendor-types","header-scoped-types","header-checkout-old","unit-column-header-old","header-restore-product","unit-column-header"]);
    const original=report.stages.filter(stage=>!additional.has(stage.name));
    const primary=original.filter(stage=>!["e2-sftp-segments","e2-sftp-paired"].includes(stage.name));
    const additionalStages=report.stages.filter(stage=>additional.has(stage.name));
    report.headerQualification={additionalStages:additionalStages.map(({name,status})=>({name,status})),complete:additionalStages.length===additional.size&&additionalStages.every(s=>s.status==="passed")};
    const diagnostic=report.stages.find(stage=>stage.name==="e2-sftp-segments");
    const paired=report.stages.find(stage=>stage.name==="e2-sftp-paired");
    const primaryComplete=primary.length===17&&primary.every(stage=>stage.status==="passed");
    const complete=!hardStopped&&!interrupted&&primaryComplete&&diagnostic?.status==="passed"&&paired?.status==="passed"&&report.headerQualification.complete;
    report.primaryQualificationComplete=primaryComplete;
    report.diagnosticComplete=diagnostic?.status==="passed";
    report.pairedDiagnosticComplete=paired?.status==="passed";
    report.status=complete?"original five A01 E2 frames, exact SFTP units and real local synthetic SFTP journey collected; separate diagnostic only; other A20 and final acceptance remain separate":
      primaryComplete?"original primary scope qualified; independent diagnostic incomplete":"incomplete";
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
