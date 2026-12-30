import { seedPluginPreferences } from "../../../apps/engine/test/fixtures/plugin-preferences.js";
import { randomUUID } from "node:crypto";
import { mkdtempDisposableSync, readFileSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  decodeKnowledgeRef,
  type CapabilityResult,
  type KnowledgeCapabilityName,
  type KnowledgeCapabilityOutput,
} from "@huhu/contracts";
import { KnowledgeCatalog } from "../src/engine/knowledge/catalog.js";
import { boot } from "../../../apps/engine/src/boot.js";
import { mcpRequest, mcpRpc, openMcpSession } from "../../../packages/kernel/test/fixtures/mcp-http.js";
import { expect, test, vi } from "vitest";
import { durableWait } from "./fixtures/durable-wait.js";

function success<T>(result: CapabilityResult<T>) {
  if (!result.ok) throw new Error(JSON.stringify(result.error));
  return result.data;
}

test(
  "offline raw recall, managed Markdown, candidate review and snapshot invalidation use one authority",
  async () => {
    using directory = mkdtempDisposableSync(path.join(tmpdir(), "huhu-recall-"));
    writeFileSync(path.join(directory.path, "项目 A.md"), "# 项目 A\n项目 A 采用 Qt6。\n");
    const engine = await boot({ vaultPath: directory.path, create: true });
    const call = <C extends KnowledgeCapabilityName>(capability: C, input: unknown) =>
      engine.dispatcher.call("desktop", {
        capability,
        input,
        requestId: randomUUID(),
        idempotencyKey: randomUUID(),
      }) as Promise<CapabilityResult<KnowledgeCapabilityOutput<C>>>;
    try {
      expect(success(await call("knowledge.describe", {}))).toMatchObject({
        contractVersion: 2,
        collections: [{ collectionId: "vault", views: ["raw"] }],
      });
      for (const query of ["Qt6", "项目 A.md", "项目 A.txt"]) {
        expect(success(await call("knowledge.search", { query }))).toMatchObject({
          hits: [],
          route: { reason: "no_match", used: [] },
          coverage: { state: "partial", reason: "no_manifest" },
        });
      }
      for (const invalid of [
        { query: "*" },
        { query: "*", view: "raw" },
        { query: "Qt6", collectionId: "vault" },
        { query: "Qt6", view: "raw", collectionId: "wiki-" + "0".repeat(24) },
        { query: "*", view: "memory", reviewOnly: true, knownAt: new Date().toISOString() },
        { query: "*", view: "memory", reviewOnly: true, freshness: "allow_stale" },
      ])
        expect(await call("knowledge.search", invalid)).toMatchObject({ ok: false, error: { code: "INVALID_INPUT" } });
      expect(await call("knowledge.search", { query: "Qt6", collectionId: "wiki-" + "0".repeat(24) })).toMatchObject({
        ok: false,
        error: { code: "NOT_FOUND" },
      });
      const raw = success(await call("knowledge.search", { query: "Qt6", view: "raw" }));
      const source = raw.hits[0]!;
      expect(source).toMatchObject({ path: "项目 A.md", contentKind: "source" });
      expect(success(await call("knowledge.read", { ref: source.ref }))).toMatchObject({
        content: expect.stringContaining("项目 A 采用 Qt6。"),
      });
      const input = {
        statement: "项目 A 采用 Qt6。",
        type: "decision",
        scope: { projectId: "项目 A" },
        sourceRefs: [source.ref],
        core: true,
      };
      const saved = success(await call("memory.remember", input));
      const duplicated = success(await call("memory.remember", input));
      expect(duplicated.ref).toBe(saved.ref);
      const memory = success(await call("knowledge.read", { ref: saved.ref }));
      expect(memory.path).toMatch(/^\.huhu\/knowledge\/wiki\/wiki-[0-9a-f]{24}\/memories\/mem-[a-z0-9]+\.md$/u);
      const folder = path.dirname(path.join(directory.path, memory.path!));
      expect(readdirSync(folder)).toEqual([path.basename(memory.path!)]);
      const page = readFileSync(path.join(directory.path, memory.path!), "utf8");
      expect(page).toContain(input.statement);
      expect(page).toContain(source.ref);
      expect(memory).toMatchObject({
        sourceRefs: [source.ref],
        rootEvidenceIds: source.rootEvidenceIds,
        trust: { status: "active", confirmed: true },
      });
      const auto = success(await call("knowledge.search", { query: "Qt6", view: "auto" }));
      const described = success(await call("knowledge.describe", { scope: input.scope }));
      const group = described.collections.find(({ views }) => views.includes("memory"))!;
      expect(group).toMatchObject({
        scope: input.scope,
        views: ["memory", "auto"],
        coverage: { state: "partial", reason: "no_manifest" },
      });
      expect(success(await call("knowledge.search", { query: "Qt6", collectionId: group.collectionId }))).toMatchObject(
        {
          route: { reason: "memory_match", used: ["memory"] },
          hits: [{ ref: saved.ref }],
          coverage: { reason: "no_manifest" },
        },
      );
      expect(
        await call("knowledge.search", { query: "Qt6", collectionId: group.collectionId, view: "wiki" }),
      ).toMatchObject({ ok: false, error: { code: "INVALID_INPUT" } });
      expect(auto.hits).toHaveLength(1);
      expect(auto.hits[0]?.contentKind).toBe("memory");
      expect(success(await call("knowledge.cite", { queryId: auto.queryId, refs: [source.ref] })).state).toBe(
        "committed",
      );
      const core = success(await call("knowledge.context.get", {}));
      expect(core.items).toMatchObject([{ ref: saved.ref, summary: "查阅决定及依据" }]);
      expect(JSON.stringify(core.items)).not.toContain(input.statement);
      expect(success(await call("knowledge.context.get", { maxBytes: 1 }))).toMatchObject({
        items: [],
        omittedCount: 1,
        truncated: true,
        budget: { budgetExceeded: true },
      });
      const scoped = success(await call("knowledge.context.get", { scope: input.scope }));
      expect(
        success(
          await call("knowledge.context.check", { snapshotId: scoped.snapshotId, scope: { projectId: "项目 B" } }),
        ).valid,
      ).toBe(false);
      const purpose = success(await call("knowledge.context.get", {}));
      expect(
        success(await call("knowledge.context.check", { snapshotId: purpose.snapshotId, purpose: "export" })).valid,
      ).toBe(false);
      expect(success(await call("knowledge.context.check", { snapshotId: core.snapshotId }))).toMatchObject({
        valid: true,
      });
      expect(
        await call("memory.correct", {
          ref: saved.ref,
          expectedRevision: "r999",
          statement: "Qt7",
          resolution: "correct",
          reason: "更正",
        }),
      ).toMatchObject({ ok: false, error: { code: "VERSION_CONFLICT" } });
      const proposal = { ...input, statement: "项目 A 使用 GTK4" };
      const candidate = success(await call("memory.propose", proposal));
      expect(success(await call("knowledge.search", { query: "*", view: "memory" })).hits).toMatchObject([
        { ref: saved.ref },
      ]);
      expect(
        success(await call("knowledge.search", { query: "*", view: "memory", reviewOnly: true })).hits,
      ).toMatchObject([{ ref: candidate.ref }]);
      const review = success(await call("knowledge.read", { ref: candidate.ref }));
      expect(review.trust.status).toBe("candidate");
      expect(readdirSync(folder)).toEqual([path.basename(memory.path!)]);
      expect(
        success(
          await call("memory.review", {
            ref: candidate.ref,
            expectedRevision: review.revision,
            action: "reject",
            suppressRepeat: true,
          }),
        ).state,
      ).toBe("committed");
      expect(await call("memory.propose", proposal)).toMatchObject({ ok: false, error: { code: "INVALID_INPUT" } });
      const corrected = success(
        await call("memory.correct", {
          ref: saved.ref,
          expectedRevision: memory.revision,
          statement: "项目 A 采用 Qt7。",
          reason: "更正",
          resolution: "correct",
        }),
      );
      expect(corrected.ref).not.toBe(saved.ref);
      expect(await call("knowledge.read", { ref: saved.ref })).toMatchObject({
        ok: false,
        error: { code: "VERSION_CONFLICT" },
      });
      expect(success(await call("knowledge.read", { ref: saved.ref, freshness: "allow_stale" }))).toMatchObject({
        historical: true,
        content: input.statement,
      });
      expect(await call("knowledge.cite", { queryId: auto.queryId, refs: [saved.ref] })).toMatchObject({ ok: false });
      expect(success(await call("knowledge.context.check", { snapshotId: core.snapshotId }))).toMatchObject({
        valid: false,
        reason: "SNAPSHOT_INVALIDATED",
      });
      const current = success(await call("knowledge.read", { ref: corrected.ref }));
      const beforeRebuild = success(await call("knowledge.context.get", {}));
      const activeBytes = readFileSync(path.join(directory.path, current.path!));
      expect(await engine.index.reindex()).toBe(true);
      expect(readFileSync(path.join(directory.path, current.path!))).toEqual(activeBytes);
      expect(success(await call("knowledge.read", { ref: corrected.ref }))).toMatchObject({
        content: "项目 A 采用 Qt7。",
        sourceRefs: [source.ref],
        revision: current.revision,
      });
      expect(success(await call("knowledge.context.check", { snapshotId: beforeRebuild.snapshotId }))).toMatchObject({
        valid: false,
        reason: "SNAPSHOT_INVALIDATED",
      });
      expect(
        success(await call("memory.forget", { mode: "apply", ref: corrected.ref, expectedRevision: current.revision })),
      ).toMatchObject({ mode: "apply", deletionEpoch: 1 });
      expect(await call("knowledge.read", { ref: corrected.ref })).toMatchObject({
        ok: false,
        error: { code: "NOT_FOUND" },
      });
    } finally {
      await engine.shutdown();
    }
  },
  durableWait(20_000),
);

