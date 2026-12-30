// Tailwind adds utilities before this plugin scopes the OK stylesheet.
// The source-specific layers let the build guard find OK rules after CSS chunking.
import selectorParser from "postcss-selector-parser";

const TARGET = /ok-globals\.css$/;
const GENERATED_VIEW = /(?:^|[\\/])packages[\\/]editor[\\/]src[\\/]ok[\\/]ok-(?:codemirror|media)\.css$/;
const SOURCE_PANEL =
  /(?:^|[\\/])packages[\\/]editor[\\/]src[\\/]vendor[\\/]open-knowledge[\\/]app[\\/]src[\\/]cmd-f\.css$/;
// These two application-owned sheets are reached only through their existing
// visible, deferred UI components. Keep the same host scope/font conversion as
// their original generated-global rules, including if loaded in isolation.
const DEFERRED_OWNER =
  /(?:^|[\\/])packages[\\/]editor[\\/]src[\\/]vendor[\\/]open-knowledge[\\/]app[\\/]src[\\/](?:components[\\/]ok-blob\.css|editor[\\/]components[\\/]code-input-overlays\.css)$/;
const OK_TARGET = selectorParser().astSync(":where(.ok-root, .ok-root *)").first.first;
const LEGACY_PSEUDO_ELEMENT = /^:(before|after|first-line|first-letter)$/i;

const scopeSelectors = selectorParser((selectors) => {
  for (const selector of selectors.nodes) {
    const first = selector.nodes.find((node) => node.type !== "comment");
    if (
      first &&
      ((first.type === "tag" && ["html", "body"].includes(first.value)) ||
        (first.type === "pseudo" && [":root", ":host"].includes(first.value) && !first.length))
    ) {
      first.replaceWith(selectorParser.className({ value: "ok-root" }));
    }

    // Filter the target compound even when the selector looks outside the root
    // for an ancestor or sibling. :where() preserves the utility's specificity.
    const target = selector.nodes.slice(selector.nodes.findLastIndex((node) => node.type === "combinator") + 1);
    if (target.some((node) => node.type === "class" && node.value === "ok-root")) continue;
    const pseudoElement = target.find(
      (node) => node.type === "pseudo" && (node.value.startsWith("::") || LEGACY_PSEUDO_ELEMENT.test(node.value)),
    );
    const scope = OK_TARGET.clone();
    if (pseudoElement) {
      scope.spaces.before = pseudoElement.spaces.before;
      pseudoElement.spaces.before = "";
      selector.insertBefore(pseudoElement, scope);
    } else {
      selector.append(scope);
    }
  }
});

export default function okScopePlugin() {
  return {
    postcssPlugin: "huhu-ok-scope",
    Once(root, { AtRule }) {
      const file = root.source?.input?.file ?? "";
      const deferredOwner = DEFERRED_OWNER.test(file);
      if (!TARGET.test(file) && !GENERATED_VIEW.test(file) && !SOURCE_PANEL.test(file) && !deferredOwner) return;
      if (deferredOwner) {
        // Identical to the hosted generator's original font mapping. Only the
        // two exact original declarations are rewritten in these owner sheets.
        root.walkDecls("font-family", (decl) => {
          if (decl.value === "var(--font-geist-sans, ui-sans-serif, system-ui, sans-serif)")
            decl.value = "var(--font-ui)";
          if (decl.value === "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace")
            decl.value = "var(--font-code)";
        });
        root.prepend(
          new AtRule({
            name: "layer",
            params: "vendor.ok-theme, vendor.ok-base, vendor.ok-components, vendor.ok-utilities, vendor.ok-rules",
          }),
        );
      }
      root.walkRules((rule) => {
        if (rule.parent?.type === "atrule" && rule.parent.name.endsWith("keyframes")) return;
        // Keep the existing descendant-only universal defaults and resets.
        rule.selectors = rule.selectors.map((selector) =>
          /^\*?(::?(before|after))?$/.test(selector.trim()) ? `.ok-root ${selector.trim()}` : selector,
        );
        rule.selector = scopeSelectors.processSync(rule.selector);
      });

      const wrap = new AtRule({ name: "layer", params: "vendor.ok-rules" });
      root.each((node) => {
        if (node.type === "atrule" && node.name === "layer" && node.nodes) {
          if (node.params === "base" || node.params === "components") node.params = `vendor.ok-${node.params}`;
          // Tailwind emits its custom property defaults in a separate layer.
          else if (node.params === "properties") node.params = "properties.huhu-ok";
        } else if (
          node.type === "rule" ||
          (node.type === "atrule" && node.nodes && !node.name.endsWith("keyframes") && node.name !== "property")
        ) {
          wrap.append(node);
        }
      });
      root.append(wrap);
    },
  };
}
okScopePlugin.postcss = true;
