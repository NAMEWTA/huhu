// Diagnostic only. The original driver and all source/FTS/disk guards remain
// unchanged. Use AsyncLocalStorage to follow the *real* asynchronous watcher
// batch, while timers measure only synchronous invocation spans (not awaits).
import fs from "node:fs";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { AsyncLocalStorage } from "node:async_hooks";
import { syncBuiltinESMExports } from "node:module";
import { DatabaseSync, StatementSync } from "node:sqlite";
import { createHash } from "node:crypto";

const timer = () => ({calls:0,returned:0,threw:0,inclusiveMs:0,maxMs:0,firstAt:null,firstReturnAt:null,lastEnterAt:null,lastAt:null});
const methods=["flush","prepare","stageStart","stageStat","stageIndex","stageDoc","projectionPrepare","finalConfirm","applyFallback","syncProjections","updateTreePath","repositoryInvalidate","ftsTransaction","ftsUpsert","ftsTerms","corpusTerms","corpusBegin","corpusFinish","ftsInsert","ftsDelete","ftsBegin","ftsCommit","ftsRollback","diskGet","diskSave","diskRemove","diskBegin","diskCommit","diskRollback","publish"];
const fsOps=["realpath","lstat","fstat","open","read","close"];
const fsPhases=["flush","stage","final","projection","publish"];
const newTimers=keys=>Object.fromEntries(keys.map(k=>[k,timer()]));
function timed(t, run){
  const start=performance.now();t.firstAt??=start;t.lastEnterAt=start;t.calls++;let ok=false;
  try{const result=run();ok=true;return result;}finally{
    const end=performance.now(),delta=end-start;t.lastAt=end;t.firstReturnAt??=end;(ok?t.returned++:t.threw++);t.inclusiveMs+=delta;t.maxMs=Math.max(t.maxMs,delta);
  }
}
function replace(target,key,wrapper){
  const original=target[key],descriptor=Object.getOwnPropertyDescriptor(target,key);
  if(typeof original!=="function"||(descriptor&&(!("value" in descriptor)||!descriptor.writable)))throw Error("unavailable exact observation point");
  target[key]=function(...args){return wrapper(this,args,()=>Reflect.apply(original,this,args));};
  return ()=>{if(descriptor)Object.defineProperty(target,key,descriptor);else delete target[key];};
}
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

