import {
  HuhuError,
  isTaskAvailable,
  type ExecutionBinding,
  type TaskDto,
  type TaskTargetPreflight,
} from "@huhu/contracts";
import type { AgentNativeStopInputSchema, AgentNativeStopStatusSchema } from "@huhu/plugin-homecli/engine";
import type {
  DispatchReceipt,
  DispatchRecord,
  DispatchSnapshot,
  DispatchSource,
  DispatchStore,
  FollowUpSource,
  OwnedRecord,
  ReplySource,
  SupplementSource,
} from "./dispatch-store.js";
import type { AgentReplyInput, AgentReplyResult } from "./native-replies.js";
import type { z } from "zod";

export type TaskDispatchWork = Readonly<{
  eventId: string;
  dispatchId: string;
  runId: string;
  attempt: number;
  snapshot: DispatchSnapshot;
  snapshotHash: string;
  agentTarget?: NonNullable<DispatchRecord["agentTarget"]>;
}>;

export type TaskDispatchReadiness =
  | { state: "unavailable" | "unsupported"; detail: string }
  | "ready"
  | "busy"
  | "unavailable"
  | "unsupported"
  | { state: "ready" | "busy"; target: NonNullable<DispatchRecord["agentTarget"]> };
export type TaskDispatchResult =
  | "busy"
  | "accepted"
  | "not_sent"
  | "unknown"
  | "unsupported"
  | { state: "accepted"; execution: ExecutionBinding }
  | { state: "blocked"; reason?: "target_unsupported"; detail: string };
export type NativeStopInput = z.infer<typeof AgentNativeStopInputSchema>;
export type NativeStopStatus = z.infer<typeof AgentNativeStopStatusSchema>;
export type StopRecord = NonNullable<OwnedRecord["stop"]>;
export type ContinuationSource =
  | z.infer<typeof ReplySource>
  | z.infer<typeof SupplementSource>
  | (z.infer<typeof FollowUpSource> & { parent: ExecutionBinding });
export function hasParent(source: DispatchSource): source is ContinuationSource {
  return "parent" in source && source.parent !== undefined;
}

export interface TaskDispatchExecutor {
  /** 只读目标/资源预检。实际输入所有权仍须由执行者在派遣时核验。 */
  ready(work: TaskDispatchWork, signal: AbortSignal): Promise<TaskDispatchReadiness>;
  targetEligibility?: (
    ...args: [...Parameters<TaskTargetPreflight>, taskId?: string]
  ) => ReturnType<TaskTargetPreflight>;
  prepareResume?(
    work: TaskDispatchWork,
    signal: AbortSignal,
  ): Promise<"ready" | "busy" | "unavailable" | "unsupported">;
  /** accepted 表示目标实例已接收本轮输入；仅保存启动意图仍须对账。 */
  dispatch(work: TaskDispatchWork, signal: AbortSignal): Promise<TaskDispatchResult>;
  /** not_sent 必须是可证明未送达；空列表或离线只能返回 unknown。 */
  inspect(work: TaskDispatchWork, signal: AbortSignal): Promise<Exclude<TaskDispatchResult, "unsupported">>;
  answer?(input: AgentReplyInput, signal: AbortSignal): Promise<AgentReplyResult>;
  inspectAnswer?(input: AgentReplyInput, signal: AbortSignal): Promise<AgentReplyResult>;
  stop?(input: NativeStopInput, signal: AbortSignal): Promise<NativeStopStatus>;
  inspectStop?(input: NativeStopInput, signal: AbortSignal): Promise<NativeStopStatus>;
}

export function maySend(task: TaskDto, receipt: DispatchReceipt, now: Date): boolean {
  return (
    (isTaskAvailable(task.availableAt, new Date(receipt.acceptedAt)) && isTaskAvailable(task.availableAt, now)) ||
    task.availableAt === receipt.overriddenAvailableAt
  );
}

type Rejection =
  | NonNullable<DispatchReceipt["reason"]>
  | "task_already_submitted"
  | "stale_input"
  | "not_due"
  | "expired"
  | ReturnType<DispatchStore["ownerIssue"]>;

export function rejectDispatch(reason: Rejection, message: string, existing?: DispatchReceipt): never {
  const code = reason === "stale_input" ? "VERSION_CONFLICT" : "INVALID_INPUT";
  throw new HuhuError(code, message, {
    details: {
      reason,
      ...(existing ? { dispatchId: existing.dispatchId, eventId: existing.eventId, runId: existing.runId } : {}),
    },
  });
}
