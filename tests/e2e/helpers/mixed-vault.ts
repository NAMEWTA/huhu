import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { expect, type Page } from "@playwright/test";
import type { TaskDto } from "../../../packages/contracts/src/index.js";
import { mcpRequest, openMcpSession } from "../../../packages/kernel/test/fixtures/mcp-http.js";
import { buildTaskBody, OperationLog, SemanticRepository, VaultFiles } from "../../../packages/vault/src/index.js";
import {
  attachmentPath,
  hidden,
  query,
  scopedPath,
  sha256,
  shared,
  subjects,
  taskId,
  taskTitle,
  verifyMcpRead,
  verifySearch,
  type Subject,
  type ToolResult,
} from "../../perf/mixed-protocol.js";
import { call } from "../knowledge/session-slow-bridge.js";

export type RecordData = (name: string, data: unknown) => void;
export type Task = Pick<TaskDto, "id" | "title" | "body" | "version" | "path" | "inputRevision">;

export function seedMixedVault(vault: string, save: RecordData) {
  const files = new VaultFiles(vault);
  const repository = new SemanticRepository(files, new OperationLog(files, path.join(vault, ".huhu", "operations")));
  const manifest: { path: string; sha256: string }[] = [];
  const put = (relative: string, bytes: string | Buffer) => {
    const file = path.join(vault, relative);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, bytes, { flag: "wx" });
    manifest.push({ path: relative, sha256: sha256(bytes) });
  };
  for (const [i, file] of shared.entries()) put(file, (i < 2 ? "tiebreak" : "ordinary") + " sample" + i + "\n");
  for (const [i, file] of hidden.entries()) put(file, "withheld " + (i % 2 ? "individual" : "tiebreak") + "\n");
  for (const subject of subjects) put(scopedPath(subject), "individual private" + subject + "\n");
  const stamp = "2026-01-01T00:00:00.000Z";
  const tasks = Array.from({ length: 1_000 }, (_, i) => {
    const title = taskTitle(i);
    const header = {
      title,
      type: "human",
      status: "open",
      completedAt: null,
      order: i,
      origin: { kind: "desktop" },
      createdAt: stamp,
      updatedAt: stamp,
    };
    const { step, entity } = repository.prepareCreate("task", header, buildTaskBody("original"), taskId(i));
    assert.equal(step.path, `.huhu/tasks/items/${title}--${taskId(i)}.md`);
    put(step.path, step.bytes);
    return { id: entity.id, path: step.path, version: entity.version, title, body: "original", inputRevision: 1 };
  });
  save("seed", { version: "mixed-v1", digest: sha256(JSON.stringify(manifest)), manifest, tasks });
  return tasks;
}

export async function checkSeed(page: Page, tasks: Task[]) {
  const actual = await call<TaskDto[]>(page, "tasks.list", {});
  assert.equal(actual.length, tasks.length);
  const byId = new Map(actual.map((task) => [task.id, task]));
  for (const task of tasks) {
    const row = byId.get(task.id);
    assert(row && row.status === "open" && !row.readOnly && !row.problems.length, task.id);
    const { id, title, path, body, inputRevision, version } = row;
    assert.deepEqual({ id, title, path, body, inputRevision, version }, task);
  }
  await expect
    .poll(
      async () => {
        const result = await call<{ indexing: boolean; hits: { path: string }[] }>(page, "vault.search", {
          query: "withheld",
          limit: 1,
        });
        return !result.indexing && result.hits.length === 1 && hidden.includes(result.hits[0]!.path);
      },
      { timeout: 90_000 },
    )
    .toBe(true);
}

type Mark = (stage: string, data?: unknown) => void;

export class McpRejection extends Error {}

async function connect(endpoint: string, token: string) {
  const session = await openMcpSession(endpoint, token);
  async function rpc<T>(method: string, params: object, id: string, mark?: Mark) {
    const body = { jsonrpc: "2.0", id, method, params };
    mark?.("request", { bytes: Buffer.byteLength(JSON.stringify(body)) });
    const response = await mcpRequest(endpoint, token, body, session, { signal: AbortSignal.timeout(60_000) });
    mark?.("headers", { status: response.status });
    const raw = await response.text();
    mark?.("response", { bytes: Buffer.byteLength(raw) });
    if (response.status !== 200) throw new McpRejection(`MCP HTTP ${response.status} ${raw.slice(0, 512)}`);
    const reply = JSON.parse(raw) as { id: string; result?: T; error?: unknown };
    assert.equal(reply.id, id);
    if (reply.error || !reply.result) throw new McpRejection(JSON.stringify(reply.error ?? reply));
    return reply.result;
  }
  const { tools } = await rpc<{ tools: { name: string }[] }>("tools/list", {}, "discovery");
  const names = tools.map((tool) => tool.name);
  for (const name of ["vault_search", "vault_indexEntries"]) assert(names.includes(name), "MCP 未发现 " + name);
  async function invoke<T>(name: string, input: object, id: string, mark?: Mark) {
    const result = await rpc<ToolResult<T>>("tools/call", { name, arguments: input }, id, mark);
    if (result.isError) throw new McpRejection(JSON.stringify(result.content));
    return result;
  }
  return {
    names,
    index: async (phase: string) => verifyMcpRead(await invoke<Entry[]>("vault_indexEntries", {}, "index-" + phase)),
    async search(ordinal: number, id: string, mark?: Mark) {
      const result = await invoke<ReturnType<typeof query>["expected"]>("vault_search", query(ordinal).input, id, mark);
      mark?.("result", { structuredContent: result.structuredContent, content: result.content });
      verifyMcpRead(result, (data) => verifySearch(ordinal, data));
    },
  };
}

