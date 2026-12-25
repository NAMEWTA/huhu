import { randomUUID } from "node:crypto";
import { mkdirSync, mkdtempDisposableSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  TaskWritableSchema,
  type ExecutionBinding,
  type TaskDto,
  type TaskExecution,
  type TaskRunReference,
} from "@huhu/contracts";
import { OperationLog, SemanticRepository, SystemDeletion, VaultFiles } from "@huhu/vault";
import { expect, test, vi } from "vitest";
import { TaskDispatch, type TaskDispatchExecutor } from "../src/engine/dispatch.js";
import { DispatchStore } from "../src/engine/dispatch-store.js";
import { TaskNativeReplies } from "../src/engine/native-replies.js";
import { TaskReceiptInbox } from "../src/engine/receipt-inbox.js";
import { TasksService } from "../src/engine/service.js";

async function fixture(dir: string) {
  const root = path.join(dir, "vault");
  mkdirSync(path.join(root, ".huhu"), { recursive: true });
  const files = new VaultFiles(root);
  const repo = new SemanticRepository(files, new OperationLog(files, path.join(dir, "ops")), undefined, true);
  repo.onWritten = (paths) => repo.invalidatePaths(paths);
  let time = Date.parse("2026-12-25T01:00:00Z");
  const now = () => new Date(time++);
  const publish = () => {};
  const tasks = new TasksService({
    repo,
    files,
    now,
    zone: () => "UTC",
    publish,
    pathKind: () => null,
    deletion: new SystemDeletion(files, async () => false),
  });
  const device = "fixture-device";
  const vaultId = randomUUID();
  const bindings = new Map<string, ExecutionBinding>();
  const executor: TaskDispatchExecutor = {
    ready: async () => "ready",
    dispatch: vi.fn<TaskDispatchExecutor["dispatch"]>(async ({ dispatchId, runId, attempt, snapshot }) => {
      const execution: ExecutionBinding = {
        vaultId,
        taskId: snapshot.taskId,
        dispatchId,
        runId,
        attempt,
        sessionBinding: {
          machineId: device,
          sessionId: `session-${runId}`,
          coreId: "fixture-core",
          coreAddress: "t2",
          processGeneration: runId,
          provider: "codex",
          nativeSessionId: null,
        },
      };
      bindings.set(dispatchId, execution);
      return { state: "accepted", execution };
    }),
    inspect: async () => "unknown",
  };
  const store = new DispatchStore(files, vaultId, device);
  const inbox = new TaskReceiptInbox(files, now, publish);
  const replies = new TaskNativeReplies(files, tasks, inbox, now, executor, publish);
  const errors: unknown[] = [];
  const dispatch = new TaskDispatch(tasks, store, inbox, replies, now, device, executor, (error) => errors.push(error));
  const create = (title: string, target?: TaskExecution["target"]) =>
    tasks.create(
      TaskWritableSchema.parse({
        title,
        type: "agent",
        body: "合成普通任务",
        execution: { spaceId: "fixture-space", provider: "codex", ...(target && { target }) },
      }),
      { kind: "desktop" },
    );
  return { tasks, dispatch, store, files, create, errors, bindings, sent: executor.dispatch, executor };
}
const key = ({ id, inputRevision, inputHash }: TaskDto) => ({ taskId: id, inputRevision, inputHash });
const intent = (task: TaskDto) => ({ ...key(task), dispatchId: randomUUID(), expectedVersion: task.version });

/** Characterization of existing public reads over real ordinary local task,
 * sealed dispatch and durable receipt. No external host, keys or credentials
 * are involved: the synthetic dispatcher only returns an in-process binding. */
