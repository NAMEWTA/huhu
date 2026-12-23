import { createHash } from "node:crypto";
import type { TaskExecution } from "@huhu/contracts";
import type { HuhuApi } from "@huhu/kernel";
import {
  AgentDispatchInputSchema,
  AgentDispatchResponseSchema,
  AgentDispatchTargetInfoSchema,
  AgentDispatchTargetSchema,
  AgentNativeStopStatusSchema,
} from "@huhu/plugin-homecli/engine";
import { agentById, dispatchTargetReason } from "@huhu/plugin-homecli/shared";
import { z } from "zod";
import type { TaskDispatchExecutor, TaskDispatchReadiness, TaskDispatchResult, TaskDispatchWork } from "./dispatch.js";
import { dispatchSnapshotText, fingerprint } from "./dispatch-store.js";
import { AgentReplyResult } from "./native-replies.js";

const Targets = z.array(AgentDispatchTargetInfoSchema);
const InputText = AgentDispatchInputSchema.shape.input;
// These targets cannot accept controlled input with the selected configuration.
// Missing installations, changed binaries and transient probe failures stay unavailable.
const Unsupported = new Set([
  "manual_launch_only",
  "HEADLESS_UNSUPPORTED",
  "controlled_arguments_unsupported",
  "dispatch_environment_unavailable",
  "controlled_home_unsafe",
  "provider_binary_unsafe",
  "provider_option_unsupported",
  "provider_version_unsupported",
  "app_server_unavailable",
  "app_server_protocol_unsupported",
  "claude_mode_unsupported",
  "claude_model_unsupported",
  "claude_bidirectional_stream_required",
  "claude_control_protocol_unsupported",
  "pi_rpc_protocol_unsupported",
  "workspace_write_profile_unsupported",
  "workspace_write_bridge_unverified",
  "resume_bridge_unverified",
  "remote_provider_unsupported",
  "remote_bridge_unverified",
  "native_executable_required",
  "provider_acceptance_unavailable",
  "provider_generation_unavailable",
  "native_resume_evidence_unavailable",
]);
const Busy = new Set(["input_owned", "binding_unverified", "history_writer_busy"]);
const StopResult = z.strictObject({ status: AgentNativeStopStatusSchema });
type TargetReadiness = {
  state: Extract<TaskDispatchReadiness, string>;
  reason?: string;
  target?: NonNullable<TaskDispatchWork["agentTarget"]>;
};
type Listing = z.infer<typeof Targets>;
type ListWorkspace = (spaceId: string) => Promise<Listing>;

function executionText(body: string, instructions?: string): string {
  const text = instructions ? `${body}\n\n${instructions}` : body;
  // The terminal contract permits LF. The saved Markdown and snapshot hash retain their original bytes.
  return text.replace(/\r\n/g, "\n");
}

function textOf({ snapshot }: TaskDispatchWork): string {
  return dispatchSnapshotText(snapshot);
}

function errorCode(error: unknown): unknown {
  return error && typeof error === "object" && "code" in error ? error.code : undefined;
}

