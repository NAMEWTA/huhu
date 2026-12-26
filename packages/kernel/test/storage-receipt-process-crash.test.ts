import { forceOwnedCrash } from "../../../tests/fixtures/owned-crash.js";
import { existsSync, mkdtempDisposableSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { Vault } from "@huhu/vault";
import { expect, test, vi } from "vitest";
import { connect, effect, file, key, request } from "./fixtures/receipt-crash-fixture.js";

// tsx is a declared dev dependency of @huhu/vault, not of this package.
const vaultRequire = createRequire(createRequire(import.meta.url).resolve("@huhu/vault"));
const loader = pathToFileURL(vaultRequire.resolve("tsx")).href;
const script = path.resolve(import.meta.dirname, "fixtures/crash-receipt.mjs");

test.each(["accepted", "completed"] as const)(
  "普通意图有实际持久受理/回写 %s 后进程退出，按原键核对而不重复动作",
  async (phase) => {
    using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-actual-receipt-crash-"));
    const root = dir.path;
    const seed = await Vault.open(root, { create: true });
    const receiptPath = file(seed);
    const effectPath = effect(seed);
    const vaultId = seed.id;
    const pid = path.join(root, ".huhu/writer.pid");
    await seed.close();
    expect(existsSync(effectPath)).toBe(false);
    const child = await forceOwnedCrash(loader, script, root, [phase], (line) => {
      const actual = JSON.parse(line) as { state: string; operationId: string };
      expect(actual).toEqual({ state: phase, operationId: expect.stringMatching(/^[0-9a-f-]{36}$/) });
    });
    const marker = JSON.parse(child.stdout) as { state: string; operationId: string };
    expect(marker).toEqual({ state: phase, operationId: expect.stringMatching(/^[0-9a-f-]{36}$/) });
    expect(existsSync(pid)).toBe(true);
    expect(readFileSync(effectPath, "utf8")).toBe("one ordinary effect\n");
    const original = readFileSync(receiptPath);
    const rows = original
      .toString("utf8")
      .split("\n")
      .filter(Boolean)
      .map((line) => JSON.parse(line));
    expect(rows.map((row) => row.phase)).toEqual(phase === "accepted" ? ["accepted"] : ["accepted", "completed"]);
    expect(rows.every((row) => row.operationId === marker.operationId)).toBe(true);
    const replayHandler = vi.fn(() => ({ done: true as const }));
    const viewer = await Vault.open(root, { readOnly: true });
    try {
      const readOnly = connect(viewer, replayHandler);
      expect(await readOnly.call("cli", request)).toMatchObject({ ok: false, error: { code: "READ_ONLY_VAULT" } });
      expect(readFileSync(receiptPath)).toEqual(original);
      expect(replayHandler).not.toHaveBeenCalled();
    } finally {
      await viewer.close();
    }
    const reopened = await Vault.open(root);
    try {
      expect(reopened.id).toBe(vaultId);
      const dispatcher = connect(reopened, replayHandler);
      const current = dispatcher.readOperation("cli", "cli", key);
      expect(current).toMatchObject({
        ok: true,
        opId: marker.operationId,
        data: { state: phase === "accepted" ? "unknown" : "completed" },
      });
      expect(dispatcher.readOperation("cli", "cli", { operationId: marker.operationId })).toEqual(current);
      const replay = await dispatcher.call("cli", { ...request, requestId: "same-intent-new-transport" });
      if (phase === "accepted")
        expect(replay).toMatchObject({
          ok: false,
          error: { details: { operationId: marker.operationId, outcome: "unknown" } },
        });
      else expect(replay).toMatchObject({ ok: true, data: { done: true } });
      expect(replayHandler).not.toHaveBeenCalled();
      expect(readFileSync(effectPath, "utf8")).toBe("one ordinary effect\n");
      expect(readFileSync(receiptPath)).toEqual(original);
    } finally {
      await reopened.close();
    }
    expect(existsSync(pid)).toBe(false);
  },
  30_000,
);
