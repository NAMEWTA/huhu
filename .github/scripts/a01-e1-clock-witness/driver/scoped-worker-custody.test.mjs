import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {createScopedCollector} from "./scoped-worker-custody.mjs";
import {ownedLinuxMemory} from "./owned-linux-memory.mjs";
const origin="http://127.0.0.1:31017", doc=origin+"/notes/A01Probe.md",workerURL=origin+"/assets/fixture.js",body="postMessage(1)",H=b=>createHash("sha256").update(b).digest("hex"),hash=H(body);
function fixture(opts={}){
 const c=createScopedCollector({origin,documentName:"A01Probe.md",workerURL,bodyHash:hash,bodySize:body.length}),logger=c.logger,k="rid",kid=opts.wrongTarget?"other":k,p="page",w="worker",req=(method,params,sessionId)=>({method,params,sessionId});
 const send=(msg,d="receive")=>{if(logger.isEnabled("protocol","verbose"))logger.log("protocol","verbose",(d==="send"?"SEND ► ":"◀ RECV ")+JSON.stringify(msg),[],{});};
 const safe="ordinary-fixture-header-marker", data={Authorization:safe,Cookie:safe};
 assert.equal(logger.isEnabled("protocol","verbose"),false);send(req("Network.requestWillBeSent",{requestId:"setup",request:{url:doc},timestamp:0},p));
 c.arm();send(req("Network.requestWillBeSent",{requestId:"nav",request:{url:doc,method:"GET",headers:data},timestamp:1},p));
 send(req("Target.attachedToTarget",{sessionId:w,targetInfo:{targetId:kid,type:"worker",url:workerURL}},p));
 send(req("Network.requestWillBeSent",{requestId:k,request:{url:workerURL,method:"GET",headers:data},timestamp:1.01},p));
 send(req("Network.responseReceived",{requestId:k,response:{url:workerURL,status:200,fromDiskCache:!!opts.cache,headers:data},timestamp:1.02},w));
 if(opts.unsafe)send({id:3302,method:"Fetch.enable",params:{},sessionId:w},"send");
 for(const [i,method]of(opts.commands??[]).entries())send({id:3400+i,method,params:{diagnosticMarker:safe},sessionId:w},"send");
 if(opts.malformed)logger.log("protocol","verbose",'◀ RECV {"method":"Network.loadingFinished","params":',[],{});
 const finish=()=>send(req("Network.loadingFinished",{requestId:k,timestamp:opts.unbound?2:1.03,encodedDataLength:body.length+90},opts.pageOnly?p:w));
 if(!opts.late&&!opts.missing)finish();
 const read=()=>{send({id:3301,method:"Network.getResponseBody",params:{requestId:k},sessionId:w},"send");if(!opts.pending)send({id:3301,result:{body:opts.wrongBody?"wrong":body,base64Encoded:false},sessionId:opts.wrongSession?p:w});};
 if(opts.earlyRead)read();
 c.seal();
 if(opts.late)finish();
 if(!opts.earlyRead&&!opts.noBody)read();
 const z=c.summarize({requestIdHash:H(k),expectedBodySha256:hash,expectedBodyBytes:body.length,navigationUs:1000000,requestStartUs:1010000,traceEndMs:100,sourceObserved:!opts.noSource,originalIdentity:!opts.noIdentity,workerAliveAtSeal:true,retainedAfterSeal:true,finishedBeforeSeal:true});
 assert.equal(logger.isEnabled("protocol","verbose"),false);assert(!JSON.stringify(z).includes(safe));assert(!JSON.stringify(z).includes(origin));assert(!JSON.stringify(z).includes(body));return z;
}
test("owned browser sink admits only an exact native child finish and independently bound retained bytes",()=>{const z=fixture();assert(z.nativeChildFinishExact&&z.retainedBodyExact&&z.canConsiderOriginalGate);assert.equal(z.finishUs,1030000);assert.equal(z.finishNavMs,30);assert.equal(z.requestIdHash,H("rid"));assert.equal(z.bodySha256,hash);});
test("missing or page-only native finish does not supply a worker clock",()=>{for(const o of [{missing:true},{pageOnly:true}])assert(!fixture(o).nativeChildFinishExact);});
test("a finish after sealing or outside the original window does not qualify",()=>{for(const o of [{late:true},{unbound:true}])assert(!fixture(o).canConsiderOriginalGate);});
test("a cached or unrelated original worker identity is not used",()=>{for(const o of [{cache:true},{wrongTarget:true}])assert(!fixture(o).canConsiderOriginalGate);});
test("an unavailable body or other session cannot substantiate retained bytes",()=>{for(const o of [{noBody:true},{wrongSession:true},{wrongBody:true},{pending:true}])assert(!fixture(o).canConsiderOriginalGate);});
test("a matched body first read before sealing does not replace the post-window original",()=>{const z=fixture({earlyRead:true});assert(z.nativeChildFinishExact);assert(!z.canConsiderOriginalGate);});
test("changed original identity or absent source remains independently red",()=>{for(const o of [{noSource:true},{noIdentity:true}])assert(!fixture(o).canConsiderOriginalGate);});
test("unsafe transport or malformed observation remains visibly incomplete",()=>{for(const o of [{unsafe:true},{malformed:true}])assert(!fixture(o).canConsiderOriginalGate);});
test("scope and original size bindings are required independently",()=>{assert.throws(()=>createScopedCollector({origin,documentName:"wrong",workerURL,bodyHash:hash,bodySize:body.length}));const c=createScopedCollector({origin,documentName:"A01Probe.md",workerURL,bodyHash:hash,bodySize:body.length});c.arm();c.seal();assert.throws(()=>c.summarize({expectedBodySha256:hash,expectedBodyBytes:body.length+1}));});
function memFixture({changed=false,exited=false}={}){
 const log=[],root=101,child=103;let visits=0;const rel=(p,x)=>"/proc/"+p+"/"+x;
 const st=(p,pp,b)=>p+" (fixture) S "+pp+" "+Array(17).fill("0").join(" ")+" "+b+" 0 0 0";
 const io={testOnly:true,list(p){log.push(p);if(p===rel(101,"task"))return ["101"];if(p===rel(103,"task"))return ["103"];throw Error("not-owned");},read(p){log.push(p);if(p===rel(101,"stat"))return st(101,90,"5");if(p===rel(103,"stat"))return st(103,changed&&++visits>1?99:101,"10");if(p.endsWith("/status"))return "State:\tS (sleeping)\nVmRSS:\t30 kB\n";if(p===rel(101,"task/101/children"))return "103";if(p===rel(103,"task/103/children"))return "";throw Error("not-owned");}};
 const roots=[{proc:{pid:root,exitCode:exited?0:null,signalCode:null}}];return {run:()=>ownedLinuxMemory(roots,io),log};
}
test("memory read traverses just the live synthetic root and listed child",()=>{const {run,log}=memFixture();assert.deepEqual(run(),{processes:2,rssBytes:61440});assert(log.every(s=>/^\/proc\/(?:101|103)\/(?:stat|status|task(?:\/(?:101|103)\/children)?)$/u.test(s)));});
test("a changed parent or dead original handle does not count as owned memory",()=>{assert.throws(()=>memFixture({changed:true}).run());assert.throws(()=>memFixture({exited:true}).run());});

