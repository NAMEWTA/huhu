import { CapabilityError, type useEngine } from "@huhu/workbench";
import type { Delivery, DeliverySummary } from "./mail-types.js";

export type RecoveredSubmission =
  | { state: "unknown"; revision: string }
  | { state: "committed"; revision: string; operationId: string }
  | { state: "partial" | "not_sent"; revision: string; operationId: string; failed: string[]; retryable: boolean };

export function outcomeUncertain(error: unknown) {
  return !(error instanceof CapabilityError) || error.details?.outcome === "unknown" || ["TIMEOUT", "CANCELLED", "ABORTED"].includes(error.code);
}

// A missing receipt cannot prove rejection. Never submit again from this lookup.
export async function recoverSubmission(engine: Pick<ReturnType<typeof useEngine>, "call">, draftId: string, revision: string): Promise<RecoveredSubmission> {
  const unknown = { state: "unknown" as const, revision };
  try {
    const { operations } = await engine.call<{ operations: DeliverySummary[] }>("mail.outbox.list", {});
    const matches = operations.filter((row) => !row.retry && row.draftId === draftId && row.revision === revision);
    const original = matches[0];
    if (!original || matches.length !== 1) return unknown;
    const { operationId } = original;
    const row = await engine.call<Delivery | null>("mail.outbox.status", { operationId });
    if (!row || row.operationId !== operationId || row.draftId !== draftId || row.revision !== revision || row.retry) return unknown;
    if (row.state === "sending" || row.state === "unknown") return unknown;
    if (row.state === "accepted") return { state: "committed", operationId, revision };
    const failed = row.recipients.filter(({ state }) => state === "not-delivered").map(({ address }) => address);
    if (!failed.length || row.recipients.some(({ state }) => state === "unknown")) return unknown;
    return {
      state: row.state === "partially-accepted" ? "partial" : "not_sent",
      revision,
      operationId,
      failed,
      retryable: failed.some((address) => row.retryableRecipients.includes(address)),
    };
  } catch {
    return unknown;
  }
}
