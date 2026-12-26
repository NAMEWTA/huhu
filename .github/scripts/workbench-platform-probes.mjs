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
const a14Ref = "refs/heads/qa/workbench-delivery-a14-r29-precommit-stock-20261226";
const a14Assets = e.GITHUB_REF === a14Ref;
// Replace only this sentinel with the exact validated product source SHA before
// making the one workflow-only candidate commit. A sentinel cannot pass admission.
const a04Source = "523fa320b963da51cc24b3e5ce7dcf6f1d7fea2c";
const source = a14Assets
  ? "e37f61b75c3beecea0842cf9778c891a48e62af1"
  : a04Native
    ? a04Source
    : "619869305d915367dc2c1cf361bfcbd86b486d09";
const a14ProductBase = "dcc3b05145f7b4c711324de8b924ccba84e9f32d";
const a14ProductParents = [
  "534f2c1ce20ceb028af1c7039d23d8d2affe913e"
];
const a14ProductTree = "b0cb7e9452288d6cf5bfcc83037c04743538d306";
const a14ProductPaths = [
  ".agents/skills-hub/dev/changes/2026-12-22-git-graph-and-vault-files/evidences/05-note-timeline.md",
  ".agents/skills-hub/dev/changes/2026-12-22-git-graph-and-vault-files/evidences/13-time-arc.md",
  ".agents/skills-hub/dev/changes/2026-12-22-git-graph-and-vault-files/tasks/01-graph-navigation.md",
  ".agents/skills-hub/dev/changes/2026-12-22-git-graph-and-vault-files/tasks/02-commit-diff.md",
  ".agents/skills-hub/dev/changes/2026-12-22-git-graph-and-vault-files/tasks/03-working-tree.md",
  ".agents/skills-hub/dev/changes/2026-12-22-git-graph-and-vault-files/tasks/04-push-and-sync.md",
  ".agents/skills-hub/dev/changes/2026-12-22-git-graph-and-vault-files/tasks/05-note-timeline.md",
  ".agents/skills-hub/dev/changes/2026-12-22-git-graph-and-vault-files/tasks/06-agents-tree.md",
  ".agents/skills-hub/dev/changes/2026-12-22-git-graph-and-vault-files/tasks/07-display-ignore.md",
  ".agents/skills-hub/dev/changes/2026-12-22-git-graph-and-vault-files/tasks/08-tree-tools.md",
  ".agents/skills-hub/dev/changes/2026-12-22-git-graph-and-vault-files/tasks/09-batch-paths.md",
  ".agents/skills-hub/dev/changes/2026-12-22-git-graph-and-vault-files/tasks/10-attachment-viewer.md",
  ".agents/skills-hub/dev/changes/2026-12-22-git-graph-and-vault-files/tasks/11-task-links.md",
  ".agents/skills-hub/dev/changes/2026-12-22-git-graph-and-vault-files/tasks/12-reminder-layout.md",
  ".agents/skills-hub/dev/changes/2026-12-22-git-graph-and-vault-files/tasks/13-time-arc.md",
  ".agents/skills-hub/dev/changes/2026-12-22-git-graph-and-vault-files/tasks/14-storage-layout.md",
  ".agents/skills-hub/dev/changes/2026-12-22-git-graph-and-vault-files/tasks/15-card-settings.md",
  ".agents/skills-hub/dev/changes/2026-12-22-product-perfection-overhaul/evidences/19-flagship-notes-tasks-automations-polish-and-split.md",
  "apps/desktop/test/a14-first-use-host-ownership.test.ts",
  "apps/desktop/test/fixtures/editor-catalog-graph.mjs",
  "apps/desktop/test/fixtures/editor-lint-consumer.mjs",
  "apps/desktop/test/fixtures/editor-lint-graph.mjs",
  "apps/desktop/test/fixtures/hosted-catalog-ownership.mjs",
  "apps/desktop/test/fixtures/hosted-catalog-runtime.mjs",
  "apps/desktop/test/fixtures/link-resource-tree.mjs",
  "apps/desktop/test/fixtures/notice-presentation-owners.mjs",
  "apps/desktop/test/fixtures/vite-fixture-output.mjs",
  "apps/desktop/test/owned-desktop-close.test.ts",
  "apps/desktop/test/probes/prepare-date-segment-options.mjs",
  "apps/desktop/test/probes/task-detail-selector-experiment.mjs",
  "apps/desktop/test/renderer-style-slot-order.test.ts",
  "apps/desktop/test/retired-renderer-css.test.ts",
  "apps/engine/src/boot-vault.ts",
  "apps/engine/test/fixtures/codex-app-server.cjs",
  "apps/engine/test/plugin-manifests.test.mjs",
  "apps/engine/test/watch-prepared-fanout.test.ts",
  "docs/upstream/ledger.md",
  "docs/upstream/ok-parity/source-file-catalog.jsonl.gz",
  "docs/upstream/ok-parity/vendor-replay.json",
  "docs/upstream/ok-parity/vendor-replay.patch.gz",
  "docs/workbench.md",
  "package.json",
  "packages/contracts/package.json",
  "packages/contracts/src/git-history/pager.ts",
  "packages/contracts/src/git-history/read.ts",
  "packages/contracts/src/index.ts",
  "packages/contracts/src/line-diff-review.ts",
  "packages/contracts/src/line-diff.ts",
  "packages/contracts/src/note-reference-create.ts",
  "packages/contracts/test/git-history-pager.test.ts",
  "packages/contracts/test/line-diff.test.ts",
  "packages/editor/build/ok-scope-plugin.mjs",
  "packages/editor/build/typecheck-projects.test.mjs",
  "packages/editor/src/host/editor-language-notice.tsx",
  "packages/editor/src/host/locale-catalog-loaders.ts",
  "packages/editor/src/ok/ok-globals.css",
  "packages/editor/src/rich/EditorAssetMenu.tsx",
  "packages/editor/src/rich/RichMarkdownEditor.tsx",
  "packages/editor/src/rich/index.ts",
  "packages/editor/src/rich/rich.d.ts",
  "packages/editor/src/vendor/open-knowledge/PATCHES.md",
  "packages/editor/src/vendor/open-knowledge/app/src/cmd-f.css",
  "packages/editor/src/vendor/open-knowledge/app/src/components/DeferredPropertyPanel.tsx",
  "packages/editor/src/vendor/open-knowledge/app/src/components/FileTree.tsx",
  "packages/editor/src/vendor/open-knowledge/app/src/components/FrontmatterRow.tsx",
  "packages/editor/src/vendor/open-knowledge/app/src/components/LinksPanel.tsx",
  "packages/editor/src/vendor/open-knowledge/app/src/components/OkBlob.tsx",
  "packages/editor/src/vendor/open-knowledge/app/src/components/OutlinePanel.tsx",
  "packages/editor/src/vendor/open-knowledge/app/src/components/PageHeaderWidgets.tsx",
  "packages/editor/src/vendor/open-knowledge/app/src/components/ProblemsPanel.tsx",
  "packages/editor/src/vendor/open-knowledge/app/src/components/PropertyAddFooter.tsx",
  "packages/editor/src/vendor/open-knowledge/app/src/components/PropertyPanel.tsx",
  "packages/editor/src/vendor/open-knowledge/app/src/components/PropertyPanelController.tsx",
  "packages/editor/src/vendor/open-knowledge/app/src/components/PropertyPanelRows.tsx",
  "packages/editor/src/vendor/open-knowledge/app/src/components/PropertyWidgets.tsx",
  "packages/editor/src/vendor/open-knowledge/app/src/components/ReadonlyPropertyPanel.tsx",
  "packages/editor/src/vendor/open-knowledge/app/src/components/ReadonlyPropertyPanelController.tsx",
  "packages/editor/src/vendor/open-knowledge/app/src/components/ReadonlyPropertyRows.tsx",
  "packages/editor/src/vendor/open-knowledge/app/src/components/emoji-picker-demand-lifecycle.dom.test.tsx",
  "packages/editor/src/vendor/open-knowledge/app/src/components/emoji-picker-demand.tsx",
  "packages/editor/src/vendor/open-knowledge/app/src/components/emoji-picker-owner-demand.dom.test.tsx",
  "packages/editor/src/vendor/open-knowledge/app/src/components/emoji-picker-page-owner-pending.dom.test.tsx",
  "packages/editor/src/vendor/open-knowledge/app/src/components/handoff/ExternalHandoffGate.owner.dom.test.tsx",
  "packages/editor/src/vendor/open-knowledge/app/src/components/handoff/ExternalHandoffGate.tsx",
  "packages/editor/src/vendor/open-knowledge/app/src/components/hosted-property-row-demand.dom.test.tsx",
  "packages/editor/src/vendor/open-knowledge/app/src/components/ok-blob.css",
  "packages/editor/src/vendor/open-knowledge/app/src/components/property-rows-contract.ts",
  "packages/editor/src/vendor/open-knowledge/app/src/components/property-value-model.ts",
  "packages/editor/src/vendor/open-knowledge/app/src/components/settings/AgentConnectionDialogs.tsx",
  "packages/editor/src/vendor/open-knowledge/app/src/components/settings/agent-connection-dialog-model.ts",
  "packages/editor/src/vendor/open-knowledge/app/src/editor/SourceEditor.tsx",
  "packages/editor/src/vendor/open-knowledge/app/src/editor/TiptapEditor.tsx",
  "packages/editor/src/vendor/open-knowledge/app/src/editor/apply-lint-fix.ts",
  "packages/editor/src/vendor/open-knowledge/app/src/editor/bubble-menu/ViewInSourceBubbleButton.tsx",
  "packages/editor/src/vendor/open-knowledge/app/src/editor/clipboard/index.ts",
  "packages/editor/src/vendor/open-knowledge/app/src/editor/clipboard/rich.ts",
  "packages/editor/src/vendor/open-knowledge/app/src/editor/components/CodeMirrorPropInput.tsx",
  "packages/editor/src/vendor/open-knowledge/app/src/editor/components/CodePreviewEditModal.tsx",
  "packages/editor/src/vendor/open-knowledge/app/src/editor/components/DeferredCodePreviewEditModal.dom.test.tsx",
  "packages/editor/src/vendor/open-knowledge/app/src/editor/components/DeferredCodePreviewEditModal.tsx",
  "packages/editor/src/vendor/open-knowledge/app/src/editor/components/DocumentAutocomplete.tsx",
  "packages/editor/src/vendor/open-knowledge/app/src/editor/components/EmojiInsertPopover.tsx",
  "packages/editor/src/vendor/open-knowledge/app/src/editor/components/NodePropertyPanel.tsx",
  "packages/editor/src/vendor/open-knowledge/app/src/editor/components/code-input-overlays.css",
  "packages/editor/src/vendor/open-knowledge/app/src/editor/composer-mention/composer-mention.ts",
  "packages/editor/src/vendor/open-knowledge/app/src/editor/composer-mention/mention-rank-slow.dom.test.tsx",
  "packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/CodeBlockView.tsx",
  "packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/JsxComponentView.tsx",
  "packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/JsxInlineView.tsx",
  "packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/RawMdxFallbackCMView.tsx",
  "packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/RawMdxFallbackFrame.tsx",
  "packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/drag-handle.ts",
  "packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/markdown-lint-decorations.ts",
  "packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/raw-mdx-fallback.ts",
  "packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/raw-mdx-text-change.ts",
  "packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/raw-mdx-view-commands.ts",
  "packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/raw-mdx-view-owner.dom.test.tsx",
  "packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/raw-mdx-view-owner.tsx",
  "packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/raw-mdx-view-runtime.ts",
  "packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/table-insert-controls.ts",
  "packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/trailing-affordance.ts",
  "packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/use-headings.ts",
  "packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-cold-owner.dom.test.ts",
  "packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-data.ts",
  "packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-defaults.ts",
  "packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-demand-lifecycle.test.ts",
  "packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-items.ts",
  "packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-rank-demand.ts",
  "packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-ranking.ts",
  "packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-suggestion-plugin.ts",
  "packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-suggestion.ts",
  "packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link.ts",
  "packages/editor/src/vendor/open-knowledge/app/src/editor/mode-switch-anchor.ts",
  "packages/editor/src/vendor/open-knowledge/app/src/editor/mode-switch-landing.ts",
  "packages/editor/src/vendor/open-knowledge/app/src/editor/navigation-event-contract.ts",
  "packages/editor/src/vendor/open-knowledge/app/src/editor/plugins/wiki-link-completion-demand.dom.test.ts",
  "packages/editor/src/vendor/open-knowledge/app/src/editor/plugins/wiki-link-source.ts",
  "packages/editor/src/vendor/open-knowledge/app/src/editor/preview-tab-intent.ts",
  "packages/editor/src/vendor/open-knowledge/app/src/editor/preview-tab-promotion.ts",
  "packages/editor/src/vendor/open-knowledge/app/src/editor/source-editor-navigation.ts",
  "packages/editor/src/vendor/open-knowledge/app/src/globals.css",
  "packages/editor/src/vendor/open-knowledge/app/src/locales/en/messages.po",
  "packages/editor/src/vendor/open-knowledge/app/src/locales/zh-Hans/messages.po",
  "packages/editor/src/vendor/open-knowledge/core/src/markdown/fixtures/perf/generate.ts",
  "packages/editor/test/clipboard-preview-ownership.test.ts",
  "packages/editor/test/clipboard-preview-runtime.test.ts",
  "packages/editor/test/deferred-editor-owner-css.test.ts",
  "packages/editor/test/direct-raw-mdx-inflight.test.tsx",
  "packages/editor/test/document-modal-focus.test.tsx",
  "packages/editor/test/e2e/sp6.spec.ts",
  "packages/editor/test/e2e/tree.spec.ts",
  "packages/editor/test/editor-navigation-event-ownership.test.ts",
  "packages/editor/test/fixtures/clipboard-preview-ownership.d.mts",
  "packages/editor/test/fixtures/clipboard-preview-ownership.mjs",
  "packages/editor/test/fixtures/mode-switch-ownership.d.mts",
  "packages/editor/test/fixtures/mode-switch-ownership.mjs",
  "packages/editor/test/fixtures/preview-edit-ownership.mjs",
  "packages/editor/test/fixtures/raw-mdx-view-ownership.d.mts",
  "packages/editor/test/fixtures/raw-mdx-view-ownership.mjs",
  "packages/editor/test/fixtures/source-overlay-ownership.mjs",
  "packages/editor/test/fixtures/source-view-ownership.mjs",
  "packages/editor/test/fixtures/vite-ownership-output.mjs",
  "packages/editor/test/hosted-editor-language.test.tsx",
  "packages/editor/test/hosted-property-row-demand-ownership.test.ts",
  "packages/editor/test/mode-switch-ownership.test.ts",
  "packages/editor/test/node-property-panel-intent.test.tsx",
  "packages/editor/test/raw-mdx-view-ownership.test.ts",
  "packages/editor/test/source-view-ownership.test.ts",
  "packages/editor/tsconfig.host.json",
  "packages/editor/tsconfig.json",
  "packages/kernel/src/knowledge-access.ts",
  "packages/kernel/src/knowledge-path-aliases.ts",
  "packages/kernel/test/agents-fresh-skill-workbench.test.ts",
  "packages/kernel/test/fixtures/crash-receipt.mjs",
  "packages/kernel/test/package-progress.test.ts",
  "packages/kernel/test/search-path-syntax-integration.test.ts",
  "packages/kernel/test/search-projected-hit-native.test.ts",
  "packages/ui/package.json",
  "packages/ui/src/components/ActionMenu.tsx",
  "packages/ui/src/components/ActionMenuButton.tsx",
  "packages/ui/src/components/AnchoredPopover.tsx",
  "packages/ui/src/components/ContentButton.tsx",
  "packages/ui/src/components/Dialog.tsx",
  "packages/ui/src/components/Disclosure.tsx",
  "packages/ui/src/components/SlideDrawer.tsx",
  "packages/ui/src/components/TimeArc.tsx",
  "packages/ui/src/components/TitlebarSearch.tsx",
  "packages/ui/src/components/drawer-bounds.ts",
  "packages/ui/src/components/host-ui.ts",
  "packages/ui/src/components/review-diff-model.ts",
  "packages/ui/src/components/ui.tsx",
  "packages/ui/src/controls.ts",
  "packages/ui/src/index.ts",
  "packages/ui/src/styles/components/btn.css",
  "packages/ui/src/styles/components/content-controls.css",
  "packages/ui/src/styles/components/core-interactions.css",
  "packages/ui/src/styles/components/core.css",
  "packages/ui/src/styles/components/overlays.css",
  "packages/ui/src/styles/components/time-arc.css",
  "packages/ui/src/styles/components/titlebar-search.css",
  "packages/ui/src/styles/components/workspace-page-content.css",
  "packages/ui/src/styles/components/workspace-separators.css",
  "packages/ui/src/styles/index.css",
  "packages/ui/src/styles/style-parts/workbench-control-interactions.css",
  "packages/ui/src/styles/style-parts/workbench-control-surfaces.css",
  "packages/ui/src/styles/style-parts/workbench-workspace-page-content.css",
  "packages/ui/test/access-style-topology.test.ts",
  "packages/ui/test/anchored-popover.test.tsx",
  "packages/ui/test/control-feedback.test.tsx",
  "packages/ui/test/file-tree-pointer-focus.test.ts",
  "packages/ui/test/review-diff-model.test.ts",
  "packages/ui/test/review-line-spy.ts",
  "packages/ui/tsconfig.json",
  "packages/vault/src/index/search.ts",
  "packages/vault/src/index/vault-index.ts",
  "packages/vault/src/receipts.ts",
  "packages/vault/src/watch/snapshot.ts",
  "packages/vault/src/watch/watcher.ts",
  "packages/vault/src/write.ts",
  "packages/vault/test/fixtures/crash-op.mjs",
  "packages/vault/test/fixtures/crash-search-corpus.mjs",
  "packages/vault/test/operations-existing-parent.test.ts",
  "packages/vault/test/package-progress.test.ts",
  "packages/vault/test/watch-final-relative.test.ts",
  "packages/vault/test/watch-fresh-byte-bound.test.ts",
  "packages/vault/test/watch-fresh-fts-multirow.test.ts",
  "packages/vault/test/watch-native-fresh-snapshot.test.ts",
  "packages/vault/test/watch-staged-creation.test.ts",
  "packages/workbench-app/src/access-skin.tsx",
  "packages/workbench-app/src/workspace-skin.ts",
  "packages/workbench-app/test/system-motion.test.tsx",
  "packages/workbench/src/command-palette/CommandPalette.tsx",
  "packages/workbench/src/command-palette/search-trigger.css",
  "packages/workbench/src/contributions.ts",
  "packages/workbench/src/gateway/SshHostGrants.tsx",
  "packages/workbench/src/gateway/gateway.css",
  "packages/workbench/src/gateway/ssh-host-grant-operation.ts",
  "packages/workbench/src/home/DashboardCatalog.tsx",
  "packages/workbench/src/launch/workbench-tour.css",
  "packages/workbench/src/notifications/NotificationList.tsx",
  "packages/workbench/src/notifications/NotificationPanel.tsx",
  "packages/workbench/src/notifications/notification-list.css",
  "packages/workbench/src/plugins/PluginCenterDetail.tsx",
  "packages/workbench/src/plugins/PluginCenterDialogs.tsx",
  "packages/workbench/src/plugins/PluginCenterDirectory.tsx",
  "packages/workbench/src/plugins/PluginCenterModule.tsx",
  "packages/workbench/src/plugins/PluginCenterRuntimeTable.tsx",
  "packages/workbench/src/plugins/PluginCenterStatus.tsx",
  "packages/workbench/src/plugins/plugin-center.css",
  "packages/workbench/src/plugins/usePluginCenterActions.ts",
  "packages/workbench/src/settings/StoragePage.tsx",
  "packages/workbench/test/command-palette-search.test.tsx",
  "packages/workbench/test/dashboard-catalog.test.tsx",
  "packages/workbench/test/plugin-center.test.tsx",
  "packages/workbench/test/ssh-host-grants-readback.test.tsx",
  "patches/@pierre%2Ftrees@1.0.0-beta.4.patch",
  "plugins/automations/test/fixtures/crash-plan-db.mjs",
  "plugins/automations/test/storage-plan-process-crash.test.ts",
  "plugins/automations/tsconfig.engine.json",
  "plugins/automations/tsconfig.ui.json",
  "plugins/homecli/src/engine/session-annotations.ts",
  "plugins/homecli/src/engine/session-launcher.ts",
  "plugins/homecli/src/engine/session-record.ts",
  "plugins/homecli/src/engine/session-store.ts",
  "plugins/homecli/src/engine/session-terminal-io.ts",
  "plugins/homecli/src/engine/sessions.ts",
  "plugins/homecli/src/ui/HomecliModule.tsx",
  "plugins/homecli/src/ui/WorkbenchAgentTree.tsx",
  "plugins/homecli/src/ui/WorkspaceCanvas.tsx",
  "plugins/homecli/src/ui/WorkspaceGraphInspection.tsx",
  "plugins/homecli/src/ui/workspace-tab-memory.ts",
  "plugins/homecli/test/fixtures/codex-receipts-provider.cjs",
  "plugins/homecli/test/homecli-graph-inspection-owner.test.tsx",
  "plugins/homecli/test/homecli-tab-memory-owner.test.tsx",
  "plugins/homecli/test/sessions.test.ts",
  "plugins/homecli/test/workbench-motion.test.tsx",
  "plugins/homecli/tsconfig.engine.json",
  "plugins/homecli/tsconfig.ui.json",
  "plugins/ledger/src/ui/FinancialNotes.tsx",
  "plugins/ledger/src/ui/LinkedRecord.tsx",
  "plugins/ledger/src/ui/RecordActions.tsx",
  "plugins/ledger/src/ui/RecordAdvancedFields.tsx",
  "plugins/ledger/src/ui/Records.tsx",
  "plugins/ledger/src/ui/contributions.tsx",
  "plugins/ledger/src/ui/financial-record-route.ts",
  "plugins/ledger/test/backup-engine.test.ts",
  "plugins/ledger/test/financial-note-policy-boundary-repro.test.tsx",
  "plugins/ledger/test/financial-notes.test.tsx",
  "plugins/ledger/test/fixtures/crash-ledger-projection.mjs",
  "plugins/ledger/test/motion-adoption.test.tsx",
  "plugins/ledger/test/record-deletion.test.tsx",
  "plugins/ledger/tsconfig.engine.json",
  "plugins/ledger/tsconfig.ui.json",
  "plugins/mail/test/fixtures/crash-mail-cache.mjs",
  "plugins/mail/tsconfig.engine.json",
  "plugins/mail/tsconfig.ui.json",
  "plugins/mcp/src/ui/CatalogFilter.tsx",
  "plugins/mcp/src/ui/McpSection.tsx",
  "plugins/mcp/src/ui/ToolPolicyCatalog.tsx",
  "plugins/mcp/src/ui/contributions.tsx",
  "plugins/mcp/src/ui/public-catalog-view.ts",
  "plugins/mcp/src/ui/use-public-catalog-route.ts",
  "plugins/mcp/test/fixtures/held-stdio.cjs",
  "plugins/mcp/test/public-catalog-policy-boundary.test.tsx",
  "plugins/mcp/tsconfig.engine.json",
  "plugins/mcp/tsconfig.ui.json",
  "plugins/notes/huhu-plugin.json",
  "plugins/notes/src/engine/index.ts",
  "plugins/notes/src/engine/knowledge/job-capabilities.ts",
  "plugins/notes/src/engine/knowledge/jobs.ts",
  "plugins/notes/src/engine/reference-create.ts",
  "plugins/notes/src/engine/service.ts",
  "plugins/notes/src/ui/NoteDocument.tsx",
  "plugins/notes/src/ui/NotesModule.tsx",
  "plugins/notes/src/ui/archives/ArchiveBodyEditor.tsx",
  "plugins/notes/src/ui/archives/ArchiveBrowser.tsx",
  "plugins/notes/src/ui/archives/ArchiveRecordFields.tsx",
  "plugins/notes/src/ui/archives/ArchiveTypeCollection.tsx",
  "plugins/notes/src/ui/archives/ArchivesHome.tsx",
  "plugins/notes/src/ui/archives/ArchivesViews.tsx",
  "plugins/notes/src/ui/archives/archive-view-lifecycle.ts",
  "plugins/notes/src/ui/documents/NoteEditorSurface.tsx",
  "plugins/notes/src/ui/notes.css",
  "plugins/notes/src/ui/viewers/ImageAndUnknown.tsx",
  "plugins/notes/src/ui/viewers/viewers.css",
  "plugins/notes/test/archive-browser.test.tsx",
  "plugins/notes/test/fixtures/archive-schedule.ts",
  "plugins/notes/test/fixtures/wiki-model.ts",
  "plugins/notes/test/image-view.test.tsx",
  "plugins/notes/test/knowledge-job-catalog.test.ts",
  "plugins/notes/test/note-saved-timeline.test.tsx",
  "plugins/notes/test/note-timeline.test.tsx",
  "plugins/notes/test/reference-create.engine.test.ts",
  "plugins/notes/test/tree-path-actions.test.ts",
  "plugins/notes/tsconfig.engine.json",
  "plugins/notes/tsconfig.ui.json",
  "plugins/safe/src/ui/PersonalSecretFields.tsx",
  "plugins/safe/src/ui/PersonalWorkspace.tsx",
  "plugins/safe/src/ui/safe-lock-state.ts",
  "plugins/safe/src/ui/useSafeStatus.ts",
  "plugins/safe/test/personal-workspace.test.tsx",
  "plugins/safe/test/ui-responsibility.test.ts",
  "plugins/safe/tsconfig.engine.json",
  "plugins/safe/tsconfig.ui.json",
  "plugins/ssh/huhu-plugin.json",
  "plugins/ssh/src/engine/capabilities.ts",
  "plugins/ssh/src/engine/file-bookmarks.ts",
  "plugins/ssh/src/engine/index.ts",
  "plugins/ssh/src/ui/ConnectionWorkspace.tsx",
  "plugins/ssh/src/ui/FileBatch.tsx",
  "plugins/ssh/src/ui/FilePanelDialogs.tsx",
  "plugins/ssh/src/ui/FilePanelView.tsx",
  "plugins/ssh/src/ui/FileTable.tsx",
  "plugins/ssh/src/ui/FileTableDataRow.tsx",
  "plugins/ssh/src/ui/FileWorkspace.tsx",
  "plugins/ssh/src/ui/FilesPanel.tsx",
  "plugins/ssh/src/ui/ForwardingPanel.tsx",
  "plugins/ssh/src/ui/MonitorSidebar.tsx",
  "plugins/ssh/src/ui/RemoteFilePreviewDrawer.tsx",
  "plugins/ssh/src/ui/SftpBookmarksMenu.tsx",
  "plugins/ssh/src/ui/WorkspaceRunView.tsx",
  "plugins/ssh/src/ui/device-preferences.ts",
  "plugins/ssh/src/ui/file-panel-contract.ts",
  "plugins/ssh/src/ui/file-table-window.ts",
  "plugins/ssh/src/ui/files.css",
  "plugins/ssh/test/device-preferences-absent.test.tsx",
  "plugins/ssh/test/file-batch-pointer.test.tsx",
  "plugins/ssh/test/file-bookmarks.engine.test.ts",
  "plugins/ssh/test/file-table-virtual.test.tsx",
  "plugins/ssh/test/file-table-window-lifecycle.test.tsx",
  "plugins/ssh/test/files-panel-owner.test.ts",
  "plugins/ssh/test/files-panel.test.tsx",
  "plugins/ssh/test/floating-menu.test.tsx",
  "plugins/ssh/test/host-sidebar.test.tsx",
  "plugins/ssh/tsconfig.engine.json",
  "plugins/ssh/tsconfig.ui.json",
  "plugins/tasks/src/ui/TaskDetail.tsx",
  "plugins/tasks/src/ui/TaskPages.tsx",
  "plugins/tasks/src/ui/TaskReferenceCreate.tsx",
  "plugins/tasks/src/ui/TaskReferenceRows.tsx",
  "plugins/tasks/src/ui/TaskReminderPlans.tsx",
  "plugins/tasks/src/ui/tasks.css",
  "plugins/tasks/test/service.test.ts",
  "plugins/tasks/test/task-folder-copy.test.ts",
  "plugins/tasks/test/task-folder-views.test.tsx",
  "plugins/tasks/test/task-links.test.tsx",
  "plugins/tasks/test/task-reference-create.test.tsx",
  "plugins/tasks/test/task-reminder-plans.test.tsx",
  "plugins/tasks/tsconfig.engine.json",
  "plugins/tasks/tsconfig.ui.json",
  "plugins/versioning/huhu-plugin.json",
  "plugins/versioning/src/engine/conflicts/conflicts.ts",
  "plugins/versioning/src/engine/conflicts/diff3.ts",
  "plugins/versioning/src/engine/conflicts/session.ts",
  "plugins/versioning/src/engine/descriptors.ts",
  "plugins/versioning/src/engine/history.ts",
  "plugins/versioning/src/engine/index.ts",
  "plugins/versioning/src/engine/repo.ts",
  "plugins/versioning/src/engine/shadow-history-reader.ts",
  "plugins/versioning/src/engine/sync-contract.ts",
  "plugins/versioning/src/engine/sync-merge-candidate.ts",
  "plugins/versioning/src/engine/sync-preview-reader.ts",
  "plugins/versioning/src/engine/sync-push-head.ts",
  "plugins/versioning/src/engine/sync-transport.ts",
  "plugins/versioning/src/engine/sync.ts",
  "plugins/versioning/src/ui/FileHistory.tsx",
  "plugins/versioning/src/ui/useHistoryPages.ts",
  "plugins/versioning/test/conflicts.test.ts",
  "plugins/versioning/test/deferred.ts",
  "plugins/versioning/test/diff3.test.ts",
  "plugins/versioning/test/domain-exposure.engine.test.ts",
  "plugins/versioning/test/history-page.test.ts",
  "plugins/versioning/test/history-pages-ui.test.tsx",
  "plugins/versioning/test/sync-scope-preview-ui.test.tsx",
  "plugins/versioning/test/sync-scope-preview.test.ts",
  "plugins/versioning/test/sync-scope-receive-session.test.ts",
  "plugins/versioning/test/sync.test.ts",
  "plugins/versioning/test/versioning-entry.test.tsx",
  "plugins/versioning/test/workbench-discard.test.ts",
  "plugins/versioning/test/workbench-motion.test.tsx",
  "plugins/versioning/tsconfig.engine.json",
  "plugins/versioning/tsconfig.ui.json",
  "pnpm-lock.yaml",
  "scripts/check-css-classes.mjs",
  "scripts/check-ok-class-collisions.test.mjs",
  "scripts/check-plugin-manifests.mjs",
  "scripts/check-type-project-coverage.mjs",
  "scripts/check-type-project-coverage.test.mjs",
  "scripts/check-ui-authors.mjs",
  "scripts/check-workspace-type-roots.mjs",
  "scripts/homecli-isolated-core.mjs",
  "scripts/manifest-native-dictionary.mjs",
  "scripts/ok-css-build.mjs",
  "scripts/typecheck-supplemental.mjs",
  "scripts/typecheck-supplemental.test.mjs",
  "scripts/ui-author-vendor.test.mjs",
  "scripts/workbench-access-preloads.ts",
  "tests/e2e/agents/homecli-candidate.spec.ts",
  "tests/e2e/agents/homecli-control-ownership.spec.ts",
  "tests/e2e/agents/linux-environment.spec.ts",
  "tests/e2e/helpers/access-skin-receipt.ts",
  "tests/e2e/helpers/external-agent-desktop.ts",
  "tests/e2e/helpers/interactive-terminal-probe.mjs",
  "tests/e2e/helpers/owned-desktop-close.test.ts",
  "tests/e2e/helpers/owned-desktop-close.ts",
  "tests/e2e/helpers/ux-motion-trace.ts",
  "tests/e2e/helpers/ux-motion-wheel.ts",
  "tests/e2e/helpers/versioning-before-action.ts",
  "tests/e2e/knowledge/a23-image-viewer-shared-controls.spec.ts",
  "tests/e2e/knowledge/agents-files.spec.ts",
  "tests/e2e/knowledge/attachment-viewer.spec.ts",
  "tests/e2e/knowledge/comments-persistence.spec.ts",
  "tests/e2e/knowledge/compact-cost.spec.ts",
  "tests/e2e/knowledge/editor-s3-matrix.spec.ts",
  "tests/e2e/knowledge/editor-s3-toolbar.spec.ts",
  "tests/e2e/knowledge/explorer-keyboard.spec.ts",
  "tests/e2e/knowledge/leak.spec.ts",
  "tests/e2e/knowledge/note-timeline.spec.ts",
  "tests/e2e/knowledge/wiki-first-build.spec.ts",
  "tests/e2e/shell.spec.ts",
  "tests/e2e/ssh/client-files.spec.ts",
  "tests/e2e/ssh/file-properties.spec.ts",
  "tests/e2e/ssh/host-records.spec.ts",
  "tests/e2e/ssh/import.spec.ts",
  "tests/e2e/ssh/invited-journey.spec.ts",
  "tests/e2e/ssh/monitoring.spec.ts",
  "tests/e2e/ssh/remaining.spec.ts",
  "tests/e2e/ssh/settings.spec.ts",
  "tests/e2e/ssh/sftp-virtual-table.spec.ts",
  "tests/e2e/ssh/shortcuts.spec.ts",
  "tests/e2e/ssh/trust.spec.ts",
  "tests/e2e/workflows/a09-screen-pairs.spec.ts",
  "tests/e2e/workflows/archives-tabs.spec.ts",
  "tests/e2e/workflows/automation-center.spec.ts",
  "tests/e2e/workflows/dashboard-appearance-package.spec.ts",
  "tests/e2e/workflows/editor-deferred-owner-styles.spec.ts",
  "tests/e2e/workflows/gateway-availability.spec.ts",
  "tests/e2e/workflows/git-discard-worktree.spec.ts",
  "tests/e2e/workflows/home-route-style-first-use.spec.ts",
  "tests/e2e/workflows/ledger.spec.ts",
  "tests/e2e/workflows/mcp-aggregation.spec.ts",
  "tests/e2e/workflows/notes-first-catalog.spec.ts",
  "tests/e2e/workflows/notes-knowledge-view-first-use.spec.ts",
  "tests/e2e/workflows/notes-math-style-first-use.spec.ts",
  "tests/e2e/workflows/notes-raw-mdx-first-use.spec.ts",
  "tests/e2e/workflows/notes-source-mode-first-use.spec.ts",
  "tests/e2e/workflows/notification-island.spec.ts",
  "tests/e2e/workflows/plugin-cold-start.spec.ts",
  "tests/e2e/workflows/recovery-startup.spec.ts",
  "tests/e2e/workflows/ssh-workspaces.spec.ts",
  "tests/e2e/workflows/system-page-style-first-use.spec.ts",
  "tests/e2e/workflows/t3-ui-06-modules.spec.ts",
  "tests/e2e/workflows/task-journey.spec.ts",
  "tests/e2e/workflows/task-reference-create.spec.ts",
  "tests/e2e/workflows/tasks-completed-many-dates.spec.ts",
  "tests/e2e/workflows/tasks-layout.spec.ts",
  "tests/e2e/workflows/ui09-calendar-targets.spec.ts",
  "tests/e2e/workflows/ui09-focus-token.spec.ts",
  "tests/e2e/workflows/ui09-touch-targets.spec.ts",
  "tests/e2e/workflows/versioning-explicit-scope.spec.ts",
  "tests/e2e/workflows/versioning-ux11.spec.ts",
  "tests/e2e/workflows/web-h5-loopback.spec.ts",
  "tests/fixtures/automation-action/extension/main.mjs",
  "tests/fixtures/mcp-stdio.cjs",
  "tests/perf/mixed-protocol.ts",
  "tests/perf/process-tree-sample.ts",
  "tests/perf/process-tree-windows.test.ts",
  "tests/perf/scale-baseline-run.mjs",
  "tests/perf/vitest.config.ts",
  "tests/visual/a09-matrix.spec.ts",
  "tests/visual/snapshot.ts",
  "tsconfig.json"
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
  ],
  "0e9f8b3e0af63cb77b2c8366f1148879510a4c38": [
    "docs/upstream/ok-parity/vendor-replay.json",
    "docs/upstream/ok-parity/vendor-replay.patch.gz",
    "packages/editor/src/vendor/open-knowledge/PATCHES.md",
    "docs/upstream/ok-parity/source-file-catalog.jsonl.gz"
  ],
  "96256dd304579abbe4c8c41dfd9a006eff550ccf": [
    "docs/upstream/ok-parity/source-file-catalog.jsonl.gz",
    "docs/upstream/ok-parity/vendor-replay.json",
    "docs/upstream/ok-parity/vendor-replay.patch.gz",
    "packages/editor/src/vendor/open-knowledge/PATCHES.md",
    "packages/editor/tsconfig.host.json"
  ],
  "6888d749d3d8b50eb8783400dff6622370fbcdf8": [
    "packages/editor/src/vendor/open-knowledge/PATCHES.md"
  ]
};
const a14OwnerSupersessions = {
  "3df23210c245957d5c967714766e163bb9550a52:packages/contracts/src/git-history/read.ts": {
    "originalBlob": "965978f12e4df0c28b45ae4c1dd7b601afb66dbd",
    "laterOwner": "48abf3f98d3a59a2f38653d417209796c248bc9f",
    "finalBlob": "56ab6af1057ee742675debc3f1f151371a71d110"
  },
  "252ad57eb55b5e213b71d4af12637c10596f91cf:plugins/notes/src/ui/documents/NoteEditorSurface.tsx": {
    "originalBlob": "7a72522a7a65c922e7e97cac2021b13b539db79c",
    "laterOwner": "8e81adffe6ffa129f05490c14dd320c744688f00",
    "finalBlob": "1b9aa0f6b59662153842f75dbab01c3c95ee30aa"
  },
  "252ad57eb55b5e213b71d4af12637c10596f91cf:packages/editor/src/host/editor-language-notice.tsx": {
    "originalBlob": "43d4691c281846e9142521c94f32b71302a40896",
    "laterOwner": "d5d9ec15dabe69d6cbd45e85b8c88af2090e744b",
    "finalBlob": "f47cb5cb4bd713c3da7a69f83acf1719b04c7ad6"
  },
  "744b4b344fe17301a4921832a7de37ea4c0457c3:apps/desktop/test/fixtures/editor-lint-graph.mjs": {
    "originalBlob": "069e69da8985c43069bead001b7c12ad648c5261",
    "laterOwner": "98b15b1646465a6c1d17c203a4d566232a3431d2",
    "finalBlob": "f65a8db1ddeb338e7956047574072ab792825342"
  },
  "95b1321b19dd8bc7414052a0e2d6ddad48b2c458:docs/upstream/ok-parity/vendor-replay.json": {
    "laterOwner": "cd7ff71ccd491c6284126cc6c6272c4a3494a7a4",
    "originalBlob": "ac05fa9547df02e453f23044deb9d0e5bcea0cc5",
    "finalBlob": "09cd36453430825d5692975feb41c441faed0c01"
  },
  "95b1321b19dd8bc7414052a0e2d6ddad48b2c458:docs/upstream/ok-parity/vendor-replay.patch.gz": {
    "laterOwner": "cd7ff71ccd491c6284126cc6c6272c4a3494a7a4",
    "originalBlob": "20e034ac804a66f1e7d0dc3945c5c807ddb4448d",
    "finalBlob": "59d0ea4e7e3a4542a516205490314a7a5407ebdf"
  },
  "95b1321b19dd8bc7414052a0e2d6ddad48b2c458:packages/editor/src/vendor/open-knowledge/PATCHES.md": {
    "laterOwner": "e37f61b75c3beecea0842cf9778c891a48e62af1",
    "originalBlob": "50a4a0248575deefb96e33f437515d67c0234a6f",
    "finalBlob": "8470f9bdcbfb1227140fb6202acf2a9f9c8b71a7"
  },
  "5e175edefc4373d5c44ad8c13902386a1cfbdfd3:docs/upstream/ok-parity/source-file-catalog.jsonl.gz": {
    "laterOwner": "cd7ff71ccd491c6284126cc6c6272c4a3494a7a4",
    "originalBlob": "cd6f859f6b08a0bd91a15412e2b104fc913ede7b",
    "finalBlob": "d17643a26801073a16a2199468680110b7d678a2"
  },
  "5e175edefc4373d5c44ad8c13902386a1cfbdfd3:packages/editor/src/vendor/open-knowledge/app/src/components/FileTree.tsx": {
    "originalBlob": "a581a706df212e085047009c50debc9e06d6600f",
    "laterOwner": "88c33c03c34cc5951059bafa69646bfd7ac75bbb",
    "finalBlob": "1ae2d97d222ab94b14126941e83d353f7c8696ed"
  },
  "c8c7a58b59995e49fa96bb84e139ed59a28b03ca:packages/workbench/src/notifications/NotificationList.tsx": {
    "originalBlob": "c4e1474476b66432532327388af0413401cdc1f7",
    "laterOwner": "9c46253820ac1d09bfc69cafbb415732efbb4ab0",
    "finalBlob": "4b8994a720afa6cdd76e76ae537baee72d6309c0"
  },
  "c8c7a58b59995e49fa96bb84e139ed59a28b03ca:packages/workbench/src/notifications/NotificationPanel.tsx": {
    "originalBlob": "5a932bbaec6765ab63a2034613f31cd2f6dff2d2",
    "laterOwner": "9c46253820ac1d09bfc69cafbb415732efbb4ab0",
    "finalBlob": "1abd8a6c825bdaec4f83a1d58280800fdab0257e"
  },
  "c8c7a58b59995e49fa96bb84e139ed59a28b03ca:packages/workbench/src/notifications/notification-list.css": {
    "originalBlob": "29a55d8b595583ed5c45c666ffeb853a4c7710f8",
    "laterOwner": "9c46253820ac1d09bfc69cafbb415732efbb4ab0",
    "finalBlob": "958b9b3ed99851571e5058e07abfa66f27ba1cb5"
  },
  "d1605cc4a823ca3cd6da05a49d980b121216bb72:packages/editor/test/fixtures/preview-edit-ownership.mjs": {
    "originalBlob": "77b5f9410e90a65dc914252266edf1827d9a2bf7",
    "laterOwner": "b62b26ec4b26b6ab17689065ba5b96c5349b25e0",
    "finalBlob": "588774c982c2e5328762aec143e9297fcd69cba4"
  },
  "d1605cc4a823ca3cd6da05a49d980b121216bb72:packages/editor/test/node-property-panel-intent.test.tsx": {
    "originalBlob": "39d9ae1c47eee6658a4c0c092a67f8a29a7bf28e",
    "laterOwner": "ac9f2d245a048c9b1faa739892d5a21cc03c6da0",
    "finalBlob": "e39970cd725d45d197f3083242488c3c790c59dd"
  },
  "484ea1896a752a576f83e73b0296bf2e5b0d94b8:tests/e2e/workflows/notes-source-mode-first-use.spec.ts": {
    "laterOwner": "cd7ff71ccd491c6284126cc6c6272c4a3494a7a4",
    "originalBlob": "0c34c5625a8a95b15c4185b00d8069c6b0b50756",
    "finalBlob": "69a62fb9c6237e36b10ab7fa5bf2d047c66a3464"
  },
  "b60854b59ff53547856e171863fc104146a04a8a:packages/editor/src/vendor/open-knowledge/app/src/editor/components/CodePreviewEditModal.tsx": {
    "laterOwner": "e37f61b75c3beecea0842cf9778c891a48e62af1",
    "originalBlob": "b3a41fc1dcc4f014348bdd2624e463926e4023cc",
    "finalBlob": "e8d87e77b5df0f91bbc6364132919588e68b72a7"
  },
  "b60854b59ff53547856e171863fc104146a04a8a:packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/CodeBlockView.tsx": {
    "originalBlob": "8cbac2a4b17cbdbb167cb0a8e793e63e07b5b321",
    "laterOwner": "88c33c03c34cc5951059bafa69646bfd7ac75bbb",
    "finalBlob": "8aa4fec0e1feaee5a2c4c349b318a2311525ac9f"
  },
  "1f0d8fd1231f77025595727e1dca1989f6340202:packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/JsxComponentView.tsx": {
    "originalBlob": "68a182d01a304504325709d1983ddea5511c7605",
    "laterOwner": "88c33c03c34cc5951059bafa69646bfd7ac75bbb",
    "finalBlob": "7909f2a05dc3339e5bfd83cd46d79d77c45faa76"
  },
  "1f0d8fd1231f77025595727e1dca1989f6340202:packages/editor/src/vendor/open-knowledge/app/src/editor/components/NodePropertyPanel.tsx": {
    "originalBlob": "c885d28b55e69c4379806f61ff850a97e2db2763",
    "laterOwner": "d5d9ec15dabe69d6cbd45e85b8c88af2090e744b",
    "finalBlob": "a72d237804cfcc18eb4c8e5b963223bf292e52b9"
  },
  "1f0d8fd1231f77025595727e1dca1989f6340202:packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/JsxInlineView.tsx": {
    "originalBlob": "1155c0d2230a6c1214bd1c5ef980b166cfd96f24",
    "laterOwner": "88c33c03c34cc5951059bafa69646bfd7ac75bbb",
    "finalBlob": "8f7d532183c64a04b4e64feb24f5295bc2212291"
  },
  "75da2d40a586ae0342c6b7c8ebe614194f21b59a:packages/editor/test/fixtures/source-view-ownership.mjs": {
    "originalBlob": "8c034b7ffe045dc24b61184d2dd3c2910f151e7a",
    "laterOwner": "b62b26ec4b26b6ab17689065ba5b96c5349b25e0",
    "finalBlob": "69af14daa788bbc404be1b6ac6ca6491a67eaf0c"
  },
  "75da2d40a586ae0342c6b7c8ebe614194f21b59a:packages/editor/test/source-view-ownership.test.ts": {
    "originalBlob": "bb62662e14b391901bb56a6c80dba41ef2b30c1f",
    "laterOwner": "b1b07261c1f4a4604c5506b99d6e164707f7650d",
    "finalBlob": "d01c307bba8f3849a50c23771af510bc5801e809"
  },
  "4f2baf8bd1d17f95bad88d5fde75d8a8ae0bf2d6:packages/editor/src/rich/RichMarkdownEditor.tsx": {
    "laterOwner": "cd7ff71ccd491c6284126cc6c6272c4a3494a7a4",
    "originalBlob": "230a66eebff224799b282ab84785dc44f73b0715",
    "finalBlob": "8e6938c0dfacd51004671d79cfcdc21710d0ec46"
  },
  "3ed817fa7ff120d711920d3310c329e7af034525:packages/editor/src/rich/index.ts": {
    "laterOwner": "59c2e70e2d7641f1bb6e74ac58de2ad184908618",
    "originalBlob": "3ae2e15f17b4dee9a4dda4dd2e35b63635729b15",
    "finalBlob": "6c556111bf72db0eca0d6edbf34a3c5e0797b51c"
  },
  "3ed817fa7ff120d711920d3310c329e7af034525:plugins/notes/src/ui/NoteDocument.tsx": {
    "originalBlob": "88705841ebfc45793e8ab38d8a4976d588540e8e",
    "laterOwner": "8e81adffe6ffa129f05490c14dd320c744688f00",
    "finalBlob": "bce5f1cbaae10de758dcd1b01376d0a520e77f69"
  },
  "bef6cc935638b2e7b6c39fe508d024bee58cf5bd:packages/editor/src/rich/rich.d.ts": {
    "originalBlob": "9a07a32969544a935b4b013d1c88e19e207d006e",
    "laterOwner": "8e81adffe6ffa129f05490c14dd320c744688f00",
    "finalBlob": "8d6723d894c7c508e64621fdd0be89681589a6e2"
  },
  "8a403e41d1bda905931581935b9c71a59717590c:apps/desktop/test/fixtures/hosted-catalog-ownership.mjs": {
    "originalBlob": "940f83779541a9a1a36ef332c0e11d9363156c80",
    "laterOwner": "dc06dd942a9fd143185dfdfc7c11bb04c7067065",
    "finalBlob": "387aeb039a6cbaae7bd5493a629f0862522071a9"
  },
  "8a403e41d1bda905931581935b9c71a59717590c:apps/desktop/test/fixtures/hosted-catalog-runtime.mjs": {
    "originalBlob": "0a66e7022a4eaea53f05187655dd78e2b98a1619",
    "laterOwner": "dc06dd942a9fd143185dfdfc7c11bb04c7067065",
    "finalBlob": "ed2faf7ff1c3aeaf37a28e9a5ef00f5f1c29be18"
  },
  "8a403e41d1bda905931581935b9c71a59717590c:packages/editor/test/hosted-editor-language.test.tsx": {
    "originalBlob": "feb3e4b9eac6ed20f93bdf0c980db8185d049683",
    "laterOwner": "ac9f2d245a048c9b1faa739892d5a21cc03c6da0",
    "finalBlob": "8ed4f755589e37c4564f96a1c2b65fffa40a6fcc"
  },
  "c652bb072802bb85b4851fed3ff38c91386488d3:packages/editor/test/fixtures/source-overlay-ownership.mjs": {
    "originalBlob": "214191eb0007b3a9beaa57ae223b4fbb2c87a697",
    "laterOwner": "b62b26ec4b26b6ab17689065ba5b96c5349b25e0",
    "finalBlob": "f23f2e604125bd55361cc8ea1aa1744c0397a02b"
  },
  "0e9f8b3e0af63cb77b2c8366f1148879510a4c38:docs/upstream/ok-parity/vendor-replay.json": {
    "laterOwner": "cd7ff71ccd491c6284126cc6c6272c4a3494a7a4",
    "originalBlob": "4111e71d27033bc7e34ae127b955f6e619a0c4a4",
    "finalBlob": "09cd36453430825d5692975feb41c441faed0c01"
  },
  "0e9f8b3e0af63cb77b2c8366f1148879510a4c38:docs/upstream/ok-parity/vendor-replay.patch.gz": {
    "laterOwner": "cd7ff71ccd491c6284126cc6c6272c4a3494a7a4",
    "originalBlob": "62f5bc5034430641084016354637dac8298eab97",
    "finalBlob": "59d0ea4e7e3a4542a516205490314a7a5407ebdf"
  },
  "0e9f8b3e0af63cb77b2c8366f1148879510a4c38:packages/editor/src/vendor/open-knowledge/PATCHES.md": {
    "laterOwner": "e37f61b75c3beecea0842cf9778c891a48e62af1",
    "originalBlob": "a9f55a4ee291962a6868731d2d27c84c47b82df0",
    "finalBlob": "8470f9bdcbfb1227140fb6202acf2a9f9c8b71a7"
  },
  "0e9f8b3e0af63cb77b2c8366f1148879510a4c38:docs/upstream/ok-parity/source-file-catalog.jsonl.gz": {
    "laterOwner": "cd7ff71ccd491c6284126cc6c6272c4a3494a7a4",
    "originalBlob": "d102b7b57ca44af3f4f113957528e1a60eb2fd1f",
    "finalBlob": "d17643a26801073a16a2199468680110b7d678a2"
  },
  "96256dd304579abbe4c8c41dfd9a006eff550ccf:docs/upstream/ok-parity/source-file-catalog.jsonl.gz": {
    "laterOwner": "cd7ff71ccd491c6284126cc6c6272c4a3494a7a4",
    "originalBlob": "d102b7b57ca44af3f4f113957528e1a60eb2fd1f",
    "finalBlob": "d17643a26801073a16a2199468680110b7d678a2"
  },
  "96256dd304579abbe4c8c41dfd9a006eff550ccf:docs/upstream/ok-parity/vendor-replay.json": {
    "laterOwner": "cd7ff71ccd491c6284126cc6c6272c4a3494a7a4",
    "originalBlob": "4111e71d27033bc7e34ae127b955f6e619a0c4a4",
    "finalBlob": "09cd36453430825d5692975feb41c441faed0c01"
  },
  "96256dd304579abbe4c8c41dfd9a006eff550ccf:docs/upstream/ok-parity/vendor-replay.patch.gz": {
    "laterOwner": "cd7ff71ccd491c6284126cc6c6272c4a3494a7a4",
    "originalBlob": "62f5bc5034430641084016354637dac8298eab97",
    "finalBlob": "59d0ea4e7e3a4542a516205490314a7a5407ebdf"
  },
  "96256dd304579abbe4c8c41dfd9a006eff550ccf:packages/editor/src/vendor/open-knowledge/PATCHES.md": {
    "laterOwner": "e37f61b75c3beecea0842cf9778c891a48e62af1",
    "originalBlob": "a9f55a4ee291962a6868731d2d27c84c47b82df0",
    "finalBlob": "8470f9bdcbfb1227140fb6202acf2a9f9c8b71a7"
  },
  "96256dd304579abbe4c8c41dfd9a006eff550ccf:packages/editor/tsconfig.host.json": {
    "originalBlob": "756a433427a1b9ab7ab4e6d65603d702a6cda1cc",
    "laterOwner": "b35fc96ea062927308a46410d34b80acd897e225",
    "finalBlob": "5437b749541fc7c5b513e0c7d81172467dd64e6a"
  },
  "6888d749d3d8b50eb8783400dff6622370fbcdf8:packages/editor/src/vendor/open-knowledge/PATCHES.md": {
    "laterOwner": "e37f61b75c3beecea0842cf9778c891a48e62af1",
    "originalBlob": "eb1afbfb0920c2076202348ae3013bddb5a3f686",
    "finalBlob": "8470f9bdcbfb1227140fb6202acf2a9f9c8b71a7"
  }
};
const a14CurrentOwners = {
  "96256dd304579abbe4c8c41dfd9a006eff550ccf": [
    "packages/editor/build/typecheck-projects.test.mjs",
    "packages/editor/src/rich/EditorAssetMenu.tsx",
    "packages/editor/src/vendor/open-knowledge/app/src/editor/components/DocumentAutocomplete.tsx",
    "packages/editor/src/vendor/open-knowledge/app/src/editor/components/SrcAutocomplete.dom.test.tsx",
    "packages/editor/src/vendor/open-knowledge/app/src/editor/composer-mention/composer-mention.test.ts",
    "packages/editor/src/vendor/open-knowledge/app/src/editor/composer-mention/composer-mention.ts",
    "packages/editor/src/vendor/open-knowledge/app/src/editor/composer-mention/mention-rank-slow.dom.test.tsx",
    "packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/suggestion-atomicity.dom.test.tsx",
    "packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/suggestion-ime-triggers.dom.test.tsx",
    "packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/use-headings.ts",
    "packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-cold-owner.dom.test.ts",
    "packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-data.ts",
    "packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-defaults.ts",
    "packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-demand-lifecycle.test.ts",
    "packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-items.ts",
    "packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-rank-demand.ts",
    "packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-ranking.ts",
    "packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-suggestion-plugin.ts",
    "packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-suggestion.test.ts",
    "packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-suggestion.ts",
    "packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link.ts",
    "packages/editor/src/vendor/open-knowledge/app/src/editor/plugins/wiki-link-completion-demand.dom.test.ts",
    "packages/editor/src/vendor/open-knowledge/app/src/editor/plugins/wiki-link-source.destination.test.ts",
    "packages/editor/src/vendor/open-knowledge/app/src/editor/plugins/wiki-link-source.ts",
    "packages/editor/tsconfig.json"
  ],
  "3a8499e6e54dcfe4f0a897351a4827644d2a2311": [
    "apps/desktop/test/renderer-style-slot-order.test.ts",
    "apps/desktop/test/retired-renderer-css.test.ts",
    "packages/ui/src/styles/components/content-controls.css",
    "packages/ui/src/styles/components/workspace-separators.css",
    "packages/ui/src/styles/index.css",
    "packages/ui/src/styles/style-parts/workbench-workspace-page-content.css",
    "packages/ui/test/access-style-topology.test.ts",
    "tests/e2e/helpers/access-skin-receipt.ts"
  ],
  "f59bad2538179924dcf0b205696da1465f0e56a6": [
    "plugins/notes/src/ui/NotesModule.tsx",
    "plugins/notes/src/ui/archives/ArchiveBodyEditor.tsx",
    "plugins/notes/src/ui/archives/ArchiveBrowser.tsx",
    "plugins/notes/src/ui/archives/ArchiveRecordFields.tsx",
    "plugins/notes/src/ui/archives/ArchiveTypeCollection.tsx",
    "plugins/notes/src/ui/archives/ArchivesHome.tsx",
    "plugins/notes/src/ui/archives/ArchivesViews.tsx",
    "plugins/notes/src/ui/archives/archive-view-lifecycle.ts",
    "plugins/notes/test/archive-browser.test.tsx",
    "plugins/notes/test/archive-directory.test.ts",
    "plugins/notes/test/archive-type-editor.test.tsx",
    "plugins/notes/test/archives.test.ts"
  ],
  "cd7ff71ccd491c6284126cc6c6272c4a3494a7a4": [
    "docs/upstream/ok-parity/source-file-catalog.jsonl.gz",
    "docs/upstream/ok-parity/vendor-replay.json",
    "docs/upstream/ok-parity/vendor-replay.patch.gz",
    "packages/editor/src/rich/RichMarkdownEditor.tsx",
    "packages/editor/test/editor-navigation-event-ownership.test.ts",
    "packages/editor/test/hosted-property-row-demand-ownership.test.ts",
    "tests/e2e/workflows/notes-source-mode-first-use.spec.ts"
  ],
  "e37f61b75c3beecea0842cf9778c891a48e62af1": [
    "packages/editor/build/ok-scope-plugin.mjs",
    "packages/editor/src/ok/ok-globals.css",
    "packages/editor/src/vendor/open-knowledge/PATCHES.md",
    "packages/editor/src/vendor/open-knowledge/app/src/components/OkBlob.tsx",
    "packages/editor/src/vendor/open-knowledge/app/src/components/ok-blob.css",
    "packages/editor/src/vendor/open-knowledge/app/src/editor/components/CodeMirrorPropInput.tsx",
    "packages/editor/src/vendor/open-knowledge/app/src/editor/components/CodePreviewEditModal.tsx",
    "packages/editor/src/vendor/open-knowledge/app/src/editor/components/code-input-overlays.css",
    "packages/editor/src/vendor/open-knowledge/app/src/globals.css"
  ],
  "6888d749d3d8b50eb8783400dff6622370fbcdf8": [
    "packages/editor/src/vendor/open-knowledge/app/src/cmd-f.css",
    "packages/editor/src/vendor/open-knowledge/app/src/components/PageHeaderWidgets.tsx",
    "packages/editor/src/vendor/open-knowledge/app/src/components/emoji-picker-demand-lifecycle.dom.test.tsx",
    "packages/editor/src/vendor/open-knowledge/app/src/components/emoji-picker-demand.tsx",
    "packages/editor/src/vendor/open-knowledge/app/src/components/emoji-picker-owner-demand.dom.test.tsx",
    "packages/editor/src/vendor/open-knowledge/app/src/components/emoji-picker-page-owner-pending.dom.test.tsx",
    "packages/editor/src/vendor/open-knowledge/app/src/components/handoff/ExternalHandoffGate.owner.dom.test.tsx",
    "packages/editor/src/vendor/open-knowledge/app/src/components/handoff/ExternalHandoffGate.tsx",
    "packages/editor/src/vendor/open-knowledge/app/src/components/settings/AgentConnectionDialogs.tsx",
    "packages/editor/src/vendor/open-knowledge/app/src/components/settings/agent-connection-dialog-model.ts",
    "packages/editor/src/vendor/open-knowledge/app/src/editor/components/EmojiInsertPopover.tsx",
    "packages/editor/test/source-view-ownership.test.ts",
    "scripts/check-ok-class-collisions.test.mjs",
    "scripts/check-ui-authors.mjs",
    "scripts/ok-css-build.mjs",
    "scripts/ui-author-vendor.test.mjs"
  ],
  "1cc249bbd8e16dee98162e8acea29e1321d959dc": [
    "packages/editor/src/vendor/open-knowledge/app/src/components/LinksPanel.tsx",
    "packages/editor/src/vendor/open-knowledge/app/src/components/OutlinePanel.tsx",
    "packages/editor/src/vendor/open-knowledge/app/src/components/ProblemsPanel.tsx",
    "packages/editor/src/vendor/open-knowledge/app/src/editor/SourceEditor.tsx",
    "packages/editor/src/vendor/open-knowledge/app/src/editor/TiptapEditor.tsx",
    "packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/markdown-lint-decorations.ts",
    "packages/editor/src/vendor/open-knowledge/app/src/editor/navigation-event-contract.ts",
    "packages/editor/src/vendor/open-knowledge/app/src/editor/source-editor-navigation.ts"
  ],
  "c33471e01bdcbe307ce84d62d1ce1b27adc70122": [
    "packages/editor/src/vendor/open-knowledge/core/src/markdown/fixtures/perf/generate.ts"
  ],
  "59c2e70e2d7641f1bb6e74ac58de2ad184908618": [
    "packages/editor/src/rich/index.ts",
    "packages/editor/src/vendor/open-knowledge/app/src/components/DeferredPropertyPanel.tsx",
    "packages/editor/src/vendor/open-knowledge/app/src/components/FrontmatterRow.tsx",
    "packages/editor/src/vendor/open-knowledge/app/src/components/PropertyAddFooter.tsx",
    "packages/editor/src/vendor/open-knowledge/app/src/components/PropertyPanel.tsx",
    "packages/editor/src/vendor/open-knowledge/app/src/components/PropertyPanelController.tsx",
    "packages/editor/src/vendor/open-knowledge/app/src/components/PropertyPanelRows.tsx",
    "packages/editor/src/vendor/open-knowledge/app/src/components/PropertyWidgets.tsx",
    "packages/editor/src/vendor/open-knowledge/app/src/components/ReadonlyPropertyPanel.tsx",
    "packages/editor/src/vendor/open-knowledge/app/src/components/ReadonlyPropertyPanelController.tsx",
    "packages/editor/src/vendor/open-knowledge/app/src/components/ReadonlyPropertyRows.tsx",
    "packages/editor/src/vendor/open-knowledge/app/src/components/hosted-property-row-demand.dom.test.tsx",
    "packages/editor/src/vendor/open-knowledge/app/src/components/property-rows-contract.ts",
    "packages/editor/src/vendor/open-knowledge/app/src/components/property-value-model.ts"
  ],
  "534f2c1ce20ceb028af1c7039d23d8d2affe913e": [
    "packages/editor/test/deferred-editor-owner-css.test.ts",
    "tests/e2e/workflows/editor-deferred-owner-styles.spec.ts"
  ]
};
const a14OriginalCaseNames = [{"file":"apps/desktop/test/a14-first-use-host-ownership.test.ts","name":"notes-first-catalog selects the real isolated desktop launch and the owned natural close for each fixture"},{"file":"apps/desktop/test/a14-first-use-host-ownership.test.ts","name":"notes-knowledge-view-first-use selects the real isolated desktop launch and the owned natural close for each fixture"},{"file":"apps/desktop/test/a14-first-use-host-ownership.test.ts","name":"notes-math-style-first-use selects the real isolated desktop launch and the owned natural close for each fixture"},{"file":"apps/desktop/test/a14-first-use-host-ownership.test.ts","name":"notes-source-mode-first-use selects the real isolated desktop launch and the owned natural close for each fixture"},{"file":"apps/desktop/test/a14-first-use-host-ownership.test.ts","name":"system-page-style-first-use selects the real isolated desktop launch and the owned natural close for each fixture"},{"file":"apps/desktop/test/a14-first-use-host-ownership.test.ts","name":"the independent no-Vault and restore sample still launches twice with one actual profile and no pinned Vault"},{"file":"apps/desktop/test/editor-lint-runtime.test.ts","name":"local editor validation uses only the selected real engines keeps ordinary source editing and synchronous property metadata independent of all three validators"},{"file":"apps/desktop/test/editor-lint-runtime.test.ts","name":"local editor validation uses only the selected real engines reports an unavailable selected backend and still runs subsequent configured validators"},{"file":"apps/desktop/test/editor-lint-runtime.test.ts","name":"local editor validation uses only the selected real engines retains the synchronous full API fix, without turning the public result into a Promise"},{"file":"apps/desktop/test/editor-lint-runtime.test.ts","name":"local editor validation uses only the selected real engines validates the first all document, including precise fixes, then reuses its backend"},{"file":"apps/desktop/test/editor-lint-runtime.test.ts","name":"local editor validation uses only the selected real engines validates the first front document, including precise fixes, then reuses its backend"},{"file":"apps/desktop/test/editor-lint-runtime.test.ts","name":"local editor validation uses only the selected real engines validates the first markdown document, including precise fixes, then reuses its backend"},{"file":"apps/desktop/test/editor-lint-runtime.test.ts","name":"local editor validation uses only the selected real engines validates the first modern document, including precise fixes, then reuses its backend"},{"file":"apps/desktop/test/editor-lint-runtime.test.ts","name":"local editor validation uses only the selected real engines validates the first okf document, including precise fixes, then reuses its backend"},{"file":"apps/desktop/test/home-plugin-style-owners.test.ts","name":"real Home widget renderers own their private rules and do not acquire either entire plugin stylesheet"},{"file":"apps/desktop/test/math-renderer-assets.test.ts","name":"both real existing async formula renderers load the CSS facade, without intercepting its package import"},{"file":"apps/desktop/test/math-renderer-assets.test.ts","name":"ordinary editor CSS does not unconditionally charge the formula typesetter"},{"file":"apps/desktop/test/owned-desktop-close.test.ts","name":"仍活跃的本次真实root超时保持失败，不自行发送信号"},{"file":"apps/desktop/test/owned-desktop-close.test.ts","name":"另一独立普通夹具不属于本次启动子链，不能阻碍或被关闭"},{"file":"apps/desktop/test/owned-desktop-close.test.ts","name":"已知仍活跃的夹具线程缺少子链文件，不能被当作真实空子链"},{"file":"apps/desktop/test/owned-desktop-close.test.ts","name":"真实新子进程的当前已知父身份核验后才纳入指标登记"},{"file":"apps/desktop/test/owned-desktop-close.test.ts","name":"等待本次启动真实root和其已证实的子进程自然结束"},{"file":"apps/desktop/test/renderer-first-paint.test.ts","name":"external classic first-paint applies the same runtime rules: { cache: 'not valid JSON', dark: true, reduced: false }"},{"file":"apps/desktop/test/renderer-first-paint.test.ts","name":"external classic first-paint applies the same runtime rules: { cache: '{\"theme\":\"obsolete\",\"mode\":\"wrong\",\"density\":\"invalid\",\"fontSize\":99}', dark: false, reduced: false }"},{"file":"apps/desktop/test/renderer-first-paint.test.ts","name":"external classic first-paint applies the same runtime rules: { cache: '{\"theme\":\"vercel\",\"mode\":\"system\",\"motion\":\"standard\",\"density\":\"touch\",\"fontSize\":17,\"navWidth\":270}', dark: true, reduced: true }"},{"file":"apps/desktop/test/renderer-first-paint.test.ts","name":"external classic first-paint applies the same runtime rules: { cache: undefined, dark: false, reduced: true }"},{"file":"apps/desktop/test/renderer-style-slot-order.test.ts","name":"Vite puts the real compiled appearance before named style slots in both production HTML projections"},{"file":"apps/desktop/test/resource-tree-feedback-link.test.ts","name":"the actual Vite linker retains the same public owners through a workspace symlink or Windows junction"},{"file":"apps/desktop/test/resource-tree-feedback-link.test.ts","name":"the shared Notes resource-tree entry statically links to its real public feedback provider"},{"file":"apps/desktop/test/workbench-catalog-keyspace.test.ts","name":"a differing key, order, or compiler export keeps the independent complete Chinese catalog"},{"file":"apps/desktop/test/workbench-catalog-keyspace.test.ts","name":"selected Chinese reuses the already required English key space without losing translations or English first paint"},{"file":"apps/desktop/test/workbench-entry-ledger.test.ts","name":"a second page that has already closed invalidates per-window attribution"},{"file":"apps/desktop/test/workbench-entry-ledger.test.ts","name":"custom protocol responses survive absent ResourceTiming without guessing them from CSSOM"},{"file":"apps/desktop/test/workbench-entry-ledger.test.ts","name":"network receipt refuses truncated history, absent document, unknown URL or failed body"},{"file":"apps/desktop/test/workbench-font-assets.test.ts","name":"only the two packaged Fontsource WOFF2 families override Vite's default inlining"},{"file":"apps/desktop/test/workbench-hosted-catalog.test.ts","name":"both real workbench editor hosts can load exactly the selected complete catalog, not English as a hidden dependency of Chinese"},{"file":"apps/desktop/test/workbench-hosted-catalog.test.ts","name":"the hosted real compiler links only the selected full dictionary while standalone English, fallback aliases, amendments and both cold races survive"},{"file":"apps/desktop/test/workbench-theme-css.test.ts","name":"all shipped theme selectors, declaration values, priority and fallback media survive coalescing"},{"file":"apps/desktop/test/workbench-theme-css.test.ts","name":"unknown or potentially overlapping generated cascade stays byte-for-byte unchanged: [data-theme=\"alpha\"] .nested { --field: red; } [data-theme=\"beta\"] { --field: red; }"},{"file":"apps/desktop/test/workbench-theme-css.test.ts","name":"unknown or potentially overlapping generated cascade stays byte-for-byte unchanged: [data-theme=\"alpha\"] { --field: red !important; } [data-theme=\"beta\"] { --field: red; }"},{"file":"apps/desktop/test/workbench-theme-css.test.ts","name":"unknown or potentially overlapping generated cascade stays byte-for-byte unchanged: [data-theme=\"alpha\"] { --field: red; --field: blue; } [data-theme=\"beta\"] { --field: blue; }"},{"file":"apps/desktop/test/workbench-theme-css.test.ts","name":"unknown or potentially overlapping generated cascade stays byte-for-byte unchanged: [data-theme=\"alpha\"] { --field: red; } @media (forced-colors: active) { :root { --field: red; } } [data-theme=\"beta\"] { --field: red; }"},{"file":"apps/desktop/test/workbench-theme-css.test.ts","name":"unknown or potentially overlapping generated cascade stays byte-for-byte unchanged: [data-theme=\"alpha\"] { --field: red; } [data-theme=\"alpha\"][data-mode=\"dark\"] { --field: blue; }"},{"file":"packages/editor/test/hosted-editor-language.test.tsx","name":"never translates an incomplete first surface, honors the latest language and preserves mounted edits on transfer failure"},{"file":"packages/editor/test/node-property-panel-intent.test.tsx","name":"a cached field opened by this same pointer selection stays open; the next trigger still closes it"},{"file":"packages/editor/test/node-property-panel-intent.test.tsx","name":"a delayed escape never opens or steals focus on resolution"},{"file":"packages/editor/test/node-property-panel-intent.test.tsx","name":"a delayed outside never opens or steals focus on resolution"},{"file":"packages/editor/test/node-property-panel-intent.test.tsx","name":"a delayed replaced never opens or steals focus on resolution"},{"file":"packages/editor/test/node-property-panel-intent.test.tsx","name":"a delayed request keeps the editor live; a second node wins without duplicate loading or stale focus"},{"file":"packages/editor/test/node-property-panel-intent.test.tsx","name":"a delayed unmount never opens or steals focus on resolution"},{"file":"packages/editor/test/node-property-panel-intent.test.tsx","name":"node selection on pointerdown and that same Radix trigger click are one intent, not a synthetic close"},{"file":"packages/editor/test/node-property-panel-intent.test.tsx","name":"returning focus to an unrelated previously focused control cancels pending intent"},{"file":"packages/editor/test/node-property-panel-intent.test.tsx","name":"the first real error can be retried or cancelled without counting its status as a property form"},{"file":"packages/editor/test/node-property-panel-intent.test.tsx","name":"the original ProseMirror node and DOM owner must still exist when a delayed panel settles"},{"file":"packages/editor/test/node-property-panel-ownership.test.ts","name":"closed JSX and inline math carry neither the property panel nor its seven-language CodeMirror field"},{"file":"packages/editor/test/preview-edit-ownership.test.ts","name":"both production node views retain exactly one source modal, but neither statically ships it"},{"file":"packages/editor/test/source-overlay-lifetime.test.tsx","name":"independent search and remembered overlays survive replacement, clean old views, and never edit text"},{"file":"packages/editor/test/source-overlay-ownership.test.ts","name":"keeps real source decorations reachable, not in the ordinary rich search/remembered-passage owners"},{"file":"packages/editor/test/source-view-admission.test.tsx","name":"a controlled switch keeps the preceding real representation only for that document"},{"file":"packages/editor/test/source-view-admission.test.tsx","name":"an initially-source document never pretends to be rich, and a genuine failure can retry"},{"file":"packages/editor/test/source-view-admission.test.tsx","name":"even an already loaded source frame waits for the current rich composition to deliver its final input"},{"file":"packages/editor/test/source-view-ownership.test.ts","name":"ships the actual code-mode editor on its own user-requested edge without removing direct source"},{"file":"packages/ui/test/access-style-topology.test.ts","name":"gate and workspace install each canonical stylesheet exactly once, in its original order, with its original layer"},{"file":"packages/ui/test/access-style-topology.test.ts","name":"the authenticated workbench is not a runtime static import while checking a vault or web key"},{"file":"packages/ui/test/date-css-ownership.test.ts","name":"date controls and MonthCalendar own their different CSS; shared touch geometry has one source"},{"file":"packages/ui/test/date-css-ownership.test.ts","name":"no lazy date or automation plan UI is reintroduced through the general workbench/UI barrel"},{"file":"packages/ui/test/date-fields.test.tsx","name":"B2 实时时刻的空闲大读数保留两位小时，但仍使用原可编辑的无障碍段"},{"file":"packages/ui/test/date-fields.test.tsx","name":"F10：React Aria 处理同一元素的全部属性取消"},{"file":"packages/ui/test/date-fields.test.tsx","name":"F10：移除正在过渡的子树主动释放 React Aria 的监听器"},{"file":"packages/ui/test/date-fields.test.tsx","name":"date 日历从属性按钮打开并在 Esc 后回到该按钮"},{"file":"packages/ui/test/date-fields.test.tsx","name":"instant 日历从属性按钮打开并在 Esc 后回到该按钮"},{"file":"packages/ui/test/date-fields.test.tsx","name":"中文日期按年、月、日排列，键入与方向键更新 FormData"},{"file":"packages/ui/test/date-fields.test.tsx","name":"先聚焦对话框的日期编辑段，取消时回到打开按钮"},{"file":"packages/ui/test/date-fields.test.tsx","name":"区间组件保留两个日期，方向键编辑结束日期"},{"file":"packages/ui/test/date-fields.test.tsx","name":"原生对话框内的月历通过键盘选日，Esc 恢复日期按钮焦点"},{"file":"packages/ui/test/date-fields.test.tsx","name":"双月区间日历从 2026-02-03 起两个月网格各自日期完整且不重复"},{"file":"packages/ui/test/date-fields.test.tsx","name":"双月区间日历从 2026-12-16 起两个月网格各自日期完整且不重复"},{"file":"packages/ui/test/date-fields.test.tsx","name":"双月区间日历从 2027-01-10 起两个月网格各自日期完整且不重复"},{"file":"packages/ui/test/date-fields.test.tsx","name":"可清除的区间日历通过弹层清除值并关闭"},{"file":"packages/ui/test/date-fields.test.tsx","name":"夏令时重叠的两次时刻有不同偏移，缺口不能提交"},{"file":"packages/ui/test/date-fields.test.tsx","name":"排期缺少有效的库区时不能编辑，损坏的时刻可重新填写"},{"file":"packages/ui/test/date-fields.test.tsx","name":"提交时本地时刻缺口不会把上一次有效值当成当前输入"},{"file":"packages/ui/test/date-fields.test.tsx","name":"日历合成加载失败后程序重试保留属性，随后可正常键盘选日和切换中英文按钮"},{"file":"packages/ui/test/date-fields.test.tsx","name":"日历滑尺通过已有时区校验处理夏令时缺口，修正后只写入有效时刻"},{"file":"packages/ui/test/date-fields.test.tsx","name":"日期、带精度的 UTC 时刻及带时区的壁钟时间往返"},{"file":"packages/ui/test/date-fields.test.tsx","name":"日记月历在六周网格内跨行移动焦点，翻月和今天留在滚动区外"},{"file":"packages/ui/test/date-fields.test.tsx","name":"时刻滑尺支持吸附、逐分钟编辑和整天的边界，关闭后焦点返回"},{"file":"packages/ui/test/date-fields.test.tsx","name":"英文设备切换库区时重算分段和唯一摘要，保留原时刻"},{"file":"packages/ui/test/date-fields.test.tsx","name":"退出动画内键盘录入闰日后重开月历，显示已提交的二月并恢复焦点"},{"file":"packages/ui/test/date-fields.test.tsx","name":"重复时刻在弹层选择较早或较晚，写回消歧选项且不暴露偏移"},{"file":"packages/ui/test/notes-feature-ownership.test.ts","name":"direct ordinary Notes owns its actual editor and governance; it does not statically execute the wiki, memory, or inspector"},{"file":"packages/ui/test/notes-feature-ownership.test.ts","name":"the ordinary file never ships the panel body styles, but each real first-use owner does"},{"file":"packages/ui/test/style-sheet-architecture.test.ts","name":"a standalone commit graph reaches the master-detail style owner without visiting another module"},{"file":"packages/ui/test/style-sheet-architecture.test.ts","name":"shared UI imports concrete style owners, never the seven former catch-all files"},{"file":"packages/ui/test/style-sheet-architecture.test.ts","name":"terminal workbench styles are owned by ordered feature sheets, not one oversized plugin entry"},{"file":"packages/ui/test/style-sheet-architecture.test.ts","name":"the public shell entry preserves its order but owns no view rules"},{"file":"packages/ui/test/workbench-renderer-style-owners.test.ts","name":"only the actual destination imports the private geometry; the shared chrome and font still load immediately"},{"file":"packages/workbench-app/test/builtin-ui-code-loading.test.tsx","name":"registration and enablement load only metadata, then individual primary renderers are demanded"},{"file":"packages/workbench-app/test/deferred-ui.test.tsx","name":"loaded renderer code is shared, but a revoked/unmounted pane cannot mount its late result"},{"file":"packages/workbench-app/test/deferred-ui.test.tsx","name":"实际加载失败后重试共享导入，不泄漏内部错误或丢失视图参数"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"A05 + A13 回执丢失后真实锁事件、离页重挂与未知状态核对不再发令 (abort)"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"A05 + A13 回执丢失后真实锁事件、离页重挂与未知状态核对不再发令 (closing)"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"A05 + A13 回执丢失后真实锁事件、离页重挂与未知状态核对不再发令 (disconnect)"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"A05 + A13 回执丢失后真实锁事件、离页重挂与未知状态核对不再发令 (epoch)"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"A05 + A13 回执丢失后真实锁事件、离页重挂与未知状态核对不再发令 (inactive)"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"A05 + A13 回执丢失后真实锁事件、离页重挂与未知状态核对不再发令 (late-lock)"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"A05 + A13 回执丢失后真实锁事件、离页重挂与未知状态核对不再发令 (replacement)"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"A05 + A13 回执丢失后真实锁事件、离页重挂与未知状态核对不再发令 (revoke)"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"A05 + A13 回执丢失后真实锁事件、离页重挂与未知状态核对不再发令 (unlocked)"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"A05 + A13 回执丢失后真实锁事件、离页重挂与未知状态核对不再发令 (verify)"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"U01 + A13 同 client 的真实 WS 来源边界取消旧图谱，普通重连不关闭（browser/epoch）"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"U01 + A13 同 client 的真实 WS 来源边界取消旧图谱，普通重连不关闭（browser/policy）"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"U01 + A13 同 client 的真实 WS 来源边界取消旧图谱，普通重连不关闭（desktop/epoch）"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"U01 + A13 同 client 的真实 WS 来源边界取消旧图谱，普通重连不关闭（desktop/policy）"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"习惯勾选或撤销窗口期间仍受保护 delete"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"习惯勾选或撤销窗口期间仍受保护 revoke"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"习惯勾选或撤销窗口期间仍受保护 toggle"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"习惯添加悬而未决时不允许重复写、丢输入或串身份 block"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"习惯添加悬而未决时不允许重复写、丢输入或串身份 newer"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"习惯添加悬而未决时不允许重复写、丢输入或串身份 revoked"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"习惯输入、设置写入和编辑器真实登记共同占满四槽，等待保存时新增的文档阻止离开"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"先输入习惯再预览 hide 并取消，仍须按原键结算"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"先输入习惯再预览 hide-failed 并取消，仍须按原键结算"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"先输入习惯再预览 reset 并取消，仍须按原键结算"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"先输入习惯再预览 reset-failed 并取消，仍须按原键结算"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"完整首页先同意vault退出，后续参与者等待时的新布局草稿使原许可失效"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"完整首页先同意window退出，后续参与者等待时的新布局草稿使原许可失效"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"完整首页未读到原件时拒绝离开，手动核验后恢复 draft"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"完整首页未读到原件时拒绝离开，手动核验后恢复 operation"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"完整首页结束布局编辑后，习惯原输入跨页并经第五页取消、重试只沿用原键"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"搜索 closed 期间撤权，输入、受限结果、弹层与最近记录均不残留"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"搜索 closing 期间撤权，输入、受限结果、弹层与最近记录均不残留"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"搜索 open 期间撤权，输入、受限结果、弹层与最近记录均不残留"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"日记时钟隐藏期间停转，跨日返回后立即校时"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"真实习惯草稿跨页保留，结算选择保存后只写一次"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"真实任务编辑器结算隔离后写并只暂存新任务 detail"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"真实任务编辑器结算隔离后写并只暂存新任务 new"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"真实历史缺口隔离看板及操作号 accepted"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"真实历史缺口隔离看板及操作号 again"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"真实历史缺口隔离看板及操作号 changed"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"真实历史缺口隔离看板及操作号 conflict"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"真实历史缺口隔离看板及操作号 draft"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"真实历史缺口隔离看板及操作号 fallbackConflict"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"真实历史缺口隔离看板及操作号 fallbackEpoch"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"真实历史缺口隔离看板及操作号 fallbackMissing"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"真实历史缺口隔离看板及操作号 fallbackPolicy"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"真实历史缺口隔离看板及操作号 fallbackStale"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"真实历史缺口隔离看板及操作号 invalid"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"真实历史缺口隔离看板及操作号 lost"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"真实历史缺口隔离看板及操作号 offline"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"真实历史缺口隔离看板及操作号 otherVault"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"真实历史缺口隔离看板及操作号 pending"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"真实历史缺口隔离看板及操作号 readOnly"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"真实历史缺口隔离看板及操作号 revoked"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"真实历史缺口隔离看板及操作号 unreadable"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"真实历史缺口隔离看板及操作号 unrecognized"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"真实密码设置 lock 同步销毁表单、Portal 和 5 秒时钟"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"真实密码设置 module 同步销毁表单、Portal 和 5 秒时钟"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"真实密码设置 section 同步销毁表单、Portal 和 5 秒时钟"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"真实概览指标区分启用选择和状态 denied"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"真实概览指标区分启用选择和状态 disabled"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"真实概览指标区分启用选择和状态 ok"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"真实概览指标区分启用选择和状态 unavailable"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"真实看板在 Web online 和断线恢复保留草稿，未知结果核对后沿用原提交键"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"确认 A1、B1 后 A 原地变化，不追写后到正文，重新确认后才提交"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"确认 A1、B1 后 B 原地变化，不追写后到正文，重新确认后才提交"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"等待结算期间撤权，旧保存返回后不执行后续操作或导航"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"首页未结习惯不转交新卡，回到原实例才显示输入"},{"file":"packages/workbench-app/test/renderer-style-slots.test.ts","name":"a foreign base cannot redirect relative styles; Electron keeps the exact protocol and host across document paths"},{"file":"packages/workbench-app/test/renderer-style-slots.test.ts","name":"a re-evaluated renderer and a Vite-replaced link do not install a second copy or resolve a pending sheet early"},{"file":"packages/workbench-app/test/renderer-style-slots.test.ts","name":"admit one ordered stylesheet per immutable source even when later sections are inserted between earlier links"},{"file":"packages/workbench-app/test/renderer-style-slots.test.ts","name":"only a failed link is retried, no foreign origin or changed slot overwrites previously accepted styling"},{"file":"packages/workbench-app/test/renderer-style-slots.test.ts","name":"the static appearance source stays before the slots even when Vite dev inserts it after the authored marker"},{"file":"packages/workbench-app/test/system-motion.test.tsx","name":"Host 设置显示只读原因，可写时沿用本机 CLI 保存的 HTTP 根地址"},{"file":"packages/workbench-app/test/system-motion.test.tsx","name":"J16 全文重建以实际完成回执为准，迟到的取消失败不能覆盖结果"},{"file":"packages/workbench-app/test/system-motion.test.tsx","name":"J16 取消中止请求，迟到的结果不覆盖重试，未连接、已锁定和演示项不画勾"},{"file":"packages/workbench-app/test/system-motion.test.tsx","name":"J16 导出受限不打开保存窗口，取消选择后仍可重试"},{"file":"packages/workbench-app/test/system-motion.test.tsx","name":"J16 通知筛选后只批量处理当前结果，隐藏的已读项不可清除"},{"file":"packages/workbench-app/test/system-motion.test.tsx","name":"MCP原策略仍ready而库读取未返回时，观察到加载并保持禁止写；明确只读不是加载"},{"file":"packages/workbench-app/test/system-motion.test.tsx","name":"SSH、通知灵动岛与工作台导航互斥，Esc 归还焦点且旧弹层无挂载"},{"file":"packages/workbench-app/test/system-motion.test.tsx","name":"从插件返回仍挂载的能力目录时恢复筛选与焦点，后续渲染不抢焦点"},{"file":"packages/workbench-app/test/system-motion.test.tsx","name":"健康中心恢复动作失败时保留检查结果，重试成功后才重新诊断"},{"file":"packages/workbench-app/test/system-motion.test.tsx","name":"全部已读被拒时在岛内显示错误，保留原行并允许重试"},{"file":"packages/workbench-app/test/system-motion.test.tsx","name":"减少动效时成功回执立即移除已读行，刷新尚未完成也不会回弹"},{"file":"packages/workbench-app/test/system-motion.test.tsx","name":"卸载扩展写入期间冻结操作，失败后显示错误并允许重试"},{"file":"packages/workbench-app/test/system-motion.test.tsx","name":"取消 MCP 服务编辑时保留离场表单，重新打开使用新草稿"},{"file":"packages/workbench-app/test/system-motion.test.tsx","name":"插件中心状态可用方向键筛选，发现详情返回原卡片并在减少动效下直接落位"},{"file":"packages/workbench-app/test/system-motion.test.tsx","name":"清已读逐行收缩并保留未读 DOM，回执前刷新=false"},{"file":"packages/workbench-app/test/system-motion.test.tsx","name":"清已读逐行收缩并保留未读 DOM，回执前刷新=true"},{"file":"packages/workbench-app/test/system-motion.test.tsx","name":"清除失败保留已读和未读节点并显示错误，零变化回执也不收缩"},{"file":"packages/workbench-app/test/system-motion.test.tsx","name":"网关主分类与 MCP 标签分别切换，策略筛选 Esc 丢弃选择，应用才刷新结果"},{"file":"packages/workbench-app/test/system-motion.test.tsx","name":"网关授权行通过行尾入口确认撤销，失败和取消保留授权，成功才隐藏"},{"file":"packages/workbench-app/test/system-motion.test.tsx","name":"设置仅保留已访问页的 DOM，减少动效时可即时返回未保存内容"},{"file":"packages/workbench-app/test/system-motion.test.tsx","name":"设置普通动效使用两层 200ms 交叉渐变，减少动效立即回到一层"},{"file":"packages/workbench-app/test/system-motion.test.tsx","name":"通知行打开后读回已读状态，继续复用原按钮"},{"file":"packages/workbench-app/test/system-motion.test.tsx","name":"顶部未读数保留精确名称，展开不写入，按原端点打开提醒"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"同一登录的另一页恢复并换版后按本页末稿退出 before"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"同一登录的另一页恢复并换版后按本页末稿退出 clear"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"同一登录的另一页恢复并换版后按本页末稿退出 corrupt"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"同一登录的另一页恢复并换版后按本页末稿退出 during"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"同一登录的另一页恢复并换版后按本页末稿退出 edited"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"同一登录的另一页恢复并换版后按本页末稿退出 inflight"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"同一登录的另一页恢复并换版后按本页末稿退出 keep"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"同一登录的另一页恢复并换版后按本页末稿退出 lateClear"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"同一登录的另一页恢复并换版后按本页末稿退出 lateQuota"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"同一登录的另一页恢复并换版后按本页末稿退出 otherVersion"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"同一登录的另一页恢复并换版后按本页末稿退出 pendingAccess"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"同一登录的另一页恢复并换版后按本页末稿退出 quota"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"同一登录的另一页恢复并换版后按本页末稿退出 unchanged"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"登录时枚举失败，恢复后先核实未结笔记再退出 dirty"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"登录时枚举失败，恢复后先核实未结笔记再退出 inflight"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"登录时枚举失败，恢复后先核实未结笔记再退出 offline"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"登录时枚举失败，恢复后先核实未结笔记再退出 quota"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"登录枚举失败后无稿，存储恢复时在原页退出 confirm"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"登录枚举失败后无稿，存储恢复时在原页退出 immediate"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"登录枚举失败后无稿，存储恢复时在原页退出 reopen"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"登录枚举失败期间同登录的另一页新写，重试不能收编、清除或部分导出"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"退出 'clear' 顺序 'call' 在 HTTP 确认后同步清除旧树，失败可重试，不等动画和 WS"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"退出 'clear' 顺序 'delete401' 在 HTTP 确认后同步清除旧树，失败可重试，不等动画和 WS"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"退出 'clear' 顺序 'failed' 在 HTTP 确认后同步清除旧树，失败可重试，不等动画和 WS"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"退出 'clear' 顺序 'http' 在 HTTP 确认后同步清除旧树，失败可重试，不等动画和 WS"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"退出 'clear' 顺序 'local' 在 HTTP 确认后同步清除旧树，失败可重试，不等动画和 WS"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"退出 'clear' 顺序 'retry' 在 HTTP 确认后同步清除旧树，失败可重试，不等动画和 WS"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"退出 'clear' 顺序 'storage' 在 HTTP 确认后同步清除旧树，失败可重试，不等动画和 WS"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"退出 'clear' 顺序 'switch' 在 HTTP 确认后同步清除旧树，失败可重试，不等动画和 WS"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"退出 'clear' 顺序 'ws' 在 HTTP 确认后同步清除旧树，失败可重试，不等动画和 WS"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"退出 'export' 顺序 'call' 在 HTTP 确认后同步清除旧树，失败可重试，不等动画和 WS"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"退出 'export' 顺序 'delete401' 在 HTTP 确认后同步清除旧树，失败可重试，不等动画和 WS"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"退出 'export' 顺序 'http' 在 HTTP 确认后同步清除旧树，失败可重试，不等动画和 WS"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"退出 'export' 顺序 'ws' 在 HTTP 确认后同步清除旧树，失败可重试，不等动画和 WS"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"退出 'keep' 顺序 'call' 在 HTTP 确认后同步清除旧树，失败可重试，不等动画和 WS"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"退出 'keep' 顺序 'delete401' 在 HTTP 确认后同步清除旧树，失败可重试，不等动画和 WS"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"退出 'keep' 顺序 'http' 在 HTTP 确认后同步清除旧树，失败可重试，不等动画和 WS"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"退出 'keep' 顺序 'ws' 在 HTTP 确认后同步清除旧树，失败可重试，不等动画和 WS"},{"file":"packages/workbench/src/gateway/SshHostGrants.test.tsx","name":"切换库区只改变失效时刻的显示，跨过授权边界时自动收回管理范围"},{"file":"plugins/automations/test/motion-adoption.test.tsx","name":"保留挂载的自动化中心由来源账本再次打开同一计划时，把真实焦点交还详情标题"},{"file":"plugins/automations/test/motion-adoption.test.tsx","name":"创建弹窗的动作、目标、排期与领域选择器由可见标签精确命名"},{"file":"plugins/automations/test/motion-adoption.test.tsx","name":"删除确认的初始焦点在取消上，且说明删除的是哪个计划"},{"file":"plugins/automations/test/motion-adoption.test.tsx","name":"历史详情使用原发生的时间和结果（completed）"},{"file":"plugins/automations/test/motion-adoption.test.tsx","name":"历史详情使用原发生的时间和结果（failed）"},{"file":"plugins/automations/test/motion-adoption.test.tsx","name":"历史详情使用原发生的时间和结果（skipped）"},{"file":"plugins/automations/test/motion-adoption.test.tsx","name":"历史页原生下拉仅同步文本，按历史或当前计划名筛选而不读每条详情"},{"file":"plugins/automations/test/motion-adoption.test.tsx","name":"原计划或发生不符时不开放结果与重试入口"},{"file":"plugins/automations/test/motion-adoption.test.tsx","name":"固定条件可展开查看执行目标与锁定原因，不披露技术编号"},{"file":"plugins/automations/test/motion-adoption.test.tsx","name":"工作台保留有范围的触发记录，并在同一运行结果里切换执行与计划回执"},{"file":"plugins/automations/test/motion-adoption.test.tsx","name":"批量取消不发请求，确认时跳过修订已变化的计划并分别显示结果"},{"file":"plugins/automations/test/motion-adoption.test.tsx","name":"折起的动作选项收到校验错误后自动展开，聚焦并保留原输入"},{"file":"plugins/automations/test/motion-adoption.test.tsx","name":"整理回执分开表示等待、空材料、失败和提交，只报告本次已提交时间"},{"file":"plugins/automations/test/motion-adoption.test.tsx","name":"新建计划的未编辑离场许可在另一实际参与者等待期间收到新输入后失效（vault）"},{"file":"plugins/automations/test/motion-adoption.test.tsx","name":"新建计划的未编辑离场许可在另一实际参与者等待期间收到新输入后失效（window）"},{"file":"plugins/automations/test/motion-adoption.test.tsx","name":"最近触发复用计划抽屉，返回保留滚动和焦点，只读不可修改"},{"file":"plugins/automations/test/motion-adoption.test.tsx","name":"本页排序保留输入顺序和行标识，未排期和从未触发的计划排在末尾"},{"file":"plugins/automations/test/motion-adoption.test.tsx","name":"来源暂停提交确认时看到的原修订，只读来源没有写入口"},{"file":"plugins/automations/test/motion-adoption.test.tsx","name":"核实和重试各自的原效果，已完成效果和只读详情没有写入口"},{"file":"plugins/automations/test/motion-adoption.test.tsx","name":"目录筛选用独立标签命名；专注注册在 kernel，入口返回 home 并保留原计划"},{"file":"plugins/automations/test/motion-adoption.test.tsx","name":"窄屏打开计划后关闭抽屉，焦点回到原行，目录滚动位置不变"},{"file":"plugins/automations/test/motion-adoption.test.tsx","name":"菜单使用本页同修订权限，立即展示且打开菜单不逐行读取详情"},{"file":"plugins/automations/test/motion-adoption.test.tsx","name":"行操作菜单保留锚点，计划暂停的撤销绑定已获回执的新修订"},{"file":"plugins/automations/test/motion-adoption.test.tsx","name":"计划表的名称、时间、结果与单元格留白都从右侧查看，关闭后保留列表"},{"file":"plugins/automations/test/motion-adoption.test.tsx","name":"采用当前修订后，仅写回本地修改，其他触发方式的必填项不阻止保存（可编辑触发方式）"},{"file":"plugins/automations/test/motion-adoption.test.tsx","name":"采用当前修订后，仅写回本地修改，其他触发方式的必填项不阻止保存（固定触发方式）"},{"file":"plugins/automations/test/motion-adoption.test.tsx","name":"预览分别展示候选、真实跳过原因和超出展示范围的数量，预览不创建计划"},{"file":"plugins/automations/test/plan-presentation.test.ts","name":"按资料库时区投影时间，不显示时区名称、偏移量或秒"},{"file":"plugins/automations/test/plan-presentation.test.ts","name":"目录根据当前可见字段显示内置计划覆盖后的间隔，只读到类型时只显示类型"},{"file":"plugins/ledger/test/motion-adoption.test.tsx","name":"U07 按业务日截取当月，其他月份包含闰日和跨年边界"},{"file":"plugins/ledger/test/motion-adoption.test.tsx","name":"U07 摘要仅在金额改变时位移六像素，立即显示精确终值并支持减少动效"},{"file":"plugins/ledger/test/motion-adoption.test.tsx","name":"U07 跨币种转账两端分别保留零位和三位小数以及方向"},{"file":"plugins/ledger/test/motion-adoption.test.tsx","name":"业务日历逐日使用共享触控区域，翻月与流水选择相互独立"},{"file":"plugins/ledger/test/motion-adoption.test.tsx","name":"从固定收支条目保存日历时携带原条目和当前计划修订"},{"file":"plugins/ledger/test/motion-adoption.test.tsx","name":"保存映射并重建核对结果后保留已核对行与手动勾选"},{"file":"plugins/ledger/test/motion-adoption.test.tsx","name":"单月收支直接显示精确金额，点击仍按该月和方向查明细，纯转账不画柱"},{"file":"plugins/ledger/test/motion-adoption.test.tsx","name":"取消导入时撤销暂存的预览，不留半途导入；确认后只提交一次并显示结果"},{"file":"plugins/ledger/test/motion-adoption.test.tsx","name":"只读和归档账本能查账户，禁止新增或记账。仅余额布局不拉月报与流水"},{"file":"plugins/ledger/test/motion-adoption.test.tsx","name":"固定收支与贷款用滑动分类：点击与方向键走同一条选择路径，选中项与面板一致"},{"file":"plugins/ledger/test/motion-adoption.test.tsx","name":"导入向导用分步条的四步：选择账单、核对账单、处理账单行、导入结果"},{"file":"plugins/ledger/test/motion-adoption.test.tsx","name":"总览卡片排序：上/下移按钮改写草稿顺序，取消还原由调用方草稿负责"},{"file":"plugins/ledger/test/motion-adoption.test.tsx","name":"总览按币种精确合计，归档余额计入，默认币种不丢失"},{"file":"plugins/ledger/test/motion-adoption.test.tsx","name":"打开和关闭明细不会重新渲染其所属报表"},{"file":"plugins/ledger/test/motion-adoption.test.tsx","name":"折叠已生成回执不隐藏失败业务日与重试操作"},{"file":"plugins/ledger/test/motion-adoption.test.tsx","name":"报表披露关联可聚焦的具名数据表，保留精确结余、期间和评分规则"},{"file":"plugins/ledger/test/motion-adoption.test.tsx","name":"搜索换请求期间保留同一笔流水的菜单，复制使用最新结果中的流水身份"},{"file":"plugins/ledger/test/motion-adoption.test.tsx","name":"新来源解析后才释放原预览并切换核对（释放失败：false）"},{"file":"plugins/ledger/test/motion-adoption.test.tsx","name":"新来源解析后才释放原预览并切换核对（释放失败：true）"},{"file":"plugins/ledger/test/motion-adoption.test.tsx","name":"普通 HTTP 可从固定收支页面提交通用 UUID v4 草稿"},{"file":"plugins/ledger/test/motion-adoption.test.tsx","name":"更多筛选回显已填项，关闭、返回流水后仍使用相同的最小单位金额"},{"file":"plugins/ledger/test/motion-adoption.test.tsx","name":"更换为无法解析的文件后仍可返回核对并提交原账单"},{"file":"plugins/ledger/test/motion-adoption.test.tsx","name":"更换文件来源前可以返回核对，取消失败保留预览，重试后才关闭"},{"file":"plugins/ledger/test/motion-adoption.test.tsx","name":"窄屏改变类型和金额立即筛选，并用账本唯一币种解释金额"},{"file":"plugins/ledger/test/motion-adoption.test.tsx","name":"第 3 步返回核对：已核对的行和勾选保持原样，不重新读取账单"},{"file":"plugins/mail/test/motion-adoption.test.tsx","name":"切回账号时恢复筛选后的联系人和页窗"},{"file":"plugins/mail/test/motion-adoption.test.tsx","name":"删除邮箱确认的初始焦点在取消上"},{"file":"plugins/mail/test/motion-adoption.test.tsx","name":"单栏时选中对话推入阅读栏；返回邮件列表保住联系人栏的节点与滚动位置，焦点回到那一行"},{"file":"plugins/mail/test/motion-adoption.test.tsx","name":"宽度足够时联系人栏与阅读栏并排，没有返回键，分隔条仍可拖动"},{"file":"plugins/mail/test/motion-adoption.test.tsx","name":"联系人栏的定位覆盖只适用于并排布局"},{"file":"plugins/mail/test/motion-adoption.test.tsx","name":"阅读布局以 Mail 容器的 700px 为界，跨阈值保留会话、滚动与阅读栏"},{"file":"plugins/notes/test/knowledge-detail-pane.test.tsx","name":"U04 Wiki 存在缺口时仍能显示记忆修订，不请求原文或展示候选"},{"file":"plugins/notes/test/knowledge-detail-pane.test.tsx","name":"U04 全部候选超限时不显示空队列"},{"file":"plugins/notes/test/knowledge-detail-pane.test.tsx","name":"U04 受邀 Web 不出现候选与审核入口，也不读取审核来源"},{"file":"plugins/notes/test/knowledge-detail-pane.test.tsx","name":"U04 审核来源超过五百条时仍能看到末页机器"},{"file":"plugins/notes/test/knowledge-detail-pane.test.tsx","name":"U04 记忆末页改类型时回到第一页"},{"file":"plugins/notes/test/knowledge-detail-pane.test.tsx","name":"W04 一次联合查询保留服务端跨类别顺序和证据，翻页沿用同一游标链"},{"file":"plugins/notes/test/knowledge-detail-pane.test.tsx","name":"W04 历史命中只按原引用读旧版，失效游标不会改查其他视图"},{"file":"plugins/notes/test/knowledge-detail-pane.test.tsx","name":"W04 只有原件时给出缺口，选择原文且提交后才重新检索"},{"file":"plugins/notes/test/knowledge-detail-pane.test.tsx","name":"W04 智能体试运行默认联合检索，用户选择条目后才读取，不登记引用"},{"file":"plugins/notes/test/knowledge-detail-pane.test.tsx","name":"W04 来源侧栏只反查原路径，显示片段并按选中的修订打开"},{"file":"plugins/notes/test/knowledge-detail-pane.test.tsx","name":"W04 桌面徽标和队列共用待审筛选，跨过第 20 项后仍能打开候选并返回"},{"file":"plugins/notes/test/knowledge-detail-pane.test.tsx","name":"Wiki 构建记录保留来源和更新时间，不展示内部编号"},{"file":"plugins/notes/test/knowledge-detail-pane.test.tsx","name":"减少动效：推入与返回没有位移动画"},{"file":"plugins/notes/test/knowledge-detail-pane.test.tsx","name":"历史查询按本库时区显示已存时刻，不改写原值"},{"file":"plugins/notes/test/knowledge-detail-pane.test.tsx","name":"技能：宽屏列表与审核详情并排，旧抽屉实现已删除"},{"file":"plugins/notes/test/knowledge-detail-pane.test.tsx","name":"技能：窄屏推入，返回回到原来那一行并保留列表"},{"file":"plugins/notes/test/knowledge-detail-pane.test.tsx","name":"整理失败显示原因、跨日重试时刻和操作，隐藏内部批次与用量"},{"file":"plugins/notes/test/knowledge-detail-pane.test.tsx","name":"整理计划缺少凭据时禁止立即整理，记录给出模型设置提示"},{"file":"plugins/notes/test/knowledge-detail-pane.test.tsx","name":"核心记忆保留证据与省略提示，去掉技术预算面板"},{"file":"plugins/notes/test/knowledge-detail-pane.test.tsx","name":"离开未停顿的记忆输入不会后台搜索，审核与普通列表分别恢复自己的筛选"},{"file":"plugins/notes/test/knowledge-detail-pane.test.tsx","name":"记住独立表单只保存一次，收到真实记忆引用才通知列表，不预读审核或来源"},{"file":"plugins/notes/test/knowledge-detail-pane.test.tsx","name":"记忆快速筛选只发最后一个已停顿词，等待时旧行与旧游标均不可操作"},{"file":"plugins/notes/test/knowledge-detail-pane.test.tsx","name":"记忆筛选：范围在居中对话框里编辑，取消与 Esc 不生效，只有「应用」才改变查询"},{"file":"plugins/notes/test/knowledge-detail-pane.test.tsx","name":"记忆：宽屏分栏下关闭按钮清空详情，选中另一条直接替换"},{"file":"plugins/notes/test/knowledge-detail-pane.test.tsx","name":"记忆：窄屏推入与返回，原行焦点还在；宽窄来回切换保持当前选中"},{"file":"plugins/notes/test/knowledge-memory-ownership.test.ts","name":"memory list, manual capture, individual review, batch review and evidence have separate state owners"},{"file":"plugins/notes/test/notes-feature-intent.test.ts","name":"a failed actual intent reports once, never commits, retries; a closed scope suppresses both late failure and success"},{"file":"plugins/notes/test/notes-feature-intent.test.ts","name":"a pending feature leaves the live document untouched; a newer file intent cancels only publication and still warms reusable code"},{"file":"plugins/notes/test/source-mode-admission.test.tsx","name":"cancel, a different mode, automatic mode assignment, or session replacement rejects late code"},{"file":"plugins/notes/test/source-mode-admission.test.tsx","name":"code failure is not a save failure; retry uses the same transition and cannot bypass a failed save"},{"file":"plugins/notes/test/source-mode-admission.test.tsx","name":"keeps the real current mode; only the last accepted request flushes the latest editable contents"},{"file":"plugins/ssh/test/workbench-motion.test.tsx","name":"'主机目录' 触屏长按拖动、方向键和下移按钮产生相同顺序，取消不提交"},{"file":"plugins/ssh/test/workbench-motion.test.tsx","name":"'工作区面板' 触屏长按拖动、方向键和下移按钮产生相同顺序，取消不提交"},{"file":"plugins/ssh/test/workbench-motion.test.tsx","name":"'快捷命令' 触屏长按拖动、方向键和下移按钮产生相同顺序，取消不提交"},{"file":"plugins/ssh/test/workbench-motion.test.tsx","name":"'监控面板' 触屏长按拖动、方向键和下移按钮产生相同顺序，取消不提交"},{"file":"plugins/ssh/test/workbench-motion.test.tsx","name":"'高亮规则' 触屏长按拖动、方向键和下移按钮产生相同顺序，取消不提交"},{"file":"plugins/ssh/test/workbench-motion.test.tsx","name":"SSH 主机目录跨共享断点恢复桌面并保留已连接的终端"},{"file":"plugins/ssh/test/workbench-motion.test.tsx","name":"SSH 分栏关闭和主动断开核对运行中的终端，取消时保留原连接"},{"file":"plugins/ssh/test/workbench-motion.test.tsx","name":"SSH 分栏的原生拖动句柄保留数据类型和交换目标"},{"file":"plugins/ssh/test/workbench-motion.test.tsx","name":"U10 关闭标签只提交确认前的普通终端和连接代次，拒绝后保留标签"},{"file":"plugins/ssh/test/workbench-motion.test.tsx","name":"U10 已连接按终端恢复工作视图，隔离模板、外部终端及变更的目标"},{"file":"plugins/ssh/test/workbench-motion.test.tsx","name":"U10 跳板首次核对显示当前跳，忽略其他尝试或已改地址的提示"},{"file":"plugins/ssh/test/workbench-motion.test.tsx","name":"主机导入保留选中的文件并通过 StepFlow 往返，关闭不发确认写入"},{"file":"plugins/ssh/test/workbench-motion.test.tsx","name":"主机目录命令保留分组待补齐请求，重试前后焦点回到同一入口"},{"file":"plugins/ssh/test/workbench-motion.test.tsx","name":"切离保活的 SSH 时立即退出模态并保留终端与主机草稿（full）"},{"file":"plugins/ssh/test/workbench-motion.test.tsx","name":"切离保活的 SSH 时立即退出模态并保留终端与主机草稿（reduced）"},{"file":"plugins/ssh/test/workbench-motion.test.tsx","name":"快捷文本与广播关闭时回焦，保留草稿并撤销上次预览"},{"file":"plugins/ssh/test/workbench-motion.test.tsx","name":"普通 HTTP 可以添加带 UUID v4 的高亮规则草稿"},{"file":"plugins/ssh/test/workbench-motion.test.tsx","name":"远端目录树保留唯一根节点，更多菜单同步切换目录与文件表的隐藏项"},{"file":"plugins/ssh/test/workbench-motion.test.tsx","name":"高亮规则的行尾入口要求确认，取消和 Esc 无写入"},{"file":"plugins/tasks/test/task-reminder-plans.test.tsx","name":"0 和 21 项提醒含暂停项，删除须确认，取消回到列表"},{"file":"plugins/tasks/test/task-reminder-plans.test.tsx","name":"2099 年新建成功返回同一浮层，可再次添加"},{"file":"plugins/tasks/test/task-reminder-plans.test.tsx","name":"保存中拒绝 Esc 后断线仍能逐层关闭并重新核对原提醒，绝不重复提交"},{"file":"plugins/tasks/test/task-reminder-plans.test.tsx","name":"创建时间按全局时区解释，响应丢失用原意图核对，多条提醒共享中心的 planId 与 revision"},{"file":"plugins/tasks/test/task-reminder-plans.test.tsx","name":"已过和恰好到达的绝对时间不可保存启用提醒"},{"file":"plugins/tasks/test/task-reminder-plans.test.tsx","name":"引擎确认到期提醒未创建后退出核对，可重新填写有效时间"},{"file":"plugins/tasks/test/task-reminder-plans.test.tsx","name":"提醒删除取消回原删除键、成功回相邻可用键，正文滚动保持而计划操作仅执行一次"},{"file":"plugins/tasks/test/task-reminder-plans.test.tsx","name":"提醒真实浮层以同一正文区展示加载、失败重试和空态，保留外层头部"},{"file":"plugins/tasks/test/task-reminder-plans.test.tsx","name":"断续显示的已知长排期可查看完整文字，关闭提醒恢复原触发者"},{"file":"plugins/tasks/test/task-reminder-plans.test.tsx","name":"暂停和删除使用列表修订，删除最后一条后仍能添加"},{"file":"plugins/tasks/test/task-reminder-plans.test.tsx","name":"未知提醒到时后按同一意图核对原计划"},{"file":"plugins/tasks/test/task-reminder-plans.test.tsx","name":"未知提醒经 cancel 离场并重开，仍能核对原计划"},{"file":"plugins/tasks/test/task-reminder-plans.test.tsx","name":"未知提醒经 close 离场并重开，仍能核对原计划"},{"file":"plugins/tasks/test/task-reminder-plans.test.tsx","name":"未知提醒经 escape 离场并重开，仍能核对原计划"},{"file":"plugins/tasks/test/task-reminder-plans.test.tsx","name":"每周提醒按资料库日期决定星期，每日不附带星期"},{"file":"plugins/tasks/test/task-reminder-plans.test.tsx","name":"真实保存中的 Esc 不关闭提醒、不将焦点移出；结算后再 Esc 正常只关闭外层且只写一次"},{"file":"plugins/tasks/test/task-reminder-plans.test.tsx","name":"自动化中心复用同一意图核对，明确以暂停状态创建"},{"file":"plugins/tasks/test/task-reminder-plans.test.tsx","name":"自动化缺失时显示原因；读取现有计划可用但写入受限时仍提供中心入口"},{"file":"plugins/tasks/test/task-reminder-plans.test.tsx","name":"详情 close 后重开，仍使用同一任务的未知提醒意图"},{"file":"plugins/tasks/test/task-reminder-plans.test.tsx","name":"详情 switch 后重开，仍使用同一任务的未知提醒意图"},{"file":"plugins/tasks/test/task-reminder-plans.test.tsx","name":"详情在原请求尚未结算时重挂，结算前不能从待核对入口重复创建"},{"file":"plugins/tasks/test/task-reminder-plans.test.tsx","name":"跟进面板在只读时仅允许返回原计划，改期与取消使用打开时的原修订"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"2099 年月历新任务的行归位后可立刻打开详情"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"A19 completed 长列表有界装配，保留集合位置与离屏原焦点"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"A19 search 长列表有界装配，保留集合位置与离屏原焦点"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"A19 与编辑内容无关的重绘不发脏信号，原任务卸载后不再保留或写入草稿"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"A19 同一任务仅有一个已提交详情会话，旧会话卸载后不能再冻结或保存"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"A19 外部新建动作只随接收者订阅且始终使用最新已提交草稿"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"A19 小日期与同日长组混合仍由外层日期和内层任务各自限制装配"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"A19 数百个完成日期仅装配可见日，跨日期保留折叠、逻辑多选和原焦点"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"Agent 未选 CLI 时允许切页和点击空白收起，重新打开恢复草稿，不提交无效配置"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"Agent 详情、列表和运行面板只订阅同一批输入摘要，外部命中按实际版本加入"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"Plus 双击保留原始标题和直属分类，创建失败后按同一意图重试"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"S7 分类回滚后重开工作台，继续恢复只提交原删除号"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"T2 来源改期独立递增计划修订，中心跳转保护正文"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"U05 五秒内同步更新接下来、日期组和父子分类数量，撤销不移动行或写入"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"U05 新建草稿保留前置，目标失效时阻止提交并允许清除"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"U05 日历方向键跨月保留日期焦点、每天的输入草稿和同日顺序"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"U05 详情勾选立即写入，失败前后均不画完成或提供撤销"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"browser 从存储独立恢复的详情 A 不消费新快速草稿 B"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"desktop 从存储独立恢复的详情 A 不消费新快速草稿 B"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"tasks.new 经导航确认后打开详细新建，首次加载期间重复请求只开一次"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"三栏按容器宽度：≥980 有两条分隔线，中等宽度没有，窄容器单栏"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"中文组合期间离焦仅在结束后保存一次，旧回执不覆盖后续编辑"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"他端删除已建任务后重开可重试，确认放弃只清本地续办记录，同范围可以再新建"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"任务目录取消不写入，过滤已删除机器，更换目录清除模型与会话"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"任务读取失败：显示原因与重新读取，重试重新请求列表"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"保存后在退场动画中重开编辑器，聚焦干净的新标题并忽略旧退场"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"关系图重读后已开的详情移除删掉的前置，该任务可再次添加"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"其他窗口只改了正文时合并最新基线并自动重交标题"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"分类删除首次无缓存，预览到达后冻结版本和计数，刷新后仍提交首次范围"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"分类复制、移动校验、删除预览版本及刷新后原操作恢复"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"切换任务先处理原正文，失败保留草稿，重试保存后才导航"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"列表与详情切换布局中，保存新任务后直接打开该任务的详情"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"千条 Next 分组只装配窗口内的任务，跨窗口保留集合位置和焦点"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"单栏导航搜索 Enter 后焦点回到当前页标题"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"单栏导航搜索 Esc 后焦点回到当前页标题"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"原操作结果未知时重试只核对，确认成功后保留在途新输入"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"发表评论并完成先送出评论，完成预览仍可撤销且不写状态"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"取消、拒收或失败（cancel）不执行删除收缩"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"取消、拒收或失败（error）不执行删除收缩"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"取消、拒收或失败（refuse）不执行删除收缩"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"只读 Vault：提示只读，快速添加与圆圈都不可用"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"只读 task 保留评论时间线，评论、快捷键、状态和提醒均零写入"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"只读 vault 保留评论时间线，评论、快捷键、状态和提醒均零写入"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"只读人工任务详情先显示属性和描述，再列资源、标签及前后关系"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"只读纯文本详情没有富文本消费者时不请求整个资料库的引用索引"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"只读详情描述的 wiki 链接 项目/深层/会议 纪要.mdx 使用内嵌阅读布局并保持宿主路径"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"只读详情描述的 wiki 链接 首页文案.md 使用内嵌阅读布局并保持宿主路径"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"同库同代重复挂载，新先卸载不误撤现任或复活旧连接，按资源各补写一次"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"同库同代重复挂载，旧先卸载不误撤现任或复活旧连接，按资源各补写一次"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"后台刷新时区失败不卸载工作台：编辑草稿与撤销窗口存活，显示重试条且沿用全局时区"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"回执丢失时读权限不足或读失败不重写，完整值不一致时沿用首次幂等键；清空 saved:false 结清"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"失效同步冻结 Agent 正文差量及在途操作，不触发额外写入"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"失联回执完成后保留发送期间撤回的字段，以最新版本显示差异"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"完成前置的回执后仍显示原投影，权威列表到齐才一起移走前置并解锁后续"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"完成回执与读取先到时，原任务行保留至收行动画结束"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"完成预览不写盘；5 秒到期后才写入 tasks.setStatus"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"宽屏关闭时在移除详情前归还原行焦点"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"工作台切模块与窗口退出共用写入屏障，失败时保留表单"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"已完成页按完成日分组，新到旧"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"已建单响应丢失后按原提醒时间核对且仅补缺失提醒（已存在）"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"已建单响应丢失后按原提醒时间核对且仅补缺失提醒（核对失败后重开）"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"已建单响应丢失后按原提醒时间核对且仅补缺失提醒（缺失）"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"已建单响应丢失后按原提醒时间核对且仅补缺失提醒（补写回执丢失）"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"已有任务编辑中撤权，失焦拒写并保留可复制的修改"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"已有时区的工作台在后台读取失败后仍能重试"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"已清边但分类仍在的删除操作刷新后可打开回执，并重新预览该分类"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"已离开的任务才收到版本冲突时不再读旧任务，也不污染新打开的详情"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"并发修改冲突可通过宿主复制完整本地字段，拒绝和成功均有反馈，取消离开保留编辑"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"当前分类下新建子分类只填名称，失败保留原输入和写入意图"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"恢复详细草稿后保存，只在胶囊仍是来源版本时清空（乙）"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"恢复详细草稿后保存，只在胶囊仍是来源版本时清空（甲）"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"打开详情接收外部正文和新修订，已有本地草稿时保留编辑基线"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"批量仅全选当前可见行，串联按顺序，成环与冲突可见，混合状态可完成、重开及移动"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"批量完成遇到同项新增等待原因时重新披露，等再次确认才提交新集合"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"批量完成遇到新增等待项时重新披露，等再次确认才提交新集合"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"按 ID 聚合分类、同名分支分开，折叠选中分类只改变导航"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"按命中身份打开任务：首次时区读取期间收到请求，列表尚未包含任务时也能显示详情"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"接下来 1000 项首组前插后保留第二行的展开与焦点"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"接下来 2 项首组前插后保留第二行的展开与焦点"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"接下来只显示非空分组，顺序为已逾期、今天、7 天内、以后、无截止时间，组标题带条数"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"接下来长组保留标题顺序，前段增删后后段标题仍持有焦点和选择"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"放弃只读任务修改后移除超限另存入口，旧文件的迟到回执不报告新稿已保存"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"文件夹页的列表/关系图切换：默认列表（带依赖轨道），切到关系图才加载并与列表共用同一选中任务和详情"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"断线未决更新在原身份重开后先查原意图，再比对最新版本并沿用未受理的原键"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"新任务失焦、关窗与重开只保留草稿，切换身份不可见，原身份明确保存才创建"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"新建详情空标签、加标签后再回车及原生隐式提交都不建单，确认按钮才创建"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"新连接扫描早于旧回执，旧写已落盘仍由新连接直读确认，不重写也不回放业务"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"日历日期切换后，迟到的 error 回执只影响提交日草稿"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"日历日期切换后，迟到的 success 回执只影响提交日草稿"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"旧修订晚到失败不释放新修订，掉线后保持 A 绑定，B 的同名草稿独立"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"旧修订晚到成功不释放新修订，掉线后保持 A 绑定，B 的同名草稿独立"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"旧连接排队工作不发出且不报成功，接管者只补同修订带 attempt 的最后快照"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"显式选择分类  才写入归属"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"显式选择分类 new-folder 才写入归属"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"月历跨月、工作台时区切换与选日预填，截止完成同日只列一行"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"未修改详细表单时，重新打开使用当前快速草稿"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"未安装 CLI 时，切到 Agent 仍显示执行目标，选目录后说明不可用原因"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"未知写入已保存或已清空时只读确认，旧读取跨连接返回不能带旧权限续写"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"标签输入法确认和停留的标点不提前建标签或提交，结束后仅确认按钮创建"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"树保留分类颜色、同级顺序与改父级入口"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"桌面快速栏断线写失败保护离开与关窗，换连接代次保留最后修订，恢复后无须击键即可补写回读"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"桌面按完整草稿判断 100,000 字符复制上限，超限可另存且不截断（超限 false）"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"桌面按完整草稿判断 100,000 字符复制上限，超限可另存且不截断（超限 true）"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"正文 flush 失败与输入法确认均保留当前位置，重试前零写入"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"正文 flush 期间确认失效只导出差量，flush 结束也不发送原提交"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"正文端口就绪不重渲任务表单，保存仍刷新并读取正文"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"浏览器 T2 失效先冻结，异 Key/Vault 隔离，同 Key 显式核对版本后恢复"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"浏览器恢复核对原意图，结果未知保持冻结，完成回执不重发"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"滤选取消和应用都保留共享离场，取消丢弃未应用选项"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"父分类批选在列表和图切换时保留可见勾选，只提交仍勾选的一项"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"目录选择返回时草稿已切换为人工任务，不登记迟到的本机目录、不重开执行配置"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"真实保留面板仅为已接收的笔记打开恢复原任务身份，普通离场仍收起"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"窄容器进入详情后返回，焦点回到列表里的任务标题"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"窄容器里关系图竖排"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"窄屏堆叠详情覆盖关系图时，Esc 交给当前可交互表面"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"窄屏导航覆盖关系图时，Esc 交给当前可交互表面"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"筛选后没有可做任务：显示筛选空状态，「看全部」清除筛选"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"缺失分类的标题差量沿用原版本，冲突核对后只重交本人编辑"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"行删除事件先于回执，原位保留至收缩结束后交接焦点"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"详情不展示排序值，差量保存只提交修改的正文"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"详情从独立卡片添加前置和后续，移除先确认两个端点"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"详情只保留截止日期日历，并在取消后回到属性按钮"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"详情来源被删除时避开折叠组，返焦到仍可见的相邻任务"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"详情高度变化时露出当前编辑字段，不抢回已经移出详情的焦点"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"详细新建按原型顺序排列通用字段，Agent 目标接在正文之后"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"详细新建经 backdrop 关闭且恢复字段，保存后清空"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"详细新建经 cancel 关闭且恢复字段，保存后清空"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"详细新建经 esc 关闭且恢复字段，保存后清空"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"采用新版仅放弃冲突标题，同时保存未冲突正文"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"首次读取时区失败只显示读取状态与重试，不渲染工作台"}];
const a14CurrentTargetedNames = [{"file":"apps/desktop/test/a14-first-use-host-ownership.test.ts","name":"notes-first-catalog selects the real isolated desktop launch and the owned natural close for each fixture"},{"file":"apps/desktop/test/a14-first-use-host-ownership.test.ts","name":"notes-knowledge-view-first-use selects the real isolated desktop launch and the owned natural close for each fixture"},{"file":"apps/desktop/test/a14-first-use-host-ownership.test.ts","name":"notes-math-style-first-use selects the real isolated desktop launch and the owned natural close for each fixture"},{"file":"apps/desktop/test/a14-first-use-host-ownership.test.ts","name":"notes-source-mode-first-use selects the real isolated desktop launch and the owned natural close for each fixture"},{"file":"apps/desktop/test/a14-first-use-host-ownership.test.ts","name":"system-page-style-first-use selects the real isolated desktop launch and the owned natural close for each fixture"},{"file":"apps/desktop/test/a14-first-use-host-ownership.test.ts","name":"the independent no-Vault and restore sample still launches twice with one actual profile and no pinned Vault"},{"file":"apps/desktop/test/editor-lint-runtime.test.ts","name":"local editor validation uses only the selected real engines keeps ordinary source editing and synchronous property metadata independent of all three validators"},{"file":"apps/desktop/test/editor-lint-runtime.test.ts","name":"local editor validation uses only the selected real engines reports an unavailable selected backend and still runs subsequent configured validators"},{"file":"apps/desktop/test/editor-lint-runtime.test.ts","name":"local editor validation uses only the selected real engines retains the synchronous full API fix, without turning the public result into a Promise"},{"file":"apps/desktop/test/editor-lint-runtime.test.ts","name":"local editor validation uses only the selected real engines validates the first all document, including precise fixes, then reuses its backend"},{"file":"apps/desktop/test/editor-lint-runtime.test.ts","name":"local editor validation uses only the selected real engines validates the first front document, including precise fixes, then reuses its backend"},{"file":"apps/desktop/test/editor-lint-runtime.test.ts","name":"local editor validation uses only the selected real engines validates the first markdown document, including precise fixes, then reuses its backend"},{"file":"apps/desktop/test/editor-lint-runtime.test.ts","name":"local editor validation uses only the selected real engines validates the first modern document, including precise fixes, then reuses its backend"},{"file":"apps/desktop/test/editor-lint-runtime.test.ts","name":"local editor validation uses only the selected real engines validates the first okf document, including precise fixes, then reuses its backend"},{"file":"apps/desktop/test/home-plugin-style-owners.test.ts","name":"real Home widget renderers own their private rules and do not acquire either entire plugin stylesheet"},{"file":"apps/desktop/test/math-renderer-assets.test.ts","name":"both real existing async formula renderers load the CSS facade, without intercepting its package import"},{"file":"apps/desktop/test/math-renderer-assets.test.ts","name":"ordinary editor CSS does not unconditionally charge the formula typesetter"},{"file":"apps/desktop/test/owned-desktop-close.test.ts","name":"仍活跃的本次真实root超时保持失败，不自行发送信号"},{"file":"apps/desktop/test/owned-desktop-close.test.ts","name":"另一独立普通夹具不属于本次启动子链，不能阻碍或被关闭"},{"file":"apps/desktop/test/owned-desktop-close.test.ts","name":"已知仍活跃的夹具线程缺少子链文件，不能被当作真实空子链"},{"file":"apps/desktop/test/owned-desktop-close.test.ts","name":"真实新子进程的当前已知父身份核验后才纳入指标登记"},{"file":"apps/desktop/test/owned-desktop-close.test.ts","name":"等待本次启动真实root和其已证实的子进程自然结束"},{"file":"apps/desktop/test/renderer-first-paint.test.ts","name":"external classic first-paint applies the same runtime rules: { cache: 'not valid JSON', dark: true, reduced: false }"},{"file":"apps/desktop/test/renderer-first-paint.test.ts","name":"external classic first-paint applies the same runtime rules: { cache: '{\"theme\":\"obsolete\",\"mode\":\"wrong\",\"density\":\"invalid\",\"fontSize\":99}', dark: false, reduced: false }"},{"file":"apps/desktop/test/renderer-first-paint.test.ts","name":"external classic first-paint applies the same runtime rules: { cache: '{\"theme\":\"vercel\",\"mode\":\"system\",\"motion\":\"standard\",\"density\":\"touch\",\"fontSize\":17,\"navWidth\":270}', dark: true, reduced: true }"},{"file":"apps/desktop/test/renderer-first-paint.test.ts","name":"external classic first-paint applies the same runtime rules: { cache: undefined, dark: false, reduced: true }"},{"file":"apps/desktop/test/renderer-style-slot-order.test.ts","name":"Vite puts the real compiled appearance before named style slots in both production HTML projections"},{"file":"apps/desktop/test/resource-tree-feedback-link.test.ts","name":"the actual Vite linker retains the same public owners through a workspace symlink or Windows junction"},{"file":"apps/desktop/test/resource-tree-feedback-link.test.ts","name":"the shared Notes resource-tree entry statically links to its real public feedback provider"},{"file":"apps/desktop/test/workbench-catalog-keyspace.test.ts","name":"a differing key, order, or compiler export keeps the independent complete Chinese catalog"},{"file":"apps/desktop/test/workbench-catalog-keyspace.test.ts","name":"selected Chinese reuses the already required English key space without losing translations or English first paint"},{"file":"apps/desktop/test/workbench-entry-ledger.test.ts","name":"a second page that has already closed invalidates per-window attribution"},{"file":"apps/desktop/test/workbench-entry-ledger.test.ts","name":"custom protocol responses survive absent ResourceTiming without guessing them from CSSOM"},{"file":"apps/desktop/test/workbench-entry-ledger.test.ts","name":"network receipt refuses truncated history, absent document, unknown URL or failed body"},{"file":"apps/desktop/test/workbench-font-assets.test.ts","name":"only the two packaged Fontsource WOFF2 families override Vite's default inlining"},{"file":"apps/desktop/test/workbench-hosted-catalog.test.ts","name":"both real workbench editor hosts can load exactly the selected complete catalog, not English as a hidden dependency of Chinese"},{"file":"apps/desktop/test/workbench-hosted-catalog.test.ts","name":"the hosted real compiler links only the selected full dictionary while standalone English, fallback aliases, amendments and both cold races survive"},{"file":"apps/desktop/test/workbench-theme-css.test.ts","name":"all shipped theme selectors, declaration values, priority and fallback media survive coalescing"},{"file":"apps/desktop/test/workbench-theme-css.test.ts","name":"unknown or potentially overlapping generated cascade stays byte-for-byte unchanged: [data-theme=\"alpha\"] .nested { --field: red; } [data-theme=\"beta\"] { --field: red; }"},{"file":"apps/desktop/test/workbench-theme-css.test.ts","name":"unknown or potentially overlapping generated cascade stays byte-for-byte unchanged: [data-theme=\"alpha\"] { --field: red !important; } [data-theme=\"beta\"] { --field: red; }"},{"file":"apps/desktop/test/workbench-theme-css.test.ts","name":"unknown or potentially overlapping generated cascade stays byte-for-byte unchanged: [data-theme=\"alpha\"] { --field: red; --field: blue; } [data-theme=\"beta\"] { --field: blue; }"},{"file":"apps/desktop/test/workbench-theme-css.test.ts","name":"unknown or potentially overlapping generated cascade stays byte-for-byte unchanged: [data-theme=\"alpha\"] { --field: red; } @media (forced-colors: active) { :root { --field: red; } } [data-theme=\"beta\"] { --field: red; }"},{"file":"apps/desktop/test/workbench-theme-css.test.ts","name":"unknown or potentially overlapping generated cascade stays byte-for-byte unchanged: [data-theme=\"alpha\"] { --field: red; } [data-theme=\"alpha\"][data-mode=\"dark\"] { --field: blue; }"},{"file":"packages/editor/test/hosted-editor-language.test.tsx","name":"never translates an incomplete first surface, honors the latest language and preserves mounted edits on transfer failure"},{"file":"packages/editor/test/node-property-panel-intent.test.tsx","name":"a cached field opened by this same pointer selection stays open; the next trigger still closes it"},{"file":"packages/editor/test/node-property-panel-intent.test.tsx","name":"a delayed escape never opens or steals focus on resolution"},{"file":"packages/editor/test/node-property-panel-intent.test.tsx","name":"a delayed outside never opens or steals focus on resolution"},{"file":"packages/editor/test/node-property-panel-intent.test.tsx","name":"a delayed replaced never opens or steals focus on resolution"},{"file":"packages/editor/test/node-property-panel-intent.test.tsx","name":"a delayed request keeps the editor live; a second node wins without duplicate loading or stale focus"},{"file":"packages/editor/test/node-property-panel-intent.test.tsx","name":"a delayed unmount never opens or steals focus on resolution"},{"file":"packages/editor/test/node-property-panel-intent.test.tsx","name":"node selection on pointerdown and that same Radix trigger click are one intent, not a synthetic close"},{"file":"packages/editor/test/node-property-panel-intent.test.tsx","name":"returning focus to an unrelated previously focused control cancels pending intent"},{"file":"packages/editor/test/node-property-panel-intent.test.tsx","name":"the first real error can be retried or cancelled without counting its status as a property form"},{"file":"packages/editor/test/node-property-panel-intent.test.tsx","name":"the original ProseMirror node and DOM owner must still exist when a delayed panel settles"},{"file":"packages/editor/test/node-property-panel-ownership.test.ts","name":"closed JSX and inline math carry neither the property panel nor its seven-language CodeMirror field"},{"file":"packages/editor/test/preview-edit-ownership.test.ts","name":"both production node views retain exactly one source modal, but neither statically ships it"},{"file":"packages/editor/test/source-overlay-lifetime.test.tsx","name":"independent search and remembered overlays survive replacement, clean old views, and never edit text"},{"file":"packages/editor/test/source-overlay-ownership.test.ts","name":"keeps real source decorations reachable, not in the ordinary rich search/remembered-passage owners"},{"file":"packages/editor/test/source-view-admission.test.tsx","name":"a controlled switch keeps the preceding real representation only for that document"},{"file":"packages/editor/test/source-view-admission.test.tsx","name":"an initially-source document never pretends to be rich, and a genuine failure can retry"},{"file":"packages/editor/test/source-view-admission.test.tsx","name":"even an already loaded source frame waits for the current rich composition to deliver its final input"},{"file":"packages/editor/test/source-view-ownership.test.ts","name":"ships the actual code-mode editor on its own user-requested edge without removing direct source"},{"file":"packages/ui/test/access-style-topology.test.ts","name":"gate and workspace install each canonical stylesheet exactly once, in its original order, with its original layer"},{"file":"packages/ui/test/access-style-topology.test.ts","name":"the authenticated workbench is not a runtime static import while checking a vault or web key"},{"file":"packages/ui/test/date-css-ownership.test.ts","name":"date controls and MonthCalendar own their different CSS; shared touch geometry has one source"},{"file":"packages/ui/test/date-css-ownership.test.ts","name":"no lazy date or automation plan UI is reintroduced through the general workbench/UI barrel"},{"file":"packages/ui/test/date-fields.test.tsx","name":"B2 实时时刻的空闲大读数保留两位小时，但仍使用原可编辑的无障碍段"},{"file":"packages/ui/test/date-fields.test.tsx","name":"F10：React Aria 处理同一元素的全部属性取消"},{"file":"packages/ui/test/date-fields.test.tsx","name":"F10：移除正在过渡的子树主动释放 React Aria 的监听器"},{"file":"packages/ui/test/date-fields.test.tsx","name":"date 日历从属性按钮打开并在 Esc 后回到该按钮"},{"file":"packages/ui/test/date-fields.test.tsx","name":"instant 日历从属性按钮打开并在 Esc 后回到该按钮"},{"file":"packages/ui/test/date-fields.test.tsx","name":"中文日期按年、月、日排列，键入与方向键更新 FormData"},{"file":"packages/ui/test/date-fields.test.tsx","name":"先聚焦对话框的日期编辑段，取消时回到打开按钮"},{"file":"packages/ui/test/date-fields.test.tsx","name":"区间组件保留两个日期，方向键编辑结束日期"},{"file":"packages/ui/test/date-fields.test.tsx","name":"原生对话框内的月历通过键盘选日，Esc 恢复日期按钮焦点"},{"file":"packages/ui/test/date-fields.test.tsx","name":"双月区间日历从 2026-02-03 起两个月网格各自日期完整且不重复"},{"file":"packages/ui/test/date-fields.test.tsx","name":"双月区间日历从 2026-12-16 起两个月网格各自日期完整且不重复"},{"file":"packages/ui/test/date-fields.test.tsx","name":"双月区间日历从 2027-01-10 起两个月网格各自日期完整且不重复"},{"file":"packages/ui/test/date-fields.test.tsx","name":"可清除的区间日历通过弹层清除值并关闭"},{"file":"packages/ui/test/date-fields.test.tsx","name":"夏令时重叠的两次时刻有不同偏移，缺口不能提交"},{"file":"packages/ui/test/date-fields.test.tsx","name":"排期缺少有效的库区时不能编辑，损坏的时刻可重新填写"},{"file":"packages/ui/test/date-fields.test.tsx","name":"提交时本地时刻缺口不会把上一次有效值当成当前输入"},{"file":"packages/ui/test/date-fields.test.tsx","name":"日历合成加载失败后程序重试保留属性，随后可正常键盘选日和切换中英文按钮"},{"file":"packages/ui/test/date-fields.test.tsx","name":"日历滑尺通过已有时区校验处理夏令时缺口，修正后只写入有效时刻"},{"file":"packages/ui/test/date-fields.test.tsx","name":"日期、带精度的 UTC 时刻及带时区的壁钟时间往返"},{"file":"packages/ui/test/date-fields.test.tsx","name":"日记月历在六周网格内跨行移动焦点，翻月和今天留在滚动区外"},{"file":"packages/ui/test/date-fields.test.tsx","name":"时刻滑尺支持吸附、逐分钟编辑和整天的边界，关闭后焦点返回"},{"file":"packages/ui/test/date-fields.test.tsx","name":"英文设备切换库区时重算分段和唯一摘要，保留原时刻"},{"file":"packages/ui/test/date-fields.test.tsx","name":"退出动画内键盘录入闰日后重开月历，显示已提交的二月并恢复焦点"},{"file":"packages/ui/test/date-fields.test.tsx","name":"重复时刻在弹层选择较早或较晚，写回消歧选项且不暴露偏移"},{"file":"packages/ui/test/notes-feature-ownership.test.ts","name":"direct ordinary Notes owns its actual editor and governance; it does not statically execute the wiki, memory, or inspector"},{"file":"packages/ui/test/notes-feature-ownership.test.ts","name":"the ordinary file never ships the panel body styles, but each real first-use owner does"},{"file":"packages/ui/test/style-sheet-architecture.test.ts","name":"a standalone commit graph reaches the master-detail style owner without visiting another module"},{"file":"packages/ui/test/style-sheet-architecture.test.ts","name":"shared UI imports concrete style owners, never the seven former catch-all files"},{"file":"packages/ui/test/style-sheet-architecture.test.ts","name":"terminal workbench styles are owned by ordered feature sheets, not one oversized plugin entry"},{"file":"packages/ui/test/style-sheet-architecture.test.ts","name":"the public shell entry preserves its order but owns no view rules"},{"file":"packages/ui/test/workbench-renderer-style-owners.test.ts","name":"only the actual destination imports the private geometry; the shared chrome and font still load immediately"},{"file":"packages/workbench-app/test/builtin-ui-code-loading.test.tsx","name":"registration and enablement load only metadata, then individual primary renderers are demanded"},{"file":"packages/workbench-app/test/deferred-ui.test.tsx","name":"loaded renderer code is shared, but a revoked/unmounted pane cannot mount its late result"},{"file":"packages/workbench-app/test/deferred-ui.test.tsx","name":"实际加载失败后重试共享导入，不泄漏内部错误或丢失视图参数"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"A05 + A13 回执丢失后真实锁事件、离页重挂与未知状态核对不再发令 (abort)"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"A05 + A13 回执丢失后真实锁事件、离页重挂与未知状态核对不再发令 (closing)"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"A05 + A13 回执丢失后真实锁事件、离页重挂与未知状态核对不再发令 (disconnect)"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"A05 + A13 回执丢失后真实锁事件、离页重挂与未知状态核对不再发令 (epoch)"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"A05 + A13 回执丢失后真实锁事件、离页重挂与未知状态核对不再发令 (inactive)"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"A05 + A13 回执丢失后真实锁事件、离页重挂与未知状态核对不再发令 (late-lock)"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"A05 + A13 回执丢失后真实锁事件、离页重挂与未知状态核对不再发令 (replacement)"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"A05 + A13 回执丢失后真实锁事件、离页重挂与未知状态核对不再发令 (revoke)"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"A05 + A13 回执丢失后真实锁事件、离页重挂与未知状态核对不再发令 (unlocked)"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"A05 + A13 回执丢失后真实锁事件、离页重挂与未知状态核对不再发令 (verify)"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"U01 + A13 同 client 的真实 WS 来源边界取消旧图谱，普通重连不关闭（browser/epoch）"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"U01 + A13 同 client 的真实 WS 来源边界取消旧图谱，普通重连不关闭（browser/policy）"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"U01 + A13 同 client 的真实 WS 来源边界取消旧图谱，普通重连不关闭（desktop/epoch）"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"U01 + A13 同 client 的真实 WS 来源边界取消旧图谱，普通重连不关闭（desktop/policy）"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"习惯勾选或撤销窗口期间仍受保护 delete"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"习惯勾选或撤销窗口期间仍受保护 revoke"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"习惯勾选或撤销窗口期间仍受保护 toggle"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"习惯添加悬而未决时不允许重复写、丢输入或串身份 block"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"习惯添加悬而未决时不允许重复写、丢输入或串身份 newer"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"习惯添加悬而未决时不允许重复写、丢输入或串身份 revoked"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"习惯输入、设置写入和编辑器真实登记共同占满四槽，等待保存时新增的文档阻止离开"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"先输入习惯再预览 hide 并取消，仍须按原键结算"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"先输入习惯再预览 hide-failed 并取消，仍须按原键结算"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"先输入习惯再预览 reset 并取消，仍须按原键结算"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"先输入习惯再预览 reset-failed 并取消，仍须按原键结算"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"完整首页先同意vault退出，后续参与者等待时的新布局草稿使原许可失效"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"完整首页先同意window退出，后续参与者等待时的新布局草稿使原许可失效"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"完整首页未读到原件时拒绝离开，手动核验后恢复 draft"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"完整首页未读到原件时拒绝离开，手动核验后恢复 operation"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"完整首页结束布局编辑后，习惯原输入跨页并经第五页取消、重试只沿用原键"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"搜索 closed 期间撤权，输入、受限结果、弹层与最近记录均不残留"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"搜索 closing 期间撤权，输入、受限结果、弹层与最近记录均不残留"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"搜索 open 期间撤权，输入、受限结果、弹层与最近记录均不残留"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"日记时钟隐藏期间停转，跨日返回后立即校时"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"真实习惯草稿跨页保留，结算选择保存后只写一次"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"真实任务编辑器结算隔离后写并只暂存新任务 detail"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"真实任务编辑器结算隔离后写并只暂存新任务 new"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"真实历史缺口隔离看板及操作号 accepted"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"真实历史缺口隔离看板及操作号 again"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"真实历史缺口隔离看板及操作号 changed"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"真实历史缺口隔离看板及操作号 conflict"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"真实历史缺口隔离看板及操作号 draft"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"真实历史缺口隔离看板及操作号 fallbackConflict"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"真实历史缺口隔离看板及操作号 fallbackEpoch"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"真实历史缺口隔离看板及操作号 fallbackMissing"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"真实历史缺口隔离看板及操作号 fallbackPolicy"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"真实历史缺口隔离看板及操作号 fallbackStale"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"真实历史缺口隔离看板及操作号 invalid"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"真实历史缺口隔离看板及操作号 lost"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"真实历史缺口隔离看板及操作号 offline"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"真实历史缺口隔离看板及操作号 otherVault"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"真实历史缺口隔离看板及操作号 pending"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"真实历史缺口隔离看板及操作号 readOnly"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"真实历史缺口隔离看板及操作号 revoked"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"真实历史缺口隔离看板及操作号 unreadable"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"真实历史缺口隔离看板及操作号 unrecognized"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"真实密码设置 lock 同步销毁表单、Portal 和 5 秒时钟"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"真实密码设置 module 同步销毁表单、Portal 和 5 秒时钟"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"真实密码设置 section 同步销毁表单、Portal 和 5 秒时钟"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"真实概览指标区分启用选择和状态 denied"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"真实概览指标区分启用选择和状态 disabled"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"真实概览指标区分启用选择和状态 ok"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"真实概览指标区分启用选择和状态 unavailable"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"真实看板在 Web online 和断线恢复保留草稿，未知结果核对后沿用原提交键"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"确认 A1、B1 后 A 原地变化，不追写后到正文，重新确认后才提交"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"确认 A1、B1 后 B 原地变化，不追写后到正文，重新确认后才提交"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"等待结算期间撤权，旧保存返回后不执行后续操作或导航"},{"file":"packages/workbench-app/test/keepalive-business.test.tsx","name":"首页未结习惯不转交新卡，回到原实例才显示输入"},{"file":"packages/workbench-app/test/renderer-style-slots.test.ts","name":"a foreign base cannot redirect relative styles; Electron keeps the exact protocol and host across document paths"},{"file":"packages/workbench-app/test/renderer-style-slots.test.ts","name":"a re-evaluated renderer and a Vite-replaced link do not install a second copy or resolve a pending sheet early"},{"file":"packages/workbench-app/test/renderer-style-slots.test.ts","name":"admit one ordered stylesheet per immutable source even when later sections are inserted between earlier links"},{"file":"packages/workbench-app/test/renderer-style-slots.test.ts","name":"only a failed link is retried, no foreign origin or changed slot overwrites previously accepted styling"},{"file":"packages/workbench-app/test/renderer-style-slots.test.ts","name":"the static appearance source stays before the slots even when Vite dev inserts it after the authored marker"},{"file":"packages/workbench-app/test/system-motion.test.tsx","name":"Host 设置显示只读原因，可写时沿用本机 CLI 保存的 HTTP 根地址"},{"file":"packages/workbench-app/test/system-motion.test.tsx","name":"J16 全文重建以实际完成回执为准，迟到的取消失败不能覆盖结果"},{"file":"packages/workbench-app/test/system-motion.test.tsx","name":"J16 取消中止请求，迟到的结果不覆盖重试，未连接、已锁定和演示项不画勾"},{"file":"packages/workbench-app/test/system-motion.test.tsx","name":"J16 导出受限不打开保存窗口，取消选择后仍可重试"},{"file":"packages/workbench-app/test/system-motion.test.tsx","name":"J16 通知筛选后只批量处理当前结果，隐藏的已读项不可清除"},{"file":"packages/workbench-app/test/system-motion.test.tsx","name":"MCP原策略仍ready而库读取未返回时，观察到加载并保持禁止写；明确只读不是加载"},{"file":"packages/workbench-app/test/system-motion.test.tsx","name":"SSH、通知灵动岛与工作台导航互斥，Esc 归还焦点且旧弹层无挂载"},{"file":"packages/workbench-app/test/system-motion.test.tsx","name":"从插件返回仍挂载的能力目录时恢复筛选与焦点，后续渲染不抢焦点"},{"file":"packages/workbench-app/test/system-motion.test.tsx","name":"健康中心恢复动作失败时保留检查结果，重试成功后才重新诊断"},{"file":"packages/workbench-app/test/system-motion.test.tsx","name":"全部已读被拒时在岛内显示错误，保留原行并允许重试"},{"file":"packages/workbench-app/test/system-motion.test.tsx","name":"减少动效时成功回执立即移除已读行，刷新尚未完成也不会回弹"},{"file":"packages/workbench-app/test/system-motion.test.tsx","name":"卸载扩展写入期间冻结操作，失败后显示错误并允许重试"},{"file":"packages/workbench-app/test/system-motion.test.tsx","name":"取消 MCP 服务编辑时保留离场表单，重新打开使用新草稿"},{"file":"packages/workbench-app/test/system-motion.test.tsx","name":"插件中心状态可用方向键筛选，发现详情返回原卡片并在减少动效下直接落位"},{"file":"packages/workbench-app/test/system-motion.test.tsx","name":"清已读逐行收缩并保留未读 DOM，回执前刷新=false"},{"file":"packages/workbench-app/test/system-motion.test.tsx","name":"清已读逐行收缩并保留未读 DOM，回执前刷新=true"},{"file":"packages/workbench-app/test/system-motion.test.tsx","name":"清除失败保留已读和未读节点并显示错误，零变化回执也不收缩"},{"file":"packages/workbench-app/test/system-motion.test.tsx","name":"网关主分类与 MCP 标签分别切换，策略筛选 Esc 丢弃选择，应用才刷新结果"},{"file":"packages/workbench-app/test/system-motion.test.tsx","name":"网关授权行通过行尾入口确认撤销，失败和取消保留授权，成功才隐藏"},{"file":"packages/workbench-app/test/system-motion.test.tsx","name":"设置仅保留已访问页的 DOM，减少动效时可即时返回未保存内容"},{"file":"packages/workbench-app/test/system-motion.test.tsx","name":"设置普通动效使用两层 200ms 交叉渐变，减少动效立即回到一层"},{"file":"packages/workbench-app/test/system-motion.test.tsx","name":"通知行打开后读回已读状态，继续复用原按钮"},{"file":"packages/workbench-app/test/system-motion.test.tsx","name":"顶部未读数保留精确名称，展开不写入，按原端点打开提醒"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"同一登录的另一页恢复并换版后按本页末稿退出 before"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"同一登录的另一页恢复并换版后按本页末稿退出 clear"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"同一登录的另一页恢复并换版后按本页末稿退出 corrupt"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"同一登录的另一页恢复并换版后按本页末稿退出 during"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"同一登录的另一页恢复并换版后按本页末稿退出 edited"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"同一登录的另一页恢复并换版后按本页末稿退出 inflight"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"同一登录的另一页恢复并换版后按本页末稿退出 keep"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"同一登录的另一页恢复并换版后按本页末稿退出 lateClear"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"同一登录的另一页恢复并换版后按本页末稿退出 lateQuota"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"同一登录的另一页恢复并换版后按本页末稿退出 otherVersion"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"同一登录的另一页恢复并换版后按本页末稿退出 pendingAccess"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"同一登录的另一页恢复并换版后按本页末稿退出 quota"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"同一登录的另一页恢复并换版后按本页末稿退出 unchanged"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"登录时枚举失败，恢复后先核实未结笔记再退出 dirty"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"登录时枚举失败，恢复后先核实未结笔记再退出 inflight"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"登录时枚举失败，恢复后先核实未结笔记再退出 offline"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"登录时枚举失败，恢复后先核实未结笔记再退出 quota"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"登录枚举失败后无稿，存储恢复时在原页退出 confirm"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"登录枚举失败后无稿，存储恢复时在原页退出 immediate"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"登录枚举失败后无稿，存储恢复时在原页退出 reopen"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"登录枚举失败期间同登录的另一页新写，重试不能收编、清除或部分导出"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"退出 'clear' 顺序 'call' 在 HTTP 确认后同步清除旧树，失败可重试，不等动画和 WS"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"退出 'clear' 顺序 'delete401' 在 HTTP 确认后同步清除旧树，失败可重试，不等动画和 WS"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"退出 'clear' 顺序 'failed' 在 HTTP 确认后同步清除旧树，失败可重试，不等动画和 WS"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"退出 'clear' 顺序 'http' 在 HTTP 确认后同步清除旧树，失败可重试，不等动画和 WS"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"退出 'clear' 顺序 'local' 在 HTTP 确认后同步清除旧树，失败可重试，不等动画和 WS"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"退出 'clear' 顺序 'retry' 在 HTTP 确认后同步清除旧树，失败可重试，不等动画和 WS"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"退出 'clear' 顺序 'storage' 在 HTTP 确认后同步清除旧树，失败可重试，不等动画和 WS"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"退出 'clear' 顺序 'switch' 在 HTTP 确认后同步清除旧树，失败可重试，不等动画和 WS"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"退出 'clear' 顺序 'ws' 在 HTTP 确认后同步清除旧树，失败可重试，不等动画和 WS"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"退出 'export' 顺序 'call' 在 HTTP 确认后同步清除旧树，失败可重试，不等动画和 WS"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"退出 'export' 顺序 'delete401' 在 HTTP 确认后同步清除旧树，失败可重试，不等动画和 WS"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"退出 'export' 顺序 'http' 在 HTTP 确认后同步清除旧树，失败可重试，不等动画和 WS"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"退出 'export' 顺序 'ws' 在 HTTP 确认后同步清除旧树，失败可重试，不等动画和 WS"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"退出 'keep' 顺序 'call' 在 HTTP 确认后同步清除旧树，失败可重试，不等动画和 WS"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"退出 'keep' 顺序 'delete401' 在 HTTP 确认后同步清除旧树，失败可重试，不等动画和 WS"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"退出 'keep' 顺序 'http' 在 HTTP 确认后同步清除旧树，失败可重试，不等动画和 WS"},{"file":"packages/workbench-app/test/web-logout.test.tsx","name":"退出 'keep' 顺序 'ws' 在 HTTP 确认后同步清除旧树，失败可重试，不等动画和 WS"},{"file":"packages/workbench/src/gateway/SshHostGrants.test.tsx","name":"切换库区只改变失效时刻的显示，跨过授权边界时自动收回管理范围"},{"file":"plugins/automations/test/motion-adoption.test.tsx","name":"保留挂载的自动化中心由来源账本再次打开同一计划时，把真实焦点交还详情标题"},{"file":"plugins/automations/test/motion-adoption.test.tsx","name":"创建弹窗的动作、目标、排期与领域选择器由可见标签精确命名"},{"file":"plugins/automations/test/motion-adoption.test.tsx","name":"删除确认的初始焦点在取消上，且说明删除的是哪个计划"},{"file":"plugins/automations/test/motion-adoption.test.tsx","name":"历史详情使用原发生的时间和结果（completed）"},{"file":"plugins/automations/test/motion-adoption.test.tsx","name":"历史详情使用原发生的时间和结果（failed）"},{"file":"plugins/automations/test/motion-adoption.test.tsx","name":"历史详情使用原发生的时间和结果（skipped）"},{"file":"plugins/automations/test/motion-adoption.test.tsx","name":"历史页原生下拉仅同步文本，按历史或当前计划名筛选而不读每条详情"},{"file":"plugins/automations/test/motion-adoption.test.tsx","name":"原计划或发生不符时不开放结果与重试入口"},{"file":"plugins/automations/test/motion-adoption.test.tsx","name":"固定条件可展开查看执行目标与锁定原因，不披露技术编号"},{"file":"plugins/automations/test/motion-adoption.test.tsx","name":"工作台保留有范围的触发记录，并在同一运行结果里切换执行与计划回执"},{"file":"plugins/automations/test/motion-adoption.test.tsx","name":"批量取消不发请求，确认时跳过修订已变化的计划并分别显示结果"},{"file":"plugins/automations/test/motion-adoption.test.tsx","name":"折起的动作选项收到校验错误后自动展开，聚焦并保留原输入"},{"file":"plugins/automations/test/motion-adoption.test.tsx","name":"整理回执分开表示等待、空材料、失败和提交，只报告本次已提交时间"},{"file":"plugins/automations/test/motion-adoption.test.tsx","name":"新建计划的未编辑离场许可在另一实际参与者等待期间收到新输入后失效（vault）"},{"file":"plugins/automations/test/motion-adoption.test.tsx","name":"新建计划的未编辑离场许可在另一实际参与者等待期间收到新输入后失效（window）"},{"file":"plugins/automations/test/motion-adoption.test.tsx","name":"最近触发复用计划抽屉，返回保留滚动和焦点，只读不可修改"},{"file":"plugins/automations/test/motion-adoption.test.tsx","name":"本页排序保留输入顺序和行标识，未排期和从未触发的计划排在末尾"},{"file":"plugins/automations/test/motion-adoption.test.tsx","name":"来源暂停提交确认时看到的原修订，只读来源没有写入口"},{"file":"plugins/automations/test/motion-adoption.test.tsx","name":"核实和重试各自的原效果，已完成效果和只读详情没有写入口"},{"file":"plugins/automations/test/motion-adoption.test.tsx","name":"目录筛选用独立标签命名；专注注册在 kernel，入口返回 home 并保留原计划"},{"file":"plugins/automations/test/motion-adoption.test.tsx","name":"窄屏打开计划后关闭抽屉，焦点回到原行，目录滚动位置不变"},{"file":"plugins/automations/test/motion-adoption.test.tsx","name":"菜单使用本页同修订权限，立即展示且打开菜单不逐行读取详情"},{"file":"plugins/automations/test/motion-adoption.test.tsx","name":"行操作菜单保留锚点，计划暂停的撤销绑定已获回执的新修订"},{"file":"plugins/automations/test/motion-adoption.test.tsx","name":"计划表的名称、时间、结果与单元格留白都从右侧查看，关闭后保留列表"},{"file":"plugins/automations/test/motion-adoption.test.tsx","name":"采用当前修订后，仅写回本地修改，其他触发方式的必填项不阻止保存（可编辑触发方式）"},{"file":"plugins/automations/test/motion-adoption.test.tsx","name":"采用当前修订后，仅写回本地修改，其他触发方式的必填项不阻止保存（固定触发方式）"},{"file":"plugins/automations/test/motion-adoption.test.tsx","name":"预览分别展示候选、真实跳过原因和超出展示范围的数量，预览不创建计划"},{"file":"plugins/automations/test/plan-presentation.test.ts","name":"按资料库时区投影时间，不显示时区名称、偏移量或秒"},{"file":"plugins/automations/test/plan-presentation.test.ts","name":"目录根据当前可见字段显示内置计划覆盖后的间隔，只读到类型时只显示类型"},{"file":"plugins/ledger/test/motion-adoption.test.tsx","name":"U07 按业务日截取当月，其他月份包含闰日和跨年边界"},{"file":"plugins/ledger/test/motion-adoption.test.tsx","name":"U07 摘要仅在金额改变时位移六像素，立即显示精确终值并支持减少动效"},{"file":"plugins/ledger/test/motion-adoption.test.tsx","name":"U07 跨币种转账两端分别保留零位和三位小数以及方向"},{"file":"plugins/ledger/test/motion-adoption.test.tsx","name":"业务日历逐日使用共享触控区域，翻月与流水选择相互独立"},{"file":"plugins/ledger/test/motion-adoption.test.tsx","name":"从固定收支条目保存日历时携带原条目和当前计划修订"},{"file":"plugins/ledger/test/motion-adoption.test.tsx","name":"保存映射并重建核对结果后保留已核对行与手动勾选"},{"file":"plugins/ledger/test/motion-adoption.test.tsx","name":"单月收支直接显示精确金额，点击仍按该月和方向查明细，纯转账不画柱"},{"file":"plugins/ledger/test/motion-adoption.test.tsx","name":"取消导入时撤销暂存的预览，不留半途导入；确认后只提交一次并显示结果"},{"file":"plugins/ledger/test/motion-adoption.test.tsx","name":"只读和归档账本能查账户，禁止新增或记账。仅余额布局不拉月报与流水"},{"file":"plugins/ledger/test/motion-adoption.test.tsx","name":"固定收支与贷款用滑动分类：点击与方向键走同一条选择路径，选中项与面板一致"},{"file":"plugins/ledger/test/motion-adoption.test.tsx","name":"导入向导用分步条的四步：选择账单、核对账单、处理账单行、导入结果"},{"file":"plugins/ledger/test/motion-adoption.test.tsx","name":"总览卡片排序：上/下移按钮改写草稿顺序，取消还原由调用方草稿负责"},{"file":"plugins/ledger/test/motion-adoption.test.tsx","name":"总览按币种精确合计，归档余额计入，默认币种不丢失"},{"file":"plugins/ledger/test/motion-adoption.test.tsx","name":"打开和关闭明细不会重新渲染其所属报表"},{"file":"plugins/ledger/test/motion-adoption.test.tsx","name":"折叠已生成回执不隐藏失败业务日与重试操作"},{"file":"plugins/ledger/test/motion-adoption.test.tsx","name":"报表披露关联可聚焦的具名数据表，保留精确结余、期间和评分规则"},{"file":"plugins/ledger/test/motion-adoption.test.tsx","name":"搜索换请求期间保留同一笔流水的菜单，复制使用最新结果中的流水身份"},{"file":"plugins/ledger/test/motion-adoption.test.tsx","name":"新来源解析后才释放原预览并切换核对（释放失败：false）"},{"file":"plugins/ledger/test/motion-adoption.test.tsx","name":"新来源解析后才释放原预览并切换核对（释放失败：true）"},{"file":"plugins/ledger/test/motion-adoption.test.tsx","name":"普通 HTTP 可从固定收支页面提交通用 UUID v4 草稿"},{"file":"plugins/ledger/test/motion-adoption.test.tsx","name":"更多筛选回显已填项，关闭、返回流水后仍使用相同的最小单位金额"},{"file":"plugins/ledger/test/motion-adoption.test.tsx","name":"更换为无法解析的文件后仍可返回核对并提交原账单"},{"file":"plugins/ledger/test/motion-adoption.test.tsx","name":"更换文件来源前可以返回核对，取消失败保留预览，重试后才关闭"},{"file":"plugins/ledger/test/motion-adoption.test.tsx","name":"窄屏改变类型和金额立即筛选，并用账本唯一币种解释金额"},{"file":"plugins/ledger/test/motion-adoption.test.tsx","name":"第 3 步返回核对：已核对的行和勾选保持原样，不重新读取账单"},{"file":"plugins/mail/test/motion-adoption.test.tsx","name":"切回账号时恢复筛选后的联系人和页窗"},{"file":"plugins/mail/test/motion-adoption.test.tsx","name":"删除邮箱确认的初始焦点在取消上"},{"file":"plugins/mail/test/motion-adoption.test.tsx","name":"单栏时选中对话推入阅读栏；返回邮件列表保住联系人栏的节点与滚动位置，焦点回到那一行"},{"file":"plugins/mail/test/motion-adoption.test.tsx","name":"宽度足够时联系人栏与阅读栏并排，没有返回键，分隔条仍可拖动"},{"file":"plugins/mail/test/motion-adoption.test.tsx","name":"联系人栏的定位覆盖只适用于并排布局"},{"file":"plugins/mail/test/motion-adoption.test.tsx","name":"阅读布局以 Mail 容器的 700px 为界，跨阈值保留会话、滚动与阅读栏"},{"file":"plugins/notes/test/knowledge-detail-pane.test.tsx","name":"U04 Wiki 存在缺口时仍能显示记忆修订，不请求原文或展示候选"},{"file":"plugins/notes/test/knowledge-detail-pane.test.tsx","name":"U04 全部候选超限时不显示空队列"},{"file":"plugins/notes/test/knowledge-detail-pane.test.tsx","name":"U04 受邀 Web 不出现候选与审核入口，也不读取审核来源"},{"file":"plugins/notes/test/knowledge-detail-pane.test.tsx","name":"U04 审核来源超过五百条时仍能看到末页机器"},{"file":"plugins/notes/test/knowledge-detail-pane.test.tsx","name":"U04 记忆末页改类型时回到第一页"},{"file":"plugins/notes/test/knowledge-detail-pane.test.tsx","name":"W04 一次联合查询保留服务端跨类别顺序和证据，翻页沿用同一游标链"},{"file":"plugins/notes/test/knowledge-detail-pane.test.tsx","name":"W04 历史命中只按原引用读旧版，失效游标不会改查其他视图"},{"file":"plugins/notes/test/knowledge-detail-pane.test.tsx","name":"W04 只有原件时给出缺口，选择原文且提交后才重新检索"},{"file":"plugins/notes/test/knowledge-detail-pane.test.tsx","name":"W04 智能体试运行默认联合检索，用户选择条目后才读取，不登记引用"},{"file":"plugins/notes/test/knowledge-detail-pane.test.tsx","name":"W04 来源侧栏只反查原路径，显示片段并按选中的修订打开"},{"file":"plugins/notes/test/knowledge-detail-pane.test.tsx","name":"W04 桌面徽标和队列共用待审筛选，跨过第 20 项后仍能打开候选并返回"},{"file":"plugins/notes/test/knowledge-detail-pane.test.tsx","name":"Wiki 构建记录保留来源和更新时间，不展示内部编号"},{"file":"plugins/notes/test/knowledge-detail-pane.test.tsx","name":"减少动效：推入与返回没有位移动画"},{"file":"plugins/notes/test/knowledge-detail-pane.test.tsx","name":"历史查询按本库时区显示已存时刻，不改写原值"},{"file":"plugins/notes/test/knowledge-detail-pane.test.tsx","name":"技能：宽屏列表与审核详情并排，旧抽屉实现已删除"},{"file":"plugins/notes/test/knowledge-detail-pane.test.tsx","name":"技能：窄屏推入，返回回到原来那一行并保留列表"},{"file":"plugins/notes/test/knowledge-detail-pane.test.tsx","name":"整理失败显示原因、跨日重试时刻和操作，隐藏内部批次与用量"},{"file":"plugins/notes/test/knowledge-detail-pane.test.tsx","name":"整理计划缺少凭据时禁止立即整理，记录给出模型设置提示"},{"file":"plugins/notes/test/knowledge-detail-pane.test.tsx","name":"核心记忆保留证据与省略提示，去掉技术预算面板"},{"file":"plugins/notes/test/knowledge-detail-pane.test.tsx","name":"离开未停顿的记忆输入不会后台搜索，审核与普通列表分别恢复自己的筛选"},{"file":"plugins/notes/test/knowledge-detail-pane.test.tsx","name":"记住独立表单只保存一次，收到真实记忆引用才通知列表，不预读审核或来源"},{"file":"plugins/notes/test/knowledge-detail-pane.test.tsx","name":"记忆快速筛选只发最后一个已停顿词，等待时旧行与旧游标均不可操作"},{"file":"plugins/notes/test/knowledge-detail-pane.test.tsx","name":"记忆筛选：范围在居中对话框里编辑，取消与 Esc 不生效，只有「应用」才改变查询"},{"file":"plugins/notes/test/knowledge-detail-pane.test.tsx","name":"记忆：宽屏分栏下关闭按钮清空详情，选中另一条直接替换"},{"file":"plugins/notes/test/knowledge-detail-pane.test.tsx","name":"记忆：窄屏推入与返回，原行焦点还在；宽窄来回切换保持当前选中"},{"file":"plugins/notes/test/knowledge-memory-ownership.test.ts","name":"memory list, manual capture, individual review, batch review and evidence have separate state owners"},{"file":"plugins/notes/test/notes-feature-intent.test.ts","name":"a failed actual intent reports once, never commits, retries; a closed scope suppresses both late failure and success"},{"file":"plugins/notes/test/notes-feature-intent.test.ts","name":"a pending feature leaves the live document untouched; a newer file intent cancels only publication and still warms reusable code"},{"file":"plugins/notes/test/source-mode-admission.test.tsx","name":"cancel, a different mode, automatic mode assignment, or session replacement rejects late code"},{"file":"plugins/notes/test/source-mode-admission.test.tsx","name":"code failure is not a save failure; retry uses the same transition and cannot bypass a failed save"},{"file":"plugins/notes/test/source-mode-admission.test.tsx","name":"keeps the real current mode; only the last accepted request flushes the latest editable contents"},{"file":"plugins/ssh/test/workbench-motion.test.tsx","name":"'主机目录' 触屏长按拖动、方向键和下移按钮产生相同顺序，取消不提交"},{"file":"plugins/ssh/test/workbench-motion.test.tsx","name":"'工作区面板' 触屏长按拖动、方向键和下移按钮产生相同顺序，取消不提交"},{"file":"plugins/ssh/test/workbench-motion.test.tsx","name":"'快捷命令' 触屏长按拖动、方向键和下移按钮产生相同顺序，取消不提交"},{"file":"plugins/ssh/test/workbench-motion.test.tsx","name":"'监控面板' 触屏长按拖动、方向键和下移按钮产生相同顺序，取消不提交"},{"file":"plugins/ssh/test/workbench-motion.test.tsx","name":"'高亮规则' 触屏长按拖动、方向键和下移按钮产生相同顺序，取消不提交"},{"file":"plugins/ssh/test/workbench-motion.test.tsx","name":"SSH 主机目录跨共享断点恢复桌面并保留已连接的终端"},{"file":"plugins/ssh/test/workbench-motion.test.tsx","name":"SSH 分栏关闭和主动断开核对运行中的终端，取消时保留原连接"},{"file":"plugins/ssh/test/workbench-motion.test.tsx","name":"SSH 分栏的原生拖动句柄保留数据类型和交换目标"},{"file":"plugins/ssh/test/workbench-motion.test.tsx","name":"U10 关闭标签只提交确认前的普通终端和连接代次，拒绝后保留标签"},{"file":"plugins/ssh/test/workbench-motion.test.tsx","name":"U10 已连接按终端恢复工作视图，隔离模板、外部终端及变更的目标"},{"file":"plugins/ssh/test/workbench-motion.test.tsx","name":"U10 跳板首次核对显示当前跳，忽略其他尝试或已改地址的提示"},{"file":"plugins/ssh/test/workbench-motion.test.tsx","name":"主机导入保留选中的文件并通过 StepFlow 往返，关闭不发确认写入"},{"file":"plugins/ssh/test/workbench-motion.test.tsx","name":"主机目录命令保留分组待补齐请求，重试前后焦点回到同一入口"},{"file":"plugins/ssh/test/workbench-motion.test.tsx","name":"切离保活的 SSH 时立即退出模态并保留终端与主机草稿（full）"},{"file":"plugins/ssh/test/workbench-motion.test.tsx","name":"切离保活的 SSH 时立即退出模态并保留终端与主机草稿（reduced）"},{"file":"plugins/ssh/test/workbench-motion.test.tsx","name":"快捷文本与广播关闭时回焦，保留草稿并撤销上次预览"},{"file":"plugins/ssh/test/workbench-motion.test.tsx","name":"普通 HTTP 可以添加带 UUID v4 的高亮规则草稿"},{"file":"plugins/ssh/test/workbench-motion.test.tsx","name":"远端目录树保留唯一根节点，更多菜单同步切换目录与文件表的隐藏项"},{"file":"plugins/ssh/test/workbench-motion.test.tsx","name":"高亮规则的行尾入口要求确认，取消和 Esc 无写入"},{"file":"plugins/tasks/test/task-reminder-plans.test.tsx","name":"0 和 21 项提醒含暂停项，删除须确认，取消回到列表"},{"file":"plugins/tasks/test/task-reminder-plans.test.tsx","name":"2099 年新建成功返回同一浮层，可再次添加"},{"file":"plugins/tasks/test/task-reminder-plans.test.tsx","name":"保存中拒绝 Esc 后断线仍能逐层关闭并重新核对原提醒，绝不重复提交"},{"file":"plugins/tasks/test/task-reminder-plans.test.tsx","name":"创建时间按全局时区解释，响应丢失用原意图核对，多条提醒共享中心的 planId 与 revision"},{"file":"plugins/tasks/test/task-reminder-plans.test.tsx","name":"已过和恰好到达的绝对时间不可保存启用提醒"},{"file":"plugins/tasks/test/task-reminder-plans.test.tsx","name":"引擎确认到期提醒未创建后退出核对，可重新填写有效时间"},{"file":"plugins/tasks/test/task-reminder-plans.test.tsx","name":"提醒删除取消回原删除键、成功回相邻可用键，正文滚动保持而计划操作仅执行一次"},{"file":"plugins/tasks/test/task-reminder-plans.test.tsx","name":"提醒真实浮层以同一正文区展示加载、失败重试和空态，保留外层头部"},{"file":"plugins/tasks/test/task-reminder-plans.test.tsx","name":"断续显示的已知长排期可查看完整文字，关闭提醒恢复原触发者"},{"file":"plugins/tasks/test/task-reminder-plans.test.tsx","name":"暂停和删除使用列表修订，删除最后一条后仍能添加"},{"file":"plugins/tasks/test/task-reminder-plans.test.tsx","name":"未知提醒到时后按同一意图核对原计划"},{"file":"plugins/tasks/test/task-reminder-plans.test.tsx","name":"未知提醒经 cancel 离场并重开，仍能核对原计划"},{"file":"plugins/tasks/test/task-reminder-plans.test.tsx","name":"未知提醒经 close 离场并重开，仍能核对原计划"},{"file":"plugins/tasks/test/task-reminder-plans.test.tsx","name":"未知提醒经 escape 离场并重开，仍能核对原计划"},{"file":"plugins/tasks/test/task-reminder-plans.test.tsx","name":"每周提醒按资料库日期决定星期，每日不附带星期"},{"file":"plugins/tasks/test/task-reminder-plans.test.tsx","name":"真实保存中的 Esc 不关闭提醒、不将焦点移出；结算后再 Esc 正常只关闭外层且只写一次"},{"file":"plugins/tasks/test/task-reminder-plans.test.tsx","name":"自动化中心复用同一意图核对，明确以暂停状态创建"},{"file":"plugins/tasks/test/task-reminder-plans.test.tsx","name":"自动化缺失时显示原因；读取现有计划可用但写入受限时仍提供中心入口"},{"file":"plugins/tasks/test/task-reminder-plans.test.tsx","name":"详情 close 后重开，仍使用同一任务的未知提醒意图"},{"file":"plugins/tasks/test/task-reminder-plans.test.tsx","name":"详情 switch 后重开，仍使用同一任务的未知提醒意图"},{"file":"plugins/tasks/test/task-reminder-plans.test.tsx","name":"详情在原请求尚未结算时重挂，结算前不能从待核对入口重复创建"},{"file":"plugins/tasks/test/task-reminder-plans.test.tsx","name":"跟进面板在只读时仅允许返回原计划，改期与取消使用打开时的原修订"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"2099 年月历新任务的行归位后可立刻打开详情"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"A19 completed 长列表有界装配，保留集合位置与离屏原焦点"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"A19 search 长列表有界装配，保留集合位置与离屏原焦点"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"A19 与编辑内容无关的重绘不发脏信号，原任务卸载后不再保留或写入草稿"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"A19 同一任务仅有一个已提交详情会话，旧会话卸载后不能再冻结或保存"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"A19 外部新建动作只随接收者订阅且始终使用最新已提交草稿"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"A19 小日期与同日长组混合仍由外层日期和内层任务各自限制装配"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"A19 数百个完成日期仅装配可见日，跨日期保留折叠、逻辑多选和原焦点"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"Agent 未选 CLI 时允许切页和点击空白收起，重新打开恢复草稿，不提交无效配置"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"Agent 详情、列表和运行面板只订阅同一批输入摘要，外部命中按实际版本加入"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"Plus 双击保留原始标题和直属分类，创建失败后按同一意图重试"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"S7 分类回滚后重开工作台，继续恢复只提交原删除号"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"T2 来源改期独立递增计划修订，中心跳转保护正文"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"U05 五秒内同步更新接下来、日期组和父子分类数量，撤销不移动行或写入"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"U05 新建草稿保留前置，目标失效时阻止提交并允许清除"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"U05 日历方向键跨月保留日期焦点、每天的输入草稿和同日顺序"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"U05 详情勾选立即写入，失败前后均不画完成或提供撤销"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"browser 从存储独立恢复的详情 A 不消费新快速草稿 B"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"desktop 从存储独立恢复的详情 A 不消费新快速草稿 B"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"tasks.new 经导航确认后打开详细新建，首次加载期间重复请求只开一次"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"三栏按容器宽度：≥980 有两条分隔线，中等宽度没有，窄容器单栏"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"中文组合期间离焦仅在结束后保存一次，旧回执不覆盖后续编辑"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"他端删除已建任务后重开可重试，确认放弃只清本地续办记录，同范围可以再新建"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"任务目录取消不写入，过滤已删除机器，更换目录清除模型与会话"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"任务读取失败：显示原因与重新读取，重试重新请求列表"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"保存后在退场动画中重开编辑器，聚焦干净的新标题并忽略旧退场"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"关系图重读后已开的详情移除删掉的前置，该任务可再次添加"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"其他窗口只改了正文时合并最新基线并自动重交标题"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"分类删除首次无缓存，预览到达后冻结版本和计数，刷新后仍提交首次范围"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"分类复制、移动校验、删除预览版本及刷新后原操作恢复"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"切换任务先处理原正文，失败保留草稿，重试保存后才导航"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"列表与详情切换布局中，保存新任务后直接打开该任务的详情"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"千条 Next 分组只装配窗口内的任务，跨窗口保留集合位置和焦点"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"单栏导航搜索 Enter 后焦点回到当前页标题"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"单栏导航搜索 Esc 后焦点回到当前页标题"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"原操作结果未知时重试只核对，确认成功后保留在途新输入"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"发表评论并完成先送出评论，完成预览仍可撤销且不写状态"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"取消、拒收或失败（cancel）不执行删除收缩"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"取消、拒收或失败（error）不执行删除收缩"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"取消、拒收或失败（refuse）不执行删除收缩"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"只读 Vault：提示只读，快速添加与圆圈都不可用"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"只读 task 保留评论时间线，评论、快捷键、状态和提醒均零写入"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"只读 vault 保留评论时间线，评论、快捷键、状态和提醒均零写入"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"只读人工任务详情先显示属性和描述，再列资源、标签及前后关系"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"只读纯文本详情没有富文本消费者时不请求整个资料库的引用索引"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"只读详情描述的 wiki 链接 项目/深层/会议 纪要.mdx 使用内嵌阅读布局并保持宿主路径"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"只读详情描述的 wiki 链接 首页文案.md 使用内嵌阅读布局并保持宿主路径"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"同库同代重复挂载，新先卸载不误撤现任或复活旧连接，按资源各补写一次"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"同库同代重复挂载，旧先卸载不误撤现任或复活旧连接，按资源各补写一次"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"后台刷新时区失败不卸载工作台：编辑草稿与撤销窗口存活，显示重试条且沿用全局时区"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"回执丢失时读权限不足或读失败不重写，完整值不一致时沿用首次幂等键；清空 saved:false 结清"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"失效同步冻结 Agent 正文差量及在途操作，不触发额外写入"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"失联回执完成后保留发送期间撤回的字段，以最新版本显示差异"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"完成前置的回执后仍显示原投影，权威列表到齐才一起移走前置并解锁后续"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"完成回执与读取先到时，原任务行保留至收行动画结束"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"完成预览不写盘；5 秒到期后才写入 tasks.setStatus"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"宽屏关闭时在移除详情前归还原行焦点"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"工作台切模块与窗口退出共用写入屏障，失败时保留表单"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"已完成页按完成日分组，新到旧"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"已建单响应丢失后按原提醒时间核对且仅补缺失提醒（已存在）"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"已建单响应丢失后按原提醒时间核对且仅补缺失提醒（核对失败后重开）"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"已建单响应丢失后按原提醒时间核对且仅补缺失提醒（缺失）"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"已建单响应丢失后按原提醒时间核对且仅补缺失提醒（补写回执丢失）"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"已有任务编辑中撤权，失焦拒写并保留可复制的修改"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"已有时区的工作台在后台读取失败后仍能重试"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"已清边但分类仍在的删除操作刷新后可打开回执，并重新预览该分类"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"已离开的任务才收到版本冲突时不再读旧任务，也不污染新打开的详情"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"并发修改冲突可通过宿主复制完整本地字段，拒绝和成功均有反馈，取消离开保留编辑"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"当前分类下新建子分类只填名称，失败保留原输入和写入意图"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"恢复详细草稿后保存，只在胶囊仍是来源版本时清空（乙）"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"恢复详细草稿后保存，只在胶囊仍是来源版本时清空（甲）"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"打开详情接收外部正文和新修订，已有本地草稿时保留编辑基线"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"批量仅全选当前可见行，串联按顺序，成环与冲突可见，混合状态可完成、重开及移动"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"批量完成遇到同项新增等待原因时重新披露，等再次确认才提交新集合"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"批量完成遇到新增等待项时重新披露，等再次确认才提交新集合"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"按 ID 聚合分类、同名分支分开，折叠选中分类只改变导航"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"按命中身份打开任务：首次时区读取期间收到请求，列表尚未包含任务时也能显示详情"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"接下来 1000 项首组前插后保留第二行的展开与焦点"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"接下来 2 项首组前插后保留第二行的展开与焦点"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"接下来只显示非空分组，顺序为已逾期、今天、7 天内、以后、无截止时间，组标题带条数"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"接下来长组保留标题顺序，前段增删后后段标题仍持有焦点和选择"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"放弃只读任务修改后移除超限另存入口，旧文件的迟到回执不报告新稿已保存"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"文件夹页的列表/关系图切换：默认列表（带依赖轨道），切到关系图才加载并与列表共用同一选中任务和详情"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"断线未决更新在原身份重开后先查原意图，再比对最新版本并沿用未受理的原键"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"新任务失焦、关窗与重开只保留草稿，切换身份不可见，原身份明确保存才创建"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"新建详情空标签、加标签后再回车及原生隐式提交都不建单，确认按钮才创建"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"新连接扫描早于旧回执，旧写已落盘仍由新连接直读确认，不重写也不回放业务"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"日历日期切换后，迟到的 error 回执只影响提交日草稿"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"日历日期切换后，迟到的 success 回执只影响提交日草稿"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"旧修订晚到失败不释放新修订，掉线后保持 A 绑定，B 的同名草稿独立"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"旧修订晚到成功不释放新修订，掉线后保持 A 绑定，B 的同名草稿独立"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"旧连接排队工作不发出且不报成功，接管者只补同修订带 attempt 的最后快照"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"显式选择分类  才写入归属"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"显式选择分类 new-folder 才写入归属"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"月历跨月、工作台时区切换与选日预填，截止完成同日只列一行"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"未修改详细表单时，重新打开使用当前快速草稿"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"未安装 CLI 时，切到 Agent 仍显示执行目标，选目录后说明不可用原因"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"未知写入已保存或已清空时只读确认，旧读取跨连接返回不能带旧权限续写"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"标签输入法确认和停留的标点不提前建标签或提交，结束后仅确认按钮创建"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"树保留分类颜色、同级顺序与改父级入口"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"桌面快速栏断线写失败保护离开与关窗，换连接代次保留最后修订，恢复后无须击键即可补写回读"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"桌面按完整草稿判断 100,000 字符复制上限，超限可另存且不截断（超限 false）"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"桌面按完整草稿判断 100,000 字符复制上限，超限可另存且不截断（超限 true）"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"正文 flush 失败与输入法确认均保留当前位置，重试前零写入"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"正文 flush 期间确认失效只导出差量，flush 结束也不发送原提交"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"正文端口就绪不重渲任务表单，保存仍刷新并读取正文"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"浏览器 T2 失效先冻结，异 Key/Vault 隔离，同 Key 显式核对版本后恢复"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"浏览器恢复核对原意图，结果未知保持冻结，完成回执不重发"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"滤选取消和应用都保留共享离场，取消丢弃未应用选项"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"父分类批选在列表和图切换时保留可见勾选，只提交仍勾选的一项"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"目录选择返回时草稿已切换为人工任务，不登记迟到的本机目录、不重开执行配置"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"真实保留面板仅为已接收的笔记打开恢复原任务身份，普通离场仍收起"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"窄容器进入详情后返回，焦点回到列表里的任务标题"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"窄容器里关系图竖排"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"窄屏堆叠详情覆盖关系图时，Esc 交给当前可交互表面"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"窄屏导航覆盖关系图时，Esc 交给当前可交互表面"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"筛选后没有可做任务：显示筛选空状态，「看全部」清除筛选"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"缺失分类的标题差量沿用原版本，冲突核对后只重交本人编辑"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"行删除事件先于回执，原位保留至收缩结束后交接焦点"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"详情不展示排序值，差量保存只提交修改的正文"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"详情从独立卡片添加前置和后续，移除先确认两个端点"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"详情只保留截止日期日历，并在取消后回到属性按钮"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"详情来源被删除时避开折叠组，返焦到仍可见的相邻任务"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"详情高度变化时露出当前编辑字段，不抢回已经移出详情的焦点"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"详细新建按原型顺序排列通用字段，Agent 目标接在正文之后"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"详细新建经 backdrop 关闭且恢复字段，保存后清空"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"详细新建经 cancel 关闭且恢复字段，保存后清空"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"详细新建经 esc 关闭且恢复字段，保存后清空"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"采用新版仅放弃冲突标题，同时保存未冲突正文"},{"file":"plugins/tasks/test/tasks-module.test.tsx","name":"首次读取时区失败只显示读取状态与重试，不渲染工作台"},{"file":"packages/ui/test/access-style-topology.test.ts","name":"adjustable splitters and grid handles are workspace-only, including their pointer and keyboard feedback"},{"file":"packages/editor/test/source-view-ownership.test.ts","name":"keeps full-source find-panel styles on the actual SourceEditor edge, not the rich stylesheet"}];
const a14R21CaseNames = [{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/components/SrcAutocomplete.dom.test.tsx","name":"SrcAutocomplete — keyboard handling Enter with a highlighted suggestion picks the suggestion, NOT onSubmit"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/components/SrcAutocomplete.dom.test.tsx","name":"SrcAutocomplete — keyboard handling Enter with no highlighted suggestion calls onSubmit (Tab rename Enter-commits-and-closes)"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/components/SrcAutocomplete.dom.test.tsx","name":"SrcAutocomplete — keyboard handling Enter with no matching suggestions does NOT call onChange (no phantom selection)"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/components/SrcAutocomplete.dom.test.tsx","name":"SrcAutocomplete — keyboard handling Escape closes the popover (subsequent click reopens it)"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/components/SrcAutocomplete.dom.test.tsx","name":"SrcAutocomplete — open behavior autofocus keeps the popover closed; clicking opens up to 8 source-order items"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/components/SrcAutocomplete.dom.test.tsx","name":"SrcAutocomplete — open behavior click with zero matching assets → popover stays closed (no chrome flash)"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/components/SrcAutocomplete.dom.test.tsx","name":"SrcAutocomplete — open behavior descriptor accept filters assets before display (image accept → no mp4 in list)"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/components/SrcAutocomplete.dom.test.tsx","name":"SrcAutocomplete — popover width tracks the trigger PopoverContent uses the Tailwind v4 implicit-var width syntax (`w-(...)`, not `w-[...]`)"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/components/SrcAutocomplete.dom.test.tsx","name":"SrcAutocomplete — selection contract clicking a suggestion emits onChange with leading-slash server-absolute path"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/components/SrcAutocomplete.dom.test.tsx","name":"SrcAutocomplete — selection contract typing then Enter on the highlighted item emits onChange with the path"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/composer-mention/composer-mention.test.ts","name":"createMentionCorpus — default corpus the default fetch opts into folders — the composer is the one folder consumer"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/composer-mention/composer-mention.test.ts","name":"createMentionCorpus — fetch retry contract a rejected first fetch leaves the corpus unloaded so the next @ re-fetches"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/composer-mention/composer-mention.test.ts","name":"createMentionCorpus — fetch retry contract a successful fetch loads once and caches — no re-fetch on the next @"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/composer-mention/composer-mention.test.ts","name":"createMentionCorpus — fetch retry contract reset() clears the cache so the next @ re-fetches"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/composer-mention/composer-mention.test.ts","name":"createMentionCorpus — fetch retry contract the corpus assigns `kind: file` to pages/assets and `kind: folder` to folders"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/composer-mention/composer-mention.test.ts","name":"createMentionCorpus — what the empty picker shows first a folder the chat attached is pinned like a file"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/composer-mention/composer-mention.test.ts","name":"createMentionCorpus — what the empty picker shows first a long chat cannot push the workspace out of the default list"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/composer-mention/composer-mention.test.ts","name":"createMentionCorpus — what the empty picker shows first a typed query searches as it always did and ignores recency"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/composer-mention/composer-mention.test.ts","name":"createMentionCorpus — what the empty picker shows first an attached path that is no longer in the workspace is simply skipped"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/composer-mention/composer-mention.test.ts","name":"createMentionCorpus — what the empty picker shows first an extension-qualified open doc still pins its page"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/composer-mention/composer-mention.test.ts","name":"createMentionCorpus — what the empty picker shows first the document being edited comes first, then what the chat already attached"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/composer-mention/composer-mention.test.ts","name":"createMentionCorpus — what the empty picker shows first with nothing to go on, the order is the workspace order as before"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/composer-mention/composer-mention.test.ts","name":"pageItemToPath a folder serializes to its bare path with no .md suffix"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/composer-mention/composer-mention.test.ts","name":"pageItemToPath a kind-less item is treated as a page (gains .md)"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/composer-mention/composer-mention.test.ts","name":"pageItemToPath a page docName gains the .md suffix"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/composer-mention/composer-mention.test.ts","name":"pageItemToPath a top-level folder serializes to its bare name"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/composer-mention/composer-mention.test.ts","name":"pageItemToPath an asset strips its leading slash and keeps its extension"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/composer-mention/mention-rank-slow.dom.test.tsx","name":"a real composer keeps the current editor and filters the latest query when the first rank chunk outlives Escape and reopen"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/composer-mention/mention-rank-slow.dom.test.tsx","name":"selecting the real unresolved WikiLink row inserts the exact typed target once"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/suggestion-atomicity.dom.test.tsx","name":"Suggestion-surface insertion is a single transaction composer mention (@): selecting an item dispatches exactly one doc-changing transaction"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/suggestion-atomicity.dom.test.tsx","name":"Suggestion-surface insertion is a single transaction wiki-link suggestion ([[): selecting an item dispatches exactly one doc-changing transaction"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/suggestion-ime-triggers.dom.test.tsx","name":"'composer / command' with a Japanese input method a ASCII trigger composed by the IME opens no menu until the composition commits"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/suggestion-ime-triggers.dom.test.tsx","name":"'composer / command' with a Japanese input method a full-width trigger composed by the IME opens no menu until the composition commits"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/suggestion-ime-triggers.dom.test.tsx","name":"'composer / command' with a Japanese input method a full-width trigger glued to a preceding word stays prose, like the ASCII one"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/suggestion-ime-triggers.dom.test.tsx","name":"'composer / command' with a Japanese input method a second trigger glued into the query closes the menu, whichever width either is"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/suggestion-ime-triggers.dom.test.tsx","name":"'composer / command' with a Japanese input method an open menu keeps filtering while the IME composes its query"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/suggestion-ime-triggers.dom.test.tsx","name":"'composer / command' with a Japanese input method the ASCII trigger after an ideographic space opens the menu"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/suggestion-ime-triggers.dom.test.tsx","name":"'composer / command' with a Japanese input method the full-width trigger after an ideographic space opens the menu"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/suggestion-ime-triggers.dom.test.tsx","name":"'composer / command' with a Japanese input method the full-width trigger opens the menu at the start of a line"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/suggestion-ime-triggers.dom.test.tsx","name":"'composer / command' with a Japanese input method the query stops at an ideographic space"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/suggestion-ime-triggers.dom.test.tsx","name":"'composer @ mention' with a Japanese input method a ASCII trigger composed by the IME opens no menu until the composition commits"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/suggestion-ime-triggers.dom.test.tsx","name":"'composer @ mention' with a Japanese input method a full-width trigger composed by the IME opens no menu until the composition commits"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/suggestion-ime-triggers.dom.test.tsx","name":"'composer @ mention' with a Japanese input method a full-width trigger glued to a preceding word stays prose, like the ASCII one"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/suggestion-ime-triggers.dom.test.tsx","name":"'composer @ mention' with a Japanese input method a second trigger glued into the query closes the menu, whichever width either is"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/suggestion-ime-triggers.dom.test.tsx","name":"'composer @ mention' with a Japanese input method an open menu keeps filtering while the IME composes its query"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/suggestion-ime-triggers.dom.test.tsx","name":"'composer @ mention' with a Japanese input method the ASCII trigger after an ideographic space opens the menu"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/suggestion-ime-triggers.dom.test.tsx","name":"'composer @ mention' with a Japanese input method the full-width trigger after an ideographic space opens the menu"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/suggestion-ime-triggers.dom.test.tsx","name":"'composer @ mention' with a Japanese input method the full-width trigger opens the menu at the start of a line"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/suggestion-ime-triggers.dom.test.tsx","name":"'composer @ mention' with a Japanese input method the query stops at an ideographic space"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/suggestion-ime-triggers.dom.test.tsx","name":"'editor / menu' with a Japanese input method a ASCII trigger composed by the IME opens no menu until the composition commits"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/suggestion-ime-triggers.dom.test.tsx","name":"'editor / menu' with a Japanese input method a full-width trigger composed by the IME opens no menu until the composition commits"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/suggestion-ime-triggers.dom.test.tsx","name":"'editor / menu' with a Japanese input method a full-width trigger glued to a preceding word stays prose, like the ASCII one"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/suggestion-ime-triggers.dom.test.tsx","name":"'editor / menu' with a Japanese input method a second trigger glued into the query closes the menu, whichever width either is"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/suggestion-ime-triggers.dom.test.tsx","name":"'editor / menu' with a Japanese input method an open menu keeps filtering while the IME composes its query"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/suggestion-ime-triggers.dom.test.tsx","name":"'editor / menu' with a Japanese input method the ASCII trigger after an ideographic space opens the menu"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/suggestion-ime-triggers.dom.test.tsx","name":"'editor / menu' with a Japanese input method the full-width trigger after an ideographic space opens the menu"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/suggestion-ime-triggers.dom.test.tsx","name":"'editor / menu' with a Japanese input method the full-width trigger opens the menu at the start of a line"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/suggestion-ime-triggers.dom.test.tsx","name":"'editor / menu' with a Japanese input method the query stops at an ideographic space"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/suggestion-ime-triggers.dom.test.tsx","name":"picking an item replaces the full-width trigger like the ASCII one composer / command at message start: ／rev becomes the /review pill"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/suggestion-ime-triggers.dom.test.tsx","name":"picking an item replaces the full-width trigger like the ASCII one composer / command mid-message: ／rev completes to plain /review"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/suggestion-ime-triggers.dom.test.tsx","name":"picking an item replaces the full-width trigger like the ASCII one composer @ mention: the mention chip replaces ＠ and its query"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/suggestion-ime-triggers.dom.test.tsx","name":"picking an item replaces the full-width trigger like the ASCII one editor / menu: picking a heading consumes ／ and its query"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-cold-owner.dom.test.ts","name":"importing the three production suggestion owners and opening empty @ leave the search engine cold"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-demand-lifecycle.test.ts","name":"one exact search owner, without an alternate ranking or index a rejected chunk exposes a recoverable failure, never displays approximate matches, and retries the same exact query"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-demand-lifecycle.test.ts","name":"one exact search owner, without an alternate ranking or index dismiss/reopen with the same query cannot publish an old result or cache an old RPC"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-demand-lifecycle.test.ts","name":"one exact search owner, without an alternate ranking or index empty [[ and empty page# use their original orders without loading; concurrent nonempty page/anchor use one module"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-demand-lifecycle.test.ts","name":"one exact search owner, without an alternate ranking or index mention search failure and late completion do not supplant a newer empty @ or lose the raw field on retry"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-suggestion.test.ts","name":"autocompleteBoost boosts the current page and link-graph neighbors, neighbor > current"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-suggestion.test.ts","name":"autocompleteBoost combines penalty and link boost additively (a linked skill is still demoted)"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-suggestion.test.ts","name":"autocompleteBoost penalizes skill-folder docs"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-suggestion.test.ts","name":"autocompleteBoost returns 0 for an ordinary doc with empty context"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-suggestion.test.ts","name":"buildAnchorItems filters headings by anchorQuery"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-suggestion.test.ts","name":"buildAnchorItems maps HeadingEntry fields correctly to WikiLinkSuggestionItem"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-suggestion.test.ts","name":"buildAnchorItems returns all headings when anchorQuery is empty"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-suggestion.test.ts","name":"buildAnchorItems returns empty array when no headings match"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-suggestion.test.ts","name":"buildSuggestionItems matches by docName when title differs"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-suggestion.test.ts","name":"buildSuggestionItems never emits a folder row, typed or empty query"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-suggestion.test.ts","name":"buildSuggestionItems returns a selectable create action when there are no matches"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-suggestion.test.ts","name":"buildSuggestionItems returns all pages (up to MAX_ITEMS) when query is empty"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-suggestion.test.ts","name":"buildSuggestionItems returns matching pages when results exist"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-suggestion.test.ts","name":"buildSuggestionItems returns referenced asset suggestions"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-suggestion.test.ts","name":"computeFallbackAttrs anchor mode: anchor null when anchor query is whitespace-only"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-suggestion.test.ts","name":"computeFallbackAttrs anchor mode: anchor null when only hash is typed"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-suggestion.test.ts","name":"computeFallbackAttrs anchor mode: inserts target + anchor when both present"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-suggestion.test.ts","name":"computeFallbackAttrs leading hash is treated as page mode, not anchor mode"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-suggestion.test.ts","name":"computeFallbackAttrs page mode: derives unresolved link attrs from query"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-suggestion.test.ts","name":"computeFallbackAttrs page mode: slug equals original when already slugified"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-suggestion.test.ts","name":"computeFallbackAttrs returns null for empty query (unslugable)"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-suggestion.test.ts","name":"computeFallbackAttrs returns null for whitespace-only query"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-suggestion.test.ts","name":"context-aware ranking empty query without context preserves source order (byte-identical to slice)"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-suggestion.test.ts","name":"context-aware ranking empty query: neighbors and current page float up, skills sink"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-suggestion.test.ts","name":"context-aware ranking typed query: a boosted neighbor ranked outside the natural top-8 still surfaces"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-suggestion.test.ts","name":"context-aware ranking typed query: a linked neighbor outranks an equal-tier non-linked match"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-suggestion.test.ts","name":"context-aware ranking typed query: a skill is deprioritized below a stronger non-skill match but still listed"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-suggestion.test.ts","name":"fetchPages a folder row survives and maps to a kind:\"folder\" PageItem"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-suggestion.test.ts","name":"fetchPages a hidden path is kept as a referenced asset but dropped as an unreferenced file"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-suggestion.test.ts","name":"fetchPages a top-level folder titles from its bare path"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-suggestion.test.ts","name":"fetchPages an unreferenced file is surfaced as a suggestible asset"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-suggestion.test.ts","name":"fetchPages files with an empty path are dropped"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-suggestion.test.ts","name":"fetchPages folders are excluded by default — the wiki-link pickers must never see them"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-suggestion.test.ts","name":"fetchPages folders with an empty path are dropped"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-suggestion.test.ts","name":"fetchPages hidden files are dropped: dot-segments and HIDDEN_CONFIG_BASENAMES"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-suggestion.test.ts","name":"fetchPages keeps pages, assets, files, and folders together"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-suggestion.test.ts","name":"isSkillFolderDoc does not match ordinary docs or look-alike folder names"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-suggestion.test.ts","name":"isSkillFolderDoc matches docs under .agents / .claude / .cursor at any depth"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-suggestion.test.ts","name":"loadWikiLinkContext degrades to no neighbors when a response body is malformed"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-suggestion.test.ts","name":"loadWikiLinkContext degrades to the still-successful side when one endpoint errors (HTTP 500)"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-suggestion.test.ts","name":"loadWikiLinkContext drops a self-link so the current page earns the current-page boost, not the neighbor boost"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-suggestion.test.ts","name":"loadWikiLinkContext merges outgoing doc links with incoming sources and excludes external links"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-suggestion.test.ts","name":"loadWikiLinkContext returns an empty context for a null docName without fetching"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-suggestion.test.ts","name":"page/folder docName collision folders and assets stay suggestible under the explicit scopes"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-suggestion.test.ts","name":"page/folder docName collision query matching the colliding name returns page and folder as distinct items"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-suggestion.test.ts","name":"page/folder docName collision typed query filters instead of throwing"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-suggestion.test.ts","name":"parseQuery anchor mode when # has non-empty left side"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-suggestion.test.ts","name":"parseQuery anchor mode with empty anchor query"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-suggestion.test.ts","name":"parseQuery page mode for empty query"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-suggestion.test.ts","name":"parseQuery page mode when # is at position 0"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-suggestion.test.ts","name":"parseQuery page mode when query has no #"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-suggestion.test.ts","name":"wikiLinkMatcher matches [[ after preceding text"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-suggestion.test.ts","name":"wikiLinkMatcher matches [[ at start of block"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-suggestion.test.ts","name":"wikiLinkMatcher matches [[ with anchor query (# included in query)"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-suggestion.test.ts","name":"wikiLinkMatcher matches [[ with query text"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-suggestion.test.ts","name":"wikiLinkMatcher returns null when ] appears after [[ (closed bracket)"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-suggestion.test.ts","name":"wikiLinkMatcher returns null when no [[ found"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/plugins/wiki-link-completion-demand.dom.test.ts","name":"the real Markdown CodeMirror language service leaves ordinary text, [[ and page# cold, then yields exact page/anchor options"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/plugins/wiki-link-source.destination.test.ts","name":"buildSourceWikiLinkLookup asset paths drop the leading slash the documents API adds"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/plugins/wiki-link-source.destination.test.ts","name":"buildSourceWikiLinkLookup folders are not documents"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/plugins/wiki-link-source.destination.test.ts","name":"source destination preserves Markdown target identity NOTES/BETA.MDX routes to notes/beta with its heading"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/plugins/wiki-link-source.destination.test.ts","name":"source destination preserves Markdown target identity beta.md routes to notes/beta with its heading"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/plugins/wiki-link-source.destination.test.ts","name":"source destination preserves Markdown target identity fallback.md routes to fallback-md with its heading"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/plugins/wiki-link-source.destination.test.ts","name":"source destination preserves Markdown target identity notes/beta.md routes to notes/beta with its heading"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/plugins/wiki-link-source.destination.test.ts","name":"source destination preserves Markdown target identity reports.md routes to reports/index with its heading"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/plugins/wiki-link-source.destination.test.ts","name":"source destination preserves Markdown target identity x.md routes to x.md with its heading"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/plugins/wiki-link-source.destination.test.ts","name":"source destination preserves Markdown target identity x.md.md routes to x.md with its heading"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/plugins/wiki-link-source.destination.test.ts","name":"source-mode wiki-link destination a dot-free bare name opens a document route"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/plugins/wiki-link-source.destination.test.ts","name":"source-mode wiki-link destination a target naming a dotted-filename document opens a document route"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/plugins/wiki-link-source.destination.test.ts","name":"source-mode wiki-link destination a target naming a real asset opens the asset viewer at its indexed path"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/plugins/wiki-link-source.destination.test.ts","name":"source-mode wiki-link destination a target naming nothing at all still opens the asset viewer"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/plugins/wiki-link-source.destination.test.ts","name":"source-mode wiki-link destination an anchor rides along on a document route"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/plugins/wiki-link-source.destination.test.ts","name":"source-mode wiki-link destination an empty target names nothing to open"},{"file":"packages/editor/src/vendor/open-knowledge/app/src/editor/plugins/wiki-link-source.destination.test.ts","name":"source-mode wiki-link destination an external target is handed to the external opener, not a hash route"}];
const a14R23CaseNames = [{"file":"apps/desktop/test/renderer-style-slot-order.test.ts","name":"Vite puts the real compiled appearance before named style slots in both production HTML projections"},{"file":"apps/desktop/test/retired-renderer-css.test.ts","name":"global entry no longer ships rules whose every alternative belonged to a removed view"},{"file":"apps/desktop/test/retired-renderer-css.test.ts","name":"the active replacement views still have each visible layout in their actual stylesheet"},{"file":"packages/ui/test/access-style-topology.test.ts","name":"adjustable splitters and grid handles are workspace-only, including their pointer and keyboard feedback"},{"file":"packages/ui/test/access-style-topology.test.ts","name":"gate and workspace install each canonical stylesheet exactly once, in its original order, with its original layer"},{"file":"packages/ui/test/access-style-topology.test.ts","name":"the authenticated workbench is not a runtime static import while checking a vault or web key"}];
const a14ArchiveCaseNames = [{"file":"plugins/notes/test/archive-browser.test.tsx","name":"U04 从记录详情改名时不会重开已经关闭的类型标签"},{"file":"plugins/notes/test/archive-browser.test.tsx","name":"U04 类型改名保留当前记录，切库后丢弃迟到回执"},{"file":"plugins/notes/test/archive-browser.test.tsx","name":"U04 类型改名按回执重映射全部标签，未保存或写入失败时保留表单和原位置"},{"file":"plugins/notes/test/archive-browser.test.tsx","name":"减少动效：回执之后行直接移除"},{"file":"plugins/notes/test/archive-browser.test.tsx","name":"减少动效：推入与返回不播放位移，直接是终态"},{"file":"plugins/notes/test/archive-browser.test.tsx","name":"列表确认绑定打开时展示的档案，查询刷新后仍提交原修订"},{"file":"plugins/notes/test/archive-browser.test.tsx","name":"删除失败：行不收起，错误留在确认框里"},{"file":"plugins/notes/test/archive-browser.test.tsx","name":"只读档案以真实能力目录与资料库状态决定字段操作，保留异常和未知字段且不写入"},{"file":"plugins/notes/test/archive-browser.test.tsx","name":"可写档案以真实能力目录与资料库状态决定字段操作，保留异常和未知字段且不写入"},{"file":"plugins/notes/test/archive-browser.test.tsx","name":"回收站不可用：只进入永久删除确认，行保持"},{"file":"plugins/notes/test/archive-browser.test.tsx","name":"宽屏分栏：列表与档案页同时可见，点行只填充右侧，当前行被标出"},{"file":"plugins/notes/test/archive-browser.test.tsx","name":"宽窄切换保持当前档案，焦点留在档案页内而不落到页面"},{"file":"plugins/notes/test/archive-browser.test.tsx","name":"收到 removed 回执后才收起：先标记收起，动画结束后卸载并把焦点交给相邻行"},{"file":"plugins/notes/test/archive-browser.test.tsx","name":"档案变化事件先刷新列表、回执后到：原行保持位置并在成功后完成收缩和回焦"},{"file":"plugins/notes/test/archive-browser.test.tsx","name":"档案正文组合中会话同步但不写盘，取消无写入，确认仅保存最终正文与原有字段"},{"file":"plugins/notes/test/archive-browser.test.tsx","name":"档案首页、类型集合、记录和正文编辑均有各自有界所有者"},{"file":"plugins/notes/test/archive-browser.test.tsx","name":"窄屏推入与返回：列表实例不重建，搜索词、滚动位置和原来那一行的焦点都在"},{"file":"plugins/notes/test/archive-browser.test.tsx","name":"行上的删除先进入确认：焦点在取消，取消后行与对象都保留"},{"file":"plugins/notes/test/archive-browser.test.tsx","name":"详情确认绑定打开时展示的档案，查询刷新后仍提交原修订"},{"file":"plugins/notes/test/archive-directory.test.ts","name":"U04 当前页看不到同名项时按真实回执区分新增、复用和另存"},{"file":"plugins/notes/test/archive-directory.test.ts","name":"U04 目录区拒绝链接、受保护条目和跨层条目，保留本层真实相对路径"},{"file":"plugins/notes/test/archive-directory.test.ts","name":"U04 逐层路径只允许当前记录内的目录"},{"file":"plugins/notes/test/archive-type-editor.test.tsx","name":"Esc 取消拖动：顺序不变，对话框不被一起关闭"},{"file":"plugins/notes/test/archive-type-editor.test.tsx","name":"减少动效：拖动落位不播放位移动画，直接是最终顺序"},{"file":"plugins/notes/test/archive-type-editor.test.tsx","name":"字段顺序：上移按钮、手柄方向键与鼠标拖动得到同一条提议顺序"},{"file":"plugins/notes/test/archive-type-editor.test.tsx","name":"排序跟着字段走：改过名的字段移动后仍以原名声明改名，删除后其余字段不错位"},{"file":"plugins/notes/test/archives.test.ts","name":"字段改名（AR-04 / AR-20） AR-20 某个档案已有目标键或 frontmatter 无法解析 → 整体拒绝并列出文件，所有文件保持原样"},{"file":"plugins/notes/test/archives.test.ts","name":"字段改名（AR-04 / AR-20） renames 在一个操作中改所有档案的键，其他键的值与顺序不变；模板同时更新"},{"file":"plugins/notes/test/archives.test.ts","name":"字段改名（AR-04 / AR-20） renames 的目标字段必须在新字段列表里"},{"file":"plugins/notes/test/archives.test.ts","name":"旧编码的档案和类型按项降级，批量属性改写保留所有字节"},{"file":"plugins/notes/test/archives.test.ts","name":"档案独立于同名用户目录，重建后仍可打开记录、附件和反链"},{"file":"plugins/notes/test/archives.test.ts","name":"档案（AR-02 / AR-03 / AR-05 / AR-19） AR-03 经能力写入不合法的值被拒绝；直接改文件写入的仍读出并标红"},{"file":"plugins/notes/test/archives.test.ts","name":"档案（AR-02 / AR-03 / AR-05 / AR-19） AR-05 模板里没有的键列为未定义字段、原样保留；removeKeys 删除；保留键不能删除"},{"file":"plugins/notes/test/archives.test.ts","name":"档案（AR-02 / AR-03 / AR-05 / AR-19） AR-19 手写 电话: 0123 读出 \"0123\"，不是 123"},{"file":"plugins/notes/test/archives.test.ts","name":"档案（AR-02 / AR-03 / AR-05 / AR-19） update：字段与已有值合并、清空字段删除键、版本冲突被拒绝；没有 index.md 的档案第一次保存时创建"},{"file":"plugins/notes/test/archives.test.ts","name":"档案（AR-02 / AR-03 / AR-05 / AR-19） 创建：文本字段带引号，键名即字段名；同名追加 4 位随机码且之后不变"},{"file":"plugins/notes/test/archives.test.ts","name":"档案（AR-02 / AR-03 / AR-05 / AR-19） 带旧版本的档案字段更新被拒绝，外部移走的 index.md 不会重建"},{"file":"plugins/notes/test/archives.test.ts","name":"移动、改名与删除（AR-07 / AR-08 / AR-12 / AR-18） AR-12 删除把整个档案目录交给系统回收站"},{"file":"plugins/notes/test/archives.test.ts","name":"移动、改名与删除（AR-07 / AR-08 / AR-12 / AR-18） AR-18 被链接只算档案外部的链接：[[index]] 与档案内部文件之间的链接都不算"},{"file":"plugins/notes/test/archives.test.ts","name":"移动、改名与删除（AR-07 / AR-08 / AR-12 / AR-18） E05 附件反链仅匹配档案内真实资源路径"},{"file":"plugins/notes/test/archives.test.ts","name":"移动、改名与删除（AR-07 / AR-08 / AR-12 / AR-18） 删除类型：整个类型文件夹进回收站"},{"file":"plugins/notes/test/archives.test.ts","name":"移动、改名与删除（AR-07 / AR-08 / AR-12 / AR-18） 含有受保护子目录的档案仍可查看，但不能移到回收站"},{"file":"plugins/notes/test/archives.test.ts","name":"移动、改名与删除（AR-07 / AR-08 / AR-12 / AR-18） 改名：双链改写、noteId 不变；移到其他类型：文件夹移动并改写双链，重名加随机码"},{"file":"plugins/notes/test/archives.test.ts","name":"移动、改名与删除（AR-07 / AR-08 / AR-12 / AR-18） 没有 index.md 的同名空档案也不能替代已确认的目录"},{"file":"plugins/notes/test/archives.test.ts","name":"移动、改名与删除（AR-07 / AR-08 / AR-12 / AR-18） 类型改名：经 notes 移动逻辑，档案与双链随之移动；重名加随机码"},{"file":"plugins/notes/test/archives.test.ts","name":"移动、改名与删除（AR-07 / AR-08 / AR-12 / AR-18） 路径防护：档案根下的层级不正确时返回 NOT_FOUND"},{"file":"plugins/notes/test/archives.test.ts","name":"空文件只在当前档案已有目录创建，不覆盖正文、同名项或相邻档案"},{"file":"plugins/notes/test/archives.test.ts","name":"类型（AR-01 / AR-13） AR-13 命令行建的目录无需索引：mkdir 出来的类型和档案都能枚举，noteId 为 null"},{"file":"plugins/notes/test/archives.test.ts","name":"类型（AR-01 / AR-13） 字段校验：保留名、非法字符、重复（NFC / 首尾空白后判断）、空名"},{"file":"plugins/notes/test/archives.test.ts","name":"类型（AR-01 / AR-13） 新建类型：磁盘上出现 .huhu/notes/archives/<名>/index.md，frontmatter 含 icon 与 fields；分配 noteId；重名追加随机码"}];
const a14R21Files = [
  "packages/editor/src/vendor/open-knowledge/app/src/editor/components/SrcAutocomplete.dom.test.tsx",
  "packages/editor/src/vendor/open-knowledge/app/src/editor/composer-mention/composer-mention.test.ts",
  "packages/editor/src/vendor/open-knowledge/app/src/editor/composer-mention/mention-rank-slow.dom.test.tsx",
  "packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/suggestion-atomicity.dom.test.tsx",
  "packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/suggestion-ime-triggers.dom.test.tsx",
  "packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-cold-owner.dom.test.ts",
  "packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-demand-lifecycle.test.ts",
  "packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/wiki-link-suggestion.test.ts",
  "packages/editor/src/vendor/open-knowledge/app/src/editor/plugins/wiki-link-completion-demand.dom.test.ts",
  "packages/editor/src/vendor/open-knowledge/app/src/editor/plugins/wiki-link-source.destination.test.ts"
];
const a14R23Files = [
  "apps/desktop/test/renderer-style-slot-order.test.ts",
  "apps/desktop/test/retired-renderer-css.test.ts",
  "packages/ui/test/access-style-topology.test.ts"
];
const a14ArchiveFiles = [
  "plugins/notes/test/archive-browser.test.tsx",
  "plugins/notes/test/archive-directory.test.ts",
  "plugins/notes/test/archive-type-editor.test.tsx",
  "plugins/notes/test/archives.test.ts"
];

const a14R24Files = [
  "packages/editor/src/vendor/open-knowledge/app/src/components/emoji-picker-demand-lifecycle.dom.test.tsx",
  "packages/editor/src/vendor/open-knowledge/app/src/components/emoji-picker-owner-demand.dom.test.tsx",
  "packages/editor/src/vendor/open-knowledge/app/src/components/emoji-picker-page-owner-pending.dom.test.tsx",
  "packages/editor/src/vendor/open-knowledge/app/src/editor/components/EmojiInsertPopover.dom.test.tsx"
];
const a14R24Cases = [
  {
    "file": "packages/editor/src/vendor/open-knowledge/app/src/components/emoji-picker-demand-lifecycle.dom.test.tsx",
    "name": "emoji picker module demand lifecycle creating the owner does not load and concurrent real mounts share a single request"
  },
  {
    "file": "packages/editor/src/vendor/open-knowledge/app/src/components/emoji-picker-demand-lifecycle.dom.test.tsx",
    "name": "emoji picker module demand lifecycle closing before resolution does not remount or steal focus and reopening uses the cache"
  },
  {
    "file": "packages/editor/src/vendor/open-knowledge/app/src/components/emoji-picker-demand-lifecycle.dom.test.tsx",
    "name": "emoji picker module demand lifecycle a failed request exposes retry and a fresh request can recover"
  },
  {
    "file": "packages/editor/src/vendor/open-knowledge/app/src/components/emoji-picker-demand-lifecycle.dom.test.tsx",
    "name": "emoji picker module demand lifecycle cancelling the failure delegates to the current owner without selecting or retrying"
  },
  {
    "file": "packages/editor/src/vendor/open-knowledge/app/src/components/emoji-picker-demand-lifecycle.dom.test.tsx",
    "name": "emoji picker module demand lifecycle resolution after an owner changes selection never uses stale callbacks"
  },
  {
    "file": "packages/editor/src/vendor/open-knowledge/app/src/components/emoji-picker-owner-demand.dom.test.tsx",
    "name": "real emoji picker owners closed editor and frontmatter controls have not evaluated the picker leaf"
  },
  {
    "file": "packages/editor/src/vendor/open-knowledge/app/src/components/emoji-picker-owner-demand.dom.test.tsx",
    "name": "real emoji picker owners destroying the actual editor while its picker is pending cannot reveal stale content or steal focus"
  },
  {
    "file": "packages/editor/src/vendor/open-knowledge/app/src/components/emoji-picker-owner-demand.dom.test.tsx",
    "name": "real emoji picker owners explicit editor and page icon openings share the leaf and commit to their original owners"
  },
  {
    "file": "packages/editor/src/vendor/open-knowledge/app/src/components/emoji-picker-page-owner-pending.dom.test.tsx",
    "name": "closing the actual page icon popover during its first request keeps the icon and trigger focus"
  },
  {
    "file": "packages/editor/src/vendor/open-knowledge/app/src/editor/components/EmojiInsertPopover.dom.test.tsx",
    "name": "EmojiInsertPopover the open event mounts the picker anchored at the caret"
  },
  {
    "file": "packages/editor/src/vendor/open-knowledge/app/src/editor/components/EmojiInsertPopover.dom.test.tsx",
    "name": "EmojiInsertPopover insertEmojiAtCaret lands the emoji as plain text at the caret"
  },
  {
    "file": "packages/editor/src/vendor/open-knowledge/app/src/editor/components/EmojiInsertPopover.dom.test.tsx",
    "name": "EmojiInsertPopover the open event with a destroyed editor mounts nothing"
  },
  {
    "file": "packages/editor/src/vendor/open-knowledge/app/src/editor/components/EmojiInsertPopover.dom.test.tsx",
    "name": "EmojiInsertPopover dismissing after the editor was destroyed closes without throwing"
  },
  {
    "file": "packages/editor/src/vendor/open-knowledge/app/src/editor/components/EmojiInsertPopover.dom.test.tsx",
    "name": "EmojiInsertPopover pointer-down outside dismisses WITHOUT stealing focus back to the editor"
  },
  {
    "file": "packages/editor/src/vendor/open-knowledge/app/src/editor/components/EmojiInsertPopover.dom.test.tsx",
    "name": "EmojiInsertPopover dismissing the popover unmounts it and refocuses the editor"
  }
];
const a14R26Files = [
  "packages/editor/src/vendor/open-knowledge/app/src/components/handoff/ExternalHandoffGate.owner.dom.test.tsx"
];
const a14R26Cases = [
  {
    "file": "packages/editor/src/vendor/open-knowledge/app/src/components/handoff/ExternalHandoffGate.owner.dom.test.tsx",
    "name": "the real explorer gate cannot pull the Configure dialog UI through a value import"
  },
  {
    "file": "packages/editor/src/vendor/open-knowledge/app/src/components/handoff/ExternalHandoffGate.owner.dom.test.tsx",
    "name": "dormant, connected, uninstalled and remembered-skip handoff never demand the setup dialog"
  },
  {
    "file": "packages/editor/src/vendor/open-knowledge/app/src/components/handoff/ExternalHandoffGate.owner.dom.test.tsx",
    "name": "an actual not-connected readiness waits on the one explicit owner before mounting the original Configure dialog"
  },
  {
    "file": "packages/editor/src/vendor/open-knowledge/app/src/components/handoff/ExternalHandoffGate.owner.dom.test.tsx",
    "name": "loading can be canceled; composing Escape does not cancel, and a late module cannot open or dispatch"
  },
  {
    "file": "packages/editor/src/vendor/open-knowledge/app/src/components/handoff/ExternalHandoffGate.owner.dom.test.tsx",
    "name": "failed chunk does not bypass setup; explicit retry keeps the original readiness and only then offers dispatch"
  },
  {
    "file": "packages/editor/src/vendor/open-knowledge/app/src/components/handoff/ExternalHandoffGate.owner.dom.test.tsx",
    "name": "superseding an in-flight setup and unmount retire prior promises without opening a late dialog"
  },
  {
    "file": "packages/editor/src/vendor/open-knowledge/app/src/components/handoff/ExternalHandoffGate.owner.dom.test.tsx",
    "name": "focus leaving a pending setup retires it without stealing the new focus"
  },
  {
    "file": "packages/editor/src/vendor/open-knowledge/app/src/components/handoff/ExternalHandoffGate.owner.dom.test.tsx",
    "name": "saving the real setup preserves the original connection-intent/readiness boundary and dispatches at most once"
  }
];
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
    ? "A14 R29 exact precommit canonical candidate, original scope/stock static owner graph; no immersive/live native or final acceptance"
    : a04Native
      ? "targeted A04 Windows native probes, not final acceptance"
      : "targeted native platform probes, not full verification",
  source,
  ...(a14Assets ? { precommitOnly: true, immutableProductAccepted: false, rootQualityNotRepeated: true, a23ProjectGateAccepted: false, nativeBudgetAccepted: false, stockStaticGraphOnly: true } : {}),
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
      git("merge-base", "--is-ancestor", a14ProductBase, source);
      report.productBase = a14ProductBase;
      const reviewedSupersessions = new Set();
      for (const [ancestor, files] of Object.entries(a14PinnedOwners)) {
        git("merge-base", "--is-ancestor", ancestor, source);
        for (const file of files) {
          const key = ancestor + ":" + file;
          const before = git("rev-parse", key);
          const after = git("rev-parse", source + ":" + file);
          const replacement = a14OwnerSupersessions[key];
          if (!replacement) {
            if (before !== after) throw guardError("pinned product repair blob differs");
            continue;
          }
          if (before === after || before !== replacement.originalBlob || after !== replacement.finalBlob)
            throw guardError("reviewed product owner transition differs");
          git("merge-base", "--is-ancestor", replacement.laterOwner, source);
          if (git("rev-parse", replacement.laterOwner + ":" + file) !== after)
            throw guardError("reviewed superseding owner blob differs");
          reviewedSupersessions.add(key);
        }
      }
      if (reviewedSupersessions.size !== Object.keys(a14OwnerSupersessions).length)
        throw guardError("reviewed owner transition set incomplete");
      for (const [ancestor, files] of Object.entries(a14CurrentOwners)) {
        git("merge-base", "--is-ancestor", ancestor, source);
        for (const file of files)
          if (git("rev-parse", ancestor + ":" + file) !== git("rev-parse", source + ":" + file))
            throw guardError("new reviewed A14 owner blob differs");
      }
      const currentTransitions = [{"origin":"6888d749d3d8b50eb8783400dff6622370fbcdf8","file":"packages/editor/src/vendor/open-knowledge/app/src/editor/SourceEditor.tsx","originalBlob":"8c2ccba0fe7ee9d7fa0e2f964d6b0c97a878ba69","laterOwner":"1cc249bbd8e16dee98162e8acea29e1321d959dc","finalBlob":"a468980b8f57858ea22be882c9bdbd3d162d1ea6"},{"origin":"5f70d196eb13b5dd795addd86a3af40189197ee4","file":"packages/editor/src/vendor/open-knowledge/PATCHES.md","originalBlob":"56cd34abedbfb123565279a69e6e6815c4f18878","laterOwner":"ad0cd1a7f82963f7c1d8f14cc969197c6865f101","finalBlob":"4066ff60a7310455b39c3296610850f93a67c955"}];
      for (const row of currentTransitions) {
        git("merge-base", "--is-ancestor", row.origin, source);
        git("merge-base", "--is-ancestor", row.laterOwner, source);
        if (git("rev-parse", row.origin + ":" + row.file) !== row.originalBlob ||
            git("rev-parse", row.laterOwner + ":" + row.file) !== row.finalBlob ||
            git("rev-parse", "ad0cd1a7f82963f7c1d8f14cc969197c6865f101" + ":" + row.file) !== row.finalBlob || row.originalBlob === row.finalBlob)
          throw guardError("reviewed current source owner transition differs");
      }
      report.currentOwnerTransitions = currentTransitions;
      const canonicalTransitions=[{"origin":"6888d749d3d8b50eb8783400dff6622370fbcdf8","file":"packages/editor/build/ok-scope-plugin.mjs","originalBlob":"2c6cda81ae6178d81db99e1602a407e0c9e9f267","finalBlob":"8667903a1753d0903741a855b32cdf9ce406dbca"},{"origin":"6888d749d3d8b50eb8783400dff6622370fbcdf8","file":"tests/e2e/workflows/notes-source-mode-first-use.spec.ts","originalBlob":"d319588c15f38d86e1fe393134f22a4378b16f1f","finalBlob":"69a62fb9c6237e36b10ab7fa5bf2d047c66a3464"},{"origin":"bfc462ddd638179fb8c11e4a82ac285941d62a3d","file":"docs/upstream/ok-parity/source-file-catalog.jsonl.gz","originalBlob":"721e3e26aaeb19e607689cef1b0847c7680ebdf9","finalBlob":"d17643a26801073a16a2199468680110b7d678a2"},{"origin":"bfc462ddd638179fb8c11e4a82ac285941d62a3d","file":"docs/upstream/ok-parity/vendor-replay.json","originalBlob":"e6edd576e9ce9b3eb3f6c8169f3ff87366735bee","finalBlob":"09cd36453430825d5692975feb41c441faed0c01"},{"origin":"bfc462ddd638179fb8c11e4a82ac285941d62a3d","file":"docs/upstream/ok-parity/vendor-replay.patch.gz","originalBlob":"3d44aab76684674ae7406a15a18afa7d2ab1ffe2","finalBlob":"59d0ea4e7e3a4542a516205490314a7a5407ebdf"},{"origin":"59c2e70e2d7641f1bb6e74ac58de2ad184908618","file":"packages/editor/src/rich/RichMarkdownEditor.tsx","originalBlob":"1f1186ad21bbca08d01b90972c29270d867e0a4e","finalBlob":"8e6938c0dfacd51004671d79cfcdc21710d0ec46"},{"origin":"3b724abe7989beea5826b6cfdc2a59f9d0fa5c3c","file":"packages/editor/test/editor-navigation-event-ownership.test.ts","originalBlob":"581f6e0da4a51a64dfcc256c47f27f977fda1173","finalBlob":"5a84f64d137a40ab5de0eb2eeaed8a5f1e8df1a4"},{"origin":"68148cfc0ef9ab749572d3f6d68b0341f53e767d","file":"packages/editor/test/hosted-property-row-demand-ownership.test.ts","originalBlob":"86bca5e5c667b181955ca10f09d3ec3083325aea","finalBlob":"89847c4553be8730c9da3d7f389b4da349aea920"}];
      for(const row of canonicalTransitions){
        git("merge-base","--is-ancestor",row.origin,source);
        if(git("rev-parse",row.origin+":"+row.file)!==row.originalBlob||
           git("rev-parse","cd7ff71ccd491c6284126cc6c6272c4a3494a7a4"+":"+row.file)!==row.finalBlob||row.originalBlob===row.finalBlob)
          throw guardError("canonical source owner transition differs");
      }
      report.canonicalCurrentOwnerTransitions=canonicalTransitions;
      if(git("show","-s","--format=%P","534f2c1ce20ceb028af1c7039d23d8d2affe913e")!=="cd7ff71ccd491c6284126cc6c6272c4a3494a7a4"||git("show","-s","--format=%T","534f2c1ce20ceb028af1c7039d23d8d2affe913e")!=="52abc9807593c2ca51adead421bc2d13edeb034e")
        throw guardError("real R29 tests-first parent differs");
      const r29Transitions=[{"owner":"534f2c1ce20ceb028af1c7039d23d8d2affe913e","parent":"cd7ff71ccd491c6284126cc6c6272c4a3494a7a4","file":"packages/editor/test/deferred-editor-owner-css.test.ts","originalBlob":null,"finalBlob":"58fa2255a6f8af30ac7f4b63d2ea7a9cafdd553d"},{"owner":"534f2c1ce20ceb028af1c7039d23d8d2affe913e","parent":"cd7ff71ccd491c6284126cc6c6272c4a3494a7a4","file":"tests/e2e/workflows/editor-deferred-owner-styles.spec.ts","originalBlob":null,"finalBlob":"a5d31457e4240c3c4dde1a047304dcae3ac60b8e"},{"owner":"e37f61b75c3beecea0842cf9778c891a48e62af1","parent":"534f2c1ce20ceb028af1c7039d23d8d2affe913e","file":"packages/editor/build/ok-scope-plugin.mjs","originalBlob":"8667903a1753d0903741a855b32cdf9ce406dbca","finalBlob":"f0cde31a4a2944948e86e03aa1c7001a9d5ab8ab"},{"owner":"e37f61b75c3beecea0842cf9778c891a48e62af1","parent":"534f2c1ce20ceb028af1c7039d23d8d2affe913e","file":"packages/editor/src/ok/ok-globals.css","originalBlob":"a03bbb77e758047c183fcfb0ee9e3bb8a2a30b53","finalBlob":"9f238bd2c5ed9a2dfda76641caee6f971bdcc8bb"},{"owner":"e37f61b75c3beecea0842cf9778c891a48e62af1","parent":"534f2c1ce20ceb028af1c7039d23d8d2affe913e","file":"packages/editor/src/vendor/open-knowledge/PATCHES.md","originalBlob":"4066ff60a7310455b39c3296610850f93a67c955","finalBlob":"8470f9bdcbfb1227140fb6202acf2a9f9c8b71a7"},{"owner":"e37f61b75c3beecea0842cf9778c891a48e62af1","parent":"534f2c1ce20ceb028af1c7039d23d8d2affe913e","file":"packages/editor/src/vendor/open-knowledge/app/src/components/OkBlob.tsx","originalBlob":"e394bb9c2681d186ebc61616b82b782a9cdc3833","finalBlob":"0385e5d0e60d565e1d33f6406d6d8c5d6fa48132"},{"owner":"e37f61b75c3beecea0842cf9778c891a48e62af1","parent":"534f2c1ce20ceb028af1c7039d23d8d2affe913e","file":"packages/editor/src/vendor/open-knowledge/app/src/components/ok-blob.css","originalBlob":null,"finalBlob":"bb4c649d5340911eb5c3ea08479995d928ef367f"},{"owner":"e37f61b75c3beecea0842cf9778c891a48e62af1","parent":"534f2c1ce20ceb028af1c7039d23d8d2affe913e","file":"packages/editor/src/vendor/open-knowledge/app/src/editor/components/CodeMirrorPropInput.tsx","originalBlob":"b155d2f06d2a7091d428d5c6768a6e2cde8a0fca","finalBlob":"933e5b79b8d377c258d1c545c3ca0ffb168655da"},{"owner":"e37f61b75c3beecea0842cf9778c891a48e62af1","parent":"534f2c1ce20ceb028af1c7039d23d8d2affe913e","file":"packages/editor/src/vendor/open-knowledge/app/src/editor/components/CodePreviewEditModal.tsx","originalBlob":"b3a41fc1dcc4f014348bdd2624e463926e4023cc","finalBlob":"e8d87e77b5df0f91bbc6364132919588e68b72a7"},{"owner":"e37f61b75c3beecea0842cf9778c891a48e62af1","parent":"534f2c1ce20ceb028af1c7039d23d8d2affe913e","file":"packages/editor/src/vendor/open-knowledge/app/src/editor/components/code-input-overlays.css","originalBlob":null,"finalBlob":"36d1c1e8fe6316c15ea7fbdbe5d3283fe35cd187"},{"owner":"e37f61b75c3beecea0842cf9778c891a48e62af1","parent":"534f2c1ce20ceb028af1c7039d23d8d2affe913e","file":"packages/editor/src/vendor/open-knowledge/app/src/globals.css","originalBlob":"99955e6fcd4ea6ea3fbff1c53467d91abf816fcb","finalBlob":"540960d4d78174c9cf8cc36614ee695acd571af0"}];
      for(const row of r29Transitions){
        git("merge-base","--is-ancestor",row.owner,source);
        if(row.originalBlob===null){
          if(git("ls-tree","-r","--name-only",row.parent,"--",row.file)!=="")throw guardError("R29 original absent source differs");
        }else if(git("rev-parse",row.parent+":"+row.file)!==row.originalBlob)throw guardError("R29 original source differs");
        if(git("rev-parse",row.owner+":"+row.file)!==row.finalBlob||git("rev-parse",source+":"+row.file)!==row.finalBlob||row.originalBlob===row.finalBlob)
          throw guardError("R29 exact owner source differs");
      }
      report.r29ExactSourceTransitions=r29Transitions;
      report.originalOwnerPins = { ancestors: Object.keys(a14PinnedOwners).length, unchanged: 70, supersessions: a14OwnerSupersessions };
      report.currentOwnerPins = a14CurrentOwners;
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
  const prefix = a14Assets ? "h13" : a04Native ? "huhu-a04-native" : "huhu-platform-probes";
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
    stages.push({
      name: "source-qualification", after: ["install"], seconds: 20 * 60,
      args: ["exec", "node", qaFile("workbench-a14-assets-summary.mjs"), "--source-qualification"],
    }, {
      name: "owner-projection-qualification", after: ["install", "source-qualification"], seconds: 10 * 60,
      args: ["exec", "node", qaFile("workbench-a14-assets-summary.mjs"), "--owner-projection-qualification"],
    });
    stages.push({ name: "r29-owner-qualification", after: ["install", "source-qualification"], seconds: 12 * 60,
      args: ["exec", "node", qaFile("workbench-a14-assets-summary.mjs"), "--r29-owner-qualification"] });
    stages.push({ name: "r28-property-demand-owner", after: ["install", "source-qualification"], seconds: 20 * 60,
      args: ["--filter", "@huhu/editor", "exec", "vitest", "run", "-c", "vitest.vendor.config.ts", "--project", "ok-app", "src/vendor/open-knowledge/app/src/components/hosted-property-row-demand.dom.test.tsx", "--maxWorkers=1", "--minWorkers=1", "--reporter=default", "--reporter=json"].concat("--outputFile.json=" + path.join(reportDir, "r28-property-demand-owner.json").replaceAll("\\", "/")),
      report: "vitest", expected: {"files": ["packages/editor/src/vendor/open-knowledge/app/src/components/hosted-property-row-demand.dom.test.tsx"], "notSelectedByDesign": 0, "requiredCaseNames": [{"file": "packages/editor/src/vendor/open-knowledge/app/src/components/hosted-property-row-demand.dom.test.tsx", "name": "hosted property rows real demand plain note immediately presents its real Add action and one load only on request, with first input focus"}, {"file": "packages/editor/src/vendor/open-knowledge/app/src/components/hosted-property-row-demand.dom.test.tsx", "name": "hosted property rows real demand cancel while waiting returns focus and a late result never opens a canceled draft"}, {"file": "packages/editor/src/vendor/open-knowledge/app/src/components/hosted-property-row-demand.dom.test.tsx", "name": "hosted property rows real demand composition Escape does not cancel; a subsequent real Escape cancels pending draft"}, {"file": "packages/editor/src/vendor/open-knowledge/app/src/components/hosted-property-row-demand.dom.test.tsx", "name": "hosted property rows real demand unmount during demand leaves the document unchanged after a late resolution"}, {"file": "packages/editor/src/vendor/open-knowledge/app/src/components/hosted-property-row-demand.dom.test.tsx", "name": "hosted property rows real demand a new focus target reached while loading is not stolen by late autofocus"}, {"file": "packages/editor/src/vendor/open-knowledge/app/src/components/hosted-property-row-demand.dom.test.tsx", "name": "hosted property rows real demand failed resource shows explicit retry, retains draft and returns actual first input after retry"}, {"file": "packages/editor/src/vendor/open-knowledge/app/src/components/hosted-property-row-demand.dom.test.tsx", "name": "hosted property rows real demand existing real YAML immediately requests visual rows and shows original typed values at first usable readiness"}, {"file": "packages/editor/src/vendor/open-knowledge/app/src/components/hosted-property-row-demand.dom.test.tsx", "name": "hosted property rows real demand readonly body without YAML never demands rows; actual YAML values and managed hints remain readonly"}], "requireExactCaseNames": true, "caseScope": "R28 eight new actual source-owner cases"} });
    stages.push({ name: "r27-r28-legacy-property-navigation", after: ["install", "source-qualification"], seconds: 35 * 60,
      args: ["--filter", "@huhu/editor", "exec", "vitest", "run", "-c", "vitest.vendor.config.ts", "--project", "ok-app", "src/vendor/open-knowledge/app/src/components/PropertyPanel.test.tsx", "src/vendor/open-knowledge/app/src/components/ReadonlyPropertyPanel.dom.test.tsx", "src/vendor/open-knowledge/app/src/components/FrontmatterRow.enum.dom.test.tsx", "src/vendor/open-knowledge/app/src/components/AddPropertyRow.add-property-focus.dom.test.tsx", "src/vendor/open-knowledge/app/src/components/PropertyWidgets.dom.test.tsx", "src/vendor/open-knowledge/app/src/components/PropertyWidgets.test.ts", "src/vendor/open-knowledge/app/src/components/PropertyDisclosure.dom.test.tsx", "src/vendor/open-knowledge/app/src/components/properties-collapsed-store.dom.test.tsx", "src/vendor/open-knowledge/app/src/components/properties-collapsed-store.test.ts", "src/vendor/open-knowledge/app/src/comments/property-anchor-click.dom.test.tsx", "src/vendor/open-knowledge/app/src/editor/SourceEditor.dom.test.tsx", "src/vendor/open-knowledge/app/src/editor/source-editor-navigation.test.ts", "src/vendor/open-knowledge/app/src/components/OutlinePanel.query-semantics.test.ts", "--maxWorkers=1", "--minWorkers=1", "--reporter=default", "--reporter=json"].concat("--outputFile.json=" + path.join(reportDir, "r27-r28-legacy-property-navigation.json").replaceAll("\\", "/")),
      report: "vitest", expected: {"files": ["packages/editor/src/vendor/open-knowledge/app/src/comments/property-anchor-click.dom.test.tsx", "packages/editor/src/vendor/open-knowledge/app/src/components/AddPropertyRow.add-property-focus.dom.test.tsx", "packages/editor/src/vendor/open-knowledge/app/src/components/FrontmatterRow.enum.dom.test.tsx", "packages/editor/src/vendor/open-knowledge/app/src/components/OutlinePanel.query-semantics.test.ts", "packages/editor/src/vendor/open-knowledge/app/src/components/PropertyDisclosure.dom.test.tsx", "packages/editor/src/vendor/open-knowledge/app/src/components/PropertyPanel.test.tsx", "packages/editor/src/vendor/open-knowledge/app/src/components/PropertyWidgets.dom.test.tsx", "packages/editor/src/vendor/open-knowledge/app/src/components/PropertyWidgets.test.ts", "packages/editor/src/vendor/open-knowledge/app/src/components/ReadonlyPropertyPanel.dom.test.tsx", "packages/editor/src/vendor/open-knowledge/app/src/components/properties-collapsed-store.dom.test.tsx", "packages/editor/src/vendor/open-knowledge/app/src/components/properties-collapsed-store.test.ts", "packages/editor/src/vendor/open-knowledge/app/src/editor/SourceEditor.dom.test.tsx", "packages/editor/src/vendor/open-knowledge/app/src/editor/source-editor-navigation.test.ts"], "notSelectedByDesign": 0} });
    stages.push({ name: "r28-property-anchor-node", after: ["install", "source-qualification"], seconds: 20 * 60,
      args: ["--filter", "@huhu/editor", "exec", "vitest", "run", "-c", "vitest.vendor.config.ts", "--project", "ok-node", "src/vendor/open-knowledge/app/src/comments/property-anchor-click.test.ts", "--maxWorkers=1", "--minWorkers=1", "--reporter=default", "--reporter=json"].concat("--outputFile.json=" + path.join(reportDir, "r28-property-anchor-node.json").replaceAll("\\", "/")),
      report: "vitest", expected: {"files": ["packages/editor/src/vendor/open-knowledge/app/src/comments/property-anchor-click.test.ts"], "notSelectedByDesign": 0} });
    stages.push(
      { name: "build", after: ["install", "source-qualification"], seconds: 45 * 60, args: ["build"] },
      { name: "web-build", after: ["install", "source-qualification"], seconds: 30 * 60, args: ["--filter", "@huhu/web", "run", "build"] },
      { name: "renderer-structure", after: ["build", "web-build"], seconds: 5 * 60,
        args: ["exec", "node", qaFile("workbench-a14-assets-summary.mjs"), "--renderer"] },
      { name: "source-asset-inventory", after: ["renderer-structure"], seconds: 5 * 60,
        args: ["exec", "node", qaFile("workbench-a14-assets-summary.mjs"), "--source-inventory"] },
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

// Narrow diagnostic for the two genuinely red math/async-property cases. The
// original pass/fail and named-case gate remains independent of these observations.
const a14MathDiagnosticSteps = new Set([
  "a14-math:block-latex-focus",
  "a14-math:block-latex-value",
  "a14-math:block-latex-visible",
  "a14-math:block-math-visible",
  "a14-math:block-property-escape",
  "a14-math:block-property-open",
  "a14-math:block-property-trigger-visible",
  "a14-math:blocked-editor-edit",
  "a14-math:blocked-editor-focus",
  "a14-math:blocked-editor-return",
  "a14-math:blocked-formula-visible",
  "a14-math:blocked-owner-cancel",
  "a14-math:blocked-owner-delivered",
  "a14-math:blocked-owner-open",
  "a14-math:blocked-owner-request",
  "a14-math:blocked-web-navigation",
  "a14-math:cold-direct-formula-navigation",
  "a14-math:inline-jsx-escape",
  "a14-math:inline-jsx-focus",
  "a14-math:inline-jsx-open",
  "a14-math:inline-jsx-value",
  "a14-math:inline-jsx-widget",
  "a14-math:inline-math-visible",
  "a14-math:inline-property-escape",
  "a14-math:inline-property-focus",
  "a14-math:inline-property-open",
  "a14-math:inline-property-value",
  "a14-math:plain-durable-write",
  "a14-math:plain-editor-ready",
  "a14-math:plain-web-navigation",
  "a14-math:reopen-live-formula",
  "a14-math:reopen-property-commit",
  "a14-math:reopen-property-focus",
  "a14-math:reopen-property-input",
  "a14-math:reopen-property-open",
  "a14-math:reopen-property-value",
]);
const a14MathActionByLine = {
  "93": "first-inline-math",
  "94": "first-block-math",
  "96": "first-inline-font",
  "97": "first-block-font",
  "98": "first-applied-katex",
  "101": "inline-property-open",
  "104": "inline-property-value",
  "105": "inline-property-focus",
  "106": "inline-property-escape",
  "109": "block-gear-visible",
  "110": "block-property-open",
  "112": "latex-field-visible",
  "113": "latex-field-value",
  "114": "latex-field-focus",
  "115": "latex-field-escape",
  "119": "inline-jsx-widget",
  "120": "inline-jsx-open",
  "122": "inline-jsx-value",
  "124": "inline-jsx-focus",
  "125": "inline-jsx-escape",
  "142": "plain-web-navigation",
  "152": "plain-editor-ready",
  "153": "plain-excludes-katex",
  "159": "plain-durable-write",
  "170": "cold-direct-math",
  "349": "blocked-web-navigation",
  "352": "blocked-math-visible",
  "353": "blocked-no-eager-property",
  "358": "blocked-owner-request",
  "360": "blocked-owner-cancel",
  "361": "blocked-editor-return",
  "364": "blocked-editor-edit",
  "366": "blocked-owner-delivered",
  "368": "blocked-editor-focus",
  "371": "reopen-property-value",
  "372": "reopen-property-focus",
  "373": "reopen-property-edit",
  "374": "reopen-property-submit",
  "376": "reopen-live-formula",
  "357": "blocked-owner-open",
  "369": "reopen-property-open"
};
function a14MathOutcome(spec, result, lines) {
  const file = "workflows/notes-math-style-first-use.spec.ts";
  const sourceFile = "tests/e2e/" + file;
  if (spec.file !== file) return null;
  const sourceAbsolute = path.resolve(sourceFile);
  const sourceLocations = [];
  let truncated = false;
  function location(value) {
    if (!value || ![sourceFile, sourceAbsolute, file].includes(value.file)) return;
    const { line, column } = value;
    if (!Number.isSafeInteger(line) || line < 1 || line > lines.length ||
        !Number.isSafeInteger(column) || column < 1 || column > lines[line - 1].length + 1) return;
    if (sourceLocations.length >= 32) { truncated = true; return; }
    if (!sourceLocations.some((row) => row.line === line && row.column === column))
      sourceLocations.push({ line, column, action: a14MathActionByLine[String(line)] ?? null });
  }
  // Playwright may put a source location on an error or only its stack.
  // Match only the exact controlled file; do not serialize the stack or its message.
  function error(value) {
    if (!value || typeof value !== "object") return;
    location(value.location);
    const stack = value.stack;
    if (typeof stack !== "string") return;
    if (stack.length > 65536) { truncated = true; return; }
    for (const row of stack.split("\n")) {
      if (!row.trimStart().startsWith("at ")) continue;
      const start = row.lastIndexOf(sourceAbsolute + ":");
      if (start < 0) continue;
      const matched = /^:(\d{1,6}):(\d{1,6})\)?$/.exec(row.slice(start + sourceAbsolute.length).trimEnd());
      if (matched) location({ file: sourceAbsolute, line: Number(matched[1]), column: Number(matched[2]) });
    }
  }
  error(result.error);
  if (Array.isArray(result.errors)) {
    if (result.errors.length > 32) truncated = true;
    for (const item of result.errors.slice(0, 32)) error(item);
  }
  const steps = [];
  let examined = 0;
  function visit(items, depth = 0) {
    if (!Array.isArray(items)) return;
    if (depth > 10) { truncated = true; return; }
    for (const item of items) {
      if (++examined > 512) { truncated = true; return; }
      if (!item || typeof item !== "object") continue;
      if (a14MathDiagnosticSteps.has(item.title)) {
        const duration = Number.isSafeInteger(item.duration) && item.duration >= 0 && item.duration <= 150000
          ? item.duration : null;
        error(item.error);
        steps.push({ phase: item.title, duration, failed: !!item.error });
      }
      visit(item.steps, depth + 1);
    }
  }
  visit(result.steps);
  return { sourceLocations, steps, truncated, stepReportPresent: Array.isArray(result.steps) };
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
  // Publish names/status/duration and fixed math source coordinates only. Raw reporter payloads, traces, stderr,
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
            ...(stage.name === "notes-math-first-use" && spec.file === "workflows/notes-math-style-first-use.spec.ts"
              ? { fixedMathDiagnostics: (test.results ?? []).map((result) =>
                    a14MathOutcome(spec, result, fs.readFileSync("tests/e2e/workflows/notes-math-style-first-use.spec.ts", "utf8").split("\n"))) }
              : {}),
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
      if (expected.requiredCaseNames) {
        const key = (item) => normalized(item.file) + "\\0" + item.name;
        const original = new Set(a14OriginalCaseNames.map(key));
        const required = new Set(expected.requiredCaseNames.map(key));
        if (required.size !== expected.requiredCaseNames.length)
          throw guardError("scoped declared case names repeat");
        const observed = new Map();
        for (const item of cases) {
          const id = key(item);
          const same = observed.get(id) ?? [];
          same.push(item);
          observed.set(id, same);
        }
        const missingOrRepeated = expected.requiredCaseNames.filter((item) => (observed.get(key(item))?.length ?? 0) !== 1);
        const actualRequired = cases.filter((item) => required.has(key(item)));
        const actualAdditional = cases.filter((item) => !required.has(key(item)));
        const statusCounts = (items) => {
          const counts = { passed: 0, failed: 0, pending: 0, skipped: 0, todo: 0, other: 0 };
          for (const item of items) {
            const status = Object.hasOwn(counts, item.status) ? item.status : "other";
            counts[status]++;
          }
          return counts;
        };
        coverage.caseScope = expected.caseScope;
        coverage.requiredNamedCaseCount = required.size;
        coverage.actualRequiredCaseCount = actualRequired.length;
        coverage.requiredStatus = statusCounts(actualRequired);
        coverage.additionalObservedCaseCount = actualAdditional.length;
        coverage.additionalStatus = statusCounts(actualAdditional);
        coverage.actualOriginal534OverlapCount = cases.filter((item) => original.has(key(item))).length;
        coverage.actualOutsideOriginal534Count = cases.filter((item) => !original.has(key(item))).length;
        coverage.missingOrRepeatedRequiredCaseNames = missingOrRepeated;
        coverage.verified = coverage.verified && missingOrRepeated.length === 0 &&
          actualRequired.length === required.size && observed.size === cases.length &&
          (!expected.requireExactCaseNames || actualAdditional.length === 0);
      }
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
      ? (a14Assets ? "R29 canonical candidates, source owner and stock static graph checks passed; immutable product, root quality, native/live 7-entry budgets and final acceptance NOT certified" : "scoped commands and original per-test reports passed; not final acceptance")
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
