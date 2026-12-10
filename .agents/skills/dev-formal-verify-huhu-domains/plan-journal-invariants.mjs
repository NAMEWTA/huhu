import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import path from "node:path";

const plan = {
  planId: "plan", revision: "revision", managementKind: "user", actionSnapshot: { version: "1" },
  owner: { scope: "vault", vaultId: "vault" }, target: { kind: "task", id: "task" },
};
const at = "2026-01-01T00:00:00.000Z";
const requests = {
  slot: { timing: { trigger: "scheduled", slotKey: at, scheduledFor: at }, principal: ["vault", "scheduler", "automations"] },
  click: { timing: { trigger: "manual", intentId: "20000000-0000-4000-8000-000000000002" }, principal: ["vault", "web", "subject"] },
};
const stages = {
  empty: null, claimed: ["claimed", "waiting"], sending: ["dispatched", "running"],
  accepted: ["acknowledged", "running"], completed: ["acknowledged", "completed"],
};

// The request identities and protocol transitions are specified without SQLite or production predicates.
function* transitions(state) {
  yield { operation: "reopen", next: state };
  for (const name of Object.keys(requests)) {
    const stage = state[name];
    function edge(operation, target, succeeds = true) {
      return { name, operation, succeeds, next: { ...state, [name]: target } };
    }
    yield edge("claim", stage === "empty" ? "claimed" : stage, stage === "empty");
    if (stage === "claimed") yield edge("dispatch", "sending");
    if (stage === "sending" || stage === "accepted") yield edge("accept", "accepted");
    if (stage === "accepted") yield edge("finish", "completed");
    if (stage === "accepted" || stage === "completed") {
      yield edge("wrong-key", stage, false);
      if (name === "click") yield edge("extra-key", stage, false);
      yield edge("stale-dispatch", stage, false);
    }
    if (stage === "completed") yield edge("stale-accepted", stage, false);
  }
}

const hashTuple = (values) => createHash("sha256").update(JSON.stringify(values)).digest("hex");

function effectValues(name, operationRef, state) {
  const refs = name === "slot" ? [operationRef] : [operationRef + "/1", operationRef + "/2"];
  return refs.map((ref) => ({ operationRef: ref, state, safeSummary: state, domainRef: null }));
}

