import { seedPluginPreferences } from "../../../apps/engine/test/fixtures/plugin-preferences.js";
import { randomUUID } from "node:crypto";
import { rmSync } from "node:fs";
import { expect, test } from "vitest";
import { boot } from "../../../apps/engine/src/boot.js";
import { mcpRequest, mcpRpc, openMcpSession } from "../../../packages/kernel/test/fixtures/mcp-http.js";
import { knowledgeFixture } from "./fixtures/knowledge.js";
import { knowledgeAccessResourceStep } from "../src/engine/knowledge/access.js";
import { hashKnowledgeBytes } from "../src/engine/knowledge/normalize-source.js";

test("Engine protects a published source across Notes stop and damaged policy state", async () => {
  const f = knowledgeFixture();
  const file = "Docs/Private.md";
  const text = "authority-fixture";
  f.put(file, text);
  const scope = { projectId: "fixture", scopeId: "scope-example1" };
  await f.catalog.writer.commit({
    expectedCommitSeq: 0,
    fingerprint: hashKnowledgeBytes(text),
    intentKey: "seed-authority",
    writes: [
      knowledgeAccessResourceStep(
        {
          path: file,
          id: "note-example1",
          scope,
          revision: "r1",
          state: "admitted",
          purposes: ["recall"],
          contentHash: hashKnowledgeBytes(text),
        },
        f.catalog.writer.snapshot(),
      ),
    ],
  });
  let engine: Awaited<ReturnType<typeof boot>> | undefined;
  try {
    engine = await boot({ vaultPath: f.root, create: true });
    const request = (caller: "desktop" | "web:fixture", capability: string, input: object) => engine!.dispatcher.call(caller, { capability, input, requestId: randomUUID(), idempotencyKey: randomUUID() });
    expect(await request("web:fixture", "notes.read", { path: file })).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
    expect(await request("desktop", "notes.read", { path: file })).toMatchObject({ ok: true, data: { text } });
    expect(await request("web:fixture", "knowledge.policy.update", { expectedRevision: "r0", grants: [] })).toMatchObject({ ok: false, error: { code: "PERMISSION_DENIED" } });
    const policy = await request("desktop", "knowledge.policy.update", { expectedRevision: "r0", grants: [{ subject: "web:fixture", scope, purposes: ["recall"] }] });
    expect(policy).toMatchObject({ ok: true, data: { policyEpoch: 1 } });
    const resources = { "knowledge.scopes": [scope.scopeId] };
    const preview = await request("desktop", "gateway.policy.preview", { resources });
    expect(preview.ok).toBe(true);
    if (!preview.ok) throw new Error(preview.error.message);
    const { revision, catalogRevision } = preview.data as { revision: number; catalogRevision: string };
    expect(await request("desktop", "gateway.policy.update", { resources, expectedRevision: revision, catalogRevision })).toMatchObject({ ok: true, data: { changed: true } });
    expect(await request("web:fixture", "notes.read", { path: file })).toMatchObject({ ok: true, data: { text } });
    expect(await request("desktop", "plugins.setEnabled", { id: "notes", enabled: false })).toMatchObject({ ok: true, data: { runtimeState: "inactive" } });
    expect(await request("web:fixture", "vault.readFile", { path: file })).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
    expect(await request("desktop", "plugins.setEnabled", { id: "notes", enabled: true })).toMatchObject({ ok: true, data: { runtimeState: "active" } });
    f.put(".huhu/knowledge/publication.json", "{");
    expect(await request("web:fixture", "vault.readRange", { path: file, offset: 0, length: 12 })).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
  } finally {
    await engine?.shutdown();
    rmSync(f.root, { recursive: true, force: true });
  }
});

test("home delegates Notes reads with the current MCP credential grant", async () => {
  const f = knowledgeFixture();
  const relative = "Scoped.md";
  const text = "synthetic authorized dashboard note";
  const scope = { scopeId: "scope-dashboard", projectId: "Dashboard" };
  f.put(relative, text);
  const base = f.catalog.writer.snapshot();
  await f.catalog.writer.commit({
    expectedCommitSeq: base.commitSeq,
    fingerprint: hashKnowledgeBytes(text),
    intentKey: "dashboard-authority",
    writes: [
      knowledgeAccessResourceStep(
        {
          path: relative,
          id: "note-dashboard",
          scope,
          revision: "r1",
          state: "admitted",
          purposes: ["recall"],
          contentHash: hashKnowledgeBytes(text),
        },
        base,
      ),
    ],
  });
  let engine: Awaited<ReturnType<typeof boot>> | undefined;
  try {
    seedPluginPreferences(f.root, { mcp: true });
    engine = await boot({ vaultPath: f.root, create: true });
    const desktop = async <T>(capability: string, input: object) => {
      const answer = await engine!.dispatcher.call("desktop", { capability, input, requestId: randomUUID(), idempotencyKey: randomUUID() });
      if (!answer.ok) throw new Error(JSON.stringify(answer.error));
      return answer.data as T;
    };
    const credential = await desktop<{ token: string; id: string }>("access.keys.create", { purpose: "tool", name: "dashboard credential" });
    const policy = await desktop<{ revision: string }>("knowledge.policy.update", {
      expectedRevision: "r0",
      grants: [{ subject: `mcp:${credential.id}`, scope, purposes: ["recall"] }],
    });
    const resources = { "knowledge.scopes": [scope.scopeId] };
    const { revision, catalogRevision } = await desktop<{ revision: number; catalogRevision: string }>("gateway.policy.preview", { resources });
    await desktop("gateway.policy.update", { resources, expectedRevision: revision, catalogRevision });
    for (const capability of ["notes.list", "notes.read", "home.notes.recent", "home.summary"]) await desktop("gateway.update", { capability, exposed: true });
    await desktop("gateway.mcp.update", { enabled: true });
    const endpoint = `http://127.0.0.1:${engine.port}/mcp`;
    const session = await openMcpSession(endpoint, credential.token);
    const call = async (name: string) => {
      const response = await mcpRequest(endpoint, credential.token, mcpRpc("tools/call", { name, arguments: {} }), session);
      expect(response.status).toBe(200);
      const body = (await response.json()) as { result: { structuredContent: { data: unknown } } };
      return body.result.structuredContent.data;
    };
    expect(await call("notes_list")).toMatchObject([{ path: relative }]);
    expect(await call("home_notes_recent")).toMatchObject([{ path: relative, snippet: text }]);
    expect(await call("home_summary")).toMatchObject({ notes: 1, recentNotes: [{ path: relative, snippet: text }] });
    await desktop("knowledge.policy.update", { expectedRevision: policy.revision, grants: [] });
    expect(await call("home_notes_recent")).toEqual([]);
    expect(await call("home_summary")).toMatchObject({ notes: 0, recentNotes: [] });
  } finally {
    await engine?.shutdown();
    rmSync(f.root, { recursive: true, force: true });
  }
});
