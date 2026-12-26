// Non-release diagnostic for one fixed 2,000 ordinary-file E2 watcher. Every
// wrapper delegates the original method exactly once. No history opt-in.
import fs from "node:fs";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { syncBuiltinESMExports } from "node:module";
import { DatabaseSync, StatementSync } from "node:sqlite";
import { createHash } from "node:crypto";

const timer = () => ({ calls: 0, completed: 0, failed: 0, inclusiveMs: 0, maxMs: 0 });
const names = [
  "flush", "apply", "update", "statPath", "indexFile", "sourceReadBoundary", "parseProjectionBoundary",
  "publish", "upsert", "documentTerms", "words", "corpusTerms", "corpusBegin", "corpusFinish",
  "ftsInsert", "ftsDelete", "ftsBegin", "ftsCommit", "ftsRollback",
  "diskGet", "diskSave", "diskRemove", "diskBegin", "diskCommit", "diskRollback",
];
const fsNames = ["nativeRealpath", "lstat", "fstat", "open", "read", "close"];
const freshFiles = () => Object.fromEntries(fsNames.map((name) => [name, timer()]));
const fresh = (id,mode) => ({ id,mode,timing:Object.fromEntries(names.map((n)=>[n,timer()])),
  sourceFS:freshFiles(),statFS:freshFiles(),indexed:0,targetCreated:0,targetOtherChanges:0,unrelatedChanges:0,published:0,parsed:0,captured:0,corpusCommitIntents:0,corpusConfirmedCommits:0 });
function elapsed(t,delta,complete=true) {
  t.calls++; if(complete)t.completed++;else t.failed++;
  t.inclusiveMs+=delta;t.maxMs=Math.max(t.maxMs,delta);
}
function timed(t,run) {
  const start=performance.now();let ok=false;
  try {const v=run();ok=true;return v;}finally{elapsed(t,performance.now()-start,ok);}
}
function replace(target,key,body) {
  const original=target[key],d=Object.getOwnPropertyDescriptor(target,key);
  if(typeof original!=="function"||(d&&(!("value" in d)||!d.writable)))throw Error("unavailable ordinary observation point");
  target[key]=function(...args){return body(this,args,()=>Reflect.apply(original,this,args));};
  return ()=>{if(d)Object.defineProperty(target,key,d);else delete target[key];};
}
const readFs=Object.fromEntries(["lstatSync","fstatSync","openSync","readSync","closeSync"].map(k=>[k,fs[k]]));
const originalReal=fs.realpathSync;
let active;
function fsCall(kind,raw,receiver,args) {
  const state=active, file=state?.file, stat=state?.stat;
  const totals=(file&&file.sourceClosedAt===undefined?file.batch.sourceFS:undefined)??stat?.batch.statFS;
  if(!totals)return Reflect.apply(raw,receiver,args);
  const result=timed(totals[kind],()=>Reflect.apply(raw,receiver,args));
  if(file&&kind==="open"&&args[0]===file.absolute) {
    if(file.fd!==undefined||!Number.isInteger(result))state.badSource++;
    file.fd=result;file.opens++;
  }
  if(file&&kind==="close"&&file.fd!==undefined&&args[0]===file.fd) {
    file.closes++;file.sourceClosedAt=performance.now();
    elapsed(file.batch.timing.sourceReadBoundary,file.sourceClosedAt-file.enteredAt);
    file.fd=undefined;
  }
  return result;
}
for(const [method,kind] of [["lstatSync","lstat"],["fstatSync","fstat"],["openSync","open"],["readSync","read"],["closeSync","close"]])
  fs[method]=function(...args){return fsCall(kind,readFs[method],this,args);};
function real(...args){return Reflect.apply(originalReal,this,args);}
Object.defineProperty(real,"native",{...Object.getOwnPropertyDescriptor(originalReal,"native"),
  value:function(...args){return fsCall("nativeRealpath",originalReal.native,this,args);}});
fs.realpathSync=real;syncBuiltinESMExports();

