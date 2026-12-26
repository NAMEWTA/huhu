import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test } from "vitest";
import {
  attachmentBytes,
  auditCoverage,
  buildDigests,
  hidden,
  protocol,
  query,
  rejectRendererOverride,
  schedule,
  scopedPath,
  sha256,
  shared,
  subjects,
  summarize,
  taskId,
  verifyAuditSnapshot,
  verifyAuditWindow,
  verifyMcpRead,
  verifyReceipt,
  verifyRenderer,
  verifySearch,
  verifyWebOrigin,
  type AuditRow,
  type Sample,
} from "./mixed-protocol.js";

const complete = (p: ReturnType<typeof protocol>): Sample[] =>
  schedule(p).map((a) => ({ ...a, start: a.at, end: a.at + 10, ok: true, unresolved: false }));

test("正式入口和离线复算均拒绝短窗、缺少预热及伪造分母", () => {
  for (const [warmup, measure] of [
    ["0", "15"],
    ["0", "300"],
    ["60", "15"],
    ["120", "300"],
    ["60", "600"],
  ] as const) {
    expect(() =>
      protocol({ HUHU_MIXED_G: "4", HUHU_MIXED_WARMUP_SECONDS: warmup, HUHU_MIXED_MEASURE_SECONDS: measure }, false),
    ).toThrow();
  }
  const p = protocol({ HUHU_MIXED_G: "4" }, false);
  const rows = complete(p);
  const forged = { ...p, warmup: 0, measure: 15, groups: 1, warmGroups: 0, stop: 15_000 };
  const one = rows.slice(0, 63).map((r) => ({ ...r, phase: "measure" as const }));
  expect(() => summarize(forged, one)).toThrow();
  expect(() => summarize({ ...p, groups: 1 }, rows)).toThrow();
  expect(() => summarize({ ...p, stop: 15_000 }, rows)).toThrow();
  expect(summarize(p, rows)).toMatchObject({ measuredGroups: 20, G: 4, timingEligible: true });
  const sustained = protocol({ HUHU_MIXED_G: "4", HUHU_MIXED_MEASURE_SECONDS: "1800" }, false);
  expect(summarize(sustained, complete(sustained))).toMatchObject({ measuredGroups: 120, G: 4, timingEligible: true });
});

test("MCP 空命中仍校验唯一文本块，拒绝单侧泄漏、双侧串读及不一致分数", () => {
  const data = query(1).expected;
  const block = { type: "text", text: JSON.stringify(data) };
  const check = (content: (typeof block)[], structured = data) =>
    verifyMcpRead({ content, structuredContent: { data: structured } }, (reply) => verifySearch(1, reply));
  expect(check([block])).toEqual(data);
  const leaked = query(0).expected;
  leaked.hits[0]!.path = "Restricted/doc0000.md";
  const bad = { ...block, text: JSON.stringify(leaked) };
  for (const content of [
    [],
    [bad],
    [block, bad],
    [{ ...block, type: "image" }],
    [{ ...block, text: "not json" }],
    [{ ...block, text: '{"hits":["Restricted/doc0000.md"],"hits":[],"indexing":false}' }],
  ]) {
    expect(() => check(content)).toThrow();
  }
  expect(() => check([block], leaked)).toThrow();
  expect(() => check([bad], leaked)).toThrow();
  const hit = query(0).expected;
  expect(
    verifyMcpRead({ structuredContent: { data: hit }, content: [{ ...block, text: JSON.stringify(hit) }] }, (reply) =>
      verifySearch(0, reply),
    ),
  ).toEqual(hit);
  const other = query(0).expected;
  other.hits[0]!.score += 1e-13; // Both are within the BM25 tolerance, but must agree exactly.
  expect(() =>
    verifyMcpRead({ structuredContent: { data: hit }, content: [{ ...block, text: JSON.stringify(other) }] }, (reply) =>
      verifySearch(0, reply),
    ),
  ).toThrow();
  const entries = [{ type: "file", path: "Public/doc0000.md" }];
  const index = { content: [{ ...block, text: JSON.stringify(entries) }], structuredContent: { data: entries } };
  expect(verifyMcpRead(index)).toEqual(entries);
  expect(() => verifyMcpRead({ ...index, structuredContent: { data: [] } })).toThrow();
});