test(
  "automatic reads bind the actor, exact filter, purpose, live query, policy and deletion epochs",
  async () => {
    using directory = mkdtempDisposableSync(path.join(tmpdir(), "huhu-supplement-"));
    writeFileSync(path.join(directory.path, "source.md"), "Saffron original");
    const engine = await boot({ vaultPath: directory.path, create: true });
    const call = <C extends KnowledgeCapabilityName>(
      capability: C,
      input: object,
      caller: "web:fixture" | "web:other" | "desktop" = "web:fixture",
    ) =>
      engine.dispatcher.call(caller, {
        capability,
        input,
        requestId: randomUUID(),
        idempotencyKey: randomUUID(),
      }) as Promise<CapabilityResult<KnowledgeCapabilityOutput<C>>>;
    const scope = { scopeId: "scope-saffron", projectId: "A" };
    const other = { scopeId: "scope-other", projectId: "B" };
    const denied = { ok: false, error: { code: "NOT_FOUND" } };
    try {
      const grants = [
        { subject: "web:fixture", scope, purposes: ["export"] },
        { subject: "web:other", scope, purposes: ["export"] },
        { subject: "web:fixture", scope: other, purposes: ["recall", "model"] },
      ];
      const policy = success(await call("knowledge.policy.update", { expectedRevision: "r0", grants }, "desktop"));
      const resources = { "knowledge.scopes": [scope.scopeId, other.scopeId] };
      const admin = async (capability: string, input: object) =>
        success(
          await engine.dispatcher.call("desktop", {
            capability,
            input,
            requestId: randomUUID(),
            idempotencyKey: randomUUID(),
          }),
        );
      const { revision, catalogRevision } = (await admin("gateway.policy.preview", { resources })) as {
        revision: number;
        catalogRevision: string;
      };
      await admin("gateway.policy.update", { expectedRevision: revision, catalogRevision, resources });
      success(
        await call(
          "knowledge.sources.configure",
          {
            registration: { kind: "vault", path: "source.md" },
            expectedRevision: "r0",
            scope,
            permissions: { recall: true, evidence: true, export: true },
          },
          "desktop",
        ),
      );
      const source = success(await call("knowledge.search", { query: "Saffron", view: "raw" }, "desktop")).hits[0]!.ref;
      const saved = success(
        await call(
          "memory.remember",
          { statement: "Saffron export", type: "fact", scope, sourceRefs: [source], core: true },
          "desktop",
        ),
      );
      const hidden = success(
        await call(
          "memory.remember",
          { statement: "Saffron recall", type: "fact", scope: other, core: true },
          "desktop",
        ),
      );
      const query = { query: "Saffron", limit: 5 };
      expect(success(await call("knowledge.search", query)).hits).toMatchObject([{ ref: hidden.ref }]);
      expect(await call("knowledge.search", { view: "memory", query: "*", reviewOnly: true })).toMatchObject(denied);
      const snapshot = async (purpose: string, filter?: typeof scope) => {
        const { snapshotId, policyEpoch, deletionEpoch } = success(
          await call("knowledge.context.get", { purpose, scope: filter }),
        );
        return { purpose, snapshotId, policyEpoch, deletionEpoch };
      };
      // The grant exists, but the memory itself has no model permission.
      const model = await snapshot("model");
      expect(success(await call("knowledge.search", { ...query, supplement: model })).hits).toEqual([]);
      const desktop = success(await call("knowledge.context.get", { purpose: "model" }, "desktop"));
      expect(desktop.items).toEqual([]);
      const desktopBinding = {
        purpose: "model",
        snapshotId: desktop.snapshotId,
        policyEpoch: desktop.policyEpoch,
        deletionEpoch: desktop.deletionEpoch,
      };
      expect(success(await call("knowledge.search", { ...query, supplement: desktopBinding }, "desktop")).hits).toEqual(
        [],
      );
      const supplement = await snapshot("export", scope);
      const search = { ...query, scope, supplement };
      for (const patch of [
        { scope: undefined },
        { scope: { scopeId: scope.scopeId } },
        { scope: other },
        { supplement: { ...supplement, purpose: "recall" } },
        { supplement: { ...supplement, policyEpoch: supplement.policyEpoch + 1 } },
      ]) {
        expect(await call("knowledge.search", { ...search, ...patch })).toMatchObject(denied);
      }
      expect(await call("knowledge.search", search, "web:other")).toMatchObject(denied);
      const selected = success(await call("knowledge.search", search));
      expect(selected.hits).toMatchObject([{ ref: saved.ref }]);
      const read = { ref: saved.ref, supplement: { ...supplement, queryId: selected.queryId } };
      expect(await call("knowledge.read", read, "web:other")).toMatchObject(denied);
      expect(await call("knowledge.read", { ...read, ref: hidden.ref })).toMatchObject(denied);
      for (const patch of [
        { purpose: "recall" },
        { deletionEpoch: supplement.deletionEpoch + 1 },
        { snapshotId: (await snapshot("export", scope)).snapshotId },
      ]) {
        expect(await call("knowledge.read", { ...read, supplement: { ...read.supplement, ...patch } })).toMatchObject(
          denied,
        );
      }
      expect(success(await call("knowledge.read", read)).content).toBe("Saffron export");
      expect(await call("knowledge.read", { ...read, ref: source })).toMatchObject(denied);
      grants[0]!.purposes.push("evidence");
      success(await call("knowledge.policy.update", { expectedRevision: policy.revision, grants }, "desktop"));
      expect(await call("knowledge.read", read)).toMatchObject(denied);
      const fresh = await snapshot("export", scope);
      const { queryId } = success(await call("knowledge.search", { ...search, supplement: fresh }));
      const next = { ...fresh, queryId };
      expect(await call("knowledge.read", { ref: source, supplement: next })).toMatchObject(denied);
      const page = success(await call("knowledge.read", { ref: saved.ref, supplement: next }));
      expect(success(await call("knowledge.read", { ref: source, supplement: next })).content).toContain(
        "Saffron original",
      );
      success(
        await call("memory.forget", { mode: "apply", ref: saved.ref, expectedRevision: page.revision }, "desktop"),
      );
      expect(await call("knowledge.read", { ref: source, supplement: next })).toMatchObject(denied);
      expect(await call("knowledge.search", { ...search, supplement: fresh })).toMatchObject(denied);
    } finally {
      await engine.shutdown();
    }
  },
  durableWait(30_000),
);

