import { seedPluginPreferences } from "../../../apps/engine/test/fixtures/plugin-preferences.js";
import { createHash, randomUUID } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { CapabilityResultSchema, DisplayRulePreferences, SystemDeletionResult } from "@huhu/contracts";
import { NOTES_DISPLAY_PREFERENCES_PATH } from "@huhu/vault";
import { afterEach, describe, expect, test, vi } from "vitest";
import { durableWait } from "./fixtures/durable-wait.js";
import { z } from "zod";
import { run } from "../../../apps/cli/src/main.js";
import { boot, type RunningEngine } from "../../../apps/engine/src/boot.js";
import {
  mcpRequest,
  mcpRpc,
  openMcpSession,
  openRecoverableMcpSession,
} from "../../../packages/kernel/test/fixtures/mcp-http.js";
import { HerdrCore } from "../../homecli/src/engine/herdr-core.js";
import { DocumentSession } from "../src/ui/documents/DocumentSession.js";

const work = new Map<string, RunningEngine>();
const BODY = "private synthetic passage for domain receipts";
const DATE = "2026-11-16";
const DAILY = `日记/${DATE} · 每日笔记.md`;
const ARCHIVE = ".huhu/notes/archives/Fixture Library/Fixture Record/";
const DELETABLE_TYPE = ".huhu/notes/archives/Fixture Removable/";
type Entry = "cli" | "mcp";

afterEach(async () => {
  for (const [root, engine] of work) {
    try {
      await engine.shutdown();
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }
  work.clear();
});

async function fixture(entry: Entry, refuseTrash = false) {
  const root = mkdtempSync(path.join(tmpdir(), `huhu-domain-tools-${entry}-`));
  const moveToSystemTrash = async ({ path: relative }: { path: string }) => {
    if (refuseTrash) return false;
    const retired = path.join(root, ".huhu", "system-trash-fixture", randomUUID());
    mkdirSync(path.dirname(retired), { recursive: true });
    renameSync(path.join(root, relative), retired);
    return true;
  };
  seedPluginPreferences(root, { mcp: true });
  let engine = await boot({ vaultPath: root, create: true, moveToSystemTrash });
  work.set(root, engine);
  const callDesktop = async (capability: string, input: unknown = {}) => {
    const reply = await engine.dispatcher.call("desktop", {
      capability,
      input,
      requestId: randomUUID(),
      idempotencyKey: randomUUID(),
    });
    if (!reply.ok) throw new Error(`${capability}: ${reply.error.code} ${reply.error.message}`);
    return reply.data;
  };
  await callDesktop("gateway.mcp.update", { enabled: true });
  const gateway = z
    .object({ id: z.string(), token: z.string() })
    .parse(await callDesktop("access.keys.create", { purpose: "tool", name: "isolated domain fixture" }));
  const endpoint = () => `http://127.0.0.1:${engine.port}/mcp`;
  let session = entry === "mcp" ? await openRecoverableMcpSession(endpoint(), gateway.token) : undefined;

  const cli = async (args: string[], discard = false) => {
    const output: string[] = [];
    await run([...args, "--vault", root, "--json"], {
      out: (line) => {
        if (!discard) output.push(line);
      },
      err: (line) => {
        throw new Error(line);
      },
    });
    return discard ? undefined : JSON.parse(output.join(""));
  };
  const invoke = async (id: string, input: unknown, intent?: string, discard = false) => {
    if (entry === "cli") {
      const reply = await cli(
        ["call", id, "--input-json", JSON.stringify(input), ...(intent ? ["--intent-key", intent] : [])],
        discard,
      );
      return discard ? undefined : CapabilityResultSchema.parse(reply);
    }
    const response = await mcpRequest(
      endpoint(),
      gateway.token,
      mcpRpc("tools/call", {
        name: id.replaceAll(".", "_"),
        arguments: input,
        ...(intent && { _meta: { "huhu.dev/intent-key": intent } }),
      }),
      session!.handle,
    );
    expect(response.status).toBe(200);
    if (discard) {
      await response.body!.cancel();
      return;
    }
    const { result } = z
      .object({
        result: z.object({
          isError: z.boolean().optional(),
          content: z.array(z.object({ text: z.string() })),
          structuredContent: z.object({ data: z.unknown(), opId: z.string().optional() }).optional(),
        }),
      })
      .parse(await response.json());
    return CapabilityResultSchema.parse(
      result.isError
        ? { ok: false, error: JSON.parse(result.content[0]!.text) }
        : { ok: true, ...result.structuredContent },
    );
  };
  const tools = async () => {
    const list = z.array(z.object({ name: z.string(), _meta: z.record(z.string(), z.unknown()).optional() }));
    if (entry === "cli") return z.object({ data: list }).parse(await cli(["capabilities", "list"])).data;
    const response = await mcpRequest(endpoint(), gateway.token, mcpRpc("tools/list"), session!.handle);
    return z.object({ result: z.object({ tools: list }) }).parse(await response.json()).result.tools;
  };
  const operation = async (operationId: string) => {
    if (entry === "cli") return CapabilityResultSchema.parse(await cli(["operation", operationId]));
    const response = await mcpRequest(
      endpoint(),
      gateway.token,
      mcpRpc("resources/read", { uri: `huhu://operations/${operationId}` }),
      session!.handle,
    );
    const { result } = z
      .object({ result: z.object({ contents: z.array(z.object({ text: z.string() })) }) })
      .parse(await response.json());
    return CapabilityResultSchema.parse(JSON.parse(result.contents[0]!.text));
  };
  const restart = async (options: { readOnly?: boolean } = {}) => {
    await engine.shutdown();
    engine = await boot({ vaultPath: root, moveToSystemTrash, ...options });
    work.set(root, engine);
    if (session) {
      expect((await mcpRequest(endpoint(), gateway.token, mcpRpc("tools/list"), session.handle)).status).toBe(404);
      session = await openRecoverableMcpSession(endpoint(), gateway.token, session.recovery);
    }
  };
  const put = (rel: string, bytes: string | Buffer) => {
    const target = path.join(root, rel);
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, bytes);
    engine.index.refreshPaths([rel]);
  };
  const version = (rel: string) => engine.vault.files.currentVersion(rel);
  const get = (rel: string) => readFileSync(path.join(root, rel), "utf8");
  const exists = (rel: string) => existsSync(path.join(root, rel));
  const policy = z.object({ revision: z.number(), choices: z.record(z.string(), z.boolean()) });
  const currentPolicy = async () => z.object({ toolAccess: policy }).parse(await callDesktop("gateway.get")).toolAccess;
  const choose = async (id: string, exposed: boolean) => {
    const before = await currentPolicy();
    expect(await callDesktop("gateway.update", { capability: id, exposed })).toMatchObject({
      revision: before.revision + 1,
      exposed,
    });
  };

  return {
    root,
    engine: () => engine,
    entry,
    gateway,
    endpoint,
    callDesktop,
    invoke,
    tools,
    operation,
    restart,
    put,
    version,
    get,
    exists,
    currentPolicy,
    choose,
  };
}
type Fixture = Awaited<ReturnType<typeof fixture>>;

