// Explicitly authorized non-release QA refs. Never qualify final acceptance.
import fs from "node:fs";
import os from "node:os";
import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import { StringDecoder } from "node:string_decoder";
import { createRequire } from "node:module";
import { stripVTControlCharacters } from "node:util";
import path from "node:path";
import { execFileSync, spawn } from "node:child_process";
import { platformResources, reason as resourceReason, samplePlatformResources } from "./workbench-admission.mjs";

const e = process.env;
const a04Ref = "refs/heads/qa/workbench-delivery-a04-native-v2";
const a04Native = e.GITHUB_REF === a04Ref;
const a14Ref = "refs/heads/qa/workbench-delivery-a14-quality-r10-20261225";
const a14Assets = e.GITHUB_REF === a14Ref;
// Replace only this sentinel with the exact validated product source SHA before
// making the one workflow-only candidate commit. A sentinel cannot pass admission.
const a04Source = "523fa320b963da51cc24b3e5ce7dcf6f1d7fea2c";
const source = a14Assets
  ? "b90b90ae26ce1af01f7caaaccb5a3482403c980b"
  : a04Native
    ? a04Source
    : "619869305d915367dc2c1cf361bfcbd86b486d09";
const a14ProductBase = "dcc3b05145f7b4c711324de8b924ccba84e9f32d";
const a14ProductParents = [
  "51bb82effce179d8e493f33b80f8a52dab48f4f7",
  "a19b851d3d062208b7bd4798c5ca2dd998ecd147"
];
const a14ProductTree = "58e03905c8cff0355e46e609039bf4652b230f07";
const a14ProductPaths = [
  "apps/desktop/test/a14-first-use-host-ownership.test.ts",
  "apps/desktop/test/owned-desktop-close.test.ts",
  "docs/upstream/ok-parity/vendor-replay.json",
  "docs/upstream/ok-parity/vendor-replay.patch.gz",
  "docs/workbench.md",
  "packages/contracts/src/index.ts",
  "packages/contracts/src/note-reference-create.ts",
  "packages/editor/src/host/locale-catalog-loaders.ts",
  "packages/editor/src/vendor/open-knowledge/PATCHES.md",
  "packages/editor/src/vendor/open-knowledge/app/src/editor/components/DeferredCodePreviewEditModal.dom.test.tsx",
  "packages/editor/src/vendor/open-knowledge/app/src/editor/components/DeferredCodePreviewEditModal.tsx",
  "packages/ui/src/components/ActionMenu.tsx",
  "packages/ui/src/components/ActionMenuButton.tsx",
  "packages/ui/src/components/AnchoredPopover.tsx",
  "packages/ui/src/components/Dialog.tsx",
  "packages/ui/src/components/TimeArc.tsx",
  "packages/ui/src/components/TitlebarSearch.tsx",
  "packages/ui/src/components/ui.tsx",
  "packages/ui/src/controls.ts",
  "packages/ui/src/styles/components/overlays.css",
  "packages/ui/src/styles/components/time-arc.css",
  "packages/ui/src/styles/components/titlebar-search.css",
  "packages/ui/src/styles/index.css",
  "packages/ui/src/styles/style-parts/workbench-control-surfaces.css",
  "packages/ui/test/anchored-popover.test.tsx",
  "packages/vault/src/index/vault-index.ts",
  "packages/vault/src/write.ts",
  "packages/vault/test/operations-existing-parent.test.ts",
  "packages/vault/test/package-progress.test.ts",
  "packages/vault/test/watch-final-relative.test.ts",
  "packages/vault/test/watch-staged-creation.test.ts",
  "packages/workbench-app/test/system-motion.test.tsx",
  "packages/workbench/src/command-palette/CommandPalette.tsx",
  "packages/workbench/src/command-palette/search-trigger.css",
  "packages/workbench/src/contributions.ts",
  "packages/workbench/src/gateway/SshHostGrants.tsx",
  "packages/workbench/src/gateway/ssh-host-grant-operation.ts",
  "packages/workbench/src/settings/StoragePage.tsx",
  "packages/workbench/test/command-palette-search.test.tsx",
  "packages/workbench/test/ssh-host-grants-readback.test.tsx",
  "plugins/homecli/src/ui/WorkbenchAgentTree.tsx",
  "plugins/homecli/src/ui/WorkspaceCanvas.tsx",
  "plugins/mcp/src/ui/McpSection.tsx",
  "plugins/notes/huhu-plugin.json",
  "plugins/notes/src/engine/index.ts",
  "plugins/notes/src/engine/reference-create.ts",
  "plugins/notes/src/engine/service.ts",
  "plugins/notes/src/ui/notes.css",
  "plugins/notes/src/ui/viewers/ImageAndUnknown.tsx",
  "plugins/notes/test/image-view.test.tsx",
  "plugins/notes/test/note-timeline.test.tsx",
  "plugins/notes/test/reference-create.engine.test.ts",
  "plugins/ssh/src/ui/FileTable.tsx",
  "plugins/ssh/src/ui/FileTableDataRow.tsx",
  "plugins/ssh/src/ui/FilesPanel.tsx",
  "plugins/ssh/src/ui/ForwardingPanel.tsx",
  "plugins/ssh/src/ui/MonitorSidebar.tsx",
  "plugins/ssh/src/ui/WorkspaceRunView.tsx",
  "plugins/ssh/src/ui/file-table-window.ts",
  "plugins/ssh/test/file-table-virtual.test.tsx",
  "plugins/ssh/test/file-table-window-lifecycle.test.tsx",
  "plugins/ssh/test/floating-menu.test.tsx",
  "plugins/tasks/src/ui/TaskDetail.tsx",
  "plugins/tasks/src/ui/TaskReferenceCreate.tsx",
  "plugins/tasks/src/ui/TaskReferenceRows.tsx",
  "plugins/tasks/src/ui/TaskReminderPlans.tsx",
  "plugins/tasks/test/task-reference-create.test.tsx",
  "plugins/tasks/test/task-reminder-plans.test.tsx",
  "plugins/versioning/src/engine/repo.ts",
  "plugins/versioning/test/workbench-discard.test.ts",
  "tests/e2e/helpers/owned-desktop-close.test.ts",
  "tests/e2e/helpers/owned-desktop-close.ts",
  "tests/e2e/helpers/ux-motion-trace.ts",
  "tests/e2e/knowledge/agents-files.spec.ts",
  "tests/e2e/workflows/git-discard-worktree.spec.ts",
  "tests/e2e/workflows/notes-first-catalog.spec.ts",
  "tests/e2e/workflows/notes-knowledge-view-first-use.spec.ts",
  "tests/e2e/workflows/notes-math-style-first-use.spec.ts",
  "tests/e2e/workflows/notes-source-mode-first-use.spec.ts",
  "tests/e2e/workflows/system-page-style-first-use.spec.ts",
  "tests/e2e/workflows/task-reference-create.spec.ts",
  "tests/e2e/workflows/tasks-completed-many-dates.spec.ts"
];
const a14PinnedOwners = {
  "7a2b767d7119a66306372100c14388a1a261f04c": [
    "apps/web/test/fixtures/a15-controls/main.tsx"
  ],
  "3df23210c245957d5c967714766e163bb9550a52": [
    "packages/contracts/src/git-history/read.ts"
  ],
  "4d5d6496fd095e26d6582ae4c8734291a454b261": [
    "plugins/notes/src/ui/KnowledgeLifecycle.tsx",
    "plugins/notes/src/ui/knowledge-view-assets.ts",
    "plugins/notes/src/ui/notes-feature-intent.ts"
  ],
  "2bcd22076ee33d54cee14291054a3a33a0223391": [
    "plugins/notes/src/ui/KnowledgeMemory.tsx"
  ],
  "252ad57eb55b5e213b71d4af12637c10596f91cf": [
    "packages/editor/build/editor-catalog-keyspace.mjs",
    "scripts/workbench-vite-options.ts",
    "plugins/notes/src/ui/documents/NoteEditorSurface.tsx",
    "packages/editor/package.json",
    "packages/editor/src/host/ambient.d.ts",
    "packages/editor/src/host/editor-language-notice.tsx",
    "packages/editor/src/host/explorer.tsx",
    "packages/editor/src/host/hosted-editor-locale.ts",
    "packages/editor/src/host/legacy-editor-locale.ts",
    "packages/editor/src/host/locale-preload.d.ts",
    "packages/editor/src/host/use-editor-language.ts",
    "packages/editor/src/rich/OkRoot.tsx",
    "packages/editor/src/rich/comments.tsx",
    "plugins/notes/src/ui/comments/CommentsPanelSurface.tsx",
    "plugins/notes/src/ui/useKnowledgeLocale.ts"
  ],
  "9253e3f161ebd4b3b1cc0d912f5eac8447405ccc": [
    "packages/editor/src/host/locale-catalog-loaders.ts"
  ],
  "a79b9c9e00fde49167e7dc6f446e7ece1bcc34c5": [
    "tests/e2e/workflows/feature-widgets-css.spec.ts"
  ],
  "744b4b344fe17301a4921832a7de37ea4c0457c3": [
    "apps/desktop/test/editor-lint-runtime.test.ts",
    "apps/desktop/test/fixtures/editor-lint-graph.mjs"
  ],
  "382154e469ffc02044ca679fe1b99217cf73e4f2": [
    "packages/editor/tsconfig.vendor.json",
    "packages/editor/src/vendor/open-knowledge/core/src/markdown/lint/editor.ts"
  ],
  "95b1321b19dd8bc7414052a0e2d6ddad48b2c458": [
    "docs/upstream/ok-parity/vendor-replay.json",
    "docs/upstream/ok-parity/vendor-replay.patch.gz",
    "packages/editor/src/vendor/open-knowledge/PATCHES.md"
  ],
  "5e175edefc4373d5c44ad8c13902386a1cfbdfd3": [
    "docs/upstream/ok-parity/source-file-catalog.jsonl.gz",
    "packages/editor/src/vendor/open-knowledge/app/src/components/FileTree.tsx",
    "packages/editor/src/vendor/open-knowledge/app/src/editor/components/DescriptorPlaceholder.tsx"
  ],
  "c8c7a58b59995e49fa96bb84e139ed59a28b03ca": [
    "packages/workbench/src/health/HealthModule.tsx",
    "packages/workbench/src/home/HomeModule.tsx",
    "packages/workbench/src/notifications/NotificationBell.tsx",
    "packages/workbench/src/notifications/NotificationList.tsx",
    "packages/workbench/src/notifications/NotificationPanel.tsx",
    "packages/workbench/src/notifications/notice-source.ts",
    "packages/workbench/src/notifications/notification-list.css",
    "packages/workbench/src/shell/style-parts/workbench-workspace-shell.css",
    "packages/workbench/src/shell/workbench-surface.css"
  ],
  "b8cd66d7e812fea8faf58a27cd4d74349884119c": [
    "packages/editor/src/vendor/open-knowledge/app/src/editor/components/CodePreviewEditModal.dom.test.tsx",
    "packages/editor/test/preview-edit-ownership.test.ts"
  ],
  "5519a15cc03e175caa9dd40cfa0852bbd657575b": [
    "packages/editor/src/vendor/open-knowledge/app/src/editor/components/DeferredCodePreviewEditModal.dom.test.tsx"
  ],
  "d1605cc4a823ca3cd6da05a49d980b121216bb72": [
    "packages/editor/test/fixtures/preview-edit-ownership.d.mts",
    "packages/editor/test/fixtures/preview-edit-ownership.mjs",
    "packages/editor/test/node-property-panel-intent.test.tsx",
    "packages/editor/test/node-property-panel-ownership.test.ts"
  ],
  "484ea1896a752a576f83e73b0296bf2e5b0d94b8": [
    "tests/e2e/workflows/notes-math-style-first-use.spec.ts",
    "tests/e2e/workflows/notes-source-mode-first-use.spec.ts",
    "tests/e2e/workflows/notes-first-catalog.spec.ts",
    "tests/e2e/workflows/notes-knowledge-view-first-use.spec.ts",
    "tests/e2e/workflows/system-page-style-first-use.spec.ts"
  ],
  "b60854b59ff53547856e171863fc104146a04a8a": [
    "packages/editor/src/vendor/open-knowledge/app/src/editor/components/CodePreviewEditModal.tsx",
    "packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/CodeBlockView.tsx"
  ],
  "a6687e434b050adb9d39a38a0c10bd2f82f1fef3": [
    "packages/editor/src/vendor/open-knowledge/app/src/editor/components/DeferredCodePreviewEditModal.tsx"
  ],
  "1f0d8fd1231f77025595727e1dca1989f6340202": [
    "packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/JsxComponentView.tsx",
    "packages/editor/src/vendor/open-knowledge/app/src/editor/components/NodePropertyPanel.tsx",
    "packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/JsxInlineView.tsx",
    "packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/MathInlineView.tsx"
  ],
  "75da2d40a586ae0342c6b7c8ebe614194f21b59a": [
    "packages/editor/test/fixtures/source-view-ownership.d.mts",
    "packages/editor/test/fixtures/source-view-ownership.mjs",
    "packages/editor/test/source-view-admission.test.tsx",
    "packages/editor/test/source-view-ownership.test.ts",
    "plugins/notes/test/source-mode-admission.test.tsx"
  ],
  "4f2baf8bd1d17f95bad88d5fde75d8a8ae0bf2d6": [
    "packages/editor/src/rich/RichMarkdownEditor.tsx"
  ],
  "8113b9be0b221efd44151eb28cade147cf7230d2": [
    "packages/editor/src/rich/SourceEditorFrame.tsx",
    "packages/editor/src/rich/source-view.ts",
    "packages/editor/src/rich/InlineFind.tsx",
    "packages/editor/src/rich/editor-marks.ts",
    "packages/editor/src/rich/editor-surface.ts",
    "packages/editor/src/rich/inline-find.ts",
    "packages/editor/src/rich/remembered-passages.ts",
    "packages/editor/src/rich/source-overlays.ts"
  ],
  "3ed817fa7ff120d711920d3310c329e7af034525": [
    "packages/editor/src/rich/index.ts",
    "packages/editor/src/rich/use-source-view.ts",
    "plugins/notes/src/ui/NoteDocument.tsx",
    "plugins/notes/src/ui/documents/useFlushedMode.ts"
  ],
  "bef6cc935638b2e7b6c39fe508d024bee58cf5bd": [
    "packages/editor/src/rich/rich.d.ts"
  ],
  "8a403e41d1bda905931581935b9c71a59717590c": [
    "apps/desktop/test/fixtures/hosted-catalog-ownership.mjs",
    "apps/desktop/test/fixtures/hosted-catalog-runtime.mjs",
    "apps/desktop/test/workbench-hosted-catalog.test.ts",
    "packages/editor/test/hosted-editor-language.test.tsx"
  ],
  "dcc3b05145f7b4c711324de8b924ccba84e9f32d": [
    "packages/editor/src/host/ok-explorer.d.ts",
    "plugins/notes/src/ui/explorer/ResourceTree.tsx"
  ],
  "851b810e085759f0f464eb34619898e148f6fb1c": [
    "packages/ui/test/notes-feature-ownership.test.ts"
  ],
  "87cbff7b9a18351fa4b59dcf5201957cbad926fe": [
    "plugins/notes/src/ui/KnowledgeRestoreNotice.tsx",
    "plugins/notes/src/ui/KnowledgeSources.tsx",
    "plugins/notes/src/ui/KnowledgeWiki.tsx",
    "plugins/notes/src/ui/knowledge-surfaces.css"
  ],
  "9435f82560ac0758d49fb62b90a0eacb136320d5": [
    "plugins/notes/src/ui/notes.css"
  ],
  "c652bb072802bb85b4851fed3ff38c91386488d3": [
    "packages/editor/test/fixtures/source-overlay-ownership.d.mts",
    "packages/editor/test/fixtures/source-overlay-ownership.mjs",
    "packages/editor/test/source-overlay-lifetime.test.tsx",
    "packages/editor/test/source-overlay-ownership.test.ts"
  ],
  "e34044fbc7d5fd1b7f04bb38085249659ed7bd3c": [
    "apps/desktop/test/a14-first-use-host-ownership.test.ts"
  ],
  "19a9719d15156e377104ac61960f9b2780ef189e": [
    "tests/e2e/helpers/launch.ts"
  ],
  "40bc41aba921ab776d3a26988552e3cc48422bac": [
    "apps/desktop/test/owned-desktop-close.test.ts"
  ],
  "a19b851d3d062208b7bd4798c5ca2dd998ecd147": [
    "packages/workbench/src/settings/StoragePage.tsx"
  ]
};
const a14UnitFiles = [
  "apps/desktop/test/a14-first-use-host-ownership.test.ts",
  "apps/desktop/test/editor-lint-runtime.test.ts",
  "apps/desktop/test/home-plugin-style-owners.test.ts",
  "apps/desktop/test/math-renderer-assets.test.ts",
  "apps/desktop/test/owned-desktop-close.test.ts",
  "apps/desktop/test/renderer-first-paint.test.ts",
  "apps/desktop/test/renderer-style-slot-order.test.ts",
  "apps/desktop/test/resource-tree-feedback-link.test.ts",
  "apps/desktop/test/workbench-catalog-keyspace.test.ts",
  "apps/desktop/test/workbench-entry-ledger.test.ts",
  "apps/desktop/test/workbench-font-assets.test.ts",
  "apps/desktop/test/workbench-hosted-catalog.test.ts",
  "apps/desktop/test/workbench-theme-css.test.ts",
  "packages/editor/test/hosted-editor-language.test.tsx",
  "packages/editor/test/node-property-panel-intent.test.tsx",
  "packages/editor/test/node-property-panel-ownership.test.ts",
  "packages/editor/test/preview-edit-ownership.test.ts",
  "packages/editor/test/source-overlay-lifetime.test.tsx",
  "packages/editor/test/source-overlay-ownership.test.ts",
  "packages/editor/test/source-view-admission.test.tsx",
  "packages/editor/test/source-view-ownership.test.ts",
  "packages/ui/test/access-style-topology.test.ts",
  "packages/ui/test/date-css-ownership.test.ts",
  "packages/ui/test/date-fields.test.tsx",
  "packages/ui/test/notes-feature-ownership.test.ts",
  "packages/ui/test/style-sheet-architecture.test.ts",
  "packages/ui/test/workbench-renderer-style-owners.test.ts",
  "packages/workbench-app/test/builtin-ui-code-loading.test.tsx",
  "packages/workbench-app/test/deferred-ui.test.tsx",
  "packages/workbench-app/test/keepalive-business.test.tsx",
  "packages/workbench-app/test/renderer-style-slots.test.ts",
  "packages/workbench-app/test/system-motion.test.tsx",
  "packages/workbench-app/test/web-logout.test.tsx",
  "packages/workbench/src/gateway/SshHostGrants.test.tsx",
  "plugins/automations/test/motion-adoption.test.tsx",
  "plugins/automations/test/plan-presentation.test.ts",
  "plugins/ledger/test/motion-adoption.test.tsx",
  "plugins/mail/test/motion-adoption.test.tsx",
  "plugins/notes/test/knowledge-detail-pane.test.tsx",
  "plugins/notes/test/knowledge-memory-ownership.test.ts",
  "plugins/notes/test/notes-feature-intent.test.ts",
  "plugins/notes/test/source-mode-admission.test.tsx",
  "plugins/ssh/test/workbench-motion.test.tsx",
  "plugins/tasks/test/task-reminder-plans.test.tsx",
  "plugins/tasks/test/tasks-module.test.tsx"
];
const qaOrigin = "a928b25fec3c32bae2b28f41d817ac585f369864";
const qaRef = a14Assets ? a14Ref : a04Native ? a04Ref : "refs/heads/qa/workbench-delivery-w12-platform-probes";
const win = process.platform === "win32";
const guardError = (message) => Object.assign(new Error(message), { admissionReason: message });
const git = (...args) => execFileSync("git", args, { encoding: "utf8", timeout: 15_000 }).trim();
let reportDir;
let publicDir;
const report = {
  purpose: a14Assets
    ? "A14 Home/non-Home admission, three source-verified projections and four observed first entries, three cumulative Home openings, Notes feature first use and full quality diagnostics; not final acceptance"
    : a04Native
      ? "targeted A04 Windows native probes, not final acceptance"
      : "targeted native platform probes, not full verification",
  source,
  candidate: e.GITHUB_SHA,
  run: e.GITHUB_RUN_ID,
  attempt: e.GITHUB_RUN_ATTEMPT,
  label: e.HUHU_ADMISSION_RUNNER_LABEL,
  os: os.release(),
  thresholds: {
    startMemoryGiB: 10,
    startVolumeGiB: 40,
    stopMemoryGiB: 3,
    consecutiveLow: 2,
    stopVolumeGiB: 10,
    maximumUsedPercent: 85,
    maximumInodePercent: 90,
    sampleIntervalMs: 4000,
  },
  stages: [],
};
const allowed = new Set(
  a14Assets
    ? [
        ".github/workflows/ci.yml",
        ".github/scripts/workbench-admission.mjs",
        ".github/scripts/workbench-platform-probes.mjs",
        ".github/scripts/workbench-owned-command.py",
        ".github/scripts/workbench-a14-assets-summary.mjs",
      ]
    : a04Native
      ? [
          ".github/workflows/ci.yml",
          ".github/scripts/workbench-platform-probes.mjs",
          ".github/scripts/workbench-owned-command.ps1",
        ]
      : [
          ".github/workflows/ci.yml",
          ".github/scripts/workbench-admission.mjs",
          ".github/scripts/workbench-platform-probes.mjs",
          ".github/scripts/workbench-owned-command.ps1",
          ".github/scripts/workbench-owned-command.py",
        ],
);
const gitPaths = (...args) =>
  execFileSync("git", ["diff", "--name-only", "--no-renames", "-z", ...args], {
    encoding: "utf8",
    timeout: 15_000,
  })
    .split("\0")
    .filter(Boolean);

