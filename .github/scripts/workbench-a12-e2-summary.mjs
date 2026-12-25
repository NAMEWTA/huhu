// Summarize a *single* complete A12 E2 dispatcher run. Keep all failed and
// missing samples visible as a failed qualification; never publish payloads.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const tiers = [0, 1, 10, 50, 100];
const groups = ["rare", "wide", "miss", "prefix", "multi", "boundary", "wide1", "wide200"];
const sides = {
  A: "81ed9dc1d9374d785c8d5ae99cd5cb6b9af5c0e1",
  B: "ff8605994217f47c754b02c8da2093a92924cf9f",
};
const sha = (v) => createHash("sha256").update(v).digest("hex");
const hashShape = (v) => typeof v === "string" && /^[0-9a-f]{64}$/.test(v);
const nn = (v) => Number.isFinite(v) && v >= 0;
const quantiles = (a) => {
  assert(a.length > 0 && a.every(nn), "invalid or empty sample");
  const sorted = [...a].sort((l, r) => l - r);
  return { count: a.length, p50: sorted[Math.ceil(a.length * 0.5) - 1], p95: sorted[Math.ceil(a.length * 0.95) - 1], max: sorted.at(-1) };
};

export function summarize(raw, side) {
  assert(Object.hasOwn(sides, side), "unrecognized side");
  const r = JSON.parse(raw);
  assert.equal(r.schema, 2);
  assert.equal(r.experiment, "A01-E2-calibrated");
  assert.equal(r.sha, sides[side]);
  assert.equal(r.endSha, r.sha);
  assert.equal(r.state, "complete");
  assert.equal(r.productClean, true);
  assert.equal(r.driverUnchanged, true);
  assert(!r.stopped && !r.retainedScratch && !r.supervisorError);
  assert.deepEqual(r.phases, ["dispatcher"]);
  assert.equal(r.stages.length, 1);
  assert(hashShape(r.checkoutHash) && hashShape(r.lockfile));
  assert(Object.hasOwn(r.driver, "run.mjs") && Object.hasOwn(r.driver, "search.mjs") && Object.values(r.driver).every(hashShape));
  const st = r.stages[0];
  assert.deepEqual(st.totals, { ok: 255, failed: 0, timeout: 0, skipped: 0 });
  assert(st.done && !st.abort && !st.spawnError && st.exit.code === 0 && st.exit.signal === null);
  assert.equal(st.samples.length, 255);
  assert(st.samples.every((s) => s.status === "ok" && nn(s.ms)));
  function by(name, count) {
    const a = st.samples.filter((s) => s.name === name);
    assert.equal(a.length, count, "wrong cohort count: " + name);
    return a;
  }
  const fixture = by("dispatcher.fixture", 1)[0].evidence;
  assert.equal(fixture.docs, 10000);
  assert.equal(fixture.diskFiles, 10000);
  assert(fixture.diskBytes > 0 && hashShape(fixture.corpus) && hashShape(fixture.diskSha256));
  const fixedQueries = st.details.filter((d) => d.name === "fixedQueries");
  assert.equal(fixedQueries.length, 1);
  assert.equal(fixedQueries[0].data.count, 8);
  assert(hashShape(fixedQueries[0].data.queryHash));
  const invariant = {corpus: fixture.corpus, disk: fixture.diskSha256, query: fixedQueries[0].data.queryHash, references: []};
  const reports = [];
  // The original driver discovers exactly one of the historical physical
  // retention policies. Preserve A's proved immediate-500 compaction and B's
  // required batched-625 compaction, with the same 500 logical rows every call.
  const physicalLimit = side === "A" ? 500 : 625;
  const physicalPolicy = side === "A" ? "compact-500" : "compact-625";
  let auditCalls = 0, previousPhysical = 498, compactions = 0;
  const audited = st.samples.filter(sample => sample.name.startsWith("dispatch.") ||
    ["control.revoked", "control.http.wide", "control.http.rare", "control.notExposed"].includes(sample.name));
  assert.equal(audited.length, 249);
  for (const sample of audited) {
    const e = sample.evidence;
    auditCalls++;
    const compact = previousPhysical >= physicalLimit;
    const current = compact ? 500 : previousPhysical + 1;
    if (compact) compactions++;
    assert.equal(e.auditCall, auditCalls);
    assert.equal(e.auditCount, Math.min(500, 498 + auditCalls));
    assert.equal(e.evictedSeeds, Math.max(0, 498 + auditCalls - 500));
    assert.equal(e.remainingSeeds, 498 - Math.max(0, 498 + auditCalls - 500));
    assert.equal(e.physicalCount, current);
    assert.equal(e.physicalWrite, compact ? "compact" : "append");
    assert.equal(e.physicalPolicy, auditCalls <= 2 ? "before-first-overflow" : physicalPolicy);
    assert.equal(e.compactions, compactions);
    assert(e.advanced === true && [e.windowHash, e.beforeWindowHash, e.physicalSha256, e.beforePhysicalSha256].every(hashShape));
    previousPhysical = current;
  }
  let maxWorkerPeakRssBytes = 0;
  for (const sample of st.samples) {
    for (const m of [sample.before, sample.after]) {
      assert(nn(m?.rss) && nn(m?.peak) && m.peak > 0);
      maxWorkerPeakRssBytes = Math.max(maxWorkerPeakRssBytes, m.peak);
    }
  }
  for (const pct of tiers) {
    const members = by("control.members." + pct, 1)[0].evidence;
    assert.equal(members.visible, pct * 100);
    assert.equal(members.excluded, 10000 - pct * 100);
    assert(hashShape(members.memberHash));
    const ref = st.details.filter((d) => d.name === "dispatch.reference" && d.data.pct === pct);
    assert.equal(ref.length, 1);
    assert(hashShape(ref[0].data.policyHash));
    const rs = ref[0].data.references;
    assert.deepEqual(rs.map((v) => v.kind), groups);
    assert(rs.every((v) => hashShape(v.truth) && hashShape(v.pure)));
    invariant.references.push({ pct, policy: ref[0].data.policyHash, members: members.memberHash, refs: rs });
    const first = by(`dispatch.${pct}.firstAfterPolicy.rare`, 1)[0];
    const stable = [];
    const perKind = [];
    for (let j = 0; j < groups.length; j++) {
      const kind = groups[j];
      const warm = by(`dispatch.${pct}.warmup.${kind}`, 1)[0];
      const hot = by(`dispatch.${pct}.hot.${kind}`, 5);
      assert.deepEqual(hot.map((s) => s.meta.n), [1, 2, 3, 4, 5]);
      assert(warm.meta.n === 0 && warm.meta.kind === kind);
      for (const sample of [warm, ...hot, ...(j === 0 ? [first] : [])]) {
        const e = sample.evidence;
        assert.equal(sample.meta.visible, pct * 100);
        assert.equal(sample.meta.pct, pct);
        assert.equal(sample.meta.kind, kind);
        assert(e.exact === true && e.actualHash === e.referenceHash && e.actualHash === rs[j].pure);
        assert.equal(e.sentinelHash, rs[j].truth);
        assert(e.advanced === true && e.code === "OK" && e.auditCount <= 500 && e.physicalCount <= physicalLimit);
      }
      stable.push(...hot.map((s) => s.ms));
      perKind.push({ kind, warmupMs: warm.ms, hotMs: hot.map((s) => s.ms), ...quantiles(hot.map((s) => s.ms)) });
    }
    reports.push({ pct, firstMs: first.ms, hot: quantiles(stable), perKind });
  }
  assert.equal(by("control.revoked", 1)[0].evidence.sentinelCount, 0);
  const httpMembers = st.details.filter((entry) => entry.name === "httpMembers");
  assert.equal(httpMembers.length, 1);
  const complement = httpMembers[0].data;
  assert.equal(complement.visible, 5000);
  assert.equal(complement.excluded, 5000);
  assert(hashShape(complement.memberHash));
  invariant.secondPrincipal = { members: complement.memberHash, routes: [] };
  for (const entry of ["wide", "rare"]) {
    const sample = by("control.http." + entry, 1)[0];
    assert.equal(sample.meta.entry, "http");
    assert.equal(sample.meta.visible, 5000);
    const e = sample.evidence;
    assert(e.exact === true && hashShape(e.actualHash) && e.actualHash === e.referenceHash);
    assert(hashShape(e.sentinelHash) && e.advanced === true && e.code === "OK");
    invariant.secondPrincipal.routes.push({ entry, hash: e.actualHash, sentinel: e.sentinelHash });
  }
  const closed = by("control.notExposed", 1)[0].evidence;
  assert.equal(closed.code, "CAPABILITY_NOT_EXPOSED");
  assert.equal(closed.physicalPolicy, physicalPolicy);
  assert.equal(closed.auditCount, 500);
  assert(closed.advanced === true && closed.compactions > 0);
  return {
    side, product: r.sha, evidenceType: "single qualified run, not five paired runs",
    rawReportSha256: sha(raw), inputDigest: sha(JSON.stringify(invariant)),
    driverSha256: sha(JSON.stringify(r.driver)), checkoutHash: r.checkoutHash, lockfile: r.lockfile,
    versions: {node: r.host.node, sqlite: r.host.sqlite, cpu: r.host.cpu, platform: r.host.platform, arch: r.host.arch},
    corpusSha256: fixture.corpus, diskCorpusSha256: fixture.diskSha256,
    success: 255, failed: 0, timeout: 0, skipped: 0, maxWorkerPeakRssBytes,
    sourceBudget: r.resourceBudget, audit: { physicalPolicy, physicalLimit, logicalLimit: 500, calls: auditCalls, compactions }, targetP95Ms: 25, ratioP95WithinTarget: reports.every((v) => v.hot.p95 <= 25),
    allKindsWithinTarget: reports.every((v) => v.perKind.every((g) => g.p95 <= 25)),
    reports,
  };
}
