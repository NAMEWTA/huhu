import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { EventEmitter, once } from "node:events";
import { readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import type { Page } from "@playwright/test";
import {
  TASK_AUTOMATION_ACTIONS,
  type Occurrence,
  type PlanRef,
  type VaultReadRangeOutput,
} from "../../../packages/contracts/src/index.js";
import { machineId, parseTaskBody, splitDocument } from "../../../packages/vault/src/index.js";
import {
  attachmentBytes,
  attachmentPath,
  auditLimit,
  sha256,
  taskBody,
  verifyAuditSnapshot,
  verifyReceipt,
  type Action,
  type AuditRow,
  type Reminder,
  type Notice,
} from "../../perf/mixed-protocol.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";
import { occurrenceStatus } from "./mixed-diagnostics.js";
import type { RecordData, Task } from "./mixed-vault.js";

type Frame = {
  seq: number;
  type: string;
  payload: Notice & { kind?: string; path?: string; op?: string; change?: string };
};
type Mark = (stage: string, data?: unknown) => void;
const actionId = TASK_AUTOMATION_ACTIONS.reminder;
const timeout = 60_000;

// Observe the actual renderer socket. Keep early frames (especially notifications
// emitted before the driver's due timer wakes) and check multiplicity after drain.
export async function desktopEvents(page: Page, record: (data: unknown) => void) {
  const events = new Map<string, Frame[]>();
  const incoming = new EventEmitter();
  const ready = page
    .waitForEvent("websocket", { predicate: (s) => new URL(s.url()).pathname === "/ws/events" })
    .then(async (socket) => {
      const hello = socket.waitForEvent("framereceived", {
        predicate: (frame) => JSON.parse(String(frame.payload)).type === "hello",
        timeout: 30_000,
      });
      socket.on("framereceived", ({ payload }) => {
        const frame = JSON.parse(String(payload)) as Frame;
        const data = frame.payload;
        let key: string | undefined;
        if (frame.type === "entity.changed" && data.kind === "task" && data.op === "updated") key = data.id;
        if (frame.type === "vault.fileChanged" && data.path?.startsWith("Restricted/asset")) key = data.path;
        if (frame.type === "notification.created" && data.occurrence) key = data.occurrence.planId;
        if (!key) return;
        record({ key, frame });
        const list = events.get(key) ?? [];
        list.push(frame);
        events.set(key, list);
        incoming.emit(key);
      });
      await hello;
      return socket;
    });
  const [socket] = await Promise.all([ready, page.reload()]);
  await engineReady(page);
  return {
    async get(key: string) {
      if (socket.isClosed()) throw new Error("桌面连接中断 " + key);
      if (!events.has(key)) await once(incoming, key, { signal: AbortSignal.timeout(timeout) });
      const frames = events.get(key)!;
      assert.equal(frames.length, 1, "重复事件 " + key);
      return frames[0]!;
    },
    verify(keys: string[]) {
      assert(!socket.isClosed(), "桌面事件连接中断");
      for (const key of keys) assert.equal(events.get(key)?.length, 1, "缺少或重复事件 " + key);
    },
  };
}
type Events = Awaited<ReturnType<typeof desktopEvents>>;

export async function registerReminders(
  page: Page,
  actions: Action[],
  tasks: Task[],
  epoch: number,
  record: (data: unknown) => void,
) {
  const reminders: Reminder[] = [];
  for (const { group, at: offset } of actions.filter((action) => action.kind === "due")) {
    const task = tasks[group]!;
    const at = new Date(epoch + offset).toISOString();
    const intentId = "01234567-89ab-4cde-8000-" + String(group).padStart(12, "0");
    const draft = {
      actionId,
      target: { kind: "task", id: task.id },
      trigger: { kind: "once", at },
      params: {},
      intent: "enabled",
      intentId,
    };
    const created = await call<{ outcome: string; plan: PlanRef & { nextAt: string; target: object } }>(
      page,
      "automations.plans.createUser",
      draft,
    );
    record({ group, draft, created, registeredAt: Date.now() });
    assert.equal(created.outcome, "completed", JSON.stringify(created));
    const { planId, revision, nextAt, target } = created.plan;
    assert(planId && revision);
    assert.deepEqual(target, draft.target);
    assert.equal(nextAt, at);
    reminders.push({ group, planId, revision, at, title: "任务提醒：" + task.title });
    assert(Date.now() < epoch, "预登记超过起点，请增加 HUHU_MIXED_LEAD_SECONDS 并重新取样");
  }
  assert.equal(new Set(reminders.map((r) => r.planId)).size, reminders.length);
  return reminders;
}

export async function edit(
  web: Page,
  desktop: Page,
  vault: string,
  task: Task,
  group: number,
  events: Events,
  mark: Mark,
) {
  const body = taskBody(group);
  const saved = await call<Task>(
    web,
    "tasks.update",
    { id: task.id, expectedVersion: task.version, patch: { body } },
    "mixed-edit-" + group,
    timeout,
  );
  mark("webAck", { id: saved.id, version: saved.version, body: saved.body });
  assert.notEqual(saved.version, task.version);
  const event = await events.get(task.id);
  mark("desktopEvent", event.seq);
  const read = await call<Task>(desktop, "tasks.read", { id: task.id }, undefined, timeout);
  mark("desktopRead", { id: read.id, version: read.version, body: read.body });
  const disk = await readFile(path.join(vault, task.path));
  const digest = sha256(disk);
  mark("disk", digest);
  assert.equal(parseTaskBody(splitDocument(disk.toString("utf8")).body).task, body);
  for (const { id, title, path, body: content, version, inputRevision } of [saved, read]) {
    assert.deepEqual(
      { id, title, path, body: content, version, inputRevision },
      { ...task, body, version: digest.slice(0, 16), inputRevision: 2 },
    );
  }
}

export async function attach(desktop: Page, vault: string, group: number, mib: number, events: Events, mark: Mark) {
  const file = attachmentPath(group);
  const bytes = attachmentBytes(group, mib);
  const expected = sha256(bytes);
  // Publish one complete external file. The staging path is outside the watched tree.
  const stage = path.join(vault, ".huhu", "mixed-" + group);
  await writeFile(stage, bytes, { flag: "wx" });
  await rename(stage, path.join(vault, file));
  mark("published", { file, expected, size: bytes.length });
  const event = await events.get(file);
  mark("desktopEvent", event.seq);
  assert.equal(event.payload.change, "created");
  const hash = createHash("sha256");
  let expectedVersion: string | undefined;
  for (let offset = 0; offset < bytes.length;) {
    const length = Math.min(4 * 1024 * 1024, bytes.length - offset);
    const chunk = await call<VaultReadRangeOutput & { version: string }>(
      desktop,
      "vault.readRange",
      { path: file, offset, length, expectedVersion },
      undefined,
      timeout,
    );
    assert.equal(chunk.path, file);
    assert.equal(chunk.size, bytes.length);
    assert.equal(chunk.offset, offset);
    assert.equal(chunk.length, length);
    assert.equal(chunk.eof, offset + length === bytes.length);
    expectedVersion ??= chunk.version;
    assert(expectedVersion && chunk.version === expectedVersion);
    const data = Buffer.from(chunk.base64, "base64");
    assert.equal(data.length, length);
    hash.update(data);
    offset += length;
  }
  const actual = hash.digest("hex");
  mark("desktopRead", { actual, expectedVersion });
  assert.equal(actual, expected);
  const entries = await call<{ path: string; size: number; type: string }[]>(
    desktop,
    "vault.indexEntries",
    { prefix: file },
    undefined,
    timeout,
  );
  assert.equal(entries.length, 1);
  assert.equal(entries[0]!.type, "file");
  assert.equal(entries[0]!.path, file);
  assert.equal(entries[0]!.size, bytes.length);
}

async function lines<T>(file: string): Promise<T[]> {
  return (await readFile(file, "utf8"))
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line) as T);
}
const notifications = (vault: string) => lines<Notice>(path.join(vault, ".huhu", "notifications.ndjson"));