function verifyQaChain() {
  if (a04Native || a14Assets) {
    // No self-referential hash: the only candidate commit must have exactly the
    // pinned product source as its sole parent and change only the approved paths.
    // A later repair must use a separately pinned/authorized new candidate.
    if (!/^[a-f0-9]{40}$/.test(source) || git("show", "-s", "--format=%P", "HEAD") !== source)
      throw guardError("exact scoped candidate/source single-parent relation unverified");
    const changes = gitPaths(source, "HEAD");
    if (changes.length !== allowed.size || changes.some((name) => !allowed.has(name)))
      throw guardError("scoped candidate diff is not the approved workflow/guard paths");
    if (a14Assets) {
      if (
        git("show", "-s", "--format=%P", source) !== a14ProductParents.join(" ") ||
        git("show", "-s", "--format=%T", source) !== a14ProductTree
      )
        throw guardError("exact CSS product parent or tree differs from the reviewed leaf");
      const productPaths = gitPaths(a14ProductBase, source).sort();
      if (
        productPaths.length !== a14ProductPaths.length ||
        productPaths.some((name, index) => name !== a14ProductPaths[index])
      )
        throw guardError("exact cumulative product path set differs from reviewed CSS slice");
      report.productBase = a14ProductBase;
      for (const [ancestor, files] of Object.entries(a14PinnedOwners)) {
        git("merge-base", "--is-ancestor", ancestor, source);
        for (const file of files)
          if (git("rev-parse", ancestor + ":" + file) !== git("rev-parse", source + ":" + file))
            throw guardError("pinned product repair blob differs");
      }
      report.productParents = a14ProductParents;
      report.productTree = a14ProductTree;
      report.productPaths = productPaths;
    }
    report.qaChain = [e.GITHUB_SHA];
    report.qaOrigin = e.GITHUB_SHA;
    report.firstParent = source;
    report.workflowOnlyPaths = changes;
    return;
  }
  // First parent is a linear sequence of the original authorized QA commit and
  // repairs; even a product change later reverted is outside this scope.
  const firstParents = git("rev-list", "--first-parent", "HEAD").split("\n");
  const boundary = firstParents.indexOf(source);
  if (boundary < 1 || firstParents[boundary - 1] !== qaOrigin)
    throw guardError("exact authorized QA origin/source ancestry unverified");
  const chain = firstParents.slice(0, boundary);
  for (const [index, commit] of chain.entries()) {
    const parents = git("show", "-s", "--format=%P", commit);
    const parent = firstParents[index + 1];
    if (parents !== parent) throw guardError("QA history must be a single-parent chain");
    const changes = gitPaths(parent, commit);
    if (!changes.length || changes.some((name) => !allowed.has(name)))
      throw guardError("QA history contains a non-approved path");
  }
  const cumulative = gitPaths(source, "HEAD");
  if (cumulative.length !== allowed.size || cumulative.some((name) => !allowed.has(name)))
    throw guardError("QA cumulative diff is not the five approved paths");
  report.qaChain = [...chain].reverse();
}

