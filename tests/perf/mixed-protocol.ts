import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import path from "node:path";
import type { Occurrence, PlanRef } from "../../packages/contracts/src/index.js";
import { inventory } from "./scale-baseline.ts";

export const sha256 = (value: string | Buffer) => createHash("sha256").update(value).digest("hex");
export const subjects = ["alpha", "bravo"] as const;
export type Subject = (typeof subjects)[number];
export const deadlines = { search: 250, edit: 1_000, attachment: 2_000, due: 2_000 };
export type Kind = keyof typeof deadlines;
export type Phase = "warmup" | "measure" | "calibration";
export type Action = {
  id: string;
  group: number;
  phase: Phase;
  kind: Kind;
  at: number;
  deadline: number;
  ordinal: number;
};
export type Sample = Action & { start: number; end: number; ok: boolean; error?: string; unresolved: boolean };

export function rejectRendererOverride(env: NodeJS.ProcessEnv) {
  assert(env.ELECTRON_RENDERER_URL === undefined, "混合采样禁止设置 ELECTRON_RENDERER_URL");
}

export function verifyRenderer(url: string) {
  // Node serializes the custom scheme's origin as "null". Match the actual document.
  assert(url === "huhu-app://workbench/desktop.html", "桌面窗口未加载内置工作台");
}

export function verifyWebOrigin(url: string, expected: string) {
  const { protocol, origin } = new URL(url);
  assert(protocol === "http:" && origin === expected, "Web 工作台来源不符");
}

export function buildDigests(desktopRoot: string) {
  const desktop = inventory(path.join(desktopRoot, "out"));
  const web = inventory(path.resolve(desktopRoot, "../web/dist"));
  assert(
    desktop.entries.some((e) => e.path === path.join("renderer", "desktop.html") && e.sha256),
    "桌面入口缺失",
  );
  assert(
    web.entries.some((e) => e.path === "web.html" && e.sha256),
    "Web 入口缺失",
  );
  return { desktopOut: desktop.digest, webDist: web.digest };
}

function checkWindow(p: Protocol) {
  const { calibration, g, warmup, measure, groups, warmGroups, stop } = p;
  assert.equal(typeof calibration, "boolean");
  assert(Number.isInteger(warmGroups) && Number.isInteger(groups), "分段须包含整数个完整组");
  assert(groups <= 1_000, "每组必须有独立任务");
  if (calibration) {
    assert(g === 1 && warmup === 0 && measure === 8 && warmGroups === 0 && groups === 1, "校准窗口错误");
  } else {
    assert(warmup === 60 && (measure === 300 || measure === 1800), "正式档须预热 60 秒，测量 300 秒或持续复验 1800 秒");
    assert(
      Number.isInteger(g) && g >= 1 && g <= 24 && warmGroups === g && groups === g * (1 + measure / 60),
      "正式档组数错误",
    );
  }
  assert.equal(stop, (warmup + measure) * 1_000, "停发时间错误");
}

export function protocol(env: NodeJS.ProcessEnv, calibration: boolean) {
  function integer(key: string, fallback: number, min: number, max: number) {
    const raw = env["HUHU_MIXED_" + key] ?? String(fallback);
    const value = Number(raw);
    assert(/^\d+$/.test(raw) && Number.isSafeInteger(value) && value >= min && value <= max, key);
    return value;
  }
  const g = calibration ? 1 : integer("G", 1, 1, 24);
  const warmup = calibration ? 0 : integer("WARMUP_SECONDS", 60, 0, 60_000);
  const measure = calibration ? 8 : integer("MEASURE_SECONDS", 300, 1, 60_000);
  const warmGroups = (warmup * g) / 60;
  const groups = calibration ? 1 : ((warmup + measure) * g) / 60;
  const mib = integer("MIB", 1, 1, 32);
  assert(mib === 1 || mib === 32, "附件仅支持 1 或 32 MiB");
  const leadMs = integer("LEAD_SECONDS", calibration ? 8 : 10 + groups, 2, 3_600) * 1_000;
  const p = { calibration, g, warmup, measure, warmGroups, groups, mib, leadMs, stop: (warmup + measure) * 1_000 };
  checkWindow(p);
  return p;
}
export type Protocol = ReturnType<typeof protocol>;

