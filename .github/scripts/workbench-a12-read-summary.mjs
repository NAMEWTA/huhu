// Original handoff E2 reads, exact planned operations and explicit sanitized statistics.
// No product timing from this reporter; only the unchanged driver samples.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";

const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const finite = (x) => typeof x === "number" && Number.isFinite(x) && x >= 0;
const hex = (x) => typeof x === "string" && /^[a-f0-9]{64}$/.test(x);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const kinds = ["hot.notes.read", "hot.tasks.read", "hot.tasks.list", "hot.notes.list"];
const plan = {
  "setup.seed": 1, "setup.boot": 1, "setup.waitIndex": 1,
  "preflight.notes.list": 1, "preflight.tasks.list": 1,
  "preflight.notes.read": 2, "preflight.tasks.read": 2,
  "hot.notes.read": 30, "hot.tasks.read": 30,
  "hot.tasks.list": 3, "hot.notes.list": 3,
};
const names = Object.entries(plan).flatMap(([name, count]) => Array(count).fill(name));
assert.equal(names.length, 75);
const statuses = ["ok", "failed", "timeout", "skipped"];
const reasons = new Set(["not-reached", "deadline", "resource-floor", "operation-over-budget",
  "bad-note-seed", "bad-seed", "index-incomplete-or-count", "task-count-id-path-or-content",
  "notes-count-or-path", "note-path-or-content", "task-probe", "wrong-task",
  "preflight-failed", "checkout-changed", "driver-changed", "interrupted", "unexpected-error"]);
const category = (r) => reasons.has(r) ? r : r ? "other" : null;
export function observe(raw, expected) {
  const value = JSON.parse(raw);
  assert.equal(value.schema, 2);
  assert.equal(value.experiment, "A01-E2-calibrated");
  assert.equal(value.sha, expected.product);
  assert.equal(value.id?.startsWith(expected.label + "-"), true);
  assert.deepEqual(value.phases, ["reads"]);
  assert.equal(value.stages?.length, 1);
  const stage = value.stages[0];
  assert.equal(stage.name, "reads");
  assert.ok(Array.isArray(stage.samples));
  const cases = stage.samples.map((s) => ({
    name: Object.hasOwn(plan, s.name) ? s.name : "unplanned",
    status: statuses.includes(s.status) ? s.status : "unverified",
    reason: category(s.reason),
    ...(finite(s.ms) && { ms: s.ms }),
    ...(finite(s.wallMs) && { wallMs: s.wallMs }),
    ...(finite(s.verifyMs) && { verifyMs: s.verifyMs }),
    ...(Number.isInteger(s.meta?.i) && s.meta.i >= 0 && s.meta.i < 30 && { ordinal: s.meta.i }),
    ...(Number.isInteger(s.meta?.index) && s.meta.index >= 0 && s.meta.index < 10000 && { index: s.meta.index }),
  }));
  const counts = Object.fromEntries([...statuses, "unverified"].map((status) =>
    [status, cases.filter((s) => s.status === status).length]));
  return { value, sanitized: { side: expected.side, product: expected.product, planned: 75,
    rawReportSha256: sha(raw), status: ["complete", "partial", "failed", "running"].includes(value.state) ? value.state : "unverified",
    reason: category(value.stopped), cases, counts } };
}

