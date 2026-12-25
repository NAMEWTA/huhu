import {test,after} from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {createHash} from "node:crypto";
import {fileURLToPath} from "node:url";
import Reporter,{bound,cohorts,summarizeUnit,verifyControlTapText,qualifyHistoricalOld} from "./workbench-scoped-ordinary-report.mjs";
const here=path.dirname(fileURLToPath(import.meta.url));
const qa=path.resolve(here,"../..");
const scratch=process.env.HUHU_QA_SCRATCH_DIR;
assert.equal(process.cwd(),qa);assert.equal(fs.realpathSync.native(qa),qa);
assert.equal(process.env.HUHU_QA_STAGE,"controls");
assert.equal(process.env.HUHU_QA_STAGE_BEFORE,"");assert.equal(process.env.HUHU_QA_STAGE_AFTER,"");
assert.equal(scratch,path.join(process.env.HUHU_QA_REPORT_DIR,"s"));assert.equal(fs.realpathSync.native(scratch),scratch);
const owned=fs.mkdtempSync(path.join(scratch,"reporter-control-"));
const product=path.join(owned,"product");
fs.mkdirSync(product);
for(const c of cohorts.filter(c=>c.cases.some(x=>x.oldExpected==="failed"))){
 const source=fs.readFileSync(path.join(qa,c.file));
 assert.equal(createHash("sha256").update(source).digest("hex"),c.hash);
 const dest=path.join(product,c.file);
 fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,source);
}
after(()=>fs.rmSync(owned,{recursive:true,force:true}));
let seq=0;
function fixture(key,side){
 const c=cohorts.find(c=>c.key===key);
 const name=side+"-"+key;
 const sha=side==="old"?bound.oldSource:bound.productSource;
 const run=path.join(owned,"run-"+(++seq));fs.mkdirSync(run);
 const entries=c.cases.map(r=>{
  const status=side==="old"?r.oldExpected:r.newExpected;
  const rule=r.expectedOldAssertion;
  const error=status==="failed"?(rule.kind==="line-owner-limit"?`AssertionError: expected ${rule.actual} to be less than or equal to ${rule.limit}`:"AssertionError: expected [ +0 ] to deeply equal []")+"\n    at "+path.join(product,c.file)+":"+rule.line+":19":null;
  return {title:r.title,fullName:r.fullName,ancestorTitles:r.ancestorTitles,status,failureMessages:error?[error]:[]};
 });
 const failed=entries.filter(r=>r.status==="failed").length,passed=c.count-failed,exit=failed?1:0;
 const json={numTotalTestSuites:key==="commit-graph"?2:1,numTotalTests:c.count,numPassedTests:passed,numFailedTests:failed,numPendingTests:0,numTodoTests:0,success:exit===0,testResults:[{name:path.join(product,c.file),status:exit===0?"passed":"failed",assertionResults:entries}]};
 const receipt={protocol:1,version:"3.2.7",stage:name,sha,file:c.file,finished:{fileCount:1,errors:0,fileVerified:true},ended:{moduleCount:1,errors:0,state:exit?"failed":"passed"},stateErrors:0};
 const stage={name,cohort:c,privateReport:path.join(run,"report.json"),receiptFile:path.join(run,"receipt.json")};
 const log=path.join(run,"log");fs.writeFileSync(log,"synthetic reporter control only");
 return {c,stage,sha,exit,json,receipt,log,entries,expected:failed?"specified-old-red-confirmed":"passed"};
}
function run(f){
 fs.writeFileSync(f.stage.privateReport,JSON.stringify(f.json));fs.writeFileSync(f.stage.receiptFile,JSON.stringify(f.receipt));
 return summarizeUnit(f.stage,f.exit,f.log,product,f.sha);
}
for(const side of ["old","new"]) for(const c of cohorts) test(side+" exact "+c.key,()=>{
 const f=fixture(c.key,side), result=run(f);assert.equal(result.verdict,f.expected);assert.equal(result.counts.total,c.count);assert.equal(result.zeroUnhandled,true);
});
const negatives=[
 ["wrong fullName",f=>f.entries[0].fullName="other"],
 ["wrong ancestry",f=>f.entries[0].ancestorTitles=["other"]],
 ["wrong title",f=>f.entries[0].title="other"],
 ["duplicate",f=>f.entries[1]={...f.entries[0]}],
 ["missing",f=>f.entries.pop()],
 ["extra",f=>f.entries.push({...f.entries[0]})],
 ["skip",f=>f.entries[0].status="skipped"],
 ["pending",f=>f.entries[0].status="pending"],
 ["todo",f=>f.entries[0].status="todo"],
 ["bad total",f=>f.json.numTotalTests--],
 ["bad pass",f=>f.json.numPassedTests--],
 ["bad pending",f=>f.json.numPendingTests++],
 ["wrong file",f=>f.json.testResults[0].name=path.join(product,"other.test.ts")],
 ["duplicate file",f=>f.json.testResults.push({...f.json.testResults[0]})],
 ["wrong file status",f=>f.json.testResults[0].status="failed"],
 ["wrong receipt stage",f=>f.receipt.stage="old-history-pager"],
 ["wrong receipt hash",f=>f.receipt.sha=bound.oldSource],
 ["wrong receipt file",f=>f.receipt.file="other.test.ts"],
 ["wrong receipt version",f=>f.receipt.version="3.2.0"],
 ["unhandled start",f=>f.receipt.finished.errors=1],
 ["unhandled end",f=>f.receipt.ended.errors=1],
 ["unhandled final",f=>f.receipt.stateErrors=1],
 ["false file verification",f=>f.receipt.finished.fileVerified=false],
 ["multiple modules",f=>f.receipt.ended.moduleCount=2],
 ["interrupted",f=>f.receipt.ended.state="interrupted"],
 ["wrong exit",f=>f.exit=1],
 ["wrong success",f=>f.json.success=false],
 ["unhandled log",f=>fs.writeFileSync(f.log,"Unhandled Rejection synthetic")],
];
for(const [name,mutate] of negatives)test("reject "+name,()=>{
 const f=fixture("history-pager","new");mutate(f);assert.equal(run(f).verdict,"incomplete");
});
for(const [name,mutate] of [
 ["wrong line",f=>f.entries[0].failureMessages[0]=f.entries[0].failureMessages[0].replace(":11:19",":12:19")],
 ["wrong numeric assertion",f=>f.entries[0].failureMessages[0]=f.entries[0].failureMessages[0].replace("expected 1184","expected 1190")],
 ["nonassertion failure",f=>f.entries[0].failureMessages[0]=f.entries[0].failureMessages[0].replace("AssertionError:","TypeError:")],
 ["wrong red stack path",f=>f.entries[0].failureMessages[0]=f.entries[0].failureMessages[0].replace(path.join(product,f.c.file),path.join(product,"other.ts"))],
 ["missing red",f=>{f.entries[0].status="passed";f.entries[0].failureMessages=[];}],
 ["red side success",f=>f.exit=0],
 ["arbitrary other failure",f=>f.entries[0].failureMessages.push("synthetic unrelated additional failure")],
])test("reject structural old "+name,()=>{const f=fixture("safe-structure","old");mutate(f);assert.equal(run(f).verdict,"incomplete");});
test("reject old ledger unrelated assertion",()=>{
 const f=fixture("ledger-motion","old"),row=f.entries.find(x=>x.status==="failed");
 row.failureMessages[0]=row.failureMessages[0].replace("to deeply equal []","to be false");
 assert.equal(run(f).verdict,"incomplete");
});
test("reject old ledger wrong case substituted",()=>{
 const f=fixture("ledger-motion","old"),row=f.entries.find(x=>x.status==="failed"),other=f.entries[0];
 other.status="failed";other.failureMessages=row.failureMessages;row.status="passed";row.failureMessages=[];
 assert.equal(run(f).verdict,"incomplete");
});
test("reject wrong source side",()=>{const f=fixture("history-pager","new");f.sha=bound.oldSource;assert.throws(()=>run(f));});
test("reject unreadable private report",()=>{const f=fixture("history-pager","new");assert.throws(()=>summarizeUnit(f.stage,f.exit,f.log,product,f.sha));});
test("reporter requires both real hooks and exact side, synthetic hook controls only",()=>{
 const cwd=process.cwd(), keys=["HUHU_QA_CASE_FILE","HUHU_QA_CASE_STAGE","HUHU_QA_CASE_SHA","HUHU_QA_PRODUCT_DIR","HUHU_QA_REPORT_DIR","HUHU_QA_VITEST_RECEIPT"], save=Object.fromEntries(keys.map(k=>[k,process.env[k]]));
 const c=cohorts[0];
 try{
  fs.mkdirSync(path.join(product,"node_modules/vitest"),{recursive:true});
  fs.writeFileSync(path.join(product,"node_modules/vitest/package.json"),'{"version":"3.2.7"}');
  const dest=path.join(owned,"old-"+c.key+"-vitest-receipt.json");
  process.chdir(product);Object.assign(process.env,{HUHU_QA_CASE_FILE:c.file,HUHU_QA_CASE_STAGE:"old-"+c.key,HUHU_QA_CASE_SHA:bound.oldSource,HUHU_QA_PRODUCT_DIR:product,HUHU_QA_REPORT_DIR:owned,HUHU_QA_VITEST_RECEIPT:dest});
  const reporter=new Reporter();reporter.onInit({state:{getUnhandledErrors:()=>[]}});
  reporter.onFinished([{filepath:path.join(product,c.file)}],[]);
  assert.equal(fs.existsSync(dest),false);
  reporter.onTestRunEnd([{}],[],"passed");assert.equal(JSON.parse(fs.readFileSync(dest)).sha,bound.oldSource);
  process.env.HUHU_QA_CASE_SHA=bound.productSource;
  const bad=new Reporter();bad.onInit({state:{getUnhandledErrors:()=>[]}});
  bad.onFinished([{filepath:path.join(product,c.file)}],[]);
  assert.throws(()=>bad.onTestRunEnd([{}],[],"passed"));
 }finally{process.chdir(cwd);for(const k of keys){if(save[k]===undefined)delete process.env[k];else process.env[k]=save[k];}}
});

