import { mkdirSync, mkdtempDisposableSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { type Caller, type CapabilityResult, type KnowledgeScope, type McpSessionPrincipal } from "@huhu/contracts";
import { readBoundedZip, Vault, VaultIndex, versionOf } from "@huhu/vault";
import { assert, expect, test } from "vitest";
import { z } from "zod";
import { bindKnowledgeResources, KnowledgeBindingSchema } from "../src/knowledge-access.js";
import {
  CapabilityRegistry,
  Dispatcher,
  ExposureStore,
  GatewayAudit,
  IdempotencyStore,
  KnowledgeAccessGate,
  OperationReceipts,
  defineCapability,
  registerPackageCapabilities,
  registerVaultCapabilities,
  type KnowledgeAccessState,
} from "../src/index.js";

function data<T = unknown>(result: CapabilityResult<unknown>): T {
  assert(result.ok, JSON.stringify(result));
  return result.data as T;
}

test.each(["ssh-first", "knowledge-first"] as const)(
  "resource patch CAS preserves the other group (%s)",
  async (order) => {
    using directory = mkdtempDisposableSync(path.join(tmpdir(), "huhu-scope-cas-"));
    const vault = await Vault.open(directory.path, { create: true });
    const store = new ExposureStore(vault.files);
    try {
      await store.initialize([]);
      const ssh = { "ssh.hosts": ["host-example1"] };
      const knowledge = { "knowledge.scopes": ["scope-example1"] };
      const [first, later] = order === "ssh-first" ? [ssh, knowledge] : [knowledge, ssh];
      expect(await store.setMany([], 0, undefined, first)).toEqual({ revision: 1, changed: true });
      await expect(store.setMany([], 0, undefined, later)).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
      expect(await store.setMany([], 1, undefined, later)).toEqual({ revision: 2, changed: true });
      expect(await store.setMany([], 2, undefined, knowledge)).toEqual({ revision: 2, changed: false });
      expect(store.snapshot()).toMatchObject({ revision: 2, resources: { ...ssh, ...knowledge } });
    } finally {
      await vault.close();
    }
    const reopened = await Vault.open(directory.path);
    try {
      const actual = new ExposureStore(reopened.files);
      expect(actual.snapshot()).toMatchObject({
        revision: 2,
        resources: { "ssh.hosts": ["host-example1"], "knowledge.scopes": ["scope-example1"] },
      });
      expect(await actual.setMany([], 2, undefined, { "knowledge.scopes": [] })).toEqual({
        revision: 3,
        changed: true,
      });
      expect(actual.snapshot()).toMatchObject({
        revision: 3,
        resources: { "ssh.hosts": ["host-example1"], "knowledge.scopes": [] },
      });
    } finally {
      await reopened.close();
    }
  },
);

test("受限主体按来源读取，整库索引管理同时复核当前权限与持久化操作绑定", () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-index-management-"));
  const scope = { scopeId: "scope-index" };
  const reader = { caller: "web:index", subject: "web:index" };
  const owner = { caller: "desktop", subject: "desktop" };
  const state: KnowledgeAccessState = {
    active: true,
    available: true,
    roots: [],
    paths: [],
    grants: [{ subject: reader.subject, scope, purposes: ["recall"] }],
  };
  const gate = new KnowledgeAccessGate(
    dir.path,
    () => state,
    () => [scope.scopeId],
  );
  const operations = ["vault.reindex", "vault.clearIndex", "vault.reindexCancel"].map((name) =>
    KnowledgeBindingSchema.parse(bindKnowledgeResources(name, {}, true)),
  );
  const check = (actor: typeof reader, allowed: boolean) => {
    const guard = gate.guard(actor);
    for (const op of operations) {
      if (allowed) expect(() => guard.assert(op)).not.toThrow();
      else expect(() => guard.assert(op)).toThrow();
    }
  };
  check(reader, true);
  state.roots = ["managed"];
  check(reader, false);
  expect(gate.guard(reader).canManageIndex).toBe(false);
  check(owner, true);
  expect(gate.guard(owner).canManageIndex).toBe(true);
  state.available = false;
  check(owner, false);
});

