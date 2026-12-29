'use strict'
// Offline review. All identifiers, paths, command previews and receipts are samples.
const $=id=>document.getElementById(id)
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c])
const I=(key,size=16)=>`<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${art[key]||''}</svg>`
const B=(id,body,cls='',name='',extra='')=>`<button type="button" data-act="${id}" class="${cls}" ${name?`aria-label="${esc(name)}" title="${esc(name)}"`:''} ${extra}>${body}</button>`
const ic=(act,key,title,cls='',extra='')=>B(act,I(key,cls.includes('mini')?14:16),'icon '+cls,title,extra)
const elide=(s,tag='span')=>`<${tag} class="ell" title="${esc(s)}">${esc(s)}</${tag}>`
const keycap=s=>`<kbd>${esc(s)}</kbd>`
const platform=document.documentElement.dataset
const compact=matchMedia('(max-width:800px)')
const reduced=matchMedia('(prefers-reduced-motion:reduce)')
const skin=matchMedia('(prefers-color-scheme:dark)')
platform.mode=skin.matches?'dark':'light'
const providers={claude:'Claude Code',codex:'Codex',pi:'Pi',agy:'Antigravity CLI',shell:'终端',opencode:'OpenCode'}
const logo=(app,size=16)=>logos[app]?`<img class="brandIcon ${app}" width="${size}" height="${size}" alt="" src="${logos[app]}">`:I('SquareTerminal',size)
const stateNames={working:'工作中',idle:'待命',permission:'待授权',question:'待回答',auth:'需登录',done:'本轮结束',error:'出错',unknown:'未知',asleep:'休眠',ended:'已退出',offline:'离线',pending:'待核对'}
const machines=[{id:'local',name:'本机',online:true,programs:['claude','codex','pi','agy']},{id:'build',name:'构建机',online:true,programs:['codex','pi']}]
const locations=[
 {name:'订单服务',code:'OS',color:'coral',host:0,branch:'fix/refund',path:'D:/Projects/orders-refund',group:'orders'},
 {name:'订单服务',code:'OS',color:'coral',host:0,branch:'main',path:'D:/Projects/orders',group:'orders'},
 {name:'山海笔记',code:'山',color:'blue',host:0,branch:'main',path:'D:/Projects/coast',group:'coast'},
 {name:'运维手册',code:'运',color:'green',host:0,branch:'docs/release',path:'D:/Projects/handbook',group:'docs'},
 {name:'订单服务',code:'OS',color:'violet',host:1,branch:'review',path:'/srv/orders',group:'orders'}
]
let nextId=9, nextTab=10, nextSplit=10, selected=0, navOpen=!compact.matches, byState=false, hostFilter=-1
let noticeTimer, focusRequest='', landing=null, zoom=false, nextReceipt=3
const folded=new Set(), events=[], terminal=new Map()
const here=()=>locations[selected]
const host=space=>machines[space.host]
const find=id=>terminal.get(Number(id))
const room=n=>locations[n.space]
const addr=n=>`${room(n).host?'build/':''}t${n.localId}`
const state=n=>n.state==='ended'?'ended':!host(room(n)).online?'offline':n.pending?'pending':n.state
const needs=n=>['permission','question','auth'].includes(state(n))
const canTake=n=>!n.external&&!n.bound&&!n.other&&!['offline','pending','asleep','ended','auth'].includes(state(n))
const writable=n=>canTake(n)&&!needs(n)
const liveNodes=()=>[...terminal.values()].filter(n=>n.state!=='ended'&&n.state!=='asleep')
const allAlerts=()=>liveNodes().filter(needs)
const mark=(n,short=false)=>`<span class="signal ${state(n)}" title="${stateNames[state(n)]}">${n.unread&&state(n)==='done'?I('CircleCheck',13):'<i></i>'}${short?'':n.unread&&state(n)==='done'?'未读完成':stateNames[state(n)]}</span>`
function create(id,space,app,name,status,extras={}){
 const n={id,localId:id,space,app,name,state:status,draft:'',cursor:0,choice:0,sent:[],feed:[],owned:false,turn:1,...extras}
 terminal.set(id,n)
 return n
}
function tab(id,title,root,focus){
 return {id,title,root,focus:focus??root}
}
function split(a,b,axis='right',ratio=54){return {id:nextSplit++,axis,a,b,ratio}}
const leafs=root=>typeof root==='number'?[root]:[...leafs(root.a),...leafs(root.b)]
function transplant(root,id,next){
 if(typeof root==='number')return root===id?next:root
 const a=transplant(root.a,id,next), b=transplant(root.b,id,next)
 return a===null?b:b===null?a:{...root,a,b}
}
function getSplit(root,id){
 if(typeof root==='number')return
 return root.id===+id?root:getSplit(root.a,id)||getSplit(root.b,id)
}
function setup(){
 create(1,0,'claude','退款日期口径','permission',{goal:'统一退款的日期口径，补上跨日订单的边界用例。',turn:3,request:'pnpm exec vitest run test/refund.test.ts'})
 create(2,0,'codex','核对回归范围','working',{goal:'只读检查这次修改对订单和账单的影响。',turn:2})
 create(3,0,'shell','PowerShell','idle',{goal:'查看当前检出状态'})
 create(4,0,'pi','时区样本','done',{parent:2,unread:true,goal:'核对台北时区的跨日样本。',feed:['订单在午夜前创建，退款应计入 12 月 28 日。']})
 create(5,1,'codex','订单接口梳理','idle',{goal:'按调用路径梳理订单接口。'})
 create(6,2,'claude','潮位记录导入','done',{goal:'保留来源时区，整理 12 条观测记录。',unread:true,feed:['已检查 12 条记录，未发现重复。']})
 create(7,3,'pi','发布记录','asleep',{goal:'更新本周的发布记录。'})
 create(8,4,'codex','远端构建日志','working',{goal:'检查最近一次构建的结果。',localId:2})
 create(0,0,'opencode','外部终端','unknown',{external:true,localId:42,goal:'初始目标未记录'})
 locations.forEach((s,i)=>{
   s.tabs=[ [tab(1,'退款核对',split(1,2),1),tab(2,'PowerShell',3)], [tab(3,'接口梳理',5)], [tab(4,'潮位记录',6)],[],[tab(5,'构建日志',8)] ][i]
   s.active=s.tabs[0]?.id;s.recent=s.active?[s.active]:[];s.tool='';s.width=310
 })
 events.push({kind:'进程快照',who:'本机 · t1',line:'live · blocked / permission · turn 3',id:1},
 {kind:'只读旁观',who:'本机 · t2',line:'hc attach --observe t2',id:2})
}
const activeTab=(s=here())=>s.tabs.find(x=>x.id===s.active)
const owner=n=>room(n).tabs.find(t=>leafs(t.root).includes(n.id))
const focused=()=>find(activeTab()?.focus)
function record(n,kind,line){
 events.unshift({id:n.id,who:host(room(n)).name+' · '+addr(n),kind,line})
}
function announce(text){
 clearTimeout(noticeTimer);$('live').textContent=text
 noticeTimer=setTimeout(()=>$('live').textContent='',3000)
}
function addressButton(n){return B('log:'+n.id,esc(addr(n)),'address',addr(n)+' · 查看调用记录')}
function topBar(){
 return `<div class="pair">${ic('nav',navOpen?'PanelLeftClose':'PanelLeft','切换侧栏','',`aria-expanded="${navOpen}"`)}
 <span class="appMark">h</span><b>HomeCLI</b><span class="sep wide"></span>
 <span class="crumb wide">${I(here().host?'Server':'Monitor',14)}${host(here()).name} <em>/</em></span>
 ${B('workspaces',elide(here().name)+I('ChevronDown',13),'crumb','切换工作区')}
 ${B('checkout',I('GitBranch',13)+elide(here().branch),'crumb wide','切换或新建检出')}</div>
 <div class="pair rightTools">
 ${ic('palette','Search','命令面板 · Ctrl Shift P')}
 ${B('alerts',I('Bell')+(allAlerts().length?`<b>${allAlerts().length}</b>`:''),'bell','需要你处理')}
 ${ic('theme',platform.mode==='dark'?'Moon':'Sun','切换明暗','wide')}
 ${ic('settings','Settings2','工作台设置')}</div>`
}
function agentLine(n,attention=false){
 const active=focused()===n&&(!attention||byState)
 const mini=n.parent&&!byState&&!attention
 const id=(attention?'urgent:':'pick:')+n.id
 return `<div class="agentLine ${active?'selected':''} ${mini?'nested':''}">
 ${B(id,logo(n.app,15)+elide(n.name)+mark(n),'agent',n.name+' · '+providers[n.app]+' · '+addr(n)+' · '+stateNames[state(n)],active?'aria-current="true"':'')}</div>`
}
function spaceRows(s,i){
 const ns=[...terminal.values()].filter(n=>n.space===i&&!n.external&&n.state!=='ended')
 const isHere=selected===i,open=!folded.has(i)
 return `<div class="checkout ${isHere?'current':''}"><div class="inline">
 ${ic('fold:'+i,open?'ChevronDown':'ChevronRight',(open?'折叠':'展开')+s.branch,'mini',`aria-expanded="${open}"`)}
 ${B('space:'+i,I('GitBranch',13)+elide(s.branch),'branch',s.name+' / '+s.branch+' · '+s.path)}
 ${ic('newAt:'+i,'Plus','在 '+s.branch+' 新建','mini')}</div>
 ${open?ns.map(n=>agentLine(n)).join('')||B('newAt:'+i,'新建第一个终端','emptyLink'):''}</div>`
}
function projectRows(machine){
 const ids=locations.map((_,i)=>i).filter(i=>locations[i].host===machine.idIndex)
 const groups=[...new Set(ids.map(i=>locations[i].group))]
 return `<div class="machineLine">${I(machine.idIndex?'Server':'Monitor',14)}${machine.name}<small class="${machine.online?'ok':'warn'}">${machine.online?'在线':'离线'}</small>${ic('machine:'+machine.idIndex,'Ellipsis','管理'+machine.name,'mini')}</div>`+
 groups.map(group=>{
  const list=ids.filter(i=>locations[i].group===group),s=locations[list[0]]
  return `<section class="project"><div class="projectTitle"><span class="projectIcon ${s.color}">${esc(s.code)}</span>${elide(s.name,'strong')}${ic('repo:'+list[0],'Ellipsis','管理 '+s.name,'mini')}</div>${list.map(i=>spaceRows(locations[i],i)).join('')}</section>`
 }).join('')
}
function sidebar(){
 const list=[...terminal.values()].filter(n=>(hostFilter<0||room(n).host===hostFilter)&&n.state!=='ended')
 const needsHere=list.filter(needs)
 const cap=(text,count)=>`<div class="caption">${text} <span>${count}</span></div>`
 const group=(name,ns)=>ns.length?cap(name,ns.length)+ns.map(n=>agentLine(n)).join(''):''
 return `<div class="navTools">${B('palette',I('Search')+'查找会话或命令'+keycap('Ctrl ⇧ P'),'lookup')}
 <div class="pair">${B('host',I('Monitor')+(machines[hostFilter]?.name||'全部机器')+I('ChevronDown',12),'machinePick')}
 ${ic('addSpace','FolderPlus','打开工作区')}${ic('new','Plus','新建会话')}</div>
 <div class="seg"><i style="transform:translateX(${byState?100:0}%)"></i>${['工作区','优先级'].map((s,i)=>B('sort:'+i,s,byState===!!i?'on':'','',`aria-pressed="${byState===!!i}"`)).join('')}</div></div>
 <div id="navList" data-scroll="nav">
 ${needsHere.length?cap('需要你处理',needsHere.length)+needsHere.map(n=>agentLine(n,true)).join(''):''}
 ${byState?group('未读完成',list.filter(n=>n.unread&&state(n)==='done'))+
 group('工作中',list.filter(n=>state(n)==='working'))+
 group('待命与其他',list.filter(n=>!needs(n)&&state(n)!=='working'&&!(n.unread&&state(n)==='done'))):
 machines.map((m,i)=>hostFilter<0||i===hostFilter?projectRows({...m,idIndex:i}):'').join('')+
 group('未归类',list.filter(n=>n.external))}
 </div><div class="navFoot">${B('tool:history',I('History')+'会话历史') +ic('log','Activity','Core 调用记录')+ic('settings','Settings','设置')}</div>`
}
function tabs(){
 const s=here()
 const tabButtons=s.tabs.map(t=>{
 const on=t===activeTab(),n=find(t.focus),ids=leafs(t.root)
 return `<div class="deskTab ${on?'current':''}" data-tab="${t.id}" draggable="true">
 ${B('select:'+t.id,logo(n.app,14)+elide(t.title)+(ids.length>1?`<small>${ids.length}</small>`:'')+(ids.some(id=>needs(find(id)))?'<i class="hot"></i>':''),'tabName',t.title,`id="tab-${t.id}" role="tab" aria-selected="${on}" tabindex="${on?0:-1}"`)}
 ${ic('closeTab:'+t.id,'X','关闭标签 '+t.title+'，保留进程','mini closeTab')}</div>`
 }).join('')
 return `<div class="tabStrip"><div id="tabScroll" role="tablist" aria-label="工作区标签" data-scroll="tabs-${selected}">${tabButtons}</div>
 ${ic('new','Plus','新建终端或 Agent')+ic('tabmenu','ChevronDown','标签与排列')}
 <div class="tools">${[['files','Folder','文件'],['changes','GitPullRequest','变更'],['history','History','历史']].map(([k,svg,name])=>B('tool:'+k,I(svg)+`<span>${name}</span>`+(k==='changes'&&!selected?'<small>2</small>':''),s.tool===k?'on':'',name,`aria-pressed="${s.tool===k}"`)).join('')}</div></div>`
}
function terminalBar(n){
 const m=host(room(n))
 let status='只读',action=''
 if(n.state==='ended')status='历史快照'
 else if(!m.online){status='离线 · 最后画面';action=B('connect:'+room(n).host,'重连核对')}
 else if(n.pending){status='待核对 · '+n.pending.key;action=B('verify:'+n.id,'核对原回执')}
 else if(n.other){status='手机正在控制 · 42 列';action=B('return:'+n.id,'模拟归还')}
 else if(n.external||n.bound)status='仅限旁观'
 else if(n.state==='auth')status='请在原终端登录'
 else{
  status=n.owned?'正在控制':'只读旁观'
  action=B('take:'+n.id,I(n.owned?'Eye':'MousePointer2',13)+(n.owned?'归还控制':'接管输入'))
 }
 return `<div class="termBar ${n.owned?'owner':''}">${I('GitBranch',13)}${elide(room(n).branch)}
 <span class="spacer"></span><span class="access">${status}</span>${action}</div>`
}
function pane(n,one){
 const on=focused()===n
 return `<section class="pane ${on?'focused':''} ${one?'lone':''}" data-pane="${n.id}" aria-label="${esc(n.name)}">
 <div class="paneHead">${B('focus:'+n.id,logo(n.app)+elide(n.name,'b'),'paneTitle',n.name+' · '+providers[n.app])}${mark(n)}${addressButton(n)}
 <div class="paneButtons">${ic('split:'+n.id+':right','Columns2','向右分栏','splitIcon')+ic('split:'+n.id+':down','Rows2','向下分栏','splitIcon')+(one&&!zoom?'':ic('zoom:'+n.id,zoom?'Minimize2':'Maximize2',zoom?'还原分栏':'放大分栏','zoomIcon'))+ic('menu:'+n.id,'Ellipsis','会话操作')+ic('close:'+n.id,'X','关闭窗格，保留进程','closeIcon')}</div></div>
 <div class="terminalSlot" data-term="${n.id}" role="region" aria-label="${esc(providers[n.app]+' · '+addr(n)+' 终端')}"></div>
 ${terminalBar(n)}</section>`
}