function checkTrace(api, directory, trace) {
  const files = new api.VaultFiles(directory);
  let db = new api.PlanDatabase(files, () => false);
  const claims = {};
  const snapshots = {};
  const label = trace.map(({ operation, name }) => [operation, name].filter(Boolean).join(":")).join(" → ");
  try {
    // Seed only the parent row. All occurrence and effect writes go through the real journal.
    db.write((sql) => sql.exec(`INSERT INTO plans
      (plan_id, revision, management_kind, vault_instance, source_plugin, object_kind, object_id, action_id,
       action_version, owner_scope, intent, state, created_at, search_text, payload)
      VALUES ('plan', 'revision', 'user', 'vault', 'tasks', 'task', 'task', 'tasks.run',
              '1', 'vault', 'enabled', 'scheduled', '${at}', '', '{}')`));
    for (const step of trace) {
      const { operation, name, succeeds } = step;
      // Exercise the outgoing edge with a new connection after its entire committed prefix.
      if (trace.length > 1 && step === trace.at(-1) && operation !== "reopen") {
        db.close();
        db = new api.PlanDatabase(files, () => false);
      }
      if (operation === "reopen") {
        db.close();
        db = new api.PlanDatabase(files, () => false);
        continue;
      }
      const { timing, principal } = requests[name];
      if (operation === "claim") {
        const claimed = db.write((sql) => api.insertOccurrence(sql, plan, { params: { name } }, null, principal, timing, "UTC", Date.parse(at) + 1000));
        assert.equal(!!claimed, succeeds, label);
        if (claimed) claims[name] = claimed;
        continue;
      }
      const current = db.read((sql) => api.journalEntry(sql, claims[name].occurrenceId)).occurrence;
      const result = db.write((sql) => {
        if (operation === "dispatch") {
          const sent = { ...current, actualAt: at, phase: "dispatched", state: "running" };
          snapshots[name] = { sent };
          return api.updateOccurrence(sql, current, sent);
        }
        const before = operation === "stale-dispatch" ? snapshots[name].sent : operation === "stale-accepted" ? snapshots[name].accepted : current;
        const state = operation === "accept" || operation === "stale-accepted" ? "accepted" : "completed";
        const values = effectValues(name, before.operationRef, state);
        if (operation === "wrong-key") values[0].operationRef += "/wrong";
        if (operation === "extra-key") values.push({ ...values[0], operationRef: before.operationRef + "/3" });
        const receipt = name === "slot" ? values[0] : {
          state, safeSummary: state, operationRef: before.operationRef, domainRef: null,
          effects: state === "completed" ? values.reverse() : values,
        };
        return api.acknowledgeOccurrence(sql, before, api.actionReceiptSchema.parse(receipt), 0);
      });
      assert.equal(result, succeeds, label);
      if (operation === "accept") snapshots[name].accepted = db.read((sql) => api.journalEntry(sql, current.occurrenceId)).occurrence;
    }
    const expectedRows = [];
    db.read((sql) => {
      for (const [name, stage] of Object.entries(trace.at(-1).next)) {
        if (stage === "empty") continue;
        const { occurrenceId, frozenInputRef } = claims[name];
        const { timing, principal } = requests[name];
        const operationRef = name === "slot" ? "occ-" + occurrenceId : "manual-" + hashTuple([principal, timing.intentId]);
        const [phase, state] = stages[stage];
        const occurrence = {
          occurrenceId, plan: { planId: plan.planId, revision: plan.revision }, actionVersion: "1", definitionVersion: null,
          timing, createdBy: principal, effectiveZone: "UTC", actualAt: stage === "claimed" ? null : at,
          phase, state, reason: null, operationRef, frozenInputRef,
        };
        const frozen = { owner: plan.owner, target: plan.target, params: { name }, commandRevision: null };
        assert.deepEqual(api.journalEntry(sql, occurrenceId), { occurrence, frozen }, label);
        const effects = phase === "acknowledged" ? effectValues(name, operationRef, stage).map((value) => ({
          ...value, occurrenceId, effectId: hashTuple([occurrenceId, value.operationRef]),
        })).sort((a, b) => a.effectId.localeCompare(b.effectId)) : [];
        assert.deepEqual(api.readPlanOccurrence(sql, occurrenceId), { occurrence, effects }, label);
        expectedRows.unshift(occurrence); // The manual request is one second later, regardless of claim order.
      }
      const history = api.readHistoryPage(sql, { instance: "vault" }, plan.planId, undefined, 8);
      assert.deepEqual(history, { occurrences: expectedRows, next: null }, label);
      const latest = expectedRows[0];
      const latestAt = latest?.timing.trigger === "manual" ? new Date(Date.parse(at) + 1000).toISOString() : at;
      assert.deepEqual(api.latestPlanOccurrence(sql, plan.planId), latest ? { occurrenceId: latest.occurrenceId, state: latest.state, at: latestAt } : null, label);
    });
  } finally {
    db.close();
  }
}

export function checkPlanJournal(api, scratch) {
  const start = { slot: "empty", click: "empty" };
  const queue = [{ state: start, trace: [] }];
  const seen = new Set([JSON.stringify(start)]);
  let edges = 0;
  for (const { state, trace } of queue) {
    for (const step of transitions(state)) {
      const extension = [...trace, step];
      const directory = mkdtempSync(path.join(scratch, "journal-"));
      try {
        checkTrace(api, directory, extension);
      } finally {
        rmSync(directory, { recursive: true, force: true });
      }
      const key = JSON.stringify(step.next);
      if (!seen.has(key)) {
        seen.add(key);
        queue.push({ state: step.next, trace: extension });
      }
      edges++;
    }
  }
  assert.equal(seen.size, 25);
  return { reachableStates: seen.size, edges };
}
