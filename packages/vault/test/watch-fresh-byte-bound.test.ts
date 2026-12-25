import {
  lstatSync,
  mkdirSync,
  mkdtempDisposableSync,
  readFileSync,
  realpathSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import parcelWatcher from "@parcel/watcher";
import { expect, test, vi } from "vitest";
import { ReceiptLog, VaultWatcher, type FileChange } from "../src/index.js";

vi.mock("node:fs", async (original) => {
  const fs = await original<typeof import("node:fs")>();
  return { ...fs, lstatSync: vi.fn(fs.lstatSync), readFileSync: vi.fn(fs.readFileSync) };
});

async function witness(mode: "single" | "total") {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-fresh-byte-bound-"));
  // Ordinary fully written external files are moved into the subscribed
  // root. Large writeFileSync on the watched path can legitimately deliver
  // create+update, which would exercise the legacy coalesced lane instead.
  const incoming = path.join(dir.path, "incoming");
  const watched = path.join(dir.path, "vault");
  mkdirSync(incoming);
  mkdirSync(watched);
  const root = realpathSync.native(watched);
  const count = mode === "single" ? 128 : 257;
  const names = Array.from({ length: count }, (_, i) => "ordinary-" + String(i).padStart(3, "0") + ".md");
  const small = Buffer.alloc(12, 97);
  const sixtyFourKiB = Buffer.alloc(64 * 1024, 98);
  const sixtyFiveKiB = Buffer.alloc(65 * 1024, 99);
  const sources = new Map(
    names.map((name, i) => [path.join(root, name), mode === "total" ? sixtyFourKiB : i === 0 ? sixtyFiveKiB : small]),
  );
  const order = new Set<string>();
  let nativeCount = 0;
  let onlyCreates = true;
  let eventsAtFirst: number | undefined;
  let orderAtFirst: number | undefined;
  let onlyCreatesAtFirst: boolean | undefined;
  const subscribe = parcelWatcher.subscribe;
  const native = vi.spyOn(parcelWatcher, "subscribe").mockImplementation(async (directory, listener, options) =>
    subscribe(
      directory,
      (error, events) => {
        for (const entry of events ?? []) {
          if (!sources.has(entry.path)) continue;
          order.add(entry.path);
          nativeCount++;
          if (entry.type !== "create") onlyCreates = false;
        }
        listener(error, events);
      },
      options,
    ),
  );
  const actual = await vi.importActual<typeof import("node:fs")>("node:fs");
  const stats = vi.mocked(lstatSync);
  const read = vi.mocked(readFileSync);
  const statCalls = new Map<string, number>();
  const readCalls = new Map<string, number>();
  const observed: FileChange[] = [];
  const watcher = new VaultWatcher({
    root,
    receipts: new ReceiptLog(),
    batchMs: 250,
    prepareChanges: () => undefined,
    onChanges: (changes) => observed.push(...changes),
  });
  try {
    await watcher.start();
    expect(watcher.mode).toBe("native");
    stats.mockImplementation((...args) => {
      const file = String(args[0]);
      if (sources.has(file)) {
        statCalls.set(file, (statCalls.get(file) ?? 0) + 1);
        if (eventsAtFirst === undefined) {
          eventsAtFirst = nativeCount;
          orderAtFirst = order.size;
          onlyCreatesAtFirst = onlyCreates;
        }
      }
      return Reflect.apply(actual.lstatSync, actual, args) as ReturnType<typeof lstatSync>;
    });
    read.mockImplementation((...args) => {
      const raw = Reflect.apply(actual.readFileSync, actual, args) as ReturnType<typeof readFileSync>;
      const file = String(args[0]);
      const expected = sources.get(file);
      if (expected) {
        expect(Buffer.isBuffer(raw) && raw.equals(expected)).toBe(true);
        readCalls.set(file, (readCalls.get(file) ?? 0) + 1);
      }
      return raw;
    });
    for (const [file, bytes] of sources) writeFileSync(path.join(incoming, path.basename(file)), bytes);
    for (const file of sources.keys()) renameSync(path.join(incoming, path.basename(file)), file);
    const deadline = Date.now() + 10_000;
    while (observed.length < count && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 10));
    await watcher.close({ flush: true });
    // Same real backend cohort and exact original order/whole content.
    expect(orderAtFirst).toBe(count);
    expect(eventsAtFirst).toBe(count);
    expect(onlyCreatesAtFirst).toBe(true);
    expect(observed.map((entry) => entry.path)).toEqual([...order].map((file) => path.relative(root, file)));
    expect(observed.every((entry) => entry.change === "created")).toBe(true);
    expect(new Set(observed.map((entry) => entry.path)).size).toBe(count);
    expect(readCalls.size).toBe(count);
    // The oversize file still receives its original normal whole-byte
    // capture during fallback, and there is exactly one lstat per lane.
    const overflow = mode === "single" ? path.join(root, names[0]!) : [...order][count - 1]!;
    expect(statCalls.get(overflow)).toBe(2);
    if (mode === "total") {
      const prior = [...order].slice(0, count - 1);
      expect(prior.length).toBe(256);
      expect(prior.every((file) => statCalls.get(file) === 2 && readCalls.get(file) === 2)).toBe(true);
    }
    // Direct old-R2 red / new-R3 green: no discarded whole-file hash for
    // the first stat-observed entry outside the private byte allowance.
    expect(readCalls.get(overflow)).toBe(1);
  } finally {
    await watcher.close({ flush: true });
    stats.mockImplementation(actual.lstatSync);
    read.mockImplementation(actual.readFileSync);
    native.mockRestore();
  }
}

test("正常65KiB文本超过私有单件预算，拒绝前无discarded hash，原整批同步回退仍完整", () => witness("single"), 30_000);
test("正常257×64KiB新建超过私有总预算，最后一件同次lstat拒绝再走原完整回退", () => witness("total"), 30_000);
