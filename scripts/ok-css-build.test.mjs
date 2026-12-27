import assert from "node:assert/strict";
import { copyFileSync, mkdirSync, mkdtempDisposableSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import tailwindcss from "@tailwindcss/vite";
import postcss from "postcss";
import { build } from "vite";
import okScopePlugin from "../packages/editor/build/ok-scope-plugin.mjs";
import { readAuthorSources } from "./check-ui-authors.mjs";

const root = path.resolve(import.meta.dirname, "..");
const editor = "packages/editor";
const source = editor + "/src";
const sheet = source + "/ok/ok-globals.css";
const vendor = "vendor/open-knowledge/app/src/";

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
  postcss.parse(readFileSync(path.resolve(root, sheet), "utf8")).walkAtRules("source", (rule) => {
    const match = /^(not )?"([^"]+)"/.exec(rule.params);
    if (match) patterns.push({ exclude: !!match[1], glob: path.posix.join(path.posix.dirname(sheet), match[2]) });
  });
  const reached = [...sources.keys()].filter((file) => file.startsWith(editor + "/") && /\.[cm]?[jt]sx?$/.test(file));
  for (const name of [
    "components/FileTree.tsx",
    "comments/CommentsPanel.tsx",
    "comments/ThreadCard.tsx",
    "components/handoff/AgentSplitButton.tsx",
    "editor/TiptapEditor.tsx",
    "editor/components/CodePreviewEditModal.tsx",
  ])
    assert.ok(reached.includes(source + "/" + vendor + name), name);
  const missing = reached.filter((file) => {
    const matching = patterns.filter(({ glob }) => path.matchesGlob(file, glob));
    return !matching.some(({ exclude }) => !exclude) || matching.some(({ exclude }) => exclude);
  });
  assert.deepEqual(missing, []);
});

test("locked Tailwind emits scoped host, deferred, plugin and dynamic variants but no fixture or shell utilities", async () => {
  using temp = mkdtempDisposableSync(path.resolve(root, editor, "ok-css-fixture-"));
  const input = path.join(temp.path, "src/ok/ok-globals.css");
  mkdirSync(path.dirname(input), { recursive: true });
  copyFileSync(path.resolve(root, sheet), input);
  function write(file, classes) {
    const target = path.join(temp.path, "src", file);
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, 'export const variants = "' + classes + '";\n');
  }
  write(vendor + "components/FileTree.tsx", "w-[151px] scrollbar-thin");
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
  postcss.parse(css).walkAtRules("layer", (rule) => {
    if (rule.params === "vendor.ok-utilities") utilities.push(rule.toString());
  });
  const generated = utilities.join("\n");
  for (const width of [811, 812, 813, 814, 815])
    assert.ok(!generated.includes(width + "px"), "unowned utility " + width);
  for (const width of [151, 152, 153, 154, 155, 156, 157])
    assert.ok(generated.includes(width + "px"), "missing control variant " + width);
  assert.ok(generated.includes(".scrollbar-thin"));
  assert.ok(generated.includes(":where(.ok-root, .ok-root *)"));
  assert.ok(css.includes(".ProseMirror"));
  // @visimer/dom adds mw-canvas only at runtime. Keep its theme, PDF and text selection.
  for (const active of [".ok-mermaid-svg.mw-canvas", ".ok-pdf-toolbar"]) assert.ok(css.includes(active), active);
  assert.match(css, /\[data-comment-reveal\]:where\(\.ok-root, \.ok-root \*\)::selection/);
  const selectors = [];
  postcss.parse(css).walkRules((rule) => {
    selectors.push(rule.selector);
  });
  for (const absent of [
    ".ok-diff-ins",
    ".ok-diff-del",
    ".ok-rendered-diff",
    ".pierre-diff",
    ".conflict-view",
    ".activity-panel-diff",
  ])
    assert.ok(!selectors.some((selector) => selector.includes(absent)), absent);
});
