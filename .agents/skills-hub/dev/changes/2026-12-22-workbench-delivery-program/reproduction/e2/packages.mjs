import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { load, hash, now, measure, requireThat, detail, skip } from './observations.mjs';

const vaultId='vault-e2fixed64';
const size=8*1024*1024;
const createdAt='2026-01-01T00:00:00Z';
const json = v=>Buffer.from(JSON.stringify(v,null,2)+'\n');
function prepare(zip,record) {
  // Use the vault's existing codec with fixed bytes, entry order, timestamps and compression.
  const {zipSync} = createRequire(path.resolve('packages/vault/package.json'))('fflate');
  const data = {'.huhu/vault.json':json({kind:'huhu-vault',id:vaultId,name:'Fixed64',formatVersion:1,createdAt})};
  for(let i=0;i<8;i++)
    data['blob-'+i+'.bin']=createHash('shake256',{outputLength:size}).update('huhu-e2-fixture-v1-'+i).digest();
  const files = Object.entries(data).map(([path,bytes])=>({path,size:bytes.length,sha256:hash(bytes)}));
  data['huhu-package.json']=json({format:'huhu-package',version:1,vaultId,vaultName:'Fixed64',createdAt,files});
  const bytes=zipSync(data,{level:6,mtime:new Date(2026,0,1,0,0,0)});
  fs.writeFileSync(zip,bytes,{flag:'wx'});
  const fixture={files,zipBytes:bytes.length,zipSHA256:hash(bytes),payloadBytes:8*size};
  fs.writeFileSync(record,json(fixture),{flag:'wx'});
  return fixture;
}
const stages = dir=>fs.readdirSync(dir).filter(name=>name.startsWith('.huhu-import-'));

function exactOutput(target,fixture) {
  const expected=new Set(['.huhu/',...fixture.files.map(f=>f.path)]);
  const actual=[];
  function walk(dir,prefix='') {
    requireThat(fs.lstatSync(dir).isDirectory(),'unexpected-output-directory');
    for (const entry of fs.readdirSync(dir,{withFileTypes:true})) {
      const relative=prefix+entry.name+(entry.isDirectory()?'/':'');
      requireThat(!entry.isSymbolicLink() && (entry.isDirectory() || entry.isFile()) &&
        expected.delete(relative),'extra-or-unsafe-output');
      actual.push(relative);
      if (entry.isDirectory()) walk(path.join(dir,entry.name),relative);
      else requireThat(fs.lstatSync(path.join(dir,entry.name)).nlink===1,'linked-output');
    }
  }
  walk(target);
  requireThat(!expected.size,'missing-output');
  return hash(JSON.stringify(actual.sort()));
}

