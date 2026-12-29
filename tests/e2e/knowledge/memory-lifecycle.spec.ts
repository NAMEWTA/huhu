import { expect, test } from "@playwright/test";
import { existsSync, mkdtempSync, readFileSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { KnowledgeCapabilityOutput } from "@huhu/contracts";
import { openApp, rmTree, stubSystemTrash } from "../helpers/launch.js";
import { treeItem, treeSettled } from "../helpers/tree.js";
import { call, engineReady } from "./session-slow-bridge.js";

test("遗忘清理完成时磁盘上的普通记忆草稿已经移除", async () => {
  const { page, vault, close } = await openApp();
  try {
    await engineReady(page);
    const marker = "手动保存草稿 578ac2";
    const saved = await call<KnowledgeCapabilityOutput<"memory.remember">>(page, "memory.remember", {
      statement: marker,
      type: "fact",
      scope: {},
    });
    const item = await call<KnowledgeCapabilityOutput<"knowledge.read">>(page, "knowledge.read", { ref: saved.ref });
    const note = await call<{ version: string }>(page, "notes.read", { path: item.path });
    await call(page, "notes.draft.save", { path: item.path, text: marker + " 编辑中", baseVersion: note.version });
    const folder = path.join(vault, ".huhu", "drafts");
    const draft = readdirSync(folder).find((name) => readFileSync(path.join(folder, name), "utf8").includes(marker));
    expect(draft).toBeDefined();
    const preview = await call<KnowledgeCapabilityOutput<"memory.forget">>(page, "memory.forget", {
      mode: "preview",
      ref: item.ref,
    });
    expect(preview.cleanup).toContainEqual(expect.objectContaining({ kind: "snapshot", state: "pending" }));
    expect(existsSync(path.join(folder, draft!))).toBe(true);
    const receipt = await call<KnowledgeCapabilityOutput<"memory.forget">>(page, "memory.forget", {
      mode: "apply",
      ref: item.ref,
      expectedRevision: item.revision,
    });
    if (receipt.mode !== "apply") throw new Error("缺少清理回执");
    await expect
      .poll(
        async () =>
          (
            await call<KnowledgeCapabilityOutput<"memory.cleanup.read">>(page, "memory.cleanup.read", {
              cleanupId: receipt.cleanupId,
            })
          ).cleanup,
        { timeout: 15_000 },
      )
      .toContainEqual(expect.objectContaining({ kind: "snapshot", state: "cleared" }));
    expect(existsSync(path.join(folder, draft!))).toBe(false);
  } finally {
    await close();
  }
});

test("M8 回收站还原不会复活已遗忘的记忆，无关笔记仍可还原", async () => {
  const dataHome = mkdtempSync(path.join(tmpdir(), "huhu-m8-xdg-"));
  const original = "无关笔记.md";
  const marker = "回收站还原唯一标记 77ce0729";
  try {
    const { app, page, vault, close } = await openApp({ XDG_DATA_HOME: dataHome }, (root) => {
      writeFileSync(path.join(root, original), "# 无关笔记\n独立证据");
    });
    try {
      await engineReady(page);
      const saved = await call<KnowledgeCapabilityOutput<"memory.remember">>(page, "memory.remember", {
        statement: marker,
        scope: {},
        type: "fact",
      });
      const item = await call<KnowledgeCapabilityOutput<"knowledge.read">>(page, "knowledge.read", { ref: saved.ref });
      await page.getByRole("button", { name: "知识库", exact: true }).first().click();
      const views = page.getByRole("tablist", { name: "知识库视图" });
      await views.getByRole("tab", { name: "记忆", exact: true }).click();
      const row = page.getByRole("row").filter({ hasText: marker });
      await row.click();
      await page.getByRole("button", { name: "遗忘…", exact: true }).click();
      const confirm = page.getByRole("dialog", { name: "遗忘记忆" });
      await expect(confirm.getByRole("button", { name: "取消" })).toBeFocused();
      await expect(confirm.getByRole("button", { name: "确认遗忘" })).toBeEnabled();
      await expect(confirm.getByRole("heading", { name: "立即失效" })).toBeVisible();
      await expect(confirm.getByRole("table", { name: "清理范围" })).toBeVisible();
      await confirm.getByRole("button", { name: "取消" }).click();
      await page.getByRole("button", { name: "返回文档", exact: true }).click();
      await treeSettled(page);
      const trash = path.join(dataHome, "Trash", "files");
      if (process.platform !== "linux") await stubSystemTrash(app, trash);
      await call(page, "notes.delete", { path: item.path });
      const originalManaged = path.join(trash, path.basename(item.path!));
      expect(readFileSync(originalManaged, "utf8")).toContain(marker);
      const forgotten = await call<KnowledgeCapabilityOutput<"memory.forget">>(page, "memory.forget", {
        mode: "apply",
        ref: item.ref,
        expectedRevision: item.revision,
      });
      expect(forgotten).toMatchObject({ mode: "apply", deletionEpoch: 1 });
      await call(page, "notes.delete", { path: original });
      expect(existsSync(path.join(vault, original))).toBe(false);
      renameSync(originalManaged, path.join(vault, item.path!));
      renameSync(path.join(trash, original), path.join(vault, original));
      await treeSettled(page);
      await expect(treeItem(page, original)).toBeVisible();
      expect(await call(page, "notes.read", { path: original })).toMatchObject({ text: "# 无关笔记\n独立证据" });
      await expect(treeItem(page, path.basename(item.path!))).toHaveCount(0);
      await expect
        .poll(() => call<KnowledgeCapabilityOutput<"knowledge.search">>(page, "knowledge.search", { query: marker }))
        .toMatchObject({ hits: [] });
      await expect(call(page, "notes.read", { path: item.path })).rejects.toThrow("NOT_FOUND");
      await page.getByRole("tablist", { name: "知识库视图" }).getByRole("tab", { name: "记忆", exact: true }).click();
      await page.getByRole("switch", { name: "显示已遗忘" }).click();
      const record = page.getByRole("region", { name: "遗忘记录" });
      await expect(record.getByRole("status").filter({ hasText: "已阻止继续读取" })).toBeVisible();
      await expect(record).not.toContainText("删除代次");
      await expect(page.getByText(/外部备份、已发送内容与第三方日志/)).toBeVisible();
    } finally {
      await close();
    }
  } finally {
    rmTree(dataHome);
  }
});
