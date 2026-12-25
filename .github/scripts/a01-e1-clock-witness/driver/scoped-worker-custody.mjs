// Historical A01, disposable Web Notes only. This is a passive, per-BrowserServer
// sink. It has no browser connection and cannot issue a command. No raw protocol
// message, URL, header or response content is logged, returned, or retained.
import { createHash } from "node:crypto";
import { lstatSync, readFileSync, readdirSync, realpathSync } from "node:fs";
import path from "node:path";
import { PassiveWorkerProtocol } from "./passive-worker-protocol.mjs";
const source="81ed9dc1d9374d785c8d5ae99cd5cb6b9af5c0e1";
const expectedSha="c6a21aece922562d3c3b25fc652be0056862cfc04c5de92cda4f45629f16cbd6",expectedSize=179;
const H=b=>createHash("sha256").update(b).digest("hex");
const allow=new Set(["Target.attachedToTarget","Target.detachedFromTarget","Target.targetInfoChanged","Network.requestWillBeSent","Network.responseReceived","Network.loadingFinished","Network.loadingFailed","Network.requestServedFromCache","Network.getResponseBody","Network.loadNetworkResource","Fetch.enable","Fetch.continueRequest","Fetch.fulfillRequest","Debugger.pause"]);
const bad=new Set(["Network.loadNetworkResource","Fetch.enable","Fetch.continueRequest","Fetch.fulfillRequest","Debugger.pause"]);
// JSON.stringify supplies canonical JSON. Structural indexing skips all member
// values without decoding their contents unless requested explicitly below.
const space=(s,i)=>{while(i<s.length&&/\s/u.test(s[i]))i++;return i;};
function skipString(s,i){if(s[i]!=='"')throw 0;for(i++;i<s.length;i++){if(s[i]==="\\"){i++;continue;}if(s[i]==='"')return i+1;}throw 0;}
function skipValue(s,i,depth=0){
 if(depth>32||i>=s.length)throw 0;
 if(s[i]==='"')return skipString(s,i);
 if(s[i]==='{'||s[i]==='['){
  const end=s[i]==='{'?'}':']';let p=space(s,i+1);
  if(s[p]===end)return p+1;
  while(p<s.length){if(end==='}'){p=space(s,skipString(s,p));if(s[p++]!==':')throw 0;p=space(s,p);}
   p=space(s,skipValue(s,p,depth+1));if(s[p]===end)return p+1;if(s[p++]!==',')throw 0;p=space(s,p);}
  throw 0;
 }
 let j=i;while(j<s.length&&!/[\s,\]}]/u.test(s[j]))j++;
 if(j===i)throw 0;return j;
}
function field(s,r,key){
 if(!r||s[r[0]]!=='{')return;
 let i=space(s,r[0]+1),v;
 while(i<r[1]&&s[i]!=='}'){
  const ks=i,ke=skipString(s,i);
  i=space(s,ke);if(s[i++]!==':')throw 0;i=space(s,i);
  const j=skipValue(s,i);
  if(ke-ks===key.length+2&&s.startsWith('"'+key+'"',ks)){if(v)throw 0;v=[i,j];}
  i=space(s,j);if(s[i]==='}')break;if(s[i++]!==',')throw 0;i=space(s,i);
 }
 return v;
}
function value(s,r,key,cap=150){const b=field(s,r,key);if(!b||b[1]-b[0]>cap)return;const c=s[b[0]];if(c==='{'||c==='[')return;return JSON.parse(s.slice(...b));}
const numeric=v=>typeof v==="number"&&Number.isFinite(v)&&v>=0;
const validID=v=>typeof v==="string"&&/^[A-Za-z0-9_.:-]{1,128}$/u.test(v);
function prefilter(text){
 if(typeof text!=="string")return;
 const off=text.startsWith("SEND ► ")?7:text.startsWith("◀ RECV ")?7:0;
 if(!off)return;
 const head=text.slice(off,off+220);
 const method=/^\{(?:\s*"id"\s*:\s*\d+\s*,)?\s*"method"\s*:\s*"([A-Za-z.]+)"/u.exec(head)?.[1];
 const number=/^\{\s*"id"\s*:\s*(\d+)/u.exec(head);
 return {off,direction:text.startsWith("SEND")?"send":"receive",method,number:number?Number(number[1]):null};
}
export function pinnedWorkerURL(webDir,origin) {
 const u=new URL(origin);if(u.protocol!=="http:"||u.hostname!=="127.0.0.1"||!u.port||u.origin!==origin)throw Error("not-owned-loopback");
 const base=realpathSync.native(webDir);if(base!==path.resolve(webDir))throw Error("noncanonical-build");
 const start=path.join(base,"assets");if(!lstatSync(start).isDirectory()||realpathSync.native(start)!==start)throw Error("noncanonical-assets");
 let n=0;const found=[];
 function walk(dir,depth){if(depth>4)throw Error("build-depth");
  for(const e of readdirSync(dir,{withFileTypes:true})){
   if(++n>20000)throw Error("build-file-count");
   const f=path.join(dir,e.name);if(!/^[A-Za-z0-9_.-]+$/u.test(e.name)||e.isSymbolicLink())continue;
   if(e.isDirectory()){walk(f,depth+1);continue;}
   if(!e.isFile()||!/\.m?js$/u.test(e.name))continue;
   const st=lstatSync(f);if(st.isFile()&&st.size===expectedSize&&realpathSync.native(f)===f&&H(readFileSync(f))===expectedSha)found.push(path.relative(base,f).split(path.sep).join("/"));
  }
 }
 walk(start,0);if(found.length!==1)throw Error("unique-179-byte-worker-not-found");
 return new URL(found[0],u).href;
}
export function createCustody({origin,webDir,documentName}){
 if(documentName!=="A01Probe.md")throw Error("wrong-calibration");
 return createScopedCollector({origin,documentName,workerURL:pinnedWorkerURL(webDir,origin),bodyHash:expectedSha,bodySize:expectedSize});
}
export function createScopedCollector({origin,documentName,workerURL,bodyHash,bodySize}){
 const sourceCommit=source;
 if(documentName!=="A01Probe.md"||!/^[0-9a-f]{64}$/u.test(bodyHash??"")||!Number.isSafeInteger(bodySize)||bodySize<1||bodySize>16384)throw Error("wrong-calibration");
 const u=new URL(origin);if(u.protocol!=="http:"||u.hostname!=="127.0.0.1"||!u.port||u.origin!==origin)throw Error("not-owned-loopback");
 const w=workerURL,doc=new URL("/notes/"+documentName,u).href;
 if(new URL(w).origin!==origin)throw Error("wrong-origin");
 const fold=new PassiveWorkerProtocol({workerURL:w,documentURL:doc,sourceCommit});
 let state="setup",badParse=false,late=false,seenBounded=0,finishBeforeSeal=0,afterSealBodyRequested=0,replies=0;
 const pending=new Map(),known=new Set();
 const relevantURL=v=>v===w||v===doc?v:(v===""||v==="about:blank"?v:"other");
 const emit=(direction,msg)=>fold.observeNormalized(direction,msg);
 function onMessage(text){
  const f=prefilter(text);if(!f||f.method&&!allow.has(f.method)||!f.method&&!(f.number&&pending.has(f.number)))return;
  if(text.length>2*1024*1024){badParse=true;return;}
  const whole=[f.off,text.length],sid=value(text,whole,"sessionId"),p=field(text,whole,"params");
  if(f.method!==undefined&&value(text,whole,"method")!==f.method){badParse=true;return;}
  const head={...(validID(sid)?{sessionId:sid}:{}),...(f.number!==null?{id:f.number}:{}),...(f.method?{method:f.method}:{})};
  const send=p=>emit(f.direction,{...head,params:p});
  const m=f.method;
  if(!m){
   if(f.direction!=="receive"||pending.get(f.number)?.session!==H(sid??""))return;
   const call=pending.get(f.number);pending.delete(f.number);
   const r=field(text,whole,"result");
   const b=value(text,r,"body",bodySize*8+2),enc=value(text,r,"base64Encoded",6);
   if(field(text,whole,"error")||typeof b!=="string"||typeof enc!=="boolean"){emit("receive",{...head,error:true});return;}
   if(call.afterSeal)replies++;emit("receive",{...head,result:{body:b,base64Encoded:enc}});return;
  }
  if(bad.has(m)){if(f.direction==="send")send({});return;}
  if(m==="Target.attachedToTarget"||m==="Target.targetInfoChanged"){
   if(f.direction!=="receive")return;
   const t=field(text,p,"targetInfo"),type=value(text,t,"type"),tid=value(text,t,"targetId"),ss=value(text,p,"sessionId");
   if(!validID(tid)||!["page","worker"].includes(type))return;
   const url=relevantURL(value(text,t,"url",2048));
   if(type==="worker"&&url===w){if(known.size>8){badParse=true;return;}known.add(H(tid));}
   send({...(validID(ss)?{sessionId:ss}:{}),targetInfo:{type,targetId:tid,url}});return;
  }
  if(m==="Target.detachedFromTarget"){if(f.direction==="receive")send({sessionId:value(text,p,"sessionId")});return;}
  const rid=value(text,p,"requestId");if(!validID(rid)||!validID(sid))return;
  const key=H(rid);
  if(m==="Network.getResponseBody"){
   if(f.direction!=="send"||!known.has(key)||!Number.isSafeInteger(f.number)||f.number<=0)return;
   if(pending.has(f.number)||pending.size>=16){badParse=true;return;}
   if(state==="sealed")afterSealBodyRequested++;
   pending.set(f.number,{session:H(sid),afterSeal:state==="sealed"});send({requestId:rid});return;
  }
  if(f.direction!=="receive")return;
  const ts=value(text,p,"timestamp");
  if(m==="Network.requestWillBeSent"){
   const rr=field(text,p,"request"),url=relevantURL(value(text,rr,"url",2048));if(url!==doc&&url!==w&&!known.has(key))return;
   if(url===w){if(known.size>8){badParse=true;return;}known.add(key);}
   send({requestId:rid,timestamp:ts,redirectResponse:!!field(text,p,"redirectResponse"),request:{url,method:value(text,rr,"method",10)==="GET"?"GET":"other"}});return;
  }
  if(!known.has(key))return;
  if(m==="Network.responseReceived"){
   const r=field(text,p,"response");send({requestId:rid,timestamp:ts,response:{url:relevantURL(value(text,r,"url",2048)),status:value(text,r,"status"),fromDiskCache:value(text,r,"fromDiskCache")===true,fromServiceWorker:value(text,r,"fromServiceWorker")===true,fromPrefetchCache:value(text,r,"fromPrefetchCache")===true}});return;
  }
  if(m==="Network.loadingFinished"){
   if(state==="sealed"){late=true;return;}finishBeforeSeal++;
   send({requestId:rid,timestamp:ts,encodedDataLength:value(text,p,"encodedDataLength")});return;
  }
  if(m==="Network.loadingFailed"||m==="Network.requestServedFromCache")send({requestId:rid});
 }
 return {
  logger:{
   isEnabled:(name,severity)=>name==="protocol"&&severity==="verbose"&&(state==="armed"||state==="sealed"),
   log(name,severity,message){if(name!=="protocol"||severity!=="verbose"||!(state==="armed"||state==="sealed"))return;
    const preview=prefilter(message);if(!preview||preview.method&&!allow.has(preview.method)||!preview.method&&!(preview.number&&pending.has(preview.number)))return;
    if(++seenBounded>20000){badParse=true;return;}
    try{onMessage(message);}catch{badParse=true;}
   }
  },
  arm(){if(state!=="setup")throw Error("invalid-arm");state="armed";},
  seal(){if(state!=="armed")throw Error("invalid-seal");state="sealed";},
  summarize(expected){
   if(state!=="sealed")throw Error("unsealed");state="closed";
   if(expected?.expectedBodySha256!==bodyHash||expected?.expectedBodyBytes!==bodySize)throw Error("independent-body-binding-mismatch");
   const result=fold.summary({...expected,retainedAfterSeal:expected?.retainedAfterSeal===true&&afterSealBodyRequested>0&&replies>0});
   const complete=!badParse&&!late&&finishBeforeSeal>0&&!pending.size;
   const mask=result.rejectedProtocolKinds;
   const causes={innerOverflow:result.overflow===true,innerMalformed:result.malformed===true,innerPendingBody:result.pendingBodyReply===true,
    newLoadRequested:Boolean(mask&1),requestInterceptEnabled:Boolean(mask&2),interceptedRequestContinued:Boolean(mask&4),responseSubstitutionRequested:Boolean(mask&8),debuggerPauseRequested:Boolean(mask&16),unknownRejectedClass:Boolean(mask&32)};
   return {schema:1,sourceCommit,diagnosticCauses:causes,quality:"native-source diagnostic only; no change to original gate",nativeChildFinishExact:complete&&result.nativeChildFinishExact===true, retainedBodyExact:complete&&result.retainedBodyExact===true,canConsiderOriginalGate:complete&&result.canConsiderOriginalGate===true, parsedWithoutError:!badParse,lateFinish:late,finishBeforeSeal,afterSealBodyRequested,matchedReplyCount:replies,pending:pending.size,reason:complete?result.reason:"incomplete-scoped-observation",...(complete&&result.nativeChildFinishExact?{requestIdHash:result.requestIdHash,startUs:result.startUs,finishUs:result.finishUs,finishNavMs:result.finishNavMs,encodedBytes:result.encodedBytes}:{}),...(complete&&result.retainedBodyExact?{bodyBytes:result.bodyBytes,bodySha256:result.bodySha256}:{})};
  },
  close(){state="closed";pending.clear();known.clear();}
 };
}
