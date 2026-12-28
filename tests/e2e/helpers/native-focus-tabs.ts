import { chromium, expect, type Browser, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import path from "node:path";

// Chromium creates this file only in its own fresh profile when port zero is requested.
// Resolve the actual profile through this launch's browser session, never a global profile.
async function debugEndpoint(owner: Browser) {
  const session = await owner.newBrowserCDPSession();
  try {
    const command = await session.send("Browser.getBrowserCommandLine");
    const prefix = "--user-data-dir=";
    const profile = command.arguments.find((arg) => arg.startsWith(prefix))?.slice(prefix.length);
    if (!profile || !path.isAbsolute(profile)) throw new Error("本次无头 Chromium 临时目录未就绪");
    // 浏览器命令行就绪时，Windows 上的端口文件可能尚未创建或仍由 Chromium 独占。
    const file = path.join(profile, "DevToolsActivePort");
    let address = "";
    await expect
      .poll(async () => {
        try {
          address = await readFile(file, "utf8");
          return address.trim() ? "ready" : "empty";
        } catch (error) {
          if (error instanceof Error && "code" in error && (error.code === "ENOENT" || error.code === "EBUSY")) {
            return error.code;
          }
          throw error;
        }
      })
      .toBe("ready");
    const [port, endpoint] = address.trim().split(/\r?\n/u);
    if (
      !port ||
      !/^\d{1,5}$/u.test(port) ||
      Number(port) < 1 ||
      Number(port) > 65535 ||
      !endpoint ||
      !/^\/devtools\/browser\/[a-f0-9-]{36}$/iu.test(endpoint)
    ) {
      throw new Error("本次无头 Chromium 回环地址无效");
    }
    return "ws://127.0.0.1:" + port + endpoint;
  } finally {
    await session.detach();
  }
}

/** Keep the usual Playwright owner for the whole browser process tree and
 * temporary profile. Only the default context of a noDefaults connection
 * observes native tab focus without Playwright's per-page focus override. */
export async function withNativeFocusTabs(run: (page: Page, other: Page) => Promise<void>) {
  const owner = await chromium.launch({
    channel: "chromium",
    headless: true,
    args: ["--enable-automation", "--remote-debugging-address=127.0.0.1", "--remote-debugging-port=0"],
  });
  try {
    const browser = await chromium.connectOverCDP(await debugEndpoint(owner), { noDefaults: true, timeout: 15_000 });
    try {
      const context = browser.contexts()[0];
      if (!context) throw new Error("未取得本次无头浏览器的原始上下文");
      const other = context.pages()[0] ?? (await context.newPage());
      const page = await context.newPage();
      await page.setViewportSize({ width: 1440, height: 930 });
      await run(page, other);
    } finally {
      await browser.close();
    }
  } finally {
    await owner.close();
  }
}
