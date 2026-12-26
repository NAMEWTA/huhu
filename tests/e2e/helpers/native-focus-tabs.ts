import { chromium, type Page } from "@playwright/test";
import { spawn, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { lstatSync, mkdtempSync, readFileSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { waitForOwnedChildExit } from "./owned-restartable-fixture.js";

async function debugEndpoint(child: ChildProcess, profile: string) {
  const file = path.join(profile, "DevToolsActivePort");
  const deadline = performance.now() + 15_000;
  while (performance.now() < deadline && child.exitCode === null && child.signalCode === null) {
    try {
      const [port, endpoint] = readFileSync(file, "utf8").trim().split(/\r?\n/u);
      if (
        port &&
        /^\d{1,5}$/u.test(port) &&
        Number(port) > 0 &&
        Number(port) <= 65535 &&
        endpoint &&
        /^\/devtools\/browser\/[a-f0-9-]{36}$/iu.test(endpoint)
      ) {
        return "ws://127.0.0.1:" + port + endpoint;
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
    await delay(50);
  }
  throw new Error("本次无头 Chromium 未就绪");
}

/** Playwright normally forces every page to report focus. noDefaults only
 * applies to the browser's original context, including newly opened tabs. */
export async function withNativeFocusTabs(run: (page: Page, other: Page) => Promise<void>) {
  const profile = mkdtempSync(path.join(realpathSync.native(tmpdir()), "huhu-focus-tabs-"));
  const original = lstatSync(profile, { bigint: true });
  let child: ChildProcess | undefined;
  const terminate = () => {
    if (child?.pid && child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
  };
  try {
    child = spawn(
      chromium.executablePath(),
      [
        "--headless",
        "--user-data-dir=" + profile,
        "--remote-debugging-address=127.0.0.1",
        "--remote-debugging-port=0",
        "--no-first-run",
        "--no-default-browser-check",
        "--disable-search-engine-choice-screen",
        "--disable-background-networking",
        "--disable-extensions",
        "--disable-sync",
        "--disable-component-update",
        "--disable-stack-profiler",
        "--password-store=basic",
        "--use-mock-keychain",
        // Keep the original Playwright launch behavior on CI hosts without user namespaces.
        ...(process.platform === "linux" ? ["--no-sandbox", "--disable-dev-shm-usage"] : []),
        ...(process.platform === "win32" ? ["--do-not-de-elevate"] : []),
        "about:blank",
      ],
      {
        windowsHide: true,
        stdio: "ignore",
        cwd: profile,
        env: {
          ...process.env,
          HOME: profile,
          USERPROFILE: profile,
          APPDATA: profile,
          LOCALAPPDATA: profile,
          XDG_CONFIG_HOME: profile,
          XDG_CACHE_HOME: profile,
          XDG_DATA_HOME: profile,
        },
      },
    );
    process.once("exit", terminate);
    await once(child, "spawn");
    const browser = await chromium.connectOverCDP(await debugEndpoint(child, profile), {
      noDefaults: true,
      timeout: 15_000,
    });
    try {
      const context = browser.contexts()[0];
      if (!context) throw new Error("未取得本次无头浏览器的原始上下文");
      const other = context.pages()[0] ?? (await context.newPage());
      const page = await context.newPage();
      await page.setViewportSize({ width: 1440, height: 930 });
      await run(page, other);
    } finally {
      // Closing a CDP connection alone would leave this browser running.
      try {
        if (browser.isConnected()) {
          const session = await browser.newBrowserCDPSession();
          void session.send("Browser.close").catch(() => undefined);
        }
        await waitForOwnedChildExit(child, 5_000);
      } finally {
        await browser.close();
      }
    }
  } finally {
    process.off("exit", terminate);
    if (child?.pid) {
      terminate();
      await waitForOwnedChildExit(child);
    }
    const current = lstatSync(profile, { bigint: true });
    if (!current.isDirectory() || !original.ino || original.dev !== current.dev || original.ino !== current.ino)
      throw new Error("本次浏览器临时目录身份已变化，已停止清理");
    rmSync(profile, { recursive: true, maxRetries: 10, retryDelay: 100 });
  }
}