const sha=(input)=>createHash("sha256").update(input).digest("hex");
const sumHash=(input)=>sha(JSON.stringify(input));
const seenSafeDir=(dir)=>{if(!fs.lstatSync(dir).isDirectory()||fs.realpathSync.native(dir)!==dir)throw Error("invalid ordinary fixture root");};
function physicalCorpus(dir, expected) {
  const filename=path.join(dir,".huhu","cache","search.sqlite");
  const st=fs.lstatSync(filename,{bigint:true});
  if(!st.isFile()||st.nlink!==1n||fs.realpathSync.native(filename)!==filename)throw Error("unexpected ordinary corpus output");
  const db=new DatabaseSync(filename,{readOnly:true});
  try{
    const rows=db.prepare("SELECT path, digest, terms FROM corpus WHERE path LIKE 'ExternalBurst/%' ORDER BY path").all();
    const seen=new Set();let matching=0;
    for(const row of rows){
      if(typeof row.path!=="string"||seen.has(row.path)||!expected.has(row.path))throw Error("unexpected ordinary persisted projection");
      seen.add(row.path);
      const fixture=expected.get(row.path);
      if(row.terms===fixture.terms&&row.digest===fixture.digest)matching++;
    }
    return {rows:rows.length,unique:seen.size,matching,sourceFixtureSha256:sumHash([...expected].map(([p,x])=>[p,x.bytes.length,x.fileSha]))};
  }finally{db.close();}
}
function setupExpected(dir,burstFile) {
  const map=new Map();
  for(let i=0;i<2000;i++){
    const f=burstFile(i),n=String(i).padStart(4,"0"),group=String(Math.floor(i/100)).padStart(3,"0");
    const text="# Burst "+n+"\n\ne2burstgroup"+group+"x external "+n+"\n";
    if(f.path!=="ExternalBurst/ext-"+n+".md"||f.title!=="Burst "+n||f.text!==text||map.has(f.path))
      throw Error("ordinary burst fixture identity changed");
    const bytes=Buffer.from(f.text),fileSha=sha(bytes);
    // Original literal FTS terms for these ordinary fixed inputs. This oracle
    // intentionally does not use the measured tokenizer or a query to seed it.
    const terms=JSON.stringify(["burst "+n,"burst "+n+" e2burstgroup"+group+"x external","","externalburst ext "+n+" md"]);
    const metadata=JSON.stringify([f.path,"note",null,f.title,""]);
    const digest=createHash("sha256").update(Buffer.from(fileSha,"hex")).update(metadata).update(terms).digest("hex");
    map.set(f.path,{absolute:path.join(dir,f.path),bytes,fileSha,title:f.title,text,terms,digest});
  }
  return map;
}
function aggregate(rows) {
  const merge=(values)=>{
    const out=timer();
    for(const v of values){for(const k of ["calls","completed","failed","inclusiveMs"])out[k]+=v[k];out.maxMs=Math.max(out.maxMs,v.maxMs);}
    return out;
  };
  return {timing:Object.fromEntries(names.map(k=>[k,merge(rows.map(r=>r.timing[k]))])),
    sourceFS:Object.fromEntries(fsNames.map(k=>[k,merge(rows.map(r=>r.sourceFS[k]))])),
    statFS:Object.fromEntries(fsNames.map(k=>[k,merge(rows.map(r=>r.statFS[k]))])),
    indexed:rows.reduce((n,r)=>n+r.indexed,0),targetCreated:rows.reduce((n,r)=>n+r.targetCreated,0),
    targetOtherChanges:rows.reduce((n,r)=>n+r.targetOtherChanges,0),unrelatedChanges:rows.reduce((n,r)=>n+r.unrelatedChanges,0),published:rows.reduce((n,r)=>n+r.published,0),
    parsed:rows.reduce((n,r)=>n+r.parsed,0),captured:rows.reduce((n,r)=>n+r.captured,0),
    corpusCommitIntents:rows.reduce((n,r)=>n+r.corpusCommitIntents,0),
    corpusConfirmedCommits:rows.reduce((n,r)=>n+r.corpusConfirmedCommits,0)};
}

