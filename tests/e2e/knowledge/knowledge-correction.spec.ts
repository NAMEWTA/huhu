import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { chromium, expect, test, type Page } from "@playwright/test";
import type { KnowledgeCapabilityOutput } from "../../../packages/contracts/src/knowledge-capabilities.js";
import { wikiModel } from "../../../plugins/notes/test/fixtures/wiki-model.js";
import { openApp, rmTree, stopVaultCore } from "../helpers/launch.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { call, engineReady } from "./session-slow-bridge.js";

type Search = KnowledgeCapabilityOutput<"knowledge.search">;
type Read = KnowledgeCapabilityOutput<"knowledge.read">;
type Snapshot = KnowledgeCapabilityOutput<"knowledge.context.get">;
type Reader = { call(name: string, input: object): Promise<unknown> };
type Tools = Reader & { tools(): Promise<Set<string>>; onDisconnect(listener: () => void): () => void };
type Examples = {
  cliKnowledge(options: { vault: string; executable: string; prefix: string[] }): Tools;
  mcpKnowledge(options: { url: string; token: string }): Promise<Tools & { close(): Promise<void> }>;
  knowledgeSession(options: { clearDerived(): void; context: { scope: typeof scope } }): {
    bind(source: Tools): void;
    disconnect(): void;
    forModel<T>(
      start: (snapshot: Snapshot, selection: { pages: { ref: string }[]; omitted: number }) => T,
      options: { query: string; maxBytes?: number },
    ): Promise<T>;
  };
};

const scope = { scopeId: "scope-package", projectId: "铜湾" };
const original = "项目使用 npm";
const corrected = "项目使用 pnpm";
const note = "工具决策.md";
const evidence = "铜湾构建采用 pnpm。";
const query = { view: "auto", query: "pnpm", scope };
const read = (page: Page, ref: string) => call<Read>(page, "knowledge.read", { ref });
const search = (page: Page) => call<Search>(page, "knowledge.search", query);

test.use({ trace: "off", screenshot: "off", video: "off" });

async function createEvidence(page: Page, vault: string) {
  const plugins = await call<{ id: string; runtimeState: string }[]>(page, "plugins.list", {});
  expect(
    plugins
      .filter((plugin) => plugin.runtimeState === "active")
      .map(({ id }) => id)
      .sort(),
  ).toEqual(["automations", "mcp", "notes", "tasks"]);
  const quick = page.getByTestId("global-create");
  const form = page.getByTestId("quick-new-note");
  const open = async () => {
    await quick.click();
    await page.getByRole("button", { name: "新建笔记" }).click();
    await form.getByLabel("笔记名称").fill(path.parse(note).name);
  };
  await open();
  await page.keyboard.press("Escape");
  await expect(quick).toBeFocused();
  expect(existsSync(path.join(vault, note))).toBe(false);
  await open();
  await form.getByRole("button", { name: "创建笔记", exact: true }).click();
  const editor = page.getByTestId("markdown-editor").locator(".ProseMirror");
  await editor.click();
  await editor.press("ControlOrMeta+End");
  await editor.press("Enter");
  await page.keyboard.insertText(evidence);
  await expect.poll(() => readFileSync(path.join(vault, note), "utf8")).toContain(evidence);
  await expect(form).toBeHidden();
  await expect(page.getByTestId("markdown-editor")).toContainText(evidence);
  expect(readdirSync(vault).filter((file) => file.startsWith(path.parse(note).name))).toEqual([note]);
  await page.getByRole("button", { name: "收藏笔记", exact: true }).click();
  await expect(page.getByRole("button", { name: "取消收藏", exact: true })).toHaveAttribute("aria-pressed", "true");
  expect(await call(page, "knowledge.search", { view: "memory", query: "*" })).toMatchObject({ hits: [] });
}