function validate() {
  if (
    !a14Assets ||
    e.GITHUB_ACTIONS !== "true" ||
    e.GITHUB_EVENT_NAME !== "push" ||
    e.GITHUB_REF !== qaRef ||
    (a04Native && !win) ||
    (a14Assets && win) ||
    e.GITHUB_REPOSITORY?.toLowerCase() !== "namewta/huhu" ||
    e.RUNNER_ENVIRONMENT !== "github-hosted" ||
    process.arch !== "x64" ||
    e.RUNNER_ARCH !== "X64" ||
    !(win
      ? e.RUNNER_OS === "Windows" && e.HUHU_ADMISSION_RUNNER_LABEL === "windows-2022"
      : process.platform === "linux" && e.RUNNER_OS === "Linux" && e.HUHU_ADMISSION_RUNNER_LABEL === "ubuntu-22.04") ||
    !e.ImageOS ||
    !e.ImageVersion ||
    !/^[a-f0-9]{40}$/.test(e.GITHUB_SHA ?? "") ||
    fs.realpathSync.native(e.GITHUB_WORKSPACE) !== fs.realpathSync.native(process.cwd()) ||
    git("rev-parse", "HEAD") !== e.GITHUB_SHA ||
    !/^\d+$/.test(e.GITHUB_RUN_ID ?? "") ||
    !/^\d+$/.test(e.GITHUB_RUN_ATTEMPT ?? "") ||
    !path.isAbsolute(e.RUNNER_TEMP ?? "") ||
    git("status", "--porcelain", "--untracked-files=no")
  )
    throw guardError("unverified exact QA context, checkout or product source");
  verifyQaChain();
  report.runner = { imageOS: e.ImageOS, imageVersion: e.ImageVersion, node: process.version };
}
function fixtureRuntimeBudget(scratch) {
  const projectedBytes=Buffer.byteLength(path.join(scratch,"b000000","r"),"utf8")+45;
  return {projectedBytes,maximumBytes:103,qualified:projectedBytes<=103};
}
function prepareReportDirectory(mode) {
  const root = fs.realpathSync.native(e.RUNNER_TEMP);
  const prefix = a14Assets ? "h10" : a04Native ? "huhu-a04-native" : "huhu-platform-probes";
  const own = path.join(root, `${prefix}-${e.GITHUB_RUN_ID}-${e.GITHUB_RUN_ATTEMPT}`);
  const publicPath = path.join(own, "public");
  const scratch = path.join(own,"s");
  if (mode === "--preflight") {
    // Exclusive per-run/attempt creation: never inherit stale evidence or follow a link.
    fs.mkdirSync(own, { mode: 0o700 });
    fs.mkdirSync(publicPath, { mode: 0o700 });
  }
  for (const dir of [own, publicPath]) {
    if (!fs.lstatSync(dir).isDirectory() || fs.realpathSync.native(dir) !== dir)
      throw guardError("owned probe output is not a canonical directory");
  }
  report.fixtureRuntimeBudget = fixtureRuntimeBudget(scratch);
  if(!report.fixtureRuntimeBudget.qualified)throw guardError("owned fixture Unix runtime length exceeds 103-byte admission");
  if (mode === "--run") {
    if (fs.readdirSync(own).some((entry) => entry !== "public"))
      throw guardError("unexpected previous raw probe files in this run");
    const prior = path.join(publicPath, "summary.json");
    if (!fs.lstatSync(prior).isFile()) throw guardError("initial admission record missing");
    const verified = JSON.parse(fs.readFileSync(prior, "utf8"));
    if (
      verified.source !== source ||
      verified.candidate !== e.GITHUB_SHA ||
      verified.run !== e.GITHUB_RUN_ID ||
      verified.attempt !== e.GITHUB_RUN_ATTEMPT ||
      verified.fixtureRuntimeBudget?.qualified !== true ||
      verified.fixtureRuntimeBudget.maximumBytes !== 103 ||
      verified.fixtureRuntimeBudget.projectedBytes !== report.fixtureRuntimeBudget.projectedBytes ||
      verified.status !== "initial admission passed; not verification"
    )
      throw guardError("initial admission record belongs to another run");
    fs.mkdirSync(scratch,{mode:0o700});
    const st=fs.lstatSync(scratch);
    if(!st.isDirectory() || st.uid!==process.geteuid() || (st.mode&0o777)!==0o700 ||
        fs.realpathSync.native(scratch)!==scratch || fs.readdirSync(scratch).length!==0)
      throw guardError("fixture scratch lacks verified exclusive ownership");
  }
  reportDir = own;
  publicDir = publicPath;
  // Resolve the concrete private output and artifact directories on every admission/sample.
  e.HUHU_QA_REPORT_DIR = own;
  e.HUHU_QA_PUBLIC_DIR = publicPath;
  e.HUHU_QA_SCRATCH_DIR = scratch;
  e.TMPDIR = e.TMP = e.TEMP = scratch;
}
const qaFile = (name) => path.join(fs.realpathSync.native(e.GITHUB_WORKSPACE), ".github", "scripts", name);
function assertProductCheckout() {
  const qa = fs.realpathSync.native(e.GITHUB_WORKSPACE);
  const product = path.join(reportDir, "product");
  const rows = git("worktree", "list", "--porcelain").split("\n\n");
  const is = (rows, p, sha) =>
    rows.filter((s) => s.split("\n")[0] === "worktree " + p && s.split("\n")[1] === "HEAD " + sha);
  if (
    rows.length !== 2 ||
    is(rows, qa, e.GITHUB_SHA).length !== 1 ||
    is(rows, product, source).length !== 1 ||
    !is(rows, product, source)[0].split("\n").includes("detached") ||
    fs.realpathSync.native(process.cwd()) !== product ||
    fs.realpathSync.native(product) !== product ||
    git("rev-parse", "--show-toplevel") !== product ||
    git("rev-parse", "HEAD") !== source ||
    git("show", "-s", "--format=%T", "HEAD") !== a14ProductTree ||
    git("-C", qa, "rev-parse", "HEAD") !== e.GITHUB_SHA ||
    git("-C", qa, "status", "--porcelain", "--untracked-files=no") ||
    git("status", "--porcelain", "--untracked-files=no")
  )
    throw guardError("exact isolated product or immutable QA worktree no longer verified");
}
function enterProductCheckout() {
  const qa = fs.realpathSync.native(e.GITHUB_WORKSPACE),
    target = path.join(reportDir, "product");
  const before = git("worktree", "list", "--porcelain").split("\n\n");
  if (before.length !== 1 || !before[0].split("\n").includes("worktree " + qa) || fs.existsSync(target))
    throw guardError("fresh single hosted checkout required before isolated product");
  admission("product-worktree");
  execFileSync("git", ["worktree", "add", "--detach", target, source], {
    stdio: ["ignore", "ignore", "ignore"],
    timeout: 90000,
  });
  process.chdir(target);
  markGuardPhase("verify-detached-product");
  assertProductCheckout();
  report.checkout = { source, tree: a14ProductTree, qa: e.GITHUB_SHA, detached: true, worktrees: 2 };
}
function persist() {
  fs.writeFileSync(path.join(publicDir, "summary.json"), JSON.stringify(report, null, 2) + "\n");
}
let guardPhase = "verify-qa-context";
function markGuardPhase(value) {
  guardPhase = value;
}
function guardFault(error) {
  // Never publish raw messages, stack, cwd, arbitrary URL, helper arguments or fixture data.
  // Accept only native stack frame URLs for these two checked-in, immutable QA files.
  const allowed = new Map(
    ["workbench-admission.mjs", "workbench-platform-probes.mjs"].map((name) => [
      new URL(name, import.meta.url).href,
      ".github/scripts/" + name,
    ]),
  );
  let location = null;
  if (error instanceof Error && typeof error.stack === "string") {
    for (const line of error.stack.split("\n").slice(1, 40)) {
      const match = /^\s{2,}at (?:[^\n]*? \()?((?:file:)[^()\n]*?):([1-9]\d*):([1-9]\d*)\)?$/.exec(line);
      const file = match && allowed.get(match[1]);
      if (!file) continue;
      const row = Number(match[2]),
        column = Number(match[3]);
      if (Number.isSafeInteger(row) && Number.isSafeInteger(column)) location = { file, line: row, column };
      if (location) break;
    }
  }
  const kind =
    error instanceof ReferenceError
      ? "ReferenceError"
      : error instanceof TypeError
        ? "TypeError"
        : error instanceof RangeError
          ? "RangeError"
          : error instanceof SyntaxError
            ? "SyntaxError"
            : error instanceof Error
              ? "Error"
              : "unknown";
  const rawRole=error?.admissionRole;
  const publicRoles=new Set(["AGENT_TOOLSDIRECTORY", "HOME", "PNPM_HOME", "XDG_CONFIG_HOME", "a14-stage-test-results", "apt-cache", "apt-state", "cache-default:electron", "cache-default:electron-builder", "cache-default:ms-playwright", "cache-default:pnpm", "corepack-default", "home", "npm-default", "os-temp", "pnpm-actual-store", "pnpm-default-store", "pnpm-home-store", "pnpm-volume-local-store", "pnpm-volume-root-store", "probe-public-artifact", "probe-report-root", "qa-checkout", "runner-temp", "runner-tools", "system-install", "system-temp", "workspace", "workspace:apps/cli/dist", "workspace:apps/desktop/dist", "workspace:apps/desktop/out", "workspace:apps/desktop/release", "workspace:apps/server/dist", "workspace:apps/server/out", "workspace:apps/web/dist", "workspace:apps/web/out", "workspace:node_modules", "workspace:test-results"]);
  const role=publicRoles.has(rawRole)?rawRole:null;
  return { phase: guardPhase, kind, location, ...(role&&{resourceRole:role}) };
}
function publicResourceAdmission(sample) {
  // Enforcement always uses the untouched private sample, including every resolved parent.
  const observed = sample.volumes.observed.map((v) => ({
    ...v,
    paths: v.paths.map((p) => {
      const { resolvedParent: _privatePath, ...publicRow } = p;
      return publicRow;
    }),
  }));
  return { ...sample, volumes: { ...sample.volumes, observed } };
}
function admission(label) {
  const sample = platformResources(markGuardPhase);
  markGuardPhase("admission-record");
  fs.writeFileSync(
    path.join(publicDir, label + "-admission.json"),
    JSON.stringify(publicResourceAdmission(sample), null, 2) + "\n",
  );
  console.log(
    label,
    "admission",
    JSON.stringify({
      qualified: sample.qualified,
      memory: sample.memory.availableGiB,
      volumes: sample.volumes.observed.map((v) => ({ id: v.volumeId, qualified: v.qualified })),
      unverifiedVolumes: sample.volumes.unverified,
    }),
  );
  if (!sample.qualified) throw guardError("real initial resource floor not established");
  return sample;
}
const mailNativeFile = "tests/e2e/workflows/mail.spec.ts";
const mailNativeTitles = [
  "邮件分栏等待写权限，离开模块等两笔保存且迟到设置读取不覆盖宽度",
  "邮件草稿保存失败时保留工作区，重试后可切换并继续编辑原草稿",
];
function a04Witnesses() {
  const lines = fs.readFileSync(mailNativeFile, "utf8").split(/\r?\n/);
  return mailNativeTitles.map((name) => {
    const prefix = "test(" + JSON.stringify(name) + ",";
    const matches = lines.flatMap((line, index) => (line.trimStart().startsWith(prefix) ? [index + 1] : []));
    if (matches.length !== 1) throw guardError("A04 exact title-to-source-location mapping is not unique");
    return { file: "workflows/mail.spec.ts", name, line: matches[0] };
  });
}
function a04MailFiles() {
  const files = execFileSync("git", ["ls-files", "-z", "plugins/mail"], {
    encoding: "utf8",
    timeout: 15_000,
  })
    .split("\0")
    .filter((name) => /\.(?:test|spec)\.[cm]?[jt]sx?$/.test(name))
    .sort();
  if (
    files.length !== 24 ||
    !["ai-selection-engine", "ai-settings-engine", "tool-exposure"].every((name) =>
      files.includes("plugins/mail/test/" + name + ".test.ts"),
    )
  )
    throw guardError("A04 pinned Mail test source inventory differs from the 24 original files");
  return files;
}
function makeStages() {
  const stages = [];
  function unit(name, file) {
    stages.push({
      name,
      after: ["install"],
      seconds: 20 * 60,
      args: [
        "exec",
        "vitest",
        "run",
        file,
        "--maxWorkers=1",
        "--minWorkers=1",
        "--reporter=default",
        "--reporter=json",
        "--outputFile.json=" + path.join(reportDir, name + ".json").replaceAll("\\", "/"),
      ],
      report: "vitest",
    });
  }
  stages.push({ name: "install", seconds: 40 * 60, args: ["install", "--frozen-lockfile"] });
  if (a14Assets) {
    // Ordinary code failures are independent findings. Their evidence is kept;
    // a failed install or any resource/supervisor stop still prevents later stages.
    stages.push(
      {
        name: "quality-format-full",
        after: ["install"],
        seconds: 5 * 60,
        args: ["format:check"],
      },
      { name: "quality-lint", after: ["install"], seconds: 25 * 60, args: ["lint"] },
      { name: "quality-typecheck", after: ["install"], seconds: 40 * 60, args: ["typecheck"] },
      {
        name: "quality-lint-set",
        after: ["install"],
        onFailure: "quality-lint",
        seconds: 35 * 60,
        args: ["exec", "node", qaFile("workbench-a14-assets-summary.mjs"), "--lint-set"],
      },
      {
        name: "quality-typecheck-set",
        after: ["install"],
        onFailure: "quality-typecheck",
        seconds: 50 * 60,
        args: ["--reporter=append-only", "-r", "--no-bail", "--workspace-concurrency=1", "run", "typecheck"],
      },
      {
        name: "a14-targeted-vitest",
        after: ["install"],
        seconds: 60 * 60,
        args: [
          "exec",
          "vitest",
          "run",
          ...a14UnitFiles,
          "--maxWorkers=1",
          "--minWorkers=1",
          "--reporter=default",
          "--reporter=json",
          "--outputFile.json=" + path.join(reportDir, "a14-targeted-vitest.json").replaceAll("\\", "/"),
        ],
        report: "vitest",
        expected: { files: a14UnitFiles, notSelectedByDesign: 0 },
      },
      {
        name: "ui-author-fixtures",
        after: ["install"],
        seconds: 12 * 60,
        args: ["exec", "node", "--test", "--test-reporter=tap", "scripts/ui-author-fixtures.test.mjs"],
        report: "node-tap",
        expected: {
          file: "scripts/ui-author-fixtures.test.mjs",
          names: [
            "作者指南的笔记表单可提交，写错控件或样式时报告原位置和替代入口",
            "UI08 切换前：生产规则对正反夹具的逐文件、逐行诊断",
            "UI08 作者检查从两个宿主的 UI 导入闭包诊断原有 22 个边界",
            "UI03 内容控件接受具名角色，阻止插件覆盖内部外观",
            "UI08 从共享组件别名、业务选择器和输入焦点追踪到真实外观声明",
            "UI09 共享行内外的悬停、选中和焦点归核心，树深、列宽、相邻操作和画布仍归业务",
          ],
        },
      },
      { name: "build", after: ["install"], seconds: 45 * 60, args: ["build"] },
      { name: "web-build", after: ["install"], seconds: 30 * 60, args: ["--filter", "@huhu/web", "run", "build"] },
      {
        name: "renderer-structure",
        after: ["build", "web-build"],
        seconds: 5 * 60,
        args: ["exec", "node", qaFile("workbench-a14-assets-summary.mjs")],
      },
      {
        name: "source-asset-inventory",
        after: ["renderer-structure"],
        seconds: 4 * 60,
        args: ["exec", "node", qaFile("workbench-a14-assets-summary.mjs"), "--source-inventory"],
      },
      {
        name: "feature-widgets-css",
        after: ["renderer-structure"],
        seconds: 5 * 60,
        args: ["e2e", "tests/e2e/workflows/feature-widgets-css.spec.ts", "--workers=1", "--reporter=list,json"],
        report: "playwright",
        expected: {
          "file": "workflows/feature-widgets-css.spec.ts",
          "count": 2,
          "originalCount": 2,
          "notSelectedByDesign": 0,
          "witnesses": [
            {
              "file": "workflows/feature-widgets-css.spec.ts",
              "line": 9,
              "name": "A14 私有数据表、步骤、滑动行、目录和图片CSS不进入三个真实根入口"
            },
            {
              "file": "workflows/feature-widgets-css.spec.ts",
              "line": 23,
              "name": "A14 日期表单、时钟、MonthCalendar和触摸几何不进入三个真实根入口"
            }
          ]
        },
        env: {
          HUHU_U0_DESKTOP_APP: path.resolve("apps/desktop"),
          PLAYWRIGHT_JSON_OUTPUT_FILE: path.join(reportDir, "feature-widgets-css.json"),
        },
      },
      {
        name: "system-page-first-use",
        after: ["renderer-structure"],
        seconds: 6 * 60,
        args: [
          "exec",
          "dbus-run-session",
          "--",
          "xvfb-run",
          "-a",
          "pnpm",
          "e2e",
          "tests/e2e/workflows/system-page-style-first-use.spec.ts",
          "--workers=1",
          "--reporter=list,json",
        ],
        report: "playwright",
        expected: {
          "file": "workflows/system-page-style-first-use.spec.ts",
          "count": 1,
          "originalCount": 1,
          "notSelectedByDesign": 0,
          "witnesses": [
            {
              "file": "workflows/system-page-style-first-use.spec.ts",
              "line": 5,
              "name": "A14 系统页面在实际首用时具备自己的布局，往返后仍可操作"
            }
          ]
        },
        env: { PLAYWRIGHT_JSON_OUTPUT_FILE: path.join(reportDir, "system-page-first-use.json") },
      },
      {
        name: "chromium-headless",
        after: ["install"],
        seconds: 10 * 60,
        args: ["exec", "playwright", "install", "--only-shell", "chromium"],
      },
      {
        name: "home-route-first-use",
        after: ["renderer-structure", "chromium-headless"],
        seconds: 9 * 60,
        args: [
          "exec",
          "dbus-run-session",
          "--",
          "xvfb-run",
          "-a",
          "pnpm",
          "e2e",
          "tests/e2e/workflows/home-route-style-first-use.spec.ts",
          "--workers=1",
          "--reporter=list,json",
        ],
        report: "playwright",
        expected: {
          "file": "workflows/home-route-style-first-use.spec.ts",
          "count": 1,
          "originalCount": 1,
          "notSelectedByDesign": 0,
          "witnesses": [
            {
              "file": "workflows/home-route-style-first-use.spec.ts",
              "line": 48,
              "name": "A14 的无库、登录、恢复 Home 与直达 Notes 分开实取样式与字体"
            }
          ]
        },
        env: { PLAYWRIGHT_JSON_OUTPUT_FILE: path.join(reportDir, "home-route-first-use.json") },
      },
      {
        name: "notes-math-first-use",
        after: ["renderer-structure", "chromium-headless"],
        seconds: 12 * 60,
        args: [
          "exec",
          "dbus-run-session",
          "--",
          "xvfb-run",
          "-a",
          "pnpm",
          "e2e",
          "tests/e2e/workflows/notes-math-style-first-use.spec.ts",
          "--workers=1",
          "--reporter=list,json",
        ],
        report: "playwright",
        expected: {
          "file": "workflows/notes-math-style-first-use.spec.ts",
          "count": 3,
          "originalCount": 3,
          "notSelectedByDesign": 0,
          "witnesses": [
            {
              "file": "workflows/notes-math-style-first-use.spec.ts",
              "line": 79,
              "name": "A14 普通笔记立即可编辑；含公式文档的第一笔行内和块公式已带真实 KaTeX 样式"
            },
            {
              "file": "workflows/notes-math-style-first-use.spec.ts",
              "line": 192,
              "name": "A14 三个构建投影将数学样式静态绑定至实际公式入口而非普通编辑代码"
            },
            {
              "file": "workflows/notes-math-style-first-use.spec.ts",
              "line": 268,
              "name": "A14 真 Web 属性模块阻塞时不打断正文；取消后迟到模块不抢焦点，重开才显示可编辑首字段"
            }
          ]
        },
        env: {
          HUHU_U0_DESKTOP_APP: path.resolve("apps/desktop"),
          PLAYWRIGHT_JSON_OUTPUT_FILE: path.join(reportDir, "notes-math-first-use.json"),
        },
      },
      {
        name: "notes-knowledge-first-use",
        after: ["renderer-structure", "chromium-headless"],
        seconds: 12 * 60,
        args: [
          "exec",
          "dbus-run-session",
          "--",
          "xvfb-run",
          "-a",
          "pnpm",
          "e2e",
          "tests/e2e/workflows/notes-knowledge-view-first-use.spec.ts",
          "--workers=1",
          "--reporter=list,json",
        ],
        report: "playwright",
        expected: {
          "file": "workflows/notes-knowledge-view-first-use.spec.ts",
          "count": 2,
          "originalCount": 2,
          "notSelectedByDesign": 0,
          "witnesses": [
            {
              "file": "workflows/notes-knowledge-view-first-use.spec.ts",
              "line": 281,
              "name": "A14 three builds retain actual ordinary Notes + restore, and route memory/wiki/inspector to their real view owners"
            },
            {
              "file": "workflows/notes-knowledge-view-first-use.spec.ts",
              "line": 307,
              "name": "A14 actual plain Notes remains editable while a cold view waits, honors the newer file, and first panels are styled on both hosts"
            }
          ]
        },
        env: {
          HUHU_U0_DESKTOP_APP: path.resolve("apps/desktop"),
          PLAYWRIGHT_JSON_OUTPUT_FILE: path.join(reportDir, "notes-knowledge-first-use.json"),
        },
      },
      {
        "name": "notes-source-mode-first-use",
        "after": [
          "renderer-structure",
          "chromium-headless"
        ],
        "seconds": 720,
        "args": [
          "exec",
          "dbus-run-session",
          "--",
          "xvfb-run",
          "-a",
          "pnpm",
          "e2e",
          "tests/e2e/workflows/notes-source-mode-first-use.spec.ts",
          "--workers=1",
          "--reporter=list,json"
        ],
        "report": "playwright",
        "expected": {
          "file": "workflows/notes-source-mode-first-use.spec.ts",
          "count": 1,
          "originalCount": 1,
          "notSelectedByDesign": 0,
          "witnesses": [
            {
              "file": "workflows/notes-source-mode-first-use.spec.ts",
              "line": 9,
              "name": "direct Notes stays genuinely editable while a cold source-mode request waits or is cancelled"
            }
          ]
        },
        "env": {HUHU_U0_DESKTOP_APP: path.resolve("apps/desktop"),PLAYWRIGHT_JSON_OUTPUT_FILE: path.join(reportDir, "notes-source-mode-first-use.json")}
      },
      {
        "name": "notes-locale-first-use",
        "after": [
          "renderer-structure",
          "chromium-headless"
        ],
        "seconds": 720,
        "args": [
          "exec",
          "dbus-run-session",
          "--",
          "xvfb-run",
          "-a",
          "pnpm",
          "e2e",
          "tests/e2e/workflows/notes-first-catalog.spec.ts",
          "--workers=1",
          "--reporter=list,json"
        ],
        "report": "playwright",
        "expected": {
          "file": "workflows/notes-first-catalog.spec.ts",
          "count": 1,
          "originalCount": 1,
          "notSelectedByDesign": 0,
          "witnesses": [
            {
              "file": "workflows/notes-first-catalog.spec.ts",
              "line": 42,
              "name": "both persisted languages show the first real rich body and file tree in that language, without downloading the other catalog"
            }
          ]
        },
        "env": {HUHU_U0_DESKTOP_APP: path.resolve("apps/desktop"),PLAYWRIGHT_JSON_OUTPUT_FILE: path.join(reportDir, "notes-locale-first-use.json")}
      },
      {
        name: "observed-and-structural-budgets",
        after: ["renderer-structure"],
        seconds: 3 * 60,
        args: ["exec", "node", qaFile("workbench-a14-assets-summary.mjs"), "--budgets"],
      },
    );
    return stages;
  }
  if (win) {
    stages.push({ name: "build", after: ["install"], seconds: 45 * 60, args: ["build"] });
    stages.push({
      name: "chromium",
      after: ["install"],
      seconds: 25 * 60,
      args: ["exec", "playwright", "install", "chromium"],
    });
    if (a04Native) {
      const witnesses = a04Witnesses();
      const files = a04MailFiles();
      function native(name, selectors, seconds, expected) {
        stages.push({
          name,
          after: ["build", "chromium"],
          seconds,
          args: ["e2e", ...selectors, "--workers=1", "--reporter=list,json"],
          report: "playwright",
          expected,
          env: { PLAYWRIGHT_JSON_OUTPUT_FILE: path.join(reportDir, name + ".json") },
        });
      }
      // Native positional locations are safer than passing Chinese titles or
      // regex metacharacters through the fixed Windows cmd-token guard. The
      // original JSON must independently confirm both exact titles and lines.
      native(
        "a04-native-witnesses",
        witnesses.map(({ line }) => mailNativeFile + ":" + line),
        10 * 60,
        {
          file: "workflows/mail.spec.ts",
          count: 2,
          witnesses,
          originalCount: 24,
          notSelectedByDesign: 22,
        },
      );
      native("a04-native-mail-full", [mailNativeFile], 75 * 60, {
        file: "workflows/mail.spec.ts",
        count: 24,
        witnesses,
        originalCount: 24,
        notSelectedByDesign: 0,
      });
      stages.push({
        name: "a04-mail-project-full",
        after: ["install"],
        seconds: 45 * 60,
        args: [
          "exec",
          "vitest",
          "run",
          "--project",
          "@huhu/plugin-mail",
          "--maxWorkers=1",
          "--minWorkers=1",
          "--reporter=default",
          "--reporter=json",
          "--outputFile.json=" + path.join(reportDir, "a04-mail-project-full.json").replaceAll("\\", "/"),
        ],
        report: "vitest",
        expected: { files, notSelectedByDesign: 0 },
      });
      native("a04-native-session-flush-full", ["tests/e2e/knowledge/session-flush.spec.ts"], 65 * 60, {
        file: "knowledge/session-flush.spec.ts",
        count: 35,
        originalCount: 35,
        notSelectedByDesign: 0,
      });
      return stages;
    }
    stages.push({
      name: "mail-native-a04",
      after: ["build", "chromium"],
      seconds: 75 * 60,
      args: ["e2e", "tests/e2e/workflows/mail.spec.ts", "--workers=1", "--reporter=list,json"],
      report: "playwright",
      env: { PLAYWRIGHT_JSON_OUTPUT_FILE: path.join(reportDir, "mail-native-a04.json") },
    });
    unit("windows-package", "packages/vault/test/package.test.ts");
    unit("windows-operations", "packages/vault/test/operations.test.ts");
    unit("windows-s1-pipe", "plugins/homecli/test/remote-task-dispatch.test.ts");
  } else {
    unit("linux-s1-af-unix", "plugins/homecli/test/remote-task-dispatch.test.ts");
    unit("linux-server-ipv6", "packages/kernel/test/server.test.ts");
    unit("linux-public-host-ipv6", "packages/kernel/test/public-host-config.test.ts");
    unit("linux-knowledge-jobs", "plugins/notes/test/knowledge-jobs.engine.test.ts");
  }
  return stages;
}
// Keep only source-owned JSON from the exact two product asset tests. Never
// publish raw Playwright reports, fixture files, stderr, paths or attachments.
function summarizeA14Assets(value, stage, result) {
  const roots = {
    desktop: "apps/desktop/out/renderer",
    "dual-web": "apps/web/dist",
    "standalone-web": "apps/web/out/standalone",
  };
  const oldPrivate = [
    ".hu-data-table-root",
    ".hu-step-flow",
    ".hu-swipe-categories",
    ".hu-swipe-row-scroller",
    ".hu-master-detail",
    ".hu-collapsible-header",
  ];
  const oldShared = [
    ".hu-table",
    ".hu-sortable-list",
    ".hu-settings-row",
    ".hu-collapsible-row[data-collapse-finished]",
  ];
  const datePrivate = [
    ".hu-date-control",
    ".hu-date-box",
    ".hu-date-time-layout",
    ".hu-time-arc",
    ".hu-schedule-summary",
    ".hu-month-calendar th",
    ".hu-calendar-scroll",
    ".hu-dashboard",
    ".shell-storage-symbol",
    ".shell-source-link-list",
    ".shell-capability-tester",
    ".shell-plugin-mini-icon",
    ".hu-storage-local-tabs .hu-segmented-alt",
    ".shell-desktop-action-grid",
    ".shell-plugin-large-icon",
    ".shell-metric-grid",
    ".shell-timer-display",
    ".shell-habit-row",
    ".shell-activity-marker",
    ".notes-home-widget-list",
    ".notes-create-form",
    ".tasks-home-widget-row",
    ".tasks-detail-subsection",
  ];
  const dateShared = [
    ".hu-date-box:has(:focus-visible)",
    ".hu-date-popup[role=dialog]",
    ".hu-view-content",
    ".hu-select",
  ];
  const records = [];
  const selected = new Set();
  function readAttachment(attachment) {
    if (attachment.contentType !== "application/json") throw guardError("unexpected scoped evidence media type");
    let bytes;
    if (typeof attachment.body === "string") {
      if (attachment.body.length > 90000 || !/^[A-Za-z0-9+/]*={0,2}$/.test(attachment.body))
        throw guardError("invalid scoped evidence body");
      bytes = Buffer.from(attachment.body, "base64");
    } else if (typeof attachment.path === "string") {
      const base = fs.realpathSync.native(path.resolve("test-results",stage.name));
      const file = path.resolve(attachment.path);
      const real = fs.realpathSync.native(file);
      const relative = path.relative(base, real);
      if (
        real !== file ||
        !relative ||
        relative === ".." ||
        relative.startsWith(".." + path.sep) ||
        path.isAbsolute(relative)
      )
        throw guardError("scoped evidence file is outside owned Playwright outputs");
      if (!fs.statSync(real).isFile() || fs.statSync(real).size > 65536)
        throw guardError("invalid scoped evidence file");
      bytes = fs.readFileSync(real);
    } else throw guardError("scoped evidence attachment has no body or owned file");
    if (!bytes.length || bytes.length > 65536) throw guardError("invalid scoped evidence size");
    return JSON.parse(bytes.toString("utf8"));
  }
  function verifiedFile(manifest, filename, extension) {
    if (
      typeof filename !== "string" ||
      !filename.startsWith("assets/") ||
      !filename.endsWith(extension) ||
      filename.split("/").some((part) => !/^[A-Za-z0-9_.-]+$/.test(part) || part === "." || part === "..") ||
      !Object.hasOwn(manifest.files, filename) ||
      typeof manifest.files[filename].required !== "boolean"
    )
      throw guardError("scoped evidence refers to an invalid emitted asset");
    return manifest.files[filename].required;
  }
  // Reconstruct the shipping graph, independently of the test attachment. Only
  // trusted manifest asset names and source-owned marker keys may leave CI.

  function verifiedSkinOwners(manifest, host) {
    const directory = host === "standalone-web" ? "apps/web/out" : "apps/desktop/out";
    const { graph } = JSON.parse(fs.readFileSync(path.join(directory, "renderer-graph/renderer-graph.json"), "utf8"));
    const owner = (sourceFile) => {
      const hits = Object.keys(graph).filter((name) => graph[name].modules.includes(sourceFile));
      if (hits.length !== 1) throw guardError("scoped skin source lacks unique emitted owner");
      return hits[0];
    };
    const entry = owner(host === "desktop" ? "apps/desktop/src/renderer/main.tsx" : "apps/web/src/main.tsx");
    const access = owner("packages/workbench-app/src/access-skin.tsx"),
      workspace = owner("packages/workbench-app/src/workspace-skin.ts");
    const boot = new Set(),
      pending = [entry];
    while (pending.length) {
      const name = pending.pop();
      if (boot.has(name)) continue;
      boot.add(name);
      pending.push(...(graph[name]?.imports ?? []));
    }
    if (
      !verifiedFile(manifest, access, ".js") ||
      verifiedFile(manifest, workspace, ".js") ||
      !boot.has(access) ||
      boot.has(workspace) ||
      ![...boot].some((name) => graph[name]?.dynamicImports.includes(workspace))
    )
      throw guardError("scoped skin access/workspace graph boundary differs");
    const expected = new Map([
      [".hu-table", [workspace, "workbench-workspace-tabs"]],
      [".hu-sortable-list", [workspace, "workbench-workspace-details"]],
      [".hu-settings-row", [workspace, "workbench-workspace-settings"]],
      [".hu-collapsible-row[data-collapse-finished]", [workspace, "workbench-workspace-tabs"]],
      [".hu-date-box:has(:focus-visible)", [access, "workbench-control-surfaces"]],
      [".hu-date-popup[role=dialog]", [access, "workbench-overlays"]],
      [".hu-view-content", [workspace, "workbench-workspace-settings"]],
      [".hu-select", [workspace, "workbench-workspace-settings"]],
    ]);
    return (marker, entries) => {
      const pair = expected.get(marker);
      if (!pair || entries.length !== 1) return false;
      const [target, group] = pair,
        [file, flag] = entries[0],
        other = target === access ? workspace : access;
      return (
        flag === (target === access) &&
        graph[target].modules.includes("packages/ui/src/styles/style-parts/" + group + ".css") &&
        graph[target].assets.includes(file) &&
        !graph[other].assets.includes(file)
      );
    };
  }

  function verifySystemProof(manifest, host, rows) {
    const routes = {
      ".shell-storage-symbol": "packages/workbench/src/settings/StoragePage.tsx",
      ".shell-source-link-list": "packages/workbench/src/settings/AboutPage.tsx",
      ".shell-capability-tester": "packages/workbench/src/gateway/GatewayModule.tsx",
      ".shell-plugin-mini-icon": "packages/workbench/src/plugins/PluginCenterModule.tsx",
      ".shell-metric-grid": "packages/workbench/src/settings/VaultPage.tsx",
    };
    if (!Array.isArray(rows) || rows.length !== Object.keys(routes).length)
      throw guardError("system proof cardinality");
    const root = host === "standalone-web" ? "apps/web/out" : "apps/desktop/out";
    const graph = JSON.parse(fs.readFileSync(path.join(root, "renderer-graph/renderer-graph.json"), "utf8")).graph;
    const owner = (sourceFile) => {
      const matches = Object.keys(graph).filter((name) => graph[name].modules.includes(sourceFile));
      if (matches.length !== 1) throw guardError("system source lacks unique emitted JS owner");
      return matches[0];
    };
    const closure = (entry, withAssets) => {
      const seen = new Set();
      const pending = [entry];
      while (pending.length) {
        const name = pending.pop();
        if (seen.has(name)) continue;
        seen.add(name);
        if (graph[name]) {
          pending.push(...graph[name].imports);
          if (withAssets) pending.push(...graph[name].assets);
        }
      }
      return seen;
    };
    const boot = closure(owner("packages/workbench-app/src/workbench.tsx"), false);
    const dynamic = [...new Set([...boot].flatMap((name) => graph[name]?.dynamicImports ?? []))];
    const results = [];
    const seen = new Set();
    for (const row of rows) {
      if (
        !row ||
        typeof row !== "object" ||
        Array.isArray(row) ||
        Object.keys(row).sort().join(",") !== "css,entries,marker,module" ||
        !Object.hasOwn(routes, row.marker) ||
        seen.has(row.marker) ||
        !Array.isArray(row.entries)
      )
        throw guardError("unexpected system page proof");
      seen.add(row.marker);
      const module = owner(routes[row.marker]);
      const entries = dynamic.filter((entry) => closure(entry, false).has(module)).sort();
      if (
        !entries.length ||
        boot.has(module) ||
        row.module !== module ||
        verifiedFile(manifest, module, ".js") ||
        verifiedFile(manifest, row.css, ".css") ||
        JSON.stringify([...row.entries].sort()) !== JSON.stringify(entries) ||
        !entries.every((entry) => !verifiedFile(manifest, entry, ".js") && closure(entry, true).has(row.css))
      )
        throw guardError("system page graph proof differs from emitted files");
      results.push({ marker: row.marker, module, entries, css: row.css });
    }
    for (const row of results)
      for (const other of results)
        if (other !== row && other.entries.some((entry) => closure(entry, true).has(row.css)))
          throw guardError("unrelated page prepays private CSS");
    return results;
  }
  function sanitize(attachment, host, graph, date) {
    const manifest = JSON.parse(fs.readFileSync(path.join(roots[host], "renderer-assets.json"), "utf8"));
    const original = readAttachment(attachment);
    if (!graph) {
      const privateNames = date ? datePrivate : oldPrivate;
      const sharedNames = date ? dateShared : oldShared;
      const names = [...privateNames, ...sharedNames];
      if (
        !original ||
        typeof original !== "object" ||
        Array.isArray(original) ||
        Object.keys(original).length !== names.length ||
        names.some((name) => !Object.hasOwn(original, name))
      )
        throw guardError("scoped CSS evidence marker set differs");
      const verifyCommon = verifiedSkinOwners(manifest, host);
      const markers = {};
      for (const marker of names) {
        const entries = Object.entries(original[marker]);
        if (!entries.length) throw guardError("scoped CSS evidence marker has no owner");
        const flags = {};
        for (const [file, required] of entries) {
          if (verifiedFile(manifest, file, ".css") !== required)
            throw guardError("scoped CSS evidence required flag differs from emitted manifest");
          flags[file] = required;
        }
        if (
          privateNames.includes(marker)
            ? entries.length !== 1 || entries[0][1] !== false
            : !verifyCommon(marker, entries)
        )
          throw guardError("scoped CSS evidence ownership differs");
        markers[marker] = flags;
      }
      return markers;
    }
    const keys = [
      "explorer",
      "calendar",
      "fields",
      "clock",
      "formEntry",
      "dailyEntries",
      "formCss",
      "monthCss",
      "geometryCss",
      "ordinaryNotesAlsoUsesDateForms",
      "systemPages",
    ];
    if (
      !date ||
      !original ||
      typeof original !== "object" ||
      Array.isArray(original) ||
      Object.keys(original).length !== keys.length ||
      keys.some((key) => !Object.hasOwn(original, key)) ||
      typeof original.ordinaryNotesAlsoUsesDateForms !== "boolean"
    )
      throw guardError("scoped emitted graph evidence fields differ");
    // Ordinary Notes is the comparison origin, not itself a newly private owner.
    // Its existence/type must be proven; only the product's private chunks
    // carry the required:false contract.
    verifiedFile(manifest, original.explorer, ".js");
    for (const name of ["calendar", "fields", "clock", "formEntry"])
      if (verifiedFile(manifest, original[name], ".js")) throw guardError("scoped graph evidence shows eager module");
    for (const [name, extension] of [
      ["dailyEntries", ".js"],
      ["formCss", ".css"],
    ]) {
      if (
        !Array.isArray(original[name]) ||
        !original[name].length ||
        new Set(original[name]).size !== original[name].length
      )
        throw guardError("scoped graph evidence array differs");
      for (const file of original[name])
        if (verifiedFile(manifest, file, extension)) throw guardError("scoped graph evidence shows eager asset");
    }
    for (const name of ["monthCss", "geometryCss"])
      if (verifiedFile(manifest, original[name], ".css")) throw guardError("scoped graph evidence shows eager CSS");
    return {
      ...Object.fromEntries(keys.filter((k) => k !== "systemPages").map((name) => [name, original[name]])),
      systemPages: verifySystemProof(manifest, host, original.systemPages),
    };
  }
  function collect(suite) {
    for (const spec of suite.specs ?? []) {
      const kind = stage.expected.witnesses.findIndex(
        (w) => spec.file.replaceAll("\\", "/") === w.file && spec.title === w.name && spec.line === w.line,
      );
      if (kind < 0) continue;
      for (const test of spec.tests ?? []) {
        for (const attempt of test.results ?? []) {
          for (const attachment of attempt.attachments ?? []) {
            if (typeof attachment.name !== "string") continue;
            const m = /^(widget-css|calendar-graph)-(desktop|dual-web|standalone-web)$/.exec(attachment.name);
            if (!m) continue;
            const [, type, host] = m;
            const graph = type === "calendar-graph";
            const key = kind + ":" + attachment.name;
            if (selected.has(key)) throw guardError("duplicate scoped asset evidence");
            selected.add(key);
            records.push({ test: spec.title, host, type, evidence: sanitize(attachment, host, graph, kind === 1) });
          }
        }
      }
    }
    for (const child of suite.suites ?? []) collect(child);
  }
  for (const suite of value.suites ?? []) collect(suite);
  const crossCheckedHosts = [];
  const dateTitle = stage.expected.witnesses[1].name;
  for (const host of Object.keys(roots)) {
    const css = records.find((r) => r.host === host && r.test === dateTitle && r.type === "widget-css")?.evidence;
    const graph = records.find((r) => r.host === host && r.test === dateTitle && r.type === "calendar-graph")?.evidence;
    if (!css || !graph) continue; // A failed product test may only have partial receipts.
    const formFiles = [...new Set(datePrivate.slice(0, 5).flatMap((name) => Object.keys(css[name])))].sort();
    if (
      JSON.stringify(formFiles) !== JSON.stringify([...graph.formCss].sort()) ||
      Object.keys(css[".hu-month-calendar th"])[0] !== graph.monthCss ||
      Object.keys(css[".hu-calendar-scroll"])[0] !== graph.geometryCss
    )
      throw guardError("scoped CSS and connected graph receipts disagree");
    for (const page of graph.systemPages)
      if (Object.keys(css[page.marker])[0] !== page.css)
        throw guardError("system proof does not map to real CSS marker owner");
    crossCheckedHosts.push(host);
  }
  const expected = 9; // 3 old CSS maps, 3 new CSS maps, 3 connected graph receipts.
  const complete = records.length === expected && crossCheckedHosts.length === 3;
  fs.writeFileSync(
    path.join(publicDir, "feature-widgets-css-proofs.json"),
    JSON.stringify({ expected, complete, crossCheckedHosts, records }, null, 2) + "\n",
  );
  if (result.passed === 2 && result.failed === 0 && result.skipped === 0 && !complete)
    throw guardError("successful A14 cases lack all nine scoped CSS/graph receipts");
  return { expected, observed: records.length, complete, crossCheckedHosts };
}

