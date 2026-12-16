'use strict'

function makeTask(id,title,body,folder='根目录'){
  return {id,title,body,folder,labels:'工作台',due:id===1?'2026-12-16':'2026-12-18',agent:false,provider:'Codex',space:'Vault',model:'默认',available:'',target:'新建会话',pre:[],comments:[],granted:false,done:false,revision:1,runs:[],save:'已保存'}
}
const task=()=>state.tasks.find(t=>t.id===state.task)
const ownPlans=t=>state.plans.filter(p=>p.task===t.id)
const folders=['根目录','产品设计','团队协作']
const blocked=t=>t.pre.some(id=>!state.tasks.find(v=>v.id===id)?.done)
const shortDay=d=>d?`${+d.slice(5,7)}月${+d.slice(8,10)}日`:'无截止日期'
const field=(label,k,body)=>`<label>${label}${body}</label>`
const selectTask=(label,k,xs,t,extra='')=>field(label,k,`<select data-task="${k}" ${extra} ${locked()}>${opts(xs,t[k])}</select>`)
const stat=t=>t.done?'已完成':blocked(t)?'等待前置':'可做'
const currentRun=t=>t.runs.find(r=>!r.end)
const selectable=t=>state.sessions.filter(s=>s.name===t.provider&&!s.run&&s.control&&s.dir===t.space)
function tasksPage(){
  const t=task(),n=ownPlans(t).length,r=currentRun(t)
  const f=state.filter,filters=['全部任务','接下来','已完成',...folders]
  const listings=label=>state.tasks.filter(v=>label==='全部任务'||(label==='接下来'?!v.done&&!blocked(v):label==='已完成'?v.done:v.folder===label))
  const items=listings(f)
  return `<aside class="sidecol"><div class="bar"><h1>任务</h1>${space}${tool('newTask','新建任务','plus','',locked())}</div>
  ${filters.map((x,i)=>(i===3?'<h3>分类文件夹</h3>':'')+btn('filter:'+x,`${x}${space}<small>${listings(x).length}</small>`,['list-todo','list-checks','circle-check'][i]||'folder','fill '+(f===x?'on':''))).join('')}
  ${space}${btn('go:auto','自动化'+space+ic('arrow-up-right'),'workflow','fill')}</aside>
  <section class="task-list">
  <header class="bar">${tool('side','任务分类','panel-left')}<h2>${f}</h2>${space}${tool('newTask','添加任务','plus','',locked())}</header>
  <label class="find">${ic('search')}<input id="taskQuery" aria-label="搜索任务" placeholder="搜索任务…" value="${esc(state.q)}"></label>
  <div class="scroll">${items.map(v=>`<div class="task-row bar ${v===t?'chosen':''}" data-title="${esc(v.title)}">${tool('done:'+v.id,v.done?'重新打开任务':'完成任务',v.done?'circle-check':'circle','check',locked())}
  ${btn('task:'+v.id,`<span class="cut"><span class="${v.done?'strike':''}">${esc(v.title)}</span><small>${esc(v.folder)}　·　${v.done?'已完成':blocked(v)?'等待前置':shortDay(v.due)}</small></span>${space}${v.agent?ic('bot'):''}`,'','fill')}</div>`).join('')}<p id="noTasks" class="empty" hidden>没有匹配的任务</p></div></section>
  <article class="detail scroll">
  <div id="mode" class="bar"><button class="mobile" data-do="taskList">${ic('list')} 列表</button><div class="seg" role="group" aria-label="任务执行方式">
  ${[false,true].map(v=>btn('agent:'+Number(v),v?'Agent 执行':'个人待办',v?'bot':'user',v===t.agent?'sel':'',`aria-pressed="${v===t.agent}" ${r?'disabled':locked()}`)).join('')}</div>
  ${space}<small role="status" id="saved">${esc(t.save)}</small>${tool('taskMore','更多任务操作','ellipsis','','aria-expanded="false" aria-controls="pop"')}</div>
  <div id="retry" role="status"></div>
  <div class="bar task-title">${tool('done:'+t.id,t.done?'重新打开':'完成任务',t.done?'circle-check':'circle','check',locked())}<input data-task="title" aria-label="任务名称" value="${esc(t.title)}" ${locked()}>${tag(stat(t),blocked(t)?'warn':'good')}</div>
  <div id="fields" class="props">
    <label>${ic('folder')} 分类${space}<select data-task="folder" ${locked()}>${opts(folders,t.folder)}</select></label>
    <label>${ic('tag')} 标签${space}<input data-task="labels" placeholder="添加标签" value="${esc(t.labels)}" ${locked()}></label>
    <label>${ic('calendar')} 截止${space}${dateEntry(t.due,'data-task="due" '+locked(),true)}</label>
    ${btn('reminders',`提醒${space}<span>${n} 个计划</span>${ic('chevron-right')}`,'bell','fill','id="remind" aria-expanded="false" aria-controls="pop"')}
  </div>
  ${t.agent?agentFields(t):''}
  <label class="description">描述<textarea data-task="body" rows="3" placeholder="补充任务说明…" ${locked()}>${esc(t.body)}</textarea></label>
  <section id="deps"><h2>依赖关系</h2><div class="props">${['前置','后续'].map((label,i)=>{
    const linked=state.tasks.filter(v=>i?v.pre.includes(t.id):t.pre.includes(v.id))
    return `<div class="relation"><div class="bar">${ic(i?'corner-down-right':'git-fork')} ${label}<small>${linked.length}</small>${space}${btn('link:'+i,'添加','plus','sub',`aria-label="添加${label}" ${locked()}`)}</div>
    ${linked.map(v=>`<div class="bar">${btn('task:'+v.id,`<span class="cut">${esc(v.title)}</span>`,'','fill')}${tag(stat(v))}${tool('unlink:'+i+','+v.id,'移除'+label,'x','',locked())}</div>`).join('')}</div>`
  }).join('')}</div></section>
  <section id="activity"><h2>活动</h2><form class="bar" id="comment"><input name="body" placeholder="写一条评论…" aria-label="评论" required ${locked()}>${btn('comment','发表','send','border',`type="submit" ${locked()}`)}</form>
  ${t.comments.map(c=>`<p>${esc(c)}<small>我 · 12月16日 13:48</small></p>`).join('')}<p class="dim">我创建了任务　·　12月16日 12:56</p></section>
  </article>`
}
function agentFields(t){
  const models={Codex:['默认','gpt-6.3-astra','gpt-6.2-sol'],'Claude Code':['默认','Sonnet','Opus'],Pi:['默认'],AGY:['默认']}
  const r=currentRun(t),hold=r?'disabled':'',tmp=t.space.startsWith('本机')
  const reason=readonly()?'资料库只读':t.done?'已完成':blocked(t)?'先完成前置任务':fault()==='unsupported'?'当前安装无法确认受理，请更换 Agent 或检查配置。':t.save!=='已保存'?'先处理未保存的编辑':''
  return `<section id="target" class="stack">
    <h2>执行目标</h2>
    <div class="target-card">
      <div class="two">${selectTask('Agent CLI','provider',Object.keys(providers),t,hold)}${selectTask('模型','model',models[t.provider],t,hold)}</div>
      <div><label for="cwd">工作目录</label><div class="bar cwd-row"><select id="cwd" data-task="space" ${hold} ${locked()}>${opts(['Vault','设计协作',...(tmp?[t.space]:[])],t.space)}</select>
      ${btn('directory','选择本地目录…','folder-open','border',hold||locked())}</div>
      <small>${tmp?'仅本任务在本机使用，不加入常用 Space。':'已注册 Space 可在 Home CLI 复用。其他本机目录仅供此任务临时使用。'}</small></div>
      <div class="two">${selectTask('会话目标','target',['新建会话',...selectable(t).map(s=>s.name+' · '+s.id)],t,hold)}
        <label>最早派遣时间${dateEntry(t.available,'data-task="available" '+locked()+' '+hold)}</label></div>
    </div>
    </section>
    <section id="dispatch" class="props">
    <div class="bar run"><div><b>${r?esc(r.status):'Agent 执行'}</b><small>${r?`${esc(r.provider)} · ${esc(r.dir)}`:reason||'可派发 · '+esc(t.provider)}</small></div>${space}
    ${r?btn('session:'+r.session,'定位原会话','arrow-up-right','primary'):btn('dispatch','立即派发','send','primary',reason?'disabled':'')}</div>
    ${btn('grant','任务 MCP 授权'+space+`<small>${t.granted?'已授权 · 读取本任务':'未授权'}</small>`+ic('chevron-right'),'shield-check','fill',hold||locked())}
    ${btn('follow','一次性跟进'+space+`<small>${t.follow?moment(t.follow):'安排时间'}</small>`+ic('chevron-right'),'clock','fill',locked())}
    ${btn('go:health','查看系统监控'+space+ic('arrow-up-right'),'activity','fill sub')}
    </section>
    ${t.runs.map((a,i)=>`<section class="attempt"><div class="bar"><b>第 ${t.runs.length-i} 次尝试</b>${tag(a.status,'tone')}${space}<small>12月16日 13:46</small></div>
      ${a.end?`<p>${esc(a.result)}</p>`:`<div class="bar">${btn('session:'+a.session,'打开会话','arrow-up-right','sub')}${btn('stop:'+a.session,'停止','square','',locked())}</div>`}</section>`).join('')}`
}
function updateDraft(el){
  const t=task()
  t.draft??={}
  t.draft[el.dataset.task]=el.dataset.date?parseDate(el.value):el.value
  t.save='编辑中';$('#saved').textContent=t.save
}
function showSave(t){
  if(page!=='tasks'||t!==task())return
  $('#saved').textContent=t.save
  $('#retry').innerHTML=t.issue?`<div class="bar warning"><span>${esc(t.issue)}</span>${space}${t.remote?btn('useRemote','采用新版')+btn('retry','保留我的修改','','border'):btn('retry','重试','refresh-cw','border')}</div>`:''
}
function saveTask(t){
  if(!t.draft||readonly())return false
  if(t.draft.title!==undefined&&!t.draft.title.trim())t.issue='请填写任务名称'
  else if(!validDate(t.draft.due,true)||!validDate(t.draft.available))t.issue='请检查日期和时间，例如 2026年12月16日 19:09'
  else if(faultOnce('fail'))t.issue='连接中断，草稿已保留'
  else if(faultOnce('conflict')){t.remote=t.title+'（团队修订）';t.issue='其他窗口将标题改为「'+t.remote+'」，请核对'}
  else if(!t.remote)t.issue=''
  if(t.issue){t.save='待处理';showSave(t);return false}
  Object.assign(t,t.draft);t.title=t.title.trim();delete t.draft
  t.revision++;t.save='保存中…';showSave(t)
  const rev=t.revision
  if(t===task()&&page==='tasks'){
    const row=$('.chosen [data-do^="task:"] .cut')
    if(row)row.firstChild.nodeValue=t.title
  }
  setTimeout(()=>{
    if(t.revision!==rev||t.draft)return
    t.save='已保存';showSave(t)
    if(page==='tasks'&&t===task()&&$('[data-do=dispatch]')&&!readonly()&&!blocked(t)&&!t.done&&fault()!=='unsupported'){
      $('[data-do=dispatch]').disabled=false
      $('.run small').textContent='可派发 · '+t.provider
    }
  },240)
  return true
}
function restoreTask(){
  const t=task()
  for(const [k,v] of Object.entries(t.draft||{})){const el=$(`[data-task="${k}"]`);if(el)el.value=el.dataset.date?displayDate(v):v}
  showSave(t);searchTasks()
}
function searchTasks(){
  const q=state.q.toLowerCase()
  $$('.task-row').forEach(row=>row.hidden=!row.dataset.title.toLowerCase().includes(q))
  $('#noTasks').hidden=!!$('.task-row:not([hidden])')
}
function setTask(patch,focus){
  const t=task()
  if(t.issue||readonly()){showSave(t);return}
  t.draft={...t.draft,...patch};saveTask(t);render(focus)
}
function linkChoices(el,i){
  const t=task()
  const reaches=(a,b)=>a===b||a.pre.some(id=>reaches(state.tasks.find(v=>v.id===id),b))
  const candidates=state.tasks.filter(v=>!reaches(v,t)&&!reaches(t,v))
  popup(el,'options','依赖任务',`<h2>添加${+i?'后续':'前置'}</h2>${candidates.map(v=>btn('relate:'+i+','+v.id,`<span class="cut">${esc(v.title)}</span>${space}${tag(stat(v))}`,'plus','fill')).join('')||empty('没有可添加的任务，已排除自身、重复和循环关系。')}`)
}
function relation(k,remove=false){
  const [i,id]=k.split(',').map(Number)
  const a=i?state.tasks.find(v=>v.id===id):task(),b=i?task().id:id
  a.pre=remove?a.pre.filter(x=>x!==b):[...a.pre,b]
  render(`[data-do="link:${i}"]`)
}
Object.assign(actions,{
  task(_,id){state.task=+id;state.q='';go('tasks');app.classList.remove('list-open')},
  filter(_,k){state.filter=k;state.q='';state.side=false;render();app.classList.add('list-open')},
  taskList(){app.classList.toggle('list-open')},
  newTask(){dialog('新建任务',`<label>任务名称<input required name="title" placeholder="接下来要做什么？"></label><label>分类<select name="folder">${opts(folders)}</select></label>`,d=>{
    if(!d.title.trim())return '请填写任务名称'
    state.task=keyId();state.tasks.unshift({...makeTask(state.task,d.title.trim(),'',d.folder),due:''});state.filter='全部任务';state.q='';go('tasks','[data-task=body]')
  },'创建任务')},
  done(_,k){const t=state.tasks.find(v=>v.id===+k);if(currentRun(t))return flash('先停止运行或等待结果');t.done=!t.done;render();flash(t.done?'已完成，可在任务中重新打开':'已重新打开')},
  taskMore(el){const t=task();popup(el,'options','任务操作',btn('copyTask','复制任务','copy','fill',locked())+btn('removeTask','删除任务','trash-2','fill red',currentRun(t)?'disabled':locked()))},
  copyTask(){const t=task(),id=keyId();state.tasks.unshift({...makeTask(id,t.title+'（副本）',t.body,t.folder),labels:t.labels,due:t.due,agent:t.agent,provider:t.provider,space:t.space,model:t.model});state.task=id;closePop();render();flash('已复制任务')},
  removeTask(){const t=task();confirmDelete('删除任务？',`将删除任务「${t.title}」及其提醒计划。`,()=>{state.tasks=state.tasks.filter(x=>x.id!==t.id);state.plans=state.plans.filter(p=>p.task!==t.id);if(!state.tasks.length)state.tasks.push(makeTask(keyId(),'新的待办','','根目录'));state.task=state.tasks[0].id;render();flash('已删除任务')})},
  agent(_,k){setTask({agent:!!+k},`[data-do="agent:${k}"]`)},
  retry(){const t=task();delete t.remote;t.issue='';saveTask(t);render('[data-task=title]')},
  useRemote(){const t=task();t.title=t.remote;delete t.remote;delete t.draft;t.issue='';t.save='已保存';render('[data-task=title]')},
  link:linkChoices,relate:(_,k)=>relation(k),unlink:(_,k)=>relation(k,true),
  directory(){dialog('选择本地目录',`<p>模拟本机目录选择器。仅此任务可用，不注册为常用 Space。</p><label>本机文件夹<select name="path">${opts(['本机 · 文档 / 调研','本机 · 桌面 / 草稿'])}</select></label>`,d=>setTask({space:d.path,target:'新建会话'},'#cwd'),'使用此目录')},
  grant(){const t=task();dialog('任务 MCP 授权',`<p>仅限本次新建的 Codex 会话读取本任务，结束后失效。</p>${t.provider!=='Codex'||t.target!=='新建会话'?'<p>此目标暂不支持这项授权。</p>':`<label class="bar"><input type="checkbox" name="auth" ${t.granted?'checked':''}> 允许读取本任务</label>`}`,d=>{t.granted=!!d.auth;render('[data-do=grant]')},'完成')},
  follow(){const t=task();dialog('一次性跟进',`<label>跟进时间${dateEntry(t.follow||'2026-12-17T09:00','name="at"')}</label><small>清空时间可取消安排。</small>`,d=>{if(!validDate(d.at))return '请输入完整的日期和时间';t.follow=d.at;render('[data-do=follow]')},'完成')},
  dispatch(){
    const t=task()
    if(readonly()||t.done||t.issue||t.draft||blocked(t)||currentRun(t)||fault()==='unsupported')return
    if(t.available>'2026-12-16T13:46')dialog('提前派发',`<p>原定 ${moment(t.available)}，只提前这一次。</p>`,()=>launchTask(t),'提前派发',true)
    else launchTask(t)
  }
})
