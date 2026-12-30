import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, mkdtempDisposableSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import tailwindcss from "@tailwindcss/vite";
import postcss from "postcss";
import selectorParser from "postcss-selector-parser";
import ts from "typescript";
import { build } from "vite";
import okScopePlugin from "../packages/editor/build/ok-scope-plugin.mjs";
import { readAuthorSources } from "./check-ui-authors.mjs";

const root = path.resolve(import.meta.dirname, "..");
const editor = "packages/editor";
const source = editor + "/src";
const sheet = source + "/ok/ok-globals.css";
const vendor = "vendor/open-knowledge/app/src/";
const ui = source + "/" + vendor + "components/ui/";
const partial = new Map([
  [
    "sidebar",
    {
      digest: "a16d2358bc812f4ef97dae44fd218b05a9b2c24411652f59a73bad15e5602b3f",
      imports: ["SidebarProvider", "useSidebar"],
    },
  ],
  [
    "field",
    {
      digest: "4670e911cd176603929cdb274ee30075acbe490d43889db3312aa7ff9cec7b60",
      imports: ["Field", "FieldContent", "FieldLegend", "FieldSet", "FieldTitle"],
    },
  ],
  [
    "command",
    {
      digest: "470745ccdc5713876b3ada240eb23436da92caf45f2190c1122fe4b832cdef34",
      imports: ["Command", "CommandEmpty", "CommandGroup", "CommandInput", "CommandItem", "CommandList"],
    },
  ],
]);

