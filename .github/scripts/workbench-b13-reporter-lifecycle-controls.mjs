import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {cohorts,b13ProductIdentity} from "./workbench-b13-report.mjs";
const sha=(v)=>createHash("sha256").update(v).digest("hex");
const oldQa="38ce6e51ea424198ff705c4b99c170367d89ee5e";
const file=".github/scripts/workbench-b13-report.mjs";
const actualOld=execFileSync("git",["show",oldQa+":"+file],{encoding:"utf8",timeout:15000,maxBuffer:2*1024*1024});
assert.equal(sha(actualOld),"a5478cf5f185ea08eac5b3437776c85cef12f1d06a8dee1acadd4a129802f6c3");
const actualNew=fs.readFileSync(new URL("./workbench-b13-report.mjs",import.meta.url),"utf8");
const product=fs.realpathSync.native(process.cwd());
assert.equal(product,process.env.HUHU_QA_PRODUCT_DIR);
assert.equal(execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim(),b13ProductIdentity.source);
assert.equal(JSON.parse(fs.readFileSync(path.join(product,"node_modules/vitest/package.json"),"utf8")).version,"3.2.7");
const scratch=process.env.HUHU_QA_SCRATCH_DIR;
assert.equal(fs.realpathSync.native(scratch),scratch);
const own=path.join(scratch,"reporter-lifecycle-controls");
fs.mkdirSync(own,{mode:0o700});
assert.equal(fs.realpathSync.native(own),own);
function ctor(source,env) {
  const start=source.indexOf("export default class UnhandledReceiptReporter");
  const end=source.indexOf("function readPrivate(",start);
  assert(start>=0&&end>start);
  const body=source.slice(start,end).replace("export default class","class");
  return new Function("fs","path","process","cohorts","b13ProductIdentity",body+"\nreturn UnhandledReceiptReporter;")(fs,path,{cwd:()=>product,env},cohorts,b13ProductIdentity);
}
let count=0,oldRejected=0,wrongRejected=0,validPassed=0,validFailed=0,oneHookOnly=0,duplicatesRejected=0;
for(const c of cohorts) {
  for(const variant of ["old-source-rejected","new-wrong-source","passed","failed","one-hook-only","duplicate-hook"]){
    const directory=path.join(own,c.key+"-"+variant);
    fs.mkdirSync(directory,{mode:0o700});
    const stage="unit-"+c.key,main=path.join(directory,stage+"-vitest-receipt.json");
    const end=path.join(directory,stage+"-hook-ended.json"),finished=path.join(directory,stage+"-hook-finished.json");
    const env={HUHU_QA_CASE_SHA:variant==="new-wrong-source"?"fa52e534f171fc2f69880c5ffa583ae9133e9d16":b13ProductIdentity.source,
      HUHU_QA_CASE_FILE:c.file,HUHU_QA_CASE_STAGE:stage,HUHU_QA_REPORT_DIR:directory,HUHU_QA_VITEST_RECEIPT:main};
    const C=ctor(variant==="old-source-rejected"?actualOld:actualNew,env),reporter=new C();
    reporter.onInit({state:{getUnhandledErrors:()=>[]}});
    const onFinished=()=>reporter.onFinished([{filepath:path.join(product,c.file)}],[]);
    const onEnd=()=>reporter.onTestRunEnd([{}],[],variant==="failed"?"failed":"passed");
    if(variant==="old-source-rejected"||variant==="new-wrong-source"){
      onFinished();assert(!fs.existsSync(main)&&!fs.existsSync(finished)&&!fs.existsSync(end));
      assert.throws(onEnd,/unverified B13 reporter version, scope or unhandled-error state/);
      assert(!fs.existsSync(main)&&!fs.existsSync(finished)&&!fs.existsSync(end));
      variant==="old-source-rejected"?oldRejected++:wrongRejected++;
    }else if(variant==="one-hook-only"){
      onEnd();assert(fs.existsSync(end)&&!fs.existsSync(main)&&!fs.existsSync(finished));oneHookOnly++;
    }else if(variant==="duplicate-hook"){
      onFinished();assert.throws(onFinished,/missing or duplicate B13 onFinished/);assert(fs.existsSync(finished)&&!fs.existsSync(main)&&!fs.existsSync(end));duplicatesRejected++;
    }else{
      if(variant==="passed"){onFinished();assert(!fs.existsSync(main)&&fs.existsSync(finished));onEnd();}
      else {onEnd();assert(!fs.existsSync(main)&&fs.existsSync(end));onFinished();}
      const result=JSON.parse(fs.readFileSync(main,"utf8"));
      assert.equal(result.sha,b13ProductIdentity.source);
      assert.equal(result.stage,stage);assert.equal(result.file,c.file);assert.equal(result.stateErrors,0);
      assert.equal(result.finished.fileCount,1);assert.equal(result.finished.fileVerified,true);assert.equal(result.finished.errors,0);
      assert.equal(result.ended.moduleCount,1);assert.equal(result.ended.errors,0);assert.equal(result.ended.state,variant);
      const a=JSON.parse(fs.readFileSync(finished,"utf8")),b=JSON.parse(fs.readFileSync(end,"utf8"));
      assert.deepEqual(a,{protocol:1,sha:b13ProductIdentity.source,stage,file:c.file,hook:"finished",observation:result.finished});
      assert.deepEqual(b,{protocol:1,sha:b13ProductIdentity.source,stage,file:c.file,hook:"ended",observation:result.ended});
      variant==="passed"?validPassed++:validFailed++;
    }
    count++;
  }
}
assert.deepEqual({count,oldRejected,wrongRejected,validPassed,validFailed,oneHookOnly,duplicatesRejected},
 {count:12,oldRejected:2,wrongRejected:2,validPassed:2,validFailed:2,oneHookOnly:2,duplicatesRejected:2});
console.log(JSON.stringify({count,oldRejected,wrongRejected,validPassed,validFailed,oneHookOnly,duplicatesRejected,oldSHA256:sha(actualOld),newSHA256:sha(actualNew),source:b13ProductIdentity.source,qualification:false}));
