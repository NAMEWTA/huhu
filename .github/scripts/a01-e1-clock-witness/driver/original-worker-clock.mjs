// Passive clocks for the existing E1 worker bootstrap. Formal child completion eligibility
// is unchanged. No timestamp is synthesized from DOM or callback arrival.
const number=x=>typeof x==="number"&&Number.isFinite(x)?x:null;
const boolean=x=>typeof x==="boolean"?x:null;
const timeFields=["startTime","domainLookupStart","domainLookupEnd","connectStart","secureConnectionStart","connectEnd","requestStart","responseStart","responseEnd"];
const resourceFields=["start","responseStart","responseEnd","duration","transfer","decoded","encoded","rtStatus"];
export function requestClock(request) {
  try {const timing=request.timing();return Object.fromEntries(timeFields.map(k=>[k,number(timing[k])]));}catch{return null;}
}
const shapeResource=timing=>timing&&typeof timing==="object"?Object.fromEntries(resourceFields.map(k=>[k,number(timing[k])])):null;
const sameClock=(a,b)=>a!==null&&b!==null&&Math.abs(a-b)<=2;
const baseEvents=new Set(["ResourceSendRequest","ResourceReceiveResponse","ResourceFinish","ResourceMarkAsCached"]);
export function captureResourceTrace(limit=8192) {
  const rows=[];let overflow=false;
  return {
    observe(e) {
      if(!baseEvents.has(e?.name)||typeof e.cat!=="string"||!e.cat.split(",").includes("devtools.timeline"))return;
      const d=e.args?.data,id=d?.requestId;
      if(typeof id!=="string"||!id||id.length>256)return;
      if(rows.length>=limit){overflow=true;return;}
      rows.push({name:e.name,id,ts:number(e.ts),url:typeof d.url==="string"&&d.url.length<4096?d.url:null,
        status:number(d.statusCode),cached:boolean(d.fromCache),serviceWorker:boolean(d.fromServiceWorker),
        method:typeof d.requestMethod==="string"?d.requestMethod:null,failed:boolean(d.didFail),
        encoded:number(d.encodedDataLength),decoded:number(d.decodedBodyLength),
        finishTimeSeconds:number(d.finishTime)});
    },
    receipt({requestId,url,requestStartUs,navigationUs,traceEndMs,traceDataLoss,expectedBytes}) {
      const relevant=rows.filter(r=>r.id===requestId);
      const by=name=>relevant.filter(r=>r.name===name);
      const send=by("ResourceSendRequest"),receive=by("ResourceReceiveResponse"),finish=by("ResourceFinish"),cache=by("ResourceMarkAsCached");
      const s=send.length===1?send[0]:null,r=receive.length===1?receive[0]:null,f=finish.length===1?finish[0]:null;
      const endUs=f?.finishTimeSeconds!==null&&f?.finishTimeSeconds!==undefined?f.finishTimeSeconds*1e6:null;
      const relative=x=>number(x)!==null&&number(navigationUs)!==null?(x-navigationUs)/1000:null;
      const startDelta=number(s?.ts)!==null&&number(requestStartUs)!==null?(s.ts-requestStartUs)/1000:null;
      const finishMs=relative(endUs),startMs=relative(requestStartUs);
      const direct=!!(!overflow&&traceDataLoss===false&&Number.isSafeInteger(expectedBytes)&&expectedBytes>0&&s&&r&&f&&s.url===url&&s.method==="GET"&&startDelta!==null&&Math.abs(startDelta)<=2&&
        r.status===200&&r.cached!==true&&r.serviceWorker!==true&&cache.length===0&&f.failed===false&&
        f.decoded===expectedBytes&&f.encoded>0&&startMs!==null&&finishMs!==null&&finishMs>startMs&&
        finishMs<=traceEndMs&&number(f.ts)!==null&&number(endUs)!==null&&endUs<=f.ts+2000&&
        number(r.ts)!==null&&number(s.ts)!==null&&r.ts>=s.ts-2000&&r.ts<=f.ts+2000);
      return {recordedOriginalTraceEvents:rows.length,overflow,traceDataLoss:!!traceDataLoss,
        exactIdEvents:relevant.length,sendCount:send.length,responseCount:receive.length,finishCount:finish.length,cachedCount:cache.length,
        sendURLMatches:s?s.url===url:null,sendMethodGET:s?s.method==="GET":null,startDeltaMs:startDelta,
        rawFinishTimeSeconds:number(f?.finishTimeSeconds),traceFinishEventRelMs:relative(f?.ts),resourceFinishRelMs:finishMs,
        traceResponseEventRelMs:relative(r?.ts),receiveStatus:number(r?.status),finishDecodedBytes:number(f?.decoded),
        finishEncodedBytes:number(f?.encoded),didFail:boolean(f?.failed),reportedEndBounded:direct};
      // The outer traceFinishEventRelMs is never the actual finish time.
    }
  };
}
export function originalClockWitness({trace,requestId,url,requestStartUs,navigationUs,traceEndMs,traceDataLoss,
  expectedBytes,observed,after,windowResource,resourceObserver,documentOrigin,documentEnd,parentEndUs,childEndUs,bodyStatus,bodyBytes,bodySha256,originalIdentity}) {
  const originalRequestFinished=!!(observed?.started&&observed.finished&&observed.finishedBeforeWindowSeal&&
    observed.status===200&&!observed.duplicate&&!observed.redirected&&!observed.failed&&!observed.fromSW&&!observed.successor);
  const before=observed?.originalAtFinish??null,later=after??null;
  const docResource=shapeResource(windowResource);
  const matches=(resourceObserver?.rows??[]).filter(row=>row.url===url);
  const observedResource=matches.length===1?shapeResource(matches[0]):null;
  const relative=x=>number(x)!==null&&number(navigationUs)!==null?(x-navigationUs)/1000:null;
  const validResource=x=>x&&x.responseEnd!==null&&x.start!==null&&x.duration!==null&&x.responseEnd>x.start&&
    x.responseEnd<=documentEnd&&x.responseEnd<=traceEndMs&&sameClock(x.start,relative(requestStartUs))&&sameClock(x.responseEnd-x.start,x.duration);
  const validRequest=x=>{
    if(!x||number(x.startTime)===null||number(x.responseEnd)===null||x.responseEnd<=0||number(documentOrigin)===null)return null;
    const start=x.startTime-documentOrigin,end=start+x.responseEnd;
    return sameClock(start,relative(requestStartUs))&&end>start&&end<=traceEndMs&&end<=documentEnd?end:null;
  };
  const b=validRequest(before),a=validRequest(later);
  const nativeTrace=trace.receipt({requestId,url,requestStartUs,navigationUs,traceEndMs,traceDataLoss,expectedBytes});
  const exactBody=bodyStatus==="matched"&&bodyBytes===expectedBytes&&/^[a-f0-9]{64}$/.test(bodySha256??"");
  const identity=originalIdentity===true&&originalRequestFinished&&exactBody;
  const docClock=validResource(docResource)?docResource.responseEnd:null;
  const eventClock=resourceObserver?.available===true&&!resourceObserver.overflow&&validResource(observedResource)?observedResource.responseEnd:null;
  const clocks=[relative(childEndUs),relative(parentEndUs),b,a,docClock,eventClock,
    nativeTrace.reportedEndBounded?nativeTrace.resourceFinishRelMs:null].filter(x=>x!==null);
  const clocksAgree=clocks.length<=1||Math.max(...clocks)-Math.min(...clocks)<=2;
  return {scope:"original request native clock witness only, formal eligibility unchanged",originalRequestFinished,originalIdentity:originalIdentity===true,
    bodyStatus:["matched","mismatch","unavailable"].includes(bodyStatus)?bodyStatus:null,bodyBytes:number(bodyBytes),bodySha256:/^[a-f0-9]{64}$/.test(bodySha256??"")?bodySha256:null,
    atOriginalRequestFinished:before,afterWindow:later,
    resourceTimingAtSeal:docResource,resourceTimingObserver:{available:resourceObserver?.available===true,overflow:resourceObserver?.overflow===true,
      matchedEntries:matches.length,entry:observedResource},
    originEpochMs:number(documentOrigin),requestStartNavMs:relative(requestStartUs),windowEndMs:number(traceEndMs),documentEndMs:number(documentEnd),
    childEndNavMs:relative(childEndUs),pageEndNavMs:relative(parentEndUs),nativeTrace,
    positiveResourceAtSeal:docClock,positiveResourceObserver:eventClock,positiveOriginalRequestAtFinish:b,positiveOriginalRequestAfterWindow:a,
    exactOriginalBody:exactBody,sameOriginalIdentityAndBody:identity,knownClocksAgree:clocksAgree,
    nativeFinishWitnessBounded:identity&&nativeTrace.reportedEndBounded&&clocksAgree,
    qualification:"diagnostic only; not original E1 workerReceipt and never a substituted timing"};
}
