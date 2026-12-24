import fs from 'node:fs';
import path from 'node:path';
import { fork } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { load, detail, measure, hash, requireThat, now, distribution, skip, cleanup, timeout } from './observations.mjs';
import { burstFile, batchTerm } from './external.mjs';

const pad = i => String(i).padStart(5,'0');
const longName = '000-E2-long.md';
const longHead = '# E2LongDocument\n\n';
const paragraph = '固定正文，测试长文键入与回读。Alpha beta gamma.\n\n';
const tail = 'E2EndOfDocument';
const core = longHead + paragraph.repeat(Math.floor((50000-Buffer.byteLength(longHead+tail+'\n')) / Buffer.byteLength(paragraph)));
const longText = core + 'a'.repeat(50000-Buffer.byteLength(core+tail+'\n')) + tail + '\n';
const note = i => i === 9999 ? { path:longName, text:longText } : {
  path:'Notes/NotesDir'+String(Math.floor(i/200)).padStart(2,'0')+'/n'+pad(i)+'.md',
  text:'# Note '+i+'\n\n性能测试正文 知识库 '+i+'\n'
};
const task = i => {
  const id = 'task-e2'+pad(i), title = 'E2Task'+pad(i);
  return { id, title, path:'.huhu/tasks/items/'+title+'--'+id+'.md', body:'E2 task body '+pad(i) };
};
const tasks = Array.from({length:2000},(_,i)=>task(i));
const notes = Array.from({length:10000},(_,i)=>note(i));
const taskVersions=new Map();
const byId = new Map(tasks.map(t=>[t.id,t]));
const byPath = new Map(notes.map(n=>[n.path,n]));
function webFingerprint(base) {
  // Include lazy editor chunks. The hosting checkout's SHA alone cannot identify an old dist directory.
  const files=fs.readdirSync(base,{recursive:true,withFileTypes:true}).filter(f=>f.isFile() && /\.(?:html|js|css)$/.test(f.name))
    .map(f=>path.relative(base,path.join(f.parentPath,f.name)).replaceAll('\\','/')).sort();
  const manifest=files.map(name=>[name,hash(fs.readFileSync(path.join(base,name)))]);
  requireThat(files.some(n=>n.endsWith('.js')) && files.some(n=>n.endsWith('.css')),'incomplete-web-build');
  return {entry:hash(fs.readFileSync(path.join(base,'index.html'))),sourceAssetCount:files.length,
    sourceAssetHash:hash(JSON.stringify(manifest))};
}
function seedEvidence(dir) {
  const members=[...notes,...tasks].map(t=>t.path).sort();
  const manifest=members.map(rel=>{
    const bytes=fs.readFileSync(path.join(dir,rel));
    if (byPath.has(rel)) requireThat(bytes.equals(Buffer.from(byPath.get(rel).text)),'bad-note-seed');
    else taskVersions.set(rel,hash(bytes).slice(0,16));
    return [rel,bytes.length,hash(bytes)];
  });
  return {inputSha256:hash(JSON.stringify({notes,tasks})),diskSha256:hash(JSON.stringify(manifest)),
    diskBytes:manifest.reduce((n,row)=>n+row[1],0),diskFiles:manifest.length};
}
function seed(dir,vault) {
  fs.mkdirSync(dir);
  fs.mkdirSync(path.join(dir,'ExternalBurst'));
  fs.mkdirSync(path.join(dir,'Notes'));
  for (let i=0;i<50;i++) fs.mkdirSync(path.join(dir,'Notes/NotesDir'+String(i).padStart(2,'0')));
  for (const n of notes) fs.writeFileSync(path.join(dir,n.path),n.text,{flag:'wx'});
  fs.mkdirSync(path.join(dir,'.huhu/tasks/items'),{recursive:true});
  for (const t of tasks) {
    const md = ['---','huhu: {kind: task, id: '+t.id+', schema: 3}','title: '+t.title,'type: human',
      'status: open','completedAt: null','origin: {kind: desktop}', 'createdAt: "2026-01-01T00:00:00Z"',
      'updatedAt: "2026-01-01T00:00:00Z"','---',''].join('\n')+vault.buildTaskBody(t.body);
    fs.writeFileSync(path.join(dir,t.path),md,{flag:'wx'});
  }
}
async function call(engine,capability,input,timeout=120000) {
  const id = randomUUID();
  const res = await fetch('http://127.0.0.1:'+engine.port+'/api/v1/call',{
    method:'POST', redirect:'error', signal:AbortSignal.timeout(timeout),
    headers:{ authorization:'Bearer '+engine.rendererToken, 'content-type':'application/json' },
    body:JSON.stringify({capability,input,requestId:id,idempotencyKey:id})
  });
  const result = await res.json();
  requireThat(res.ok && result.ok === true && Object.hasOwn(result,'data'),result?.error?.code ?? 'http-failure');
  return result.data;
}
const taskOK = (row,t) => t && row.id===t.id && row.path===t.path && row.title===t.title && row.body===t.body &&
  row.status==='open' && row.type==='human' && !!row.version && row.version===taskVersions.get(t.path) && row.problems.length===0;
