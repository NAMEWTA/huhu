import { execFile } from "node:child_process";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { expect, test } from "@playwright/test";
import type { KnowledgeCapabilityOutput } from "../../../packages/contracts/src/knowledge-capabilities.js";
import { openApp } from "../helpers/launch.js";
import { call, engineReady } from "./session-slow-bridge.js";

test("M04 CLI 与真实 MCP SDK 共用记忆修订和原文证据", async () => {
  test.setTimeout(75_000);
  const statement = "项目 A 采用 Qt6。";
  const desktop = await openApp({}, (vault) => writeFileSync(path.join(vault, "技术决定.md"), statement + "\n"));
  const { page, vault } = desktop;
  let sdk: { close(): Promise<void> } | undefined;
  try {
    await engineReady(page);
    const scope = { projectId: "项目 A", scopeId: "scope-projecta" };
    const credential = await call<{ id: string; token: string }>(page, "gateway.tokens.create", { name: "M04 synthetic fixture" });
    await call(page, "gateway.mcp.update", { enabled: false });
    const policy = await call<{ revision: string }>(page, "knowledge.policy.read", {});
    await call(page, "knowledge.policy.update", {
      expectedRevision: policy.revision,
      grants: [
        { subject: "cli", scope, purposes: ["recall", "evidence"] },
        { subject: `mcp:${credential.id}`, scope, purposes: ["recall", "evidence"] },
      ],
    });
    const names = ["knowledge.describe", "knowledge.search", "knowledge.read", "knowledge.context.get", "memory.remember"];
    for (const capability of names) await call(page, "gateway.update", { capability, exposed: true });
    const resources = { "knowledge.scopes": [scope.scopeId] };
    const preview = await call<{ revision: number; catalogRevision: string }>(page, "gateway.policy.preview", { resources });
    await call(page, "gateway.policy.update", { resources, expectedRevision: preview.revision, catalogRevision: preview.catalogRevision });
    const cli = path.resolve(import.meta.dirname, "../../../apps/cli/dist/cli.mjs");
    const cliCall = async (capability: string, input: object, intent?: string) => {
      const args = [cli, "call", capability, "--vault", vault, "--input-json", JSON.stringify(input), "--json", ...(intent ? ["--intent-key", intent] : [])];
      const { stdout } = await promisify(execFile)(process.execPath, args);
      return JSON.parse(stdout);
    };
    const raw = await cliCall("knowledge.search", { view: "raw", query: "Qt6" });
    expect(raw).toMatchObject({ ok: true, data: { hits: [{ contentKind: "source", path: "技术决定.md" }] } });
    const source = raw.data.hits[0];
    const input = { statement, type: "decision", scope, sourceRefs: [source.ref] };
    const saved = await cliCall("memory.remember", input, "m04-cli-remember");
    expect(saved).toMatchObject({ ok: true, data: { ref: expect.any(String) } });

    await call(page, "gateway.mcp.update", { enabled: true });
    const base = await page.evaluate(async () => (await window.huhuHost!.engine()).baseUrl);
    const resolve = createRequire(cli).resolve;
    const { Client } = await import(pathToFileURL(resolve("@modelcontextprotocol/sdk/client/index.js")).href);
    const { StreamableHTTPClientTransport } = await import(pathToFileURL(resolve("@modelcontextprotocol/sdk/client/streamableHttp.js")).href);
    const client = new Client({ name: "m04-knowledge-fixture", version: "1" });
    sdk = client;
    await client.connect(new StreamableHTTPClientTransport(new URL(base + "/mcp"), { requestInit: { headers: { authorization: `Bearer ${credential.token}` } } }));
    expect(await client.listTools()).toMatchObject({ tools: expect.arrayContaining([expect.objectContaining({ name: "knowledge_search", title: "检索知识", description: expect.stringContaining("auto") })]) });
    expect(await client.listResources()).toMatchObject({ resources: expect.arrayContaining([expect.objectContaining({ uri: "huhu://knowledge/core" })]) });
    expect(await client.listPrompts()).toMatchObject({ prompts: expect.arrayContaining([expect.objectContaining({ name: "knowledge-bootstrap" })]) });
    expect(await client.callTool({ name: "knowledge_describe", arguments: { scope } })).toMatchObject({ structuredContent: { data: { contractVersion: 1 } } });
    expect(await client.callTool({ name: "memory_remember", arguments: input, _meta: { "huhu.dev/intent-key": "m04-mcp-remember" } })).toMatchObject({ structuredContent: { data: { ref: saved.data.ref } } });
    expect(await client.callTool({ name: "knowledge_search", arguments: { view: "auto", query: "Qt6", scope } })).toMatchObject({ structuredContent: { data: { hits: [{ ref: saved.data.ref, contentKind: "memory" }] } } });
    expect(await client.callTool({ name: "knowledge_read", arguments: { ref: saved.data.ref } })).toMatchObject({ structuredContent: { data: { content: statement, sourceRefs: [source.ref] } } });
    expect(await client.readResource({ uri: source.ref })).toMatchObject({ contents: [{ text: expect.stringContaining(statement) }] });
    const files = readdirSync(path.join(vault, "Memories"));
    expect(files).toHaveLength(1);
    expect(readFileSync(path.join(vault, "Memories", files[0]!), "utf8")).toContain(statement);
  } finally {
    await sdk?.close();
    await desktop.close();
  }
});

test("M04 知识库保存记忆并在审核队列拒绝候选", async () => {
  const desktop = await openApp();
  const { page } = desktop;
  try {
    await engineReady(page);
    const statement = "桌面模式使用 Qt6";
    await call<KnowledgeCapabilityOutput<"memory.propose">>(page, "memory.propose", { statement: "独立待审核条目", type: "fact", scope: {} });
    await page.getByRole("button", { name: "知识库", exact: true }).first().click();
    await page.getByRole("button", { name: "记住…", exact: true }).click();
    const dialog = page.getByTestId("knowledge-remember");
    await dialog.getByLabel("记忆内容").fill(statement);
    await dialog.getByRole("button", { name: "写入记忆" }).click();
    await expect(dialog).toBeHidden();
    const memory = page.getByTestId("knowledge-memory");
    await expect(memory.locator("details")).toHaveCount(0);
    await expect(memory.getByRole("table", { name: "记忆列表" }).getByRole("columnheader")).toHaveText(["内容", "类型", "状态"]);
    await expect(memory.getByRole("row").filter({ hasText: statement })).toBeVisible();
    await memory
      .getByText(/审核队列/)
      .filter({ visible: true })
      .first()
      .click();
    await memory.getByRole("row").filter({ hasText: "独立待审核条目" }).dblclick();
    await memory.getByRole("button", { name: "拒绝", exact: true }).click();
    await expect(memory.getByText("没有待审核记忆")).toBeVisible();
  } finally {
    await desktop.close();
  }
});
