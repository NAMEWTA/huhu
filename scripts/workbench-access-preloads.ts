import path from "node:path";
import type { HtmlTagDescriptor, Plugin, Rolldown } from "vite";
const sources = [
  "packages/ui/src/styles/style-parts/workbench-access-layout.css",
  "packages/ui/src/styles/style-parts/workbench-button-base.css",
  "packages/ui/src/styles/style-parts/workbench-button-highlight.css",
  "packages/ui/src/styles/style-parts/workbench-control-surfaces.css",
  "packages/ui/src/styles/style-parts/workbench-control-interactions.css",
  "packages/ui/src/styles/style-parts/workbench-overlays.css",
  "packages/ui/src/styles/style-parts/workbench-feedback.css",
  "packages/workbench/src/shell/style-parts/workbench-chrome.css",
  "packages/workbench/src/shell/style-parts/workbench-dialogs.css",
] as const;
/** CSS ?url bundles have explicit Vite originalFileNames and renderer graph references.
 * Preload only genuine shared access resources, before JavaScript and before auth;
 * use the same URL and request mode as the eventual stylesheet link. */
export function accessStylePreloads(bundle: Rolldown.OutputBundle, base: string): HtmlTagDescriptor[] {
  const assets = Object.values(bundle).filter((asset) => asset.type === "asset" && asset.fileName.endsWith(".css"));
  return sources.map((source) => {
    const hits = assets.filter(
      (asset) =>
        asset.type === "asset" &&
        asset.originalFileNames.some((raw) => {
          const name = raw.replaceAll("\\", "/");
          return name === source || name.endsWith("/" + source);
        }),
    );
    if (hits.length !== 1) throw new Error("Expected one emitted access stylesheet: " + source);
    return {
      tag: "link",
      attrs: { rel: "preload", as: "style", href: base.replace(/\/$/, "") + "/" + hits[0]!.fileName },
      injectTo: "head",
    };
  });
}
export function workbenchAccessPreloads(workspaceRoot: string): Plugin {
  const hosts = new Set(
    ["apps/web/web.html", "apps/desktop/src/renderer/desktop.html"].map((f) => path.resolve(workspaceRoot, f)),
  );
  let base = "/";
  return {
    name: "huhu-access-style-preloads",
    apply: "build",
    configResolved(config) {
      base = config.base;
    },
    transformIndexHtml: {
      order: "post",
      handler(html, ctx) {
        if (!hosts.has(path.resolve(ctx.filename))) return;
        if (!ctx.bundle) throw new Error("Missing renderer bundle for access skin");
        const marker = /<meta\b[^>]*\bname=["']huhu-workbench-styles-end["'][^>]*>/gi;
        if ((html.match(marker) ?? []).length !== 1) throw new Error("Expected one workbench style anchor");
        // Vite inserts the native, blocking appearance stylesheet during HTML build.
        // Returning this tag to the end of <head> places rank 10+ after that real link.
        return {
          html: html.replace(marker, ""),
          tags: [
            ...accessStylePreloads(ctx.bundle, base),
            { tag: "meta", attrs: { name: "huhu-workbench-styles-end" }, injectTo: "head" },
          ],
        };
      },
    },
  };
}