test(
  "review pagination skips an oversized candidate without losing later rows or charging its text",
  async () => {
    using directory = mkdtempDisposableSync(path.join(tmpdir(), "huhu-review-budget-"));
    const engine = await boot({ vaultPath: directory.path, create: true });
    const call = async <C extends KnowledgeCapabilityName>(capability: C, input: object) =>
      success(
        (await engine.dispatcher.call("desktop", {
          capability,
          input,
          requestId: randomUUID(),
          idempotencyKey: randomUUID(),
        })) as CapabilityResult<KnowledgeCapabilityOutput<C>>,
      );
    try {
      const proposal = { type: "fact", scope: {} };
      const large = await call("memory.propose", {
        ...proposal,
        statement: "超长条件",
        condition: "Only on weekdays. ".repeat(500),
      });
      // The exact ID sorts ahead of two lexical matches regardless of UUID order.
      const query = decodeKnowledgeRef(large.ref!).id;
      const a = await call("memory.propose", { ...proposal, statement: "甲 " + query });
      const b = await call("memory.propose", { ...proposal, statement: "乙 " + query });
      const input = { view: "memory", reviewOnly: true, query, limit: 1 };
      const first = await call("knowledge.search", input);
      expect(first).toMatchObject({
        budget: { budgetExceeded: true },
        dropped: 2,
        hits: [{ relevance: { rank: 2 } }],
        nextCursor: expect.any(String),
      });
      expect(first.budget.returnedChars).toBe(first.budget.sessionChars);
      const second = await call("knowledge.search", { ...input, cursor: first.nextCursor });
      expect(second.nextCursor).toBeUndefined();
      expect([...first.hits, ...second.hits].map(({ ref }) => ref).sort()).toEqual([a.ref, b.ref].sort());
      const all = await call("knowledge.search", { ...input, query: "*", limit: 20 });
      const rest = all.nextCursor
        ? (await call("knowledge.search", { ...input, query: "*", limit: 20, cursor: all.nextCursor })).hits
        : [];
      expect([...all.hits, ...rest].map(({ ref }) => ref).sort()).toEqual([a.ref, b.ref].sort());
    } finally {
      await engine.shutdown();
    }
  },
  durableWait(20_000),
);

