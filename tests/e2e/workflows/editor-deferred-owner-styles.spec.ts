import { expect, test, type Page } from "@playwright/test";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { openOwnedApp, withPluginChoices } from "../helpers/launch.js";
import { createWebAccess, startLocalHost, stopLocalHost } from "../helpers/public-workbench.js";
import { treeItem } from "../helpers/tree.js";
import { engineReady } from "../knowledge/session-slow-bridge.js";

const plain = "A14-普通正文.md";
const feature = "A14-公式与预览.md";
const fence = String.fromCharCode(96).repeat(3);
const original =
  "# 实际首次属性与预览\n\n$$\ny=x+2\n$$\n\n" +
  fence +
  'html preview\n<p id="deferred-css-preview">原始可用预览</p>\n' +
  fence +
  "\n";
type Owner = "property" | "modal";
type SheetWitness = { code: number; mascot: number; property: number; modal: number; unreadable: number };
type FirstWitness = { sheets: SheetWitness; font: string; borderStyle: string; editorDisplay: string };
type ProbeWindow = Window & { huhuDeferredOwnerFirst?: FirstWitness };

function observeOwner({ owner, arm }: { owner: Owner; arm: boolean }): SheetWitness {
  function read(): SheetWitness {
    const result = { code: 0, mascot: 0, property: 0, modal: 0, unreadable: 0 };
    function visit(rules: CSSRuleList) {
      for (const rule of rules) {
        if (rule instanceof CSSStyleRule) {
          if (rule.selectorText.includes(".cm-ySelectionCaret") && rule.selectorText.includes(".ok-root"))
            result.code++;
          if (rule.selectorText.includes(".ok-blob-z") && rule.style.fontFamily.trim() === "var(--font-ui)")
            result.mascot++;
          if (rule.selectorText.includes(".ok-prop-codemirror") && rule.style.minHeight === "4rem") result.property++;
          if (rule.selectorText.includes(".ok-codepreview-cm") && rule.style.fontFamily.trim() === "var(--font-code)")
            result.modal++;
        }
        if (rule instanceof CSSGroupingRule) visit(rule.cssRules);
        else if (rule instanceof CSSImportRule && rule.styleSheet) {
          try {
            visit(rule.styleSheet.cssRules);
          } catch {
            result.unreadable++;
          }
        }
      }
    }
    for (const sheet of [...document.styleSheets, ...document.adoptedStyleSheets]) {
      try {
        visit(sheet.cssRules);
      } catch {
        result.unreadable++;
      }
    }
    return result;
  }
  if (arm) {
    delete (window as ProbeWindow).huhuDeferredOwnerFirst;
    const base = owner === "property" ? ".ok-prop-codemirror" : ".ok-codepreview-cm";
    const inspect = () => {
      if ((window as ProbeWindow).huhuDeferredOwnerFirst) return;
      const root = [...document.querySelectorAll<HTMLElement>(base)].find((node) => {
        const editor = node.querySelector(".cm-content[contenteditable=true]");
        return Boolean(editor?.getClientRects().length && node.getClientRects().length);
      });
      if (!root) return;
      const editor = root.querySelector(".cm-editor");
      if (!editor) return;
      const style = getComputedStyle(root);
      (window as ProbeWindow).huhuDeferredOwnerFirst = {
        sheets: read(),
        font: style.fontFamily,
        borderStyle: style.borderStyle,
        editorDisplay: getComputedStyle(editor).display,
      };
      observer.disconnect();
    };
    const observer = new MutationObserver(inspect);
    observer.observe(document, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["class", "data-state", "contenteditable", "hidden"],
    });
    inspect();
  }
  return read();
}

async function cold(page: Page, owner: Owner, host: string, vault: string) {
  const editor = page.getByTestId("markdown-editor").locator('.ProseMirror[contenteditable="true"]');
  await expect(editor).toContainText("普通可直接编辑", { timeout: 40_000 });
  expect(await page.evaluate(observeOwner, { owner, arm: false })).toEqual({
    code: 0,
    mascot: 0,
    property: 0,
    modal: 0,
    unreadable: 0,
  });
  await editor.click();
  await page.keyboard.press("End");
  const marker = host + "实际立即编辑";
  await page.keyboard.insertText(marker);
  await expect(editor).toContainText(marker);
  await expect.poll(() => readFileSync(path.join(vault, plain), "utf8")).toContain(marker);
}

