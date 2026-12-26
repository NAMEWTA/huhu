import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {createHash} from "node:crypto";
const sha=b=>createHash("sha256").update(b).digest("hex");
const bound=JSON.parse(fs.readFileSync(new URL("./workbench-joint-scope.json",import.meta.url),"utf8"));
if(process.argv.length!==3||process.argv[2]!=="scale-old-body")throw Error("unknown synthetic body proof");
const product=fs.realpathSync.native(process.cwd());assert.equal(product,process.env.HUHU_QA_PRODUCT_DIR);
assert.equal(process.env.HUHU_QA_STAGE,"old-scale-body");assert.equal(process.env.HUHU_QA_STAGE_BEFORE,bound.oldSource);
const original=fs.readFileSync(path.join(product,bound.oldScaleBody.file));assert.equal(sha(original),bound.oldScaleBody.sha256);
const part=original.toString("utf8").split(/(?<=\n)/).slice(bound.oldScaleBody.startLine-1,bound.oldScaleBody.endLine).join("");
const pinned=fs.readFileSync(new URL("./five-owner-old-scale-driver-fragment.txt",import.meta.url),"utf8");
assert.equal(part,pinned);assert.equal(sha(Buffer.from(part)),bound.oldScaleBody.bodySHA256);
// Exact original driver body with *only* inert ordinary injection. No driver
// import/process, filesystem read or write, application or performance sample.
const run=new Function("row","publish","invoke","dir","mode","scratch","profileDir","path","existsSync","read","record","mkdtempSync","performance",part);
function fixture(commandFailure,sampleFailure,publishFailure){
 let calls=0,publishes=0,samples=0;const originalError=new Error("fixture command"),publishError=new Error("fixture publication");
 const row={arm:"independent"};let reason;
 const invoke=()=>{calls++;if(commandFailure)throw originalError;};
 const publish=()=>{publishes++;if(publishFailure&&publishes===2)throw publishError;};
 const exists=(name)=>{assert.equal(name,"/fixture/sample.json");return true;};
 const read=(name)=>{assert.equal(name,"/fixture/sample.json");samples++;return {treeMs:sampleFailure?"invalid":1,failure:null};};
 try{run(row,publish,invoke,"/fixture","independent","/fixture","/fixture",{join:(a,b)=>`${a}/${b}`},exists,read,x=>x,()=>{throw Error("unused prefix")},{now:()=>0});}catch(e){reason=e;}
 assert.equal(calls,1);assert.equal(samples,1);
 return {publishes,kind:reason===originalError?"original-command":reason===publishError?"publication":reason?.message==="Invalid actual scale sample tree time"?"sample":reason===undefined?"none":"other"};
}
const rows=[fixture(false,false,false),fixture(true,false,false),fixture(true,true,false),fixture(true,false,true)];
assert.deepEqual(rows,[{publishes:2,kind:"none"},{publishes:2,kind:"original-command"},{publishes:1,kind:"sample"},{publishes:2,kind:"publication"}]);
console.log(JSON.stringify({scope:"exact old driver body with ordinary synthetic injected functions; no actual driver or benchmark",bodySHA256:bound.oldScaleBody.bodySHA256,cases:4,rows,oldDoubleErrorLossObserved:true}));