test(
  "removing a core item preserves recall, and source settings match only the registered path",
  async () => {
    using directory = mkdtempDisposableSync(path.join(tmpdir(), "huhu-workbench-"));
    writeFileSync(path.join(directory.path, "项目 A.md"), "项目采用 Qt6。\n");
    writeFileSync(path.join(directory.path, "项目 A 附录.md"), "附录。\n");
    const engine = await boot({ vaultPath: directory.path, create: true });
    const call = <C extends KnowledgeCapabilityName>(capability: C, input: unknown) =>
      engine.dispatcher.call("desktop", {
        capability,
        input,
        requestId: randomUUID(),
        idempotencyKey: randomUUID(),
      }) as Promise<CapabilityResult<KnowledgeCapabilityOutput<C>>>;
    try {
      const pinned = success(
        await call("memory.remember", { statement: "保留在普通记忆", type: "fact", scope: {}, core: true }),
      );
      const pinnedItem = success(await call("knowledge.read", { ref: pinned.ref }));
      const oldCore = success(await call("knowledge.context.get", {}));
      expect(oldCore.items.map((item) => item.ref)).toContain(pinned.ref);
      expect(await call("memory.core.remove", { ref: pinned.ref, expectedRevision: "r999" })).toMatchObject({
        ok: false,
        error: { code: "VERSION_CONFLICT" },
      });
      const removed = success(
        await call("memory.core.remove", { ref: pinned.ref, expectedRevision: pinnedItem.revision }),
      );
      expect(success(await call("knowledge.context.check", { snapshotId: oldCore.snapshotId }))).toMatchObject({
        valid: false,
      });
      expect(success(await call("knowledge.context.get", {})).items).toEqual([]);
      expect(success(await call("knowledge.read", { ref: removed.ref }))).toMatchObject({
        content: "保留在普通记忆",
        trust: { status: "active" },
      });

      expect(success(await call("knowledge.sources.list", { path: "项目 A.md" })).sources).toEqual([]);
      for (const rel of ["项目 A.md", "项目 A 附录.md"]) {
        success(
          await call("knowledge.sources.configure", {
            registration: { kind: "vault", path: rel },
            expectedRevision: "r0",
            permissions: { recall: true },
          }),
        );
      }
      expect(success(await call("knowledge.sources.list", { path: "项目 A.md", limit: 1 }))).toMatchObject({
        sources: [{ locator: { kind: "vault", path: "项目 A.md" } }],
      });
      expect(success(await call("knowledge.sources.list", { path: "项目 A" })).sources).toEqual([]);
    } finally {
      await engine.shutdown();
    }
  },
  durableWait(20_000),
);

