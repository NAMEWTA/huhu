// Publish only test-fixture totals, known stages, booleans, measured numbers and file hashes.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
const hash=(v)=>crypto.createHash("sha256").update(v).digest("hex");
const finite=(n)=>typeof n==="number"&&Number.isFinite(n)&&n>=0;
const hex=(v)=>typeof v==="string"&&/^[0-9a-f]{64}$/.test(v)?v:null;
const safe=(v,allowed)=>allowed.includes(v)?v:null;
const num=(n)=>finite(n)?n:null;
const bucket=(msg)=> typeof msg!=="string"?null :
 /timeout|deadline/.test(msg)?"deadline":/worker|body|scope|timing|asset|trace|document|font|entry|projection|build/.test(msg)?"asset/proof":
 /version|save|readback|receipt|input|editor|key-|key$|duration|window|route/.test(msg)?"editor/proof":
 /cleanup|scratch|tree|root|listener|resource|memory|OOM|floor/.test(msg)?"resources/cleanup":
 /fixture|seed|index|notes-|task-/.test(msg)?"fixture/precondition":"other";
const exactReason = new Set(["incomplete-loaded-assets","document-body-unproven","noto-loaded-face-unproven","notes-postcheck-failed",
  "missing-entry-parse-trace","dirty-or-stale-build","checkout-or-build-changed","runtime-health","engine-identity","editor-entry-unproven",
  "unconfirmed-document","legacy-window-not-met","input-not-applied","saved-text-or-version","editor-title-timeout","unexpected-save",
  "save-result","save-input","save-readback","duplicate-save","missing-web-build","deadline-cleanup-or-network-boundary","not-reached",
  "permission","deadline","resource-floor","worker-process","setup","timeout","unexpected-error","unavailable","browser-exit-code"]);