test("分类读模型沿原持久任务和回执投影状态、问题、执行与正常owner可见性，读操作不写记录", async () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-task-dispatch-read-contract-"));
  const { tasks, dispatch, store, files, create, errors, bindings } = await fixture(dir.path);
  try {
    const a = await create("合成任务甲"),
      b = await create("合成任务乙");
    const ownerA = "a".repeat(64),
      ownerB = "b".repeat(64);
    const authorizeA = vi.fn(),
      authorizeB = vi.fn();
    const ra = await dispatch.accept(intent(a), { kind: "tool", owner: ownerA }, undefined, authorizeA);
    const rb = await dispatch.accept(intent(b), { kind: "tool", owner: ownerB }, undefined, authorizeB);
    expect(authorizeA).toHaveBeenCalledOnce();
    expect(authorizeB).toHaveBeenCalledOnce();
    expect(dispatch.summaries([key(a), key(b)])).toMatchObject([
      { state: "queued", occupied: true },
      { state: "queued", occupied: true },
    ]);
    await dispatch.check();
    const execution = bindings.get(ra.dispatchId)!;
    expect(execution.dispatchId).toBe(ra.dispatchId);
    expect(dispatch.read({ taskId: a.id, dispatchId: ra.dispatchId }, ownerA)).toMatchObject({
      state: "running",
      runId: ra.runId,
    });
    expect(dispatch.read({ taskId: b.id, dispatchId: rb.dispatchId }, ownerB)).toMatchObject({
      state: "running",
      runId: rb.runId,
    });
    await dispatch.consumeReceipt(
      {
        version: 1,
        receiptId: "fixture-question",
        kind: "question",
        execution,
        payload: { mode: "normal", requestId: "fixture-request", requestVersion: 1, text: "等候合成答复", options: [] },
      },
      new AbortController().signal,
    );
    await dispatch.check();
    const live = tasks.read(a.id);
    const refs: TaskRunReference[] = [
      { taskId: a.id, id: ra.dispatchId, kind: "task-dispatch" },
      { taskId: a.id, id: ra.runId, kind: "task-run" },
      { taskId: b.id, id: rb.runId, kind: "task-run" },
    ];
    const write = vi.spyOn(files, "write");
    const storedWrite = vi.spyOn(store, "write");
    try {
      expect(dispatch.list(a.id, ownerA)).toMatchObject([
        {
          taskId: a.id,
          dispatchId: ra.dispatchId,
          session: { id: execution.sessionBinding.sessionId, spaceId: "fixture-space" },
        },
      ]);
      expect(dispatch.list(a.id, ownerA)[0]?.session).not.toHaveProperty("processGeneration");
      expect(dispatch.list(a.id)[0]?.session).toMatchObject({ processGeneration: ra.runId });
      expect(dispatch.list(a.id, ownerB)).toEqual([]);
      expect(dispatch.list(b.id, ownerA)).toEqual([]);
      expect(dispatch.recent(10, ownerA)).toMatchObject([
        { title: a.title, dispatch: { dispatchId: ra.dispatchId }, run: { id: ra.runId, state: "waiting_input" } },
      ]);
      expect(dispatch.recent(10, ownerB)).toMatchObject([
        { title: b.title, dispatch: { dispatchId: rb.dispatchId }, run: { id: rb.runId, state: "running" } },
      ]);
      expect(dispatch.recent(10).map(({ dispatch: receipt }) => receipt.dispatchId)).toEqual([
        rb.dispatchId,
        ra.dispatchId,
      ]);
      expect(dispatch.questions(a.id, ownerA)).toMatchObject([
        { runId: ra.runId, requestId: "fixture-request", status: "awaiting" },
      ]);
      expect(dispatch.questions(a.id, ownerB)).toEqual([]);
      expect(dispatch.runs(a.id)).toMatchObject([
        {
          id: ra.runId,
          state: "waiting_input",
          questions: 1,
          executionInput: { dispatchId: ra.dispatchId, attempt: 1 },
        },
      ]);
      expect(dispatch.runAttention(refs)).toEqual(new Set([refs[0], refs[1]]));
      const activity = dispatch.activity(live);
      expect(activity).toMatchObject({
        taskId: a.id,
        execution: {
          state: "waiting-input",
          identity: { dispatchId: ra.dispatchId, sessionBinding: { processGeneration: ra.runId } },
        },
      });
      if (activity.execution.state === "none") throw new Error("ordinary running projection missing");
      expect(activity.execution.identity.sessionBinding).not.toHaveProperty("coreAddress");
      expect(dispatch.summaries([key(live), key(b)])).toMatchObject([
        { state: "dispatched", occupied: true },
        { state: "dispatched", occupied: true },
      ]);
      expect(write).not.toHaveBeenCalled();
      expect(storedWrite).not.toHaveBeenCalled();
    } finally {
      write.mockRestore();
      storedWrite.mockRestore();
    }
    await dispatch.consumeReceipt(
      {
        version: 1,
        receiptId: "fixture-failure",
        kind: "failed",
        execution,
        payload: { code: "fixture", message: "合成普通失败" },
      },
      new AbortController().signal,
    );
    await dispatch.check();
    expect(dispatch.runs(a.id)).toMatchObject([
      { id: ra.runId, state: "failed", result: { kind: "failed", delivery: "delivered" } },
    ]);
    expect(dispatch.runAttention(refs)).toEqual(new Set([refs[0], refs[1]]));
    expect(dispatch.activity(tasks.read(a.id))).toMatchObject({ execution: { state: "failed" } });
    expect(dispatch.summaries([key(a)])[0]).toMatchObject({ state: "dispatched", occupied: false });
    expect(dispatch.list(a.id)[0]).toMatchObject({ canRetry: true });
    expect(dispatch.list(a.id, ownerA)[0]).not.toHaveProperty("canRetry");
    expect(errors).toEqual([]);
  } finally {
    await dispatch.close();
  }
});