test("TAP exact flat timing and totals",()=>{
 const raw="TAP version 13\n# Subtest: sample\nok 1 - sample\n  ---\n  duration_ms: 0.1\n  ...\n1..1\n# tests 1\n# suites 0\n# pass 1\n# fail 0\n# cancelled 0\n# skipped 0\n# todo 0\n# duration_ms 0.2\n";
 assert.equal(verifyControlTapText(raw,["sample"],0).ok,true);
});
test("TAP rejects duplicate, skip, altered identity and missing total",()=>{
 const raw="TAP version 13\n# Subtest: sample\nok 1 - sample\n1..1\n# tests 1\n# suites 0\n# pass 1\n# fail 0\n# cancelled 0\n# skipped 0\n# todo 0\n# duration_ms 1\n";
 for(const x of [raw.replace("ok 1 - sample","ok 1 - sample # SKIP"),raw.replace("ok 1 - sample","ok 1 - other"),raw.replace("# tests 1","# tests 1\n# tests 1"),raw.replace("# fail 0\n",""),raw.replace("1..1","1..2")])assert.equal(verifyControlTapText(x,["sample"],0).ok,false);
});

// Historical-case controls check the true reporter's custody function, not the
// product and not a simulated hosted acceptance.
const observedOld=Object.fromEntries(cohorts.map(c=>[c.key,c.oldHash]));
const testHistorical=(edit,hashEdit=()=>{})=>{
 const v=structuredClone(bound.historicalOld), hashes={...observedOld};edit(v);hashEdit(hashes);
 return qualifyHistoricalOld(v,hashes);
};
test("historical exact official 298 registrations 295 pass three specified red",()=>{
 const v=testHistorical(()=>{});assert.equal(v?.qualified,true);assert.deepEqual(v.counts,{registered:298,passed:295,failed:3,skipped:0});assert.equal(v.actualExecutedThisRun,0);
});
test("historical rejects incorrect archive identity",()=>assert.equal(testHistorical(v=>v.archiveSha256="0".repeat(64)),null));
test("historical rejects absent cohort",()=>assert.equal(testHistorical(v=>v.stages.pop()),null));
test("historical rejects changed current old object bytes",()=>assert.equal(testHistorical(()=>{},h=>h["history-pager"]="0".repeat(64)),null));
test("historical rejects changed case status",()=>assert.equal(testHistorical(v=>v.stages[0].cases[0].status="failed"),null));
test("historical rejects wrong designated assertion line",()=>assert.equal(testHistorical(v=>v.stages.flatMap(x=>x.cases).find(x=>x.status==="failed").failure.sourceLine++),null));
test("historical rejects skip replacing pass",()=>assert.equal(testHistorical(v=>v.stages[0].cases[0].status="skipped"),null));
test("historical rejects duplicate case identity",()=>assert.equal(testHistorical(v=>v.stages[0].cases[1]=v.stages[0].cases[0]),null));
