import { isHuhuError } from "@huhu/contracts";
import {
  fingerprint,
  holdsTask,
  sameInput,
  type DispatchReceipt,
  type DispatchRecord,
  type OwnedRecord,
} from "./dispatch-store.js";
import { responseCommentActor } from "./response-actor.js";
import {
  hasParent,
  maySend,
  type ContinuationSource,
  type NativeStopStatus,
  type StopRecord,
  type TaskDispatchReadiness,
  type TaskDispatchResult,
  type TaskDispatchWork,
} from "./dispatch-types.js";
import type { DispatchRuntimePorts } from "./dispatch-runtime.js";

export type RuleSlots = Map<string, Set<string>>;
export function takeRuleSlot(slots: RuleSlots, record: DispatchRecord): boolean {
  const { source } = record.snapshot;
  if (source.kind !== "automation") return true;
  const active = slots.get(source.ruleId) ?? new Set<string>();
  const { eventId } = record.receipt;
  if (source.maxConcurrent !== undefined && !active.has(eventId) && active.size >= source.maxConcurrent) return false;
  active.add(eventId);
  slots.set(source.ruleId, active);
  return true;
}

export class TaskDispatchAttempt {
  constructor(private readonly d: DispatchRuntimePorts) {}

  private current(event: OwnedRecord) {
    const { record, version } = this.d.lookup(event.receipt);
    if (
      !this.d.store.owns(record) ||
      record.identityHash !== event.identityHash ||
      (record.claim && record.claim.machineId !== this.d.machineId)
    )
      return null;
    return { record, version };
  }

  private continuation(source: ContinuationSource): "ready" | "waiting" | "stale" {
    const { parent } = source;
    if (!this.d.matchesExecution(parent)) return "stale";
    const route = this.d.replyAvailability(parent);
    if (route === "closed") return "stale";
    if (route === "stopping") return "waiting";
    if (source.kind === "reply") {
      const question = this.d.receipts.question(parent.taskId, parent.runId, source.requestId, this.d.matchesExecution);
      if (
        question?.receipt.payload.mode !== "normal" ||
        question.view.status !== "awaiting" ||
        question.view.requestVersion !== source.requestVersion ||
        fingerprint(question.receipt.execution) !== fingerprint(parent)
      )
        return "stale";
    }
    const { outcomes } = this.d.receipts.history(parent.taskId, this.d.matchesExecution, this.d.onError);
    return outcomes.get(parent.dispatchId)?.finishedAt ? "ready" : "waiting";
  }

  private async projectContinuation(record: OwnedRecord, source: ContinuationSource): Promise<void> {
    const { receipt } = record;
    try {
      await this.d.tasks.addComment(receipt.taskId, {
        id: receipt.dispatchId,
        at: receipt.acceptedAt,
        ...(source.kind === "follow-up"
          ? { source: "system" as const }
          : responseCommentActor(source.actor, source.kind === "supplement" && source.toolOwner !== undefined)),
        run: source.parent.runId,
        session: source.parent.sessionBinding.sessionId,
        ...(source.kind === "reply"
          ? { ask: source.requestId, event: "answer", body: source.answer }
          : source.kind === "supplement"
            ? { event: "supplement", body: record.snapshot.body }
            : { event: "follow-up", body: "按计划跟进" }),
      });
    } catch (error) {
      if (!isHuhuError(error) || error.code !== "NOT_FOUND") throw error;
    }
  }

  async advance(
    event: DispatchRecord,
    slots: RuleSlots,
    takeActive: (record: DispatchRecord) => boolean,
  ): Promise<void> {
    if (!this.d.store.owns(event)) return;
    const current = this.current(event);
    if (!current) return;
    const { record } = current;
    const { receipt, snapshot, snapshotHash, agentTarget } = record;
    const signal = this.d.signal;
    const executor = this.d.executor;
    if (receipt.state === "running") {
      await this.linkTask(record);
      await this.advanceStop(record);
      return;
    }
    const work: TaskDispatchWork = {
      eventId: receipt.eventId,
      dispatchId: receipt.dispatchId,
      runId: receipt.runId,
      attempt: receipt.attempt,
      snapshot,
      snapshotHash,
      ...(agentTarget && { agentTarget }),
    };
    if (receipt.state === "pending" || receipt.state === "claimed") {
      if (!record.retryOf && hasParent(snapshot.source)) await this.projectContinuation(record, snapshot.source);
      // 重开后先检查原快照有效性，过期或已关闭的任务不做目标预检。
      if (!(await this.prepare(record, "check")) || !executor) return;
      const next = this.current(record)?.record.receipt.state;
      if (signal.aborted || (next !== "pending" && next !== "claimed")) return;
      if (!takeRuleSlot(slots, record)) {
        await this.prepare(record, "busy");
        return;
      }
      const ready = await executor.ready(work, signal);
      if (!(await this.prepare(record, ready))) return;
      const prepared =
        !work.agentTarget && typeof ready === "object" && "target" in ready
          ? { ...work, agentTarget: ready.target }
          : work;
      if (!takeActive(record)) {
        await this.prepare(record, "busy");
        return;
      }
      if (prepared.agentTarget?.mode === "resume" && executor.prepareResume) {
        const nativeReady = await executor.prepareResume(prepared, signal);
        if (!(await this.prepare(record, nativeReady))) return;
      }
      // claimed 独立落盘。进程在此中断时，可以证明尚未开始派遣。
      const delivery = await this.beginSending(record, () => executor.dispatch(prepared, signal));
      if (delivery) await this.finishSending(record, () => delivery.result);
      return;
    }
    if (executor && (receipt.state === "sending" || receipt.state === "unknown"))
      await this.finishSending(record, () => executor.inspect(work, signal));
  }

