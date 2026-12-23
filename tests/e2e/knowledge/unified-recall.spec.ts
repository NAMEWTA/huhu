import { execFile } from "node:child_process";
import { tmpdir } from "node:os";
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { expect, test } from "@playwright/test";
import type { KnowledgeCapabilityOutput } from "../../../packages/contracts/src/knowledge-capabilities.js";
import { wikiModel } from "../../../plugins/notes/test/fixtures/wiki-model.js";
import { openApp, rmTree, stopVaultCore, withPluginChoices } from "../helpers/launch.js";
import { call, engineReady } from "./session-slow-bridge.js";

test("M04 CLI 与真实 MCP SDK 共用记忆修订和原文证据", () => exerciseTools(false));
test("W04 只读 CLI 和 MCP 联查 Wiki 和记忆并核对原句", () => exerciseTools(true));

async function exerciseTools(readOnly: boolean) {
  test.setTimeout(120_000);
  const statement = readOnly ? "铜湾目前开放。" : "项目 A 采用 Qt6。";
  const desktop = await openApp(
    {},
    withPluginChoices({ mcp: true }, (vault) =>
      writeFileSync(path.join(vault, "技术决定.md"), statement + "\n" + (readOnly ? "铜湾已经关闭。\n" : "")),
    ),
  );
  const { page, vault } = desktop;
  let sdk: { close(): Promise<void> } | undefined;
  let model: Awaited<ReturnType<typeof wikiModel>> | undefined;
  try {
    await engineReady(page);
    const scope = { projectId: "项目 A", scopeId: "scope-projecta" };
    const credential = await call<{ id: string; token: string }>(page, "access.keys.create", {
      purpose: "tool",
      name: "M04 synthetic fixture",
    });
    await call(page, "gateway.mcp.update", { enabled: false });
    const policy = await call<{ revision: string }>(page, "knowledge.policy.read", {});
    await call(page, "knowledge.policy.update", {
      expectedRevision: policy.revision,
      grants: [
        { subject: "cli", scope, purposes: ["recall", "evidence"] },
        { subject: `mcp:${credential.id}`, scope, purposes: ["recall", "evidence"] },
      ],
    });
    const names = [
      "knowledge.describe",
      "knowledge.search",
      "knowledge.read",
      "knowledge.context.get",
      "knowledge.context.check",
    ];
    if (!readOnly) names.push("memory.remember");
    for (const capability of names) await call(page, "gateway.update", { capability, exposed: true });
    const resources = { "knowledge.scopes": [scope.scopeId] };
    const preview = await call<{ revision: number; catalogRevision: string }>(page, "gateway.policy.preview", {
      resources,
    });
    await call(page, "gateway.policy.update", {
      resources,
      expectedRevision: preview.revision,
      catalogRevision: preview.catalogRevision,
    });
    const cli = path.resolve(import.meta.dirname, "../../../apps/cli/dist/cli.mjs");
    const cliCall = async (capability: string, input: object, intent?: string) => {
      const args = [
        cli,
        "call",
        capability,
        "--vault",
        vault,
        "--input-json",
        JSON.stringify(input),
        "--json",
        ...(intent ? ["--intent-key", intent] : []),
      ];
      const { stdout } = await promisify(execFile)(process.execPath, args).catch((error: { stdout?: string }) => {
        if (!error.stdout) throw error;
        return { stdout: error.stdout };
      });
      return JSON.parse(stdout);
    };
    const sourceRecord = await call<KnowledgeCapabilityOutput<"knowledge.sources.configure">>(
      page,
      "knowledge.sources.configure",
      {
        registration: { kind: "vault", path: "技术决定.md" },
        expectedRevision: "r0",
        scope,
        permissions: { recall: true, evidence: true, ...(readOnly && { wiki: true, model: true }) },
      },
      "m04-cli-source",
    );
    const raw = await cliCall("knowledge.search", { view: "raw", query: readOnly ? "铜湾" : "Qt6", scope });
    expect(raw).toMatchObject({ ok: true, data: { hits: [{ contentKind: "source", path: "技术决定.md" }] } });
    const source = raw.data.hits[0];
    const input = { statement, type: "decision", scope, sourceRefs: [source.ref] };
    // The owner prepares independent evidence. Both external readers get only the read tools in W04.
    const saved = readOnly
      ? {
          ok: true,
          data: await call<KnowledgeCapabilityOutput<"memory.remember">>(page, "memory.remember", {
            statement: "铜湾交通采用轻轨。",
            type: "decision",
            scope,
            core: true,
          }),
        }
      : await cliCall("memory.remember", input, "m04-cli-remember");
    if (readOnly) {
      model = await wikiModel();
      await call(page, "knowledge.model.configure", {
        endpoint: model.endpoint,
        model: "wiki-fixture",
        enabled: true,
        expectedRevision: null,
      });
      await call(page, "wiki.compile", { scope, sourceIds: [sourceRecord.sourceId] }, "w04-cli-wiki");
      await expect
        .poll(
          async () =>
            (await call<KnowledgeCapabilityOutput<"wiki.status">>(page, "wiki.status", { scope })).latestAttempt?.state,
          { timeout: 48_000 },
        )
        .toBe("success");
    }
    expect(saved).toMatchObject({ ok: true, data: { ref: expect.any(String) } });

    await call(page, "gateway.mcp.update", { enabled: true });
    const base = await page.evaluate(async () => (await window.huhuHost!.engine()).baseUrl);
    const resolve = createRequire(cli).resolve;
    const { Client } = await import(pathToFileURL(resolve("@modelcontextprotocol/sdk/client/index.js")).href);
    const { StreamableHTTPClientTransport } = await import(
      pathToFileURL(resolve("@modelcontextprotocol/sdk/client/streamableHttp.js")).href
    );
    const client = new Client({ name: "m04-knowledge-fixture", version: "1" });
    sdk = client;
    await client.connect(
      new StreamableHTTPClientTransport(new URL(base + "/mcp"), {
        requestInit: { headers: { authorization: `Bearer ${credential.token}` } },
      }),
    );
    expect(await client.listTools()).toMatchObject({
      tools: expect.arrayContaining([
        expect.objectContaining({
          name: "knowledge_search",
          title: "检索知识",
          description: expect.stringContaining("auto"),
        }),
      ]),
    });
    expect(await client.listResources()).toMatchObject({
      resources: expect.arrayContaining([expect.objectContaining({ uri: "huhu://knowledge/core" })]),
    });
    expect(await client.listPrompts()).toMatchObject({
      prompts: expect.arrayContaining([expect.objectContaining({ name: "knowledge-bootstrap" })]),
    });
    expect(await client.callTool({ name: "knowledge_describe", arguments: { scope } })).toMatchObject({
      structuredContent: { data: { contractVersion: 2 } },
    });
    if (readOnly) {
      const names = (await client.listTools()).tools.map(({ name }: { name: string }) => name);
      expect(names).not.toContain("knowledge_cite");
      expect(names).not.toContain("memory_remember");
      const restricted = { scope, purpose: "model" };
      expect(await cliCall("knowledge.context.get", restricted)).toMatchObject({
        ok: false,
        error: { code: "NOT_FOUND" },
      });
      expect(await client.callTool({ name: "knowledge_context_get", arguments: restricted })).toMatchObject({
        isError: true,
      });
      const mcp = async (name: string, args: object) =>
        (await client.callTool({ name: name.replaceAll(".", "_"), arguments: args })).structuredContent.data;
      const before = await call<KnowledgeCapabilityOutput<"knowledge.context.get">>(page, "knowledge.context.get", {
        scope,
      });
      const query = { scope, view: "auto", query: "铜湾", limit: 5 };
      const cliResult = (await cliCall("knowledge.search", query))
        .data as KnowledgeCapabilityOutput<"knowledge.search">;
      const { snapshotId, policyEpoch, deletionEpoch } = (await mcp("knowledge.context.get", {
        scope,
        purpose: "evidence",
      })) as typeof before;
      const binding = { snapshotId, policyEpoch, deletionEpoch, purpose: "evidence" };
      const sdkResult = (await mcp("knowledge.search", { ...query, supplement: binding })) as typeof cliResult;
      const supplement = { ...binding, queryId: sdkResult.queryId };
      expect(await cliCall("knowledge.read", { ref: saved.data.ref, supplement })).toMatchObject({
        ok: false,
        error: { code: "NOT_FOUND" },
      });
      expect(
        await client.callTool({
          name: "knowledge_read",
          arguments: { ref: saved.data.ref, supplement: { ...supplement, purpose: "recall" } },
        }),
      ).toMatchObject({ isError: true });
      expect(cliResult.route).toMatchObject({ reason: "mixed_match", used: ["wiki", "memory"] });
      expect(sdkResult.route).toEqual(cliResult.route);
      expect(sdkResult.hits.map(({ ref }) => ref)).toEqual(cliResult.hits.map(({ ref }) => ref));
      expect(sdkResult.hits).toMatchObject([{ corpus: "wiki" }, { corpus: "memory", ref: saved.data.ref }]);
      const read = async (ref: string, automatic = true) => {
        const result = (await mcp("knowledge.read", {
          ref,
          ...(automatic && { supplement }),
        })) as KnowledgeCapabilityOutput<"knowledge.read">;
        expect(result.ref).toBe(ref);
        expect(await cliCall("knowledge.read", { ref })).toMatchObject({
          ok: true,
          data: { ref, revision: result.revision, content: result.content },
        });
        return result;
      };
      expect((await read(saved.data.ref)).content).toBe("铜湾交通采用轻轨。");
      const pageRead = await read(sdkResult.hits[0]!.ref);
      expect(pageRead.content).toContain(statement);
      expect(pageRead.content).not.toContain("已经关闭");
      expect(pageRead.sourceRefs).toHaveLength(1);
      for (const section of ["Current picture", "关键结论"]) {
        const part = (await mcp("knowledge.read", { ref: pageRead.ref, section, supplement })) as typeof pageRead;
        expect(part).toMatchObject({
          ref: pageRead.ref,
          truncated: false,
          content: expect.stringContaining(statement),
        });
        expect(part.content).not.toContain("已经关闭");
      }
      const explicit = (await mcp("knowledge.search", { ...query, view: "wiki" })) as typeof cliResult;
      expect(
        await client.callTool({ name: "knowledge_read", arguments: { ref: explicit.hits[0]!.ref, supplement } }),
      ).toMatchObject({ isError: true });
      expect((await read(explicit.hits[0]!.ref, false)).content).toContain("已经关闭");
      expect(await read(pageRead.sourceRefs[0]!)).toMatchObject({ contentKind: "evidence", content: statement });
      const after = await call<typeof before>(page, "knowledge.context.get", { scope });
      expect(after.knowledgeRevision).toBe(before.knowledgeRevision);
      expect(after.items).toEqual(before.items);
      expect(sdkResult.budget.returnedChars).toBeGreaterThan(0);
      return;
    }
    expect(
      await client.callTool({
        name: "memory_remember",
        arguments: input,
        _meta: { "huhu.dev/intent-key": "m04-mcp-remember" },
      }),
    ).toMatchObject({ structuredContent: { data: { ref: saved.data.ref } } });
    expect(
      await client.callTool({ name: "knowledge_search", arguments: { view: "auto", query: "Qt6", scope } }),
    ).toMatchObject({ structuredContent: { data: { hits: [{ ref: saved.data.ref, contentKind: "memory" }] } } });
    expect(await client.callTool({ name: "knowledge_read", arguments: { ref: saved.data.ref } })).toMatchObject({
      structuredContent: { data: { content: statement, sourceRefs: [source.ref] } },
    });
    expect(await client.readResource({ uri: source.ref })).toMatchObject({
      contents: [{ text: expect.stringContaining(statement) }],
    });
    const item = await call<KnowledgeCapabilityOutput<"knowledge.read">>(page, "knowledge.read", {
      ref: saved.data.ref,
    });
    const file = path.join(vault, item.path!);
    expect(readdirSync(path.dirname(file))).toEqual([path.basename(file)]);
    expect(readFileSync(file, "utf8")).toContain(statement);
  } finally {
    await sdk?.close();
    await desktop.close();
    await model?.close();
  }
}

