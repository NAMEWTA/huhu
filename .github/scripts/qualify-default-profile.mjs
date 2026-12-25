// Reuse the pinned original 11-case envelope and its actual disk/event oracle.
// This independent qualifier never upgrades instrumented performance to acceptance.
import assert from "node:assert/strict";
import { qualifyWatch } from "./workbench-a12-watch-summary.mjs";

const phases=["flush","apply","update","statPath","indexFile","sourceReadBoundary","parseProjectionBoundary","publish","upsert","documentTerms","words",
  "corpusTerms","corpusBegin","corpusFinish","ftsInsert","ftsDelete","ftsBegin","ftsCommit","ftsRollback","diskGet","diskSave","diskRemove","diskBegin","diskCommit","diskRollback"];
const fsOps=["nativeRealpath","lstat","fstat","open","read","close"];
const counts=["indexed","targetCreated","targetOtherChanges","unrelatedChanges","published","parsed","captured","corpusCommitIntents","corpusConfirmedCommits"];
const count=x=>Number.isSafeInteger(x)&&x>=0;
const ms=x=>typeof x==="number"&&Number.isFinite(x)&&x>=0;
const sha=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
function validatedTimer(t){
  assert(t&&["calls","completed","failed"].every(k=>count(t[k]))&&["inclusiveMs","maxMs"].every(k=>ms(t[k])));
  assert.equal(t.calls,t.completed+t.failed);assert(t.maxMs<=t.inclusiveMs);
  return Object.fromEntries(["calls","completed","failed","inclusiveMs","maxMs"].map(k=>[k,t[k]]));
}
const timerFamily=(raw,keys)=>{assert.deepEqual(Object.keys(raw??{}).sort(),[...keys].sort());return Object.fromEntries(keys.map(k=>[k,validatedTimer(raw[k])]));};
function combine(rows,field,keys){
  return Object.fromEntries(keys.map(k=>[k,Object.fromEntries(["calls","completed","failed","inclusiveMs","maxMs"].map(m=>[m,
    m==="maxMs"?Math.max(...rows.map(r=>r[field][k][m])):rows.reduce((n,r)=>n+r[field][k][m],0)]))]));
}
export function qualifyDefaultProfile(raw,product,driverSha,expectedFtsMode="observe") {
  assert(["observe","autocommit","explicit-batch"].includes(expectedFtsMode));
  const ordinary=qualifyWatch(raw,product,"original",driverSha);
  const report=JSON.parse(raw),st=report.stages[0],detail=k=>{const x=st.details.filter(r=>r.name===k);assert.equal(x.length,1);return x[0].data;};
  const cfg=detail("watch.defaultIndexConfiguration");
  assert(cfg&&cfg.defaultEnabled===false&&cfg.selectionSource==="default"&&cfg.desiredEnabled===false&&cfg.runtimeState==="inactive"&&
    ["missing","ready"].includes(cfg.preferenceState)&&count(cfg.preferenceRevision)&&cfg.noOptIn===true);
  const p=detail("watch.defaultIndexCost");
  assert(p&&p.schema===1&&!p.overflow&&p.nestedFlush===0&&p.offStack===0&&p.badSource===0&&sha(p.eventOrderSha256));
  assert(Array.isArray(p.batches)&&p.batches.length>0&&p.batches.length<=4096&&p.allFlushes===p.batches.length);
  const batches=p.batches.map((r,i)=>{
    assert.equal(r.id,i+1);assert(["native","polling"].includes(r.mode));assert(counts.every(k=>count(r[k])));
    assert.equal(r.indexed,r.targetCreated+r.targetOtherChanges);
    return {id:r.id,mode:r.mode,...Object.fromEntries(counts.map(k=>[k,r[k]])),
      timing:timerFamily(r.timing,phases),sourceFS:timerFamily(r.sourceFS,fsOps),statFS:timerFamily(r.statFS,fsOps)};
  });
  const selected=batches.filter(r=>r.indexed||r.published);
  assert(selected.length>0&&selected.length===p.selectedFlushes&&selected.every(r=>r.mode==="native"));
  const total={
    timing:combine(selected,"timing",phases),
    sourceFS:combine(selected,"sourceFS",fsOps),
    statFS:combine(selected,"statFS",fsOps),
    ...Object.fromEntries(counts.map(k=>[k,selected.reduce((n,r)=>n+r[k],0)]))
  };
  // compare the independently recomputed sums, allowing only floating-point roundoff
  for(const fam of ["timing","sourceFS","statFS"])for(const k of Object.keys(total[fam]))for(const field of Object.keys(total[fam][k])){
    const x=total[fam][k][field],y=p.totals[fam]?.[k]?.[field];
    assert(ms(y)&&Math.abs(x-y)<=1e-8*Math.max(1,Math.abs(x)));
  }
  for(const k of counts)assert.equal(total[k],p.totals[k]);
  for(const family of [total.timing,total.sourceFS,total.statFS])for(const t of Object.values(family))assert.equal(t.failed,0);
  for(const key of ["indexedUnique","publishedUnique","eventCount","upsertedUnique","capturedCount","capturedMatching"])
    assert.equal(p[key],2000);
  for(const k of ["indexed","published","parsed","captured"])assert.equal(total[k],2000);
  assert.equal(total.unrelatedChanges,0);
  for(const k of ["update","statPath","indexFile","sourceReadBoundary","parseProjectionBoundary","publish","upsert","documentTerms","corpusTerms","ftsInsert","diskGet","diskSave"])
    assert.equal(total.timing[k].completed,2000);
  assert.equal(total.timing.words.completed,8000);
  for(const k of ["open","close"])assert.equal(total.sourceFS[k].completed,2000);
  assert(total.sourceFS.fstat.completed>=4000&&total.sourceFS.read.completed>=2000&&total.sourceFS.nativeRealpath.completed>=4000&&
    total.statFS.nativeRealpath.completed>=4000&&total.statFS.lstat.completed>=2000&&total.sourceFS.lstat.completed>=2000);
  assert.equal(total.timing.ftsDelete.completed,0);assert.equal(total.timing.diskRemove.completed,0);
  assert.equal(total.timing.ftsRollback.completed,0);assert.equal(total.timing.diskRollback.completed,0);
  assert(total.timing.apply.completed>0&&total.corpusCommitIntents>0);
  assert.equal(total.corpusConfirmedCommits,total.corpusCommitIntents);
  assert.equal(total.timing.diskBegin.completed,total.timing.diskCommit.completed);
  assert.equal(total.timing.corpusBegin.completed,total.timing.corpusFinish.completed);
  assert.equal(total.timing.ftsBegin.completed,total.timing.ftsCommit.completed);
  assert(p.persisted&&p.persisted.rows===2000&&p.persisted.unique===2000&&p.persisted.matching===2000&&
    p.persisted.sourceFixtureSha256===ordinary.burstDiskSha256);
  if(expectedFtsMode==="autocommit")assert.equal(total.timing.ftsCommit.completed,0);
  if(expectedFtsMode==="explicit-batch"){
    const eligible=selected.filter(b=>b.indexed>=32&&b.targetCreated===b.indexed&&b.unrelatedChanges===0);
    assert(eligible.length>0,"no ordinary large creation batch actually entered");
    assert(eligible.every(b=>b.timing.ftsBegin.completed===b.timing.ftsCommit.completed&&b.timing.ftsCommit.completed>=1));
  }
  return {
    ...ordinary,kind:"default-index-profile",configuration:"derived diagnostic driver; real production default inactive before timed watcher; never enabled Versioning",
    diagnostic:{
      sameSynchronousStack:true,eligibleFtsMode:expectedFtsMode,
      configuration:{defaultEnabled:false,selectionSource:"default",desiredEnabled:false,runtimeState:"inactive",noOptIn:true,
        preferenceState:cfg.preferenceState,preferenceRevision:cfg.preferenceRevision},
      selectedFlushes:selected.length,allFlushes:batches.length,totals:total,batches,verifiedBytes:p.capturedMatching,
      verifiedPersistedRows:p.persisted.matching,eventOrderSha256:p.eventOrderSha256,
      scope:"Source read and parse/projection are exact observed phase boundaries, not isolated parser or hash. Nested timings overlap. No explicit FTS COMMIT means its implicit cost is not isolated from INSERT. Other timings are diagnostic only; original uninstrumented run owns <50ms."
    }
  };
}
