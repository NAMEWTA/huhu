import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Caller } from "@huhu/contracts";
import { Vault, VaultIndex } from "@huhu/vault";
import { expect, test } from "vitest";
import {
  CapabilityRegistry,
  Dispatcher,
  GatewayAudit,
  IdempotencyStore,
  KnowledgeAccessGate,
  registerVaultCapabilities,
} from "../src/index.js";

const fixturePNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgaPj/HwAEggJ/59habAAAAABJRU5ErkJggg==";

test("B06 已授权工作台仅专用读取真实有界栅格，未知非文本回元数据而不放开普通附件", async () => {
  const root = mkdtempSync(path.join(tmpdir(), "huhu-agents-preview-"));
  const vault = await Vault.open(root, { create: true });
  const index = new VaultIndex(root);
  try {
    const folder = ".agents/preview-fixture";
    mkdirSync(path.join(root, folder), { recursive: true });
    const file = folder + "/icon.png";
    writeFileSync(path.join(root, file), Buffer.from(fixturePNG, "base64"));
    writeFileSync(path.join(root, folder, "not-an-image.png"), "ordinary mislabeled file");
    writeFileSync(path.join(root, folder, "oversized.png"), Buffer.alloc(4 * 1024 * 1024 + 1));
    writeFileSync(path.join(root, folder, "manual.html"), "<p>synthetic manual</p>");
    writeFileSync(path.join(root, folder, "unknown.bin"), "ordinary unknown format");
    const registry = new CapabilityRegistry();
    registerVaultCapabilities(registry, vault, index);
    const dispatcher = new Dispatcher({
      registry,
      audit: new GatewayAudit(),
      idempotency: new IdempotencyStore(),
      isPluginEnabled: () => true,
      toolAccess: () => ({ state: "ready" as const, revision: 0, choices: { "vault.list": true } }),
      grantedPermissions: () => [],
      pluginOrigin: () => "builtin",
      knowledgeAccess: new KnowledgeAccessGate(
        root,
        () => ({
          active: true,
          available: true,
          roots: [],
          grants: [],
          paths: [],
        }),
        () => [],
      ),
    });
    const call = (capability: string, input: unknown, caller: Caller = "desktop", subject = "desktop") =>
      dispatcher.call(caller, { capability, input, requestId: randomUUID() }, undefined, subject);
    expect(await call("vault.agents.inspectPreview", { path: file })).toMatchObject({
      ok: true,
      data: {
        kind: "image",
        path: file,
        mime: "image/png",
        base64: fixturePNG,
        width: 1,
        height: 1,
        size: Buffer.from(fixturePNG, "base64").length,
      },
    });
    for (const name of ["not-an-image.png", "oversized.png", "manual.html", "unknown.bin"]) {
      const response = await call("vault.agents.inspectPreview", { path: folder + "/" + name });
      expect(response).toMatchObject({ ok: true, data: { kind: "metadata", path: folder + "/" + name } });
      if (!response.ok) throw new Error("protected metadata unavailable");
      expect(response.data).not.toHaveProperty("base64");
      expect(response.data).not.toHaveProperty("text");
    }
    expect(await call("vault.readBinary", { path: file })).toMatchObject({ ok: false });
    expect(await call("vault.agents.inspectPreview", { path: file }, "cli", "cli")).toMatchObject({ ok: false });
    expect(await call("vault.agents.inspectPreview", { path: file }, "web:fixture", "fixture-key")).toMatchObject({
      ok: false,
    });
  } finally {
    try {
      await index.close();
    } finally {
      try {
        await vault.close();
      } finally {
        rmSync(root, { recursive: true, force: true });
      }
    }
  }
});
