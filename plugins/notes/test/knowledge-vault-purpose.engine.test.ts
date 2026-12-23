import { seedPluginPreferences } from "../../../apps/engine/test/fixtures/plugin-preferences.js";
import { randomUUID } from "node:crypto";
import { mkdtempDisposableSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test } from "vitest";
import type { Caller, KnowledgeCapabilityOutput } from "@huhu/contracts";
import { boot } from "../../../apps/engine/src/boot.js";
import { mcpRequest, mcpRpc, openMcpSession } from "../../../packages/kernel/test/fixtures/mcp-http.js";
import { TestProtection } from "../../../packages/kernel/test/fixtures/credentials.js";
import { knowledgePackageSelection } from "../src/engine/knowledge/package.js";
import { knowledgeSyncPolicy } from "../src/engine/wiki/sync-policy.js";
import { durableWait } from "./fixtures/durable-wait.js";
import { knowledgeFixture } from "./fixtures/knowledge.js";
import { wikiModel } from "./fixtures/wiki-model.js";

type Policy = KnowledgeCapabilityOutput<"knowledge.policy.read">;
type Sources = KnowledgeCapabilityOutput<"knowledge.sources.list">;
type Search = KnowledgeCapabilityOutput<"knowledge.search">;

// Listing waits for the background catalog to publish its durable projection.
const catalogPoll = process.platform === "win32" ? { timeout: durableWait(12_000) } : undefined;

