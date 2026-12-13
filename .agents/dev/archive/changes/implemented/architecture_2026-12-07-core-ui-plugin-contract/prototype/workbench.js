'use strict';
const byId = (id) => document.getElementById(id);
const root = document.documentElement;
const modules = { tasks: '任务', mail: '邮件', ledger: '账本', terminal: '终端', notes: '笔记', settings: '设置' };
const contacts = [
  ['林予', '校对下周的工作坊议程', '我把开场和讨论环节的时间整理好了。请帮我看一下第二段的讨论安排。'],
  ['周乔', '第四季度的报表', '报表已经整理完毕，十月到十二月的收支都可以在账本里核对。'],
  ['陈意', '资料库里的参考笔记', '参考笔记已补全，读完可以直接在工作记录里留下想法。']
];
const months = [['十月',12800,6100],['十一月',14600,7400],['十二月',17200,9200]];
const choices = {
  theme: ['配色主题', {claude:'Claude', apple:'Apple', notion:'Notion', vercel:'Vercel'}],
  mode: ['明暗', {light:'浅色',dark:'深色',system:'跟随系统'}],
  density: ['界面密度', {default:'默认',compact:'紧凑',touch:'触摸'}],
  size: ['界面字号', {12:'12 px',14:'14 px',18:'18 px'}]
};
const rules = {
  grid:'通过 · 网格只排列本插件的内容，间距来自核心。',
  button:'拦截 · 插件 CSS 命中共享按钮。改用核心按钮的具名变体。',
  chart:'通过 · 具名账本画布从核心取语义色，仅在绘图区使用。',
  shell:'拦截 · 核心控件依赖业务祖先。将布局还给插件，控件差异使用公共变体。'
};
function initialState() {
  return {
    page:'tasks', filter:'待办', nextId:4,
    tasks:[{id:1,title:'校对工作坊议程',tag:'协作',done:false},{id:2,title:'整理第四季度报表',tag:'财务',done:false},{id:3,title:'归档上次访谈的笔记',tag:'协作',done:true}],
    appearance:{theme:'claude',mode:'light',density:'default',size:'14'},
    readOnly:false, mailEnabled:true, busy:false, failOnce:false, wide:false, reduce:false,
    person:0, read:[false,false,false], width:208, detail:false, month:1
  };
}
let state = initialState();
let pendingTimer;
let composing = false;
let menuTrigger;
let renameTrigger;
let activeTask;
const darkSystem = matchMedia('(prefers-color-scheme: dark)');
const systemMotion = matchMedia('(prefers-reduced-motion: reduce)');
const narrow = matchMedia('(max-width:819px)');
const node = (tag, text) => {
  const el=document.createElement(tag);
  if (text !== undefined) el.textContent=text;
  return el;
};
function icon(name) {
  const ns='http://www.w3.org/2000/svg', svg=document.createElementNS(ns,'svg'), use=document.createElementNS(ns,'use');
  svg.classList.add('icon'); svg.setAttribute('aria-hidden','true'); use.setAttribute('href','#icon-'+name); svg.append(use);
  return svg;
}
document.querySelectorAll('[data-icon]').forEach((el)=>el.replaceWith(icon(el.dataset.icon)));
function button(text, click, cls='hu-btn') {
  const el=node('button',text);
  el.type='button'; el.className=cls; el.addEventListener('click',click);
  return el;
}
function showPage(page) {
  if (page==='mail' && !state.mailEnabled) page='tasks';
  state.page=page;
  closeMenu(false);
  for (const [id,label] of Object.entries(modules)) {
    byId(id).hidden=id!==page;
    const nav=byId('nav-'+id);
    nav.hidden=id==='mail' && !state.mailEnabled;
    if (id===page) nav.setAttribute('aria-current','page'); else nav.removeAttribute('aria-current');
    if (id===page) byId('crumb').textContent=label;
  }
  if (page==='ledger') drawChart();
  if (page==='settings') syncFields();
}
for (const [id,label] of Object.entries(modules)) {
  const item=button(label,()=>showPage(id),'nav-link');
  item.id='nav-'+id; item.prepend(icon(id)); byId('nav').append(item);
}
function applyAppearance() {
  const pref=state.appearance;
  root.dataset.theme=pref.theme;
  root.dataset.mode=pref.mode==='system'?(darkSystem.matches?'dark':'light'):pref.mode;
  root.dataset.density=pref.density;
  root.dataset.wideFocus=String(state.wide);
  const reduced=state.reduce||systemMotion.matches;
  root.dataset.reduced=String(reduced);
  root.dataset.motion=reduced?'reduced':'normal';
  root.style.setProperty('--font-size',pref.size+'px');
  byId('demo-mode').value=pref.mode;
  if (state.page==='ledger') drawChart();
}
darkSystem.addEventListener('change', applyAppearance);
systemMotion.addEventListener('change', applyAppearance);
for (const [key,[labelText,opts]] of Object.entries(choices)) {
  const row=node('div'), label=node('label',labelText), select=node('select');
  row.className='setting-row';select.id='field-'+key;label.htmlFor=select.id;
  for (const [value,name] of Object.entries(opts)) {const option=node('option',name);option.value=value;select.append(option)}
  row.append(label,select);byId('appearance-fields').append(row);
}
function syncFields() {
  for (const key of Object.keys(choices)) byId('field-'+key).value=state.appearance[key];
}
byId('appearance').addEventListener('submit',e=>{
  e.preventDefault();
  for (const key of Object.keys(choices)) state.appearance[key]=byId('field-'+key).value;
  applyAppearance();byId('appearance-status').textContent='已应用到当前工作台';
});
function taskMessage(text,error=false) {
  byId('task-message').textContent=text;byId('task-message').dataset.error=String(error);
}
function syncSubmit() {
  byId('task-title').readOnly=state.readOnly;
  byId('task-save').disabled=state.readOnly||state.busy||!byId('task-title').value.trim();
  byId('task-save').setAttribute('aria-busy',String(state.busy));
  byId('task-save').querySelector('span').textContent=state.busy?'正在添加…':'添加任务';
}
function renderTasks() {
  const list=byId('task-list');
  list.replaceChildren();
  byId('filters').querySelectorAll('button').forEach(el=>el.setAttribute('aria-pressed',String(el.textContent===state.filter)));
  const visible=state.tasks.filter(t=>state.filter==='全部'||t.done===(state.filter==='已完成'));
  for (const t of visible) {
    const row=node('li'), check=node('input'), title=node('span',t.title), tag=node('span',t.tag);
    check.type='checkbox';check.checked=t.done;check.disabled=state.readOnly;check.setAttribute('aria-label','完成状态 · '+t.title);
    check.addEventListener('change',()=>{t.done=check.checked;renderTasks();byId('task-title').focus()});
    title.className='task-name'+(t.done?' is-done':'');tag.className='tag';tag.dataset.slot=t.tag==='财务'?'2':'1';
    const more=button('',()=>openMenu(t,more),'plain');more.append(icon('more'));more.disabled=state.readOnly;
    more.dataset.taskId=t.id;more.setAttribute('aria-label','操作 · '+t.title);more.setAttribute('aria-haspopup','menu');more.setAttribute('aria-expanded','false');
    row.append(check,title,tag,more);list.append(row);
  }
  byId('task-empty').hidden=visible.length>0;list.hidden=!visible.length;syncSubmit();
}
for (const name of ['待办','已完成','全部']) byId('filters').append(button(name,()=>{state.filter=name;renderTasks()},'filter'));
byId('task-title').addEventListener('input',syncSubmit);
byId('task-title').addEventListener('compositionstart',()=>{composing=true});
byId('task-title').addEventListener('compositionend',()=>{composing=false});
byId('task-title').addEventListener('keydown',e=>{if(e.key==='Enter'&&(composing||e.isComposing||e.keyCode===229)) e.preventDefault()});
byId('task-form').addEventListener('submit',e=>{
  e.preventDefault(); const title=byId('task-title').value.trim();
  if (state.busy||state.readOnly||composing||!title) return;
  state.busy=true;syncSubmit();taskMessage('正在添加…');
  pendingTimer=setTimeout(()=>{
    state.busy=false;
    if (state.failOnce) {
      state.failOnce=false;byId('fail').checked=false;taskMessage('保存失败，草稿已保留。再次添加可重试。',true);
    } else {
      state.tasks.unshift({id:state.nextId++,title,tag:'协作',done:false});
      if (byId('task-title').value.trim()===title) byId('task-title').value='';
      state.filter='待办';taskMessage('已添加任务');
    }
    renderTasks();
  },420);
});
function closeMenu(restore=true) {
  byId('menu').hidden=true;
  if (menuTrigger?.isConnected) {
    menuTrigger.setAttribute('aria-expanded','false');if(restore) menuTrigger.focus();
  }
}
function openMenu(task,trigger) {
  closeMenu(false);activeTask=task;menuTrigger=trigger;
  const menu=byId('menu'), bounds=trigger.getBoundingClientRect();menu.hidden=false;
  menu.style.left=Math.max(4,Math.min(innerWidth-menu.offsetWidth-6,bounds.right-menu.offsetWidth))+'px';
  menu.style.top=Math.max(4,Math.min(innerHeight-menu.offsetHeight-6,bounds.bottom+3))+'px';
  trigger.setAttribute('aria-expanded','true');menu.firstElementChild.focus();
}
byId('menu').addEventListener('keydown',e=>{
  const items=[...byId('menu').children],i=items.indexOf(document.activeElement);
  if (e.key==='Escape'||e.key==='Tab') {closeMenu();if(e.key==='Escape')e.preventDefault();return}
  if (['ArrowDown','ArrowUp','Home','End'].includes(e.key)) {
    e.preventDefault();
    const index=e.key==='Home'?0:e.key==='End'?items.length-1:(i+(e.key==='ArrowDown'?1:-1)+items.length)%items.length;
    items[index].focus();
  }
});
document.addEventListener('pointerdown',e=>{if(!byId('menu').hidden&&!byId('menu').contains(e.target)&&!menuTrigger?.contains(e.target))closeMenu(false)});
byId('menu').addEventListener('click',e=>{
  const action=e.target.closest('[data-action]')?.dataset.action;if(!action)return;
  closeMenu();
  if (action==='rename') {
    renameTrigger=activeTask.id;byId('new-title').value=activeTask.title;byId('rename').showModal();byId('new-title').focus();byId('new-title').select();
  } else {activeTask.done=!activeTask.done;renderTasks();byId('task-title').focus()}
});
byId('rename-form').addEventListener('submit',e=>{
  e.preventDefault();const title=byId('new-title').value.trim();if(!title||state.readOnly)return;
  activeTask.title=title;renderTasks();byId('rename').close();
});
byId('rename').addEventListener('close',()=>{
  (document.querySelector('[data-task-id="'+renameTrigger+'"]')||byId('task-title')).focus();
});
function renderMail() {
  const [name,subject,content]=contacts[state.person];
  byId('people').replaceChildren();
  contacts.forEach(([who],i)=>{
    const person=button(who,()=>{state.person=i;state.detail=true;renderMail();if(narrow.matches)byId('mail-back').focus()},'contact');
    person.setAttribute('aria-pressed',String(i===state.person));byId('people').append(person);
  });
  byId('mail-layout').dataset.detail=String(state.detail);byId('mail-from').textContent='来自 '+name;
  byId('mail-subject').textContent=subject;byId('mail-body').textContent=content;
  byId('mail-action').textContent=state.read[state.person]?'标为未读':'标为已读';setWidth(state.width);
}
byId('mail-back').addEventListener('click',()=>{state.detail=false;renderMail();byId('people').children[state.person].focus()});
byId('mail-action').addEventListener('click',()=>{state.read[state.person]=!state.read[state.person];renderMail()});
function setWidth(value) {
  state.width=Math.round(Math.min(304,Math.max(144,value)));
  byId('mail-layout').style.setProperty('--contact-width',state.width+'px');byId('separator').setAttribute('aria-valuenow',state.width);
}
const sep=byId('separator');let dragStart;
sep.addEventListener('keydown',e=>{
  if (!['ArrowRight','ArrowLeft','Home','End'].includes(e.key))return;
  e.preventDefault();setWidth(e.key==='Home'?144:e.key==='End'?304:state.width+(e.key==='ArrowRight'?8:-8));
});
sep.addEventListener('pointerdown',e=>{dragStart={x:e.clientX,width:state.width};sep.setPointerCapture(e.pointerId)});
sep.addEventListener('pointermove',e=>{if(dragStart)setWidth(dragStart.width+e.clientX-dragStart.x)});
sep.addEventListener('lostpointercapture',()=>{dragStart=null});
function selectMonth(index) {
  state.month=index;
  [...byId('report-rows').children].forEach((tr,i)=>tr.setAttribute('aria-selected',String(i===index)));
  const [month,income,expense]=months[index];
  byId('report-selection').textContent=month+'结余 ¥'+(income-expense).toLocaleString('zh-CN');
  drawChart();
}
function drawChart() {
  if (byId('ledger').hidden) return;
  const cv=byId('chart'),w=cv.clientWidth,h=cv.clientHeight;if(!w||!h)return;
  const ratio=devicePixelRatio||1;cv.width=Math.round(w*ratio);cv.height=Math.round(h*ratio);
  const ctx=cv.getContext('2d');ctx.scale(ratio,ratio);const style=getComputedStyle(cv);
  const role=(key)=>style.getPropertyValue('--'+key).trim();
  const step=w/months.length, bar=Math.min(step/4,42),area=h-35;
  ctx.font=style.fontSize+' '+style.fontFamily;ctx.textAlign='center';
  months.forEach(([month,income,expense],i)=>{
    const mid=step*(i+.5);
    if(i===state.month){ctx.fillStyle=role('accent-soft');ctx.fillRect(i*step+3,0,step-6,h)}
    [income,expense].forEach((amount,j)=>{const height=area*amount/18000;ctx.fillStyle=role(j?'danger-text':'success-text');ctx.fillRect(mid+(j?2:-bar-2),area-height+6,bar,height)});
    ctx.fillStyle=role('text');ctx.fillText(month,mid,h-7);
  });
}
months.forEach(([month,income,expense],i)=>{
  const tr=node('tr'),first=node('td');
  first.append(button(month,()=>selectMonth(i),'hu-btn hu-btn-ghost'));
  tr.append(first,node('td','¥'+income.toLocaleString('zh-CN')),node('td','¥'+expense.toLocaleString('zh-CN')));byId('report-rows').append(tr);
});
byId('chart').addEventListener('click',e=>selectMonth(Math.min(months.length-1,Math.max(0,Math.floor(e.offsetX/byId('chart').clientWidth*months.length)))));
new ResizeObserver(drawChart).observe(byId('chart'));
byId('terminal-add').addEventListener('click',()=>{byId('terminal-log').textContent+='\n已收到示例消息'});
document.querySelectorAll('[data-close]').forEach(btn=>btn.addEventListener('click',()=>btn.closest('dialog').close()));
byId('open-demo').addEventListener('click',()=>{closeMenu(false);byId('demo').showModal()});
byId('demo').addEventListener('close',()=>byId('open-demo').focus());
byId('demo-mode').addEventListener('change',e=>{state.appearance.mode=e.target.value;applyAppearance();syncFields()});
for (const [id,key] of [['wide-focus','wide'],['reduce','reduce'],['readonly','readOnly'],['fail','failOnce'],['mail-on','mailEnabled']]) {
  byId(id).addEventListener('change',e=>{
    state[key]=e.target.checked;applyAppearance();renderTasks();showPage(state.page);
    if(id==='readonly')taskMessage(state.readOnly?'当前为只读模式':'');
  });
}
byId('rule').addEventListener('change',()=>{byId('rule-result').textContent=rules[byId('rule').value]});
function resetDemo() {
  clearTimeout(pendingTimer);state=initialState();composing=false;
  for (const id of ['wide-focus','reduce','readonly','fail'])byId(id).checked=false;
  byId('mail-on').checked=true;byId('rule').value='grid';byId('rule-result').textContent=rules.grid;
  byId('task-title').value='';byId('appearance-status').textContent='';taskMessage('');
  byId('terminal-log').textContent='Huhu · 本地示例会话\n工作区已就绪';byId('note-text').value='工作坊准备\n\n核对议程，并整理本周需要跟进的事项。';
  applyAppearance();syncFields();renderTasks();renderMail();selectMonth(state.month);showPage('tasks');
  if(byId('demo').open)byId('demo').close();
}
byId('reset').addEventListener('click',resetDemo);resetDemo();
