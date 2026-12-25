import { readFileSync } from "node:fs";
import { bindCapability, CapabilityRegistry, defineCapabilityDescriptor } from "@huhu/kernel";
import { expect, test } from "vitest";
import manifest from "../huhu-plugin.json";
import { versioningCapabilityDescriptors, versioningTools } from "../src/engine/descriptors.js";
import { versioningCapabilityDescriptors as engineDescriptors } from "../src/engine/index.js";
import { SyncScopePreviewSchema, SyncScopeSelection } from "../src/shared/sync-scope.js";
import { ScopeSendConfirmation, ScopeSendReceipt } from "../src/shared/sync-scope-confirmation.js";
import { ScopeReceivePreview, ScopeReceivedLedgerArchive } from "../src/shared/sync-scope-receive.js";
import { ScopeRestorePointer } from "../src/shared/sync-scope-restore-pointer.js";

const originalOrder = [
  "history.timeline",
  "history.timelinePage",
  "history.read",
  "history.checkpoint",
  "history.restore",
  "git.status",
  "git.init",
  "git.history",
  "git.log",
  "git.diff",
  "git.staged.preview",
  "git.discard.preview",
  "git.discard.approved",
  "git.stage",
  "git.unstage",
  "git.unstage.approved",
  "git.commit.approved",
  "git.commit",
  "sync.get",
  "sync.auth.get",
  "sync.auth.configure",
  "sync.update",
  "sync.preview",
  "sync.scope.preview",
  "sync.scope.prepare",
  "sync.scope.cancel",
  "sync.scope.send",
  "sync.scope.receipt",
  "sync.scope.readback",
  "sync.scope.receive.preview",
  "sync.scope.receive.book",
  "sync.scope.receive.cancel",
  "sync.scope.restore.track",
  "sync.scope.restore.pointer",
  "sync.scope.restore.clear",
  "sync.preview.file",
  "sync.pushHead.preview",
  "sync.pushHead",
  "sync.run",
  "conflicts.list",
  "conflicts.read",
  "conflicts.resolve",
  "conflicts.cancel",
  "sync.status",
];

test("版本与同步声明按原顺序向清单和实际注册器提供同一个 descriptor 实例", () => {
  expect(engineDescriptors).toBe(versioningCapabilityDescriptors);
  const names = versioningCapabilityDescriptors.map(({ name }) => name);
  expect(names).toEqual(originalOrder);
  expect([...names].sort()).toEqual([...manifest.contributes.capabilities].sort());
  expect(new Set(names).size).toBe(names.length);
  const registry = new CapabilityRegistry();
  registry.declareDescriptors("versioning", versioningCapabilityDescriptors, manifest.contributes.capabilities);
  expect(registry.knownNames()).toEqual(manifest.contributes.capabilities);
  const declarations = Object.values(versioningTools);
  for (const [index, declaration] of versioningCapabilityDescriptors.entries()) {
    expect(declaration).toBe(declarations[index]);
    expect(Object.isFrozen(declaration)).toBe(true);
    expect(registry.getDescriptor(declaration.name)).toBe(declaration);
  }
  const original = versioningTools.syncScopeCancel;
  expect(defineCapabilityDescriptor(original)).toBe(original);
  const handler = () => ({ cancelled: true as const });
  const bound = bindCapability(original, handler);
  const unregister = registry.register(bound);
  expect(registry.get(original.name)).toBe(bound);
  expect(bound.input).toBe(original.input);
  expect(bound.output).toBe(original.output);
  unregister();
  expect(registry.get(original.name)).toBeUndefined();
  expect(registry.getDescriptor(original.name)).toBe(original);
  expect(() => registry.register(bindCapability({ ...original }, handler))).toThrow();
});

test("显式资料范围十二项保留原宿主限制、风险、持久意图和真实共享参数模式", () => {
  const scoped = versioningCapabilityDescriptors.filter(({ name }) => name.startsWith("sync.scope."));
  expect(
    scoped.every(
      ({ plugin, exposable, defaultExposed, desktopOnly }) =>
        plugin === "versioning" && !exposable && !defaultExposed && desktopOnly === true,
    ),
  ).toBe(true);
  expect(
    scoped.map(({ name, scope, risk, idempotency, timeoutMs }) => [name, scope, risk, idempotency, timeoutMs]),
  ).toEqual([
    ["sync.scope.preview", "read", "normal", undefined, 120_000],
    ["sync.scope.prepare", "execute", "high", undefined, 120_000],
    ["sync.scope.cancel", "read", "normal", undefined, undefined],
    ["sync.scope.send", "execute", "high", "handler", 10 * 60_000],
    ["sync.scope.receipt", "read", "normal", undefined, undefined],
    ["sync.scope.readback", "execute", "high", undefined, 120_000],
    ["sync.scope.receive.preview", "execute", "high", "handler", 120_000],
    ["sync.scope.receive.book", "execute", "high", "handler", 120_000],
    ["sync.scope.receive.cancel", "read", "normal", undefined, undefined],
    ["sync.scope.restore.track", "write", "high", "handler", 120_000],
    ["sync.scope.restore.pointer", "read", "normal", undefined, undefined],
    ["sync.scope.restore.clear", "write", "normal", "handler", undefined],
  ]);
  expect(scoped.every(({ externalIntentRequired }) => externalIntentRequired === undefined)).toBe(true);
  expect(versioningTools.syncScopePreview.input).toBe(SyncScopeSelection);
  expect(versioningTools.syncScopePreview.output).toBe(SyncScopePreviewSchema);
  expect(versioningTools.syncScopePrepare.input).toBe(SyncScopePreviewSchema);
  expect(versioningTools.syncScopePrepare.output).toBe(ScopeSendConfirmation);
  expect(versioningTools.syncScopeSend.output).toBe(ScopeSendReceipt);
  expect(versioningTools.syncScopeReceivePreview.output).toBe(ScopeReceivePreview);
  expect(versioningTools.syncScopeReceiveBook.output).toBe(ScopeReceivedLedgerArchive);
  expect(versioningTools.syncScopeRestoreTrack.output).toBe(ScopeRestorePointer);
  expect(versioningTools.syncScopeReceipt.output.safeParse(null).success).toBe(true);

  const id = "d784d890-8bd2-4ffd-9444-ade93ee468fa";
  expect(versioningTools.syncScopeCancel.input.safeParse({ id }).success).toBe(true);
  expect(versioningTools.syncScopeCancel.input.safeParse({ id, label: "多余字段" }).success).toBe(false);
  expect(
    versioningTools.syncScopeRestoreClear.input.safeParse({ previewId: id, decision: "confirmed" }).success,
  ).toBe(true);
  expect(
    versioningTools.syncScopeRestoreClear.input.safeParse({ previewId: id, decision: "abandon" }).success,
  ).toBe(true);
  expect(versioningTools.syncScopeRestoreClear.input.safeParse({ previewId: id }).success).toBe(false);
});

test("显式资料范围声明由独立领域 owner 装配，根声明不重复内联", () => {
  const source = readFileSync(new URL("../src/engine/descriptors.ts", import.meta.url), "utf8");
  expect(source.match(/\n/g)?.length).toBeLessThanOrEqual(500);
  expect(source).not.toMatch(/name:\s*"sync\.scope\./u);
});
