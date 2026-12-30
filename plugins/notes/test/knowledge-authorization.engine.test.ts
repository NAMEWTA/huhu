import { seedPluginPreferences } from "../../../apps/engine/test/fixtures/plugin-preferences.js";
import { randomUUID } from "node:crypto";
import { durableWait } from "./fixtures/durable-wait.js";
import { rmSync } from "node:fs";
import { ExposureStore, KnowledgeAccessGate, toolResourceIds } from "@huhu/kernel";
import { KNOWLEDGE_BASE, type KnowledgeCapabilityOutput } from "@huhu/contracts";
import { expect, test, vi } from "vitest";
import { boot } from "../../../apps/engine/src/boot.js";
import { mcpRequest, mcpRpc, openMcpSession } from "../../../packages/kernel/test/fixtures/mcp-http.js";
import { knowledgeFixture } from "./fixtures/knowledge.js";
import { knowledgePackageSelection } from "../src/engine/knowledge/package.js";
import { knowledgeSyncPolicy } from "../src/engine/wiki/sync-policy.js";
import { safeEvidenceText } from "../src/engine/knowledge/evidence-filter.js";
import { knowledgeAccessState, knowledgeAccessResourceStep } from "../src/engine/knowledge/access.js";
import { hashKnowledgeBytes } from "../src/engine/knowledge/normalize-source.js";
import { KNOWLEDGE_DIR, PUBLICATION_PATH } from "../src/engine/knowledge/publication.js";

test("治理目录不存在时省去下层探测，下一次检查仍能发现未发布的凭据", () => {
  const f = knowledgeFixture();
  const abs = vi.spyOn(f.files, "abs");
  const pending = vi.spyOn(f.catalog.writer, "pendingPaths");
  const commits = `${KNOWLEDGE_DIR}/commits`;
  const state = () => knowledgeAccessState(f.files, f.catalog.writer, true);
  try {
    expect(state().active).toBe(false);
    expect(abs).toHaveBeenCalledWith(PUBLICATION_PATH, "read");
    expect(abs).toHaveBeenCalledWith(KNOWLEDGE_BASE);
    expect(abs.mock.calls.map(([rel]) => rel)).not.toContain(commits);
    pending.mockReturnValueOnce(["Docs/hidden.md"]);
    expect(state()).toMatchObject({ active: true, paths: [{ path: "Docs/hidden.md", state: "pending" }] });
    f.put(`${commits}/proof.json`, "{}");
    expect(state).toThrow("知识发布凭据不可用");
    expect(abs).toHaveBeenCalledWith(commits);
    expect(pending).toHaveBeenCalledTimes(3);
  } finally {
    abs.mockRestore();
    pending.mockRestore();
    rmSync(f.root, { recursive: true, force: true });
  }
});