export async function due(page: Page, vault: string, reminder: Reminder, events: Events, mark: Mark) {
  const frame = await events.get(reminder.planId);
  mark("notification", frame);
  const until = performance.now() + timeout;
  for (;;) {
    const { occurrences } = await call<{ occurrences: Occurrence[] }>(
      page,
      "automations.plans.history",
      { planId: reminder.planId, limit: 2 },
      undefined,
      timeout,
    );
    mark("history", occurrences);
    assert.equal(occurrences.length, 1);
    const row = occurrences[0]!;
    if (row.state === "waiting" || row.state === "running") {
      if (performance.now() >= until) throw new Error("未确认计划 " + reminder.planId);
      await delay(25);
      continue;
    }
    const notificationId = verifyReceipt(reminder, row, await notifications(vault));
    assert.equal(frame.payload.id, notificationId);
    assert.equal(frame.payload.title, reminder.title);
    assert.equal(frame.payload.occurrence?.occurrenceId, row.occurrenceId);
    const detail = await call<{
      occurrence: Occurrence;
      effects: { state: string; domainRef: object; occurrenceId: string; operationRef: string }[];
    }>(page, "automations.plans.readOccurrence", { occurrenceId: row.occurrenceId }, undefined, timeout);
    mark("receipt", detail);
    assert.deepEqual(detail.occurrence, row);
    assert.equal(detail.effects.length, 1);
    assert.equal(detail.effects[0]!.state, "completed");
    assert.equal(detail.effects[0]!.operationRef, notificationId);
    assert.equal(detail.effects[0]!.occurrenceId, row.occurrenceId);
    assert.deepEqual(detail.effects[0]!.domainRef, { kind: "notification", id: notificationId });
    return;
  }
}

