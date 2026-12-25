import { chromium, expect, test, type Page } from "@playwright/test";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import path from "node:path";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../e2e/helpers/public-workbench.js";
import { call, engineReady } from "../e2e/knowledge/session-slow-bridge.js";
import { seedVault } from "./fixture.js";
import { openFixedApp } from "./launch.js";
import { NOISE_PIXELS } from "./masks.js";
import { MODES, THEMES } from "./screens.js";

const hosts = ["electron", "web", "h5"] as const;
type Host = (typeof hosts)[number];
const enabled = process.env["VISUAL_A09"] === "1";
const selected = process.env["VISUAL_A09_HOST"];
if (enabled && selected && !hosts.some((host) => host === selected))
  throw new Error("VISUAL_A09_HOST 应为 electron、web 或 h5");
const baseline = process.env["VISUAL_MODE"] === "baseline";
const dir = path.resolve(".visual", process.env["VISUAL_NAME"] ?? "scratch", "a09");
const height = 800;
const beforeUx = "f6c41e2213d5184ffde6c3c3710c52e98e49eabc";
const historicalGap = "WebShare bootstrap lacks the fields required by this build's Web client";
const digest = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");

function checkBuild(applicationRoot: string) {
  const build = JSON.parse(readFileSync(path.join(applicationRoot, "out/build-info.json"), "utf8")) as {
    version: string;
    commit: string;
    builtAt: string;
  };
  expect(build.commit).toMatch(/^[a-f0-9]{40}$/);
  expect(build.commit).toBe(process.env["VISUAL_BUILD_SHA"]);
  const identity = path.join(dir, "baseline-commit.txt");
  if (baseline && !existsSync(identity)) writeFileSync(identity, build.commit + "\n", { flag: "wx" });
  const old = readFileSync(identity, "utf8").trim();
  if (baseline) expect(build.commit).toBe(old);
  else expect(build.commit, "候选必须与已记录的旧构建不同").not.toBe(old);
  return build;
}

async function checkWebBuild(page: Page, origin: string, appRoot: string, build: ReturnType<typeof checkBuild>) {
  const web = realpathSync(path.resolve(appRoot, "../web/dist"));
  const log = readFileSync(process.env["VISUAL_BUILD_LOG"] ?? "", "utf8");
  const lines = log.split("\n").map((line) => line.trim());
  expect(lines.filter((line) => line.startsWith("build-info.json："))).toEqual([
    `build-info.json：${build.version} ${build.commit.slice(0, 7)}`,
  ]);
  const index = readFileSync(path.join(web, "web.html"));
  const response = await page.request.get(origin);
  expect(response.ok()).toBe(true);
  expect(digest(await response.body())).toBe(digest(index));
  const entries = [...index.toString().matchAll(/(?:src|href)="(\/assets\/[^"/]+\.(?:js|css))"/g)].map(
    (match) => match[1]!,
  );
  for (const ext of [".js", ".css"]) expect(entries.some((entry) => entry.endsWith(ext))).toBe(true);
  const hashes: Record<string, string> = {};
  for (const entry of entries) {
    expect(lines.some((line) => line.includes(`assets/${entry.split("/").at(-1)} `))).toBe(true);
    const bytes = readFileSync(path.join(web, entry));
    const served = await page.request.get(new URL(entry, origin).href);
    expect(served.ok()).toBe(true);
    hashes[entry] = digest(bytes);
    expect(digest(await served.body())).toBe(hashes[entry]);
  }
  return { web, index: digest(index), entries: hashes };
}