test("sibling lookups retain all ancestor and exact rules and recheck live state", () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-knowledge-siblings-"));
  mkdirSync(path.join(dir.path, "Scope", "Notes"), { recursive: true });
  writeFileSync(path.join(dir.path, "Scope", "Notes", "a.md"), "one");
  writeFileSync(path.join(dir.path, "Scope", "Notes", "b.md"), "two");
  const scope = { scopeId: "scope-notes" };
  const reader = { caller: "cli", subject: "cli" };
  let current = true;
  const gate = new KnowledgeAccessGate(
    dir.path,
    () => ({
      active: true,
      available: true,
      roots: ["Scope"],
      grants: [{ subject: reader.subject, scope, purposes: ["recall", "export"] }],
      paths: [
        { path: "scope/notes/b.md", state: "admitted", scope, purposes: ["recall"], current: () => current },
        { path: "Scope", state: "admitted", scope, purposes: ["recall", "export"] },
        { path: "Scope/Notes", state: "admitted", scope, purposes: ["recall", "export"] },
        { path: "Scope/Notes/a.md", state: "withdrawn", scope, purposes: [] },
        { path: "Scope/Notes/A.md", state: "admitted", scope, purposes: ["recall"] },
      ],
    }),
    () => [scope.scopeId],
  );
  const guard = gate.guard(reader);
  expect(guard.allowPath("Scope/Notes/a.md")).toBe(false);
  expect(guard.allowPath("Scope/Notes/b.md")).toBe(true);
  expect(guard.allowPath("Scope/Notes/b.md", "export")).toBe(false);
  expect(guard.allowPath("Scope/Notes", "recall", true)).toBe(false);
  current = false;
  expect(guard.allowPath("Scope/Notes/b.md")).toBe(false);
});

test("each document requires the same subject and purpose on all dependencies, including during delivery", () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-page-access-"));
  const page = { scopeId: "scope-page" };
  const source = { scopeId: "scope-source" };
  let current = true;
  let deletionEpoch = 0;
  const reader = { caller: "web:a", subject: "web:a" };
  const gate = new KnowledgeAccessGate(
    dir.path,
    () => ({
      active: true,
      available: true,
      deletionEpoch,
      roots: [".huhu/knowledge/wiki"],
      grants: [
        { subject: "web:a", scope: page, purposes: ["recall", "export"] },
        { subject: "web:a", scope: source, purposes: ["recall"] },
        { subject: "web:b", scope: page, purposes: ["recall"] },
      ],
      paths: [
        {
          path: ".huhu/knowledge/wiki/public.md",
          id: "wiki-public1",
          revision: "r1",
          state: "admitted",
          scope: page,
          purposes: ["recall"],
        },
        {
          path: ".huhu/knowledge/wiki/bound.md",
          id: "wiki-bound01",
          revision: "r2",
          state: "admitted",
          scope: page,
          purposes: ["recall", "export"],
          permits: (_, allow) => current && allow(source),
        },
      ],
    }),
    () => [page.scopeId!, source.scopeId!],
  );
  const a = gate.guard(reader);
  const b = gate.guard({ caller: "web:b", subject: "web:b" });
  expect(a.allowDocument("wiki-bound01", "r2")).toBe(true);
  expect(a.allowDocument("wiki-bound01", "r1")).toBe(false);
  expect(a.allowDocument("wiki-bound01", "r2", "export")).toBe(false);
  expect(b.allowPath(".huhu/knowledge/wiki/bound.md")).toBe(false);
  expect(b.allowPath(".huhu/knowledge/wiki/public.md")).toBe(true);
  expect(b.allowPath("Wiki/user.md")).toBe(true);
  expect(b.allowPath(".huhu/knowledge/wiki/not-registered.md")).toBe(false);
  expect(b.allowPath(".huhu/knowledge/state/publication.json")).toBe(false);
  expect(b.allowPath(".huhu/knowledge/evidence/example.json")).toBe(false);
  current = false;
  expect(a.allowPath(".huhu/knowledge/wiki/bound.md")).toBe(false);
  expect(() =>
    gate.project(reader, "knowledge.search", undefined, {
      hits: [{ path: ".huhu/knowledge/wiki/bound.md" }],
      dropped: 4,
    }),
  ).toThrow();
  deletionEpoch++;
  expect(gate.guard(reader).stamp).not.toBe(a.stamp);
});