  private async advanceStop(record: OwnedRecord): Promise<void> {
    const { stop, boundExecution: execution, receipt } = record;
    const signal = this.d.signal;
    if (!stop || !execution || signal.aborted) return;
    const send = stop.status === "pending";
    if (!send && stop.status !== "sending" && stop.status !== "unknown") return;
    const executor = this.d.executor;
    const started = send
      ? await this.writeStop(record, stop.status, () => {
          const { outcomes } = this.d.receipts.history(receipt.taskId, this.d.matchesExecution, this.d.onError);
          if (outcomes.get(receipt.dispatchId)?.finishedAt) return "completed";
          return executor?.stop ? "sending" : "unsupported";
        })
      : stop.status;
    if (signal.aborted || (started !== "sending" && started !== "unknown")) return;
    let status: NativeStopStatus = "unknown";
    try {
      const request = { execution, stopId: stop.stopId };
      const operation = send ? executor?.stop : executor?.inspectStop;
      if (operation) status = await operation(request, signal);
    } catch {
      // Reopen and inspect the original intent when the transport cannot prove its result.
    }
    await this.writeStop(record, started, () => status);
  }

  private writeStop(
    record: OwnedRecord,
    previous: StopRecord["status"],
    decide: () => StopRecord["status"],
  ): Promise<StopRecord["status"] | undefined> {
    return this.d.tasks.withTaskWrite(record.receipt.taskId, async () => {
      if (this.d.signal.aborted) return;
      const current = this.current(record);
      const stop = current?.record.stop;
      if (!current || !stop || stop.stopId !== record.stop?.stopId || stop.status !== previous) return;
      const status = decide();
      if (status !== stop.status)
        await this.d.store.write(
          { ...current.record, stop: { ...stop, status, updatedAt: this.d.now().toISOString() } },
          current.version,
        );
      return status;
    });
  }

