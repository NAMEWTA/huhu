import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import type { KnowledgeCapabilityOutput } from "../../../packages/contracts/src/knowledge-capabilities.js";
import { generatedBlocks, type WikiPages } from "../../../plugins/notes/src/shared/wiki.js";
import { wikiModel } from "../../../plugins/notes/test/fixtures/wiki-model.js";
import { openApp } from "../helpers/launch.js";
import { call, engineReady } from "./session-slow-bridge.js";
import { waitForWikiBuild } from "./wiki-build.js";

test("M09a Wiki 构建可查看准确来源并保留并发编辑草稿，知识生成不占用自建目录", async () => {
  test.setTimeout(90_000);
  const body = "---\ncategory: acceptance\n---\n铜湾目前开放。\n";
  const provider = await wikiModel();
  const desktop = await openApp({}, (vault) => {
    for (const name of ["Wiki", "Evidence", "SkillDrafts"]) {
      mkdirSync(path.join(vault, name));
      writeFileSync(path.join(vault, name, "用户文件.json"), "{}");
    }
    writeFileSync(path.join(vault, "铜湾.md"), body);
    writeFileSync(path.join(vault, "南港.txt"), "南港目前开放。\n");
    writeFileSync(path.join(vault, "星桥.md"), "星桥目前开放。\n");
  });
  const { page, vault } = desktop;
  try {
    await engineReady(page);
    const sources: KnowledgeCapabilityOutput<"knowledge.sources.configure">[] = [];
    for (const rel of ["铜湾.md", "南港.txt", "星桥.md"]) {
      sources.push(
        await call<KnowledgeCapabilityOutput<"knowledge.sources.configure">>(
          page,
          "knowledge.sources.configure",
          {
            registration: { kind: "vault", path: rel },
            expectedRevision: "r0",
            permissions: { model: true, wiki: true, recall: true, evidence: true },
          },
          "m09a-source-" + sources.length,
        ),
      );
    }
    await call(page, "knowledge.model.configure", {
      endpoint: provider.endpoint,
      model: "wiki-fixture",
      enabled: true,
      expectedRevision: null,
    });
    await call(page, "settings.update", { patch: { editor: { autosave: false } } });
    await page.getByRole("button", { name: "知识库", exact: true }).first().click();
    const notes = page.getByTestId("notes-module");
    // 立即更新按钮先于首次状态读取出现，先确认本次测试从未发布的集合开始。
    const [firstStatus] = await Promise.all([
      page.waitForResponse((response) => {
        const request = response.request();
        return (
          request.method() === "POST" &&
          new URL(request.url()).pathname === "/api/v1/call" &&
          request.postDataJSON()?.capability === "wiki.status"
        );
      }),
      notes.getByRole("tablist", { name: "知识库视图" }).getByRole("tab", { name: /^Wiki/ }).click(),
    ]);
    const wiki = page.getByRole("tabpanel", { name: "Wiki", exact: true });
    expect(await firstStatus.json()).toMatchObject({ ok: true, data: { latestAttempt: null, lastSuccessful: null } });
    await expect(wiki.getByTestId("wiki-empty")).toContainText("尚未发布 Wiki");
    await wiki.getByRole("button", { name: "立即更新" }).click();
    await expect(wiki.getByRole("heading", { name: "构建状态" })).toBeVisible();
    await expect(wiki.getByText("已安排 Wiki 构建。", { exact: true })).toBeVisible();
    await waitForWikiBuild(page, 3);
    for (const name of ["Wiki", "Evidence", "SkillDrafts"]) {
      expect(readdirSync(path.join(vault, name))).toEqual(["用户文件.json"]);
      expect(readFileSync(path.join(vault, name, "用户文件.json"), "utf8")).toBe("{}");
    }
    expect(readdirSync(path.join(vault, ".huhu", "knowledge", "evidence")).length).toBeGreaterThan(0);
    const directory = wiki.getByRole("navigation", { name: "Wiki 目录" });
    const publish = wiki.getByRole("list", { name: "构建阶段" }).getByRole("listitem").last();
    await expect(publish).toContainText("Validate / Publish");
    const build = await call<KnowledgeCapabilityOutput<"wiki.status">>(page, "wiki.status", {});
    await expect(publish).toContainText("完成");
    await expect(wiki.getByRole("button", { name: "立即更新" })).toBeEnabled();
    await expect(wiki).not.toContainText(/模型用量|技术详情/);
    await expect(wiki).not.toContainText(build.latestAttempt!.occurrenceId);
    await directory.getByRole("button", { name: "总览" }).click();
    await expect(wiki.getByRole("heading", { name: "Wiki 首页" })).toBeVisible();
    await directory.getByRole("button", { name: "铜湾", exact: true }).click();
    const article = wiki.getByRole("article", { name: "铜湾", exact: true });
    await expect(article).toContainText("Current picture");
    await article
      .getByRole("button", { name: /打开来源 1/ })
      .first()
      .click();
    const sidebar = page.getByRole("dialog", { name: "引用来源" });
    await expect(sidebar.getByText("铜湾目前开放。", { exact: true })).toBeVisible();
    const original = await call<KnowledgeCapabilityOutput<"knowledge.sources.list">>(page, "knowledge.sources.list", {
      path: "铜湾.md",
    });
    expect(original.sources).toMatchObject([
      { sourceId: sources[0]!.sourceId, sourceRevision: expect.stringMatching(/^r-/) },
    ]);
    await expect(sidebar.getByText(`引用修订 ${original.sources[0]!.sourceRevision}`, { exact: true })).toBeVisible();
    await expect(sidebar.getByTestId("readonly-property-panel")).toBeVisible();
    const fullText = sidebar.locator("pre");
    await expect(fullText).toHaveCount(0);
    await sidebar.getByRole("button", { name: "读取原文修订" }).click();
    await expect(fullText).toHaveText(body);
    await sidebar.getByRole("button", { name: "关闭来源", exact: true }).click();
    await expect(sidebar).toBeHidden();
    const catalog = await call<WikiPages>(page, "wiki.pages", { sourceId: sources[0]!.sourceId });
    const rel = catalog.pages.find(({ title }) => title === "铜湾")!.path;
    expect(rel).toMatch(/^\.huhu\/knowledge\/wiki\//u);
    await article.getByRole("button", { name: "打开笔记编辑" }).click();
    await expect(notes.getByTestId("document-tabs").getByRole("tab", { selected: true })).toHaveAttribute("title", rel);
    const editor = notes.getByTestId("markdown-editor").locator(".ProseMirror");
    await expect(editor).toBeVisible();
    await editor.click();
    await page.keyboard.press("ControlOrMeta+End");
    await page.keyboard.press("Enter");
    await page.keyboard.insertText("尚未保存的人工草稿");
    await expect(editor.getByText("尚未保存的人工草稿")).toBeVisible();
    await expect(notes.getByTestId("save-state")).toHaveText("未保存修改");

    const read = await call<{ version: string }>(page, "notes.read", { path: "铜湾.md" });
    await call(page, "notes.save", {
      path: "铜湾.md",
      expectedVersion: read.version,
      text: body.replace("目前开放", "已经关闭"),
    });
    const search = (query: string) =>
      call<KnowledgeCapabilityOutput<"knowledge.search">>(page, "knowledge.search", { view: "auto", query });
    expect((await search("铜湾")).hits).toEqual([]);
    const independent = await search("南港");
    expect(independent).toMatchObject({
      hits: [{ title: "南港", freshness: { state: "current" } }],
      coverage: { state: "partial", reason: "pending_sources" },
    });
    expect(await call(page, "knowledge.read", { ref: independent.hits[0]!.ref })).toMatchObject({
      content: expect.stringContaining("南港目前开放。"),
    });
    const scope = await call<KnowledgeCapabilityOutput<"knowledge.sources.list">>(page, "knowledge.sources.list", {});
    const source = scope.sources.find((row) => row.sourceId === sources[0]!.sourceId)!;
    await call(
      page,
      "knowledge.sources.configure",
      {
        sourceId: source.sourceId,
        expectedRevision: source.configurationRevision,
        permissions: source.permissions,
      },
      "m09a-source-regrant",
    );
    const receipt = await call<KnowledgeCapabilityOutput<"wiki.compile">>(
      page,
      "wiki.compile",
      {},
      "m09a-after-source-change",
    );
    await waitForWikiBuild(page, 3, receipt);
    expect(readFileSync(path.join(vault, rel), "utf8")).toContain("铜湾已经关闭。");
    await expect(notes.getByTestId("document-tabs").getByRole("tab", { selected: true })).toHaveAttribute("title", rel);
    await expect(editor.getByText("尚未保存的人工草稿")).toBeVisible();
    await expect(notes.getByTestId("note-save-conflict")).toBeVisible();
    const published = readFileSync(path.join(vault, rel), "utf8");
    expect(published).not.toContain("尚未保存的人工草稿");
    const manifest = published.match(/^\s*inputManifestHash: .+$/m)?.[0]?.trim();
    expect(manifest).toBeTruthy();
    await notes.getByTestId("note-keep-mine").click();
    await expect(notes.getByTestId("note-save-conflict")).toBeHidden();
    await notes.getByTestId("note-save").click();
    await expect.poll(() => readFileSync(path.join(vault, rel), "utf8")).toContain("尚未保存的人工草稿");
    await expect(notes.getByTestId("save-state")).toHaveText("已保存");
    const generated = generatedBlocks(published)?.generated;
    expect(generated).toBeTruthy();
    expect(generatedBlocks(readFileSync(path.join(vault, rel), "utf8"))?.generated).toBe(generated);
    const saved = await call<{ text: string }>(page, "notes.read", { path: rel });
    expect(saved.text).toContain(manifest!);
    expect(saved.text).toContain("铜湾已经关闭。");
    expect(saved.text).toContain("尚未保存的人工草稿");
  } finally {
    await desktop.close();
    await provider.close();
  }
});
