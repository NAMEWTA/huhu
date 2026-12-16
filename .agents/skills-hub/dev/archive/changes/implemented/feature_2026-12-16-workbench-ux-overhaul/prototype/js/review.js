'use strict'

const scenes=["提醒列表","提醒入口","任务属性","自动保存与依赖","活动记录","执行方式","Agent 目标","派遣资源","派发到 Home CLI","终端主区","Pi 会话","无窗格关闭","终止并关闭","远程连接","计划与触发记录","任务与速记","字阶与变更","删除机器","全局快捷新建"]
const review=$('#review')
$('#scene').innerHTML='<option value="">场景评审 · 自由操作</option>'+scenes.map((name,i)=>`<option value="S${String(i).padStart(2,'0')}">S${String(i).padStart(2,'0')}　${name}</option>`).join('')
function measure(){
  const f=frame.getBoundingClientRect(),h=$('.chrome')?.offsetHeight||0
  root.style.setProperty('--frame-w',f.width+'px')
  root.style.setProperty('--frame-h',f.height+'px')
  root.style.setProperty('--right',(innerWidth-f.right)+'px')
  root.style.setProperty('--inset',(f.top+h)+'px')
  root.dataset.view=f.width<=600?'mini':f.width<940?'narrow':f.width<1130?'middle':'wide'
  const tb=$('.toolbox:not(.full)')
  if(tb){
    const total=$('.desk-body').clientWidth
    const cap=Math.max(220,Math.min(560,total-320))
    tb.classList.toggle('overlay',total<600)
    const sep=$('.resize')
    sep.setAttribute('aria-valuemax',cap)
    sep.setAttribute('aria-valuenow',Math.min(cap,page==='ssh'?state.sshWidth:state.width))
    tb.style.setProperty('--cap',cap+'px')
  }
  positionPop()
}
function resizeTools(value){
  const el=$('.resize')
  if(!el)return
  const width=Math.max(220,Math.min(+el.getAttribute('aria-valuemax'),Math.round(value)))
  state[page==='ssh'?'sshWidth':'width']=width
  $('.toolbox').style.setProperty('--width',width+'px')
  el.setAttribute('aria-valuenow',width)
}
function reset(){
  clearInterval(countdown);countdown=null
  if(modal.open)modal.close()
  if(drawer.open)drawer.close()
  closePop()
  $('#notice').textContent=''
  $('#fault').value=''
  state=fixture()
}
function scene(id){
  reset()
  const key=scenes.findIndex((_,n)=>`S${String(n).padStart(2,'0')}`===id)
  $('#scene').value=key<0?'':id
  const t=task()
  if(key>=6&&key<=8)t.agent=true
  if(key===10||key===11||key===12)state.active=2
  if(key===11)state.sessions.shift()
  if(key===9||key===16)state.draw=key===9?'文件':'变更'
  go(key===15?'notes':key<0||key===18?'home':key<=8?'tasks':key===13?'ssh':key===14?'auto':'cli')
  const point=['#remind','#remind','#fields','#deps','#activity','#mode','#target','#dispatch','#dispatch'][key]
  if(point)$(point)?.scrollIntoView({block:key===7?'center':'nearest'})
  if(key===0)reminders($('#remind'))
  if(key===14)showPlan($('[data-do="plan:1"]'),1)
  if(key===15)newNote('速记收集')
  if(key===17)machineList()
  if(key===18)quick($('#quick'))
  if(key<0||!modal.open&&!drawer.open&&pop.hidden)document.activeElement?.blur?.()
}
function settings(){
  $('#appearance').textContent=root.dataset.mode==='light'?'深色':'浅色'
  $('#theme').value=root.dataset.theme
}
Object.assign(actions,{
  reset(){location.hash='';scene('');flash('已重置模拟数据')},
  sceneAgain(){scene($('#scene').value)},
  theme(_,k){root.dataset.theme=k;settings();closePop(true)},
  mode(){root.dataset.mode=root.dataset.mode==='light'?'dark':'light';settings();closePop(true);const el=$('[data-do=mode]',app);if(el)el.innerHTML=ic(root.dataset.mode==='light'?'moon':'sun')},
  closePop:()=>closePop(true)
})
$('#fold').onclick=()=>{
  const collapse=!$('#tools').hidden
  $('#tools').hidden=collapse;review.classList.toggle('folded',collapse)
  $('#fold').textContent=collapse?'展开评审':'收起评审'
  $('#fold').setAttribute('aria-expanded',!collapse);measure()
}
$('#fold').textContent='收起评审'
$('#scene').onchange=e=>{const id=e.target.value;if(location.hash.slice(1)===id)scene(id);else location.hash=id}
window.addEventListener('hashchange',()=>scene(location.hash.slice(1)))
$('#theme').onchange=e=>actions.theme(null,e.target.value)
$('#width').onchange=e=>{frame.style.width=+e.target.value?`min(100%,${+e.target.value}px)`:'100%';measure();render()}
$('#fault').onchange=()=>render()
window.addEventListener('resize',measure)
document.addEventListener('scroll',e=>{
  if(!anchor||pop.hidden||pop.contains(e.target))return
  if(e.target.contains?.(anchor))positionPop()
},true)
if(window.ResizeObserver)new ResizeObserver(measure).observe(frame)
let composing=false,lateBlur,drag
document.addEventListener('compositionstart',()=>{composing=true})
document.addEventListener('compositionend',e=>{
  composing=false
  if(e.target.matches('[data-task]'))updateDraft(e.target)
  if(lateBlur){saveTask(lateBlur);lateBlur=null}
})
document.addEventListener('input',e=>{
  const el=e.target
  if(el.matches('input[data-task],textarea[data-task]'))updateDraft(el)
  if(el.id==='taskQuery'){state.q=el.value;searchTasks()}
  if(el.dataset.note)$('#noteState').textContent='编辑中'
})
document.addEventListener('change',e=>{
  const el=e.target,k=el.dataset.task
  if(el.matches('.date-entry span input')){
    const dest=$('[data-date]',el.closest('.date-entry'))
    dest.value=displayDate(el.value)
    if(dest.dataset.task){updateDraft(dest);saveTask(task())}
    return
  }
  if(!k||composing)return
  if(el.matches('select')){
    const next={[k]:el.value}
    if(k==='provider'||k==='space'){next.target='新建会话';next.granted=false}
    if(k==='provider')next.model='默认'
    if(k==='target')next.granted=false
    setTask(next,`[data-task="${k}"]`)
  }else if(el.type==='date'||el.type==='datetime-local'){saveTask(task())}
})
document.addEventListener('focusout',e=>{
  const el=e.target
  if(el.matches('input[data-task],textarea[data-task]')){
    if(composing)lateBlur=task()
    else {
      saveTask(task())
      if(el.dataset.date&&validDate(parseDate(el.value),el.dataset.date==='day'))el.value=displayDate(parseDate(el.value))
    }
  }
  if(el.dataset.note&&!readonly()){
    const n=state.notes.find(v=>v.id===state.note)
    n[el.dataset.note]=el.dataset.note==='title'?el.value.trim()||'未命名笔记':el.value
    el.value=n[el.dataset.note];$('#noteState').textContent='已保存'
    $$('.notes .cut').filter(x=>x.closest('.on,.strip')).forEach(x=>x.textContent=n.title)
  }
})
document.addEventListener('pointerdown',e=>{
  if(!pop.hidden&&!pop.contains(e.target)&&!anchor?.contains(e.target))closePop()
  if(e.target.matches('.resize')){
    drag={id:e.pointerId,x:e.clientX,w:$('.toolbox').offsetWidth}
    e.target.setPointerCapture(e.pointerId)
  }
})
document.addEventListener('pointermove',e=>{if(drag?.id===e.pointerId)resizeTools(drag.w+drag.x-e.clientX)})
for(const name of ['pointerup','pointercancel','lostpointercapture'])document.addEventListener(name,()=>drag=null)
document.addEventListener('click',e=>{
  const el=e.target.closest('[data-do]')
  if(!el||el.disabled)return
  const [a,k]=el.dataset.do.split(':')
  if(!actions[a])return
  e.preventDefault()
  actions[a](el,k)
})
document.addEventListener('submit',e=>{
  e.preventDefault()
  if(composing)return
  const form=e.target,d=Object.fromEntries(new FormData(form)),text=d.text?.trim()
  if(d.at!==undefined)d.at=parseDate(d.at)
  if(form.id==='confirm'){
    const result=confirmAction?.(d)
    if(result){$('#formError').textContent=result;return}
    if(modal.open)dismiss()
  }else if(form.id==='comment'&&d.body.trim()){
    task().comments.unshift(d.body.trim());render('#comment input')
  }else if(form.id==='schedule'||form.id==='editReminder')submitPlan(form,d)
  else if(form.id==='reply'&&text){
    const s=active();s.lines.push('我 · '+text,'收到，正在整理。');s.run.answer=text;s.run.status='执行中';render('[data-do=finish]')
  }else if(form.id==='command'&&text){
    const ssh=page==='ssh',logs=ssh?state.logs:active().lines
    logs.push('› '+text,text==='pwd'?(ssh?'/home/ops':active().dir):text==='ls'?(ssh?'backups　 projects　 public　 scripts':'Archives　 Tasks　 日记'):ssh||active().name==='PowerShell'?'模拟终端仅支持 pwd 和 ls':'已收到消息 · 本地模拟会话')
    form.reset();render('#command input');$('.console').scrollTop=$('.console').scrollHeight
  }
})
document.addEventListener('keydown',e=>{
  if(e.isComposing||composing||e.keyCode===229)return
  const el=e.target
  if(e.key==='Escape'){
    if(modal.open||drawer.open)return
    if(!pop.hidden){e.preventDefault();closePop(true)}
    else if(page==='cli'&&state.draw)actions.drawer()
    else if(state.side)actions.side()
    return
  }
  if((e.ctrlKey||e.metaKey)&&!modal.open&&!drawer.open){
    if(e.key.toLowerCase()==='k'){e.preventDefault();palette()}
    if(e.shiftKey&&e.key.toLowerCase()==='n'&&!readonly()){e.preventDefault();actions.quickNote()}
  }
  if(el.matches('.resize')&&['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){
    e.preventDefault()
    resizeTools(e.key==='Home'?220:e.key==='End'?560:$('.toolbox').offsetWidth+(e.key==='ArrowLeft'?16:-16))
  }
  if(!pop.hidden&&pop.contains(el)&&(el===pop||el.tagName==='BUTTON')&&['ArrowDown','ArrowUp','Home','End'].includes(e.key)){
    const bs=$$('button:not(:disabled)',pop),n=bs.indexOf(el)
    e.preventDefault()
    if(!bs.length)return
    const next=e.key==='Home'?0:e.key==='End'?bs.length-1:n<0?(e.key==='ArrowUp'?bs.length-1:0):(n+bs.length+(e.key==='ArrowDown'?1:-1))%bs.length
    bs[next]?.focus()
  }
})
drawer.addEventListener('cancel',e=>{e.preventDefault();closeDrawer()})
modal.addEventListener('cancel',e=>{e.preventDefault();dismiss()})
for(const layer of [drawer,modal])layer.addEventListener('click',e=>{
  if(e.target!==layer)return
  const r=layer.getBoundingClientRect()
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)layer===modal?dismiss():closeDrawer()
})
settings();measure();scene(location.hash.slice(1))