test("one live authority protects listing, search, bytes, deferred results, export, and event recovery", async () => {
  using workspace = mkdtempDisposableSync(path.join(tmpdir(), "huhu-knowledge-access-"));
  const root = path.join(workspace.path, "vault");
  mkdirSync(path.join(root, "Projects"), { recursive: true });
  const allowed = "Projects/Granted.md";
  const denied = "Projects/Unlisted.md";
  const attachment = "Projects/Attachment.png";
  const privateText = "private-canary text";
  writeFileSync(path.join(root, allowed), "both materials for project");
  writeFileSync(path.join(root, denied), `# different scope\n${privateText}\nboth materials for project`);
  writeFileSync(path.join(root, attachment), "attachment");
  const vault = await Vault.open(root, { create: true });
  try {
    const scopeA: KnowledgeScope = { scopeId: "scope-examplea", projectId: "a" };
    const scopeB: KnowledgeScope = { scopeId: "scope-exampleb", projectId: "b" };
    const actorA = "web:scope-a";
    const actorB = "web:scope-b";
    const session: McpSessionPrincipal = {
      signal: new AbortController().signal,
      identity: {
        caller: "http",
        entry: "mcp-http",
        credentialId: "fixture-credential",
        clientSessionId: "fixture-session",
        vaultInstance: vault.id,
        serviceGeneration: "fixture",
      },
    };
    const grants: KnowledgeAccessState["grants"] = [
      { subject: actorA, scope: scopeA, purposes: ["recall"] },
      { subject: actorB, scope: scopeB, purposes: ["recall"] },
      { subject: "cli-subject", scope: scopeA, purposes: ["recall", "export"] },
      { subject: "mcp:fixture-credential", scope: scopeA, purposes: ["recall"] },
    ];
    let state: KnowledgeAccessState = {
      active: true,
      available: true,
      revision: 1,
      roots: ["Memories"],
      grants,
      paths: [
        { path: allowed, id: "note-examplea", scope: scopeA, state: "admitted", purposes: ["recall", "export"] },
        { path: denied, id: "note-exampleb", scope: scopeB, state: "admitted", purposes: ["recall"] },
        { path: attachment, id: "src-examplea", scope: scopeA, state: "admitted", purposes: ["recall"] },
      ],
    };
    const gate = new KnowledgeAccessGate(
      root,
      () => state,
      () => ["scope-examplea", "scope-exampleb"],
    );
    const registry = new CapabilityRegistry();
    const index = new VaultIndex(root);
    await index.build();
    registerVaultCapabilities(registry, vault, index);
    registerPackageCapabilities(registry, vault);
    let writes = 0;
    registry.register(
      defineCapability({
        name: "notes.draft.save",
        plugin: "fixture",
        scope: "write",
        idempotency: "durable",
        exposable: true,
        defaultExposed: false,
        input: z.object({ path: z.string() }),
        output: z.object({ title: z.string(), body: z.string() }),
        handler: () => ({ title: "stored fixture", body: `receipt body ${++writes}` }),
      }),
    );
    const ledger = new OperationReceipts(path.join(vault.runtimeDir, "knowledge-access-intents.ndjson"));
    const makeDispatcher = () =>
      new Dispatcher({
        registry,
        knowledgeAccess: gate,
        audit: new GatewayAudit(),
        idempotency: new IdempotencyStore(),
        isPluginEnabled: () => true,
        grantedPermissions: () => [],
        pluginOrigin: () => "builtin",
        toolAccess: () => ({
          state: "ready",
          revision: 1,
          choices: Object.fromEntries(registry.list().map((def) => [def.name, true])),
        }),
        operations: { ledger, vaultInstance: vault.id },
      });
    const dispatcher = makeDispatcher();
    const call = (
      caller: Caller,
      capability: string,
      input: object,
      principal: string | McpSessionPrincipal = caller,
      intentKey?: string,
    ) =>
      dispatcher.call(
        caller,
        { capability, input, requestId: randomUUID(), idempotencyKey: randomUUID(), ...(intentKey && { intentKey }) },
        undefined,
        principal,
      );
    expect(data(await call(actorA, "vault.list", { dir: "Projects" }))).toMatchObject({
      total: 2,
      entries: [{ path: attachment }, { path: allowed }],
    });
    expect(data(await call(actorB, "vault.list", { dir: "Projects" }))).toMatchObject({
      total: 1,
      entries: [{ path: denied }],
    });
    expect(data(await call("desktop", "vault.readFile", { path: denied }))).toMatchObject({
      text: expect.stringContaining(privateText),
    });
    let resume!: () => void;
    let started!: () => void;
    const waiting = new Promise<void>((resolve) => {
      started = resolve;
    });
    const paused = new Promise<void>((resolve) => {
      resume = resolve;
    });
    const dispose = registry.register(
      defineCapability({
        name: "notes.read",
        plugin: "fixture",
        scope: "read",
        exposable: true,
        defaultExposed: false,
        input: z.object({ path: z.string() }),
        output: z.object({ body: z.string() }),
        async handler() {
          started();
          await paused;
          return { body: privateText };
        },
      }),
    );
    const inFlight = call(actorA, "notes.read", { path: allowed });
    await waiting;
    const saved = state;
    state = { ...state, grants: [], policyEpoch: 1 };
    resume();
    expect(await inFlight).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
    state = saved;
    dispose();
    const missing = await call(actorA, "vault.readFile", { path: "Projects/no-such-file.md" });
    expect(await call(actorA, "vault.readFile", { path: denied })).toEqual(missing);
    expect(data(await call(actorA, "vault.readRange", { path: attachment, offset: 0, length: 4 }))).toMatchObject({
      base64: "YXR0YQ==",
    });
    expect(data(await call(actorA, "vault.search", { query: "both materials", limit: 1 }))).toMatchObject({
      hits: [{ path: allowed }],
    });
    expect(data(await call("cli", "vault.indexEntries", {}, "cli-subject"))).toEqual(
      expect.not.arrayContaining([expect.objectContaining({ path: denied })]),
    );
    const packageId = randomUUID();
    const issued = await call("cli", "vault.exportPackage", { packageId }, "cli-subject", "export-known");
    const archive = data<{ path: string }>(issued);
    const selection = readBoundedZip(readFileSync(archive.path), {
      archiveBytes: 1048576,
      entryBytes: 65536,
      totalBytes: 1048576,
      entries: 100,
    });
    expect(selection.has(allowed)).toBe(true);
    expect(selection.has(denied)).toBe(false);
    const event = {
      id: "event",
      vaultId: vault.id,
      type: "vault.fileChanged",
      at: "",
      payload: { path: allowed, change: "modified" },
    } as const;
    expect(dispatcher.filterKnowledgeEvent(actorA, event)).not.toBeNull();
    expect(dispatcher.filterKnowledgeEvent(actorB, event)).toBeNull();
    const previous = state;
    state = {
      ...state,
      paths: state.paths.map((rule) =>
        rule.path === allowed ? { ...rule, ownerEditable: true, current: () => false } : rule,
      ),
    };
    expect(data(await call("desktop", "vault.readFile", { path: allowed }))).toMatchObject({
      text: "both materials for project",
    });
    expect(await call(actorA, "vault.readFile", { path: allowed })).toEqual(missing);
    const edit = { path: allowed, text: "owner edit" };
    const version = versionOf(Buffer.from(edit.text));
    let result = { version };
    let revoke = false;
    let saveDraft = false;
    registry.register(
      defineCapability({
        name: "notes.save",
        plugin: "fixture",
        scope: "write",
        exposable: false,
        defaultExposed: false,
        input: z.object({ path: z.string(), text: z.string() }),
        output: z.object({ version: z.string() }),
        handler: () => {
          if (saveDraft) {
            state = {
              ...state,
              paths: state.paths.map((rule) =>
                rule.path === allowed
                  ? { ...rule, permits: () => false, confirmsDraft: (value: string) => value === version }
                  : rule,
              ),
            };
          } else {
            state = { ...state, revision: (state.revision ?? 0) + 1, ...(revoke && { policyEpoch: 1 }) };
          }
          return result;
        },
      }),
    );
    expect(data(await call("desktop", "notes.save", edit))).toEqual({ version });
    result = { version: "different" };
    expect(await call("desktop", "notes.save", edit)).toEqual(missing);
    result = { version };
    const beforeDraft = state;
    saveDraft = true;
    expect(data(await call("desktop", "notes.save", edit))).toEqual({ version });
    expect(await call("desktop", "vault.readFile", { path: allowed })).toEqual(missing);
    expect(await call(actorA, "vault.readFile", { path: allowed })).toEqual(missing);
    state = beforeDraft;
    result = { version: "different" };
    expect(await call("desktop", "notes.save", edit)).toEqual(missing);
    state = beforeDraft;
    result = { version };
    saveDraft = false;
    revoke = true;
    expect(await call("desktop", "notes.save", edit)).toEqual(missing);
    state = previous;
    const intent = "durable-draft";
    const first = await call("http", "notes.draft.save", { path: allowed }, session, intent);
    assert(first.ok && first.opId, JSON.stringify(first));
    expect(writes).toBe(1);
    state = { ...state, revision: 2, grants: grants.filter((grant) => grant.scope.scopeId !== scopeA.scopeId) };
    expect(dispatcher.filterKnowledgeEvent(actorA, event)).toBeNull();
    expect(dispatcher.readOperation("http", session, { operationId: first.opId })).toEqual(missing);
    expect(await call("http", "notes.draft.save", { path: allowed }, { ...session, recovered: true }, intent)).toEqual(
      missing,
    );
    expect(await call("http", "notes.draft.save", { path: allowed }, session, intent)).toEqual(missing);
    expect(await call("cli", "vault.exportPackage", { packageId }, "cli-subject", "export-known")).toEqual(missing);
    expect(writes).toBe(1);
    state = {
      ...state,
      revision: 3,
      paths: state.paths.map((entry) => (entry.path === allowed ? { ...entry, state: "withdrawn" } : entry)),
    };
    expect(await call("desktop", "vault.readFile", { path: allowed })).toEqual(missing);
    state = { ...state, available: false };
    expect(await call(actorB, "vault.readFile", { path: denied })).toEqual(missing);
  } finally {
    await vault.close();
  }
});

