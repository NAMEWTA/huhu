import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { expect, test, type Page } from "@playwright/test";
import {
  NativeHistorySource,
  type KnowledgeCapabilityOutput,
  type NativeHistoryRow,
} from "../../../packages/contracts/src/index.js";
import { startHcHistoryCore } from "../../../plugins/homecli/test/fixtures/hc-history-core.js";
import { wikiModel } from "../../../plugins/notes/test/fixtures/wiki-model.js";
import { readBoundedZip } from "../../../packages/vault/src/package/bounded-zip.js";
import { openApp, rmTree, stubSystemTrash, withPluginChoices } from "../helpers/launch.js";
import { openNoteProperties, treeItem, treeSettled } from "../helpers/tree.js";
import { call, engineReady } from "./session-slow-bridge.js";

type Search = KnowledgeCapabilityOutput<"knowledge.search">;
type Read = KnowledgeCapabilityOutput<"knowledge.read">;
type Session = KnowledgeCapabilityOutput<"knowledge.sessions.read">;
type Configure = KnowledgeCapabilityOutput<"knowledge.sources.configure">;

async function compileWiki(page: Page, provider: Awaited<ReturnType<typeof wikiModel>>, file: string, scope: object) {
  const source = await call<Configure>(
    page,
    "knowledge.sources.configure",
    {
      registration: { kind: "vault", path: file },
      expectedRevision: "r0",
      scope,
      permissions: { recall: true, evidence: true, wiki: true, model: true, export: true },
    },
    "m11-wiki-source",
  );
  await call(page, "knowledge.model.configure", {
    endpoint: provider.endpoint,
    model: "wiki-fixture",
    enabled: true,
    expectedRevision: null,
  });
  await call(page, "wiki.compile", { scope, sourceIds: [source.sourceId] }, "m11-fixture-compile");
  await expect
    .poll(
      async () =>
        (await call<KnowledgeCapabilityOutput<"wiki.status">>(page, "wiki.status", { scope })).latestAttempt?.state,
      { timeout: 25_000 },
    )
    .toBe("success");
  return source;
}