async function captureLogin(page: Page, host: Host) {
  const cells = [];
  const html = page.locator("html");
  for (const mode of MODES) {
    for (const reduced of [false, true]) {
      await page.emulateMedia({ colorScheme: mode, reducedMotion: reduced ? "reduce" : "no-preference" });
      for (const width of host === "h5" ? [320, 390] : [820, 1280]) {
        await page.setViewportSize({ width, height });
        await expect(page.getByRole("heading", { name: "访问 HUHU 工作台" })).toBeVisible();
        await expect(html).toHaveAttribute("data-mode", mode);
        await expect(html).toHaveAttribute("data-motion", reduced ? "reduced" : "full");
        const observed = await page.evaluate(async () => {
          await document.fonts.ready;
          return {
            theme: document.documentElement.dataset.theme,
            density: document.documentElement.dataset.density,
            mode: getComputedStyle(document.documentElement).colorScheme,
            font: getComputedStyle(document.body).fontSize,
            width: innerWidth,
            height: innerHeight,
            reduced: matchMedia("(prefers-reduced-motion: reduce)").matches,
            coarse: matchMedia("(pointer: coarse)").matches,
            dpr: devicePixelRatio,
          };
        });
        expect(observed).toEqual({
          theme: "claude",
          density: "default",
          mode,
          font: "14px",
          width,
          height,
          reduced,
          coarse: host === "h5",
          dpr: 1,
        });
        const id = [host, "login", width, mode, reduced ? "reduced" : "full"].join("-");
        await expect.soft(page, id).toHaveScreenshot(`a09-${id}.png`, {
          animations: "disabled",
          caret: "hide",
          threshold: 0,
          maxDiffPixels: NOISE_PIXELS,
        });
        cells.push({ id, ...observed });
      }
    }
  }
  await page.emulateMedia({ colorScheme: null, reducedMotion: null });
  return cells;
}

async function historicalWeb(
  page: Page,
  desktop: Page,
  host: Host,
  applicationRoot: string,
  build: ReturnType<typeof checkBuild>,
) {
  const share = await call<{ state: string; addresses: { url: string }[] }>(desktop, "web.share.start", {
    mode: "local",
    port: 0,
  });
  expect(share.state).toBe("running");
  try {
    const invitation = await call<{ links: string[] }>(desktop, "web.invitations.create", {});
    const url = new URL(invitation.links[0]!);
    expect(url.origin).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
    expect(share.addresses.map(({ url }) => new URL(url).origin)).toContain(url.origin);
    const invite = new URLSearchParams(url.hash.slice(1)).get("invite");
    if (!invite) throw new Error("旧 WebShare 未返回邀请");
    const webBuild = await checkWebBuild(page, url.origin, applicationRoot, build);
    await page.goto(url.origin);
    await page.evaluate((hash) => history.replaceState(history.state, "", hash), url.hash);
    await page.reload();
    expect(await page.evaluate(() => typeof window.huhuHost)).toBe("undefined");
    const loginCells = await captureLogin(page, host);
    const field = page.getByLabel("Web Key", { exact: true });
    await field.fill(invite);
    const [session, bootstrap] = await Promise.all([
      page.waitForResponse((r) => r.request().method() === "POST" && new URL(r.url()).pathname === "/api/v1/session"),
      page.waitForResponse((r) => new URL(r.url()).pathname === "/api/v1/bootstrap"),
      page.getByRole("button", { name: "登录", exact: true }).click(),
    ]);
    expect(session.status()).toBe(204);
    expect(bootstrap.status()).toBe(200);
    const bootstrapFields = Object.keys(await bootstrap.json()).sort();
    expect(bootstrapFields).toEqual(["generation", "sessionId", "vaultId"]);
    await expect(page.getByRole("alert")).toHaveText("无法连接 Host，请检查网络后重试。");
    await expect(page.getByTestId("settings-appearance")).toHaveCount(0);
    return {
      webBuild,
      loginCells,
      sessionStatus: session.status(),
      bootstrapStatus: bootstrap.status(),
      bootstrapFields,
      settingsGap: historicalGap,
      cells: [],
    };
  } finally {
    await call(desktop, "web.share.stop", {});
  }
}

