import { mkdirSync, mkdtempDisposableSync, openSync, readdirSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { DatabaseSync } from "node:sqlite";
import path from "node:path";
import { VaultWatcher } from "@huhu/vault";
import { expect, test, vi } from "vitest";
import { TestProtection } from "../../../packages/kernel/test/fixtures/credentials.js";
import { boot } from "../src/boot.js";

vi.mock("node:fs", async (original) => {
  const fs = await original<typeof import("node:fs")>();
  return { ...fs, openSync: vi.fn(fs.openSync), readdirSync: vi.fn(fs.readdirSync) };
});

test("原生文件事件后未读入的笔记自动恢复，连续读失败不替换已有成功索引也不重复文件事件", async () => {
  using directory = mkdtempDisposableSync(path.join(tmpdir(), "huhu-watch-read-retry-"));
  const root = path.join(realpathSync(directory.path), "vault");
  const device = path.join(realpathSync(directory.path), "device");
  mkdirSync(root);
  mkdirSync(device);
  writeFileSync(path.join(root, "prior.md"), "reliableprior");
  const bystanders = path.join(root, "unrelated");
  mkdirSync(bystanders);
  for (let item = 0; item < 64; item++) writeFileSync(path.join(bystanders, item + ".md"), "unrelatedfixture");
  const observed: { watcher?: VaultWatcher } = {};
  const start = VaultWatcher.prototype.start;
  const observe = vi.spyOn(VaultWatcher.prototype, "start").mockImplementation(function (this: VaultWatcher, ...args) {
    observed.watcher = this;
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
      expect(observed.watcher?.mode).toBe("native");
      const target = "new.md";
      const absolute = path.join(root, target);
      const events: string[] = [];
      let deny = true;
      let deniedReads = 0;
      const first: { reads?: number; generation?: symbol; tree?: number } = {};
      let noticeSecond!: () => void;
      const second = new Promise<void>((resolve) => {
        noticeSecond = resolve;
      });
      const off = engine.events.subscribe((event) => {
        if (event.type !== "vault.fileChanged" || !("path" in event.payload) || event.payload.path !== target) return;
        events.push(event.id);
        if (events.length === 1) {
          first.reads = deniedReads;
          first.generation = engine.index.searchGeneration;
          first.tree = engine.index.treeRevision;
          vi.mocked(readdirSync).mockClear();
          vi.mocked(openSync).mockClear();
        }
      });
      const fs = await vi.importActual<typeof import("node:fs")>("node:fs");
      vi.mocked(openSync).mockImplementation((file, ...args) => {
        if (deny && file === absolute) {
          deniedReads++;
          if (first.reads !== undefined && deniedReads > first.reads) noticeSecond();
          throw Object.assign(new Error("synthetic transient read"), { code: "EBUSY" });
        }
        return fs.openSync(file, ...args);
      });
      try {
        writeFileSync(absolute, "freshrecover");
        // No host.poll(), manual reindex, duplicate write or direct invocation of applyChanges.
        await vi.waitFor(() => expect(events).toHaveLength(1), { timeout: 6000 });
        expect(engine.index.searchIncomplete).toBe(true);
        expect(first.reads).toBeGreaterThan(0);
        // Genuine old-side red: no automatic second read ever occurs without another filesystem event.
        await new Promise<void>((resolve, reject) => {
          const timer = setTimeout(() => reject(new Error("未观察到第二次受控读取")), 6000);
          void second.then(() => {
            clearTimeout(timer);
            resolve();
          });
        });
        expect(engine.index.searchGeneration).toBe(first.generation);
        expect(engine.index.treeRevision).toBe(first.tree);
        expect(engine.index.query("freshrecover").hits).toEqual([]);
        expect(engine.index.query("reliableprior").hits.map((h) => h.path)).toEqual(["prior.md"]);
        deny = false;
        await vi.waitFor(
          () => {
            expect(engine.index.query("freshrecover").hits.map((h) => h.path)).toEqual([target]);
          },
          { timeout: 6500 },
        );
        expect(engine.index.searchIncomplete).toBe(false);
        expect(engine.index.query("freshrecover").hits.map((h) => h.path)).toEqual([target]);
        expect(engine.index.query("reliableprior").hits.map((h) => h.path)).toEqual(["prior.md"]);
        expect(events).toHaveLength(1);
        expect(vi.mocked(readdirSync).mock.calls.some(([dir]) => dir === root || dir === bystanders)).toBe(false);
        expect(
          vi
            .mocked(openSync)
            .mock.calls.some(([file]) => typeof file === "string" && file.startsWith(bystanders + path.sep)),
        ).toBe(false);
        // A real independent read-only connection: in-memory success alone cannot prove the on-disk row.
        const cache = new DatabaseSync(path.join(root, ".huhu/cache/search.sqlite"), { readOnly: true });
        try {
          const row = cache.prepare("SELECT terms FROM corpus WHERE path = ?").get(target);
          expect(JSON.parse(String(row?.terms))[1]).toContain("freshrecover");
        } finally {
          cache.close();
        }
        expect(engine.index.searchCacheFailure).toBeUndefined();
      } finally {
        off();
        vi.mocked(openSync).mockReset();
      }
    } finally {
      await engine.shutdown();
    }
  } finally {
    observe.mockRestore();
  }
}, 30_000);
