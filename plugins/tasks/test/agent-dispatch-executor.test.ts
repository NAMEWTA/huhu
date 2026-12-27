import { createHash } from "node:crypto";
import type { HuhuApi } from "@huhu/kernel";
import { expect, test, vi } from "vitest";
import { createAgentDispatchExecutor } from "../src/engine/agent-dispatch-executor.js";
import { fingerprint } from "../src/engine/dispatch-store.js";
import { sameStop, type TaskDispatchWork } from "../src/engine/dispatch.js";

test("the bound input uses the frozen body and requires a matching provider ACK", async () => {
  const call = vi.fn<HuhuApi["call"]>();
  const executor = createAgentDispatchExecutor({ vault: { vaultId: "vault-fixture" }, call }, "machine-fixture");
  const snapshot: TaskDispatchWork["snapshot"] = {
    taskId: "task-fixture",
    expectedVersion: "before",
    taskVersion: "before",
    inputRevision: 1,
    inputHash: "a".repeat(16),
    body: "Frozen body\r\nSecond line",
    references: ["Notes/"],
    execution: { spaceId: "original-space", provider: "claude", model: "opus", effort: "high", fast: true },
    source: {
      kind: "automation",
      ruleId: "rule-fixture",
      ruleVersion: "v1",
      occurrenceId: "once",
      instructions: "Frozen supplement\r\nNext line",
    },
  };
  const work: TaskDispatchWork = {
    eventId: "event-fixture",
    dispatchId: "dispatch-fixture",
    runId: "run-fixture",
    attempt: 1,
    snapshot,
    snapshotHash: fingerprint(snapshot),
    agentTarget: {
      mode: "new",
      spaceId: "original-space",
      spaceRevision: 3,
      provider: "claude",
      model: "opus",
      effort: "high",
      fast: true,
      configurationId: "b".repeat(64),
    },
  };
  const signal = new AbortController().signal;
  const { taskId } = snapshot;
  const { runId, dispatchId, attempt } = work;
  const key = { vaultId: "vault-fixture", taskId, runId, dispatchId, attempt };
  const execution = {
    ...key,
    sessionBinding: {
      machineId: "machine-fixture",
      sessionId: "session-fixture",
      coreId: "core-fixture",
      coreAddress: "t1",
      processGeneration: "original",
      provider: "claude",
      nativeSessionId: null,
    },
  };
  const input = "Frozen body\nSecond line\n\nFrozen supplement\nNext line";
  const receipt = {
    status: "accepted",
    reason: null,
    acceptedAt: null,
    execution,
    ownerActive: true,
    coreWrite: "core_written",
  };
  call.mockResolvedValueOnce([
    {
      ...work.agentTarget,
      binding: null,
      available: true,
      reason: null,
      structuredReply: false,
      structuredResult: false,
      cancel: false,
    },
  ]);
  expect(await executor.ready(work, signal)).toEqual({ state: "ready", target: work.agentTarget });
  expect(call).toHaveBeenCalledExactlyOnceWith(
    "homecli.workspaces.targets",
    {
      vaultId: key.vaultId,
      machineId: "machine-fixture",
      spaceId: "original-space",
      options: { model: "opus", effort: "high", fast: true },
      includeResume: false,
    },
    { signal },
  );
  call.mockClear();
  call.mockResolvedValueOnce({
    ...receipt,
    providerAcceptance: { id: "fixture-ack", execution, inputSha256: "0".repeat(64) },
  });
  expect(await executor.dispatch(work, signal)).toBe("unknown");
  expect(call).toHaveBeenCalledExactlyOnceWith(
    "homecli.runs.dispatch",
    {
      ...key,
      machineId: "machine-fixture",
      input,
      eventIds: [work.eventId],
      inputSnapshotRef: work.eventId,
      inputSnapshotHash: work.snapshotHash,
      target: work.agentTarget,
    },
    { signal, idempotencyKey: dispatchId },
  );
  expect(snapshot.body).toBe("Frozen body\r\nSecond line");
  call.mockResolvedValueOnce({
    ...receipt,
    providerAcceptance: { id: "fixture-ack", execution, inputSha256: createHash("sha256").update(input).digest("hex") },
  });
  expect(await executor.inspect(work, signal)).toEqual({ state: "accepted", execution });
  expect(call).toHaveBeenLastCalledWith("homecli.runs.inspect", { ...key, machineId: "machine-fixture" }, { signal });
  const revoked = {
    status: "not_sent",
    reason: "task_admission_revoked",
    detail: "工作区已变更",
    acceptedAt: null,
    execution: null,
    ownerActive: false,
    coreWrite: "not_sent",
    nativeWrite: "not_sent",
    providerAcceptance: null,
  };
  const { agentTarget, ...candidate } = work;
  const unavailable = {
    ...agentTarget,
    mode: "new",
    binding: null,
    configurationId: null,
    available: false,
    reason: "manual_launch_only",
  };
  call.mockResolvedValueOnce([unavailable]);
  expect(await executor.ready(candidate, signal)).toMatchObject({
    state: "unsupported",
    detail: expect.stringContaining("手动启动"),
  });
  call.mockResolvedValueOnce([unavailable]);
  expect(await executor.ready(work, signal)).toBe("busy");
  call.mockResolvedValueOnce([{ ...unavailable, reason: "provider_not_installed" }]);
  expect(await executor.ready(candidate, signal)).toMatchObject({
    state: "unavailable",
    detail: expect.stringContaining("未找到"),
  });
  const close = fingerprint([dispatchId, runId, execution.sessionBinding.processGeneration]);
  const stored = { boundExecution: execution, stop: { stopId: "desktop-stop" } };
  expect(sameStop(stored, close)).toBe(true);
  expect(sameStop({ ...stored, stop: { stopId: close } }, "desktop-stop")).toBe(true);
  expect(sameStop(stored, fingerprint([dispatchId, runId, "replacement"]))).toBe(false);
  expect(sameStop(stored, close, "unrelated-tool")).toBe(false);
  call.mockClear();
  call.mockResolvedValueOnce({ ...revoked, detail: undefined, reason: "input_owned", status: "busy" });
  expect(await executor.dispatch(work, signal)).toBe("busy");
  call.mockResolvedValueOnce({
    ...revoked,
    detail: undefined,
    reason: "provider_acceptance_pending",
    status: "unknown",
    nativeWrite: "unknown",
  });
  expect(await executor.inspect(work, signal)).toBe("unknown");
  expect(call.mock.calls.map(([id]) => id)).toEqual(["homecli.runs.dispatch", "homecli.runs.inspect"]);
  call.mockResolvedValueOnce({
    ...revoked,
    detail: undefined,
    status: "unsupported",
    reason: "provider_version_unsupported",
  });
  expect(await executor.dispatch(work, signal)).toMatchObject({
    state: "blocked",
    reason: "target_unsupported",
    detail: expect.stringContaining("0.170.0"),
  });
  call.mockResolvedValue(revoked);
  expect(await executor.dispatch(work, signal)).toEqual({ state: "blocked", detail: revoked.detail });
  expect(await executor.inspect(work, signal)).toEqual({ state: "blocked", detail: revoked.detail });
});

