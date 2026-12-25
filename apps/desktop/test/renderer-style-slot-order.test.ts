import { readFileSync } from "node:fs";
import path from "node:path";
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
  const hosts = ["apps/web/src/main.tsx", "apps/desktop/src/renderer/main.tsx"].map((f) => norm(path.join(root, f)));
  return {
    name: "test-real-host-css-ownership",
    enforce: "pre",
    load(id) {
      const current = norm(id);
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
      expect(new Set(preloads).size).toBe(6);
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
