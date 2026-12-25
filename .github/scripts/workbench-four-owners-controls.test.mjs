import {test,after} from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {bound,summarizeUnit,verifyControlTapText,verifyOldCssTap} from "./workbench-scoped-ordinary-report.mjs";
const scratch=process.env.HUHU_QA_SCRATCH_DIR;assert.equal(process.env.HUHU_QA_STAGE,"controls");assert.equal(fs.realpathSync.native(scratch),scratch);
const root=fs.mkdtempSync(path.join(scratch,"five-owner-controls-"));const product=path.join(root,"product");fs.mkdirSync(product);let seq=0;
for(const c of [bound.cohorts[0],bound.cohorts.find(x=>x.key==="vault-1")]){const f=path.join(product,c.file);fs.mkdirSync(path.dirname(f),{recursive:true});fs.copyFileSync(path.join(process.cwd(),c.file),f);}
const css=path.join(product,"scripts/check-css-layers.test.mjs");fs.mkdirSync(path.dirname(css),{recursive:true});fs.copyFileSync(path.join(process.cwd(),"scripts/check-css-layers.test.mjs"),css);
after(()=>fs.rmSync(root,{recursive:true,force:true}));
function fixture(key){const c=bound.cohorts.find(x=>x.key===key);const n=c.count,stage={name:"new-"+key,cohort:c};const dir=path.join(root,"run"+(++seq));fs.mkdirSync(dir);stage.privateReport=path.join(dir,"result.json");stage.receiptFile=path.join(dir,"receipt.json");const log=path.join(dir,"log");fs.writeFileSync(log,"");const entries=c.cases.map(x=>({title:x.title,fullName:x.fullName,ancestorTitles:x.ancestorTitles,status:"passed",failureMessages:[]}));const json={numTotalTests:n,numPassedTests:n,numFailedTests:0,numPendingTests:0,numTodoTests:0,numRuntimeErrorTestSuites:0,success:true,testResults:[{name:path.join(product,c.file),status:"passed",assertionResults:entries}]};const receipt={protocol:1,version:"3.2.7",stage:stage.name,sha:bound.productSource,file:c.file,finished:{fileCount:1,fileVerified:true,errors:0},ended:{moduleCount:1,state:"passed",errors:0},stateErrors:0};return {stage,entries,json,receipt,log,exit:0};}
function run(f){fs.writeFileSync(f.stage.privateReport,JSON.stringify(f.json));fs.writeFileSync(f.stage.receiptFile,JSON.stringify(f.receipt));return summarizeUnit(f.stage,f.exit,f.log,product,bound.productSource);}
test("exact Mail ordinary result",()=>assert.equal(run(fixture("mail-motion")).verdict,"passed"));
test("exact Vault nested full names result",()=>assert.equal(run(fixture("vault-1")).verdict,"passed"));
for(const [name,mutate] of [["missing actual title",f=>f.entries.pop()],["repeated title",f=>f.entries[1]={...f.entries[0]}],["wrong ancestor",f=>f.entries[0].ancestorTitles=["wrong"]],["skipped case",f=>f.entries[0].status="skipped"],["unhandled reporter",f=>f.receipt.stateErrors=1],["wrong product source",f=>f.receipt.sha=bound.oldSource]])test("reject "+name,()=>{const f=fixture("vault-1");mutate(f);assert.equal(run(f).verdict,"incomplete");});
const tap="TAP version 13\n# Subtest: example\nok 1 - example\n1..1\n# tests 1\n# suites 0\n# pass 1\n# fail 0\n# cancelled 0\n# skipped 0\n# todo 0\n# duration_ms 0.1\n";
test("exact flat Node TAP zero skips",()=>assert.equal(verifyControlTapText(tap,["example"],0).ok,true));
test("reject wrong TAP count or title",()=>{for(const raw of [tap.replace("ok 1 - example","ok 1 - other"),tap.replace("# skipped 0","# skipped 1"),tap.replace("1..1","1..2")])assert.equal(verifyControlTapText(raw,["example"],0).ok,false);});
const oldTitle=bound.nodeCohorts.find(x=>x.key==="old-css-duplicate").selected[0];
const oldTap=`TAP version 13\n# Subtest: ${oldTitle}\nnot ok 1 - ${oldTitle}\n  ---\n  error: |-\n    0 !== 1\n  code: 'ERR_ASSERTION'\n  expected: 1\n  actual: 0\n  operator: 'strictEqual'\n  stack: |-\n    TestContext.<anonymous> (file://${css}:133:10)\n  ...\n1..1\n# tests 1\n# suites 0\n# pass 0\n# fail 1\n# cancelled 0\n# skipped 0\n# todo 0\n# duration_ms 1\n`;
test("old cross-sheet exact assertion only",()=>assert.equal(verifyOldCssTap(oldTap,product,1).ok,true));
test("reject old cross-sheet wrong case, error, line and success",()=>{for(const t of [oldTap.replace(":133:",":131:"),oldTap.replace("ERR_ASSERTION","other"),oldTap.replace("actual: 0","actual: 1"),oldTap.replace("not ok 1 - "+oldTitle,"not ok 1 - other")])assert.equal(verifyOldCssTap(t,product,1).ok,false);assert.equal(verifyOldCssTap(oldTap,product,0).ok,false);});