async function seedDisplayRules(f: Fixture) {
  const initial = DisplayRulePreferences.parse(await f.callDesktop("notes.hidden.get"));
  const displayIgnore = `# 仅工作台可见\n*.tmp\n/${NOTES_DISPLAY_PREFERENCES_PATH}\n`;
  const saved = DisplayRulePreferences.parse(
    await f.callDesktop("notes.hidden.set", { kind: "displayRules", expectedVersion: initial.version, displayIgnore }),
  );
  expect(saved.displayIgnore).toBe(displayIgnore);
  const bytes = f.get(NOTES_DISPLAY_PREFERENCES_PATH);
  expect(JSON.parse(bytes)).toEqual({ displayIgnore });
  const assertUnchanged = async () => {
    expect(await f.callDesktop("notes.hidden.get")).toEqual(saved);
    expect(f.get(NOTES_DISPLAY_PREFERENCES_PATH)).toBe(bytes);
  };
  return { expectedVersion: saved.version, displayIgnore, assertUnchanged };
}

function businessState(root: string): Record<string, string> {
  const state: Record<string, string> = {};
  const excluded = new Set([".huhu/runtime", ".huhu/gateway", ".huhu/writer.lock", ".huhu/cache", ".huhu/history"]);
  function visit(dir: string) {
    for (const child of readdirSync(path.join(root, dir), { withFileTypes: true })) {
      const rel = dir ? `${dir}/${child.name}` : child.name;
      if (excluded.has(rel)) continue;
      if (child.isDirectory()) {
        state[rel] = "directory";
        visit(rel);
      } else if (child.isFile()) {
        state[rel] = createHash("sha256")
          .update(readFileSync(path.join(root, rel)))
          .digest("hex");
      }
    }
  }
  visit("");
  return state;
}

type Case = {
  id: string;
  mode: "read" | "write";
  risk?: "high";
  arrange(): unknown | Promise<unknown>;
  verify(data: unknown): void | Promise<void>;
};

