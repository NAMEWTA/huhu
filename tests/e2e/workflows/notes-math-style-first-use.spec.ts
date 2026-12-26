import { expect, test, type Page } from "@playwright/test";
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import path from "node:path";
import postcss from "postcss";
import { openOwnedApp, withPluginChoices } from "../helpers/launch.js";
import { createWebAccess, startLocalHost, stopLocalHost } from "../helpers/public-workbench.js";
import { treeItem } from "../helpers/tree.js";
import { engineReady } from "../knowledge/session-slow-bridge.js";

const plain = "普通可编辑文档.md";
const math = "实际行内和块公式.md";
const samples = `# 两种公式\n\n行内 $x+1$ 和块：\n\n$$\ny=x+2\n$$\n\n文字 <Callout type="warning" title="行内属性见证" /> 继续。\n`;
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
  const desktop = await openOwnedApp(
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
    // The real inline text and block LaTeX CodeMirror controls are first-use evidence;
    // an expanded trigger, status or an editor loading placeholder is not a property panel.
    await pane.locator(".math-inline-trigger").first().click();
    const panel = page.locator("[data-prop-panel]:visible");
    const formula = panel.locator("input#prop-formula");
    await expect(formula).toHaveValue("x+1");
    await expect(formula).toBeFocused();
    await formula.press("Escape");
    await expect(panel).toHaveCount(0);
    const block = pane.locator('[data-jsx-component][data-component-name="DollarMath"]').first();
    await block.hover();
    await block.locator("[data-jsx-gear]").click();
    const language = panel.locator('[data-prop-language="latex"] .cm-content[contenteditable=true]');
    await expect(language).toBeVisible();
    await expect(language).toHaveText("y=x+2");
    await expect(language).toBeFocused();
    await language.press("Escape");
    await expect(panel).toHaveCount(0);
    // A registered inline JSX node is the third owner, distinct from block JSX and inline math.
    const inlineWidget = pane.locator("[data-jsx-inline-widget]").filter({ hasText: "行内属性见证" });
    await expect(inlineWidget).toHaveCount(1);
    await inlineWidget.click();
    const titleField = panel.locator("input#prop-title");
    await expect(titleField).toHaveValue("行内属性见证");
    await titleField.click();
    await expect(titleField).toBeFocused();
    await titleField.press("Escape");
    await expect(panel).toHaveCount(0);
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

test("A14 真 Web 属性模块阻塞时不打断正文；取消后迟到模块不抢焦点，重开才显示可编辑首字段", async ({
  browser,
}, info) => {
  const artifact = process.env["HUHU_U0_DESKTOP_APP"];
  test.skip(!artifact, "需要同一已构建产品的双宿主与独立 Web 导入图");
  test.setTimeout(150_000);
  const panelModule = "packages/editor/src/vendor/open-knowledge/app/src/editor/components/PropPanel.tsx";
  const targets = new Map<string, Set<string>>();
  for (const [webDir, graphFile] of [
    [path.resolve(artifact!, "../web/dist"), path.join(artifact!, "out/renderer-graph/renderer-graph.json")],
    [
      path.resolve(artifact!, "../web/out/standalone"),
      path.resolve(artifact!, "../web/out/renderer-graph/renderer-graph.json"),
    ],
  ]) {
    const { graph } = JSON.parse(readFileSync(graphFile!, "utf8")) as { graph: Record<string, { modules: string[] }> };
    const owners = Object.keys(graph).filter((f) => graph[f]!.modules.includes(panelModule));
    expect(owners, "original property module has one emitted owner").toHaveLength(1);
    const file = owners[0]!;
    expect(file).toMatch(/^assets\/[\w.-]+\.m?js$/u);
    const digests = targets.get(file) ?? new Set<string>();
    digests.add(
      createHash("sha256")
        .update(readFileSync(path.join(webDir!, file)))
        .digest("hex"),
    );
    targets.set(file, digests);
  }
  const desktop = await openOwnedApp(
    {},
    withPluginChoices({ notes: true }, (vault) => {
      writeFileSync(path.join(vault, math), samples);
    }),
  );
  const fresh = await browser.newPage();
  let listening = false,
    intent = false,
    intercepted = 0,
    delivered = 0;
  const early: string[] = [],
    matches: { sha256: string; raw: number; gzip9: number }[] = [],
    errors: string[] = [];
  let release!: () => void;
  const wait = new Promise<void>((done) => {
    release = done;
  });
  try {
    await engineReady(desktop.page);
    const listener = await startLocalHost(desktop.page);
    listening = true;
    const access = await createWebAccess(desktop.page, listener, "属性面板首次真实加载验收");
    const link = new URL(access.link);
    link.pathname = "/notes/" + encodeURIComponent(math);
    await fresh.route("**/*", async (route) => {
      const req = route.request();
      const url = new URL(req.url());
      const name = url.pathname.replace(/^\/+/, "");
      const accepted = targets.get(name);
      if (url.origin !== link.origin || !accepted) return route.continue();
      if (!intent) {
        early.push(name);
        return route.continue();
      }
      intercepted++;
      await wait;
      try {
        const response = await route.fetch();
        const bytes = await response.body();
        const digest = createHash("sha256").update(bytes).digest("hex");
        if (!response.ok() || !accepted.has(digest)) {
          errors.push("wrong-projection-or-response");
          return route.abort();
        }
        matches.push({ sha256: digest, raw: bytes.byteLength, gzip9: gzipSync(bytes, { level: 9 }).byteLength });
        await route.fulfill({ response, body: bytes });
        delivered++;
      } catch {
        errors.push("asset-transfer");
        await route.abort().catch(() => {});
      }
    });
    await fresh.goto(link.href);
    const editor = fresh.getByTestId("markdown-editor");
    const rich = editor.locator(".ProseMirror[contenteditable=true]").first();
    await expect(rich.locator(".math-inline .katex").first()).toBeVisible({ timeout: 30_000 });
    expect(early).toEqual([]);
    const trigger = rich.locator(".math-inline-trigger").first();
    const panel = fresh.locator("[data-prop-panel]:visible");
    intent = true;
    await trigger.click();
    await expect.poll(() => intercepted).toBe(1);
    await expect(panel).toHaveCount(0);
    await fresh.keyboard.press("Escape");
    await rich.locator("h1").first().click();
    await fresh.keyboard.press("End");
    await fresh.keyboard.insertText("属性取消后可编辑");
    await expect(rich).toContainText("属性取消后可编辑");
    release();
    await expect.poll(() => delivered).toBe(1);
    await expect(panel).toHaveCount(0);
    await expect(rich).toBeFocused();
    await trigger.click();
    const field = panel.locator("input#prop-formula");
    await expect(field).toHaveValue("x+1");
    await expect(field).toBeFocused();
    await field.fill("x+3");
    await field.press("Enter");
    await expect(panel).toHaveCount(0);
    await expect(rich.locator('.math-inline-trigger[data-formula="x+3"]')).toBeVisible();
    expect({ early, errors, intercepted, delivered, verified: matches.length }).toEqual({
      early: [],
      errors: [],
      intercepted: 1,
      delivered: 1,
      verified: 1,
    });
  } finally {
    release();
    try {
      await info.attach("a14-real-property-panel-transfer.json", {
        body: JSON.stringify({
          early,
          errors,
          intercepted,
          delivered,
          verifiedOwnerBodies: matches,
          scope: "Captured property entry bodies, not the complete post-activation graph",
        }),
        contentType: "application/json",
      });
    } finally {
      try {
        await fresh.close();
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