  private async prepare(event: OwnedRecord, readiness: "check" | TaskDispatchReadiness): Promise<boolean> {
    const { taskId } = event.receipt;
    return this.d.tasks.dependencies.withWrite(() =>
      this.d.tasks.withTaskWrite(taskId, async () => {
        if (this.d.signal.aborted) return false;
        const current = this.current(event);
        if (!current) return false;
        const { record, version } = current;
        const { receipt, snapshot } = record;
        if (receipt.state !== "pending" && receipt.state !== "claimed") return false;
        const task = this.d.task(taskId, "verify");
        const now = this.d.now();
        const source = snapshot.source;
        const continuation = !record.retryOf && hasParent(source) ? this.continuation(source) : null;
        const validateInput = continuation === null || source.kind === "follow-up";
        const next = { ...receipt };
        let claim = record.claim;
        let agentTarget = record.agentTarget;
        const state = typeof readiness === "object" ? readiness.state : readiness;
        if (receipt.cancelRequested) Object.assign(next, { state: "cancelled", reason: null });
        else if (!this.scheduleAllows(record))
          Object.assign(next, { state: "stale_input", reason: "waiting_schedule" });
        else if (
          !record.retryOf &&
          source.kind === "automation" &&
          source.expiresAt &&
          Date.parse(source.expiresAt) <= now.getTime()
        )
          Object.assign(next, { state: "expired", reason: null });
        else if (task?.status === "completed") Object.assign(next, { state: "cancelled", reason: "task_closed" });
        else if (
          continuation === "stale" ||
          (validateInput && task && !sameInput(task, record.retryOf?.taskInput ?? snapshot))
        )
          Object.assign(next, { state: "stale_input", reason: null, detail: "任务输入或执行配置已变化" });
        else if (!task)
          Object.assign(next, { state: "blocked", reason: "task_unavailable", detail: "任务已删除或无法读取" });
        else {
          const original = this.d.retryOriginal(record);
          const blocker = original
            ? this.d.retryTaskIssue(task, original, record.agentTarget)
            : continuation === null
              ? this.d.firstDispatchBlocker(task, record.agentTarget)
              : task.type !== "agent"
                ? "此任务无法继续 Agent 执行"
                : undefined;
          if (blocker) Object.assign(next, { state: "blocked", reason: "task_unavailable", detail: blocker });
          else if (!this.d.retrySourceSafe(record, original)) next.reason = "awaiting_confirmation";
          else if (continuation === "waiting") next.reason = "waiting_resource";
          else if (receipt.reason === "waiting_schedule" || (validateInput && !maySend(task, receipt, now)))
            Object.assign(next, { state: "stale_input", reason: "waiting_schedule" });
          else if (state === "unavailable" || state === "unsupported")
            Object.assign(next, {
              state: "blocked",
              reason: state === "unsupported" ? "target_unsupported" : "target_unavailable",
              ...(typeof readiness === "object" && "detail" in readiness && { detail: readiness.detail }),
            });
          else if (state === "busy" || state === "ready") {
            if (typeof readiness === "object" && "target" in readiness) agentTarget ??= readiness.target;
            if (state === "busy") next.reason = "waiting_resource";
            else {
              next.state = "claimed";
              next.reason = null;
              claim ??= { machineId: this.d.machineId, at: now.toISOString() };
            }
          } else return true;
        }
        const changed =
          next.reason !== receipt.reason || next.state !== receipt.state || agentTarget !== record.agentTarget;
        if (changed)
          await this.d.store.write(
            {
              ...record,
              receipt: next,
              claim,
              ...(agentTarget && { agentTarget }),
              finishedAt: holdsTask(next) ? null : now.toISOString(),
            },
            version,
          );
        return next.state === "claimed" && next.reason === null;
      }),
    );
  }

  sendingIssue(record: OwnedRecord): Partial<DispatchReceipt> | null {
    const { source } = record.snapshot;
    const { taskId } = record.receipt;
    const validateInput = record.retryOf !== undefined || !hasParent(source) || source.kind === "follow-up";
    const task = this.d.task(taskId, "verify");
    const now = this.d.now();
    if (!this.scheduleAllows(record)) return { state: "stale_input", reason: "waiting_schedule" };
    if (
      !record.retryOf &&
      source.kind === "automation" &&
      source.expiresAt &&
      Date.parse(source.expiresAt) <= now.getTime()
    )
      return { state: "expired", reason: null };
    if (!task) return { state: "blocked", reason: "task_unavailable", detail: "任务已删除或无法读取" };
    if (task.status === "completed") return { state: "cancelled", reason: "task_closed" };
    if (task.recoveryProblem) return { state: "blocked", reason: "task_unavailable", detail: task.recoveryProblem };
    const original = this.d.retryOriginal(record);
    const blocker = original
      ? this.d.retryTaskIssue(task, original, record.agentTarget)
      : hasParent(source)
        ? task.type === "agent" && this.continuation(source) === "ready"
          ? undefined
          : "原执行目标已失效"
        : this.d.firstDispatchBlocker(task, record.agentTarget);
    if (blocker) return { state: "blocked", reason: "task_unavailable", detail: blocker };
    if (validateInput && !sameInput(task, record.retryOf?.taskInput ?? record.snapshot))
      return { state: "stale_input", reason: null, detail: "任务输入或执行配置已变化" };
    if (validateInput && !maySend(task, record.receipt, now))
      return { state: "stale_input", reason: "waiting_schedule", detail: "尚未到最早派遣时间" };
    return null;
  }

  private async beginSending(
    event: OwnedRecord,
    start: () => Promise<TaskDispatchResult>,
  ): Promise<{ result: Promise<TaskDispatchResult> } | null> {
    const { taskId } = event.receipt;
    return this.d.tasks.dependencies.withWrite(() =>
      this.d.tasks.withTaskWrite(taskId, async () => {
        if (this.d.signal.aborted) return null;
        const current = this.current(event);
        if (!current) return null;
        const { record, version } = current;
        if (record.receipt.state !== "claimed" || record.receipt.cancelRequested) return null;
        const settle = (receipt: Partial<DispatchReceipt>, expected: string) =>
          this.d.store.write(
            { ...record, receipt: { ...record.receipt, ...receipt }, finishedAt: this.d.now().toISOString() },
            expected,
          );
        const blocked = this.sendingIssue(record);
        if (blocked) {
          await settle(blocked, version);
          return null;
        }
        if (!this.d.retrySourceSafe(record)) return null;
        await this.d.store.write({ ...record, receipt: { ...record.receipt, state: "sending" } }, version, () => {
          this.d.signal.throwIfAborted();
        });
        if (this.d.signal.aborted) return null;
        const finalIssue = this.sendingIssue(record);
        if (finalIssue) {
          const sending = this.current(event);
          if (sending) await settle(finalIssue, sending.version);
          return null;
        }
        // Invoke synchronously under the same graph reservation as the last read. Native I/O finishes
        // outside the reservation so an active execution cannot hold the graph queue.
        try {
          return { result: start().catch(() => "unknown" as const) };
        } catch {
          return { result: Promise.resolve("unknown") };
        }
      }),
    );
  }

