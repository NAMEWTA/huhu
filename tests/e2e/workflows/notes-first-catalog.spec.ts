import { expect, test } from "@playwright/test";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { loadRendererManifest, rendererAssetFile } from "../../../packages/contracts/src/renderer-assets.js";
import { openOwnedApp } from "../helpers/launch.js";
import { createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { entryBuildRoot, observeRendererNetwork } from "../helpers/renderer-network-ledger.js";
import { call } from "../knowledge/session-slow-bridge.js";

test.use({ trace: "off", screenshot: "off", video: "off" });
const subjects = ["zh-Hans", "en"] as const;
type Language = (typeof subjects)[number];
function emittedCatalogs() {
  const root = entryBuildRoot("web"),
    manifest = loadRendererManifest(root, "web");
  const graph = JSON.parse(readFileSync("apps/desktop/out/renderer-graph/renderer-graph.json", "utf8")).graph as Record<
    string,
    { modules: string[] }
  >;
  const locate = (locale: Language) => {
    const source = `packages/editor/src/vendor/open-knowledge/app/src/locales/${locale}/messages.po`;
    const files = Object.entries(graph).filter(
      ([file, item]) => Object.hasOwn(manifest.files, file) && /\.m?js$/u.test(file) && item.modules.includes(source),
    );
    if (files.length !== 1) throw Error("Expected exactly one emitted web catalog for " + locale);
    const file = files[0]![0],
      meta = manifest.files[file]!;
    expect(
      createHash("sha256")
        .update(readFileSync(rendererAssetFile(root, file, meta)))
        .digest("hex"),
    ).toBe(meta.sha256);
    return { file, sha256: meta.sha256 };
  };
  const en = locate("en"),
    zh = locate("zh-Hans");
  expect(en.file).not.toBe(zh.file);
  return { manifest, en, "zh-Hans": zh };
}

test("both persisted languages show the first real rich body and file tree in that language, without downloading the other catalog", async ({
  browser,
}) => {
  test.setTimeout(140_000);
  const catalogs = emittedCatalogs(),
    name = "首次词典选择.md",
    content = "语言测试正文";
  const { page: desktop, close } = await openOwnedApp({}, (root) =>
    writeFileSync(path.join(root, name), content + "[^1]\n\n[^1]: 脚注正文。\n"),
  );
  try {
    await expect(desktop.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 30000 });
    const { origin, link } = await createWebAccess(desktop, await startLocalHost(desktop), "首次语言探针");
    for (const selected of subjects) {
      await call(desktop, "settings.update", { patch: { editor: { knowledgeLocale: selected } } });
      expect(
        (await call<{ editor: { knowledgeLocale: Language } }>(desktop, "settings.get", {})).editor.knowledgeLocale,
      ).toBe(selected);
      const ctx = await browser.newContext({ viewport: { width: 1560, height: 960 } });
      try {
        const page = await ctx.newPage();
        const net = observeRendererNetwork(ctx, "web", origin, catalogs.manifest);
        await net.seed(page);
        let earlyTranslationError = false;
        page.on("pageerror", (error) => {
          if (/without setting a locale|Lingui.*locale\b/iu.test(error.message)) earlyTranslationError = true;
        });
        await page.addInitScript(
          ({ marker }) => {
            const w = window as Window & {
              __huhuCatalogFirst?: { rich: string | null; tree: string | null; footnote: string | null };
            };
            const receipt = {
              rich: null as string | null,
              tree: null as string | null,
              footnote: null as string | null,
            };
            w.__huhuCatalogFirst = receipt;
            const options = { subtree: true, childList: true, attributes: true, characterData: true };
            const see = () => {
              const rich = document.querySelector<HTMLElement>(
                '[data-testid="markdown-editor"] .ProseMirror[contenteditable="true"]',
              );
              if (rich?.textContent?.includes(marker)) {
                receipt.rich ??= rich.closest<HTMLElement>(".ok-root[lang]")?.lang ?? null;
                receipt.footnote ??= rich.querySelector(".footnote-backref")?.getAttribute("aria-label") ?? null;
              }
              if (receipt.tree === null) {
                const tree = document.querySelector<HTMLElement>('[data-testid="ok-explorer"][lang]');
                // The Pierre element and its first virtual rows can mount in different commits.
                const rows = tree?.querySelector("file-tree-container")?.shadowRoot;
                if (tree && rows) {
                  observer.observe(rows, options);
                  if (rows.querySelector('[role="treeitem"][data-item-path]')) receipt.tree = tree.lang;
                }
              }
              if (receipt.rich && receipt.tree && receipt.footnote) observer.disconnect();
            };
            const observer = new MutationObserver(see);
            observer.observe(document, options);
          },
          { marker: content },
        );
        const next = new URL(link);
        next.pathname = "/notes/" + encodeURIComponent(name);
        await page.goto(next.href);
        const rich = page.getByTestId("markdown-editor").locator(".ProseMirror[contenteditable=true]").first();
        const tree = page.getByTestId("ok-explorer");
        await expect(rich).toContainText(content, { timeout: 40000 });
        await expect(tree).toBeVisible();
        const label = selected === "en" ? "Back to reference" : "返回脚注引用";
        await expect(rich.locator(".footnote-backref")).toHaveAttribute("aria-label", label);
        await expect
          .poll(() => page.evaluate(() => (window as Window & { __huhuCatalogFirst?: unknown }).__huhuCatalogFirst))
          .toEqual({ rich: selected, tree: selected, footnote: label });
        await rich.getByText(content, { exact: false }).first().click();
        await expect(rich).toBeFocused();
        expect(earlyTranslationError).toBe(false);
        const observed = await net.snapshot();
        const other = selected === "en" ? "zh-Hans" : "en";
        expect(observed.responses.get(catalogs[selected].file)).toBeGreaterThanOrEqual(1);
        expect(observed.responses.has(catalogs[other].file)).toBe(false);
        await test.info().attach("first-catalog-" + selected, {
          contentType: "application/json",
          body: Buffer.from(
            JSON.stringify({
              selected,
              chosenSha: catalogs[selected].sha256,
              otherSha: catalogs[other].sha256,
              pages: observed.observedPages,
              documents: observed.documents,
              selectedResponses: observed.responses.get(catalogs[selected].file),
              otherWasRequested: observed.responses.has(catalogs[other].file),
            }),
          ),
        });
      } finally {
        await ctx.close();
      }
    }
  } finally {
    await close();
  }
});
