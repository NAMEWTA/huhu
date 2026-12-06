import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import path from "node:path";

const at = "2026-11-10T12:00:00.000Z";
const future = "2026-11-11T12:00:00.000Z";
const origin = { kind: "desktop" };
const vaultId = "proof-vault";
const machineId = "proof-machine";
const stop = new Error("simulated process cut after persistence");
const writable = (fields) => ({ type: "human", body: "work", folderId: null, tags: [], due: null, execution: null, prerequisiteIds: [], ...fields });
const names = ["A", "B", "C"];
const ids = names.map((name) => `task-${name.toLowerCase().repeat(26)}`);
const arcs = names.flatMap((before, a) => names.flatMap((after, b) => (a === b ? [] : [[before, after]])));
const permutations = ["ABC", "ACB", "BAC", "BCA", "CAB", "CBA"];
const ordered = (edges) => edges.map((edge) => edge.join(":")).sort();
const acyclic = (edges) => permutations.some((order) => edges.every(([a, b]) => order.indexOf(a) < order.indexOf(b)));
const id = (name) => ids[names.indexOf(name)];

async function fixture(scratch, label, use) {
  const root = mkdtempSync(path.join(scratch, `${label}-`));
  try {
    mkdirSync(path.join(root, ".huhu"));
    return await use(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

function openVault({ VaultFiles, OperationLog, SemanticRepository, SystemDeletion, TasksService }, root, options = {}) {
  const files = new VaultFiles(root);
  const operations = new OperationLog(files, path.join(root, ".huhu", "operations"));
  const repo = new SemanticRepository(files, operations);
  const now = () => new Date(at);
  const deletion = new SystemDeletion(files, options.trash ?? (async ({ path: file }) => {
    renameSync(files.abs(file), path.join(root, ".huhu", "trashed.md"));
    return true;
  }));
  const tasks = new TasksService({ files, repo, deletion, now, zone: () => "UTC", pathKind: () => null, publish: () => {} });
  return { files, repo, operations, tasks, now };
}

function edit(tasks, [before, after], action, expectedGraphVersion = tasks.dependencyGraph().graphVersion) {
  return tasks.editDependency({ beforeId: id(before), afterId: id(after), expectedGraphVersion }, action);
}

function assertGraph({ repo, tasks }, label, { pendingReferences = false } = {}) {
  const rows = repo.list("task");
  const byId = new Map(rows.map(({ id, data }) => [id, data["prerequisiteIds"]]));
  const expected = [];
  for (const [after, beforeIds] of byId) {
    for (const before of beforeIds) {
      if (byId.has(before)) expected.push([before, after]);
      else assert(pendingReferences, `${label}: orphaned reference ${before} → ${after}`);
    }
  }
  const { edges } = tasks.dependencyGraph();
  assert.deepEqual(ordered(edges), ordered(expected), `${label}: graph must match the live endpoints`);
  const completed = new Set();
  const active = new Set();
  function visit(taskId) {
    assert(!active.has(taskId), `${label}: cyclic live graph at ${taskId}`);
    if (completed.has(taskId) || !byId.has(taskId)) return;
    active.add(taskId);
    for (const before of byId.get(taskId)) visit(before);
    active.delete(taskId);
    completed.add(taskId);
  }
  for (const taskId of byId.keys()) visit(taskId);
  return rows;
}

async function seedGraph(vault) {
  for (const name of names) await vault.tasks.create(writable({ title: name }), origin, id(name));
  return vault;
}

async function checkGraphTransitions(modules, scratch) {
  const histories = [{ edges: [], trace: [] }];
  const seen = new Set([""]);
  let transitions = 0;
  for (const { edges, trace } of histories) {
    await fixture(scratch, "graph", async (root) => {
      let vault = await seedGraph(openVault(modules, root));
      for (const edge of trace) await edit(vault.tasks, edge, "add");
      for (const action of ["add", "remove"]) {
        for (const edge of [...arcs, ...names.map((name) => [name, name])]) {
          const label = `T2 ${ordered(edges)} ${action} ${edge.join("→")}`;
          const present = edges.some(([a, b]) => a === edge[0] && b === edge[1]);
          const next = action === "add" ? (present ? edges : [...edges, edge]) : edges.filter(([a, b]) => a !== edge[0] || b !== edge[1]);
          const legal = acyclic(next);
          if (legal) {
            const result = await edit(vault.tasks, edge, action);
            assert.equal(result.changed, action === "add" ? !present : present, label);
            const key = ordered(next).join(",");
            if (action === "add" && !seen.has(key)) {
              seen.add(key);
              histories.push({ edges: next, trace: [...trace, edge] });
            }
          } else {
            await assert.rejects(edit(vault.tasks, edge, action), (error) => error.code === "INVALID_INPUT" && !!error.details?.cycle, `${label}: cycle write must be rejected`);
          }
          vault = openVault(modules, root);
          assertGraph(vault, label);
          const actual = vault.tasks.dependencyGraph().edges.map(([a, b]) => [names[ids.indexOf(a)], names[ids.indexOf(b)]]);
          assert.deepEqual(ordered(actual), ordered(legal ? next : edges), label);
          if (present && action === "remove") await edit(vault.tasks, edge, "add");
          if (!present && action === "add" && legal) await edit(vault.tasks, edge, "remove");
          transitions++;
        }
      }
    });
  }
  assert.equal(seen.size, 25);
  return { reachableGraphs: seen.size, transitions };
}

async function checkOppositeWrites(modules, scratch) {
  for (const first of [["A", "B"], ["B", "A"]]) {
    await fixture(scratch, "opposites", async (root) => {
      const original = await seedGraph(openVault(modules, root));
      const other = openVault(modules, root);
      const reverse = [...first].reverse();
      const version = original.tasks.dependencyGraph().graphVersion;
      const results = await Promise.allSettled([edit(original.tasks, first, "add", version), edit(other.tasks, reverse, "add", version)]);
      assert.equal(results[0].value?.changed, true);
      assert.equal(results[1].reason?.code, "VERSION_CONFLICT");
      assertGraph(other, "T2 opposite concurrent requests");
      assert.deepEqual(other.tasks.dependencyGraph().edges, [[id(first[0]), id(first[1])]]);
      await assert.rejects(edit(other.tasks, reverse, "add"), (error) => error.code === "INVALID_INPUT" && !!error.details?.cycle, `T2 ${first.join("→")} then ${reverse.join("→")}: cycle write must be rejected`);
      await assert.rejects(other.tasks.editDependency({ beforeId: "task-missing", afterId: id("C"), expectedGraphVersion: other.tasks.dependencyGraph().graphVersion }, "add"), { code: "INVALID_INPUT" });
    });
  }
  return 2;
}

async function checkVaultWriter({ Vault }, scratch) {
  return fixture(scratch, "writer", async (root) => {
    const writer = await Vault.open(root, { create: true });
    try {
      await assert.rejects(Vault.open(root), { code: "READ_ONLY_VAULT" });
      const reader = await Vault.open(root, { readOnly: true });
      try {
        await assert.rejects(reader.files.write("probe", Buffer.from("proof")), { code: "READ_ONLY_VAULT" });
      } finally {
        await reader.close();
      }
    } finally {
      await writer.close();
    }
    const reopened = await Vault.open(root);
    await reopened.close();
    return 3;
  });
}

// Stop the old scope after a real durable write. Reopen the same directory so
// OperationLog sees the original inode identities and runs its actual recovery.
function observeOperation(vault, boundary, interrupted) {
  const { operations } = vault;
  const save = operations.save.bind(operations);
  const run = operations.run.bind(operations);
  const rollback = operations.rollbackReserved.bind(operations);
  operations.save = (record) => {
    save(record);
    boundary(record.state);
  };
  operations.run = (opId, kind, steps, hooks) => run(opId, kind, steps, {
    ...hooks,
    afterPublish(index) {
      hooks?.afterPublish?.(index);
      boundary("published");
    },
  });
  operations.rollbackReserved = (record) => {
    if (interrupted()) throw stop;
    return rollback(record);
  };
}

async function checkGraphRecovery(modules, scratch) {
  const counts = {};
  for (const kind of ["chain", "copy"]) {
    const run = (cut) => fixture(scratch, kind, async (root) => {
      const vault = openVault(modules, root);
      const { tasks } = vault;
      const { folder } = await tasks.folders.create({ name: "source", parentId: null });
      const first = await tasks.create(writable({ title: "Z prerequisite", folderId: folder.id }), origin);
      const second = await tasks.create(writable({ title: "A dependent", folderId: folder.id, prerequisiteIds: kind === "copy" ? [first.id] : [] }), origin);
      const third = await tasks.create(writable({ title: "M terminal", folderId: folder.id, prerequisiteIds: kind === "copy" ? [second.id] : [] }), origin);
      let boundaries = 0;
      let committed = false;
      observeOperation(vault, (type) => {
        boundaries++;
        committed ||= type === "committed";
        assertGraph(vault, `T2 ${kind} ${type}`);
        if (boundaries === cut) throw stop;
      }, () => boundaries === cut);
      const call = kind === "chain"
        ? tasks.batch.chain({ tasks: [first, second, third].map(({ id, version }) => ({ id, expectedVersion: version })) })
        : tasks.batch.copy({ folderId: folder.id }, origin, () => {});
      if (cut === null) await call;
      else await assert.rejects(call, (error) => error === stop);
      const reopened = openVault(modules, root);
      const recovered = reopened.operations.recover();
      assert.deepEqual(recovered.map(({ state }) => state), committed ? [] : ["rolled_back"], `T2 ${kind} recovery at ${cut}`);
      const rows = assertGraph(reopened, `T2 ${kind} reopen at ${cut}`);
      assert.equal(rows.length, kind === "copy" && committed ? 6 : 3);
      assert.equal(reopened.tasks.dependencyGraph().edges.length, kind === "copy" ? (committed ? 4 : 2) : (committed ? 2 : 0));
      return boundaries;
    });
    const count = await run(null);
    for (let cut = 1; cut <= count; cut++) assert.equal(await run(cut), cut);
    counts[kind] = count;
  }
  return counts;
}

async function checkSingleEditRecovery(modules, scratch) {
  return fixture(scratch, "edit-cut", async (root) => {
    const vault = await seedGraph(openVault(modules, root));
    const { files, tasks } = vault;
    const expectedGraphVersion = tasks.dependencyGraph().graphVersion;
    const edge = { beforeId: id("A"), afterId: id("B"), expectedGraphVersion };
    await assert.rejects(tasks.editDependency(edge, "add", () => { throw stop; }), (error) => error === stop);
    assert.deepEqual(tasks.dependencyGraph().edges, []);
    const write = files.write.bind(files);
    files.write = async (...args) => {
      await write(...args);
      throw stop;
    };
    await assert.rejects(tasks.editDependency(edge, "add"), (error) => error === stop);
    const reopened = openVault(modules, root);
    assertGraph(reopened, "T2 edit after publish and before ACK");
    const current = reopened.tasks.dependencyGraph();
    assert.deepEqual(current.edges, [[id("A"), id("B")]]);
    await assert.rejects(reopened.tasks.editDependency(edge, "add"), { code: "VERSION_CONFLICT" });
    assert.deepEqual(await reopened.tasks.editDependency({ ...edge, expectedGraphVersion: current.graphVersion }, "add"), { graphVersion: current.graphVersion, changed: false });
    return 2;
  });
}

async function checkDeletionRecovery(modules, scratch) {
  const run = (cut) => fixture(scratch, "delete-cut", async (root) => {
    let boundaries = 0;
    let trashCalls = 0;
    const trash = async ({ path: file }) => {
      trashCalls++;
      renameSync(path.join(root, file), path.join(root, ".huhu", "trashed.md"));
      boundary();
      return true;
    };
    const vault = openVault(modules, root, { trash });
    const { tasks, files } = vault;
    const before = await tasks.create(writable({ title: "before" }), origin);
    const after = await tasks.create(writable({ title: "after", prerequisiteIds: [before.id] }), origin);
    function boundary() {
      boundaries++;
      const rows = assertGraph(vault, `T2 delete boundary ${boundaries}`, { pendingReferences: true });
      if (!rows.some(({ id }) => id === before.id) && tasks.read(after.id).prerequisiteIds.length) {
        assert.deepEqual(tasks.read(after.id).prerequisiteIds, [before.id]);
        assert(tasks.read(after.id).recoveryProblem, "T2 delete: missing prerequisite must be frozen until verified");
      }
      if (boundaries === cut) throw stop;
    }
    const write = files.write.bind(files);
    files.write = async (...args) => {
      if (boundaries === cut) throw stop;
      const written = await write(...args);
      boundary();
      return written;
    };
    observeOperation(vault, boundary, () => boundaries === cut);
    const owner = "desktop";
    const call = tasks.removal.batch({ tasks: [{ id: before.id, expectedVersion: before.version }] }, { owner });
    if (cut === null) await call;
    else await assert.rejects(call, (error) => error === stop);
    const reopened = openVault(modules, root, { trash: async (entry) => {
      trashCalls++;
      renameSync(path.join(root, entry.path), path.join(root, ".huhu", "trashed.md"));
      return true;
    } });
    reopened.operations.recover();
    const [entry] = reopened.tasks.removal.list(owner);
    const verifiedRemovedIds = !reopened.files.exists(before.path) && entry.items[0].result?.status !== "removed" ? [before.id] : [];
    const result = await reopened.tasks.removal.resume({ operationId: entry.operationId, verifiedRemovedIds }, { owner });
    assert.equal(result.state, "complete", `T2 delete resume at ${cut}`);
    assert.equal(trashCalls, 1);
    assert.deepEqual(reopened.tasks.read(after.id).prerequisiteIds, []);
    assertGraph(reopened, `T2 delete resume at ${cut}`);
    return boundaries;
  });
  const count = await run(null);
  for (let cut = 1; cut <= count; cut++) assert.equal(await run(cut), cut);
  return count;
}

const execution = { spaceId: "proof-space", provider: "codex", model: null, effort: null, fast: false };
const signal = new AbortController().signal;

async function seedDispatch(vault) {
  const { tasks } = vault;
  const a = await tasks.create(writable({ title: "Prerequisite" }), origin);
  await tasks.setStatus(a.id, "completed", a.version);
  const b = await tasks.create(writable({ title: "Agent task", type: "agent", execution, prerequisiteIds: [a.id], startAt: at }), origin);
  const input = { taskId: b.id, dispatchId: "proof-dispatch", expectedVersion: b.version, inputRevision: b.inputRevision, inputHash: b.inputHash };
  return { a, b, input };
}

function readBinding(work) {
  return {
    vaultId, taskId: work.snapshot.taskId, dispatchId: work.dispatchId, runId: work.runId, attempt: work.attempt,
    sessionBinding: { machineId, coreId: "proof-core", coreAddress: "proof-address", sessionId: "proof-session", processGeneration: "proof-generation", provider: "codex", nativeSessionId: null },
  };
}

function transport() {
  return { delivery: null, sends: 0, requests: 0, inspections: 0, ready: async () => "ready", configurationValid: true, evidenceVisible: true };
}

function openDispatch(modules, root, external, { afterAdmission, beforeSend, scheduleAllows = () => true } = {}) {
  const vault = openVault(modules, root);
  const files = new modules.VaultFiles(path.join(root, ".huhu"));
  const store = new modules.DispatchStore(files, vaultId, machineId);
  const receipts = new modules.TaskReceiptInbox(files, vault.now, () => {});
  const errors = [];
  const executor = {
    ready: external.ready,
    async dispatch(work) {
      external.requests++;
      const execution = readBinding(work);
      await beforeSend?.();
      const detail = dispatch.finalAdmission(execution);
      if (detail) return { state: "blocked", detail };
      external.sends++;
      external.delivery = execution;
      return (await afterAdmission?.()) ?? { state: "accepted", execution };
    },
    async inspect() {
      external.inspections++;
      if (!external.evidenceVisible) return "unknown";
      return external.delivery ? { state: "accepted", execution: external.delivery } : "not_sent";
    },
  };
  const replies = new modules.TaskNativeReplies(files, vault.tasks, receipts, vault.now, executor);
  const dispatch = new modules.TaskDispatch(vault.tasks, store, receipts, replies, vault.now, machineId, executor, (error) => errors.push(error), undefined, undefined, scheduleAllows, () => external.configurationValid ? undefined : "configuration invalidated");
  // Drive recovery ticks explicitly so file notifications cannot race a cut.
  store.watch(undefined);
  receipts.watch(undefined);
  replies.watch(undefined);
  return { ...vault, stateFiles: files, store, dispatch, errors };
}

function stopAfterWrite(files, matches, onCut) {
  const write = files.write.bind(files);
  let reached = false;
  files.write = async (file, bytes, options) => {
    const result = await write(file, bytes, options);
    if (!reached && matches(file, bytes)) {
      reached = true;
      onCut();
      throw stop;
    }
    return result;
  };
  return () => reached;
}

async function assertDispatchAllowed(vault, input, source) {
  const { dispatch } = vault;
  if (source.kind === "automation") return dispatch.acceptRule(input, source);
  return dispatch.accept(input, source);
}

async function checkAdmission(modules, scratch) {
  const sources = [origin, { kind: "tool", owner: "a".repeat(64) }, { kind: "automation", ruleId: "rule-proof", ruleVersion: "r", occurrenceId: "inv-proof" }];
  const stages = ["before-accept", "pending", "claimed-reopen", "final-admission"];
  let checked = 0;
  for (const source of sources) {
    for (const blocker of ["prerequisite", "startAt", "configuration"]) {
      for (const stage of stages) {
        await fixture(scratch, `admission-${stage}`, async (root) => {
          const external = transport();
          let seed;
          const invalidate = async () => {
            const { a, b } = seed;
            const { tasks } = current;
            if (blocker === "prerequisite") await tasks.setStatus(a.id, "open", tasks.read(a.id).version);
            if (blocker === "startAt") await tasks.update(b.id, tasks.read(b.id).version, { startAt: future });
            if (blocker === "configuration") external.configurationValid = false;
          };
          let current = openDispatch(modules, root, external, { beforeSend: stage === "final-admission" ? invalidate : undefined });
          try {
            seed = await seedDispatch(current);
            const { input } = seed;
            const label = `T3 ${source.kind} ${blocker} ${stage}`;
            if (stage === "before-accept") {
              await invalidate();
              await assert.rejects(assertDispatchAllowed(current, input, source), (error) => error.details?.reason === "task_unavailable", label);
            } else {
              await assertDispatchAllowed(current, input, source);
              if (stage === "pending") await invalidate();
              if (stage === "claimed-reopen") {
                const claimed = stopAfterWrite(current.stateFiles, (file, bytes) => dispatchState(file, bytes) === "claimed", () => {});
                await current.dispatch.check();
                await current.dispatch.close();
                assert(claimed(), label);
                current = openDispatch(modules, root, external);
                assert.equal(current.dispatch.read(input).state, "claimed", label);
                await invalidate();
              }
              await current.dispatch.check();
              assert.equal(current.dispatch.read(input).state, "blocked", label);
            }
            assert.equal(external.sends, 0, label);
            assert.equal(external.requests, Number(stage === "final-admission"), label);
            assert.deepEqual(current.errors, [], label);
            checked++;
          } finally {
            await current.dispatch.close();
          }
        });
      }
    }
  }
  return checked;
}

function dispatchState(file, bytes) {
  return file.startsWith("tasks/dispatches/") ? JSON.parse(bytes.toString()).receipt.state : null;
}

const resultText = "Proof result delivered once";
const cutByFile = {
  key: (file) => file.endsWith(".key"),
  pending: (file, bytes) => dispatchState(file, bytes) === "pending",
  claimed: (file, bytes) => dispatchState(file, bytes) === "claimed",
  sending: (file, bytes) => dispatchState(file, bytes) === "sending",
  unknown: (file, bytes) => dispatchState(file, bytes) === "unknown",
  running: (file, bytes) => dispatchState(file, bytes) === "running",
  "inbox-pending": (file, bytes) => file.startsWith("tasks/receipts/") && JSON.parse(bytes.toString()).status === "pending",
  "inbox-delivered": (file, bytes) => file.startsWith("tasks/receipts/") && JSON.parse(bytes.toString()).status === "delivered",
  "task-link": (file, bytes) => file.startsWith("Tasks/") && bytes.toString().includes("-dispatched"),
  "task-result": (file, bytes) => file.startsWith("Tasks/") && bytes.toString().includes(resultText),
};

async function checkDispatchCut(modules, scratch, cut) {
  await fixture(scratch, `dispatch-${cut}`, async (root) => {
    const external = transport();
    const label = `T3 ${cut}`;
    let reached = false;
    let closing;
    const onCut = () => {
      reached = true;
      closing = current.dispatch.close();
    };
    let current = openDispatch(modules, root, external, { afterAdmission: () => {
      if (cut === "provider-accepted") onCut();
      if (cut === "unknown") return "unknown";
    } });
    const failUnlessCut = (error) => { if (error !== stop) throw error; };
    try {
      const { b, input } = await seedDispatch(current);
      if (cut !== "provider-accepted") {
        stopAfterWrite(cut.startsWith("task-") ? current.files : current.stateFiles, cutByFile[cut], onCut);
      }
      const initial = await Promise.all([current.dispatch.accept(input, origin), current.dispatch.accept(input, origin)]).catch((error) => {
        failUnlessCut(error);
        return [];
      });
      if (initial.length) assert.deepEqual(initial[0], initial[1], `${label} concurrent duplicate acceptance`);
      await current.dispatch.check();
      const result = () => ({ version: 1, kind: "result", receiptId: "proof-receipt", execution: external.delivery, payload: { message: resultText } });
      if (cut.startsWith("inbox-") || cut === "task-result") {
        assert(external.delivery, label);
        await current.dispatch.consumeReceipt(result(), signal).catch(failUnlessCut);
        await current.dispatch.check();
      }
      assert(reached, `${label} boundary was not reached`);
      await closing;
      const identityBeforeReopen = current.store.read(modules.eventIdOf(input.dispatchId))?.record.receipt;
      current = openDispatch(modules, root, external);
      await current.dispatch.accept(input, origin);
      if (cut === "provider-accepted" || cut === "unknown") {
        external.evidenceVisible = false;
        await current.dispatch.check();
        assert.equal(external.sends, 1, `${label}: same dispatchId delivered more than once`);
        assert.equal(current.dispatch.read(input).state, "unknown", label);
        await assert.rejects(current.dispatch.consumeReceipt(result(), signal), { code: "RUN_UNKNOWN" });
        external.evidenceVisible = true;
      }
      for (let tick = 0; tick < 3; tick++) await current.dispatch.check();
      assert.equal(external.sends, 1, `${label}: same dispatchId delivered more than once or never delivered`);
      assert.equal(external.requests, 1, `${label}: re-entered the send path after possible delivery`);
      if (["sending", "unknown", "provider-accepted"].includes(cut)) assert(external.inspections > 0, `${label}: no inspection after reopening`);
      const receipt = current.dispatch.read(input);
      assert.equal(receipt.state, "running", label);
      if (identityBeforeReopen) assert.equal(receipt.runId, identityBeforeReopen.runId, label);
      assert.equal((await current.dispatch.accept(input, origin)).runId, receipt.runId);
      await assert.rejects(current.dispatch.accept({ ...input, expectedVersion: "changed-request" }, origin), { code: "IDEMPOTENCY_MISMATCH" });
      await assert.rejects(current.dispatch.consumeReceipt({ ...result(), receiptId: "proof-wrong-run", execution: { ...external.delivery, runId: "run-incorrect" } }, signal), { code: "INVALID_INPUT" });
      const ack1 = await current.dispatch.consumeReceipt(result(), signal);
      const ack2 = await current.dispatch.consumeReceipt(result(), signal);
      assert.deepEqual(ack1, ack2, `${label} duplicate receipt ACK`);
      await assert.rejects(current.dispatch.consumeReceipt({ ...result(), payload: { message: "conflicting duplicate" } }, signal), { code: "INVALID_INPUT" });
      await current.dispatch.check();
      await current.dispatch.check();
      const comments = current.tasks.read(b.id).comments;
      assert.equal(comments.filter(({ event }) => event === "dispatched").length, 1, label);
      assert.equal(comments.filter(({ body }) => body === resultText).length, 1, label);
      assert.deepEqual(current.errors, [], label);
    } finally {
      await current.dispatch.close();
    }
  });
}

function openScan(modules, root, external, now) {
  const vault = openDispatch(modules, root, external, { scheduleAllows: (_source) => external.configurationValid });
  const { tasks, dispatch, repo } = vault;
  dispatch.wakeAfterReceipt = () => {};
  const query = {
    listAll: (at) => tasks.list({}, at),
    snapshot: (id) => tasks.read(id),
    withGraph: (read) => tasks.dependencies.withWrite(read),
    summaries: (inputs) => dispatch.summaries(inputs),
    agentDispatchBlocker: modules.agentDispatchBlocker,
  };
  const rules = new modules.AutomationsService({
    repo, taskQuery: () => query, now, zone: () => "UTC", spaceState: () => ({ state: "ok" }), cliAvailable: () => true, holds: () => false, publish: () => {},
  });
  const scans = new modules.TaskAutomationRuns(vault.stateFiles, tasks, dispatch, () => () => external.configurationValid);
  scans.enable(signal);
  return { ...vault, rules, scans };
}

async function checkScanCut(modules, scratch, cut, revoke) {
  await fixture(scratch, `scan-${cut}`, async (root) => {
    const now = () => new Date(at);
    const external = { ...transport(), ready: async () => "busy" };
    let current = openScan(modules, root, external, now);
    try {
      const { a, b } = await seedDispatch(current);
      const occurrence = {
        occurrenceId: "occ-proof", operationRef: "occ-proof",
        plan: { planId: "rule-proof", revision: "proof-revision" },
        actionVersion: "1", definitionVersion: null, createdBy: [vaultId, "scheduler", "automations"],
        timing: { trigger: "scheduled", scheduledFor: at, slotKey: at },
        actualAt: at, effectiveZone: "UTC", frozenInputRef: "proof-input", phase: "dispatched", state: "running", reason: null,
      };
      const freeze = () => current.rules.withTaskScanSelection(
        { body: "", data: { action: { kind: "agent", input: { source: "tasks", tags: [], maxConcurrent: 1, includeUnscheduled: true } } } },
        ({ candidates }) => ({
          kind: "scan", instructions: "", maxConcurrent: 1, skipped: [],
          candidates: candidates.map(({ task }) => ({ taskId: task.id, expectedVersion: task.version, inputRevision: task.inputRevision, inputHash: task.inputHash })),
        }),
      );
      let accepted;
      const reached = stopAfterWrite(current.stateFiles, (file, bytes) => {
        if (cut === "task-pending") return dispatchState(file, bytes) === "pending";
        if (!file.includes("/task-automation/")) return false;
        const row = JSON.parse(bytes.toString());
        accepted = row.receipts.find(({ taskId }) => taskId === b.id);
        if (cut === "frozen") return row.pending && !accepted;
        if (cut === "item-accepted") return row.pending && !!accepted;
        return !row.pending;
      }, () => {});
      await assert.rejects(current.scans.submit({ occurrence, signal, assertAdmissible() {} }, freeze), (error) => error === stop, `T3 scan cut ${cut}`);
      assert(reached(), `T3 scan ${cut} boundary was not reached`);
      await current.scans.close();
      await current.dispatch.close();
      external.ready = async () => "ready";
      current = openScan(modules, root, external, now);
      if (revoke) await current.tasks.setStatus(a.id, "open", current.tasks.read(a.id).version);
      await current.scans.resume();
      const row = current.scans.read(occurrence.operationRef);
      const recovered = row.executions.find(({ receipt }) => receipt.taskId === b.id);
      if (accepted) assert.equal(recovered?.receipt.dispatchId, accepted.dispatchId);
      if (revoke) assert(row.skipped.some(({ taskId }) => taskId === b.id));
      else assert(recovered);
      await current.dispatch.check();
      await current.dispatch.check();
      assert.equal(external.sends, Number(!revoke), `T3 scan recovery ${cut}`);
      if (!revoke) assert.equal(external.delivery.runId, recovered.receipt.runId);
      assert.deepEqual(current.errors, []);
    } finally {
      await current.scans.close();
      await current.dispatch.close();
    }
  });
}

export async function taskProofModules(load, root, source = path.join(root, "plugins/tasks/src")) {
  const entries = [
    path.join(root, "packages/vault/src/index.ts"),
    ...["service", "dispatch", "dispatch-store", "receipt-inbox", "native-replies"].map((module) => path.join(source, `engine/${module}.ts`)),
    path.join(root, "plugins/automations/src/engine/service.ts"),
    path.join(source, "engine/automation-runs.ts"),
  ];
  return Object.assign({}, ...await Promise.all(entries.map(load)));
}

export async function checkTaskInvariants(modules, scratch) {
  const deliveries = ["key", "pending", "claimed", "sending", "provider-accepted", "unknown", "running", "task-link", "inbox-pending", "task-result", "inbox-delivered"];
  const scans = ["frozen", "task-pending", "item-accepted", "finished"];
  const graph = await checkGraphTransitions(modules, scratch);
  const writerChecks = await checkVaultWriter(modules, scratch);
  const conflictingPairs = await checkOppositeWrites(modules, scratch);
  const singleEditCuts = await checkSingleEditRecovery(modules, scratch);
  const operationCuts = await checkGraphRecovery(modules, scratch);
  const deletionCuts = await checkDeletionRecovery(modules, scratch);
  const admissionCases = await checkAdmission(modules, scratch);
  for (const cut of deliveries) await checkDispatchCut(modules, scratch, cut);
  for (const cut of scans) await checkScanCut(modules, scratch, cut, false);
  await checkScanCut(modules, scratch, "frozen", true);
  return {
    T2: { ...graph, writerChecks, conflictingPairs, singleEditCuts, operationCuts, deletionCuts },
    T3: { admissionCases, dispatchAndReceiptCuts: deliveries.length, scanCuts: scans.length, scanRevocations: 1 },
  };
}

export async function checkTaskMutants(load, root, scratch) {
  const variants = [
    {
      name: "T2 reject reverse edge",
      file: "engine/task-dependencies.ts",
      before: "if (cycle) throw new HuhuError",
      after: "if (false && cycle) throw new HuhuError",
      check: (modules) => checkOppositeWrites(modules, scratch),
      failure: /T2 A→B then B→A: cycle write must be rejected/,
    },
    {
      name: "T3 recheck at executor admission",
      file: "engine/dispatch.ts",
      before: "if (issue) return issue.detail ??",
      after: "if (false && issue) return issue.detail ??",
      check: (modules) => checkAdmission(modules, scratch),
      failure: /T3 desktop prerequisite final-admission/,
    },
    {
      name: "T3 inspect uncertain dispatch instead of resending",
      file: "engine/dispatch.ts",
      before: "() => executor.inspect(work, signal)",
      after: "() => executor.dispatch(work, signal)",
      check: (modules) => checkDispatchCut(modules, scratch, "provider-accepted"),
      failure: /same dispatchId delivered more than once/,
    },
  ];
  const rejected = [];
  for (const { name, file, before, after, check, failure } of variants) {
    const isolated = mkdtempSync(path.join(scratch, "task-mutant-"));
    try {
      const source = path.join(isolated, "src");
      cpSync(path.join(root, "plugins/tasks/src"), source, { recursive: true });
      symlinkSync(path.join(root, "plugins/tasks/node_modules"), path.join(isolated, "node_modules"), "junction");
      writeFileSync(path.join(isolated, "package.json"), '{"type":"module"}');
      const target = path.join(source, file);
      const production = readFileSync(target, "utf8");
      assert.equal(production.split(before).length, 2, `mutant mapping drifted: ${file}`);
      writeFileSync(target, production.replace(before, after));
      const modules = await taskProofModules(load, root, source);
      await assert.rejects(check(modules), (error) => {
        if (error.code !== "ERR_ASSERTION" || !failure.test(error.message)) return false;
        rejected.push({ name, failure: error.message });
        return true;
      });
    } finally {
      rmSync(isolated, { recursive: true, force: true });
    }
  }
  return rejected;
}
