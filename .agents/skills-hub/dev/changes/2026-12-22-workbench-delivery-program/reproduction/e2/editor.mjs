// Keep the browser's control clock and routing off the L3 Engine event loop.
// Private IPC only. No Web Key in argv, environment, journal or supervisor.
import { fork } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { measure, bounded, timeout, requireThat, failure, hash, cleanup, detail, now, load } from './observations.mjs';
import { withChromium, isolatedPage } from './browser.mjs';

const letters='abcdefghijklmnopqrst';
const edited=text=>text.slice(0,-1)+letters+'\n';
const matches=(read,doc,text)=>read?.path===doc.path && read.text===text && read.version===hash(text).slice(0,16);

// Only the editor worker and its private browser controller install these probes.
// performance.timeOrigin anchors separate monotonic timelines. utc at the journal
// includes IPC/forwarding delay. Keep a real tick across the end, not a synthetic 20.
function pulse(layer) {
  const start=now(), originEpochMs=performance.timeOrigin+start;
  let prev=start, ticks=[], finish;
  const timer=setInterval(()=>{
    const t=now(), interval=t-prev;
    ticks.push([t-start,interval,Math.max(0,interval-20)]);
    prev=t;
    if(ticks.length===250 || finish) {
      detail('editor.pulse',{layer,originEpochMs,periodMs:20,ticks,tail:!!finish});
      ticks=[];
    }
    if(finish) { clearInterval(timer); finish(); }
  },20);
  return ()=>new Promise(resolve=>{finish=resolve;});
}

function outcome(body) {
  if(body?.ok===true && Object.hasOwn(body,'data')) return 'ok';
  if(body?.error?.details?.outcome==='unknown') return 'unknown';
  switch(body?.error?.code) {
    case 'VERSION_CONFLICT': return 'conflict';
    case 'PERMISSION_DENIED': case 'CAPABILITY_NOT_EXPOSED': return 'denied';
    case 'NOT_FOUND': return 'missing';
    case 'PLUGIN_DISABLED': case 'CAPABILITY_NOT_FOUND': return 'unavailable';
    case 'READ_ONLY_VAULT': return 'read-only';
    case 'INVALID_INPUT': return 'invalid';
    case 'WRITE_PARTIAL': return 'unknown';
    default: return body?.ok===false ? 'rejected' : 'bad-envelope';
  }
}

// No patches to fetch, the page transport, permissions or the handler. Return
// the original promise. Correlation IDs exist only on the private IPC link
// and as map keys. A delayed IPC message can arrive AFTER a completed call.
function observeCalls(dispatcher) {
  const calls=new Map(), seqs=new Map(), start=now();
  const original=dispatcher.call, own=Object.hasOwn(dispatcher,'call');
  dispatcher.call=function(...args) {
    const [caller,request]=args;
    if(typeof caller!=='string' || !caller.startsWith('web:')) return Reflect.apply(original,this,args);
    const row={enterMs:now()-start};
    calls.set(request.requestId,row);
    const ended=status=>{ row.leaveMs=now()-start; row.business=status; };
    try {
      const promise=Reflect.apply(original,this,args);
      promise.then(value=>ended(outcome(value)),()=>ended('exception'));
      return promise;
    } catch(error) { ended('exception'); throw error; }
  };
  return {
    link:msg=>seqs.set(msg.requestId,msg.seq),
    close(){
      if(own) dispatcher.call=original;
      else delete dispatcher.call;
      detail('editor.dispatch',{originEpochMs:performance.timeOrigin+start,
        rows:[...calls].map(([id,row])=>({seq:seqs.get(id)??null,...row})),
        notObserved:[...seqs].filter(([id])=>!calls.has(id)).map(([,seq])=>seq)});
      calls.clear();
      seqs.clear();
    }
  };
}

