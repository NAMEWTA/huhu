// Publish only test-fixture totals, known stages, booleans, measured numbers and file hashes.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
const hash=(v)=>crypto.createHash("sha256").update(v).digest("hex");
const finite=(n)=>typeof n==="number"&&Number.isFinite(n)&&n>=0;
const hex=(v)=>typeof v==="string"&&/^[0-9a-f]{64}$/.test(v)?v:null;
const safe=(v,allowed)=>allowed.includes(v)?v:null;
const counts=(xs)=>Object.fromEntries(["ok","failed","timeout","skipped"].map(k=>[k,xs.filter(s=>s.status===k).length]));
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
 const raw=read(log,4*1024*1024).toString("utf8"), names=stage.name==="instrument-e1"?[
 "legacy Vite index and physical bytes have no projection ownership",
 "Web projection reads real web.html, validates SHA and does not infer plugin ownership from host sharing",
 ]:["legacy HTML/JS/CSS fingerprint unchanged and font identity supplemental",
 "new host-specific projection fingerprint rejects stale entry and equal-sized changed font"];
 const lines=raw.split(/\r?\n/);
 const count=(key)=>{const match=lines.find(s=>s.startsWith("# "+key+" "));return match?Number(match.slice(key.length+3)):null;};
 const seen=names.map(name=>lines.some((row,i)=>row.startsWith("ok ")&&new RegExp("^ok \\d+ - ").test(row)&&row.includes(" - "+name)&&lines.slice(0,i).includes("# Subtest: "+name)));
 const ok=code===0 && count("tests")===2 && count("pass")===2 && count("fail")===0 && count("skipped")===0 && count("todo")===0&&count("cancelled")===0&&seen.every(Boolean);
 return {ok,inventory:seen,count:count("tests"),passed:count("pass"),failed:count("fail"),skipped:count("skipped"),scope:"calibration only; not a real product measurement"};
}
export function e1Report(folder,b,exitCode){
 const root=path.join(folder,"results","diagnostic"), dir=runDir(root,/^[0-9TZ-]+-assets-web-[0-9a-f-]+$/);
 const raw=read(path.join(dir,"result.json"));const v=JSON.parse(raw),row=v.samples?.length===1?v.samples[0]:null;
 if(v.config?.mode!=="diagnostic"||v.config?.host!=="web"||v.config?.tier!=="L1"||JSON.stringify(v.config?.selected)!=='["notes"]'||
 v.config.runs!==1||v.config.power!=="unknown"||v.config.load!=="unknown")
 throw Error("E1 original measurement context differs");
 const a=row?.assets, cov=a?.coverage,doc=a?.document,post=a?.notesPostCheck, proof=row?.saveProof, metrics=row?.metrics;
 const workers=(a?.requests??[]).filter(q=>["worker-original-page-body-equals-build","worker-body-equals-build"].includes(q.proof));
 const weak=cov?.weakBodies, exact=workers.length===1&&workers[0].kind==="js"&&hex(workers[0].sha256)&&finite(workers[0].gzipBytes)&&workers[0].rawBytes>0;
 const same=v.identity?.sha===b&&v.identity.build?.commit===b&&v.identity.productDirty===false&&v.identity.buildProductDiff===false;
 const passed=exitCode===0 && v.status==="completed"&&v.stable===true&&same&&v.finalIdentity?.sha===b&&
 row.status==="success"&&row.eligible===true&&row.healthChecked===true&&row.cleanup?.removed===true&&row.notes===200&&
 !row.pageErrors&&!row.nonLoopbackRequests&&!row.blockedExternal&&!row.cleanupFailed&&cov?.complete===true&&weak===0&&
 cov?.workerBootstraps===1&&exact&&doc?.complete===true&&doc.rawBytes===doc.expectedBytes&&hex(doc.sha256)&&doc.sha256===doc.expectedSha256&&
 a?.vaultVerified===true&&a?.pathVerified===true&&post?.status==="success"&&post.scope==="after-asset-window"&&
 proof?.attempts===1&&[proof.sameBase,proof.exactText,proof.target,proof.acknowledged,row.saved?.versionChanged,row.saved?.requestReadDiskEqual].every(x=>x===true)&&
 metrics?.jsGzipBytes>0&&metrics.cssRawBytes>0&&metrics.fontBytes>0;
 return {ok:!!passed,stage:"legacy 200-note web Notes worker and subsequent one-write readback",product:b,
   rawSha256:hash(raw),sameBuild:!!same,buildVersion:v.identity?.build?.version==="0.0.23"?"0.0.23":null,
   stable:v.stable===true,eligible:row?.eligible===true,status:safe(row?.status,["success","failed","timeout","prerequisite","not-started","running"]),
   reason:failure(row?.reason??v.reason),rowCount:v.samples?.length,cleanup:row?.cleanup?.removed===true,healthChecked:row?.healthChecked===true,
   coverage:{complete:cov?.complete===true,weak:num(weak),unscoped:num(cov?.unscoped),unmatched:num(cov?.unmatchedTiming),
     workers:num(cov?.workerBootstraps),offDocumentObservations:Array.isArray(cov?.offDocument)?cov.offDocument.length:null,
     offDocument:(cov?.offDocument??[]).slice(0,4).map(o=>({workerEvents:num(o.workerEvents),entries:num(o.entries),workerTimingEntries:num(o.workerTimingEntries),
       childLoad:o.loadConfirmed===true,body:safe(o.browserBody?.status,["matched","mismatch","unavailable"]),source:!!o.post})),
     workerProof:exact?{proof:workers[0].proof,raw:workers[0].rawBytes,gzip:workers[0].gzipBytes,sha256:workers[0].sha256}:null,
     actualDocument:doc?.complete===true,originalSaveAttempts:num(proof?.attempts),originalReply:proof?.acknowledged===true,diskAndApiEqual:row?.saved?.requestReadDiskEqual===true},
   metric:passed?Object.fromEntries(["jsGzipBytes","cssRawBytes","fontBytes","jsParseOrCompileMs","htmlParseMs","readyMs","firstEffectiveActionMs"].map(k=>[k,num(metrics[k])])):null,
   driverHash:hex(v.identity?.driver?.sha256),
   scope:"one exploratory source-conditioned old sample; never a whole baseline or release qualification"};
}
const planned={"editor.preEdit":1,"editor.host":1,"editor.workbench":1,"editor.open":1,"editor.focus":1,
 "editor.key":20,"editor.persist":1,"editor.terminal":1,"setup.seed":1,"setup.boot":1,"setup.waitIndex":1,
 "preflight.notes.list":1,"preflight.tasks.list":1,"preflight.notes.read":2,"preflight.tasks.read":2,"editor.legacy89":1};