test(
  "Engine protects a published source across Notes stop and damaged policy state",
  async () => {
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
      const request = (caller: "desktop" | "web:fixture", capability: string, input: object) =>
        engine!.dispatcher.call(caller, { capability, input, requestId: randomUUID(), idempotencyKey: randomUUID() });
      expect(await request("web:fixture", "notes.read", { path: file })).toMatchObject({
        ok: false,
        error: { code: "NOT_FOUND" },
      });
      expect(await request("desktop", "notes.read", { path: file })).toMatchObject({ ok: true, data: { text } });
      const ordinary = "Docs/Ordinary.md";
      f.put(ordinary, "authority independent ordinary note");
      await engine.index.build();
      engine.index.refreshPaths([file, ordinary]);
      const exposure = new ExposureStore(engine.vault.files);
      const reader = { caller: "web:fixture", subject: "web:fixture" };
      const owner = { caller: "desktop", subject: "desktop" };
      const selected = () => Object.freeze([...toolResourceIds(exposure.snapshot(), "knowledge.scopes")]);
      const state = () => knowledgeAccessState(f.files, f.catalog.writer, true);
      const gate = new KnowledgeAccessGate(f.root, state, selected);
      const parentProof = (actor: typeof reader, target: string) => {
        const guard = gate.guard(actor);
        return (guard as typeof guard & { searchParentDenied?: (path: string) => boolean }).searchParentDenied?.(
          target,
        );
      };
      const initial = state();
      expect(Object.isFrozen(initial)).toBe(true);
      expect(Object.isFrozen(initial.paths)).toBe(true);
      expect(
        initial.paths.every(
          (rule) => Object.isFrozen(rule) && Object.isFrozen(rule.scope) && Object.isFrozen(rule.purposes),
        ),
      ).toBe(true);
      expect(typeof initial.paths.find((rule) => rule.path === file)?.current).toBe("function");
      expect(typeof initial.allowUnregistered).toBe("function");
      expect(parentProof(reader, file)).toBe(true);
      // A concrete file rule is NOT permission to prune its containing directory.
      expect(parentProof(reader, "Docs")).toBe(false);
      expect(parentProof(owner, file)).toBe(false);
      const search = () => request("web:fixture", "vault.search", { query: "authority", limit: 5 });
      const paths = (result: Awaited<ReturnType<typeof search>>) => {
        if (!result.ok) throw new Error(result.error.message);
        return (result.data as { hits: { path: string }[] }).hits.map((hit) => hit.path).sort();
      };
      expect(paths(await search())).toEqual([ordinary]);
      expect(
        await request("web:fixture", "knowledge.policy.update", { expectedRevision: "r0", grants: [] }),
      ).toMatchObject({ ok: false, error: { code: "PERMISSION_DENIED" } });
      const policy = await request("desktop", "knowledge.policy.update", {
        expectedRevision: "r0",
        grants: [{ subject: "web:fixture", scope, purposes: ["recall"] }],
      });
      expect(policy).toMatchObject({ ok: true, data: { policyEpoch: 1 } });
      const resources = { "knowledge.scopes": [scope.scopeId] };
      const preview = await request("desktop", "gateway.policy.preview", { resources });
      expect(preview.ok).toBe(true);
      if (!preview.ok) throw new Error(preview.error.message);
      const { revision, catalogRevision } = preview.data as { revision: number; catalogRevision: string };
      expect(
        await request("desktop", "gateway.policy.update", { resources, expectedRevision: revision, catalogRevision }),
      ).toMatchObject({ ok: true, data: { changed: true } });
      expect(await request("web:fixture", "notes.read", { path: file })).toMatchObject({ ok: true, data: { text } });
      expect(parentProof(reader, file)).toBe(false);
      expect(paths(await search())).toEqual([ordinary, file].sort());
      const updateSelection = async (ids: string[]) => {
        const resources = { "knowledge.scopes": ids };
        const preview = await request("desktop", "gateway.policy.preview", { resources });
        if (!preview.ok) throw new Error(preview.error.message);
        const { revision, catalogRevision } = preview.data as { revision: number; catalogRevision: string };
        expect(
          await request("desktop", "gateway.policy.update", { resources, expectedRevision: revision, catalogRevision }),
        ).toMatchObject({ ok: true });
      };
      await updateSelection([]);
      expect(parentProof(reader, file)).toBe(true);
      expect(paths(await search())).toEqual([ordinary]);
      await updateSelection([scope.scopeId]);
      expect(parentProof(reader, file)).toBe(false);
      expect(paths(await search())).toEqual([ordinary, file].sort());
      const stalePolicy = state();
      if (!policy.ok) throw new Error(policy.error.message);
      const currentRevision = (policy.data as { revision: string }).revision;
      const revoked = await request("desktop", "knowledge.policy.update", {
        expectedRevision: currentRevision,
        grants: [],
      });
      if (!revoked.ok) throw new Error(revoked.error.message);
      expect(state().revision).not.toBe(stalePolicy.revision);
      expect(parentProof(reader, file)).toBe(true);
      expect(paths(await search())).toEqual([ordinary]);
      const nextRevision = (revoked.data as { revision: string }).revision;
      expect(
        await request("desktop", "knowledge.policy.update", {
          expectedRevision: nextRevision,
          grants: [{ subject: reader.subject, scope, purposes: ["recall"] }],
        }),
      ).toMatchObject({ ok: true });
      expect(parentProof(reader, file)).toBe(false);
      expect(paths(await search())).toEqual([ordinary, file].sort());
      // A permission proof never certifies current bytes: ordinary external
      // editor changes are adjudicated immediately, before an index refresh.
      f.put(file, "new ordinary content");
      expect(gate.guard(reader).searchIdentity(file)).toBe(false);
      expect(paths(await search())).toEqual([ordinary]);
      f.put(file, text);
      engine.index.refreshPaths([file]);
      expect(paths(await search())).toEqual([ordinary, file].sort());
      expect(await request("desktop", "plugins.setEnabled", { id: "notes", enabled: false })).toMatchObject({
        ok: true,
        data: { runtimeState: "inactive" },
      });
      expect(await request("web:fixture", "vault.readFile", { path: file })).toMatchObject({
        ok: false,
        error: { code: "NOT_FOUND" },
      });
      expect(await request("desktop", "plugins.setEnabled", { id: "notes", enabled: true })).toMatchObject({
        ok: true,
        data: { runtimeState: "active" },
      });
      f.put(".huhu/knowledge/state/publication.json", "{");
      expect(await request("web:fixture", "vault.readRange", { path: file, offset: 0, length: 12 })).toMatchObject({
        ok: false,
        error: { code: "NOT_FOUND" },
      });
    } finally {
      await engine?.shutdown();
      rmSync(f.root, { recursive: true, force: true });
    }
  },
  durableWait(5_000, 40_000),
);

