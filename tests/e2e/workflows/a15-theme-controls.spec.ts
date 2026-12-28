import { chromium, expect, test, type Locator } from "@playwright/test";
import { createServer } from "vite";
import path from "node:path";

// Real Chromium + actual shared React components and stylesheet, not a product-host acceptance.
// Vite is used only to serve this isolated test fixture on loopback; no real data or desktop bridge.
test("A15 共享按钮、分类栏、目录分页的真实禁用样式与独立链接色", async () => {
  test.setTimeout(90_000);
  const root = path.resolve(import.meta.dirname, "../../..");
  const fixture = "test/fixtures/a15-controls/index.html";
  const server = await createServer({
    configFile: false,
    root: path.join(root, "apps/web"),
    optimizeDeps: { entries: [fixture] },
    resolve: { dedupe: ["react", "react-dom"] },
    server: { host: "127.0.0.1", port: 0, fs: { allow: [root] } },
  });
  let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
  try {
    await server.listen();
    browser = await chromium.launch();
    const address = server.httpServer?.address();
    if (!address || typeof address === "string") throw new Error("未取得隔离夹具端口");
    const page = await browser.newPage();
    await page.goto(`http://127.0.0.1:${address.port}/${fixture}`);
    const native = page.getByRole("button", { name: "原生禁用预览" });
    const aria = page.getByRole("button", { name: "ARIA 禁用选项" });
    const swipe = page.getByRole("tab", { name: "已选且禁用" });
    const more = page.getByRole("button", { name: "加载 当前目录 的下一页" });
    await expect(more).toBeEnabled();
    await more.click();
    await expect(more).toBeDisabled();
    const targets = [native, aria, swipe, more];
    // A smaller user/browser default may not defeat the design's absolute readability floor;
    // a larger browser default must still scale the same rendered controls.
    await page.evaluate(() => {
      document.documentElement.style.fontSize = "14px";
      document.documentElement.style.setProperty("--font-size", "12px");
    });
    await expect(native).toHaveCSS("font-size", "12px");
    await expect(swipe.locator(".hu-swipe-count")).toHaveCSS("font-size", "11px");
    await page.evaluate(() => {
      document.documentElement.style.fontSize = "20px";
    });
    await expect(native).toHaveCSS("font-size", "15px");
    await expect(swipe.locator(".hu-swipe-count")).toHaveCSS("font-size", "13.75px");
    await page.evaluate(() => {
      document.documentElement.style.removeProperty("font-size");
      document.documentElement.style.removeProperty("--font-size");
    });
    const colors = async (node: Locator, forced: boolean) => {
      const result = await node.evaluate((element, forcedMode) => {
        const style = getComputedStyle(element);
        const probe = document.createElement("span");
        // Normalize system color keywords rather than assume the runner's high contrast palette.
        probe.style.forcedColorAdjust = "none";
        probe.style.color = forcedMode ? "GrayText" : "var(--faint)";
        probe.style.backgroundColor = forcedMode ? "Canvas" : "var(--muted-bg)";
        document.body.append(probe);
        try {
          const ref = getComputedStyle(probe);
          return {
            foreground: style.color,
            background: style.backgroundColor,
            opacity: style.opacity,
            expectedForeground: ref.color,
            expectedBackground: ref.backgroundColor,
          };
        } finally {
          probe.remove();
        }
      }, forced);
      expect(result.opacity).toBe("1");
      expect(result.foreground).toBe(result.expectedForeground);
      expect(result.background).toBe(result.expectedBackground);
    };
    for (const mode of ["light", "dark"]) {
      await page.evaluate((mode) => {
        document.documentElement.dataset.mode = mode;
      }, mode);
      for (const forced of [false, true]) {
        await page.emulateMedia({ forcedColors: forced ? "active" : "none" });
        for (const target of targets) {
          await expect(target).toBeDisabled();
          await colors(target, forced);
        }
        await colors(swipe.locator(".hu-swipe-count"), forced);
        await expect(native).toHaveAttribute("aria-pressed", "true");
        await expect(aria).toHaveAttribute("aria-pressed", "true");
        await expect(swipe).toHaveAttribute("aria-selected", "true");
        if (!forced) {
          const link = mode === "light" ? "rgb(0, 85, 204)" : "rgb(104, 181, 255)";
          await expect(page.getByRole("link", { name: "普通链接" })).toHaveCSS("color", link);
          await expect(page.getByRole("link", { name: "Markdown 链接" })).toHaveCSS("color", link);
          await expect(page.getByText("信息提示", { exact: true })).not.toHaveCSS("color", link);
        }
      }
    }
    await page.emulateMedia({ forcedColors: "none" });
    await page.getByRole("button", { name: "结束测试分页" }).click();
    await expect(more).toHaveCount(0);

    // 模拟工具面板的可用高度小于树本身。键盘移动必须同时露出外围面板中被裁掉的行。
    const panel = page.locator(".hu-directory-file-tree");
    await panel.evaluate((node) => {
      node.style.maxBlockSize = "90px";
      node.style.overflow = "auto";
    });
    const tree = panel.getByRole("tree", { name: "夹具目录" });
    const first = tree.getByRole("treeitem", { name: "first.md", exact: true });
    const last = tree.getByRole("treeitem", { name: "page-39.md", exact: true });
    await expect(last).not.toBeInViewport();
    await first.press("End");
    await expect(last).toBeFocused();
    await expect(last).toBeInViewport({ ratio: 0.9 });
    await expect.poll(() => panel.evaluate((node) => node.scrollTop)).toBeGreaterThan(0);
    await page.keyboard.press("Home");
    await expect(first).toBeFocused();
    await expect(first).toBeInViewport({ ratio: 0.9 });
  } finally {
    try {
      await browser?.close();
    } finally {
      await server.close();
    }
  }
});