function choices(){
 const s=here(),m=host(s)
 if(!m.online)return `<p>${m.name}已离线</p>${B('connect:'+s.host,'重新连接','fill')}`
 const options=['shell',...m.programs,...['claude','pi','agy','opencode'].filter(x=>!m.programs.includes(x)).slice(0,2)]
 return `<div class="chooseList">${options.map((app,i)=>{
 const has=!i||m.programs.includes(app)
 return (i===1?'<div class="caption">启动 Agent</div>':'')+B('start:'+app,logo(app)+providers[app]+(has?keycap(i||'T'):'<small>未检测到</small>'),'menuRow','',has?'':'disabled')
 }).join('')}</div>`
}
function reattachable(n){
 if(!landing||!n||n.space!==selected||n.external||!host(here()).online||['ended','asleep'].includes(n.state))return false
 const t=owner(n)
 return !t||t!==activeTab()&&typeof t.root==='number'
}
function attachList(){
 const avail=[...terminal.values()].filter(reattachable)
 if(!avail.length)return ''
 return '<div class="caption">使用此检出的已有会话</div>'+avail.map(n=>
 B('insert:'+n.id,logo(n.app)+elide(n.name)+'<small>'+addr(n)+(owner(n)?' · 移入':' · 旁观')+'</small>','menuRow')).join('')
}
function welcome(){
 return `<section class="landing"><div><div class="inline"><h2 class="spacer">${landing?'在此分栏打开':'新建会话'}</h2>${landing?ic('abort','X','取消分栏'):''}</div>
 <p class="quietText">${host(here()).name} / ${esc(here().name)} / ${esc(here().branch)}</p>
 ${choices()}${B('custom',I('SlidersHorizontal')+'指定名称与启动参数','menuRow')}${attachList()}</div></section>`
}
function extent(root,axis){
 if(typeof root==='number')return axis==='right'?285:315
 const a=extent(root.a,axis),b=extent(root.b,axis)
 return root.axis===axis?a+b+1:Math.max(a,b)
}
function renderTree(root,one){
 if(typeof root==='number')return root===-1?welcome():pane(find(root),one)
 const side=root.axis==='right'
 return `<div class="partition ${root.axis}" data-group="${root.id}" style="--share:${root.ratio}%;--first:${extent(root.a,root.axis)}px;--second:${extent(root.b,root.axis)}px">
 ${renderTree(root.a,false)}
 <div class="grip" role="separator" tabindex="0" aria-label="调节分栏" aria-orientation="${side?'vertical':'horizontal'}" aria-valuenow="${root.ratio}" aria-valuemin="25" aria-valuemax="75" data-divider="${root.id}"></div>
 ${renderTree(root.b,false)}</div>`
}
const files=['src/orders/refund.ts','test/refund.test.ts','src/billing/ledger.ts','README.md']
const contents=['function refundDay(order) {\n  return day(order.createdAt, order.tz)\n}',"it('按订单时区判断跨日', () => {\n  expect(dayOfRefund).toBe('2026-12-28')\n})",'const key = day(createdAt, timezone)','订单服务 · 本地开发说明']
function toolView(){
 const s=here(),file=s.file??0,key=s.tool
 if(!key)return ''
 const title={files:'文件',changes:'变更',history:'会话历史'}[key]
 const list=(s===locations[0]?files:['README.md']).map((f,i)=>B('file:'+i,I('FileCode2')+elide(f)+(key==='changes'?`<span class="plus">${i?'+18':'+4'}</span>`:''),'fileItem '+(file===i?'on':''))).slice(0,key==='changes'?2:4).join('')
 const history=[...terminal.values()].filter(n=>n.space===selected&&!n.external)
 const body=key==='history'?history.map(n=>`<div class="historyRow"><div class="inline">${logo(n.app)}${elide(n.name,'b')}${mark(n)}</div>
 <div class="inline">${addressButton(n)}<span class="spacer"></span>${B(n.state==='ended'?'archive:'+n.id:'pick:'+n.id,n.state==='ended'?'查看留档':n.state==='asleep'?'唤醒':'定位','bordered')}</div></div>`).join('')||'<p>此处还没有会话。</p>':
 key==='changes'&&selected!==0?'<p class="quietText">当前检出没有变更。</p>':
 `<div class="fileList">${list}</div><div class="fileView"><b>${esc(selected===0?files[file]:'README.md')}</b>
 ${key==='changes'?`<div class="inline"><span class="plus">${file?'+18':'+4'}</span><span class="minus">${file?'':'−2'}</span>节选</div>
 <pre>${file===0?'<span class="removed">− return day(order.paidAt)</span>':''}<span class="added">+ ${esc(contents[file].replaceAll('\n','\n+ '))}</span></pre>`:`<pre>${esc(selected===0?contents[file]:s.name+' · '+s.branch)}</pre>`}</div>`
 return `<section class="toolPanel" aria-label="${title}" style="--panelWidth:${s.width}px">
 <div class="handle panelHandle" role="separator" tabindex="0" data-divider="tools" aria-valuenow="${s.width}" aria-label="调节工具栏宽度" aria-valuemin="220" aria-valuemax="560" aria-orientation="vertical"></div>
 <div class="paneHead"><b class="spacer">${title}</b>${ic('noTool','X','关闭工具栏')}</div>
 <div class="toolContents" data-scroll="tool-${key}-${selected}"><div class="path">${I('GitBranch')}${esc(s.branch)}</div>${body}</div></section>`
}
function workspace(){
 const s=here(),t=activeTab(),n=focused()
 let tree=t?.root
 if(landing&&t)tree=transplant(tree,landing.replace,split(landing.replace,-1,landing.axis))
 const panes=t?leafs(tree):[]
 const only=zoom||condensed()&&panes.length>1
 if(only&&t)tree=landing?-1:n.id
 const panel=s.tool&&$('work').clientWidth-s.width<640
 return `${tabs()}<div class="stage ${panel?'overlay':''}"><div class="gridArea" role="tabpanel" ${t?'aria-labelledby="tab-'+t.id+'"':'aria-label="空工作区"'} ${panel?'inert':''}>
 ${t&&only&&panes.length>1?`<div class="paneNav" aria-label="分栏切换">${panes.map(id=>id<0?B('abort','取消分栏'):B('focus:'+id,logo(find(id).app,14)+elide(find(id).name),t.focus===id?'on':'')).join('')}${zoom?B('zoom:'+t.focus,I('Minimize2')+'还原分栏') :''}</div>`:''}
 <div class="viewport" data-scroll="view-${t?.id}"><div class="viewTree" style="min-width:${t&&typeof tree!=='number'?extent(tree,'right'):0}px;min-height:${t&&typeof tree!=='number'?extent(tree,'down'):0}px">${t?renderTree(tree,panes.length===1):welcome()}</div></div>
 </div>${toolView()}</div>`
}
function condensed(){
 return $('work').clientWidth-(here().tool&&$('work').clientWidth-here().width>=640?here().width:0)<735
}
function footer(){
 const n=focused()
 return `<div class="inline">${B('machine:'+here().host,`<i class="led ${host(here()).online?'':'off'}"></i>${host(here()).name}`,'','机器连接')}
 ${n?addressButton(n):''}<span class="wide pathText">${esc(here().path)}</span></div>
 <div class="inline"><small class="wide">${liveNodes().length} 个运行中 · ${allAlerts().length} 个待处理</small>
 ${B('log',I('Activity',13)+'Core 调用记录')}<small>离线原型</small></div>`
}
function navHtml(){
 return sidebar()+'<div class="handle sidebarHandle" role="separator" tabindex="0" data-divider="sidebar" aria-orientation="vertical" aria-label="调节侧栏宽度" aria-valuemin="228" aria-valuemax="400" aria-valuenow="'+sidebarPx+'"></div>'
}
const findButton=(id,scope=document)=>[...scope.querySelectorAll('[data-act]')].find(b=>b.dataset.act===id&&b.getClientRects().length&&!b.disabled)
const focusAction=id=>(findButton(id)||$('work')).focus({preventScroll:true})
let sidebarPx=232
const scrollCache=new Map()
function redraw(next){
 const old=document.activeElement
 const focusId=next||old?.dataset?.act
 const lastTerm=old?.closest('[data-term]')?.dataset.term
 for(const el of document.querySelectorAll('[data-scroll]')){
  if(el.clientWidth)scrollCache.set(el.dataset.scroll,[el.scrollLeft,el.scrollTop])
 }
 const side=$('desk')
 side.style.setProperty('--left',sidebarPx+'px')
 side.classList.toggle('hiddenNav',!navOpen)
 side.classList.toggle('compactNav',compact.matches&&navOpen)
 $('nav').inert=!navOpen
 $('work').inert=compact.matches&&navOpen
 $('foot').inert=compact.matches&&navOpen
 $('bar').innerHTML=topBar()
 $('nav').innerHTML=navHtml()
 $('work').innerHTML=workspace()
 mountTerminals()
 $('foot').innerHTML=footer()
 for(const el of document.querySelectorAll('[data-scroll]')){
  const pos=scrollCache.get(el.dataset.scroll)
  if(pos)el.scrollTo(...pos)
 }
 document.querySelector('.deskTab.current')?.scrollIntoView({block:'nearest',inline:'nearest'})
 if($('sheet').open)return
 if(landing)document.querySelector('.landing')?.scrollIntoView({block:'nearest',inline:'nearest'})
 else if(next?.startsWith('focus:')){
 document.querySelector('.pane.focused')?.scrollIntoView({block:'nearest',inline:'nearest'})
 document.querySelector('.paneNav .on')?.scrollIntoView({block:'nearest',inline:'nearest'})
 document.querySelector('.agentLine.selected')?.scrollIntoView({block:'nearest'})
 }
 if(focusId)focusAction(focusId)
 if(next?.startsWith('focus:'))focusTerminal(next.split(':')[1])
 else if(!next&&lastTerm)focusTerminal(lastTerm)
}
