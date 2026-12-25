// Actual imported pure contract; no runner mimic, no launches, no product data.
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import {commandFor,compareCases,checkoutBlobMatches,constructExactCmdCheckout} from "./workbench-sync-owner-contract.mjs";
const scope=JSON.parse(fs.readFileSync(new URL("./workbench-sync-owner-scope.json",import.meta.url),"utf8"));
const qa="/synthetic/qa",root="/synthetic/run",product=path.join(root,"product"),overlay="a".repeat(64);
const pyCommands=JSON.parse(fs.readFileSync(new URL("./workbench-sync-owner-python-command-controls.json",import.meta.url),"utf8")).commands;
for(const [stage,args] of Object.entries(pyCommands))assert.deepEqual(commandFor(scope,qa,root,stage),args);
assert.equal(commandFor(scope,qa,root,"unregistered-stage"),null);
let positive=0,negative=0,red=0;
function fixture(row){
 const expected=scope.caseSets[row.stage],m={numTotalTests:row.expected,numPassedTests:row.expected,numFailedTests:0,numPendingTests:0,numTodoTests:0,testResults:row.files.map(file=>({name:path.join(product,file),assertionResults:expected.filter(x=>x.file===file).map(x=>({fullName:x.title,status:"passed"}))}))};
 const r={protocol:1,version:"3.2.7",stage:row.stage,source:scope.productSource,overlay,finished:{fileCount:row.files.length,filesVerified:true,errors:0},ended:{moduleCount:row.files.length,errors:0,state:"passed"},stateErrors:0};
 return {m,r};
}
for(const row of scope.proposedTests){
 const run=(m,r,code=0)=>compareCases(scope,row.stage,product,m,r,overlay,code);
 let {m,r}=fixture(row);assert.equal(run(m,r).qualified,true);positive++;
 const next=()=>fixture(row);
 for(const mutate of [
  x=>x.m.testResults.pop(),x=>x.m.testResults.push(structuredClone(x.m.testResults[0])),
  x=>x.m.testResults[0].name=product+"/outside/test.ts",
  x=>x.m.testResults[0].name=product+"/../product/"+row.files[0],
  x=>x.m.testResults[0].assertionResults.pop(),
  x=>x.m.testResults[0].assertionResults[0].fullName+=" wrong",
  x=>x.m.testResults[0].assertionResults[0].status="pending",
  x=>x.m.numPendingTests++,x=>x.m.numTodoTests++,x=>x.m.numFailedTests++,x=>delete x.m.numTodoTests,x=>x.m.numTotalTests++,
  x=>x.r.overlay="b".repeat(64),x=>x.r.source="b".repeat(40),x=>x.r.stage="another",
  x=>x.r.version="3.2.8",x=>x.r.finished.errors++,x=>x.r.finished.filesVerified=false,
  x=>x.r.finished.fileCount++,x=>x.r.ended.moduleCount++,x=>x.r.ended.errors++,x=>x.r.stateErrors++,
 ]){
  const a=next();mutate(a);assert.throws(()=>run(a.m,a.r));negative++;
 }
 ({m,r}=next());m.testResults[0].assertionResults[0].status="failed";m.numPassedTests--;m.numFailedTests++;r.ended.state="failed";
 const observed=run(m,r,1);assert.equal(observed.qualified,false);assert.equal(observed.failed,1);red++;
 ({m,r}=next());assert.equal(run(m,r,124).qualified,false);red++;
}
const projection=scope.checkoutProjection,raw=Buffer.from(projection.rawBase64,"base64"),actual=Buffer.from(projection.checkoutBase64,"base64"),ordinary=Buffer.from(projection.ordinaryBase64,"base64");
const record={oid:projection.cmdBlob,mode:"100644"},other={oid:projection.ordinaryUnrelatedBlob,mode:"100644"};
assert.equal(checkoutBlobMatches(projection,projection.cmdPath,record,actual),true);
assert.equal(checkoutBlobMatches(projection,projection.ordinaryPath,other,ordinary),true);
const changed=Buffer.from(actual);changed[0]^=1;
const firstCR=actual.indexOf(Buffer.from([13,10]));assert(firstCR>=0);
const mixed=Buffer.concat([actual.subarray(0,firstCR),actual.subarray(firstCR+1)]);assert.equal(mixed.length,actual.length-1);
const invalid=[[projection.cmdPath,record,raw],[projection.cmdPath,record,changed],[projection.cmdPath,record,mixed],[projection.ordinaryPath,record,actual],[projection.cmdPath,{oid:"0".repeat(40),mode:"100644"},actual],[projection.cmdPath,{oid:projection.cmdBlob,mode:"100755"},actual],[projection.cmdPath,record,Buffer.concat([actual,Buffer.from([0])])]];
for(const v of invalid)assert.equal(checkoutBlobMatches(projection,...v),false);
const constructed=constructExactCmdCheckout(projection,raw);
assert.deepEqual(constructed,actual);
const rawHigh=raw.filter(x=>x>=128),constructedHigh=constructed.filter(x=>x>=128);
assert.equal(rawHigh.length,57);assert.deepEqual(constructedHigh,rawHigh);
const changedRaw=Buffer.from(raw);const highIndex=changedRaw.findIndex(x=>x>=128);assert(highIndex>=0);changedRaw[highIndex]&=127;
const badProjections=[[projection,changedRaw],[projection,actual],[{...projection,cmdPath:"ordinary.txt"},raw]];
for(const v of badProjections)assert.throws(()=>constructExactCmdCheckout(...v));
console.log(JSON.stringify({actualPureFunctionControls:true,commandCrossLanguageChecks:Object.keys(pyCommands).length,positive,negative,red,projectionPositive:2,projectionNegative:invalid.length,projectionConstructionPositive:1,projectionConstructionNegative:badProjections.length,nonAsciiPreserved:constructedHigh.length,productRan:false,nativeRan:false}));
