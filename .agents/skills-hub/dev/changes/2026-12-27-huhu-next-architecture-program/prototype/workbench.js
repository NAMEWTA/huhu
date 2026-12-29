'use strict'
// P2 在同一文档内切换模块。shell.js 提供主题、对话框、控件和目录，C5 仍独立启动。
// 本仓库 lucide-react 1.70.0 中使用的轮廓，与 shell.js 的图标尺寸相同。
const outlines={
  "Plus": "<path d=\"M5 12h14\"/><path d=\"M12 5v14\"/>",
  "Minus": "<path d=\"M5 12h14\"/>",
  "X": "<path d=\"M18 6 6 18\"/><path d=\"m6 6 12 12\"/>",
  "ChevronRight": "<path d=\"m9 18 6-6-6-6\"/>",
  "ChevronDown": "<path d=\"m6 9 6 6 6-6\"/>",
  "ArrowLeft": "<path d=\"m12 19-7-7 7-7\"/><path d=\"M19 12H5\"/>",
  "ArrowRight": "<path d=\"M5 12h14\"/><path d=\"m12 5 7 7-7 7\"/>",
  "Check": "<path d=\"M20 6 9 17l-5-5\"/>",
  "Copy": "<rect width=\"14\" height=\"14\" x=\"8\" y=\"8\" rx=\"2\" ry=\"2\"/><path d=\"M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2\"/>",
  "CircleHelp": "<circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3\"/><path d=\"M12 17h.01\"/>",
  "GitBranch": "<path d=\"M15 6a9 9 0 0 0-9 9V3\"/><circle cx=\"18\" cy=\"6\" r=\"3\"/><circle cx=\"6\" cy=\"18\" r=\"3\"/>",
  "Monitor": "<rect width=\"20\" height=\"14\" x=\"2\" y=\"3\" rx=\"2\"/><line x1=\"8\" x2=\"16\" y1=\"21\" y2=\"21\"/><line x1=\"12\" x2=\"12\" y1=\"17\" y2=\"21\"/>",
  "Clock3": "<circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"M12 6v6h4\"/>",
  "History": "<path d=\"M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8\"/><path d=\"M3 3v5h5\"/><path d=\"M12 7v5l4 2\"/>",
  "FileText": "<path d=\"M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z\"/><path d=\"M14 2v5a1 1 0 0 0 1 1h5\"/><path d=\"M10 9H8\"/><path d=\"M16 13H8\"/><path d=\"M16 17H8\"/>",
  "Maximize2": "<path d=\"M15 3h6v6\"/><path d=\"m21 3-7 7\"/><path d=\"m3 21 7-7\"/><path d=\"M9 21H3v-6\"/>",
  "LocateFixed": "<line x1=\"2\" x2=\"5\" y1=\"12\" y2=\"12\"/><line x1=\"19\" x2=\"22\" y1=\"12\" y2=\"12\"/><line x1=\"12\" x2=\"12\" y1=\"2\" y2=\"5\"/><line x1=\"12\" x2=\"12\" y1=\"19\" y2=\"22\"/><circle cx=\"12\" cy=\"12\" r=\"7\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/>",
  "FolderOpen": "<path d=\"m6 14 1.5-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.54 6a2 2 0 0 1-1.95 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H18a2 2 0 0 1 2 2v2\"/>",
  "CircleAlert": "<circle cx=\"12\" cy=\"12\" r=\"10\"/><line x1=\"12\" x2=\"12\" y1=\"8\" y2=\"12\"/><line x1=\"12\" x2=\"12.01\" y1=\"16\" y2=\"16\"/>",
  "Send": "<path d=\"M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11z\"/><path d=\"m21.854 2.147-10.94 10.939\"/>",
  "Workflow": "<rect width=\"8\" height=\"8\" x=\"3\" y=\"3\" rx=\"2\"/><path d=\"M7 11v4a2 2 0 0 0 2 2h4\"/><rect width=\"8\" height=\"8\" x=\"13\" y=\"13\" rx=\"2\"/>",
  "SlidersHorizontal": "<path d=\"M10 5H3\"/><path d=\"M12 19H3\"/><path d=\"M14 3v4\"/><path d=\"M16 17v4\"/><path d=\"M21 12h-9\"/><path d=\"M21 19h-5\"/><path d=\"M21 5h-7\"/><path d=\"M8 10v4\"/><path d=\"M8 12H3\"/>",
  "Server": "<rect width=\"20\" height=\"8\" x=\"2\" y=\"2\" rx=\"2\" ry=\"2\"/><rect width=\"20\" height=\"8\" x=\"2\" y=\"14\" rx=\"2\" ry=\"2\"/><line x1=\"6\" x2=\"6.01\" y1=\"6\" y2=\"6\"/><line x1=\"6\" x2=\"6.01\" y1=\"18\" y2=\"18\"/>",
  "RotateCcw": "<path d=\"M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8\"/><path d=\"M3 3v5h5\"/>"
}
for(const [name,svg] of Object.entries(outlines)) icons[name]='<svg viewBox="0 0 24 24" width="16" height="16" stroke="currentColor" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+svg+'</svg>'
const modules = {}
const titles = ['实机反馈','HomeCLI','AI 网关','长期记忆','任务','远程访问','走查总览']
const symbols = ['PanelsTopLeft','SquareTerminal','Waypoints','Brain','ListChecks','Smartphone','LayoutGrid']
const order = {
  question:'退款按下单日还是到账日计算？', number:1, task:2, reply:'', outcome:'', receipt:12,
  phase:'question', online:true, known:true, unread:2,
  get blocked(){return this.phase==='question'},
  get delivered(){return ['review','undo','final'].includes(this.phase)},
  get available(){return this.online && this.known},
  get sheet(){return 'task0'+this.task+'.md'},
  get version(){return 'r'+this.receipt},
  get state(){return this.blocked?'blocked':this.phase==='run'?'working':'done'},
  get stage(){return ({question:'等你回答',run:'执行中',report:'已交回，待验收',review:'交付待确认',undo:'可撤销',final:'已完成'})[this.phase]},
  get item(){return this.delivered?'done':'active'},
  get report(){return this.state==='done'?'done':null},
  get manifest(){return 'terminal_address\ttask\tstatus\nt2\t'+this.sheet+'\t'+this.item+'\nbuild/t7\ttask01.md\tdone'},
  get projection(){
    return {topicId:'order-review',mode:'supervisor',revision:this.version,
      asOf:'2026-12-29T03:10:'+String(this.receipt%60).padStart(2,'0')+'Z', freshness:this.available?'current':'stale',
      root:{nodeId:'n1',process:'live',agent:this.delivered?'done':'working'},
      items:[{nodeId:'n2',role:'worker',task:this.sheet,assignment:this.item,report:this.report,
        process:'live',agent:this.state,kind:this.blocked?'question':undefined,turn:this.number+2+(this.blocked?0:1)},
        {nodeId:'n7',role:'reviewer',task:'task01.md',assignment:'done',report:'done',process:'finished',agent:null}],nextCursor:null}
  }
}
const steps = ['单人','Team','Swarm','Plan–Executor','Supervisor']
const rules = [
 '使用当前会话独立完成，不创建协作目录。',
 'Lead 分配接口与写入范围，各角色独立交回，由 Lead 统一联调。',
 '本项目只允许 Lead 派发。子节点可申请名额，由 Lead 核实范围并直接派发。',
 'Planner 只读拆解步骤。前置验收通过后，再给 Executor 分配独立上下文。',
 '执行与复审使用独立会话。退回经 Lead 换号，超过复审上限交给你。'
]
const sampleRoot='.agents/skills-hub/tools/herdr-core/2026-12-29-order-review/'
const cliRead='huhu sessions progress --topic order-review --json'
const ico=(id,name,title,disabled=false)=>`<button type="button" class="icon quiet" data-do="${id}" title="${esc(title)}" aria-label="${esc(title)}" ${disabled?'disabled':''}>${icon(name)}</button>`
const jump=(i,title=titles[i],section='',cls='')=>btn('open:'+i+'-'+section,title,cls)
function sheetView(tsv){
  const [headers,...lines]=tsv.split('\n').map(line=>line.split('\t'))
  return `<div class="fileGrid"><table aria-label="当前派发清单"><thead><tr>${headers.map(x=>'<th scope="col">'+esc(x)+'</th>').join('')}</tr></thead>
  <tbody>${lines.length?lines.map(([address,task,progress])=>`<tr><td>${esc(address)}</td><td>${esc(task)}</td><td>${dot(progress==='done'?'ok':'work',progress)}</td></tr>`).join(''):'<tr><td colspan="3">暂无派发</td></tr>'}</tbody></table></div>`
}
const activeButton=(id,name,yes,cls='')=>btn(id,name,cls+(yes?' active':'')).replace('<button ','<button aria-pressed="'+yes+'" ')
const dot=(style,text)=>`<span class="signal ${style}"><i></i>${esc(text)}</span>`
const locate=(id)=>Array.from(document.querySelectorAll('#frame [data-do]')).find(b=>b.dataset.do===id&&!b.disabled)
const focusOn=id=>(locate(id)||$('main')).focus({preventScroll:true})
let active, mobileMenu=false, lastPage, freeze=false
const modeNarrow=matchMedia('(max-width:820px)')
const platform=document.documentElement.dataset