export async function reconcileReminders(
  page: Page,
  vault: string,
  reminders: Reminder[],
  save: RecordData,
  mark: Mark,
) {
  const rows: Occurrence[] = [];
  let cursor: string | null = null;
  do {
    const start = performance.now();
    const result: { occurrences: Occurrence[]; nextCursor: string | null } = await call(
      page,
      "automations.plans.history",
      { actionId, limit: 100, ...(cursor && { cursor }) },
    );
    // Preserve even an empty page before the count assertion or a missing notification file can abort reconciliation.
    mark("receipt-history", {
      ms: performance.now() - start,
      rows: result.occurrences.map(occurrenceStatus),
      more: result.nextCursor !== null,
    });
    rows.push(...result.occurrences);
    cursor = result.nextCursor;
    assert(rows.length <= reminders.length, "额外的计划发生");
  } while (cursor);
  const notices = await notifications(vault);
  save("receipts", { rows, notices });
  assert.equal(rows.length, reminders.length);
  for (const field of ["occurrenceId", "operationRef"] as const)
    assert.equal(new Set(rows.map((row) => row[field])).size, rows.length);
  const ids = reminders.map((reminder) => {
    const row = rows.find((item) => item.plan.planId === reminder.planId);
    assert(row, "计划未发生 " + reminder.planId);
    return verifyReceipt(reminder, row, notices);
  });
  assert.equal(new Set(ids).size, reminders.length);
}

export async function audit(page: Page, vault: string, phase: string, save: RecordData) {
  const list = await call<AuditRow[]>(page, "gateway.audit.list", {});
  const disk = await lines<unknown>(path.join(vault, ".huhu", "runtime", machineId(), "gateway-audit.ndjson"));
  save("audit-" + phase, { retentionLimit: auditLimit, list, disk });
  verifyAuditSnapshot(list, disk);
  return list;
}
