import type { Page, Request, Response } from "@playwright/test";
import type { Effect, Occurrence, OwnedAutomationPlan } from "../../../packages/contracts/src/index.js";
import type { Reminder } from "../../perf/mixed-protocol.js";
import { call } from "../knowledge/session-slow-bridge.js";

const watched = new Set([
  "tasks.update",
  "tasks.read",
  "tasks.list",
  "tasks.attention",
  "tasks.folders.list",
  "tasks.runs",
  "home.summary",
  "home.focus.get",
  "vault.readRange",
  "vault.indexEntries",
  "vault.indexSnapshot",
  "vault.search",
  "automations.plans.createUser",
  "automations.plans.history",
  "automations.plans.read",
  "automations.plans.readOccurrence",
  "automations.plans.list",
  "automations.plans.summary",
]);

// Driver timestamps only. Keep pending and background calls, but never retain
// request bodies, headers, URLs, response contents or transport error strings.
export function observeMixedCalls(page: Page, elapsed: () => number) {
  type Sample = {
    capability: string;
    start: number;
    headers?: number;
    status?: number;
    end?: number;
    outcome: "pending" | "finished" | "failed";
  };
  const active = new WeakMap<Request, Sample>();
  const samples: Sample[] = [];
  function start(request: Request) {
    if (request.method() !== "POST" || !request.url().endsWith("/api/v1/call")) return;
    try {
      const { capability } = request.postDataJSON() as { capability: string };
      if (!watched.has(capability)) return;
      const sample: Sample = { capability, start: elapsed(), outcome: "pending" };
      samples.push(sample);
      active.set(request, sample);
    } catch {
      // No usable capability envelope.
    }
  }
  function headers(response: Response) {
    const sample = active.get(response.request());
    if (sample) {
      sample.headers = elapsed();
      sample.status = response.status();
    }
  }
  function end(request: Request, outcome: "finished" | "failed") {
    const sample = active.get(request);
    if (sample) {
      sample.end = elapsed();
      sample.outcome = outcome;
    }
  }
  const finished = (request: Request) => end(request, "finished");
  const failed = (request: Request) => end(request, "failed");
  page.on("request", start);
  page.on("response", headers);
  page.on("requestfinished", finished);
  page.on("requestfailed", failed);
  return () => {
    page.off("request", start);
    page.off("response", headers);
    page.off("requestfinished", finished);
    page.off("requestfailed", failed);
    return samples;
  };
}

// Occurrence.reason also accepts arbitrary adapter text. Only copy known codes.
const reasons = new Set([
  "outside-schedule-window",
  "catch-up-coalesced",
  "overlap",
  "plugin-disabled",
  "plan-revision-changed",
  "schedule-paused",
  "principal-unavailable",
  "plan-unavailable",
  "target-unavailable",
  "preflight-unavailable",
  "task-completed",
  "task-deleted",
  "task-unavailable",
  "notifications-unavailable",
  "delivery-unconfirmed",
  "receipt-conflict",
  "inspection-unconfirmed",
  "inspection-unavailable",
  "action-unavailable",
]);

export function occurrenceStatus({
  plan,
  occurrenceId,
  timing,
  actualAt,
  phase,
  state,
  reason,
  operationRef,
}: Occurrence) {
  return {
    planId: plan.planId,
    revision: plan.revision,
    occurrenceId,
    operationRef,
    phase,
    state,
    reason: reason === null || reasons.has(reason) ? reason : "redacted",
    scheduledFor: timing.trigger === "scheduled" ? timing.scheduledFor : null,
    actualAt,
  };
}

// Only after the failed calibration verdict. Later observations cannot replace
// what the driver saw during the deadline or the original reconciliation.
export async function diagnoseReminder(page: Page, reminder: Reminder, record: (data: unknown) => void) {
  const { planId, revision, at } = reminder;
  async function observe<T>(stage: string, read: () => Promise<T>) {
    const wall = Date.now();
    const start = performance.now();
    let value: T;
    try {
      value = await read();
    } catch {
      record({ planId, revision, at, stage, wall, ms: performance.now() - start, unavailable: true });
      return;
    }
    record({ planId, revision, at, stage, wall, ms: performance.now() - start, value });
    return value;
  }
  const plan = await observe("plan", async () => {
    const row = await call<OwnedAutomationPlan["detail"] | null>(
      page,
      "automations.plans.read",
      { planId },
      undefined,
      60_000,
    );
    if (!row) return null;
    const { revision, intent, state, availability, nextAt, lastOccurrence } = row;
    return { revision, intent, state, availability, nextAt, lastOccurrence };
  });
  const history = await observe("history", async () => {
    const result = await call<{ occurrences: Occurrence[]; nextCursor: string | null }>(
      page,
      "automations.plans.history",
      { planId, limit: 2 },
      undefined,
      60_000,
    );
    return { rows: result.occurrences.map(occurrenceStatus), more: result.nextCursor !== null };
  });
  const occurrenceId = history?.rows[0]?.occurrenceId ?? plan?.lastOccurrence?.occurrenceId;
  if (!occurrenceId) return;
  await observe("occurrence", async () => {
    const detail = await call<{ occurrence: Occurrence; effects: Effect[] } | null>(
      page,
      "automations.plans.readOccurrence",
      { occurrenceId },
      undefined,
      60_000,
    );
    if (!detail) return null;
    return {
      occurrence: occurrenceStatus(detail.occurrence),
      effects: detail.effects.map(({ occurrenceId, operationRef, state, domainRef }) => ({
        occurrenceId,
        operationRef,
        state,
        notification: domainRef?.kind === "notification",
      })),
    };
  });
}
