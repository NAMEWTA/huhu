// Scoped observation of the known synthetic 2,000-file watch fixture only.
// Imported before boot loads the product, in the separate explicitly instrumented worker only.
import fs from "node:fs";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { syncBuiltinESMExports } from "node:module";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";

const ownWrite = fs.writeFileSync, ownRename = fs.renameSync;
let active;
const timer = () => ({ calls:0, completed:0, failed:0, inclusiveMs:0, maxMs:0 });
function observed(t, action) {
  const at = performance.now(); t.calls++;
  try { const value=action(); t.completed++; return value; } catch(error) { t.failed++; throw error; }
  finally { const ms=performance.now()-at; t.inclusiveMs+=ms; t.maxMs=Math.max(t.maxMs,ms); }
}
const shape = /^[a-f0-9]{64}\.json\.[a-f0-9-]{36}\.tmp$/;
fs.writeFileSync = function (...args) {
  const ctx=active?.journal, name=args[0], options=args[2];
  if (!ctx || typeof name!=="string" || path.dirname(name)!==active.journalDir || !shape.test(path.basename(name))) return Reflect.apply(ownWrite,this,args);
  const measured = ctx.batch;
  if (options && typeof options==="object" && options.flush===true && options.flag==="wx" && options.mode===0o600) ctx.flushRequests++;
  const result=observed(measured.flushWrite,()=>Reflect.apply(ownWrite,this,args));
  ctx.returnedWrite=name;
  return result;
};
fs.renameSync = function (...args) {
  const ctx=active?.journal, [source,target]=args;
  if (!ctx || source!==ctx.returnedWrite || typeof target!=="string" || path.dirname(target)!==active.journalDir ||
      !/^[a-f0-9]{64}\.json$/.test(path.basename(target))) return Reflect.apply(ownRename,this,args);
  const result=observed(ctx.batch.atomicRename,()=>Reflect.apply(ownRename,this,args));
  ctx.returnedRename++;
  return result;
};
syncBuiltinESMExports();

function replace(target, key, body) {
  const original=target[key], descriptor=Object.getOwnPropertyDescriptor(target,key);
  if(typeof original!=="function" || descriptor && (!("value" in descriptor) || !descriptor.writable))
    throw new Error("unpinned synchronous observation point");
  target[key]=function(...args){return body(this,args,()=>Reflect.apply(original,this,args));};
  return ()=>{if(descriptor)Object.defineProperty(target,key,descriptor);else delete target[key];};
}
const sumHash = (list) => createHash("sha256").update(JSON.stringify(list)).digest("hex");
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const safeDir = (dir) => { if(!fs.lstatSync(dir).isDirectory() || fs.realpathSync.native(dir)!==dir)throw new Error("uncanonical fixture directory");return dir; };
const fixed = (file,max) => {const st=fs.lstatSync(file); if(!st.isFile() || st.nlink!==1 || st.size>max || fs.realpathSync.native(file)!==file)throw new Error("unexpected fixture artifact");return fs.readFileSync(file);};
const blank = (id,mode) => ({ id,mode,flush:timer(),apply:timer(),publish:timer(),observe:timer(),persist:timer(),flushWrite:timer(),atomicRename:timer(),
  indexedExpected:0,emittedExpected:0,observedInsideEvent:0,persistedInsideEvent:0,flushBackedIntents:0,flushBackedRenames:0 });