test("M11 组合 2 同名双机历史撤权后，MCP 与 CLI 仍按同一准确版本读取 Wiki", async () => {
  test.setTimeout(100_000);
  const model = await wikiModel();
  const core = await startHcHistoryCore();
  let desktop: Awaited<ReturnType<typeof openApp>> | undefined;
  let sdk: { close(): Promise<void> } | undefined;
  const scope = { scopeId: "scope-combined", projectId: "combined" };
  const statement = "铜湾目前开放。";
  try {
    desktop = await openApp(
      { HUHU_HOMECLI_CORE_ENDPOINT: core.endpoint, HUHU_HOMECLI_CORE_SESSION: "m11-fixture" },
      withPluginChoices({ homecli: true, mcp: true }, (vault) =>
        writeFileSync(path.join(vault, "铜湾.md"), statement + "\n"),
      ),
    );
    const { page, vault } = desktop;
    await engineReady(page);
    const configuredSources = [];
    const native = [];
    for (const name of ["box", "lab"]) {
      await call(page, "homecli.machines.add", {
        id: "hc-terminal-" + randomUUID(),
        target: { kind: "via", name, command: "/fixture" },
        interactive: false,
      });
      const machineId = "host-" + name;
      const space = await call<{ id: string; revision: number }>(page, "homecli.workspaces.save", {
        name,
        machineId,
        directory: "/srv/app",
      });
      const history = await call<{ entries: (NativeHistoryRow & { pinned: boolean })[] }>(
        page,
        "homecli.history.list",
        { machineId, spaceId: space.id, spaceRevision: space.revision, provider: "codex" },
      );
      const { title: _title, cwd: _cwd, updatedAt: _at, pinned: _pinned, ...identity } = history.entries[0]!;
      const target = NativeHistorySource.parse(identity);
      native.push(target);
      const configured = await call<Configure>(
        page,
        "knowledge.sources.configure",
        {
          registration: { kind: "session", target },
          expectedRevision: "r0",
          scope,
          retain: true,
          permissions: { recall: true, evidence: true },
        },
        "m11-native-" + name,
      );
      configuredSources.push(configured);
      const row = (
        await call<KnowledgeCapabilityOutput<"knowledge.sources.list">>(page, "knowledge.sources.list", { scope })
      ).sources.find((source) => source.sourceId === configured.sourceId)!;
      expect(
        await call(
          page,
          "knowledge.sources.ingest",
          { sourceId: row.sourceId, expectedRevision: row.sourceRevision },
          "m11-ingest-" + name,
        ),
      ).toMatchObject({ accepted: 2 });
    }
    expect(native[0]!.nativeSessionId).toBe(native[1]!.nativeSessionId);
    expect(configuredSources[0]!.sourceId).not.toBe(configuredSources[1]!.sourceId);
    const [box, lab] = configuredSources as [Configure, Configure];
    const boxBefore = await call<Session>(page, "knowledge.sessions.read", { sourceId: box.sourceId });
    const labBefore = await call<Session>(page, "knowledge.sessions.read", { sourceId: lab.sourceId });
    expect(boxBefore.messages[0]?.text).toBe("host-box 原句");
    expect(labBefore.messages[0]?.text).toBe("host-lab 原句");

    const key = await call<{ id: string; token: string }>(page, "access.keys.create", {
      purpose: "tool",
      name: "M11 synthetic consumer",
    });
    const policy = await call<{ revision: string }>(page, "knowledge.policy.read", {});
    await call(page, "knowledge.policy.update", {
      expectedRevision: policy.revision,
      grants: ["cli", "mcp:" + key.id].map((subject) => ({ subject, scope, purposes: ["recall", "evidence"] })),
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
    for (const capability of [
      "knowledge.describe",
      "knowledge.search",
      "knowledge.read",
      "knowledge.sessions.search",
      "knowledge.sessions.read",
    ]) {
      await call(page, "gateway.update", { capability, exposed: true });
    }
    await call(page, "gateway.mcp.update", { enabled: true });
    const cliPath = path.resolve(import.meta.dirname, "../../../apps/cli/dist/cli.mjs");
    const cli = async (name: string, input: object) => {
      const args = [cliPath, "call", name, "--vault", vault, "--input-json", JSON.stringify(input), "--json"];
      const { stdout } = await promisify(execFile)(process.execPath, args).catch((failure: unknown) => {
        if (typeof (failure as { stdout?: unknown }).stdout === "string")
          return { stdout: (failure as { stdout: string }).stdout };
        throw failure;
      });
      return JSON.parse(stdout);
    };
    const resolve = createRequire(cliPath).resolve;
    const { Client } = await import(pathToFileURL(resolve("@modelcontextprotocol/sdk/client/index.js")).href);
    const { StreamableHTTPClientTransport } = await import(
      pathToFileURL(resolve("@modelcontextprotocol/sdk/client/streamableHttp.js")).href
    );
    const client = new Client({ name: "m11-knowledge-combined", version: "1" });
    sdk = client;
    const endpoint = await page.evaluate(async () => (await window.huhuHost!.engine()).baseUrl);
    await client.connect(
      new StreamableHTTPClientTransport(new URL(endpoint + "/mcp"), {
        requestInit: { headers: { authorization: "Bearer " + key.token } },
      }),
    );
    const mcp = (name: string, args: object) => client.callTool({ name: name.replaceAll(".", "_"), arguments: args });
    expect(await client.listTools()).toMatchObject({
      tools: expect.arrayContaining([
        expect.objectContaining({ name: "knowledge_search", description: expect.stringContaining("auto") }),
        expect.objectContaining({ name: "knowledge_sessions_read" }),
      ]),
    });
    expect(await mcp("knowledge.describe", { scope })).toMatchObject({
      structuredContent: { data: { contractVersion: 2 } },
    });

    await call(
      page,
      "knowledge.sources.configure",
      { sourceId: box.sourceId, expectedRevision: box.configurationRevision, retain: true, permissions: {} },
      "m11-revoke-box",
    );
    const withdrawn = (
      await call<KnowledgeCapabilityOutput<"knowledge.sources.list">>(page, "knowledge.sources.list", { scope })
    ).sources.find((source) => source.sourceId === box.sourceId)!;
    await expect(
      call(
        page,
        "knowledge.sources.ingest",
        { sourceId: box.sourceId, expectedRevision: withdrawn.sourceRevision },
        "m11-ingest-withdrawn",
      ),
    ).rejects.toThrow("NOT_FOUND");
    const hiddenRef = boxBefore.messages[0]!.ref;
    const visibleRef = labBefore.messages[0]!.ref;
    expect(await cli("knowledge.read", { ref: hiddenRef })).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
    expect(await mcp("knowledge.read", { ref: hiddenRef })).toMatchObject({
      isError: true,
      content: [{ text: expect.stringContaining("NOT_FOUND") }],
    });
    expect(await mcp("knowledge.read", { ref: visibleRef })).toMatchObject({
      structuredContent: { data: { content: "host-lab 原句" } },
    });
    expect(JSON.stringify(await mcp("knowledge.sessions.search", { query: "原句", scope }))).not.toContain("host-box");

    await compileWiki(page, model, "铜湾.md", scope);
    const input = { view: "auto", query: "铜湾", scope };
    const search = await mcp("knowledge.search", input);
    expect((search.structuredContent.data as Search).route).toMatchObject({ reason: "wiki_match", used: ["wiki"] });
    const wiki = (search.structuredContent.data as Search).hits.find(({ corpus }) => corpus === "wiki");
    expect(wiki?.ref).toBeDefined();
    expect((await cli("knowledge.search", input)).data.hits).toEqual(
      expect.arrayContaining([expect.objectContaining({ ref: wiki!.ref })]),
    );
    const hit = (await mcp("knowledge.read", { ref: wiki!.ref })).structuredContent.data as Read;
    expect(hit.ref).toBe(wiki!.ref);
    const ref = hit.sourceRefs[0]!;
    const proof = (await mcp("knowledge.read", { ref })).structuredContent.data as Read;
    expect(proof).toMatchObject({ ref, content: expect.stringContaining(statement) });
    expect(await cli("knowledge.read", { ref })).toMatchObject({
      ok: true,
      data: { ref, revision: proof.revision, content: proof.content },
    });
    await page.keyboard.press("ControlOrMeta+k");
    const palette = page.getByTestId("command-palette");
    await palette.getByRole("combobox").fill("铜湾");
    await page
      .getByRole("listbox", { name: "搜索结果" })
      .getByRole("option", { name: /在知识库检索/ })
      .click();
    const memory = page.getByTestId("knowledge-memory");
    await expect(memory.getByLabel("知识查询")).toHaveValue("铜湾");
    await expect(memory.getByRole("status").filter({ hasText: "使用现行 Wiki" })).toBeVisible();
    await memory.getByRole("button", { name: "铜湾", exact: true }).first().click();
    const exact = memory.getByRole("dialog", { name: "准确版本" });
    await expect(exact).toContainText(wiki!.revision);
    await exact.getByRole("button", { name: "打开证据 1" }).click();
    await expect(exact.getByText(statement, { exact: true })).toBeVisible();
  } finally {
    try {
      await sdk?.close();
    } finally {
      try {
        await desktop?.close();
      } finally {
        await Promise.all([core.close(), model.close()]);
      }
    }
  }
});

test("M11 组合 3 回收站还原后墓碑继续约束查询、Wiki 与导出", async () => {
  test.setTimeout(90_000);
  const data = mkdtempSync(path.join(tmpdir(), "huhu-m11-xdg-"));
  const model = await wikiModel();
  let desktop: Awaited<ReturnType<typeof openApp>> | undefined;
  const original = "铜湾.md";
  const marker = "铜湾目前开放，独家证据 m11-forget-74ad。";
  try {
    desktop = await openApp({ XDG_DATA_HOME: data }, (vault) => {
      writeFileSync(path.join(vault, original), "---\ntags: [试验标签]\n---\n\n" + marker + "\n");
      writeFileSync(path.join(vault, "普通记录.md"), "正文 #正文标签\n");
    });
    const { page, vault } = desktop;
    await engineReady(page);
    await compileWiki(page, model, original, {});
    const found = await call<Search>(page, "knowledge.search", { view: "raw", query: "铜湾" });
    const originalRef = found.hits.find((hit) => hit.path === original)!.ref;
    const saved = await call<KnowledgeCapabilityOutput<"memory.remember">>(page, "memory.remember", {
      statement: marker,
      type: "decision",
      scope: {},
      core: true,
      sourceRefs: [originalRef],
    });
    const memory = await call<Read>(page, "knowledge.read", { ref: saved.ref });
    const wiki = (await call<Search>(page, "knowledge.search", { query: "铜湾", view: "wiki" })).hits[0]!;
    expect(JSON.stringify(wiki)).toContain("铜湾");
    expect(await call<Read>(page, "knowledge.read", { ref: wiki.ref })).toMatchObject({
      content: expect.stringContaining(marker),
    });

    await page.getByRole("button", { name: "知识库", exact: true }).first().click();
    await treeSettled(page);
    await page.getByTestId("notes-section-tags").click();
    await page.getByTestId("notes-tags-full-view").click();
    const rows = page.getByTestId("notes-explorer-tree");
    await expect(rows).toContainText("试验标签");
    await expect(rows).not.toContainText("普通记录");
    await expect(page.getByRole("button", { name: "正文标签", exact: true })).toHaveCount(0);
    await page.getByTestId("notes-section-all").click();
    await treeItem(page, original).click();
    await page.getByRole("button", { name: "文档详情", exact: true }).click();
    await page.getByTestId("note-inspector").getByRole("tab", { name: "来源", exact: true }).click();
    const source = page.getByRole("region", { name: "来源详情" });
    await expect(source).toContainText("Wiki 编译");
    await source.getByRole("button", { name: "铜湾", exact: true }).click();
    const exactVersion = page.getByRole("dialog", { name: "准确版本" });
    await expect(exactVersion).toContainText(wiki.revision);
    await exactVersion.getByRole("button", { name: "关闭", exact: true }).last().click();
    await page.getByTestId("note-inspector-close").click();
    await page.getByRole("tablist", { name: "知识库视图" }).getByRole("tab", { name: "记忆", exact: true }).click();
    await page.getByTestId("knowledge-memory").getByRole("row").filter({ hasText: marker }).click();
    await page.getByRole("region", { name: "记忆详情" }).getByRole("button", { name: "在编辑器中打开" }).click();
    await expect(page.getByTestId("markdown-editor").locator(".ProseMirror:visible")).toContainText(marker);
    const properties = await openNoteProperties(page);
    await expect(properties.locator('[data-testid="readonly-property-row"][data-key="memory"]')).toBeVisible();

    const zipLimits = { archiveBytes: 10_000_000, entryBytes: 2_000_000, totalBytes: 15_000_000, entries: 300 };
    const beforeZip = path.join(data, "before.zip");
    await call(page, "vault.exportPackage", { dest: beforeZip, purpose: "share" });
    const beforeEntries = readBoundedZip(readFileSync(beforeZip), zipLimits);
    const memoryBytes = readFileSync(path.join(vault, memory.path!));
    expect(memoryBytes.toString("utf8")).toContain(marker);
    expect(beforeEntries.get(memory.path!)).toEqual(new Uint8Array(memoryBytes));
    const independent = new Uint8Array(readFileSync(path.join(vault, "普通记录.md")));
    expect(beforeEntries.get("普通记录.md")).toEqual(independent);

    const directory = path.join(data, "Trash", "files");
    if (process.platform !== "linux") await stubSystemTrash(desktop.app, directory);
    await call(page, "notes.delete", { path: memory.path });
    const trash = path.join(directory, path.basename(memory.path!));
    expect(readFileSync(trash, "utf8")).toContain(marker);
    const receipt = await call<KnowledgeCapabilityOutput<"memory.forget">>(page, "memory.forget", {
      mode: "apply",
      ref: memory.ref,
      expectedRevision: memory.revision,
    });
    expect(receipt).toMatchObject({ mode: "apply", deletionEpoch: 1 });
    renameSync(trash, path.join(vault, memory.path!));
    expect(existsSync(path.join(vault, memory.path!))).toBe(true);
    await expect(call(page, "notes.read", { path: memory.path })).rejects.toThrow("NOT_FOUND");
    await expect(call(page, "knowledge.read", { ref: memory.ref })).rejects.toThrow("NOT_FOUND");
    await expect(call(page, "knowledge.read", { ref: wiki.ref })).rejects.toThrow("NOT_FOUND");
    await expect
      .poll(async () =>
        JSON.stringify(await call<Search>(page, "knowledge.search", { view: "auto", query: "m11-forget-74ad" })),
      )
      .not.toContain(marker);
    expect(
      (await call<KnowledgeCapabilityOutput<"knowledge.context.get">>(page, "knowledge.context.get", {})).items,
    ).toEqual([]);

    const zip = path.join(data, "share.zip");
    await call(page, "vault.exportPackage", { dest: zip, purpose: "share" });
    const entries = readBoundedZip(readFileSync(zip), zipLimits);
    expect([...entries.keys()].some((name) => name.endsWith(memory.path!))).toBe(false);
    expect(entries.get("普通记录.md")).toEqual(independent);
    expect([...entries.values()].some((content) => Buffer.from(content).includes(marker))).toBe(false);
    expect(readFileSync(path.join(vault, original), "utf8")).toContain(marker);
  } finally {
    try {
      await desktop?.close();
    } finally {
      try {
        await model.close();
      } finally {
        rmTree(data);
      }
    }
  }
});