function failure(reason){return exactReason.has(reason)?reason:bucket(reason);}
function read(file,max=48*1024*1024){
 const s=fs.lstatSync(file);if(!s.isFile()||fs.realpathSync.native(file)!==file||s.size>max)throw Error("report not a fresh regular file");
 return fs.readFileSync(file);
}
function runDir(dir,matches){const names=fs.readdirSync(dir).filter(x=>matches.test(x));
 if(names.length!==1)throw Error("exact single result not present");
 const dest=path.join(dir,names[0]);if(!fs.lstatSync(dest).isDirectory()||fs.realpathSync.native(dest)!==dest)throw Error("result root differs");return dest;
}
export function instrument(stage,log,code){
 const raw=read(log,4*1024*1024).toString("utf8");
 const inventories={
  "instrument-custody":["owned browser sink admits only an exact native child finish and independently bound retained bytes","missing or page-only native finish does not supply a worker clock","a finish after sealing or outside the original window does not qualify","a cached or unrelated original worker identity is not used","an unavailable body or other session cannot substantiate retained bytes","a matched body first read before sealing does not replace the post-window original","changed original identity or absent source remains independently red","unsafe transport or malformed observation remains visibly incomplete","scope and original size bindings are required independently","memory read traverses just the live synthetic root and listed child","a changed parent or dead original handle does not count as owned memory","five fixed transport categories never qualify an otherwise exact worker or retain any command details","the diagnostic flags neither resurrect an invalid observation nor suppress an exact passive positive"],
  "instrument-renderer":[
   "legacy Vite index and physical bytes have no projection ownership",
   "Web projection reads real web.html, validates SHA and does not infer plugin ownership from host sharing"
  ],
  "instrument-worker":[
   "an original completed worker does not require a duplicate child-clock event",
   "only one real original response can supply matching or mismatching bytes"
  ],
  "instrument-clock":[
   "exact original trace finishTime is not the trace event receipt or a zero-duration resource",
   "trace event without real resource finish time cannot claim native completion",
   "a different original request id, duplicate trace events, mismatching bytes or conflicting real clocks are unqualified"
  ]
 };
 const names=inventories[stage.name];if(!names)throw Error("unexpected instrument inventory");
 const lines=raw.split(/\r?\n/);
 const expectedCounts={tests:names.length,suites:0,pass:names.length,fail:0,cancelled:0,skipped:0,todo:0};
 const counts=Object.fromEntries(Object.keys(expectedCounts).map(k=>[k,[]]));
 const seen=names.map(()=>false);
 let version=0, cursor=0, pending=null, plan=0, duration=0, valid=true;
 for(const line of lines){
   if(line==="")continue;
   // Node 24's nested YAML timing/details are indented; they do not create a
   // top-level case/result or summary. The fixed stages are flat test files.
   if(/^[ \t]/.test(line)){
     if(/^[ \t]+(?:# Subtest:|(?:not )?ok \d+ - |\d+\.\.\d+)/.test(line))valid=false;
     continue;
   }
   if(line==="TAP version 13"){
     if(version!==0||cursor!==0||pending!==null||plan!==0)valid=false;
     version++;continue;
   }
   const header=/^# Subtest: (.+)$/.exec(line);
   if(header){
     if(version!==1||plan!==0||pending!==null||cursor>=names.length||header[1]!==names[cursor])valid=false;
     pending=header[1];continue;
   }
   const result=/^ok ([1-9]\d*) - (.+)$/.exec(line);
   if(result){
     if(version!==1||plan!==0||cursor>=names.length||pending===null||
        Number(result[1])!==cursor+1||result[2]!==names[cursor]||pending!==result[2]||seen[cursor])valid=false;
     else seen[cursor]=true;
     cursor++;pending=null;continue;
   }
   const planLine=/^1\.\.([1-9]\d*)$/.exec(line);
   if(planLine){
     if(version!==1||plan!==0||cursor!==names.length||pending!==null||Number(planLine[1])!==names.length)valid=false;
     plan++;continue;
   }
   const total=/^# (tests|suites|pass|fail|cancelled|skipped|todo) (0|[1-9]\d*)$/.exec(line);
   if(total){
     if(plan!==1||duration!==0||counts[total[1]].length!==0)valid=false;
     counts[total[1]].push(Number(total[2]));continue;
   }
   const elapsed=/^# duration_ms (\d+(?:\.\d+)?)$/.exec(line);
   if(elapsed){
     if(plan!==1||duration!==0||!Number.isFinite(Number(elapsed[1]))||
        Object.values(counts).some(list=>list.length!==1))valid=false;
     duration++;continue;
   }
   // Unexpected top-level registration/outcome/directive or malformed total.
   valid=false;
 }
 const count=k=>counts[k].length===1?counts[k][0]:null;
 const ok=code===0&&valid&&version===1&&plan===1&&duration===1&&cursor===names.length&&pending===null&&
   seen.every(Boolean)&&Object.entries(expectedCounts).every(([key,value])=>count(key)===value);
 return {ok,inventory:seen,count:count("tests"),passed:count("pass"),failed:count("fail"),skipped:count("skipped"),scope:"calibration only; not a real product measurement"};
}
const bool=v=>typeof v==="boolean"?v:null;
const clocks=["child-loading-finished","page-loading-finished","original-request-finished+page-resource-timing"];
const resultStates=["matched","mismatch","unavailable"];
const clockValue=x=>typeof x==="number"&&Number.isFinite(x)?x:null;
const clockFields=(v,ks)=>v&&typeof v==="object"?Object.fromEntries(ks.map(k=>[k,clockValue(v[k])])):null;
const requestClockFields=["startTime","domainLookupStart","domainLookupEnd","connectStart","secureConnectionStart","connectEnd","requestStart","responseStart","responseEnd"];
const resourceClockFields=["start","responseStart","responseEnd","duration","transfer","decoded","encoded","rtStatus"];
function scopedNativeReceipt(o) {
 const x=o?.nativeCustody;if(x?.schema!==1||x.sourceCommit!=="81ed9dc1d9374d785c8d5ae99cd5cb6b9af5c0e1")return null;
 const allowedCauses=["innerOverflow","innerMalformed","innerPendingBody","newLoadRequested","requestInterceptEnabled","interceptedRequestContinued","responseSubstitutionRequested","debuggerPauseRequested","unknownRejectedClass"];
 const core={schema:1,diagnosticCauses:(x.diagnosticCauses&&typeof x.diagnosticCauses==="object")?Object.fromEntries(allowedCauses.map(k=>[k,bool(x.diagnosticCauses[k])])):null,pinnedProduct:x.sourceCommit,diagnosticOnly:true,
   reason:safe(x.reason,["incomplete-or-unsafe-protocol","missing-original-contract","missing-unique-original-worker-target","redirect-cache-failure-or-no-origin","ambiguous-original-navigation","unbound-worker-parent-session","ambiguous-original-send","ambiguous-original-response","missing-exact-native-child-finish","conflicting-finish-or-clock","retained-original-worker-body-unavailable-or-conflicting","other-original-gate-unverified","incomplete-scoped-observation","native-child-clock-and-body-exact; independent original gates still required"]),
   ...Object.fromEntries(["nativeChildFinishExact","retainedBodyExact","canConsiderOriginalGate","parsedWithoutError","lateFinish"].map(k=>[k,bool(x[k])])),
   ...Object.fromEntries(["finishBeforeSeal","afterSealBodyRequested","matchedReplyCount","pending"].map(k=>[k,num(x[k])]))};
 if(x.nativeChildFinishExact===true)Object.assign(core,{requestIdSha256:hex(x.requestIdHash),...Object.fromEntries(["startUs","finishUs","finishNavMs","encodedBytes"].map(k=>[k,num(x[k])]))});
 if(x.retainedBodyExact===true)Object.assign(core,{bodyBytes:num(x.bodyBytes),bodySha256:hex(x.bodySha256)});
 return core;
}
function originalClockReceipt(o){
 const w=o?.originalClockWitness;if(!w)return null;
 const native=w.nativeTrace;
 const nativeFields=["recordedOriginalTraceEvents","exactIdEvents","sendCount","responseCount","finishCount","cachedCount","startDeltaMs","rawFinishTimeSeconds",
   "traceFinishEventRelMs","resourceFinishRelMs","traceResponseEventRelMs","receiveStatus","finishDecodedBytes","finishEncodedBytes"];
 return {
  scope:"passive original request witness, diagnostic only",
  originalRequestFinished:bool(w.originalRequestFinished),originalIdentity:bool(w.originalIdentity),
  bodyStatus:safe(w.bodyStatus,resultStates),bodyBytes:num(w.bodyBytes),bodySha256:hex(w.bodySha256),
  atOriginalRequestFinished:clockFields(w.atOriginalRequestFinished,requestClockFields),
  afterWindow:clockFields(w.afterWindow,requestClockFields),
  resourceTimingAtSeal:clockFields(w.resourceTimingAtSeal,resourceClockFields),
  resourceTimingObserver:w.resourceTimingObserver?{available:bool(w.resourceTimingObserver.available),overflow:bool(w.resourceTimingObserver.overflow),
    matchedEntries:num(w.resourceTimingObserver.matchedEntries),entry:clockFields(w.resourceTimingObserver.entry,resourceClockFields)}:null,
  ...clockFields(w,["originEpochMs","requestStartNavMs","windowEndMs","documentEndMs","childEndNavMs","pageEndNavMs",
    "positiveResourceAtSeal","positiveResourceObserver","positiveOriginalRequestAtFinish","positiveOriginalRequestAfterWindow"]),
  nativeTrace:native?{...clockFields(native,nativeFields),...Object.fromEntries(["overflow","traceDataLoss","sendURLMatches","sendMethodGET","didFail","reportedEndBounded"].map(k=>[k,bool(native[k])]))}:null,
  exactOriginalBody:bool(w.exactOriginalBody),sameOriginalIdentityAndBody:bool(w.sameOriginalIdentityAndBody),
  knownClocksAgree:bool(w.knownClocksAgree),nativeFinishWitnessBounded:bool(w.nativeFinishWitnessBounded),
  qualification:"clock witness cannot substitute for missing child-loading-finished; original metric remains gated"
 };
}

const methodNames=["Network.getResponseBody","Network.streamResourceContent","original-response-body"];
// Report only native child finish, exact ID/bytes and closed-window facts. Source text and alternate clocks never qualify.
export function workerReceipt(w,obs,newInstrument) {
 const row=obs?.child,g=obs?.responseGates,h=obs?.browserBody;
 const original=!!w&&!!obs&&w.id===obs.key&&w.statusCode===200&&w.failed===false&&finite(w.rawBytes)&&w.rawBytes>0&&w.rawBytes===obs.buildBytes&&
   !!hex(w.sha256)&&finite(w.gzipBytes)&&w.gzipBytes>0&&finite(w.startMs)&&finite(w.endMs)&&finite(w.durationMs)&&
   obs.kind==="js"&&obs.workerEvents===1&&obs.entries===1&&obs.workerTimingEntries===0&&obs.childCount===1&&
   obs.cdpStartCount===1&&obs.noLoader===true&&obs.sameFrame===true&&obs.liveAtEnd===true&&
   row?.id===true&&row?.targetURL===true&&row?.cached!==true&&row?.closed===false&&row?.failed===false&&
   finite(row?.endMs)&&finite(obs.startMs)&&finite(obs.traceEnd)&&row.endMs>=obs.startMs&&row.endMs<=obs.traceEnd&&Math.abs(w.endMs-row.endMs)<0.001;
 const direct=w?.proof==="worker-body-equals-build"&&w?.clock==="CDP parent to child"&&obs?.bodyMatch===true&&row?.status===200&&row?.responseURL===true;
 const kept=w?.proof==="worker-original-page-body-equals-build"&&h?.status==="matched"&&h.rawBytes===w.rawBytes&&h.sha256===w.sha256&&h.finishMs===w.endMs&&
   (!newInstrument?w?.clock==="CDP parent to child":w?.clock==="child-loading-finished"&&h.finishSource==="child-loading-finished"&&g?.localWorker===true&&g?.uniqueOriginal===true&&g?.childConsistent===true&&g?.hasChildEnd===true&&g?.boundedClock==="child-loading-finished");
 return !!(original&&(direct||kept));
}
export function e1Report(folder,b,exitCode,source,productRootHash){
 const root=path.join(folder,"results","diagnostic"), dir=runDir(root,/^[0-9TZ-]+-assets-web-[0-9a-f-]+$/);
 const raw=read(path.join(dir,"result.json"));const v=JSON.parse(raw),row=v.samples?.length===1?v.samples[0]:null;
 if(v.config?.mode!=="diagnostic"||v.config?.suite!=="assets"||v.config?.host!=="web"||v.config?.tier!=="L1"||JSON.stringify(v.config?.selected)!=='["notes"]'||
 v.config.runs!==1||v.config.hz!=="unknown"||v.config.power!=="unknown"||v.config.load!=="unknown")
 throw Error("E1 original measurement context differs");
 const a=row?.assets, cov=a?.coverage,doc=a?.document,post=a?.notesPostCheck, proof=row?.saveProof, metrics=row?.metrics;
 const workers=(a?.requests??[]).filter(q=>["worker-original-page-body-equals-build","worker-body-equals-build"].includes(q.proof));
 const w=workers.length===1?workers[0]:null, off=cov?.offDocument??[], originalRows=off.filter(o=>w&&o.key===w.id);
 const weak=cov?.weakBodies, exact=originalRows.length===1&&workerReceipt(w,originalRows[0],source.folder==="e1-calibrated");
 const info=v.identity,actualDriver=hex(info?.driver?.sha256);
 const same=info?.sha===b&&info.build?.commit===b&&info.build.version==="0.0.23"&&info.productDirty===false&&info.buildProductDiff===false&&
   v.finalIdentity?.sha===b&&v.stable===true&&JSON.stringify(v.finalIdentity)===JSON.stringify(info)&&info.rootHash===productRootHash&&
   !!hex(info.desktop?.sha256)&&!!hex(info.web?.sha256)&&actualDriver===source.runtime&&typeof info.playwright==="string"&&info.playwright.length>0;
 const buildEnvelope=same?hash(JSON.stringify({product:b,root:info.rootHash,desktop:info.desktop,web:info.web,build:info.build,playwright:info.playwright})):null;
 const docExact=doc?.complete===true&&doc.rawBytes===doc.expectedBytes&&!!hex(doc.sha256)&&doc.sha256===doc.expectedSha256;
 const saved=proof?.attempts===1&&[proof?.sameBase,proof?.exactText,proof?.target,proof?.acknowledged,row?.saved?.versionChanged,row?.saved?.requestReadDiskEqual].every(v=>v===true);
 const expectedOldFailure=source.folder==="e1-old"&&exitCode===1&&v.status==="failed"&&same&&row?.eligible===false&&row?.status==="failed"&&row?.reason==="incomplete-loaded-assets"&&row?.cleanup?.removed===true&&!row?.cleanupFailed&&!row?.nonLoopbackRequests&&!row?.blockedExternal&&docExact&&saved&&row?.notes===200&&
   cov?.weakBodies===0&&cov?.unscoped===1&&cov?.unmatchedTiming===1&&cov?.workerBootstraps===0&&off.length===1&&off[0].entries===1&&off[0].workerEvents===1&&off[0].workerTimingEntries===0&&off[0].loadConfirmed===true;
 const passed=exitCode===0 && v.status==="completed"&&v.stable===true&&same&&v.finalIdentity?.sha===b&&
 row.status==="success"&&row.eligible===true&&row.healthChecked===true&&row.cleanup?.removed===true&&row.notes===200&&
 !row.pageErrors&&!row.nonLoopbackRequests&&!row.blockedExternal&&!row.cleanupFailed&&cov?.complete===true&&weak===0&&
 cov?.workerBootstraps===1&&exact&&doc?.complete===true&&doc.rawBytes===doc.expectedBytes&&hex(doc.sha256)&&doc.sha256===doc.expectedSha256&&
 a?.vaultVerified===true&&a?.pathVerified===true&&post?.status==="success"&&post.scope==="after-asset-window"&&
 proof?.attempts===1&&[proof.sameBase,proof.exactText,proof.target,proof.acknowledged,row.saved?.versionChanged,row.saved?.requestReadDiskEqual].every(x=>x===true)&&
 metrics?.jsGzipBytes>0&&metrics.cssRawBytes>0&&metrics.fontBytes>0;
 return {ok:!!passed,stage:"original 200-note Web Notes worker then one-write readback",product:b,buildEnvelope,expectedOldFailure:!!expectedOldFailure,instrumentSource:source.source,
   rawSha256:hash(raw),sameBuild:!!same,buildVersion:v.identity?.build?.version==="0.0.23"?"0.0.23":null,
   stable:v.stable===true,eligible:row?.eligible===true,status:safe(row?.status,["success","failed","timeout","prerequisite","not-started","running"]),
   reason:failure(row?.reason??v.reason),rowCount:v.samples?.length,cleanup:row?.cleanup?.removed===true,healthChecked:row?.healthChecked===true,
   coverage:{complete:cov?.complete===true,weak:num(weak),unscoped:num(cov?.unscoped),unmatched:num(cov?.unmatchedTiming),
     workers:num(cov?.workerBootstraps),offDocumentObservations:Array.isArray(cov?.offDocument)?cov.offDocument.length:null,
     offDocument:off.slice(0,4).map(o=>({workerEvents:num(o.workerEvents),entries:num(o.entries),workerTimingEntries:num(o.workerTimingEntries),
       outerFactsFailed:Array.isArray(o.d4Failed)?o.d4Failed.filter(k=>["web","js","file","uniqueWorker","uniqueTiming","get","ok","network","direct","noEnd","parentStatus","rtStatus","transferred","sameLength","nonEmpty","positiveDuration","d4Window","unique"].includes(k)).slice(0,19):null,
       recordedSourceChannel:bool(o.sourceChannel),pending:num(o.pending),retainedResponseCount:Array.isArray(o.clients)?o.clients.length:null,firstResponse:Array.isArray(o.clients)&&o.clients.length===1?Object.fromEntries(["started","finished","finishedBeforeWindowSeal","duplicate","fromSW","failed","successor","redirected"].map(k=>[k,bool(o.clients[0][k])])):null,
       childCount:num(o.childCount),childMatchesRequest:bool(o.child?.id),observedChildEndMs:num(o.child?.endMs),originalStartMs:num(o.startMs),sealedTraceEndMs:num(o.traceEnd),
       childLoad:o.loadConfirmed===true,sourceObserved:!!o.post,childBodyMatches:bool(o.bodyMatch),body:safe(o.browserBody?.status,resultStates),
       originalClockWitness:originalClockReceipt(o),nativeOwnedWorkerClock:scopedNativeReceipt(o),
       responseGates:o.responseGates?{uniqueOriginal:bool(o.responseGates.uniqueOriginal),localWorker:bool(o.responseGates.localWorker),childConsistent:bool(o.responseGates.childConsistent),
         hasChildEnd:bool(o.responseGates.hasChildEnd),hasPageEnd:bool(o.responseGates.hasPageEnd),boundedClock:safe(o.responseGates.boundedClock,clocks),diagnosticResponseStatus:safe(o.responseGates.diagnosticResponseStatus,resultStates)}:null,
       retainedBody:o.browserBody?{status:safe(o.browserBody.status,resultStates),bytes:num(o.browserBody.rawBytes),sha256:hex(o.browserBody.sha256),finishMs:num(o.browserBody.finishMs),clock:safe(o.browserBody.finishSource,clocks),
         attempts:(o.browserBody.attempts??[]).slice(0,3).map(a=>({method:safe(a.method,methodNames),status:safe(a.status,["matched","mismatch","unavailable","empty","content-mismatch","size-mismatch","not-retained","method-unavailable","protocol-error","timeout"])}))}:null})),
     workerProof:exact?{proof:workers[0].proof,raw:workers[0].rawBytes,gzip:workers[0].gzipBytes,sha256:workers[0].sha256}:null,
     actualDocument:doc?.complete===true,originalSaveAttempts:num(proof?.attempts),originalReply:proof?.acknowledged===true,diskAndApiEqual:row?.saved?.requestReadDiskEqual===true},
   metric:passed?Object.fromEntries(["jsGzipBytes","cssRawBytes","fontBytes","jsParseOrCompileMs","htmlParseMs","readyMs","firstEffectiveActionMs"].map(k=>[k,num(metrics[k])])):null,
   driverHash:actualDriver,
   scope:"one exploratory source-conditioned Web Notes sample; neither a cross-host comparison nor a complete baseline; alternate clocks are diagnostic only"};
}
