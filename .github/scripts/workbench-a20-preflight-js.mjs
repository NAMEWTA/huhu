import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { a20Source,cohorts,witnesses,assessE2, summarizeUnit } from "../overlay/.github/scripts/workbench-a20-report.mjs";
import { summarizePaired } from "../overlay/.github/scripts/workbench-a20-sftp-paired-summary.mjs";
const here=import.meta.dirname,qa=path.resolve(here,"../overlay");
const binding=JSON.parse(fs.readFileSync(path.join(here,"../pair-binding.json"),"utf8"));
const b=a20Source.product,a=a20Source.headerOld,host=process.argv[2],own=path.join(host,"s6-1-1"),product=path.join(own,"product"),storeBase=path.join(own,"pnpm-store"),scratch=path.join(own,"s"),driver=path.join(scratch,"e2"),diagnosticDriver=path.join(scratch,"segments"),pairedDriver=path.join(scratch,"paired");
assert.ok(path.isAbsolute(host)&&!fs.existsSync(host));
const source=fs.readFileSync(path.join(qa,".github/scripts/workbench-platform-probes.mjs"),"utf8");
const body=source.slice(source.indexOf("function stages() {"),source.indexOf("\nfunction configureStore"));
const actual=new Function("a","b","qa","own","product","storeBase","driver","diagnosticDriver","pairedDriver","cohorts","witnesses","path",body+"\nreturn stages();")(a,b,qa,own,product,storeBase,driver,diagnosticDriver,pairedDriver,cohorts,witnesses,path);
const expected=["create-product","pnpm-version","pnpm-store","frozen-install","vitest-version","unit-window","unit-window-lifecycle","unit-menu-handoff","unit-files-panel","unit-terminal-view","unit-device-preferences","unit-host-sidebar","unit-vault-preferences","unit-column-header","product-build","chromium","e2-sftp","e2-sftp-segments","e2-sftp-paired","browser-native-sftp","header-format","header-lint","header-vendor-types","header-scoped-types","header-checkout-old","unit-column-header-old","header-restore-product"];
assert.deepEqual(actual.map(v=>v.name),expected);
assert.deepEqual(actual.filter(v=>v.cohort).map(v=>v.cohort.count),[7,10,2,22,5,3,6,2,2,2]);
assert.deepEqual(actual.slice(-3).map(v=>[v.before,v.after]),[[b,a],[a,a],[a,b]]);
for (const v of actual.slice(1,-3)) assert.deepEqual([v.before,v.after],[b,b]);
assert.equal(actual.find(v=>v.witness).args.at(-1),"--native-close-owner");
assert.equal(actual.find(v=>v.paired).args.at(7),"a20paired");
const GiB=1024**3,range=(start,last)=>({firstIndex:start,lastIndex:last,visibleRows:last-start+1,mounted:32,visible:true,height:600,scrollTop:start*40,scrollHeight:200040});
function ranges(){const list=[];for(let first=0;first<5000;first+=12){const last=Math.min(4999,first+17);if(last-first<1)break;list.push(range(first,last));if(last===4999)break;}list.push(range(4982,4999),range(0,17));return list;}
function fixture(){
 const order=["A","B","B","A","A","B","B","A","A","B"];
 const samples=["A","B"].map(side=>({name:"sftp.prepareBundle",status:"ok",ms:12,meta:{side},evidence:{entrySha256:(side==="A"?"c":"d").repeat(64),assets:4,side,source:binding.sides[side].source,projectionFiles:structuredClone(binding.sides[side].files),hits:structuredClone(binding.sides[side].hits)}}));
 const details=[{name:"browser",data:{version:"145.0.1234.5",customBinary:false,viewport:[1280,800],deviceScaleFactor:1}},...["A","B"].map(side=>({name:"pair.warmup",data:{side,ready:true,external:0,errors:0}}))];
 order.forEach((side,seq)=>{
  const meta={i:Math.floor(seq/2),side,order:seq};
  const evidence={count:5000,zone:"UTC",visible:true,firstIndex:0,lastIndex:17,height:600,rows:32,mounted:32,visibleRows:18,fullMount:false,coverage:5000,ordered:true,firstVerified:true,middleVerified:true,lastVerified:true,backVerified:true,external:0,errors:0,commitMs:side==="A"?22:16,firstRafMs:side==="A"?39:34,frameMs:side==="A"?58:51};
  samples.push({name:"sftp.context",status:"ok",meta,evidence:{external:0,errors:0}});
  samples.push({name:"sftp.firstScreen",status:"ok",meta:{...meta,entries:5000,columns:6,fixture:"remote-standard"},ms:evidence.frameMs,evidence});
  details.push({name:"sftp.frame",data:{...meta,...evidence}},{name:"sftp.ranges",data:{...meta,coverage:5000,ordered:true,fullMount:false,ranges:ranges()}},{name:"pair.schedule-control",data:{...meta,hostBefore:{load1:1,parallelism:4},hostAfter:{load1:1.1,parallelism:4},controllerCpu:{user:42,system:5},control:{state:"measured",firstRafMs:16,secondRafMs:32,mutations:0}}});
 });
 return {schema:2,experiment:"A01-E2-calibrated",sha:b,endSha:b,productClean:true,driverUnchanged:true,state:"complete",baseline:"f5f3dffdc50ebf0f5f20c0ab55171cbfc08716b5",lockfile:binding.lockfile,phases:["sftp"],driver:binding.driverHashes,resourceBudget:{kind:"explicit-per-run",ramStartGiB:10,ramStopGiB:3,diskStartGiB:40,diskStopGiB:10,diskUsedMax:0.85,inodeUsedMax:0.9},host:{platform:"linux",arch:"x64",idleReported:"shared",powerReported:"unknown"},stages:[{name:"sftp",done:true,exit:{code:0,signal:null},planned:{"sftp.prepareBundle":2,"sftp.context":10,"sftp.firstScreen":10},samples,details,minAvailable:7*GiB,minVolumeFree:45*GiB,start:{available:12*GiB,volumes:[{free:45*GiB}]},end:{available:10*GiB}}]};
}
const accepted=summarizePaired(fixture(),0,binding);
assert.equal(accepted.verdict,"passed");assert.equal(accepted.originalThresholdCertified,false);assert.equal(accepted.sides.A.distribution.p95,58);assert.equal(accepted.sides.B.distribution.p95,51);assert.equal(accepted.negativeControlAvailableClean,10);
assert.equal(accepted.pairs.length,5);assert.ok(accepted.pairs.every(v=>v.deltaFrameMs===-7&&v.oldCommitToFirstRafMs===17&&v.newCommitToFirstRafMs===18));
const neg=[],oldHeader="plugins/ssh/src/ui/FileTableColumnHeader.tsx",oldTable="plugins/ssh/src/ui/FileTable.tsx";
for(const [label,alter] of [
 ["old source wrong",x=>x.stages[0].samples[0].evidence.source=b],
 ["old blob wrong",x=>x.stages[0].samples[0].evidence.projectionFiles[oldTable]="0".repeat(64)],
 ["old absent header fabricated",x=>x.stages[0].samples[0].evidence.projectionFiles[oldHeader]="0".repeat(64)],
 ["old absent header loaded",x=>x.stages[0].samples[0].evidence.hits[oldHeader]=1],
 ["new header missing",x=>x.stages[0].samples[1].evidence.hits[oldHeader]=0],
 ["duplicate load",x=>x.stages[0].samples[1].evidence.hits[oldTable]=2],
 ["equal bundle",x=>x.stages[0].samples[1].evidence.entrySha256=x.stages[0].samples[0].evidence.entrySha256],
 ["wrong root",x=>x.sha=a],["wrong lock",x=>x.lockfile="0".repeat(64)],["wrong driver",x=>x.driver={wrong:"0".repeat(64)}],
 ["partial shutdown",x=>x.state="partial"],["low resource",x=>x.stages[0].minAvailable=1],["warmup missing",x=>x.stages[0].details.splice(1,1)],
 ["warmup egress",x=>x.stages[0].details[1].data.external=1],["order drift",x=>x.stages[0].samples[3].meta.order=2],["side drift",x=>x.stages[0].samples[3].meta.side="B"],
 ["sample count",x=>x.stages[0].samples.pop()],["skip",x=>x.stages[0].samples[3].status="skipped"],
 ["phase reversed",x=>x.stages[0].samples[3].evidence.firstRafMs=1],["coverage missing",x=>x.stages[0].details[4].data.ranges.length=1],
 ["wrong viewport",x=>x.stages[0].details[0].data.viewport=[1280,720]],["browser missing",x=>x.stages[0].details.splice(0,1)],
 ["false full mount",x=>x.stages[0].samples[3].evidence.mounted=5000],["idle detail missing",x=>x.stages[0].details.pop()],
 ["idle false field",x=>x.stages[0].details[5].data.control.raw="not-allowed"],["idle nonfinite load",x=>x.stages[0].details[5].data.hostBefore.load1=NaN]
]){
 const x=fixture();alter(x);assert.equal(summarizePaired(x,0,binding).verdict,"incomplete",label);neg.push(label);
}
assert.equal(summarizePaired(fixture(),124,binding).verdict,"incomplete");neg.push("real owner 124 cannot qualify");
const orig=fixture(),st=orig.stages[0];
const db=JSON.parse(source.match(/const driverBinding = ([\s\S]*?);\nconst driverPath/)[1]);
const primary={...orig,driver:db.adapted,stages:[{...st,planned:{"sftp.prepareBundle":1,"sftp.context":5,"sftp.firstScreen":5},samples:st.samples.filter(v=>v.meta.side==="B"),details:st.details.filter(v=>!["sftp.frame","sftp.ranges"].includes(v.name)||v.data.side==="B")}]};
for(const [value,verdict] of [[50,"passed"],[50.01,"incomplete"]]){
 for(const s of primary.stages[0].samples.filter(v=>v.name==="sftp.firstScreen")){s.ms=value;s.evidence.frameMs=value;primary.stages[0].details.find(v=>v.name==="sftp.frame"&&v.data.i===s.meta.i).data.frameMs=value;}
 const result=assessE2(primary,0,b,db.adapted,binding.lockfile);assert.equal(result.qualified,true);assert.equal(result.verdict,verdict);
}
// Normalized synthetic report controls only; call actual summary function using
// exact source titles, actual expected old line, separate from physical test results.
const old=actual.find(v=>v.name==="unit-column-header-old"),newC=actual.find(v=>v.name==="unit-column-header");
const od=path.join(here,"reporter-predicate-fixture");
fs.mkdirSync(od,{mode:0o700});const stage={...old,privateReport:path.join(od,"old.json"),receiptFile:path.join(od,"old-receipt.json")};
const log=path.join(od,"log");fs.writeFileSync(log,"synthetic control");
const oldCases=[{title:old.cohort.titles[0],fullName:old.cohort.titles[0],status:"failed",failureMessages:["AssertionError: expected 8 to be 4\n"+old.cohort.file+":144:5"]},{title:old.cohort.titles[1],fullName:old.cohort.titles[1],status:"passed"}];
function oldReceipt(cases=oldCases,sourceId=a){fs.writeFileSync(stage.privateReport,JSON.stringify({testResults:[{name:path.join(product,old.cohort.file),assertionResults:cases}],numTotalTests:2,numPassedTests:1,numFailedTests:1,numPendingTests:0,numTodoTests:0,success:false}));fs.writeFileSync(stage.receiptFile,JSON.stringify({protocol:1,version:"3.2.7",stage:old.name,sha:sourceId,file:old.cohort.file,finished:{fileCount:1,fileVerified:true,errors:0},ended:{moduleCount:1,state:"failed",errors:0},stateErrors:0}));}
oldReceipt();assert.equal(summarizeUnit(stage,1,log,product,a).expectedOldFailure,true);
const wrong=structuredClone(oldCases);wrong[0].failureMessages=["AssertionError: "+old.cohort.file+":138:5"];oldReceipt(wrong);assert.equal(summarizeUnit(stage,1,log,product,a).verdict,"incomplete");
oldReceipt(oldCases,b);assert.equal(summarizeUnit(stage,1,log,product,a).verdict,"incomplete");
oldReceipt();assert.throws(()=>summarizeUnit(stage,1,log,product,b));
// The actual five Node tests must be run separately first and their original TAP
// output passed here; this control calls the literal hosted parser and tests
// mutations of its real report without starting another runtime.
const tapPath=process.argv[3];assert.ok(path.isAbsolute(tapPath));
const tap=fs.readFileSync(tapPath,"utf8");
const tapBody=source.slice(source.indexOf("function verifyBoundaryControlTAP("),source.indexOf("\nfunction configureStore"));
const verifyTap=new Function("fs","fail",tapBody+"\nreturn verifyBoundaryControlTAP;")(fs,(msg)=>new Error(msg));
assert.equal(verifyTap(tapPath).pass,5);
let tapNeg=0;for(const change of [v=>v.replace("# pass 5","# pass 4"),v=>v.replace("# skipped 0","# skipped 1"),v=>v.replace("ok 1 - ","ok 1 - wrong title "),v=>v.replace("# cancelled 0","# cancelled 1"),v=>v+"# tests 5\n"]){const out=change(tap);assert.notEqual(out,tap);const f=path.join(od,"tap-neg-"+tapNeg+".txt");fs.writeFileSync(f,out);assert.throws(()=>verifyTap(f));tapNeg++;}
const output={actualBoundaryTAP:{count:5,negatives:tapNeg},scope:"synthetic JS stage expansion, actual pair and old-unit summary predicates only; no browser/product/CI",stages:actual.map(({name,before,after,args,cohort,witness,privateReport,nativeOwnerReceipt})=>({name,before,after,args,count:cohort?.count,witness:witness?.file,privateReport,nativeOwnerReceipt})),pairPositive:1,pairNegative:neg.length,negative:neg,originalLimit50Accepted:true,above50Rejected:true,oldRenderExpectedRedAccepted:true,oldUnrelatedAssertionRejected:true,oldWrongReceiptRejected:true,oldWrongSourceRejected:true};
fs.writeFileSync(path.join(here,"r8-actual-controls.json"),JSON.stringify(output,null,2)+"\n");console.log(JSON.stringify({stageCount:actual.length,pairPositive:1,pairNegative:neg.length,oldReporterControls:4,actualBoundaryTAP:5,tapNegatives:tapNeg,originalLimit50Accepted:true,above50Rejected:true}));