test("a single MCP session charges tools, resources and bootstrap, with bounds and revocation", async () => {
  using directory = mkdtempDisposableSync(path.join(tmpdir(), "huhu-recall-budget-"));
  writeFileSync(path.join(directory.path, "Budget.md"), "budget-canary " + "x".repeat(7000));
  seedPluginPreferences(directory.path, { mcp: true });
  const engine = await boot({ vaultPath: directory.path, create: true });
  const desktop = (capability: string, input: object) =>
    engine.dispatcher.call("desktop", { capability, input, requestId: randomUUID(), idempotencyKey: randomUUID() });
  try {
    const scope = { scopeId: "scope-budget", projectId: "test" };
    const credential = success(await desktop("access.keys.create", { purpose: "tool", name: "Budget fixture" })) as {
      id: string;
      token: string;
    };
    success(await desktop("gateway.mcp.update", { enabled: true }));
    success(
      await desktop("knowledge.policy.update", {
        expectedRevision: "r0",
        grants: [{ subject: `mcp:${credential.id}`, scope, purposes: ["recall"] }],
      }),
    );
    const resources = { "knowledge.scopes": [scope.scopeId] };
    const preview = success(await desktop("gateway.policy.preview", { resources })) as {
      revision: number;
      catalogRevision: string;
    };
    success(
      await desktop("gateway.policy.update", {
        resources,
        expectedRevision: preview.revision,
        catalogRevision: preview.catalogRevision,
      }),
    );
    const input = { statement: "预算内的完整事实", type: "fact", scope, core: true };
    success(await desktop("memory.remember", input));
    const toolNames = ["knowledge.search", "knowledge.read", "knowledge.context.get"];
    for (const capability of toolNames) success(await desktop("gateway.update", { capability, exposed: true }));
    const endpoint = `http://127.0.0.1:${engine.port}/mcp`;
    const session = await openMcpSession(endpoint, credential.token);
    const rpc = async (method: string, params: object) => {
      const response = await mcpRequest(endpoint, credential.token, mcpRpc(method, params), session);
      expect(response.status).toBe(200);
      return response.json() as Promise<{
        result?: {
          structuredContent?: { data: unknown };
          messages?: { content: { text: string } }[];
          contents?: { text: string }[];
        };
        error?: unknown;
      }>;
    };
    const [tool, resource, prompt] = await Promise.all([
      rpc("tools/call", { name: "knowledge_context_get", arguments: {} }),
      rpc("resources/read", { uri: "huhu://knowledge/core" }),
      rpc("prompts/get", { name: "knowledge-bootstrap" }),
    ]);
    const guide = prompt.result!.messages![0]!.content.text;
    for (const key of ["supplement", "purpose", "queryId", "policyEpoch", "deletionEpoch"])
      expect(guide).toContain(key);
    const values = [
      tool.result?.structuredContent?.data,
      JSON.parse(resource.result!.contents![0]!.text),
      JSON.parse(guide.split("\n当前短导航\n")[1]!),
    ] as KnowledgeCapabilityOutput<"knowledge.context.get">[];
    for (const result of values) {
      expect(result.items).toMatchObject([{ ref: values[0]!.items[0]!.ref, summary: "核对事实和时效" }]);
      expect(JSON.stringify(result.items)).not.toContain(input.statement);
    }
    const charged = values.map(({ budget }) => budget.sessionChars).sort((a, b) => a - b);
    expect(charged).toEqual([1, 2, 3].map((count) => count * values[0]!.budget.returnedChars));
    const search = await rpc("tools/call", {
      name: "knowledge_search",
      arguments: { query: "budget-canary", view: "raw" },
    });
    expect(search.result?.structuredContent?.data).toBeDefined();
    const { hits } = search.result!.structuredContent!.data as KnowledgeCapabilityOutput<"knowledge.search">;
    const small = await rpc("tools/call", {
      name: "knowledge_read",
      arguments: { ref: hits[0]!.ref, budget: { maxBytes: 1700 } },
    });
    const partial = small.result?.structuredContent?.data as KnowledgeCapabilityOutput<"knowledge.read">;
    expect(partial.truncated).toBe(true);
    expect(partial.nextCursor).toBeTruthy();
    expect(partial.content).toContain("budget-canary");
    success(await desktop("gateway.update", { capability: "knowledge.context.get", exposed: false }));
    expect((await rpc("resources/read", { uri: "huhu://knowledge/core" })).error).toBeDefined();
  } finally {
    await engine.shutdown();
  }
}, 20_000);

