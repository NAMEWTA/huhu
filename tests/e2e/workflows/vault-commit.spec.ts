import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { chromium, expect, test, type Browser, type ElectronApplication, type Page } from "@playwright/test";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { CapabilityResult, SystemDeletionResult, TaskDto } from "../../../packages/contracts/src/index.js";
import { openApp } from "../helpers/launch.js";
import { treeItem, treeMenu, treeSettled } from "../helpers/tree.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

async function withWorkbench(
  run: (desktop: Page, web: Page, vault: string) => Promise<void>,
  prepare?: (app: ElectronApplication) => Promise<void>,
) {
  const desktop = await openApp();
  let browser: Browser | undefined;
  try {
    await engineReady(desktop.page);
    await prepare?.(desktop.app);
    const access = await createWebAccess(desktop.page, await startLocalHost(desktop.page), "Vault 提交");
    browser = await chromium.launch({ headless: true });
    const web = await browser.newPage();
    await connectWebWorkbench(web, access.link);
    await expect(web.getByTestId("home-dashboard")).toBeVisible();
    await run(desktop.page, web, desktop.vault);
  } finally {
    try {
      await browser?.close();
    } finally {
      await desktop.close();
    }
  }
}

function invoke<T>(page: Page, capability: string, input: unknown): Promise<CapabilityResult<T>> {
  return page.evaluate(
    async ({ capability, input }) => {
      const host = typeof window.huhuHost === "undefined" ? undefined : await window.huhuHost.engine();
      const headers = new Headers({ "content-type": "application/json" });
      if (host) headers.set("authorization", `Bearer ${host.host.token}`);
      const requestId = crypto.randomUUID();
      const result = await fetch(`${host?.baseUrl ?? location.origin}/api/v1/call`, {
        method: "POST",
        headers,
        body: JSON.stringify({ capability, input, requestId, idempotencyKey: requestId }),
      });
      return result.json();
    },
    { capability, input },
  );
}

const versionOf = (text: Buffer) => createHash("sha256").update(text).digest("hex").slice(0, 16);

test("F01 桌面保存与独立 Web 改名竞争同一旧版本，只提交一个结果", async () => {
  await withWorkbench(async (desktop, web, vault) => {
    const task = await call<TaskDto>(desktop, "tasks.create", { title: "Commit Original", body: "原正文" });
    const source = path.join(vault, task.path);
    const moved = path.join(vault, ".huhu/tasks/items", `Commit Renamed--${task.id}.md`);
    // 任务由任务模块写入。通用笔记保存不能覆盖受保护的任务文件，也不能充当竞争中的一次合法写入。
    const original = readFileSync(source, "utf8");
    expect(
      await invoke(desktop, "notes.save", {
        path: task.path,
        text: original.replace("原正文", "绕过任务保存"),
        expectedVersion: task.version,
      }),
    ).toMatchObject({ ok: false, error: { code: "PERMISSION_DENIED" } });
    expect(readFileSync(source, "utf8")).toBe(original);
    const [saved, renamed] = await Promise.all([
      invoke<TaskDto>(desktop, "tasks.update", {
        id: task.id,
        patch: { body: "桌面已保存" },
        expectedVersion: task.version,
      }),
      invoke<TaskDto>(web, "tasks.update", {
        id: task.id,
        expectedVersion: task.version,
        patch: { title: "Commit Renamed" },
      }),
    ]);
    expect(Number(saved.ok) + Number(renamed.ok)).toBe(1);
    if (saved.ok) {
      expect(renamed).toMatchObject({ ok: false, error: { code: "VERSION_CONFLICT" } });
      const bytes = readFileSync(source);
      expect(bytes.toString("utf8")).toContain("桌面已保存");
      expect(bytes.toString("utf8")).not.toContain("原正文");
      expect(existsSync(moved)).toBe(false);
      expect(saved.data.version).toBe(versionOf(bytes));
      expect(await invoke(web, "tasks.read", { id: task.id })).toMatchObject({
        ok: true,
        data: { id: task.id, title: task.title, path: task.path, version: saved.data.version, body: "桌面已保存" },
      });
    } else if (renamed.ok) {
      expect(["NOT_FOUND", "VERSION_CONFLICT"]).toContain(saved.error.code);
      expect(existsSync(source)).toBe(false);
      expect(renamed.data.version).toBe(versionOf(readFileSync(moved)));
      expect(await call(desktop, "tasks.read", { id: task.id })).toMatchObject({
        id: task.id,
        title: "Commit Renamed",
        path: renamed.data.path,
        version: renamed.data.version,
        body: task.body,
      });
    }
  });
});