export async function armDefaultIndex(engine,dir,burstFile,load) {
  if(active)throw Error("duplicate ordinary watcher attribution");
  seenSafeDir(dir);
  const {VaultWatcher}=await load("packages/vault/src/watch/watcher.ts");
  const {SearchIndex}=await load("packages/vault/src/index/search.ts");
  const {SearchCorpus}=await load("packages/vault/src/index/search-corpus.ts");
  const index=engine.index, fts=index.search, corpus=index.corpus;
  if(!(fts instanceof SearchIndex)||!(corpus instanceof SearchCorpus)||!fts.db||!corpus.store?.db)
    throw Error("ordinary default index/corpus not ready");
  const expected=setupExpected(dir,burstFile),batches=[],undo=[];
  const indexed=new Set(),published=new Set(),captured=new Map(),upserted=new Set(),order=[];
  const state={batch:null,apply:null,file:null,stat:null,badSource:0,offStack:0,nested:0,overflow:false};active=state;
  const add=(o,k,fn)=>undo.push(replace(o,k,fn));

  add(VaultWatcher.prototype,"flushChanges",(self,args,run)=>{
    if(batches.length>=4096){state.overflow=true;return run();}
    const previous=state.batch;if(previous)state.nested++;
    const current=fresh(batches.length+1,self.mode);batches.push(current);state.batch=current;
    try{return timed(current.timing.flush,run);}finally{state.batch=previous;}
  });
  add(index,"applyChanges",(_self,[changes],run)=>{
    const paths=Array.isArray(changes)?changes.filter(c=>expected.has(c.path)):[];
    if(!paths.length)return run();
    const batch=state.batch;if(!batch){state.offStack++;return run();}
    const prev=state.apply;state.apply=batch;
    batch.unrelatedChanges+=changes.length-paths.length;
    for(const c of paths){batch.indexed++;if(c.change==="created"&&!c.from)batch.targetCreated++;else batch.targetOtherChanges++;indexed.add(c.path);}
    try{return timed(batch.timing.apply,run);}finally{state.apply=prev;}
  });
  add(index,"updatePath",(_self,[rel],run)=>{
    const b=state.apply;if(!expected.has(rel))return run();if(!b){state.offStack++;return run();}
    return timed(b.timing.update,run);
  });
  add(index,"statPath",(_self,[rel],run)=>{
    const b=state.apply;if(!expected.has(rel))return run();if(!b){state.offStack++;return run();}
    const p=state.stat;state.stat={batch:b};
    try{return timed(b.timing.statPath,run);}finally{state.stat=p;}
  });
  add(index,"indexFile",(_self,[rel],run)=>{
    const fixture=expected.get(rel),b=state.apply;if(!fixture)return run();if(!b){state.offStack++;return run();}
    const p=state.file,file={batch:b,relative:rel,absolute:fixture.absolute,enteredAt:performance.now(),fd:undefined,sourceClosedAt:undefined,opens:0,closes:0,ups:0};
    state.file=file;
    try{return timed(b.timing.indexFile,run);}
    finally{if(file.opens!==1||file.closes!==1||file.ups!==1||file.fd!==undefined)state.badSource++;state.file=p;}
  });
  add(fts,"upsert",(_self,[doc,source],run)=>{
    const file=state.file;
    if(!expected.has(doc?.path))return run();
    if(!file||file.relative!==doc.path||file.sourceClosedAt===undefined){state.offStack++;return run();}
    const b=file.batch;
    file.ups++;b.parsed++;upserted.add(doc.path);
    elapsed(b.timing.parseProjectionBoundary,performance.now()-file.sourceClosedAt);
    const value=timed(b.timing.upsert,run);
    if(source?.kind==="text"&&typeof source.sha256==="string"&&typeof doc.body==="string"){
      // Store references only. Verify exact source/doc content after the original
      // timed operation, outside its event-loop heartbeat.
      b.captured++;captured.set(doc.path,{doc,source});
    }
    return value;
  });
  for(const [k,t]of [["documentTerms","documentTerms"],["words","words"]])
    add(fts,k,(_self,args,run)=>state.file?timed(state.file.batch.timing[t],run):run());
  add(corpus,"terms",(_self,[doc],run)=>state.file&&expected.has(doc?.path)?timed(state.file.batch.timing.corpusTerms,run):run());
  add(corpus,"begin",(_self,args,run)=>state.apply?timed(state.apply.timing.corpusBegin,run):run());
  add(corpus,"finish",(_self,[commit],run)=>{
    const b=state.apply;if(!b)return run();if(commit===true)b.corpusCommitIntents++;
    const result=timed(b.timing.corpusFinish,run);
    if(commit===true&&result===true)b.corpusConfirmedCommits++;return result;
  });
  add(DatabaseSync.prototype,"exec",(self,[sql],run)=>{
    const b=state.apply;if(!b)return run();
    const family=self===fts.db?"fts":self===corpus.store?.db?"disk":null;
    const phase=/^BEGIN(?: IMMEDIATE)?$/.test(sql)?"Begin":sql==="COMMIT"?"Commit":sql==="ROLLBACK"?"Rollback":null;
    return family&&phase?timed(b.timing[family+phase],run):run();
  });
  add(StatementSync.prototype,"run",(self,args,run)=>{
    const b=state.apply;if(!b)return run();
    const sql=self.sourceSQL;
    const kind=sql.startsWith("INSERT INTO docs(")?"ftsInsert":sql==="DELETE FROM docs WHERE rowid = ?"?"ftsDelete":
      sql==="INSERT OR REPLACE INTO corpus VALUES(?, ?, ?)"?"diskSave":sql==="DELETE FROM corpus WHERE path=?"?"diskRemove":null;
    return kind?timed(b.timing[kind],run):run();
  });
  add(StatementSync.prototype,"get",(self,args,run)=>{
    const b=state.apply;return b&&self.sourceSQL==="SELECT digest, terms FROM corpus WHERE path=?"?timed(b.timing.diskGet,run):run();
  });
  add(engine.events,"publish",(_self,[type,payload],run)=>{
    if(type!=="vault.fileChanged"||!expected.has(payload?.path))return run();
    const b=state.batch;if(!b){state.offStack++;return run();}
    b.published++;published.add(payload.path);if(order.length<2005)order.push(payload.path);else state.overflow=true;
    return timed(b.timing.publish,run);
  });

  let stopped=false;
  return { stop(detail) {
    if(stopped)throw Error("duplicate attribution stop");stopped=true;
    active=undefined;for(const restore of undo.reverse())restore();
    for(const [k,fn] of Object.entries(readFs))fs[k]=fn;fs.realpathSync=originalReal;syncBuiltinESMExports();
    const selected=batches.filter(b=>b.indexed||b.published),totals=aggregate(selected);
    let matching=0;
    for(const [relative,fixture]of expected){
      const item=captured.get(relative);
      if(item?.source.sha256===fixture.fileSha&&item.doc.path===relative&&item.doc.kind==="note"&&item.doc.title===fixture.title&&
        item.doc.body===fixture.text&&item.doc.tags===""&&item.doc.id===undefined)matching++;
    }
    let disk,unavailable=false;
    try{disk=physicalCorpus(dir,expected);}catch{unavailable=true;disk={status:"unavailable"};}
    const summary={schema:1,overflow:state.overflow,nestedFlush:state.nested,offStack:state.offStack,badSource:state.badSource,
      selectedFlushes:selected.length,allFlushes:batches.length,batches,totals,indexedUnique:indexed.size,publishedUnique:published.size,
      eventCount:order.length,eventOrderSha256:sumHash(order),upsertedUnique:upserted.size,capturedCount:captured.size,capturedMatching:matching,
      persisted:disk,
      scope:"Default-config, fresh ordinary source. sourceReadBoundary = indexFile entry through actual source descriptor close, includes path/stat/source digest; parseProjectionBoundary = descriptor close through actual upsert entry, includes frontmatter parsing, title/tags/links/document projection, not isolated parser. All timings overlap by nesting; implicit FTS commits remain within insert timing and are not isolated."};
    detail("watch.defaultIndexCost",summary);
    if(unavailable)throw Error("ordinary corpus readback was unavailable");
  }};
}