test("审计核实可见窗口、磁盘逆序与旧记录边界，尾部相同不能证明整轮写入", () => {
  const row = (i: number): AuditRow => ({
    at: new Date(i).toISOString(),
    entry: "http",
    capability: "vault.search",
    code: "OK",
    ms: 1,
  });
  const before = [row(0), row(-1)];
  const disk = Array.from({ length: 1440 }, (_, i) => row(i + 1));
  for (const n of [6, 360, 499, 500, 501, 1440]) {
    const retained = [...before].reverse().concat(disk.slice(0, n)).slice(-500);
    const list = [...retained].reverse();
    verifyAuditSnapshot(list, retained);
    const checked = verifyAuditWindow(before, list, n);
    expect(auditCoverage(n, checked)).toEqual({
      retentionLimit: 500,
      plannedSearches: n,
      checkedSearches: Math.min(n, 500),
      outsideRetention: Math.max(n - 500, 0),
      visibleWindowVerified: true,
      wholeRunVerified: null,
      separateVerification: "P07",
    });
  }
  const missedFirst = disk.slice(1).slice(-500);
  expect(missedFirst).toEqual(disk.slice(-500));
  const matchingTail = verifyAuditWindow(before, missedFirst.reverse(), 1440);
  expect(auditCoverage(1440, matchingTail)).toMatchObject({ visibleWindowVerified: true, wholeRunVerified: null });
  expect(auditCoverage(1440, null)).toMatchObject({
    visibleWindowVerified: false,
    outsideRetention: 940,
    wholeRunVerified: null,
  });
  const list = [row(1), ...before];
  expect(() => verifyAuditSnapshot(list, list)).toThrow();
  expect(() => verifyAuditSnapshot(list, [...list].reverse().concat(row(2)))).toThrow();
  expect(() => verifyAuditSnapshot(disk.slice(0, 501), disk.slice(0, 501).reverse())).toThrow();
  expect(() => verifyAuditWindow(before, [row(1), ...before.slice().reverse()], 1)).toThrow();
  expect(() => verifyAuditWindow(before, list, 2)).toThrow();
  expect(() => verifyAuditWindow(before, [{ ...row(1), code: "DENIED" }, ...before], 1)).toThrow();
  expect(() => verifyAuditWindow(before, [row(0), ...before], 1)).toThrow();
});