async function capture(
  page: Page,
  desktop: Page,
  host: Host,
  resize: (width: number) => Promise<void>,
  unpairedDir?: string,
) {
  const result = [];
  const zoom = [];
  const html = page.locator("html");
  const appearance = page.getByTestId("settings-appearance");
  const widths = host === "h5" ? [320, 390] : [820, 1280];
  await page.clock.setFixedTime(new Date("2026-11-14T08:00:00Z"));
  for (const theme of THEMES) {
    for (const mode of MODES) {
      for (const density of ["default", "compact", "touch"] as const) {
        for (const fontSize of [12, 14, 18]) {
          for (const reduced of [false, true]) {
            await resize(1280);
            await page.emulateMedia({ reducedMotion: reduced ? "reduce" : "no-preference" });
            await call(desktop, "settings.update", {
              patch: { appearance: { theme, mode, density, fontSize, motion: "system" } },
            });
            await page.reload();
            await engineReady(page);
            const settings = page.locator('[data-region="rail"]').getByRole("button", { name: "设置", exact: true });
            if ((await settings.getAttribute("aria-current")) !== "page") await settings.click();
            await page.getByTestId("settings-nav-appearance").click();
            await expect(appearance.getByTestId(`theme-${theme}`)).toHaveAttribute("aria-pressed", "true");
            await expect(html).toHaveAttribute("data-theme", theme);
            await expect(html).toHaveAttribute("data-mode", mode);
            await expect(html).toHaveAttribute("data-density", density);
            await expect(html).toHaveAttribute("data-motion", reduced ? "reduced" : "full");
            await page.mouse.move(0, 0);
            for (const width of widths) {
              await resize(width);
              await expect(appearance).toBeVisible();
              const observed = await page.evaluate(async () => {
                await document.fonts.ready;
                const css = getComputedStyle(document.documentElement);
                return {
                  width: innerWidth,
                  height: innerHeight,
                  font: getComputedStyle(document.body).fontSize,
                  row: css.getPropertyValue("--row-h").trim(),
                  mode: css.colorScheme,
                  coarse: matchMedia("(pointer: coarse)").matches,
                  reduced: matchMedia("(prefers-reduced-motion: reduce)").matches,
                  dpr: devicePixelRatio,
                };
              });
              const id = [host, width, theme, mode, density, fontSize, reduced ? "reduced" : "full"].join("-");
              expect(observed, id).toEqual({
                width,
                height,
                font: `${fontSize}px`,
                row: { default: "36px", compact: "32px", touch: "44px" }[density],
                mode,
                coarse: host === "h5",
                reduced,
                dpr: 1,
              });
              result.push({ id, ...observed });
              if (unpairedDir)
                await page.screenshot({
                  path: path.join(unpairedDir, `${id}.png`),
                  animations: "disabled",
                  caret: "hide",
                });
              else
                await expect.soft(page, id).toHaveScreenshot(`a09-${id}.png`, {
                  animations: "disabled",
                  caret: "hide",
                  threshold: 0,
                  maxDiffPixels: NOISE_PIXELS,
                  timeout: 3500,
                });
              if (!baseline && fontSize === 14 && !reduced) {
                const style = await page.addStyleTag({ content: ":root { --font-size: 28px !important; }" });
                try {
                  await expect(page.locator("body")).toHaveCSS("font-size", "28px");
                  const geometry = await appearance.evaluate(async (panel) => {
                    await document.fonts.ready;
                    await new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())));
                    const controls = [...panel.querySelectorAll<HTMLElement>("button, input, [role=tab]")].filter(
                      (node) => node.offsetWidth && node.offsetHeight,
                    );
                    const clipped = controls
                      .filter((node) => {
                        const bounds = node.getBoundingClientRect();
                        return bounds.left < -1 || bounds.right > innerWidth + 1;
                      })
                      .map((node) => node.getAttribute("aria-label") || node.textContent || node.tagName);
                    return {
                      font: getComputedStyle(document.body).fontSize,
                      overflow: document.documentElement.scrollWidth - innerWidth,
                      controls: controls.length,
                      clipped,
                    };
                  });
                  zoom.push({ id, ...geometry });
                  expect.soft(geometry.controls, id).toBeGreaterThan(0);
                  expect.soft(geometry.clipped, id).toEqual([]);
                  expect.soft(geometry.overflow, id).toBe(0);
                  await page.screenshot({
                    path: path.join(dir, "text-200", process.env["VISUAL_BUILD_SHA"]!, id + ".png"),
                    animations: "disabled",
                  });
                } finally {
                  await style.evaluate((node) => {
                    if (!(node instanceof HTMLStyleElement)) throw new Error("实际样式夹具元素身份无效");
                    node.remove();
                  });
                }
              }
            }
          }
        }
      }
    }
  }
  if (!baseline) {
    expect(zoom).toHaveLength(48);
    writeFileSync(
      path.join(dir, "text-200", process.env["VISUAL_BUILD_SHA"]!, host + ".json"),
      JSON.stringify(zoom, null, 2),
    );
  }
  return result;
}

