import { readFileSync } from "node:fs";
import path from "node:path";
import postcss from "postcss";
import { expect, test } from "vitest";
import { build, type Plugin } from "vite";
import { workbenchAccessPreloads } from "../../../scripts/workbench-access-preloads.js";
import { workbenchFontAssetInlineLimit } from "../../../scripts/workbench-font-assets.js";
import workbenchThemeCss from "../../../scripts/workbench-theme-css.mjs";
const root = path.resolve(import.meta.dirname, "../../..");
const norm = (file: string) => file.split(path.sep).join("/");
const descriptors = (file: string) =>
  [...readFileSync(file, "utf8").matchAll(/^import (style\d+) from "([^"]+\.css\?url)";/gm)].map(
    ([, symbol, spec]) => ({ symbol: symbol!, spec: spec! }),
  );
function cssOnlyGraph(): Plugin {
  const entry = path.join(root, "packages/workbench-app/src/access-skin.tsx");
  const workspace = path.join(root, "packages/workbench-app/src/workspace-skin.ts");
  const features = path.join(root, "packages/workbench-app/src/feature-skin.ts");
  const hosts = ["apps/web/src/main.tsx", "apps/desktop/src/renderer/main.tsx"].map((f) => norm(path.join(root, f)));
  return {
    name: "test-real-host-css-ownership",
    enforce: "pre",
    load(id) {
      const current = norm(id);
      const common = hosts.includes(current);
      if (!common && current !== norm(workspace)) return;
      // Include real lazy feature slots in the fixture's dynamic workspace entry.
      // Their emitted CSS must stay out of the access page preloads.
      const items = common ? descriptors(entry) : [...descriptors(workspace), ...descriptors(features)];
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
        "\n document.addEventListener('click',()=>Promise.all([import(" +
        JSON.stringify(norm(path.relative(path.dirname(id), workspace))) +
        "), import('@huhu/ui/resize-handle')])); globalThis.__huhuCssFixture=[" +
        items.map((x) => x.symbol).join(",") +
        "];"
      );
    },
  };
}
test("Vite puts the real compiled appearance before named style slots in both production HTML projections", async () => {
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
      css: { postcss: { plugins: [workbenchThemeCss(root)] } },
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
    const appearance = built.output.filter(
      (a) =>
        a.type === "asset" &&
        a.fileName.endsWith(".css") &&
        String(a.source).includes("--font-ui") &&
        String(a.source).includes("JetBrains Mono Variable") &&
        String(a.source).includes("hu-skeleton"),
    );
    expect(appearance).toHaveLength(1);
    const palettes = built.output.filter(
      (asset) =>
        asset.type === "asset" && asset.fileName.endsWith(".css") && String(asset.source).includes("--term-ansi-13:"),
    );
    expect(palettes).toHaveLength(1);
    expect(palettes[0]).not.toBe(appearance[0]);
    expect(palettes[0]?.fileName).toContain("workbench-module-palette-");
    expect(palettes[0]?.type === "asset" && String(palettes[0].source)).not.toContain("--tag-4-text:");
    // Read real emitted CSS bodies, not chunk names or a second fixture stylesheet.
    const sheets = built.output.flatMap((asset) =>
      asset.type === "asset" && asset.fileName.endsWith(".css")
        ? [{ name: "/" + asset.fileName, sheet: postcss.parse(String(asset.source)) }]
        : [],
    );
    // Both hosts compile the same shell and component layers. Keep the status,
    // navigation, form and page transitions that replaced the former controls.
    const selectors = new Set<string>();
    const keyframes = new Set<string>();
    for (const { sheet } of sheets) {
      sheet.walkRules((rule) => {
        for (const selector of rule.selectors) selectors.add(selector);
      });
      sheet.walkAtRules("keyframes", (rule) => {
        keyframes.add(rule.params);
      });
    }
    for (const selector of [
      ".shell-status-dot",
      ".shell-section-nav-group",
      ".hu-field-grid",
      ".hu-row",
      ".hu-overdue",
      ".hu-form",
      ".hu-form-grid",
      ".hu-form-primary",
      ".hu-tooltip",
    ])
      expect(selectors.has(selector), selector).toBe(true);
    const emitted = [...selectors].join("\n");
    expect(emitted).not.toMatch(/\.(?:hu-v9-core-note|shell-note-symbol|hu-module-sidebar|hu-nav-item)(?![\w-])/);
    expect(emitted).not.toMatch(/\.hu-(?:preview|wikilink(?:-missing)?|form-actions)(?![\w-])|\[data-stagger-enter\]/);
    expect(keyframes.has("huhu-content-in")).toBe(false);
    for (const name of ["huhu-hint-in", "huhu-hint-out", "hu-page-enter"]) expect(keyframes.has(name), name).toBe(true);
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
    const handle = owner(".hu-resize-handle", "touch-action", "none");
    const component = built.output.find(
      (out) =>
        out.type === "chunk" &&
        out.isDynamicEntry &&
        norm(out.facadeModuleId ?? "").endsWith("/ui/src/resize-handle.ts"),
    );
    if (component?.type !== "chunk") throw Error("Missing lazy ResizeHandle entry");
    expect(component.viteMetadata?.importedCss.has(handle.slice(1))).toBe(true);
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
      ] as const)
        expect(preloads, selector + " is used only in a real workspace").not.toContain(owner(selector, prop, value));
      expect(preloads).not.toContain(handle);
      expect(html).not.toContain(palettes[0]!.fileName);
      expect(preloads).toContain(owner(".hu-tooltip", "pointer-events", "none"));
      expect(preloads).toContain(
        owner("button.hu-control-completion:focus-visible", "outline", "var(--focus-width) solid var(--focus)"),
      );
      const access = descriptors(path.join(root, "packages/workbench-app/src/access-skin.tsx"));
      const expected = access.map(({ spec }) => {
        const name = path.posix.basename(spec, "?url");
        const assets = built.output.filter(
          (item) =>
            item.type === "asset" &&
            item.originalFileNames.some((source) => path.posix.basename(norm(source)) === name),
        );
        expect(assets, name).toHaveLength(1);
        return "/" + assets[0]!.fileName;
      });
      expect(expected).toHaveLength(9);
      expect(new Set(preloads).size).toBe(expected.length);
      expect(preloads).toEqual(expected);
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