function checkControlImports(sourceFile, used) {
  function visit(node) {
    if (ts.isStringLiteralLike(node)) {
      const name = /\/(sidebar|field|command)(?:\.[cm]?[jt]sx?)?(?:[?#].*)?$/i.exec(node.text)?.[1].toLowerCase();
      if (name) {
        const message = sourceFile.fileName + " requires review of " + name + " utilities";
        // Only static named imports have an audited set of reachable controls.
        assert.ok(ts.isImportDeclaration(node.parent), message);
        const clause = node.parent.importClause;
        assert.ok(!clause?.name && clause?.namedBindings && ts.isNamedImports(clause.namedBindings), message);
        for (const item of clause.namedBindings.elements) {
          const imported = (item.propertyName ?? item.name).text;
          assert.ok(partial.get(name).imports.includes(imported), message + " for " + imported);
          used.get(name).add(imported);
        }
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(sourceFile);
}

test("a new control or indirect access to a partially scanned module requires review", () => {
  for (const statement of [
    'import { FieldLabel as Field } from "@/components/ui/field";',
    'import { CommandDialog } from "../../components/ui/command.tsx";',
    'import * as commands from "./command";',
    'import Field from "./field";',
    'export * from "./command.js";',
    'const load = () => import("@/components/ui/field?lazy");',
  ]) {
    const file = ts.createSourceFile("consumer.ts", statement, ts.ScriptTarget.Latest, true);
    assert.throws(() => checkControlImports(file, new Map()), /requires review/, statement);
  }
});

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
  const used = new Map([...partial.keys()].map((name) => [name, new Set()]));
  for (const file of reached) checkControlImports(sources.get(file), used);
  const partialFiles = new Set();
  for (const [name, { digest, imports }] of partial) {
    const file = ui + name + ".tsx";
    partialFiles.add(file);
    assert.deepEqual(used.get(name), new Set(imports), file);
    const owner = sources.get(file);
    // Re-review helper calls and dynamic recipes on any upstream change.
    assert.equal(createHash("sha256").update(owner.text).digest("hex"), digest, file);
    const checkRecipe = (classes) => assert.ok(globals.includes('@source inline("' + classes + '");'), classes);
    if (name === "sidebar") {
      checkRecipe(owner.text.match(/'(group\/sidebar-wrapper [^']+)'/)[1]);
      continue;
    }
    // These controls use literal class lists, including fieldVariants outside
    // the exported functions. Check every list, not just representative tokens.
    function visit(node) {
      if (ts.isStringLiteralLike(node) && node.text.includes(" ")) checkRecipe(node.text);
      ts.forEachChild(node, visit);
    }
    for (const statement of owner.statements) {
      if (ts.isFunctionDeclaration(statement) && !imports.includes(statement.name.text)) continue;
      visit(statement);
    }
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
    ["editor/components/Embed.tsx", "ok-embed--placeholder"],
    ["editor/components/Embed.tsx", "ExternalEmbedBlockedNotice"],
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
    assert.doesNotMatch(text, /color-theme-picker|settings-sidebar-group-title|settings-(?:nav-)?flash/, file);
    assert.doesNotMatch(text, /data-editor-tab-dragging|editorTabDragging|ok-embed-frame|float-tooltip-kap/, file);
    assert.doesNotMatch(
      text,
      /ok-pointer-marker|bug-report-(?:launcher|capturing)|bugReport(?:Launcher|Capturing)/,
      file,
    );
  }
  const missing = reached.filter((file) => {
    if (partialFiles.has(file)) return false;
    const matching = patterns.filter(({ glob }) => path.matchesGlob(file, glob));
    return !matching.some(({ exclude }) => !exclude) || matching.some(({ exclude }) => exclude);
  });
  assert.deepEqual(missing, []);
});

function rules(file, select = /\.cm-/) {
    const result = [];
    postcss.parse(readFileSync(path.resolve(root, file), "utf8")).walkRules((rule) => {
      if (!select.test(rule.selector)) return;
      const parts = rule.nodes.filter((node) => node.type !== "comment").map((node) => node.toString());
      result.push([rule.selector, ...parts].map((item) => item.replace(/\s+/gu, "")));
    });
    return result;
  }
test("editor generation keeps every CodeMirror rule with its declarations and original owner order", () => {
  const vendorRules = rules(source + "/" + vendor + "globals.css");
  const mixed = ([selector]) => selector.includes(".ProseMirror");
  const shared = vendorRules.filter(mixed);
  assert.equal(shared.length, 7);
  assert.deepEqual(rules(sheet), shared);
  const privateRules = rules(source + "/ok/ok-codemirror.css", /./);
  assert.deepEqual(
    privateRules,
    vendorRules.filter((rule) => !mixed(rule)),
  );
  assert.ok(readFileSync(path.resolve(root, sheet), "utf8").includes("--ok-tree-problem-warning"));
});

test("video and PDF rules are owned once and retain the original order and editor scope",async () => {
  const mediaPath=path.resolve(root,source+"/ok/ok-media.css");
  const media=/\.ok-(?:video|pdf)\b/;
  const original=rules(source+"/"+vendor+"globals.css",media);
  assert.equal(original.length,39);
  assert.deepEqual(rules(mediaPath,/./),original);
  assert.deepEqual(rules(sheet,media),[]);
  const base=readFileSync(path.resolve(root,sheet),"utf8");
  assert.ok(base.includes(".ok-file-name {") && base.includes(".callout[data-callout-type="));
  const css=readFileSync(mediaPath,"utf8");
  assert.doesNotMatch(css,/\.ok-(?:file|callout|accordion)\b/);
  const scoped=await postcss([okScopePlugin()]).process(css,{from:mediaPath});
  let count=0;
  scoped.root.walkRules(rule=>{
    assert.ok(rule.selectors.every(selector=>selector.includes(".ok-root")),rule.selector);
    assert.equal(rule.parent.params,"vendor.ok-rules");
    count++;
  });
  assert.equal(count,39);
  const decoy=await postcss([okScopePlugin()]).process(css,{from:path.join(root,"not-editor/ok-media.css")});
  assert.equal(decoy.css,css);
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
    "@keyframes settings-nav-flash",
    ".animate-settings-nav-flash {",
    "body[data-editor-tab-dragging] * {",
    "Match the wrapper background while the cross-origin page loads",
    ".settings-sidebar-group-title {",
    "color: var(--popover-foreground);\n  background: var(--popover);\n  box-shadow: var(--shadow-md,",
    ".ok-video-loom {",
    ".ok-pdf-pages {",
    ".cm-ySelectionInfo {",
    ".cm-line {",
    ".cm-list-item {",
    ".cm-diagnostic {",
    ".cm-table-row,",
    "  color: #606060;",
    ".cm-selectionLayer {",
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
  for (const name of partial.keys()) {
    const file = ui + name + ".tsx";
    const fixture = path.join(temp.path, path.posix.relative(editor, file));
    mkdirSync(path.dirname(fixture), { recursive: true });
    copyFileSync(path.join(root, file), fixture);
  }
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
  // Exercise the real field recipes and cmdk descendants with the locked
  // compiler, including variants shared with the unmounted dialog.
  const classes = new Set();
  const collect = selectorParser((selectors) => selectors.walkClasses((node) => classes.add(node.value)));
  postcss.parse(generated).walkRules((rule) => {
    collect.processSync(rule.selector);
  });
  for (const name of [
    "has-[>[data-slot=checkbox-group]]:gap-3",
    "data-[variant=label]:text-sm",
    "has-[>[data-slot=field-content]]:items-start",
    "@md/field-group:*:data-[slot=field-label]:flex-auto",
    "group-data-[disabled=true]/field:opacity-50",
    "max-h-[300px]",
    "[&_[cmdk-group-heading]]:px-2",
    "**:[[cmdk-group-heading]]:tracking-wider",
    "data-[selected=true]:[--foreground:var(--sidebar-hover-foreground)]",
  ])
    assert.ok(classes.has(name), "missing field or command variant " + name);
  const unused = [
    "@container/field-group",
    "has-[>[data-slot=field]]:rounded-lg",
    "group-has-data-horizontal/field:text-balance",
    "group-data-[variant=outline]/field-group:-mb-2",
    "top-[12vh]",
    "[&_[cmdk-item]_svg]:w-5",
  ];
  assert.deepEqual(
    unused.filter((name) => classes.has(name)),
    [],
    "utilities exclusive to unmounted controls",
  );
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
    ".ok-embed--placeholder",
    ".ok-drag-grip",
    ".file-tree-empty-text",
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
    ".color-theme-picker",
    ".settings-sidebar-group-title",
    ".animate-settings-flash",
    ".animate-settings-nav-flash",
    "[data-editor-tab-dragging]",
    ".ok-embed-frame",
    ".float-tooltip-kap",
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
