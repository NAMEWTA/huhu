import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, mkdtempDisposableSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import tailwindcss from "@tailwindcss/vite";
import postcss from "postcss";
import ts from "typescript";
import { build } from "vite";
import okScopePlugin from "../packages/editor/build/ok-scope-plugin.mjs";
import { readAuthorSources } from "./check-ui-authors.mjs";

const root = path.resolve(import.meta.dirname, "..");
const editor = "packages/editor";
const source = editor + "/src";
const sheet = source + "/ok/ok-globals.css";
const vendor = "vendor/open-knowledge/app/src/";
const sidebar = source + "/" + vendor + "components/ui/sidebar.tsx";

test("the OK utility scan retains every local module reached by the renderer, lazy editors and harness", () => {
  const { sources } = readAuthorSources(root, [
    source + "/rich/index.ts",
    source + "/rich/CommentsPanelHost.tsx",
    source + "/reading/index.tsx",
    source + "/host/explorer.tsx",
    editor + "/harness/main.tsx",
    editor + "/harness/tree.tsx",
  ]);
  const patterns = [];
  const globals = readFileSync(path.resolve(root, sheet), "utf8");
  postcss.parse(globals).walkAtRules("source", (rule) => {
    const match = /^(not )?"([^"]+)"/.exec(rule.params);
    if (match) patterns.push({ exclude: !!match[1], glob: path.posix.join(path.posix.dirname(sheet), match[2]) });
  });
  const reached = [...sources.keys()].filter((file) => file.startsWith(editor + "/") && /\.[cm]?[jt]sx?$/.test(file));
  // Only this module is scanned partially. Re-review its sole provider class
  // list on upstream changes, including helpers used by the provider.
  const sidebarText = sources.get(sidebar).text;
  assert.equal(
    createHash("sha256").update(sidebarText).digest("hex"),
    "a16d2358bc812f4ef97dae44fd218b05a9b2c24411652f59a73bad15e5602b3f",
  );
  const provider = sidebarText.match(/'(group\/sidebar-wrapper [^']+)'/)[1];
  assert.ok(globals.includes('@source inline("' + provider + '");'));
  // Disallow namespace/default imports, re-exports and lazy access that
  // could reach sidebar controls outside the reviewed pair of exports.
  for (const file of reached) {
    function visit(node) {
      if (ts.isStringLiteralLike(node) && /\/sidebar(?:\.[cm]?[jt]sx?)?(?:[?#].*)?$/i.test(node.text)) {
        assert.ok(ts.isImportDeclaration(node.parent), file);
        const clause = node.parent.importClause;
        assert.ok(!clause?.name && clause?.namedBindings && ts.isNamedImports(clause.namedBindings), file);
        for (const item of clause.namedBindings.elements)
          assert.ok(["SidebarProvider", "useSidebar"].includes((item.propertyName ?? item.name).text), file);
      }
      ts.forEachChild(node, visit);
    }
    visit(sources.get(file));
  }
  for (const name of [
    "components/FileTree.tsx",
    "components/PageHeaderWidgets.tsx",
    "comments/CommentsPanel.tsx",
    "comments/ThreadCard.tsx",
    "components/handoff/AgentSplitButton.tsx",
    "editor/TiptapEditor.tsx",
    "editor/components/CodePreviewEditModal.tsx",
  ])
    assert.ok(reached.includes(source + "/" + vendor + name), name);
  // Distinguish the actual scroll, file and collaborative editing consumers
  // from the upstream attachment picker and agent-thread controls.
  for (const [name, marker] of [
    ["components/ui/dialog.tsx", "scroll-fade-mask"],
    ["components/ui/alert-dialog.tsx", "scroll-fade-mask"],
    ["components/ui/panel.tsx", "scroll-fade-mask"],
    ["components/ui/sidebar.tsx", "data-push-pulse"],
    ["editor/components/File.tsx", "ok-file-attachment"],
    ["editor/ComposerMentionInput.tsx", "composer-prosemirror"],
    ["editor/TiptapEditor.tsx", "data-agent-flash-state"],
    ["editor/TiptapEditor.tsx", "collaboration-cursor__caret"],
    ["editor/plugins/agent-insert-flash.ts", "ok-agent-insert-flash"],
  ])
    assert.ok(sources.get(source + "/" + vendor + name)?.text.includes(marker), name + " " + marker);
  // Stop omitting a family if a reachable renderer starts emitting its markers.
  // PageHeaderWidgets uses utilities and page-header-utils, not the banner classes.
  for (const file of reached) {
    const text = sources.get(file).text;
    assert.doesNotMatch(text, /ok-working-|data-app-header|electron-mode|\bpage-header(?!-utils\b)\b/, file);
    // Include variant prefixes, interpolated axes and dataset property spellings.
    assert.doesNotMatch(text, /scroll-fade-(?:mask-)?(?:x|left|right|\$)|\bshimmer\b/, file);
    assert.doesNotMatch(text, /corner-card-column|floating-card-surface|agent-ready-|agent-mark-breathe/, file);
    assert.doesNotMatch(text, /data-presence-|presenceBadge|agent-breathing|undo-ready/, file);
    assert.doesNotMatch(text, /data-undo-|dataset\.undoState|undoJustEnabled/, file);
    assert.doesNotMatch(text, /agents-panel-mount|agentsPanelMount|agent-thread-root|agentThreadRoot/, file);
    assert.doesNotMatch(
      text,
      /ok-pointer-marker|bug-report-(?:launcher|capturing)|bugReport(?:Launcher|Capturing)/,
      file,
    );
  }
  const missing = reached.filter((file) => {
    if (file === sidebar) return false;
    const matching = patterns.filter(({ glob }) => path.matchesGlob(file, glob));
    return !matching.some(({ exclude }) => !exclude) || matching.some(({ exclude }) => exclude);
  });
  assert.deepEqual(missing, []);
});

