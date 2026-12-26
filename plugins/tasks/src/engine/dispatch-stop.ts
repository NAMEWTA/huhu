import { fingerprint, type DispatchRecord, type StopReceipt } from "./dispatch-store.js";
import { type StopRecord } from "./dispatch-types.js";

// The workspace close action uses a generation-bound key. A concurrent desktop
// stop uses a UI request id. Only these two entrances may share the persisted stop.
export function sameStop(
  record: {
    stop?: Pick<StopRecord, "stopId" | "toolOwner"> | undefined;
    boundExecution?: DispatchRecord["boundExecution"];
  },
  requested: string,
  toolOwner?: string,
) {
  const stop = record.stop;
  if (!stop || (toolOwner !== undefined && stop.toolOwner !== toolOwner)) return false;
  if (stop.stopId === requested) return true;
  const execution = record.boundExecution;
  if (toolOwner !== undefined || stop.toolOwner !== undefined || !execution) return false;
  const key = fingerprint([execution.dispatchId, execution.runId, execution.sessionBinding.processGeneration]);
  return requested === key || stop.stopId === key;
}

export function stopView({ receipt }: DispatchRecord, stop: StopRecord): StopReceipt {
  const { taskId, dispatchId, runId } = receipt;
  const { toolOwner: _, ...visible } = stop;
  return { taskId, dispatchId, runId, ...visible };
}