test("M04 知识库保存记忆并在审核队列拒绝候选", async () => {
  const desktop = await openApp();
  const { page } = desktop;
  try {
    await engineReady(page);
    const statement = "桌面模式使用 Qt6";
    await call<KnowledgeCapabilityOutput<"memory.propose">>(page, "memory.propose", {
      statement: "独立待审核条目",
      type: "fact",
      scope: {},
    });
    await page.getByRole("button", { name: "知识库", exact: true }).first().click();
    await page.getByRole("button", { name: "记住…", exact: true }).click();
    const dialog = page.getByTestId("knowledge-remember");
    await dialog.getByLabel("记忆内容").fill(statement);
    await dialog.getByRole("button", { name: "写入记忆" }).click();
    await expect(dialog).toBeHidden();
    const memory = page.getByTestId("knowledge-memory");
    await expect(memory.locator("details")).toHaveCount(0);
    await expect(memory.getByRole("table", { name: "记忆列表" }).getByRole("columnheader")).toHaveText([
      "内容",
      "类型",
      "状态",
    ]);
    await expect(memory.getByRole("row").filter({ hasText: statement })).toBeVisible();
    await memory
      .getByText(/审核队列/)
      .filter({ visible: true })
      .first()
      .click();
    await memory.getByRole("row").filter({ hasText: "独立待审核条目" }).dblclick();
    // MO08：候选详情在列表右侧分栏显示（MasterDetailPane），旧的覆盖式抽屉已删除
    await expect(memory.getByTestId("knowledge-memory-pane")).toHaveAttribute("data-layout", "split");
    await expect(memory.getByLabel("候选详情")).toBeVisible();
    await expect(memory.locator(".notes-kn-drawer, aside")).toHaveCount(0);
    await memory.getByRole("button", { name: "拒绝", exact: true }).click();
    await expect(memory.getByText("没有待审核记忆")).toBeVisible();
  } finally {
    await desktop.close();
  }
});