test("旧执行输入仍占槽时新输入摘要不误报已派发，实际取消立即更新同一读模型", async () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-task-summary-contract-"));
  const { tasks, dispatch, create, errors } = await fixture(dir.path);
  try {
    const original = await create("合成正文变更");
    const receipt = await dispatch.accept(intent(original), { kind: "desktop" });
    const updated = await tasks.update(original.id, original.version, { body: "新的普通正文" });
    expect(updated.inputHash).not.toBe(original.inputHash);
    expect(dispatch.summaries([key(original), key(updated)])).toMatchObject([
      { state: "queued", occupied: true, occupiedByOtherInput: false },
      { state: "unsubmitted", occupied: true, occupiedByOtherInput: true },
    ]);
    expect(dispatch.runs(original.id)).toEqual([]);
    expect(dispatch.activity(updated)).toMatchObject({ execution: { state: "none" } });
    expect(await dispatch.cancel({ taskId: original.id, dispatchId: receipt.dispatchId })).toMatchObject({
      state: "cancelled",
    });
    expect(dispatch.summaries([key(original), key(updated)])).toMatchObject([
      { state: "not_delivered", occupied: false, occupiedByOtherInput: false },
      { state: "unsubmitted", occupied: false, occupiedByOtherInput: false },
    ]);
    expect(dispatch.list(original.id)).toMatchObject([{ state: "cancelled", session: null }]);
    expect(errors).toEqual([]);
  } finally {
    await dispatch.close();
  }
});

/** The existing public check remains the real timer entry; after durable send
 * and close the single owner cannot schedule or invoke another native send. */
test("普通派遣恢复由真实唤醒驱动，公共check仍是唯一入口且关闭后不再唤醒", async () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-task-runtime-contract-"));
  const { dispatch, create, errors, sent } = await fixture(dir.path);
  const check = vi.spyOn(dispatch, "check");
  let closed = false;
  try {
    const task = await create("合成恢复任务");
    const receipt = await dispatch.accept(intent(task), { kind: "desktop" });
    expect(sent).not.toHaveBeenCalled();
    dispatch.startRecovery(60_000);
    dispatch.wakeAfterReceipt();
    dispatch.wakeAfterReceipt();
    await vi.waitFor(
      () =>
        expect(dispatch.read({ taskId: task.id, dispatchId: receipt.dispatchId })).toMatchObject({ state: "running" }),
      { timeout: 2_000 },
    );
    // A real owned wake reconciles reservations after the acknowledged send.
    dispatch.wakeAfterReceipt();
    await vi.waitFor(() => expect(dispatch.resources(null).vault.active).toBe(1), { timeout: 2_000 });
    expect(check).toHaveBeenCalled();
    expect(sent).toHaveBeenCalledOnce();
    await dispatch.close();
    closed = true;
    const completedChecks = check.mock.calls.length;
    dispatch.wakeAfterReceipt();
    dispatch.startRecovery(1);
    await new Promise<void>((resolve) => setImmediate(resolve));
    await new Promise<void>((resolve) => setImmediate(resolve));
    expect(check).toHaveBeenCalledTimes(completedChecks);
    expect(sent).toHaveBeenCalledOnce();
    expect(errors).toEqual([]);
  } finally {
    check.mockRestore();
    if (!closed) await dispatch.close();
  }
});

