'use strict'

const $ = (sel, root=document)=>root.querySelector(sel)
const $$ = (sel, root=document)=>[...root.querySelectorAll(sel)]
const esc = s => String(s ?? '').replace(/[&"'<>]/g,c=>({'&':'&amp;',"'":'&#39;','"':'&quot;','<':'&lt;','>':'&gt;'}[c]))
const ic = (name,n=15)=>`<svg aria-hidden="true" width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${icons[name]||icons.circle}</svg>`
const btn = (act,label,icon='',cls='',more='')=>`<button data-do="${esc(act)}" class="${cls}" ${more}>${icon?ic(icon):''}${label}</button>`
const tool = (act,label,icon,cls='',more='')=>btn(act,'',icon,'icon '+cls,`title="${label}" aria-label="${label}" ${more}`)
const tag = (label,cls='')=>`<span class="badge ${cls}">${label}</span>`
const opts = (xs,x)=>xs.map(y=>`<option ${x===y?'selected':''}>${esc(y)}</option>`).join('')
const space = '<span class="grow"></span>'
const modules = {home:['工作台','layout-dashboard'],tasks:['任务','list-todo'],notes:['知识库','notebook-pen'],cli:['Home CLI','square-terminal'],ssh:['远程连接','server'],auto:['自动化','workflow'],health:['健康中心','activity']}
const providers = {'Codex':'codex','Claude Code':'claude','Pi':'pi','AGY':'agy'}
const logo = name=>providers[name]?`<img class="agent" alt="" src="assets/agents/${providers[name]}.svg">`:ic('terminal')
const root=document.documentElement, pop=$('#pop'), modal=$('#modal'), drawer=$('#drawer'), app=$('#app'), frame=$('#frame')
const actions={}
const fault=()=>$('#fault').value
const readonly=()=>fault()==='readonly'
const locked=()=>readonly()?'disabled':''
const faultOnce=k=>{if(fault()!==k)return false;$('#fault').value='';return true}
let page='home', state, serial=0, toastTimer, anchor, confirmAction, modalBack, drawerBack, popKey, countdown
const keyId=()=>++serial
function fixture(){
  serial=100
  return {
    tasks:[
      makeTask(1,'核对工作台的发布说明','对照本周合并的变更，整理一份给试用用户的更新清单。重点检查快捷新建、会话管理和提醒。','产品设计'),
      makeTask(2,'整理原型走查中的反馈','按优先级整理接下来要调整的交互。','产品设计'),
      makeTask(3,'同步团队周报','记录本周进度与下周安排。','团队协作'),
      {...makeTask(4,'收集试用用户的截图','','产品设计'),done:true}
    ],
    task:1,filter:'全部任务',q:'',plans:[
      {id:1,task:1,at:'2026-12-16T19:09',rule:'一次性',enabled:true},
      {id:2,task:3,at:'2026-12-17T10:30',rule:'每周',enabled:true},
      {id:3,title:'扫描可派遣的 Agent 任务',at:'2026-12-16T14:00',rule:'每 15 分钟',enabled:true,fixed:true}
    ],
    notes:[
      {id:1,title:'工作台体验走查',body:'12 月 16 日  ·  产品设计\n\n今天的三个观察\n\n01   让任务的执行方式更容易找到。\n02   让终端打开时直接露出正在做的事。\n03   从任意模块记录临时想法。'},
      {id:2,title:'十二月发布清单',body:'本周检查\n\n□  完成 Windows 端实机走查\n□  复核插件启用状态\n□  同步更新说明'},
      {id:3,title:'例会纪要 · 设计与研发',body:'参会  ·  产品组、设计组、研发组\n\n下一步\n\n收集不同屏幕宽度下的反馈。'}
    ],note:1,
    sessions:[session(1,'PowerShell'),session(2,'Pi')],active:1,machine:true,
    ssh:true,sshMode:frame.clientWidth<640?'Shell':'并排',filesDir:'',draw:null,width:310,sshWidth:350,logs:[],files:[],picked:null,
    filterHome:false,seconds:1500,book:[],refreshed:0,focus:false,side:false,started:false,
    records:[{plan:2,label:'同步团队周报',at:'12月10日 10:30',status:'已送达'},{plan:3,label:'扫描可派遣的 Agent 任务',at:'12月16日 13:45',status:'没有就绪任务'}]
  }
}
function flash(msg){
  clearTimeout(toastTimer);$('#notice').textContent=msg
  toastTimer=setTimeout(()=>$('#notice').textContent='',2700)
}
function closePop(back=false){
  if(pop.hidden)return
  const prev=anchor
  if(pop.hidePopover && pop.matches(':popover-open'))pop.hidePopover()
  pop.hidden=true
  prev?.setAttribute('aria-expanded','false')
  prev?.classList.remove('anchored')
  anchor=null
  if(back)prev?.focus({preventScroll:true})
}
function positionPop(){
  if(!anchor||pop.hidden)return
  const r=anchor.getBoundingClientRect(), f=frame.getBoundingClientRect(), w=pop.offsetWidth,h=pop.offsetHeight
  const bottom=Math.min(innerHeight,f.bottom)-8,top=Math.max(0,f.top)+6
  let x=Math.max(f.left+8,Math.min(f.right-w-8,r.right-w))
  let y=r.bottom+6
  if(y+h>bottom && r.top-6-h>top && popKey!=='quick')y=r.top-6-h
  else if(y+h>bottom && popKey!=='quick')y=Math.max(top,bottom-h)
  pop.style.setProperty('--pop-x',x+'px')
  pop.style.setProperty('--pop-y',y+'px')
  pop.style.setProperty('--pop-h',(bottom-(popKey==='quick'?y:top))+'px')
  pop.style.setProperty('--origin',`${Math.round(r.right-x-r.width/2)}px ${r.top>y?'100%':'0%'}`)
  pop.classList.toggle('native-anchor',popKey==='quick' && Math.abs(x-(r.right-w))<1 && y+h<=bottom)
}
function popup(el,key,label,body,focus=''){
  if(anchor===el && popKey===key&&!pop.hidden){closePop(true);return}
  closePop()
  anchor=el;popKey=key
  el.classList.add('anchored');el.setAttribute('aria-expanded','true')
  pop.className=key
  pop.setAttribute('aria-label',label)
  pop.innerHTML=body
  pop.hidden=false
  pop.style.removeProperty('--pop-h')
  pop.showPopover?.()
  positionPop()
  ;(focus?$(focus,pop)||pop:pop).focus({preventScroll:true})
}
pop.addEventListener('toggle',e=>{if(e.newState==='closed'&&!pop.matches(':popover-open'))closePop()})
function dialog(title,content,action,submit='确定',danger=false,back=document.activeElement,single=false){
  modalBack=anchor||back
  closePop()
  confirmAction=action
  modal.innerHTML=`<form id="confirm"><header class="bar"><h2 id="modalTitle">${esc(title)}</h2>${space}${tool('cancel','关闭','x','','type="button"')}</header>
    <div class="dialog-content stack">${content}<div id="formError" role="status"></div></div>
    <footer class="bar">${single?'':btn('cancel','取消','','border',`type="button" ${danger?'autofocus':''}`)}<button class="${danger?'danger':'primary'}" type="submit">${submit}</button></footer></form>`
  if(!modal.open)modal.showModal()
  $(danger?'[autofocus]':single?'button[type=submit]':'input:not(:disabled),textarea,select,button[type=submit]',modal)?.focus()
}
function dismiss(){
  modal.close()
  if(modalBack?.isConnected)modalBack.focus({preventScroll:true})
}
function confirmDelete(label,explain,fn,back){
  dialog(label,`<p>${esc(explain)}</p>`,fn,'确认删除',true,back)
}
function closeDrawer(){
  drawer.close()
  if(drawerBack?.isConnected)drawerBack.focus({preventScroll:true})
}
function shell(){
  const links=Object.entries(modules).map(([k,[label,icon]])=>tool('go:'+k,label,icon,k===page?'on':'',k===page?'aria-current="page"':'')).join('')
  return `<nav aria-label="功能栏" class="rail"><svg class="huhu" aria-label="Huhu" viewBox="0 0 24 24">${mark}</svg>${links}${space}${tool('palette','搜索 · Ctrl K','search')}${tool('settings','外观设置','settings')}</nav>
  <header class="chrome bar">${tool('side','切换导航','panel-left')}<span class="brand"><b>huhu</b> workbench</span>${space}<span class="vault">${ic('folder')} 示例文件夹</span>${space}
  ${btn('palette','搜索 <kbd>Ctrl K</kbd>','search','search') }<div class="win" aria-hidden="true">${ic('minus',13)}${ic('square',11)}${ic('x',14)}</div></header>
  <div class="top bar"><nav class="tabs" aria-label="工作台标签">${Object.entries(modules).map(([k,[label,icon]])=>btn('go:'+k,label,icon,page===k?'on':'',page===k?'aria-current="page"':'')).join('')}</nav>${space}
  <div class="bar utilities">${tool('expand',state.focus?'退出专注视图':'展开工作区',state.focus?'minimize':'maximize-2')}${tool('quick','快捷新建','plus','add',`id="quick" aria-expanded="false" aria-controls="pop"`)}${tool('mode','切换明暗',root.dataset.mode==='light'?'moon':'sun')}${tool('notify','通知','bell')}</div></div>
  <main id="content"></main>
  <footer class="status bar"><span class="dot"></span>${readonly()?'只读资料库':'引擎就绪'}${space}<span>本地模拟</span>${btn('palette','命令面板','command')}${tool('keys','键盘操作','keyboard')}</footer>`
}
function render(focus){
  const scroll=$('.detail')?.scrollTop||0
  closePop()
  app.className=[page,state.focus?'focus':'',state.side?'side':''].join(' ')
  app.innerHTML=shell()
  $('#content').innerHTML=({home,notes:notesPage,tasks:tasksPage,cli:cliPage,ssh:sshPage,auto:plansPage,health:healthPage})[page]()
  $('.tabs .on')?.scrollIntoView({block:'nearest',inline:'nearest'})
  if($('.detail'))$('.detail').scrollTop=scroll
  if(focus)$(focus)?.focus({preventScroll:true})
  $('.session.on')?.scrollIntoView({block:'nearest',inline:'nearest'})
  if(page==='tasks')restoreTask()
  measure()
}
function go(where,focus){
  if(drawer.open)closeDrawer()
  if(modal.open)dismiss()
  if(where!==page)state.picked=null
  state.side=false;page=where
  render(focus||'.tabs .on')
  if($('.detail'))$('.detail').scrollTop=0
}
function card(title,icon,tools,body,cls=''){
  return `<section class="card ${cls}"><header class="bar">${ic(icon,16)}<h2>${title}</h2>${space}${tools}</header>${body}</section>`
}
const openTasks=()=>state.tasks.filter(t=>!t.done)
const planTitle=p=>p.task?state.tasks.find(t=>t.id===p.task)?.title:p.title
const clockText=()=>`${String(Math.floor(state.seconds/60)).padStart(2,'0')}:${String(state.seconds%60).padStart(2,'0')}`
function home(){
  const rows=openTasks().filter(t=>!state.filterHome||t.due==='2026-12-16')
  const metrics=[['待推进任务',openTasks().length,'项','tasks','list-todo'],['知识笔记',state.notes.length,'篇','notes','notebook-pen'],['已启用计划',state.plans.filter(p=>p.enabled).length,'个','auto','workflow']]
  return `<div class="scroll page"><div class="dashboard">
    <header class="bar"><h1>从这里继续今天的工作</h1>${space}<span class="dim">12月16日　星期三</span></header>
    <div class="metrics card">${metrics.map(([title,num,unit,key,icon])=>btn('go:'+key,`<span class="tile ${key}">${ic(icon,18)}</span><span>${title}<strong>${num} <small>${unit}</small></strong></span>${space}${ic('chevron-right')}`)).join('')}</div>
    <div class="cards">
    ${card('我的任务','list-todo',`<div class="seg">${['全部','今天'].map((x,i)=>btn('homeFilter:'+i,x,'',state.filterHome===!!i?'sel':'')).join('')}</div>${tool('newTask','新建任务','plus','',locked())}`,`<div class="rows">${rows.slice(0,5).map(t=>`<div class="line bar">${tool('done:'+t.id,'完成 '+esc(t.title),'circle','check',locked())}${btn('task:'+t.id,`<span class="cut">${esc(t.title)}<small>${esc(t.folder)}</small></span>`,'','fill')}${t.agent?tag('Agent','tone'):`<small>${shortDay(t.due)}</small>`}</div>`).join('')||empty('今天的任务已处理完')}</div>${more('tasks','查看所有任务')}`)}
    ${card('最近笔记','notebook-pen',tool('newNote','新建笔记','plus','',locked()),`<div class="rows">${state.notes.slice(0,4).map(n=>btn('note:'+n.id,`<span class="cut">${esc(n.title)}<small>${esc(n.body.split('\n').find(Boolean)||'空白笔记')}</small></span>${space}${ic('chevron-right')}`,'file-text','line')).join('')}</div>${more('notes','全部笔记')}`)}
    ${card('一段专注时间','timer',tool('timerReset','重置时钟','rotate-ccw'),`<div class="timer"><strong id="counter">${clockText()}</strong>${btn('timer',countdown?'暂停专注':'开始专注',countdown?'pause':'play','primary')}</div>`)}
    ${card('接下来','calendar',tool('go:auto','所有计划','arrow-up-right'),`<div class="rows">${state.plans.filter(p=>p.enabled&&!p.fixed).sort((a,b)=>a.at.localeCompare(b.at)).slice(0,4).map(p=>btn('plan:'+p.id,`<span class="cut">${esc(planTitle(p))}<small>${moment(p.at)} · ${p.rule}</small></span>${space}${ic('chevron-right')}`,'alarm-clock','line')).join('')||empty('暂无待触发的提醒')}</div>`)}
    </div></div></div>`
}
function more(k,t){return btn('go:'+k,t+space+ic('arrow-right'),'','more')}
function empty(t){return `<p class="empty">${t}</p>`}
function notesPage(){
  const n=state.notes.find(n=>n.id===state.note)
  return `<aside class="sidecol"><div class="bar"><h1>知识库</h1>${space}${tool('newNote','新建笔记','plus','',locked())}</div>
    ${btn('quickNote','速记收集','zap','fill tint',locked())}
    <h3>全部笔记　${state.notes.length}</h3>${state.notes.map(m=>btn('note:'+m.id,`<span class="cut">${esc(m.title)}</span>`,'file-text','fill '+(m.id===n.id?'on':''))).join('')}</aside>
    <article class="grow scroll"><div class="bar strip">${tool('side','笔记列表','panel-left')}${ic('folder-open')} 笔记 ${ic('chevron-right')} <span class="cut">${esc(n.title)}</span>${space}<small role="status" id="noteState">已保存</small>${btn('newNote','按模板新建','file-plus','border',locked())}</div>
      <div class="paper"><input aria-label="笔记标题" class="title" value="${esc(n.title)}" data-note="title" ${locked()}>
      <textarea aria-label="笔记内容" data-note="body" placeholder="写点什么…" ${locked()}>${esc(n.body)}</textarea></div></article>`
}
function newNote(template='空白'){
  const templates={'空白':'','速记收集':'想法\n\n\n来源\n\n\n下一步\n','会议纪要':'参与者\n\n议题\n\n行动项\n','项目计划':'目标\n\n里程碑\n','每日笔记':'今天最重要的事\n\n随手记录\n'}
  dialog('新建笔记',`<label>笔记名称<input name="name" required value="${template==='空白'?'':`12月16日 · ${template}`}" placeholder="输入笔记名称"></label>
    <label>笔记模板<select name="template">${opts(Object.keys(templates),template)}</select></label>`,d=>{
    const name=d.name.trim()
    if(readonly())return '资料库只读'
    if(!name||state.notes.some(n=>n.title===name))return '请输入不同的笔记名称'
    state.note=keyId();state.notes.unshift({id:state.note,title:name,body:templates[d.template]})
    go('notes','[data-note=body]')
  },'创建笔记')
}
function palette(){
  dialog('搜索工作台',`<input id="query" aria-label="搜索" placeholder="搜索模块、任务、笔记…" autocomplete="off"><div class="results">${Object.entries(modules).map(([k,[v,i]])=>btn('go:'+k,v,i,'fill','type="button"')).join('')}${state.tasks.map(t=>btn('task:'+t.id,esc(t.title),'list-todo','fill','type="button"')).join('')}${state.notes.map(n=>btn('note:'+n.id,esc(n.title),'file-text','fill','type="button"')).join('')}</div>`,()=>{$('.results button:not([hidden])')?.click()},'打开首项')
  $('#query').oninput=e=>$$('.results button').forEach(b=>b.hidden=!b.textContent.toLowerCase().includes(e.target.value.toLowerCase()))
}
function quick(el){
  const items=[['newTask','新建任务','list-todo'],['newNote','新建笔记','file-plus'],['bill','记一笔','wallet']]
  popup(el,'quick','快捷新建',items.map(([act,label,icon])=>btn(act,`<i></i><span>${ic(icon)}${label}</span>`,'','drop',locked())).join('')+(readonly()?'<small>资料库只读</small>':''))
  if(pop.hidden||matchMedia('(prefers-reduced-motion: reduce)').matches)return
  const a=el.getBoundingClientRect()
  $$('.drop',pop).forEach((b,index)=>{
    const r=b.getBoundingClientRect(),x=a.left+a.width/2-r.left-r.width/2,y=a.top+a.height/2-r.top-r.height/2
    const dot={backgroundColor:'var(--accent-strong)',borderRadius:'50%'}
    $('i',b).animate?.([
      {...dot,transform:`translate(${x}px,${y}px) scale(${15/r.width},${15/r.height})`,opacity:0},
      {...dot,transform:`translate(${x}px,${y*.73}px) scale(${15/r.width},${27/r.height})`,opacity:1,offset:.18,easing:'cubic-bezier(.22,.54,.47,1)'},
      {...dot,transform:`translate(${x*.9}px,3px) scale(${19/r.width},${17/r.height})`,offset:.48,easing:'cubic-bezier(.33,0,.25,1)'},
      {transform:'translateY(-1px) scale(1.025,1)',offset:.84},{transform:'none'}
    ],{duration:320,delay:index*55,fill:'backwards'})
    $('span',b).animate?.([{opacity:0,transform:'translateY(-3px)'},{opacity:1,transform:'none'}],{duration:112,delay:208+index*55,fill:'backwards'})
  })
}
Object.assign(actions,{
  go:(_,k)=>go(k), quick, palette, cancel:dismiss,
  side(){state.side=!state.side;render('[data-do=side]')},
  expand(){state.focus=!state.focus;render('[data-do=expand]')},
  homeFilter(_,k){state.filterHome=!!+k;render(`[data-do="homeFilter:${k}"]`)},
  timer(){if(countdown)clearInterval(countdown),countdown=null
    else countdown=setInterval(()=>{state.seconds--;if($('#counter'))$('#counter').textContent=clockText()
      if(!state.seconds){actions.timerReset();flash('专注时间结束')}},1000)
    render('[data-do=timer]')},
  timerReset(){clearInterval(countdown);countdown=null;state.seconds=1500;render()},
  note(_,k){state.note=+k;go('notes')},newNote:()=>newNote(),quickNote:()=>newNote('速记收集'),
  bill(){dialog('记一笔',`<label>支出金额<input name="amount" required type="number" min="0.01" step=".01" placeholder="0.00"></label><label>用途<input name="memo" required placeholder="午餐、交通…"></label><div class="dim">${state.book.map(esc).join('<br>')}</div>`,d=>{state.book.unshift(`${d.memo} · ¥${(+d.amount).toFixed(2)}`);flash('已记录 · '+state.book[0])},'记录')},
  settings(el){popup(el,'options','外观设置',Array.from($('#theme').options,o=>btn('theme:'+o.value,o.textContent,root.dataset.theme===o.value?'check':'palette','fill')).join('')+btn('mode','切换明暗','moon','fill'))},
  notify(el){popup(el,'options','通知',`<h2>通知</h2>${state.plans.filter(p=>!p.fixed&&p.enabled).map(p=>btn('plan:'+p.id,`<span class="cut">${esc(planTitle(p))}<small>${moment(p.at)}</small></span>`,'bell','line')).join('')||empty('没有新通知')}`)},
  keys(el){popup(el,'options','键盘操作',`<h2>键盘操作</h2><p>Ctrl K　搜索工作台</p><p>Ctrl Shift N　速记收集</p><p>Esc　关闭当前浮层</p><p>方向键　调节分栏宽度</p>`,'')}
})
