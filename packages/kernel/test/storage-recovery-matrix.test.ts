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

test("首次持久化失败明确未受理，不能误报执行结果未知", () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-intent-rejected-"));
  const ledger = new OperationReceipts(path.join(dir.path, "invocation-intents.ndjson"));
  fault.code = "ENOSPC";
  expect(() => ledger.claim("desktop", "fixture.write", "intent", {})).toThrow(
    expect.objectContaining({ details: { outcome: "not-accepted" } }),
  );
});