export async function editor(api,binary,doc,tail,dir,vaultId,dispatcher,entryHash) {
  const config={enabled:true,bind:'127.0.0.1',port:0};
  const before=await measure('editor.preEdit',{},async()=>{
    await api('settings.update',{patch:{editor:{autosave:false}}},30000);
    requireThat((await api('settings.get',{},30000)).editor.autosave===false,'manual-save');
    return api('notes.read',{path:doc.path},30000);
  },r=>{
    requireThat(doc.text.endsWith(tail+'\n') && matches(r,doc,doc.text),'editor-preimage');
    return {bytes:Buffer.byteLength(r.text),sha256:hash(r.text),versionVerified:true,manual:true};
  });
  const expected=edited(doc.text);
  const finalRead=async()=>{
    const read=await api('notes.read',{path:doc.path},60000).catch(()=>null);
    let disk;
    try { disk=fs.readFileSync(path.join(dir,doc.path)); } catch { /* Keep the independent API result. */ }
    const apiMatch=matches(read,doc,expected), diskMatch=disk?.equals(Buffer.from(expected))===true;
    const changedVersion=!!read && read.version!==before.version;
    return {fullReadback:apiMatch && diskMatch && changedVersion,apiMatch,diskMatch,changedVersion,
      apiOriginal:matches(read,doc,doc.text),diskOriginal:disk?.equals(Buffer.from(doc.text))===true,
      readFailed:!read,diskFailed:!disk,bytes:disk?.length,savedSha256:diskMatch?hash(disk):undefined};
  };
  let calls,stopPulse;
  try {
    const {origin,token}=await measure('editor.host',{},async()=>{
      const host=await api('host.configure',config,30000);
      requireThat(host.state==='running' && Number.isInteger(host.port) && host.port>0,'loopback-host');
      const origin='http://127.0.0.1:'+host.port;
      requireThat(host.addresses.some(a=>new URL(a.url).origin===origin),'loopback-origin-missing');
      const {token}=await api('access.keys.create',{name:'e2-local-only',purpose:'web'},30000);
      requireThat(typeof token==='string' && !!token,'web-key');
      return {origin,token};
    },()=>({loopback:true}),{limit:62000});
    const client=fork(fileURLToPath(import.meta.url),['--local-editor'],{
      windowsHide:true,stdio:['ignore','ignore','ignore','ipc']
    });
    const closed=new Promise(resolve=>client.once('close',(code,signal)=>resolve({code,signal})));
    let error=false, complete=false, verify, persisted=false;
    client.on('error',()=>{error=true;});
    stopPulse=pulse('engine');
    calls=observeCalls(dispatcher);
    client.on('message',msg=>{
      if(msg.type==='link') { calls.link(msg); return; }
      if(msg.type==='sample' && msg.name==='editor.persist' && msg.status==='ok') persisted=true;
      if(msg.type==='sample' && msg.status!=='ok') persisted=false;
      if(msg.type==='terminal-read' && !verify) {
        verify=finalRead().catch(()=>({fullReadback:false,readFailed:true})).then(result=>{
          detail('editor.liveReadback',result);
          if (client.connected) client.send({type:'confirmed',result});
        });
      } else if(msg.type==='client-end') complete=true;
      else if(['begin','end','detail','sample'].includes(msg.type)) process.send(msg);
    });
    detail('editorProcesses',{enginePid:process.pid,clientPid:client.pid});
    client.send({origin,token,binary,doc,tail,vaultId,entryHash});
    const exit=await closed;
    await verify;
    const lost=error || !complete || exit.code!==0;
    if(!persisted || lost) detail('editor.unconfirmedTerminal',await finalRead().catch(()=>({readFailed:true})));
    if(lost) {
      process.send({type:'sample',name:'editor.client',step:'cleanup',status:'failed',reason:'client-tree-unconfirmed'});
      throw Object.assign(new Error(),{recorded:true});
    }
    if(!persisted) return;
    // Final independent read after the browser has released all page and draft handles.
    await measure('editor.terminal',{},finalRead,r=>{
      detail('terminalReadback',r);
      requireThat(r.fullReadback,'terminal-readback');
      return r;
    },{limit:62000});
  } finally {
    calls?.close();
    await stopPulse?.();
    await cleanup('webHost',()=>api('host.configure',{...config,enabled:false},30000));
  }
}

