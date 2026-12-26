// Accept only the bounded fixed-enum payload. Use existing original heartbeat
// origin bounds from independent staged probe; never infer unmeasured causation.
import assert from "node:assert/strict";
const finite = v => Number.isFinite(v) && v >= 0;
const integer = v => Number.isSafeInteger(v) && v >= 0;
const fields = (o, names) => assert.deepEqual(Object.keys(o).sort(), [...names].sort());
const span = (a,b) => { assert(finite(a) && finite(b) && b >= a); return b-a; };
export function qualifyNativeReceipt(value, longTicks, indexBatches) {
  fields(value,["schema","expectedCount","scopedSubscriptions","uniqueObserved","overflow","nested","scopedError","native","flushes","qualifier"]);
  assert.equal(value.schema,1);assert.equal(value.expectedCount,2000);assert.equal(value.scopedSubscriptions,1);assert(integer(value.uniqueObserved)&&value.uniqueObserved<=2000);assert.equal(value.overflow,false);assert.equal(value.nested,0);assert.equal(value.scopedError,0);
  assert(typeof value.qualifier==="string"&&value.qualifier==="actual owned fixture callbacks only; wall queue/debounce gap is not blocking; no raw paths, payloads, process data or unknown events");
  assert(Array.isArray(value.native)&&value.native.length>0&&value.native.length<=128);assert(Array.isArray(value.flushes)&&value.flushes.length>0&&value.flushes.length<=128);
  const native=value.native.map((row,i)=>{
    fields(row,["id","matched","created","updated","deleted","other","entryAt","callbackAt","returnedAt","threw","schedule"]);assert.equal(row.id,i+1);assert([row.matched,row.created,row.updated,row.deleted,row.other].every(integer));assert(row.matched>0&&row.matched===row.created+row.updated+row.deleted+row.other);assert.equal(row.threw,false);
    span(row.entryAt,row.callbackAt);const durationMs=span(row.callbackAt,row.returnedAt);
    assert(Array.isArray(row.schedule)&&row.schedule.length<=4&&row.schedule.length>0);const schedule=row.schedule.map(x=>{fields(x,["at","returnedAt","threw"]);assert.equal(x.threw,false);assert(x.at>=row.callbackAt&&x.returnedAt<=row.returnedAt);return {...x,durationMs:span(x.at,x.returnedAt)};});
    return {id:row.id,matched:row.matched,created:row.created,updated:row.updated,deleted:row.deleted,other:row.other,entryAt:row.entryAt,callbackAt:row.callbackAt,returnedAt:row.returnedAt,observerFilterMs:row.callbackAt-row.entryAt,durationMs,schedule};
  });
  assert(value.uniqueObserved<=native.reduce((n,row)=>n+row.matched,0));
  assert(native.every((row,i)=>i===0||native[i-1].returnedAt<=row.entryAt));
  let previousLast=0;
  const flushes=value.flushes.map((row,i)=>{
    fields(row,["id","pendingExpected","firstPriorCallback","lastPriorCallback","entryAt","at","returnedAt","threw"]);assert.equal(row.id,i+1);assert(integer(row.pendingExpected)&&row.pendingExpected>0&&row.pendingExpected<=2000);assert.equal(row.threw,false);const durationMs=span(row.at,row.returnedAt);const observerFilterMs=span(row.entryAt,row.at);
    let priorWindowMs=null;
    if(row.firstPriorCallback!==null||row.lastPriorCallback!==null){assert(integer(row.firstPriorCallback)&&integer(row.lastPriorCallback)&&row.firstPriorCallback>0&&row.firstPriorCallback<=row.lastPriorCallback&&row.lastPriorCallback<=native.length);const last=native[row.lastPriorCallback-1];assert(last.returnedAt<=row.entryAt&&row.firstPriorCallback>previousLast);previousLast=row.lastPriorCallback;priorWindowMs=row.entryAt-last.returnedAt;}
    const overlaps=indexBatches.filter(b=>b.timing.flush.firstAt<=row.at&&b.timing.flush.lastAt>=row.returnedAt).map(b=>b.id);
    // The new inner wrapper is nested within the already measured real flush.
    // Only actual clock containment can associate it, not ordinal or stage name.
    assert(overlaps.length===1,"owned flush measurement does not nest in one actual staged batch");
    return {id:row.id,pendingExpected:row.pendingExpected,firstPriorCallback:row.firstPriorCallback,lastPriorCallback:row.lastPriorCallback,entryAt:row.entryAt,at:row.at,returnedAt:row.returnedAt,durationMs,observerFilterMs,priorWindowMs,actualBatch:overlaps[0]};
  });
  assert(flushes.every((row,i)=>i===0||flushes[i-1].returnedAt<=row.entryAt));
  const intersections=longTicks.map(t=>{
    const [sl,sh]=t.startClockRange,[el,eh]=t.endClockRange;assert(finite(sl)&&finite(sh)&&finite(el)&&finite(eh)&&sl<=sh&&el<=eh&&sl<=el&&sh<=eh);
    const hits=(rows,start,end)=>rows.filter(r=>r[start]<eh&&r[end]>sl).map(r=>({id:r.id,certain:r[start]<el&&r[end]>sh}));
    return {startMs:t.startMs,endMs:t.endMs,intervalMs:t.intervalMs,lagMs:t.lagMs,nativeCallbacks:hits(native,"callbackAt","returnedAt"),targetFlushes:hits(flushes,"at","returnedAt")};
  });
  return {nativeCoverage:{expected:2000,actualUnique:value.uniqueObserved,matchedNativeEvents:native.reduce((a,r)=>a+r.matched,0),providerCoverageComplete:value.uniqueObserved===2000},native,flushes,intersections,qualification:"diagnostic only; overlap is not proof of cause, queued wait is not synchronous blocking, no missing timeline substituted"};
}