async function correctInEditor(page: Page, vault: string) {
  // The dialog only sets projectId. Delegated readers also require a scopeId.
  const saved = await call<KnowledgeCapabilityOutput<"memory.remember">>(page, "memory.remember", {
    statement: original,
    type: "decision",
    scope,
  });
  const before = await read(page, saved.ref!);
  expect(before.content).toBe(original);
  const file = path.join(vault, before.path!);
  expect(readFileSync(file, "utf8")).toContain(original);
  await page.getByTestId("notes-module").getByText("记忆", { exact: true }).first().click();
  const memory = page.getByTestId("knowledge-memory");
  await memory.getByRole("row").filter({ hasText: original }).dblclick();
  await memory.getByRole("button", { name: "在编辑器中打开" }).click();
  const editor = page.getByTestId("markdown-editor").locator(".ProseMirror:visible").first();
  await editor.getByText(original, { exact: true }).click();
  await page.keyboard.press("End");
  for (let n = 0; n < 3; n++) await page.keyboard.press("ArrowLeft");
  await page.keyboard.insertText("p");
  await expect(editor).toContainText(corrected);
  await page.keyboard.press("ControlOrMeta+s");
  await expect.poll(() => readFileSync(file, "utf8")).toContain(corrected);
  await expect.poll(async () => (await search(page)).hits).toMatchObject([{ id: before.id, snippet: corrected }]);
  const after = await read(page, (await search(page)).hits[0]!.ref);
  expect(after).toMatchObject({ id: before.id, path: before.path, content: corrected });
  expect(after.historical).not.toBe(true);
  expect(after.revision).not.toBe(before.revision);
  await expect(read(page, before.ref)).rejects.toThrow("VERSION_CONFLICT");
  return { before, after };
}

async function externalEdit(page: Page, vault: string, after: Read) {
  expect(await read(page, after.ref)).toMatchObject({ content: corrected, revision: after.revision });
  const file = path.join(vault, after.path!);
  const text = readFileSync(file, "utf8").trimEnd() + "\n\n## 工作区\n\n铜湾统一锁文件\n";
  writeFileSync(file, text);
  await expect
    .poll(async () => (await search(page)).hits.some((hit) => hit.id === after.id && hit.revision !== after.revision), {
      timeout: 20_000,
    })
    .toBe(true);
  const result = await search(page);
  expect(result).toMatchObject({
    route: { reason: "memory_match", used: ["memory"] },
    coverage: { state: "partial", reason: "no_manifest" },
  });
  const current = await read(page, result.hits[0]!.ref);
  expect(current).toMatchObject({
    id: after.id,
    path: after.path,
    content: corrected + "\n\n## 工作区\n\n铜湾统一锁文件",
  });
  expect(current.revision).not.toBe(after.revision);
  expect(await call(page, "knowledge.read", { ref: current.ref, section: "工作区" })).toMatchObject({
    content: expect.stringContaining("铜湾统一锁文件"),
  });
  await expect(read(page, after.ref)).rejects.toThrow("VERSION_CONFLICT");
  expect(readFileSync(file, "utf8")).toBe(text);
  expect(readdirSync(path.dirname(file))).toEqual([path.basename(file)]);
  return current;
}

