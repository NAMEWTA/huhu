'use strict'

const session=(id,name,dir='Vault')=>({id,name,dir,lines:[],control:true})
const active=()=>state.sessions.find(s=>s.id===state.active)
const running=()=>state.tasks.flatMap(t=>t.runs).filter(r=>!r.end)
function launchTask(t){
  const existing=selectable(t).find(s=>t.target===`${s.name} · ${s.id}`)
  if(!existing&&t.target!=='新建会话'){flash('会话已变化，请重新选择');return}
  const s=existing||session(keyId(),t.provider,t.space)
  const r={session:s.id,provider:t.provider,task:t.id,dir:t.space,status:'等待回答',end:false}
  t.runs.unshift(r);s.run=r;s.lines.push('任务 · '+t.title,t.body,'','请确认这次整理的内容范围。')
  if(!existing)state.sessions.push(s)
  state.active=s.id;state.draw=null;state.picked=null
  go('cli','#answer')
}
function settle(s,reason){
  const r=s.run
  if(!r||r.end)return
  const t=state.tasks.find(t=>t.id===r.task)
  r.end=true;r.status=reason?'已停止':'已返回结果'
  r.result=reason||`已按「${r.answer}」整理《${t.title}》，请复核快捷新建、会话管理和任务提醒。`
  s.lines.push(r.result);t.comments.unshift(r.status+' · '+r.result);t.granted=false
  t.target='新建会话'
}
function endSession(_,id){
  const i=state.sessions.findIndex(s=>s.id===+id),s=state.sessions[i]
  if(!s||!s.control||readonly())return
  if(faultOnce('unknown')){s.uncertain=true;state.active=s.id;render();return}
  settle(s,'会话已终止，任务仍待处理。')
  state.sessions.splice(i,1)
  if(state.active===s.id)state.active=state.sessions[i]?.id||state.sessions[i-1]?.id
  for(const t of state.tasks)if(t.target===s.name+' · '+id)t.target='新建会话'
  state.picked=null
  render(active()?'.session.on button':'[data-do=newSession]')
  flash(s.name+' 已终止并关闭')
}
function machineList(){
  dialog('机器管理',`<div class="bar">${ic('monitor')} <b>本机</b>${space}${tag('已连接','good')}</div>
    ${state.machine?`<div class="bar machine">${ic('server')} <div><b>ubuntu26</b><small>连接失败 · 请检查网络</small></div>${space}
    ${btn('removeMachine','删除机器','trash-2','red border',`type="button" ${locked()}`)}</div>`:empty('没有已登记的远端机器')}
    <small>这里管理 Home CLI 使用的机器。远程连接的主机单独管理。</small>`,()=>{},'关闭',false,undefined,true)
}
function removeMachine(){
  const back=modalBack
  dialog('删除机器「ubuntu26」？','<p>将从本机移除连接和侧栏入口。远端终端仍会运行，远端文件和 SSH 配置均保留。</p>',()=>{
    if(faultOnce('remove'))return '暂时无法核对机器，记录已保留。请重试。'
    if(readonly())return '资料库只读';state.machine=false;render('[data-do=machines]');flash('已从本机移除 ubuntu26')
  },'确认删除',true,back)
  $('#confirm [autofocus]').dataset.do='machines'
}
function cliPage(){
  const s=active(),dir=s?.dir||'Vault'
  const path=dir==='Vault'?'D:\\Desktop\\20261130\\示例文件夹':dir==='设计协作'?'D:\\设计协作':''
  const group=[...new Set(['Vault',...state.sessions.map(v=>v.dir)])]
  return `<aside class="sidecol cli-nav"><div class="bar"><h1>Home CLI</h1>${space}${tool('machines','机器管理','settings-2')}</div>
    ${btn('newSession','新建会话','plus','fill border',locked())}
    <h3>机器与 Space</h3><div class="bar group">${ic('monitor')} 本机 ${space}<span class="dot"></span><small>已连接</small></div>
    ${group.map(g=>{
      const sessions=state.sessions.filter(v=>v.dir===g)
      return `<div class="bar subfolder">${ic('folder-open')}<span class="cut">${esc(g)}</span>${space}<small>${sessions.length}</small></div>
      ${sessions.map(v=>btn('session:'+v.id,`${logo(v.name)}<span class="cut">${esc(v.name)}</span>${space}<small>${v.run?.status||(v.name==='Pi'?'待命':'运行中')}</small>`,'','fill tree '+(v===s?'on':''))).join('')}`
    }).join('')}
    ${state.machine?btn('machines',`ubuntu26${space}<small class="red">连接失败</small>`,'server','fill group'):''}
    ${space}${btn('machines','机器管理','settings','fill')}</aside>
    <div class="desk">
    <header class="bar strip">${tool('side','机器与 Space','panel-left')}<b class="cut">${esc(dir)}</b><span class="path cut" title="${esc(path)}">${esc(path)}</span>${space}${s?.run?btn('task:'+s.run.task,'返回任务','arrow-up-right','sub'):''}
    ${tool('newSession','新建会话','plus','',locked())}${tool('drawer',state.draw?'收起工作区工具':'打开工作区工具',state.draw?'panel-right-close':'panel-right-open',state.draw?'on':'','aria-expanded="'+!!state.draw+'"')}</header>
    <div class="desk-body"><div class="terminal-col">
    <div class="bar sessionbar">${state.sessions.filter(v=>v.dir===dir).map(v=>{
      const dotCls=v.uncertain||v.run?.status==='等待回答'?'warn':v.name==='Pi'&&!v.run?'off':''
      return `<div class="session bar ${s===v?'on':''}">${btn('session:'+v.id,`${logo(v.name)}${esc(v.name)} <span class="dot ${dotCls}" title="${v.run?.status||(v.name==='Pi'?'待命':'运行中')}"></span>`,'','',v===s?'aria-current="page"':'')}
      ${v.control&&!readonly()?tool('end:'+v.id,'终止并关闭 '+v.name,'x'):tag('观察')}</div>`
    }).join('')}
      ${space}${tool('tools:变更','变更审查','git-branch')}${tool('tools:历史','会话历史','history')}</div>
    ${s?terminal(s,false):`<div class="blank"><div>${ic('square-terminal',32)}<h2>这个 Space 还没有终端</h2><p>新会话将在当前工作目录打开。</p>${btn('newSession','新建会话','plus','primary',locked())}</div></div>`}
    </div>${state.draw?rightPanel(false):''}</div></div>`
}
function terminal(s,ssh){
  const name=ssh?'Shell 1':s.name,lines=ssh?state.logs:s.lines,r=s?.run
  const prompt=ssh?'ops@atelier:~$':name==='PowerShell'?'PS >':'›'
  return `<section class="terminal ${ssh?'light':''}" aria-label="${esc(name)} 终端">
  <div class="console scroll">
    ${ssh?`<span class="success">atelier · Ubuntu 26.04</span><br><span class="low">上次登录 · 12月16日 13:08</span><br><br>${prompt} ls<br><span class="sky">backups/　 projects/　 public/　 scripts/</span>　 README.md<br>`:
      name==='PowerShell'?`<b>PowerShell 7.5</b><br><span class="low">工作目录已就绪</span><br><br>${prompt} <span class="gold">ls</span><pre>Mode     LastWriteTime      Name\n----     -------------      ----\nd----    12月15日 17:14      <span class="sky">Archives</span>\nd----    12月16日 12:56      <span class="sky">Tasks</span>\nd----    12月16日 13:07      <span class="sky">日记</span>\n-a---    12月16日 12:48      欢迎使用 HUHU.md</pre>`:
      `<div class="bar banner">${logo(name)} <b>${esc(name)}</b><span class="low">${r?'· 任务执行':''}</span></div>
      <span class="low">${r?r.status:'就绪 · 输入消息开始对话'}</span><br><br>`}
    ${lines.map(l=>`<div class="output">${esc(l)||'<br>'}</div>`).join('')}
    ${!r?`<form class="bar command" id="command"><span>${prompt}</span><input autocomplete="off" name="text" aria-label="终端输入" placeholder="${ssh||name==='PowerShell'?'试试 pwd 或 ls':'输入消息'}" ${locked()}></form>`:''}
  </div>
  ${s?.uncertain?`<div class="ask bar">终止结果待核实，标签已保留。${btn('verify','重新核实','refresh-cw','border')}</div>`:''}
  ${r&&!r.end?`<div class="ask"><div class="bar"><b>${r.status}</b>${space}${btn('stop:'+s.id,'停止','square','',locked())}</div>
    ${!r.answer?`<form id="reply" class="bar"><input required id="answer" aria-label="回答" name="text" value="本周用户可见的改动" ${locked()}><button class="primary" ${locked()}>发送回答</button></form>`:btn('finish','查看执行结果','check','primary',locked())}</div>`:
    r?`<div class="ask bar">${tag(r.status,'good')}${space}${btn('task:'+r.task,'返回任务查看记录','arrow-up-right','border')}</div>`:''}
  </section>`
}
function sshPage(){
  const m=state.sshMode
  return `<aside class="sidecol"><div class="bar"><h1>远程连接</h1>${space}${ic('server')}</div><h3>最近</h3>
    ${btn('sshInfo',`<span>172.16.105.8<small>${state.ssh?'Shell 1 · 已连接':'已断开'}</small></span>`,'monitor','line on')}<h3>主机目录</h3>${btn('sshInfo','产品组 · atelier','folder','fill')}</aside>
    <div class="desk">
    <header class="bar strip sshbar">${tool('side','主机目录','panel-left')}<span class="dot ${state.ssh?'':'off'}"></span>
    ${btn('sshInfo','172.16.105.8','', 'host')}<small class="path">ops · 22</small>${space}
    <div class="seg" role="group" aria-label="连接视图">${['Shell','并排','SFTP'].map(k=>btn('sshMode:'+k,k,'',m===k?'sel':'',!state.ssh?'disabled':'')).join('')}</div>
    ${tool('sshInfo','连接信息','info')}${tool('connect',state.ssh?'断开连接':'重新连接',state.ssh?'unplug':'refresh-cw')}</header>
    ${state.ssh?`<div class="desk-body">${m!=='SFTP'?`<div class="terminal-col"><div class="bar sessionbar">${ic('terminal')} Shell 1 ${space}${tool('clear','清空终端输出','rotate-ccw')}${tool('sshMode:'+(m==='并排'?'Shell':'并排'),'切换文件面板','panel-right-open')}</div>${terminal(null,true)}</div>`:''}${m!=='Shell'?rightPanel(true):''}</div>`:`<div class="blank"><div><h2>连接已断开</h2>${btn('connect','重新连接','refresh-cw','primary')}</div></div>`}</div>`
}
function rightPanel(ssh){
  const full=ssh&&state.sshMode==='SFTP'
  const tab=ssh?'SFTP':state.draw
  let files=ssh?(state.filesDir?['README.md','部署记录.md']:['backups/','projects/','public/','scripts/','README.md',...state.files]):['Archives/','Tasks/','日记/','欢迎使用 HUHU.md','工作台设计.md']
  if(tab==='变更')files=['工作台设计.md','Tasks/整理反馈.md','日记/12月16日.md']
  if(tab==='历史')files=['整理工作台体验报告','复查发布说明','检查终端布局']
  const width=ssh?state.sshWidth:state.width
  return `<aside class="toolbox ${full?'full':''}" style="--width:${width}px" aria-label="工作区工具">
  ${full?'':`<div class="resize" role="separator" aria-orientation="vertical" aria-label="调节抽屉宽度" tabindex="0" aria-valuemin="220" aria-valuemax="560" aria-valuenow="${width}"></div>`}
  <div class="bar tooltabs">${ssh?`<b>文件 · SFTP</b>${space}${tool('sshFolder','新建文件夹','folder-plus','',locked())}`:['文件','变更','历史'].map((k,i)=>btn('tools:'+k,k,['folder','git-branch','history'][i],tab===k?'on':'',`aria-pressed="${tab===k}"`)).join('')}${space}${tool(ssh?'sshMode:Shell':'drawer','收起工具','x')}</div>
  <div class="scroll">
  <div class="bar grouphead">${ssh?tool('sshUp','上级目录','arrow-up','',state.filesDir?'':'disabled')+`/home/ops/${esc(state.filesDir)}`:tab==='变更'?`${ic('git-branch')} main ${space} 未提交 ${tag('3')}`:tab==='历史'?'当前目录 · 最近会话':'工作区文件'}</div>
  ${files.map((f,i)=>btn('pick:'+encodeURIComponent(f),`<span class="cut">${esc(f)}${tab==='历史'?`<small>${['Pi','Codex','Claude Code'][i]} · 12月16日 1${3-i}:08</small>`:''}</span>${space}${tab==='变更'?`<small class="${i===1?'success':'colored'}">${i===1?'A':'M'}</small>`:ssh?`<small>12月${15-i%5}日 10:30</small>`:''}`,f.endsWith('/')?'folder':tab==='历史'?'history':'file-text','entry '+(state.picked===f?'on':''))).join('')}
  ${state.picked?`<div class="preview"><div class="bar"><b class="cut">${esc(state.picked)}</b>${space}${tool('unpick','关闭文件预览','x')}</div>
    ${tab==='变更'?'<pre class="minus">− 旧的整理步骤</pre><pre class="plus">+ 直接创建笔记</pre>':tab==='历史'?'<p>已完成对照检查，更新说明已整理。</p><small>历史只读 · 12月16日</small>':state.picked.endsWith('/')?'<p>目录内有 2 个文档</p><p>走查记录.md<br>使用说明.md</p>':'<p>本周更新记录</p><small>工作台 · 12月16日</small><p>调整了工作区布局和快捷操作位置。</p>'}</div>`:''}
  </div></aside>`
}
Object.assign(actions,{
  machines:machineList,removeMachine,end:endSession,
  session(_,k){if(!state.sessions.some(s=>s.id===+k))return flash('会话已结束');state.active=+k;state.picked=null;go('cli','.session.on button')},
  tools(_,k){state.draw=k;state.picked=null;render(`[data-do="tools:${k}"]`)},
  drawer(){state.draw=state.draw?null:'文件';state.picked=null;render('[data-do=drawer]')},
  pick(_,k){const name=decodeURIComponent(k);if(page==='ssh'&&name.endsWith('/')){state.filesDir=name;state.picked=null}else state.picked=name;render()},
  unpick(){state.picked=null;render()},
  newSession(){dialog('新建会话',`<label>在 ${esc(active()?.dir||'Vault')} 打开<select name="provider">${opts(['PowerShell',...Object.keys(providers)])}</select></label>`,d=>{
    const s=session(keyId(),d.provider,active()?.dir)
    state.sessions.push(s);actions.session(null,s.id)
  },'打开会话')},
  verify(){active().uncertain=false;render();flash('核实后会话仍运行，请再次关闭')},
  stop(_,k){let s=state.sessions.find(v=>v.id===+k);if(!s)return;settle(s,'已停止执行，任务仍待处理。');render();flash('已停止执行')},
  finish(){settle(active());render()},
  sshMode(_,m){state.sshMode=m;state.picked=null;render()},
  sshInfo(el){popup(el,'options','连接信息',`<h2>atelier　${tag(state.ssh?'已连接':'已断开')}</h2><p>ops@172.16.105.8:22</p><small>直连 · 1 个终端 · 0 条隧道</small>${btn('connect',state.ssh?'断开连接':'重新连接','power','fill')}`)},
  connect(){state.ssh=!state.ssh;state.picked=null;render()},
  clear(){state.logs=[];render()},
  sshUp(){state.filesDir='';state.picked=null;render()},
  sshFolder(){dialog('新建文件夹','<label>名称<input name="name" required></label>',d=>{if(/[\\/]/.test(d.name)||!d.name.trim())return '请输入有效名称';state.filesDir='';state.files.unshift(d.name+'/');render()},'新建')}
})
