// Loaded as a virtual entry in the selected checkout's apps/web/src.
import { createElement as h, useLayoutEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { installWorkbenchUiFonts } from '@huhu/ui/noto-fonts';
import { EngineProvider, useWorkbenchTimeZone } from '@huhu/workbench';
import { FileTable } from '../../../plugins/ssh/src/ui/FileTable.tsx';
import { FileEntry } from '../../../plugins/ssh/src/shared/files.ts';
import '@huhu/ui/styles.css';
import '@huhu/workbench/shell.css';
import '../../../plugins/ssh/src/ui/ssh.css';
import '../../../plugins/ssh/src/ui/files.css';
import '../../../plugins/ssh/src/ui/workbench.css';

const parsedAt=performance.now();
const entries = Array.from({length:5000},(_,i)=>FileEntry.parse({
  name:'file-'+String(4999-i).padStart(5,'0')+'.log', type:'file', mode:'-rw-r--r--',
  mtime:1767225600000+i*1000, size:i*1024
}));
const parseMs=performance.now()-parsedAt;
let observation;
const endpoint = {baseUrl:location.origin,vaultId:'vault-e2table',
  host:{kind:'browser',sessionId:'fixture',draftScopeId:'fixture',generation:'table'}};
// Same ordinary remote pane as FilesPanel: ready, no batch provider,
// not compact, no split-pane fit, no queued transfers. No live commands.
const unavailable=()=>{throw new Error('Unexpected remote action');};
const selection={names:[],disabled:false,toggle:unavailable,setAll:unavailable,clear:unavailable};
const menuActions=entry=>[
  {id:'file',label:'打开与传输',items:[{id:'edit',label:'编辑',run:unavailable},{id:'download',label:'下载',run:unavailable}]},
  {id:'metadata',label:'文件操作',items:[{id:'properties',label:'属性',run:unavailable},{id:'rename',label:'重命名',run:unavailable}]},
  {id:'remove',label:'删除操作',items:[{id:'delete',label:'删除',tone:'danger',run:unavailable}]}
];
const style=document.createElement('style');
style.textContent='#root .ssh-file-table {height: 600px; max-block-size: none; width: min(100%, 1180px); overflow: auto;}';
document.head.append(style);

const fileNumber=row=>{
  const name=row.querySelector('[data-testid="files-open"]');
  const title=name?.getAttribute('title');
  if(!/^file-\d{5}\.log$/.test(title) || name.textContent.trim()!==title || name.disabled ||
    !row.querySelector('input[type=checkbox]:not(:disabled)') ||
    !row.querySelector('button[aria-haspopup=menu]:not(:disabled)') || row.cells.length!==6) return -1;
  return Number(title.slice(5,10));
};
// Diagnostic stamps only; preserve the original two animation callbacks.
const frame=()=>new Promise(resolve=>requestAnimationFrame(()=>{
  const first=performance.now();
  requestAnimationFrame(()=>resolve({first,second:performance.now()}));
}));
function screen() {
  const region=document.querySelector('.ssh-file-table');
  const rows=region.querySelectorAll('[data-testid="files-row"]');
  const box=region.getBoundingClientRect(), header=region.querySelector('thead').getBoundingClientRect();
  const top=Math.max(0,box.top+region.clientTop,header.bottom);
  const bottom=Math.min(innerHeight,box.top+region.clientTop+region.clientHeight);
  const left=Math.max(box.left,0), right=Math.min(box.right,innerWidth);
  // The header and body are separate row groups. Account for their actual CSS
  // spacing without treating a hole as a row or counting a blank viewport as full.
  const style=getComputedStyle(region.querySelector('table'));
  const gap=style.borderCollapse==='collapse'?0:parseFloat(style.borderSpacing.split(' ').at(-1));
  const indices=[];
  let filled=top, valid=bottom>top && region.clientHeight>=550 && document.visibilityState==='visible' &&
    !!region.querySelector('th[data-file-column=name][aria-sort=ascending]') &&
    !!region.querySelector('th input[type=checkbox]') && region.scrollHeight>region.clientHeight;
  const diagnosis={initial:valid,top,bottom,left,right,gap,docVisible:document.visibilityState,
    sort:region.querySelector('th[data-file-column=name]')?.getAttribute('aria-sort')??null,
    select:!!region.querySelector('th input[type=checkbox]')};
  // Read geometry only for the visible interval and the search for its first row.
  let low=0,high=rows.length;
  while(low<high) {
    const mid=(low+high)>>1;
    if(rows[mid].getBoundingClientRect().bottom<=top) low=mid+1;
    else high=mid;
  }
  for(let i=low;i<rows.length;i++) {
    const row=rows[i], b=row.getBoundingClientRect();
    if(b.top>=bottom) break;
    const id=fileNumber(row);
    const button=row.querySelector('[data-testid="files-open"]');
    const rect=button?.getBoundingClientRect();
    const headerBoundary=!indices.length && top===header.bottom && id===0;
    const space=Math.max(top,b.top)-filled;
    const expected=headerBoundary?2*gap:gap;
    if(!rect || id<0 || id>=5000 || b.height<=0 || !Number.isFinite(gap) || expected>=b.height ||
        space < -0.5 || space>expected+0.5 ||
        rect.right<=left || rect.left>=right || rect.width<=0 || rect.height<=0 ||
        getComputedStyle(button).visibility!=='visible' ||
        (indices.length && id!==indices.at(-1)+1)) valid=false;
    if (!valid && !diagnosis.firstInvalid) diagnosis.firstInvalid={id,prior:indices.at(-1),top:b.top,bottom:b.bottom,
      filled,button:rect ? [rect.left,rect.right,rect.width,rect.height,getComputedStyle(button).visibility]:null};
    filled=b.bottom;
    indices.push(id);
  }
  return {mounted:rows.length,firstIndex:indices.at(0)??null,lastIndex:indices.at(-1)??null,
    visibleRows:indices.length,visible:!!valid && filled>=bottom-gap-0.5 && indices.length>1,
    height:region.clientHeight,scrollTop:region.scrollTop,scrollHeight:region.scrollHeight,diagnosis:{...diagnosis,filled}};
}
window.verifyDirectory=async()=>{
  const region=document.querySelector('.ssh-file-table');
  const rows=()=>Array.from(region.querySelectorAll('[data-testid="files-row"]'));
  const ranges=[], seen=new Set();
  const full=rows().length===5000;
  let ordered=true;
  function collect() {
    const visible=screen();
    ranges.push(visible);
    if(!visible.visible) ordered=false;
    return visible;
  }
  async function move(top) {
    const start=performance.now();
    region.scrollTop=top;
    const assigned=performance.now();
    const stamps=await frame();
    const verifyStart=performance.now();
    const range=collect();
    const verified=performance.now();
    if(observation) observation.moves.push({
      sequence:observation.moves.length,assignMs:assigned-start,
      firstRafMs:stamps.first-start,secondRafMs:stamps.second-start,
      verifyMs:verified-verifyStart, firstIndex:range.firstIndex,lastIndex:range.lastIndex,
      mounted:range.mounted,visibleRows:range.visibleRows,visible:range.visible
    });
    return range;
  }
  const first=collect();
  let middle, last;
  if(full) {
    const mounted=rows();
    for(const [i,row] of mounted.entries()) {
      const n=fileNumber(row);
      if(n!==i || !row.getBoundingClientRect().height) ordered=false;
      seen.add(n);
    }
    const pos=mounted[2500].getBoundingClientRect().top-region.getBoundingClientRect().top;
    middle=await move(pos-region.clientHeight/2);
    last=await move(region.scrollHeight);
  } else {
    // A partial mount must prove the whole ordered sequence by overlapping
    // viewport walks. Neither the input count nor a large spacer is evidence.
    let current=first;
    for(let i=0;i<1500;i++) {
      if(!current.visible || current.firstIndex>seen.size || current.lastIndex<seen.size) {ordered=false;break;}
      for(let j=current.firstIndex;j<=current.lastIndex;j++) seen.add(j);
      if(current.firstIndex<=2500 && current.lastIndex>=2500) middle=current;
      if(current.lastIndex===4999) {last=await move(region.scrollHeight);break;}
      current=await move(region.scrollTop+Math.floor(region.clientHeight*.7));
    }
  }
  const back=await move(0);
  return {mounted:first.mounted,coverage:seen.size,ordered,fullMount:full,firstVerified:first.firstIndex===0,
    middleVerified:!!middle && middle.firstIndex<=2500 && middle.lastIndex>=2500,
    lastVerified:last?.lastIndex===4999,backVerified:back.firstIndex===0,ranges};
};
function TableFixture() {
  const {zone}=useWorkbenchTimeZone();
  const [mount,setMount]=useState(false);
  useLayoutEffect(()=>{
    if (!zone || mount) return;
    window.showDirectory=()=>{
      window.showDirectory=undefined;
      // Allocation and fixture parse are deliberately outside the existing timed boundary.
      observation={protocol:1,parseMs,mount:null,moves:[]};
      window.a20DirectoryObservation=observation;
      const start=performance.now();
      const changes=new MutationObserver(()=>{
        const first=document.querySelector('[data-testid="files-row"]');
        if(!first?.querySelector('[data-testid="files-open"]')) return;
        changes.disconnect();
        const commitMs=performance.now()-start;
        requestAnimationFrame(()=>{
          const firstRafMs=performance.now()-start;
          requestAnimationFrame(()=>{
            const frameMs=performance.now()-start;
            const verifyStart=performance.now();
            const range=screen();
            const verifyMs=performance.now()-verifyStart;
            window.firstDirectoryFrame={commitMs,frameMs,count:entries.length,zone,rows:range.mounted,...range};
            observation.mount={commitMs,firstRafMs,secondRafMs:frameMs,verifyMs};
          });
        });
      });
      changes.observe(document.getElementById('root'),{childList:true,subtree:true});
      setMount(true);
    };
    return ()=>{window.showDirectory=undefined;};
  },[zone,mount]);
  return mount ? h(FileTable,{entries,caption:'远端目录项目',onOpen:unavailable,selection,menuActions,menuScope:'e2-remote-standard',
    current:null,disabled:false,compact:false,fit:false}) : null;
}
// The virtual A01 fixture is not the full access host; use the same production
// font installer the host now uses. Keep the original `showDirectory` readiness
// boundary and double frame / complete sequence below completely unchanged.
void installWorkbenchUiFonts().then(status=>{
  if(status==='system')throw new Error('A20 locked workbench fonts unavailable');
  createRoot(document.getElementById('root')).render(h(EngineProvider,{endpoint},h(TableFixture)));
});