function summarizeHomeRoutes(value, stage) {
  const destinations = {
    "no-vault": "desktop",
    "restored-home": "desktop",
    login: "web",
    "direct-notes": "web",
    "notes-to-home": "web",
    "vault-to-home": "desktop",
    "login-to-home": "web",
  };
  const coldNames = new Set(["no-vault", "restored-home", "login", "direct-notes"]);
  const transitionNames = new Set(["vault-to-home", "login-to-home"]);
  const order = Object.keys(destinations);
  const cases = [],
    failures = [],
    seen = new Set();
  const tracked = new Set(git("ls-tree", "-r", "--name-only", "HEAD").split("\n"));
  const roots = { desktop: "apps/desktop/out/renderer", web: "apps/web/dist" };
  const uint = (n) => Number.isSafeInteger(n) && n >= 0;
  const measured = (n) => Number.isFinite(n) && n >= 0;
  function attachmentBytes(a) {
    if (a.contentType !== "application/json") throw guardError("entry evidence media differs");
    if (typeof a.body === "string" && a.body.length <= 2 * 1024 * 1024 && /^[A-Za-z0-9+/]*={0,2}$/.test(a.body))
      return Buffer.from(a.body, "base64");
    if (typeof a.path === "string") {
      const base = fs.realpathSync.native(path.resolve("test-results",stage.name));
      const real = fs.realpathSync.native(path.resolve(a.path));
      const inside = path.relative(base, real);
      const stat = fs.lstatSync(real);
      if (
        !inside ||
        inside.startsWith(".." + path.sep) ||
        path.isAbsolute(inside) ||
        !stat.isFile() ||
        stat.size > 1536 * 1024
      )
        throw guardError("entry attachment outside owned report");
      return fs.readFileSync(real);
    }
    throw guardError("entry evidence missing");
  }
  function project(scenario, obj) {
    const host = destinations[scenario],
      root = roots[host];
    if (
      obj.scenario !== scenario ||
      obj.host !== host ||
      !Array.isArray(obj.assets) ||
      obj.assets.length < 3 ||
      obj.assets.length > 4096 ||
      obj.observedPages !== 1 ||
      obj.networkDocuments !== 1 ||
      !uint(obj.injectedStyleTextBytes) ||
      !measured(obj.visibleMs)
    )
      throw guardError("entry evidence schema");
    const manifest = JSON.parse(fs.readFileSync(path.join(root, "renderer-assets.json"), "utf8"));
    const unique = new Set();
    const rows = obj.assets.map((v) => {
      const name = v.name;
      if (
        typeof name !== "string" ||
        !Object.hasOwn(manifest.files, name) ||
        unique.has(name) ||
        !/^[\w@.+/-]+\.(?:m?js|css|woff2?)$/i.test(name) ||
        name.split("/").some((p) => !p || p === "." || p === "..")
      )
        throw guardError("entry evidence unregistered asset");
      unique.add(name);
      const file = path.join(root, name),
        bytes = fs.readFileSync(file);
      const meta = manifest.files[name];
      if (
        meta.sha256 !== createHash("sha256").update(bytes).digest("hex") ||
        meta.size !== bytes.length ||
        meta.required !== v.required ||
        v.raw !== bytes.length
      )
        throw guardError("entry asset identity mismatch");
      const kind = /\.m?js$/i.test(name) ? "js" : /\.css$/i.test(name) ? "css" : "font";
      const gz = kind === "js" ? gzipSync(bytes, { level: 9 }).byteLength : null;
      if (
        kind !== v.kind ||
        v.gzip9 !== gz ||
        Object.hasOwn(v, "requests") ||
        !uint(v.requestCountLowerBound) ||
        v.requestCountLowerBound < 1 ||
        !uint(v.networkResponses) ||
        !uint(v.resourceTimingEntries) ||
        v.requestCountLowerBound !== Math.max(v.networkResponses, v.resourceTimingEntries) ||
        (v.resourceTimingEntries === 0
          ? v.transferSize !== null || v.decodedBodySize !== null
          : !uint(v.transferSize) || !uint(v.decodedBodySize))
      )
        throw guardError("entry transfer evidence malformed");
      const cssText = kind === "css" ? bytes.toString("utf8") : "";
      let dashboard = false;
      if (cssText)
        createRequire(path.resolve("package.json"))("postcss")
          .parse(cssText)
          .walkRules((rule) => {
            if (rule.selectors.includes(".hu-dashboard")) dashboard = true;
          });
      const editorScope = kind === "css" && cssText.includes("vendor.ok-rules") && cssText.includes(".ProseMirror");
      if (dashboard !== v.dashboard || editorScope !== v.editorScope)
        throw guardError("entry CSS content markers disagree");
      return {
        name,
        kind,
        sha256: meta.sha256,
        raw: bytes.length,
        gzip9: gz,
        required: meta.required,
        requestCountLowerBound: v.requestCountLowerBound,
        networkResponses: v.networkResponses,
        resourceTimingEntries: v.resourceTimingEntries,
        observation:
          v.networkResponses && v.resourceTimingEntries
            ? "network-and-timing"
            : v.networkResponses
              ? "network-only"
              : "timing-only",
        transferSize: v.transferSize,
        decodedBodySize: v.decodedBodySize,
        dashboard,
        editorScope,
      };
    });
    const sum = (k, fn) => rows.filter((r) => r.kind === k).reduce((n, r) => n + fn(r), 0);
    const cssRaw = sum("css", (r) => r.raw),
      jsGzip9 = sum("js", (r) => r.gzip9),
      fontRaw = sum("font", (r) => r.raw);
    if (!cssRaw || !jsGzip9 || !fontRaw || cssRaw !== obj.cssRaw || jsGzip9 !== obj.jsGzip9 || fontRaw !== obj.fontRaw)
      throw guardError("entry byte totals disagree");
    const dashboard = rows.some((r) => r.dashboard),
      editor = rows.some((r) => r.editorScope);
    const ownershipMatches =
      dashboard === (scenario === "restored-home" || scenario === "notes-to-home" || transitionNames.has(scenario)) &&
      (scenario !== "direct-notes" || editor);
    return {
      host,
      scenario,
      observedPages: obj.observedPages,
      networkDocuments: obj.networkDocuments,
      navigationMechanism: host === "desktop" ? "electron-huhu-app" : "chromium-http",
      visibleMs: obj.visibleMs,
      cssRaw,
      jsGzip9,
      fontRaw,
      injectedStyleTextBytes: obj.injectedStyleTextBytes,
      cssIncludingInjected: cssRaw + obj.injectedStyleTextBytes,
      cssWithin120000: cssRaw + obj.injectedStyleTextBytes <= 120000,
      jsWithin600000: jsGzip9 <= 600000,
      ownershipMatches,
      assets: rows,
    };
  }
  function collect(suite) {
    for (const spec of suite.specs ?? [])
      for (const item of spec.tests ?? [])
        for (const detail of item.results ?? []) {
          if (
            spec.title !== stage.expected.witnesses[0].name ||
            spec.file.replaceAll("\\", "/") !== stage.expected.file
          )
            throw guardError("unexpected E1 product test");
          for (const a of detail.attachments ?? []) {
            if (typeof a.name !== "string") continue;
            const typed = /^a14-(entry|transition)-(.+)$/.exec(a.name);
            if (!typed) continue;
            const [, kind, why] = typed;
            if ((kind === "transition") !== transitionNames.has(why))
              throw guardError("entry receipt and transition attachment types disagree");
            if (!Object.hasOwn(destinations, why) || seen.has(why))
              throw guardError("unregistered or duplicate E1 scenario");
            seen.add(why);
            cases.push(project(why, JSON.parse(attachmentBytes(a).toString("utf8"))));
          }
          for (const error of detail.errors ?? []) {
            const l = error.location ?? {},
              relative = typeof l.file === "string" ? path.relative(process.cwd(), l.file).replaceAll("\\", "/") : "";
            if (tracked.has(relative) && uint(l.line) && l.line > 0)
              failures.push({ file: relative, line: l.line, column: uint(l.column) ? l.column : null });
          }
        }
    for (const child of suite.suites ?? []) collect(child);
  }
  for (const s of value.suites ?? []) collect(s);
  const missing = order.filter((s) => !seen.has(s));
  const primary = cases.filter((s) => coldNames.has(s.scenario));
  // A genuine return visit is cumulative. First interactive restored Home and
  // direct Notes both include every optional bundle they actually pulled.
  // The return uses the same Web Page. Its ledger is cumulative; never
  // pretend it was a fresh load or omit the CSS/JS introduced when Home opens.
  function addedOnSameDocument(from, to) {
    const earlier = cases.find((s) => s.scenario === from),
      later = cases.find((s) => s.scenario === to);
    if (!earlier || !later) return null;
    const before = new Map(earlier.assets.map((x) => [x.name, x]));
    const after = new Map(later.assets.map((x) => [x.name, x]));
    const consistent =
      earlier.host === later.host &&
      earlier.networkDocuments === 1 &&
      later.networkDocuments === 1 &&
      [...before].every(([name, a]) => {
        const b = after.get(name);
        return (
          b &&
          a.kind === b.kind &&
          a.sha256 === b.sha256 &&
          a.raw === b.raw &&
          a.gzip9 === b.gzip9 &&
          b.networkResponses >= a.networkResponses &&
          b.requestCountLowerBound >= a.requestCountLowerBound
        );
      });
    const added = later.assets.filter((x) => !before.has(x.name));
    const cssRaw = added.filter((x) => x.kind === "css").reduce((n, x) => n + x.raw, 0);
    const jsGzip9 = added.filter((x) => x.kind === "js").reduce((n, x) => n + x.gzip9, 0);
    const positiveInlineDelta = Math.max(0, later.injectedStyleTextBytes - earlier.injectedStyleTextBytes);
    const revealedHome = !earlier.assets.some((a) => a.dashboard) && added.some((a) => a.dashboard);
    return {
      from,
      to,
      host: later.host,
      consistent,
      revealedHome,
      addedAssets: added.length,
      cssRaw,
      jsGzip9,
      positiveInlineDelta,
      beforeInline: earlier.injectedStyleTextBytes,
      afterInline: later.injectedStyleTextBytes,
      cumulativeCssIncludingInjected: later.cssIncludingInjected,
      cumulativeJsGzip9: later.jsGzip9,
      within: consistent && revealedHome && cssRaw + positiveInlineDelta <= 120000 && jsGzip9 <= 600000,
    };
  }
  const homeReveal = addedOnSameDocument("direct-notes", "notes-to-home");
  const gateReveals = [addedOnSameDocument("no-vault", "vault-to-home"), addedOnSameDocument("login", "login-to-home")];
  const met =
    !missing.length &&
    !failures.length &&
    homeReveal?.within === true &&
    gateReveals.every((x) => x?.within === true) &&
    primary.length === 4 &&
    primary.every((s) => s.cssWithin120000 && s.jsWithin600000 && s.ownershipMatches) &&
    cases.every((s) => s.ownershipMatches);
  const primaryExceeded = primary.filter((s) => !s.cssWithin120000 || !s.jsWithin600000).map((s) => s.scenario);
  const output = {
    schema: 3,
    source,
    candidate: e.GITHUB_SHA,
    scope:
      "observed actual routes; isolated fixture; projected raw and gzip for observed assets, browser transfer is separate",
    thresholds: { cssRawIncludingInline: 120000, jsGzip9: 600000 },
    homeReveal,
    gateReveals,
    timingScope:
      "Chromium responses and ResourceTiming are separate observations; max is a request-count lower bound. Null timing bytes are unavailable, not zero or an estimate of wire delivery.",
    missing,
    primaryExceeded,
    met,
    failures,
    cases,
  };
  fs.writeFileSync(path.join(publicDir, "home-entry-observed-budgets.json"), JSON.stringify(output, null, 2) + "\n", {
    flag: "wx",
  });
  return { complete: !missing.length, met, primaryExceeded, missing, failures };
}