export function schedule(p: Protocol): Action[] {
  checkWindow(p); // Also validate the frozen inputs on replay through summarize().
  const actions: Action[] = [];
  const width = p.calibration ? p.stop : 60_000 / p.g;
  const queries = p.calibration ? 6 : 60;
  for (let group = 0; group < p.groups; group++) {
    const phase = p.calibration ? "calibration" : group < p.warmGroups ? "warmup" : "measure";
    function add(kind: Kind, fraction: number, ordinal = 0) {
      const at = Math.round((group + fraction) * width);
      actions.push({
        id: `${group}-${kind}-${ordinal}`,
        group,
        phase,
        kind,
        ordinal,
        at,
        deadline: at + deadlines[kind],
      });
    }
    for (let i = 0; i < queries; i++) add("search", i / queries, i);
    add("edit", 1 / 4);
    add("attachment", 1 / 2);
    add("due", 3 / 4);
  }
  // Stable sort keeps the MCP arrival first at each shared timestamp.
  return actions.sort((a, b) => a.at - b.at);
}

export const taskId = (group: number) => "task-mixed" + String(group).padStart(4, "0");
export const taskTitle = (group: number) => "Todo" + String(group).padStart(4, "0");
export const taskBody = (group: number) => "edited" + group;
export const attachmentPath = (group: number) => `Restricted/asset${group}.bin`;
export const attachmentBytes = (group: number, mib: number) =>
  Buffer.alloc(mib * 1024 * 1024, sha256("mixed-v1/" + group));
export const scopedPath = (subject: Subject) => `Scoped/${subject}.md`;
export const sharedPath = (index: number) => `Public/doc${String(index).padStart(4, "0")}.md`;
export const hiddenPath = (index: number) => `Restricted/doc${String(index).padStart(4, "0")}.md`;
export const shared = Array.from({ length: 4_999 }, (_, i) => sharedPath(i));
export const hidden = Array.from({ length: 4_999 }, (_, i) => hiddenPath(i));

export function query(ordinal: number) {
  const subject = subjects[ordinal % 2]!;
  const term = ["individual", "withheld", "tiebreak"][ordinal % 3]!;
  const paths = term === "individual" ? [scopedPath(subject)] : term === "withheld" ? [] : shared.slice(0, 2);
  // Independent FTS5 BM25 oracle. Each visible markdown note has 1 title, 2 body
  // and 3 path tokens. Each task has 1 title, 2 distinct body and 5 path tokens.
  // Only the body matches, once. Edits preserve lengths and new assets are private.
  const average = (5_000 * 6 + 1_000 * 8) / 6_000;
  const idf = Math.log((6_000 - paths.length + 0.5) / (paths.length + 0.5));
  const score = (idf * 2.2) / (1 + 1.2 * (0.25 + (0.75 * 6) / average));
  const hits = paths.map((path) => ({
    path,
    title: path.split("/")[1]!.slice(0, -3),
    kind: "note",
    archive: false,
    score,
  }));
  return { subject, input: { query: term, limit: 5 }, expected: { indexing: false, hits } };
}

export function verifySearch(ordinal: number, reply: ReturnType<typeof query>["expected"]) {
  const { expected } = query(ordinal);
  assert.equal(reply.hits.length, expected.hits.length);
  for (const [i, hit] of reply.hits.entries()) {
    assert(Number.isFinite(hit.score) && Math.abs(hit.score - expected.hits[i]!.score) <= 1e-12, "BM25 分数错误");
  }
  assert.deepEqual(
    { ...reply, hits: reply.hits.map((hit, i) => ({ ...hit, score: expected.hits[i]!.score })) },
    expected,
  );
}

export type ToolResult<T> = {
  isError?: boolean;
  content: { type: string; text: string }[];
  structuredContent?: { data: T };
};