test.each([
  ["codex", "HEADLESS_UNSUPPORTED", "unsupported"],
  ["codex", "controlled_arguments_unsupported", "unsupported"],
  ["codex", "controlled_configuration_unavailable", "unavailable"],
  ["claude", "controlled_arguments_unsupported", "unsupported"],
  ["claude", "dispatch_environment_unavailable", "unsupported"],
  ["claude", "claude_bidirectional_stream_required", "unsupported"],
  ["claude", "claude_control_protocol_unsupported", "unsupported"],
  ["claude", "provider_binary_unsafe", "unsupported"],
  ["pi", "controlled_home_unsafe", "unsupported"],
  ["pi", "pi_rpc_protocol_unsupported", "unsupported"],
  ["agy", "provider_option_unsupported", "unsupported"],
  ["codex", "controlled_helper_missing", "unavailable"],
  ["claude", "provider_binary_changed", "unavailable"],
  ["claude", "claude_help_unavailable", "unavailable"],
  ["pi", "pi_rpc_unavailable", "unavailable"],
] as const)("new %s target with %s is %s at preflight", async (provider, reason, state) => {
  const call = vi.fn<HuhuApi["call"]>();
  const executor = createAgentDispatchExecutor({ vault: { vaultId: "vault-fixture" }, call }, "machine-fixture");
  const execution = { provider, spaceId: "original-space", model: null, effort: null, fast: false };
  call.mockResolvedValueOnce([
    {
      mode: "new",
      provider,
      spaceId: execution.spaceId,
      spaceRevision: 1,
      configurationId: null,
      binding: null,
      available: false,
      reason,
    },
  ]);
  expect(await executor.targetEligibility!([{ execution, body: "Run task" }], new AbortController().signal)).toEqual([
    { state, reason },
  ]);
});

