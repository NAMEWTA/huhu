// Imported only by the opt-in run. Delegate every operation to the original
// module. Never retain read buffers or install a replacement echo algorithm.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import * as crypto from "node:crypto";
import * as fs from "node:fs";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { vi } from "vitest";
import type { FileChange } from "../src/watch/watcher.js";

const pair = process.env.HUHU_WATCH_PAIR ?? "AA-01-1";
const match = /^(AA|AB|BA)-(\d+)-([12])$/.exec(pair);
assert(match && Number(match[2]) > 0, "HUHU_WATCH_PAIR must specify order, pair number and position, e.g. AB-01-1");
const arm = match[1]![Number(match[3]) - 1]!;
const root = path.resolve(import.meta.dirname, "../../..");
const base = path.join(root, "temp/skills-hub/dev/2026-12-08-whole-system-performance/tasks/03-vault-watch-receipts");
fs.mkdirSync(base, { recursive: true });
const directory = fs.mkdtempSync(path.join(base, pair + "-"));
console.log("[P03]", directory);
const inputs = [
  "src/watch/watcher.ts",
  "src/watch/change-batch.ts",
  "src/watch/snapshot.ts",
  "src/write.ts",
  "src/write-stage.ts",
  "src/receipts.ts",
  "src/index/vault-index.ts",
  "test/watch-receipts-perf.test.ts",
  "test/watch-receipts-fixture.ts",
].map((s) => "packages/vault/" + s);
inputs.push("pnpm-lock.yaml");
const isolated = process.env.HUHU_WATCH_ISOLATE;
assert(
  isolated === undefined || isolated === "live" || isolated === "mismatch",
  "HUHU_WATCH_ISOLATE must be live or mismatch",
);
export const plan = isolated
  ? ({ sizesMiB: [8], warmup: isolated, states: [isolated] } as const)
  : ({ sizesMiB: [1, 8, 32], warmup: "empty", states: ["empty", "live", "expired", "mismatch"] } as const);
const manifest = {
  pair,
  arm,
  root,
  startedAt: new Date().toISOString(),
  node: process.version,
  platform: process.platform,
  arch: process.arch,
  commit: execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim(),
  sha256: Object.fromEntries(
    inputs.map((file) => [
      file,
      crypto
        .createHash("sha256")
        .update(fs.readFileSync(path.join(root, file)))
        .digest("hex"),
    ]),
  ),
  clock:
    "performance.now() ms from scenario start. inputMs precedes external write or first poll of the prepared self-write.",
  scope:
    "poll() includes snapshot + classification/pairing + synchronous index delivery. Separate VaultFiles readback. Native batches use virtual timer boundaries. No native wait or remote transport.",
  reads:
    "Logical bytes returned by readFileSync/readSync, SHA-256 constructions per phase. Linux read_bytes is process-wide storage I/O for poll only, null if unavailable.",
  plan: {
    ...plan,
    cache: "freshly written files, no page cache eviction",
    path: "附件.bin",
    fill: 0x5a,
    mismatchLastByte: 0x41,
  },
};
fs.writeFileSync(path.join(directory, "manifest.json"), JSON.stringify(manifest, null, 2));

const counters = () => ({ reads: 0, bytes: 0, hashes: 0 });
let active: ReturnType<typeof counters> | undefined;
function count(bytes: number) {
  if (!active) return;
  active.reads++;
  active.bytes += bytes;
}

vi.doMock("node:fs", () => ({
  ...fs,
  readFileSync(...args: Parameters<typeof fs.readFileSync>) {
    const data = fs.readFileSync(...args);
    count(typeof data === "string" ? Buffer.byteLength(data) : data.byteLength);
    return data;
  },
  readSync(...args: Parameters<typeof fs.readSync>) {
    const bytes = fs.readSync(...args);
    count(bytes);
    return bytes;
  },
}));
vi.doMock("node:crypto", () => ({
  ...crypto,
  createHash(...args: Parameters<typeof crypto.createHash>) {
    if (active && args[0] === "sha256") active.hashes++;
    return crypto.createHash(...args);
  },
}));

function scoped<T>(counter: ReturnType<typeof counters>, run: () => T) {
  const previous = active;
  active = counter;
  try {
    return run();
  } finally {
    active = previous;
  }
}

const phase = () => ({
  ...counters(),
  startMs: null as number | null,
  endMs: null as number | null,
  wallMs: null as number | null,
});
function timed<T>(step: ReturnType<typeof phase>, run: () => T) {
  step.startMs = elapsed();
  try {
    return scoped(step, run);
  } finally {
    step.endMs = elapsed();
    step.wallMs = step.endMs - step.startMs;
  }
}

function storageRead() {
  if (process.platform !== "linux") return null;
  try {
    const bytes = fs.readFileSync("/proc/self/io", "utf8").match(/^read_bytes:\s*(\d+)/m)?.[1];
    return bytes === undefined ? null : Number(bytes);
  } catch {
    return null;
  }
}

