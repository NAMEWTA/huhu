import { createHash, randomUUID } from "node:crypto";
import { HuhuError, errors, type CapabilityResult } from "@huhu/contracts";
import type { CapabilityDefinition } from "./capabilities/define.js";
import { canonicalJson } from "./idempotency.js";
import {
  knowledgeSurface,
  type KnowledgeAccessGate,
  type KnowledgeActor,
  type KnowledgeBinding,
} from "./knowledge-access.js";
import type { RecentNotesQuery } from "./knowledge-binding.js";
import type { DispatcherDeps } from "./dispatcher.js";

export const intentDigest = (value: unknown) => createHash("sha256").update(canonicalJson(value)).digest("hex");

export function completedDesktopNoteDeletion(
  actor: KnowledgeActor,
  capability: string,
  binding: KnowledgeBinding | undefined,
  data: unknown,
): boolean {
  if (
    capability !== "notes.delete" ||
    actor.caller !== "desktop" ||
    actor.subject !== "desktop" ||
    !binding?.managedDelete
  )
    return false;
  const path = binding.paths[0];
  const receipt = data as { status?: string; path?: string } | null | undefined;
  return path !== undefined && receipt?.status === "removed" && receipt.path === path;
}

export function dispatchFailure(e: HuhuError): CapabilityResult<never> {
  return { ok: false, error: e.toJSON() };
}

export class DispatchResults {
  private readonly activeOperation = new Map<string, Promise<CapabilityResult<unknown>>>();
  constructor(private readonly d: Pick<DispatcherDeps, "operations" | "knowledgeAccess" | "log" | "readOnly">) {}
  isActive(operationId: string) {
    return this.activeOperation.has(operationId);
  }
  projectKnowledge(
    actor: KnowledgeActor & { verifyVisibility?: (guard: ReturnType<KnowledgeAccessGate["guard"]>) => boolean },
    capability: string,
    binding: KnowledgeBinding | undefined,
    result: CapabilityResult<unknown>,
    executing = false,
    recentNotes?: RecentNotesQuery,
  ): CapabilityResult<unknown> {
    const knowledge = this.d.knowledgeAccess;
    if (!knowledge || !knowledgeSurface(capability)) return result;
    const guard = knowledge.guard(actor, executing);
    try {
      if (result.ok && actor.verifyVisibility && !actor.verifyVisibility(guard))
        return dispatchFailure(errors.notFound("资料不存在或不可访问"));
      if (!guard.active) return result;
      if (result.ok && completedDesktopNoteDeletion(actor, capability, binding, result.data)) return result;
      if (result.ok)
        return { ...result, data: knowledge.project(actor, capability, binding, result.data, executing, recentNotes) };
      guard.assert(binding);
      const authorizedRevision =
        capability === "knowledge.read" && result.error.details?.["reason"] === "REVISION_UNAVAILABLE";
      return result.error.code === "NOT_FOUND" && !authorizedRevision
        ? dispatchFailure(errors.notFound("资料不存在或不可访问"))
        : result;
    } catch (error) {
      return dispatchFailure(error instanceof HuhuError ? error : errors.notFound("资料不存在或不可访问"));
    }
  }

  cancelled(operationId?: string): CapabilityResult<never> {
    return dispatchFailure(
      new HuhuError("INVALID_INPUT", "调用在执行前已取消", {
        details: { outcome: "not-accepted", ...(operationId && { operationId }) },
      }),
    );
  }

  projectOutput(
    def: CapabilityDefinition,
    result: Extract<CapabilityResult<unknown>, { ok: true }>,
    operationId?: string,
  ): CapabilityResult<unknown> {
    try {
      const parsed = def.output.safeParse(result.data);
      if (parsed.success) return { ...result, data: parsed.data };
    } catch {
      // A throwing custom schema is handled the same way as a rejected output.
    }
    const correlationId = randomUUID();
    const verification = "invalid-output";
    this.d.log?.("error", `能力 ${def.name} 的输出不符合公开契约`, {
      correlationId,
      ...(operationId && { operationId }),
    });
    if (def.scope !== "read") return this.uncertain(operationId, { correlationId, verification });
    return dispatchFailure(
      new HuhuError("INTERNAL", "调用输出不符合公开契约", { details: { correlationId, verification } }),
    );
  }