  private scheduleAllows(record: OwnedRecord): boolean {
    const { source } = record.snapshot;
    if (record.retryOf || (source.kind !== "follow-up" && source.kind !== "automation")) return true;
    return this.d.scheduleAdmission?.(source, record.receipt.taskId) ?? false;
  }

  private async finishSending(event: OwnedRecord, send: () => Promise<TaskDispatchResult>): Promise<void> {
    if (this.d.signal.aborted) return;
    const state = this.current(event)?.record.receipt.state;
    if (state !== "sending" && state !== "unknown") return;
    let result: TaskDispatchResult;
    try {
      result = await send();
    } catch {
      result = "unknown";
    }
    const record = await this.d.tasks.withTaskWrite(event.receipt.taskId, async () => {
      if (this.d.signal.aborted) return null;
      const current = this.current(event);
      if (!current) return null;
      const { record, version } = current;
      const receipt = { ...record.receipt };
      if (receipt.state !== "sending" && receipt.state !== "unknown") return null;
      if (typeof result === "object" && result.state === "blocked") {
        return this.d.store.write(
          {
            ...record,
            receipt: {
              ...receipt,
              state: "blocked",
              reason: result.reason ?? "task_unavailable",
              detail: result.detail,
            },
            finishedAt: this.d.now().toISOString(),
          },
          version,
        );
      }
      const source = record.snapshot.source;
      if (
        hasParent(source) &&
        (result === "accepted" ||
          (typeof result === "object" &&
            fingerprint(result.execution.sessionBinding) !== fingerprint(source.parent.sessionBinding)))
      )
        result = "unknown";
      const now = this.d.now().toISOString();
      if (result === "accepted" || typeof result === "object") {
        receipt.state = "running";
        receipt.reason = null;
        return this.d.store.write(
          {
            ...record,
            receipt,
            startedAt: now,
            ...(typeof result === "object" && { boundExecution: result.execution }),
          },
          version,
        );
      }
      // A known owner is different from an uncertain write. Only an explicit no-write result can return to admission.
      if (result === "busy" && receipt.state === "sending" && !receipt.cancelRequested) {
        return this.d.store.write(
          { ...record, receipt: { ...receipt, state: "claimed", reason: "waiting_resource" } },
          version,
        );
      }
      if (
        result === "unsupported" ||
        ((result === "not_sent" || (result === "busy" && receipt.state === "sending")) && receipt.cancelRequested)
      ) {
        receipt.state = receipt.cancelRequested ? "cancelled" : "blocked";
        receipt.reason = receipt.cancelRequested ? null : "target_unsupported";
        return this.d.store.write({ ...record, receipt, finishedAt: now }, version);
      }
      if (result === "not_sent" && !this.scheduleAllows(record)) {
        return this.d.store.write(
          { ...record, receipt: { ...receipt, state: "stale_input", reason: "waiting_schedule" }, finishedAt: now },
          version,
        );
      }
      receipt.state = result === "not_sent" ? "claimed" : "unknown";
      receipt.reason = result === "not_sent" ? "waiting_resource" : "awaiting_confirmation";
      if (receipt.state === record.receipt.state && receipt.reason === record.receipt.reason) return null;
      return this.d.store.write({ ...record, receipt }, version);
    });
    if (record?.receipt.state === "running") await this.linkTask(record);
  }

  private async linkTask(event: OwnedRecord): Promise<void> {
    if (this.d.signal.aborted) return;
    const record = this.current(event)?.record;
    if (!record || record.receipt.state !== "running") return;
    const { receipt, startedAt } = record;
    const task = this.d.task(receipt.taskId);
    const id = `sys-${receipt.runId}-dispatched`;
    if (!task || task.readOnly || task.comments.some((comment) => comment.id === id)) return;
    try {
      await this.d.tasks.addComment(
        task.id,
        {
          id,
          at: startedAt ?? receipt.acceptedAt,
          source: "system",
          run: receipt.runId,
          event: "dispatched",
          body: "已派发",
        },
        () => this.d.signal.throwIfAborted(),
      );
    } catch (error) {
      if (!isHuhuError(error) || error.code !== "NOT_FOUND") throw error;
    }
  }
}
