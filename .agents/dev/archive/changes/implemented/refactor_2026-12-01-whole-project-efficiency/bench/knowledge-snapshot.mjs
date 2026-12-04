import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "../../../../..");
const require = createRequire(path.join(root, "package.json"));
const { tsImport } = createRequire(require.resolve("vitest/package.json"))("tsx/esm/api");
const base = "1646a500c1d6bb30fdd3cf09c8c002af010bbbf1";
const parent = "plugins/notes/src/engine/knowledge";
const control = process.argv[2] === "--aa";
assert(process.argv.length === 2 || (process.argv.length === 3 && control), "Usage: node knowledge-snapshot.mjs [--aa]");
const scratch = mkdtempSync(path.join(tmpdir(), "huhu-snapshot-bench-"));
try {
  writeFileSync(path.join(scratch, "package.json"), '{"type":"module"}');
  symlinkSync(path.join(root, "plugins/notes/node_modules"), path.join(scratch, "node_modules"), "junction");
  for (const file of ["publication.ts", "normalize-source.ts"]) {
    writeFileSync(path.join(scratch, file), execFileSync("git", ["show", `${base}:${parent}/${file}`], { cwd: root }));
  }
  const before = (await tsImport(path.join(scratch, "publication.ts"), import.meta.url)).KnowledgeSnapshot;
  let candidateFile = path.join(root, parent, "publication.ts");
  if (control) {
    candidateFile = path.join(scratch, "control.ts");
    writeFileSync(candidateFile, execFileSync("git", ["show", `${base}:${parent}/publication.ts`], { cwd: root }));
  }
  const after = (await tsImport(candidateFile, import.meta.url)).KnowledgeSnapshot;
  const hash = "0".repeat(64);
  const sizes = [2000, 20000];
  const buckets = ["records/sources", "records/claims", "work", "intents", "records/claims/stale"];
  const prefixes = ["records/sources/", "work/", "records/claims/", "missing/", ""];
  for (const size of sizes) {
    const files = Array.from({ length: size }, (_, i) => {
      const logicalPath = `.huhu/knowledge/${buckets[i % buckets.length]}/${i}.json`;
      return { path: logicalPath, logicalPath, contentHash: hash };
    });
    const manifest = { files, commitSeq: 0, collections: [] };
    const queries = prefixes.map((p) => `.huhu/knowledge/${p}`);
    const expected = queries.map((prefix) => files.map((row) => row.logicalPath).filter((p) => p.startsWith(prefix)));
    const samples = { before: [], after: [] };
    const versions = { before, after };
    for (let round = -2; round < 15; round++) {
      for (const key of round % 2 === 0 ? ["before", "after"] : ["after", "before"]) {
        // No Vault reads occur during manifest enumeration. A read is an error in this probe.
        const start = performance.now();
        const snapshot = new versions[key](null, null, manifest);
        const constructed = performance.now();
        const results = queries.map((q) => snapshot.entries(q));
        const end = performance.now();
        assert.deepEqual(results, expected);
        if (round >= 0) samples[key].push({ constructMs: constructed - start, enumerateMs: end - constructed, totalMs: end - start });
      }
    }
    console.log(JSON.stringify({ base, comparison: control ? "A/A" : "A/B", node: process.version, size, queries, counts: expected.map((rows) => rows.length), warmups: 2, samples }));
  }
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