function summarizeTests(stage) {
  if (!stage.report) return undefined;
  if (stage.report === "node-tap") {
    const log = path.join(reportDir, stage.name + ".log");
    if (fs.statSync(log).size > 8 * 1024 * 1024) throw guardError("node test report exceeded bound");
    const lines = stripVTControlCharacters(fs.readFileSync(log, "utf8")).split(/\r?\n/);
    const total = (key) => {
      const matches = lines.map((line) => new RegExp("^# " + key + " (\\d+)$").exec(line)).filter(Boolean);
      if (matches.length !== 1) throw guardError("node test final summary absent or repeated");
      return Number(matches[0][1]);
    };
    const result = {
      total: total("tests"),
      passed: total("pass"),
      failed: total("fail") + total("cancelled"),
      skipped: total("skipped"),
      todo: total("todo"),
    };
    const cases = lines.flatMap((line) => {
      const m = /^(not ok|ok) \d+ - (.+?)(?: # (SKIP|TODO)\b.*)?$/.exec(line);
      if (!m) return [];
      const name = stage.expected.names.find((known) => known === m[2]);
      if (!name) throw guardError("fixture result not a declared source case");
      return [{ file: stage.expected.file, name, status: m[3] ?? m[1] }];
    });
    const verified =
      result.total === stage.expected.names.length &&
      result.total === result.passed + result.failed + result.todo + result.skipped &&
      cases.length === result.total &&
      stage.expected.names.every((n) => cases.filter((row) => row.name === n).length === 1);
    const coverage = {
      expectedCount: stage.expected.names.length,
      actualCaseCount: result.total,
      notSelectedByDesign: 0,
      verified,
    };
    fs.writeFileSync(
      path.join(publicDir, stage.name + "-cases.json"),
      JSON.stringify({ result, cases, coverage }, null, 2) + "\n",
      { flag: "wx" },
    );
    return { ...result, coverage };
  }
  const value = JSON.parse(fs.readFileSync(path.join(reportDir, stage.name + ".json"), "utf8"));
  const result =
    stage.report === "vitest"
      ? {
          passed: value.numPassedTests,
          failed: value.numFailedTests,
          skipped: value.numPendingTests,
          todo: value.numTodoTests ?? 0,
          total: value.numTotalTests,
        }
      : {
          passed: value.stats.expected,
          failed: value.stats.unexpected + value.stats.flaky,
          skipped: value.stats.skipped,
          todo: 0,
          total: value.stats.expected + value.stats.unexpected + value.stats.flaky + value.stats.skipped,
        };
  if (
    Object.values(result).some((x) => !Number.isSafeInteger(x) || x < 0) ||
    result.total !== result.passed + result.failed + result.skipped + result.todo
  )
    throw guardError("original per-test report incomplete");
  // Publish names/status/duration only. Raw reporter payloads, traces, stderr,
  // synthetic authentication data and fixture Vaults stay on this ephemeral runner.
  const cases = [];
  if (stage.report === "vitest") {
    for (const file of value.testResults ?? [])
      for (const item of file.assertionResults ?? [])
        cases.push({
          file: path.relative(process.cwd(), file.name),
          name: item.fullName,
          status: item.status,
          duration: item.duration ?? null,
        });
  } else {
    function collect(suite) {
      for (const spec of suite.specs ?? [])
        for (const test of spec.tests ?? [])
          cases.push({
            file: spec.file,
            line: spec.line,
            name: spec.title,
            status: test.status,
            outcomes: (test.results ?? []).map(({ status, duration }) => ({ status, duration })),
          });
      for (const child of suite.suites ?? []) collect(child);
    }
    for (const suite of value.suites ?? []) collect(suite);
  }
  if (cases.length !== result.total) throw guardError("per-test case count differs from original summary");
  let coverage;
  if (stage.expected) {
    const expected = stage.expected;
    const normalized = (name) => name.replaceAll("\\", "/");
    if (expected.files) {
      const files = [
        ...new Set((value.testResults ?? []).map((file) => normalized(path.relative(process.cwd(), file.name)))),
      ].sort();
      coverage = {
        expectedFiles: expected.files,
        actualFiles: files,
        actualCaseCount: result.total,
        notSelectedByDesign: expected.notSelectedByDesign,
        verified:
          files.length === expected.files.length && files.every((name, index) => name === expected.files[index]),
      };
    } else {
      const witnessesMatch = (expected.witnesses ?? []).every(
        (witness) =>
          cases.filter(
            (item) =>
              normalized(item.file) === witness.file && item.name === witness.name && item.line === witness.line,
          ).length === 1,
      );
      coverage = {
        expectedCount: expected.count,
        originalCount: expected.originalCount,
        actualCaseCount: result.total,
        notSelectedByDesign: expected.notSelectedByDesign,
        witnesses: expected.witnesses ?? [],
        verified:
          result.total === expected.count &&
          cases.every((item) => normalized(item.file) === expected.file) &&
          witnessesMatch,
      };
    }
  }
  fs.writeFileSync(
    path.join(publicDir, stage.name + "-cases.json"),
    JSON.stringify({ result, cases, ...(coverage && { coverage }) }, null, 2) + "\n",
  );
  const proof =
    a14Assets && stage.name === "feature-widgets-css"
      ? summarizeA14Assets(value, stage, result)
      : a14Assets && stage.name === "home-route-first-use"
        ? summarizeHomeRoutes(value, stage)
        : undefined;
  return { ...result, ...(coverage && { coverage }), ...(proof && { proof }) };
}
// Public evidence is a closed vocabulary plus exact tracked paths. Never emit
// source excerpts, full diagnostics, local absolute paths, or raw child logs.
function readQualityLocations(logFile, stageName) {
  const tree = execFileSync("git", ["ls-tree", "-rz", "--name-only", "HEAD"], {
    encoding: "utf8",
    timeout: 15000,
    maxBuffer: 8 * 1024 * 1024,
  })
    .split("\0")
    .filter(Boolean);
  const known = new Set(tree.filter((f) => /\.(?:[cm]?[jt]sx?|json|css|ya?ml|mdx?|html|vue)$/.test(f)));
  const wrappers = new Set(gitPaths(source, e.GITHUB_SHA)),
    cwd = process.cwd().replaceAll("\\", "/") + "/";
  const pkgs = new Map(),
    dirs = new Set();
  for (const f of known)
    if (/^(?:apps|packages|plugins|vendor)\/[^/]+\/package\.json$/.test(f)) {
      const p = path.dirname(f),
        name = JSON.parse(fs.readFileSync(f, "utf8")).name;
      pkgs.set(name, p);
      dirs.add(p);
    }
  const checks = [
    "oxlint",
    "stylelint",
    "check-lint-rules",
    "check-ui-colors",
    "check-css-layers",
    "check-css-classes",
    "check-css-ownership",
    "check-css-duplicates",
    "check-ui-authors",
    "check-homecli-terminal-boundary",
  ];
  const trace = new Map(),
    found = new Map(),
    codes = new Map(),
    unresolved = new Map(),
    suffixCache = new Map();
  const snippets = new Map();
  let currentBuildClass = null;
  let workspace = null,
    cssHeading = null,
    lastCheck = null,
    skippedLongLines = 0,
    nonempty = 0;
  function location(raw, ctx) {
    if (typeof raw !== "string") return null;
    let t = raw.replaceAll("\\", "/");
    if (t.startsWith("/")) {
      if (!t.startsWith(cwd)) return null;
      t = t.slice(cwd.length);
    }
    t = path.posix.normalize(t);
    if (t === "." || t.startsWith("../") || t.includes("\0")) return null;
    if (ctx && known.has(ctx + "/" + t)) return ctx + "/" + t;
    if (known.has(t)) return t;
    if (!suffixCache.has(t)) {
      const matches = [...known].filter((f) => f.endsWith("/" + t));
      suffixCache.set(t, matches.length === 1 ? matches[0] : null);
    }
    return suffixCache.get(t);
  }
  const count = (map, key) => map.set(key, (map.get(key) ?? 0) + 1);
  function item(kind, raw, row, col, ctx = workspace) {
    const file = location(raw, ctx),
      line = Number(row) || null,
      column = Number(col) || null;
    if (!file) {
      const key = JSON.stringify([kind, ctx && dirs.has(ctx) ? ctx : null, line, column]);
      count(unresolved, key);
      return;
    }
    const record = { kind, file, line, column, owner: wrappers.has(file) ? "qa-wrapper" : "product" };
    found.set(JSON.stringify(record), record);
  }
  function consume(text) {
    const line = stripVTControlCharacters(text).trim();
    if (!line) return;
    nonempty++;
    const named = /^>\s+(@?[\w./-]+)@[^ ]*\s+(?:typecheck|build:types)\s+(.+?)\s*$/.exec(line);
    if (named && pkgs.has(named[1])) workspace = pkgs.get(named[1]);
    const pkgdir = /^(?:(?:[^ \t]+\/)*)((?:apps|packages|plugins|vendor)\/[\w.-]+):$/.exec(line);
    if (pkgdir && dirs.has(pkgdir[1])) workspace = pkgdir[1];
    const pref = /^((?:apps|packages|plugins|vendor)\/[\w.-]+) (?:typecheck|build:types)(?:\$|:)/.exec(line);
    if (pref && dirs.has(pref[1])) workspace = pref[1];
    if (stageName === "build" || stageName === "web-build") {
      const token =
        /\[(MISSING_EXPORT|UNRESOLVED_IMPORT|PARSE_ERROR|PLUGIN_ERROR|UNRESOLVED_ENTRY|AMBIGUOUS_EXTERNAL_NAMESPACES)\]/.exec(
          line,
        );
      const hasError = /\b(?:error|failed)\b/i.test(line);
      if (token) {
        currentBuildClass = token[1];
        count(snippets, token[1]);
      } else if (/\bis not exported by\b/.test(line)) {
        currentBuildClass = "MISSING_EXPORT";
        count(snippets, "MISSING_EXPORT");
      } else if (/\b(?:Could not resolve|Failed to resolve import)\b/.test(line)) {
        currentBuildClass = "UNRESOLVED_IMPORT";
        count(snippets, "UNRESOLVED_IMPORT");
      } else if (/\b(?:ERR_PNPM_|ELIFECYCLE|failed to load config|Build failed)\b/i.test(line)) {
        count(snippets, "build-command-error");
      }
      const site =
        /(?:╭|┌)[─\s]*\[\s*([^:\]\r\n]+):(\d+):(\d+)\s*\]/u.exec(line) ??
        /(?:^|(?:^|\s)(?:file|at):?\s+)([A-Za-z0-9_./@-]+\.(?:[cm]?[jt]sx?|css|vue|json|html)):(\d+):(\d+)(?=$|[\s:),])/i.exec(
          line,
        );
      const tsSite = /(?:^|\s)([^()\s]+\.[cm]?[jt]sx?)\((\d+),(\d+)\):\s*error\s+(TS\d{4,5}):/.exec(line);
      if (tsSite) {
        count(codes, tsSite[4]);
        item(tsSite[4], tsSite[1], tsSite[2], tsSite[3]);
      } else if (site) {
        item(currentBuildClass ?? "build-source-location", site[1], site[2], site[3]);
        currentBuildClass = null;
      } else if (token || (hasError && /\b(?:MISSING_EXPORT|UNRESOLVED_IMPORT)\b/.test(line))) {
        // A code with no adjoining public location remains a classified but unlocated finding.
        count(snippets, "build-class-reported");
      }
      return;
    }
    if (stageName.startsWith("quality-format-")) {
      const f = /^([^ ]+\.(?:[cm]?[jt]sx?|css|json)) \(\d+ms\)$/.exec(line);
      if (f) item("format", f[1]);
      return;
    }
    if (stageName.includes("typecheck")) {
      const m =
        /^(?:(?:apps|packages|plugins|vendor)\/[\w.-]+ (?:typecheck|build:types):\s*)?(.+?)\((\d+),(\d+)\):\s*(?:error|warning)\s+(TS\d{4,5}):/.exec(
          line,
        ) ??
        /^(?:(?:apps|packages|plugins|vendor)\/[\w.-]+ (?:typecheck|build:types):\s*)?(.+?):(\d+):(\d+)\s*[-:]\s*(?:error|warning)\s+(TS\d{4,5}):/.exec(
          line,
        );
      if (m) {
        count(codes, m[4]);
        item(m[4], m[1], m[2], m[3]);
      } else {
        const c = /\b(?:error|warning) (TS\d{4,5}):/.exec(line);
        if (c) {
          count(codes, c[1]);
          item(c[1], null, null, null);
        }
      }
      return;
    }
    if (!stageName.includes("lint")) return;
    const checkpoint = /^HUHU-CHECK (start|passed|failed) ([a-z-]+)$/.exec(line);
    if (checkpoint && checks.includes(checkpoint[2])) {
      lastCheck = checkpoint[2];
      trace.set(lastCheck, checkpoint[1]);
      return;
    }
    for (const check of checks)
      if (line.startsWith(check + "：") || line.startsWith(check + ": ")) {
        lastCheck = check;
        trace.set(check, /通过|通过测试|[1-9]\d* 个 CSS 文件通过/.test(line) ? "passed" : "reported");
      }
    if (line.startsWith("界面颜色检查：OK")) trace.set("check-ui-colors", "passed");
    if (line.startsWith("界面代码里有")) {
      lastCheck = "check-ui-colors";
      trace.set(lastCheck, "reported");
    }
    if (/^lint 样例 \d+ 项/.test(line)) trace.set("check-lint-rules", "passed");
    const ox = /(?:╭|┌)[─\s]*\[\s*([^:\]]+):(\d+):(\d+)\s*\]/u.exec(line);
    const unix = /^([^:\s]+\.(?:[cm]?[jt]sx?|css|json)):(\d+)(?::(\d+))?(?=[:\s]|$)/.exec(line);
    const duplicate = /^([^:\s]+\.css)[:：]\s*选择器/.exec(line);
    const styleHeading = /^([^:\s]+\.css)$/.exec(line);
    const style = /^(\d+):(\d+)\s+[✖×x]\s+/.exec(line);
    const author =
      /\[(shared-control-override|private-motion|literal-color|private-visual-alias|theme-branch|token-redefinition|page-layout|card-layout|plugin-identity-in-core|page-title-in-core)\]/.exec(
        line,
      );
    if (ox) item("oxlint", ox[1], ox[2], ox[3]);
    else if (unix) item(author ? "ui-author:" + author[1] : (lastCheck ?? "lint"), unix[1], unix[2], unix[3]);
    else if (duplicate) item("check-css-duplicates", duplicate[1]);
    else if (styleHeading) cssHeading = location(styleHeading[1]);
    else if (style && cssHeading) item("stylelint", cssHeading, style[1], style[2]);
    const er =
      /^(?:\s*×\s*)?(?:Failed to load JS plugin|Failed to parse oxlint configuration file|Error: Cannot find module|Error \[ERR_MODULE_NOT_FOUND\]|Error: Cannot find package|ERR_PNPM_RECURSIVE_RUN_FIRST_FAIL|ELIFECYCLE)/.test(
        line,
      );
    if (er) count(snippets, "tool-or-command-error");
  }
  // Scan every line, not just the first MiB; never copy private diagnostic text.
  const fd = fs.openSync(logFile, "r"),
    buffer = Buffer.alloc(65536);
  let pending = "",
    ignore = false;
  const decoder = new StringDecoder("utf8");
  try {
    for (;;) {
      const n = fs.readSync(fd, buffer, 0, buffer.length, null);
      const text = n ? decoder.write(buffer.subarray(0, n)) : decoder.end();
      const fragments = text.split("\n");
      for (let i = 0; i < fragments.length; i++) {
        if (!ignore) {
          pending += fragments[i];
          if (pending.length > 262144) {
            pending = "";
            ignore = true;
            skippedLongLines++;
          }
        }
        if (i + 1 < fragments.length) {
          if (!ignore) consume(pending);
          pending = "";
          ignore = false;
        }
      }
      if (!n) {
        if (pending && !ignore) consume(pending);
        break;
      }
    }
  } finally {
    fs.closeSync(fd);
  }
  return {
    locations: [...found.values()],
    unresolved: [...unresolved].map(([k, count]) => ({ identity: JSON.parse(k), count })),
    typeCodes: Object.fromEntries(codes),
    checks: Object.fromEntries(trace),
    toolClasses: Object.fromEntries(snippets),
    nonemptyLines: nonempty,
    skippedLongLines,
    diagnosticScope:
      stageName === "build" || stageName === "web-build"
        ? "observed public compiler classes and validated tracked locations only; not an exhaustive log"
        : "tracked quality locations",
    completeLocationSet:
      stageName !== "build" &&
      stageName !== "web-build" &&
      !unresolved.size &&
      !skippedLongLines &&
      (found.size > 0 ||
        (stageName.includes("typecheck")
          ? codes.size === 0 && !snippets.size
          : [...trace.values()].every((v) => v === "passed") && trace.size > 0)),
  };
}

