import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { checkTaskInvariants, checkTaskMutants, taskProofModules } from "./task-invariants.mjs";

// Use the project's installed TypeScript loader, so the checks call the production classes.
const root = path.resolve(import.meta.dirname, "../../..");
const require = createRequire(path.join(root, "package.json"));
const { register } = createRequire(require.resolve("vitest/package.json"))("tsx/esm/api");
// Tasks and Automations must share the same instanceof HuhuError boundary.
const loader = register({ namespace: "huhu-domain-proof" });
const load = (file) => loader.import(file, import.meta.url);
const gateFile = path.join(root, "plugins/automations/src/engine/schedule-gate.ts");
const journalFile = path.join(root, "plugins/automations/src/engine/periodic-occurrences.ts");
const publicationFile = path.join(root, "plugins/notes/src/engine/knowledge/publication.ts");
const { ScheduleGate } = await load(gateFile);
const { PeriodicOccurrences } = await load(journalFile);
const { KnowledgeSnapshot } = await load(publicationFile);
const { VaultFiles } = await load(path.join(root, "packages/vault/src/write.ts"));
const { CapabilityRegistry, mcpToolName } = await load(path.join(root, "packages/kernel/src/capabilities/define.ts"));

function manifests() {
  return readdirSync(path.join(root, "plugins"), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map(({ name }) => {
      const manifest = JSON.parse(readFileSync(path.join(root, "plugins", name, "huhu-plugin.json"), "utf8"));
      assert.equal(manifest.id, name);
      return manifest;
    });
}

function checkOwners(items) {
  const registry = new CapabilityRegistry();
  const owners = new Map();
  for (const { id, contributes } of items) {
    registry.declare(id, contributes.capabilities);
    for (const name of contributes.capabilities) {
      const tool = mcpToolName(name);
      assert(!owners.has(tool), `duplicate tool ${tool}`);
      owners.set(tool, id);
      assert.equal(registry.knownPlugin(name), id);
    }
  }
  assert.equal(registry.knownNames().length, owners.size);
  return { plugins: items.length, capabilities: owners.size };
}

// At time t the bit specifies the desired pause state, including repeated no-op requests.
const instant = (t) => new Date(Date.UTC(2026, 0, 1, 0, 0, t)).toISOString();
async function checkGate(Gate, scratch) {
  let assertions = 0;
  const steps = 4;
  for (let mask = 0; mask < 2 ** steps; mask++) {
    const files = new VaultFiles(mkdtempSync(path.join(scratch, "gate-")));
    let now = 0;
    let gate = new Gate(files, () => new Date(instant(now)));
    const pausedAt = new Map();
    let previous = false;
    let changedAt = null;
    for (now = 1; now <= steps; now++) {
      const paused = Boolean(mask & (1 << (now - 1)));
      const revision = gate.view().revision;
      await gate.set(paused, revision, new AbortController().signal);
      gate = new Gate(files, () => new Date(instant(now)));
      assert.equal(gate.view().paused, paused);
      assert.equal(gate.view().revision === revision, paused === previous);
      if (paused !== previous) changedAt = now;
      pausedAt.set(now, paused);
      previous = paused;
      for (let slot = 0; slot <= steps + 1; slot++) {
        const expected = !paused && (changedAt === null || slot > changedAt);
        assert.equal(gate.allows(instant(slot)), expected, `admission mask=${mask} now=${now} slot=${slot}`);
        assertions++;
      }
      // All nonempty closed-open windows on 0..5 and all open-ended windows there.
      for (let first = 0; first <= steps + 1; first++) {
        for (let end = first + 1; end <= steps + 2; end++) {
          const until = end === steps + 2 ? null : instant(end);
          const actual = gate.calendarWindows([{ from: instant(first), until }]);
          for (let slot = 0; slot <= steps + 2; slot++) {
            const probe = instant(slot);
            const inWindow = first <= slot && (until === null || slot < end);
            const inPause = pausedAt.get(Math.min(slot, now)) ?? false;
            const memberships = actual.filter((w) => w.from <= probe && (w.until === null || probe < w.until)).length;
            assert.equal(memberships, Number(inWindow && !inPause), `calendar mask=${mask} now=${now} window=${first}..${end} slot=${slot}`);
            assertions++;
          }
        }
      }
    }
  }
  return { histories: 2 ** steps, persistedTransitions: steps * 2 ** steps, slotChecks: assertions };
}

function checkSnapshots(Snapshot, files) {
  const paths = ["a/b", "a/bc", "a/c", "笔记/甲"];
  const prefixes = ["", "a", "a/", "a/b", "a/b/", "b", "笔记/", "无"];
  let orders = 0;
  function visit(order) {
    const rows = order.map((logicalPath) => ({ logicalPath, path: logicalPath, contentHash: "0".repeat(64) }));
    const view = new Snapshot(files, null, { files: rows, commitSeq: 0, collections: [] });
    for (const prefix of prefixes) {
      const expected = order.filter((name) => name.startsWith(prefix));
      assert.deepEqual(view.entries(prefix), expected, `entries order=${JSON.stringify(order)} prefix=${prefix}`);
    }
    orders++;
    for (const name of paths) if (!order.includes(name)) visit([...order, name]);
  }
  visit([]);
  const file = { logicalPath: "same", path: "physical", contentHash: "0".repeat(64) };
  assert.throws(() => new Snapshot(files, null, { files: [file, file], commitSeq: 0, collections: [] }), (e) => e.code === "VERSION_CONFLICT");
  return { orders, prefixChecks: orders * prefixes.length };
}

// Compare each edge of the finite reference graph with the actual SQLite journal.
function checkOccurrences(Journal, scratch) {
  const ids = ["a", "b"];
  const actions = ["claim:a", "claim:b", "settle:a", "settle:b", "reopen"];
  const traces = [[]];
  const seen = new Set(["[]"]);
  let edges = 0;
  for (const trace of traces) {
    for (const action of actions) {
      const files = new VaultFiles(mkdtempSync(path.join(scratch, "journal-")));
      let journal = new Journal(files);
      const rows = new Map();
      try {
        for (const step of [...trace, action]) {
          const [op, id] = step.split(":");
          if (op === "reopen") {
            journal.close();
            journal = new Journal(files);
            continue;
          }
          const row = { occurrenceId: id, plan: { planId: "plan", revision: "r" }, timing: { trigger: "scheduled", scheduledFor: instant(1) }, state: op === "claim" ? "accepted" : "completed", acceptedAt: instant(1), frozenInput: { revision: "r", digest: id }, execution: null, effects: [] };
          if (op === "claim") {
            const fresh = !rows.has(id);
            assert.equal(journal.claim(row), fresh, `claim ${[...trace, action].join(" → ")}`);
            if (fresh) rows.set(id, row);
          } else {
            journal.settle(row);
            if (rows.has(id)) rows.set(id, row);
          }
        }
        for (const id of ids) assert.deepEqual(journal.read(id), rows.get(id) ?? null);
        const stored = [...journal.list()].sort((a, b) => a.occurrenceId.localeCompare(b.occurrenceId));
        assert.deepEqual(stored, [...rows.values()].sort((a, b) => a.occurrenceId.localeCompare(b.occurrenceId)));
        assert.equal(journal.latest("plan"), [...rows.keys()].at(-1) ?? null);
        const key = JSON.stringify([...rows].map(([id, row]) => [id, row.state]));
        if (!seen.has(key)) { seen.add(key); traces.push([...trace, action]); }
        edges++;
      } finally {
        journal.close();
      }
    }
  }
  return { reachableStates: seen.size, edges };
}

// The mutation runs only in a private directory. Imports resolve to the same workspace packages.
async function mutant(scratch, plugin, source, before, after, siblings = []) {
  const dir = mkdtempSync(path.join(scratch, "mutant-"));
  const original = readFileSync(source, "utf8");
  assert.equal(original.split(before).length, 2, `mutant mapping drifted: ${source}`);
  symlinkSync(path.join(root, "plugins", plugin, "node_modules"), path.join(dir, "node_modules"), "junction");
  writeFileSync(path.join(dir, "package.json"), '{"type":"module"}');
  for (const name of siblings) writeFileSync(path.join(dir, name), readFileSync(path.join(path.dirname(source), name)));
  const copy = path.join(dir, path.basename(source));
  writeFileSync(copy, original.replace(before, after));
  return load(copy);
}

const scratch = mkdtempSync(path.join(tmpdir(), "huhu-domain-proof-"));
try {
  const files = new VaultFiles(scratch);
  const items = manifests();
  const taskModules = await taskProofModules(load, root);
  const baseline = async () => ({ owners: checkOwners(items), scheduling: await checkGate(ScheduleGate, scratch), occurrences: checkOccurrences(PeriodicOccurrences, scratch), knowledge: checkSnapshots(KnowledgeSnapshot, files), tasks: await checkTaskInvariants(taskModules, scratch) });
  const result = await baseline();
  const changed = structuredClone(items);
  changed[1].contributes.capabilities.push(changed[0].contributes.capabilities[0]);
  assert.throws(() => checkOwners(changed), (error) => error.code === "NAME_CONFLICT");
  const gate = await mutant(scratch, "automations", gateFile, "slot > this.state.changedAt", "slot >= this.state.changedAt");
  await assert.rejects(checkGate(gate.ScheduleGate, scratch), /admission mask=/);
  const occurrences = await mutant(scratch, "automations", journalFile, "id TEXT NOT NULL UNIQUE", "id TEXT NOT NULL");
  assert.throws(() => checkOccurrences(occurrences.PeriodicOccurrences, scratch), /claim claim:a → claim:a/);
  const notes = await mutant(scratch, "notes", publicationFile, "file.logicalPath.startsWith(prefix)", "file.logicalPath.includes(prefix)", ["normalize-source.ts"]);
  assert.throws(() => checkSnapshots(notes.KnowledgeSnapshot, files), /entries order=/);
  const taskMutants = await checkTaskMutants(load, root, scratch);
  assert.deepEqual(await baseline(), result);
  console.log(JSON.stringify({ ...result, rejectedMutants: ["cross-plugin owner", "admit equal slot", "duplicate occurrence", "substring enumeration"], taskMutants, recheck: "passed" }, null, 2));
} finally {
  rmSync(scratch, { recursive: true, force: true });
  await loader.unregister();
}