async function cases(f: Fixture): Promise<Case[]> {
  const write = (id: string, arrange: Case["arrange"], verify: Case["verify"], risk?: "high"): Case => ({
    id,
    mode: "write",
    arrange,
    verify,
    ...(risk && { risk }),
  });
  const read = (id: string, arrange: Case["arrange"], verify: Case["verify"], risk?: "high"): Case => ({
    id,
    mode: "read",
    arrange,
    verify,
    ...(risk && { risk }),
  });
  const makeNote = async (name: string) =>
    z.object({ path: z.string(), id: z.string() }).parse(await f.callDesktop("notes.create", { name }));
  const note = await makeNote("Favorite-and-attachment");
  const disposable = await makeNote("ToTrash");
  const drafts = await makeNote("DraftSource");
  f.put("Fixture Template.md", "# Fixture source");
  f.put("模板/Existing.md", "An existing template");
  f.put("enc.txt", Buffer.from([0x63, 0x61, 0x66, 0xe9]));
  f.put("convert.txt", Buffer.from([0x63, 0x61, 0x66, 0xe9]));
  await f.callDesktop("archives.types.save", { name: "Fixture Library", fields: [] });
  await f.callDesktop("archives.types.save", { name: "Fixture Removable", fields: [] });
  await f.callDesktop("archives.create", { type: "Fixture Library", name: "Fixture Record", body: BODY });
  await f.callDesktop("archives.create", {
    type: "Fixture Removable",
    name: "Archive To Remove",
    body: "keep in trash",
  });
  f.put("Preflight.md", "Reference to [[.huhu/notes/archives/Fixture Removable/Archive To Remove/]]");
  let hiddenVersion = "";
  let typeVersion = "";
  let draftVersion = "";

  return [
    read(
      "archives.types.list",
      () => ({}),
      (data) => {
        const types = z
          .array(
            z.object({
              path: z.string(),
              version: z.string(),
              count: z.number(),
              affectedArchives: z.array(z.string()),
              referencedBy: z.array(z.string()),
            }),
          )
          .parse(data);
        const type = types.find(({ path }) => path === DELETABLE_TYPE)!;
        expect(type).toMatchObject({
          count: 1,
          affectedArchives: [".huhu/notes/archives/Fixture Removable/Archive To Remove/"],
          referencedBy: ["Preflight.md"],
        });
        typeVersion = type.version;
      },
    ),
    write(
      "archives.types.save",
      () => ({ name: "Single New Type", fields: [{ name: "Private field name", type: "text" }] }),
      (data) => {
        expect(data).toMatchObject({ path: ".huhu/notes/archives/Single New Type/", version: expect.any(String) });
        expect(data).not.toHaveProperty("fields");
        expect(
          readdirSync(path.join(f.root, ".huhu/notes/archives")).filter((name) => name.startsWith("Single New Type")),
        ).toEqual(["Single New Type"]);
      },
    ),
    write(
      "archives.types.delete",
      () => ({ path: DELETABLE_TYPE, expectedVersion: typeVersion, confirmed: true }),
      (data) => {
        expect(data).toMatchObject({ status: "removed", disposition: "trash" });
        expect(f.exists(DELETABLE_TYPE)).toBe(false);
      },
      "high",
    ),
    write(
      "archives.addFile",
      () => ({
        path: ARCHIVE,
        expectedVersion: f.version(`${ARCHIVE}index.md`),
        name: "receipt.txt",
        dataBase64: Buffer.from(BODY).toString("base64"),
      }),
      (data) => {
        const result = z.object({ path: z.string() }).parse(data);
        expect(result.path).toBe(`${ARCHIVE}receipt.txt`);
        expect(f.get(result.path)).toBe(BODY);
      },
    ),
    read(
      "notes.templates.list",
      () => ({}),
      (data) => {
        expect(data).toContain("模板/Existing.md");
      },
    ),
    write(
      "notes.templates.import",
      () => ({ path: "Fixture Template.md", expectedVersion: f.version("Fixture Template.md") }),
      (data) => {
        expect(data).toEqual({ path: "模板/Fixture Template.md" });
        expect(f.get("模板/Fixture Template.md")).toBe(f.get("Fixture Template.md"));
        expect(readdirSync(path.join(f.root, "模板")).filter((name) => name.startsWith("Fixture Template"))).toEqual([
          "Fixture Template.md",
        ]);
      },
    ),
    read(
      "notes.textEncoding",
      () => ({ path: "enc.txt" }),
      (data) => {
        expect(data).toMatchObject({ state: "encoding", version: f.version("enc.txt") });
      },
    ),
    read(
      "notes.previewEncoding",
      () => ({ path: "enc.txt", encoding: "windows-1252", expectedVersion: f.version("enc.txt") }),
      (data) => {
        expect(data).toEqual({ text: "café", truncated: false });
      },
      "high",
    ),
    write(
      "notes.convertEncoding",
      () => ({ path: "convert.txt", encoding: "windows-1252", expectedVersion: f.version("convert.txt") }),
      (data) => {
        expect(data).toEqual({ version: f.version("convert.txt") });
        expect(f.get("convert.txt")).toBe("café");
      },
      "high",
    ),
    write(
      "notes.attach",
      () => ({
        notePath: note.path,
        expectedVersion: f.version(note.path),
        name: "capture.png",
        dataBase64: Buffer.from(BODY).toString("base64"),
      }),
      (data) => {
        expect(data).toEqual({ path: "attachments/capture.png", size: Buffer.byteLength(BODY), deduped: false });
        expect(f.get("attachments/capture.png")).toBe(BODY);
      },
    ),
    write(
      "notes.delete",
      () => ({ path: disposable.path, noteId: disposable.id, expectedVersion: f.version(disposable.path) }),
      (data) => {
        expect(data).toEqual({ status: "removed", path: disposable.path, disposition: "trash" });
        expect(f.exists(disposable.path)).toBe(false);
      },
      "high",
    ),
    read(
      "notes.hidden.get",
      () => ({}),
      (data) => {
        const info = z
          .object({
            kind: z.literal("literalPaths"),
            version: z.string(),
            paths: z.array(z.object({ path: z.string(), kind: z.string() })),
          })
          .parse(data);
        expect(info.paths).toEqual([]);
        hiddenVersion = info.version;
      },
    ),
    write(
      "notes.hidden.set",
      () => ({
        kind: "literalPaths",
        expectedVersion: hiddenVersion,
        add: [{ path: note.path, kind: "file" }],
        remove: [],
      }),
      async (data) => {
        expect(data).toMatchObject({ version: expect.any(String) });
        expect(data).not.toHaveProperty("displayIgnore");
        expect(data).not.toHaveProperty("paths");
        expect(await f.callDesktop("notes.hidden.get")).toMatchObject({
          kind: "displayRules",
          displayIgnore: "/" + note.path.replace(/([*?[\]#! ])/gu, "\\$1"),
          version: expect.any(String),
        });
      },
    ),
    write(
      "notes.setFavorite",
      () => ({ path: note.path, expectedVersion: f.version(note.path), favorite: true }),
      async (data) => {
        expect(data).toEqual({ favorites: [note.id] });
        expect(await f.callDesktop("notes.list", { filter: "favorites" })).toEqual([
          expect.objectContaining({ id: note.id }),
        ]);
      },
    ),
    write(
      "notes.openDaily",
      () => ({ date: DATE }),
      (data) => {
        expect(data).toEqual({ path: DAILY, created: true });
        expect(f.exists(DAILY)).toBe(true);
      },
    ),
    write(
      "folders.create",
      () => ({ path: "Fixture Folder" }),
      (data) => {
        expect(data).toEqual({ ok: true });
        expect(statSync(path.join(f.root, "Fixture Folder")).isDirectory()).toBe(true);
      },
    ),
    write(
      "notes.draft.save",
      () => ({ path: drafts.path, text: BODY, baseVersion: f.version(drafts.path), expectedDraftVersion: null }),
      async (data) => {
        expect(data).toEqual({ ok: true });
        expect(await f.callDesktop("notes.draft.get", { path: drafts.path })).toBeNull();
      },
    ),
    read(
      "notes.draft.get",
      () => ({ path: drafts.path }),
      async (data) => {
        const draft = z.object({ text: z.string(), version: z.string() }).parse(data);
        expect(draft.text).toBe(BODY);
        draftVersion = draft.version;
        if (f.entry === "mcp") {
          const stranger = await openMcpSession(f.endpoint(), f.gateway.token);
          const reply = await mcpRequest(
            f.endpoint(),
            f.gateway.token,
            mcpRpc("tools/call", { name: "notes_draft_get", arguments: { path: drafts.path } }),
            stranger,
          );
          expect(await reply.json()).toMatchObject({ result: { structuredContent: { data: null } } });
          expect(
            (await mcpRequest(f.endpoint(), f.gateway.token, undefined, stranger, { method: "DELETE" })).status,
          ).toBe(200);
        }
      },
      "high",
    ),
    write(
      "notes.draft.discard",
      () => ({ path: drafts.path, expectedVersion: draftVersion }),
      (data) => {
        expect(data).toEqual({ ok: true });
        expect(readdirSync(path.join(f.root, ".huhu/drafts"))).toEqual([]);
        expect(f.exists(drafts.path)).toBe(true);
      },
      "high",
    ),
  ];
}

const denied = { ok: false, error: { code: "CAPABILITY_NOT_EXPOSED" } };
function businessEvents(f: Fixture) {
  const events: string[] = [];
  f.engine().events.subscribe((event) => {
    if (event.type !== "entity.changed") return;
    const payload = z.object({ kind: z.string(), id: z.string(), op: z.string() }).parse(event.payload);
    if (["note", "archive"].includes(payload.kind)) events.push(`${payload.kind}:${payload.op}:${payload.id}`);
  });
  return events;
}

const bootFixture = { timeout: durableWait(5_000) };

describe.each(["cli", "mcp"] as const)("%s domain exposure", (entry) => {
  test(
    "shared capabilities default off, explicitly enabled, revoked and reconciled after restart",
    { timeout: 90_000 },
    async () => {
      const f = await fixture(entry);
      const matrix = await cases(f);
      const events = businessEvents(f);
      const pending: { id: string; input: unknown; key: string; reply: unknown; opId: string }[] = [];
      const catalog = z.object({
        name: z.string(),
        plugin: z.string(),
        scope: z.string().nullable(),
        risk: z.string().optional(),
        availability: z.string(),
        exposable: z.boolean(),
        selected: z.boolean().nullable(),
        exposed: z.boolean(),
      });
      const entries = z.array(catalog).parse(await f.callDesktop("capabilities.list"));
      const catalogEntries = entries.filter(({ plugin }) => plugin === "notes");
      const isKnowledge = ({ name }: { name: string }) => /^(knowledge|memory|wiki)\./.test(name);
      const internal = ["notes.preview.grant", "archives.createFile", "notes.referenceCreate"];
      for (const name of internal)
        expect(catalogEntries.find((item) => item.name === name)).toMatchObject({
          availability: "active",
          exposable: false,
          exposed: false,
        });
      const shared = catalogEntries.filter((item) => !internal.includes(item.name) && !isKnowledge(item));
      const knowledge = catalogEntries.filter(isKnowledge);
      expect(shared).toHaveLength(40);
      expect(knowledge).toHaveLength(46);
      expect(
        knowledge
          .filter(({ exposable }) => exposable)
          .map(({ name }) => name)
          .sort(),
      ).toEqual([
        "knowledge.cite",
        "knowledge.context.check",
        "knowledge.context.get",
        "knowledge.describe",
        "knowledge.read",
        "knowledge.search",
        "knowledge.sessions.read",
        "knowledge.sessions.search",
        "knowledge.sources.ingest",
        "knowledge.sources.list",
        "memory.propose",
        "memory.remember",
        "memory.skills.export",
        "memory.skills.list",
        "memory.skills.propose",
        "memory.skills.read",
        "memory.timeline",
        "wiki.diff",
        "wiki.history",
        "wiki.lint",
        "wiki.pages",
        "wiki.status",
      ]);
      expect(
        knowledge
          .filter(({ exposable }) => !exposable)
          .map(({ name }) => name)
          .sort(),
      ).toEqual([
        "knowledge.jobs.cancel",
        "knowledge.jobs.list",
        "knowledge.jobs.plan",
        "knowledge.jobs.read",
        "knowledge.jobs.run",
        "knowledge.model.configure",
        "knowledge.model.read",
        "knowledge.policy.read",
        "knowledge.policy.update",
        "knowledge.restore.approve",
        "knowledge.restore.status",
        "knowledge.sources.configure",
        "memory.cleanup.list",
        "memory.cleanup.read",
        "memory.cleanup.retry",
        "memory.core.remove",
        "memory.correct",
        "memory.forget",
        "memory.review",
        "memory.skills.review",
        "memory.skills.update",
        "wiki.activity",
        "wiki.compile",
        "wiki.restore",
      ]);
      const initialTools = new Set((await f.tools()).map(({ name }) => name));
      for (const name of ["knowledge.index.status", "knowledge.index.rebuild"]) {
        expect(f.engine().registry.knownPlugin(name)).toBeUndefined();
        expect(f.engine().registry.getDescriptor(name)).toBeUndefined();
        expect(initialTools.has(entry === "mcp" ? name.replaceAll(".", "_") : name)).toBe(false);
      }
      for (const name of internal)
        expect(initialTools.has(entry === "mcp" ? name.replaceAll(".", "_") : name)).toBe(false);
      for (const item of knowledge) {
        expect(item).toMatchObject({ availability: "active", exposed: false });
        expect(f.engine().registry.get(item.name)?.defaultExposed).toBe(false);
        if (!item.exposable) expect(f.engine().registry.get(item.name)?.desktopOnly).toBe(true);
        expect(initialTools.has(entry === "mcp" ? item.name.replaceAll(".", "_") : item.name)).toBe(false);
      }
      const commentNames = shared
        .map(({ name }) => name)
        .filter((name) => name.startsWith("comments."))
        .sort();
      expect(commentNames).toEqual([
        "comments.create",
        "comments.delete",
        "comments.list",
        "comments.relocate",
        "comments.update",
      ]);
      for (const registered of shared) {
        expect(registered).toMatchObject({ availability: "active", exposable: true, selected: false });
        const descriptor = f.engine().registry.getDescriptor(registered.name);
        expect(descriptor?.defaultExposed).toBe(false);
        expect(f.engine().registry.get(registered.name)?.defaultExposed).toBe(false);
      }

      expect(matrix).toHaveLength(19);
      for (const row of matrix) {
        const listedName = entry === "mcp" ? row.id.replaceAll(".", "_") : row.id;
        const input = await row.arrange();
        const key = row.mode === "write" ? randomUUID() : undefined;
        const before = businessState(f.root);
        expect(
          entries.find(({ name }) => name === row.id),
          row.id,
        ).toMatchObject({ scope: row.mode, risk: row.risk ?? "normal" });
        expect(
          (await f.tools()).find(({ name }) => name === listedName),
          row.id,
        ).toBeUndefined();
        expect(await f.invoke(row.id, input, key), row.id).toMatchObject(denied);
        expect(businessState(f.root), row.id).toEqual(before);
        await f.choose(row.id, true);
        const available = (await f.tools()).find(({ name }) => name === listedName);
        expect(available, row.id).toBeDefined();
        if (entry === "mcp" && key) expect(available?._meta).toMatchObject({ "huhu.dev/intent-key": "required" });
        if (key) {
          expect(await f.invoke(row.id, input), row.id).toMatchObject({ ok: false, error: { code: "INVALID_INPUT" } });
          expect(businessState(f.root), row.id).toEqual(before);
        }
        const eventStart = events.length;
        const [reply] = await Promise.all([f.invoke(row.id, input, key), f.invoke(row.id, input, key, true)]);
        expect(reply, row.id).toMatchObject({ ok: true });
        const success = reply as Extract<z.infer<typeof CapabilityResultSchema>, { ok: true }>;
        await row.verify(success.data);
        const after = businessState(f.root);
        const eventAfter = events.length;
        if (key) {
          expect(after, row.id).not.toEqual(before);
          if (row.id === "archives.types.save" || row.id === "notes.convertEncoding")
            expect(eventAfter - eventStart, row.id).toBeGreaterThan(0);
          expect(success.opId, row.id).toEqual(expect.any(String));
          await expect(f.invoke(row.id, input, key), row.id).resolves.toEqual(reply);
          expect(await f.operation(success.opId!), row.id).toMatchObject({
            ok: true,
            data: { operationId: success.opId, state: "completed" },
          });
          expect(await f.invoke(row.id, { ...(input as object), ...mismatch(row.id) }, key), row.id).toMatchObject({
            ok: false,
            error: { code: "IDEMPOTENCY_MISMATCH" },
          });
          pending.push({ id: row.id, input, key, reply, opId: success.opId! });
        } else {
          expect(after, row.id).toEqual(before);
          expect(eventStart, row.id).toBe(eventAfter);
        }
        expect(businessState(f.root), row.id).toEqual(after);
        expect(events.length, row.id).toBe(eventAfter);
        await f.choose(row.id, false);
        expect(
          (await f.tools()).find(({ name }) => name === listedName),
          row.id,
        ).toBeUndefined();
        expect(await f.invoke(row.id, input, key), row.id).toMatchObject(denied);
        if (key) expect(await f.operation(success.opId!), row.id).toMatchObject(denied);
        expect(businessState(f.root), row.id).toEqual(after);
        expect(events.length, row.id).toBe(eventAfter);
      }
      for (const row of pending) await f.choose(row.id, true);
      await f.restart();
      const before = businessState(f.root);
      const afterEvents = businessEvents(f);
      for (const row of pending) {
        expect(await f.invoke(row.id, row.input, row.key), row.id).toEqual(row.reply);
        expect(await f.operation(row.opId), row.id).toMatchObject({
          ok: true,
          data: { operationId: row.opId, state: "completed" },
        });
      }
      expect(businessState(f.root)).toEqual(before);
      expect(afterEvents).toEqual([]);
      for (const row of pending) await f.choose(row.id, false);

      // Repeat each read on the restarted Engine with only that tool enabled.
      const core = vi.spyOn(HerdrCore.prototype, "ensure");
      const fetches = vi.spyOn(globalThis, "fetch");
      try {
        for (const row of matrix.filter(({ mode }) => mode === "read")) {
          await f.choose(row.id, true);
          const readBaseline = businessState(f.root);
          const input = await row.arrange();
          expect(await f.invoke(row.id, input), row.id).toMatchObject({ ok: true });
          expect(businessState(f.root), row.id).toEqual(readBaseline);
          await f.choose(row.id, false);
        }
        expect(core).not.toHaveBeenCalled();
        const requestedUrls = fetches.mock.calls.map(
          ([input]) => new URL(input instanceof Request ? input.url : input.toString()),
        );
        expect(requestedUrls.every((url) => url.hostname === "127.0.0.1" && url.port === String(f.engine().port))).toBe(
          true,
        );
        expect(afterEvents).toEqual([]);
      } finally {
        fetches.mockRestore();
        core.mockRestore();
      }
      const ledger = readFileSync(path.join(f.engine().vault.runtimeDir, "invocation-intents.ndjson"), "utf8");
      expect(ledger).not.toContain(BODY);
      expect(ledger).not.toContain("Private field name");
      expect(ledger).not.toContain(f.gateway.token);
    },
  );

  test("direct task creation retains the body", bootFixture, async () => {
    const f = await fixture(entry);
    const regular = "direct create keeps its existing response";
    expect(await f.callDesktop("tasks.create", { title: "Direct Desktop", body: regular })).toMatchObject({
      body: regular,
    });
    await f.choose("tasks.create", true);
    expect(await f.invoke("tasks.create", { title: "Direct Tool", body: regular }, randomUUID())).toMatchObject({
      ok: true,
      data: { body: regular },
    });
  });

  test("system refusal is non-destructive until a current explicit confirmation", { timeout: 45_000 }, async () => {
    const f = await fixture(entry, true);
    const rel = "拒收原件.md";
    f.put(rel, "# 初始原件");
    await f.choose("notes.delete", true);
    const first = await f.invoke("notes.delete", { path: rel, expectedVersion: f.version(rel) }, randomUUID());
    expect(first).toMatchObject({ ok: true });
    const refusal = SystemDeletionResult.parse(first?.ok ? first.data : undefined);
    if (refusal.status !== "confirm-permanent") throw new Error("fixture refused the system move");
    const confirmation = { token: refusal.token, revision: refusal.revision };
    expect(f.get(rel)).toBe("# 初始原件");

    await f.choose("notes.delete", false);
    expect(
      await f.invoke("notes.delete", { path: rel, expectedVersion: f.version(rel), confirmation }, randomUUID()),
    ).toMatchObject({ ok: false });
    expect(f.get(rel)).toBe("# 初始原件");
    await f.choose("notes.delete", true);

    f.put(rel, "# 外部修改");
    expect(
      await f.invoke("notes.delete", { path: rel, expectedVersion: f.version(rel), confirmation }, randomUUID()),
    ).toMatchObject({ ok: false, error: { code: "VERSION_CONFLICT" } });
    const next = await f.invoke("notes.delete", { path: rel, expectedVersion: f.version(rel) }, randomUUID());
    const current = SystemDeletionResult.parse(next?.ok ? next.data : undefined);
    if (current.status !== "confirm-permanent") throw new Error("fixture refused the system move");
    expect(
      await f.invoke(
        "notes.delete",
        {
          path: rel,
          expectedVersion: f.version(rel),
          confirmation: { token: current.token, revision: current.revision },
        },
        randomUUID(),
      ),
    ).toMatchObject({
      ok: true,
      data: { path: rel, status: "removed", disposition: "deleted" },
    });
    expect(f.exists(rel)).toBe(false);
  });

  test(
    "B07 外部仅能增删授权字面项，伪造整份规则、越界与混合未授权路径均不改原文和版本",
    { timeout: 45_000 },
    async () => {
      const f = await fixture(entry);
      const allowed = { path: "public.md", kind: "file" };
      f.put(allowed.path, "# Public");
      const events: unknown[] = [];
      const updated = { kind: "notes-display-rules", id: "", op: "updated" };
      f.engine().events.subscribe((event) => {
        if (
          event.type === "entity.changed" &&
          "kind" in event.payload &&
          (event.payload.kind === "note" || event.payload.kind === updated.kind)
        )
          events.push(event.payload);
      });
      const { expectedVersion, displayIgnore, assertUnchanged } = await seedDisplayRules(f);
      expect(events).toEqual([updated]);
      await f.choose("notes.hidden.get", true);
      await f.choose("notes.hidden.set", true);
      const read = async () => {
        const reply = await f.invoke("notes.hidden.get", {});
        if (!reply?.ok) throw new Error(JSON.stringify(reply));
        return reply.data;
      };
      expect(await read()).toEqual({ kind: "literalPaths", version: expectedVersion, paths: [] });
      const change = { kind: "literalPaths", expectedVersion, add: [allowed], remove: [] };
      for (const { input, code } of [
        {
          input: { kind: "displayRules", expectedVersion, displayIgnore: "**/*.md" },
          code: "PERMISSION_DENIED",
        },
        {
          input: { ...change, add: [allowed, { path: "../outside.md", kind: "file" }] },
          code: "PATH_OUTSIDE_VAULT",
        },
        {
          input: { ...change, remove: [{ path: NOTES_DISPLAY_PREFERENCES_PATH, kind: "file" }] },
          code: "PERMISSION_DENIED",
        },
      ]) {
        expect(await f.invoke("notes.hidden.set", input, randomUUID()), JSON.stringify(input)).toMatchObject({
          ok: false,
          error: { code },
        });
        await assertUnchanged();
      }

      expect(events).toEqual([updated]);
      const key = randomUUID();
      const accepted = await f.invoke("notes.hidden.set", change, key);
      expect(await f.invoke("notes.hidden.set", change, key)).toEqual(accepted);
      expect(events).toEqual([updated, updated]);
      const current = DisplayRulePreferences.parse(await f.callDesktop("notes.hidden.get"));
      expect(current.version).not.toBe(expectedVersion);
      expect(current.displayIgnore).toBe(`${displayIgnore}/public.md\n`);
      expect(accepted).toMatchObject({ ok: true, data: { kind: "literalPaths", version: current.version } });
      expect(await read()).toEqual({ kind: "literalPaths", version: current.version, paths: [allowed] });
      // A new intent may repeat an existing literal. It must still pass the current
      // authority and version checks, without retiring another window's directory reads.
      expect(
        await f.invoke("notes.hidden.set", { ...change, expectedVersion: current.version }, randomUUID()),
      ).toMatchObject({
        ok: true,
        data: { kind: "literalPaths", version: current.version },
      });
      expect(events).toEqual([updated, updated]);
      expect(await f.callDesktop("notes.hidden.get")).toEqual(current);
      expect(f.get(allowed.path)).toBe("# Public");
    },
  );

  test("guarded object paths and stale external versions remain untouched", { timeout: 45_000 }, async () => {
    const f = await fixture(entry);
    f.put("Automations/Original.txt", Buffer.from([0x63, 0x61, 0x66, 0xe9]));
    f.put("Copy.txt", "---\nhuhu:\n  kind: memory\n  id: mem-shadow1\n---\nrestricted");
    f.put("public.md", "# Fixture");
    f.put("Archive guess.md", "# Fixture");
    symlinkSync(
      path.join(f.root, "Automations"),
      path.join(f.root, "alias"),
      process.platform === "win32" ? "junction" : "dir",
    );
    symlinkSync(
      path.join(f.root, "Automations"),
      path.join(f.root, "模板"),
      process.platform === "win32" ? "junction" : "dir",
    );
    f.put("Normal Folder/Allowed.md", "# Ordinary note");
    symlinkSync(
      path.join(f.root, "Automations"),
      path.join(f.root, "Normal Folder", "managed"),
      process.platform === "win32" ? "junction" : "dir",
    );
    const cases = [
      // The knowledge gate hides both the unverified link and the unregistered copy before the notes handler runs.
      {
        id: "notes.convertEncoding",
        input: {
          path: "alias/Original.txt",
          encoding: "windows-1252",
          expectedVersion: f.version("Automations/Original.txt"),
        },
        code: "NOT_FOUND",
      },
      {
        id: "notes.convertEncoding",
        input: { path: "Copy.txt", encoding: "windows-1252", expectedVersion: f.version("Copy.txt") },
        code: "NOT_FOUND",
      },
      {
        id: "notes.templates.import",
        input: { path: "public.md", expectedVersion: f.version("public.md") },
        code: "PERMISSION_DENIED",
      },
      {
        id: "notes.attach",
        input: {
          notePath: "public.md",
          dir: "alias",
          name: "x.png",
          dataBase64: "YQ==",
          expectedVersion: f.version("public.md"),
        },
        code: "INVALID_INPUT",
      },
      { id: "folders.create", input: { path: "alias/New Folder" }, code: "PERMISSION_DENIED" },
      { id: "notes.delete", input: { path: "public.md", expectedVersion: "stale" }, code: "VERSION_CONFLICT" },
      {
        id: "notes.hidden.set",
        input: {
          kind: "literalPaths",
          add: [{ path: ".huhu/vault.json", kind: "file" }],
          remove: [],
          expectedVersion: "stale",
        },
        code: "PERMISSION_DENIED",
      },
      {
        id: "notes.draft.save",
        input: { path: "public.md", baseVersion: "stale", expectedDraftVersion: null, text: BODY },
        code: "VERSION_CONFLICT",
      },
      {
        id: "archives.types.delete",
        input: { path: ".huhu/notes/archives/unknown/", expectedVersion: "anything" },
        code: "INVALID_INPUT",
      },
      {
        id: "archives.addFile",
        input: {
          path: "Archive guess.md",
          expectedVersion: f.version("Archive guess.md"),
          name: "x.txt",
          dataBase64: "YQ==",
        },
        code: "NOT_FOUND",
      },
    ];
    for (const row of cases) {
      await f.choose(row.id, true);
      const before = businessState(f.root);
      const reply = await f.invoke(row.id, row.input, randomUUID());
      expect(reply, row.id).toMatchObject({ ok: false, error: { code: row.code } });
      if (row.id === "notes.convertEncoding") expect(JSON.stringify(reply)).not.toContain("Automations");
      expect(businessState(f.root), row.id).toEqual(before);
      await f.choose(row.id, false);
    }
    await f.choose("notes.duplicate", true);
    const beforeCopy = businessState(f.root);
    expect(await f.invoke("notes.duplicate", { path: "Normal Folder" })).toMatchObject({
      ok: false,
      error: { code: "PERMISSION_DENIED" },
    });
    expect(businessState(f.root)).toEqual(beforeCopy);
  });
});

test("B07 只读重开后可读显示规则，拒绝当前版本写入且原文和版本不变", { timeout: 45_000 }, async () => {
  const f = await fixture("cli");
  const { expectedVersion, assertUnchanged } = await seedDisplayRules(f);
  await f.restart({ readOnly: true });
  expect(f.engine().vault.readOnly).toBe(true);
  await assertUnchanged();
  await expect(
    f.callDesktop("notes.hidden.set", { kind: "displayRules", expectedVersion, displayIgnore: "" }),
  ).rejects.toThrow(/READ_ONLY_VAULT/);
  await assertUnchanged();
});

// Each scenario boots a fresh vault and installs bundled skills before the first call.
test("disabled domain plugins retain static declarations and existing choices", bootFixture, async () => {
  const f = await fixture("cli");
  for (const [plugin, capability, input] of [["notes", "notes.templates.list", {}]] as const) {
    await f.choose(capability, true);
    const declared = f.engine().registry.getDescriptor(capability);
    expect(declared).toBeDefined();
    expect(await f.callDesktop("plugins.setEnabled", { id: plugin, enabled: false })).toMatchObject({
      runtimeState: "inactive",
    });
    expect(f.engine().registry.get(capability)).toBeUndefined();
    expect(await f.callDesktop("capabilities.list", { includeInactive: true })).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: capability, availability: "plugin-disabled", selected: true, exposable: true }),
      ]),
    );
    expect(await f.invoke(capability, input)).toMatchObject({ error: { code: "PLUGIN_DISABLED" } });
    expect(await f.callDesktop("plugins.setEnabled", { id: plugin, enabled: true })).toMatchObject({
      runtimeState: "active",
    });
    expect(f.engine().registry.getDescriptor(capability)).toBe(declared);
    expect(await f.invoke(capability, input)).toMatchObject({ ok: true });
  }
});

