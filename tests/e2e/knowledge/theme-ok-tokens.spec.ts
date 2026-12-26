import { expect, test, type Page } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { openApp } from "../helpers/launch.js";
import { openNoteProperties, treeItem, treeSettled } from "../helpers/tree.js";

async function auditColors(page: Page) {
  return page.evaluate(async () => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    const context = canvas.getContext("2d", { willReadFrequently: true })!;
    const cache = new Map<string, string>();
    const normalize = (value: string) => {
      if (!CSS.supports("color", value)) return "";
      let result = cache.get(value);
      if (result === undefined) {
        context.clearRect(0, 0, 1, 1);
        context.fillStyle = value;
        context.fillRect(0, 0, 1, 1);
        const rgba = context.getImageData(0, 0, 1, 1).data;
        result = rgba[3] === 0 ? "transparent" : rgba.join(",");
        cache.set(value, result);
      }
      return result;
    };
    const appTheme = getComputedStyle(document.documentElement);
    const palette = new Set(
      [...appTheme]
        .filter((name) => name.startsWith("--"))
        .map((name) => normalize(appTheme.getPropertyValue(name).trim())),
    );
    palette.add("transparent");
    const properties = [
      "color",
      "background-color",
      "border-top-color",
      "border-right-color",
      "border-bottom-color",
      "border-left-color",
      "outline-color",
      "text-decoration-color",
      "fill",
      "stroke",
      "caret-color",
    ];
    // Tailwind opacity utilities intentionally mix a single semantic token with transparency.
    const derived = new Map([
      [normalize(`color-mix(in oklab, ${appTheme.getPropertyValue("--muted")} 5%, transparent)`), "--muted / 5%"],
      [normalize(`color-mix(in oklab, ${appTheme.getPropertyValue("--muted")} 60%, transparent)`), "--muted / 60%"],
      [normalize(`color-mix(in oklab, ${appTheme.getPropertyValue("--focus")} 50%, transparent)`), "--focus / 50%"],
    ]);
    const tree = { folders: 0, plainMarkers: 0, selectedMarkers: 0 };
    const token = (name: string) => appTheme.getPropertyValue(name).trim();
    const folderTint = normalize(`color-mix(in srgb, ${token("--info")} 12%, transparent)`);
    const plainMarker = normalize(`color-mix(in srgb, ${token("--text")} 80%, transparent)`);
    function treeColor(node: Element) {
      const root = node.getRootNode();
      if (!(root instanceof ShadowRoot) || !root.host.matches("file-tree-container")) return;
      const row = node.closest('button[data-type="item"]');
      if (!row) return;
      const style = getComputedStyle(row);
      const local = (name: string) => normalize(style.getPropertyValue(name).trim());
      if (
        row === node &&
        row.matches(
          '[data-item-type="folder"]:not([data-item-selected="true"], [data-item-context-hover="true"], [data-item-drag-over="true"], [data-item-focused="true"], :hover)',
        )
      ) {
        const info = normalize(token("--info"));
        tree.folders++;
        return {
          source: "folder --info / 12%",
          expected: local("--info") === info && local("--row-tint") === info ? folderTint : "",
          background: true,
        };
      }
      if (!node.matches('[data-item-section="content"] [data-truncate-marker-cell] > [data-truncate-marker]')) return;
      const selected = row.matches('[data-item-selected="true"]');
      if (!selected && !node.closest('[data-truncate-group-container="middle"]')) return;
      const foreground = normalize(token(selected ? "--accent-text" : "--text"));
      const inherited = normalize(getComputedStyle(node.parentElement!).color);
      if (selected) tree.selectedMarkers++;
      else tree.plainMarkers++;
      return {
        source: selected ? "selected marker --accent-text" : "middle marker --text / 80%",
        expected: inherited === foreground ? (selected ? foreground : plainMarker) : "",
        background: false,
      };
    }
    const explained = new Set<string>();
    const residual = new Map<string, { count: number; examples: string[] }>();
    let elements = 0;
    const descendants = new Set<Element>();
    function collect(node: Element) {
      descendants.add(node);
      for (const child of node.children) collect(child);
      for (const child of node.shadowRoot?.children ?? []) collect(child);
    }
    for (const root of document.querySelectorAll(".ok-root, .notes-inspector")) collect(root);

    // The file tree's shadow stylesheet has a short color transition for Options.
    // Wait for the stable color before comparing it with the palette.
    const transitions = [...descendants].flatMap((node) =>
      node.getAnimations().filter((animation) => animation instanceof CSSTransition),
    );
    await Promise.allSettled(transitions.map((animation) => animation.finished));

    for (const node of descendants) {
      if (!node.getClientRects().length) continue;
      elements++;
      const rule = treeColor(node);
      const pseudos = ["", "::before", "::after"];
      if (node.matches("input[placeholder], textarea[placeholder]")) pseudos.push("::placeholder");
      for (const pseudo of pseudos) {
        const computed = getComputedStyle(node, pseudo || null);
        if ((pseudo === "::before" || pseudo === "::after") && ["none", "normal"].includes(computed.content)) continue;
        for (const property of properties) {
          if ((property === "fill" || property === "stroke") && !(node instanceof SVGElement)) continue;
          if (
            property.startsWith("border-") &&
            pseudo !== "::placeholder" &&
            computed.getPropertyValue(property.replace("-color", "-style")) === "none"
          )
            continue;
          if (property === "outline-color" && computed.outlineStyle === "none") continue;
          const value = computed.getPropertyValue(property);
          const color = normalize(value);
          const key = `${property} ${value}`;
          const treeProperty =
            rule &&
            (rule.background
              ? !pseudo && property === "background-color"
              : ["color", "caret-color", "text-decoration-color"].includes(property));
          if (rule && treeProperty) {
            if (color && color === rule.expected) {
              explained.add(`${key} ← ${rule.source}`);
              continue;
            }
          } else {
            if (!color || palette.has(color)) continue;
            const source = derived.get(color);
            if (source) {
              explained.add(`${key} ← ${source}`);
              continue;
            }
          }
          const record = residual.get(key) ?? { count: 0, examples: [] };
          const example =
            `${node.tagName.toLowerCase()}${node.id ? "#" + node.id : ""} ${node.getAttribute("class") || node.getAttribute("aria-label") || ""}${pseudo}`.trim();
          record.count++;
          if (!record.examples.includes(example) && record.examples.length < 4) record.examples.push(example);
          residual.set(key, record);
        }
      }
    }
    return {
      elements,
      tree,
      explained: [...explained].sort(),
      colors: [...residual].sort(([a], [b]) => a.localeCompare(b)),
    };
  });
}