function checkTasks(rows) {
  requireThat(rows.length===2000 && new Set(rows.map(r=>r.id)).size===2000 &&
    rows.every(r=>taskOK(r,byId.get(r.id))),'task-count-id-path-or-content');
  return {rows:rows.length, distinct:2000};
}
function checkNotes(rows) {
  requireThat(rows.length===10000 && new Set(rows.map(r=>r.path)).size===10000 &&
    rows.every(r=>byPath.has(r.path) && r.title===path.posix.basename(r.path,'.md')),'notes-count-or-path');
  return {rows:rows.length,distinct:10000};
}
function checkNote(row,n) {
  requireThat(row.path===n.path && row.text===n.text && row.version===hash(n.text).slice(0,16),'note-path-or-content');
  return {bytes:Buffer.byteLength(row.text),versionVerified:true};
}
async function waitIndex(engine) {
  const start=now();
  while (engine.index.indexing || !engine.index.hasContentIndex) {
    if (now()-start > 240000) throw Object.assign(new Error(),{code:'ETIMEDOUT'});
    await sleep(40);
  }
  return {incomplete:engine.index.searchIncomplete, notes:engine.index.counts().notes};
}
async function preflight(api) {
  await measure('preflight.notes.list',{},()=>api('notes.list',{filter:'all'}),checkNotes);
  await measure('preflight.tasks.list',{},()=>api('tasks.list',{category:'all'}),checkTasks);
  for (const i of [0,9999]) {
    const n=notes[i];
    await measure('preflight.notes.read',{index:i},()=>api('notes.read',{path:n.path}),r=>checkNote(r,n));
  }
  for (const i of [0,1999]) {
    const t=tasks[i];
    await measure('preflight.tasks.read',{index:i},()=>api('tasks.read',{id:t.id}),r=>{
      requireThat(taskOK(r,t),'task-probe');
      return {verified:true};
    });
  }
}
async function reads(api) {
  const options = {fatal:false};
  for (let i=0;i<30;i++) {
    const n=notes[i*200 + i%10];
    await measure('hot.notes.read',{i,index:i*200+i%10},()=>api('notes.read',{path:n.path}),r=>checkNote(r,n),options);
  }
  for (let i=0;i<30;i++) {
    const t=tasks[i*67];
    await measure('hot.tasks.read',{i,index:i*67},()=>api('tasks.read',{id:t.id}),r=>{
      requireThat(taskOK(r,t),'wrong-task');
      return {verified:true};
    },options);
  }
  for (let i=0;i<3;i++)
    await measure('hot.tasks.list',{i},()=>api('tasks.list',{category:'all'}),checkTasks,options);
  for (let i=0;i<3;i++)
    await measure('hot.notes.list',{i},()=>api('notes.list',{filter:'all'}),checkNotes,options);
}

