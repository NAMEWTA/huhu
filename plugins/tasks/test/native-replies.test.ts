import { mkdtempDisposableSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import path from "node:path";
import { TaskWritableSchema, type ExecutionBinding } from "@huhu/contracts";
import { OperationLog, SemanticRepository, SystemDeletion, VaultFiles, patchFrontmatter, machineId } from "@huhu/vault";
import { expect, test, vi } from "vitest";
import { TasksService } from "../src/engine/service.js";
import { TaskNativeReplies } from "../src/engine/native-replies.js";
import { TaskReceiptInbox } from "../src/engine/receipt-inbox.js";
import type { TaskDispatchExecutor } from "../src/engine/dispatch.js";

test.each(["accept", "slot", "sending", "crash", "admission", "unknown", "ok"])(
  "S1 原生回答只在原任务仍开放时发送 %s",
  async (phase) => {
    using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-native-reply-"));
    const root = path.join(dir.path, "v");
    mkdirSync(path.join(root, ".huhu"), { recursive: true });
    const files = new VaultFiles(root);
    const repo = new SemanticRepository(files, new OperationLog(files, path.join(dir.path, "ops")), undefined, true);
    repo.onWritten = (paths) => repo.invalidatePaths(paths);
    const now = () => new Date();
    const publish = () => {};
    const svc = new TasksService({
      repo,
      files,
      now,
      zone: () => "UTC",
      publish,
      pathKind: () => null,
      deletion: new SystemDeletion(files, async () => false),
    });
    const inbox = new TaskReceiptInbox(files, now, publish);
    const answer = vi.fn<NonNullable<TaskDispatchExecutor["answer"]>>();
    const inspect = vi
      .fn<NonNullable<TaskDispatchExecutor["inspectAnswer"]>>()
      .mockResolvedValue({ status: "accepted" });
    const executor: TaskDispatchExecutor = {
      ready: async () => "ready",
      dispatch: async () => "accepted",
      inspect: async () => "unknown",
      answer,
      inspectAnswer: inspect,
    };
    const replies = new TaskNativeReplies(files, svc, inbox, now, executor, publish);
    const signal = new AbortController().signal;
    try {
      const task = await svc.create(
        TaskWritableSchema.parse({
          title: "合成原生问题",
          type: "agent",
          body: "模拟",
          execution: { spaceId: "space-1", provider: "codex" },
        }),
        { kind: "desktop" },
      );
      const taskId = task.id,
        runId = randomUUID(),
        sessionId = randomUUID(),
        requestId = "question";
      const execution = {
        vaultId: randomUUID(),
        taskId,
        runId,
        attempt: 1,
        dispatchId: randomUUID(),
        sessionBinding: {
          machineId: machineId(),
          sessionId,
          coreId: "fixture-core",
          coreAddress: "t2",
          processGeneration: runId,
          provider: "codex",
          nativeSessionId: "fixture-thread",
        } satisfies ExecutionBinding,
      } satisfies ExecutionBinding;
      const bound = (e: ExecutionBinding) => e.runId === runId;
      const availability = () => "open" as const;
      await inbox.consume(
        {
          version: 1,
          receiptId: requestId,
          kind: "question",
          execution,
          payload: {
            mode: "native_deferred",
            requestId,
            requestVersion: 1,
            nativeRequestId: "original",
            text: "请选择",
            options: ["一"],
          },
        },
        execution,
        signal,
        false,
      );
      const input = { taskId, runId, sessionId, requestId, requestVersion: 1, replyId: randomUUID(), answer: "一" };
      let proof: boolean[] = [];
      answer.mockImplementation(async (data) => {
        if (phase === "unknown") throw new Error("reply lost");
        const check = (args: typeof data) => replies.canSubmit(args, bound, availability);
        proof = [
          check(data),
          check({ ...data, replyId: "other" }),
          check({ ...data, answer: "二" }),
          check({ ...data, requestVersion: 2 }),
          check({ ...data, nativeRequestId: "mismatch" }),
          check({ ...data, execution: { ...execution, attempt: 2 } }),
        ];
        if (phase === "admission") complete();
        return { status: check(data) ? "accepted" : "stale" };
      });
      const accept = () =>
        replies.accept(input, { caller: "desktop", subject: "fixture" }, bound, availability, signal, () => {});
      const file = files.abs(task.path);
      const complete = () => {
        expect(svc.read(taskId).status).not.toBe("completed");
        writeFileSync(
          file,
          patchFrontmatter(readFileSync(file, "utf8"), { status: "completed", completedAt: now().toISOString() }),
        );
      };
      if (phase === "accept") {
        complete();
        await expect(accept()).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
        expect(replies.list(taskId, bound)).toEqual([]);
        return;
      }
      const pending = await accept();
      const replay = async (slot: boolean) => {
        const errors: unknown[] = [];
        await replies.replay(
          bound,
          availability,
          () => slot,
          signal,
          (e) => errors.push(e),
        );
        expect(errors).toEqual([]);
      };
      await replay(false);
      expect(replies.readReply(input, bound)).toEqual(pending);
      expect(svc.read(taskId).comments.filter((c) => c.event === "answer")).toHaveLength(1);
      if (phase === "slot") complete();
      if (phase === "crash") {
        const write = files.write.bind(files);
        const spy = vi.spyOn(files, "write").mockImplementation(async (...args) => {
          const saved = await write(...args);
          if (args[0].startsWith("tasks/replies/") && args[1].toString().includes('"sending"'))
            throw new Error("lost sending receipt");
          return saved;
        });
        const onError = vi.fn();
        await replies.replay(bound, availability, () => true, signal, onError);
        expect(onError).toHaveBeenCalledOnce();
        spy.mockRestore();
        expect(replies.readReply(input, bound).status).toBe("sending");
        complete();
        await replay(true);
        expect(answer).not.toHaveBeenCalled();
        expect(inspect).toHaveBeenCalledExactlyOnceWith(
          expect.objectContaining({ execution, replyId: input.replyId }),
          signal,
        );
        expect(replies.readReply(input, bound).status).toBe("accepted");
        return;
      }
      if (phase === "sending") {
        const write = files.write.bind(files);
        vi.spyOn(files, "write").mockImplementation(async (...args) => {
          const saved = await write(...args);
          if (args[0].startsWith("tasks/replies/") && args[1].toString().includes('"sending"')) complete();
          return saved;
        });
      }
      await replay(true);
      if (phase === "unknown") {
        expect(replies.readReply(input, bound).status).toBe("unknown");
        complete();
        await replay(true);
        expect(inspect).toHaveBeenCalledExactlyOnceWith(
          expect.objectContaining({ execution, replyId: input.replyId, nativeRequestId: "original" }),
          signal,
        );
      }
      const expired = phase === "slot" || phase === "sending";
      expect.soft(answer).toHaveBeenCalledTimes(expired ? 0 : 1);
      if (phase === "admission" || phase === "ok") expect(proof).toEqual([true, false, false, false, false, false]);
      expect(await accept()).toEqual({ ...pending, status: expired || phase === "admission" ? "expired" : "accepted" });
      expect(svc.readCurrent(taskId).comments.filter((c) => c.event === "answer")).toHaveLength(1);
    } finally {
      replies.close();
      inbox.close();
    }
  },
);