test("工作台按档案路径读写，改名后批注和草稿跟随记录，其他内部文件仍不可读", bootFixture, async () => {
  const f = await fixture("cli");
  await f.callDesktop("archives.types.save", { name: "通讯录", fields: [] });
  await f.callDesktop("archives.create", { type: "通讯录", name: "张三", body: "简介" });
  const record = ".huhu/notes/archives/通讯录/张三/";
  const before = record + "index.md";
  const after = ".huhu/notes/archives/通讯录/张三丰/index.md";
  const note = z
    .object({ text: z.string(), version: z.string() })
    .parse(await f.callDesktop("notes.read", { path: before }));
  expect(note.text).toContain("简介");
  await f.callDesktop("comments.create", { path: before, target: "property", property: "电话", text: "补充电话" });
  await f.callDesktop("notes.draft.save", { path: before, text: "新草稿", baseVersion: note.version });
  await f.callDesktop("archives.update", { path: record, name: "张三丰", expectedVersion: note.version });
  expect(await f.callDesktop("comments.list", { path: after })).toMatchObject([{ documentPath: after }]);
  expect(await f.callDesktop("notes.draft.get", { path: after })).toMatchObject({ path: after, text: "新草稿" });
  expect(f.exists(before)).toBe(false);
  f.put(".huhu/local/内部.md", "不可读");
  await expect(f.callDesktop("notes.read", { path: ".huhu/local/内部.md" })).rejects.toThrow(/PERMISSION_DENIED/);
});

