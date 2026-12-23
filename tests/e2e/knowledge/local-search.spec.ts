import { execFile } from "node:child_process";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { cpSync, mkdtempDisposableSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test } from "@playwright/test";
import type { KnowledgeCapabilityOutput } from "../../../packages/contracts/src/knowledge-capabilities.js";
import { knowledgeRecordStep } from "../../../plugins/notes/src/engine/knowledge/catalog.js";
import { hashKnowledgeBytes } from "../../../plugins/notes/src/engine/knowledge/normalize-source.js";
import { knowledgeFixture } from "../../../plugins/notes/test/fixtures/knowledge.js";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { call, engineReady } from "./session-slow-bridge.js";

test("离线检索与无向量设置", async () => {
  using seed = mkdtempDisposableSync(path.join(tmpdir(), "huhu-local-search-e2e-"));
  const fixture = knowledgeFixture(seed.path);
  const scope = { scopeId: "scope-localallowed", projectId: "允许" };
  const documents = [
    { file: "迁建.md", text: "搬遷計畫指向星港。", scope },
    {
      file: "其他项目.md",
      text: "另一个项目的搬迁计划指向海湾。",
      scope: { scopeId: "scope-localother", projectId: "另一个项目" },
    },
  ];
  for (const document of documents) {
    fixture.put(document.file, document.text);
    const source = await fixture.catalog.observeFile(document.file, document.scope);
    const snapshot = fixture.catalog.writer.snapshot();
    const record = `.huhu/knowledge/state/records/sources/${source.sourceId}.json`;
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
    const search = () =>
      call<KnowledgeCapabilityOutput<"knowledge.search">>(page, "knowledge.search", {
        scope,
        query: "搬迁",
        view: "raw",
      });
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
    expect(await call(page, "knowledge.model.read", {})).toMatchObject({
      configured: true,
      definition: { model: "offline-fixture" },
    });
    expect((await search()).hits).toMatchObject([
      { ref, revision, snippet: documents[0]!.text, relevance: { lanes: ["fts"] } },
    ]);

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

test("W09 连续查知识时单页更新生效且撤权阻断旧结果", async () => {
  test.setTimeout(180_000);
  const desktop = await openApp({}, withPluginChoices({ mcp: true }));
  const { page, vault } = desktop;
  let sdk: { close(): Promise<void> } | undefined;
  try {
    await engineReady(page);
    const scope = { scopeId: "scope-lexical", projectId: "港口" };
    const credential = await call<{ id: string; token: string }>(page, "access.keys.create", {
      purpose: "tool",
      name: "W09 lexical fixture",
    });
    const initial = await call<{ revision: string }>(page, "knowledge.policy.read", {});
    const policy = await call<{ revision: string }>(page, "knowledge.policy.update", {
      expectedRevision: initial.revision,
      grants: ["cli", "mcp:" + credential.id].map((subject) => ({ subject, scope, purposes: ["recall"] })),
    });
    for (const capability of ["knowledge.search", "knowledge.read"])
      await call(page, "gateway.update", { capability, exposed: true });
    const resources = { "knowledge.scopes": [scope.scopeId] };
    const preview = await call<{ revision: number; catalogRevision: string }>(page, "gateway.policy.preview", {
      resources,
    });
    await call(page, "gateway.policy.update", {
      resources,
      expectedRevision: preview.revision,
      catalogRevision: preview.catalogRevision,
    });
    await call(page, "gateway.mcp.update", { enabled: true });
    const status = await call<{ mcp: { url: string } }>(page, "gateway.get", {});
    const cli = path.resolve(import.meta.dirname, "../../../apps/cli/dist/cli.mjs");
    const resolve = createRequire(cli).resolve;
    const { Client } = await import(pathToFileURL(resolve("@modelcontextprotocol/sdk/client/index.js")).href);
    const { StreamableHTTPClientTransport } = await import(
      pathToFileURL(resolve("@modelcontextprotocol/sdk/client/streamableHttp.js")).href
    );
    const client = new Client({ name: "w09-lexical", version: "1" });
    sdk = client;
    await client.connect(
      new StreamableHTTPClientTransport(new URL(status.mcp.url), {
        requestInit: { headers: { authorization: "Bearer " + credential.token } },
      }),
    );
    type Search = KnowledgeCapabilityOutput<"knowledge.search">;
    const engines: Record<string, (query: string) => Promise<Search>> = {
      desktop: (query) => call<Search>(page, "knowledge.search", { query }),
      cli: async (query) => {
        const args = [
          cli,
          "call",
          "knowledge.search",
          "--vault",
          vault,
          "--input-json",
          JSON.stringify({ query }),
          "--json",
        ];
        const { stdout } = await promisify(execFile)(process.execPath, args);
        const result = JSON.parse(stdout);
        expect(result.ok).toBe(true);
        return result.data;
      },
      mcp: async (query) =>
        (await client.callTool({ name: "knowledge_search", arguments: { query } })).structuredContent.data,
    };
    const first = await call<KnowledgeCapabilityOutput<"memory.remember">>(page, "memory.remember", {
      type: "fact",
      scope,
      statement: "铜湾渡轮停靠北岸",
    });
    await call(page, "memory.remember", { type: "fact", scope, statement: "独立货运资料" });
    let ref = first.ref!;
    let coast = "北岸";
    const checkProgress = async (warm: boolean) => {
      const { index } = await call<KnowledgeCapabilityOutput<"knowledge.describe">>(page, "knowledge.describe", {
        scope,
      });
      const lag = index.commitSeq - index.indexedSeq;
      expect(index.partial).toBe(!warm);
      expect(lag === 0).toBe(warm);
      expect(await call(page, "knowledge.context.get", { scope })).toMatchObject({ indexLag: lag });
      expect(await call(page, "knowledge.read", { ref })).toMatchObject({ indexLag: lag });
    };
    await checkProgress(false);
    expect(await call<Search>(page, "knowledge.search", { query: "渡轮", scope })).toMatchObject({
      indexLag: 0,
      hits: [{ ref }],
    });
    await checkProgress(true);
    const samples = new Map<string, number[]>();
    for (let round = 0; round < 6; round++) {
      // Evict all three current auto tables through four ordinary scope projections.
      // The miss term costs no session text. No product-only cache switch is needed.
      for (const filter of [{}, { projectId: scope.projectId }, { scopeId: scope.scopeId }, scope]) {
        const evict = await call<Search>(page, "knowledge.search", {
          query: "unrelated-miss",
          view: "memory",
          scope: filter,
        });
        expect(evict.index.partial).toBe(false);
        expect(evict.hits).toEqual([]);
      }
      const order = Object.entries(engines);
      if (round === 0) await checkProgress(false);
      if (round % 2) order.reverse();
      let revision = "";
      for (const phase of ["cold", "warm", "edit"]) {
        if (phase === "edit") {
          coast = coast === "北岸" ? "南岸" : "北岸";
          const correction = await call<KnowledgeCapabilityOutput<"memory.correct">>(page, "memory.correct", {
            ref,
            expectedRevision: revision,
            statement: "铜湾渡轮停靠" + coast,
            resolution: "correct",
            reason: "更改靠岸地点",
          });
          ref = correction.ref!;
        }
        for (const [name, run] of order) {
          const start = performance.now();
          const result = await run(phase === "warm" ? "渡輪" : "铜湾");
          const elapsed = performance.now() - start;
          expect(result.index.partial).toBe(false);
          expect(result.budget.budgetExceeded).toBe(false);
          expect(result.hits).toMatchObject([{ ref, snippet: "铜湾渡轮停靠" + coast }]);
          revision = result.hits[0]!.revision;
          const key = name + "-" + phase;
          samples.set(key, [...(samples.get(key) ?? []), elapsed]);
        }
      }
    }
    for (const [name, rows] of samples) {
      rows.sort((a, b) => a - b);
      console.info("W09 ms", name, { min: rows[0], p50: rows[2], p95: rows[5], max: rows[5] });
    }
    await call(page, "knowledge.policy.update", { expectedRevision: policy.revision, grants: [] });
    expect((await engines.cli!("铜湾")).hits).toEqual([]);
    expect((await engines.mcp!("铜湾")).hits).toEqual([]);
    const denied = await client.callTool({ name: "knowledge_read", arguments: { ref } });
    expect(denied.isError).toBe(true);
    expect((await engines.desktop!("铜湾")).hits).toMatchObject([{ ref }]);
  } finally {
    await sdk?.close();
    await desktop.close();
  }
});
