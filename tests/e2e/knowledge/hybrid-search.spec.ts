import { once } from "node:events";
import { cpSync, mkdtempDisposableSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test } from "@playwright/test";
import type { KnowledgeCapabilityOutput } from "../../../packages/contracts/src/knowledge-capabilities.js";
import { knowledgeRecordStep } from "../../../plugins/notes/src/engine/knowledge/catalog.js";
import { hashKnowledgeBytes } from "../../../plugins/notes/src/engine/knowledge/normalize-source.js";
import { knowledgeFixture } from "../../../plugins/notes/test/fixtures/knowledge.js";
import { openApp } from "../helpers/launch.js";
import { call, engineReady } from "./session-slow-bridge.js";

test("M06 真实桌面向量召回限定作用域，来源修订变更后立即排除旧命中", async () => {
  using seed = mkdtempDisposableSync(path.join(tmpdir(), "huhu-m06-e2e-"));
  const fixture = knowledgeFixture(seed.path);
  const scope = { scopeId: "scope-m06allowed", projectId: "允许" };
  const documents = [
    { file: "迁建.md", text: "搬迁计划指向星港。", scope },
    { file: "其他项目.md", text: "另一个项目的迁建计划指向海湾。", scope: { scopeId: "scope-m06other", projectId: "另一个项目" } },
  ];
  for (const document of documents) {
    fixture.put(document.file, document.text);
    const source = await fixture.catalog.observeFile(document.file, document.scope);
    const snapshot = fixture.catalog.writer.snapshot();
    const record = `.huhu/knowledge/records/sources/${source.sourceId}.json`;
    const admitted = { ...source, admittedHash: source.contentHash, permissions: { recall: true, model: true } };
    await fixture.catalog.writer.commit({
      expectedCommitSeq: snapshot.commitSeq,
      intentKey: "m06-seed:" + source.sourceId,
      fingerprint: hashKnowledgeBytes(document.text),
      writes: [knowledgeRecordStep(record, admitted, snapshot.read(record)!.version)],
    });
  }

  const provider = createServer(async (request, response) => {
    let body = "";
    for await (const chunk of request) body += String(chunk);
    const { input, dimensions } = JSON.parse(body) as { input: string[]; dimensions: number };
    if (!request.url?.endsWith("/embeddings") || dimensions !== 2) {
      response.writeHead(400).end();
      return;
    }
    response.writeHead(200, { "content-type": "application/json" }).end(
      JSON.stringify({
        data: input.map((_, index) => ({ index, embedding: [1, 0] })),
        usage: { prompt_tokens: input.length, total_tokens: input.length },
      }),
    );
  });
  provider.listen(0, "127.0.0.1");
  await once(provider, "listening");
  const address = provider.address();
  if (!address || typeof address === "string") throw new Error("Fixture model did not bind");

  let desktop: Awaited<ReturnType<typeof openApp>> | undefined;
  try {
    desktop = await openApp({}, (root) => cpSync(seed.path, root, { recursive: true }));
    const { page, vault } = desktop;
    await engineReady(page);
    const input = { scope, query: "旧址何时迁出", view: "raw" };
    const status = () => call<KnowledgeCapabilityOutput<"knowledge.index.status">>(page, "knowledge.index.status", { scope });
    const search = () => call<KnowledgeCapabilityOutput<"knowledge.search">>(page, "knowledge.search", input);
    expect(await status()).toMatchObject({ vector: "off", reason: "model-unconfigured" });

    await call(page, "knowledge.model.configure", {
      enabled: true,
      expectedRevision: null,
      endpoint: `http://127.0.0.1:${address.port}`,
      model: "fixture-text",
      embeddingModel: "fixture-embedding",
      embeddingDimensions: 2,
    });
    expect(await status()).toMatchObject({ backlog: 1, reason: "index-pending" });
    expect(await call(page, "knowledge.index.rebuild", {})).toMatchObject({ state: "committed" });
    expect(await search()).toMatchObject({
      hits: [{ path: "迁建.md", snippet: "搬迁计划指向星港。", relevance: { lanes: ["vector"] } }],
      index: { vector: "sqlite-vec", backlog: 0, generation: 1 },
    });
    writeFileSync(path.join(vault, "迁建.md"), "地址方向待定。");
    expect(await search()).toMatchObject({ hits: [] });
  } finally {
    await desktop?.close();
    provider.closeAllConnections();
    await new Promise<void>((resolve) => provider.close(() => resolve()));
  }
});
