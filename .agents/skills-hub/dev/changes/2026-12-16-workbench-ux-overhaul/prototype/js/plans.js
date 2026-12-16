'use strict'

const moment=at=>at?`${+at.slice(5,7)}月${+at.slice(8,10)}日 ${at.slice(11,16)}`:'未安排'
const displayDate=v=>(v||'').replace(/^(\d{4})-(\d\d)-(\d\d)/,'$1年$2月$3日').replace('T',' ')
function parseDate(value){
  return value.trim().replace('年','-').replace('月','-').replace('日','').replace(' ','T')
}
function validDate(s,day=false){
  if(!s)return true
  if(!(day?/^\d{4}-\d{2}-\d{2}$/:/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/).test(s))return false
  const date=new Date(s+(day?'T00:00':'')+'Z')
  return isFinite(date)&&date.toISOString().startsWith(s)
}
function dateEntry(value,attrs,day=false){
  const hint=day?'年/月/日':'年/月/日 时:分'
  return `<span class="date-entry"><input type="text" data-date="${day?'day':'moment'}" placeholder="${hint}" ${attrs} value="${esc(displayDate(value))}" autocomplete="off"><span aria-hidden="true">${ic('calendar',13)}<input type="${day?'date':'datetime-local'}" tabindex="-1" aria-hidden="true" value="${esc(value)}" ${attrs.includes('disabled')?'disabled':''}></span></span>`
}
const findPlan=id=>state.plans.find(p=>p.id===+id)
const planEnabled=p=>p.enabled?'已启用':'已暂停'
const rules=['一次性','每日','每周']
function editor(p){
  return `<label>执行时间${dateEntry(p.at,'required name="at" '+locked())}</label><label>重复<select name="rule" ${locked()}>${opts(rules,p.rule)}</select></label>`
}
function reminders(el,edit,keepFocus){
  const plans=ownPlans(task())
  const row=p=>`<div class="rem-row bar">${btn('editPlan:'+p.id,`<span>${moment(p.at)}<small>${p.rule} · ${planEnabled(p)}</small></span>`,'','fill')}
  ${btn('togglePlan:'+p.id,'','','switch',`role="switch" aria-label="启用 ${moment(p.at)}" aria-checked="${p.enabled}" ${locked()}`)}
  ${tool('editPlan:'+p.id,'编辑提醒','pencil','',locked())}${tool('deletePlan:'+p.id,'删除提醒','trash-2','',locked())}</div>`
  const form=p=>`<form class="stack" id="editReminder" data-id="${p.id}">${editor(p)}<div role="status" class="red"></div><div class="bar">${btn('backRem','返回','','border','type="button"')}${space}<button class="primary" ${locked()}>${p.id?'应用更改':'添加提醒'}</button></div></form>`
  const body=`<header class="bar"><h2>提醒</h2>${tag(plans.length+' 个计划')}${space}${tool('go:auto','在自动化中查看','arrow-up-right')}${tool('closePop','关闭提醒','x')}</header>
    ${edit?form(edit==='new'?{at:'2026-12-17T09:00',rule:'一次性',id:0}:findPlan(edit)):plans.map(row).join('')||empty('还没有提醒计划')}
    ${edit?'':btn('editPlan:new','添加提醒','plus','fill sub',locked())}`
  const target=keepFocus||(edit?'[name=at]':'')
  if(el)popup(el,'reminders','提醒计划',body,target)
  else{pop.innerHTML=body;positionPop();(target?$(target,pop)||pop:pop).focus({preventScroll:true})}
}
function plansPage(){
  const history=!!state.recordsPage
  return `<aside class="sidecol"><h1>自动化</h1>${btn('plans','计划','calendar','fill '+(!history?'on':''))}${btn('records','触发记录','history','fill '+(history?'on':''))}${space}${btn('go:tasks','任务','list-todo','fill')}</aside>
    <section class="grow scroll page"><div class="bar"><h1>${history?'触发记录':'计划'}</h1>${space}${btn(history?'plans':'records',history?'查看计划':'触发记录',history?'calendar':'history','border')}</div>
    <div class="table"><div class="table-row dim"><span>${history?'来源':'计划名称'}</span><span>${history?'实际时间':'下次触发'}</span><span>${history?'结果':'状态'}</span></div>
    ${history?state.records.map((v,i)=>btn('record:'+i,`<span>${esc(v.label)}</span><span>${v.at}</span>${tag(v.status,'good')}`,'','table-row')).join(''):
    state.plans.map(p=>btn('plan:'+p.id,`<span class="cut">${esc(planTitle(p))}<small>${p.fixed?'内置计划':'任务提醒'} · ${p.rule}</small></span><span>${p.enabled?moment(p.at):'—'}</span>${tag(planEnabled(p),p.enabled?'good':'')}`,'','table-row')).join('')}</div></section>`
}
function showDrawer(title,body,el,footer=''){
  if(!drawer.open)drawerBack=el
  closePop()
  drawer.innerHTML=`<header class="bar"><h2 id="drawerTitle" tabindex="-1">${title}</h2>${space}${tool('closeDrawer','关闭详情','x')}</header><div class="drawer-body scroll stack">${body}</div>${footer?`<footer class="bar drawer-footer">${footer}</footer>`:''}`
  measure()
  if(!drawer.open)drawer.showModal()
  $('#drawerTitle',drawer)?.focus({preventScroll:true})
}
function showPlan(el,id){
  const p=findPlan(id)
  if(!p)return flash('计划已删除')
  drawer.dataset.plan=p.id
  const footer=p.fixed?'':`${btn('togglePlan:'+id,p.enabled?'暂停计划':'恢复计划',p.enabled?'pause':'play','border',locked())}${space}${btn('deletePlan:'+id,'删除计划','trash-2','red',locked())}`
  showDrawer('计划详情',`<div><div class="bar">${tag(p.fixed?'内置计划':'任务提醒')}${tag(planEnabled(p),p.enabled?'good':'')}</div><h1>${esc(planTitle(p))}</h1></div>
  <div class="props"><div class="bar">${ic('clock')} 下次触发${space}${p.enabled?moment(p.at):'暂停中'}</div>
    ${p.task?btn('task:'+p.task,'打开来源任务'+space+ic('arrow-up-right'),'list-todo','fill'):''}
    ${btn('occurrence:'+p.id,'触发记录'+space+ic('chevron-right'),'history','fill')}</div>
  ${p.fixed?`<p class="dim">${p.rule}检查一次。这项计划由任务模块管理。</p>`:`<form id="schedule" class="stack drawer-card"><h2>排期</h2>${editor(p)}<span class="red" role="status"></span><button class="primary" ${locked()}>应用更改</button></form>`}`,el,footer)
}
function historyRecord(el,i,planId){
  const rec=state.records[i],p=findPlan(planId||rec?.plan)
  showDrawer('触发记录详情',`${rec?`<h1>${esc(rec.label)}</h1><div class="props"><div class="bar">实际时间${space}${rec.at}</div><div class="bar">运行结果${space}${tag(rec.status,'good')}</div></div>
    <p>${rec.plan===3?'扫描结束，本轮无需派发。':'提醒已送达工作台通知中心。'}</p>`:empty('尚未触发，此处将显示每次执行的结果。')}
    ${p?btn('plan:'+p.id,'返回计划','arrow-left','border self-start'):'<small>来源计划已删除，记录仍可查看。</small>'}`,el)
}
function syncPlan(id,focus){
  const panel=drawer.open
  render()
  if(panel){
    if(findPlan(id))showPlan(null,id)
    else{closeDrawer();$('.table button,.tabs .on')?.focus()}
  }else if(page==='tasks')reminders($('#remind'),null,focus)
}
function submitPlan(form,data){
  const id=+(form.dataset.id??drawer.dataset.plan)
  if(!validDate(data.at)||!data.at||data.at<'2026-12-16T13:46'){
    $('[role=status]',form).textContent='请按 2026年12月16日 19:09 的格式填写未来时间';return
  }
  if(faultOnce('fail')||faultOnce('conflict')){
    $('[role=status]',form).textContent='排期未写入，输入已保留，请核对后重试。';return
  }
  const p=findPlan(id)||{id:keyId(),task:task().id,enabled:true}
  Object.assign(p,data)
  if(!id)state.plans.push(p)
  syncPlan(p.id,`[data-do="editPlan:${p.id}"]`)
  if(drawer.open)$('[role=status]',drawer).textContent='已保存'
}
function healthPage(){
  const runs=running(),wait=runs.filter(r=>!r.answer).length,busy=runs.length-wait
  const metrics=[['本机活动名额',busy+' / 4'],['本机保留名额',runs.length+' / 6'],['当前库活动运行',busy],['当前库保留进程',runs.length],['排队积压',0],['最早排队','—'],['待核实积压',0],['最早待核实','—'],['等待原生回答',wait],['最早等待原生回答',wait?'12月16日 13:46':'—']]
  return `<section class="scroll page"><div class="dashboard"><div class="bar"><h1>健康中心</h1>${ic('chevron-right')} 系统监控${space}${tag('引擎就绪','good')}</div>
  ${card('本机派遣资源','cpu',btn('refresh','刷新资源','refresh-cw','border'),`<div class="metrics-grid">${metrics.map(([k,v])=>`<div>${k}<strong>${v}</strong></div>`).join('')}</div><p class="dim">等待回答时释放活动名额，保留原会话。<span role="status" id="refreshState">${state.refreshed?'已刷新 '+state.refreshed+' 次':''}</span></p>`,'health-card')}
  ${card('当前库运行','activity',btn('go:tasks','返回任务','arrow-up-right','sub'),runs.map(r=>btn('session:'+r.session,`${esc(r.provider)} · ${esc(r.dir)}${space}${tag(r.status)}`,'bot','fill')).join('')||empty('当前没有正在运行的任务。'))}</div></section>`
}
Object.assign(actions,{
  reminders:el=>reminders(el),editPlan:(_,k)=>reminders(null,k),backRem:()=>reminders(),
  togglePlan(_,k){const p=findPlan(k);p.enabled=!p.enabled;syncPlan(k,`[data-do="togglePlan:${k}"]`)},
  deletePlan(_,k){const p=findPlan(k),inside=!drawer.open
    confirmDelete('删除提醒计划？',`将取消「${planTitle(p)}」在 ${moment(p.at)} 的提醒。保留任务和已有触发记录。`,()=>{
      state.plans=state.plans.filter(x=>x!==p);dismiss();syncPlan(k)
    })
    if(inside)$('#confirm [autofocus]').dataset.do='cancelRem'
  },
  cancelRem(){dismiss();reminders($('#remind'))},
  plan:showPlan,closeDrawer,
  occurrence:(el,k)=>historyRecord(el,state.records.findIndex(r=>r.plan===+k),k),
  record:historyRecord,
  plans(){state.recordsPage=false;go('auto')},records(){state.recordsPage=true;go('auto')},
  refresh(){state.refreshed++;render('[data-do=refresh]')}
})
