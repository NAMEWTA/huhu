import assert from "node:assert/strict";
import { test } from "node:test";
import { captureResourceTrace, originalClockWitness, requestClock } from "./original-worker-clock.mjs";

const id="original-worker-request",url="http://127.0.0.1:8000/assets/editor-worker.js";
const origin=1700000000000,nav=1000000,start=2000000;
const requestTiming=end=>requestClock({ timing:()=>({startTime:origin+1000,responseStart:6,responseEnd:end,domainLookupStart:-1}) });
const send={name:"ResourceSendRequest",cat:"devtools.timeline",ts:start,args:{data:{requestId:id,url,requestMethod:"GET"}}};
const response={name:"ResourceReceiveResponse",cat:"devtools.timeline",ts:2006000,args:{data:{requestId:id,statusCode:200,fromCache:false}}};
const finish={name:"ResourceFinish",cat:"devtools.timeline",ts:2050000,args:{data:{requestId:id,didFail:false,finishTime:2.010,encodedDataLength:1000,decodedBodyLength:800}}};
const events=[send,response,finish];
function witness(rows=events,patch={}) {
  const trace=captureResourceTrace(); for(const row of rows)trace.observe(row);
  return originalClockWitness({trace,requestId:id,url,requestStartUs:start,navigationUs:nav,traceEndMs:3000,traceDataLoss:false,
    expectedBytes:800,observed:{started:true,finished:true,finishedBeforeWindowSeal:true,status:200,originalAtFinish:requestTiming(10)},
    after:requestTiming(-1),windowResource:{start:1000,responseEnd:1000,duration:0,decoded:800},
    resourceObserver:{available:true,overflow:false,rows:[{url,start:1000,responseEnd:1010,duration:10}]},
    documentOrigin:origin,documentEnd:3000,bodyStatus:"matched",bodyBytes:800,bodySha256:"a".repeat(64),originalIdentity:true,...patch});
}
test("exact original trace finishTime is not the trace event receipt or a zero-duration resource",()=>{
 const row=witness();
 assert.equal(row.nativeTrace.rawFinishTimeSeconds,2.010);
 assert(Math.abs(row.nativeTrace.resourceFinishRelMs-1010)<1e-9);
 assert.equal(row.nativeTrace.traceFinishEventRelMs,1050);
 assert.equal(row.resourceTimingAtSeal.duration,0);
 assert.equal(row.positiveResourceAtSeal,null);
 assert.equal(row.positiveResourceObserver,1010);
 assert.equal(row.positiveOriginalRequestAtFinish,1010);
 assert.equal(row.afterWindow.responseEnd,-1);
 assert.equal(row.nativeFinishWitnessBounded,true);
 assert.match(row.qualification,/diagnostic only/);
});
test("trace event without real resource finish time cannot claim native completion",()=>{
 const d={...finish,args:{data:{...finish.args.data,finishTime:undefined}}};
 const row=witness([send,response,d]);
 assert.equal(row.nativeTrace.traceFinishEventRelMs,1050);
 assert.equal(row.nativeTrace.resourceFinishRelMs,null);
 assert.equal(row.nativeFinishWitnessBounded,false);
});
test("a different original request id, duplicate trace events, mismatching bytes or conflicting real clocks are unqualified",()=>{
 const different={...finish,args:{data:{...finish.args.data,requestId:"different-worker"}}};
 assert.equal(witness([send,response,different]).nativeFinishWitnessBounded,false);
 assert.equal(witness([...events,finish]).nativeFinishWitnessBounded,false);
 assert.equal(witness(events,{bodyStatus:"mismatch"}).nativeFinishWitnessBounded,false);
 assert.equal(witness(events,{childEndUs:2300000}).nativeFinishWitnessBounded,false);
 assert.equal(witness(events,{traceDataLoss:true}).nativeFinishWitnessBounded,false);
});