test(
  "directory purposes share CAS, inherit for newly observed files and revoke across knowledge callers",
  async () => {
    const fixture = knowledgeFixture();
    const relative = "Project/Nested/original.md";
    const exception = "Project/exception.md";
    const scope = { scopeId: "scope-purpose" };
    fixture.put(relative, "unique directory original");
    fixture.put(exception, "unique directory exception");
    fixture.put("Project/denied.md", "unique directory denied");
    fixture.put("Project-old/peer.md", "prefix sibling");
    symlinkSync(
      fixture.files.abs("Project-old"),
      fixture.files.abs("Project/alias"),
      process.platform === "win32" ? "junction" : "dir",
    );
    let engine: Awaited<ReturnType<typeof boot>> | undefined;
    try {
      seedPluginPreferences(fixture.root, { mcp: true });
      engine = await boot({ vaultPath: fixture.root, create: true });
      const call = (caller: Caller, capability: string, input: object) =>
        engine!.dispatcher.call(caller, { capability, input, requestId: randomUUID(), idempotencyKey: randomUUID() });
      const desktop = async <T = unknown>(capability: string, input: object = {}) => {
        const answer = await call("desktop", capability, input);
        if (!answer.ok) throw new Error(`${capability}: ${JSON.stringify(answer.error)}`);
        return answer.data as T;
      };
      const patch = (revision: string, path: string | null, permissions: Record<string, boolean>) =>
        desktop<Policy>("knowledge.policy.update", {
          expectedRevision: revision,
          vaultRule: { path, permissions, ...(path === "Project" && { scope }) },
        });
      const policy = () => desktop<Policy>("knowledge.policy.read");
      const sources = () => desktop<Sources>("knowledge.sources.list");
      const search = { view: "raw", query: "unique directory", scope };
      const token = await desktop<{ token: string; id: string }>("access.keys.create", {
        purpose: "tool",
        name: "directory fixture",
      });
      expect(
        await call("web:purpose", "knowledge.policy.update", { expectedRevision: "r0", grants: [] }),
      ).toMatchObject({ ok: false });
      const alias = await call("desktop", "knowledge.policy.update", {
        expectedRevision: "r0",
        vaultRule: { path: "Project/alias", permissions: { recall: true } },
      });
      expect(alias).toMatchObject({ ok: false, error: { code: "INVALID_INPUT" } });

      const folder = await patch("r0", "Project", { recall: true, evidence: true, export: false });
      const grants = ["cli", "web:purpose", "mcp:" + token.id].map((subject) => ({
        subject,
        scope,
        purposes: ["recall", "evidence"],
      }));
      expect(await call("desktop", "knowledge.policy.update", { expectedRevision: "r0", grants })).toMatchObject({
        ok: false,
        error: { code: "VERSION_CONFLICT" },
      });
      await expect.poll(async () => (await sources()).sources.length, catalogPoll).toBe(3);
      const granted = await desktop<Policy>("knowledge.policy.update", { expectedRevision: folder.revision, grants });
      expect(granted.vaultRules).toEqual(folder.vaultRules);
      expect(
        await call("desktop", "knowledge.policy.update", {
          expectedRevision: folder.revision,
          vaultRule: { path: null, permissions: {} },
        }),
      ).toMatchObject({ ok: false, error: { code: "VERSION_CONFLICT" } });
      await patch(granted.revision, "Project/Nested", { recall: true });
      expect((await policy()).grants).toEqual(grants);
      const resourcePatch = { "knowledge.scopes": [scope.scopeId] };
      const { revision, catalogRevision } = await desktop<{ revision: number; catalogRevision: string }>(
        "gateway.policy.preview",
        { resources: resourcePatch },
      );
      await desktop("gateway.policy.update", { resources: resourcePatch, expectedRevision: revision, catalogRevision });
      await desktop("gateway.mcp.update", { enabled: true });
      for (const capability of ["notes.read", "knowledge.search", "knowledge.read"])
        await desktop("gateway.update", { capability, exposed: true });
      const endpoint = `http://127.0.0.1:${engine.port}/mcp`;
      const session = await openMcpSession(endpoint, token.token);
      const mcp = async (name: string, args: object) => {
        const response = await mcpRequest(
          endpoint,
          token.token,
          mcpRpc("tools/call", { name, arguments: args }),
          session,
        );
        expect(response.status).toBe(200);
        return (
          (await response.json()) as {
            result: { isError?: boolean; structuredContent?: unknown; content?: { text: string }[] };
          }
        ).result;
      };

      const listed = (await sources()).sources;
      const original = listed.find((row) => row.locator.kind === "vault" && row.locator.path === relative)!;
      expect(original).toMatchObject({
        inheritedFrom: "Project/Nested",
        scope,
        permissions: { recall: true, evidence: true, export: false },
      });
      for (const [file, permissions] of [
        [exception, { recall: true, evidence: true }],
        ["Project/denied.md", {}],
      ] as const) {
        const source = listed.find((row) => row.locator.kind === "vault" && row.locator.path === file)!;
        await desktop("knowledge.sources.configure", {
          sourceId: source.sourceId,
          expectedRevision: source.configurationRevision,
          scope,
          permissions,
        });
      }
      expect((await desktop<Search>("knowledge.search", search)).hits.map(({ path }) => path).sort()).toEqual(
        [relative, exception].sort(),
      );
      const before = await desktop<Search>("knowledge.search", search);
      const ref = before.hits.find((hit) => hit.path === relative)!.ref;
      for (const caller of ["cli", "web:purpose"] as const) {
        expect(await call(caller, "notes.read", { path: relative })).toMatchObject({ ok: true });
        expect(await call(caller, "knowledge.read", { ref })).toMatchObject({ ok: true, data: { ref } });
        expect(await call(caller, "notes.read", { path: "Project/alias/peer.md" })).toMatchObject({
          ok: false,
          error: { code: "NOT_FOUND" },
        });
      }
      expect(await mcp("knowledge_read", { ref })).toMatchObject({ structuredContent: { data: { ref } } });
      const denied = (await sources()).sources.find(
        (row) => row.locator.kind === "vault" && row.locator.path === "Project/denied.md",
      )!;
      await desktop("knowledge.sources.configure", {
        sourceId: denied.sourceId,
        expectedRevision: denied.configurationRevision,
        permissions: null,
      });
      const inherited = (await sources()).sources.find((row) => row.sourceId === denied.sourceId)!;
      expect(
        await desktop("knowledge.sources.ingest", {
          sourceId: inherited.sourceId,
          expectedRevision: inherited.sourceRevision,
        }),
      ).toMatchObject({ accepted: 1 });
      expect((await sources()).sources.find((row) => row.sourceId === denied.sourceId)).toMatchObject({
        inheritedFrom: "Project",
        permissions: { recall: true },
      });
      fixture.put("Project/Nested/new.md", "another permitted sentence");
      await expect
        .poll(
          async () =>
            (await sources()).sources.find(
              (row) => row.locator.kind === "vault" && row.locator.path === "Project/Nested/new.md",
            ),
          catalogPoll,
        )
        .toMatchObject({ inheritedFrom: "Project/Nested", permissions: { recall: true } });

      const epoch = (await policy()).policyEpoch;
      await patch((await policy()).revision, "Project", { recall: false, evidence: false, export: false });
      expect((await policy()).policyEpoch).toBeGreaterThan(epoch);
      expect((await desktop<Search>("knowledge.search", search)).hits.map(({ path }) => path)).toEqual([exception]);
      for (const caller of ["desktop", "cli", "web:purpose"] as const) {
        expect(await call(caller, "knowledge.read", { ref })).toMatchObject({
          ok: false,
          error: { code: "NOT_FOUND" },
        });
      }
      expect(await mcp("knowledge_read", { ref })).toMatchObject({
        isError: true,
        content: [{ text: expect.stringContaining("NOT_FOUND") }],
      });
      fixture.put("Project/Nested/unregistered.md", "never admitted under the withdrawn directory");
      for (const caller of ["cli", "web:purpose"] as const) {
        expect(await call(caller, "notes.read", { path: relative })).toMatchObject({
          ok: false,
          error: { code: "NOT_FOUND" },
        });
        expect(await call(caller, "notes.read", { path: "Project/Nested/unregistered.md" })).toMatchObject({
          ok: false,
          error: { code: "NOT_FOUND" },
        });
      }
      expect(await call("desktop", "notes.read", { path: relative })).toMatchObject({ ok: true });

      await patch((await policy()).revision, null, { recall: true });
      await expect
        .poll(
          async () =>
            (await sources()).sources.find(
              (source) => source.locator.kind === "vault" && source.locator.path === "Project-old/peer.md",
            ),
          catalogPoll,
        )
        .toMatchObject({ inheritedFrom: null, permissions: { recall: true } });
      const reopenedRevision = (await policy()).revision;
      await engine.shutdown();
      engine = await boot({ vaultPath: fixture.root, create: true });
      expect(await policy()).toMatchObject({
        revision: reopenedRevision,
        grants,
        vaultRules: expect.arrayContaining([{ path: null, permissions: { recall: true } }]),
      });
      expect((await desktop<Search>("knowledge.search", search)).hits.map(({ path }) => path)).toEqual([exception]);
    } finally {
      await engine?.shutdown();
      rmSync(fixture.root, { recursive: true, force: true });
    }
  },
  durableWait(35_000),
);