async function prepareCollection(
  page: Page,
  vault: string,
  model: Awaited<ReturnType<typeof wikiModel>>,
  current: Read,
) {
  const outside = { scopeId: "scope-private", projectId: "内港" };
  mkdirSync(path.join(vault, "内港"));
  writeFileSync(path.join(vault, "内港", note), "内港私有 pnpm 决策");
  const register = (file: string, target: typeof scope) =>
    call<KnowledgeCapabilityOutput<"knowledge.sources.configure">>(
      page,
      "knowledge.sources.configure",
      {
        registration: { kind: "vault", path: file },
        expectedRevision: "r0",
        scope: target,
        permissions: { recall: true, evidence: true, wiki: true, model: true },
      },
      "correction-source-" + target.scopeId,
    );
  const source = await register(note, scope);
  await register("内港/" + note, outside);
  const core = await call<KnowledgeCapabilityOutput<"memory.remember">>(page, "memory.remember", {
    statement: "查阅工程工具决策",
    type: "reference",
    scope,
    core: true,
  });
  const candidate = await call<KnowledgeCapabilityOutput<"memory.propose">>(page, "memory.propose", {
    statement: "pnpm 待审建议",
    type: "fact",
    scope,
  });
  for (let i = 1; i <= 6; i++) {
    await call(page, "memory.remember", { statement: "BatchRecall 样本 " + i, type: "fact", scope });
  }
  await call(page, "knowledge.model.configure", {
    endpoint: model.endpoint,
    model: "wiki-fixture",
    enabled: true,
    expectedRevision: null,
  });
  await expect
    .poll(() => call(page, "vault.search", { query: "pnpm" }))
    .toMatchObject({ hits: expect.arrayContaining([expect.objectContaining({ path: note })]) });
  await page.keyboard.press("ControlOrMeta+k");
  const palette = page.getByTestId("command-palette");
  await palette.getByRole("combobox").fill("铜湾构建");
  const results = page.getByRole("listbox", { name: "搜索结果" });
  await expect(results.getByRole("option").filter({ has: page.getByText(note, { exact: true }) })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(palette).toBeHidden();
  expect((await search(page)).hits).toMatchObject([{ ref: current.ref }]);
  expect(model.calls).toHaveLength(0);
  await call(page, "wiki.compile", { scope, sourceIds: [source.sourceId] }, "correction-compile");
  await expect
    .poll(
      async () =>
        (await call<KnowledgeCapabilityOutput<"wiki.status">>(page, "wiki.status", { scope })).latestAttempt?.state,
      { timeout: 48_000 },
    )
    .toBe("success");
  expect(model.calls.length).toBeGreaterThan(0);
  const directory = path.join(vault, path.dirname(path.dirname(current.path!)), "_index.md");
  expect(readFileSync(directory, "utf8")).toContain(current.path!);
  return { outside, core, candidate, calls: model.calls.length };
}

const capabilities = [
  "knowledge.describe",
  "knowledge.search",
  "knowledge.read",
  "knowledge.context.get",
  "knowledge.context.check",
];

async function grantReaders(page: Page, webId: string) {
  await call(page, "plugins.setEnabled", { id: "mcp", enabled: true });
  const key = await call<{ id: string; token: string }>(page, "access.keys.create", {
    purpose: "tool",
    name: "联查只读测试",
  });
  const initial = await call<{ revision: string }>(page, "knowledge.policy.read", {});
  const grants = ["cli", webId, "mcp:" + key.id].map((subject) => ({
    subject,
    scope,
    purposes: ["recall", "evidence"],
  }));
  const policy = await call<{ revision: string }>(page, "knowledge.policy.update", {
    expectedRevision: initial.revision,
    grants,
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
  for (const capability of capabilities) await call(page, "gateway.update", { capability, exposed: true });
  await call(page, "gateway.mcp.update", { enabled: true });
  const { mcp } = await call<{ mcp: { url: string } }>(page, "gateway.get", {});
  return {
    connection: { url: mcp.url, token: key.token },
    revoke: () =>
      call(page, "knowledge.policy.update", {
        expectedRevision: policy.revision,
        grants: grants.filter(({ subject }) => subject === "cli"),
      }),
  };
}

const ranks = (result: Search) =>
  result.hits.map(({ ref, revision, relevance }) => ({ ref, revision, rank: relevance.rank }));

async function compareReaders(page: Page, readers: Reader[], current: Read, coreRef: string, candidateRef: string) {
  const auto = await search(page);
  expect(auto.route.reason).toBe("mixed_match");
  expect(auto.hits).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ corpus: "wiki" }),
      expect.objectContaining({ ref: current.ref }),
    ]),
  );
  const raw = await call<Search>(page, "knowledge.search", { ...query, view: "raw" });
  expect(raw.hits).toMatchObject([{ path: note, contentKind: "source" }]);
  const source = raw.hits[0]!;
  const snapshot = await call<Snapshot>(page, "knowledge.context.get", { scope });
  expect(snapshot.items).toMatchObject([{ ref: coreRef }]);
  for (const reader of readers) {
    const result = (await reader.call("knowledge.search", query)) as Search;
    expect(ranks(result)).toEqual(ranks(auto));
    expect(await reader.call("knowledge.context.get", { scope })).toMatchObject({ items: snapshot.items });
    expect(await reader.call("knowledge.read", { ref: current.ref })).toMatchObject({
      content: current.content,
      revision: current.revision,
    });
    // Omit scope here so a second same-name source cannot be hidden by a client-side filter.
    expect(await reader.call("knowledge.search", { query: query.query, view: "raw" })).toMatchObject({
      hits: [{ ref: source.ref, path: note }],
    });
    expect(await reader.call("knowledge.read", { ref: source.ref })).toMatchObject({
      content: expect.stringContaining(evidence),
      revision: source.revision,
    });
    await expect(reader.call("knowledge.read", { ref: candidateRef })).rejects.toThrow("NOT_FOUND");
  }
  expect(await call(page, "knowledge.context.get", { scope })).toMatchObject({
    knowledgeRevision: snapshot.knowledgeRevision,
  });
  return source;
}