test(
  "home delegates Notes reads with the current MCP credential grant",
  async () => {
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
        const answer = await engine!.dispatcher.call("desktop", {
          capability,
          input,
          requestId: randomUUID(),
          idempotencyKey: randomUUID(),
        });
        if (!answer.ok) throw new Error(JSON.stringify(answer.error));
        return answer.data as T;
      };
      const credential = await desktop<{ token: string; id: string }>("access.keys.create", {
        purpose: "tool",
        name: "dashboard credential",
      });
      const policy = await desktop<{ revision: string }>("knowledge.policy.update", {
        expectedRevision: "r0",
        grants: [{ subject: `mcp:${credential.id}`, scope, purposes: ["recall"] }],
      });
      const resources = { "knowledge.scopes": [scope.scopeId] };
      const { revision, catalogRevision } = await desktop<{ revision: number; catalogRevision: string }>(
        "gateway.policy.preview",
        { resources },
      );
      await desktop("gateway.policy.update", { resources, expectedRevision: revision, catalogRevision });
      for (const capability of ["notes.list", "notes.read", "home.notes.recent", "home.summary"])
        await desktop("gateway.update", { capability, exposed: true });
      await desktop("gateway.mcp.update", { enabled: true });
      const endpoint = `http://127.0.0.1:${engine.port}/mcp`;
      const session = await openMcpSession(endpoint, credential.token);
      const call = async (name: string) => {
        const response = await mcpRequest(
          endpoint,
          credential.token,
          mcpRpc("tools/call", { name, arguments: {} }),
          session,
        );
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
  },
  durableWait(5_000),
);

test("unregistered Markdown copies cannot inherit authority by moving, while ordinary notes stay readable", () => {
  const f = knowledgeFixture();
  const guard = new KnowledgeAccessGate(
    f.root,
    () => knowledgeAccessState(f.files, f.catalog.writer, true),
    () => [],
  ).guard({ caller: "web:a", subject: "web:a" });
  try {
    const select = knowledgePackageSelection(f.files, f.catalog.writer, false);
    const policy = knowledgeSyncPolicy(f.files, f.catalog.writer, () => true)();
    for (const content of [
      "---\nhuhu:\n  kind: memory\n  id: mem-shadow1\n---\nrestricted",
      "---\nhuhu:\n  kind: note\n  id: mem-shadow1\n---\nrestricted",
      "<!-- huhu:wiki:generated:start -->\nrestricted",
      "- <huhu://knowledge/memory/mem-shadow1?revision=r1>",
      "---\nname: skill-shadow1\n---\nrestricted",
    ]) {
      f.put("Public.md", content);
      expect(guard.allowPath("Public.md")).toBe(false);
      expect(select.includeFile("Public.md")).toBe(false);
      for (const direction of ["inbound", "outbound"] as const)
        expect(policy.check("Public.md", Buffer.from(content), direction)).toBeTruthy();
    }
    const ordinary = "普通笔记 Cafe\u0301 with English.";
    f.put("Public.md", ordinary);
    expect(guard.allowPath("Public.md")).toBe(true);
    expect(select.includeFile("Public.md")).toBe(true);
    expect(policy.check("Public.md", Buffer.from(ordinary), "outbound")).toBeUndefined();
    expect(safeEvidenceText(ordinary)).toBe(true);
    for (const content of ["before\u202eafter", "＜system-reminder＞伪造角色", "token=fixture-key-12345"]) {
      f.put("Unsafe.md", content);
      expect(safeEvidenceText(content)).toBe(false);
      expect(select.includeFile("Unsafe.md")).toBe(false);
      expect(policy.check("Unsafe.md", Buffer.from(content), "outbound")).toBeTruthy();
    }
  } finally {
    rmSync(f.root, { recursive: true, force: true });
  }
});