test("MO08 记忆详情：窄屏推入与返回原行；范围筛选在居中对话框里编辑，只有「应用」才生效", async () => {
  const desktop = await openApp();
  const { page } = desktop;
  try {
    await engineReady(page);
    await call<KnowledgeCapabilityOutput<"memory.propose">>(page, "memory.propose", {
      statement: "窄屏候选甲",
      type: "fact",
      scope: {},
    });
    await call<KnowledgeCapabilityOutput<"memory.propose">>(page, "memory.propose", {
      statement: "窄屏候选乙",
      type: "fact",
      scope: {},
    });
    await page.setViewportSize({ width: 1600, height: 900 });
    await page.getByRole("button", { name: "知识库", exact: true }).first().click();
    await page.getByRole("tab", { name: /记忆/ }).click();
    const memory = page.getByTestId("knowledge-memory");
    await memory
      .getByText(/审核队列/)
      .filter({ visible: true })
      .first()
      .click();
    const pane = memory.getByTestId("knowledge-memory-pane");
    await expect(pane).toHaveAttribute("data-layout", "split");
    await expect(pane).toContainText("选择一条候选查看详情");

    // 窄屏：详情推入，返回按钮代替关闭按钮，返回后焦点回到原来那一行
    await page.setViewportSize({ width: 560, height: 800 });
    await expect(pane).toHaveAttribute("data-layout", "stack");
    const row = memory.getByRole("row").filter({ hasText: "窄屏候选乙" });
    const detail = memory.getByLabel("候选详情");
    await row.focus();
    await row.dblclick();
    await expect(pane).toHaveAttribute("data-detail", "open");
    await expect(detail).toBeVisible();
    await expect(detail).toBeFocused();
    await expect(memory.getByRole("button", { name: "关闭详情" })).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(pane).toHaveAttribute("data-detail", "closed");
    await expect(row).toBeFocused();
    await row.dblclick();
    await page.getByTestId("knowledge-memory-pane-back").click();
    await expect(pane).toHaveAttribute("data-detail", "closed");
    await expect(row).toBeFocused();

    // 宽窄切换保持当前选中，焦点不落到页面
    await row.dblclick();
    await expect(detail).toBeFocused();
    await page.setViewportSize({ width: 1600, height: 900 });
    await expect(pane).toHaveAttribute("data-layout", "split");
    await expect(detail).toContainText("窄屏候选乙");
    await expect(memory.getByRole("button", { name: "关闭详情" })).toBeVisible();
    await expect(detail).toBeFocused();

    // 记忆页的「范围」筛选：居中对话框，取消不生效，「应用」才生效
    await memory.getByText("记忆", { exact: true }).first().click();
    const scope = memory.getByRole("button", { name: "范围", exact: true });
    await scope.click();
    const dialog = page.getByRole("dialog", { name: "筛选：范围" });
    const box = (await dialog.boundingBox())!;
    const view = await page.evaluate(() => ({ width: window.innerWidth, height: window.innerHeight }));
    expect(Math.abs(box.x + box.width / 2 - view.width / 2)).toBeLessThan(2);
    await dialog.getByLabel("项目").fill("不存在的项目");
    await dialog.getByRole("button", { name: "取消" }).click();
    await expect(dialog).toBeHidden();
    await expect(scope).toHaveAttribute("aria-pressed", "false");
    await scope.click();
    await expect(dialog.getByLabel("项目")).toHaveValue("");
    await dialog.getByLabel("项目").fill("不存在的项目");
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(scope).toHaveAttribute("aria-pressed", "false");
    await scope.click();
    await dialog.getByLabel("项目").fill("不存在的项目");
    await dialog.getByRole("button", { name: "应用" }).click();
    await expect(dialog).toBeHidden();
    await expect(scope).toHaveAttribute("aria-pressed", "true");
    await expect(memory.getByText("没有匹配的记忆")).toBeVisible();
  } finally {
    await desktop.close();
  }
});

