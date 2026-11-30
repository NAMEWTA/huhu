import { randomUUID } from "node:crypto";
import { rmSync } from "node:fs";
import { expect, test } from "vitest";
import { boot } from "../../../apps/engine/src/boot.js";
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
    expectedCommitSeq: 0, fingerprint: hashKnowledgeBytes(text), intentKey: "seed-authority",
    writes: [knowledgeAccessResourceStep({
      path: file, id: "note-example1", scope, revision: "r1", state: "admitted", purposes: ["recall"], contentHash: hashKnowledgeBytes(text),
    }, f.catalog.writer.snapshot())],
  });
  let engine: Awaited<ReturnType<typeof boot>> | undefined;
  try {
    engine = await boot({ vaultPath: f.root, create: true });
    const request = (caller: "desktop" | "web:fixture", capability: string, input: object) =>
      engine!.dispatcher.call(caller, { capability, input, requestId: randomUUID(), idempotencyKey: randomUUID() });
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
    expect(await request("desktop", "plugins.setEnabled", { id: "notes", enabled: false })).toMatchObject({ ok: true, data: { state: "disabled" } });
    expect(await request("web:fixture", "vault.readFile", { path: file })).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
    expect(await request("desktop", "plugins.setEnabled", { id: "notes", enabled: true })).toMatchObject({ ok: true, data: { state: "active" } });
    f.put(".huhu/knowledge/publication.json", "{");
    expect(await request("web:fixture", "vault.readRange", { path: file, offset: 0, length: 12 })).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
  } finally {
    await engine?.shutdown();
    rmSync(f.root, { recursive: true, force: true });
  }
});
