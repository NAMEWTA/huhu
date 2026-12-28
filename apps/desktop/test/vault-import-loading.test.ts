import { mkdtempDisposableSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test, vi } from "vitest";
import { registerVaultActions } from "../src/main/vault-actions.js";
import type { OpenResult } from "../src/main/vault-session.js";

const fixture = vi.hoisted(() => {
  const actions = new Map<string, (event: unknown, zip: unknown, target: string) => Promise<OpenResult>>();
  return { actions, load: vi.fn(), restore: vi.fn() };
});
vi.mock("electron", () => ({
  app: { once: vi.fn() },
  ipcMain: {
    handle: (channel: string, fn: (event: unknown, zip: unknown, target: string) => Promise<OpenResult>) =>
      fixture.actions.set(channel, fn),
  },
}));
vi.mock("../src/main/window-recovery.js", () => ({
  assertTrusted(url: string) {
    if (url !== "app://trusted") throw new Error("untrusted");
  },
}));
vi.mock("@huhu/plugin-homecli/engine", () => {
  fixture.load();
  return { validateWorkspacePackage: vi.fn() };
});
vi.mock("@huhu/plugin-mail/engine", () => ({ validateMailPackage: vi.fn() }));
vi.mock("@huhu/plugin-safe/engine", () => ({ validateSafePackage: vi.fn() }));
vi.mock("@huhu/plugin-notes/engine", () => ({ prepareKnowledgeRestore: vi.fn() }));
vi.mock("@huhu/vault", () => ({ importPackage: fixture.restore }));

test("普通启动不加载导入插件，合法导入沿用资料库队列，失败回收空子目录", async () => {
  using target = mkdtempDisposableSync(path.join(tmpdir(), "huhu-import-loading-"));
  let release!: () => void;
  const ready = new Promise<void>((resolve) => {
    release = resolve;
  });
  const enqueue = vi.fn((operation: () => Promise<OpenResult>) => ready.then(operation));
  const openVaultNow = vi.fn(async () => ({ ok: true as const }));
  const openVault = vi.fn();
  registerVaultActions({
    managedDemos: {} as Parameters<typeof registerVaultActions>[0]["managedDemos"],
    session: () => null,
    activeId: () => undefined,
    openVault,
    openVaultNow,
    enqueue,
  });
  const invoke = fixture.actions.get("huhu:vault:import")!;
  const event = { senderFrame: { url: "app://trusted" } };
  expect(fixture.load).not.toHaveBeenCalled();
  await expect(invoke({}, "bad.zip", target.path)).rejects.toThrow("untrusted");
  expect(await invoke(event, null, target.path)).toMatchObject({ ok: false, code: "INVALID_INPUT" });
  expect(enqueue).not.toHaveBeenCalled();
  expect(fixture.load).not.toHaveBeenCalled();

  writeFileSync(path.join(target.path, "keep.md"), "keep");
  fixture.restore.mockImplementationOnce(() => {
    throw Object.assign(new Error("broken archive"), { code: "INVALID_INPUT" });
  });
  const stale = { senderFrame: { url: "app://trusted" } };
  let duringLoad: string[] = [];
  fixture.load.mockImplementationOnce(() => {
    duringLoad = readdirSync(target.path);
    stale.senderFrame.url = "untrusted";
  });
  const interrupted = invoke(stale, "cancelled.zip", target.path);
  expect(enqueue).toHaveBeenCalledOnce();
  expect(fixture.load).not.toHaveBeenCalled();
  release();
  expect(await interrupted).toMatchObject({ ok: false, message: "untrusted" });
  expect(duringLoad).toEqual(["keep.md"]);
  expect(fixture.restore).not.toHaveBeenCalled();
  expect(openVaultNow).not.toHaveBeenCalled();

  const failed = invoke(event, "bad.zip", target.path);
  expect(await failed).toMatchObject({ ok: false, message: "broken archive" });
  expect(readdirSync(target.path)).toEqual(["keep.md"]);
  expect(openVaultNow).not.toHaveBeenCalled();

  const destination = path.join(target.path, "empty");
  const success = invoke(event, "valid.zip", destination);
  expect(await success).toEqual({ ok: true });
  expect(fixture.load).toHaveBeenCalledTimes(1);
  expect(fixture.restore).toHaveBeenLastCalledWith(
    "valid.zip",
    destination,
    expect.objectContaining({ regenerateId: true }),
  );
  expect(openVaultNow).toHaveBeenCalledExactlyOnceWith(destination, { create: false, readOnly: false }, true);
  expect(openVault).not.toHaveBeenCalled();
});