test("an ended bound session is unavailable while an unverified binding remains pending", async () => {
  const call = vi.fn<HuhuApi["call"]>();
  const executor = createAgentDispatchExecutor({ vault: { vaultId: "vault-fixture" }, call }, "machine-fixture");
  const binding = {
    machineId: "machine-fixture",
    sessionId: "ended-session",
    coreId: "core-fixture",
    coreAddress: "t1",
    processGeneration: "original",
    provider: "codex",
    nativeSessionId: "original-thread",
  };
  const snapshot: TaskDispatchWork["snapshot"] = {
    taskId: "task-fixture",
    expectedVersion: "before",
    taskVersion: "before",
    inputRevision: 1,
    inputHash: "a".repeat(16),
    body: "Continue only the original session",
    references: [],
    source: { kind: "desktop" },
    execution: {
      spaceId: "original-space",
      provider: "codex",
      model: null,
      effort: null,
      fast: false,
      target: { mode: "existing", sessionId: binding.sessionId },
    },
  };
  const work: TaskDispatchWork = {
    eventId: "event-fixture",
    dispatchId: "dispatch-fixture",
    runId: "run-fixture",
    attempt: 1,
    snapshot,
    snapshotHash: fingerprint(snapshot),
    agentTarget: { mode: "existing", spaceId: "original-space", spaceRevision: 3, binding },
  };
  const target = {
    mode: "existing",
    provider: "codex",
    spaceId: "original-space",
    spaceRevision: 3,
    configurationId: null,
    sessionId: binding.sessionId,
    binding: null,
    available: false,
    structuredReply: false,
    structuredResult: false,
    cancel: false,
  };
  const signal = new AbortController().signal;
  call.mockResolvedValueOnce([{ ...target, reason: "binding_unverified" }]);
  expect(await executor.ready(work, signal)).toBe("busy");
  call.mockResolvedValueOnce([{ ...target, reason: "session_ended" }]);
  expect(await executor.ready(work, signal)).toEqual({ state: "unavailable", detail: "所选会话已结束。" });
  const initial = { ...work };
  delete initial.agentTarget;
  call.mockResolvedValueOnce([]);
  expect(await executor.ready(initial, signal)).toEqual({ state: "unavailable", detail: "所选会话已失效或无法使用" });
  expect(call.mock.calls.map(([capability]) => capability)).toEqual([
    "homecli.workspaces.targets",
    "homecli.workspaces.targets",
    "homecli.workspaces.targets",
  ]);
});

test("native resume freezes only the exact selected source and reuses it after the directory changes", async () => {
  const call = vi.fn<HuhuApi["call"]>();
  const machineId = "machine-fixture";
  const spaceId = "original-space";
  const executor = createAgentDispatchExecutor({ vault: { vaultId: "vault-fixture" }, call }, machineId);
  const history = { machineId, spaceId, spaceRevision: 3, historyId: "b".repeat(64), historyRevision: "c".repeat(64) };
  const preference = { mode: "resume" as const, nativeSessionId: "thread-b", history };
  const snapshot: TaskDispatchWork["snapshot"] = {
    taskId: "task-fixture",
    expectedVersion: "before",
    taskVersion: "before",
    inputRevision: 1,
    inputHash: "a".repeat(16),
    body: "Continue only B",
    references: [],
    source: { kind: "desktop" },
    execution: { spaceId, provider: "codex", model: null, effort: null, fast: false, target: preference },
  };
  const work = {
    eventId: "event-fixture",
    dispatchId: "dispatch-fixture",
    runId: "run-fixture",
    attempt: 1,
    snapshot,
    snapshotHash: fingerprint(snapshot),
  };
  const target = {
    ...preference,
    provider: "codex" as const,
    spaceId,
    spaceRevision: 3,
    configurationId: "d".repeat(64),
  };
  const row = {
    ...target,
    binding: null,
    available: true,
    reason: null,
    structuredReply: false,
    structuredResult: false,
    cancel: false,
  };
  const earlier = { ...row, nativeSessionId: "thread-a", history: { ...history, historyId: "a".repeat(64) } };
  const changed = { ...row, history: { ...history, historyRevision: "e".repeat(64) } };
  const signal = new AbortController().signal;
  for (const listing of [
    [earlier, row],
    [row, earlier],
  ]) {
    call.mockResolvedValueOnce(listing);
    expect(await executor.ready(work, signal)).toEqual({ state: "ready", target });
  }
  for (const listing of [
    [earlier, changed],
    [row, row],
  ]) {
    call.mockResolvedValueOnce(listing);
    expect(await executor.ready(work, signal)).toBe("unavailable");
  }
  const frozen = { ...work, agentTarget: target };
  call.mockClear();
  expect(await executor.ready(frozen, signal)).toEqual({ state: "ready", target });
  expect(call).not.toHaveBeenCalled();
  call.mockResolvedValueOnce({
    status: "not_sent",
    reason: "resume_ready",
    acceptedAt: null,
    execution: null,
    ownerActive: false,
    coreWrite: "not_sent",
    nativeWrite: "not_sent",
    providerAcceptance: null,
  });
  expect(await executor.prepareResume?.(frozen, signal)).toBe("ready");
  expect(call).toHaveBeenCalledExactlyOnceWith(
    "homecli.runs.dispatch",
    expect.objectContaining({ target, inputSha256: createHash("sha256").update(snapshot.body).digest("hex") }),
    { idempotencyKey: work.dispatchId, signal },
  );
  expect(call.mock.calls[0]?.[1]).not.toHaveProperty("input");
  expect(
    await executor.ready(
      {
        ...work,
        snapshot: {
          ...snapshot,
          execution: { ...snapshot.execution, target: { mode: "resume", nativeSessionId: preference.nativeSessionId } },
        },
      },
      signal,
    ),
  ).toBe("unsupported");
});