function distribution(values) {
  assert.ok(values.length > 0 && values.every(finite));
  const sorted = [...values].sort((a,b) => a-b);
  const q = (p) => sorted[Math.ceil(sorted.length*p)-1];
  return { n: sorted.length, min: sorted[0], p50: q(.5), p95: q(.95), max: q(1) };
}
export function summarize(raw, expected) {
  const { value, sanitized } = observe(raw, expected);
  const stage = value.stages[0];
  assert.equal(value.state, "complete");
  assert.equal(value.endSha, expected.product);
  assert.equal(value.productClean, true);
  assert.equal(value.driverUnchanged, true);
  assert.ok(!value.stopped && !value.retainedScratch && !value.supervisorError && !stage.abort);
  assert.equal(stage.done, true);
  assert.ok(stage.planned && Object.keys(stage.planned).length===Object.keys(plan).length &&
    Object.keys(plan).every((k)=>stage.planned[k]===plan[k]));
  assert.deepEqual(stage.totals, { ok:75, failed:0, timeout:0, skipped:0 });
  assert.deepEqual(stage.samples.map((s)=>s.name), names);
  assert.ok(stage.samples.every((s)=>s.status==="ok" && finite(s.ms) && s.ms===s.wallMs &&
    finite(s.verifyMs) && finite(s.before?.rss) && finite(s.before?.peak) && finite(s.after?.rss) && finite(s.after?.peak)));
  const samples = stage.samples;
  const rows = (name)=>samples.filter((s)=>s.name===name);
  const seed=rows("setup.seed")[0];
  assert.deepEqual(seed.meta,{notes:10000,tasks:2000,longBytes:50000});
  const fixture=seed.evidence;
  assert.ok(hex(fixture.inputSha256)&&hex(fixture.diskSha256));
  assert.equal(fixture.diskFiles,12000);
  assert.ok(Number.isSafeInteger(fixture.diskBytes)&&fixture.diskBytes>=50000);
  const index=rows("setup.waitIndex")[0].evidence;
  assert.equal(index.incomplete,false);assert.equal(index.notes,10000);assert.ok(finite(index.fromBootMs));
  for(const [name,n] of [["preflight.notes.list",10000],["preflight.tasks.list",2000],
      ["hot.notes.list",10000],["hot.tasks.list",2000]]) {
    const list=rows(name);
    for (const [i,s] of list.entries()) {
      assert.equal(s.evidence.rows,n);assert.equal(s.evidence.distinct,n);
      if(name.startsWith("hot"))assert.equal(s.meta.i,i);
    }
  }
  for(const [name,indices] of [["preflight.notes.read",[0,9999]],["preflight.tasks.read",[0,1999]],
      ["hot.notes.read",Array.from({length:30},(_,i)=>200*i+i%10)],
      ["hot.tasks.read",Array.from({length:30},(_,i)=>67*i)]]) {
    const group=rows(name);assert.deepEqual(group.map((s)=>s.meta.index),indices);
    for (const [i,s] of group.entries()) {
      if(name.startsWith("hot"))assert.equal(s.meta.i,i);
      if(name.includes("notes")) {
        assert.equal(s.evidence.versionVerified,true);
        assert.ok(Number.isSafeInteger(s.evidence.bytes) && s.evidence.bytes>0);
        if(name==="preflight.notes.read"&&i===1)assert.equal(s.evidence.bytes,50000);
      } else assert.equal(s.evidence.verified,true);
    }
  }
  assert.ok(Array.isArray(stage.details));
  const engineCleanup=stage.details.filter((d)=>d.name==="cleanup"&&d.data?.name==="engine");
  assert.equal(engineCleanup.length,1);assert.equal(engineCleanup[0].data.ok,true);
  assert.ok(stage.details.filter((d)=>d.name==="cleanup").every((d)=>d.data?.ok===true));
  const stats=Object.fromEntries(kinds.map((name)=>{
    const group=rows(name);const ms=distribution(group.map((s)=>s.ms));
    const series=stage.series?.[name];
    assert.ok(series && series.attempts===group.length && series.success===group.length &&
      series.failed===0 && series.timeout===0 && series.skipped===0 && same(series.ms,ms));
    return [name,{...ms, rssPeakBytes:Math.max(...group.map((s)=>Math.max(s.before.peak,s.after.peak)))}];
  }));
  const input=fixture.inputSha256;
  const disk=fixture.diskSha256;
  return { ...sanitized, qualification:"qualified original reads correctness and sample inventory; one hosted diagnostic",
    fixture:{notes:10000,tasks:2000,longBytes:50000,diskFiles:fixture.diskFiles,diskBytes:fixture.diskBytes},
    inputSha256:input, diskSha256:disk,
    driverSha256:sha(JSON.stringify(value.driver)), checkoutHash:value.checkoutHash, lockfile:value.lockfile,
    versions:{platform:value.host.platform, arch:value.host.arch,node:value.host.node,sqlite:value.host.sqlite,
      release:value.host.release,cpu:value.host.cpu,threads:value.host.threads,total:value.host.total},
    sourceBudget:value.resourceBudget, stats, targetP95Ms:15,
    notesWithinTarget:stats["hot.notes.read"].p95<=15, tasksWithinTarget:stats["hot.tasks.read"].p95<=15 };
}