// Client timestamps are relative to the start of observation, before navigation.
// A later refresh has its own row and can never supply another request's proof.
function traffic(page,doc,vaultId) {
  const origin=now(), at=()=>now()-origin;
  const known=new Set(['notes.read','notes.list','notes.save','notes.draft.get','tasks.list','home.summary',
    'vault.info','vault.indexEntries','vault.list','settings.get','wiki.pages','knowledge.search',
    'vault.indexSnapshot','notes.tags','notes.folders','notes.hidden.get','vault.location']);
  const records=[], byRequest=new WeakMap(), sockets=[], first={}, gates=new Map();
  const state={saves:0,armed:false,receipt:false}, stopped=Promise.withResolvers();
  const version=hash(doc.text).slice(0,16), expected=edited(doc.text), next=hash(expected).slice(0,16);
  const gate=key=>{
    if(!gates.has(key)) gates.set(key,Promise.withResolvers());
    return gates.get(key);
  };
  function mark(key,seq,observed=at()) {
    if(first[key]!==undefined) return;
    first[key]=observed;
    detail('editor.first',{key,atMs:first[key],seq});
    gate(key).resolve();
  }
  function fail(reason,seq) {
    if(state.fault) return;
    state.fault={reason,seq,atMs:at()};
    detail('editor.fault',state.fault);
    stopped.resolve();
  }
  const checkFault=()=>requireThat(!state.fault,state.fault?.reason);
  const untilStopped=async fn=>{
    checkFault();
    const value=await Promise.race([fn(),stopped.promise]);
    checkFault();
    return value;
  };
  let ended=false;
  const wait=async key=>{
    await untilStopped(()=>gate(key).promise);
    requireThat(!ended,'observation-ended');
  };
  const end=()=>{ ended=true; stopped.resolve(); };
  const clock={originEpochMs:performance.timeOrigin+origin};
  detail('editor.clock',clock);
  page.on('pageerror',()=>fail('page-error'));
  page.on('crash',()=>fail('page-crash'));
  page.on('websocket',ws=>{
    if(new URL(ws.url()).pathname!=='/ws/events') return;
    const socket={atMs:at(),helloMs:[]};
    sockets.push(socket);
    ws.on('framereceived',({payload})=>{
      try {
        if(typeof payload==='string' && JSON.parse(payload)?.type==='hello') {
          socket.helloMs.push(at());
          mark('hello');
        }
      } catch { socket.invalidFrame=true; }
    });
    ws.on('close',()=>{ socket.closedMs=at(); });
  });

  let target, save;
  function needed(r) {
    return r===target || r.kind==='notes.save' || r.kind==='bootstrap' || r.kind==='session' ||
      (r.all && first.notes===undefined) || (r.kind==='vault.indexSnapshot' && first.index===undefined);
  }
  function reject(r,reason) {
    r.error??=reason;
    if(needed(r)) fail(reason,r.seq);
  }
  page.on('request',req=>{
    const atMs=at();
    try {
      const p=new URL(req.url()).pathname;
      let kind, input, requestId;
      if(p==='/api/v1/session') kind='session';
      else if(p==='/api/v1/bootstrap') kind='bootstrap';
      else if(p==='/api/v1/call') {
        const body=req.postDataJSON();
        kind=known.has(body.capability)?body.capability:'other';
        input=body.input;
        requestId=body.requestId;
      } else return;
      const seq=records.length+1;
      const r={seq,kind,atMs,target:['notes.read','notes.save','notes.draft.get'].includes(kind) && input?.path===doc.path};
      if(kind==='notes.list') r.all=input?.filter==='all';
      records.push(r);
      byRequest.set(req,r);
      if(typeof requestId==='string') process.send({type:'link',requestId,seq});
      if(kind==='notes.read' && r.target && !target) {
        target=r;
        state.readSeq=seq;
        mark('request',seq,atMs);
      }
      if(kind==='notes.save') {
        state.saves++;
        save??=r;
        state.saveSeq=save.seq;
        r.writeIdentified=typeof input?.writeId==='string' && input.writeId.length>0;
        r.sameVersion=input?.expectedVersion===version;
        r.exactBody=input?.text===expected;
        mark('saveRequest',seq,atMs);
        if(!state.armed || state.saves!==1) reject(r,'unexpected-save');
        else if(!r.target || !r.sameVersion || !r.exactBody) reject(r,'wrong-save-request');
      }
      detail('editor.request',r);
    } catch { fail('request-shape'); }
  });

  function timing(req,r) {
    const {startTime,requestStart,responseStart,responseEnd}=req.timing();
    if(startTime>0) r.browserStartMs=startTime-clock.originEpochMs;
    if(requestStart>=0) r.browserPreRequestMs=requestStart;
    if(responseStart>=requestStart && requestStart>=0) r.requestToHeadersMs=responseStart-requestStart;
    if(responseEnd>=0) r.requestTotalMs=responseEnd;
  }
  function accept(r) {
    if(r.error || r.finishedMs===undefined || !r.verified) return;
    if(r===target) mark('read',r.seq);
    if(r===save) { state.receipt=true; mark('receipt',r.seq); }
    if(r.all || r.kind==='vault.indexSnapshot') {
      const key=r.all?'notes':'index';
      if(first[key]===undefined) {
        state[key]={seq:r.seq,count:r.count,containsTarget:r.containsTarget};
        mark(key,r.seq);
        if(state.notes?.containsTarget===false && state.index?.containsTarget===false) fail('target-absent',r.seq);
      }
    }
    if(r.kind==='bootstrap') mark('bootstrap',r.seq);
  }
  page.on('requestfailed',req=>{
    const r=byRequest.get(req);
    if(!r) return;
    r.failedMs=at();
    timing(req,r);
    reject(r,'transport');
    detail('editor.failed',r);
  });
  page.on('requestfinished',req=>{
    const r=byRequest.get(req);
    if(!r) return;
    r.finishedMs=at();
    timing(req,r);
    accept(r);
    detail('editor.finished',r);
  });
  page.on('response',response=>{
    const req=response.request(), r=byRequest.get(req);
    if(!r) return;
    r.headersMs=at();
    r.http=response.status();
    r.httpOK=response.ok();
    timing(req,r);
    detail('editor.headers',r);
    if(!r.httpOK) return reject(r,r.http===401 || r.http===403?'http-denied':r.http===429?'http-busy':'http-error');
    if(r.kind==='session') {
      if(r.http===204) mark('login',r.seq);
      else reject(r,'session-status');
      return;
    }
    // Do not request the bodies of unrelated calls (including vault.location).
    // Their business status is recorded at the dispatcher.
    if(!r.all && r.kind!=='vault.indexSnapshot' && r.kind!=='bootstrap' && r!==target && r!==save) return;
    response.json().then(body=>{
      if(r.kind==='bootstrap') {
        r.verified=body?.vaultId===vaultId;
        if(!r.verified) reject(r,'wrong-vault');
        return;
      }
      r.business=outcome(body);
      if(r.business!=='ok') return reject(r,r.business);
      if(r===target) {
        r.samePath=body.data?.path===doc.path;
        r.exactBody=body.data?.text===doc.text;
        r.sameVersion=body.data?.version===version;
        r.verified=r.samePath && r.exactBody && r.sameVersion;
        if(!r.verified) reject(r,'wrong-preimage');
      } else if(r===save) {
        r.verified=body.data?.version===next && next!==version && !r.error;
        if(!r.verified) reject(r,'wrong-receipt');
      } else {
        const rows=r.all?body.data:body.data?.entries;
        if(!Array.isArray(rows)) return reject(r,'list-shape');
        r.count=rows.length;
        r.containsTarget=rows.some(row=>row?.path===doc.path);
        r.verified=true;
      }
    }).catch(()=>reject(r,'decode')).finally(()=>{
      r.decodedMs=at();
      accept(r);
      detail('editor.decoded',r);
    });
  });

  function snapshot(cut=at()) {
    const reached=key=>first[key]!==undefined && first[key]<=cut;
    const missing=['notes','index','request','read','title','editable','mounted','manual','markers'].filter(key=>!reached(key));
    const outstanding=records.filter(r=>r.atMs<=cut && !(r.failedMs<=cut) &&
      (!(r.finishedMs<=cut) || (r.httpOK && (r===target || r===save || r.all ||
        r.kind==='vault.indexSnapshot' || r.kind==='bootstrap') && !(r.decodedMs<=cut))));
    return {cutMs:cut,missing,firstMissing:missing[0]??null,first:Object.fromEntries(Object.entries(first).filter(([key])=>reached(key))),
      outstanding:outstanding.map(r=>({seq:r.seq,kind:r.kind,target:r.target,ageMs:cut-r.atMs,
        phase:!(r.headersMs<=cut)?'headers':!(r.finishedMs<=cut)?'finish':'decode'}))};
  }
  return {at,first,state,mark,wait,fail,checkFault,untilStopped,snapshot,end,
    report:()=>detail('editor.network',{...clock,...snapshot(),state,records,sockets})};
}

