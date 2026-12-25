import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {qualifyNativeReceipt,qualifyPrimaryInsertShapes} from "./qualify-native-receipt.mjs";
import {qualifyWatch} from "./workbench-a12-watch-summary.mjs";
const manifest=JSON.parse(readFileSync(new URL("./driver-manifest.json",import.meta.url),"utf8"));
const base="4f312523a8ff449fedcb2c8bc3bc7bb735721f05";
const methods=["flush","prepare","stageStart","stageStat","stageIndex","stageDoc","projectionPrepare","finalConfirm","applyFallback","syncProjections","updateTreePath","repositoryInvalidate","ftsTransaction","ftsUpsert","ftsTerms","corpusTerms","corpusBegin","corpusFinish","ftsInsert","ftsDelete","ftsBegin","ftsCommit","ftsRollback","diskGet","diskSave","diskRemove","diskBegin","diskCommit","diskRollback","publish"];
const fsOps=["realpath","lstat","fstat","open","read","close"],fsPhases=["flush","stage","final","projection","publish"];
const counts=["preparedRequested","fallbackRows","finalRows","stageRows","upsertRows","publishedRows","unrelatedRequested","confirmedCorpus","ftsPrimaryInsertTargetRows"];
const count=x=>Number.isSafeInteger(x)&&x>=0,ms=x=>typeof x==="number"&&Number.isFinite(x)&&x>=0;
const sha=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
function checkedTimer(t){
  assert(t&&["calls","returned","threw"].every(k=>count(t[k]))&&["inclusiveMs","maxMs"].every(k=>ms(t[k])));
  assert.equal(t.calls,t.returned+t.threw);assert(t.maxMs<=t.inclusiveMs);
  if(t.calls){assert(["firstAt","firstReturnAt","lastEnterAt","lastAt"].every(k=>ms(t[k])));assert(t.firstAt<=t.firstReturnAt&&t.firstReturnAt<=t.lastAt&&t.firstAt<=t.lastEnterAt&&t.lastEnterAt<=t.lastAt);}
  else{assert(["firstAt","firstReturnAt","lastEnterAt","lastAt"].every(k=>t[k]===null));assert.equal(t.inclusiveMs,0);}
  return Object.fromEntries(["calls","returned","threw","inclusiveMs","maxMs","firstAt","firstReturnAt","lastEnterAt","lastAt"].map(k=>[k,t[k]]));
}
function family(raw,keys){assert.deepEqual(Object.keys(raw??{}).sort(),[...keys].sort());return Object.fromEntries(keys.map(k=>[k,checkedTimer(raw[k])]));}
function aggregate(timers){return {calls:timers.reduce((n,t)=>n+t.calls,0),returned:timers.reduce((n,t)=>n+t.returned,0),threw:timers.reduce((n,t)=>n+t.threw,0),inclusiveMs:timers.reduce((n,t)=>n+t.inclusiveMs,0),maxMs:Math.max(0,...timers.map(t=>t.maxMs))};}
export function qualifyStagedAttribution(raw,product,driver=manifest.derivedSha256){
  // Attribution fixed to the exact fanout product, not another SHA.
  assert.equal(product,base);assert.equal(driver,manifest.derivedSha256);
  const ordinary=qualifyWatch(raw,product,"original",driver),r=JSON.parse(raw),st=r.stages[0];
  const detail=k=>{const rows=st.details.filter(x=>x.name===k);assert.equal(rows.length,1);return rows[0].data;};
  assert(!st.details.some(x=>["watch.stagedIndexObserverFailed","watch.nativeReceiptObserverFailed"].includes(x.name)));
  const cfg=detail("watch.stagedIndexConfiguration");
  assert(cfg&&cfg.defaultEnabled===false&&cfg.selectionSource==="default"&&cfg.desiredEnabled===false&&cfg.runtimeState==="inactive"&&["missing","ready"].includes(cfg.preferenceState)&&count(cfg.preferenceRevision)&&cfg.noOptIn===true);
  const p=detail("watch.stagedIndexCost");assert(p&&p.schema===1&&p.overflow===false&&p.nested===0&&p.offStack===0);
  assert([p.preparedUnique,p.confirmedUnique,p.upsertedUnique,p.verifiedBytes,p.published,p.publishedUnique].every(count));assert(sha(p.eventOrderSha256));
  assert.equal(p.upsertedUnique,2000);assert.equal(p.verifiedBytes,2000);assert.equal(p.published,2000);assert.equal(p.publishedUnique,2000);
  assert(p.preparedUnique<=2000&&p.confirmedUnique<=2000);
  assert(p.persisted&&p.persisted.rows===2000&&p.persisted.unique===2000&&p.persisted.matching===2000&&p.persisted.sourceFixtureSha256===ordinary.burstDiskSha256);
  assert(Array.isArray(p.batches)&&p.batches.length>0&&p.batches.length<=128);
  const batches=p.batches.map((b,i)=>{
    assert.equal(b.id,i+1);assert(["native","polling","failed"].includes(b.mode));assert(typeof b.done==="boolean"&&typeof b.staging==="boolean");assert(counts.every(k=>count(b[k])));
    const timing=family(b.timing,methods),fs=Object.fromEntries(fsPhases.map(k=>[k,family(b.fs?.[k],fsOps)]));assert.equal(timing.flush.calls,1);
    assert.equal(timing.stageDoc.calls,b.stageRows);assert.equal(timing.finalConfirm.calls,b.finalRows);assert.equal(timing.ftsUpsert.returned,b.upsertRows);assert.equal(timing.publish.calls,b.publishedRows);
    const ftsPrimaryInsertShapes=qualifyPrimaryInsertShapes(b.ftsPrimaryInsertShapes,b.ftsPrimaryInsertTargetRows,timing.ftsInsert.returned);
    assert.equal(b.ftsPrimaryInsertTargetRows,b.upsertRows);
    assert(Array.isArray(b.projectionPreparation)&&b.projectionPreparation.length===timing.projectionPrepare.calls&&b.projectionPreparation.length<=1);
    const projectionPreparation=b.projectionPreparation.map(row=>{
      assert.deepEqual(Object.keys(row).sort(),["at","outcome","rows","settledAt"]);
      assert(count(row.rows)&&row.rows>0&&row.rows<=2000&&ms(row.at)&&ms(row.settledAt)&&row.at<=row.settledAt);
      assert(["prepared","discarded","rejected","threw"].includes(row.outcome));
      assert(row.at<=timing.projectionPrepare.firstAt&&row.settledAt>=timing.projectionPrepare.lastAt);
      return {...row,wallMs:row.settledAt-row.at};
    });
    return {id:b.id,projectionPreparation,ftsPrimaryInsertShapes,mode:b.mode,done:b.done,staging:b.staging,...Object.fromEntries(counts.map(k=>[k,b[k]])),timing,fs};
  });
  const selected=batches.filter(b=>b.preparedRequested||b.fallbackRows||b.stageRows||b.finalRows||b.upsertRows||b.publishedRows);
  assert(selected.length&&selected.every(b=>b.mode==="native"&&b.done));
  const sum=k=>selected.reduce((n,b)=>n+b[k],0);
  assert.equal(sum("publishedRows"),2000);assert(sum("upsertRows")>=2000);assert(sum("stageRows")>=p.preparedUnique&&sum("finalRows")>=p.confirmedUnique);
  const totals={timing:Object.fromEntries(methods.map(k=>[k,aggregate(selected.map(b=>b.timing[k]))])),fs:Object.fromEntries(fsPhases.map(phase=>[phase,Object.fromEntries(fsOps.map(k=>[k,aggregate(selected.map(b=>b.fs[phase][k]))]))])),...Object.fromEntries(counts.map(k=>[k,sum(k)]))};
  // The *original* subscriber records its first/last timestamps inside the
  // respective actual instrumented publish call. Bound the original monotonic
  // origin without touching its clock/timer or inserting any timed IPC.
  const pubs=selected.filter(b=>b.publishedRows).map(b=>b.timing.publish);
  const first=pubs.reduce((a,b)=>a.firstAt<b.firstAt?a:b),last=pubs.reduce((a,b)=>a.lastAt>b.lastAt?a:b);
  const lowerAt=Math.max(first.firstAt-ordinary.firstEventMs,last.lastEnterAt-ordinary.allEventsMs);
  const upperAt=Math.min(first.firstReturnAt-ordinary.firstEventMs,last.lastAt-ordinary.allEventsMs);
  assert(lowerAt<=upperAt,"actual subscriber clocks not inside real publish calls");
  const longTicks=ordinary.ticks.filter(t=>t.intervalMs>=50).map(t=>({startMs:t.atMs-t.intervalMs,endMs:t.atMs,lagMs:t.lagMs,intervalMs:t.intervalMs,startClockRange:[lowerAt+t.atMs-t.intervalMs,upperAt+t.atMs-t.intervalMs],endClockRange:[lowerAt+t.atMs,upperAt+t.atMs]}));
  const nativeReceipt=qualifyNativeReceipt(detail("watch.nativeReceiptCost"),longTicks,batches);
  return {...ordinary,kind:"staged-index-attribution",configuration:"diagnostic derived copy; original timing and byte proof; default Versioning inactive by real capability",diagnostic:{qualification:"diagnostic only, never original performance acceptance",originBounds:[lowerAt,upperAt],longTicks,nativeReceipt,projectionPreparationQualification:"wall including yields, not synchronous blocking; projectionPrepare timer only invocation entry",primaryFtsInsertQualification:"actual primary StatementSync objects, successful bound row shapes only; not matching SQL from other connections; row values not emitted",actualStages:totals,batches:selected,allFlushes:batches.length,preparedUnique:p.preparedUnique,finalConfirmedUnique:p.confirmedUnique,actualAdmissionObserved:selected.some(b=>b.staging&&b.preparedRequested>0),verifiedBytes:p.verifiedBytes,persistedMatching:p.persisted.matching,eventOrderSha256:p.eventOrderSha256}};
}