test("new rules inside excluded upstream surfaces require review before regeneration", () => {
  using temp = mkdtempDisposableSync(path.join(tmpdir(), "ok-css-drift-"));
  const generator = path.join(temp.path, "scripts/ok-css-build.mjs");
  const upstream = path.join(source, vendor, "globals.css");
  const input = path.join(temp.path, upstream);
  mkdirSync(path.dirname(generator));
  mkdirSync(path.dirname(input), { recursive: true });
  copyFileSync(path.resolve(root, "scripts/ok-css-build.mjs"), generator);
  const original = readFileSync(path.resolve(root, upstream), "utf8");
  for (const marker of [
    ".ok-working-eye {",
    "html.electron-mode {",
    ".page-header-cover {",
    ".scroll-fade-x {",
    ".scroll-fade-mask-x-max-sm {",
    "@property --scroll-fade-right",
    ".shimmer-subtle {",
    "[data-presence-badge] {",
    "@keyframes undo-ready-dark",
    "[data-agents-panel-mount] {",
    ".ok-pointer-marker {",
  ]) {
    assert.ok(original.includes(marker), marker);
    writeFileSync(input, original.replace(marker, ".new-editor-decoration { display: block; }\n" + marker));
    const result = spawnSync(process.execPath, [generator], { encoding: "utf8" });
    assert.equal(result.status, 1, marker);
    assert.match(result.stderr, /请重新核对/);
  }
});