async function watch(engine,dir) {
  const expected = new Map(Array.from({length:2000},(_,i)=>burstFile(i)).map(f=>[f.path,f]));
  const seen = new Set(), ticks=[];
  let writerData, writerError, duplicates=0, completedAt, firstEvent;
  const writer = fork(path.join(import.meta.dirname,'external.mjs'),[dir],{
    windowsHide:true, execArgv:[],stdio:['ignore','ignore','ignore','ipc']
  });
  const closed = new Promise(resolve => writer.once('close',code=>{
    if (code !== 0) writerError=true;
    resolve();
  }));
  writer.on('error',()=>{writerError=true;});
  let ready=false;
  writer.on('message',msg=>{if(msg.ready) ready=true; else writerData=msg;});
  detail('writer',{pid:writer.pid,enginePid:process.pid});
  let unsubscribe, timer, origin, prev;
  try {
    unsubscribe = engine.events.subscribe(event=>{
      if (event.type !== 'vault.fileChanged' || !expected.has(event.payload.path)) return;
      if (!['created','modified'].includes(event.payload.change)) return;
      firstEvent ??= now();
      if (seen.has(event.payload.path)) duplicates++;
      seen.add(event.payload.path);
      if (seen.size===2000) completedAt ??= now();
    });
    const tick=()=>{
      const t=now();
      ticks.push({atMs:t-origin,intervalMs:t-prev,lagMs:Math.max(0,t-prev-20)});
      prev=t;
    };
    const start=now();
    while (!ready && !writerError && now()-start<15000) await sleep(10);
    requireThat(ready && !writerError,'external-writer-not-ready');
    await measure('watch.untilAllEvents',{newFiles:2000,sampleMs:20,timeoutMs:180000},async()=>{
      prev=origin=now();
      timer=setInterval(tick,20);
      writer.send('start');
      while (!(writerData && completedAt) && !writerError && now()-origin<180000) await sleep(20);
      // Include a tick spanning the final synchronous watcher callback.
      await sleep(25);
      clearInterval(timer);
      requireThat(!writerError,'external-writer-failed');
      if (!writerData || !completedAt || completedAt-origin>180000) throw Object.assign(new Error(),{code:'ETIMEDOUT'});
      await closed;
      return {allEventsMs:completedAt-origin,firstEventMs:firstEvent-origin};
    },result=>{
      requireThat(!writerError && writerData.pid===writer.pid && writerData.pid!==process.pid &&
        writerData.count===2000 && seen.size===2000 && ticks.length>0,'incomplete-burst');
      return {...result,enginePid:process.pid,uniqueEvents:seen.size,writer:writerData};
    },{metric:r=>r.allEventsMs,limit:185000});

    // The event endpoint and first full searchable proof are separate clocks.
    // Start after the tail tick to keep query work out of the interval trace.
    const index=engine.index;
    let attempts=0, lastHits=0;
    const probeStart=now();
    try {
      await measure('watch.searchable',{from:'burst-start',groups:20,limit:200},async()=>{
        while(now()-completedAt<180000) {
          attempts++;
          const found=new Set();
          if(!index.indexing && !index.searchIncomplete && index.counts().notes===12000) {
            for(let k=0;k<20;k++){
              const r=index.query(batchTerm(k),{limit:200,kind:'note'});
              if(r.indexing) break;
              requireThat(r.hits.length<=100,'external-extra-hits');
              for(const h of r.hits) {
                const f=expected.get(h.path);
                requireThat(f?.group===k && h.title===f.title && !found.has(h.path),'external-search-content');
                found.add(h.path);
              }
            }
          }
          lastHits=found.size;
          if(lastHits===2000 && !index.indexing && !index.searchIncomplete && index.counts().notes===12000) {
            const proofAt=now();
            if(proofAt-completedAt>180000) break;
            return {searchableMs:proofAt-origin,afterLastEventMs:proofAt-completedAt,
              firstProbeDelayMs:probeStart-completedAt,attempts,indexVerified:lastHits};
          }
          await sleep(100);
        }
        throw timeout('search-catchup-timeout');
      },r=>{
        const files=[];
        for (const [rel,file] of expected) {
          const bytes=fs.readFileSync(path.join(dir,rel));
          requireThat(index.entry(rel)?.size===Buffer.byteLength(file.text) &&
            bytes.equals(Buffer.from(file.text)),'external-file-or-index-mismatch');
          files.push([rel,bytes.length,hash(bytes)]);
        }
        return {...r,diskSha256:hash(JSON.stringify(files))};
      },{metric:r=>r.searchableMs,limit:180000});
    } finally { detail('searchProof',{attempts,lastHits,afterVerificationMs:now()-completedAt}); }
  } finally {
    clearInterval(timer);
    try { unsubscribe?.(); } finally {
      if (writer.exitCode===null && writer.signalCode===null) writer.kill();
      await closed;
      detail('watch.trace',{ticks,intervalMs:distribution(ticks.map(t=>t.intervalMs)),
        lagMs:distribution(ticks.map(t=>t.lagMs)),duplicates,seen:seen.size,writer:writerData,
        firstEventMs:firstEvent===undefined?null:firstEvent-origin,allEventsMs:completedAt===undefined?null:completedAt-origin,
        missingCount:expected.size-seen.size});
    }
  }
}