for (const host of hosts) {
  test(`A09 外观矩阵 · ${host}`, async () => {
    test.skip(!enabled || Boolean(selected && selected !== host));
    test.setTimeout(60 * 60_000);
    mkdirSync(dir, { recursive: true });
    const applicationRoot = realpathSync(process.env["VISUAL_DESKTOP_APP"]!);
    const build = checkBuild(applicationRoot);
    const desktop = await openFixedApp(seedVault, applicationRoot);
    try {
      await engineReady(desktop.page);
      expect(await desktop.app.evaluate(({ app }) => app.getAppPath())).toBe(applicationRoot);
      const native = await desktop.app.browserWindow(desktop.page);
      const nativeResize = async (width: number) => {
        await native.evaluate((win, size) => win.setContentSize(size.width, size.height), { width, height });
        await expect.poll(() => native.evaluate((win) => win.getContentSize())).toEqual([width, height]);
        await expect.poll(() => desktop.page.evaluate(() => [innerWidth, innerHeight])).toEqual([width, height]);
      };
      let webBuild;
      let cells;
      let comparison;
      if (host === "electron") {
        cells = await capture(desktop.page, desktop.page, host, nativeResize);
      } else {
        const browser = await chromium.launch();
        try {
          const page = await browser.newPage({
            viewport: { width: 1280, height },
            deviceScaleFactor: 1,
            isMobile: host === "h5",
            hasTouch: host === "h5",
          });
          if (baseline && build.commit === beforeUx) {
            const evidence = await historicalWeb(page, desktop.page, host, applicationRoot, build);
            writeFileSync(
              path.join(dir, `${build.commit}-${host}.json`),
              JSON.stringify({ applicationRoot, build, ...evidence }, null, 2),
            );
            return;
          }
          const listener = await startLocalHost(desktop.page);
          const access = await createWebAccess(desktop.page, listener, "A09");
          webBuild = await checkWebBuild(page, access.origin, applicationRoot, build);
          await page.goto(access.origin);
          const loginCells = await captureLogin(page, host);
          expect(loginCells).toHaveLength(8);
          comparison = { loginCells };
          let unpairedDir;
          if (!baseline && readFileSync(path.join(dir, "baseline-commit.txt"), "utf8").trim() === beforeUx) {
            const historical = JSON.parse(readFileSync(path.join(dir, `${beforeUx}-${host}.json`), "utf8"));
            expect(historical.settingsGap).toBe(historicalGap);
            expect(historical.loginCells).toHaveLength(8);
            unpairedDir = path.join(dir, "unpaired-settings", build.commit, host);
            mkdirSync(unpairedDir, { recursive: true });
            comparison = { loginCells, settingsGap: historicalGap, unpairedDir };
            test.info().annotations.push({
              type: "历史对照缺口",
              description: "旧版未能进入设置。此端 288 格仅采集候选，像素比较仅覆盖登录页。",
            });
          }
          await connectWebWorkbench(page, access.link);
          expect(await page.evaluate(() => typeof window.huhuHost)).toBe("undefined");
          cells = await capture(
            page,
            desktop.page,
            host,
            (width) => page.setViewportSize({ width, height }),
            unpairedDir,
          );
        } finally {
          await browser.close();
        }
      }
      expect(cells).toHaveLength(288);
      writeFileSync(
        path.join(dir, `${build.commit}-${host}.json`),
        JSON.stringify({ applicationRoot, build, webBuild, comparison, cells }, null, 2),
      );
    } finally {
      await desktop.close();
    }
  });
}
