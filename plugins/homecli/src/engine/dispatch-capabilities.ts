import {
  errors,
  ExecutionBindingSchema,
  ExecutionSessionBindingSchema,
  TaskExecutionProfileSchema,
  TaskHistorySelectionSchema,
} from "@huhu/contracts";
import { defineCapability as def, type HuhuApi } from "@huhu/kernel";
import { z } from "zod";
import type { AgentDispatch } from "./dispatch.js";
import type { RemoteTaskDispatch } from "./remote-task-dispatch.js";
import {
  DispatchHost,
  DispatchInput,
  DispatchLookup,
  LaunchOptions,
  ProviderAcceptance,
  ResumePrepareInput,
} from "./dispatch-store.js";
import { NativeAnswer, NativeAnswerStatus } from "./native-answer.js";
import { NativeStop, NativeStopStatus } from "./native-stop.js";

const CapabilityState = z.object({
  state: z.enum(["available", "conditional", "runtime_check", "unsupported"]),
  reason: z.string().optional(),
});
export const AgentDispatchTargetInfoSchema = z.object({
  mode: z.enum(["new", "existing", "resume"]),
  provider: z.string(),
  spaceId: z.string(),
  spaceRevision: z.number().int(),
  configurationId: z.string().nullable(),
  sessionId: z.string().optional(),
  nativeSessionId: z.string().optional(),
  history: TaskHistorySelectionSchema.optional(),
  historyTitle: z.string().optional(),
  binding: ExecutionSessionBindingSchema.nullable(),
  host: DispatchHost.optional(),
  available: z.boolean(),
  reason: z.string().nullable(),
  profile: TaskExecutionProfileSchema.optional(),
  capabilities: z
    .object({
      interactive: CapabilityState,
      dispatch: CapabilityState,
      liveSession: CapabilityState,
      coldResume: CapabilityState,
      structuredReply: CapabilityState,
      structuredResult: CapabilityState,
      stop: CapabilityState,
      workspaceRead: CapabilityState,
      workspaceWrite: CapabilityState,
      command: CapabilityState,
      mcp: CapabilityState,
    })
    .optional(),
});
export const AgentDispatchResponseSchema = z.object({
  status: z.enum(["accepted", "busy", "unsupported", "unknown", "not_sent"]),
  reason: z.string().nullable(),
  detail: z.string().optional(),
  acceptedAt: z.iso.datetime().nullable(),
  execution: ExecutionBindingSchema.nullable(),
  ownerActive: z.boolean(),
  coreWrite: z.enum(["not_sent", "core_written", "unknown"]),
  nativeWrite: z.enum(["not_sent", "unknown", "provider_accepted"]).optional(),
  providerAcceptance: ProviderAcceptance.nullable(),
});

export function registerDispatch(api: HuhuApi, dispatch: AgentDispatch, remote?: RemoteTaskDispatch): void {
  const trust = (caller: string) => {
    if (caller !== "plugin:tasks") throw errors.permissionDenied("Agent 任务派遣");
  };
  const internal = { plugin: "homecli", exposable: false, defaultExposed: false } as const;
  api.defineCapability(
    def({
      ...internal,
      name: "homecli.workspaces.targets",
      scope: "read",
      input: DispatchLookup.pick({ vaultId: true, machineId: true }).extend({
        spaceId: z.string().min(1),
        options: LaunchOptions.optional(),
        mode: z.literal("snapshot").optional(),
        includeResume: z.literal(false).optional(),
        taskMcp: z.boolean().optional(),
      }),
      output: z.array(AgentDispatchTargetInfoSchema),
      handler: ({ caller, signal }, input) => {
        trust(caller);
        return remote?.handles(input.spaceId) ? remote.targets(input, signal) : dispatch.targets(input, signal);
      },
    }),
  );
  api.defineCapability(
    def({
      ...internal,
      name: "homecli.runs.dispatch",
      scope: "execute",
      idempotency: "handler",
      input: z.union([DispatchInput, ResumePrepareInput]),
      output: AgentDispatchResponseSchema,
      handler: ({ caller, signal }, input) => {
        trust(caller);
        if ("inputSha256" in input) return dispatch.prepareResume(input, signal);
        if (remote?.has(input.dispatchId)) return remote.dispatch(input, signal);
        return remote?.handles(input.target.spaceId) && !dispatch.has(input.dispatchId)
          ? remote.dispatch(input, signal)
          : dispatch.dispatch(input, signal);
      },
    }),
  );
  api.defineCapability(
    def({
      ...internal,
      name: "homecli.runs.inspect",
      scope: "read",
      input: DispatchLookup,
      output: AgentDispatchResponseSchema,
      handler: ({ caller, signal }, input) => {
        trust(caller);
        return remote?.has(input.dispatchId) ? remote.inspect(input, signal) : dispatch.inspect(input, signal);
      },
    }),
  );
  const answerOutput = z.strictObject({ status: NativeAnswerStatus });
  api.defineCapability(
    def({
      ...internal,
      name: "homecli.runs.answer",
      scope: "execute",
      idempotency: "handler",
      input: NativeAnswer,
      output: answerOutput,
      handler: async ({ caller, signal }, input) => {
        trust(caller);
        return {
          status: remote?.has(input.execution.dispatchId)
            ? NativeAnswerStatus.parse(await remote.control(input, "answer", true, signal))
            : await dispatch.answer(input, true, signal),
        };
      },
    }),
  );
  api.defineCapability(
    def({
      ...internal,
      name: "homecli.runs.answer.inspect",
      scope: "read",
      input: NativeAnswer,
      output: answerOutput,
      handler: async ({ caller, signal }, input) => {
        trust(caller);
        return {
          status: remote?.has(input.execution.dispatchId)
            ? NativeAnswerStatus.parse(await remote.control(input, "answer", false, signal))
            : await dispatch.answer(input, false, signal),
        };
      },
    }),
  );
  const stopOutput = z.strictObject({ status: NativeStopStatus });
  api.defineCapability(
    def({
      ...internal,
      name: "homecli.runs.stop",
      scope: "execute",
      idempotency: "handler",
      input: NativeStop,
      output: stopOutput,
      handler: async ({ caller, signal }, input) => {
        trust(caller);
        return {
          status: remote?.has(input.execution.dispatchId)
            ? NativeStopStatus.parse(await remote.control(input, "stop", true, signal))
            : await dispatch.stop(input, true, signal),
        };
      },
    }),
  );
  api.defineCapability(
    def({
      ...internal,
      name: "homecli.runs.stop.inspect",
      scope: "read",
      input: NativeStop,
      output: stopOutput,
      handler: async ({ caller, signal }, input) => {
        trust(caller);
        return {
          status: remote?.has(input.execution.dispatchId)
            ? NativeStopStatus.parse(await remote.control(input, "stop", false, signal))
            : await dispatch.stop(input, false, signal),
        };
      },
    }),
  );
}