test(
  "directory revocation invalidates published Wiki and the export projections",
  async () => {
    const fixture = knowledgeFixture();
    using desktop = mkdtempDisposableSync(path.join(tmpdir(), "huhu-directory-model-"));
    const relative = "Sources/Port.md";
    const text = "铜湾目前开放。\n";
    fixture.put(relative, text);
    const provider = await wikiModel();
    let engine: Awaited<ReturnType<typeof boot>> | undefined;
    try {
      engine = await boot({
        vaultPath: fixture.root,
        desktopUserData: desktop.path,
        moduleCredentialProtection: new TestProtection(desktop.path),
        create: true,
      });
      const invoke = async (capability: string, input: object = {}) =>
        engine!.dispatcher.call("desktop", {
          capability,
          input,
          requestId: randomUUID(),
          idempotencyKey: randomUUID(),
        });
      const call = async <T = unknown>(capability: string, input: object = {}) => {
        const answer = await invoke(capability, input);
        if (!answer.ok) throw new Error(`${capability}: ${JSON.stringify(answer.error)}`);
        return answer.data as T;
      };
      const policy = await call<Policy>("knowledge.policy.update", {
        expectedRevision: "r0",
        vaultRule: {
          path: "Sources",
          permissions: { recall: true, evidence: true, model: true, wiki: true, export: true },
        },
      });
      await expect
        .poll(
          async () => (await call<Sources>("knowledge.sources.list", { path: relative })).sources.length,
          catalogPoll,
        )
        .toBe(1);
      await call("knowledge.model.configure", {
        enabled: true,
        expectedRevision: null,
        endpoint: provider.endpoint,
        model: "wiki-fixture",
      });
      const receipt = await call<KnowledgeCapabilityOutput<"wiki.compile">>("wiki.compile");
      await expect
        .poll(() => call("wiki.status"), { timeout: durableWait(12_000) })
        .toMatchObject({
          lastSuccessful: { occurrenceId: receipt.occurrenceId, manifest: { expected: 1, processed: 1 } },
        });
      const before = await call<Search>("knowledge.search", { view: "wiki", query: "铜湾" });
      const page = before.hits.find(({ title }) => title === "铜湾")!;
      expect(await call("knowledge.read", { ref: page.ref })).toMatchObject({
        content: expect.stringContaining(text.trim()),
      });
      const source = (await call<Search>("knowledge.search", { view: "raw", query: "铜湾" })).hits[0]!;
      const saved = await call<KnowledgeCapabilityOutput<"memory.remember">>("memory.remember", {
        statement: text.trim(),
        type: "decision",
        scope: {},
        sourceRefs: [source.ref],
      });
      const memory = await call<KnowledgeCapabilityOutput<"knowledge.read">>("knowledge.read", { ref: saved.ref });
      const select = () => knowledgePackageSelection(fixture.files, fixture.catalog.writer, false);
      const sync = knowledgeSyncPolicy(fixture.files, fixture.catalog.writer, () => true);
      expect(select().includeFile(relative)).toBe(true);
      expect(select().includeFile(memory.path!)).toBe(true);
      expect(sync().check(relative, Buffer.from(text), "outbound")).toBeUndefined();

      await call("knowledge.policy.update", {
        expectedRevision: policy.revision,
        vaultRule: { path: "Sources", permissions: { model: false, wiki: false, export: false } },
      });
      expect(await invoke("knowledge.read", { ref: page.ref, freshness: "allow_stale" })).toMatchObject({
        ok: false,
        error: { code: "NOT_FOUND" },
      });
      expect((await call<Search>("knowledge.search", { view: "wiki", query: "铜湾" })).hits).toEqual([]);
      expect(select().includeFile(relative)).toBe(false);
      expect(select().includeFile(page.path!)).toBe(false);
      expect(select().includeFile(memory.path!)).toBe(false);
      expect(sync().check(relative, Buffer.from(text), "outbound")).toBe("原始来源未获准导出此修订");
    } finally {
      await engine?.shutdown();
      await provider.close();
      rmSync(fixture.root, { recursive: true, force: true });
    }
  },
  durableWait(30_000),
);
