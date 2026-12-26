// Pure qualification controls invoking the actual production receipt reducers;
// no account, browser, application, product installation or host operation.
import assert from "node:assert/strict";
import test from "node:test";
import { bound, verifyFormatSupply, verifyVitest } from "./workbench-a04-run.mjs";
test("exact nine-path canonical supply admission",()=>{
 const expected=bound.changedSources,allowed=bound.sourceQualification.formatSupplyPaths;
 assert.equal(Object.keys(expected).length,13);assert.equal(allowed.length,9);
 const original=Object.entries(expected).map(([file,v])=>({file,before:v.sha256,after:v.sha256,beforeBytes:v.bytes,afterBytes:v.bytes,idempotent:true,changed:false}));
 const mark=(r)=>({...r,after:r.before==="1".repeat(64)?"2".repeat(64):"1".repeat(64),changed:true});
 const rows=original.map(r=>allowed.includes(r.file)?mark(r):r);
 const ok=verifyFormatSupply(rows,expected,allowed);
 assert.equal(ok.qualified,true);assert.deepEqual(ok.changes,[...allowed].sort());
 assert.equal(verifyFormatSupply(original,expected,allowed).changes.length,0);
 const unauthorized=original.find(r=>!allowed.includes(r.file));
 assert.equal(verifyFormatSupply(rows.map(r=>r.file===unauthorized.file?mark(r):r),expected,allowed).qualified,false);
 for(const bad of [rows.slice(1),rows.concat(rows[0]),rows.map((r,i)=>i? r:{...r,before:"0".repeat(64)}),rows.map((r,i)=>i?r:{...r,idempotent:false}),rows.map((r,i)=>i?r:{...r,changed:!r.changed})])assert.throws(()=>verifyFormatSupply(bad,expected,allowed));
});
test("actual ordinary two-group parser preserves strict membership and zero skips",()=>{
 const product="/synthetic-ordinary-parser-control",h="linux";
 for(const name of ["mail-ordinary","owned-fixture-controls"]){
  const g=bound.groups[name],inventory=[],files=[];
  for(const f of g.files){
   const cases=Array.from({length:g.static_exact_counts[f]},(_,i)=>({title:"case-"+i,ancestorTitles:["control"],status:"passed",failureMessages:[]}));
   for(const c of cases)inventory.push({file:f,name:"control > "+c.title});
   files.push({name:f,status:"passed",assertionResults:cases});
  }
  const n=inventory.length;assert.equal(n,name==="mail-ordinary"?201:10);
  const raw={testResults:files,numTotalTests:n,numPassedTests:n,numFailedTests:0,numPendingTests:0,numTodoTests:0,numPendingTestSuites:0,numFailedTestSuites:0,success:true};
  const stage="unit-"+name,execution={stage,collectExit:0,runExit:0};
  const independent={protocol:1,version:"3.2.7",platform:h,stage,product:bound.productSource,finished:{fileCount:files.length,fileVerified:true,errors:0},ended:{moduleCount:files.length,errors:0,state:"passed"},stateErrors:0};
  const run=(c=inventory,r=raw,i=independent,x=execution,e=0)=>verifyVitest(g,product,c,r,i,x,h,e).verdict;
  assert.equal(run(),"passed");
  assert.equal(run(inventory.slice(1)),"incomplete");
  assert.equal(run(inventory.concat(inventory[0])),"incomplete");
  assert.equal(run(inventory,{...raw,numTodoTests:1}),"incomplete");
  assert.equal(run(inventory,{...raw,numPendingTests:1}),"incomplete");
  assert.equal(run(inventory,raw,{...independent,stateErrors:1}),"incomplete");
  assert.equal(run(inventory,raw,independent,{...execution,collectExit:1}),"incomplete");
  assert.equal(run(inventory,raw,independent,execution,1),"incomplete");
  const altered=structuredClone(raw);altered.testResults[0].assertionResults[0].status="skipped";
  assert.equal(run(inventory,altered),"incomplete");
 }
});
