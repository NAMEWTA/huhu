// QA diagnostic only. Never used by the product or by the 25ms acceptance ledger.
// Usage: node --import <product>/packages/vault/node_modules/tsx/dist/loader.mjs <this> <product> <existing-owned-scratch> <new-out.json>
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { performance } from 'node:perf_hooks';

const [rootArg, scratchArg, outArg] = process.argv.slice(2);
assert(rootArg && scratchArg && outArg && process.argv.length === 5);
const product = fs.realpathSync.native(rootArg), scratch = fs.realpathSync.native(scratchArg);
const out = path.resolve(outArg), outputParent = fs.realpathSync.native(path.dirname(out));
assert.equal(outputParent, path.dirname(out)); assert.equal(scratch, path.resolve(scratchArg));
assert(!fs.existsSync(out), 'immutable output already exists'); assert(!fs.lstatSync(outputParent).isSymbolicLink());
assert.equal(fs.realpathSync.native(process.cwd()), product);
const target = 'f7d9fd95a88d07b29976e79dd7fbd06c1000259e', originalCorpus = '3fe4c3c9cf3f52aabd0ea3ffea1d1f433146e36e9ec09abf620e110008570fb7';
const git = (...args) => execFileSync('git', args, {cwd:product,encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim();
assert.equal(git('rev-parse','HEAD'),target);
const sourcePaths=['packages/kernel/src/knowledge-access.ts','packages/kernel/src/capabilities/vault.ts','packages/kernel/src/dispatcher.ts','packages/kernel/src/search-path-syntax.ts','packages/kernel/test/search-restricted-fixture.ts','packages/vault/src/index/search.ts','packages/vault/src/index/vault-index.ts','pnpm-lock.yaml'];
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const sourceSha256 = Object.fromEntries(sourcePaths.map(file => {
  const bytes=fs.readFileSync(path.join(product,file));
  assert.equal(git('hash-object','--',file),git('rev-parse','HEAD:'+file),'dirty product source');
  return [file,sha(bytes)];
}));
const emptyTimer = () => ({ calls:0, ms:0 });
const newFiles = () => Object.fromEntries(['native','plain','lstat'].map(kind => [kind,Object.fromEntries(['root','doc','other'].map(slot=>[slot,emptyTimer()]))]));
const newPhase = () => ({searchCalls:0,allowed:0,denied:0,rejected:0,searchInclusiveMs:0,confirmedCases:0,confirmedInclusiveMs:0,files:newFiles()});
let active=null;
const nativeFs=fs.realpathSync.native, plainFs=fs.realpathSync, lstatFs=fs.lstatSync;
function measured(original,kind,receiver,args){
  const a=active;
  if(!a)return Reflect.apply(original,receiver,args);
  const t=performance.now();
  try { return Reflect.apply(original,receiver,args); }
  finally {
    const elapsed=performance.now()-t;
    const candidate=args[0];
    const slot=candidate===a.root?'root':(typeof candidate==='string'&&a.docs.has(candidate)?'doc':'other');
    const total=a.files[kind][slot];total.calls++;total.ms+=elapsed;
    if(a.phase){const part=a.phase.files[kind][slot];part.calls++;part.ms+=elapsed;}
  }
}
function real(...args){return measured(plainFs,'plain',this,args);}
Object.defineProperty(real,'native',{...Object.getOwnPropertyDescriptor(plainFs,'native'),value:function(...args){return measured(nativeFs,'native',this,args);}});
function lstat(...args){return measured(lstatFs,'lstat',this,args);}
function wrapFS(){fs.realpathSync=real;fs.lstatSync=lstat;syncBuiltinESMExports();}
function unwrapFS(){assert.equal(fs.realpathSync,real);assert.equal(fs.lstatSync,lstat);fs.realpathSync=plainFs;fs.lstatSync=lstatFs;syncBuiltinESMExports();}
function wrapProduct(f){
  const oldGuard=f.gate.guard,oldConfirmed=f.index.confirmedSearchFileKey;
  f.gate.guard=function(...args){
    const result=Reflect.apply(oldGuard,this,args),a=active;
    if(!a)return result;
    const original=result.searchIdentity;
    let phase;
    result.searchIdentity=function(...params){
      if(!phase){phase=newPhase();a.phases.push(phase);}
      const previous=a.phase; a.phase=phase;
      const t=performance.now();let returned=false;
      try {
        const value=Reflect.apply(original,this,params);returned=true;
        if(value===false)phase.denied++;else phase.allowed++;
        return value;
      } finally {
        phase.searchCalls++;phase.searchInclusiveMs+=performance.now()-t;
        if(!returned)phase.rejected++;
        a.phase=previous;
        a.lastPath=params[0];a.lastPhase=phase;
      }
    };
    return result;
  };
  f.index.confirmedSearchFileKey=function(...args){
    const a=active;
    if(!a)return Reflect.apply(oldConfirmed,this,args);
    assert(a.lastPhase && a.lastPath===args[0], 'fresh source-key check did not follow its live admission');
    const phase=a.lastPhase;const previous=a.phase;a.phase=phase;
    const t=performance.now();
    try { return Reflect.apply(oldConfirmed,this,args); }
    finally {
      phase.confirmedCases++;phase.confirmedInclusiveMs+=performance.now()-t;
      a.phase=previous;a.lastPhase=null;a.lastPath=null;
    }
  };
  return ()=>{f.gate.guard=oldGuard;f.index.confirmedSearchFileKey=oldConfirmed;};
}
const rows=[];
const bootstrap=fs.mkdtempSync(path.join(scratch,'.a12-path-cost-'));
const bootstrapStat=fs.lstatSync(bootstrap,{bigint:true});
let rootDepth,rootByteLength,relativeShape,corpusSha256,verifiedAudits=0;
const fixturePath=path.join(bootstrap,'scope');
fs.mkdirSync(fixturePath,{mode:0o700});
wrapFS();
try {
  const api=await import(pathToFileURL(path.join(product,'packages/kernel/test/search-restricted-fixture.ts')).href);
  const f=await api.fixture(fixturePath,10000,498);
  const restore=wrapProduct(f);
  try {
    assert.equal(f.index.counts().notes,10000);assert.equal(f.docs.length,10000);assert.equal(f.index.indexing,false);
    corpusSha256=sha(JSON.stringify(f.docs));assert.equal(corpusSha256,originalCorpus);
    const abs=fs.realpathSync.native(fixturePath); assert.equal(abs,fixturePath, 'this sample measures normal fixture paths');
    const absoluteDocs=new Set(f.docs.map(doc=>path.join(abs,doc.path)));
    assert.equal(absoluteDocs.size,10000);rootDepth=abs.split(path.sep).filter(Boolean).length;rootByteLength=Buffer.byteLength(abs);
    const depths=f.docs.map(d=>d.path.split('/').length),lengths=f.docs.map(d=>Buffer.byteLength(d.path));
    relativeShape={depthMin:Math.min(...depths),depthMax:Math.max(...depths),byteMin:Math.min(...lengths),byteMax:Math.max(...lengths)};
    let seq=0;
    for(const pct of [0,1,10,50,100]){
      const visible=f.docs.slice(0,pct*100);
      f.config.state={...api.policy(pct),revision:++seq};f.config.exposed=true;
      assert(f.guarded.discover('cli').some(d=>d.name==='vault.search'));
      for(const [kind,term] of [['rare',api.rare],['wide',api.wide],['miss','absent']]){
        const expected=api.expected(visible,term), invoke=id=>f.call('cli',term,true,id);
        const warm=await invoke('profile-warm-'+(++seq));api.verify(warm,expected);
        for(let n=1;n<=3;n++){
          const a={root:abs,docs:absoluteDocs,phase:null,lastPath:null,lastPhase:null,files:newFiles(),phases:[]};
          assert.equal(active,null);active=a;
          const cpu=process.cpuUsage(),t=performance.now();let elapsedMs,cpuUs,got;
          try {got=await invoke('profile-hot-'+(++seq));}
          finally {elapsedMs=performance.now()-t;cpuUs=process.cpuUsage(cpu);active=null;}
          api.verify(got,expected);
          assert.equal(a.phases.length,3,'ranking and both delivery guards must be independently active');
          for(const phase of a.phases){
            assert.equal(phase.searchCalls,10000);
            assert.equal(phase.allowed,visible.length);assert.equal(phase.denied,10000-visible.length);assert.equal(phase.rejected,0);
            assert.equal(phase.confirmedCases,visible.length);
            assert(phase.files.native.root.calls>=visible.length && phase.files.native.doc.calls>=visible.length);
            assert(phase.files.lstat.doc.calls>=visible.length);
            if(!visible.length)for(const op of ['native','plain','lstat'])for(const slot of ['root','doc','other'])assert.equal(phase.files[op][slot].calls,0);
          }
          const last=f.audit.list().at(-1);assert(last && last.code==='OK' && last.entry==='cli' && last.capability==='vault.search');
          verifiedAudits++;
          rows.push({pct,kind,n,visible:visible.length,hits:got.data.hits.length,elapsedMs,cpuUs,files:a.files,phases:a.phases});
        }
      }
    }
    assert.equal(rows.length,45);assert.equal(verifiedAudits,45);
  }finally {
    restore();
    try {await f.index.close();}finally{await f[Symbol.asyncDispose]();}
  }
}finally {
  unwrapFS();
  const st=fs.lstatSync(bootstrap,{bigint:true});
  assert.equal(st.dev,bootstrapStat.dev);assert.equal(st.ino,bootstrapStat.ino);assert.equal(fs.realpathSync.native(bootstrap),bootstrap);
  assert.equal(path.dirname(bootstrap),scratch);assert(path.basename(bootstrap).startsWith('.a12-path-cost-'));
  fs.rmSync(bootstrap,{recursive:true,force:false});
}
const receipt={version:1,purpose:'Independent first-party diagnostic: unchanged product, live native root vs file and source confirmation per ranked/delivery guard; not the uninstrumented 255-case p95 ledger.',
  product:target,sourceSha256,corpusSha256,plan:{size:10000,tiers:[0,1,10,50,100],queries:['rare','wide','miss'],warmPerQuery:1,hotPerQuery:3,rows:45,guardVisitsPerRow:30000,allOriginalSourceChecks:true},
  versions:{node:process.version,sqlite:process.versions.sqlite,platform:process.platform,arch:process.arch},rootDepth,rootByteLength,relativeShape,
  counting:'root equality and seeded absolute file Set classify only after the underlying filesystem operation returns/throws; no authorization or OS result is reused. Native, nonnative and lstat timings are per actual call. Per-guard and row filesystem timers overlap; no additive inclusive guard arithmetic. CPU includes collector overhead; strings/paths/identities/bytes are never emitted.',
  verifiedAudits,rows};
fs.writeFileSync(out,JSON.stringify(receipt)+'\n',{flag:'wx',mode:0o600});