test("external drafts track the original stable note identity through rename and path reuse", bootFixture, async () => {
  const f = await fixture("mcp");
  await f.callDesktop("notes.create", { name: "Facade source" });
  await f.choose("notes.draft.save", true);
  await f.choose("notes.draft.get", true);
  expect(
    await f.invoke(
      "notes.draft.save",
      { path: "Facade source.md", text: BODY, baseVersion: f.version("Facade source.md"), expectedDraftVersion: null },
      randomUUID(),
    ),
  ).toMatchObject({ ok: true });
  await f.callDesktop("notes.rename", { path: "Facade source.md", newName: "Moved source" });
  await f.callDesktop("notes.create", { name: "Facade source" });
  expect(await f.invoke("notes.draft.get", { path: "Facade source.md" })).toMatchObject({ ok: true, data: null });
  expect(await f.invoke("notes.draft.get", { path: "Moved source.md" })).toMatchObject({
    ok: true,
    data: { path: "Moved source.md", text: BODY },
  });
});

test("desktop draft capabilities preserve an unknown outcome across Engine restart", bootFixture, async () => {
  const f = await fixture("cli");
  const unknownPath = "未知写入.txt";
  const ordinaryPath = "普通草稿.txt";
  f.put(unknownPath, "X");
  f.put(ordinaryPath, "普通正文");
  const marked = { path: unknownPath, text: "X", baseVersion: f.version(unknownPath), outcome: "unknown" };
  const ordinary = { path: ordinaryPath, text: "普通正文", baseVersion: f.version(ordinaryPath) };
  expect(await f.callDesktop("notes.draft.save", marked)).toEqual({ ok: true });
  expect(await f.callDesktop("notes.draft.save", ordinary)).toEqual({ ok: true });

  await f.restart();

  expect(await f.callDesktop("notes.draft.get", { path: unknownPath })).toEqual({
    ...marked,
    savedAt: expect.any(String),
  });
  const readOrdinary = await f.callDesktop("notes.draft.get", { path: ordinaryPath });
  expect(readOrdinary).toEqual({ ...ordinary, savedAt: expect.any(String) });
  expect(readOrdinary).not.toHaveProperty("outcome");
  expect(f.get(unknownPath)).toBe("X");
  expect(f.get(ordinaryPath)).toBe("普通正文");
});