test("required freshness remains unknown when source reconciliation fails", async () => {
  using directory = mkdtempDisposableSync(path.join(tmpdir(), "huhu-recall-reconcile-"));
  writeFileSync(
    path.join(directory.path, "Scope.md"),
    "# Reconciliation canary\nThis corpus has one exact original.\n",
  );
  const spy = vi.spyOn(KnowledgeCatalog.prototype, "reconcile");
  const engine = await boot({ vaultPath: directory.path, create: true });
  try {
    const call = () =>
      engine.dispatcher.call("desktop", {
        capability: "knowledge.search",
        requestId: randomUUID(),
        input: { view: "raw", query: "canary", freshness: "required" },
      }) as Promise<CapabilityResult<KnowledgeCapabilityOutput<"knowledge.search">>>;
    expect(success(await call()).freshness.state).toBe("current");
    const catalog = spy.mock.contexts[0] as KnowledgeCatalog | undefined;
    expect(catalog).toBeInstanceOf(KnowledgeCatalog);
    catalog!.reconcileFailed = true;
    const result = success(await call());
    expect(result.freshness).toMatchObject({ state: "unknown", processedThrough: null });
    expect(result.coverage.state).toBe("partial");
    expect(result.index.partial).toBe(true);
    expect(result.hits).toMatchObject([{ contentKind: "source", freshness: { state: "unknown" } }]);
  } finally {
    spy.mockRestore();
    await engine.shutdown();
  }
}, 20_000);

