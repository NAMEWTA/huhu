import { existsSync, rmSync } from "node:fs";
import path from "node:path";
import { afterEach, expect, test } from "vitest";
import { exportPackage } from "@huhu/vault";
import { knowledgeFixture } from "./fixtures/knowledge.js";
import { hashKnowledgeBytes, knowledgeSourceTags } from "../src/engine/knowledge/normalize-source.js";

const roots: string[] = [];
function fixture() {
  const fx = knowledgeFixture();
  roots.push(fx.root);
  return fx;
}
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

test("uses Notes identity across controlled move and keeps identical documents, attachments and session lineage independent", async () => {
  const { put, notes, catalog, files } = fixture();
  put("original.md", "same bytes");
  put("copied.md", "same bytes");
  put("attachment.txt", "same bytes");
  const first = await catalog.observeFile("original.md", { projectId: "project-a" });
  const copy = await catalog.observeFile("copied.md");
  const attachment = await catalog.observeFile("attachment.txt");
  expect(first.sourceId).toBe(notes.noteId("original.md"));
  expect(attachment.kind).toBe("attachment");
  expect(new Set([first.sourceId, copy.sourceId, attachment.sourceId]).size).toBe(3);
  expect(first.contentHash).toMatch(/^[a-f0-9]{64}$/);
  await notes.rename("original.md", "renamed.md");
  expect(await catalog.readRevision(first.sourceId, first.sourceRevision)).toBe("same bytes");
  const renamed = await catalog.observeFile("renamed.md", { projectId: "pretend" });
  expect(renamed).toMatchObject({ sourceId: first.sourceId, sourceRevision: first.sourceRevision, locator: { path: "renamed.md" }, scope: { projectId: "project-a" } });
  expect(files.read("renamed.md")?.bytes.toString()).toBe("same bytes");
  const session = { coreId: "core", machine: "remote-a", provider: "codex", profileId: "default", sessionId: "same-id", branchId: null };
  const fragment = { id: "msg-a", text: "Original event" };
  const remoteA = await catalog.observeSession(session, fragment, {});
  const remoteB = await catalog.observeSession({ ...session, machine: "remote-b" }, fragment, {});
  expect(remoteA.sourceId).not.toBe(remoteB.sourceId);
  expect(await catalog.readRevision(remoteA.sourceId, remoteA.sourceRevision)).toBe(fragment.text);
});

test("reports source coverage for complete UTF-8, large raw-only, partial PDF, failed parsing and unknown types", async () => {
  const { put, catalog } = fixture();
  put("n.md", "---\ntags: workflow\n---\n# body");
  put("large.txt", Buffer.alloc(10 * 1024 * 1024 + 1, 65));
  put("small.txt", "abc");
  put("p.pdf", "%PDF-1.4");
  put("p.xlsx", "bad");
  put("p.unknown", "data");
  expect((await catalog.observeFile("n.md")).coverage.state).toBe("text-ready");
  expect((await catalog.observeFile("small.txt")).coverage.state).toBe("text-ready");
  expect((await catalog.observeFile("large.txt")).coverage).toMatchObject({ state: "raw-only", indexedByName: true, covered: [], missing: [{ reason: "text-limit" }] });
  expect(
    (
      await catalog.observeFile(
        "p.pdf",
        {},
        {
          version: "pdf-1",
          parse: async () => ({ text: "page one", covered: [{ kind: "page", page: 1 }], missing: [{ anchor: { kind: "page", page: 2 }, reason: "ocr-unavailable" }] }),
        },
      )
    ).coverage,
  ).toMatchObject({ state: "partially-parsed", parserVersion: "pdf-1", missing: [{ anchor: { page: 2 } }] });
  expect(
    (
      await catalog.observeFile(
        "p.xlsx",
        {},
        {
          version: "xlsx-1",
          parse: async () => {
            throw new Error("bad file");
          },
        },
      )
    ).coverage.state,
  ).toBe("failed");
  expect((await catalog.observeFile("p.unknown")).coverage.state).toBe("unsupported");
  expect(knowledgeSourceTags("---\ntags: workflow\n---\n#plain")).toEqual(["workflow"]);
  expect(knowledgeSourceTags("---\ntags: [a, 42, null, a, '  b  ']\n---\n#plain")).toEqual(["a", "b"]);
});