test("Wiki 集合中单独的记忆文件可以按普通笔记连续保留草稿", bootFixture, async () => {
  const f = await fixture("cli");
  const input = { path: ".huhu/knowledge/wiki/wiki-1234567890abcdef12345678/memories/mem-12345.md", baseVersion: "v1" };
  await f.callDesktop("notes.draft.save", { ...input, text: "初稿" });
  await f.callDesktop("notes.draft.save", { ...input, text: "续写" });
  expect(await f.callDesktop("notes.draft.get", { path: input.path })).toMatchObject({ text: "续写" });
});

test("Wiki 同路径另有草稿时，未采纳该稿的会话不能覆盖它", bootFixture, async () => {
  const f = await fixture("cli");
  const rel = ".huhu/knowledge/wiki/wiki-1234567890abcdef12345678/_index.md";
  const first = { path: rel, text: "A 的草稿", baseVersion: "v1", wikiBaseText: "A 的原文", withVersion: true };
  const created = await f.callDesktop("notes.draft.save", { ...first, expectedDraftVersion: null });
  const { version } = z.object({ version: z.string() }).parse(created);
  const other = { path: rel, text: "B 的草稿", baseVersion: "v2", wikiBaseText: "B 的原文" };
  await expect(f.callDesktop("notes.draft.save", { ...other, expectedDraftVersion: null })).rejects.toThrow(
    /VERSION_CONFLICT/,
  );
  expect(await f.callDesktop("notes.draft.get", { path: rel, withVersion: true })).toMatchObject({
    text: first.text,
    wikiBaseText: first.wikiBaseText,
    version,
  });
  await f.callDesktop("notes.draft.save", { ...first, text: "A 的第二稿", expectedDraftVersion: version });
  await expect(f.callDesktop("notes.draft.save", { ...first, expectedDraftVersion: version })).rejects.toThrow(
    /VERSION_CONFLICT/,
  );
  expect(await f.callDesktop("notes.draft.get", { path: rel })).toMatchObject({ text: "A 的第二稿" });
});

