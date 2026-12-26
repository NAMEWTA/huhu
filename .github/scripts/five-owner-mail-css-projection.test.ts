import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync, realpathSync } from "node:fs";
import path from "node:path";
import postcss from "postcss";
import { expect, test } from "vitest";
import { build, type Plugin } from "vite";
import { workbenchAccessPreloads } from "../../../scripts/workbench-access-preloads.js";
import { workbenchFontAssetInlineLimit } from "../../../scripts/workbench-font-assets.js";
import workbenchThemeCss from "../../../scripts/workbench-theme-css.mjs";
import okScopePlugin from "../../../packages/editor/build/ok-scope-plugin.mjs";
const root = path.resolve(import.meta.dirname, "../../..");
const norm = (file: string) => file.split(path.sep).join("/");
const family = process.env["HUHU_CSS_OWNER_PROOF_FAMILY"];
if (family !== "mail" && family !== "tasks") throw Error("select one owner family");
const outputArg = process.env["HUHU_CSS_OWNER_PROOF_DIR"];
if (!outputArg || !path.isAbsolute(outputArg)) throw Error("owned output directory required");
const outputRoot = realpathSync.native(outputArg);
if (outputRoot !== outputArg || outputRoot === root) throw Error("proof directory must be canonical, private, not repository root");
const packageRoot = path.join(root, "plugins", family);
const meta = JSON.parse(readFileSync(path.join(packageRoot, "package.json"), "utf8")) as {
  name: string; exports: Record<string, string>;
};
const registry = readFileSync(path.join(root, "packages/workbench-app/src/builtin-ui-registry.ts"), "utf8");
const familySymbol = family === "mail" ? "MailModule" : "TasksModule";
const featureSpec = "@huhu/plugin-" + family + "/ui";
const expression = "import(" + JSON.stringify(featureSpec) + ").then(({ " + familySymbol + " }) => " + familySymbol + ")";
if (registry.split(expression).length !== 2 || meta.name !== "@huhu/plugin-" + family ||
    meta.exports["./ui"] !== "./src/ui/index.tsx") throw Error("actual deferred entry changed");
const featureEntries = new Map<string, { spec: string; symbol: string; expression: string }>([
  [norm(path.join(packageRoot, "src/ui/index.tsx")), {spec: featureSpec, symbol: familySymbol, expression}],
]);
if (family === "tasks") {
  const dispatch = 'import("@huhu/plugin-tasks/ui-dispatch").then(({ TaskRunDetails }) => TaskRunDetails)';
  const workbench = readFileSync(path.join(root, "packages/workbench-app/src/workbench.tsx"), "utf8");
  if (workbench.split(dispatch).length !== 2 || meta.exports["./ui-dispatch"] !== "./src/ui/dispatch-entry.ts")
    throw Error("actual dispatch/export changed");
  featureEntries.set(norm(path.join(packageRoot, "src/ui/dispatch-entry.ts")), {
    spec: "@huhu/plugin-tasks/ui-dispatch", symbol: "TaskRunDetails", expression: dispatch
  });
}
const deferredProof = [...featureEntries.values()].map((item, i) =>
  "document.addEventListener(" + JSON.stringify("huhu-css-owner-proof-" + i) + ",()=>" + item.expression + ");"
).join("\n");
const digest = (b: Buffer) => createHash("sha256").update(b).digest("hex");

const descriptors = (file: string) =>
  [...readFileSync(file, "utf8").matchAll(/^import (style\d+) from "([^"]+\.css\?url)";/gm)].map(
    ([, symbol, spec]) => ({ symbol: symbol!, spec: spec! }),
  );
