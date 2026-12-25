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

test("真实调用主体仅从工作台目的列举和读取根技能文本，普通目录与知识索引保持原范围", async () => {
  const root = mkdtempSync(path.join(tmpdir(), "huhu-agents-workbench-"));
  const vault = await Vault.open(root, { create: true });
  const index = new VaultIndex(root);
  try {
    const put = (rel: string, text: string) => {
      mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
      writeFileSync(path.join(root, rel), text);
    };
    put("ordinary.md", "合成普通正文");
    put(".agents/custom/SKILL.md", "first synthetic instruction");
    put(".agents/custom/nontext.bin", "metadata only");
    put(".agents/skills/huhu-guide/SKILL.md", "synthetic bundled-location example");
    await index.build();
    const registry = new CapabilityRegistry();
    registerVaultCapabilities(registry, vault, index);
    const options = {
      registry,
      audit: new GatewayAudit(),
      idempotency: new IdempotencyStore(),
      isPluginEnabled: () => true,
      toolAccess: () => ({ state: "ready" as const, revision: 0, choices: { "vault.list": true } }),
      grantedPermissions: () => [],
      pluginOrigin: () => "builtin" as const,
    };
    const dispatcher = new Dispatcher(options);
    const call = (capability: string, input: unknown, caller: Caller = "desktop", subject = "desktop") =>
      dispatcher.call(caller, { capability, input, requestId: randomUUID() }, undefined, subject);
    const ordinary = await call("vault.list", { dir: "" });
    expect(ordinary.ok).toBe(true);
    if (!ordinary.ok) throw new Error("普通目录读取失败");
    expect(ordinary.data).toMatchObject({
      entries: expect.not.arrayContaining([expect.objectContaining({ path: ".agents" })]),
    });
    const rootPage = await call("vault.list", { dir: "", purpose: "workbench-files", limit: 50 });
    expect(rootPage).toMatchObject({
      ok: true,
      data: {
        entries: expect.arrayContaining([
          expect.objectContaining({ path: ".agents", protected: "agents", agentsAccess: "directory" }),
        ]),
      },
    });
    expect(await call("vault.list", { dir: ".agents/custom", purpose: "workbench-files" })).toMatchObject({
      ok: true,
      data: {
        entries: [
          expect.objectContaining({ path: ".agents/custom/SKILL.md", protected: "agents", agentsAccess: "text" }),
          expect.objectContaining({
            path: ".agents/custom/nontext.bin",
            protected: "agents",
            agentsAccess: "metadata",
          }),
        ],
      },
    });
    const before = await call("vault.agents.readText", { path: ".agents/custom/SKILL.md" });
    expect(before).toMatchObject({
      ok: true,
      data: {
        path: ".agents/custom/SKILL.md",
        text: "first synthetic instruction",
        origin: "unmanaged",
        readOnly: true,
        version: expect.any(String),
      },
    });
    put(".agents/custom/SKILL.md", "updated synthetic instruction");
    const after = await call("vault.agents.readText", { path: ".agents/custom/SKILL.md" });
    expect(after).toMatchObject({ ok: true, data: { text: "updated synthetic instruction", readOnly: true } });
    expect(after).not.toEqual(before);
    expect(
      await call("vault.agents.readText", { path: ".agents/custom/SKILL.md" }, "web:fixture", "fixture-key"),
    ).toMatchObject({
      ok: true,
      data: { text: "updated synthetic instruction", readOnly: true },
    });
    expect(await call("vault.agents.readText", { path: ".agents/skills/huhu-guide/SKILL.md" })).toMatchObject({
      ok: true,
      data: { origin: "bundled", readOnly: true },
    });
    for (const rel of ["ordinary.md", ".agents/custom/nontext.bin"]) {
      expect(await call("vault.agents.readText", { path: rel })).toMatchObject({ ok: false });
    }
    expect(await call("vault.list", { dir: "", purpose: "workbench-files" }, "cli", "cli")).toMatchObject({
      ok: false,
    });
    expect(await call("vault.agents.readText", { path: ".agents/custom/SKILL.md" }, "cli", "cli")).toMatchObject({
      ok: false,
    });
    // A normal Web subject without an admitted knowledge scope cannot use the
    // first-party purpose to broaden the existing knowledge path projection.
    const restricted = new Dispatcher({
      ...options,
      knowledgeAccess: new KnowledgeAccessGate(
        root,
        () => ({
          active: true,
          available: true,
          roots: ["Notes"],
          grants: [],
          paths: [],
        }),
        () => [],
      ),
    });
    const denied = await restricted.call(
      "web:fixture",
      {
        capability: "vault.agents.readText",
        input: { path: ".agents/custom/SKILL.md" },
        requestId: randomUUID(),
      },
      undefined,
      "fixture-key",
    );
    expect(denied).toMatchObject({ ok: false });
    const restrictedRoot = await restricted.call(
      "web:fixture",
      {
        capability: "vault.list",
        input: { dir: "", purpose: "workbench-files" },
        requestId: randomUUID(),
      },
      undefined,
      "fixture-key",
    );
    expect(restrictedRoot).toMatchObject({
      ok: true,
      data: { entries: expect.not.arrayContaining([expect.objectContaining({ path: ".agents" })]) },
    });
    expect(index.entries().some((entry) => entry.path.startsWith(".agents/"))).toBe(false);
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
