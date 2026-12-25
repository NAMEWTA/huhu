import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { bound, summarizeSelected, summarizeUnit, verifyControlTapText } from "./workbench-scoped-ordinary-report.mjs";
const scratch=process.env.HUHU_QA_SCRATCH_DIR;
if(!path.isAbsolute(scratch??""))throw Error("owned synthetic control scratch unavailable");
function fixture(c){
 const old=c.mode!=="full",wanted=new Set(c.selectedTitleIds??[]),product=fs.mkdtempSync(path.join(scratch,"connected-control-")),file=path.join(product,c.file);
 fs.mkdirSync(path.dirname(file),{recursive:true});
 const lines=Array.from({length:4200},()=>"");
 for(const r of c.cases)if(r.expectedOldAssertion)lines[r.expectedOldAssertion.line-1]=r.expectedOldAssertion.assertion;
 fs.writeFileSync(file,lines.join("\n"));
 const name=c.side+"-"+c.key,stage={name,cohort:c,privateReport:path.join(product,"report.json"),receiptFile:path.join(product,"receipt.json")};
 const entries=c.cases.map(r=>{
   const selected=old&&wanted.has(r.titleId),status=old?(selected?r.oldExpected:"skipped"):"passed";
   const m=r.expectedOldAssertion?.kind==="exact-one-write-not-zero"?"expected [ [ 'synthetic' ] ] to have a length of +0 but got 1":r.expectedOldAssertion?.kind==="six-inline-presences-not-zero"?"expected [ synthetic ] to have a length of +0 but got 6":"expected [ synthetic ] to deeply equal []";
   return {title:r.title,fullName:r.fullName,ancestorTitles:r.ancestorTitles,status,failureMessages:status==="failed"?["AssertionError: "+m+"\n    at "+file+":"+r.expectedOldAssertion.line+":3"]:[]};
 });
 const exit=old?1:0,json={success:!old,numTotalTests:c.count,numFailedTests:old?c.expectedSelectedFail:0,numPassedTests:old?c.expectedSelectedPass:c.count,numPendingTests:old?c.unselected:0,numTodoTests:0,numRuntimeErrorTestSuites:0,testResults:[{name:file,status:old?"failed":"passed",assertionResults:entries}]};
 const receipt={protocol:1,version:"3.2.7",stage:name,sha:c.sha,file:c.file,finished:{fileCount:1,fileVerified:true,errors:0},ended:{moduleCount:1,state:old?"failed":"passed",errors:0},stateErrors:0};
 const log=path.join(product,"log");fs.writeFileSync(log,"");
 const read=(code=exit,sha=c.sha)=>{fs.writeFileSync(stage.privateReport,JSON.stringify(json));fs.writeFileSync(stage.receiptFile,JSON.stringify(receipt));return (old?summarizeSelected:summarizeUnit)(stage,code,log,product,sha);};
 return {read,json,entries,receipt,stage};
}
test("three newly selected old assertions and all other registered skips qualify",()=>{const f=fixture(bound.oldCohorts[0]),r=f.read();assert.equal(r.verdict,"specified-old-red-confirmed");assert.deepEqual(r.counts,{total:87,passed:0,failed:3,unselected:84});assert.equal(r.selectedAssertionsQualified,true);});
test("historical original case must not execute again",()=>{const f=fixture(bound.oldCohorts[0]);const prior=f.entries.find(x=>x.title==="任务临时目录只展示真实受控会话的唯一位置，选择后不成为普通启动空间");assert.equal(prior.status,"skipped");prior.status="failed";const selected=f.entries.find(x=>x!==prior&&x.status==="failed");selected.status="skipped";assert.equal(f.read().verdict,"incomplete");});
test("wrong old failure line or missing module cannot qualify",()=>{const f=fixture(bound.oldCohorts[0]),x=f.entries.find(x=>x.status==="failed");const raw=x.failureMessages[0];x.failureMessages=[raw.replace(/:[0-9]+:3$/,":1:3")];assert.equal(f.read().verdict,"incomplete");x.failureMessages=["Error: Cannot find module"];assert.equal(f.read().verdict,"incomplete");});
test("absent or duplicated old registration and pending are not full inventory",()=>{const f=fixture(bound.oldCohorts[0]),tail=f.entries.pop();assert.equal(f.read().verdict,"incomplete");f.entries.push(f.entries[0]);assert.equal(f.read().verdict,"incomplete");f.entries[f.entries.length-1]=tail;const row=f.entries.find(x=>x.status==="skipped");row.status="pending";assert.equal(f.read().verdict,"incomplete");});
test("new complete file pass requires every case and zero unhandled",()=>{const f=fixture(bound.cohorts[0]);assert.equal(f.read().verdict,"passed");f.receipt.stateErrors=1;assert.equal(f.read().verdict,"incomplete");f.receipt.stateErrors=0;f.entries[0].status="skipped";assert.equal(f.read().verdict,"incomplete");});
test("same file wrong immutable SHA is rejected",()=>{const f=fixture(bound.oldCohorts[0]);assert.throws(()=>f.read(1,bound.productSource));f.receipt.sha=bound.productSource;assert.equal(f.read().verdict,"incomplete");});