test("版本化路径描述不会沿用旧回调、路径、策略或删除代次", () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-knowledge-proof-"));
  const actor = { caller: "cli", subject: "cli" };
  const scope = { scopeId: "scope-test" };
  const state: KnowledgeAccessState = {
    active: true,
    available: true,
    revision: 1,
    policyEpoch: 1,
    deletionEpoch: 0,
    paths: [{ path: "docs/a.md", state: "admitted", purposes: ["recall"], scope, current: () => true }],
    grants: [{ subject: "cli", scope, purposes: ["recall"] }],
    roots: ["docs"],
  };
  const gate = new KnowledgeAccessGate(
    dir.path,
    () => state,
    () => ["scope-test"],
  );
  const current = () => gate.guard(actor, true);
  const initial = current();
  expect(initial.allowPath("docs/a.md")).toBe(true);
  state.paths = [{ ...state.paths[0]!, current: () => false }];
  expect(current().allowPath("docs/a.md")).toBe(false);
  state.paths = [{ ...state.paths[0]!, path: "docs/b.md", current: () => true }];
  expect(current().allowPath("docs/a.md")).toBe(false);
  expect(current().allowPath("docs/b.md")).toBe(true);
  const moved = current();
  state.deletionEpoch = 1;
  expect(current().stamp).not.toBe(moved.stamp);
  state.policyEpoch = 2;
  state.grants = [];
  expect(current().allowPath("docs/b.md")).toBe(false);
  expect(gate.guard(actor).allowPath("docs/b.md")).toBe(false);
  expect(() => gate.project(actor, "vault.search", undefined, { hits: [{ path: "docs/b.md", score: 1 }] })).toThrow();
});