test("a synchronous file-event burst wakes knowledge once and reconciles every path, including a rename", async () => {
  using directory = mkdtempDisposableSync(path.join(tmpdir(), "huhu-recall-burst-"));
  const oldPath = "Original.md";
  const newPath = "Renamed.md";
  const others = Array.from({ length: 32 }, (_, index) => `Source-${index}.md`);
  for (const name of [oldPath, ...others]) writeFileSync(path.join(directory.path, name), "original");
  seedPluginPreferences(directory.path, { automations: true });
  const bootReconcile = vi.spyOn(KnowledgeCatalog.prototype, "reconcile");
  const engine = await boot({ vaultPath: directory.path, create: true });
  try {
    await expect.poll(() => bootReconcile.mock.calls.length).toBeGreaterThan(0);
    await Promise.allSettled(bootReconcile.mock.results.map(({ value }) => value));
    const catalog = bootReconcile.mock.contexts[0] as KnowledgeCatalog;
    bootReconcile.mockRestore();
    const reconcile = vi.spyOn(catalog, "reconcile");
    const snapshot = vi.spyOn(catalog.writer, "snapshot");
    try {
      renameSync(path.join(directory.path, oldPath), path.join(directory.path, newPath));
      for (const name of others) writeFileSync(path.join(directory.path, name), `edited ${name}`);
      // Model one real watcher delivery without depending on the OS's choice
      // of native callback boundaries. The bytes are still ordinary real files.
      engine.events.publish("vault.fileChanged", { path: newPath, from: oldPath, change: "renamed" });
      for (const name of others) engine.events.publish("vault.fileChanged", { path: name, change: "modified" });
      engine.events.publish("vault.fileChanged", { path: others[0]!, change: "modified" });
      // Background file hints do not reopen the publication on every publish.
      expect(snapshot.mock.calls.length).toBeLessThanOrEqual(1);
      await expect.poll(() => reconcile.mock.calls[0]?.[0]).toEqual([oldPath, newPath, ...others]);
      await reconcile.mock.results[0]!.value;
      expect(readFileSync(path.join(directory.path, newPath), "utf8")).toBe("original");
      for (const name of others) expect(readFileSync(path.join(directory.path, name), "utf8")).toBe(`edited ${name}`);

      // An ordinary aggregate I/O failure must not discard the whole burst.
      reconcile.mockClear();
      reconcile.mockRejectedValueOnce(Object.assign(new Error("ordinary read failure"), { code: "EIO" }));
      engine.events.publish("vault.fileChanged", { path: others[0]!, change: "modified" });
      engine.events.publish("vault.fileChanged", { path: others[1]!, change: "modified" });
      await expect
        .poll(() => reconcile.mock.calls.slice(0, 3).map(([paths]) => paths))
        .toEqual([[others[0], others[1]], [others[0]], [others[1]]]);
      await Promise.allSettled(reconcile.mock.results.map(({ value }) => value));
    } finally {
      reconcile.mockRestore();
      snapshot.mockRestore();
    }
  } finally {
    bootReconcile.mockRestore();
    await engine.shutdown();
  }
}, 20_000);

