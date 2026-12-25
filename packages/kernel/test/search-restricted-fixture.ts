import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { lstatSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  mcpSessionSubject,
  type CapabilityResult,
  type KnowledgeScope,
  type McpSessionPrincipal,
} from "@huhu/contracts";
import { Vault, VaultIndex } from "@huhu/vault";
import {
  CapabilityRegistry,
  Dispatcher,
  GatewayAudit,
  IdempotencyStore,
  KnowledgeAccessGate,
  registerVaultCapabilities,
  type KnowledgeAccessState,
  type KnowledgePathRule,
} from "../src/index.js";

export const rates = [0, 1, 10, 50, 100] as const;
const buckets = [1, 10, 50, 100];
const folder = (end: number) => `Scoped/g${end}`;
const scopeA: KnowledgeScope = { scopeId: "scope-examplea", projectId: "a" };
const scopeB: KnowledgeScope = { scopeId: "scope-exampleb", projectId: "b" };
export const cli = { caller: "cli", subject: "cli-subject" } as const;
export const wide = "common";
export const rare = "benchfixture00000000";
export type Entry = "cli" | "http" | "desktop";

export function corpus(size: number) {
  assert(size > 0 && size % 100 === 0);
  return Array.from({ length: size }, (_, i) => {
    const end = buckets.find((rate) => i < (size * rate) / 100)!;
    const title = `doc${String(i).padStart(5, "0")}`;
    const marker = `benchfixture${String(i).padStart(8, "0")}`;
    return { path: `${folder(end)}/${title}.md`, title, marker, body: `${wide} project 知识库 ${marker}\n` };
  });
}
type Doc = ReturnType<typeof corpus>[number];

// Every document has identical indexed length. A single body match contributes
// exactly one IDF. Scope membership comes from the fixture, never the live gate.
export function expected(visible: Doc[], query: string) {
  const matches = visible.filter((doc) => query === wide || query === doc.marker);
  const score = Math.max(1e-6, Math.log((visible.length - matches.length + 0.5) / (matches.length + 0.5)));
  const hits = matches.slice(0, 5).map(({ path, title }) => ({ path, title, kind: "note", score, archive: false }));
  return { indexing: false, hits };
}

export function verify(result: CapabilityResult<unknown>, reference: ReturnType<typeof expected>) {
  assert(result.ok, JSON.stringify(result));
  const actual = result.data as typeof reference;
  assert.equal(actual.hits.length, reference.hits.length);
  const hits = actual.hits.map((hit, i) => {
    const score = reference.hits[i]!.score;
    assert(Number.isFinite(hit.score) && Math.abs(hit.score - score) <= 1e-12, "BM25");
    return { ...hit, score };
  });
  assert.deepEqual({ ...actual, hits }, reference);
}

export function policy(percent: number, extra = 0): KnowledgeAccessState {
  const paths: KnowledgePathRule[] = buckets.map((end) => ({
    path: folder(end),
    scope: end <= percent ? scopeA : scopeB,
    state: "admitted",
    purposes: ["recall"],
  }));
  for (let i = 0; i < extra; i++) paths.push({ ...paths[0]!, path: `Scoped/padding${i}` });
  return {
    active: true,
    available: true,
    revision: 1,
    roots: ["Scoped"],
    grants: [
      { subject: cli.subject, scope: scopeA, purposes: ["recall"] },
      { subject: "mcp:fixture-credential", scope: scopeB, purposes: ["recall"] },
    ],
    paths,
  };
}

// Same current-bytes boundary as Notes access.ts, without publication setup.
export function verifiedRule(vault: Vault, relative: string): KnowledgePathRule {
  const digest = vault.files.read(relative, "sha256")!.sha256;
  return {
    path: relative,
    scope: scopeA,
    state: "admitted",
    purposes: ["recall"],
    current: () => {
      const stat = lstatSync(vault.files.abs(relative), { throwIfNoEntry: false });
      return (
        !!stat?.isFile() && stat.size <= 10 * 1024 * 1024 && vault.files.read(relative, "sha256")?.sha256 === digest
      );
    },
  };
}

// Adapt the authority, principal and dispatch wiring from knowledge-access.test.ts.
// The real index ingests only this workload in explicit order, independent of readdir.
export async function fixture(root: string, size = 100, seedRecords = 0) {
  const vault = await Vault.open(root, { create: true });
  try {
    const docs = corpus(size);
    const index = new VaultIndex(root);
    for (const end of buckets) mkdirSync(path.join(root, folder(end)), { recursive: true });
    for (const doc of docs) writeFileSync(path.join(root, doc.path), doc.body);
    const started = performance.now();
    index.refreshPaths(docs.map((doc) => doc.path));
    const ingestMs = performance.now() - started;
    const config = {
      state: policy(50),
      exposed: true,
      selected: Object.freeze(["scope-examplea", "scope-exampleb"]) as readonly string[],
    };
    const gate = new KnowledgeAccessGate(
      root,
      () => config.state,
      () => config.selected,
    );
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
    const registry = new CapabilityRegistry();
    registerVaultCapabilities(registry, vault, index);
    const file = path.join(vault.runtimeDir, "search-audit.ndjson");
    mkdirSync(path.dirname(file), { recursive: true });
    const seeds = Array.from({ length: seedRecords }, (_, i) => ({
      at: new Date(i).toISOString(),
      entry: "cli",
      capability: `seed.${i}`,
      code: "OK",
      ms: i,
    }));
    writeFileSync(file, seeds.map((row) => JSON.stringify(row) + "\n").join(""));
    const audit = new GatewayAudit(file);
    const makeDispatcher = (guarded: boolean) =>
      new Dispatcher({
        registry,
        ...(guarded && { knowledgeAccess: gate }),
        audit,
        idempotency: new IdempotencyStore(),
        isPluginEnabled: () => true,
        grantedPermissions: () => [],
        pluginOrigin: () => "builtin",
        toolAccess: () => ({ state: "ready", revision: 1, choices: { "vault.search": config.exposed } }),
      });
    const guarded = makeDispatcher(true);
    const plain = makeDispatcher(false);
    const actor = (entry: Entry) =>
      entry === "http"
        ? { caller: entry, subject: mcpSessionSubject(session.identity), session: session.identity }
        : entry === "cli"
          ? cli
          : { caller: entry, subject: entry };
    const call = (entry: Entry, query = wide, withGate = true, requestId: string = randomUUID()) =>
      (withGate ? guarded : plain).call(
        entry,
        { capability: "vault.search", input: { query, limit: 5 }, requestId },
        undefined,
        entry === "http" ? session : actor(entry).subject,
      );
    return {
      docs,
      vault,
      index,
      ingestMs,
      config,
      gate,
      guarded,
      plain,
      actor,
      call,
      audit,
      file,
      seeds,
      [Symbol.asyncDispose]: () => vault.close(),
    };
  } catch (error) {
    await vault.close();
    throw error;
  }
}
