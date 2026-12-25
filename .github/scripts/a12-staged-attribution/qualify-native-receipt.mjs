// Accept only the bounded fixed-enum payload. Use existing original heartbeat
// origin bounds from independent staged probe; never infer unmeasured causation.
import assert from "node:assert/strict";
const finite = v => Number.isFinite(v) && v >= 0;
const integer = v => Number.isSafeInteger(v) && v >= 0;
const fields = (o, names) => assert.deepEqual(Object.keys(o).sort(), [...names].sort());
const span = (a,b) => { assert(finite(a) && finite(b) && b >= a); return b-a; };
export function qualifyNativeReceipt(value, longTicks, indexBatches) {
  fields(value,["schema","expectedCount","scopedSubscriptions","uniqueObserved","overflow","nested","scopedError","native","flushes","captures","qualifier"]);
  assert.equal(value.schema,2);assert.equal(value.expectedCount,2000);assert.equal(value.scopedSubscriptions,1);assert(integer(value.uniqueObserved)&&value.uniqueObserved<=2000);assert.equal(value.overflow,false);assert.equal(value.nested,0);assert.equal(value.scopedError,0);
  assert(typeof value.qualifier==="string"&&value.qualifier==="actual owned fixture callbacks and private physical observations only; wall or observation-span is not whole-turn blocking; no raw paths, payloads, async ids, process data or unknown events");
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
    fields(row,["id","pendingExpected","firstPriorCallback","lastPriorCallback","entryAt","at","returnedAt","threw","freshCaptureId","capturedExpected"]);assert.equal(row.id,i+1);assert(integer(row.pendingExpected)&&row.pendingExpected>0&&row.pendingExpected<=2000);assert.equal(row.threw,false);const durationMs=span(row.at,row.returnedAt);const observerFilterMs=span(row.entryAt,row.at);
    let priorWindowMs=null;
    if(row.firstPriorCallback!==null||row.lastPriorCallback!==null){assert(integer(row.firstPriorCallback)&&integer(row.lastPriorCallback)&&row.firstPriorCallback>0&&row.firstPriorCallback<=row.lastPriorCallback&&row.lastPriorCallback<=native.length);const last=native[row.lastPriorCallback-1];assert(last.returnedAt<=row.entryAt&&row.firstPriorCallback>previousLast);previousLast=row.lastPriorCallback;priorWindowMs=row.entryAt-last.returnedAt;}
    assert(row.freshCaptureId===null||(integer(row.freshCaptureId)&&row.freshCaptureId>0));assert(integer(row.capturedExpected)&&row.capturedExpected<=row.pendingExpected);
    if(row.capturedExpected)assert(row.freshCaptureId!==null&&row.capturedExpected===row.pendingExpected);
    const overlaps=indexBatches.filter(b=>b.timing.flush.firstAt<=row.at&&b.timing.flush.lastAt>=row.returnedAt).map(b=>b.id);
    // The new inner wrapper is nested within the already measured real flush.
    // Only actual clock containment can associate it, not ordinal or stage name.
    assert(overlaps.length===1,"owned flush measurement does not nest in one actual staged batch");
    return {id:row.id,pendingExpected:row.pendingExpected,firstPriorCallback:row.firstPriorCallback,lastPriorCallback:row.lastPriorCallback,entryAt:row.entryAt,at:row.at,returnedAt:row.returnedAt,durationMs,observerFilterMs,priorWindowMs,actualBatch:overlaps[0],freshCaptureId:row.freshCaptureId,capturedExpected:row.capturedExpected};
  });
  assert(flushes.every((row,i)=>i===0||flushes[i-1].returnedAt<=row.entryAt));
  assert(Array.isArray(value.captures)&&value.captures.length>0&&value.captures.length<=128);
  const captures=value.captures.map((row,i)=>{
    fields(row,["id","pendingExpected","firstPriorCallback","lastPriorCallback","at","returnedAt","settledAt","outcome","flushId","lstatUnique","readUnique","slices"]);
    assert.equal(row.id,i+1);assert(integer(row.pendingExpected)&&row.pendingExpected>0&&row.pendingExpected<=2000);
    const syncEntryMs=span(row.at,row.returnedAt),wallMs=span(row.at,row.settledAt);
    assert(row.returnedAt<=row.settledAt&&["declined","resolved"].includes(row.outcome));
    assert(integer(row.lstatUnique)&&row.lstatUnique<=row.pendingExpected&&integer(row.readUnique)&&row.readUnique<=row.pendingExpected);
    if(row.firstPriorCallback!==null||row.lastPriorCallback!==null){
      assert(integer(row.firstPriorCallback)&&integer(row.lastPriorCallback)&&row.firstPriorCallback>0&&row.firstPriorCallback<=row.lastPriorCallback&&row.lastPriorCallback<=native.length);
      assert(native[row.lastPriorCallback-1].returnedAt<=row.at);
    }
    const linked=row.flushId===null?null:flushes[row.flushId-1];
    if(row.flushId!==null){
      assert(integer(row.flushId)&&linked&&linked.freshCaptureId===row.id&&row.outcome==="resolved");
      assert(row.returnedAt<=linked.entryAt&&linked.returnedAt<=row.settledAt);
    }
    assert(Array.isArray(row.slices)&&row.slices.length<=2000);
    const cutoff=linked?.entryAt??row.settledAt;
    const slices=row.slices.map((slice,k)=>{
      fields(slice,["id","firstAt","lastAt","lstat","read"]);assert.equal(slice.id,k+1);
      const observationSpanMs=span(slice.firstAt,slice.lastAt);
      assert(row.returnedAt<=slice.firstAt&&slice.lastAt<=cutoff);
      if(k)assert(row.slices[k-1].lastAt<=slice.firstAt);
      const op=(v,read=false)=>{
        fields(v,["calls","returned","threw","inclusiveMs","maxMs",...(read?["bytes"]:[])]);
        assert([v.calls,v.returned,v.threw].every(integer)&&finite(v.inclusiveMs)&&finite(v.maxMs)&&v.calls===v.returned+v.threw&&v.maxMs<=v.inclusiveMs);
        assert(v.inclusiveMs<=observationSpanMs);if(read)assert(integer(v.bytes));
        return {...v};
      };
      return {...slice,lstat:op(slice.lstat),read:op(slice.read,true),observationSpanMs};
    });
    const lstatCalls=slices.reduce((n,s)=>n+s.lstat.calls,0),readCalls=slices.reduce((n,s)=>n+s.read.calls,0),readBytes=slices.reduce((n,s)=>n+s.read.bytes,0);
    assert(lstatCalls>=row.lstatUnique&&readCalls>=row.readUnique);
    if(row.outcome==="declined")assert(!linked&&!slices.length&&row.settledAt===row.returnedAt&&row.lstatUnique===0&&row.readUnique===0);
    if(linked?.capturedExpected){
      assert.equal(linked.capturedExpected,row.pendingExpected);
      assert.equal(lstatCalls,row.pendingExpected);assert.equal(readCalls,row.pendingExpected);
      assert.equal(row.lstatUnique,row.pendingExpected);assert.equal(row.readUnique,row.pendingExpected);
      assert(slices.every(s=>s.lstat.threw===0&&s.read.threw===0));
      // The immutable original 2k fixture has identically sized, literal text.
      assert.equal(readBytes,row.pendingExpected*Buffer.byteLength("# Burst 0000\n\ne2burstgroup000x external 0000\n"));
    }
    return {...row,slices,syncEntryMs,wallMs,lstatCalls,readCalls,readBytes,linkedFlush:linked?.id??null,actualBatch:linked?.actualBatch??null,capturedExpected:linked?.capturedExpected??0};
  });
  for(const flush of flushes)if(flush.freshCaptureId!==null){
    const capture=captures[flush.freshCaptureId-1];assert(capture&&capture.linkedFlush===flush.id);
  }
  const captureSlices=captures.flatMap(c=>c.slices.map(s=>({captureId:c.id,sliceId:s.id,firstAt:s.firstAt,lastAt:s.lastAt})));
  const intersections=longTicks.map(t=>{
    const [sl,sh]=t.startClockRange,[el,eh]=t.endClockRange;assert(finite(sl)&&finite(sh)&&finite(el)&&finite(eh)&&sl<=sh&&el<=eh&&sl<=el&&sh<=eh);
    const hits=(rows,start,end)=>rows.filter(r=>r[start]<eh&&r[end]>sl).map(r=>({id:r.id,certain:r[start]<el&&r[end]>sh}));
    return {startMs:t.startMs,endMs:t.endMs,intervalMs:t.intervalMs,lagMs:t.lagMs,nativeCallbacks:hits(native,"callbackAt","returnedAt"),targetFlushes:hits(flushes,"at","returnedAt"),privateObservationSpans:captureSlices.filter(s=>s.firstAt<eh&&s.lastAt>sl).map(s=>({captureId:s.captureId,sliceId:s.sliceId,certain:s.firstAt<el&&s.lastAt>sh}))};
  });
  return {nativeCoverage:{expected:2000,actualUnique:value.uniqueObserved,matchedNativeEvents:native.reduce((a,r)=>a+r.matched,0),providerCoverageComplete:value.uniqueObserved===2000},native,flushes,captures,intersections,qualification:"diagnostic only; overlap is not proof of cause, queued wait is not synchronous blocking, no missing timeline substituted"};
}

/** Strict fixed-enum numeric histogram of real completed primary FTS statements. */
export function qualifyPrimaryInsertShapes(value,expectedTargetRows,maximumCalls){
  assert(value&&typeof value==="object"&&!Array.isArray(value));
  assert(integer(expectedTargetRows)&&integer(maximumCalls));
  const entries=Object.entries(value);assert(entries.length<=64);
  let calls=0,targetRows=0;
  const out=entries.map(([key,item])=>{
    assert(/^(?:[1-9]|[1-5][0-9]|6[0-4])$/.test(key));
    const rowsPerStatement=Number(key);
    fields(item,["calls","targetRows"]);
    assert(integer(item.calls)&&item.calls>0&&integer(item.targetRows)&&item.targetRows<=item.calls*rowsPerStatement);
    calls+=item.calls;targetRows+=item.targetRows;
    return {rowsPerStatement,calls:item.calls,targetRows:item.targetRows};
  });
  assert(calls<=maximumCalls);assert.equal(targetRows,expectedTargetRows);
  return out.sort((a,b)=>a.rowsPerStatement-b.rowsPerStatement);
}