test("knowledge.read applies budget and continuation to the requested Markdown section", async () => {
  using directory = mkdtempDisposableSync(path.join(tmpdir(), "huhu-read-section-"));
  const text =
    "---\ntitle: Section fixture\n---\n# Long prelude\n" +
    "x".repeat(4500) +
    "\n\n```md\n## Later Section\nthis is fenced\n```\n\n## Later Section ##\nActual bounded answer.\n" +
    "\n### Nested\n" +
    "y".repeat(4200) +
    "\n\n## Adjacent\nShould stay out.\n";
  writeFileSync(path.join(directory.path, "Sections.md"), text);
  const engine = await boot({ vaultPath: directory.path, create: true });
  try {
    const call = <C extends KnowledgeCapabilityName>(capability: C, input: unknown) =>
      engine.dispatcher.call("desktop", {
        capability,
        input,
        requestId: randomUUID(),
      }) as Promise<CapabilityResult<KnowledgeCapabilityOutput<C>>>;
    const ref = success(await call("knowledge.search", { view: "raw", query: "Sections.md" })).hits[0]!.ref;
    const input = { ref, section: "#later-section", budget: { maxBytes: 2500 } };
    const first = success(await call("knowledge.read", input));
    expect(first.content).toContain("Actual bounded answer.");
    expect(first.content).not.toContain("this is fenced");
    expect(first).toMatchObject({ truncated: true, nextCursor: expect.any(String) });
    const continued = success(await call("knowledge.read", { ...input, cursor: first.nextCursor }));
    expect(continued.content).toMatch(/^y+/);
    expect(continued.content).not.toContain("Adjacent");
    expect(await call("knowledge.read", { ...input, section: "Nested", cursor: first.nextCursor })).toMatchObject({
      ok: false,
      error: { code: "INVALID_INPUT" },
    });
    expect(await call("knowledge.read", { ...input, section: "Absent" })).toMatchObject({
      ok: false,
      error: { code: "NOT_FOUND" },
    });
  } finally {
    await engine.shutdown();
  }
}, 20_000);

test("required search freshness becomes unknown when the source check exhausts its budget", async () => {
  using directory = mkdtempDisposableSync(path.join(tmpdir(), "huhu-recall-check-budget-"));
  for (let index = 0; index < 32; index++)
    writeFileSync(path.join(directory.path, `Check-${index}.md`), "# Budget coverage\nCheck canary.");
  const engine = await boot({ vaultPath: directory.path, create: true });
  try {
    const call = (budget: { maxMs: number }) =>
      engine.dispatcher.call("desktop", {
        capability: "knowledge.search",
        requestId: randomUUID(),
        input: { view: "raw", query: "canary", freshness: "required", budget },
      }) as Promise<CapabilityResult<KnowledgeCapabilityOutput<"knowledge.search">>>;
    expect(success(await call({ maxMs: 1000 })).freshness.state).toBe("current");
    const limited = success(await call({ maxMs: 1 }));
    expect(limited.freshness).toMatchObject({ state: "unknown", reason: "check_budget", processedThrough: null });
    expect(limited.coverage).toMatchObject({ state: "partial", reason: "check_budget" });
    expect(limited.index.partial).toBe(true);
    expect(limited.hits.every(({ freshness }) => freshness.state === "unknown")).toBe(true);
  } finally {
    await engine.shutdown();
  }
}, 20_000);

test("publishes owner edits through notes.save and refuses stale or locked writes", async () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-wiki-edit-"));
  const engine = await boot({ vaultPath: dir.path, create: true });
  const call = <T>(capability: string, input: object) =>
    engine.dispatcher.call("desktop", {
      capability,
      input,
      requestId: randomUUID(),
      idempotencyKey: randomUUID(),
    }) as Promise<CapabilityResult<T>>;
  type Read = KnowledgeCapabilityOutput<"knowledge.read">;
  try {
    for (const locked of [false, true]) {
      const statement = locked ? "固定班线" : "普通班线";
      const saved = success(
        await call<KnowledgeCapabilityOutput<"memory.remember">>("memory.remember", {
          type: "fact",
          scope: {},
          statement,
          locked,
        }),
      );
      const first = success(await call<Read>("knowledge.read", { ref: saved.ref }));
      const note = success(await call<{ text: string; version: string }>("notes.read", { path: first.path }));
      const edit = { path: first.path, text: note.text + "\n## 发车\n\n晨班首发\n", expectedVersion: note.version };
      const answer = await call("notes.save", edit);
      expect(answer.ok, JSON.stringify(answer)).toBe(!locked);
      if (locked) {
        expect(readFileSync(path.join(dir.path, first.path!), "utf8")).toBe(note.text);
        continue;
      }
      expect(await call("notes.save", { ...edit, text: note.text + "过期修改" })).toMatchObject({ ok: false });
      const hits = success(
        await call<KnowledgeCapabilityOutput<"knowledge.search">>("knowledge.search", {
          view: "memory",
          query: "晨班首发",
        }),
      ).hits;
      expect(hits).toHaveLength(1);
      expect(hits[0]!.revision).not.toBe(first.revision);
      expect(success(await call<Read>("knowledge.read", { ref: hits[0]!.ref, section: "发车" })).content).toContain(
        "晨班首发",
      );
      expect(readFileSync(path.join(dir.path, first.path!), "utf8")).toBe(edit.text);
    }
  } finally {
    await engine.shutdown();
  }
}, 20_000);
