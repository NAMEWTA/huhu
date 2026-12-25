import path from "node:path";
import {createHash} from "node:crypto";
export function commandFor(scope,qa,own,stage){
 const product=path.join(own,"product"),store=path.join(own,"pnpm-store"),base=scope.productSource,test=scope.formatSelectionThirdOld[0],m3=scope.newProductPathsThird,m4=scope.newProductPathsFourth;

 const f="--store-dir="+store,final=[...new Set([test,...m3,...m4])].sort();
 const commands={"create-product":["git","worktree","add","--detach",product,base],"pnpm-version":["pnpm","--version"],"pnpm-store":["pnpm","store","path",f],"frozen-install":["pnpm","install","--frozen-lockfile",f],"vitest-version":["pnpm","exec","vitest","--version"],
 "third-old-format":["pnpm","exec","oxfmt",test],"third-new-format":["pnpm","exec","oxfmt",...m3],"third-new-lint":["pnpm","exec","oxlint","-c","oxlint.json",...[...new Set([test,...m3])].sort()],
 "fourth-old-format":["pnpm","exec","oxfmt",test],"fourth-new-format":["pnpm","exec","oxfmt",...m4],"fourth-new-lint":["pnpm","exec","oxlint","-c","oxlint.json",...final]};
 const pre=scope.preControlPlan;
 if(stage==="pre-node-version")return ["node","--version"];
 for(const name of pre.syntax)if(stage==="pre-syntax-"+path.basename(name,".mjs"))return ["node","--check",path.join(qa,".github/scripts",name)];
 if(stage==="pre-python-contract")return ["python3",path.join(qa,".github/scripts/workbench-sync-owner-python-controls.py")];
 if(stage==="pre-js-contract")return ["node",path.join(qa,".github/scripts/workbench-sync-owner-controls.mjs")];
 if(Object.hasOwn(commands,stage))return commands[stage];
 const r=scope.proposedTests.find(v=>v.stage===stage);if(!r)return null;
 return ["pnpm","exec","vitest","run",...r.files,"--maxWorkers=1","--minWorkers=1","--reporter=default","--reporter=json","--reporter="+path.join(qa,".github/scripts/workbench-sync-owner-reporter.mjs"),"--outputFile.json="+path.join(own,stage+".json")];
}

export function compareCases(scope,stage,product,m,r,overlay,exit){
 const reject=()=>{throw Error("actual case identity or reporter mismatch");};
 const row=scope.proposedTests.find(x=>x.stage===stage);
 if(!row||!m||!r||!Array.isArray(m.testResults))return reject();
 const expected=scope.caseSets[stage],cases=[],files=new Set();
 for(const f of m.testResults){
  if(!f||typeof f.name!=="string"||!Array.isArray(f.assertionResults))return reject();
  const file=path.relative(product,f.name).split(path.sep).join("/");
  if(!row.files.includes(file)||f.name!==path.join(product,file)||files.has(file))return reject();
  files.add(file);
  for(const a of f.assertionResults){
   if(!a||typeof a.fullName!=="string"||!["passed","failed"].includes(a.status))return reject();
   cases.push({file,title:a.fullName,status:a.status});
  }
 }
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),ids=v=>v.map(x=>x.file+"\0"+x.title).sort();
 const passed=cases.filter(x=>x.status==="passed").length,failed=cases.filter(x=>x.status==="failed").length;
 if(files.size!==row.files.length||!same(ids(cases),ids(expected))||cases.length!==row.expected||
    m.numTotalTests!==cases.length||m.numPassedTests!==passed||m.numFailedTests!==failed||m.numPendingTests!==0||m.numTodoTests!==0||
    r.protocol!==1||r.version!=="3.2.7"||r.source!==scope.productSource||r.stage!==stage||r.overlay!==overlay||
    r.finished?.fileCount!==row.files.length||r.finished.filesVerified!==true||r.finished.errors!==0||
    r.ended?.moduleCount!==row.files.length||r.ended.errors!==0||r.stateErrors!==0)return reject();
 return {cases,registered:cases.length,passed,failed,qualified:passed===row.expected&&failed===0&&exit===0&&r.ended.state==="passed"};
}

// Exact sole .gitattributes CRLF checkout projection, not a generic text
// normalizer. All other Git paths continue to prove raw Git blob bytes.
export function checkoutBlobMatches(rule,file,record,bytes){
 if(!Buffer.isBuffer(bytes)||!record)return false;
 if(file===rule.cmdPath)return record.oid===rule.cmdBlob&&record.mode===rule.cmdMode&&
   bytes.length===rule.cmdCheckoutBytes&&createHash("sha256").update(bytes).digest("hex")===rule.cmdCheckoutSHA256;
 return createHash("sha1").update("blob "+bytes.length+"\0").update(bytes).digest("hex")===record.oid;
}

// Actual prevalidation construction for this sole fixed Git object. Operate
// only on bytes: decoding the .cmd into ASCII corrupts non-ASCII comments.
export function constructExactCmdCheckout(rule,raw){
 const fail=()=>{throw Error("exact fixed Git .cmd byte projection is unverified");};
 if(!Buffer.isBuffer(raw)||rule.cmdPath!=="apps/desktop/resources/bin/huhu.cmd"||
    rule.cmdRawBytes!==415||rule.cmdCheckoutBytes!==424||raw.length!==415||
    rule.cmdRawSHA256!=="0278710499c7da8b85d27a37ebf532587e6c67965ceb4b97d5c8cee3bf3fb71a"||
    rule.cmdCheckoutSHA256!=="46b0e81011a3a557579f4a4e892254f84e3681f381aa7af206291b8511f4b69b"||
    createHash("sha256").update(raw).digest("hex")!==rule.cmdRawSHA256||raw.includes(13))return fail();
 const lf=raw.reduce((n,v)=>n+(v===10?1:0),0),out=Buffer.alloc(raw.length+lf);let i=0;
 if(lf!==9||out.length!==rule.cmdCheckoutBytes)return fail();
 for(const byte of raw){if(byte===10)out[i++]=13;out[i++]=byte;}
 if(i!==out.length||createHash("sha256").update(out).digest("hex")!==rule.cmdCheckoutSHA256)return fail();
 return out;
}
