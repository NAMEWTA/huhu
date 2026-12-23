import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import * as fs from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { test, vi } from "vitest";
import type { Entry, fixture } from "./search-restricted-fixture.js";
import type { Alias } from "./search-restricted-stages.js";

const mode = process.env.HUHU_RESTRICTED_PERF;
const root = path.resolve(import.meta.dirname, "../../..");
const sha = (data: string | Buffer) => createHash("sha256").update(data).digest("hex");
type Fixture = Awaited<ReturnType<typeof fixture>>;

function storageWrites() {
  if (process.platform !== "linux") return null;
  try {
    const bytes = fs.readFileSync("/proc/self/io", "utf8").match(/^write_bytes:\s*(\d+)/m)?.[1];
    return bytes ? Number(bytes) : null;
  } catch {
    return null;
  }
}

// Change links after index ingestion so the live guard has to adjudicate stale
// paths. Classify from the actual filesystem before the timed request.
function changeLinks(f: Fixture, directory: string) {
  const file = (i: number) => path.join(directory, f.docs[i]!.path);
  if (process.platform !== "win32") {
    for (const [source, target] of [
      [1, 3],
      [2, 5000],
    ] as const) {
      fs.unlinkSync(file(source));
      fs.symlinkSync(file(target), file(source));
    }
  }
  fs.linkSync(file(4), path.join(directory, "hard.md"));
  const base = fs.realpathSync(directory);
  const aliases = new Map<string, Alias>();
  for (const doc of f.docs) {
    const actual = fs.realpathSync(path.join(base, doc.path));
    const resolved = path.relative(base, actual).split(path.sep).join("/");
    if (fs.lstatSync(actual).nlink > 1) aliases.set(doc.path, "early");
    else if (resolved.normalize("NFC").toLowerCase() !== doc.path.toLowerCase()) aliases.set(doc.path, "different");
    else aliases.set(doc.path, "same");
  }
  assert.equal(aliases.get(f.docs[4]!.path), "early");
  if (process.platform !== "win32") assert.equal(aliases.get(f.docs[2]!.path), "different");
  return aliases;
}