let hardStopped = false;
let stopCurrent;
let interrupted = false;
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => {
    interrupted = true;
    hardStopped = true;
    stopCurrent?.("runner interrupted");
  });
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const nativeToken = (token) => /^[A-Za-z0-9_./:,@=+-]+$/.test(token);
function pnpmQuery(...args) {
  if (!args.every(nativeToken)) throw guardError("unexpected command token");
  return execFileSync(win ? e.ComSpec : "pnpm", win ? ["/d", "/s", "/c", "pnpm " + args.join(" ")] : args, {
    encoding: "utf8",
    timeout: 15_000,
    windowsHide: true,
  }).trim();
}
function sameOomCounters(before, now) {
  const keys = Object.keys(before);
  return keys.length === Object.keys(now).length && keys.every((key) => now[key] === before[key]);
}
const linuxOutcomes = new Set([
  "child-exit",
  "stop-requested",
  "cgroup-changed",
  "live-descendant",
  "drain-unconfirmed",
  "interrupted-before-launch",
  "setup-failed",
  "supervision-error",
  "late-descendant",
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
function linuxReceipt(file, exit) {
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
    throw guardError("owned Linux supervision and drain receipt unverified");
  return { outcome: value.outcome, rootExitCode: value.rootExitCode, exitCode: value.exitCode,
    reaped: value.reaped, drained: value.drained, survivors: survives };
}
const pwOutputStages=new Set(["feature-widgets-css","system-page-first-use","home-route-first-use","notes-math-first-use","notes-knowledge-first-use","notes-source-mode-first-use","notes-locale-first-use"]);
function stageOutputArgument(stage) {
  if(stage.report!=="playwright") return null;
  if(!pwOutputStages.has(stage.name)||stage.args.some(a=>a==="--output"||a.startsWith("--output=")))throw guardError("unexpected Playwright output stage");
  return "test-results/"+stage.name;
}
function scopeStageOutput(relative) {
  const parent=path.resolve("test-results"), target=path.resolve(relative);
  if(path.dirname(target)!==parent||!pwOutputStages.has(path.basename(target)))throw guardError("invalid Playwright output ownership");
  if(!fs.existsSync(parent))fs.mkdirSync(parent,{mode:0o700});
  const at=(p)=>{const x=fs.lstatSync(p,{bigint:true,throwIfNoEntry:false});if(!x)return null;if(!x.isDirectory()||fs.realpathSync.native(p)!==p)throw guardError("noncanonical Playwright output");return {dev:x.dev.toString(),ino:x.ino.toString()};};
  const initial=at(parent);
  if(!initial||at(target))throw guardError("previous or missing Playwright output ownership");
  let seen=null;
  return ()=>{
    const current=at(parent), leaf=at(target);
    if(!current||current.dev!==initial.dev||current.ino!==initial.ino)throw Object.assign(guardError("Playwright output parent changed"),{admissionRole:"workspace:test-results"});
    if(seen&&(!leaf||leaf.dev!==seen.dev||leaf.ino!==seen.ino))throw Object.assign(guardError("Playwright stage output changed"),{admissionRole:"a14-stage-test-results"});
    if(leaf&&leaf.dev!==initial.dev)throw Object.assign(guardError("Playwright stage output changed volume"),{admissionRole:"a14-stage-test-results"});
    if(leaf&&!seen)seen=leaf;
  };
}
async function runStage(stage) {
  const output=stageOutputArgument(stage);
  if(output)stage={...stage,args:[...stage.args,"--output="+output]};
  let checkOutput;
  const boundedSample=(preflight)=>{checkOutput?.();return samplePlatformResources(preflight);};
  const record = {
    name: stage.name,
    status: "not run",
    command: [
      "pnpm",
      ...stage.args.map((arg) =>
        arg.replaceAll(reportDir, "<owned-report>").replaceAll(e.GITHUB_WORKSPACE, "<qa-checkout>"),
      ),
    ],
    at: new Date().toISOString(),
  };
  report.stages.push(record);
  persist();
  if (
    hardStopped ||
    interrupted ||
    stage.after?.some((name) => report.stages.find((r) => r.name === name)?.status !== "passed")
  ) {
    record.reason = hardStopped ? "resource hard stop / interruption" : "failed prerequisite";
    persist();
    return;
  }
  let child;
  let timer;
  let killTimer;
  let hardStopReason;
  let exited = false;
  let exitResult;
  let low = 0;
  let preflight;
  let previous;
  const log = path.join(reportDir, stage.name + ".log");
  const samples = path.join(publicDir, stage.name + "-resources.jsonl");
  const stopFile = path.join(reportDir, stage.name + ".stop");
  const supervisorFile = path.join(reportDir, stage.name + "-supervisor.json");
  const recordSample = (value, kind) =>
    fs.appendFileSync(samples, JSON.stringify({ at: new Date().toISOString(), kind, ...value }) + "\n");
  const terminateWindowsWrapper = () => {
    try {
      if (!child.kill("SIGKILL")) throw guardError("private wrapper termination unavailable");
    } catch (error) {
      record.cleanup = "private Windows Job wrapper did not confirm termination; hosted teardown required";
      record.status = "failed";
      record.reason = hardStopReason;
      report.status = "incomplete: resource stop cleanup unconfirmed";
      console.error("Windows wrapper stop unavailable", resourceReason(error));
      try {
        persist();
      } catch {
        console.error("resource stop evidence unavailable");
      }
      process.exit(1);
    }
  };
  const kill = (reason) => {
    if (hardStopReason) return;
    hardStopReason = reason;
    hardStopped = true;
    // Stop is independent of the evidence filesystem: write the control
    // request or use the wrapper's own native lifecycle, before logging anything.
    if (child?.pid && !exited) {
      try {
        fs.writeFileSync(stopFile, reason, { flag: "wx" });
      } catch (error) {
        console.error("owned stop file unavailable", resourceReason(error));
        // Windows retains the private Job handle until this wrapper terminates.
        // Linux parent death signals its subreaper; never kill a numeric reused PID.
        if (win) terminateWindowsWrapper();
        else {
          console.error("requesting Linux subreaper cleanup by parent death");
          process.exit(1);
        }
      }
      killTimer = setTimeout(() => {
        if (exited) return;
        if (win) terminateWindowsWrapper();
        else {
          record.status = "failed";
          record.reason = hardStopReason;
          record.cleanup = "owned wrapper did not confirm drain; hosted job teardown required";
          report.status = "incomplete: resource stop cleanup unconfirmed";
          try {
            persist();
          } catch {
            console.error("resource stop evidence unavailable");
          }
          process.exit(1);
        }
      }, 7000);
    }
    try {
      recordSample({ reason }, "hard-stop");
    } catch (error) {
      console.error("resource stop evidence unavailable", resourceReason(error));
    }
    console.error(stage.name, reason);
  };
  try {
    markGuardPhase("stage-context");
    if (!stage.args.every(nativeToken)) throw guardError("unexpected stage argument");
    assertProductCheckout();
    if(e.HUHU_QA_A14_PW_STAGE)throw guardError("unexpected existing Playwright stage context");
    if(output){checkOutput=scopeStageOutput(output);e.HUHU_QA_A14_PW_STAGE=stage.name;}
    preflight = admission(stage.name);
    markGuardPhase("stage-before-sample");
    previous = boundedSample(preflight);
    recordSample(previous, "before");
    if (previous.availableGiB < 10 || !previous.diskQualified || previous.volumes.some((v) => v.freeGiB < 40))
      throw guardError("immediate resource recheck below initial floor");
    const fd = fs.openSync(log, "w");
    let error;
    try {
      const commandEnv = { ...e, ...stage.env };
      const args = win
        ? ["-NoProfile", "-NonInteractive", "-File", path.resolve(".github/scripts/workbench-owned-command.ps1")]
        : [qaFile("workbench-owned-command.py"), ...stage.args];
      if (win) commandEnv.HUHU_QA_FIXED_COMMAND = "pnpm " + stage.args.join(" ");
      commandEnv.HUHU_QA_STOP_FILE = stopFile;
      if (!win) {
        commandEnv.HUHU_QA_SUPERVISOR_FILE = supervisorFile;
        commandEnv.HUHU_QA_SUPERVISOR_PARENT_PID = String(process.pid);
      }
      child = spawn(win ? "pwsh" : "python3", args, {
        env: commandEnv,
        cwd: process.cwd(),
        detached: !win,
        windowsHide: true,
        stdio: ["ignore", fd, fd],
      });
    } finally {
      fs.closeSync(fd);
    }
    const done = new Promise((resolve) => {
      child.once("error", (err) => {
        error = err;
        exited = true;
        resolve();
      });
      child.once("exit", (code, signal) => {
        exitResult = { code, signal };
        exited = true;
        resolve();
      });
    });
    stopCurrent = kill;
    const started = performance.now();
    let lastSample = started;
    record.status = "running";
    persist();
    const tick = () => {
      if (exited || hardStopReason) return;
      const at = performance.now();
      try {
        if (at - started >= stage.seconds * 1000) return kill("original scoped stage deadline");
        if (at - lastSample > 5000) return kill("resource sample scheduling gap exceeded 5 s");
        lastSample = at;
        markGuardPhase("stage-running-sample");
        const current = boundedSample(preflight);
        recordSample(current, "running");
        if (performance.now() - at > 5000) return kill("resource sample missed hard-stop interval");
        if (!current.diskQualified) return kill("actual relevant volume crossed hard limit");
        if (!sameOomCounters(previous.oomCounters, current.oomCounters))
          return kill("native OOM counter changed; stop owned process tree");
        previous = current;
        low = current.availableGiB < 3 ? low + 1 : 0;
        if (low >= 2) return kill("two consecutive effective memory samples below 3 GiB");
        timer = setTimeout(tick, Math.max(0, 4000 - (performance.now() - at)));
      } catch (error) {
        kill("resource observation unavailable: " + resourceReason(error));
      }
    };
    timer = setTimeout(tick, 4000);
    await done;
    clearTimeout(timer);
    clearTimeout(killTimer);
    // The Linux wrapper reports success only after its own pidfd subreaper
    // verifies all descendants drained. Never probe/kill a numeric PGID after exit.
    // 124/125 are the wrappers' owned-tree stop/supervision results, and
    // signal-shaped exits also cannot prove a normal completed stage. Do not
    // start another independent slot even if later resource samples look good.
    if (!win && !error) {
      try {
        record.supervisor = linuxReceipt(supervisorFile, exitResult);
        console.log(stage.name, "owned Linux supervision", JSON.stringify(record.supervisor));
        if (record.supervisor.outcome !== "child-exit") {
          hardStopped = true;
          hardStopReason ??= "Linux supervisor: " + record.supervisor.outcome;
        }
      } catch {
        hardStopped = true;
        hardStopReason ??= "owned Linux supervision receipt missing or invalid";
      }
    }
    if (
      error ||
      exitResult?.signal ||
      exitResult?.code === 124 ||
      exitResult?.code === 125 ||
      (typeof exitResult?.code === "number" && exitResult.code >= 128)
    ) {
      hardStopped = true;
      hardStopReason ??= "owned stage supervision stop or abnormal exit";
    }
    markGuardPhase("stage-final-sample");
    const final = boundedSample(preflight);
    recordSample(final, "after");
    if (!final.diskQualified || !sameOomCounters(previous.oomCounters, final.oomCounters)) {
      hardStopped = true;
      hardStopReason ??= "final resource/OOM observation crossed hard stop";
    }
    record.exit = exitResult;
    record.status = hardStopReason || error || exitResult?.code !== 0 ? "failed" : "passed";
    if (hardStopReason || error) record.reason = hardStopReason ?? resourceReason(error);
    if (
      a14Assets &&
      (stage.name.startsWith("quality-") || stage.name === "build" || stage.name === "web-build") &&
      (record.status === "failed" || stage.name.endsWith("-set"))
    ) {
      try {
        record.diagnostics = readQualityLocations(log, stage.name);
      } catch {
        record.diagnostics = { status: "unavailable: no verified diagnostic locations" };
      }
    }
    if (stage.report) {
      try {
        record.tests = summarizeTests(stage);
        if (
          record.status === "passed" &&
          (!record.tests.passed ||
            record.tests.failed ||
            record.tests.skipped ||
            record.tests.todo ||
            record.tests.coverage?.verified === false)
        ) {
          record.status = "incomplete";
          record.reason =
            record.tests.coverage?.verified === false
              ? "original report does not establish the exact requested case/file selection"
              : "original test report contains skipped, failed, todo or zero passed";
        }
      } catch (error) {
        if (record.status === "passed") record.status = "incomplete";
        // Only fixed validator strings may leave the runner. Never publish an exception,
        // attachment, value, original pathname or diagnostic supplied by a test.
        const reason = new Map([
          ["scoped CSS evidence marker set differs", "css-marker-set"],
          ["scoped emitted graph evidence fields differ", "graph-field-set"],
          ["scoped CSS evidence ownership differs", "css-owner-mismatch"],
          ["scoped CSS and connected graph receipts disagree", "css-graph-disagrees"],
          ["system proof does not map to real CSS marker owner", "system-owner-mismatch"],
          ["successful A14 cases lack all nine scoped CSS/graph receipts", "incomplete-nine-proofs"],
        ]).get(error?.message);
        record.testReportReason = stage.name === "feature-widgets-css" && reason
          ? "scoped-evidence:" + reason
          : "original structured report absent, incomplete or unreadable";
      }
    }
    assertProductCheckout();
    if (git("status", "--porcelain", "--untracked-files=no")) {
      hardStopped = true;
      record.status = "failed";
      record.reason = "tracked product/workflow changed during stage; preserve evidence";
    }
  } catch (error) {
    record.status = child ? "failed" : "blocked";
    record.reason = resourceReason(error);
    record.guardFault = guardFault(error);
    hardStopped = true;
    if (child && !exited) {
      kill(record.reason);
      const limit = Date.now() + 9000;
      while (!exited && Date.now() < limit) await sleep(100);
      if (!exited) {
        record.cleanup = "owned wrapper did not confirm exit";
        try {
          persist();
        } catch {
          console.error("resource stop evidence unavailable");
        }
        process.exit(1);
      }
    }
  } finally {
    if(output)delete e.HUHU_QA_A14_PW_STAGE;
    clearTimeout(timer);
    clearTimeout(killTimer);
    stopCurrent = undefined;
    persist();
    console.log(stage.name, record.status, record.reason ?? "", record.exit ?? "");
  }
}

try {
  validate();
  const mode = process.argv[2];
  if (mode !== "--preflight" && mode !== "--run") throw guardError("unknown platform probe mode");
  markGuardPhase("owned-report-directory");
  prepareReportDirectory(mode);
  if (process.argv[2] === "--preflight") {
    const initial = admission("runner");
    markGuardPhase("initial-periodic");
    const at = performance.now();
    const sample = samplePlatformResources(initial);
    fs.writeFileSync(path.join(publicDir, "runner-periodic-probe.json"), JSON.stringify(sample, null, 2) + "\n");
    if (
      performance.now() - at > 5000 ||
      sample.availableGiB < 10 ||
      !sample.diskQualified ||
      sample.volumes.some((v) => v.freeGiB < 40)
    )
      throw guardError("periodic guard cannot establish initial floors in 5 s");
    report.status = "initial admission passed; not verification";
  } else if (process.argv[2] === "--run") {
    if (process.versions.node.split(".")[0] !== "24" || pnpmQuery("--version") !== "12.10.1")
      throw guardError("Node/pnpm version differs from locked project baseline");
    if (win) {
      const directory = path.join(e.RUNNER_TEMP, "huhu");
      fs.mkdirSync(directory, { recursive: true });
      e.TEMP = e.TMP = fs.realpathSync.native(directory);
    }
    markGuardPhase("create-detached-product");
    enterProductCheckout();
    markGuardPhase("locked-pnpm-store");
    const store = pnpmQuery("store", "path");
    if (!path.isAbsolute(store) || /[\r\n]/.test(store)) throw guardError("pnpm actual store path unverified");
    e.HUHU_QA_PNPM_STORE_PATH = store;
    for (const stage of makeStages()) {
      if (stage.onFailure && report.stages.find((x) => x.name === stage.onFailure)?.status !== "failed") continue;
      await runStage(stage);
    }
    report.status = report.stages.every((s) => s.status === "passed")
      ? "scoped commands and original per-test reports passed; not final acceptance"
      : "incomplete";
    if (report.stages.some((s) => s.status !== "passed")) process.exitCode = 1;
  } else throw guardError("unknown platform probe mode");
} catch (error) {
  report.status = "blocked";
  report.reason = resourceReason(error);
  report.guardFault = guardFault(error);
  process.exitCode = 1;
  console.error(report.reason);
} finally {
  if (publicDir) {
    try {
      persist();
    } catch (error) {
      console.error("probe summary unavailable", resourceReason(error));
      process.exitCode = 1;
    }
  }
}