function navigate(to,section){
  if(active)modules[active].last=page
  active=to;mobileMenu=false
  const mod=modules[to]
  page=Number.isInteger(section)?section:mod.last||0
  draw=mod.draw;act=mod.act;links=mod.links
  if(typeof section==='string'&&section)mod.enter?.(section)
  refresh()
  $('main').focus({preventScroll:true})
  if(to===4&&typeof section==='string'&&(section==='order'||section.startsWith('task'))){const card=$('event-27')||$('detail');card?.focus({preventScroll:true});card?.scrollIntoView({block:'nearest'})}
}
function setMenu(){
  const small=modeNarrow.matches
  const show=small?mobileMenu:!collapsed
  $('frame').classList.toggle('closed',!show)
  $('frame').classList.toggle('mobile-nav',small&&show)
  $('fold').setAttribute('aria-expanded',String(show))
  $('aside').inert=!show
  $('main').inert=small&&show
}
// 保存位置和有名称的操作。切页、面板入场和稿件刷新分开，避免反复播放动画。
refresh=function renderWorkbench(){
  const mod=modules[active], section=active+'/'+page
  const id=document.activeElement?.dataset?.do
  const positions=new Map([...document.querySelectorAll('[data-scroll]')].map(el=>[el.dataset.scroll,[el.scrollLeft,el.scrollTop]]))
  const entering=section!==lastPage
  lastPage=section
  document.body.dataset.active=active; $('switch').value=active
  document.title='HUHU · '+titles[active]+' · 离线原型 P2'
  $('hubs').innerHTML=[6,1,4,2,3].map(i=>jump(i,icon(symbols[i])+titles[i],'',i===active?'sheet selected':'sheet')).join('')
  $('rail').innerHTML=[6,4,1,2,3].map(i=>`<button data-do="open:${i}-" title="${titles[i]}" aria-label="${titles[i]}" ${active===i?'aria-current="page"':''}>${icon(symbols[i])}${active===i?['','终端','网关','记忆','任务','','总览'][i]:''}</button>`).join('')
  $('aside').innerHTML=`<div class="bar asideTitle"><h2 class="flex">${titles[active]}</h2>${mod.tools?.()||''}</div>
  <nav id="menu" aria-label="二级导航">${links.map(([name,svg],i)=>`<button data-do="section:${i}" ${page===i?'aria-current="page"':''}>${icon(svg)}${name}</button>`).join('')}</nav>${mod.sidebar?.()||''}`
  $('main').className=mod.main?.()||''
  $('main').innerHTML=`<div id="content" class="stack">${draw()}</div>`
  $('alerts').innerHTML=icon('Bell')+(order.blocked?' 1':'')
  $('alerts').setAttribute('aria-label',order.blocked?'需要你处理，1 个问题':'查看收件台')
  $('status').innerHTML=dot(order.available?'ok':'warn',order.available?'山海笔记':'订单服务 · 待核对')
  $('where').textContent=titles[active]+' / '+links[page][0]
  setMenu()
  if(entering)$('main').scrollTop=0
  else document.querySelectorAll('[data-scroll]').forEach(el=>{const pos=positions.get(el.dataset.scroll);if(pos)el.scrollTo(...pos)})
  if(id)focusOn(id)
  mod.after?.(entering)
}
function reviewSettings(){
  const style=platform
  promptForm('原型显示',label('主题',select('theme',['Claude','Apple','Notion','Vercel'],['claude','apple','notion','vercel'].indexOf(style.theme)))+
    label('密度',select('density',['标准','紧凑','触摸'],['normal','compact','touch'].indexOf(style.density)))+
    label('动效',select('motion',['跟随系统','减弱动效'],freeze?1:0))+'<small>仅改变当前预览。刷新恢复示例数据。</small>','应用',v=>{
      style.theme=v.theme.toLowerCase();style.density=['normal','compact','touch'][$('density').selectedIndex]
      freeze=!!$('motion').selectedIndex;style.motion=freeze?'reduce':'auto'
    })
}
function boot(){
  platform.mode=matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light'
  document.body.innerHTML=`<div id="frame">
  <header> <button id="fold" class="quiet icon" data-do="fold" aria-label="切换导航" aria-controls="aside">${icon('PanelLeftOpen')}</button>
  <button data-do="open:6-" class="brand quiet" aria-label="HUHU 走查总览"><span class="mark">h</span><span class="wide">山海笔记</span></button>
  <nav id="hubs" class="row" aria-label="工作台标签"></nav>
  <select id="switch" aria-label="切换模块">${[6,1,4,2,3].map(i=>`<option value="${i}">${titles[i]}</option>`).join('')}</select>
  <span class="flex"></span><button id="alerts" data-do="alerts" title="收件台"></button>
  ${ico('night','SunMoon','切换明暗')}${ico('options','SlidersHorizontal','原型显示')}${ico('reset','RotateCcw','重置演示')}
  </header>
  <nav class="rail" id="rail" aria-label="工作台模块"></nav>
  <aside id="aside" data-scroll="nav"></aside><main id="main" tabindex="-1"></main>
  <footer><span id="status"></span><span class="flex"></span><span class="wide" id="where"></span><span>离线原型 P2 · 模拟数据</span></footer>
  </div><dialog id="prompt" aria-labelledby="dialog-name"></dialog><div role="status" id="notice"></div>`
  $('prompt').addEventListener('close',e=>{if(!e.target.open)e.target.replaceChildren()})
  $('switch').onchange=e=>navigate(+e.target.value)
  modeNarrow.addEventListener('change',()=>{mobileMenu=false;setMenu()})
  document.addEventListener('click',e=>{
    const b=e.target.closest('[data-do]')
    if(!b||b.disabled)return
    const [cmd,arg]=b.dataset.do.split(':')
    if(cmd==='cancel'){$('prompt').close();return}
    if(cmd==='fold'){if(modeNarrow.matches)mobileMenu=!mobileMenu;else collapsed=!collapsed;setMenu();if(mobileMenu)locate('section:'+page).focus();return}
    if(cmd==='open'){
      const [to,p]=arg.split('-')
      navigate(+to,p&&/^\d+$/.test(p)?+p:p);return
    }
    if(cmd==='alerts'){navigate(4,order.blocked?'order':0);return}
    if(cmd==='undo'&&active!==4){navigate(4,0);modules[4].act('undo');refresh();return}
    if(cmd==='night'){platform.mode=platform.mode==='light'?'dark':'light';return}
    if(cmd==='options'){reviewSettings();return}
    if(cmd==='reset'){confirmAction('重置全部演示？','当前页面的会话、草稿和设置会回到初始样本。','重置',()=>location.reload());return}
    if(cmd==='section'){navigate(active,+arg);return}
    if(mobileMenu&&!['expand','history'].includes(cmd)&&!b.closest('dialog')&&b.closest('aside')){mobileMenu=false;setMenu()}
    if(act(cmd,arg,b)!==false)refresh()
  })
  document.addEventListener('keydown',e=>{
    if(e.isComposing||$('prompt').open)return
    if(e.key==='Escape'&&mobileMenu){mobileMenu=false;setMenu();$('fold').focus();return}
    if(e.target.closest('textarea,input,select,[contenteditable],.terminal'))return
    modules[active].keys?.(e)
  })
  navigate(app,app===2&&location.hash==='#grants'?1:0)
}