/** Ordinary answer, supplement, stop and follow-up writes continue to have one
 * real journal owner, including the original beforeCommit/signal argument order. */
test("正常回答、补充、停止和按计划跟进保留原持久意图、确认与幂等回读", async () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-task-continuation-contract-"));
  const { dispatch, create, bindings, errors } = await fixture(dir.path);
  const actor = { caller: "desktop", subject: "fixture-desktop" } as const;
  const signal = new AbortController().signal;
  try {
    const a = await create("正常回答任务");
    const b = await create("正常补充任务");
    const ra = await dispatch.accept(intent(a), { kind: "desktop" });
    const rb = await dispatch.accept(intent(b), { kind: "desktop" });
    await dispatch.check();
    const execution = bindings.get(ra.dispatchId)!;
    await dispatch.consumeReceipt(
      {
        version: 1,
        receiptId: "normal-question",
        kind: "question",
        execution,
        payload: {
          mode: "normal",
          requestId: "question-request",
          requestVersion: 1,
          text: "需要普通确认",
          options: [],
        },
      },
      signal,
    );
    await dispatch.check();
    const lookup = {
      taskId: a.id,
      runId: ra.runId,
      sessionId: execution.sessionBinding.sessionId,
      requestId: "question-request",
      requestVersion: 1,
      replyId: "answer-once",
    };
    const authorize = vi.fn();
    const answer = { ...lookup, answer: "已确认", messageIds: [] };
    const response = await dispatch.reply(answer, actor, signal, authorize);
    expect(response).toMatchObject({ status: "pending", runId: ra.runId, replyId: lookup.replyId });
    expect(dispatch.readReply(lookup)).toEqual(response);
    expect(await dispatch.reply(answer, actor, signal, authorize)).toEqual(response);
    expect(authorize).toHaveBeenCalledTimes(2);
    expect(dispatch.list(a.id).filter((r) => r.parentRunId === ra.runId)).toHaveLength(1);

    const route = bindings.get(rb.dispatchId)!;
    const supplementLookup = {
      taskId: b.id,
      runId: rb.runId,
      sessionId: route.sessionBinding.sessionId,
      supplementId: "supplement-once",
    };
    const append = { ...supplementLookup, text: "补充普通上下文", messageIds: [] };
    const allowSupplement = vi.fn();
    const supplement = await dispatch.acceptSupplement(append, actor, signal, allowSupplement);
    expect(supplement).toMatchObject({ status: "pending", runId: rb.runId, supplementId: append.supplementId });
    expect(dispatch.readSupplement(supplementLookup)).toEqual(supplement);
    expect(await dispatch.acceptSupplement(append, actor, signal, allowSupplement)).toEqual(supplement);
    expect(allowSupplement).toHaveBeenCalledTimes(2);
    expect(dispatch.list(b.id).filter((r) => r.parentRunId === rb.runId)).toHaveLength(1);

    const stop = { taskId: a.id, dispatchId: ra.dispatchId, runId: ra.runId, stopId: randomUUID() };
    const allowStop = vi.fn();
    const acceptedStop = await dispatch.acceptStop(stop, signal, undefined, allowStop);
    expect(acceptedStop).toMatchObject({ status: "pending", stopId: stop.stopId });
    expect(dispatch.readStop(stop)).toEqual(acceptedStop);
    expect(dispatch.list(a.id).find((r) => r.dispatchId === ra.dispatchId)?.stop).toMatchObject({ status: "pending" });
    expect(allowStop).toHaveBeenCalledOnce();

    const fresh = await create("正常跟进任务");
    const followUp = { ...key(fresh), followUpId: randomUUID(), scheduledFor: "2026-12-24T00:00:00.000Z" };
    const beforeCommit = vi.fn();
    const followed = await dispatch.acceptFollowUp(followUp, beforeCommit, signal);
    expect(followed).toMatchObject({ state: "pending", taskId: fresh.id });
    expect(dispatch.readAcceptedFollowUp(followUp)).toEqual(followed);
    expect(await dispatch.acceptFollowUp(followUp, beforeCommit, signal)).toEqual(followed);
    expect(beforeCommit).toHaveBeenCalledOnce();
    expect(errors).toEqual([]);
  } finally {
    await dispatch.close();
  }
});