test("F03 桌面与独立 Web 改名均保留异常目标，清除冲突后保留原任务身份", async () => {
  await withWorkbench(async (desktop, web, vault) => {
    const task = await call<TaskDto>(desktop, "tasks.create", { title: "Rename Original", body: "原正文" });
    const target = `.huhu/tasks/items/Rename Target--${task.id}.md`;
    const source = path.join(vault, task.path);
    const destination = path.join(vault, target);
    const original = readFileSync(source);
    const placeholder = Buffer.from("---\nvalue: [\n---\n外部文件\n");
    writeFileSync(destination, placeholder, { flag: "wx" });
    const request = { id: task.id, expectedVersion: task.version, patch: { title: "Rename Target" } };
    for (const surface of [desktop, web]) {
      expect(await invoke(surface, "tasks.update", request)).toMatchObject({
        ok: false,
        error: { code: "NAME_CONFLICT", details: { path: target } },
      });
      expect(readFileSync(source)).toEqual(original);
      expect(readFileSync(destination)).toEqual(placeholder);
    }
    rmSync(destination);
    const renamed = await invoke<TaskDto>(web, "tasks.update", request);
    expect(renamed).toMatchObject({
      ok: true,
      data: { id: task.id, path: target, body: task.body, version: versionOf(readFileSync(destination)) },
    });
    expect(existsSync(source)).toBe(false);
    expect(await call(desktop, "tasks.read", { id: task.id })).toMatchObject({ id: task.id, path: target });
  });
});

test("F04 获邀 Web 在系统拒收后可取消，按同一修订确认才永久删除", async () => {
  await withWorkbench(
    async (_desktop, web, vault) => {
      const name = "确认后才删除.md";
      const file = path.join(vault, name);
      writeFileSync(file, "原件\n");
      await web.getByRole("button", { name: "知识库", exact: true }).first().click();
      await treeSettled(web);
      const row = treeItem(web, name);
      await treeMenu(web, row, /删除|移到/);
      const dialog = web.getByTestId("notes-delete-dialog");
      const confirmPermanent = async () => {
        await dialog.getByTestId("notes-delete-confirm").click();
        await expect(dialog).toHaveAccessibleName("永久删除？");
        await expect(dialog.getByRole("alert")).toHaveText("回收站不可用。此操作无法撤销。");
        await expect(dialog.getByRole("group", { name: "删除对象" })).toHaveText(name);
      };
      await confirmPermanent();
      await expect(dialog.getByRole("button", { name: "取消" })).toBeFocused();
      await dialog.getByRole("button", { name: "取消" }).click();
      await expect(dialog).toBeHidden();
      expect(readFileSync(file, "utf8")).toBe("原件\n");

      const first = await invoke<SystemDeletionResult>(web, "notes.delete", { path: name });
      if (!first.ok || first.data.status !== "confirm-permanent") throw new Error("系统拒收确认缺失");
      const confirmation = { token: first.data.token, revision: first.data.revision };
      writeFileSync(file, "外部改动\n");
      expect(await invoke(web, "notes.delete", { path: name, confirmation })).toMatchObject({
        ok: false,
        error: { code: "VERSION_CONFLICT" },
      });
      expect(readFileSync(file, "utf8")).toBe("外部改动\n");

      await treeMenu(web, row, /删除|移到/);
      await confirmPermanent();
      await dialog.getByRole("button", { name: "永久删除", exact: true }).click();
      await expect(dialog).toBeHidden();
      await expect(row).toHaveCount(0);
      expect(existsSync(file)).toBe(false);
    },
    async (app) => {
      await app.evaluate(({ shell }) => {
        shell.trashItem = async () => {
          throw new Error("fixture refuses trash");
        };
      });
    },
  );
});
