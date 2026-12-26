import { mkdtempDisposableSync, realpathSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test, vi } from "vitest";
import { ReceiptLog, VaultFiles, VaultWatcher, versionOf, type FileChange } from "../src/index.js";
import * as moves from "../src/rename.js";

test.each(["live", "expired", "external", "conflict"] as const)(
  "同步创建的回执只从真实发布起生效，不能误吞外部变化（%s）",
  async (scenario) => {
    using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-watch-create-receipt-"));
    const root = realpathSync.native(dir.path);
    const name = "ordinary.md";
    const bytes = Buffer.from("ordinary");
    let now = 0;
    const receipts = new ReceiptLog(() => now);
    const files = new VaultFiles(root, receipts);
    const seen: FileChange[] = [];
    const watcher = new VaultWatcher({
      root,
      receipts,
      forcePolling: true,
      onChanges: (batch) => seen.push(...batch),
    });
    const publish = moves.publishByMove;
    // Only advance the receipt clock. Retain the actual native move on Windows
    // and ordinary hard-link publication elsewhere. No fabricated watcher event.
    const move = vi.spyOn(moves, "publishByMove").mockImplementationOnce((stage, target, label) => {
      if (scenario === "conflict") {
        now += 2;
        writeFileSync(target, bytes, { flag: "wx" });
      } else now += 12_000;
      return publish(stage, target, label);
    });
    try {
      await watcher.start();
      if (scenario === "conflict") {
        // An older identical receipt expires during the losing attempt. Forgetting
        // the oldest instead of the losing attempt would hide the external winner.
        receipts.record(name, versionOf(bytes));
        now = 9_999;
        await expect(files.write(name, bytes, { expectedVersion: null })).rejects.toMatchObject({
          code: "NAME_CONFLICT",
        });
      } else {
        const written = await files.write(name, bytes, { expectedVersion: null });
        expect(written.version).toBe(versionOf(bytes));
        now += scenario === "expired" ? 10_000 : 9_999;
      }
      expect(move).toHaveBeenCalledTimes(1);
      expect(files.read(name)?.bytes).toEqual(bytes);
      if (scenario === "external") writeFileSync(files.abs(name), "ordinarY");
      watcher.poll();
      if (scenario === "live") {
        expect(seen).toEqual([]);
        writeFileSync(files.abs(name), bytes);
        utimesSync(files.abs(name), 1_700_000_000, 1_700_000_000);
        watcher.poll();
        expect(seen).toEqual([{ path: name, change: "modified" }]);
      } else expect(seen).toEqual([{ path: name, change: "created" }]);
    } finally {
      move.mockRestore();
      await watcher.close();
    }
  },
);