// Single-thread scheduled reference only. Due times are fixed even when a
// synchronous search blocks subsequent arrivals. No HTTP or server queue.
async function prefix(f: Fixture, record: (row: unknown) => void) {
  const { expected, rare } = await import("./search-restricted-fixture.js");
  const { archive: _archive, ...hit } = expected(f.docs.slice(0, 5000), rare).hits[0]!;
  const query = () => f.index.query(rare, { limit: 5, allow: (p) => /^Scoped\/g(?:1|10|50)\//.test(p) });
  const check = (reply: ReturnType<typeof query>) => {
    assert.equal(reply.hits.length, 1);
    assert(Math.abs(reply.hits[0]!.score - hit.score) <= 1e-12);
    assert.deepEqual(reply, { indexing: false, hits: [{ ...hit, score: reply.hits[0]!.score }] });
  };
  check(query());
  for (const rate of [8, 24]) {
    const origin = performance.now();
    const rows: Record<string, number>[] = [];
    try {
      for (let i = 0; i < 4 * rate; i++) {
        const due = (i * 1000) / rate;
        const remaining = origin + due - performance.now();
        if (remaining > 0) await delay(Math.ceil(remaining));
        const start = performance.now() - origin;
        const reply = query();
        const returned = performance.now() - origin;
        check(reply);
        const finished = performance.now() - origin;
        rows.push({ rate, i, due, start, returned, finished, lag: start - due, drain: Math.max(0, finished - 4000) });
      }
    } finally {
      record({ rate, rows });
    }
  }
}

test.skipIf(!mode)(
  "P02/P07 隔离万篇检索，分派与诊断独立运行",
  async () => {
    assert(mode === "plain" || mode === "stages" || mode === "prefix");
    const base = path.join(root, "temp/skills-hub/dev/2026-12-08-whole-system-performance/tasks/02-scoped-search");
    fs.mkdirSync(base, { recursive: true });
    const directory = fs.mkdtempSync(path.join(base, mode + "-"));
    console.log("[P02/P07]", directory);
    const record = (row: unknown) =>
      fs.appendFileSync(path.join(directory, "samples.ndjson"), JSON.stringify(row) + "\n");
    const sources = [
      "pnpm-lock.yaml",
      "packages/vault/src/index/search.ts",
      "packages/vault/src/index/vault-index.ts",
      "packages/kernel/src/dispatcher.ts",
      "packages/kernel/src/gateway-audit.ts",
      "packages/kernel/src/knowledge-access.ts",
      "packages/kernel/src/capabilities/vault.ts",
      "packages/kernel/test/search-restricted-fixture.ts",
      "packages/kernel/test/search-restricted-stages.ts",
      "packages/kernel/test/search-restricted-perf.test.ts",
    ];
    const manifest = {
      mode,
      at: new Date().toISOString(),
      root,
      node: process.version,
      sqlite: process.versions.sqlite,
      platform: process.platform,
      arch: process.arch,
      commit: execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim(),
      hashes: Object.fromEntries(sources.map((name) => [name, sha(fs.readFileSync(path.join(root, name)))])),
      clock:
        "performance.now ms. Prefix relative to each schedule. Dispatcher start to returned excludes verification and disk readback.",
      scope:
        "In-process. Nested diagnostic timers overlap. UTF-8 text bytes, Linux process write_bytes delta, no cache eviction.",
      plan: { size: 10000, seedRecords: 498, limit: 5, prefixRps: [8, 24], seconds: 4, warmups: 1, samples: 5 },
    };
    fs.writeFileSync(path.join(directory, "manifest.json"), JSON.stringify(manifest, null, 2));
    const probe = mode === "stages" ? await import("./search-restricted-stages.js") : undefined;
    try {
      probe?.observeFiles();
      const { fixture, policy, rates, verifiedRule, expected, verify, wide, rare } =
        await import("./search-restricted-fixture.js");
      using workspace = fs.mkdtempDisposableSync(path.join(tmpdir(), "huhu-restricted-perf-"));
      await using f = await fixture(workspace.path, manifest.plan.size, manifest.plan.seedRecords);
      const seed = JSON.stringify(f.docs);
      fs.writeFileSync(path.join(directory, "corpus.json"), seed);
      record({ seedHash: sha(seed), ingestMs: f.ingestMs, count: f.docs.length });
      if (mode === "prefix") {
        await prefix(f, record);
      } else {
        type Scenario = {
          label: string;
          percent: number;
          entry?: Entry;
          extra?: number;
          verified?: boolean;
          links?: boolean;
          unguarded?: boolean;
          unrestricted?: boolean;
          denied?: boolean;
        };
        const scenarios: Scenario[] = [
          { label: "audit-boundary", percent: 50 },
          { label: "closed", percent: 50, denied: true },
          { label: "no-gate", percent: 100, unguarded: true },
          { label: "no-bulk-denial", percent: 100, unrestricted: true },
          ...rates.map((percent) => ({ label: "visible-" + percent, percent })),
          { label: "more-rules", percent: 50, extra: 100 },
          { label: "current-bytes", percent: 50, verified: true },
          { label: "mcp-principal", percent: 50, entry: "http" },
          { label: "desktop-owner", percent: 100, entry: "desktop" },
          { label: "aliases", percent: 50, links: true },
        ];
        fs.writeFileSync(path.join(directory, "scenarios.json"), JSON.stringify(scenarios, null, 2));
        let external = f.seeds.length;
        for (const scenario of scenarios) {
          const { label, percent, entry = "cli" } = scenario;
          const aliases = scenario.links ? changeLinks(f, workspace.path) : new Map<string, Alias>();
          const state = policy(percent, scenario.extra);
          if (scenario.unrestricted) Object.assign(state, { roots: [], paths: [] });
          if (scenario.verified)
            state.paths = [...state.paths, ...f.docs.slice(0, 100).map((doc) => verifiedRule(f.vault, doc.path))];
          f.config.state = state;
          f.config.exposed = !scenario.denied;
          const discovered = (scenario.unguarded ? f.plain : f.guarded)
            .discover(entry)
            .some((def) => def.name === "vault.search");
          assert.equal(discovered, f.config.exposed);
          const actor = f.actor(entry);
          const guard = scenario.unguarded ? undefined : f.gate.guard(actor);
          const bulk = !!guard?.active && guard.deniesBulk;
          assert.equal(bulk, !scenario.unguarded && !scenario.unrestricted);
          const visible = f.docs.filter((_, i) => {
            if (entry === "http") return i >= 5000;
            if (scenario.links && (i === 4 || (process.platform !== "win32" && i === 2))) return false;
            return i < percent * 100;
          });
          record({
            label,
            actor,
            discovered,
            active: guard?.active ?? null,
            deniesBulk: guard?.deniesBulk ?? null,
            stamp: guard?.stamp,
            state,
            visible: visible.length,
            aliases: [...aliases].filter(([, kind]) => kind !== "same"),
          });
          for (const query of [rare, wide, "absent"]) {
            const reference = expected(visible, query);
            for (let n = 0; n <= manifest.plan.samples; n++) {
              const id = [label, query, n].join("-");
              const stats = probe?.counters();
              const before = fs.statSync(f.file).size;
              const storage = storageWrites();
              let cpuUs: NodeJS.CpuUsage | undefined;
              let start = 0;
              let returned = 0;
              const call = async () => {
                const cpu = process.cpuUsage();
                start = performance.now();
                const result = await f.call(entry, query, !scenario.unguarded, id);
                returned = performance.now();
                cpuUs = process.cpuUsage(cpu);
                return result;
              };
              const result = probe && stats ? await probe.observe(f, stats, aliases, call) : await call();
              const after = storageWrites();
              const fileBytes = fs.statSync(f.file).size;
              const audit = f.audit.list();
              if (entry !== "desktop") external++;
              const last = entry === "desktop" ? null : audit.at(-1);
              const sample = {
                id,
                entry,
                query,
                warmup: n === 0,
                start,
                returned,
                ms: returned - start,
                cpuUs,
                external,
                last,
                fileBytes,
                previousBytes: before,
                writeBytes: storage !== null && after !== null ? after - storage : null,
                result,
                reference,
                stats: stats && { ...stats, actors: [...stats.actors] },
              };
              try {
                if (scenario.denied) assert(!result.ok && result.error.code === "CAPABILITY_NOT_EXPOSED");
                else verify(result, reference);
                assert.equal(audit.length, Math.min(500, external));
                if (entry !== "desktop") {
                  assert.equal(last?.entry, entry);
                  assert.equal(last?.code, result.ok ? "OK" : result.error.code);
                }
                const persisted = fs
                  .readFileSync(f.file, "utf8")
                  .trimEnd()
                  .split("\n")
                  .map((line) => JSON.parse(line));
                assert.deepEqual(persisted, audit);
                if (stats) {
                  const restricted = bulk && !scenario.denied;
                  if (guard) assert.deepEqual([...stats.actors], [JSON.stringify([actor.caller, actor.subject])]);
                  else assert.equal(stats.guards.calls, 0);
                  assert.equal(stats.scanRows, restricted ? f.docs.length : 0);
                  assert.equal(stats.insert.calls, restricted ? visible.length : 0);
                  assert.equal(stats.rank.calls, scenario.denied ? 0 : 1);
                  assert.equal(stats.audit.calls, entry === "desktop" ? 0 : 1);
                  assert.equal(stats.append.calls, entry !== "desktop" && external <= 500 ? 1 : 0);
                  assert.equal(stats.rewrite.calls, entry !== "desktop" && external > 500 ? 1 : 0);
                  assert.equal(
                    stats.auditBytes,
                    entry === "desktop" ? 0 : external <= 500 ? fileBytes - before : fileBytes,
                  );
                  if (restricted) {
                    assert(stats.comparisons && stats.scanBytes);
                    // Every visible row still resolves both root and file. Logical denials may stop earlier.
                    assert(stats.realpath.calls >= visible.length * 2);
                    if (scenario.percent === 0) assert.equal(stats.realpath.calls, 0);
                  }
                  if (scenario.verified) assert(stats.current.calls);
                  if (scenario.links)
                    assert(stats.early.calls && (process.platform === "win32" || stats.different.calls));
                }
                record({ ...sample, verified: true });
              } catch (error) {
                record({ ...sample, verified: false });
                throw error;
              }
            }
          }
        }
      }
      record({ completed: true });
    } catch (error) {
      record({ completed: false, error: String(error) });
      throw error;
    } finally {
      if (probe) vi.doUnmock("node:fs");
    }
  },
  900_000,
);
