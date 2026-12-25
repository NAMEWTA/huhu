import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { bound, parseDiagnosticMarker, summarizeDiagnostic, summarizeUnit } from "./workbench-scoped-ordinary-report.mjs";
const scratch=process.env.HUHU_QA_SCRATCH_DIR;
if(!path.isAbsolute(scratch??""))throw Error("owned synthetic control scratch unavailable");
const c=bound.diagnosticCohort;
const marker="[homecli-task-directory-writes] ";
const good={beforeSelection:{total:1,byCapability:{"homecli.runtime.prepare":1},other:0},afterSelection:{total:0,byCapability:{},other:0}};
const mark=x=>marker+JSON.stringify(x)+"\n";
const clone=x=>structuredClone(x);
function testInput(cohort,sha,old=false){
  const product=fs.mkdtempSync(path.join(scratch,"report-control-")), file=path.join(product,cohort.file);
  fs.mkdirSync(path.dirname(file),{recursive:true});
  const lines=Array.from({length:c.assertionLine},()=>"");lines[c.assertionLine-1]=c.assertion;
  fs.writeFileSync(file,lines.join("\n"));
  const name=(old?"old-":"new-")+cohort.key, stage={name,cohort,privateReport:path.join(product,"report.json"),receiptFile:path.join(product,"receipt.json")};
  const selected=cohort.cases.find(x=>x.title===c.selectedTitle)??cohort.cases[0];
  const entries=cohort.cases.map(x=>({title:x.title,fullName:x.fullName,ancestorTitles:x.ancestorTitles,status:x===selected?"failed":old?"skipped":"passed",failureMessages:x===selected?[`AssertionError: expected nonempty to deeply equal []\n    at ${file}:${c.assertionLine}:3`]:[]}));
  const json={success:false,numTotalTests:cohort.count,numFailedTests:1,numPassedTests:old?0:cohort.count-1,numPendingTests:old?cohort.count-1:0,numTodoTests:0,numRuntimeErrorTestSuites:0,testResults:[{name:file,status:"failed",assertionResults:entries}]};
  const receipt={protocol:1,version:"3.2.7",stage:name,sha,file:cohort.file,finished:{fileCount:1,fileVerified:true,errors:0},ended:{moduleCount:1,state:"failed",errors:0},stateErrors:0};
  const log=path.join(product,"raw.log");
  function write(){fs.writeFileSync(stage.privateReport,JSON.stringify(json));fs.writeFileSync(stage.receiptFile,JSON.stringify(receipt));fs.writeFileSync(log,old?mark(good):"");}
  return {stage,product,sha,json,receipt,log,write,read:(exit=1)=>old?summarizeDiagnostic(stage,exit,log,product,sha):summarizeUnit(stage,exit,log,product,sha)};
}
test("single diagnostic marker discloses only allowed phase counts",()=>{assert.deepEqual(parseDiagnosticMarker(mark(good)),{valid:true,markerRecords:1,summary:good,rawOmitted:true});});
test("reject absent duplicate unapproved or internally inconsistent markers",()=>{const bad=clone(good);bad.beforeSelection.total=2;const unknown=clone(good);unknown.beforeSelection.byCapability={"unapproved.synthetic":1};for(const log of ["",mark(good)+mark(good),mark(bad),mark(unknown),mark({...good,raw:"not-public"})]){const r=parseDiagnosticMarker(log);assert.equal(r.valid,false);assert.equal(r.summary,null);}});
test("exact old selected red plus eighty-three registered skips qualifies only diagnostic",()=>{const f=testInput(c,bound.oldSource,true);f.write();const r=f.read();assert.equal(r.verdict,"specified-old-red-confirmed");assert.deepEqual(r.counts,{total:84,passed:0,failed:1,unselected:83});assert.equal(r.zeroUnhandled,true);assert.equal(r.originalAssertion,true);});
test("wrong selected case or changed assertion cannot establish old red",()=>{const f=testInput(c,bound.oldSource,true);f.write();const rows=f.json.testResults[0].assertionResults, selected=rows.find(x=>x.status==="failed");selected.status="skipped";rows.find(x=>x!==selected).status="failed";f.write();assert.equal(f.read().verdict,"incomplete");selected.status="failed";rows.find(x=>x!==selected).status="skipped";selected.failureMessages=[selected.failureMessages[0].replace(":"+c.assertionLine+":",":1:")];f.write();assert.equal(f.read().verdict,"incomplete");});
test("real complete new ordinary red keeps zero-unhandled distinct from pass",()=>{const f=testInput(bound.cohorts[0],bound.productSource);f.write();const r=f.read();assert.equal(r.verdict,"incomplete");assert.equal(r.zeroUnhandled,true);assert.equal(r.exactInventory,true);assert.equal(r.counts.failed,1);f.receipt.stateErrors=1;f.write();assert.equal(f.read().zeroUnhandled,false);});
test("full new case must not pass with skips or wrong title",()=>{const f=testInput(bound.cohorts[1],bound.productSource);const row=f.json.testResults[0].assertionResults.find(x=>x.status==="failed");row.status="passed";row.failureMessages=[];f.json.success=true;f.json.numFailedTests=0;f.json.numPassedTests=f.json.numTotalTests;f.json.testResults[0].status="passed";f.receipt.ended.state="passed";f.write();assert.equal(f.read(0).verdict,"passed");row.status="skipped";f.json.numPendingTests=1;f.json.numPassedTests--;f.write();assert.equal(f.read(0).verdict,"incomplete");row.status="passed";row.title="wrong synthetic title";f.json.numPendingTests=0;f.json.numPassedTests++;f.write();assert.equal(f.read(0).exactInventory,false);});
