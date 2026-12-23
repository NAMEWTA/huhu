import { lstatSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import type { ExecutionBinding, ExecutionReceipt, ExecutionReceiptAck, TaskMcpAuthorization } from "@huhu/contracts";
import type { AgentId } from "../shared/catalog.js";
import type { DispatchLookup, ProviderAcceptance } from "./dispatch-store.js";
import type { NativeAnswer, NativeAnswerIntents, NativeAnswerStatus } from "./native-answer.js";
import type { NativeStop, NativeStopStatus } from "./native-stop.js";
import type { LaunchInput } from "./sessions.js";

export type TaskMcpDispatch = { key: DispatchLookup; authorization: TaskMcpAuthorization };
export type ControlledPlan = Record<string, unknown> & { resume?: { dispatchId: string } };
export type ControlledIdentity = {
  vaultId: string;
  machineId: string;
  sessionId: string;
  coreId: string;
  attempt: string;
};
export type BoundSession = { id: string; coreId: string; attempt: string; address: string; pid: number };
export type PendingReport = { receipt: ExecutionReceipt; acknowledge(ack: ExecutionReceiptAck): void };
export type ControlledInput = Pick<LaunchInput, "model" | "effort" | "fast" | "history" | "resumeDispatchId">;
export type WriteApproval = { root: string; rootIdentity: string; files: { path: string; stamp: string }[] };
export type ControlledCapabilities = { nativeChoiceBridge: boolean; binarySha256?: string };
type Exchange<S> = { exchange(action: "inspect" | "submit"): Promise<S>; close(): void };
type Evidence = {
  proof: ProviderAcceptance;
  finished: boolean;
  terminalStatus?: "completed" | "failed" | "interrupted" | undefined;
};

/** 驱动只建立通道。Sessions 在核实代际、租约并持久化意图后才调用通道的 submit / exchange。 */
export interface ControlledProviderDriver {
  readonly provider: AgentId;
  readonly adapterId: string;
  readonly modes: readonly ("new" | "existing" | "resume")[];
  readonly answerIntents: NativeAnswerIntents;
  checkCapabilities(input: ControlledInput): Promise<ControlledCapabilities>;
  prepare(input: ControlledInput, approval?: WriteApproval): Promise<ControlledPlan>;
  start(plan: ControlledPlan, identity: ControlledIdentity, taskMcp?: TaskMcpDispatch): string[];
  startupFailure?(vaultId: string, machineId: string, session: BoundSession): string | null;
  thread(
    vaultId: string,
    machineId: string,
    session: BoundSession,
  ): { threadId: string; canContinue: boolean; history?: { historyId: string; revision: string } | undefined } | null;
  submit(
    execution: ExecutionBinding,
    session: BoundSession,
    signal: AbortSignal,
  ): Promise<{ submit(input: string, resultMode?: "allow_no_update"): void; close(): void } | null>;
  answer(input: NativeAnswer, session: BoundSession, signal: AbortSignal): Promise<Exchange<NativeAnswerStatus> | null>;
  answerAccepted(input: NativeAnswer, session: BoundSession): boolean;
  stop(input: NativeStop, session: BoundSession, signal: AbortSignal): Promise<Exchange<NativeStopStatus> | null>;
  stopWritten(input: NativeStop, session: BoundSession, turnId: string): boolean;
  reconcile(execution: ExecutionBinding, session: BoundSession): Evidence | null;
  readPendingReports(
    execution: ExecutionBinding,
    session: BoundSession,
    inputSha256: string,
    resultMode: "allow_no_update" | undefined,
    stopIntent: () => string | null,
  ): Iterable<PendingReport>;
  assertConfiguration?(execution: ExecutionBinding, session: BoundSession): void;
  assertResumeConfiguration?(execution: ExecutionBinding, session: BoundSession): void;
  resumeWriterBusy?(vaultId: string, machineId: string, session: BoundSession): boolean;
}

export function registerControlledProviders(drivers: Iterable<ControlledProviderDriver>) {
  const registry = new Map<AgentId, ControlledProviderDriver>();
  const ids = new Set<string>();
  for (const driver of drivers) {
    if (registry.has(driver.provider) || !driver.adapterId.trim() || ids.has(driver.adapterId))
      throw new Error("受控驱动身份无效或重复");
    registry.set(driver.provider, driver);
    ids.add(driver.adapterId);
  }
  return registry;
}

function canonicalExistingAncestor(candidate: string): string | null {
  if (!path.isAbsolute(candidate)) return null;
  let cursor = path.resolve(candidate);
  while (!lstatSync(cursor, { throwIfNoEntry: false })) {
    const parent = path.dirname(cursor);
    if (parent === cursor) return null;
    cursor = parent;
  }
  const resolved = path.resolve(realpathSync(cursor), path.relative(cursor, candidate));
  return process.platform === "linux" ? resolved : resolved.toLowerCase();
}

function pathsNested(parent: string, child: string): boolean {
  const rel = path.relative(parent, child);
  return !path.isAbsolute(rel) && rel !== ".." && !rel.startsWith(".." + path.sep);
}

/** Reject any controlled directory that overlaps ANY provider's global user config directory. */
export function overlapsGlobalAgentConfig(candidate: string): boolean {
  const local = canonicalExistingAncestor(candidate);
  if (!local) return true;
  const home = homedir();
  const globals = [
    path.join(home, ".codex"),
    path.join(home, ".claude"),
    path.join(home, ".pi"),
    path.join(home, ".agy"),
    path.join(home, ".gemini"),
    process.env["CODEX_HOME"],
    process.env["CLAUDE_CONFIG_DIR"],
    process.env["PI_CODING_AGENT_DIR"],
    process.env["PI_CODING_AGENT_SESSION_DIR"],
    process.env["AGY_HOME"],
    process.env["ANTIGRAVITY_CLI_HOME"],
  ].filter((value): value is string => !!value);
  return globals.some((entry) => {
    const target = canonicalExistingAncestor(entry);
    return target !== null && (pathsNested(target, local) || pathsNested(local, target));
  });
}