/** A normal user edit during target discovery is allowed to finish, but the
 * stale target proof cannot commit that old input. The second fresh request
 * uses exactly the selected message in its actual target text and journal. */
test("目标预检期间允许正常编辑，重新确认才保存当前输入和选中的任务消息", async () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-task-target-contract-"));
  const { tasks, dispatch, store, create, executor, errors } = await fixture(dir.path);
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let entered!: () => void;
  const inDiscovery = new Promise<void>((resolve) => {
    entered = resolve;
  });
  let editDeadline: ReturnType<typeof setTimeout> | undefined;
  let discoveryDeadline: ReturnType<typeof setTimeout> | undefined;
  try {
    const task = await create("普通目标预检", { mode: "existing", sessionId: "fixture-existing-session" });
    executor.targetEligibility = vi.fn<NonNullable<TaskDispatchExecutor["targetEligibility"]>>(async () => {
      entered();
      await gate;
      return [{ state: "ready" }];
    });
    const beforeCommit = vi.fn();
    const pending = dispatch.accept(intent(task), { kind: "desktop" }, undefined, beforeCommit).then(
      (value) => ({ value }),
      (error) => ({ error }),
    );
    await Promise.race([
      inDiscovery,
      pending.then(() => {
        throw new Error("普通现有目标未进入真实预检");
      }),
      new Promise<never>((_, reject) => {
        discoveryDeadline = setTimeout(() => reject(new Error("未观察到实际目标预检")), 2_000);
      }),
    ]);
    clearTimeout(discoveryDeadline);
    const updated = await Promise.race([
      tasks.update(task.id, task.version, { body: "预检期间实际更新" }),
      new Promise<never>((_, reject) => {
        editDeadline = setTimeout(() => reject(new Error("普通编辑等待了不应持有的预检锁")), 2_000);
      }),
    ]);
    clearTimeout(editDeadline);
    release();
    expect(await pending).toMatchObject({ error: { code: "VERSION_CONFLICT", details: { reason: "stale_input" } } });
    expect(beforeCommit).not.toHaveBeenCalled();
    expect(dispatch.list(task.id)).toEqual([]);
    const selectedId = randomUUID();
    await tasks.addComment(task.id, {
      id: selectedId,
      at: "2026-12-25T01:00:00.000Z",
      source: "human",
      body: "选中的普通讨论",
    });
    await tasks.addComment(task.id, {
      id: randomUUID(),
      at: "2026-12-25T01:00:00.000Z",
      source: "human",
      body: "未选中的普通讨论",
    });
    const latest = tasks.read(task.id);
    expect(latest.inputHash).toBe(updated.inputHash);
    const preflight = vi.fn<NonNullable<TaskDispatchExecutor["targetEligibility"]>>(async (requests) => {
      expect(requests).toHaveLength(1);
      expect(requests[0]!.body).toContain("预检期间实际更新");
      expect(requests[0]!.body).toContain("选中的普通讨论");
      expect(requests[0]!.body).not.toContain("未选中的普通讨论");
      return [{ state: "ready" }];
    });
    executor.targetEligibility = preflight;
    const current = await dispatch.accept(
      { ...intent(latest), context: { messageIds: [selectedId], artifacts: [] } },
      { kind: "desktop" },
      undefined,
      beforeCommit,
    );
    expect(current).toMatchObject({ state: "pending", taskId: task.id });
    expect(preflight).toHaveBeenCalledOnce();
    expect(beforeCommit).toHaveBeenCalledOnce();
    expect(store.read(current.eventId)?.record.snapshot).toMatchObject({
      body: latest.body,
      inputHash: latest.inputHash,
      context: { messages: [{ id: selectedId, body: "选中的普通讨论" }], artifacts: [] },
    });
    expect(dispatch.list(task.id)).toHaveLength(1);
    expect(errors).toEqual([]);
  } finally {
    release();
    clearTimeout(editDeadline);
    clearTimeout(discoveryDeadline);
    await dispatch.close();
  }
});
