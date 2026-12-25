import { _electron as electron, chromium, expect, test, type Page } from "@playwright/test";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { gzipSync } from "node:zlib";
import postcss from "postcss";
import { compileWorkbenchNoto } from "../../../scripts/workbench-noto-fonts.js";
import { canonicalFontRanges, decodeFontRanges } from "../../../packages/ui/src/fonts/unicode-ranges.js";
import { formatWebLocation } from "../../../packages/contracts/src/public-host.js";
import { electronEnvironment, openApp, rmTree, testEnv, withPluginChoices } from "../helpers/launch.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { engineReady } from "../knowledge/session-slow-bridge.js";

const artifact = process.env["HUHU_U0_DESKTOP_APP"];
const workspace = path.resolve(import.meta.dirname, "../../..");
const note = "中文字体.md";
const content = "字体真实字形，扩展汉字 龘";
test.skip(process.platform !== "linux" || !artifact, "需要同一产品提交构建的 Linux Electron 与独立 Web 产物");

test("A14 Noto 图与真实首屏：保留全部 face 字形，不预载，旧 API 走原样式", async ({ browserName }, info) => {
  void browserName;
  test.setTimeout(240_000);
  const { faces } = compileWorkbenchNoto(workspace);
  const expected = faces.map(({ packed }) => decodeFontRanges(packed));
  const expectedAssets = new Map(
    faces.map(({ file }) => [
      path.basename(file, ".woff2"),
      createHash("sha256").update(readFileSync(file)).digest("hex"),
    ]),
  );
  // The dual host and independent Web projection must both know every external
  // binary. A graph-required reference is not itself a browser network preload.
  const fallbackPaths = new Set<string>();
  for (const root of [
    path.join(artifact!, "out/renderer"),
    path.resolve(artifact!, "../web/dist"),
    path.resolve(artifact!, "../web/out/standalone"),
  ]) {
    const manifest = JSON.parse(readFileSync(path.join(root, "renderer-assets.json"), "utf8")) as {
      host: string;
      files: Record<string, { sha256: string; size: number; required: boolean }>;
    };
    const entries = Object.entries(manifest.files);
    const fontAssets = entries.filter(([name]) => /\/noto-sans-sc-.*\.woff2$/.test(name));
    expect(fontAssets, root).toHaveLength(101);
    for (const [prefix, digest] of expectedAssets) {
      const found = fontAssets.find(([name]) => path.basename(name).startsWith(prefix + "-"));
      expect(found, prefix).toBeDefined();
      expect(found![1].required).toBe(true);
      expect(found![1].sha256).toBe(digest);
      expect(
        createHash("sha256")
          .update(readFileSync(path.join(root, found![0])))
          .digest("hex"),
      ).toBe(digest);
    }
    const cssEntries = entries.filter(([name]) => name.endsWith(".css"));
    let fallbackFaces = 0;
    for (const [name, metadata] of cssEntries) {
      postcss.parse(readFileSync(path.join(root, name), "utf8")).walkAtRules("font-face", (rule) => {
        if (!rule.toString().includes("Noto Sans SC Variable")) return;
        fallbackFaces++;
        fallbackPaths.add(name);
        expect(metadata.required, name).toBe(false);
        expect(rule.toString(), name).not.toMatch(/data:|base64,/i);
      });
    }
    expect(fallbackFaces, root).toBe(101);
    const initial = entries.filter(([, entry]) => entry.required);
    await info.attach(`${path.basename(root)}-noto-graph`, {
      body: JSON.stringify({
        root: path.basename(root),
        host: manifest.host,
        faces: fontAssets.length,
        fallbackFaces,
        requiredCssRaw: initial
          .filter(([name]) => name.endsWith(".css"))
          .reduce((total, [, entry]) => total + entry.size, 0),
        requiredJsGzip: initial
          .filter(([name]) => name.endsWith(".js"))
          .reduce((total, [name]) => total + gzipSync(readFileSync(path.join(root, name))).length, 0),
      }),
      contentType: "application/json",
    });
  }

  const sample = async (
    page: Page,
    label: string,
    selector: string,
    navigate: () => Promise<unknown>,
    fallback = false,
  ) => {
    const cdp = await page.context().newCDPSession(page);
    const requests = new Set<string>();
    const network = new Map<string, { path: string; type: string; encoded?: number }>();
    await cdp.send("Network.enable");
    await cdp.send("Performance.enable");
    const beforePerformance = await cdp.send("Performance.getMetrics");
    await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
    cdp.on("Network.requestWillBeSent", ({ request, requestId, type }) => {
      const pathname = new URL(request.url).pathname;
      if (/noto-sans-sc[^/]*\.woff2$/i.test(pathname)) requests.add(pathname);
      if (type && ["Script", "Stylesheet", "Font"].includes(type)) network.set(requestId, { path: pathname, type });
    });
    cdp.on("Network.loadingFinished", ({ requestId, encodedDataLength }) => {
      const entry = network.get(requestId);
      if (entry) entry.encoded = encodedDataLength;
    });
    await cdp.send("DOM.enable");
    await cdp.send("CSS.enable");
    try {
      await navigate();
      await expect(page.locator(selector).first()).toBeVisible();
      const firstVisibleMs = await page.evaluate(() => performance.now());
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      const observed = await page.evaluate(() => {
        const fontFaces = Array.from(document.fonts)
          .filter((face) => face.family.includes("Noto Sans SC Variable"))
          .map(({ family, unicodeRange, weight, style, display, status }) => ({
            family,
            unicodeRange,
            weight,
            style,
            display,
            status,
          }));
        let cssFaces = 0;
        const visited = new Set<CSSStyleSheet>();
        const walk = (rules: CSSRuleList) => {
          for (const rule of rules) {
            if (
              rule instanceof CSSFontFaceRule &&
              rule.style.getPropertyValue("font-family").includes("Noto Sans SC Variable")
            )
              cssFaces++;
            else if (rule instanceof CSSImportRule && rule.styleSheet) visit(rule.styleSheet);
            else if ("cssRules" in rule) walk((rule as CSSGroupingRule).cssRules);
          }
        };
        const visit = (sheet: CSSStyleSheet) => {
          if (visited.has(sheet)) return;
          visited.add(sheet);
          walk(sheet.cssRules);
        };
        for (const sheet of document.styleSheets) visit(sheet);
        const resources = performance
          .getEntriesByType("resource")
          .map((entry) => {
            const resource = entry as PerformanceResourceTiming;
            return {
              path: new URL(resource.name).pathname,
              type: resource.initiatorType,
              raw: resource.decodedBodySize,
              transferred: resource.transferSize,
              encoded: resource.encodedBodySize,
            };
          })
          .filter(({ path }) => /\.(?:woff2|css|js)$/.test(path));
        return { fontFaces, cssFaces, resources };
      });
      expect(observed.fontFaces).toHaveLength(101);
      expect(observed.fontFaces.map(({ unicodeRange }) => canonicalFontRanges(unicodeRange))).toEqual(expected);
      expect(
        observed.fontFaces.every(
          ({ weight, style, display }) => weight === "100 900" && style === "normal" && display === "swap",
        ),
      ).toBe(true);
      expect(observed.cssFaces).toBe(fallback ? 101 : 0);
      expect(observed.fontFaces.some(({ status }) => status === "loaded")).toBe(true);
      expect(observed.fontFaces.some(({ status }) => status === "unloaded")).toBe(true);
      const { root } = await cdp.send("DOM.getDocument");
      const { nodeId } = await cdp.send("DOM.querySelector", { nodeId: root.nodeId, selector });
      expect(nodeId).toBeGreaterThan(0);
      const { fonts } = await cdp.send("CSS.getPlatformFontsForNode", { nodeId });
      const actualNoto = fonts.filter(
        (font) => font.isCustomFont && font.familyName.startsWith("Noto Sans SC") && font.glyphCount > 0,
      );
      expect(actualNoto, selector).not.toHaveLength(0);
      for (const resource of observed.resources) {
        if (/noto-sans-sc[^/]*\.woff2$/i.test(resource.path)) requests.add(resource.path);
      }
      expect(requests.size).toBeGreaterThan(0);
      expect(requests.size).toBeLessThan(101);
      if (label === "web-direct-notes") {
        expect(fonts.every((font) => font.isCustomFont && font.familyName.startsWith("Noto Sans SC"))).toBe(true);
        // The literal 龘 belongs to the locked subset 21; this proves rare-glyph
        // demand is not silently lost by the compact range representation.
        expect([...requests].some((url) => /noto-sans-sc-21-wght-normal-/i.test(url))).toBe(true);
      }
      const afterPerformance = await cdp.send("Performance.getMetrics");
      await info.attach(label, {
        body: JSON.stringify({
          firstVisibleMs,
          fallback,
          actualNoto,
          fontRequests: [...requests],
          network: [...network.values()],
          beforePerformance,
          afterPerformance,
          ...observed,
        }),
        contentType: "application/json",
      });
    } finally {
      await cdp.detach();
    }
  };

  const profile = mkdtempSync(path.join(tmpdir(), "huhu-noto-launch-"));
  const env = { ...testEnv() };
  delete env["HUHU_VAULT"];
  let bare: Awaited<ReturnType<typeof electron.launch>> | undefined;
  let desktop: Awaited<ReturnType<typeof openApp>> | undefined;
  let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
  try {
    bare = await electron.launch({
      args: [artifact!, "--no-sandbox", "--user-data-dir=" + profile],
      env: electronEnvironment(env),
    });
    const launchPage = await bare.firstWindow();
    await sample(launchPage, "desktop-launch", '[data-testid="vault-open"]', () => launchPage.reload());
    await bare.close();
    bare = undefined;
    desktop = await openApp(
      {},
      withPluginChoices({ notes: true }, (vault) => writeFileSync(path.join(vault, note), "# " + content + "\n")),
      artifact!,
    );
    await engineReady(desktop.page);
    await sample(desktop.page, "desktop-home", "#home-welcome-title, [data-testid='home-dashboard'] h2", () =>
      desktop!.page.reload(),
    );
    const listener = await startLocalHost(desktop.page);
    const access = await createWebAccess(desktop.page, listener, "字体真实首屏");
    browser = await chromium.launch();
    const web = await browser.newPage({ viewport: { width: 1280, height: 850 } });
    await sample(web, "web-login", "#login-title", () => web.goto(access.origin));
    await connectWebWorkbench(web, access.link);
    await sample(web, "web-home", "#home-welcome-title, [data-testid='home-dashboard'] h2", () => web.reload());
    await sample(web, "web-direct-notes", '[data-testid="markdown-editor"] .ProseMirror h1', () =>
      web.goto(new URL(formatWebLocation({ module: "notes", target: note }), access.origin).href),
    );
    await expect(web.getByTestId("markdown-editor")).toContainText(content);
    const legacy = await browser.newPage({ viewport: { width: 1280, height: 850 } });
    // Deliberately remove only the capability on a real browser. The fallback
    // CSS and actual glyph fetching are real, not mocked or imported by the test.
    await legacy.addInitScript(() =>
      Object.defineProperty(globalThis, "FontFace", { value: undefined, configurable: true }),
    );
    await sample(legacy, "web-login-fontface-unavailable", "#login-title", () => legacy.goto(access.origin), true);

    // A missing font must not prevent locking/opening/editing the user's real Vault.
    // Disable the API as above and fail only the built, manifest-owned fallback CSS.
    const degraded = await browser.newPage({ viewport: { width: 1280, height: 850 } });
    await degraded.addInitScript(() =>
      Object.defineProperty(globalThis, "FontFace", { value: undefined, configurable: true }),
    );
    const failed: string[] = [];
    const warnings: string[] = [];
    degraded.on("console", (message) => {
      if (message.type() === "warning" && message.text() === "界面内置字体暂不可用，使用系统字体。")
        warnings.push(message.text());
    });
    await degraded.route(
      (url) => fallbackPaths.has(url.pathname.slice(1)),
      async (route) => {
        failed.push(new URL(route.request().url()).pathname);
        await route.abort();
      },
    );
    await degraded.goto(access.origin);
    await expect(degraded.locator("#login-title")).toBeVisible();
    await expect(degraded.locator("#web-key")).toBeEnabled();
    expect(failed.length).toBeGreaterThan(0);
    expect(warnings).toHaveLength(1);
    const second = await createWebAccess(desktop.page, listener, "字体失败仍可使用");
    await connectWebWorkbench(degraded, second.link);
    await expect(degraded.getByTestId("home-dashboard")).toBeVisible();
    await degraded.goto(new URL(formatWebLocation({ module: "notes", target: note }), access.origin).href);
    await expect(degraded.getByTestId("markdown-editor")).toContainText(content);
    expect(
      await degraded.evaluate(() => [...document.fonts].some((face) => face.family.includes("Noto Sans SC Variable"))),
    ).toBe(false);
    await info.attach("font-api-and-css-unavailable", {
      body: JSON.stringify({ failed: [...new Set(failed)], warnings, usable: true }),
      contentType: "application/json",
    });
  } finally {
    try {
      await browser?.close();
    } finally {
      try {
        await desktop?.close();
      } finally {
        try {
          await bare?.close();
        } finally {
          rmTree(profile);
        }
      }
    }
  }
});
