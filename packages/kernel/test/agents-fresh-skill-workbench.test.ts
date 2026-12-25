import { mkdirSync, mkdtempSync, rmSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Caller } from "@huhu/contracts";
import { Vault, VaultIndex, OperationLog } from "@huhu/vault";
import { expect, test } from "vitest";
import {
  CapabilityRegistry,
  Dispatcher,
  GatewayAudit,
  IdempotencyStore,
  KnowledgeAccessGate,
  registerVaultCapabilities,
} from "../src/index.js";

test("B2 明确新建自建技能目录、保存重开，仅新建正文具有来源，已有目录及普通新增文件永不自动认领", async () => {
  const root = mkdtempSync(path.join(tmpdir(), "huhu-fresh-skill-"));
  let vault = await Vault.open(root, { create: true });
  let index: VaultIndex | undefined;
  const closeBinding = async () => {
    const current = index;
    index = undefined;
    try {
      await current?.close();
    } finally {
      await vault.close();
    }
  };
  function bind() {
    const registry = new CapabilityRegistry();
    index = new VaultIndex(root);
    registerVaultCapabilities(registry, vault, index);
    const dispatcher = new Dispatcher({
      registry,
      audit: new GatewayAudit(),
      idempotency: new IdempotencyStore(),
      isPluginEnabled: () => true,
      toolAccess: () => ({ state: "ready" as const, revision: 0, choices: {} }),
      grantedPermissions: () => [],
      pluginOrigin: () => "builtin",
      knowledgeAccess: new KnowledgeAccessGate(
        root,
        () => ({ active: true, available: true, roots: [], grants: [], paths: [] }),
        () => [],
      ),
    });
    return (capability: string, input: unknown, caller: Caller = "desktop", subject = "desktop") =>
      dispatcher.call(
        caller,
        { capability, input, requestId: randomUUID(), idempotencyKey: randomUUID() },
        undefined,
        subject,
      );
  }
  let call = bind();
  const target = ".agents/skills/自建/SKILL.md";
  const other = ".agents/skills/已有/SKILL.md";
  try {
    mkdirSync(path.join(root, ".agents/skills/已有"), { recursive: true });
    writeFileSync(path.join(root, other), "existing ordinary text");
    expect(await call("vault.agents.createSkill", { path: other })).toMatchObject({ ok: false });
    expect(readFileSync(path.join(root, other), "utf8")).toBe("existing ordinary text");
    expect(await call("vault.agents.createSkill", { path: ".agents/skills/huhu-guide/SKILL.md" })).toMatchObject({
      ok: false,
    });
    const webTarget = ".agents/skills/网页登录/SKILL.md";
    expect(await call("vault.agents.createSkill", { path: webTarget }, "web:fixture", "fixture-key")).toMatchObject({
      ok: false,
    });
    expect(existsSync(path.join(root, webTarget))).toBe(false);
    const created = await call("vault.agents.createSkill", { path: target });
    expect(created).toMatchObject({ ok: true, data: { path: target, version: expect.any(String) } });
    if (!created.ok) throw new Error("create failed");
    const version = (created.data as { version: string }).version;
    expect(await call("vault.agents.readText", { path: target })).toMatchObject({
      ok: true,
      data: { origin: "created-local", readOnly: false, text: "" },
    });
    const saved = await call("vault.agents.saveText", { path: target, text: "# 自建技能\n", expectedVersion: version });
    expect(saved).toMatchObject({ ok: true, data: { version: expect.any(String) } });
    if (!saved.ok) throw new Error("first save failed");
    const latest = await call("vault.agents.saveText", {
      path: target,
      text: "# 二次自建技能\n",
      expectedVersion: (saved.data as { version: string }).version,
    });
    expect(latest).toMatchObject({ ok: true, data: { version: expect.any(String) } });
    const newFile = ".agents/skills/自建/user-added.md";
    writeFileSync(path.join(root, newFile), "ordinary addition");
    expect(await call("vault.agents.readText", { path: newFile })).toMatchObject({
      ok: true,
      data: { readOnly: true, text: "ordinary addition" },
    });
    await closeBinding();
    vault = await Vault.open(root);
    call = bind();
    expect(await call("vault.agents.readText", { path: target })).toMatchObject({
      ok: true,
      data: { origin: "created-local", readOnly: false, text: "# 二次自建技能\n" },
    });
    const proofs = new OperationLog(vault.files, path.join(vault.stateDir, "operations"))
      .list()
      .filter((op) => op.kind.startsWith("workbench-agents-") && op.retainCommitProof);
    expect(proofs.map((p) => p.kind).sort()).toEqual(["workbench-agents-create-skill", "workbench-agents-save"]);
    expect(await call("vault.agents.createSkill", { path: target })).toMatchObject({ ok: false });
    expect(await call("vault.agents.readText", { path: other })).toMatchObject({ ok: true, data: { readOnly: true } });
    expect(existsSync(path.join(root, target))).toBe(true);
    expect(readFileSync(path.join(root, newFile), "utf8")).toBe("ordinary addition");
    await closeBinding();
    vault = await Vault.open(root, { readOnly: true });
    call = bind();
    expect(await call("vault.agents.readText", { path: target })).toMatchObject({
      ok: true,
      data: { readOnly: true, text: "# 二次自建技能\n" },
    });
    const readOnlyTarget = ".agents/skills/只读新建/SKILL.md";
    expect(await call("vault.agents.createSkill", { path: readOnlyTarget })).toMatchObject({ ok: false });
    expect(existsSync(path.join(root, readOnlyTarget))).toBe(false);
  } finally {
    try {
      await closeBinding();
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }
});
