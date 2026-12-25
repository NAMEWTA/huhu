import { mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Caller, WorkbenchAgentsText } from "@huhu/contracts";
import { OperationLog, Vault, VaultIndex } from "@huhu/vault";
import { expect, test } from "vitest";
import {
  CapabilityRegistry,
  Dispatcher,
  GatewayAudit,
  IdempotencyStore,
  KnowledgeAccessGate,
  registerVaultCapabilities,
} from "../src/index.js";

test("工作台本人明确新建的技能文本才能在原实体上跨重开、版本保护保存；未知来源继续只读", async () => {
  const root = mkdtempSync(path.join(tmpdir(), "huhu-owned-agents-"));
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
    if (index) throw new Error("previous fixture index not closed");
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
    return (capability: string, input: unknown, caller: Caller = "desktop", subject = "desktop") =>
      dispatcher.call(
        caller,
        {
          capability,
          input,
          requestId: randomUUID(),
          ...([
            "vault.agents.createText",
            "vault.agents.saveText",
            "vault.agents.draft.save",
            "vault.agents.draft.discard",
          ].includes(capability) && { idempotencyKey: randomUUID() }),
        },
        undefined,
        subject,
      );
  }
  let call = bind();
  const mine = ".agents/personal/SKILL.md";
  const unknown = ".agents/personal/existing.md";
  const absolute = path.join(root, mine);
  const operations = () => new OperationLog(vault.files, path.join(vault.stateDir, "operations"));
  const ownedProofs = () =>
    operations()
      .list()
      .filter((op) => op.kind.startsWith("workbench-agents-") && op.retainCommitProof);
  const read = async (relative: string) => {
    const response = await call("vault.agents.readText", { path: relative });
    expect(response.ok).toBe(true);
    if (!response.ok) throw new Error("技能预览失败");
    return response.data as WorkbenchAgentsText;
  };
  try {
    mkdirSync(path.join(root, ".agents/personal"), { recursive: true });
    mkdirSync(path.join(root, ".agents/skills/custom"), { recursive: true });
    writeFileSync(path.join(root, unknown), "already present");
    expect(await read(unknown)).toMatchObject({ readOnly: true, text: "already present" });
    const created = await call("vault.agents.createText", { path: mine });
    expect(created).toMatchObject({ ok: true, data: { path: mine, version: expect.any(String) } });
    const original = await read(mine);
    expect(original).toMatchObject({ origin: "created-local", readOnly: false, text: "" });
    expect(ownedProofs()).toHaveLength(1);
    const first = await call("vault.agents.saveText", {
      path: mine,
      expectedVersion: original.version,
      text: "first\n",
    });
    expect(first).toMatchObject({ ok: true, data: { version: expect.any(String) } });
    const saved = await read(mine);
    expect(saved).toMatchObject({ readOnly: false, text: "first\n" });
    expect(saved.version).not.toBe(original.version);
    expect(ownedProofs()).toHaveLength(1);
    expect(
      await call("vault.agents.saveText", { path: mine, expectedVersion: original.version, text: "stale" }),
    ).toMatchObject({ ok: false });
    expect(readFileSync(absolute, "utf8")).toBe("first\n");
    writeFileSync(absolute, "external ordinary edit\n");
    const external = await read(mine);
    expect(external).toMatchObject({ readOnly: false, text: "external ordinary edit\n" });
    expect(external.version).not.toBe(saved.version);
    await closeBinding();
    vault = await Vault.open(root);
    call = bind();
    expect(await read(mine)).toEqual(external);
    expect(
      await call("vault.agents.saveText", { path: mine, expectedVersion: external.version, text: "second\n" }),
    ).toMatchObject({ ok: true });
    const second = await read(mine);
    expect(second).toMatchObject({ readOnly: false, text: "second\n" });
    expect(ownedProofs()).toHaveLength(1);
    expect(await call("vault.agents.createText", { path: unknown })).toMatchObject({ ok: false });
    expect(
      await call("vault.agents.saveText", {
        path: unknown,
        expectedVersion: (await read(unknown)).version,
        text: "not owned",
      }),
    ).toMatchObject({ ok: false });
    expect(readFileSync(path.join(root, unknown), "utf8")).toBe("already present");
    expect(await call("vault.agents.createText", { path: ".agents/skills/custom/SKILL.md" })).toMatchObject({
      ok: false,
    });
    expect(
      await call("vault.agents.createText", { path: ".agents/personal/web.md" }, "web:fixture", "fixture"),
    ).toMatchObject({ ok: false });
    expect(await call("vault.agents.createText", { path: ".agents/personal/cli.md" }, "cli", "cli")).toMatchObject({
      ok: false,
    });
    const draft = await call("vault.agents.draft.save", {
      path: mine,
      text: "unsaved personal text",
      baseVersion: second.version,
      withVersion: true,
    });
    expect(draft).toMatchObject({ ok: true, data: { version: expect.any(String) } });
    if (!draft.ok) throw new Error("draft not saved");
    const firstDraftVersion = (draft.data as { version: string }).version;
    const draftAgain = await call("vault.agents.draft.save", {
      path: mine,
      text: "unsaved personal text",
      baseVersion: second.version,
      withVersion: true,
      expectedDraftVersion: firstDraftVersion,
    });
    expect(draftAgain).toMatchObject({ ok: true, data: { version: expect.any(String) } });
    if (!draftAgain.ok) throw new Error("draft not saved again");
    const latestDraftVersion = (draftAgain.data as { version: string }).version;
    expect(latestDraftVersion).not.toBe(firstDraftVersion);
    expect(await call("vault.agents.draft.discard", { path: mine, expectedVersion: firstDraftVersion })).toMatchObject({
      ok: false,
    });

    expect(await call("vault.agents.draft.get", { path: mine, withVersion: true })).toMatchObject({
      ok: true,
      data: { text: "unsaved personal text" },
    });
    expect(readFileSync(absolute, "utf8")).toBe("second\n");
    // A normal external replacement is a different entity, even with equal text.
    renameSync(absolute, path.join(root, ".agents/personal/old.md"));
    writeFileSync(absolute, "second\n");
    const replaced = await read(mine);
    expect(replaced).toMatchObject({ readOnly: true, text: "second\n" });
    expect(
      await call("vault.agents.saveText", { path: mine, expectedVersion: replaced.version, text: "do not replace" }),
    ).toMatchObject({ ok: false });
    expect(await call("vault.agents.draft.get", { path: mine, withVersion: true })).toMatchObject({
      ok: true,
      data: { text: "unsaved personal text" },
    });
    expect(
      await call("vault.agents.draft.discard", {
        path: mine,
        expectedVersion: latestDraftVersion,
      }),
    ).toMatchObject({ ok: true });
    expect(await call("vault.agents.draft.get", { path: mine, withVersion: true })).toMatchObject({
      ok: true,
      data: null,
    });
    await closeBinding();
    vault = await Vault.open(root, { readOnly: true });
    call = bind();
    expect(await read(mine)).toMatchObject({ readOnly: true });
    expect(await call("vault.agents.createText", { path: ".agents/personal/readonly.md" })).toMatchObject({
      ok: false,
    });
  } finally {
    try {
      await closeBinding();
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }
});
