// CI-only feasibility. This process creates an independent synthetic vault and runs a read-only
// native comparator. Neither algorithm ever authorizes a product request or changes the product.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync,spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { release } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
const target='f7d9fd95a88d07b29976e79dd7fbd06c1000259e';
const [rootArg,scratchArg,outArg]=process.argv.slice(2);assert(rootArg&&scratchArg&&outArg&&process.argv.length===5);
assert.equal(process.platform,'linux');assert.equal(process.env.NODE_ENV,'production');
const root=fs.realpathSync.native(rootArg),scratch=fs.realpathSync.native(scratchArg),out=path.resolve(outArg),outDir=fs.realpathSync.native(path.dirname(out));
assert.equal(scratch,path.resolve(scratchArg));assert.equal(outDir,path.dirname(out));assert.equal(fs.realpathSync.native(process.cwd()),root);assert(!fs.existsSync(out));
const git=(...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim();
const sh=b=>createHash('sha256').update(b).digest('hex');
const seedFile='packages/kernel/test/search-restricted-fixture.ts';
assert.equal(git('rev-parse','HEAD'),target);assert.equal(git('rev-parse','HEAD:'+seedFile),git('hash-object','--',seedFile));
const api=await import(pathToFileURL(path.join(root,seedFile)).href);
const docs=api.corpus(10000),seedSha256=sh(JSON.stringify(docs));
assert.equal(seedSha256,'3fe4c3c9cf3f52aabd0ea3ffea1d1f433146e36e9ec09abf620e110008570fb7');
const own=fs.mkdtempSync(path.join(scratch,'.a12-physical-model-')),ownStat=fs.lstatSync(own,{bigint:true});
const vault=path.join(own,'scope'),bin=path.join(own,'ordinary-live-proof'),source=fileURLToPath(new URL('ordinary-live-proof.c',import.meta.url));
const sourceSha256=sh(fs.readFileSync(source)),disk=[];
let receipt,failed=false;
try {
  fs.mkdirSync(vault,{mode:0o700});
  for(const k of [1,10,50,100])fs.mkdirSync(path.join(vault,'Scoped','g'+k),{recursive:true,mode:0o700});
  for(const [i,doc] of docs.entries()){
    const k=i<100?1:i<1000?10:i<5000?50:100;
    assert.equal(doc.path,'Scoped/g'+k+'/doc'+String(i).padStart(5,'0')+'.md');
    const dest=path.join(vault,doc.path),bytes=Buffer.from(doc.body);
    fs.writeFileSync(dest,bytes,{flag:'wx',mode:0o600});const got=fs.readFileSync(dest);assert(got.equals(bytes));
    disk.push([doc.path,got.length,sh(got)]);
  }
  disk.sort(([a],[b])=>a<b?-1:a>b?1:0);
  const diskSha256=sh(JSON.stringify(disk));assert.equal(diskSha256,'6838f187c527f8a461e0232bb4f690e21b56df5aba9018e0ea5959b60935690f');
  const cc=spawnSync('cc',['-std=c11','-O2','-Wall','-Wextra','-Werror',source,'-o',bin],{cwd:own,encoding:'utf8',timeout:30000,maxBuffer:65536});
  const ccVersion=spawnSync('cc',['-dumpfullversion','-dumpversion'],{cwd:own,encoding:'utf8',timeout:5000,maxBuffer:1024});
  const version=String(ccVersion.stdout||'').trim();const env={hostPlatform:process.platform,arch:process.arch,node:process.version,libuv:process.versions.uv,kernel:release(),compilerVersion:/^\d+(?:\.\d+){0,3}$/.test(version)?version:null,rootDepth:vault.split(path.sep).filter(Boolean).length,absoluteRootBytes:Buffer.byteLength(vault)};
  const meta={product:target,fixtureSourceSha256:sh(fs.readFileSync(path.join(root,seedFile))),modelSourceSha256:sourceSha256,seedSha256,diskSha256,...env,
    scope:'Synthetic healthy ordinary files only. Isolated native timings exclude JS, policy, ranking, event loop, delivery, dynamic reads and cross-platform semantics; NOT a product or threshold result. No OS identity is reused to satisfy a subsequent visit. Hash/real metadata comparisons verify observations only.'};
  if(cc.error || cc.signal || cc.status!==0){receipt={...meta,status:'not-qualified',stage:'compile',code:cc.status??null,signal:cc.signal??null,reason:['native-compiler-or-headers-unavailable',null]};failed=true;}else{
  const cmp=spawnSync(bin,[vault],{cwd:own,encoding:'utf8',timeout:180000,maxBuffer:262144});
  if(cmp.error || cmp.signal || cmp.status!==0){
    const reason=String(cmp.stderr||'').trim().match(/^physical-model ([a-z-]+): errno=(\d{1,4})$/);
    receipt={...meta,status:'not-qualified',code:cmp.status??null,signal:cmp.signal??null,reason:reason?[reason[1],Number(reason[2])]:['native-stage-unavailable',null]};failed=true;
  } else {
    const actual=JSON.parse(cmp.stdout);assert.equal(actual.docs,10000);assert.equal(actual.preflightMatched,10000);assert.equal(actual.passesPerRun,3);assert.equal(actual.warmPerVariant,1);assert.equal(actual.hotPerVariant,3);
    assert.equal(actual.rows.length,32);assert.equal(actual.rowCount,32);
    const seen=new Set();const groups=[];
    for(const row of actual.rows){
      assert([1,10,50,100].includes(row.pct));assert(Number.isInteger(row.n)&&row.n>=0&&row.n<=3);assert.equal(row.warm,row.n===0);assert(['libc-realpath-now','kernel-no-link-now'].includes(row.variant));
      assert([1,2].includes(row.order));assert(Number.isSafeInteger(row.elapsedNs)&&row.elapsedNs>0);
      const expected=row.pct*100*3;for(const k of ['fileLookups','rootLookups','metadataLookups'])assert.equal(row[k],expected);
      const key=[row.pct,row.n,row.variant].join(':');assert(!seen.has(key));seen.add(key);
    }
    for(const pct of [1,10,50,100])for(const variant of ['libc-realpath-now','kernel-no-link-now']){
      const rows=actual.rows.filter(r=>r.pct===pct && r.variant===variant && !r.warm);assert.equal(rows.length,3);
      const ms=rows.map(r=>r.elapsedNs/1e6).sort((a,b)=>a-b);groups.push({pct,variant,minMs:ms[0],medianMs:ms[1],maxMs:ms[2],allModelSamplesWithin25:ms[2]<=25});}
    receipt={...meta,status:'measured-model-only',raw:actual,groups,nextGate:'A lower-level model below the target still proves no cross-platform or live authorization product behavior. If even this model fails, reject the proposed serial ordinary-file native-only shortcut as the sole solution on this host.'};
  }}
}finally{
  const check=fs.lstatSync(own,{bigint:true});assert.equal(check.dev,ownStat.dev);assert.equal(check.ino,ownStat.ino);assert.equal(fs.realpathSync.native(own),own);assert.equal(path.dirname(own),scratch);assert(path.basename(own).startsWith('.a12-physical-model-'));fs.rmSync(own,{recursive:true,force:false});
}
assert(receipt);fs.writeFileSync(out,JSON.stringify(receipt)+'\n',{flag:'wx',mode:0o600});
if(failed)process.exitCode=1;
