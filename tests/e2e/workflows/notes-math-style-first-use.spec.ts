import { expect, test, type Page } from "@playwright/test";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import postcss from "postcss";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { createWebAccess, startLocalHost, stopLocalHost } from "../helpers/public-workbench.js";
import { treeItem } from "../helpers/tree.js";
import { engineReady } from "../knowledge/session-slow-bridge.js";

const plain = "普通可编辑文档.md";
const math = "实际行内和块公式.md";
const samples = "# 两种公式\n\n行内 $x+1$ 和块：\n\n$$\ny=x+2\n$$\n";
type FirstMath = { inline: string | null; block: string | null };
type ProbeWindow = Window & { huhuFirstMath?: FirstMath };

// Observe the first visible DOM commit, not an eventual screenshot taken
// after an initially unstyled equation has already been painted.
function observeMath() {
  const state: FirstMath = { inline: null, block: null };
  (window as ProbeWindow).huhuFirstMath = state;
  const take = () => {
    for (const [kind, selector] of [
      ["inline", ".math-inline .katex"],
      ["block", ".math-display .katex"],
    ] as const) {
      if (state[kind] !== null) continue;
      for (const node of document.querySelectorAll(selector)) {
        if (!node.getClientRects().length) continue;
        state[kind] = getComputedStyle(node).fontFamily;
        break;
      }
    }
    if (state.inline !== null && state.block !== null) observer.disconnect();
  };
  const observer = new MutationObserver(take);
  observer.observe(document, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ["class", "hidden", "data-layer"],
  });
  take();
}
async function appliedMath(page: Page) {
  return page.evaluate(() => {
    let found = false;
    let unreadable = 0;
    function walk(rules: CSSRuleList) {
      for (const rule of rules) {
        if (
          rule instanceof CSSStyleRule &&
          rule.selectorText.split(",").some((s) => s.trim() === ".katex") &&
          /katex_main/i.test(rule.style.fontFamily)
        )
          found = true;
        if (rule instanceof CSSGroupingRule) walk(rule.cssRules);
        else if (rule instanceof CSSImportRule && rule.styleSheet) {
          try {
            walk(rule.styleSheet.cssRules);
          } catch {
            unreadable++;
          }
        }
      }
    }
    for (const sheet of [...document.styleSheets, ...document.adoptedStyleSheets]) {
      try {
        walk(sheet.cssRules);
      } catch {
        unreadable++;
      }
    }
    return { found, unreadable };
  });
}

test("A14 普通笔记立即可编辑；含公式文档的第一笔行内和块公式已带真实 KaTeX 样式", async ({ browser }, info) => {
  test.setTimeout(150_000);
  const desktop = await openApp(
    {},
    withPluginChoices({ notes: true }, (vault) => {
      writeFileSync(path.join(vault, plain), "# 普通正文\n");
      writeFileSync(path.join(vault, math), samples);
    }),
  );
  const pages: Page[] = [];
  const records: { host: string; first: FirstMath }[] = [];
  let listening = false;
  async function first(page: Page, host: string) {
    const pane = page.getByTestId("markdown-editor");
    await expect(pane.locator(".math-inline .katex").first()).toBeVisible({ timeout: 30_000 });
    await expect(pane.locator(".math-display .katex").first()).toBeVisible();
    const seen = await page.evaluate(() => (window as ProbeWindow).huhuFirstMath);
    expect(seen?.inline).toMatch(/katex_main/i);
    expect(seen?.block).toMatch(/katex_main/i);
    expect(await appliedMath(page)).toEqual({ found: true, unreadable: 0 });
    records.push({ host, first: seen! });
  }
  try {
    await engineReady(desktop.page);
    const listener = await startLocalHost(desktop.page);
    listening = true;
    const access = await createWebAccess(desktop.page, listener, "公式样式独立验收");
    const direct = (file: string) => {
      const link = new URL(access.link);
      link.pathname = "/notes/" + encodeURIComponent(file);
      return link.href;
    };
    const web = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    pages.push(web);
    await web.addInitScript(observeMath);
    await web.goto(direct(plain));
    await desktop.page.setViewportSize({ width: 1440, height: 900 });
    await desktop.page.evaluate(observeMath);
    await desktop.page.getByTestId("rail-module-notes").click();
    await treeItem(desktop.page, plain).click();
    for (const [host, page] of [
      ["desktop", desktop.page],
      ["web", web],
    ] as const) {
      const editor = page.getByTestId("markdown-editor").locator('.ProseMirror[contenteditable="true"]');
      await expect(editor).toContainText("普通正文", { timeout: 40_000 });
      expect(await appliedMath(page)).toEqual({ found: false, unreadable: 0 });
      await editor.click();
      await page.keyboard.press("ControlOrMeta+End");
      const text = host + "立即编辑";
      await page.keyboard.insertText(text);
      await expect(editor).toContainText(text);
      await expect.poll(() => readFileSync(path.join(desktop.vault, plain), "utf8")).toContain(text);
      await treeItem(page, math).click();
      await first(page, host + "-first-use");
      await treeItem(page, plain).click();
      await expect(editor).toContainText(text);
      await treeItem(page, math).click();
      await expect(page.getByTestId("markdown-editor").locator(".math-inline .katex").first()).toBeVisible();
    }
    const fresh = await browser.newPage();
    pages.push(fresh);
    await fresh.addInitScript(observeMath);
    await fresh.goto(direct(math));
    await first(fresh, "web-fresh-direct-math");
  } finally {
    try {
      await info.attach("a14-first-math-style.json", {
        body: JSON.stringify(records),
        contentType: "application/json",
      });
    } finally {
      try {
        for (const page of pages) await page.close();
      } finally {
        try {
          if (listening) await stopLocalHost(desktop.page);
        } finally {
          await desktop.close();
        }
      }
    }
  }
});