export function e2Report(folder,b,code,qualify){
 const dir=runDir(folder,/^a01editor-[0-9TZ]+-[0-9a-f]{8}$/), raw=read(path.join(dir,"report.json"));
 const eventsRaw=read(path.join(dir,"events.ndjson"),160*1024*1024);const v=JSON.parse(raw);
 if(v.sha!==b||v.schema!==2||v.experiment!=="A01-E2-calibrated"||JSON.stringify(v.phases)!=='["editor"]'||
 !Array.isArray(v.stages)||v.stages.length!==1||v.stages[0].name!=="editor")throw Error("E2 source/run/phase differs");
 const st=v.stages[0], events=eventsRaw.toString("utf8").trim().split("\n").map(x=>JSON.parse(x));
 const one=(name,type="detail")=>{const z=events.filter(e=>e.phase==="editor"&&e.type===type&&e.name===name);return z.length===1?z[0]:null;};
 const w=one("editor.write")?.data, d=one("editor.dispatch")?.data, entry=one("editor.entry")?.data, term=one("terminalReadback")?.data;
 const receive=one("editor.persist","sample")?.evidence, whole=one("editor.terminal","sample")?.evidence;
 const net=one("editor.network")?.data?.records?.filter(x=>x.kind==="notes.save")??[], n=net.length===1?net[0]:null;
 const ds=d?.rows?.filter(r=>r.seq===w?.seq)??[];
 const timing=st.editorDiagnostic?.hotTiming;const rawKeys=st.editorDiagnostic?.rawKeys;
 const groups=Object.fromEntries(Object.entries(planned).map(([name,num])=>{const xs=st.samples.filter(s=>s.name===name);const ev=events.filter(s=>s.type==="sample"&&s.name===name);return [name,{planned:num,...counts(xs),journal:ev.length}]}));
 const inventory=Object.values(groups).every(x=>x.ok===x.planned&&x.journal===x.planned&&x.failed===0&&x.timeout===0&&x.skipped===0);
 const seed=one("setup.seed","sample"); const resource=(code===0&&v.state==="complete")?qualify(v):null;
 const match=net.length===1&&n.seq===w?.seq&&n.target&&n.business==="ok"&&n.verified===true&&n.httpOK&&ds.length===1&&ds[0].business==="ok"&&finite(ds[0].enterMs)&&finite(ds[0].leaveMs);
 const final=!!term?.apiMatch&&!!term?.diskMatch&&!!term?.changedVersion&&term?.fullReadback===true&&whole?.fullReadback===true&&receive?.fullReadback===true&&receive?.matchedReceipt===true;
 const valid=code===0&&v.state==="complete"&&!v.stopped&&!v.retainedScratch&&!v.supervisorError&&v.productClean===true&&v.endSha===b&&v.driverUnchanged===true&&v.sameProductAsBaseline===true&&
 st.done===true&&st.fullReadback===true&&st.exit?.code===0&&!st.exit?.signal&&inventory&&st.totals.failed===0&&st.totals.timeout===0&&st.totals.skipped===0&&
 seed?.meta?.notes===10000&&seed.meta.tasks===2000&&seed.meta.longBytes===50000&&seed.evidence?.diskFiles===12000&&hex(seed.evidence.inputSha256)&&hex(seed.evidence.diskSha256)&&
 rawKeys?.ok===20&&st.editorDiagnostic?.hotVerified===true&&st.editorDiagnostic.window89==="ok"&&w?.write==="receipt"&&w.saves===1&&w.uiSaved&&w.readbackReturned&&
 match&&final&&entry?.matched&&entry.scoped&&!!resource&&["inputMs","firstMutationMs","domMs","afterFrameMs","roundTripMs"].every(k=>timing?.[k]?.n===20&&finite(timing[k].p95));
 const first=st.samples.find(s=>["timeout","failed"].includes(s.status));
 return {ok:!!valid,product:b,rawReportSha256:hash(raw),journalSha256:hash(eventsRaw),originalDriver:hex(hash(JSON.stringify(v.driver))),
   state:safe(v.state,["running","complete","failed","partial"]),stop:failure(v.stopped),retainedScratch:!!v.retainedScratch,supervisorLost:!!v.supervisorError,
   plannedGroups:groups,sourceUntouched:v.productClean===true&&v.driverUnchanged===true,resourceProof:resource,
   fixture:{notes:num(seed?.meta?.notes),tasks:num(seed?.meta?.tasks),documentBytes:num(seed?.meta?.longBytes),files:num(seed?.evidence?.diskFiles),
      inputDigest:hex(seed?.evidence?.inputSha256),diskDigest:hex(seed?.evidence?.diskSha256)},
   firstFailure:first?{name:Object.hasOwn(planned,first.name)?first.name:"other", reason:failure(first.reason)}:null,
   observation:{window89:safe(st.editorDiagnostic?.window89,["ok","failed","timeout","skipped"]),rawKeys:rawKeys?Object.fromEntries(["ok","failed","timeout","skipped"].map(k=>[k,num(rawKeys[k])])):null,
      oneSave:w?.saves===1,ack:w?.write==="receipt",matchingDispatcher:!!match,uiSaved:w?.uiSaved===true,diskAndApiEqual:!!final,servedEntry:entry?.matched===true&&entry?.scoped===true},
   p95ms:valid?Object.fromEntries(["inputMs","firstMutationMs","domMs","afterFrameMs","roundTripMs"].map(k=>[k,timing[k].p95])):null,
   scope:"one old source, same original 89s/20 inputs/save; never a paired improvement or full baseline"};
}