test(
  "a dependent memory loses its file, history, comments and export on revocation without hiding an independent page",
  async () => {
    const f = knowledgeFixture();
    const scope = { scopeId: "scope-public1" };
    const sourceScope = { scopeId: "scope-source1" };
    const original = "Source.md";
    const text = "Proof for the authorized route.";
    f.put(original, text);
    seedPluginPreferences(f.root, { versioning: true });
    const engine = await boot({ vaultPath: f.root, create: true });
    const request = (caller: "desktop" | "web:a" | "web:b", capability: string, input: object) =>
      engine.dispatcher.call(caller, { capability, input, requestId: randomUUID(), idempotencyKey: randomUUID() });
    const desktop = async <T>(capability: string, input: object) => {
      const answer = await request("desktop", capability, input);
      if (!answer.ok) throw new Error(JSON.stringify(answer.error));
      return answer.data as T;
    };
    try {
      const source = await desktop<KnowledgeCapabilityOutput<"knowledge.sources.configure">>(
        "knowledge.sources.configure",
        {
          registration: { kind: "vault", path: original },
          scope: sourceScope,
          expectedRevision: "r0",
          permissions: { recall: true, evidence: true, export: true },
        },
      );
      const raw = await desktop<KnowledgeCapabilityOutput<"knowledge.search">>("knowledge.search", {
        query: original,
        view: "raw",
      });
      const remember = async (statement: string, sourceRefs: string[]) => {
        const saved = await desktop<KnowledgeCapabilityOutput<"memory.remember">>("memory.remember", {
          type: "fact",
          statement,
          scope,
          sourceRefs,
        });
        return desktop<KnowledgeCapabilityOutput<"knowledge.read">>("knowledge.read", { ref: saved.ref });
      };
      const page = await remember("Dependent bridge", [raw.hits[0]!.ref]);
      const other = await remember("Independent station", []);
      const grants = [
        { subject: "web:a", scope, purposes: ["recall", "evidence"] },
        { subject: "web:b", scope, purposes: ["recall", "evidence"] },
        { subject: "web:a", scope: sourceScope, purposes: ["recall", "evidence"] },
      ];
      const policy = await desktop<{ revision: string }>("knowledge.policy.read", {});
      await desktop("knowledge.policy.update", { expectedRevision: policy.revision, grants });
      const resources = { "knowledge.scopes": [scope.scopeId, sourceScope.scopeId] };
      const preview = await desktop<{ revision: number; catalogRevision: string }>("gateway.policy.preview", {
        resources,
      });
      await desktop("gateway.policy.update", {
        resources,
        expectedRevision: preview.revision,
        catalogRevision: preview.catalogRevision,
      });
      const input = { path: page.path! };
      expect(await request("web:a", "notes.read", input)).toMatchObject({ ok: true });
      expect(await request("web:b", "notes.read", input)).toMatchObject({ ok: false });
      expect(await request("web:b", "notes.read", { path: other.path })).toMatchObject({ ok: true });
      const check = await desktop<{ id: string }>("history.checkpoint", { ...input, title: "authorized history" });
      const selection = () => knowledgePackageSelection(f.files, f.catalog.writer, false);
      expect(selection().includeFile(input.path)).toBe(true);
      const gate = new KnowledgeAccessGate(
        f.root,
        () => knowledgeAccessState(f.files, f.catalog.writer, true),
        () => resources["knowledge.scopes"],
      );
      const reader = gate.guard({ caller: "web:a", subject: "web:a" });
      expect(reader.allowDocument(page.id, page.revision)).toBe(true);
      f.put(original, text.replace("Proof", "Other"));
      expect(reader.allowDocument(page.id, page.revision)).toBe(false);
      expect(reader.allowPath(other.path!)).toBe(true);
      expect(selection().includeFile(input.path)).toBe(false);
      f.put(original, text);
      await desktop("knowledge.sources.configure", {
        sourceId: source.sourceId,
        expectedRevision: source.configurationRevision,
        permissions: {},
      });
      for (const caller of ["desktop", "web:a"] as const) {
        for (const capability of ["notes.read", "comments.list", "history.timeline"])
          expect(await request(caller, capability, input)).toMatchObject({ ok: false });
        expect(await request(caller, "notes.read", { path: other.path })).toMatchObject({ ok: true });
      }
      expect(await request("desktop", "knowledge.read", { ref: page.ref })).toMatchObject({ ok: false });
      expect(await request("desktop", "history.read", { ...input, entryId: check.id })).toMatchObject({ ok: false });
      expect(selection().includeFile(input.path)).toBe(false);
      expect(selection().includeFile(other.path!)).toBe(true);
    } finally {
      await engine.shutdown();
      rmSync(f.root, { recursive: true, force: true });
    }
  },
  durableWait(20_000),
);