export function verifyMcpRead<T>(result: ToolResult<T>, verify?: (data: T) => void) {
  assert(result.structuredContent && !result.isError, "MCP 读取失败或缺少结构化结果");
  const { data } = result.structuredContent;
  assert.deepEqual(result.structuredContent, { data });
  const block = result.content?.[0];
  assert(block?.type === "text" && typeof block.text === "string", "缺少 MCP 文本结果");
  assert.deepEqual(result.content, [{ type: "text", text: block.text }]);
  let parsed: T;
  try {
    parsed = JSON.parse(block.text);
  } catch {
    assert.fail("MCP 文本不是 JSON");
  }
  // The built-in tool emits JSON.stringify(data). Reject shadowed duplicate keys too.
  assert(block.text === JSON.stringify(parsed), "MCP 文本不符合内置工具序列化格式");
  verify?.(data);
  verify?.(parsed);
  assert.deepEqual(parsed, data, "MCP 文本与结构化结果不一致");
  return data;
}

export const auditLimit = 500;
export type AuditRow = { at: string; entry: string; capability: string; code: string; ms: number };

export function verifyAuditSnapshot(list: AuditRow[], disk: unknown[]) {
  assert(list.length > 0 && list.length <= auditLimit && disk.length === list.length, "网关审计保留条数异常");
  assert.deepEqual(list, [...disk].reverse(), "网关审计列表与磁盘逆序不符");
}

export function verifyAuditWindow(before: AuditRow[], after: AuditRow[], searches: number) {
  const visible = Math.min(searches, auditLimit);
  assert.equal(after.length, Math.min(auditLimit, before.length + searches));
  const previous = new Set(before.map((row) => row.at));
  for (const row of after.slice(0, visible)) {
    const { at, ms } = row;
    assert(Number.isFinite(Date.parse(at)) && !previous.has(at), "审计时点无效或混入采样前记录");
    assert(Number.isFinite(ms) && ms >= 0, "审计耗时无效");
    assert.deepEqual(row, { at, ms, entry: "http", capability: "vault.search", code: "OK" });
  }
  assert.deepEqual(after.slice(visible), before.slice(0, auditLimit - visible));
  return visible;
}

export function auditCoverage(plannedSearches: number, checkedSearches: number | null) {
  return {
    retentionLimit: auditLimit,
    plannedSearches,
    checkedSearches,
    outsideRetention: Math.max(0, plannedSearches - auditLimit),
    visibleWindowVerified: checkedSearches === Math.min(plannedSearches, auditLimit),
    // No client ID in these rows. Matching counts cannot prove one durable write per request.
    wholeRunVerified: null,
    separateVerification: "P07",
  };
}

