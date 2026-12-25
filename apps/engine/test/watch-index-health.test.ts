import { mkdirSync, mkdtempDisposableSync, openSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { VaultWatcher } from "@huhu/vault";
import { expect, test, vi } from "vitest";
import { TestProtection } from "../../../packages/kernel/test/fixtures/credentials.js";
import { boot } from "../src/boot.js";

vi.mock("node:fs", async (original) => {
  const fs = await original<typeof import("node:fs")>();
  return { ...fs, openSync: vi.fn(fs.openSync) };
});

test("真实 Engine 监听遇单文件读取失败时提示索引不完整，保留已知结果，重建后同源回读", async () => {
  using directory = mkdtempDisposableSync(path.join(tmpdir(), "huhu-engine-watch-health-"));
  const root = path.join(realpathSync(directory.path), "vault");
  const device = path.join(realpathSync(directory.path), "device");
  mkdirSync(root);
  mkdirSync(device);
  writeFileSync(path.join(root, "prior.md"), "priorfixture");
  const start = VaultWatcher.prototype.start;
  let watcher: VaultWatcher | undefined;
  const inspect = vi.spyOn(VaultWatcher.prototype, "start").mockImplementation(function (this: VaultWatcher, ...args) {
    watcher = this;
    return start.apply(this, args);
  });
  try {
    const engine = await boot({
      vaultPath: root,
      create: true,
      desktopUserData: device,
      taskDispatchExecutor: null,
      moduleCredentialProtection: new TestProtection(device),
    });
    try {
      if (!watcher) throw new Error("Engine did not install its watcher");
      const host = watcher;
      const disk = await vi.importActual<typeof import("node:fs")>("node:fs");
      let calls = 0;
      const call = (capability: string) =>
        engine.dispatcher.call("desktop", { capability, input: {}, requestId: "watch-health-" + ++calls });
      const check = async (status: string) => {
        expect(await call("health.run")).toMatchObject({
          ok: true,
          data: { checks: expect.arrayContaining([expect.objectContaining({ id: "index", status })]) },
        });
      };
      expect(engine.index.searchIncomplete).toBe(false);
      await check("ok");
      const relative = "temporarily-unreadable.md";
      const target = path.join(root, relative);
      let failures = 0;
      vi.mocked(openSync).mockImplementation((file, ...args) => {
        if (file === target) {
          failures++;
          throw Object.assign(new Error("synthetic transient fixture error"), { code: "EBUSY" });
        }
        return disk.openSync(file, ...args);
      });
      writeFileSync(target, "recoveredfixture");
      // Built-in polling reconciliation on the actual running Engine. Nothing calls index.applyChanges directly.
      host.poll();
      expect(failures).toBeGreaterThan(0);
      expect(engine.index.searchIncomplete).toBe(true);
      expect(engine.index.searchCacheFailure).toBeUndefined();
      expect(engine.index.query("recoveredfixture").hits).toEqual([]);
      expect(engine.index.query("priorfixture").hits.map(({ path }) => path)).toEqual(["prior.md"]);
      await check("warning");
      vi.mocked(openSync).mockReset();
      // No second write or OS notification is needed for the existing explicit recovery action.
      expect(await call("vault.reindex")).toMatchObject({ ok: true, data: { completed: true } });
      expect(engine.index.searchIncomplete).toBe(false);
      expect(engine.index.query("recoveredfixture").hits.map(({ path }) => path)).toEqual([relative]);
      await check("ok");
    } finally {
      vi.mocked(openSync).mockReset();
      await engine.shutdown();
    }
  } finally {
    inspect.mockRestore();
  }
}, 30_000);