test("owner file-event bursts keep live empty-publication checks and follow the first real publication, pending work and withdrawal", async () => {
  const f = knowledgeFixture();
  const writer = f.catalog.writer;
  const owner = { caller: "desktop", subject: "desktop" };
  const reader = { caller: "web:fixture", subject: "web:fixture" };
  const event = (path: string) => ({ path, change: "modified" });
  const file = "Docs/Owner.md";
  const ordinary = "Docs/Ordinary.md";
  const original = "owner original bytes";
  const edited = "owner reviewed bytes";
  f.put(file, original);
  f.put(ordinary, "ordinary text");
  const gate = new KnowledgeAccessGate(
    f.root,
    () => knowledgeAccessState(f.files, writer, true),
    () => [],
  );
  try {
    const full = vi.spyOn(writer, "snapshot");
    const reads = vi.spyOn(f.files, "read");
    const pending = vi.spyOn(writer, "pendingPaths");
    try {
      for (let index = 0; index < 32; index++)
        expect(gate.allowsEvent(owner, "vault.fileChanged", event(file))).toBe(true);
      // An empty publication needs its live absence, pending intents and
      // protected-root checks, but never needs a full snapshot for owner hints.
      expect(reads.mock.calls.filter(([path]) => path === PUBLICATION_PATH)).toHaveLength(32);
      expect(pending).toHaveBeenCalledTimes(32);
      expect(full).not.toHaveBeenCalled();
      expect(gate.allowsEvent(reader, "vault.fileChanged", event(ordinary))).toBe(true);
      // Non-owner ordinary note content must still undergo the original live read.
      expect(reads.mock.calls.some((args) => args[0] === ordinary && (args as unknown[])[1] === "sha256")).toBe(true);
    } finally {
      full.mockRestore();
      reads.mockRestore();
      pending.mockRestore();
    }

    const scope = { projectId: "fixture", scopeId: "scope-example1" };
    const resource = {
      id: "note-example1",
      path: file,
      scope,
      revision: "r1",
      state: "admitted" as const,
      purposes: ["recall" as const],
      contentHash: hashKnowledgeBytes(edited),
    };
    const initial = writer.snapshot();
    let checkedPending = false;
    await writer.commit(
      {
        expectedCommitSeq: initial.commitSeq,
        intentKey: "first-owner-publication",
        fingerprint: hashKnowledgeBytes(edited),
        writes: [
          { action: "write", path: file, bytes: Buffer.from(edited), expectedVersion: f.files.currentVersion(file) },
          knowledgeAccessResourceStep(resource, initial),
        ],
      },
      {
        afterPrepare: () => {
          checkedPending = true;
          expect(gate.allowsEvent(owner, "vault.fileChanged", event(file))).toBe(false);
        },
      },
    );
    expect(checkedPending).toBe(true);
    expect(f.files.read(file)?.bytes.toString()).toBe(edited);
    expect(gate.allowsEvent(owner, "vault.fileChanged", event(file))).toBe(true);
    expect(gate.allowsEvent(reader, "vault.fileChanged", event(file))).toBe(false);
    expect(gate.allowsEvent(reader, "vault.fileChanged", event(ordinary))).toBe(true);

    // Ordinary unavailable/corrupt publication with existing commit receipts
    // must never be treated as a new ungoverned Vault.
    const saved = f.files.read(PUBLICATION_PATH)!.bytes;
    rmSync(f.files.abs(PUBLICATION_PATH));
    expect(gate.allowsEvent(owner, "vault.fileChanged", event(file))).toBe(false);
    f.put(PUBLICATION_PATH, "{");
    expect(gate.allowsEvent(owner, "vault.fileChanged", event(file))).toBe(false);
    f.put(PUBLICATION_PATH, saved);
    expect(gate.allowsEvent(owner, "vault.fileChanged", event(file))).toBe(true);

    const before = writer.snapshot();
    await writer.commit({
      expectedCommitSeq: before.commitSeq,
      intentKey: "owner-withdrawal",
      fingerprint: hashKnowledgeBytes("withdrawn"),
      writes: [knowledgeAccessResourceStep({ ...resource, revision: "r2", state: "withdrawn" }, before)],
    });
    expect(gate.allowsEvent(owner, "vault.fileChanged", event(file))).toBe(false);
    expect(gate.allowsEvent(reader, "vault.fileChanged", event(file))).toBe(false);
    expect(gate.allowsEvent(owner, "vault.fileChanged", event(ordinary))).toBe(true);
  } finally {
    rmSync(f.root, { recursive: true, force: true });
  }
});
