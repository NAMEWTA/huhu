import { seedPluginPreferences } from "../../../apps/engine/test/fixtures/plugin-preferences.js";
import { randomUUID } from "node:crypto";
import { mkdtempDisposableSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import type { CapabilityResult, KnowledgeCapabilityOutput } from "@huhu/contracts";
import { expect, test } from "vitest";
import { boot } from "../../../apps/engine/src/boot.js";

type Snapshot = KnowledgeCapabilityOutput<"knowledge.context.get">;
type Source = {
  call(name: string, input: object): Promise<unknown>;
  close?(): Promise<void>;
};
type Examples = {
  cliKnowledge(options: { vault: string; executable: string; prefix: string[] }): Source;
  mcpKnowledge(options: { url: string; token: string }): Promise<Source>;
  knowledgeSession(options: {
    clearDerived(): void;
    now(): number;
    context?: { scope: { scopeId: string; projectId: string }; purpose: "model" };
  }): {
    bind(source: Source): void;
    forModel<T>(
      start: (snapshot: Snapshot, supplement: { pages: { ref: string; content: string }[] }) => T,
      options?: { query: string },
    ): Promise<T>;
    disconnect(): void;
  };
};

test("real CLI and MCP SDK clear model state on invalidation, expiry, reconnect, subject change and disconnect", async () => {
  using tmp = mkdtempDisposableSync(path.join(tmpdir(), "huhu-context-client-"));
  seedPluginPreferences(tmp.path, { mcp: true });
  const engine = await boot({ vaultPath: tmp.path, create: true });
  const examplesPath = new URL("../../../apps/cli/examples/knowledge-context.mjs", import.meta.url).href;
  const { cliKnowledge, mcpKnowledge, knowledgeSession } = (await import(/* @vite-ignore */ examplesPath)) as Examples;
  const clients: Source[] = [];
  const desktop = async <T>(capability: string, input: object = {}) => {
    const reply = (await engine.dispatcher.call("desktop", {
      capability,
      input,
      requestId: randomUUID(),
      idempotencyKey: randomUUID(),
    })) as CapabilityResult<T>;
    if (!reply.ok) throw new Error(JSON.stringify(reply.error));
    return reply.data;
  };
  try {
    const scope = { scopeId: "scope-context", projectId: "client test" };
    const other = { scopeId: "scope-other", projectId: "other client" };
    const first = await desktop<{ id: string; token: string }>("access.keys.create", {
      purpose: "tool",
      name: "First context client",
    });
    const second = await desktop<{ id: string; token: string }>("access.keys.create", {
      purpose: "tool",
      name: "Other context client",
    });
    const grants = [
      { subject: "cli", scope, purposes: ["recall"] },
      { subject: "mcp:" + first.id, scope, purposes: ["recall"] },
      { subject: "mcp:" + second.id, scope: other, purposes: ["recall"] },
    ];
    const policy = await desktop<{ revision: string }>("knowledge.policy.read");
    await desktop("knowledge.policy.update", { expectedRevision: policy.revision, grants });
    const resources = { "knowledge.scopes": [scope.scopeId, other.scopeId] };
    const preview = await desktop<{ revision: number; catalogRevision: string }>("gateway.policy.preview", {
      resources,
    });
    await desktop("gateway.policy.update", {
      resources,
      expectedRevision: preview.revision,
      catalogRevision: preview.catalogRevision,
    });
    for (const capability of [
      "knowledge.describe",
      "knowledge.context.get",
      "knowledge.context.check",
      "knowledge.search",
      "knowledge.read",
    ])
      await desktop("gateway.update", { capability, exposed: true });
    await desktop("gateway.mcp.update", { enabled: false });
    const firstMemory = await desktop<KnowledgeCapabilityOutput<"memory.remember">>("memory.remember", {
      statement: "Context owner one",
      type: "decision",
      scope,
      core: true,
    });
    const secondMemory = await desktop<KnowledgeCapabilityOutput<"memory.remember">>("memory.remember", {
      statement: "Context owner two",
      type: "decision",
      scope: other,
      core: true,
    });

    if (!firstMemory.ref || !secondMemory.ref) throw new Error("Missing committed memory reference");
    const cliPath = fileURLToPath(new URL("../../../apps/cli/src/bin.ts", import.meta.url));
    const require = createRequire(import.meta.url);
    const tsxPath = pathToFileURL(require.resolve("tsx")).href;
    const cli = cliKnowledge({ vault: tmp.path, executable: process.execPath, prefix: ["--import", tsxPath, cliPath] });
    const derived = { toolResults: [] as string[], summary: "" };
    let expireOnce: number | undefined;
    const harness = knowledgeSession({
      clearDerived: () => {
        derived.summary = "";
        derived.toolResults.length = 0;
      },
      now: () => {
        const time = expireOnce;
        expireOnce = undefined;
        return time ?? Date.now();
      },
    });
    const next = () => harness.forModel((snapshot) => snapshot);
    const retain = () => {
      derived.toolResults.push("old tool reply");
      derived.summary = "old summary";
    };
    const cleared = () => expect(derived).toEqual({ toolResults: [], summary: "" });

    function expectNavigation(snapshot: Snapshot, ref: string) {
      expect(snapshot.items.map((item) => item.ref)).toEqual([ref]);
      expect(JSON.stringify(snapshot.items)).not.toMatch(/Context owner (one|two)/);
    }
    const select = () => harness.forModel((_, supplement) => supplement.pages, { query: "Context" });
    async function checkSelection(ref: string, statement: string) {
      const pages = await select();
      expect(pages.map((page) => page.ref)).toEqual([ref]);
      expect(pages[0]!.content).toContain(statement);
      expect(await select()).toEqual([]);
    }

    harness.bind(cli);
    const before = await next();
    expectNavigation(before, firstMemory.ref);
    await checkSelection(firstMemory.ref, "Context owner one");
    retain();
    expect((await next()).snapshotId).toBe(before.snapshotId);
    expect(derived.summary).toBe("old summary");
    const oldPolicy = await desktop<{ revision: string }>("knowledge.policy.read");
    await desktop("knowledge.policy.update", { expectedRevision: oldPolicy.revision, grants });
    expect((await next()).snapshotId).not.toBe(before.snapshotId);
    cleared();

    await desktop("gateway.mcp.update", { enabled: true });
    const url = "http://127.0.0.1:" + engine.port + "/mcp";
    async function connect(token: string) {
      const source = await mcpKnowledge({ url, token });
      clients.push(source);
      return source;
    }
    const sdk = await connect(first.token);
    const restricted = knowledgeSession({
      clearDerived: () => {},
      now: Date.now,
      context: { scope, purpose: "model" },
    });
    restricted.bind(sdk);
    let started = false;
    await expect(
      restricted.forModel(
        () => {
          started = true;
        },
        { query: "Context" },
      ),
    ).rejects.toThrow("NOT_FOUND");
    expect(started).toBe(false);
    restricted.disconnect();
    harness.bind(sdk);
    const one = await next();
    expectNavigation(one, firstMemory.ref);
    await checkSelection(firstMemory.ref, "Context owner one");

    retain();
    expireOnce = Date.parse(one.expiresAt) + 1;
    const afterExpiry = await next();
    expect(afterExpiry.snapshotId).not.toBe(one.snapshotId);
    cleared();

    retain();
    await sdk.close?.();
    cleared();
    await expect(next()).rejects.toThrow("HUHU_DISCONNECTED");
    harness.bind(await connect(first.token));
    const reconnected = await next();
    expect(reconnected.snapshotId).not.toBe(afterExpiry.snapshotId);

    retain();
    const otherClient = await connect(second.token);
    expect(
      await otherClient.call("knowledge.context.check", {
        snapshotId: reconnected.snapshotId,
        policyEpoch: reconnected.policyEpoch,
        deletionEpoch: reconnected.deletionEpoch,
      }),
    ).toMatchObject({ valid: false, reason: "SNAPSHOT_INVALIDATED" });
    let finishOld!: (reply: string) => void;
    let startOld!: () => void;
    const running = new Promise<string>((resolve) => {
      finishOld = resolve;
    });
    const dispatched = new Promise<void>((resolve) => {
      startOld = resolve;
    });
    const completion = harness.forModel(() => {
      startOld();
      return running;
    });
    const discard = expect(completion).rejects.toThrow("HUHU_SESSION_CHANGED");
    await Promise.race([dispatched, completion]);
    harness.bind(otherClient);
    finishOld("stale reply");
    await discard;
    cleared();
    expectNavigation(await next(), secondMemory.ref);
    await checkSelection(secondMemory.ref, "Context owner two");

    retain();
    await desktop("gateway.mcp.update", { enabled: false });
    const unexpectedModel = () => {
      throw new Error("MODEL_STARTED_WITHOUT_AUTHORIZATION");
    };
    await expect(harness.forModel(unexpectedModel)).rejects.not.toThrow("MODEL_STARTED_WITHOUT_AUTHORIZATION");
    cleared();
    harness.disconnect();
  } finally {
    for (const client of clients) await client.close?.();
    await engine.shutdown();
  }
}, 90_000);
