// A01 ordinary local synthetic worker instrumentation only. Raw protocol lines
// are transient; no headers, credentials, URLs, payload, stack or raw id leave
// this collector. This is not a product gate and never issues browser commands.
import { createHash } from "node:crypto";
export const sha256 = value => createHash("sha256").update(value).digest("hex");
const validID = v=>typeof v==="string"&&/^[A-Za-z0-9_.:-]{1,128}$/.test(v);
const id = v=>validID(v)?sha256(v):null;
const numeric = v=>typeof v==="number"&&Number.isFinite(v)&&v>=0;
const sha = v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const targetMethods=new Set(["Target.attachedToTarget","Target.detachedFromTarget","Target.targetInfoChanged"]);
const networkMethods=new Set(["Network.requestWillBeSent","Network.responseReceived","Network.loadingFinished","Network.loadingFailed","Network.requestServedFromCache"]);
const sendMethods=new Set(["Network.getResponseBody","Network.loadNetworkResource","Fetch.enable","Fetch.continueRequest","Fetch.fulfillRequest","Debugger.pause"]);
const maxBody=2*1024*1024;
const unique=(rows,fields)=>new Set(rows.map(r=>JSON.stringify(fields.map(k=>r[k]))));
function localURL(raw){
 const u=new URL(raw);
 if(u.protocol!=="http:"||u.hostname!=="127.0.0.1"||!u.port||u.username||u.password||u.search||u.hash||
    !/^\/(?:[A-Za-z0-9_.-]+\/)*[A-Za-z0-9_.-]*$/.test(u.pathname)||u.pathname.split("/").includes(".."))throw Error("not an owned loopback static fixture origin");
 return u;
}
export class PassiveWorkerProtocol {
 #workerURL; #documentURL; #limit; #events=0;
 #targets=new Map(); #sessions=new Map(); #requests=new Map(); #nav=[]; #pending=new Map();
 #overflow=false; #malformed=false; #unsafeCount=0; #rejectedKinds=0; #irrelevantTruncations=0; #seq=0; #source;
 constructor({workerURL,documentURL,sourceCommit,maxLineBytes=1024*1024}){
  const w=localURL(workerURL),d=localURL(documentURL);
  if(w.origin!==d.origin||w.href===d.href||!sha256||! /^[a-f0-9]{40}$/.test(sourceCommit??"")||
    !Number.isSafeInteger(maxLineBytes)||maxLineBytes<1024||maxLineBytes>4*1024*1024)throw Error("invalid local passive witness contract");
  this.#workerURL=w.href;this.#documentURL=d.href;this.#source=sourceCommit;this.#limit=maxLineBytes;
 }
 #kindURL(v){return v===this.#workerURL?"worker":v===this.#documentURL?"document":v==="about:blank"||v===""?"blank":"other";}
 #candidateId(raw){const x=id(raw);return x&&(this.#requests.has(x)||this.#targets.get(x)?.urlKind==="worker")?x:null;}
 #request(key){
  let r=this.#requests.get(key);
  if(!r){if(this.#requests.size>=8){this.#overflow=true;return null;}r={starts:[],responses:[],finishes:[],fails:0,caches:0,bodies:[],redirect:false};this.#requests.set(key,r);}
  return r;
 }
 #remember(row,value){if(row.length>=64){this.#overflow=true;return;}row.push({...value,seq:this.#seq});}
 #pendingKey(mode,session,num){return Number.isSafeInteger(num)&&num>0&&num<=100000000?mode+":"+session+":"+num:null;}
 #hasPendingNumber(n){return Number.isSafeInteger(n)&&[...this.#pending.keys()].some(k=>k.endsWith(":"+n));}
 observeNormalized(direction,msg){
  if(direction!=="send"&&direction!=="receive")throw Error("bad normalized direction");
  this.#dispatch(direction,msg,"flat",id(msg.sessionId));
 }
 #target(t){
  const key=id(t?.targetId);
  if(!key||!["page","worker"].includes(t?.type))return null;
  const k=this.#kindURL(t.url),existing=this.#targets.get(key);
  if(!existing){
   if(this.#targets.size>=128){this.#overflow=true;return null;}
   this.#targets.set(key,{type:t.type,urlKind:k,conflict:false});
  }else{
   if(existing.type!==t.type||existing.urlKind!=="blank"&&k!==existing.urlKind)existing.conflict=true;
   if(existing.urlKind==="blank")existing.urlKind=k;
  }
  return key;
 }
 #dispatch(direction,msg,mode,session){
  if(++this.#events>20000){this.#overflow=true;return;}this.#seq++;
  const m=msg?.method,p=msg?.params;
  if(direction==="send"&&sendMethods.has(m)){
   if(m!=="Network.getResponseBody"){
    this.#unsafeCount++;
    // Retain only presence of fixed classes, never command arguments, URLs, ids or response details.
    this.#rejectedKinds |= m==="Network.loadNetworkResource"?1:m==="Fetch.enable"?2:m==="Fetch.continueRequest"?4:m==="Fetch.fulfillRequest"?8:m==="Debugger.pause"?16:32;
    return;
   }
   const request=this.#candidateId(p?.requestId),key=this.#pendingKey(mode,session,msg.id);
   if(!request)return; // unrelated response reads are not evidence.
   if(!key||!session||this.#pending.has(key)||this.#pending.size>=64){this.#malformed=true;return;}
   this.#pending.set(key,{request,session,mode});return;
  }
  if(direction!=="receive")return;
  if(!m&&msg?.id!==undefined){
   const key=this.#pendingKey(mode,session,msg.id),call=key&&this.#pending.get(key);
   if(!call)return;
   this.#pending.delete(key);const r=this.#request(call.request);if(!r)return;
   const result=msg.result,body=result?.body;let digest=null,bytes=null;
   if(!msg.error&&typeof body==="string"&&body.length>0&&body.length<=maxBody*2&&typeof result.base64Encoded==="boolean"){
    const decoded=Buffer.from(body,result.base64Encoded?"base64":"utf8");
    if(decoded.length>0&&decoded.length<=maxBody&&(!result.base64Encoded||decoded.toString("base64")===body)){digest=sha256(decoded);bytes=decoded.length;}
   }
   this.#remember(r.bodies,{session:call.session,mode:call.mode,digest,bytes,failed:!digest});return;
  }
  if(m==="Target.attachedToTarget"){
   const key=this.#target(p?.targetInfo),s=id(p?.sessionId);
   if(!key||!s)return;
   if(this.#sessions.size>=128||this.#sessions.has(s)){this.#overflow=true;return;}
   this.#sessions.set(s,{target:key,parent:session,attach:this.#seq,detach:null});return;
  }
  if(m==="Target.targetInfoChanged"){this.#target(p?.targetInfo);return;}
  if(m==="Target.detachedFromTarget"){
   const s=id(p?.sessionId),row=this.#sessions.get(s);
   if(row){if(row.detach!==null)this.#malformed=true;row.detach=this.#seq;}
   return;
  }
  if(!networkMethods.has(m)||!p)return;
  const key=id(p.requestId);
  if(!key||!session)return;
  if(m==="Network.requestWillBeSent"){
   const kind=this.#kindURL(p.request?.url),redirect=!!p.redirectResponse;
   if(kind==="document"){
    this.#remember(this.#nav,{session,key,timeUs:numeric(p.timestamp)?p.timestamp*1e6:null,clean:p.request?.method==="GET"&&!redirect});
    return;
   }
   if(kind!=="worker"){if(this.#requests.has(key))this.#requests.get(key).redirect=true;return;}
   const r=this.#request(key);if(!r)return;
   if(redirect||p.request?.method!=="GET")r.redirect=true;
   this.#remember(r.starts,{session,mode,timeUs:numeric(p.timestamp)?p.timestamp*1e6:null,methodGET:p.request?.method==="GET",redirect});return;
  }
  if(m==="Network.responseReceived"&&this.#kindURL(p.response?.url)==="worker")this.#request(key);
  const r=this.#requests.get(key);if(!r)return;
  if(m==="Network.responseReceived"){
   this.#remember(r.responses,{session,mode,timeUs:numeric(p.timestamp)?p.timestamp*1e6:null,status:Number.isSafeInteger(p.response?.status)?p.response.status:null,match:this.#kindURL(p.response?.url)==="worker",cached:!!(p.response?.fromDiskCache||p.response?.fromServiceWorker||p.response?.fromPrefetchCache)});return;
  }
  if(m==="Network.loadingFinished"){
   this.#remember(r.finishes,{session,mode,timeUs:numeric(p.timestamp)?p.timestamp*1e6:null,encoded:numeric(p.encodedDataLength)?p.encodedDataLength:null});return;
  }
  if(m==="Network.loadingFailed")r.fails++;
  if(m==="Network.requestServedFromCache")r.caches++;
 }
 summary(expected){
  const base={sourceCommit:this.#source,nativeChildFinishExact:false,retainedBodyExact:false,canConsiderOriginalGate:false,overflow:this.#overflow,malformed:this.#malformed,unsafeProtocolCommands:this.#unsafeCount,rejectedProtocolKinds:this.#rejectedKinds,pendingBodyReply:this.#pending.size!==0,irrelevantTruncations:this.#irrelevantTruncations};
  const reject=reason=>({...base,reason});
  if(this.#overflow||this.#malformed||this.#unsafeCount||this.#pending.size)return reject("incomplete-or-unsafe-protocol");
  if(!expected||!sha(expected.requestIdHash)||!sha(expected.expectedBodySha256)||
    ![expected.navigationUs,expected.requestStartUs,expected.traceEndMs,expected.expectedBodyBytes].every(numeric)||
    expected.requestStartUs<expected.navigationUs||expected.expectedBodyBytes<=0)return reject("missing-original-contract");
  const key=expected.requestIdHash,r=this.#requests.get(key),target=this.#targets.get(key);
  if(this.#requests.size!==1||!r||!target||target.type!=="worker"||target.urlKind!=="worker"||target.conflict)return reject("missing-unique-original-worker-target");
  if(r.redirect||r.caches||r.fails||!r.starts.length||!r.responses.length)return reject("redirect-cache-failure-or-no-origin");
  const nav=this.#nav.filter(n=>n.clean&&n.timeUs===expected.navigationUs);
  if(!nav.length||this.#nav.some(n=>!n.clean||n.timeUs!==expected.navigationUs)||unique(nav,["key"]).size!==1)return reject("ambiguous-original-navigation");
  const pageSessions=new Set(nav.map(n=>n.session));
  const workerSessions=new Set([...this.#sessions].filter(([,s])=>s.target===key&&pageSessions.has(s.parent)).map(([session])=>session));
  if(!workerSessions.size)return reject("unbound-worker-parent-session");
  if(r.starts.some(x=>!pageSessions.has(x.session)||!x.methodGET||x.redirect||x.timeUs!==expected.requestStartUs))return reject("ambiguous-original-send");
  if(r.responses.some(x=>!(workerSessions.has(x.session)||pageSessions.has(x.session))||x.status!==200||!x.match||x.cached||!numeric(x.timeUs)||x.timeUs<expected.requestStartUs)||
    unique(r.responses,["status","timeUs"]).size!==1)return reject("ambiguous-original-response");
  const children=r.finishes.filter(x=>workerSessions.has(x.session));
  if(!children.length||children.some(x=>!numeric(x.timeUs)||x.timeUs<expected.requestStartUs||!numeric(x.encoded)||x.encoded<=0||
    (x.timeUs-expected.navigationUs)/1000>expected.traceEndMs||
    (this.#sessions.get(x.session)?.detach??Infinity)<x.seq)||
    unique(children,["timeUs","encoded"]).size!==1)return reject("missing-exact-native-child-finish");
  const finish=children[0];
  if(r.finishes.some(x=>!(workerSessions.has(x.session)||pageSessions.has(x.session))||x.timeUs!==finish.timeUs||x.encoded!==finish.encoded)||
    r.responses.some(x=>x.timeUs>finish.timeUs))return reject("conflicting-finish-or-clock");
  base.nativeChildFinishExact=true;base.startUs=expected.requestStartUs;base.finishUs=finish.timeUs;base.finishNavMs=(finish.timeUs-expected.navigationUs)/1000;base.encodedBytes=finish.encoded;base.requestIdHash=key;
  const bodies=r.bodies.filter(x=>!x.failed&&workerSessions.has(x.session));
  if(!bodies.length||r.bodies.some(x=>!x.failed&&(!workerSessions.has(x.session)||x.digest!==expected.expectedBodySha256||x.bytes!==expected.expectedBodyBytes)))
    return reject("retained-original-worker-body-unavailable-or-conflicting");
  base.retainedBodyExact=true;base.bodySha256=expected.expectedBodySha256;base.bodyBytes=expected.expectedBodyBytes;
  // This collector never supplies a product metric; remaining original
  // driver witnesses (source, alive, sealed, exact response) are independent.
  base.canConsiderOriginalGate=expected.originalIdentity===true&&expected.finishedBeforeSeal===true&&expected.workerAliveAtSeal===true&&expected.sourceObserved===true&&expected.retainedAfterSeal===true;
  return {...base,reason:base.canConsiderOriginalGate?"native-child-clock-and-body-exact; independent original gates still required":"other-original-gate-unverified"};
 }
}