export function summarize(p: Protocol, rows: Sample[]) {
  const planned = schedule(p);
  const byId = new Map(rows.map((row) => [row.id, row]));
  assert.equal(byId.size, rows.length, "重复的终态记录");
  const ids = new Set(planned.map((action) => action.id));
  for (const row of rows) {
    assert(
      ids.has(row.id) && row.start >= row.at && row.end >= row.start && Number.isFinite(row.end),
      "无效样本 " + row.id,
    );
  }
  const correct = (row: Sample) => row.ok && row.error === undefined && !row.unresolved;
  const onTime = (row: Sample) => correct(row) && row.end <= row.deadline;
  const groups = Array.from({ length: p.groups }, (_, group) => ({ group, failures: [] as string[] }));
  for (const action of planned) {
    const row = byId.get(action.id);
    if (row) {
      const { id, kind, at, deadline, phase, ordinal, group } = row;
      assert.deepEqual({ id, kind, at, deadline, phase, ordinal, group }, action);
    }
    if (!row || !onTime(row)) groups[action.group]!.failures.push(action.id);
  }
  const measured = groups.slice(p.warmGroups);
  const complete = measured.filter((group) => !group.failures.length).length;
  const missing = planned.filter((action) => !byId.has(action.id)).map((action) => action.id);
  const unresolved = rows.filter((row) => row.unresolved).map((row) => row.id);
  const last = rows.reduce((t, row) => Math.max(t, row.end), p.stop);
  const drainMs = missing.length || unresolved.length ? null : last - p.stop;
  const minutes: {
    at: number;
    pending: number;
    inFlight: number;
    backlog: number;
    delta: number;
    slopePerMinute: number;
  }[] = [];
  let previousAt = 0;
  for (let at = Math.min(p.stop, 60_000), previous = 0; ; at = Math.min(at + 60_000, p.stop)) {
    const inFlight = rows.filter((r) => r.start < at && (r.end >= at || r.unresolved)).length;
    const pending = planned.filter((a) => a.at < at && (!byId.has(a.id) || byId.get(a.id)!.start >= at)).length;
    const backlog = pending + inFlight;
    minutes.push({
      at,
      pending,
      inFlight,
      backlog,
      delta: backlog - previous,
      slopePerMinute: ((backlog - previous) * 60_000) / (at - previousAt),
    });
    previousAt = at;
    previous = backlog;
    if (at === p.stop) break;
  }
  const journeys = (Object.keys(deadlines) as Kind[]).map((kind) => {
    const items = rows.filter((r) => r.phase !== "warmup" && r.kind === kind);
    const total = planned.filter((a) => a.phase !== "warmup" && a.kind === kind).length;
    const times = items
      .filter(correct)
      .map((r) => r.end - r.at)
      .sort((a, b) => a - b);
    return {
      kind,
      total,
      started: items.length,
      correct: times.length,
      onTime: items.filter(onTime).length,
      overdue: items.filter((r) => r.end > r.deadline).length,
      errors: items.filter((r) => !correct(r)).length,
      p50Ms: times[Math.ceil(times.length * 0.5) - 1] ?? null,
      p95Ms: times.length >= 100 ? times[Math.ceil(times.length * 0.95) - 1]! : null,
    };
  });
  const errors = rows.filter((r) => !correct(r)).length;
  const ratio = complete / measured.length;
  const growing = minutes.some((minute, i) => i > 0 && minute.delta > 0 && minutes[i - 1]!.delta > 0);
  return {
    planned: planned.length,
    started: rows.length,
    errors,
    missing,
    unresolved,
    groups,
    minutes,
    journeys,
    drainMs,
    measuredGroups: p.calibration ? 0 : measured.length,
    onTimeGroups: p.calibration ? null : complete,
    ratio: p.calibration ? null : ratio,
    G: p.calibration ? null : (complete * 60) / p.measure,
    growing,
    timingEligible: !p.calibration && !growing && !errors && drainMs !== null && drainMs <= 2_000 && ratio >= 0.95,
    sustainability: "requires external resource and backlog review",
  };
}

export type Reminder = PlanRef & { at: string; title: string; group: number };

export type Notice = {
  id: string;
  module: string;
  title: string;
  body?: string;
  occurrence?: { planId: string; occurrenceId: string };
};

export function verifyReceipt(reminder: Reminder, row: Occurrence, notices: Notice[]) {
  assert.deepEqual(row.plan, { planId: reminder.planId, revision: reminder.revision });
  assert(
    row.timing.trigger === "scheduled" && row.timing.scheduledFor === reminder.at && row.timing.slotKey === reminder.at,
  );
  assert(row.actualAt && Date.parse(row.actualAt) >= Date.parse(reminder.at));
  assert(
    row.operationRef === "occ-" + row.occurrenceId &&
      row.occurrenceId &&
      row.phase === "acknowledged" &&
      row.state === "completed",
  );
  const matches = notices.filter((n) => n.occurrence?.planId === reminder.planId);
  assert.equal(matches.length, 1, "通知不唯一 " + reminder.planId);
  const notice = matches[0]!;
  assert.equal(notice.occurrence?.occurrenceId, row.occurrenceId);
  assert.equal(notice.title, reminder.title);
  assert.equal(notice.module, "tasks");
  assert.equal(notice.body, "提醒时间 " + reminder.at);
  const delivery = "rem-" + sha256(JSON.stringify(["task-plan", row.operationRef]));
  assert.equal(notice.id, "ntf-" + sha256(JSON.stringify(["reminder", delivery])));
  return notice.id;
}