test("previews collisions without disk changes and traverses adopted nested Wiki pages through Vault services", async () => {
  const { put, root, catalog, notes, files, index } = fixture();
  put("wIki/entities/Existing.md", "original");
  await index.build();
  const canceled = catalog.previewRoot("wiki");
  expect(canceled).toMatchObject({ root: "wIki", exists: true, entries: ["entities"] });
  expect(catalog.managedRoots()).toEqual({});
  expect(notes.read("wIki/entities/Existing.md").text).toBe("original");
  expect(notes.list("all").map((n) => n.path)).toContain("wIki/entities/Existing.md");
  expect(existsSync(path.join(root, ".huhu/knowledge"))).toBe(false);
  expect(catalog.semantic.list("wiki")).toEqual([]);
  await expect(catalog.acceptRoot(canceled, false)).rejects.toMatchObject({ code: "NAME_CONFLICT" });
  await catalog.acceptRoot(canceled, true);
  const prepared = catalog.semantic.prepareCreate("wiki", { title: "Alpha Guide", wiki: { category: "entity" } }, "project evidence", "wiki-alpha01", "entities");
  await files.write(prepared.step.path, prepared.step.bytes, { expectedVersion: null });
  put("navigation.md", `[[${prepared.step.path.replace(/\.md$/, "")}]]`);
  await index.build();
  expect(catalog.semantic.read("wiki", "wiki-alpha01")).toMatchObject({ body: "\nproject evidence", path: prepared.step.path });
  expect(index.entry(prepared.step.path)?.type).toBe("file");
  expect(index.query("project evidence").hits[0]?.id).toBe("wiki-alpha01");
  expect(index.backlinks(prepared.step.path)).toMatchObject([{ path: "navigation.md" }]);
  const existing = files.read(prepared.step.path)!;
  await notes.save(prepared.step.path, existing.bytes.toString() + " edit", existing.version);
  expect(catalog.semantic.read("wiki", "wiki-alpha01")).toMatchObject({ body: "\nproject evidence edit", version: files.currentVersion(prepared.step.path) });
  await expect(notes.save(prepared.step.path, existing.bytes.toString() + " stale edit", existing.version)).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
  const updated = files.read(prepared.step.path)!;
  await expect(notes.save(prepared.step.path, updated.bytes.toString().replace("id: wiki-alpha01", "id: wiki-other01"), updated.version)).rejects.toMatchObject({ code: "PERMISSION_DENIED" });
  put(".huhu/vault.json", JSON.stringify({ kind: "huhu-vault", id: "vault-example1", name: "Knowledge fixture", description: "", formatVersion: 1, createdAt: "2026-11-30T00:00:00Z" }));
  const exported = await exportPackage(root, path.join(root, "bundle.zip"));
  expect(exported.files).toContainEqual(expect.objectContaining({ path: prepared.step.path }));
});

test("reports unadmitted fields and malformed/future documents, and verifies only the exact anchored source revision", async () => {
  const { put, catalog } = fixture();
  const memory = "---\nhuhu: {kind: memory, id: mem-example01, schema: 1}\ntitle: Example\nmemory: {type: decision, scope: {projectId: a}}\n---\nbody";
  const admitted = hashKnowledgeBytes(memory);
  expect(catalog.inspectManaged("memory", memory, admitted)).toBe("admitted");
  expect(catalog.inspectManaged("memory", memory.replace("projectId: a", "projectId: b"), admitted)).toBe("pending");
  expect(catalog.inspectManaged("memory", memory.replace("schema: 1", "schema: 2"), admitted)).toBe("future-schema");
  expect(catalog.inspectManaged("memory", "---\nmemory: [", admitted)).toBe("bad-yaml");
  put("dev.md", "first exact line");
  const original = await catalog.observeFile("dev.md");
  const evidence = {
    evidenceId: "evd-example01",
    sourceId: original.sourceId,
    sourceRevision: original.sourceRevision,
    fragmentId: "frag-example01",
    anchor: { kind: "bytes", range: { start: 6, end: 11 } } as const,
    quoteHash: hashKnowledgeBytes("exact"),
    rootEvidenceIds: ["evd-example01"],
    observedAt: original.observedAt,
  };
  await catalog.recordEvidence(evidence);
  await expect(catalog.recordEvidence({ ...evidence, evidenceId: "evd-example02", anchor: { kind: "bytes", range: { start: 7, end: 12 } } })).rejects.toMatchObject({ details: { reason: "REVISION_UNAVAILABLE" } });
  put("dev.md", "different first exact line");
  const next = await catalog.observeFile("dev.md");
  expect(next.sourceRevision).not.toBe(original.sourceRevision);
  await expect(catalog.readRevision(original.sourceId, original.sourceRevision)).rejects.toMatchObject({ details: { reason: "REVISION_UNAVAILABLE" } });
});