test("Workbench conditional draft discard preserves a replacement written after sampling", bootFixture, async () => {
  const f = await fixture("cli");
  const rel = "记录身份.txt";
  f.put(rel, "A");
  const input = { path: rel, baseVersion: f.version(rel), outcome: "unknown" };
  const original = await f.callDesktop("notes.draft.save", { ...input, text: "X", withVersion: true });
  const [filename] = readdirSync(path.join(f.root, ".huhu/drafts"));
  const expectedVersion = f.version(`.huhu/drafts/${filename}`);
  expect(expectedVersion).toEqual(expect.any(String));
  expect(original).toEqual({ ok: true, version: expectedVersion });
  expect(await f.callDesktop("notes.draft.get", { path: rel, withVersion: true })).toMatchObject({
    text: "X",
    version: expectedVersion,
  });
  const replacement = await f.callDesktop("notes.draft.save", { ...input, text: "Y", withVersion: true });

  await expect(f.callDesktop("notes.draft.discard", { path: rel, expectedVersion })).rejects.toThrow(
    /VERSION_CONFLICT/,
  );
  const { version } = z.object({ version: z.string() }).parse(replacement);
  expect(await f.callDesktop("notes.draft.get", { path: rel, withVersion: true })).toMatchObject({
    text: "Y",
    outcome: "unknown",
    version,
  });
  expect(await f.callDesktop("notes.draft.discard", { path: rel, expectedVersion: version })).toEqual({ ok: true });
  expect(await f.callDesktop("notes.draft.get", { path: rel })).toBeNull();
  expect(f.get(rel)).toBe("A");
});

