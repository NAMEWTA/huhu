import test from "node:test";
import assert from "node:assert/strict";
import {workerFinish,retainedOriginalBody} from "./worker-response.mjs";
const base={requestStartUs:1100000,navigationUs:1000000,traceEnd:400,documentOrigin:1700000000000,documentEnd:400,resource:{start:100,responseEnd:150},
 requestTiming:{startTime:1700000000100,responseEnd:50},finishedBeforeSeal:true};
test("an original completed worker does not require a duplicate child-clock event",()=>{
 assert.deepEqual(workerFinish({...base,childEnd:1150000}),{ms:150,source:"child-loading-finished"});
 assert.deepEqual(workerFinish({...base,parentEnd:1150000}),{ms:150,source:"page-loading-finished"});
 assert.deepEqual(workerFinish(base),{ms:150,source:"original-request-finished+page-resource-timing"});
 for(const p of [{childEnd:1150000,parentEnd:1170000},{childEnd:1500000},{childEnd:1099999},{parentEnd:1500000},{childEnd:NaN},{resource:{start:100,responseEnd:500}},
 {requestTiming:{startTime:1700000000111,responseEnd:39}},{requestTiming:{startTime:1700000000100,responseEnd:75}},{finishedBeforeSeal:false},{requestTiming:null}]){
  assert.equal(workerFinish({...base,...p}),null);
 }
});
test("only one real original response can supply matching or mismatching bytes",async()=>{
 const expected=Buffer.from([0,1,2,3,4,255]);let reads=0;
 const req={method:()=>"GET",url:()=>"http://127.0.0.1:9000/assets/worker.js",failure:()=>null,redirectedFrom:()=>null,redirectedTo:()=>null};
 const res={request:()=>req,url:req.url,ok:()=>true,status:()=>200,fromServiceWorker:()=>false,body:async()=>{reads++;return expected;}};
 const run=(r=res)=>retainedOriginalBody(req,r,expected,p=>p);
 assert.deepEqual(await run(),{status:"matched",rawBytes:6});assert.equal(reads,1);
 assert.deepEqual(await run({...res,body:async()=>Buffer.from([0,1,2,3,4,254])}),{status:"mismatch",rawBytes:6});
 for(const r of [{...res,request:()=>({...req})},{...res,url:()=>"http://127.0.0.1:9000/assets/different.js"},{...res,fromServiceWorker:()=>true},{...res,status:()=>304}]){
  assert.equal((await run(r)).status,"unavailable");assert.equal(reads,1);
 }
 const bad=await run({...res,body:async()=>{throw Error("retention unavailable");}});assert.equal(bad.status,"unavailable");
});