function snapshotGit(dir, expected) {
  const gitDir = path.join(dir,".huhu","history","git"), present=new Map();
  if (!fs.existsSync(path.join(gitDir,"HEAD"))) return present;
  safeDir(gitDir);
  const run=(args,input)=>execFileSync("git",["--git-dir="+gitDir,"--no-optional-locks",...args],{
    cwd:dir,input,timeout:60000,maxBuffer:8*1024*1024,stdio:["pipe","pipe","ignore"],
    env:{...process.env, GIT_OPTIONAL_LOCKS:"0", GIT_NO_REPLACE_OBJECTS:"1", GIT_CONFIG_NOSYSTEM:"1"},
  });
  let head;
  try{head=run(["rev-parse","--verify","--quiet","HEAD"]).toString().trim();}
  catch(error){if(error.status===1)return present;throw error;}
  if(!/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(head))throw new Error("unexpected history HEAD");
  const rows=run(["ls-tree","-rz","--full-tree",head,"--","ExternalBurst"]).toString().split("\0").filter(Boolean);
  const ordered=rows.map((row)=>{
    const match=/^100644 blob ([a-f0-9]{40}|[a-f0-9]{64})\t(ExternalBurst\/ext-[0-9]{4}\.md)$/.exec(row);
    if(!match||!expected.has(match[2])||present.has(match[2]))throw new Error("unexpected burst history entry");
    present.set(match[2],false); return {id:match[1],rel:match[2]};
  });
  if (!ordered.length) return present;
  const wire=run(["cat-file","--batch"],ordered.map(({id})=>id+"\n").join(""));
  let pos=0;
  for (const {id,rel} of ordered) {
    const sep=wire.indexOf(10,pos); if(sep<0)throw new Error("truncated history output");
    const header=wire.toString("ascii",pos,sep), m=/^([a-f0-9]{40}|[a-f0-9]{64}) blob ([0-9]+)$/.exec(header);
    if(!m||m[1]!==id)throw new Error("unverified history object");
    const n=Number(m[2]); if(!Number.isInteger(n)||n>65536||n<0||sep+n+1>=wire.length || wire[sep+n+1]!==10)throw new Error("bad history object size");
    const body=wire.subarray(sep+1,sep+1+n); present.set(rel,body.equals(expected.get(rel))); pos=sep+n+2;
  }
  if(pos!==wire.length)throw new Error("extra history object data");
  return present;
}
function snapshotHistory(dir, journalDir, expected) {
  const slots=new Map();
  if (fs.existsSync(journalDir)) {
    safeDir(journalDir);
    const names=fs.readdirSync(journalDir).filter(n=>/^[a-f0-9]{64}\.json$/.test(n));
    for (const name of names) {
      const item=JSON.parse(fixed(path.join(journalDir,name),2*1024*1024).toString());
      if(typeof item.path!=="string" || !expected.has(item.path)) continue;
      if (item.format!==1 || digest(item.path)+".json"!==name || !Array.isArray(item.rows) || item.rows.length!==1 || slots.has(item.path))
        throw new Error("ambiguous burst history journal");
      const row=item.rows[0], bytes=expected.get(item.path);
      const matches=row.source==="external" && row.version===digest(bytes).slice(0,16) &&
        typeof row.bytes==="string" && Buffer.from(row.bytes,"base64").equals(bytes) &&
        /^[a-f0-9-]{36}$/.test(row.id) && row.executable===false;
      slots.set(item.path,matches);
    }
  }
  const git=snapshotGit(dir,expected); let validUnion=0,wrong=0,both=0;
  for(const relative of expected.keys()){
    if(slots.get(relative)===false||git.get(relative)===false)wrong++;
    if(slots.get(relative)===true||git.get(relative)===true)validUnion++;
    if(slots.get(relative)===true&&git.get(relative)===true)both++;
  }
  return {expected:expected.size,validUnion,wrong,both,pendingCount:slots.size,gitCount:git.size,
    validPending:[...slots.values()].filter(Boolean).length,validGit:[...git.values()].filter(Boolean).length};
}
export async function armWatch(engine,dir,burstFile,load) {
  if(active)throw new Error("duplicate watch probe");
  safeDir(dir);
  const {VaultWatcher}=await load("packages/vault/src/watch/watcher.ts");
  const {PendingHistory}=await load("plugins/versioning/src/engine/pending-history.ts");
  const expected=new Map(Array.from({length:2000},(_,i)=>{const e=burstFile(i);return [e.path,Buffer.from(e.text)];}));
  if(expected.size!==2000)throw new Error("noncanonical burst fixture");
  const historyDir=path.join(dir,".huhu","history","pending");
  const state={journalDir:historyDir,journal:null};active=state;
  let flush=null,event=null,observing=null,overflow=false,offLoopObservations=0,nestedFlush=0,anyStarted=false;
  const batches=[],undos=[],captured=new Map(),emitted=new Set(),indexed=new Set(),seq=[];
  const add=(o,k,wrapper)=>undos.push(replace(o,k,wrapper));
  function keep(l) { if (seq.length<2005)seq.push(l); else overflow=true; }
  add(VaultWatcher.prototype,"flushChanges",(instance,args,run)=>{
    if(batches.length>=4096){overflow=true; return run();}
    const parent=flush;if(parent)nestedFlush++;
    const current=blank(batches.length+1,instance.mode); batches.push(current);flush=current;
    try{return observed(current.flush,run);}finally{flush=parent;}
  });
  add(engine.index,"applyChanges",(_self,[changes],run)=>{
    const listed=Array.isArray(changes)?changes.filter(c=>expected.has(c.path)):[];
    if(!listed.length)return run();
    if(!flush){offLoopObservations++;return run();}
    anyStarted=true;
    for(const c of listed){flush.indexedExpected++;indexed.add(c.path);}
    return observed(flush.apply,run);
  });
  add(engine.events,"publish",(_self,[type,p],run)=>{
    if(type!=="vault.fileChanged"||!expected.has(p?.path))return run();
    if(!flush){offLoopObservations++;return run();}
    const parent=event; event=p.path;flush.emittedExpected++;emitted.add(p.path);keep(p.path);
    try{return observed(flush.publish,run);}finally{event=parent;}
  });
  add(PendingHistory.prototype,"observe",(_self,[rel,source],run)=>{
    if(!expected.has(rel)||source!=="external")return run();
    if(!flush||event!==rel){offLoopObservations++;return run();}
    const prior=observing; observing=rel;flush.observedInsideEvent++;
    try{return observed(flush.observe,run);}finally{observing=prior;}
  });
  add(PendingHistory.prototype,"persist",(_self,[rel,rows],run)=>{
    if(!expected.has(rel)||!Array.isArray(rows)||!rows.length)return run();
    if(!flush||observing!==rel||event!==rel){offLoopObservations++;return run();}
    const previous=state.journal,ctx={batch:flush,flushRequests:0,returnedWrite:null,returnedRename:0}; state.journal=ctx;
    try {
      const value=observed(flush.persist,run);flush.persistedInsideEvent++;
      if(ctx.flushRequests===1&&ctx.returnedWrite)flush.flushBackedIntents++;
      if(ctx.returnedRename===1)flush.flushBackedRenames++;
      // Keep only existing immutable entry strings; compare expected bytes after the timed drive, not in the event handler.
      const row=rows.at(-1);
      if (rows.length===1&&row?.source==="external"&&row.executable===false&&typeof row.bytes==="string") captured.set(rel,[row.version,row.bytes]);
      return value;
    } finally {state.journal=previous;}
  });
  let wasStopped=false;
  function stop(detail) {
    if(wasStopped)throw new Error("duplicate end of watcher timing");wasStopped=true;
    active=undefined;for(const undo of undos.reverse())undo();
    fs.writeFileSync=ownWrite;fs.renameSync=ownRename;syncBuiltinESMExports();
    let byteMatch=0;for(const[rel,bytes]of expected) {
      const item=captured.get(rel);if(item&&item[0]===digest(bytes).slice(0,16)&&Buffer.from(item[1],"base64").equals(bytes))byteMatch++;
    }
    const trace={schema:1,anyStarted,overflow,nestedFlush,offLoopObservations,batches,
      indexedUnique:indexed.size,emittedUnique:emitted.size,emittedTotal:seq.length,emissionOrderDigest:sumHash(seq),
      captureInputs:captured.size,captureBytesMatching:byteMatch,
      fixtureDigest:sumHash([...expected].map(([rel,bytes])=>[rel,bytes.length,digest(bytes)])),
      clock:"Synchronous monotonic wall ms. Outer flush, index, publication, journal and filesystem stages overlap. flushWrite includes write+flush:true acknowledgement; fsync syscall time is not isolated."};
    detail("watch.cost",trace);
    const proof=snapshotHistory(dir,historyDir,expected); detail("watch.historyAtReadback",proof);
  }
  return {stop,afterShutdown(detail){
    if(!wasStopped)throw new Error("missing watcher timing end");
    const proof=snapshotHistory(dir,historyDir,expected);detail("watch.historyAfterClose",proof);
  }};
}