function pollRecord(nativeBatchMs: number | null) {
  return {
    nativeBatchMs,
    startMs: 0,
    endMs: 0,
    wallMs: 0,
    storageReadBytes: null as number | null,
    snapshot: phase(),
    classification: phase(),
  };
}
let current: ReturnType<typeof pollRecord> | undefined;
vi.doMock("../src/watch/snapshot.js", async (importOriginal) => {
  const snapshot = await importOriginal<typeof import("../src/watch/snapshot.js")>();
  return {
    ...snapshot,
    infoOf(...args: Parameters<typeof snapshot.infoOf>) {
      if (!current) return snapshot.infoOf(...args);
      const result = timed(current.snapshot, () => snapshot.infoOf(...args));
      current.classification.startMs = current.snapshot.endMs;
      return result;
    },
    takeSnapshot(...args: Parameters<typeof snapshot.takeSnapshot>) {
      if (!current) return snapshot.takeSnapshot(...args);
      const result = timed(current.snapshot, () => snapshot.takeSnapshot(...args));
      current.classification.startMs = current.snapshot.endMs;
      return result;
    },
  };
});

function record(id: string) {
  return {
    id,
    input: null as { state: string; bytes: number; sha256: string; inputMs: number } | null,
    polls: [] as ReturnType<typeof pollRecord>[],
    events: [] as { atMs: number; changes: FileChange[]; index: ReturnType<typeof phase> }[],
    readbacks: [] as { io: ReturnType<typeof phase>; version: string | null; sha256: string | null }[],
  };
}
let sample: ReturnType<typeof record>;
let start: number;
const elapsed = () => performance.now() - start;

export function begin(id: string) {
  sample = record(id);
  start = performance.now();
}
export function input(state: string, bytes: number, sha256: string) {
  sample.input = { state, bytes, sha256, inputMs: elapsed() };
}
export function poll(run: () => void, nativeBatchMs: number | null = null) {
  const step = pollRecord(nativeBatchMs);
  sample.polls.push(step);
  const before = storageRead();
  current = step;
  step.startMs = elapsed();
  try {
    scoped(step.classification, run);
  } finally {
    step.endMs = elapsed();
    current = undefined;
    step.wallMs = step.endMs - step.startMs;
    step.classification.endMs ??= step.endMs;
    if (step.classification.startMs !== null)
      step.classification.wallMs = step.classification.endMs - step.classification.startMs;
    const after = storageRead();
    if (before !== null && after !== null) step.storageReadBytes = after - before;
  }
}
export function deliver(changes: FileChange[], apply: () => void) {
  const atMs = elapsed();
  if (current) current.classification.endMs ??= atMs;
  const index = phase();
  sample.events.push({ atMs, changes, index });
  timed(index, apply);
}
export function read<T extends { version: string; sha256: string } | null>(run: () => T) {
  const io = phase();
  const file = timed(io, run);
  sample.readbacks.push({ io, version: file?.version ?? null, sha256: file?.sha256 ?? null });
  return file;
}

function append(failure: string | null) {
  const first = sample.polls[0];
  const fromInput = (end?: number | null) => (sample.input && end != null ? end - sample.input.inputMs : null);
  const event = sample.events[0];
  const firstDelivery = first && event && event.atMs <= first.endMs ? event : null;
  const latencyMs = {
    event: fromInput(firstDelivery?.atMs),
    indexed: fromInput(firstDelivery?.index.endMs),
    readback: fromInput(sample.readbacks[0]?.io.endMs),
  };
  fs.appendFileSync(path.join(directory, "samples.jsonl"), JSON.stringify({ ...sample, latencyMs, failure }) + "\n");
}
export function complete() {
  const data = sample.input;
  if (data) {
    const first = sample.polls[0]!;
    // A 1 MiB snapshot and the independent reader are positive controls for
    // the counters. Do not accept a detached probe as a zero-read improvement.
    const snapshotBytes = data.bytes <= 1024 ** 2 ? data.bytes : 0;
    assert.notEqual(first.snapshot.endMs, null);
    assert.equal(first.snapshot.bytes, snapshotBytes);
    assert.equal(first.snapshot.hashes, Number(snapshotBytes > 0));
    assert.equal(sample.readbacks[0]!.io.bytes, data.bytes);
    assert.equal(sample.readbacks[0]!.io.hashes, 1);
    assert.equal(sample.readbacks[0]!.sha256, data.sha256);
    // A expires during consume. B may prune expired receipts before reading,
    // but must still compare the exact version for live and mismatched receipts.
    const skippedExpired = arm === "B" && data.state === "expired" && first.classification.bytes === 0;
    const shouldRead = arm === "A" || (data.state !== "empty" && !skippedExpired);
    assert.equal(first.classification.bytes, shouldRead ? data.bytes : 0);
    assert.equal(first.classification.hashes, Number(shouldRead));
  }
  append(null);
}
export function fail(error: unknown) {
  append(String(error));
}
export function finish() {
  vi.doUnmock("../src/watch/snapshot.js");
  vi.doUnmock("node:crypto");
  vi.doUnmock("node:fs");
}
