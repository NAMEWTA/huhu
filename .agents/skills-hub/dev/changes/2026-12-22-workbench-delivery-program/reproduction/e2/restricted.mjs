import fs from 'node:fs';
import path from 'node:path';
import { load, hash, measure, requireThat, detail } from './observations.mjs';
import { auditWindow, checkMembership } from './search.mjs';

const principal={caller:'cli',subject:'cli-subject'};
const grant={scopeId:'scope-examplea',projectId:'a'};
const other={scopeId:'scope-exampleb',projectId:'b'};
const exposed=['notes.read','tasks.read'];

// First 200 include the 1% split. The 49 remaining folders each fall entirely
// within one band. The root long note is member 10,000.
function stateFor(notes,pct,revision) {
  const paths=[];
  function add(relative,ordinal) {
    paths.push({path:relative,scope:ordinal<pct*100?grant:other,state:'admitted',purposes:['recall']});
  }
  for(let i=0;i<200;i++) add(notes[i].path,i);
  for(let i=200;i<9999;i+=200) add(path.posix.dirname(notes[i].path),i);
  add(notes[9999].path,9999);
  return {active:true,available:true,revision,roots:['Notes',notes[9999].path],
    paths,grants:[{subject:principal.subject,scope:grant,purposes:['recall']}]};
}

// Same real registry and activated plugin handlers as the loopback preflights.
// A separate Dispatcher supplies test policy and exposure, never edits the engine's settings.
export async function restricted(engine,scratch,notes,tasks,checkNote,taskOK) {
  const {Dispatcher,GatewayAudit,IdempotencyStore,KnowledgeAccessGate,knowledgeSurface}=
    await load('packages/kernel/src/index.ts');
  requireThat(knowledgeSurface('notes.read') && !knowledgeSurface('tasks.read'),'read-model-changed');
  const registry=engine.registry;
  for(const name of exposed) {
    const def=registry.get(name);
    requireThat(def?.scope==='read' && def.exposable && def.plugin===name.split('.')[0],'read-handler-unavailable');
  }
  const seeds=Array.from({length:498},(_,i)=>({at:new Date(i).toISOString(),entry:'cli',
    capability:'seed.'+i,code:'OK',ms:i}));
  const file=path.join(scratch,'read-audit.ndjson');
  fs.writeFileSync(file,seeds.map(s=>JSON.stringify(s)+'\n').join(''),{flag:'wx'});
  const audit=new GatewayAudit(file);
  const check=auditWindow(audit,file,seeds);
  let state,revision=0,calls=0,open=true;
  const gate=new KnowledgeAccessGate(engine.vault.root,()=>state,()=>[grant.scopeId,other.scopeId]);
  const dispatcher=new Dispatcher({registry,knowledgeAccess:gate,audit,idempotency:new IdempotencyStore(),
    isPluginEnabled:id=>exposed.some(name=>registry.get(name)?.plugin===id),
    grantedPermissions:()=>[],pluginOrigin:()=>'builtin',
    toolAccess:()=>({state:'ready',revision,choices:{'notes.read':open,'tasks.read':open}})});
  function configure(pct,enable=true) {
    state=stateFor(notes,pct,++revision);
    open=enable;
    const available=dispatcher.discover('cli').map(x=>x.name);
    requireThat(exposed.every(name=>available.includes(name)===enable),'read-discovery');
    const guard=gate.guard(principal);
    requireThat(guard.active && guard.deniesBulk,'inactive-gate');
    detail('readPolicy',{revision,pct,enabled:open,policyHash:hash(JSON.stringify(state)),
      ...checkMembership(guard,notes,notes.slice(0,pct*100))});
  }
  const call=(capability,input)=>dispatcher.call('cli',{capability,input,requestId:'e2-read-'+(++calls)},undefined,principal.subject);
  const denied=(reply,code,name)=>{
    requireThat(!reply.ok && reply.error?.code===code && !('data' in reply),'read-denial-or-leak');
    return {...check(code,'cli',name),denied:true};
  };
  const readNote=(name,pct,index,i,allow)=>{
    const n=notes[index];
    return measure(name,{pct,index,i,revision,allow,caller:'cli'},()=>call('notes.read',{path:n.path}),r=>{
      if (!allow) return denied(r,'NOT_FOUND','notes.read');
      requireThat(r.ok && Object.keys(r.data).sort().join(',')==='path,text,version','read-projection');
      return {...check('OK','cli','notes.read'),...checkNote(r.data,n)};
    });
  };
  for (const pct of [0,1,10,50,100]) {
    configure(pct);
    const count=pct*100;
    if(count) await readNote('access.'+pct+'.boundary',pct,count-1,0,true);
    if(count<notes.length) await readNote('access.'+pct+'.deniedBoundary',pct,count,0,false);
    for(let i=0;i<30;i++) {
      const index=Math.floor(i*(count||notes.length)/30);
      await readNote('access.'+pct+(count?'.notes.read':'.notes.denied'),pct,index,i,count>0);
    }
    // This capability has no knowledge path binding. Vary only the unrelated
    // note policy, using the same six semantic task IDs each time.
    for(let i=0;i<6;i++) {
      const t=tasks[i*337];
      await measure('tool.tasks.read',{policyContext:pct,i,revision,caller:'cli'},()=>call('tasks.read',{id:t.id}),r=>{
        requireThat(r.ok && taskOK(r.data,t),'tool-task-read');
        return {...check('OK','cli','tasks.read'),scopeApplies:false,verified:true};
      });
    }
  }
  configure(0);
  await readNote('access.revoked',0,0,0,false);
  configure(100,false);
  for(const name of exposed) {
    const input=name==='notes.read'?{path:notes[0].path}:{id:tasks[0].id};
    await measure('tool.closed.'+name,{revision},()=>call(name,input),r=>denied(r,'CAPABILITY_NOT_EXPOSED',name));
  }
}
