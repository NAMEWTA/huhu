import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { chromium, expect, test, type Browser } from "@playwright/test";
import type { KnowledgeCapabilityOutput } from "../../../packages/contracts/src/knowledge-capabilities.js";
import { mcpRequest, mcpRpc, openMcpSession } from "../../../packages/kernel/test/fixtures/mcp-http.js";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { call, engineReady } from "./session-slow-bridge.js";

test("M11 目录用途继承和撤回同时约束桌面、邀请 Web、CLI 与 MCP", async () => {
  test.setTimeout(80_000);
  const relative = "Docs/Nested/项目.md";
  const statement = "目录授权独有原句 VaultPurposeFixture";
  const scope = { scopeId: "scope-vaultpurpose" };
  const desktop = await openApp(
    {},
    withPluginChoices({ mcp: true }, (vault) => {
      mkdirSync(path.dirname(path.join(vault, relative)), { recursive: true });
      writeFileSync(path.join(vault, relative), statement);
    }),
  );
  const { page, vault } = desktop;
  let browser: Browser | undefined;
  try {
    await engineReady(page);
    await page.getByRole("button", { name: "知识库", exact: true }).first().click();
    const notes = page.getByTestId("notes-module");
    const section = notes.getByRole("region", { name: "资料范围与用途", exact: true });
    const openSources = async () => {
      await notes.getByRole("tablist", { name: "知识库视图" }).getByRole("tab", { name: "记忆", exact: true }).click();
      await notes.getByTestId("knowledge-memory").getByRole("button", { name: "更多记忆功能" }).click();
      await page
        .getByRole("menu", { name: "更多记忆功能" })
        .getByRole("menuitem", { name: "来源", exact: true })
        .click();
      await expect(section).toBeVisible();
    };
    await openSources();
    await section.getByRole("button", { name: "添加目录用途…" }).click();
    let dialog = page.getByRole("dialog", { name: "添加目录用途" });
    await dialog.getByLabel("资料库内目录路径").fill("Docs");
    await dialog.getByLabel("授权作用域 ID（可选）").fill(scope.scopeId);
    await dialog.getByLabel("召回", { exact: true }).selectOption("true");
    await dialog.getByLabel("证据读取", { exact: true }).selectOption("true");
    await dialog.getByRole("button", { name: "保存范围用途" }).click();
    await expect(dialog).toBeHidden();
    await expect
      .poll(
        async () =>
          (
            await call<KnowledgeCapabilityOutput<"knowledge.sources.list">>(page, "knowledge.sources.list", {
              path: relative,
            })
          ).sources,
      )
      .toMatchObject([{ inheritedFrom: "Docs", scope }]);

    const access = await createWebAccess(page, await startLocalHost(page), "跨端工作台");
    browser = await chromium.launch();
    const web = await browser.newPage();
    await connectWebWorkbench(web, access.link);
    await expect(web.getByTestId("home-dashboard")).toBeVisible();
    const origin = access.origin;
    const bootstrap = await web.request.get(origin + "/api/v1/bootstrap");
    expect(bootstrap.ok()).toBe(true);
    expect(await bootstrap.json()).toMatchObject({ sessionId: expect.any(String) });
    const token = await call<{ id: string; token: string }>(page, "access.keys.create", {
      purpose: "tool",
      name: "目录用途夹具",
    });
    const policy = await call<KnowledgeCapabilityOutput<"knowledge.policy.read">>(page, "knowledge.policy.read", {});
    await call(page, "knowledge.policy.update", {
      expectedRevision: policy.revision,
      grants: [access.id, "cli", "mcp:" + token.id].map((subject) => ({
        subject,
        scope,
        purposes: ["recall", "evidence"],
      })),
    });
    const resources = { "knowledge.scopes": [scope.scopeId] };
    const preview = await call<{ revision: number; catalogRevision: string }>(page, "gateway.policy.preview", {
      resources,
    });
    await call(page, "gateway.policy.update", {
      resources,
      expectedRevision: preview.revision,
      catalogRevision: preview.catalogRevision,
    });
    await call(page, "gateway.update", { capability: "notes.read", exposed: true });
    await call(page, "gateway.mcp.update", { enabled: true });
    const mcpUrl = await page.evaluate(async () => (await window.huhuHost!.engine()).baseUrl + "/mcp");
    const session = await openMcpSession(mcpUrl, token.token);
    const input = { path: relative };
    const webRead = async () => {
      const result = await web.request.post(origin + "/api/v1/call", {
        headers: { origin },
        data: { capability: "notes.read", input, requestId: randomUUID(), idempotencyKey: randomUUID() },
      });
      expect(result.ok()).toBe(true);
      return result.json();
    };
    const cliRead = async () => {
      const script = path.resolve(import.meta.dirname, "../../../apps/cli/dist/cli.mjs");
      const args = [script, "call", "notes.read", "--vault", vault, "--json", "--input-json", JSON.stringify(input)];
      const { stdout } = await promisify(execFile)(process.execPath, args).catch((error: { stdout?: string }) => {
        if (!error.stdout) throw error;
        return { stdout: error.stdout };
      });
      return JSON.parse(stdout);
    };
    const mcpRead = async () => {
      const result = await mcpRequest(
        mcpUrl,
        token.token,
        mcpRpc("tools/call", { name: "notes_read", arguments: input }),
        session,
      );
      expect(result.status).toBe(200);
      return (await result.json()).result;
    };
    const search = () =>
      call<KnowledgeCapabilityOutput<"knowledge.search">>(page, "knowledge.search", {
        view: "raw",
        query: "VaultPurposeFixture",
        scope,
      });
    expect((await search()).hits).toMatchObject([{ path: relative }]);
    expect(await webRead()).toMatchObject({ ok: true, data: { text: statement } });
    expect(await cliRead()).toMatchObject({ ok: true, data: { text: statement } });
    expect(await mcpRead()).toMatchObject({ structuredContent: { data: { text: statement } } });

    // 授权变更会重置知识库视图，重新进入来源并核对本次要撤回的目录规则。
    await openSources();
    await section.getByRole("row").filter({ hasText: "Docs" }).click();
    dialog = page.getByRole("dialog", { name: "编辑用途 · Docs" });
    await expect(dialog.getByLabel("授权作用域 ID（可选）")).toHaveValue(scope.scopeId);
    await expect(dialog.getByLabel("召回", { exact: true })).toHaveValue("true");
    await expect(dialog.getByLabel("证据读取", { exact: true })).toHaveValue("true");
    await dialog.getByLabel("召回", { exact: true }).selectOption("false");
    await dialog.getByRole("button", { name: "保存范围用途" }).click();
    await expect(dialog).toBeHidden();
    expect((await search()).hits).toEqual([]);
    expect(await webRead()).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
    expect(await cliRead()).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
    expect(await mcpRead()).toMatchObject({ isError: true, content: [{ text: expect.stringContaining("NOT_FOUND") }] });
    expect(await call(page, "notes.read", input)).toMatchObject({ text: statement });
  } finally {
    await browser?.close();
    await desktop.close();
  }
});