  uncertain(operationId?: string, extra?: Record<string, unknown>) {
    return dispatchFailure(
      new HuhuError("INTERNAL", "调用结果待核实", {
        retryable: false,
        details: { ...extra, ...(operationId && { operationId }), outcome: "unknown" },
      }),
    );
  }

  replayRecovered(
    def: CapabilityDefinition,
    actor: KnowledgeActor,
    owner: string,
    intentKey: string,
    input: unknown,
  ): CapabilityResult<unknown> {
    const entry = this.d.operations?.ledger.lookup(owner, { capability: def.name, intentKey });
    if (!entry) return this.uncertain();
    if (entry.input !== intentDigest(input)) return dispatchFailure(errors.idempotencyMismatch());
    if (entry.phase === "accepted" || entry.phase === "paused") return this.uncertain(entry.operationId);
    const result = entry.result.ok ? this.projectOutput(def, entry.result, entry.operationId) : entry.result;
    return this.projectKnowledge(actor, def.name, entry.knowledge, result);
  }

  async durable(
    def: CapabilityDefinition,
    claim: { owner: string; capability: string; key: string; input: unknown; knowledge?: KnowledgeBinding },
    signal: AbortSignal,
    execute: (operationId: string) => Promise<CapabilityResult<unknown>>,
    mode: "ordinary" | "command" | "step" = "ordinary",
  ): Promise<CapabilityResult<unknown>> {
    const ledger = this.d.operations?.ledger;
    if (this.d.readOnly) return dispatchFailure(errors.readOnlyVault());
    if (!ledger) return dispatchFailure(errors.invalidInput("此能力需要可写的持久操作记录"));
    if (signal.aborted) return this.cancelled();
    try {
      const { entry, mismatch, fresh } = ledger.claim(
        claim.owner,
        claim.capability,
        claim.key,
        claim.input,
        undefined,
        claim.knowledge,
      );
      const { operationId } = entry;
      if (mismatch) return dispatchFailure(errors.idempotencyMismatch());
      if (!fresh && entry.knowledge?.stamp !== claim.knowledge?.stamp)
        return dispatchFailure(errors.notFound("资料不存在或不可访问"));
      const processing = this.activeOperation.get(operationId);
      if (processing) return processing;
      if (entry.phase === "accepted" && !fresh) return this.uncertain(operationId);
      if (entry.phase !== "accepted" && (entry.phase !== "paused" || mode === "ordinary")) {
        return entry.result.ok ? this.projectOutput(def, entry.result, operationId) : entry.result;
      }
      const admitted = entry.phase === "accepted" ? entry : ledger.resume(entry);
      const task = Promise.resolve().then(async () => {
        if (signal.aborted) return ledger.complete(admitted, "failed", this.cancelled(operationId)).result;
        const executed = await execute(operationId);
        if (!executed.ok) {
          const failure = { ...executed.error, details: { ...executed.error.details, operationId } };
          if (executed.error.details?.["verification"] === "invalid-output") {
            return ledger.complete(admitted, "invalid-output", this.uncertain(operationId, failure.details)).result;
          }
          const outcome = executed.error.details?.["outcome"];
          const known =
            outcome !== "unknown" &&
            failure.code !== "INTERNAL" &&
            (mode !== "step" || failure.code !== "WRITE_PARTIAL" || outcome === "not-accepted");
          const pause =
            known &&
            mode !== "ordinary" &&
            (executed.error.details?.["extensionStep"] === "not-admitted" || outcome === "not-accepted");

          return ledger.complete(
            admitted,
            pause ? "paused" : known ? "failed" : "unknown",
            known ? { ok: false, error: failure } : this.uncertain(operationId, failure.details),
          ).result;
        }
        return ledger.complete(admitted, "completed", { ...executed, opId: operationId }).result;
      });
      this.activeOperation.set(operationId, task);
      try {
        return await task;
      } finally {
        this.activeOperation.delete(operationId);
      }
    } catch (error) {
      return dispatchFailure(
        error instanceof HuhuError
          ? error
          : new HuhuError("INTERNAL", "无法核实持久操作", { retryable: false, details: { outcome: "unknown" } }),
      );
    }
  }
}