test("overlay architecture red and ordinary focus PTY green are distinct and both required",()=>{const f=fixture(bound.oldCohorts[1]),r=f.read();assert.equal(r.verdict,"specified-old-red-confirmed");assert.deepEqual(r.counts,{total:90,passed:1,failed:1,unselected:88});assert.equal(r.behaviorPreservationQualified,true);assert.equal(r.architectureIsNotProductDefect,true);const a=f.entries.find(x=>x.status==="failed"),b=f.entries.find(x=>x.status==="passed");[a.status,b.status]=[b.status,a.status];assert.equal(f.read().verdict,"incomplete");});
test("overlay architecture six-inline failure must be exactly original assertion",()=>{const f=fixture(bound.oldCohorts[1]),a=f.entries.find(x=>x.status==="failed"),original=a.failureMessages[0];a.failureMessages=[original.replace("got 6","got 1")];assert.equal(f.read().verdict,"incomplete");a.failureMessages=[original.replace(/:4121:3$/ ,":4122:3")];assert.equal(f.read().verdict,"incomplete");a.failureMessages=["Error: Cannot find module"];assert.equal(f.read().verdict,"incomplete");});
test("overlay ordinary behavioral pass cannot be skipped or carry hidden failure or unhandled",()=>{const f=fixture(bound.oldCohorts[1]),row=f.entries.find(x=>x.status==="passed");row.status="skipped";assert.equal(f.read().verdict,"incomplete");row.status="passed";row.failureMessages=["unexpected"] ;assert.equal(f.read().verdict,"incomplete");row.failureMessages=[];f.receipt.ended.errors=1;assert.equal(f.read().verdict,"incomplete");});
test("overlay selection cannot replay historical marker or misbind a different immutable old source",()=>{const f=fixture(bound.oldCohorts[1]),prior=f.entries.find(x=>x.title==="任务临时目录只展示真实受控会话的唯一位置，选择后不成为普通启动空间");assert.equal(prior.status,"skipped");prior.status="passed";assert.equal(f.read().verdict,"incomplete");assert.throws(()=>f.read(1,bound.oldSource));});
test("strict TAP rejects default-style output and any false final counts",()=>{const names=["one","two"],t="TAP version 13\n# Subtest: one\nok 1 - one\n# Subtest: two\nok 2 - two\n1..2\n# tests 2\n# suites 0\n# pass 2\n# fail 0\n# cancelled 0\n# skipped 0\n# todo 0\n# duration_ms 1.5\n";assert.equal(verifyControlTapText(t,names,0).ok,true);assert.equal(verifyControlTapText("✔ one\n✔ two\nℹ tests 2\n",names,0).ok,false);assert.equal(verifyControlTapText(t.replace("# skipped 0","# skipped 1"),names,0).ok,false);assert.equal(verifyControlTapText(t.replace("ok 2 - two","ok 1 - one"),names,0).ok,false);});