test("locked Tailwind emits scoped host, deferred, plugin and dynamic variants but no fixture or shell utilities", async () => {
  using temp = mkdtempDisposableSync(path.resolve(root, editor, "ok-css-fixture-"));
  const input = path.join(temp.path, "src/ok/ok-globals.css");
  mkdirSync(path.dirname(input), { recursive: true });
  const globals = readFileSync(path.resolve(root, sheet), "utf8");
  // shadcn/tailwind.css separately provides its own shimmer utility and
  // reduced-motion defaults. Only the OK definitions are excluded here.
  assert.doesNotMatch(globals, /@utility shimmer|@keyframes shimmer/);
  writeFileSync(input, globals);
  function write(file, classes) {
    const target = path.join(temp.path, "src", file);
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, 'export const variants = "' + classes + '";\n');
  }
  write(vendor + "components/FileTree.tsx", "w-[151px] scrollbar-thin bg-sidebar-foreground/10");
  const sidebarFixture = path.join(temp.path, path.posix.relative(editor, sidebar));
  mkdirSync(path.dirname(sidebarFixture), { recursive: true });
  copyFileSync(path.join(root, sidebar), sidebarFixture);
  write(vendor + "editor/components/CodePreviewEditModal.tsx", "w-[152px] hover:w-[153px]");
  write(vendor + "comments/ThreadCard.tsx", "w-[154px]");
  write("host/explorer.tsx", "w-[155px]");
  write("rich/OkRoot.tsx", "w-[156px]");
  write("vendor/open-knowledge/core/src/extensions/footnote-reference.ts", "w-[157px]");
  write(vendor + "components/FileTree.dom.test.tsx", "w-[811px]");
  write(vendor + "components/GraphView.tsx", "w-[812px]");
  write(vendor + "editor/find-replace/FindReplaceBar.tsx", "w-[813px]");
  write("vendor/open-knowledge/core/src/markdown/fixtures/example.ts", "w-[814px]");
  write("unrelated/App.tsx", "w-[815px]");
  const result = await build({
    root: temp.path,
    configFile: false,
    envDir: false,
    publicDir: false,
    logLevel: "silent",
    plugins: [tailwindcss()],
    css: { postcss: { plugins: [okScopePlugin()] } },
    build: { write: false, cssMinify: false, rolldownOptions: { input } },
  });
  const output = [result].flat().flatMap((bundle) => bundle.output);
  const css = output
    .filter((asset) => asset.type === "asset" && asset.fileName.endsWith(".css"))
    .map((asset) => String(asset.source))
    .join("\n");
  const utilities = [];
  const styles = postcss.parse(css);
  styles.walkAtRules("layer", (rule) => {
    if (rule.params === "vendor.ok-utilities") utilities.push(rule.toString());
  });
  const generated = utilities.join("\n");
  for (const width of [811, 812, 813, 814, 815])
    assert.ok(!generated.includes(width + "px"), "unowned utility " + width);
  for (const width of [151, 152, 153, 154, 155, 156, 157])
    assert.ok(generated.includes(width + "px"), "missing control variant " + width);
  assert.ok(generated.includes(".scrollbar-thin"));
  assert.ok(generated.includes(".min-h-svh"));
  assert.ok(generated.includes("var(--desk)"));
  assert.ok(generated.includes("var(--sidebar-foreground)"));
  assert.doesNotMatch(generated, /collapsible|--sidebar-width-icon|--sidebar-ring/);
  assert.ok(generated.includes(":where(.ok-root, .ok-root *)"));
  assert.ok(css.includes(".ProseMirror"));
  // @visimer/dom adds mw-canvas only at runtime. Keep its theme, PDF and text selection.
  for (const active of [
    ".ok-mermaid-svg.mw-canvas",
    ".ok-pdf-toolbar",
    "[data-agent-flash-state",
    ".ok-agent-insert-flash",
    ".ok-landing-flash",
    "agent-flash-dark",
    ".collaboration-cursor__caret",
    ".composer-mention-chip",
    ".ok-file-attachment",
    ".raw-mdx-fallback-wrapper",
    "[data-editor-pane-projected]",
    "[data-push-pulse]",
    ".scrollbar-none",
    ".subtle-scrollbar",
    "--scroll-fade-top",
    "--scroll-fade-bottom",
    "scroll-fade-top-in",
    "scroll-fade-bottom-out",
    "--file-tree-foreground",
    "[data-editor-file-list-slot]",
    "[data-electron-drag]",
    "[data-sonner-toast]",
  ])
    assert.ok(css.includes(active), active);
  assert.doesNotMatch(css, /ok-working-|agent-breathing|undo-ready|agent-ready-|agent-mark-breathe/);
  assert.doesNotMatch(css, /scroll-fade-(?:left|right|x|mask-x)|\.shimmer-subtle|@keyframes shimmer\b/);
  assert.match(css, /\[data-comment-reveal\]:where\(\.ok-root, \.ok-root \*\)::selection/);
  const rules = [];
  styles.walkRules((rule) => {
    rules.push(rule);
  });
  for (const name of [".scroll-fade-mask", ".scroll-fade-mask-bottom"]) {
    const masks = rules.filter((rule) => rule.selector.startsWith(name + ":where(.ok-root,"));
    assert.ok(
      masks.some((rule) => rule.parent.name === "layer" && rule.toString().includes("mask-image")),
      name,
    );
    assert.ok(
      masks.some((rule) => rule.parent.name === "supports" && rule.toString().includes("animation-timeline")),
      name,
    );
  }
  assert.ok(
    rules.some(
      (rule) =>
        rule.selector.startsWith("button:active:not(:disabled)") &&
        rule.parent.params?.includes("prefers-reduced-motion") &&
        rule.nodes.some((node) => node.prop === "transform" && node.value === "none"),
    ),
    "reduced-motion press feedback",
  );
  for (const absent of [
    ".ok-diff-ins",
    ".ok-diff-del",
    ".ok-rendered-diff",
    ".pierre-diff",
    ".conflict-view",
    ".activity-panel-diff",
    "[data-app-header",
    ".electron-mode",
    ".page-header",
    "[data-presence-badge",
    "[data-undo-state",
    "[data-agent-thread-root]",
    "[data-agents-panel-mount]",
    "[data-bug-report-",
    ".ok-pointer-marker",
    ".corner-card-column",
    ".floating-card-surface",
  ])
    assert.ok(!rules.some((rule) => rule.selector.includes(absent)), absent);
});
