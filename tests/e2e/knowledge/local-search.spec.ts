import { cpSync, mkdtempDisposableSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test } from "@playwright/test";
import type { KnowledgeCapabilityOutput } from "../../../packages/contracts/src/knowledge-capabilities.js";
import { knowledgeRecordStep } from "../../../plugins/notes/src/engine/knowledge/catalog.js";
import { hashKnowledgeBytes } from "../../../plugins/notes/src/engine/knowledge/normalize-source.js";
import { knowledgeFixture } from "../../../plugins/notes/test/fixtures/knowledge.js";
import { openApp } from "../helpers/launch.js";
import { call, engineReady } from "./session-slow-bridge.js";

test("离线检索与无向量设置", async () => {
  using seed = mkdtempDisposableSync(path.join(tmpdir(), "huhu-local-search-e2e-"));
  const fixture = knowledgeFixture(seed.path);
  const scope = { scopeId: "scope-localallowed", projectId: "允许" };
  const documents = [
    { file: "迁建.md", text: "搬遷計畫指向星港。", scope },
    { file: "其他项目.md", text: "另一个项目的搬迁计划指向海湾。", scope: { scopeId: "scope-localother", projectId: "另一个项目" } },
  ];
  for (const document of documents) {
    fixture.put(document.file, document.text);
    const source = await fixture.catalog.observeFile(document.file, document.scope);
    const snapshot = fixture.catalog.writer.snapshot();
    const record = `.huhu/knowledge/records/sources/${source.sourceId}.json`;
    const admitted = { ...source, admittedHash: source.contentHash, permissions: { recall: true, model: true } };
    await fixture.catalog.writer.commit({
      expectedCommitSeq: snapshot.commitSeq,
      intentKey: "local-search-seed:" + source.sourceId,
      fingerprint: hashKnowledgeBytes(document.text),
      writes: [knowledgeRecordStep(record, admitted, snapshot.read(record)!.version)],
    });
  }

  const desktop = await openApp({}, (root) => cpSync(seed.path, root, { recursive: true }));
  const { page, vault } = desktop;
  try {
    await engineReady(page);
    const catalog = await call<{ name: string }[]>(page, "capabilities.list", { includeInactive: true });
    expect(catalog.filter(({ name }) => name.startsWith("knowledge.index."))).toEqual([]);
    const search = () => call<KnowledgeCapabilityOutput<"knowledge.search">>(page, "knowledge.search", { scope, query: "搬迁", view: "raw" });
    const first = await search();
    expect(first.hits).toMatchObject([{ path: "迁建.md", snippet: documents[0]!.text, relevance: { lanes: ["fts"] } }]);
    expect(first.index).not.toHaveProperty("vector");
    const { ref, revision } = first.hits[0]!;
    expect(await call(page, "knowledge.read", { ref })).toMatchObject({ revision, content: documents[0]!.text });
    expect(await call(page, "vault.search", { query: "星港" })).toMatchObject({ hits: [{ path: "迁建.md" }] });

    await page.getByRole("button", { name: "知识库", exact: true }).first().click();
    await page.getByTestId("notes-module").getByText("记忆", { exact: true }).first().click();
    await page.getByRole("button", { name: "模型设置" }).click();
    const settings = page.getByRole("dialog", { name: "知识模型设置" });
    await expect(settings.getByLabel("生成模型")).toBeVisible();
    await expect(settings.getByLabel("替换 API 密钥")).toBeVisible();
    await expect(settings.getByLabel(/嵌入|向量|维度/)).toHaveCount(0);
    await settings.getByLabel("服务端点").fill("http://127.0.0.1:1");
    await settings.getByLabel("生成模型").fill("offline-fixture");
    await settings.getByRole("button", { name: "保存", exact: true }).click();
    await expect(settings).toBeHidden();
    expect(await call(page, "knowledge.model.read", {})).toMatchObject({ configured: true, definition: { model: "offline-fixture" } });
    expect((await search()).hits).toMatchObject([{ ref, revision, snippet: documents[0]!.text, relevance: { lanes: ["fts"] } }]);

    const memory = page.getByTestId("knowledge-memory");
    await memory.getByRole("tab", { name: "检索", exact: true }).click();
    await memory.getByRole("tab", { name: "原文", exact: true }).click();
    await memory.getByLabel("知识查询").fill("星港");
    await memory.getByRole("button", { name: "检索", exact: true }).click();
    await expect(memory.getByText("词法", { exact: true })).toBeVisible();
    await expect(memory).not.toContainText(/向量|余弦|使用词法检索/);
    await memory.getByRole("button", { name: "迁建.md", exact: true }).click();
    const source = memory.getByRole("dialog", { name: "准确版本" });
    await expect(source).toContainText(revision);
    await expect(source).toContainText(documents[0]!.text);
    await source.getByRole("button", { name: "关闭", exact: true }).last().click();

    writeFileSync(path.join(vault, "迁建.md"), "原址方向尚待确认。");
    expect((await search()).hits).toEqual([]);
    await expect(call(page, "knowledge.read", { ref })).rejects.toThrow(/NOT_FOUND/);
  } finally {
    await desktop.close();
  }
});
