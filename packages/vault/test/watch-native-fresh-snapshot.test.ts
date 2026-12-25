import { mkdtempDisposableSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import parcelWatcher from "@parcel/watcher";
import { expect, test, vi } from "vitest";
import { ReceiptLog, VaultFiles, VaultWatcher, versionOf, type FileChange } from "../src/index.js";

vi.mock("node:fs", async (original) => {
  const fs = await original<typeof import("node:fs")>();
  return { ...fs, readFileSync: vi.fn(fs.readFileSync) };
});

const count = 256;
const waitUntil = async (done: () => boolean) => {
  const until = Date.now() + 10_000;
  while (!done() && Date.now() < until) await new Promise((resolve) => setTimeout(resolve, 10));
  expect(done()).toBe(true);
};

async function witness(mode: "fresh" | "receipt" | "coalesced") {
  const mutate = mode === "receipt";
  const coalesced = mode === "coalesced";
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-fresh-native-snapshot-"));
  const root = realpathSync.native(dir.path);
  const names = Array.from({ length: count }, (_, i) => `external-${String(i).padStart(3, "0")}.md`);
  const absolute = new Set(names.map((name) => path.join(root, name)));
  const nativeOrder = new Set<string>();
  const nativeCounts = new Map<string, number>();
  let nativeEvents = 0;
  let onlyCreates = true;
  const originally = parcelWatcher.subscribe;
  const native = vi.spyOn(parcelWatcher, "subscribe").mockImplementation(async (directory, listener, options) =>
    originally(
      directory,
      (error, events) => {
        for (const row of events ?? []) {
          if (!absolute.has(row.path)) continue;
          const name = path.relative(root, row.path);
          nativeOrder.add(name);
          nativeCounts.set(name, (nativeCounts.get(name) ?? 0) + 1);
          nativeEvents++;
          if (row.type !== "create") onlyCreates = false;
        }
        listener(error, events);
      },
      options,
    ),
  );
  const receipts = new ReceiptLog();
  const seen: FileChange[] = [];
  const watcher = new VaultWatcher({
    root,
    receipts,
    batchMs: coalesced ? 1200 : 200,
    onChanges: (changes) => seen.push(...changes),
    prepareChanges: () => undefined,
  });
  const actual = await vi.importActual<typeof import("node:fs")>("node:fs");
  const read = vi.mocked(readFileSync);
  const reads = new Map<string, number>();
  let firstTurn: number | undefined;
  let nativeAtFirst: number | undefined;
  let eventsAtFirst = 0;
  let onlyCreatesAtFirst = false;
  let latestFirstBytes: string | undefined;
  let selfWrite: Promise<unknown> | undefined;
  try {
    await watcher.start();
    expect(watcher.mode).toBe("native");
    read.mockImplementation((...args) => {
      const contents = Reflect.apply(actual.readFileSync, actual, args) as ReturnType<typeof readFileSync>;
      const file = String(args[0]);
      if (absolute.has(file)) {
        reads.set(file, (reads.get(file) ?? 0) + 1);
        if (file === path.join(root, names[0]!)) latestFirstBytes = String(contents);
        if (nativeAtFirst === undefined) {
          nativeAtFirst = nativeOrder.size;
          eventsAtFirst = nativeEvents;
          onlyCreatesAtFirst = onlyCreates;
          setImmediate(() => {
            firstTurn = reads.size;
            if (mutate) {
              // A normal cancelled receipt and a real same-vault self-write
              // occur on the ordinary event loop during the private capture.
              const temporary = "ordinary-cancelled-receipt.md";
              const version = versionOf(Buffer.from("ordinary cancelled draft"));
              receipts.record(temporary, version);
              receipts.forget(temporary, version);
              const files = new VaultFiles(root, receipts);
              selfWrite = files.write("self-write.md", Buffer.from("ordinary self write"), { expectedVersion: null });
            }
          });
        }
      }
      return contents;
    });
    for (const name of names) writeFileSync(path.join(root, name), "ordinary externally created note\n");
    if (coalesced) {
      // Wait for the first real backend delivery, then perform an ordinary
      // edit. Its second event must be visible before the first hash.
      await waitUntil(() => nativeOrder.size === count);
      expect(nativeCounts.get(names[0]!)).toBe(1);
      writeFileSync(path.join(root, names[0]!), "ordinary edited note\n");
      await waitUntil(() => (nativeCounts.get(names[0]!) ?? 0) > 1);
    }
    await waitUntil(() => firstTurn !== undefined);
    // Prove these were a single real native pending cohort, rather than a
    // different small operating-system batch passing the old assertion.
    expect(nativeAtFirst).toBe(count);
    if (coalesced) {
      expect(eventsAtFirst).toBeGreaterThan(count);
      expect(firstTurn).toBe(count);
      expect(latestFirstBytes).toBe("ordinary edited note\n");
    } else {
      // Qualify the actual old/new yield assertion only on the exact fresh
      // one-event-per-path native cohort, not a different coalesced input.
      expect(eventsAtFirst).toBe(count);
      expect(onlyCreatesAtFirst).toBe(true);
      expect(firstTurn).toBeLessThan(count);
    }
    if (mutate) {
      await waitUntil(() => !!selfWrite);
      await selfWrite;
    }
    await waitUntil(() => seen.filter((change) => names.includes(change.path)).length >= count);
    await watcher.close({ flush: true });
    const published = seen.filter((change) => names.includes(change.path));
    expect(published.map((change) => change.path)).toEqual([...nativeOrder]);
    expect(published.every((change) => change.change === "created")).toBe(true);
    expect(new Set(published.map((change) => change.path)).size).toBe(count);
    expect(seen.some((change) => change.path === "self-write.md")).toBe(false);
    expect(reads.size).toBe(count);
    if (mutate) {
      // After a real receipt mutation the partly captured SHA observations
      // cannot be committed. The original pending path is read again.
      expect([...reads.values()].some((n) => n > 1)).toBe(true);
    } else {
      expect([...reads.values()].every((n) => n === 1)).toBe(true);
    }
  } finally {
    await selfWrite?.catch(() => undefined);
    await watcher.close({ flush: true });
    read.mockImplementation(actual.readFileSync);
    native.mockRestore();
  }
}

test("真实原生普通新建批的首轮全字节观察每个有界片让出且仍按实际事件顺序恰一次发布", () => witness("fresh"), 30_000);
test(
  "首轮私有快照让出期间真实普通自写与取消回执令部分观察失效，原批不漏且自写不回声",
  () => witness("receipt"),
  30_000,
);
test("真实原生重复事件合流保留第一轮原同步顺序与实际最新字节", () => witness("coalesced"), 30_000);