test("拒绝渲染器覆盖与错误页面，制品摘要包含实际桌面和 Web 文件", () => {
  rejectRendererOverride({});
  for (const value of ["", "http://127.0.0.1:3000"]) {
    expect(() => rejectRendererOverride({ ELECTRON_RENDERER_URL: value })).toThrow();
  }
  verifyRenderer("huhu-app://workbench/desktop.html");
  expect(() => verifyRenderer("huhu-app://workbench.invalid/desktop.html")).toThrow();
  expect(() => verifyRenderer("http://127.0.0.1:3000/desktop.html")).toThrow();
  verifyWebOrigin("http://127.0.0.1:3000/tasks", "http://127.0.0.1:3000");
  expect(() => verifyWebOrigin("http://127.0.0.1:3001/", "http://127.0.0.1:3000")).toThrow();
  expect(() => verifyWebOrigin("about:blank", "null")).toThrow();
  const dir = mkdtempSync(path.join(tmpdir(), "mixed-builds-"));
  try {
    const root = path.join(dir, "desktop");
    const renderer = path.join(root, "out", "renderer");
    const web = path.join(dir, "web", "dist");
    mkdirSync(renderer, { recursive: true });
    mkdirSync(web, { recursive: true });
    writeFileSync(path.join(renderer, "desktop.html"), "desktop");
    expect(() => buildDigests(root)).toThrow();
    writeFileSync(path.join(web, "web.html"), "web");
    const builds = buildDigests(root);
    expect(buildDigests(root)).toEqual(builds);
    writeFileSync(path.join(renderer, "asset.js"), "changed");
    expect(buildDigests(root).desktopOut).not.toBe(builds.desktopOut);
    expect(buildDigests(root).webDist).toBe(builds.webDist);
    writeFileSync(path.join(web, "web.html"), "changed");
    expect(buildDigests(root).webDist).not.toBe(builds.webDist);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("固定语料和查询顺序可区分两个主体，拒绝隐私泄漏、错分和并列倒序", () => {
  expect(new Set([...shared, ...hidden, ...subjects.map(scopedPath)]).size).toBe(10_000);
  expect(new Set(Array.from({ length: 1_000 }, (_, i) => taskId(i))).size).toBe(1_000);
  const sequence = Array.from({ length: 60 }, (_, i) => query(i));
  for (const subject of subjects) {
    const queries = sequence.filter((item) => item.subject === subject);
    expect(queries).toHaveLength(30);
    for (const n of [0, 1, 2]) expect(queries.filter((item) => item.expected.hits.length === n)).toHaveLength(10);
  }
  expect(() => verifySearch(0, query(3).expected)).toThrow();
  expect(() => verifySearch(1, query(0).expected)).toThrow();
  const tied = query(2).expected;
  verifySearch(2, tied);
  tied.hits.reverse();
  expect(() => verifySearch(2, tied)).toThrow();
  const wrong = query(0).expected;
  wrong.hits[0]!.score += 0.0001;
  expect(() => verifySearch(0, wrong)).toThrow();
  expect(() => verifySearch(1, { indexing: true, hits: [] })).toThrow();
  expect(attachmentBytes(0, 1)).toHaveLength(1_048_576);
  expect(sha256(attachmentBytes(0, 1))).not.toBe(sha256(attachmentBytes(1, 1)));
});

test("每组 60 个等距查询，四分点先发查询，预热与持续段不重用任务", () => {
  const p = protocol({ HUHU_MIXED_G: "24", HUHU_MIXED_MEASURE_SECONDS: "1800" }, false);
  const actions = schedule(p);
  expect(p.groups).toBe(744);
  expect(actions).toHaveLength(744 * 63);
  expect(actions.filter((a) => a.phase === "warmup")).toHaveLength(24 * 63);
  expect(
    actions
      .slice(0, 63)
      .filter((a) => a.kind !== "search")
      .map((a) => a.at),
  ).toEqual([625, 1250, 1875]);
  expect(actions.filter((a) => a.at === 625).map((a) => a.kind)).toEqual(["search", "edit"]);
  expect(actions.filter((a) => a.kind === "search").every((a, i) => Math.abs(a.at - (i * 1000) / 24) <= 0.5)).toBe(
    true,
  );
  expect(() => protocol({ HUHU_MIXED_G: "0" }, false)).toThrow();
  expect(() => protocol({ HUHU_MIXED_MEASURE_SECONDS: "61" }, false)).toThrow();
  expect(() => protocol({ HUHU_MIXED_G: "24", HUHU_MIXED_MEASURE_SECONDS: "3600" }, false)).toThrow();
});

test("短校准无 G，缺失、未排空或预热错误不能通过", () => {
  const short = protocol({}, true);
  expect(summarize(short, complete(short))).toMatchObject({
    G: null,
    ratio: null,
    timingEligible: false,
    measuredGroups: 0,
  });
  const p = protocol({}, false);
  const rows = complete(p);
  const first = rows[0]!;
  first.ok = false;
  expect(summarize(p, rows)).toMatchObject({ errors: 1, G: 1, timingEligible: false });
  first.unresolved = true;
  expect(summarize(p, rows).drainMs).toBeNull();
  expect(summarize(p, rows.slice(1))).toMatchObject({ missing: [first.id], timingEligible: false });
  expect(() => summarize(p, [...rows, first])).toThrow();
});

test("按预定时间判定逾期，跨窗保留原组，排空独立否决", () => {
  const p = protocol({ HUHU_MIXED_G: "4" }, false);
  const rows = complete(p);
  const last = rows.at(-1)!;
  last.start = last.end = last.deadline;
  expect(summarize(p, rows)).toMatchObject({ ratio: 1, G: 4, drainMs: 0, timingEligible: true });
  last.end += 1;
  expect(summarize(p, rows)).toMatchObject({ ratio: 0.95, G: 3.8, onTimeGroups: 19, drainMs: 1, timingEligible: true });
  last.end = p.stop + 2_001;
  expect(summarize(p, rows)).toMatchObject({ drainMs: 2_001, timingEligible: false });
  const damaged = { ...last, deadline: last.end };
  expect(() => summarize(p, [...rows.slice(0, -1), damaged])).toThrow();
});

test("回执核对计划、时点、操作引用和唯一持久通知", () => {
  const at = "2026-12-12T00:00:00.000Z";
  const plan = { planId: "plan01", revision: "r1" };
  const reminder = { ...plan, group: 0, title: "任务提醒：Todo0000", at };
  const row: Parameters<typeof verifyReceipt>[1] = {
    plan,
    occurrenceId: "first",
    operationRef: "occ-first",
    actualAt: at,
    phase: "acknowledged",
    state: "completed",
    timing: { trigger: "scheduled", scheduledFor: at, slotKey: at },
    actionVersion: "1",
    definitionVersion: null,
    createdBy: ["vault", "scheduler", "fixture"],
    effectiveZone: "UTC",
    reason: null,
    frozenInputRef: "frozen",
  };
  const delivery = "rem-" + sha256(JSON.stringify(["task-plan", row.operationRef]));
  const notice = {
    id: "ntf-" + sha256(JSON.stringify(["reminder", delivery])),
    title: reminder.title,
    module: "tasks",
    body: "提醒时间 " + at,
    occurrence: { planId: plan.planId, occurrenceId: row.occurrenceId },
  };
  expect(verifyReceipt(reminder, row, [notice])).toBe(notice.id);
  expect(() => verifyReceipt(reminder, row, [notice, notice])).toThrow();
  expect(() => verifyReceipt(reminder, { ...row, operationRef: "wrong" }, [notice])).toThrow();
  expect(() => verifyReceipt(reminder, { ...row, state: "unknown" }, [notice])).toThrow();
  expect(() => verifyReceipt(reminder, row, [{ ...notice, id: "wrong" }])).toThrow();
});
