// Return only independently bounded timings for a single browser request. Source
// text, decoded size and HTTP body digests are not substitutes for any clock.
export function workerFinish({childEnd,parentEnd,requestStartUs,navigationUs,traceEnd,resource,documentOrigin,documentEnd,requestTiming,finishedBeforeSeal}){
  const valid=n=>typeof n==="number"&&Number.isFinite(n);
  if(![requestStartUs,navigationUs,traceEnd].every(valid)||requestStartUs<navigationUs||traceEnd<0||finishedBeforeSeal!==true)return null;
  const start=(requestStartUs-navigationUs)/1000;
  for(const n of [childEnd,parentEnd])if(n!==undefined&&(!valid(n)||n<requestStartUs||(n-navigationUs)/1000>traceEnd))return null;
  if(valid(childEnd)&&valid(parentEnd)&&Math.abs(childEnd-parentEnd)>2000)return null;
  if(valid(childEnd))return {ms:(childEnd-navigationUs)/1000,source:"child-loading-finished"};
  if(valid(parentEnd))return {ms:(parentEnd-navigationUs)/1000,source:"page-loading-finished"};
  const p=requestTiming,r=resource;
  if(!p||!r||![p.startTime,p.responseEnd,r.start,r.responseEnd,documentOrigin,documentEnd].every(valid)||
      p.startTime<=0||p.responseEnd<=0||r.start<0||r.responseEnd<r.start||r.responseEnd>documentEnd||
      r.responseEnd<=0||r.start<start-2||r.start>start+2||r.responseEnd<start||r.responseEnd>traceEnd)return null;
  // Clock readings must align at both ends; do not turn a resource-size or
  // source confirmation into a measured end. Chromium timestamps may round
  // to integral milliseconds when Playwright exposes the UTC epoch.
  const startOffset=p.startTime-documentOrigin, endOffset=startOffset+p.responseEnd;
  if(Math.abs(startOffset-r.start)>2||Math.abs(endOffset-r.responseEnd)>2)return null;
  return {ms:r.responseEnd,source:"original-request-finished+page-resource-timing"};
}

// The only input that can provide bytes is response.body() on the retained
// Playwright response itself. Never route, send, restart, or fetch a URL.
export async function retainedOriginalBody(request,response,expected,limit){
 if(!response||response.request()!==request || response.url()!==request.url() || request.method()!=="GET" ||
    !response.ok()||response.status()!==200||response.fromServiceWorker()||request.failure()||request.redirectedFrom()||request.redirectedTo()||
    !Buffer.isBuffer(expected)||!expected.length)return {status:"unavailable",rawBytes:null};
 try{
   const body=await limit(response.body());
   if(!Buffer.isBuffer(body)||!body.length)return {status:"unavailable",rawBytes:null};
   return {status:body.equals(expected)?"matched":"mismatch",rawBytes:body.length};
 }catch{return {status:"unavailable",rawBytes:null};}
}
