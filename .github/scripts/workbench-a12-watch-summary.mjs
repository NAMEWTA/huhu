// Read the complete pinned original watcher E2 envelope; publish no fixture paths, Git objects, tokens or payloads.
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
const digest=(x)=>createHash("sha256").update(x).digest("hex");
const names={"setup.seed":1,"setup.boot":1,"setup.waitIndex":1,"preflight.notes.list":1,"preflight.tasks.list":1,"preflight.notes.read":2,"preflight.tasks.read":2,"watch.untilAllEvents":1,"watch.searchable":1};
const nn=(x)=>typeof x==="number"&&Number.isFinite(x)&&x>=0;
const nonneg=(x)=>Number.isSafeInteger(x)&&x>=0;
const sha=(x)=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
const known=new Set(["ok","failed","timeout","skipped"]);
const timers=["flush","apply","publish","observe","persist","flushWrite","atomicRename"];
const counts=["indexedExpected","emittedExpected","observedInsideEvent","persistedInsideEvent","flushBackedIntents","flushBackedRenames"];
const finiteOnly=(o,fields)=>(Object.fromEntries(fields.map(k=>{assert(nn(o?.[k]));return[k,o[k]]})));
const percent=(s)=>{assert(s.length>0&&s.every(nn));const x=[...s].sort((a,b)=>a-b);const q=p=>x[Math.ceil(p*x.length)-1];return {n:x.length,min:x[0],p50:q(.5),p95:q(.95),max:x.at(-1)};};
const statusText=(x)=>typeof x==="string"&&["complete","partial","failed","running"].includes(x)?x:"unverified";
function availableFacts(st) {
  const out={qualification:"Individual observed data only; not a completed or byte-verified run."};
  const get=(name)=>{const v=(st.details??[]).filter(x=>x.name===name);return v.length===1?v[0].data:null;};
  const trace=get("watch.trace"), cost=get("watch.cost");
  if(trace&&[trace.seen,trace.duplicates,trace.missingCount].every(nonneg)){
    out.eventCounts={seen:trace.seen,duplicates:trace.duplicates,missing:trace.missingCount};
    if(nn(trace.lagMs?.max)&&nn(trace.intervalMs?.max))out.observedHeartbeat={maxLagMs:trace.lagMs.max,maxIntervalMs:trace.intervalMs.max};
  }
  if(cost?.schema===1&&[cost.indexedUnique,cost.emittedUnique,cost.captureInputs,cost.captureBytesMatching,cost.offLoopObservations].every(nonneg)){
    out.stageCounts={indexed:cost.indexedUnique,emitted:cost.emittedUnique,captureInputs:cost.captureInputs,matchingCaptureBytes:cost.captureBytesMatching,offStack:cost.offLoopObservations};
    if(Array.isArray(cost.batches)&&cost.batches.length<=4096){
      const selected=cost.batches.filter(b=>b.indexedExpected||b.emittedExpected);
      if(selected.every(b=>timers.every(k=>nonneg(b[k]?.calls)&&nonneg(b[k]?.completed)&&nonneg(b[k]?.failed)&&nn(b[k]?.inclusiveMs)&&nn(b[k]?.maxMs))))
        out.stageTimes=Object.fromEntries(timers.map(k=>[k,{calls:selected.reduce((t,b)=>t+b[k].calls,0),inclusiveMs:selected.reduce((t,b)=>t+b[k].inclusiveMs,0),
          maxMs:Math.max(0,...selected.map(b=>b[k].maxMs))}]));
    }
  }
  for(const [label,k] of [["pendingOrCommitted","watch.historyAtReadback"],["afterShutdown","watch.historyAfterClose"]]){
    const h=get(k), fields=["expected","validUnion","wrong","both","pendingCount","gitCount","validPending","validGit"];
    if(h&&fields.every(f=>nonneg(h[f])))out[label]=Object.fromEntries(fields.map(f=>[f,h[f]]));
  }
  return out;
}
export function envelope(raw,shaValue,kind,driverDigest) {
  const r=JSON.parse(raw);
  assert.equal(r.schema,2);assert.equal(r.experiment,"A01-E2-calibrated");assert.equal(r.sha,shaValue);
  assert.deepEqual(r.phases,["watch"]);assert.equal(r.stages?.length,1);assert.equal(r.stages[0].name,"watch");
  assert.equal(digest(JSON.stringify(r.driver)),driverDigest);assert(Array.isArray(r.stages[0].samples));
  const st=r.stages[0], rows=st.samples.map(x=>({name:Object.hasOwn(names,x.name)?x.name:"other",status:known.has(x.status)?x.status:"unverified",
    ...(nn(x.ms)&&{ms:x.ms}),...(nn(x.wallMs)&&{operationWallMs:x.wallMs}),...(nn(x.verifyMs)&&{verificationMs:x.verifyMs})}));
  return {r,summary:{kind,product:shaValue,driverSha256:driverDigest,rawReportSha256:digest(raw),
    state:statusText(r.state),planned:11,distinctStages:Object.keys(names).length,cases:rows,observed:availableFacts(st),
    counts:Object.fromEntries(["ok","failed","timeout","skipped","unverified"].map(k=>[k,rows.filter(x=>x.status===k).length]))}};
}
function sanitizedProbe(r,diskHash) {
  const st=r.stages[0];
  const unique=k=>{const rows=st.details.filter(x=>x.name===k);assert.equal(rows.length,1);return rows[0].data;};
  const config=unique("watch.historyConfiguration");
  assert.equal(config.changedOutsideTiming,true);assert.equal(config.source,"production-plugin-capabilities");
  const beforeConfig=config.before,afterConfig=config.after;
  assert(beforeConfig?.defaultEnabled===false&&beforeConfig.selectionSource==="default"&&beforeConfig.desiredEnabled===false&&beforeConfig.runtimeState==="inactive"&&
    ["ready","missing"].includes(beforeConfig.preferenceState)&&nonneg(beforeConfig.preferenceRevision));
  assert(afterConfig?.defaultEnabled===false&&afterConfig.selectionSource==="user"&&afterConfig.desiredEnabled===true&&afterConfig.runtimeState==="active"&&
    afterConfig.preferenceState==="ready"&&afterConfig.preferenceRevision===beforeConfig.preferenceRevision+1);
  const historyConfiguration={before:{defaultEnabled:false,selectionSource:"default",desiredEnabled:false,runtimeState:"inactive",preferenceState:beforeConfig.preferenceState,
    preferenceRevision:beforeConfig.preferenceRevision},after:{defaultEnabled:false,selectionSource:"user",desiredEnabled:true,runtimeState:"active",preferenceState:"ready",
    preferenceRevision:afterConfig.preferenceRevision},changedOutsideTiming:true,source:"production-plugin-capabilities"};
  const trace=unique("watch.cost");assert.equal(trace.schema,1);assert.equal(trace.anyStarted,true);assert.equal(trace.overflow,false);
  for(const k of ["nestedFlush","offLoopObservations","indexedUnique","emittedUnique","emittedTotal","captureInputs","captureBytesMatching"])assert(nonneg(trace[k]));
  assert(sha(trace.emissionOrderDigest));assert.equal(trace.fixtureDigest,diskHash);
  assert(Array.isArray(trace.batches)&&trace.batches.length>0&&trace.batches.length<=4096);
  const bs=trace.batches.map((b,i)=>{
    assert.equal(b.id,i+1);assert(["native","polling"].includes(b.mode));
    const out={id:b.id,mode:b.mode};
    for(const key of timers){
      const datum=finiteOnly(b[key],["calls","completed","failed","inclusiveMs","maxMs"]);
      assert(nonneg(datum.calls)&&nonneg(datum.completed)&&nonneg(datum.failed)&&datum.completed+datum.failed===datum.calls);
      assert(datum.maxMs<=datum.inclusiveMs);out[key]=datum;
    }
    assert.equal(out.flush.calls,1);
    for(const key of counts){assert(nonneg(b[key]));out[key]=b[key];}return out;
  });
  const selected=bs.filter(b=>b.indexedExpected||b.emittedExpected);
  const total=(key,field)=>selected.reduce((a,b)=>a+(field?b[key][field]:b[key]),0);
  const selectedTotals=Object.fromEntries(timers.map(k=>[k,{calls:total(k,"calls"),completed:total(k,"completed"),failed:total(k,"failed"),
    inclusiveMs:total(k,"inclusiveMs"),maxMs:Math.max(0,...selected.map(b=>b[k].maxMs))}]));
  const history=k=>{const h=unique(k), x=finiteOnly(h,["expected","validUnion","wrong","both","pendingCount","gitCount","validPending","validGit"]);
    assert(Object.values(x).every(nonneg)&&x.expected===2000&&x.validPending<=x.pendingCount&&x.validGit<=x.gitCount&&
      x.validUnion===x.validPending+x.validGit-x.both);return x;};
  const capture=history("watch.historyAtReadback"),after=history("watch.historyAfterClose");
  const expectedEvents=trace.indexedUnique===2000&&trace.emittedUnique===2000&&trace.emittedTotal===2000;
  const sameSynchronousFlush=selected.length>0&&trace.offLoopObservations===0&&trace.nestedFlush===0&&selected.every(b=>b.mode==="native")&&
    expectedEvents&&counts.every(k=>total(k)===2000)&&
    ["publish","observe","persist","flushWrite","atomicRename"].every(k=>selectedTotals[k].calls===2000&&selectedTotals[k].completed===2000&&selectedTotals[k].failed===0)&&
    selectedTotals.apply.completed>0&&selectedTotals.apply.failed===0&&selectedTotals.flush.failed===0;
  const verifiedBytes=trace.captureInputs===2000&&trace.captureBytesMatching===2000&&capture.wrong===0&&capture.validUnion===2000&&after.wrong===0&&after.validGit===2000&&after.gitCount===2000&&after.pendingCount===0&&after.validUnion===2000;
  const stackObservation = sameSynchronousFlush ? "same synchronous watcher → apply/publish → history calls established" :
    trace.offLoopObservations > 0 ? "observed calls outside the captured stack, full coverage not established" : "same-loop coverage not established";
  return {sameSynchronousFlush,stackObservation,verifiedBytes,historyConfiguration,capture,after,indexedUnique:trace.indexedUnique,emittedUnique:trace.emittedUnique,
    emittedTotal:trace.emittedTotal,emissionOrderDigest:trace.emissionOrderDigest,captureInputs:trace.captureInputs,captureBytesMatching:trace.captureBytesMatching,
    offLoopObservations:trace.offLoopObservations,nestedFlush:trace.nestedFlush,selectedFlushes:selected.length,
    allFlushes:bs.length,batches:bs,selectedTotals,expectedCounts:Object.fromEntries(counts.map(k=>[k,total(k)])),
    scope:"Nested synchronous methods overlap. flushWrite is a completed public fs.writeFileSync({flush:true}) call, not an isolated native fsync measurement. Disk history readbacks occur after original event loop sampling; no sleeps or durability changes."};
}
export function qualifyWatch(raw,shaValue,kind,driverDigest) {
  const {r,summary}=envelope(raw,shaValue,kind,driverDigest),st=r.stages[0];
  assert.equal(r.endSha,shaValue);assert.equal(r.state,"complete");assert.equal(r.productClean,true);assert.equal(r.driverUnchanged,true);
  assert(!r.stopped&&!r.retainedScratch&&!r.supervisorError);assert(st.done&&!st.abort&&!st.spawnError&&st.exit?.code===0&&st.exit.signal===null);
  assert.deepEqual(st.totals,{ok:11,failed:0,timeout:0,skipped:0});assert.equal(st.samples.length,11);
  assert(st.samples.every(row=>row.status==="ok"&&nn(row.ms)&&nn(row.wallMs)&&nn(row.verifyMs)));
  const by=k=>st.samples.filter(r=>r.name===k);
  for(const [k,n] of Object.entries(names))assert.equal(by(k).length,n);
  const det=k=>{const d=st.details.filter(x=>x.name===k);assert.equal(d.length,1);return d[0].data;};
  const setup=by("setup.seed")[0], index=by("setup.waitIndex")[0].evidence;
  assert.deepEqual(setup.meta,{notes:10000,tasks:2000,longBytes:50000});
  assert.equal(setup.evidence.diskFiles,12000);assert(nn(setup.evidence.diskBytes)&&setup.evidence.diskBytes>0);
  assert(sha(setup.evidence.inputSha256)&&sha(setup.evidence.diskSha256));
  assert.equal(index.incomplete,false);assert.equal(index.notes,10000);
  for(const [k,n]of [["notes.list",10000],["tasks.list",2000]])assert.deepEqual(by("preflight."+k)[0].evidence,{rows:n,distinct:n});
  assert.deepEqual(by("preflight.notes.read").map(x=>x.meta.index),[0,9999]);
  assert(by("preflight.notes.read").every(x=>x.evidence.versionVerified===true&&x.evidence.bytes>0));
  assert.deepEqual(by("preflight.tasks.read").map(x=>x.meta.index),[0,1999]);
  assert(by("preflight.tasks.read").every(x=>x.evidence.verified===true));
  const observed=det("watch.trace"), source=det("writer"), endpoints=by("watch.untilAllEvents")[0], ready=by("watch.searchable")[0], proof=det("searchProof");
  assert.equal(source.enginePid,endpoints.evidence.enginePid);assert.equal(source.pid,endpoints.evidence.writer.pid);
  assert(Number.isSafeInteger(source.pid)&&Number.isSafeInteger(source.enginePid)&&source.pid!==source.enginePid);
  assert.equal(endpoints.evidence.writer.count,2000);assert.equal(observed.writer.count,2000);
  assert.equal(observed.writer.pid,source.pid);assert(nn(observed.writer.writeMs));
  assert.equal(endpoints.meta.newFiles,2000);assert.equal(endpoints.meta.sampleMs,20);
  assert.equal(ready.meta.groups,20);assert.equal(ready.meta.limit,200);assert.equal(ready.evidence.indexVerified,2000);
  assert.equal(proof.lastHits,2000);assert(sha(ready.evidence.diskSha256));assert.equal(ready.ms,ready.evidence.searchableMs);
  assert.equal(endpoints.evidence.uniqueEvents,2000);assert.equal(observed.seen,2000);assert.equal(observed.duplicates,0);assert.equal(observed.missingCount,0);
  assert.equal(endpoints.ms,observed.allEventsMs);assert.equal(endpoints.evidence.firstEventMs,observed.firstEventMs);
  assert(endpoints.ms>=observed.firstEventMs&&ready.ms>=endpoints.ms);
  assert(Array.isArray(observed.ticks)&&observed.ticks.length>0&&observed.ticks.length<12000);
  const ticks=observed.ticks.map(x=>finiteOnly(x,["atMs","intervalMs","lagMs"]));
  assert(ticks.every((x,i)=>x.lagMs===Math.max(0,x.intervalMs-20)&&(!i||x.atMs>=ticks[i-1].atMs)));
  assert(ticks.at(-1).atMs>=observed.allEventsMs);assert.deepEqual(observed.intervalMs,percent(ticks.map(x=>x.intervalMs)));
  assert.deepEqual(observed.lagMs,percent(ticks.map(x=>x.lagMs)));
  assert(st.details.some(x=>x.name==="cleanup"&&x.data?.name==="engine"&&x.data?.ok===true));
  const peak=Math.max(...st.samples.flatMap(s=>[s.before.peak,s.after.peak]));assert(nn(peak)&&peak>0);
  const output={...summary,counts:st.totals,host:{platform:r.host.platform,arch:r.host.arch,node:r.host.node,sqlite:r.host.sqlite},
    inputSha256:setup.evidence.inputSha256,seedDiskSha256:setup.evidence.diskSha256,burstDiskSha256:ready.evidence.diskSha256,
    workerPeakBytes:peak,writerMs:observed.writer.writeMs,seen:observed.seen,indexVerified:ready.evidence.indexVerified,
    duplicates:observed.duplicates,missing:observed.missingCount,firstEventMs:observed.firstEventMs,allEventsMs:observed.allEventsMs,
    searchableMs:ready.ms,afterLastEventMs:ready.evidence.afterLastEventMs,ticks,intervalMs:observed.intervalMs,lagMs:observed.lagMs,
    absoluteIntervalUnder50Ms:observed.intervalMs.max<50,maxLateBeyond20Under50Ms:observed.lagMs.max<50};
  if(kind==="diagnostic"){
    output.configuration="separately opted into versioning before timed watch; not original default configuration";
    output.diagnostic=sanitizedProbe(r,output.burstDiskSha256);
  }
  else {
    assert(!st.details.some(x=>["watch.historyConfiguration","watch.cost","watch.historyAtReadback","watch.historyAfterClose"].includes(x.name)));
    output.configuration="original driver unchanged; no explicit versioning selection or instrumentation";
  }
  return output;
}