// Installed before the only navigation. No application state, DOM content,
// attribution, task names or error messages are copied into the trace.
function monitorPage() {
  const supported=globalThis.PerformanceObserver?.supportedEntryTypes??[];
  const history=supported.includes('visibility-state');
  const visibility=[[performance.now(),document.visibilityState==='visible']];
  document.addEventListener('visibilitychange',()=>visibility.push([performance.now(),document.visibilityState==='visible']));
  const tasks=[];
  const collect=entries=>{ for(const entry of entries) tasks.push([entry.startTime,entry.duration]); };
  let observer;
  if(supported.includes('longtask')) {
    observer=new PerformanceObserver(list=>collect(list.getEntries()));
    observer.observe({type:'longtask',buffered:true});
  }
  window.e2Page=()=>{
    if(observer) collect(observer.takeRecords());
    return {originEpochMs:performance.timeOrigin,longtask:!!observer,tasks,history,visibility:history?
      performance.getEntriesByType('visibility-state').map(e=>[e.startTime,e.name==='visible']):visibility};
  };
}

function domSnapshot({target,badKey}) {
  const count=selector=>document.querySelectorAll(selector).length;
  const tree='[data-testid="notes-resource-tree"] ';
  // Post-window observation of the actual Workbench's installed faces; no
  // font.load(), substitute CSS, or inference that loaded faces rendered all glyphs.
  const editors=[...document.querySelectorAll('[data-testid="markdown-editor"] .ProseMirror[contenteditable="true"]')]
    .filter(node=>node.getClientRects().length>0);
  const notoFaces=[...document.fonts].filter(face=>face.family.replace(/^['"]|['"]$/g,'').trim()==='Noto Sans SC Variable')
    .reduce((counts,face)=>{counts[face.status]=(counts[face.status]??0)+1;return counts;},{});
  const fontObservation={notoFaces,editorRequestsNoto:editors.length===1?
    getComputedStyle(editors[0]).fontFamily.includes('Noto Sans SC Variable'):null,scope:'after-timed-operation'};
  return {fontObservation,timeline:window.e2Page?.(),badKey:badKey===undefined?undefined:
    {i:badKey,keydown:false,...window.e2Keys?.[badKey]},ready:count('[data-testid="engine-state"]'),
    allSelected:document.querySelector('[data-testid="notes-section-all"]')?.getAttribute('aria-selected')==='true',
    files:count(tree+'[data-item-type="file"]'),folders:count(tree+'[data-item-type="folder"]'),
    targetMounted:!!document.querySelector(tree+'[data-item-path="'+CSS.escape(target)+'"]'),
    skeleton:count('.notes-document-skeleton'),documents:count('[data-testid="note-document"]'),
    readOnly:count('[data-testid="notes-reading-pane"]'),source:count('[data-testid="markdown-editor"][data-editor-mode="source"]'),
    editable:count('[data-testid="markdown-editor"] .ProseMirror[contenteditable="true"]'),
    manual:count('[data-testid="note-save"]'),conflict:count('[data-save-state="conflict"]'),
    unknown:count('[data-testid="note-verify-save"]'),draft:count('[data-testid="note-draft-restore"]'),
    alert:count('[data-testid="notes-module"] [role="alert"]')};
}

function instrument(element,{letters,last}) {
  window.e2Keys=[];
  const suffix=()=>element.lastElementChild?.textContent??'';
  element.addEventListener('keydown',event=>{
    if(!event.isTrusted || !/^[a-z]$/.test(event.key) || event.ctrlKey || event.metaKey) return;
    const start=performance.now();
    const i=window.e2Keys.length;
    const row={i,pageMs:start,keydown:true,keyMatches:event.key===letters[i],visible:document.visibilityState==='visible',
      previous:suffix()===last+letters.slice(0,i),trusted:false,confirmed:false};
    window.e2Keys.push(row);
    const expected=last+letters.slice(0,i+1);
    const observer=new MutationObserver(()=>{
      row.firstMutationMs??=performance.now()-start;
      check();
    });
    function check() {
      if(!row.trusted || row.domMs!==undefined || suffix()!==expected) return;
      row.domMs=performance.now()-start;
      observer.disconnect();
      requestAnimationFrame(()=>setTimeout(()=>{
        row.confirmed=suffix()===expected && document.visibilityState==='visible';
        row.afterFrameMs=performance.now()-start;
      },0));
    }
    element.addEventListener('input',ev=>{
      row.inputMs=performance.now()-start;
      row.trusted=ev.isTrusted && ev.inputType==='insertText' && ev.data===letters[i];
      if(row.firstMutationMs!==undefined) check();
    },{once:true,capture:true});
    observer.observe(element,{characterData:true,childList:true,subtree:true});
  },true);
}

async function drive({origin,token,binary,doc,tail,vaultId,entryHash}) {
  requireThat(/^http:\/\/127\.0\.0\.1:\d+$/.test(origin),'client-origin');
  const {formatWebLocation,parseWebLocation}=await load('packages/contracts/src/public-host.ts');
  const pathname=formatWebLocation({module:'notes',target:doc.path});
  const correct=url=>{
    const location=parseWebLocation(url.pathname);
    return url.origin===origin && location?.module==='notes' && location.target===doc.path && !url.hash && !url.search;
  };
  requireThat(correct(new URL(pathname,origin)),'unsupported-route');
  await withChromium(binary,async browser=>{
    const {page,context,check}=await isolatedPage(browser,origin);
    const stopPulse=pulse('client');
    const trace=traffic(page,doc,vaultId);
    const {at,first,state,mark,wait,fail,checkFault,untilStopped,snapshot}=trace;
    const last=doc.text.split('\n').at(-2);
    const title=page.locator('.notes-filename[title="'+doc.path+'"]:visible').filter({hasText:doc.path});
    const area=page.locator('[data-testid="note-document"]:visible').filter({has:title});
    const prose=area.locator('[data-testid="markdown-editor"] .ProseMirror[contenteditable="true"]:visible');
    const manual=area.getByTestId('note-save');
    const direct=()=>correct(new URL(page.url()));
    const status=value=>area.locator('[data-save-state="'+value+'"]');
    let badKey, legacy, alarm, documentResponse, closing=false, finished=false;

    // The old outcome is immutable. Even if the event loop runs the alarm late,
    // a title observed after the cutoff cannot qualify. Capture early hits too.
    function window89(ending=false) {
      const zero=first.workbench;
      if(legacy || zero===undefined) return;
      const deadline=zero+89000, t=at();
      const hit=first.title<=deadline;
      if(!hit && t<deadline && !ending) {
        clearTimeout(alarm);
        alarm=setTimeout(window89,Math.ceil(deadline-t));
        return;
      }
      clearTimeout(alarm);
      const cut=hit?Math.max(zero,first.title):Math.min(t,deadline);
      legacy={status:hit?'ok':t>=deadline?'timeout':'failed',limitMs:89000,ms:cut-zero,
        titleVisible:hit,observedMs:t-zero,...snapshot(cut)};
      detail('editor.window89',legacy);
    }

    // Start these watches before goto. Consumers may run much later. Closing
    // the context cancels outstanding Playwright waits on every exit path.
    function watch(locator,key,fatal=false) {
      locator.waitFor({state:'visible',timeout:0}).then(()=>{
        if(closing) return;
        if(fatal) fail(key);
        else {
          mark(key);
          if(key==='title') window89();
        }
      }).catch(()=>{ if(!closing) fail('dom-watch'); });
    }
    const step=async(name,limit,fn,deadline=Infinity)=>{
      const start=at(), end=Math.min(deadline,start+limit);
      detail('editor.step.begin',{name,atMs:start,limit,deadlineMs:end});
      try {
        const remaining=end-at();
        if(remaining<=0) throw timeout('editor-'+name);
        const value=await bounded(remaining,()=>untilStopped(fn),'editor-'+name);
        if(at()>end) throw timeout('editor-'+name);
        detail('editor.step.end',{name,ms:at()-start,status:'ok',...check()});
        return value;
      } catch(err) {
        detail('editor.step.end',{name,ms:at()-start,...failure(err),...snapshot()});
        throw err;
      }
    };
    try {
      await page.addInitScript(monitorPage);
      watch(area.locator('.notes-filename').filter({hasText:doc.path}),'title');
      watch(prose,'editable');
      watch(page.locator('.notes-document-skeleton').first(),'skeleton');
      watch(page.locator('[data-testid="notes-module"] .hu-field-error[role="alert"], .notes-view-switch .hu-banner-danger:not([data-testid])').first(),'document-alert',true);
      watch(area.locator('[data-testid="note-draft-restore"]'),'draft-present',true);
      watch(area.getByTestId('note-save-conflict'),'save-conflict-or-unknown',true);
      watch(area.getByTestId('note-save-failed'),'save-failed',true);
      await measure('editor.workbench',{entry:'web-direct',viewport:[1440,900]},async()=>{
        await step('navigate',30000,async()=>{
          const response=await page.goto(origin+pathname+'#'+new URLSearchParams({key:token}),{waitUntil:'domcontentloaded',timeout:29000});
          requireThat(response?.ok(),'navigation-failed');
          documentResponse=response;
        });
        await step('session',45000,()=>bounded(44000,()=>Promise.all([wait('login'),wait('bootstrap')]),'session'));
        await step('route',20000,()=>page.waitForURL(correct,{waitUntil:'commit',timeout:19000}));
        await step('workbench',90000,()=>page.getByTestId('engine-state').filter({hasText:/引擎就绪/}).waitFor({state:'attached',timeout:89000}));
        mark('workbench');
        window89();
      },check,{limit:186000});
      await measure('editor.open',{bytes:Buffer.byteLength(doc.text),entry:'web-direct'},async()=>{
        const end=first.workbench+256000;
        await step('request',90000,()=>wait('request'),first.workbench+90000);
        await step('read',90000,()=>wait('read'),Math.min(end,Math.max(first.request,first.workbench)+90000));
        await step('mount',60000,async()=>{
          await Promise.all([wait('title'),wait('editable')]);
          requireThat(await area.count()===1 && await prose.count()===1,'wrong-editor-mount');
          mark('mounted');
          await manual.waitFor({state:'visible',timeout:60000});
          mark('manual');
        },end);
        await step('markers',15000,async()=>{
          await prose.filter({hasText:tail}).waitFor({state:'visible',timeout:14000});
          const proof=await prose.evaluate((el,{last,tail})=>({
            head:el.textContent.startsWith('E2LongDocument'),end:el.textContent.endsWith(tail),
            heading:el.querySelector('h1')?.textContent==='E2LongDocument',
            paragraph:el.lastElementChild?.tagName==='P' && el.lastElementChild.textContent===last,
            visible:document.visibilityState==='visible'
          }),{last,tail});
          detail('editor.markers',{...proof,route:direct()});
          requireThat(Object.values(proof).every(Boolean) && direct(),'wrong-editor');
          mark('markers');
        },end);
        if(at()>end) throw timeout('editor-open');
      },()=>({...check(),editorReady:true,readSeq:state.readSeq,fromWorkbenchMs:first.markers-first.workbench}),{limit:256000});

      await measure('editor.focus',{},()=>step('focus',15000,async()=>{
        await prose.locator('p').filter({hasText:tail}).last().click({timeout:10000});
        checkFault();
        await page.keyboard.press('ControlOrMeta+End');
        const ready=await prose.evaluate((el,last)=>{
          const s=document.getSelection(), p=el.lastElementChild;
          if(!el.contains(document.activeElement) || !s?.isCollapsed || !p?.contains(s.anchorNode)) return false;
          const range=document.createRange();
          range.selectNodeContents(p);
          range.setEnd(s.anchorNode,s.anchorOffset);
          return range.toString()===last && p.textContent===last;
        },last);
        detail('editor.caret',{ready});
        requireThat(ready,'caret-not-at-tail');
        await prose.evaluate(instrument,{letters,last});
        mark('focused');
      }),check);
      for(const [i,key] of [...letters].entries()) {
        let stage='press', row, exact;
        try {
          await measure('editor.key',{i},async()=>{
            const start=at();
            row=await bounded(6500,()=>untilStopped(async()=>{
              await page.keyboard.press(key);
              stage='frame';
              try {
                await page.waitForFunction(n=>{
                  const key=window.e2Keys[n];
                  return key && (Number.isFinite(key.afterFrameMs) || !key.previous || !key.keyMatches ||
                    !key.visible || (Number.isFinite(key.inputMs) && !key.trusted));
                },i,{timeout:5000});
              } catch(err) {
                if(err.name==='TimeoutError') throw timeout('key-frame');
                throw err;
              }
              stage='collect';
              return page.evaluate(n=>window.e2Keys[n],i);
            }),'key-deadline');
            if(at()-start>6500) throw timeout('key-deadline');
            return row;
          },async r=>{
            stage='verification';
            const expected=last+letters.slice(0,i+1);
            exact=await bounded(5000,()=>prose.evaluate((el,expected)=>
              el.textContent.endsWith(expected) && el.lastElementChild?.textContent===expected,expected),'key-verification');
            checkFault();
            requireThat(r.i===i && r.keydown && r.visible && r.keyMatches && r.previous && r.trusted && r.confirmed &&
              Number.isFinite(r.inputMs) && Number.isFinite(r.firstMutationMs) && Number.isFinite(r.domMs) && r.domMs>=r.inputMs &&
              Number.isFinite(r.afterFrameMs) && r.afterFrameMs>=r.domMs && exact && state.saves===0 && direct(),'input-not-applied');
            return {...r,exact,...check()};
          },{metric:r=>r.domMs,limit:6500});
        } catch(err) {
          detail('editor.firstBadKey',{i,stage,saves:state.saves,row,exact});
          badKey=i;
          throw err;
        }
      }
      await measure('editor.persist',{keys:letters.length},async()=>{
        const end=at()+136000;
        await step('dirty',10000,async()=>{
          await status('dirty').waitFor({state:'attached',timeout:9000});
          requireThat(await manual.isEnabled() && direct() && !state.saves,'unexpected-save-state');
          mark('dirty');
        },end);
        await step('save',60000,async()=>{
          // Never retry, including when the request, reply or UI is ambiguous.
          requireThat(!state.saves && !state.armed,'unexpected-save');
          state.armed=true;
          mark('shortcut');
          await page.keyboard.press('ControlOrMeta+s');
          await bounded(59000,()=>wait('receipt'),'save-receipt');
          requireThat(state.saves===1 && state.receipt,'unverified-save');
          await status('saved').waitFor({state:'attached',timeout:15000});
          mark('saved');
        },end);
        return step('readback',65000,async()=>{
          const result=await new Promise(resolve=>{
            mark('readbackStart');
            process.once('message',message=>{
              if(message.type==='confirmed') {
                mark('readbackEnd');
                resolve(message.result);
              }
            });
            process.send({type:'terminal-read'});
          });
          const uiSaved=await status('saved').count()===1 && await status('conflict').count()===0;
          return {...result,uiSaved};
        },end);
      },r=>{
        checkFault();
        requireThat(r.uiSaved && r.fullReadback && state.saves===1 && state.receipt && direct(),'saved-text-or-version');
        return {...check(),...r,matchedReceipt:true};
      },{limit:136000});
      finished=true;
    } finally {
      window89(true);
      trace.end();
      // One bounded diagnostic read outside the measured operation. Never
      // turn a failed or unknown write into success based on a later read.
      const dom=await bounded(1800,()=>page.evaluate(domSnapshot,{target:doc.path,badKey}),'diagnostics')
        .catch(()=>({unavailable:true}));
      detail('editor.dom',{...dom,atMs:at(),direct:direct()});
      // Attest the exact original document response after the timed operation;
      // the already received Response handle is never a second navigation.
      const entryProof=await bounded(1800,async()=>{
        const request=documentResponse?.request();
        const address=documentResponse ? new URL(documentResponse.url()) : null;
        const location=address ? parseWebLocation(address.pathname) : null;
        // This is the initial key-link document, before the existing browser flow removes
        // its fragment. A fragment is not transmitted in HTTP and is never reported.
        const scoped=!!request && address?.origin===origin && !address.search && !address.username &&
          !address.password && location?.module==='notes' && location.target===doc.path && request.method()==='GET' &&
          request.isNavigationRequest() && !request.redirectedFrom() && !request.redirectedTo() &&
          documentResponse.status()===200 && !documentResponse.fromServiceWorker();
        if (!scoped) return {scoped:false,matched:false};
        const body=await documentResponse.body();
        const sha256=hash(body);
        return {scoped,matched:sha256===entryHash,bytes:body.length,sha256};
      },'editor-entry-proof').catch(()=>({unavailable:true,matched:false}));
      detail('editor.entry',entryProof);
      closing=true;
      const rejection=state.fault?.seq===state.saveSeq?state.fault?.reason:undefined;
      const write=!state.armed && !state.saves?'not-sent':state.saves>1?'multiple':
        state.receipt?'receipt':['conflict','denied','http-denied','invalid','read-only','unavailable','missing'].includes(rejection)?
          rejection:'unknown';
      detail('editor.write',{write,saves:state.saves,seq:state.saveSeq,uiSaved:first.saved!==undefined,
        readbackStarted:first.readbackStart!==undefined,readbackReturned:first.readbackEnd!==undefined});
      trace.report();
      try { await cleanup('editorContext',()=>context.close()); }
      finally { await stopPulse(); }
      if(finished) {
        checkFault();
        check();
        requireThat(state.saves===1,'late-save');
        requireThat(entryProof.matched,'editor-entry-unproven');
      }
    }
  },{width:1440,height:900});
}

if(process.argv[2]==='--local-editor') {
  const temp=fs.realpathSync(process.env.TEMP);
  requireThat(process.send && path.basename(temp).startsWith('.scratch-') &&
    path.dirname(path.dirname(temp))===fs.realpathSync(import.meta.dirname),'uncontrolled-client');
  const params=await new Promise(resolve=>process.once('message',resolve));
  try { await drive(params); }
  catch(err) {
    if(!err?.recorded) process.send({type:'sample',name:'editor.client',step:'setup',...failure(err)});
  }
  await new Promise(resolve=>process.send({type:'client-end'},resolve));
  process.disconnect();
}