export async function enginePhase(phase,scratch,browser) {
  const vault = await load('packages/vault/src/index.ts');
  const {boot} = await load('apps/engine/src/boot.ts');
  const {TestProtection} = await load('packages/kernel/test/fixtures/credentials.ts');
  const dir=path.join(scratch,'vault');
  const desktopUserData=path.join(scratch,'device'), keys=path.join(scratch,'test-keys');
  fs.mkdirSync(desktopUserData);
  fs.mkdirSync(keys);
  const webAssetsDir=path.resolve('apps/web/dist');
  let fingerprint;
  if (phase==='editor') {
    const index=path.join(webAssetsDir,'index.html');
    requireThat(fs.existsSync(index),'missing-web-build');
    fingerprint=webFingerprint(webAssetsDir);
    detail('webBuild',fingerprint);
  }
  await measure('setup.seed',{notes:10000,tasks:2000,longBytes:50000},()=>seed(dir,vault),()=>{
    requireThat(Buffer.byteLength(longText)===50000 && fs.readdirSync(path.join(dir,'.huhu/tasks/items')).length===2000,'bad-seed');
    return seedEvidence(dir);
  });
  let engine;
  const bootStart=now();
  try {
    await measure('setup.boot',{},async()=>{
      engine=await boot({vaultPath:dir,create:true,desktopUserData,taskDispatchExecutor:null,
        moduleCredentialProtection:new TestProtection(keys),...(phase==='editor'?{webAssetsDir}:{})});
    },()=>({}),{limit:300000});
    const api=(name,input,timeout)=>call(engine,name,input,timeout);
    await measure('setup.waitIndex',{},()=>waitIndex(engine),r=>{
      requireThat(!r.incomplete && r.notes===10000,'index-incomplete-or-count');
      return {...r,fromBootMs:now()-bootStart};
    },{limit:245000});
    try { await preflight(api); } catch(e) {
      if (phase==='reads') for(const [k,n] of [['notes.read',30],['tasks.read',30],['tasks.list',3],['notes.list',3]])
        skip('hot.'+k,'preflight-failed',n);
      else detail('preflight',{ok:false});
      throw e;
    }
    if (phase==='reads') await reads(api);
    if (phase==='restricted')
      await (await import('./restricted.mjs')).restricted(engine,scratch,notes,tasks,checkNote,taskOK);
    if (phase==='watch') await watch(engine,dir);
    if (phase==='editor') {
      await (await import('./editor.mjs')).editor(api,browser,notes[9999],tail,dir,engine.vault.id,engine.dispatcher);
      requireThat(webFingerprint(webAssetsDir).sourceAssetHash===fingerprint.sourceAssetHash,'web-build-changed');
    }
  } finally {
    if (engine) await cleanup('engine',()=>engine.shutdown());
  }
}
