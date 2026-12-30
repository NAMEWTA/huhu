import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import postcss from "postcss";
import { build } from "vite";
import { expect, test } from "vitest";
import okScopePlugin from "../build/ok-scope-plugin.mjs";
import { emittedOwnershipChunks } from "./fixtures/vite-ownership-output.mjs";
import { workbenchFontAssetInlineLimit } from "../../../scripts/workbench-font-assets.js";

const editorRoot = fileURLToPath(new URL("..", import.meta.url));
const app = path.join(editorRoot, "src/vendor/open-knowledge/app/src");
const fromApp = (name: string) => path.join(app, name);
const globalCss = path.join(editorRoot, "src/ok/ok-globals.css");
const codeCss = path.join(editorRoot, "src/ok/ok-codemirror.css");
const codeTokens = path.join(editorRoot, "src/rich/codemirror-tokens.css");
const vendorGlobal = fromApp("globals.css");
const blobCss = fromApp("components/ok-blob.css");
const inputCss = fromApp("editor/components/code-input-overlays.css");
const read = (filename: string) => readFileSync(filename, "utf8");
const norm = (id: string) => id.replace(/\?[\s\S]*$/u, "").replaceAll("\\", "/");

function owners(source: string) {
  const found = { mascot: false, property: false, preview: false, code: false, tokens: false, shared: false };
  postcss.parse(source).walkRules((rule) => {
    if (rule.selector.includes(".cm-ySelectionCaret")) found.code = true;
    if (rule.selector.includes(".cm-searchMatch") && rule.toString().includes("var(--warning-bg)")) found.tokens = true;
    if (rule.selector.includes(".ProseMirror") && rule.selector.includes(".cm-content")) found.shared = true;
    if (rule.selector.includes(".ok-blob-")) found.mascot = true;
    if (rule.selector.includes(".ok-prop-codemirror")) found.property = true;
    if (rule.selector.includes(".ok-codepreview-cm")) found.preview = true;
  });
  return found;
}

test("existing deferred presentation owners do not leave their private styles in the global editor sheet", () => {
  // The vendor input remains complete. Only the two generated outputs split the code rules.
  for (const filename of [globalCss, vendorGlobal]) {
    const css = read(filename);
    expect(owners(css)).toEqual({
      mascot: false,
      property: false,
      preview: false,
      code: filename === vendorGlobal,
      tokens: false,
      shared: true,
    });
    if (filename === vendorGlobal) expect(css).toContain(".ok-working-");
    else expect(css).not.toContain("ok-working-");
    expect(css).toContain(".collaboration-cursor__caret");
    expect(css.includes(".source-editor .cm-content")).toBe(filename === vendorGlobal);
    expect(css).toContain(".ProseMirror");
  }
  const empty = { mascot: false, property: false, preview: false, code: false, tokens: false, shared: false };
  expect(owners(read(blobCss))).toEqual({ ...empty, mascot: true });
  expect(owners(read(inputCss))).toEqual({ ...empty, property: true, preview: true });
  expect(owners(read(codeCss))).toEqual({ ...empty, code: true });
  expect(owners(read(codeTokens))).toEqual({ ...empty, tokens: true });
  const host = read(path.join(editorRoot, "src/rich/token-map.css"));
  expect(host).toContain('.ok-root :is(.cm-content, [data-slot="kbd"])');
  expect(host).not.toContain(".cm-searchMatch");
});

test("actual host scope and font mapping for each moved rule family, with an unrelated path rejected", async () => {
  for (const [filename, family, font] of [
    [blobCss, ".ok-blob-z", "var(--font-ui)"],
    [inputCss, ".ok-codepreview-cm", "var(--font-code)"],
    [inputCss, ".ok-prop-codemirror", "var(--font-code)"],
  ] as const) {
    const result = await postcss([okScopePlugin()]).process(read(filename), { from: filename });
    const root = result.root;
    const fonts: [string, string][] = [];
    root.walkRules((rule) => {
      if (!rule.selector.includes(family)) return;
      expect(rule.selector).toContain(":where(");
      expect(rule.selector).toContain(".ok-root");
      rule.walkDecls("font-family", (decl) => {
        fonts.push([rule.selector, decl.value]);
      });
    });
    // CodeMirror's scroller inherits the mapped face from its own container.
    const scope = ":where(.ok-root, .ok-root *)";
    const expected = [[family + scope, font]];
    if (filename === inputCss) expected.push([`${family} .cm-scroller${scope}`, "inherit"]);
    expect(fonts).toEqual(expected);
    expect(result.css).toContain("@layer vendor.ok-rules");
  }
  const mascot = read(blobCss);
  const scopedMascot = await postcss([okScopePlugin()]).process(mascot, { from: blobCss });
  const scopedInput = await postcss([okScopePlugin()]).process(read(inputCss), { from: inputCss });
  for (const sheet of [scopedMascot, scopedInput]) {
    expect(sheet.css).not.toMatch(/@(?:-webkit-)?keyframes|\b(?:animation|transition)(?:-[a-z-]+)?\s*:/u);
  }
  expect(scopedInput.css).toContain("outline: var(--focus-width) solid var(--focus)");
  expect(scopedMascot.css).toContain("prefers-reduced-motion: reduce");
  // Same basename elsewhere must not acquire vendor scope nor host font changes.
  const decoy = await postcss([okScopePlugin()]).process(mascot, {
    from: path.join(editorRoot, "src/decoy/ok-blob.css"),
  });
  expect(decoy.css).toBe(mascot);
});

