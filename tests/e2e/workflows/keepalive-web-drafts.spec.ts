import { chromium, expect, test, type Page, type Browser, type WebSocketRoute, type Download } from "@playwright/test";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { openApp } from "../helpers/launch.js";
import { withFixtureCleanup } from "../helpers/candidate-desktop.js";
import { createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { engineReady } from "../knowledge/session-slow-bridge.js";

test.use({ trace: "off", screenshot: "off", video: "off" });
const file = "双页退出.md";
const original = "# 同一份笔记\n\n原件正文\n";
const browserBinary = [
  chromium.executablePath(),
  join(process.env["ProgramFiles(x86)"] ?? "C:/Program Files (x86)", "Microsoft/Edge/Application/msedge.exe"),
].find(existsSync);
async function withWeb(run: (a: Page, link: URL, vault: string) => Promise<void>) {
  test.skip(!browserBinary, "需要 Playwright Chromium 或 Microsoft Edge");
  const desktop = await openApp({}, (dir) => {
    writeFileSync(join(dir, file), original);
  });
  let browser: Browser | undefined;
  await withFixtureCleanup(async () => {
    await engineReady(desktop.page);
    await desktop.page.getByTestId("rail-module-settings").click();
    await desktop.page.getByTestId("settings-nav-editor").click();
    const autosave = desktop.page.getByRole("switch", { name: "自动保存" });
    if (await autosave.isChecked()) await autosave.click();
    await expect(autosave).not.toBeChecked();
    const access = await createWebAccess(desktop.page, await startLocalHost(desktop.page), "A13 同主体");
    const link = new URL(access.link);
    if (link.origin !== access.origin) throw Error("测试入口来源不符");
    browser = await chromium.launch({ headless: true, executablePath: browserBinary! });
    const context = await browser.newContext({ acceptDownloads: true });
    await run(await context.newPage(), link, desktop.vault);
  }, [
    ["关闭浏览器", () => browser?.close()],
    ["关闭测试桌面", desktop.close],
  ]);
}
async function login(page: Page, link: URL) {
  try {
    await page.goto(link.href);
  } catch {
    throw Error("无法打开测试入口");
  }
}
const editor = (page: Page) => page.getByTestId("markdown-editor").locator(".ProseMirror");
const drafts = (page: Page) =>
  page.evaluate(() =>
    Object.keys(localStorage)
      .filter((k) => k.startsWith("huhu:web-draft:"))
      .map((key) => {
        const raw = localStorage.getItem(key)!;
        return { key, raw, note: JSON.parse(raw) as { text: string; version: string; baseVersion: string } };
      }),
  );
for (const mode of ["空范围", "本页有未保存稿", "另一页后写"]) {
  test("A13 登录枚举失败后原页重试退出 · " + mode, () =>
    withWeb(async (a, link, vault) => {
      link.pathname = "/notes/" + encodeURIComponent(file);
      // Fail enumeration only on A. Unrelated data makes Storage.key(0) reachable.
      await a.addInitScript((origin) => {
        if (window !== window.top || location.origin !== origin) return;
        localStorage.setItem("a13-unrelated", "keep");
        sessionStorage.setItem("a13-block-index", "1");
        const key = Storage.prototype.key;
        Storage.prototype.key = function (index) {
          if (this === localStorage && sessionStorage.getItem("a13-block-index")) {
            sessionStorage.setItem("a13-index-failed", "1");
            throw new DOMException("Storage unavailable", "SecurityError");
          }
          return key.call(this, index);
        };
      }, link.origin);
      let deletes = 0,
        downloads = 0,
        saves = 0;
      a.context().on("request", (req) => {
        const path = new URL(req.url()).pathname;
        if (path === "/api/v1/session" && req.method() === "DELETE") deletes++;
        if (path === "/api/v1/call" && req.postDataJSON()?.capability === "notes.save") saves++;
      });
      a.on("download", () => downloads++);
      await login(a, link);
      await expect(editor(a)).toContainText("原件正文");
      expect(await a.evaluate(() => sessionStorage.getItem("a13-index-failed"))).toBe("1");
      if (mode === "本页有未保存稿") {
        await editor(a).click();
        await a.keyboard.press("ControlOrMeta+End");
        await a.keyboard.insertText("甲页内存稿");
        await expect(editor(a)).toContainText("甲页内存稿");
      }
      const exit = a.getByRole("button", { name: "退出登录", exact: true });
      const dialog = a.getByRole("dialog", { name: "退出 Web 工作台？" });
      const confirm = dialog.getByRole("button", { name: "确认退出", exact: true });
      await exit.click();
      await expect(dialog).toContainText("未能确认本机草稿数量");
      await confirm.click();
      await expect(dialog.getByRole("alert")).toContainText("无法保留");
      expect(deletes).toBe(0);
      expect(downloads).toBe(0);
      if (mode === "另一页后写") {
        const b = await a.context().newPage();
        await b.goto(link.origin + link.pathname);
        await expect(editor(b)).toContainText("原件正文");
        await editor(b).click();
        await b.keyboard.press("ControlOrMeta+End");
        await b.keyboard.insertText("乙页独立稿");
        await expect.poll(async () => (await drafts(b))[0]?.note.text).toContain("乙页独立稿");
      }
      await a.evaluate(() => sessionStorage.removeItem("a13-block-index"));
      const before = await drafts(a);
      await dialog.getByRole("button", { name: "取消", exact: true }).click();
      await expect(dialog).toHaveCount(0);
      await expect(editor(a)).toContainText(mode === "本页有未保存稿" ? "甲页内存稿" : "原件正文");
      await exit.click();
      if (mode === "另一页后写") {
        expect(before).toHaveLength(1);
        await expect(dialog).toContainText("未能确认本机草稿数量");
        await expect(dialog.getByRole("radio")).toHaveCount(0);
        await confirm.click();
        await expect(dialog.getByRole("alert")).toContainText("无法保留");
        await expect(editor(a)).toBeAttached();
        expect(deletes).toBe(0);
        expect(await drafts(a)).toEqual(before);
      } else {
        expect(before).toHaveLength(0);
        await expect(dialog).toContainText(mode === "空范围" ? "当前没有尚未保存的草稿" : "草稿 · 1");
        await confirm.click();
        await expect(a.getByLabel("网页访问密钥", { exact: true })).toBeVisible();
        expect(deletes).toBe(1);
        const kept = await drafts(a);
        expect(kept).toHaveLength(mode === "空范围" ? 0 : 1);
        if (mode === "本页有未保存稿") expect(kept[0]!.note.text).toContain("甲页内存稿");
      }
      expect(await a.evaluate(() => localStorage.getItem("a13-unrelated"))).toBe("keep");
      expect(saves).toBe(0);
      expect(downloads).toBe(0);
      expect(readFileSync(join(vault, file), "utf8")).toBe(original);
    }),
  );
}

for (const mode of ["确认前", "等待响应", "保留", "清除"]) {
  test("A13 同一登录双页改写，退出只处理 A 末稿 · " + mode, () =>
    withWeb(async (a, link, vault) => {
      link.pathname = "/notes/" + encodeURIComponent(file);
      let saves = 0,
        downloads = 0;
      a.context().on("request", (req) => {
        if (new URL(req.url()).pathname === "/api/v1/call" && req.postDataJSON()?.capability === "notes.save") saves++;
      });
      a.on("download", () => downloads++);
      await login(a, link);
      await expect(editor(a)).toContainText("原件正文");
      await editor(a).click();
      await a.keyboard.press("ControlOrMeta+End");
      await a.keyboard.insertText("甲页末稿");
      await expect.poll(async () => (await drafts(a))[0]?.note.text).toContain("甲页末稿");
      await a.getByRole("button", { name: "退出登录", exact: true }).click();
      const dialog = a.getByRole("dialog", { name: "退出 Web 工作台？" });
      await expect(dialog).toContainText("草稿 · 1");
      const exporting = mode === "确认前" || mode === "等待响应";
      await dialog
        .getByRole("radio", {
          name: exporting ? "导出草稿后退出" : mode === "保留" ? "保留在此浏览器" : "清除此浏览器中的草稿",
        })
        .check();
      const first = (await drafts(a))[0]!;
      const confirm = dialog.getByRole("button", { name: "确认退出" });
      let release!: () => void;
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      let blocked = false;
      await a.route("**/api/v1/session", async (route) => {
        if (route.request().method() === "DELETE") {
          blocked = true;
          await gate;
        }
        await route.continue();
      });
      const received: Download[] = [];
      a.on("download", (file) => received.push(file));
      try {
        if (mode === "等待响应") {
          await confirm.click();
          await expect.poll(() => blocked).toBe(true);
        }
        const b = await a.context().newPage();
        await b.goto(link.origin + link.pathname);
        await b.getByTestId("note-draft-restore").click();
        await expect(editor(b)).toContainText("甲页末稿");
        await editor(b).click();
        await b.keyboard.press("ControlOrMeta+A");
        await b.keyboard.insertText("乙页新稿");
        await expect
          .poll(async () => (await drafts(a)).map((x) => x.note.text))
          .toEqual([expect.stringContaining("乙页新稿")]);
        const second = (await drafts(a))[0]!;
        expect(second.key).not.toBe(first.key);
        expect(second.note.text).not.toContain("甲页末稿");
        await expect(editor(a)).toContainText("甲页末稿");
        if (mode !== "等待响应") await confirm.click();
        await expect.poll(() => blocked).toBe(true);
        expect(downloads).toBe(0);
        release();
        await expect(a.getByLabel("网页访问密钥", { exact: true })).toBeVisible();
        await expect(b.getByLabel("网页访问密钥", { exact: true })).toBeVisible();
        if (exporting) {
          await expect.poll(() => received.length).toBe(1);
          const entries = JSON.parse(readFileSync(await received[0]!.path(), "utf8"));
          expect(entries).toHaveLength(1);
          expect(entries[0].resource).toBe(file);
          const note = JSON.parse(entries[0].value);
          expect(note).toMatchObject({ text: first.note.text, baseVersion: first.note.baseVersion });
          expect(note.version).not.toBe(first.note.version);
          expect(note.outcome).toBeUndefined();
          expect(note.matchesSubmitted).toBeUndefined();
        }
        const kept = await drafts(a);
        expect(kept).toContainEqual(second);
        expect(kept.filter((x) => x.key !== second.key).map((x) => x.note.text)).toEqual(
          mode === "清除" ? [] : [first.note.text],
        );
        expect(downloads).toBe(Number(exporting));
        expect(saves).toBe(0);
        expect(readFileSync(join(vault, file), "utf8")).toBe(original);
      } finally {
        release();
      }
    }),
  );
}

for (const lost of [false, true])
  test("A13 同代事件日志到期，布局原件一次不可读后手动核实" + (lost ? "未决提交" : "恢复原稿"), () =>
    withWeb(async (a, link) => {
      let pair: { client: WebSocketRoute; server: WebSocketRoute } | undefined;
      let interrupted = false;
      let gap: { epoch: string; seq: number } | undefined;
      let resumed: URL | undefined;
      let verified = false;
      let injected = 0;
      let submits = 0;
      let submittedKey: string | undefined;
      const lookups: Record<string, string>[] = [];
      const verify = a.getByRole("button", { name: "核对已提交布局", exact: true });
      let catalog = false;
      await a.routeWebSocket(/\/ws\/events(?:\?|$)/, (client) => {
        if (interrupted) return client.close();
        const server = client.connectToServer();
        pair = { client, server };
        server.onMessage((message) => {
          const frame = JSON.parse(String(message));
          if (frame.type === "resync" && frame.reason === "history-gap") {
            gap = { epoch: frame.epoch, seq: frame.seq };
            resumed = new URL(client.url());
          }
          client.send(message);
        });
      });
      // Only the proof after the gap may consume the fault. Preserve both real watermarks.
      await a.route("**/api/v1/**", async (route) => {
        const req = route.request();
        const path = new URL(req.url()).pathname;
        const name = path === "/api/v1/call" ? req.postDataJSON()?.capability : undefined;
        if (path === "/api/v1/operations") lookups.push(Object.fromEntries(new URL(req.url()).searchParams));
        if (name === "home.dashboard.update") {
          submits++;
          if (lost) {
            const input = req.postDataJSON();
            expect(input.intentKey).toEqual(expect.any(String));
            expect(input.idempotencyKey).toBe(input.intentKey);
            submittedKey = input.intentKey;
            const response = await route.fetch();
            expect(await response.json()).toMatchObject({ ok: true, data: { source: "stored" } });
            await response.dispose();
            return route.abort("failed");
          }
        }
        if (!gap || injected) return route.continue();
        if (path === "/api/v1/bootstrap") {
          const response = await route.fetch();
          expect(response.ok()).toBe(true);
          verified = true;
          return route.fulfill({ response });
        }
        if (!verified || !(path === "/api/v1/capabilities" || name === "home.dashboard.get")) return route.continue();
        const response = await route.fetch();
        expect(response.headers()["x-huhu-event-epoch"]).toBe(gap.epoch);
        expect(Number(response.headers()["x-huhu-event-seq"])).toBeGreaterThanOrEqual(gap.seq);
        if (path === "/api/v1/capabilities") {
          catalog = true;
          return route.fulfill({ response });
        }
        expect(catalog).toBe(true);
        const result = await response.json();
        expect(result).toMatchObject({ ok: true, data: { writable: true } });
        injected++;
        return route.fulfill({
          response,
          json: { ...result, data: { ...result.data, writable: false, source: "unreadable" } },
        });
      });
      await login(a, link);
      await a.getByTestId("rail-module-home").click();
      await a.getByTestId("home-customize").click();
      const tile = a.locator(".hu-dashboard-tile").first();
      const id = await tile.getAttribute("data-instance-id");
      const original = a.locator('[data-instance-id="' + id + '"]');
      await original.getByRole("checkbox", { name: "隐藏", exact: true }).check();
      await expect(original.getByRole("checkbox", { name: "隐藏", exact: true })).toBeChecked();
      if (lost) {
        await a.getByTestId("home-dashboard-save").click();
        await expect(verify).toBeEnabled();
        expect(submits).toBe(1);
      }
      await expect.poll(() => !!pair).toBe(true);
      interrupted = true;
      await a.context().setOffline(true);
      await pair!.server.close();
      await pair!.client.close();
      // The server retires a journal after the last subscriber has been absent for 1000 ms.
      await new Promise((resolve) => setTimeout(resolve, 1500));
      interrupted = false;
      await a.context().setOffline(false);
      await expect.poll(() => injected).toBe(1);
      expect(resumed!.searchParams.get("epoch")).toBe(gap!.epoch);
      expect(resumed!.searchParams.has("lastSeq")).toBe(true);
      expect(Number(resumed!.searchParams.get("lastSeq"))).toBeLessThan(gap!.seq);
      await expect(verify).toBeEnabled();
      await expect(a.getByTestId("home-dashboard-save")).toHaveCount(0);
      await a.getByTestId("rail-module-settings").click();
      await expect(verify).toBeVisible();
      await verify.click();
      await expect(original.getByRole("checkbox", { name: "隐藏", exact: true })).toBeChecked();
      expect(lookups).toEqual([]);
      if (lost) {
        await expect(a.getByTestId("home-dashboard-save")).toBeDisabled();
        await verify.click();
        await expect(a.getByTestId("home-dashboard")).toContainText("已核对原操作");
        expect(lookups).toEqual([{ capability: "home.dashboard.update", intentKey: submittedKey }]);
        expect(submits).toBe(1);
        await expect(original).toHaveCount(0);
        return;
      }
      await expect(a.getByTestId("home-dashboard-save")).toBeEnabled();
      expect(submits).toBe(0);
      await a.getByRole("button", { name: "取消编辑", exact: true }).click();
    }),
  );