test("remote acceptance requires the frozen machine, Core, attempt and native turn, never terminal output", async () => {
  const call = vi.fn<HuhuApi["call"]>();
  const executor = createAgentDispatchExecutor({ vault: { vaultId: "vault" }, call }, "engine");
  const snapshot: TaskDispatchWork["snapshot"] = {
    taskId: "task",
    expectedVersion: "v",
    taskVersion: "v",
    inputRevision: 1,
    inputHash: "a".repeat(16),
    body: "selected input",
    references: [],
    source: { kind: "desktop" },
    execution: { spaceId: "remote-space", provider: "codex", model: null, effort: null, fast: false },
  };
  const host = { machineId: "lab", coreId: "hub" };
  const work: TaskDispatchWork = {
    eventId: "event",
    dispatchId: "dispatch",
    runId: "run",
    attempt: 1,
    snapshot,
    snapshotHash: fingerprint(snapshot),
    agentTarget: {
      mode: "new",
      spaceId: "remote-space",
      spaceRevision: 1,
      provider: "codex",
      configurationId: "b".repeat(64),
      fast: false,
      host,
    },
  };
  const execution = {
    vaultId: "vault",
    taskId: "task",
    dispatchId: "dispatch",
    runId: "run",
    attempt: 1,
    sessionBinding: {
      ...host,
      sessionId: "assigned",
      coreAddress: "lab/t3",
      processGeneration: "p1",
      provider: "codex",
      nativeSessionId: "same-id",
    },
  };
  const acceptance = {
    status: "accepted",
    reason: null,
    acceptedAt: null,
    ownerActive: true,
    coreWrite: "not_sent",
    nativeWrite: "provider_accepted",
  };
  const response = (actual: typeof execution) => ({
    ...acceptance,
    execution: actual,
    providerAcceptance: {
      id: "proof",
      execution: actual,
      inputSha256: createHash("sha256").update(snapshot.body).digest("hex"),
      nativeTurnId: "turn",
    },
  });
  const signal = new AbortController().signal;
  call.mockResolvedValueOnce([{ ...work.agentTarget, binding: null, available: true, reason: null }]);
  expect(await executor.ready(work, signal)).toEqual({ state: "ready", target: work.agentTarget });
  call.mockResolvedValueOnce({ ...response(execution), nativeWrite: "unknown", coreWrite: "core_written" });
  expect(await executor.inspect(work, signal)).toBe("unknown");
  call.mockResolvedValueOnce(
    response({
      ...execution,
      sessionBinding: { ...execution.sessionBinding, machineId: "box", coreAddress: "box/t3" },
    }),
  );
  expect(await executor.inspect(work, signal)).toBe("unknown");
  call.mockResolvedValueOnce(
    response({ ...execution, sessionBinding: { ...execution.sessionBinding, coreId: "other" } }),
  );
  expect(await executor.inspect(work, signal)).toBe("unknown");
  call.mockResolvedValueOnce(response({ ...execution, attempt: 2 }));
  expect(await executor.inspect(work, signal)).toBe("unknown");
  call.mockResolvedValueOnce(response(execution));
  expect(await executor.inspect(work, signal)).toEqual({ state: "accepted", execution });
});
