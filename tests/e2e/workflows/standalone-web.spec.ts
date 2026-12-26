import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { chromium, expect, test, type Browser, type Page } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { openCandidateDesktop, withFixtureCleanup } from "../helpers/candidate-desktop.js";
import { disposeCandidate } from "../helpers/candidate-package.js";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { buildPdf } from "../helpers/pdf.js";
import { treeItem } from "../helpers/tree.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

const packaged = process.env["HUHU_STANDALONE_WEB_ACCEPTANCE"] === "1";
const note = "独立工作台.md";
const cjkPdf = "中文手册.pdf";
const rail = (page: Page) => page.locator("[data-shell-rail-item][aria-label]");
const railLabels = (page: Page) =>
  rail(page).evaluateAll((buttons) => buttons.map((button) => button.getAttribute("aria-label")));

function prepareVault(vault: string) {
  mkdirSync(path.join(vault, ".huhu"), { recursive: true });
  writeFileSync(
    path.join(vault, ".huhu/settings.json"),
    JSON.stringify({ appearance: { theme: "vercel", mode: "dark", density: "touch" } }),
  );
  writeFileSync(path.join(vault, note), "共享工作台正文\n");
  writeFileSync(path.join(vault, cjkPdf), buildPdf(["中文手册"], 0, "STSong-Light"));
}

test.use({ trace: "off", screenshot: "off", video: "off" });
test.afterAll(disposeCandidate);