test("five fixed transport categories never qualify an otherwise exact worker or retain any command details",()=>{
 const pairs=[["Network.loadNetworkResource","newLoadRequested"],["Fetch.enable","requestInterceptEnabled"],["Fetch.continueRequest","interceptedRequestContinued"],["Fetch.fulfillRequest","responseSubstitutionRequested"],["Debugger.pause","debuggerPauseRequested"]];
 for(const [method,key] of pairs){
  const r=fixture({commands:[method,method]});
  assert.equal(r.reason,"incomplete-or-unsafe-protocol");assert.equal(r.canConsiderOriginalGate,false);assert.equal(r.nativeChildFinishExact,false);assert.equal(r.retainedBodyExact,false);
  assert.deepEqual(Object.entries(r.diagnosticCauses).filter(([,v])=>v).map(([k])=>k),[key]);assert(!JSON.stringify(r).includes(method));
 }
 const r=fixture({commands:pairs.map(([s])=>s)});assert.equal(Object.values(r.diagnosticCauses).filter(Boolean).length,5);assert(!r.canConsiderOriginalGate);
});
test("the diagnostic flags neither resurrect an invalid observation nor suppress an exact passive positive",()=>{
 const ok=fixture();assert.equal(ok.canConsiderOriginalGate,true);assert.deepEqual(Object.values(ok.diagnosticCauses),Array(8+1).fill(false));
 const late=fixture({late:true});assert.equal(late.canConsiderOriginalGate,false);assert.equal(late.lateFinish,true);
 const bad=fixture({malformed:true});assert.equal(bad.canConsiderOriginalGate,false);assert.equal(bad.parsedWithoutError,false);
 const pending=fixture({pending:true});assert.equal(pending.canConsiderOriginalGate,false);assert.equal(pending.diagnosticCauses.innerPendingBody,true);
});