export async function packages(phase,scratch) {
  const zip=path.join(scratch,'fixed.zip'), record=path.join(scratch,'manifest.json');
  const modeFile=path.join(scratch,'import-mode');
  if (phase==='prepare') {
    await measure('fixture64',{payloadMiB:64},()=>prepare(zip,record),f=>{
      requireThat(f.files.length===9 && f.zipSHA256===hash(fs.readFileSync(zip)),'bad-package-fixture');
      return {zipSHA256:f.zipSHA256,zipBytes:f.zipBytes,payloadBytes:f.payloadBytes,
        files:f.files.map(({path:relative,...file})=>({...file,pathHash:hash(relative)}))};
    });
    return;
  }
  const {importPackage}=await load('packages/vault/src/index.ts');
  const fixture=JSON.parse(fs.readFileSync(record,'utf8'));
  const target=path.join(scratch,phase+'-output');
  requireThat(fixture.zipSHA256==='526b0c2406f002e7d64d226a5aa58f6aac7b5f6bd807a9dbef4b2a18fe3c07ab' &&
    fs.statSync(zip).size===fixture.zipBytes && !fs.existsSync(target) && !stages(scratch).length,'package-start-state');
  const controller=new AbortController();
  const opts={signal:controller.signal};
  if (phase==='import') {
    let mode;
    try {
      await measure('package.import',{zipSHA256:fixture.zipSHA256,payloadBytes:fixture.payloadBytes},()=>{
        const result=importPackage(zip,target,opts);
        mode=typeof result?.then==='function' ? 'async':'sync';
        return result;
      },r=>{
        // Readback deliberately follows the timed import and the high-water RSS snapshot.
        requireThat(r.vaultId===vaultId && r.files===9 && !stages(scratch).length,'import-count-or-staging');
        const outputSetHash=exactOutput(target,fixture);
        const equal = fixture.files.every(f=>{
          const bytes=fs.readFileSync(path.join(target,f.path));
          return bytes.length===f.size && hash(bytes)===f.sha256;
        });
        requireThat(equal && hash(fs.readFileSync(zip))===fixture.zipSHA256,'import-byte-mismatch');
        fs.writeFileSync(modeFile,mode,{flag:'wx'});
        return {mode,files:r.files,verified:9,staging:0,outputSetHash};
      });
    } finally {
      detail('importState',{mode,published:fs.existsSync(target),leftover:stages(scratch).length,
        archiveUnchanged:hash(fs.readFileSync(zip))===fixture.zipSHA256});
    }
    return;
  }
  if (!fs.existsSync(modeFile)) return skip('package.cancel','import-not-verified');
  if (fs.readFileSync(modeFile,'utf8')!=='async') return skip('package.cancel','synchronous-api-no-cancel');
  await measure('package.cancel',{zipSHA256:fixture.zipSHA256,trigger:'first nonempty blob in private stage'},async()=>{
    const start=now();
    let abortedAt, poll, cause, inspectFailed=false, progress=0, polls=0, written=0, allBytes=0;
    let sizes=[];
    const inspect=()=>{
      try {
        polls++;
        const roots=stages(scratch);
        requireThat(roots.length<=1,'multiple-stages');
        if(roots.length) {
          const dir=path.join(scratch,roots[0]);
          requireThat(fs.lstatSync(dir).isDirectory(),'invalid-stage');
          const observed=fixture.files.map(f=>{
            const stat=fs.lstatSync(path.join(dir,f.path),{throwIfNoEntry:false});
            requireThat(!stat || (stat.isFile() && stat.size<=f.size),'invalid-progress');
            return stat?.size ?? 0;
          });
          progress=observed[1];
          if(progress>0){
            sizes=observed;
            allBytes=sizes.reduce((n,x)=>n+x,0);
            written=allBytes-sizes[0];
            abortedAt=now();
            controller.abort();
            return;
          }
        }
        poll=setImmediate(inspect);
      } catch {
        inspectFailed=true;
        controller.abort();
      }
    };
    poll=setImmediate(inspect);
    try { await importPackage(zip,target,opts); }
    catch(e) { cause=e; }
    finally { clearImmediate(poll); }
    const end=now();
    const result={progress,polls,inspectFailed,sizes,allBytes,payloadWritten:written,
      fraction:written/fixture.payloadBytes,untilAbortMs:abortedAt===undefined?null:abortedAt-start,
      cleanupMs:abortedAt===undefined?null:end-abortedAt,
      rejected:!!cause,exactAbort:abortedAt!==undefined && cause===controller.signal.reason,
      published:fs.existsSync(target),leftover:stages(scratch).length};
    detail('cancel-observed',result);
    return result;
  },r=>{
    requireThat(!r.inspectFailed,'cancel-inspection-failed');
    requireThat(r.untilAbortMs!==null,r.rejected?'import-failed-before-abort':'cancel-window-missed');
    requireThat(r.progress>0 && r.payloadWritten>=r.progress && r.fraction>0 && r.fraction<1 &&
      r.sizes[0]===fixture.files[0].size,'cancel-progress-outside-window');
    requireThat(r.exactAbort,'wrong-abort-result');
    requireThat(!r.published && r.leftover===0,'cancel-cleanup-failed');
    requireThat(hash(fs.readFileSync(zip))===fixture.zipSHA256,'cancel-archive-changed');
    return r;
  },{metric:r=>r.cleanupMs});
}