export function createAgentDispatchExecutor(
  api: Pick<HuhuApi, "call"> & { vault: Pick<HuhuApi["vault"], "vaultId"> },
  machineId: string,
  inDirectory: <T>(spaceId: string | null, taskId: string, run: () => Promise<T>) => Promise<T> = (_id, _task, run) =>
    run(),
): TaskDispatchExecutor {
  const scope = { vaultId: api.vault.vaultId, machineId };
  const keyOf = ({ snapshot, dispatchId, runId, attempt }: TaskDispatchWork) => ({
    ...scope,
    taskId: snapshot.taskId,
    dispatchId,
    runId,
    attempt,
  });
  const dispatchInput = (work: TaskDispatchWork) =>
    AgentDispatchInputSchema.safeParse({
      ...keyOf(work),
      eventIds: [work.eventId],
      inputSnapshotRef: work.eventId,
      inputSnapshotHash: work.snapshotHash,
      input: textOf(work),
      target: work.agentTarget,
      ...(work.snapshot.mcpAuthorization && { mcpAuthorization: work.snapshot.mcpAuthorization }),
    });

  const outcome = (
    receipt: z.infer<typeof AgentDispatchResponseSchema>,
    work: TaskDispatchWork,
  ): Exclude<TaskDispatchResult, "unsupported"> => {
    if (receipt.status === "not_sent" && definitelyUnsent(receipt)) {
      return receipt.reason === "task_admission_revoked" && receipt.detail
        ? { state: "blocked", detail: receipt.detail }
        : "not_sent";
    }
    const { execution, providerAcceptance } = receipt;
    if (receipt.status !== "accepted" || !execution || !providerAcceptance || !work.agentTarget) return "unknown";
    const confirmed =
      receipt.nativeWrite === undefined
        ? receipt.coreWrite !== "not_sent"
        : receipt.nativeWrite === "provider_accepted" &&
          providerAcceptance.nativeTurnId &&
          execution.sessionBinding.nativeSessionId;
    if (!confirmed) return "unknown";
    const { sessionBinding, ...identity } = execution;
    const { machineId, ...expectedIdentity } = keyOf(work);
    const target = work.agentTarget;
    const remote = target.mode !== "resume" ? target.host : undefined;
    if (
      sessionBinding.machineId !== (remote?.machineId ?? machineId) ||
      fingerprint(identity) !== fingerprint(expectedIdentity)
    )
      return "unknown";
    if (
      remote &&
      (sessionBinding.coreId !== remote.coreId ||
        !sessionBinding.coreAddress.includes("/") ||
        receipt.nativeWrite !== "provider_accepted")
    )
      return "unknown";
    if (
      target.mode === "existing"
        ? fingerprint(sessionBinding) !== fingerprint(target.binding)
        : sessionBinding.provider !== target.provider
    )
      return "unknown";
    if (target.mode === "resume" && sessionBinding.nativeSessionId !== target.nativeSessionId) return "unknown";
    const sha256 = createHash("sha256").update(textOf(work)).digest("hex");
    return providerAcceptance.inputSha256 === sha256 &&
      fingerprint(providerAcceptance.execution) === fingerprint(execution)
      ? { state: "accepted", execution }
      : "unknown";
  };

  async function listTargets(
    spaceId: string,
    signal: AbortSignal,
    includeResume: boolean,
    options?: unknown,
  ): Promise<Listing> {
    return Targets.parse(
      await api.call(
        "homecli.workspaces.targets",
        { ...scope, spaceId, ...(!includeResume && { includeResume: false }), ...(options ? { options } : {}) },
        { signal },
      ),
    );
  }

  async function historyReadiness(
    execution: TaskExecution,
    text: string,
    frozen: TaskDispatchWork["agentTarget"],
    signal: AbortSignal,
    list?: ListWorkspace,
  ) {
    const { spaceId, provider, model, effort, fast, target: preference } = execution;
    if (preference?.mode !== "resume" || provider !== "codex" || !preference.history || model || effort || fast) {
      return { state: "unsupported" as const, reason: "native_resume_evidence_unavailable" };
    }
    const history = preference.history;
    if (
      !spaceId ||
      history.machineId !== machineId ||
      history.spaceId !== spaceId ||
      !InputText.safeParse(text).success
    ) {
      return { state: "unavailable" as const, reason: "history_selection_changed" };
    }
    if (frozen?.mode === "resume") {
      if (
        frozen.spaceId !== spaceId ||
        frozen.provider !== provider ||
        frozen.nativeSessionId !== preference.nativeSessionId ||
        frozen.spaceRevision !== preference.history.spaceRevision ||
        fingerprint(frozen.history) !== fingerprint(preference.history) ||
        !frozen.configurationId
      ) {
        return { state: "unavailable" as const, reason: "history_selection_changed" };
      }
      // Restore may change the rollout revision. Only the original dispatch may replay its binding.
      return { state: "ready" as const, target: frozen };
    }
    let listing: z.infer<typeof Targets>;
    try {
      listing = await (list ? list(spaceId) : listTargets(spaceId, signal, true));
    } catch (error) {
      signal.throwIfAborted();
      const code = errorCode(error);
      if (code === "PLUGIN_DISABLED" || code === "ENGINE_CLOSING" || code === "HERDR_UNAVAILABLE")
        return { state: "busy" as const, reason: code };
      if (code === "NOT_FOUND" || code === "INVALID_INPUT" || code === "PERMISSION_DENIED")
        return { state: "unavailable" as const, reason: code };
      throw error;
    }
    signal.throwIfAborted();
    const matches = listing.filter(
      (row) =>
        row.mode === "resume" &&
        row.spaceId === spaceId &&
        row.provider === provider &&
        row.nativeSessionId === preference.nativeSessionId &&
        row.spaceRevision === history.spaceRevision &&
        fingerprint(row.history) === fingerprint(history),
    );
    const row = matches.length === 1 ? matches[0] : undefined;
    if (!row) return { state: "unavailable" as const, reason: "history_selection_changed" };
    const selected = AgentDispatchTargetSchema.safeParse({
      mode: "resume",
      spaceId,
      provider,
      nativeSessionId: row.nativeSessionId,
      history: row.history,
      spaceRevision: row.spaceRevision,
      configurationId: row.configurationId,
    });
    if (row.available && selected.success) return { state: "ready" as const, target: selected.data };
    const reason = row.reason ?? "history_selection_changed";
    if (Unsupported.has(reason)) return { state: "unsupported" as const, reason };
    if (Busy.has(reason)) return { state: "busy" as const, reason, ...(selected.success && { target: selected.data }) };
    return { state: "unavailable" as const, reason };
  }

  async function targetReadiness(
    execution: TaskExecution,
    text: string,
    frozen: TaskDispatchWork["agentTarget"],
    signal: AbortSignal,
    list?: ListWorkspace,
  ): Promise<TargetReadiness> {
    const preference = execution.target ?? { mode: "new" };
    const { spaceId, provider, model, effort, fast, profile } = execution;
    if (preference.mode === "resume") return historyReadiness(execution, text, frozen, signal, list);
    if (!spaceId || !InputText.safeParse(text).success)
      return { state: "unavailable", reason: "invalid_dispatch_input" };
    const option = agentById(provider ?? "")?.options.models?.find((item) => item.id === model);
    if ((model && !option) || (effort && !option?.efforts.includes(effort)) || (fast && !option?.fast))
      return { state: "unavailable", reason: "model_unavailable" };
    const options =
      preference.mode === "new"
        ? { ...(model != null && { model }), ...(effort != null && { effort }), fast, ...(profile && { profile }) }
        : undefined;
    let listing: z.infer<typeof Targets>;
    try {
      listing = await (list && preference.mode === "existing"
        ? list(spaceId)
        : listTargets(spaceId, signal, false, options));
    } catch (error) {
      signal.throwIfAborted();
      const code = errorCode(error);
      if (code === "PLUGIN_DISABLED" || code === "ENGINE_CLOSING" || code === "HERDR_UNAVAILABLE")
        return { state: "busy", reason: code };
      if (code === "NOT_FOUND" || code === "INVALID_INPUT" || code === "PERMISSION_DENIED")
        return { state: frozen ? "busy" : "unavailable", reason: code };
      throw error;
    }
    signal.throwIfAborted();
    const matches = listing.filter((item) => {
      if (item.mode !== preference.mode || item.spaceId !== spaceId) return false;
      if (preference.mode === "existing")
        return item.sessionId === preference.sessionId && (!provider || item.provider === provider);
      return item.provider === provider;
    });
    const target = matches.length === 1 ? matches[0] : undefined;
    const reason =
      target?.reason ?? (preference.mode === "existing" ? "session_unavailable" : "configuration_unavailable");
    if (!target) return { state: frozen ? "busy" : "unavailable", reason };
    if (reason === "session_ended") return { state: "unavailable", reason };
    if (Unsupported.has(reason)) return { state: frozen ? "busy" : "unsupported", reason };
    const selected = AgentDispatchTargetSchema.safeParse(
      preference.mode === "existing"
        ? {
            mode: "existing",
            spaceId,
            spaceRevision: target.spaceRevision,
            binding: target.binding,
            ...(target.host && { host: target.host }),
          }
        : {
            mode: "new",
            spaceId,
            provider,
            spaceRevision: target.spaceRevision,
            configurationId: target.configurationId,
            ...options,
            ...(target.host && { host: target.host }),
          },
    );
    if (frozen && selected.success && fingerprint(frozen) !== fingerprint(selected.data))
      return { state: "busy", reason: "binding_unverified" };
    if (target.available && selected.success) return { state: "ready", target: selected.data };
    if (Busy.has(reason)) return { state: "busy", reason, ...(selected.success && { target: selected.data }) };
    return { state: frozen ? "busy" : "unavailable", reason };
  }

  return {
    async ready(work, signal): Promise<TaskDispatchReadiness> {
      const result = await inDirectory(work.snapshot.execution.spaceId, work.snapshot.taskId, () =>
        targetReadiness(work.snapshot.execution, textOf(work), work.agentTarget, signal),
      ).catch((error: unknown): TargetReadiness => {
        signal.throwIfAborted();
        if (errorCode(error) === "SPACE_INVALID" || errorCode(error) === "NOT_FOUND")
          return { state: work.agentTarget ? "busy" : "unavailable", reason: "SPACE_INVALID" };
        throw error;
      });
      if (
        (result.state === "unsupported" || result.state === "unavailable") &&
        result.reason &&
        work.snapshot.execution.target?.mode !== "resume"
      ) {
        return { state: result.state, detail: dispatchTargetReason(result.reason) };
      }
      return result.target && (result.state === "ready" || result.state === "busy")
        ? { state: result.state, target: result.target }
        : result.state;
    },

    targetEligibility(requests, signal, taskId) {
      const historySpaces = new Set(
        requests
          .filter(({ execution }) => execution.target?.mode === "resume")
          .map(({ execution }) => execution.spaceId),
      );
      const listings = new Map<string, Promise<Listing>>();
      const list: ListWorkspace = (spaceId) => {
        const prior = listings.get(spaceId);
        if (prior) return prior;
        const pending = listTargets(spaceId, signal, historySpaces.has(spaceId));
        listings.set(spaceId, pending);
        return pending;
      };
      return Promise.all(
        requests.map(async ({ execution, body, instructions }) => {
          const { state, reason } = await inDirectory(execution.spaceId, taskId ?? "", () =>
            targetReadiness(execution, executionText(body, instructions), undefined, signal, list),
          ).catch((error: unknown) => {
            signal.throwIfAborted();
            if (errorCode(error) === "SPACE_INVALID" || errorCode(error) === "NOT_FOUND")
              return { state: "unavailable" as const, reason: "SPACE_INVALID" };
            throw error;
          });
          return { state, ...(reason && { reason }) };
        }),
      );
    },

    async prepareResume(work, signal) {
      const input = dispatchInput(work);
      if (!input.success) return "unsupported";
      try {
        const { input: body, ...intent } = input.data;
        const inputSha256 = createHash("sha256").update(body).digest("hex");
        const receipt = AgentDispatchResponseSchema.parse(
          await inDirectory(intent.target.spaceId, work.snapshot.taskId, () =>
            api.call("homecli.runs.dispatch", { ...intent, inputSha256 }, { idempotencyKey: work.dispatchId, signal }),
          ),
        );
        signal.throwIfAborted();
        if (
          receipt.status === "unsupported" &&
          (receipt.reason === "history_selection_changed" || receipt.reason === "AGENT_DISABLED")
        )
          return "unavailable";
        if (receipt.status === "unsupported") return "unsupported";
        return receipt.status === "not_sent" && receipt.reason === "resume_ready" && definitelyUnsent(receipt)
          ? "ready"
          : "busy";
      } catch (error) {
        signal.throwIfAborted();
        return errorCode(error) === "IDEMPOTENCY_MISMATCH" ? "unavailable" : "busy";
      }
    },

    async dispatch(work, signal) {
      const input = dispatchInput(work);
      if (!input.success) return "unsupported";
      try {
        const value = await inDirectory(input.data.target.spaceId, work.snapshot.taskId, () =>
          api.call("homecli.runs.dispatch", input.data, { idempotencyKey: work.dispatchId, signal }),
        );
        signal.throwIfAborted();
        const receipt = AgentDispatchResponseSchema.parse(value);
        if (definitelyUnsent(receipt)) {
          if (receipt.status === "unsupported")
            return { state: "blocked", reason: "target_unsupported", detail: dispatchTargetReason(receipt.reason) };
          if (receipt.status === "busy") return "busy";
        }
        return outcome(receipt, work);
      } catch (error) {
        signal.throwIfAborted();
        const code = errorCode(error);
        // The Agent checks space and binding before recording a write intent.
        if (code === "SPACE_INVALID" || code === "VERSION_CONFLICT") return "not_sent";
        return "unknown";
      }
    },

    async inspect(work, signal) {
      const value = await api.call("homecli.runs.inspect", keyOf(work), { signal });
      signal.throwIfAborted();
      return outcome(AgentDispatchResponseSchema.parse(value), work);
    },

    async answer(input, signal) {
      return AgentReplyResult.parse(
        await api.call("homecli.runs.answer", input, { idempotencyKey: input.replyId, signal }),
      );
    },

    async inspectAnswer(input, signal) {
      return AgentReplyResult.parse(await api.call("homecli.runs.answer.inspect", input, { signal }));
    },

    async stop(input, signal) {
      return StopResult.parse(await api.call("homecli.runs.stop", input, { idempotencyKey: input.stopId, signal }))
        .status;
    },

    async inspectStop(input, signal) {
      return StopResult.parse(await api.call("homecli.runs.stop.inspect", input, { signal })).status;
    },
  };
}

function definitelyUnsent(receipt: z.infer<typeof AgentDispatchResponseSchema>): boolean {
  return (
    receipt.coreWrite === "not_sent" &&
    (receipt.nativeWrite === undefined || receipt.nativeWrite === "not_sent") &&
    !receipt.providerAcceptance
  );
}
