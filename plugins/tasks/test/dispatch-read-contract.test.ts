import { randomUUID } from "node:crypto";
import { mkdirSync, mkdtempDisposableSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { TaskWritableSchema, type ExecutionBinding, type TaskDto, type TaskRunReference } from "@huhu/contracts";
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
    dispatch: async ({ dispatchId, runId, attempt, snapshot }) => {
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
    },
    inspect: async () => "unknown",
  };
  const store = new DispatchStore(files, vaultId, device);
  const inbox = new TaskReceiptInbox(files, now, publish);
  const replies = new TaskNativeReplies(files, tasks, inbox, now, executor, publish);
  const errors: unknown[] = [];
  const dispatch = new TaskDispatch(tasks, store, inbox, replies, now, device, executor, (error) => errors.push(error));
  const create = (title: string) =>
    tasks.create(
      TaskWritableSchema.parse({
        title,
        type: "agent",
        body: "合成普通任务",
        execution: { spaceId: "fixture-space", provider: "codex" },
      }),
      { kind: "desktop" },
    );
  return { tasks, dispatch, store, files, create, errors, bindings };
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