test("F08：四主题的明暗色、紧凑与减少动效", async () => {
  const testInfo = test.info();
  test.setTimeout(120_000);
  const { app, page, vault, close } = await openApp();
  const result: Record<string, Record<string, Awaited<ReturnType<typeof auditColors>>>> = {};
  try {
    writeFileSync(
      path.join(vault, "主题样本.md"),
      "---\nstatus: 配色样本\n---\n\n# 主题样本\n\n这是一段**文字**，带有 `代码` 和 [链接](https://example.com)。\n\n> 引用\n\n- [ ] 待办\n",
    );
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.setSize(1520, 900));
    const versions = await app.evaluate(() => ({
      electron: process.versions.electron,
      chromium: process.versions.chrome,
    }));
    console.log(JSON.stringify(versions));
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    const settings = page.getByRole("button", { name: "设置", exact: true }).first();
    const notes = page.getByRole("button", { name: "知识库", exact: true }).first();
    const root = page.locator("html");
    for (const theme of ["claude", "apple", "notion", "vercel"]) {
      for (const mode of ["浅色", "深色"]) {
        const id = `${theme}-${mode === "浅色" ? "light" : "dark"}`;
        await settings.click();
        await page.getByTestId("settings-nav-appearance").click();
        await page.getByTestId(`theme-${theme}`).click();
        await page.getByRole("tab", { name: mode }).click();
        const compact = page.getByRole("tab", { name: "紧凑", exact: true });
        if ((await compact.getAttribute("aria-selected")) !== "true") await compact.click();
        await page.getByRole("tab", { name: "减少" }).click();
        await expect(root).toHaveAttribute("data-theme", theme);
        await expect(root).toHaveAttribute("data-mode", id.split("-")[1]!);
        await expect(root).toHaveAttribute("data-density", "compact");
        await expect(root).toHaveAttribute("data-motion", "reduced");
        await notes.click();
        await treeSettled(page);
        const file = treeItem(page, "主题样本");
        await file.click();
        const markdown = page.getByTestId("markdown-editor").locator(".ProseMirror");
        await expect(markdown).toContainText("主题样本");
        if (theme === "vercel") {
          const tokenMap = await markdown.evaluate((editor) => {
            const root = getComputedStyle(document.documentElement);
            const host = getComputedStyle(editor.closest(".ok-root")!);
            return {
              primary: host.getPropertyValue("--primary").trim(),
              primaryForeground: host.getPropertyValue("--primary-foreground").trim(),
              link: host.getPropertyValue("--link-color").trim(),
              expectedPrimary: root.getPropertyValue("--accent-strong").trim(),
              expectedForeground: root.getPropertyValue("--accent-fg").trim(),
              expectedLink: root.getPropertyValue("--link").trim(),
            };
          });
          expect(tokenMap.primary).toBe(tokenMap.expectedPrimary);
          expect(tokenMap.primaryForeground).toBe(tokenMap.expectedForeground);
          expect(tokenMap.link).toBe(tokenMap.expectedLink);
          expect(tokenMap.primary).not.toBe(tokenMap.link);
          const link = markdown.locator("a, [data-link]").filter({ hasText: "链接" }).first();
          await expect(link).toHaveCSS("color", mode === "浅色" ? "rgb(0, 85, 204)" : "rgb(104, 181, 255)");
        }
        const detail = page.getByTestId("note-inspector");
        if (await detail.isVisible()) await detail.getByTestId("note-inspector-close").click();
        const panel = await openNoteProperties(page);
        await expect(panel.locator('textarea[data-key="status"]')).toHaveValue("配色样本");
        await page.screenshot({ path: testInfo.outputPath(`${id}.png`), animations: "disabled" });
        const properties = await auditColors(page);
        await page.getByTestId("note-toolbar").getByRole("button", { name: "文档详情" }).click();
        await detail.getByRole("tab", { name: "批注" }).click();
        await expect(page.getByTestId("comments-panel")).toBeVisible();
        await expect(detail).toHaveCSS("animation-name", "hu-motion-fade-in");
        await expect(detail).toHaveCSS("animation-duration", "0.08s");
        await expect(detail).toHaveCSS("transform", "none");
        await expect(detail).toHaveCSS("opacity", "1");
        const comments = await auditColors(page);
        await file.click({ button: "right" });
        await expect(page.getByRole("menu").last()).toBeVisible();
        const treeMenu = await auditColors(page);
        await page.keyboard.press("Escape");
        result[id] = { properties, comments, treeMenu };
      }
    }
    // Negative controls in the same real shadow tree, after all screenshots and samples.
    const probe = await treeItem(page, "主题样本").evaluateHandle((row) => {
      const style = document.createElement("style");
      style.textContent = `
        button[data-type="item"][data-item-type="folder"] {
          transition: none;
          background-color: color-mix(in srgb, var(--info) 24%, transparent);
        }
        button[data-type="item"][data-item-type="file"][data-item-selected="true"] {
          transition: none;
          background-color: color-mix(in srgb, var(--info) 12%, transparent);
        }
      `;
      (row.getRootNode() as ShadowRoot).append(style);
      return style;
    });
    try {
      const rejected = await auditColors(page);
      const keys = rejected.colors.map(([key]) => key);
      expect(keys).toContainEqual(expect.stringMatching(/^background-color .* \/ 0\.24\)$/));
      expect(keys).toContainEqual(expect.stringMatching(/^background-color .* \/ 0\.12\)$/));
    } finally {
      await probe.evaluate((style) => style.remove());
    }
  } finally {
    await testInfo.attach("computed-colors", {
      body: JSON.stringify(result, null, 2),
      contentType: "application/json",
    });
    await close();
  }
  expect(Object.keys(result)).toHaveLength(8);
  for (const screens of Object.values(result)) {
    for (const { tree } of Object.values(screens)) {
      expect(tree.folders).toBeGreaterThan(0);
      expect(tree.selectedMarkers).toBeGreaterThan(0);
      expect(tree.plainMarkers).toBeGreaterThan(0);
    }
  }
  expect(
    Object.values(result).flatMap((screens) =>
      Object.values(screens).flatMap(({ colors }) => colors.map(([key]) => key)),
    ),
  ).toEqual([]);
});