test("外部编辑 Wiki 记忆并重开", async () => {
  test.setTimeout(90_000);
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-wiki-reopen-"));
  const env = { HUHU_VAULT: vault };
  type Read = KnowledgeCapabilityOutput<"knowledge.read">;
  type Search = KnowledgeCapabilityOutput<"knowledge.search">;
  const input = { statement: "铜湾启用甲线", type: "decision", scope: { projectId: "铜湾" }, condition: "工作日" };
  try {
    const first = await openApp(env);
    let original: Read;
    try {
      await engineReady(first.page);
      const remember = () => call<KnowledgeCapabilityOutput<"memory.remember">>(first.page, "memory.remember", input);
      const saved = await remember();
      expect((await remember()).ref).toBe(saved.ref);
      original = await call<Read>(first.page, "knowledge.read", { ref: saved.ref });
      expect(original.path).toMatch(/^\.huhu\/knowledge\/wiki\/wiki-[a-f0-9]{24}\/memories\/mem-[a-z0-9]+\.md$/u);
    } finally {
      await first.close();
      await stopVaultCore(vault);
    }
    const file = path.join(vault, original.path!);
    const edited =
      readFileSync(file, "utf8").replace(/\n铜湾启用甲线\n$/u, "\n铜湾启用乙线\n") + "\n## 值班\n\n晨间换乘\n";
    writeFileSync(file, edited);
    const second = await openApp(env);
    try {
      await engineReady(second.page);
      const search = () =>
        call<Search>(second.page, "knowledge.search", { view: "memory", scope: input.scope, query: "晨间换乘" });
      await expect.poll(async () => (await search()).hits.length).toBe(1);
      const item = (await search()).hits[0]!;
      expect(item.id).toBe(original.id);
      expect(item.revision).not.toBe(original.revision);
      const result = await call<Read>(second.page, "knowledge.read", { ref: item.ref, section: "值班" });
      expect(result.content).toContain("晨间换乘");
      expect(readFileSync(file, "utf8")).toBe(edited);
      expect(readdirSync(path.dirname(file))).toEqual([path.basename(file)]);
    } finally {
      await second.close();
    }
  } finally {
    await stopVaultCore(vault);
    rmTree(vault);
  }
});