test("Vite keeps CodeMirror styles off rich, explorer and plain paths and reaches all four code views", async () => {
  const inputs = {
    rich: path.join(editorRoot, "src/rich/OkRoot.tsx"),
    explorer: path.join(editorRoot, "src/host/explorer.tsx"),
    source: path.join(editorRoot, "src/rich/source-view.ts"),
    raw: fromApp("editor/extensions/raw-mdx-view-runtime.ts"),
    plain: path.join(editorRoot, "src/plain/PlainTextEditor.tsx"),
    handoff: fromApp("components/handoff/ExternalHandoffGate.tsx"),
    nodePanel: fromApp("editor/components/NodePropertyPanel.tsx"),
    preview: fromApp("editor/components/DeferredCodePreviewEditModal.tsx"),
  };
  const selected = new Set(
    [
      ...Object.values(inputs),
      globalCss,
      codeCss,
      codeTokens,
      path.join(editorRoot, "src/rich/codemirror-styles.ts"),
      path.join(editorRoot, "src/rich/codemirror-view.ts"),
      path.join(editorRoot, "src/rich/styled-views.ts"),
      path.join(editorRoot, "src/rich/code-input-view.ts"),
      path.join(editorRoot, "src/rich/code-input-styles.ts"),
      path.join(editorRoot, "src/rich/SourceEditorFrame.tsx"),
      fromApp("editor/SourceEditor.tsx"),
      fromApp("editor/extensions/RawMdxFallbackCMView.tsx"),
      path.join(editorRoot, "src/editor.css"),
      blobCss,
      inputCss,
      fromApp("components/settings/AgentConnectionDialogs.tsx"),
      fromApp("components/AgentIconCluster.tsx"),
      fromApp("components/OkBlob.tsx"),
      fromApp("editor/components/PropPanel.tsx"),
      fromApp("editor/components/CodeMirrorPropInput.tsx"),
      fromApp("editor/components/CodePreviewEditModal.tsx"),
    ].map(norm),
  );
  function owner(id: string, importer?: string): string | null {
    if (selected.has(norm(id))) return id;
    const candidate = id.startsWith("@/")
      ? path.resolve(app, id.slice(2))
      : id.startsWith(".") && importer
        ? path.resolve(path.dirname(importer), id)
        : null;
    if (!candidate) return null;
    for (const suffix of ["", ".ts", ".tsx"]) {
      const file = candidate + suffix;
      if (selected.has(norm(file))) return file;
    }
    return null;
  }
  // Real source modules and their real import expressions; only unrelated
  // runtime dependencies are externalized. Real locked Tailwind/PostCSS/Vite
  // CSS output, not a full renderer/natively measured budget.
  const result = await build({
    root: editorRoot,
    configFile: false,
    envDir: false,
    publicDir: false,
    logLevel: "silent",
    css: { postcss: { plugins: [okScopePlugin()] } },
    plugins: [
      {
        name: "actual-deferred-editor-css-owner",
        enforce: "pre",
        resolveId(id, importer) {
          return owner(id, importer);
        },
      },
      tailwindcss(),
    ],
    build: {
      write: false,
      minify: false,
      cssMinify: true,
      assetsInlineLimit: workbenchFontAssetInlineLimit,
      cssTarget: ["chrome111", "edge111", "firefox114", "safari16.4"],
      modulePreload: false,
      reportCompressedSize: false,
      rolldownOptions: {
        input: inputs,
        preserveEntrySignatures: "strict",
        external: (id, importer) => owner(id, importer) === null,
        output: { format: "esm", entryFileNames: "[name].js", chunkFileNames: "owner-[hash].js" },
      },
    },
  });
  const chunks = emittedOwnershipChunks(result);
  const byName = new Map(chunks.map((chunk) => [chunk.fileName, chunk]));
  const css = new Map<string, { bytes: number; sha256: string; families: ReturnType<typeof owners> }>();
  for (const output of Array.isArray(result) ? result : [result]) {
    if (!("output" in output)) throw new Error("Expected actual Vite emission");
    for (const asset of output.output) {
      if (asset.type !== "asset" || !asset.fileName.endsWith(".css")) continue;
      const bytes = Buffer.from(asset.source);
      expect(css.has(asset.fileName)).toBe(false);
      const text = bytes.toString("utf8");
      if (owners(text).code) {
        expect(text).toContain("vendor.ok-rules");
        expect(text).toContain("vendor.ok-host");
        expect(text).toMatch(/\.cm-line:where\(\.ok-root,[^)]+\)\{[^}]*--list-hang/u);
        expect(text).toMatch(/\.cm-scroller:where\(\.ok-root,[^)]+\)\{[^}]*var\(--font-code\)!important/u);
        expect(text).toContain("::-webkit-scrollbar-thumb");
        expect(text).toContain("--line-indent");
        expect(text).toContain(".cm-searchMatch-selected");
        expect(text).not.toMatch(/@apply|@reference|\.ProseMirror/u);
      }
      css.set(asset.fileName, {
        bytes: bytes.length,
        sha256: createHash("sha256").update(bytes).digest("hex"),
        families: owners(text),
      });
    }
  }
  function closure(entry: keyof typeof inputs, dynamic: boolean) {
    const root = chunks.find((chunk) => chunk.facadeModuleId && norm(chunk.facadeModuleId) === norm(inputs[entry]));
    if (!root) throw Error("missing actual owner input " + entry);
    const pending = [root.fileName],
      seen = new Set<string>(),
      sheets = new Set<string>();
    while (pending.length) {
      const next = pending.pop();
      if (!next || seen.has(next)) continue;
      seen.add(next);
      const chunk = byName.get(next);
      if (!chunk) throw Error("unresolved local owner chunk");
      const metadata = (chunk as typeof chunk & { viteMetadata?: { importedCss?: Set<string> } }).viteMetadata;
      for (const asset of metadata?.importedCss ?? []) {
        expect(css.has(asset)).toBe(true);
        sheets.add(asset);
      }
      pending.push(...chunk.imports.filter((id) => byName.has(id)));
      if (dynamic) pending.push(...chunk.dynamicImports.filter((id) => byName.has(id)));
    }
    return sheets;
  }
  function feature(family: keyof ReturnType<typeof owners>) {
    const names = [...css].filter(([, data]) => data.families[family]).map(([name]) => name);
    expect(names, family).toHaveLength(1);
    return names[0]!;
  }
  const mascot = feature("mascot"),
    property = feature("property"),
    preview = feature("preview"),
    code = feature("code"),
    tokens = feature("tokens"),
    shared = feature("shared");
  expect(property).toBe(preview);
  expect(code).toBe(tokens);
  expect(code).not.toBe(property);
  expect(code).not.toBe(shared);
  expect(mascot).not.toBe(property);
  const expectedRoots = Object.keys(inputs) as (keyof typeof inputs)[];
  for (const key of expectedRoots) {
    const eager = closure(key, false);
    expect(eager.has(mascot), key).toBe(false);
    expect(eager.has(property), key).toBe(false);
    expect(eager.has(code), key).toBe(false);
    expect(closure(key, true).has(property), key).toBe(["nodePanel", "preview"].includes(key));
    expect(closure(key, true).has(code), key).toBe(["nodePanel", "preview", "source", "raw"].includes(key));
  }
  expect(closure("rich", false).has(shared)).toBe(true);
  expect(closure("explorer", false).has(shared)).toBe(true);
  expect(closure("handoff", true).has(mascot)).toBe(true);
  expect(closure("nodePanel", true).has(property)).toBe(true);
  expect(closure("preview", true).has(preview)).toBe(true);
  if (process.env["HUHU_A14_OWNER_BYTES"] === "1") {
    console.log(
      JSON.stringify({
        kind: "actual-scoped-vite-editor-owner-css-not-product-budget",
        assets: [...css.values()],
        roots: expectedRoots.map((key) => ({
          owner: key,
          cold: [...closure(key, false)].reduce((n, f) => n + css.get(f)!.bytes, 0),
          allReachable: [...closure(key, true)].reduce((n, f) => n + css.get(f)!.bytes, 0),
        })),
      }),
    );
  }
}, 90_000);
