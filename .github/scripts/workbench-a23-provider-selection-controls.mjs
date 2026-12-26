import assert from "node:assert/strict";
import path from "node:path";
import {stripVTControlCharacters} from "node:util";
export function verifyProviderSelectionControls(reporterSource, cohorts) {
  const slice=(from,to)=>reporterSource.slice(reporterSource.indexOf(from),reporterSource.indexOf(to));
  const code=(slice("function failureKind(","// Vitest 3.2.7")+slice("function unhandledReceipt(","export function unavailableManifest(")).replace("export function summarizeManifest","function summarizeManifest");
  let payload,receipt,log;
  const fs={readFileSync(name){if(name==="report")return JSON.stringify(payload);if(name==="receipt")return JSON.stringify(receipt);assert.equal(name,"log");return log;}};
  const summarize=new Function("fs","path","stripVTControlCharacters",code+"\nreturn summarizeManifest;")(fs,path.posix,stripVTControlCharacters);
  const product="/owned/product",sha="a".repeat(40);
  let positive=0,negative=0;
  for(const c of cohorts){
    assert.equal(c.selectedTitles.length,1);
    const selected=c.selectedTitles[0],expectedSuiteCount=1+c.ancestors.length;
    const init=()=>{
      receipt={protocol:1,version:"3.2.7",stage:c.stage,sha,file:c.file,finished:{fileCount:1,errors:0,fileVerified:true},ended:{moduleCount:1,errors:0,state:"passed"},stateErrors:0};
      const cases=c.titles.map(title=>({title,ancestorTitles:["",...c.ancestors],fullName:["",...c.ancestors,title].join(" "),status:title===selected?"passed":"skipped",...(title===selected&&{duration:10})}));
      payload={numPassedTests:1,numFailedTests:0,numPendingTests:cases.length-1,numTodoTests:0,numTotalTests:cases.length,numTotalTestSuites:expectedSuiteCount,numPassedTestSuites:expectedSuiteCount,numFailedTestSuites:0,numPendingTestSuites:0,success:true,testResults:[{name:product+"/"+c.file,status:"passed",message:"",assertionResults:cases}]};
      log="";
    };
    const run=(exit=0)=>summarize("report","log","receipt",product,c.stage,sha,c,false,exit);
    init();const result=run();assert.equal(result.verdict,"passed");assert.equal(result.selection.expectedSelected,1);
    assert.equal(result.selection.expectedOutside,c.titles.length-1);positive++;
    const chosen=()=>payload.testResults[0].assertionResults.find(x=>x.title===selected);
    const outside=()=>payload.testResults[0].assertionResults.find(x=>x.title!==selected);
    for(const wrong of [()=>chosen().status="skipped",()=>outside().status="passed",()=>chosen().duration=null,()=>outside().status="failed",()=>payload.numPendingTests--,
      ()=>payload.testResults[0].assertionResults.pop(),()=>outside().title="unknown",()=>receipt.stateErrors=1,()=>payload.numPassedTestSuites++,()=>payload.testResults[0].status="failed"]){
      init();wrong();assert.notEqual(run().verdict,"passed");negative++;
    }
    init();assert.notEqual(run(1).verdict,"passed");negative++;
  }
  assert.equal(positive,4);assert.equal(negative,44);
  return {positive,negative,scope:"synthetic exact selection guards only"};
}