async function first(page: Page, owner: Owner, vault: string) {
  const pane = page.getByTestId("markdown-editor");
  await expect(pane.locator(".math-display .katex").first()).toBeVisible({ timeout: 30_000 });
  const block = pane.locator(".ok-codeblock");
  await expect(block.locator("iframe").contentFrame().locator("#deferred-css-preview")).toHaveText("原始可用预览");
  const featurePath = path.join(vault, feature);
  // Snapshot the actual opened document after any existing normalization,
  // not an inferred untouched initial fixture encoding.
  const before = readFileSync(featurePath, "utf8");
  // Real configured math and HTML preview are already readably visible. The
  // private property/modal CSS must still be absent until its actual control.
  expect(await page.evaluate(observeOwner, { owner, arm: true })).toEqual({
    code: 0,
    mascot: 0,
    property: 0,
    modal: 0,
    unreadable: 0,
  });
  if (owner === "property") {
    const math = pane.locator('[data-jsx-component][data-component-name="DollarMath"]').first();
    await math.hover();
    await math.locator("[data-jsx-gear]").click();
    const panel = page.locator("[data-prop-panel]:visible");
    const source = panel.locator('[data-prop-language="latex"] .cm-content[contenteditable=true]');
    await expect(source).toHaveText("y=x+2");
    await expect(source).toBeFocused();
    await source.press("Escape");
    await expect(panel).toHaveCount(0);
  } else {
    const edit = block.getByTestId("ok-codeblock-edit-btn");
    await block.hover();
    await edit.hover();
    await edit.focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog");
    const source = dialog.getByTestId("ok-code-preview-edit-modal-source").locator(".cm-content");
    await expect(source).toBeFocused();
    await expect(source).toContainText("deferred-css-preview");
    await source.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(edit).toBeFocused();
  }
  const seen = await page.evaluate(() => (window as ProbeWindow).huhuDeferredOwnerFirst);
  expect(seen?.sheets).toEqual({ code: 1, mascot: 0, property: 1, modal: 1, unreadable: 0 });
  expect(seen?.font).toMatch(/JetBrains Mono/i);
  expect(seen?.borderStyle).toContain("solid");
  if (owner === "modal") expect(seen?.editorDisplay).toBe("flex");
  await expect(block.locator("iframe").contentFrame().locator("#deferred-css-preview")).toHaveText("原始可用预览");
  await expect.poll(() => readFileSync(featurePath, "utf8")).toBe(before);
  return seen!;
}

// Two separate owned vault/apps and fresh Web contexts; neither owner can
// warm the other's shared sheet before its own actual first-use witness.
for (const owner of ["property", "modal"] as const) {
  test(
    "A14 actual first owner stylesheet before visible CodeMirror " + owner + " in both hosts",
    async ({ browser }, info) => {
      test.setTimeout(150_000);
      const desktop = await openOwnedApp(
        {},
        withPluginChoices({ notes: true }, (vault) => {
          writeFileSync(path.join(vault, plain), "# 普通可直接编辑\n");
          writeFileSync(path.join(vault, feature), original);
        }),
      );
      let web: Page | undefined;
      let listening = false;
      const records: { host: string; first: FirstWitness }[] = [];
      try {
        await engineReady(desktop.page);
        const listener = await startLocalHost(desktop.page);
        listening = true;
        const access = await createWebAccess(desktop.page, listener, "实际首次编辑器样式");
        const direct = new URL(access.link);
        direct.pathname = "/notes/" + encodeURIComponent(plain);
        web = await browser.newPage({ viewport: { width: 1440, height: 900 } });
        await web.goto(direct.href);
        await desktop.page.setViewportSize({ width: 1440, height: 900 });
        await desktop.page.getByTestId("rail-module-notes").click();
        await treeItem(desktop.page, plain).click();
        // Run independent user actions serially; both start on cold documents.
        for (const [host, page] of [
          ["desktop", desktop.page],
          ["web", web],
        ] as const) {
          await cold(page, owner, host, desktop.vault);
          await treeItem(page, feature).click();
          records.push({ host, first: await first(page, owner, desktop.vault) });
        }
      } finally {
        try {
          await info.attach("a14-r29-first-owner-css.json", {
            body: JSON.stringify(records),
            contentType: "application/json",
          });
        } finally {
          try {
            await web?.close();
          } finally {
            try {
              if (listening) await stopLocalHost(desktop.page);
            } finally {
              await desktop.close();
            }
          }
        }
      }
    },
  );
}