async function revokeMidQuery(
  examples: Examples,
  mcp: Tools,
  web: Reader,
  revoke: () => Promise<unknown>,
  current: Read,
) {
  const paged = { ...query, limit: 1 };
  const first = (await web.call("knowledge.search", paged)) as Search;
  expect(first.nextCursor).toBeTruthy();
  const snapshot = (await web.call("knowledge.context.get", { scope })) as Snapshot;
  const derived = new Set<string>();
  const session = examples.knowledgeSession({ context: { scope }, clearDerived: () => derived.clear() });
  let withdrew = false;
  let delivered = false;
  try {
    session.bind({
      ...mcp,
      async call(name, input) {
        const result = await mcp.call(name, input);
        // Change the real policy after selection, before the SDK can read any selected page.
        if (name === "knowledge.search" && (input as { query: string }).query === query.query) {
          expect((result as Search).hits.map(({ ref }) => ref)).toContain(current.ref);
          await revoke();
          withdrew = true;
        }
        return result;
      },
    });
    const batch = await session.forModel((_, selection) => selection, { query: "BatchRecall", maxBytes: 8000 });
    expect(batch.pages.length).toBeGreaterThan(0);
    expect(batch.pages.length).toBeLessThanOrEqual(5);
    expect(batch.pages.length + batch.omitted).toBe(6);
    for (const item of batch.pages) derived.add(item.ref);
    expect(derived.size).toBe(batch.pages.length);
    const pending = session.forModel(
      () => {
        delivered = true;
      },
      { query: query.query, maxBytes: 8000 },
    );
    await expect(pending).rejects.toThrow("HUHU_SNAPSHOT_INVALID");
    expect(withdrew).toBe(true);
    expect(delivered).toBe(false);
    expect(derived.size).toBe(0);
  } finally {
    session.disconnect();
  }
  expect(await web.call("knowledge.context.check", { scope, snapshotId: snapshot.snapshotId })).toMatchObject({
    valid: false,
    rebuildRequired: true,
  });
  await expect(web.call("knowledge.search", { ...paged, cursor: first.nextCursor })).rejects.toThrow("INVALID_INPUT");
  for (const reader of [web, mcp]) {
    await expect(reader.call("knowledge.read", { ref: current.ref })).rejects.toThrow("NOT_FOUND");
    expect(await reader.call("knowledge.search", { query: query.query })).toMatchObject({ hits: [] });
  }
}