test("Workbench reports real draft read errors during confirmed reload", bootFixture, async () => {
  const f = await fixture("cli");
  const rel = "草稿读取失败.txt";
  f.put(rel, "A");
  await f.callDesktop("notes.draft.save", { path: rel, text: "X", baseVersion: f.version(rel), outcome: "unknown" });
  const session = new DocumentSession({
    id: { vaultId: "v", path: rel, epoch: 1 },
    engine: { call: async <T>(capability: string, input: unknown) => (await f.callDesktop(capability, input)) as T },
    autosave: () => false,
    pollMs: 0,
  });
  expect(await session.load()).toBe(true);
  session.restoreDraft();
  const dir = path.join(f.root, ".huhu/drafts");
  const [filename] = readdirSync(dir);
  const entry = path.join(dir, filename!);
  const backup = `${entry}.held`;
  renameSync(entry, backup);
  mkdirSync(entry);
  try {
    expect(await session.discardEditsAndReload()).toBe(false);
    expect(session.getSnapshot()).toMatchObject({
      text: "X",
      state: "conflict",
      hasUnsaved: true,
      flushError: expect.stringContaining("notes.draft.get: INTERNAL"),
    });
    expect(f.get(rel)).toBe("A");
  } finally {
    rmSync(entry, { recursive: true });
    renameSync(backup, entry);
  }
  expect(await session.discardEditsAndReload()).toBe(true);
  expect(await f.callDesktop("notes.draft.get", { path: rel })).toBeNull();
  expect(session.getSnapshot()).toMatchObject({ text: "A", state: "saved", hasUnsaved: false });

  session.setText("Z");
  await session.keepDraft();
  expect(await f.callDesktop("notes.draft.get", { path: rel })).toMatchObject({ text: "Z" });
  await f.callDesktop("notes.draft.discard", { path: rel });
  expect(await session.discardEditsAndReload()).toBe(true);
  expect(session.getSnapshot()).toMatchObject({ text: "A", state: "saved", hasUnsaved: false, draft: null });
});

function mismatch(id: string): object {
  switch (id) {
    case "archives.types.save":
      return { name: "Another Type" };
    case "archives.types.delete":
      return { confirmed: false };
    case "archives.addFile":
      return { name: "other.txt" };
    case "notes.templates.import":
      return { path: "Another.md" };
    case "notes.convertEncoding":
      return { encoding: "big5" };
    case "notes.attach":
      return { name: "other.png" };
    case "notes.delete":
      return { expectedVersion: "other" };
    case "notes.hidden.set":
      return { kind: "literalPaths", add: [], remove: [] };
    case "notes.setFavorite":
      return { favorite: false };
    case "notes.openDaily":
      return { date: "2026-11-17" };
    case "folders.create":
      return { path: "Unrelated Folder" };
    case "notes.draft.save":
      return { text: "another draft" };
    case "notes.draft.discard":
      return { expectedVersion: "other" };
    default:
      throw new Error(id);
  }
}
