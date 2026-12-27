import { randomUUID } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "vitest";
import type { CapabilityContext } from "../src/capabilities/define.js";
import { CapabilityRegistry } from "../src/capabilities/define.js";
import { registerPackageCapabilities } from "../src/capabilities/package.js";
import { publicTransferFixture } from "./fixtures/public-transfer.js";

test("同主体原包操作的真实在途字节可只读核对，不向同Vault另一主体或外部入口披露，结束或取消立即失效", async () => {
  const f = await publicTransferFixture();
  const registry = new CapabilityRegistry();
  const first = await f.login(),
    second = await f.login();
  const sessions = [first.principal, second.principal];
  registerPackageCapabilities(registry, f.vault, {
    browserTransfers: {
      principal: (caller, subject) => sessions.find((p) => p.caller === caller && p.subject === subject) ?? null,
      async dispatch() {
        throw new Error("unexpected upload");
      },
      issue: (transfer) => f.handles.issue(transfer),
    },
  });
  const read = registry.get("vault.packageProgress");
  expect(read).toBeDefined();
  expect(registry.getDescriptor("vault.packageProgress")).toMatchObject({ exposable: false, defaultExposed: false });
  writeFileSync(path.join(f.vault.root, "ordinary-progress-payload.bin"), Buffer.alloc(8 * 1024 * 1024 + 127, 113));
  const controller = new AbortController();
  const original: CapabilityContext = {
    caller: first.principal.caller,
    subject: first.principal.subject,
    signal: controller.signal,
    requestId: randomUUID(),
    idempotencyKey: randomUUID(),
  };
  const current = { ...original, signal: new AbortController().signal, requestId: randomUUID() };
  const other = { ...current, caller: second.principal.caller, subject: second.principal.subject };
  const call = async (name: string, input: unknown, actor: CapabilityContext) => {
    const cap = registry.get(name)!;
    return await cap.handler(actor, cap.input.parse(input));
  };
  const snapshot = (actor = current, operationId = original.idempotencyKey) =>
    call("vault.packageProgress", { operationId }, actor);
  await expect(snapshot()).resolves.toBeNull();
  const running = call("vault.browserPackage.save", { filename: "真实在途.zip", includeAttachments: true }, original);
  const result = running.then(
    (value) => ({ value }),
    (error) => ({ error }),
  );
  let observed = false;
  try {
    // The real package encoder yields between each input chunk. Observe the
    // actual operation without a wall-clock readiness assumption or fake bytes.
    for (let attempt = 0; attempt < 100 && !observed; attempt++) {
      const value = (await snapshot()) as {
        operationId: string;
        progress: { phase: string; processedBytes?: number; totalBytes?: number | null };
      } | null;
      if (value?.progress.phase === "compress" && (value.progress.processedBytes ?? 0) > 0) {
        expect(value.operationId).toBe(original.idempotencyKey);
        expect(value.progress.totalBytes).toBeNull();
        expect(JSON.stringify(value)).not.toContain("ordinary-progress-payload.bin");
        await expect(snapshot(other)).resolves.toBeNull();
        await expect(snapshot(current, randomUUID())).resolves.toBeNull();
        await expect(snapshot({ ...current, caller: "cli", subject: "cli" })).rejects.toMatchObject({
          code: "PERMISSION_DENIED",
        });
        observed = true;
        controller.abort();
        await expect(snapshot()).resolves.toBeNull();
        break;
      }
      await new Promise<void>((resolve) => setImmediate(resolve));
    }
    expect(observed).toBe(true);
    const outcome = await result;
    expect(outcome).toHaveProperty("error");
    await expect(snapshot()).resolves.toBeNull();
  } finally {
    controller.abort();
    await result;
  }

  const freshOperationId = randomUUID();
  const fresh = { ...current, idempotencyKey: freshOperationId, requestId: randomUUID() } satisfies CapabilityContext;
  const saved = (await call("vault.browserPackage.save", { filename: "完成的数据.zip" }, fresh)) as { path: string };
  expect(existsSync(saved.path)).toBe(true);
  await expect(snapshot(fresh, freshOperationId)).resolves.toBeNull();
});
