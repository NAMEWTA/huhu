import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import path from "node:path";
import { bound,verify } from "./workbench-four-owner-qualification.mjs";
function synthetic(c){
 const root=fs.mkdtempSync(path.join(process.env.HUHU_QA_SCRATCH_DIR,"four-receipt-"));
 const files=Object.keys(c.files),list=[],testResults=[];
 for(const p of files){
  const v=c.files[p],src=Array.from({length:600},()=>"// synthetic receipt source");
  for(const rules of Object.values(c.redExpectations[p]??{}))for(const r of rules)src[r.line-1]=r.source;
  fs.mkdirSync(path.dirname(path.join(root,p)),{recursive:true});fs.writeFileSync(path.join(root,p),src.join("\n")+"\n",{flag:"wx"});
  assert(Array.isArray(v.tests));
  const assertions=v.tests.map(({title})=>{
   const rule=c.redExpectations[p]?.[title]?.[0],skip=c.allowedSkips[p]?.includes(title);
   if(!skip)list.push({file:path.join(root,p),name:title});
   return {title,ancestorTitles:[],status:rule?"failed":skip?"pending":"passed",failureMessages:rule?["AssertionError: synthetic\n    at "+path.join(root,p)+":"+rule.line+":1"]:[]};
  });
  testResults.push({name:path.join(root,p),assertionResults:assertions,status:assertions.some(v=>v.status==="failed")?"failed":"passed"});
 }
 const all=testResults.flatMap(v=>v.assertionResults),failed=all.filter(v=>v.status==="failed").length,skipped=all.filter(v=>v.status==="pending").length;
 const raw={testResults,numTotalTests:c.count,numPassedTests:c.count-failed-skipped,numFailedTests:failed,numPendingTests:skipped,numTodoTests:0,numRuntimeErrorTestSuites:0,success:failed===0};
 const stage=c.side+"-"+c.key,exit=failed?1:0;
 const independent={protocol:1,version:"3.2.7",stage,sha:c.sha,finished:{fileCount:files.length,errors:0,fileVerified:true},ended:{moduleCount:files.length,errors:0,state:failed?"failed":"passed"},stateErrors:0};
 const execution={name:stage,sha:c.sha,collectionExit:0,runExit:exit};
 return {c,root,raw,independent,execution,list,exit,run:(inv=list,r=raw,i=independent,x=execution,e=exit,log="")=>verify(c,root,inv,r,i,x,e,log).verdict};
}
test("ordinary collector and independent receipt reject wrong identity, outcome and hook losses",()=>{
 const h=synthetic(bound.new.find(c=>c.key==="mcp-behavior"));
 const {run,list,raw,independent,execution}=h;
 assert.equal(run(),"passed");
 for(const [inv,r,i,x,e,log] of [
 [list.slice(1),raw,independent,execution,0,""],
 [list.concat(list[0]),raw,independent,execution,0,""],
 [list.map((v,i)=>i===0?{...v,name:v.name+"wrong"}:v),raw,independent,execution,0,""],
 [list,{...raw,numTodoTests:1},independent,execution,0,""],
 [list,{...raw,numPendingTests:1},independent,execution,0,""],
 [list,{...raw,numTotalTests:h.c.count+1},independent,execution,0,""],
 [list,raw,{...independent,stateErrors:1},execution,0,""],
 [list,raw,{...independent,sha:"0".repeat(40)},execution,0,""],
 [list,raw,{...independent,ended:{...independent.ended,errors:1}},execution,0,""],
 [list,raw,independent,{...execution,collectionExit:1},0,""],
 [list,raw,independent,execution,1,""],
 [list,raw,independent,execution,0,"Unhandled Errors"],
 ])assert.equal(run(inv,r,i,x,e,log),"incomplete");
 const bad=structuredClone(raw);bad.testResults[0].assertionResults[0].ancestorTitles=["different"];
 assert.equal(run(list,bad),"incomplete");
 assert.throws(()=>run([{...list[0],file:"/unowned/fake"}]));
});
test("old architecture reds require exact assertion frame; native skip is exact",()=>{
 for(const name of ["ssh","tasks","mcp-size"]){
 const h=synthetic(bound.old.find(c=>c.key===name));
 assert.equal(h.run(),"specified-old-red-confirmed");
 const bad=structuredClone(h.raw),failed=bad.testResults.flatMap(x=>x.assertionResults).find(x=>x.status==="failed");
 failed.failureMessages=["AssertionError: unrelated"];
 assert.equal(h.run(h.list,bad),"incomplete");
 }
 const h=synthetic(bound.old.find(c=>c.key==="machine"));
 assert.equal(h.run(),"passed");
 const wrong=structuredClone(h.raw);const rows=wrong.testResults[0].assertionResults,skip=rows.find(x=>x.status==="pending"),pass=rows.find(x=>x.status==="passed");skip.status="passed";pass.status="pending";
 assert.equal(h.run(h.list,wrong),"incomplete");
 const extra=structuredClone(h.raw);extra.testResults[0].assertionResults.find(x=>x.status==="passed").status="todo";
 assert.equal(h.run(h.list,extra),"incomplete");
 assert.equal(h.run(h.list,h.raw,{...h.independent,ended:null}),"incomplete");
});
