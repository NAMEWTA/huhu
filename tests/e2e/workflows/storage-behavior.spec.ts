import { createHash } from "node:crypto";
import { existsSync, mkdtempDisposableSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { expect, test, type Request, type Route } from "@playwright/test";
import type { Settings } from "@huhu/contracts";
import { openOwnedApp, openRestartableOwnedApp } from "../helpers/launch.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

const note = "B14实际回读.md";
const term = "b14ordinarywitness";
const original = "# B14 实际存储回读\n\n" + term + "\n";
const fixtureNoteCount = 800;

test("B14 只读资料库可浏览存储设置，不打开路径选择器或提交导入导出", async () => {
  const { app, page, vault, close } = await openOwnedApp({}, (root) => writeFileSync(path.join(root, note), original));
  try {
    await engineReady(page);
    expect(
      await page.evaluate((location) => window.huhuHost.vault.open(location, { kind: "open", readOnly: true }), vault),
    ).toMatchObject({ ok: true });
    await page.reload();
    await engineReady(page);
    expect(await call(page, "vault.info", {})).toMatchObject({ readOnly: true });
    const pickers = await app.evaluateHandle(({ dialog }) => {
      const calls: string[] = [];
      dialog.showSaveDialog = async () => {
        calls.push("save");
        return { canceled: true, filePath: "" };
      };
      dialog.showOpenDialog = async () => {
        calls.push("open");
        return { canceled: true, filePaths: [] };
      };
      return calls;
    });
    const writes: string[] = [];
    page.on("request", (request) => {
      if (request.method() !== "POST" || !request.url().endsWith("/api/v1/call")) return;
      const capability = request.postDataJSON()?.capability;
      if (["vault.importPackage", "vault.exportPackage", "settings.update"].includes(capability))
        writes.push(capability);
    });
    await page.locator('[data-region="rail"]').getByRole("button", { name: "设置", exact: true }).click();
    await page.getByTestId("settings-nav-data").click();
    const storage = page.getByTestId("settings-storage");
    await storage.getByRole("tab", { name: "导出与迁移", exact: true }).click();
    await expect(storage.getByText(/资料库为只读/)).toBeVisible();
    const choose = storage.getByRole("button", { name: "选择…", exact: true });
    await expect(choose).toHaveCount(2);
    for (const action of [
      storage.getByTestId("storage-export"),
      storage.getByTestId("storage-import"),
      storage.getByRole("switch", { name: "关闭前提示导出数据包" }),
      choose.first(),
      choose.last(),
    ]) {
      await expect(action).toBeDisabled();
      await action.evaluate((node: HTMLElement) => node.click());
    }
    await expect(storage.getByTestId("storage-import-zip")).toBeDisabled();
    await expect(storage.getByTestId("storage-import-target")).toBeDisabled();
    await storage.getByRole("tab", { name: "索引与恢复" }).click();
    await expect(storage.getByTestId("storage-counts")).toBeVisible();
    expect(await pickers.jsonValue()).toEqual([]);
    await pickers.dispose();
    expect(writes).toEqual([]);
    expect(readFileSync(path.join(vault, note), "utf8")).toBe(original);
  } finally {
    await close();
  }
});

test("B14 关闭前备份开关在两次独立进程重开后控制切库确认", async () => {
  test.setTimeout(120_000);
  const fixture = await openRestartableOwnedApp({}, (root) => writeFileSync(path.join(root, note), original));
  let { app, page } = fixture;
  const storage = () => page.getByTestId("settings-storage");
  const prompt = () => storage().getByRole("switch", { name: "关闭前提示导出数据包" });
  const open = async () => {
    await engineReady(page);
    await page.locator('[data-region="rail"]').getByRole("button", { name: "设置", exact: true }).click();
    await page.getByTestId("settings-nav-data").click();
    await storage().getByRole("tab", { name: "导出与迁移", exact: true }).click();
    await expect(prompt()).toBeEnabled();
  };
  const verify = async (expected: boolean) => {
    await expect(prompt()).toHaveAttribute("aria-checked", String(expected));
    await expect(prompt()).toBeEnabled();
    const current = await call<Settings>(page, "settings.get", {});
    expect(current.storage.promptBackupBeforeClose).toBe(expected);
    const disk = JSON.parse(readFileSync(path.join(fixture.vault, ".huhu/settings.json"), "utf8")) as Settings;
    expect(disk.storage.promptBackupBeforeClose).toBe(expected);
    expect(readFileSync(path.join(fixture.vault, note), "utf8")).toBe(original);
  };
  try {
    await open();
    // A fresh Vault has effective defaults before the first settings file exists.
    await expect(prompt()).toHaveAttribute("aria-checked", "false");
    expect((await call<Settings>(page, "settings.get", {})).storage.promptBackupBeforeClose).toBe(false);
    for (const enabled of [true, false]) {
      await prompt().click();
      await verify(enabled);
      const previous = app.process();
      await fixture.park();
      expect(previous.exitCode !== null || previous.signalCode !== null).toBe(true);
      ({ app, page } = await fixture.reopen());
      expect(app.process()).not.toBe(previous);
      await open();
      await verify(enabled);
      await page.getByTestId("settings-nav-vault").click();
      await page.getByTestId("svault-switch").click();
      const dialog = page.getByTestId("svault-switch-dialog");
      const confirm = dialog.getByTestId("svault-switch-confirm");
      if (!enabled) {
        // With no pending operations or edits, switching goes directly to the launcher.
        await expect(page.getByTestId("vault-launch")).toBeVisible({ timeout: 20000 });
        await expect(dialog).toHaveCount(0);
        expect(readFileSync(path.join(fixture.vault, note), "utf8")).toBe(original);
      } else {
        await expect(dialog.getByTestId("svault-backup")).toBeVisible();
        await expect(confirm).toBeDisabled();
        await dialog.getByRole("button", { name: "取消", exact: true }).click();
        await expect(dialog).toBeHidden();
        await page.getByTestId("settings-nav-data").click();
        await storage().getByRole("tab", { name: "导出与迁移", exact: true }).click();
        await verify(true);
      }
    }
  } finally {
    await fixture.close();
  }
});

// Complementary behavior only: the existing storage-layout spec still owns
// the four-pane geometry and is not copied or weakened here. A genuine cancel
// must win against the real index; a quick completion is a failed witness,
// not a simulated cancelled response.
test("B14 存储实际回执：索引取消与重试、清除确认、数据包同名拒绝、提示开关重开", async () => {
  test.setTimeout(180_000);
  using output = mkdtempDisposableSync(path.join(tmpdir(), "b14-out-"));
  const { app, page, vault, close } = await openOwnedApp({}, (root) => {
    writeFileSync(path.join(root, note), original);
    // Enough ordinary, bounded Markdown to exercise the actual cooperative
    // index loop. No injected sleeps, worker pauses or fabricated success.
    for (let i = 0; i < fixtureNoteCount; i++) {
      writeFileSync(
        path.join(root, `sample-${i}.md`),
        `# 普通合成笔记 ${i}\n\n` + "只用于储存索引正常旅程。\n".repeat(64),
      );
    }
  });
  const storage = page.getByTestId("settings-storage");
  const prompt = () => storage.getByRole("switch", { name: "关闭前提示导出数据包" });
  const setting = () => call<Settings>(page, "settings.get", {});
  const diskPrompt = () =>
    (JSON.parse(readFileSync(path.join(vault, ".huhu/settings.json"), "utf8")) as Settings).storage
      .promptBackupBeforeClose;
  const hasNote = async () =>
    (await call<{ hits: { path: string }[] }>(page, "vault.search", { query: term })).hits.some((x) => x.path === note);
  const openStorage = async () => {
    await page.locator('[data-region="rail"]').getByRole("button", { name: "设置", exact: true }).click();
    await page.getByTestId("settings-nav-data").click();
    await expect(storage).toBeVisible();
  };
  const select = (name: string) => storage.getByRole("tab", { name, exact: true }).click();
  let promptChanged = false;
  const failures: unknown[] = [];
  try {
    await engineReady(page);
    await expect.poll(hasNote, { timeout: 30_000 }).toBe(true);
    await openStorage();
    await select("索引与恢复");
    await expect(storage.getByTestId("storage-pending-ops")).toContainText("没有未完成的操作");
    const rebuild = storage.getByTestId("storage-reindex");
    const rebuilt = storage.getByTestId("storage-reindex-msg");
    const counts = storage.getByTestId("storage-counts");
    await expect(counts).toContainText("篇笔记已建立索引");

    // Exercise a real UI transport failure only; never claim this is a failed
    // database rebuild. The subsequent requests go to the real engine.
    let refused = 0;
    const rejectRebuild = async (route: Route) => {
      if (route.request().method() === "POST" && route.request().postDataJSON()?.capability === "vault.reindex") {
        refused++;
        await route.abort("failed");
      } else await route.continue();
    };
    await page.route("**/api/v1/call", rejectRebuild);
    try {
      await rebuild.click();
      await expect(rebuilt).toHaveAttribute("role", "alert");
      await expect.poll(() => refused).toBeGreaterThan(0);
      await expect(rebuild).toBeEnabled();
      expect(await hasNote()).toBe(true);
    } finally {
      await page.unroute("**/api/v1/call", rejectRebuild);
    }

    // Normal real UI handoff to the engine. A fast rebuild that ends before
    // the Cancel click does not satisfy this journey.
    await rebuild.click();
    await storage.getByTestId("storage-reindex-cancel").click();
    await expect(rebuilt).toHaveText("已取消重建，原来的索引继续使用", { timeout: 30_000 });
    expect(await hasNote()).toBe(true);
    expect(readFileSync(path.join(vault, note), "utf8")).toBe(original);

    const clear = storage.getByTestId("storage-index-clear");
    await clear.click();
    const dialog = page.getByRole("dialog", { name: "清除搜索索引？", exact: true });
    const cancel = dialog.getByRole("button", { name: "取消", exact: true });
    await expect(cancel).toBeFocused();
    await cancel.click();
    await expect(dialog).toBeHidden();
    expect(await hasNote()).toBe(true);
    await clear.click();
    const confirm = dialog.getByRole("button", { name: "确认清除", exact: true });
    // Hold a real competing writer on this fixture only. The failed clear
    // must retain the live index, the persisted rows and the user's files.
    const database = path.join(vault, ".huhu/cache/search.sqlite");
    expect(existsSync(database)).toBe(true);
    const blocker = new DatabaseSync(database);
    try {
      blocker.exec("BEGIN IMMEDIATE");
      const rows = () => blocker.prepare("SELECT count(*) AS n FROM corpus").get()!.n;
      const before = rows();
      expect(before).toBeGreaterThan(0);
      await confirm.click();
      await expect(dialog.getByRole("alert")).toBeVisible({ timeout: 20000 });
      await expect(confirm).toBeEnabled();
      expect(rows()).toBe(before);
      expect(await hasNote()).toBe(true);
      expect(readFileSync(path.join(vault, note), "utf8")).toBe(original);
    } finally {
      blocker.close();
    }
    await confirm.click();
    await expect(dialog).toBeHidden();
    await expect(rebuilt).toContainText("已清除搜索索引");
    expect(await hasNote()).toBe(false);
    // Clear removes searchable content, not the path/metadata counts or source.
    expect(readFileSync(path.join(vault, note), "utf8")).toBe(original);
    await rebuild.click();
    await expect(rebuilt).toHaveText("索引已重建", { timeout: 30_000 });
    await expect.poll(hasNote).toBe(true);

    await select("导出与迁移");
    const zip = path.join(output.path, "B14备份.zip");
    await app.evaluate(({ dialog }, destination) => {
      dialog.showSaveDialog = async () => ({ canceled: false, filePath: destination });
    }, zip);
    await storage.getByTestId("storage-export").click();
    await expect(storage.getByTestId("storage-export-result")).toBeVisible({ timeout: 30_000 });
    await expect(storage.getByTestId("export-path")).toHaveText(zip);
    const archiveSHA = createHash("sha256").update(readFileSync(zip)).digest("hex");
    await expect(storage.getByTestId("export-sha")).toHaveText(archiveSHA);
    const target = path.join(output.path, "同一恢复名");
    await storage.getByTestId("storage-import-zip").fill(zip);
    await storage.getByTestId("storage-import-target").fill(target);
    const isImport = (request: Request) =>
      request.method() === "POST" &&
      request.url().endsWith("/api/v1/call") &&
      request.postDataJSON()?.capability === "vault.importPackage";
    const imports: Request[] = [];
    const recordImport = (request: Request) => {
      if (isImport(request)) imports.push(request);
    };
    page.on("request", recordImport);
    const importOnce = async () => {
      const [reply] = await Promise.all([
        page.waitForResponse((response) => isImport(response.request()), { timeout: 30_000 }),
        storage.getByTestId("storage-import").click(),
      ]);
      const body = reply.request().postDataJSON();
      expect(body.input).toEqual({ zipPath: zip, targetDir: target });
      expect(body.intentKey).toEqual(expect.stringMatching(/\S/));
      expect(body.idempotencyKey).toBe(body.intentKey);
      return reply.json();
    };
    expect(await importOnce()).toMatchObject({ ok: true, data: { targetDir: target } });
    await expect(storage.getByTestId("storage-import-result")).toContainText("已导入", { timeout: 30_000 });
    expect(existsSync(path.join(target, ".huhu/vault.json"))).toBe(true);
    expect(readFileSync(path.join(target, note), "utf8")).toBe(original);
    const sentinel = path.join(target, "本次合成恢复目标需保留.txt");
    writeFileSync(sentinel, "同名拒绝后仍应存在\n");
    const message = "数据包无效：目标目录必须为空";
    expect(await importOnce()).toMatchObject({ ok: false, error: { code: "INVALID_INPUT", message } });
    await expect(storage.getByTestId("storage-import-msg")).toHaveAttribute("role", "alert", { timeout: 20_000 });
    await expect(storage.getByTestId("storage-import-msg")).toHaveText(message);
    await expect(storage.getByTestId("storage-import-result")).toHaveCount(0);
    await expect(storage.getByTestId("storage-import")).toBeEnabled();
    expect(readFileSync(sentinel, "utf8")).toBe("同名拒绝后仍应存在\n");
    expect(readFileSync(path.join(target, note), "utf8")).toBe(original);
    expect(createHash("sha256").update(readFileSync(zip)).digest("hex")).toBe(archiveSHA);

    await expect(prompt()).toHaveAttribute("aria-checked", "false");
    await prompt().click();
    promptChanged = true;
    await expect(prompt()).toHaveAttribute("aria-checked", "true");
    await expect(prompt()).toBeEnabled();
    expect((await setting()).storage.promptBackupBeforeClose).toBe(true);
    expect(diskPrompt()).toBe(true);
    // Reopen the actual settings section and read the current engine and
    // durable file. This is not evidence of an application-process restart.
    await page.getByTestId("settings-nav-vault").click();
    await page.getByTestId("settings-nav-data").click();
    await select("导出与迁移");
    await expect(prompt()).toHaveAttribute("aria-checked", "true");
    expect((await setting()).storage.promptBackupBeforeClose).toBe(true);
    await prompt().click();
    await expect(prompt()).toHaveAttribute("aria-checked", "false");
    await expect(prompt()).toBeEnabled();
    expect((await setting()).storage.promptBackupBeforeClose).toBe(false);
    expect(diskPrompt()).toBe(false);
    promptChanged = false;
    page.off("request", recordImport);
    expect(imports).toHaveLength(2);
    expect(new Set(imports.map((request) => request.postDataJSON().intentKey)).size).toBe(2);
    expect(readFileSync(path.join(vault, note), "utf8")).toBe(original);
  } catch (error) {
    failures.push(error);
  } finally {
    // Only restore our own synthetic prompt via its real UI, when the actual
    // setting confirms it is enabled. Never bypass a backup confirmation.
    if (promptChanged) {
      try {
        await openStorage();
        await select("导出与迁移");
        await expect(prompt()).toBeEnabled({ timeout: 10_000 });
        if ((await setting()).storage.promptBackupBeforeClose) {
          await expect(prompt()).toHaveAttribute("aria-checked", "true");
          await prompt().click();
          await expect(prompt()).toHaveAttribute("aria-checked", "false");
          await expect(prompt()).toBeEnabled();
          expect((await setting()).storage.promptBackupBeforeClose).toBe(false);
        }
      } catch (error) {
        failures.push(error);
      }
    }
    try {
      await close();
    } catch (error) {
      failures.push(error);
    }
  }
  if (failures.length > 1) throw new AggregateError(failures, "B14 夹具原旅程和清退");
  if (failures.length) throw failures[0];
});
