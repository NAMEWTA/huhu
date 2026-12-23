import { randomUUID } from "node:crypto";
import { EventEmitter } from "node:events";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Page } from "@playwright/test";
import { expect, test, vi } from "vitest";
import { reconcileReminders } from "../e2e/helpers/mixed-actions.js";
import { diagnoseReminder, observeMixedCalls } from "../e2e/helpers/mixed-diagnostics.js";
import { call } from "../e2e/knowledge/session-slow-bridge.js";

vi.mock("../e2e/knowledge/session-slow-bridge.js", () => ({ call: vi.fn() }));

const plan = { planId: "plan01", revision: "r1" };
const at = "2026-12-14T10:52:04.602Z";
const reminder = { ...plan, at, group: 0, title: "任务提醒：Todo0000" };
const missed = {
  plan,
  occurrenceId: "first",
  operationRef: "occ-first",
  phase: "claimed",
  state: "missed",
  reason: "outside-schedule-window",
  timing: { trigger: "scheduled", scheduledFor: at, slotKey: at },
  actualAt: null,
  createdBy: ["vault", "scheduler", "private-subject"],
};

test("通知文件缺失时仍先留存空历史或错过窗口的记录，原对账继续失败", async () => {
  for (const occurrences of [[], [missed]]) {
    vi.mocked(call).mockResolvedValueOnce({ occurrences, nextCursor: null });
    const mark = vi.fn();
    const save = vi.fn();
    await expect(
      reconcileReminders({} as Page, path.join(tmpdir(), randomUUID()), [reminder], save, mark),
    ).rejects.toMatchObject({ code: "ENOENT" });
    expect(save).not.toHaveBeenCalled();
    const rows = occurrences.length
      ? [
          {
            ...plan,
            state: "missed",
            phase: "claimed",
            scheduledFor: at,
            actualAt: null,
            reason: "outside-schedule-window",
          },
        ]
      : [];
    expect(mark.mock.calls[0]).toMatchObject(["receipt-history", { rows, more: false }]);
    expect(JSON.stringify(mark.mock.calls)).not.toContain("private-");
  }
});

test("计划仍在排期且没有发生记录时不查询虚构回执", async () => {
  const read = vi.mocked(call);
  read.mockClear();
  const status = {
    revision: plan.revision,
    intent: "enabled",
    state: "scheduled",
    availability: { state: "ready" },
    nextAt: at,
    lastOccurrence: null,
  };
  read.mockResolvedValueOnce({ ...plan, ...status, policy: "private-policy" });
  read.mockResolvedValueOnce({ occurrences: [], nextCursor: null });
  const records: unknown[] = [];
  await diagnoseReminder({} as Page, reminder, (data) => records.push(data));
  expect(read).toHaveBeenCalledTimes(2);
  expect(records).toMatchObject([
    { stage: "plan", value: status },
    { stage: "history", value: { rows: [], more: false } },
  ]);
  expect(JSON.stringify(records)).not.toContain("private-");
});

test("失败后只读同一计划，单项读取失败不掩盖其余状态或泄露任意文本", async () => {
  const read = vi.mocked(call);
  read.mockClear();
  const occurrence = { ...missed, state: "unknown", phase: "dispatched", reason: "private-reason" };
  read.mockRejectedValueOnce(new Error("private-error"));
  read.mockResolvedValueOnce({ occurrences: [occurrence], nextCursor: null });
  read.mockResolvedValueOnce({
    occurrence,
    effects: [
      {
        state: "unknown",
        operationRef: "occ-first",
        occurrenceId: "first",
        safeSummary: "private-summary",
        domainRef: null,
      },
    ],
  });
  const records: unknown[] = [];
  await diagnoseReminder({} as Page, reminder, (data) => records.push(data));
  expect(read.mock.calls.map(([, name, input]) => [name, input])).toEqual([
    ["automations.plans.read", { planId: plan.planId }],
    ["automations.plans.history", { planId: plan.planId, limit: 2 }],
    ["automations.plans.readOccurrence", { occurrenceId: "first" }],
  ]);
  expect(records).toMatchObject([
    { stage: "plan", unavailable: true },
    { stage: "history", value: { rows: [{ state: "unknown", reason: "redacted" }] } },
    { stage: "occurrence", value: { effects: [{ state: "unknown" }] } },
  ]);
  expect(JSON.stringify(records)).not.toContain("private-");
});

test("校准仅观察选定能力的请求阶段，保留中断与未结束请求并移除监听", () => {
  const page = new EventEmitter();
  let time = 0;
  const stop = observeMixedCalls(page as unknown as Page, () => ++time);
  const request = (capability: string) => ({
    method: () => "POST",
    url: () => "http://private-host/api/v1/call",
    postDataJSON: () => ({ capability, input: "private-body" }),
  });
  const edit = request("tasks.update");
  const read = request("tasks.read");
  page.emit("request", request("access.keys.create"));
  page.emit("request", edit);
  page.emit("request", read);
  page.emit("response", { request: () => edit, status: () => 200 });
  page.emit("requestfailed", read);
  page.emit("requestfinished", edit);
  page.emit("request", request("tasks.list"));
  expect(stop()).toEqual([
    { capability: "tasks.update", start: 1, headers: 3, status: 200, end: 5, outcome: "finished" },
    { capability: "tasks.read", start: 2, end: 4, outcome: "failed" },
    { capability: "tasks.list", start: 6, outcome: "pending" },
  ]);
  expect(page.eventNames()).toEqual([]);
});
