import { existsSync, mkdirSync, mkdtempDisposableSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { Vault } from "@huhu/vault";
import { afterEach, expect, test, vi } from "vitest";
import { z } from "zod";
import { CapabilityRegistry, Dispatcher, GatewayAudit, IdempotencyStore, OperationReceipts } from "../src/index.js";

const fault = vi.hoisted(() => ({ code: "" }));
vi.mock("node:fs", async (load) => {
  const fs = await load<typeof import("node:fs")>();
  return {
    ...fs,
    appendFileSync(...args: Parameters<typeof fs.appendFileSync>) {
      if (fault.code && typeof args[0] === "number")
        throw Object.assign(new Error("intent append"), { code: fault.code });
      fs.appendFileSync(...args);
    },
  };
});
afterEach(() => {
  fault.code = "";
});

test.each(["writable", "read-only", "plain", "EBUSY", "ENOSPC", "interrupted", "restart"])(
  "回执、幂等与审计 · %s",
  async (mode) => {
    using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-intents-"));
    const root = dir.path;
    if (mode !== "plain") await (await Vault.open(root, { create: true })).close();
    const readOnly = mode === "plain" || mode === "read-only";
    const vault = await Vault.open(root, { readOnly });
    try {
      const file = path.join(vault.runtimeDir, "invocation-intents.ndjson");
      const auditFile = path.join(vault.runtimeDir, "audit.ndjson");
      const idemFile = path.join(vault.runtimeDir, "idempotency.ndjson");
      const owner = "desktop",
        capability = "fixture.write",
        intentKey = "original-id";
      const input = { value: "one" };
      const ledger = new OperationReceipts(file);
      const audit = new GatewayAudit(auditFile);
      const idempotency = new IdempotencyStore(idemFile);
      if (readOnly) {
        const registry = new CapabilityRegistry();
        const handler = vi.fn(() => ({ done: true }));
        registry.register({
          name: capability,
          plugin: "fixture",
          scope: "write",
          input: z.object({ value: z.string() }),
          output: z.object({ done: z.boolean() }),
          idempotency: "durable",
          exposable: false,
          defaultExposed: false,
          handler,
        });
        const dispatcher = new Dispatcher({
          registry,
          operations: { ledger, vaultInstance: vault.id },
          readOnly,
          audit,
          idempotency,
          isPluginEnabled: () => true,
          pluginOrigin: () => "builtin",
          grantedPermissions: () => [],
          toolAccess: () => ({ state: "ready", revision: 1, choices: {} }),
        });
        expect(await dispatcher.call(owner, { capability, input, requestId: "one", intentKey })).toMatchObject({
          ok: false,
          error: { code: "READ_ONLY_VAULT" },
        });
        expect(handler).not.toHaveBeenCalled();
        expect(existsSync(file)).toBe(false);
        expect(existsSync(path.join(root, ".huhu/writer.pid"))).toBe(false);
        return;
      }
      const key = { capability, intentKey };
      const { entry } = ledger.claim(owner, capability, intentKey, input);
      if (entry.phase !== "accepted") throw new Error("expected admission");
      idempotency.accept(owner, capability, intentKey, input);
      const row = { at: new Date().toISOString(), entry: owner, capability, code: "PENDING", ms: 1 };
      audit.add(row);
      const failed = mode === "EBUSY" || mode === "ENOSPC";
      if (failed) {
        fault.code = mode;
        expect(() => ledger.complete(entry, "completed", { ok: true, data: input })).toThrow(
          expect.objectContaining({
            details: { operationId: entry.operationId, outcome: "unknown" },
          }),
        );
        expect(ledger.available).toBe(false);
        fault.code = "";
      } else if (mode === "interrupted") {
        writeFileSync(file, '{"phase":', { flag: "a" });
      } else {
        ledger.complete(entry, "completed", { ok: true, data: input });
      }
      const bytes = readFileSync(file);
      const cache = path.join(root, ".huhu/cache");
      mkdirSync(cache, { recursive: true });
      writeFileSync(path.join(cache, "search.sqlite"), "rebuildable");
      rmSync(cache, { recursive: true });
      expect(readFileSync(file).equals(bytes)).toBe(true);
      const reopened = new OperationReceipts(file);
      const original = reopened.lookup(owner, key);
      expect(original).toMatchObject({
        operationId: entry.operationId,
        phase: failed || mode === "interrupted" ? "accepted" : "completed",
      });
      expect(reopened.lookup(owner, { operationId: entry.operationId })).toEqual(original);
      expect(reopened.lookup("different", key)).toBeUndefined();
      expect(reopened.claim(owner, capability, intentKey, input)).toMatchObject({
        fresh: false,
        mismatch: false,
        entry: original,
      });
      expect(reopened.available).toBe(mode !== "interrupted");
      expect(new GatewayAudit(auditFile).list()).toEqual([row]);
      expect(new IdempotencyStore(idemFile).lookup(owner, capability, intentKey, input)).toMatchObject({
        hit: true,
        result: { ok: false, error: { details: { outcome: "unknown" } } },
      });
      const afterExpiry = new IdempotencyStore(idemFile, () => Date.now() + 25 * 3600000);
      expect(afterExpiry.lookup(owner, capability, intentKey, input)).toEqual({ hit: false });
      expect(reopened.lookup(owner, key)).toEqual(original);
    } finally {
      await vault.close();
    }
  },
);

test("重开遇到不同意图共用同一操作 ID 时保留原回执，双标识一致且拒绝新受理", () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-intent-collision-"));
  const file = path.join(dir.path, "invocation-intents.ndjson");
  const ledger = new OperationReceipts(file);
  const owner = "desktop",
    capability = "fixture.write";
  const { entry } = ledger.claim(owner, capability, "first", {});
  if (entry.phase !== "accepted") throw new Error("expected admission");
  const completed = ledger.complete(entry, "completed", { ok: true, data: { done: true } });
  const other = new OperationReceipts(path.join(dir.path, "other.ndjson")).claim(owner, capability, "second", {});
  writeFileSync(file, JSON.stringify({ ...other.entry, operationId: entry.operationId }) + "\n", { flag: "a" });
  const bytes = readFileSync(file);
  const reopened = new OperationReceipts(file);
  expect(reopened.lookup(owner, { operationId: entry.operationId })).toEqual(completed);
  expect(reopened.lookup(owner, { capability, intentKey: "first" })).toEqual(completed);
  expect(reopened.lookup(owner, { capability, intentKey: "second" })).toBeUndefined();
  expect(reopened.available).toBe(false);
  expect(() => reopened.claim(owner, capability, "second", {})).toThrow(
    expect.objectContaining({ details: { outcome: "not-accepted" } }),
  );
  expect(readFileSync(file)).toEqual(bytes);
});