test("独立资源与桌面共用工作台", async () => {
  test.setTimeout(120_000);
  const prepare = withPluginChoices({ ledger: true }, prepareVault);
  const desktop = packaged
    ? await openCandidateDesktop({ identityAttachment: "standalone-web-candidate", prepareVault: prepare })
    : await openApp({}, prepare);
  let browser: Browser | undefined;
  await withFixtureCleanup(async () => {
    await desktop.page.setViewportSize({ width: 1440, height: 900 });
    await engineReady(desktop.page);
    expect(await desktop.page.evaluate(() => window.huhuHost.vault.state())).toMatchObject({ path: desktop.vault });
    await call(desktop.page, "plugins.setEnabled", { id: "notes", enabled: true });
    await call(desktop.page, "plugins.setEnabled", { id: "ledger", enabled: false });
    await expect(desktop.page.locator("[data-shell-rail-item][aria-label='知识库']")).toBeVisible();
    await expect(desktop.page.locator("[data-shell-rail-item][aria-label='账本']")).toHaveCount(0);

    const { origin, link: keyLink } = await createWebAccess(
      desktop.page,
      await startLocalHost(desktop.page),
      "独立工作台",
    );
    const link = new URL(keyLink);
    expect(link.origin).toBe(origin);
    link.pathname = `/notes/${encodeURIComponent(note)}`;

    const entries = await desktop.app.evaluate(({ app }) => {
      const fs = process.getBuiltinModule("node:fs") as typeof import("node:fs");
      const path = process.getBuiltinModule("node:path") as typeof import("node:path");
      const web = app.isPackaged
        ? path.join(process.resourcesPath, "web")
        : path.resolve(app.getAppPath(), "../web/dist");
      return {
        web: fs.readFileSync(path.join(web, "web.html"), "utf8"),
        desktop: fs.readFileSync(path.join(app.getAppPath(), "out", "renderer", "desktop.html"), "utf8"),
      };
    });
    expect(entries.web).not.toBe(entries.desktop);
    expect(entries.web).toContain("frame-src 'self'");
    expect(entries.desktop).toContain("frame-src huhu-preview:");
    expect(entries.web).toMatch(/<script\b[^>]*\bsrc="\/appearance-init\.js"/u);
    const firstPaint = await fetch(new URL("/appearance-init.js", origin), { signal: AbortSignal.timeout(10_000) });
    expect(firstPaint.status).toBe(200);
    expect(firstPaint.headers.get("content-type")).toMatch(/javascript/u);
    expect((await firstPaint.arrayBuffer()).byteLength).toBeGreaterThan(0);
    const entry = entries.web.match(/<script\b(?=[^>]*\btype="module")[^>]*\bsrc="([^"]+)"/u)?.[1];
    expect(entry).toMatch(/^\/assets\/.+\.js$/u);
    for (const route of ["/", link.pathname]) {
      const response = await fetch(new URL(route, origin), { signal: AbortSignal.timeout(10_000) });
      expect(response.status).toBe(200);
      expect(await response.text()).toBe(entries.web);
    }
    const script = await fetch(new URL(entry!, origin), { signal: AbortSignal.timeout(10_000) });
    expect(script.status).toBe(200);
    expect(script.headers.get("content-type")).toMatch(/javascript/u);
    expect((await script.arrayBuffer()).byteLength).toBeGreaterThan(0);

    browser = await chromium.launch();
    const web = await browser.newPage({ viewport: { width: 1440, height: 900 }, locale: "zh-CN" });
    const outsideRequests: string[] = [];
    web.on("request", (request) => {
      const url = new URL(request.url());
      if ((url.protocol === "http:" || url.protocol === "https:") && url.origin !== origin)
        outsideRequests.push(url.origin);
    });
    try {
      await connectWebWorkbench(web, link.href);
    } catch {
      throw new Error("无法打开合成 Web 邀请");
    }
    await engineReady(web);
    await expect.poll(() => railLabels(web)).toEqual(await railLabels(desktop.page));
    expect(await web.evaluate(() => "huhuHost" in window)).toBe(false);
    for (const page of [desktop.page, web]) {
      await expect(page.locator("html")).toHaveAttribute("data-theme", "vercel");
      await expect(page.locator("html")).toHaveAttribute("data-mode", "dark");
      await expect(page.locator("html")).toHaveAttribute("data-density", "touch");
    }

    const prose = web.getByTestId("markdown-editor").locator(".ProseMirror");
    await expect(prose).toHaveText("共享工作台正文");
    await prose.getByText("共享工作台正文", { exact: true }).click();
    await web.keyboard.press("End");
    await web.keyboard.type(" /");
    const [data, messages] = await Promise.all([
      web.waitForResponse((response) => response.url() === `${origin}/api/local-emoji/zh/data.json` && response.ok()),
      web.waitForResponse(
        (response) => response.url() === `${origin}/api/local-emoji/zh/messages.json` && response.ok(),
      ),
      web
        .getByRole("listbox", { name: /斜杠命令|Slash commands/ })
        .getByRole("option", { name: "表情符号", exact: true })
        .click(),
    ]);
    const emoji = web.getByTestId("emoji-picker-popover");
    await emoji.getByRole("searchbox").fill("rocket");
    await emoji.getByRole("gridcell", { name: "火箭", exact: true }).click();
    await expect(prose).toHaveText("共享工作台正文 🚀");
    for (const response of [data, messages]) expect(await response.json()).toBeTruthy();

    await web.getByTestId("notes-section-all").click();
    const [cmap] = await Promise.all([
      web.waitForResponse((response) => response.url() === `${origin}/cmaps/UniGB-UCS2-H.bcmap` && response.ok()),
      treeItem(web, cjkPdf).click(),
    ]);
    await expect(web.getByTestId("pdf-view")).toBeVisible();
    await expect(web.locator(".pdfViewer .textLayer").first()).toContainText("中文手册", { timeout: 30_000 });
    expect((await cmap.body()).byteLength).toBeGreaterThan(0);
    for (const asset of ["/standard_fonts/LiberationSans-Regular.ttf", "/wasm/openjpeg.wasm"]) {
      const response = await web.request.get(new URL(asset, origin).href, { timeout: 10_000 });
      expect(response.ok()).toBe(true);
      expect((await response.body()).byteLength).toBeGreaterThan(0);
    }
    expect(outsideRequests).toEqual([]);
  }, [
    ["关闭独立浏览器", () => browser?.close()],
    ["关闭桌面工作台", () => desktop.close()],
  ]);
});
