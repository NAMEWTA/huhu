import { createServer } from "node:net";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { ExposureStore, PluginManager } from "@huhu/kernel";
import { Vault, VaultWatcher, VaultIndex } from "@huhu/vault";
import { expect, test, vi, onTestFinished, afterEach } from "vitest";
import { boot } from "../src/boot.js";
import { runEngine } from "../src/run-engine.js";
import * as skills from "../src/bundled-skills.js";

afterEach(() => {
  vi.restoreAllMocks();
});
function fixture() {
  const root = mkdtempSync(path.join(tmpdir(), "boot-recovery-"));
  onTestFinished(() => rmSync(root, { recursive: true, force: true }));
  return root;
}
async function released(root: string) {
  expect(existsSync(path.join(root, ".huhu/writer.pid"))).toBe(false);
  expect(existsSync(path.join(root, ".huhu/writer.lock"))).toBe(false);
  const v = await Vault.open(root);
  try {
    expect(existsSync(path.join(v.runtimeDir, "engine.json"))).toBe(false);
  } finally {
    await v.close();
  }
}
test.each(["skills", "watch", "index", "builtin", "external", "exposure"])(
  "启动 %s 阶段异常仍按已获资源回滚",
  async (stage) => {
    const root = fixture();
    const failure = new Error(stage);
    const closed = vi.spyOn(VaultIndex.prototype, "close");
    const stopped = vi.spyOn(VaultWatcher.prototype, "close");
    const disposed = vi.spyOn(PluginManager.prototype, "disposeAll");
    if (stage === "skills") vi.spyOn(skills, "syncBundledSkills").mockRejectedValueOnce(failure);
    if (stage === "watch") vi.spyOn(VaultWatcher.prototype, "start").mockRejectedValueOnce(failure);
    if (stage === "index") vi.spyOn(VaultIndex.prototype, "build").mockRejectedValueOnce(failure);
    if (stage === "builtin" || stage === "external") {
      const orig = PluginManager.prototype.reconcile;
      vi.spyOn(PluginManager.prototype, "reconcile").mockImplementation(function (this: PluginManager, options) {
        return options?.origin === stage ? Promise.reject(failure) : orig.call(this, options);
      });
    }
    if (stage === "exposure") vi.spyOn(ExposureStore.prototype, "initialize").mockRejectedValueOnce(failure);
    await expect(boot({ vaultPath: root, create: true })).rejects.toThrow(stage);
    expect(closed).toHaveBeenCalledOnce();
    if (stage !== "skills") expect(stopped).toHaveBeenCalled();
    if (["builtin", "external", "exposure"].includes(stage)) expect(disposed).toHaveBeenCalledOnce();
    await released(root);
  },
  30000,
);

test("首建与原生退订双失败，仍能关闭 SQLite、保留主因并重新获取写锁", async () => {
  const root = fixture();
  const primary = new Error("build"),
    cleanup = new Error("unsubscribe");
  const close = VaultWatcher.prototype.close;
  vi.spyOn(VaultWatcher.prototype, "close").mockImplementationOnce(async function (this: VaultWatcher) {
    await close.call(this);
    throw cleanup;
  });
  vi.spyOn(VaultIndex.prototype, "build").mockRejectedValueOnce(primary);
  const closed = vi.spyOn(VaultIndex.prototype, "close");
  await expect(boot({ vaultPath: root, create: true })).rejects.toMatchObject({
    cause: primary,
    errors: [primary, cleanup],
  });
  expect(closed).toHaveBeenCalledOnce();
  await released(root);
}, 30000);

test("端口冲突回滚，可重新启动并重复关闭", async () => {
  const root = fixture();
  const listener = createServer();
  await new Promise<void>((resolve) => listener.listen(0, "127.0.0.1", resolve));
  const address = listener.address();
  if (!address || typeof address === "string") throw new Error("port");
  try {
    await expect(boot({ vaultPath: root, create: true, port: address.port })).rejects.toMatchObject({
      code: "EADDRINUSE",
    });
  } finally {
    await new Promise<void>((resolve) => listener.close(() => resolve()));
  }
  await released(root);
  const engine = await boot({ vaultPath: root, port: address.port });
  await Promise.all([engine.shutdown(), engine.shutdown()]);
  await released(root);
}, 30000);

test("首建期间取消启动，关闭 SQLite 和监听器后可重开", async () => {
  const root = fixture();
  for (let i = 0; i < 100; i++) writeFileSync(path.join(root, i + ".md"), "# 标题");
  const controller = new AbortController();
  const orig = VaultIndex.prototype.build;
  vi.spyOn(VaultIndex.prototype, "build").mockImplementationOnce(function (this: VaultIndex, ...args) {
    const building = orig.apply(this, args);
    controller.abort();
    return building;
  });
  await expect(boot({ vaultPath: root, create: true, signal: controller.signal })).rejects.toMatchObject({
    name: "AbortError",
  });
  await released(root);
});

test("宿主在首建中结束 Engine，立即取消索引且不发布迟到的就绪状态", async () => {
  const root = fixture();
  for (let i = 0; i < 120; i++) writeFileSync(path.join(root, i + ".md"), "# 索引中止");
  const host = new AbortController();
  const ready = vi.fn();
  const original = VaultIndex.prototype.build;
  let cancelled = false;
  vi.spyOn(VaultIndex.prototype, "build").mockImplementationOnce(function (this: VaultIndex, ...args) {
    const building = original.apply(this, args);
    host.abort();
    cancelled = args[0]?.aborted === true;
    return building;
  });
  await runEngine({ vaultPath: root, create: true, mode: "temporary", signal: host.signal, onReady: ready });
  await released(root);
  expect(ready.mock.calls.length).toBe(0);
  expect(cancelled).toBe(true);
}, 30000);

test("取消启动不能吞掉并发的真实索引错误", async () => {
  const root = fixture();
  const host = new AbortController();
  const failure = new Error("index failed while stopping");
  const ready = vi.fn();
  vi.spyOn(VaultIndex.prototype, "build").mockImplementationOnce(async () => {
    host.abort();
    throw failure;
  });
  await expect(
    runEngine({ vaultPath: root, create: true, mode: "temporary", signal: host.signal, onReady: ready }),
  ).rejects.toBe(failure);
  expect(ready.mock.calls.length).toBe(0);
  await released(root);
}, 30000);