test("首次持久化失败明确未受理，不能误报执行结果未知", () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-intent-rejected-"));
  const ledger = new OperationReceipts(path.join(dir.path, "invocation-intents.ndjson"));
  fault.code = "ENOSPC";
  expect(() => ledger.claim("desktop", "fixture.write", "intent", {})).toThrow(
    expect.objectContaining({ details: { outcome: "not-accepted" } }),
  );
});

test("真实外部调用受理后掉线，同库重开仅按原键查回，跨实例与只读回退不能触发重发", async () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-intent-reopen-"));
  using plain = mkdtempDisposableSync(path.join(tmpdir(), "huhu-intent-scratch-"));
  const capability = "fixture.write";
  const intentKey = "test-original-operation";
  const request = { capability, intentKey, requestId: "original", input: { value: "one" } };
  const registry = new CapabilityRegistry();
  let entered!: () => void;
  let release!: () => void;
  const accepted = new Promise<void>((resolve) => {
    entered = resolve;
  });
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const execute = vi.fn(async () => {
    entered();
    await gate;
    return { done: true };
  });
  registry.register({
    name: capability,
    plugin: "fixture",
    scope: "write",
    exposable: true,
    defaultExposed: false,
    idempotency: "durable",
    input: z.object({ value: z.string() }),
    output: z.object({ done: z.boolean() }),
    handler: execute,
  });
  const vault = await Vault.open(dir.path, { create: true });
  const file = path.join(vault.runtimeDir, "invocation-intents.ndjson");
  const connect = (vaultInstance: string, readOnly = false) =>
    new Dispatcher({
      registry,
      readOnly,
      operations: { ledger: new OperationReceipts(file), vaultInstance },
      audit: new GatewayAudit(),
      idempotency: new IdempotencyStore(),
      isPluginEnabled: () => true,
      pluginOrigin: () => "builtin",
      grantedPermissions: () => [],
      toolAccess: () => ({ state: "ready", revision: 1, choices: { [capability]: true } }),
    });
  const key = { capability, intentKey };
  let operationId: string;
  try {
    const dispatcher = connect(vault.id);
    const controller = new AbortController();
    const pending = dispatcher.call("cli", request, controller.signal);
    await Promise.race([
      accepted,
      pending.then((result) => {
        throw new Error(JSON.stringify(result));
      }),
    ]);
    const receipt = dispatcher.readOperation("cli", "cli", key);
    if (!receipt.ok || !receipt.opId) throw new Error("缺少已受理回执");
    operationId = receipt.opId;
    expect(receipt.data).toMatchObject({ state: "accepted" });
    controller.abort();
    expect(await pending).toMatchObject({ ok: false, error: { details: { outcome: "unknown", operationId } } });
  } finally {
    release();
    await vault.close();
  }
  const before = readFileSync(file);
  const same = await Vault.open(dir.path);
  try {
    const connected = connect(same.id);
    const original = connected.readOperation("cli", "cli", key);
    expect(original).toMatchObject({ ok: true, data: { operationId, state: "unknown" } });
    expect(connected.readOperation("cli", "cli", { operationId })).toEqual(original);
    expect(await connected.call("cli", { ...request, requestId: "same" })).toMatchObject({
      ok: false,
      error: { details: { operationId, outcome: "unknown" } },
    });
    const other = connect("another-instance");
    for (const lookup of [key, { operationId }])
      expect(other.readOperation("cli", "cli", lookup)).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
  } finally {
    await same.close();
  }
  for (const root of [dir.path, plain.path]) {
    const viewer = await Vault.open(root, { readOnly: true });
    try {
      // 即便在只读 scratch 使用同一原回执与实例标识，写入仍在受理前被拒绝。
      expect(await connect(vault.id, viewer.readOnly).call("cli", request)).toMatchObject({
        ok: false,
        error: { code: "READ_ONLY_VAULT" },
      });
      expect(existsSync(path.join(root, ".huhu/writer.pid"))).toBe(false);
      expect(readFileSync(file)).toEqual(before);
      expect(execute).toHaveBeenCalledTimes(1);
    } finally {
      await viewer.close();
    }
  }
}, 30000);
