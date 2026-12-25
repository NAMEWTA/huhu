import { resolve } from "node:path";

const sites = ["components/Math.tsx", "extensions/MathInlineView.tsx"];
const normalize = (file) => file.split("?", 1)[0].replaceAll("\\", "/");

/** Only the two upstream node views that already await KaTeX receive CSS with
 * their renderer. The facade's own bare import resolves to the real package. */
export function mathRendererTarget(editorRoot, source, importer) {
  if (source !== "katex" || !importer) return null;
  const prefix = resolve(editorRoot, "src/vendor/open-knowledge/app/src/editor");
  if (!sites.some((site) => normalize(resolve(prefix, site)) === normalize(importer))) return null;
  return normalize(resolve(editorRoot, "src/math/katex-renderer.mjs"));
}
export function mathRendererAssets(editorRoot) {
  return {
    name: "huhu-math-renderer-assets",
    enforce: "pre",
    resolveId(source, importer) {
      return mathRendererTarget(editorRoot, source, importer);
    },
  };
}