test("A14 三个构建投影将数学样式静态绑定至实际公式入口而非普通编辑代码", async () => {
  const info = test.info();
  const artifact = process.env["HUHU_U0_DESKTOP_APP"];
  test.skip(!artifact, "需要同一产品构建后的三个 bundle 投影");
  type Graph = Record<string, { modules: string[]; imports: string[]; dynamicImports: string[]; assets: string[] }>;
  for (const [host, dir, graphPath] of [
    ["desktop", path.join(artifact!, "out/renderer"), path.join(artifact!, "out/renderer-graph/renderer-graph.json")],
    [
      "dual-web",
      path.resolve(artifact!, "../web/dist"),
      path.join(artifact!, "out/renderer-graph/renderer-graph.json"),
    ],
    [
      "standalone-web",
      path.resolve(artifact!, "../web/out/standalone"),
      path.resolve(artifact!, "../web/out/renderer-graph/renderer-graph.json"),
    ],
  ] as const) {
    const { graph } = JSON.parse(readFileSync(graphPath, "utf8")) as { graph: Graph };
    const { files } = JSON.parse(readFileSync(path.join(dir, "renderer-assets.json"), "utf8")) as {
      files: Record<string, { required: boolean; size: number }>;
    };
    const mathStyles = Object.keys(files).filter((f) => {
      if (!f.endsWith(".css")) return false;
      let match = false;
      postcss.parse(readFileSync(path.join(dir, f), "utf8")).walkRules((rule) => {
        if (
          rule.selectors.includes(".katex") &&
          rule.nodes.some(
            (n) => n.type === "decl" && /^(font|font-family)$/.test(n.prop) && /katex_main/i.test(n.value),
          )
        )
          match = true;
      });
      return match;
    });
    expect(mathStyles, host).toHaveLength(1);
    const css = mathStyles[0]!;
    expect(files[css]?.required).toBe(false);
    const owner = (module: string) => {
      const entries = Object.entries(graph).filter(([, c]) => c.modules.includes(module));
      expect(entries, module).toHaveLength(1);
      return entries[0]![0];
    };
    const closure = (start: string) => {
      const set = new Set<string>();
      const visit = (name: string) => {
        if (set.has(name)) return;
        set.add(name);
        for (const child of [...(graph[name]?.imports ?? []), ...(graph[name]?.assets ?? [])]) visit(child);
      };
      visit(start);
      return set;
    };
    const renderer = owner("packages/editor/src/math/katex-renderer.mjs");
    expect(closure(renderer).has(css)).toBe(true);
    for (const file of [
      "packages/workbench-app/src/workbench.tsx",
      "plugins/notes/src/ui/documents/NoteEditorSurface.tsx",
    ])
      expect(closure(owner(file)).has(css), host + " " + file).toBe(false);
    for (const file of ["components/Math.tsx", "extensions/MathInlineView.tsx"]) {
      const site = owner("packages/editor/src/vendor/open-knowledge/app/src/editor/" + file);
      const deferred = [...closure(site)].flatMap((name) => graph[name]?.dynamicImports ?? []);
      expect(
        deferred.some((candidate) => closure(candidate).has(renderer)),
        host + ":" + file,
      ).toBe(true);
    }
    await info.attach("math-owner-" + host, {
      body: JSON.stringify({ css, bytes: files[css]!.size, renderer }),
      contentType: "application/json",
    });
  }
});