test("OP-D05：加载 OK 样式保持根变量，并在编辑器和浮层隔离控件重置", async () => {
  const { page, close } = await openApp({}, (vault) => {
    mkdirSync(path.join(vault, ".huhu"));
    writeFileSync(
      path.join(vault, ".huhu", "settings.json"),
      JSON.stringify({ appearance: { theme: "notion", mode: "dark" } }),
    );
    writeFileSync(path.join(vault, "样式隔离.md"), "# 样式隔离\n\n编辑器主题对照\n");
  });
  try {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 30_000 });
    // Engine readiness can precede applying this Vault's appearance over the startup cache.
    const root = page.locator("html");
    await expect(root).toHaveAttribute("data-theme", "notion");
    await expect(root).toHaveAttribute("data-mode", "dark");
    const rootTokens = () =>
      root.evaluate((element) => {
        const style = getComputedStyle(element);
        const tokens = [
          "--bg",
          "--text",
          "--muted",
          "--accent",
          "--font-ui",
          "--terminal-font",
          "--font-mono",
          "--radius-lg",
          "--shadow-sm",
          "--background",
          "--color-primary",
        ];
        return Object.fromEntries(tokens.map((name) => [name, style.getPropertyValue(name).trim()]));
      });
    const before = await rootTokens();
    expect(before["--bg"]).toBeTruthy();
    expect(before["--muted"]).toBeTruthy();
    await page.getByRole("button", { name: "知识库", exact: true }).first().click();
    await treeSettled(page);
    await treeItem(page, "样式隔离").click();
    await expect(page.locator(".ok-root .ProseMirror")).toContainText("编辑器主题对照");
    expect(await rootTokens()).toEqual(before);

    const editor = page
      .locator(".ok-root")
      .filter({ has: page.locator(".ProseMirror") })
      .last();
    await page.locator(".ok-root .ProseMirror p").first().click();
    await page.keyboard.press("End");
    await page.keyboard.press("Enter");
    await page.keyboard.type("/h2");
    const portal = page
      .locator(".ok-root.editor-ok-portal")
      .filter({ has: page.getByRole("listbox", { name: /斜杠命令|Slash commands/ }) });
    await expect(portal).toBeVisible();
    expect(await rootTokens()).toEqual(before);
    for (const scope of [editor, portal, page.locator("body")]) {
      const styles = await scope.evaluate((scope) => {
        const probe = document.createElement("div");
        probe.style.cssText = "font: 17px monospace; letter-spacing: 2px";
        for (const tag of ["button", "input", "select", "h1"]) probe.append(document.createElement(tag));
        scope.append(probe);
        try {
          return Array.from(probe.children, (element) => {
            const style = getComputedStyle(element);
            return { box: style.boxSizing, size: style.fontSize, tracking: style.letterSpacing };
          });
        } finally {
          probe.remove();
        }
      });
      expect(styles.map(({ box }) => box)).toEqual(["border-box", "border-box", "border-box", "border-box"]);
      if (scope === editor || scope === portal) {
        expect(styles.map(({ size }) => size)).toEqual(["17px", "17px", "17px", "17px"]);
        expect(styles[3]?.tracking).toBe("2px");
      } else {
        expect(styles.slice(1).map(({ size }) => size)).not.toContain("17px");
        expect(styles[3]?.tracking).not.toBe("2px");
      }
    }
  } finally {
    await close();
  }
});