export async function armStagedIndex(engine,dir,burstFile,load){
  seenSafeDir(dir);
  const {VaultWatcher}=await load("packages/vault/src/watch/watcher.ts");
  const {SearchIndex}=await load("packages/vault/src/index/search.ts");
  const {SearchCorpus}=await load("packages/vault/src/index/search-corpus.ts");
  const {SemanticRepository}=await load("packages/vault/src/semantic/repository.ts");
  const index=engine.index,fts=index.search,corpus=index.corpus;
  if(!(fts instanceof SearchIndex)||!(corpus instanceof SearchCorpus)||!fts.db||!corpus.store?.db)throw Error("ordinary index not ready");
  const expected=setupExpected(dir,burstFile),als=new AsyncLocalStorage(),batches=[],undo=[];
  let offStack=0,overflow=false,nested=0,flushDepth=0,stopped=false;
  const prepared=new Set(),confirmed=new Set(),upserted=new Map(),published=[];
  const lookup=()=>{const context=als.getStore();return context&&!context.batch.done?context:undefined;};
  const add=(o,key,wrapper)=>undo.push(replace(o,key,wrapper));
  const inPhase=(context,phase,run)=>als.run({...context,phase},run);
  const tracked=(name,context,run)=>context?timed(context.batch.timing[name],run):run();
  const targetRows=rows=>Array.isArray(rows)?rows.filter(x=>expected.has(x.path)):[];
  const targetContext=yes=>{const context=lookup();if(yes&&!context)offStack++;return context;};
  try {
    add(VaultWatcher.prototype,"flushChanges",(self,args,run)=>{
      if(batches.length>=128){overflow=true;return run();}
      if(flushDepth)nested++;
      const batch={id:batches.length+1,mode:self.mode,done:false,staging:false,preparedRequested:0,fallbackRows:0,finalRows:0,stageRows:0,upsertRows:0,publishedRows:0,unrelatedRequested:0,confirmedCorpus:0,ftsPrimaryInsertTargetRows:0,ftsPrimaryInsertShapes:{},projectionPreparation:[],timing:newTimers(methods),fs:Object.fromEntries(fsPhases.map(p=>[p,newTimers(fsOps)]))};
      batches.push(batch);flushDepth++;
      try{
        const result=als.run({batch,phase:"flush"},()=>timed(batch.timing.flush,run));
        if(result instanceof Promise)void result.then(()=>{batch.done=true;},()=>{batch.done=true;});
        else batch.done=true;
        return result;
      }catch(error){batch.done=true;throw error;}finally{flushDepth--;}
    });
    add(index,"prepareWatchChanges",(_self,[changes],run)=>{
      const rows=targetRows(changes),context=targetContext(rows.length>0);
      if(!context||!rows.length)return run();
      return timed(context.batch.timing.prepare,()=>{
        const result=run();
        if(result!==undefined){context.batch.preparedRequested+=rows.length;context.batch.unrelatedRequested+=changes.length-rows.length;}
        return result;
      });
    });
    add(index,"stageFreshCreation",(_self,[changes],run)=>{
      const rows=targetRows(changes),context=targetContext(rows.length>0);
      if(!context||!rows.length)return run();
      context.batch.staging=true;
      // Keep the original Promise object. ALS automatically follows each
      // subsequent await and private row call; stageStart is only entry cost.
      return inPhase(context,"stage",()=>timed(context.batch.timing.stageStart,run));
    });
    // Observe initial synchronous entry and full asynchronous preparation wall
    // separately. The original Promise object and its owner remain unchanged.
    add(index,"stageCreationProjection",(_self,[rows],run)=>{
      const hits=targetRows(rows?.map(row=>row.doc)),context=targetContext(hits.length>0);
      if(!context||!hits.length)return run();
      const record={rows:hits.length,at:performance.now(),settledAt:null,outcome:null};
      context.batch.projectionPreparation.push(record);
      let result;
      try{result=tracked("projectionPrepare",context,run);}catch(error){record.settledAt=performance.now();record.outcome="threw";throw error;}
      if(result instanceof Promise)void result.then(value=>{record.settledAt=performance.now();record.outcome=value===undefined?"discarded":"prepared";},()=>{record.settledAt=performance.now();record.outcome="rejected";});
      else{record.settledAt=performance.now();record.outcome="unexpected";}
      return result;
    });
    add(index,"statPath",(_self,[relative],run)=>{
      const context=targetContext(expected.has(relative));
      return expected.has(relative)&&context?.phase==="stage"?tracked("stageStat",context,run):run();
    });
    add(index,"indexFile",(_self,[relative],run)=>{
      const context=targetContext(expected.has(relative));
      return expected.has(relative)&&context?.phase==="stage"?tracked("stageIndex",context,run):run();
    });
    add(fts,"prepareDocument",(_self,[doc],run)=>{
      const context=targetContext(expected.has(doc?.path));
      if(!context||!expected.has(doc?.path))return run();
      context.batch.stageRows++;prepared.add(doc.path);return tracked("stageDoc",context,run);
    });
    add(index,"confirmedSourceKey",(_self,[relative],run)=>{
      const context=lookup();
      if(!context||!context.batch.staging||!expected.has(relative)||context.phase==="stage"||context.phase==="projection")return run();
      context.batch.finalRows++;confirmed.add(relative);return inPhase(context,"final",()=>tracked("finalConfirm",context,run));
    });
    add(index,"applyChanges",(_self,[changes],run)=>{
      const rows=targetRows(changes),context=targetContext(rows.length>0);
      if(!context||!rows.length)return run();
      context.batch.fallbackRows+=rows.length;return tracked("applyFallback",context,run);
    });
    add(index,"syncProjections",(_self,[_paths,changes],run)=>{
      const rows=targetRows(changes),context=targetContext(rows.length>0);
      if(!context||!rows.length)return run();
      return inPhase(context,"projection",()=>tracked("syncProjections",context,run));
    });
    add(index,"updateTreePath",(_self,[relative],run)=>expected.has(relative)?tracked("updateTreePath",targetContext(true),run):run());
    add(SemanticRepository.prototype,"invalidatePaths",(_self,[paths],run)=>{
      const targets=Array.isArray(paths)&&paths.some(p=>expected.has(p));return targets?tracked("repositoryInvalidate",targetContext(true),run):run();
    });
    add(fts,"commitCreationBatch",(_self,args,run)=>tracked("ftsTransaction",lookup(),run));
    add(fts,"upsert",(_self,[doc,source],run)=>{
      const context=targetContext(expected.has(doc?.path));if(!context||!expected.has(doc?.path))return run();
      const result=tracked("ftsUpsert",context,run);context.batch.upsertRows++;
      // Keep references, verify complete original synthetic bytes and metadata
      // outside the original heartbeat, not at the cost of timed callbacks.
      upserted.set(doc.path,{doc,source});return result;
    });
    add(fts,"documentTerms",(_self,[doc],run)=>expected.has(doc?.path)?tracked("ftsTerms",targetContext(true),run):run());
    add(corpus,"terms",(_self,[doc],run)=>expected.has(doc?.path)?tracked("corpusTerms",targetContext(true),run):run());
    add(corpus,"begin",(_self,args,run)=>tracked("corpusBegin",lookup(),run));
    add(corpus,"finish",(_self,[commit],run)=>{const context=lookup();const result=tracked("corpusFinish",context,run);if(context&&commit===true&&result===true)context.batch.confirmedCorpus++;return result;});
    add(DatabaseSync.prototype,"exec",(self,[sql],run)=>{
      const context=lookup();if(!context)return run();
      const family=self===fts.db?"fts":self===corpus.store?.db?"disk":null;
      const op=/^BEGIN(?: IMMEDIATE)?$/.test(sql)?"Begin":sql==="COMMIT"?"Commit":sql==="ROLLBACK"?"Rollback":null;
      return family&&op?tracked(family+op,context,run):run();
    });
    add(StatementSync.prototype,"run",(self,args,run)=>{
      const context=lookup();if(!context)return run();const sql=self.sourceSQL;
      const key=sql.startsWith("INSERT INTO docs(")?"ftsInsert":sql==="DELETE FROM docs WHERE rowid = ?"?"ftsDelete":sql==="INSERT OR REPLACE INTO corpus VALUES(?, ?, ?)"?"diskSave":sql==="DELETE FROM corpus WHERE path=?"?"diskRemove":null;
      // Keep the historical raw ftsInsert timer exactly as it was. Separately
      // recognize the actual live primary FTS statement object, not a search
      // partition or a matching SQL string. Count only settled real inserts,
      // and never retain path, text, key, parameters or SQL string in evidence.
      const primary=key==="ftsInsert"&&(self===fts.insert||self===fts.freshFullInsert||self===fts.freshTailInsert?.statement);
      let size=0,targets=0;
      if(primary){
        if(args.length%9===0&&args.length>0&&args.length<=64*9){
          size=args.length/9;
          for(let i=1;i<args.length;i+=9)if(expected.has(args[i]))targets++;
        }else overflow=true;
      }
      const result=key?tracked(key,context,run):run();
      if(primary&&size){
        const shapes=context.batch.ftsPrimaryInsertShapes,slot=shapes[size]??={calls:0,targetRows:0};
        slot.calls++;slot.targetRows+=targets;context.batch.ftsPrimaryInsertTargetRows+=targets;
      }
      return result;
    });
    add(StatementSync.prototype,"get",(self,args,run)=>self.sourceSQL==="SELECT digest, terms FROM corpus WHERE path=?"?tracked("diskGet",lookup(),run):run());
    // The exact fanout product funnels both synchronous and prepared events through deliver.
    // Observe each actual current delivery (the same one-event scope), not the async batch wrapper.
    add(engine.events,"deliver",(_self,[type,payload],run)=>{
      const isExpected=type==="vault.fileChanged"&&expected.has(payload?.path);const context=targetContext(isExpected);
      if(!isExpected||!context)return run();
      context.batch.publishedRows++;if(published.length<2005)published.push(payload.path);else overflow=true;
      return inPhase(context,"publish",()=>tracked("publish",context,run));
    });
    function fsCall(key,run){
      const context=lookup();if(!context)return run();
      const phase=context.phase==="flush"&&context.batch.staging?"final":context.phase;
      return timed(context.batch.fs[phase][key],run);
    }
    for(const [key,op] of [["lstatSync","lstat"],["fstatSync","fstat"],["openSync","open"],["readSync","read"],["closeSync","close"]])
      add(fs,key,(_self,args,run)=>fsCall(op,run));
    const identity=fs.realpathSync;
    add(identity,"native",(_self,args,run)=>fsCall("realpath",run));
    syncBuiltinESMExports();
  } catch(error){
    for(const restore of undo.reverse())restore();syncBuiltinESMExports();throw error;
  }
  return {stop(detail){
    if(stopped)throw Error("duplicate stage attribution stop");stopped=true;
    for(const restore of undo.reverse())restore();syncBuiltinESMExports();als.disable();
    let matching=0;
    for(const [relative,fixture] of expected){const item=upserted.get(relative);if(item?.source?.sha256===fixture.fileSha&&item.doc.path===relative&&item.doc.kind==="note"&&item.doc.title===fixture.title&&item.doc.body===fixture.text&&item.doc.tags===""&&item.doc.id===undefined)matching++;}
    const persisted=physicalCorpus(dir,expected);
    detail("watch.stagedIndexCost",{schema:1,offStack,overflow,nested,preparedUnique:prepared.size,confirmedUnique:confirmed.size,upsertedUnique:upserted.size,verifiedBytes:matching,published:published.length,publishedUnique:new Set(published).size,eventOrderSha256:sumHash(published),persisted,batches,scope:"Real synchronous invocation spans nested; crossing awaits tracked only via ALS, not counted as blocking. Final fs includes native literal per-file checks before source confirmation; watcher flush fs stays separate unless staging admitted. No payloads or file identities."});
  }};
}