type Entry = { type: string; path: string; size: number };
const paths = (entries: Entry[]) =>
  entries
    .filter((entry) => entry.type === "file")
    .map((entry) => entry.path)
    .sort();

export async function openSearch(page: Page, tasks: Task[], save: RecordData) {
  const keys = [];
  for (const subject of subjects) {
    const key = await call<{ id: string; token: string }>(page, "access.keys.create", {
      purpose: "tool",
      name: "mixed " + subject,
    });
    const scope = { scopeId: "scope-" + subject };
    await call(
      page,
      "knowledge.sources.configure",
      {
        registration: { kind: "vault", path: scopedPath(subject) },
        expectedRevision: "r0",
        scope,
        permissions: { recall: true },
      },
      "mixed-source-" + subject,
    );
    keys.push({ subject, scope, key });
  }
  assert.notEqual(keys[0]!.key.id, keys[1]!.key.id);
  const policy = await call<{ revision: string }>(page, "knowledge.policy.read", {});
  const grants = keys.map(({ key, scope }) => ({ subject: "mcp:" + key.id, scope, purposes: ["recall"] }));
  const vaultRule = { path: "Restricted", permissions: { recall: false } };
  const applied = await call<{ grants: typeof grants; vaultRules: (typeof vaultRule)[] }>(
    page,
    "knowledge.policy.update",
    { expectedRevision: policy.revision, grants, vaultRule },
  );
  assert.deepEqual(applied.grants, grants);
  assert.deepEqual(applied.vaultRules, [vaultRule]);
  const resources = { "knowledge.scopes": keys.map(({ scope }) => scope.scopeId) };
  const preview = await call<{ revision: number; catalogRevision: string }>(page, "gateway.policy.preview", {
    resources,
  });
  await call(page, "gateway.policy.update", {
    resources,
    expectedRevision: preview.revision,
    catalogRevision: preview.catalogRevision,
  });
  for (const capability of ["vault.search", "vault.indexEntries"])
    await call(page, "gateway.update", { capability, exposed: true });
  const listener = await call<{ enabled: boolean; url: string }>(page, "gateway.mcp.update", { enabled: true });
  const endpoint = await page.evaluate(async () => (await window.huhuHost.engine()).baseUrl + "/mcp");
  assert(listener.enabled && listener.url === endpoint);
  const clients = new Map<Subject, Awaited<ReturnType<typeof connect>>>();
  for (const { subject, key } of keys) clients.set(subject, await connect(endpoint, key.token));
  save("access", {
    grants,
    resources,
    vaultRule,
    tools: keys.map(({ subject, key }) => ({ subject, credentialId: key.id, names: clients.get(subject)!.names })),
  });

  async function inventory(phase: "before" | "after", groups: number) {
    const taskPaths = tasks.map((task) => task.path);
    const all = paths(await call<Entry[]>(page, "vault.indexEntries", {}));
    const assets = Array.from({ length: groups }, (_, group) => attachmentPath(group));
    save(phase + "-desktop", { count: all.length, paths: all });
    assert.deepEqual(all, [...shared, ...hidden, ...subjects.map(scopedPath), ...taskPaths, ...assets].sort());
    for (const subject of subjects) {
      const visible = paths(await clients.get(subject)!.index(phase));
      const corpus = visible.filter((p) => !p.startsWith(".huhu/tasks/items/") && p.endsWith(".md"));
      save(phase + "-" + subject, {
        corpus,
        paths: visible,
        total: all.length,
        visible: visible.length,
        fraction: visible.length / all.length,
      });
      assert.deepEqual(visible, [...shared, scopedPath(subject), ...taskPaths].sort());
      assert.equal(corpus.length, 5_000);
    }
  }
  await inventory("before", 0);
  const search = (ordinal: number, id: string, mark?: Mark) =>
    clients.get(query(ordinal).subject)!.search(ordinal, id, mark);
  for (let ordinal = 0; ordinal < 6; ordinal++) {
    const probe: unknown[] = [];
    const start = performance.now();
    try {
      await search(ordinal, "probe-" + ordinal, (stage, data) =>
        probe.push({ stage, msSinceStart: performance.now() - start, data }),
      );
    } finally {
      save("probe-" + ordinal, probe);
    }
  }
  return { search, inventory };
}