async function crossCheck(
  page: Page,
  vault: string,
  current: Read,
  before: Read,
  collection: Awaited<ReturnType<typeof prepareCollection>>,
) {
  const cliRoot = path.resolve(import.meta.dirname, "../../../apps/cli");
  const examples = (await import(pathToFileURL(path.join(cliRoot, "examples/knowledge-context.mjs")).href)) as Examples;
  const cli = examples.cliKnowledge({
    vault,
    executable: process.execPath,
    prefix: [path.join(cliRoot, "dist/cli.mjs")],
  });
  const access = await createWebAccess(page, await startLocalHost(page), "工具决策读者");
  const browser = await chromium.launch();
  try {
    const tab = await browser.newPage();
    await connectWebWorkbench(tab, access.link);
    await expect(tab.getByTestId("home-dashboard")).toBeVisible();
    const web: Reader = { call: (name, input) => call(tab, name, input) };
    const { connection, revoke } = await grantReaders(page, access.id);
    const mcp = await examples.mcpKnowledge(connection);
    try {
      for (const client of [cli, mcp]) {
        const names = await client.tools();
        for (const name of capabilities) expect(names.has(name)).toBe(true);
        for (const name of ["knowledge.cite", "memory.remember", "knowledge.index.status", "knowledge.index.rebuild"])
          expect(names.has(name)).toBe(false);
      }
      const source = await compareReaders(
        page,
        [web, cli, mcp],
        current,
        collection.core.ref!,
        collection.candidate.ref!,
      );
      const visible = (await web.call("knowledge.search", { query: query.query })) as Search;
      const navigation = (await web.call("knowledge.context.get", {})) as Snapshot;
      const hidden = await call<KnowledgeCapabilityOutput<"memory.remember">>(page, "memory.remember", {
        statement: "内港私有 pnpm pnpm",
        type: "fact",
        scope: collection.outside,
        core: true,
      });
      expect((await read(page, hidden.ref!)).content).toContain("内港私有");
      expect(ranks((await web.call("knowledge.search", { query: query.query })) as Search)).toEqual(ranks(visible));
      expect(await web.call("knowledge.context.get", {})).toMatchObject({
        items: navigation.items,
        contentHash: navigation.contentHash,
      });
      await expect(web.call("knowledge.read", { ref: hidden.ref })).rejects.toThrow("NOT_FOUND");

      await revokeMidQuery(examples, mcp, web, revoke, current);
      expect(await cli.call("knowledge.read", { ref: current.ref })).toMatchObject({
        content: current.content,
        revision: current.revision,
      });
      const bytes = readFileSync(path.join(vault, current.path!));
      expect(
        await call(page, "memory.forget", { mode: "apply", ref: current.ref, expectedRevision: current.revision }),
      ).toMatchObject({ mode: "apply" });
      const copy = "同步副本.md";
      writeFileSync(path.join(vault, copy), bytes);
      await expect(call(page, "notes.read", { path: copy })).rejects.toThrow("NOT_FOUND");
      for (const ref of [current.ref, before.ref]) {
        await expect(cli.call("knowledge.read", { ref, freshness: "allow_stale" })).rejects.toThrow("NOT_FOUND");
        await expect(call(page, "knowledge.read", { ref, freshness: "allow_stale" })).rejects.toThrow("NOT_FOUND");
      }
      expect(await cli.call("knowledge.search", { ...query, view: "memory" })).toMatchObject({ hits: [] });
      expect(await cli.call("knowledge.read", { ref: source.ref })).toMatchObject({
        content: expect.stringContaining(evidence),
      });
      expect(readFileSync(path.join(vault, note), "utf8")).toContain(evidence);
    } finally {
      await mcp.close();
    }
  } finally {
    await browser.close();
  }
}

test("更正后联查与查询中撤权使用同一修订，遗忘后保留原件", async () => {
  test.setTimeout(180_000);
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-knowledge-correction-"));
  const env = { HUHU_VAULT: vault };
  const model = await wikiModel();
  try {
    const first = await openApp(env);
    let revisions: Awaited<ReturnType<typeof correctInEditor>>;
    try {
      await engineReady(first.page);
      await createEvidence(first.page, vault);
      revisions = await correctInEditor(first.page, vault);
    } finally {
      await first.close();
      await stopVaultCore(vault);
    }
    const second = await openApp(env);
    try {
      await engineReady(second.page);
      const current = await externalEdit(second.page, vault, revisions.after);
      const collection = await prepareCollection(second.page, vault, model, current);
      await crossCheck(second.page, vault, current, revisions.before, collection);
      expect(model.calls).toHaveLength(collection.calls);
    } finally {
      await second.close();
    }
  } finally {
    await model.close();
    await stopVaultCore(vault);
    rmTree(vault);
  }
});