function cssOnlyGraph(): Plugin {
  const entry = path.join(root, "packages/workbench-app/src/access-skin.tsx");
  const workspace = path.join(root, "packages/workbench-app/src/workspace-skin.ts");
  const hosts = ["apps/web/src/main.tsx", "apps/desktop/src/renderer/main.tsx"].map((f) => norm(path.join(root, f)));
  return {
    name: "test-real-host-css-ownership",
    enforce: "pre",
    async resolveId(specifier, _importer, options) {
      const entry = [...featureEntries].find(([, value]) => value.spec === specifier);
      if (!entry) return;
      // The public app imports Workbench; only Workbench owns the plugin
      // dependency. Resolve the unchanged specifier from its REAL importer,
      // never through a made-up alias or a root-hoisted package.
      const actualImporter = path.join(root, "packages/workbench-app/src",
        specifier.endsWith("/ui-dispatch") ? "workbench.tsx" : "builtin-ui-registry.ts");
      const resolved = await this.resolve(specifier, actualImporter, { ...options, skipSelf: true });
      if (!resolved || resolved.external || norm(resolved.id.split("?")[0]!) !== entry[0])
        throw Error("actual registry package resolution changed: " + specifier);
      return resolved;
    },
    load(id) {
      const current = norm(id);
      const feature = featureEntries.get(current);
      if (feature) {
        // Verify the actual static stylesheet import, replace only the JS view
        // for this CSS-only witness. Vite loads all real CSS imports itself.
        const source = readFileSync(id, "utf8");
        const imports = [...source.matchAll(/^import ("[^"]+\.css");$/gm)];
        const literal = JSON.stringify("./" + family + ".css");
        if (imports.length !== 1 || imports[0]?.[1] !== literal ||
            !source.includes("export { " + feature.symbol + " } from ")) throw Error("actual CSS entry changed");
        return "import " + literal + ";\nexport function " + feature.symbol + "() { return null; }";
      }
      const common = hosts.includes(current);
      if (!common && current !== norm(workspace)) return;
      const source = common ? entry : workspace,
        items = descriptors(source);
      if (!items.length) throw new Error("Missing real watched style descriptors");
      const code = items.map((x) => "import " + x.symbol + " from " + JSON.stringify(x.spec) + ";").join("\n");
      if (!common) return code + "\nexport const styles=[" + items.map((x) => x.symbol).join(",") + "];";
      const appearance = /^import "(@huhu\/ui\/style-parts\/workbench-appearance\.css)";/m.exec(
        readFileSync(entry, "utf8"),
      )?.[1];
      if (!appearance) throw Error("Missing native appearance import");
      return (
        "import " +
        JSON.stringify(appearance) +
        ";\n" +
        code +
        "\n document.addEventListener('click',()=>import(" +
        JSON.stringify(norm(path.relative(path.dirname(id), workspace))) +
        ")); globalThis.__huhuCssFixture=[" +
        items.map((x) => x.symbol).join(",") +
        "];\n" + deferredProof
      );
    },
  };
}
test("CSS-only real HTML and deferred feature entry, preserving original appearance style-slot obligations", async () => {
  for (const [base, files] of [
    ["apps/web", ["apps/web/web.html"]],
    ["apps", ["apps/web/web.html", "apps/desktop/src/renderer/desktop.html"]],
  ] as const) {
    const built = await build({
      root: path.join(root, base),
      base: "/",
      configFile: false,
      envFile: false,
      publicDir: false,
      logLevel: "silent",
      plugins: [cssOnlyGraph(), workbenchAccessPreloads(root)],
      css: { postcss: { plugins: [okScopePlugin(), workbenchThemeCss(root)] } },
      cacheDir: path.join(outputRoot, "vite-cache-" + base.replaceAll("/", "-")),
      build: {
        write: false,
        cssMinify: true,
        minify: true,
        reportCompressedSize: false,
        assetsInlineLimit: workbenchFontAssetInlineLimit,
        cssTarget: ["chrome111", "edge111", "firefox114", "safari16.4"],
        rollupOptions: { input: files.map((f) => path.join(root, f)) },
      },
    });
    if (Array.isArray(built) || !("output" in built)) throw Error("unexpected Vite CSS output");
    const cssBytes = new Map(built.output.flatMap((a) => a.type === "asset" && a.fileName.endsWith(".css")
      ? [[a.fileName, Buffer.from(a.source)] as const] : []));
    const chunks = new Map(built.output.flatMap((a) => a.type === "chunk" ? [[a.fileName, a] as const] : []));
    const marker = family === "mail" ? ".hu-mail-workspace" : ".tasks-detail-subsection";
    const featureSheets = [...cssBytes].filter(([, bytes]) => {
      let found = false;
      postcss.parse(bytes.toString()).walkRules((rule) => { if (rule.selectors.includes(marker)) found = true; });
      return found;
    }).map(([name]) => name);
    expect(featureSheets).toHaveLength(1);
    const featureAsset = featureSheets[0]!;
    const closure = (first: string) => {
      const seen = new Set<string>(), css = new Set<string>();
      const visit = (name: string) => {
        if (seen.has(name)) return;
        const chunk = chunks.get(name);
        if (!chunk) throw Error("unresolved local graph edge " + name);
        seen.add(name);
        for (const sheet of chunk.viteMetadata?.importedCss ?? []) {
          if (!cssBytes.has(sheet)) throw Error("unknown graph CSS");
          css.add(sheet);
        }
        chunk.imports.forEach(visit);
      };
      visit(first);
      return { chunks: [...seen], css: [...css] };
    };
    const chunkForModule = (id: string) => {
      const found = [...chunks.values()].filter((chunk) =>
        chunk.moduleIds.some((item) => norm(item.split("?")[0]!) === norm(id)));
      expect(found, id).toHaveLength(1);
      return found[0]!.fileName;
    };
    const feature = [...featureEntries].map(([id, item]) => {
      const chunk = chunkForModule(id), graph = closure(chunk);
      expect(graph.css).toEqual([featureAsset]);
      return { spec: item.spec, chunk, ...graph };
    });
    const hostGraphs = files.map((f) => {
      const host = f.includes("desktop") ? "desktop" : "web";
      const entry = host === "desktop" ? "apps/desktop/src/renderer/main.tsx" : "apps/web/src/main.tsx";
      const startup = closure(chunkForModule(path.join(root, entry)));
      expect(startup.css).not.toContain(featureAsset);
      const dynamic = [...new Set(startup.chunks.flatMap((name) => chunks.get(name)!.dynamicImports))]
        .map((name) => ({ target: name, ...closure(name) }));
      for (const item of feature) {
        expect(dynamic.some((branch) => branch.chunks.includes(item.chunk) && branch.css.includes(featureAsset)), item.spec).toBe(true);
      }
      const page = built.output.find((item) => item.type === "asset" && item.fileName.endsWith(".html") &&
        (host === "desktop" ? item.fileName.includes("desktop") : !item.fileName.includes("desktop")));
      if (!page || page.type !== "asset") throw Error("real projected HTML disappeared");
      const linkedCss = [...String(page.source).matchAll(/<link\b[^>]+>/g)]
        .filter((m) => m[0].includes('rel="stylesheet"') || (m[0].includes('rel="preload"') && m[0].includes('as="style"')))
        .map((m) => {
          const name = /href="([^"]+)"/.exec(m[0])?.[1];
          if (!name?.startsWith("/") || !cssBytes.has(name.slice(1))) throw Error("HTML CSS is outside emitted graph");
          return name.slice(1);
        });
      expect(linkedCss).not.toContain(featureAsset);
      return { host, startup, linkedCss, dynamic };
    });
    const outputName = base === "apps" ? "dual" : "standalone";
    const receiptDir = path.join(outputRoot, outputName);
    mkdirSync(receiptDir);
    const receipts = [...cssBytes].map(([name, bytes], i) => {
      const file = "sheet-" + i + ".css";
      if (name === featureAsset) postcss.parse(bytes.toString()).walkAtRules("import", () => {
        throw Error("unresolved CSS import in compiled feature asset");
      });
      writeFileSync(path.join(receiptDir, file), bytes, { flag: "wx" });
      return { name, file, raw: bytes.length, sha256: digest(bytes) };
    });
    writeFileSync(path.join(receiptDir, "projection.json"), JSON.stringify({
      mode: "CSS-only actual feature entry + real R23 HTML paths; not full product build/runtime",
      family, outputName, hostCount: hostGraphs.length, css: receipts, featureAsset, feature, hosts: hostGraphs,
      jsChunkCount: chunks.size, chunkGraph: [...chunks.values()].map((chunk) => ({
        name: chunk.fileName, imports: chunk.imports, dynamicImports: chunk.dynamicImports,
        css: [...(chunk.viteMetadata?.importedCss ?? [])]
      }))
    }, null, 2) + "\n", { flag: "wx" });

    const appearance = built.output.filter(
      (a) =>
        a.type === "asset" &&
        a.fileName.endsWith(".css") &&
        String(a.source).includes("--font-ui") &&
        String(a.source).includes("JetBrains Mono Variable") &&
        String(a.source).includes("hu-skeleton"),
    );
    expect(appearance).toHaveLength(1);
    // Read real emitted CSS bodies, not chunk names or a second fixture stylesheet.
    const sheets = built.output.flatMap((asset) =>
      asset.type === "asset" && asset.fileName.endsWith(".css")
        ? [{ name: "/" + asset.fileName, sheet: postcss.parse(String(asset.source)) }]
        : [],
    );
    const owner = (selector: string, prop: string, value: string) => {
      const hits = sheets.filter(({ sheet }) => {
        let found = false;
        sheet.walkAtRules("layer", (layer) => {
          if (layer.params !== "components") return;
          layer.walkRules((rule) => {
            if (
              rule.selectors.some((s) => s.replace(/\s*>\s*/g, ">") === selector) &&
              rule.nodes.some((n) => n.type === "decl" && n.prop === prop && n.value === value)
            )
              found = true;
          });
        });
        return found;
      });
      expect(
        hits.map((hit) => hit.name),
        selector + " must have one real layer owner",
      ).toHaveLength(1);
      return hits[0]!.name;
    };
    const pages = built.output.filter((a) => a.type === "asset" && a.fileName.endsWith(".html"));
    expect(pages).toHaveLength(files.length);
    for (const a of pages) {
      if (a.type !== "asset") throw Error("expected HTML asset");
      const html = String(a.source);
      const native = [...html.matchAll(/<link\b[^>]+>/g)].filter(
        (m) => m[0].includes('rel="stylesheet"') && m[0].includes("/" + appearance[0]!.fileName),
      );
      expect(native).toHaveLength(1);
      const anchor = html.search(/<meta\b[^>]*\bname="huhu-workbench-styles-end"[^>]*>/);
      expect(anchor).toBeGreaterThan(native[0]!.index);
      const preloads = [...html.matchAll(/<link\b[^>]*rel="preload"[^>]*as="style"[^>]*href="([^"]+)"/g)].map(
        (m) => m[1]!,
      );
      for (const [selector, prop, value] of [
        [".markdown blockquote", "padding", "2px 18px"],
        [".hu-module-nav-hidden>.hu-module-layout>.hu-resource-pane", "display", "none"],
        [".hu-settings-section>.hu-btn", "align-self", "flex-start"],
        [".hu-adjustable-separator", "position", "relative"],
        [".hu-resize-handle", "touch-action", "none"],
      ] as const)
        expect(preloads, selector + " is used only in a real workspace").not.toContain(owner(selector, prop, value));
      expect(preloads).toContain(owner(".hu-tooltip", "pointer-events", "none"));
      expect(preloads).toContain(
        owner("button.hu-control-completion:focus-visible", "outline", "var(--focus-width) solid var(--focus)"),
      );
      expect(new Set(preloads).size).toBe(7);
      expect(html).toContain('<base href="/"');
      const urls = a.fileName.includes("desktop")
        ? ["huhu-app://workbench/desktop.html", "huhu-app://workbench/notes/again"]
        : ["http://127.0.0.1:37500/", "http://127.0.0.1:37500/notes/again"];
      for (const name of preloads) {
        expect(name).toMatch(/^\/assets\/.+\.css$/);
        expect(new URL(name, new URL("/", urls[0])).href).toBe(new URL(name, new URL("/", urls[1])).href);
      }
    }
  }
});
