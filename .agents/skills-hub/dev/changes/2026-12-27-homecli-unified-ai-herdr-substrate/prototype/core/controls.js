'use strict'
const sheet=$('sheet')
let trigger='', onSubmit, dragTab=null, resizeJob, pointer=null
const field=(name,id,value,placeholder='',required=true)=>`<label>${name}<input name="${id}" value="${esc(value)}" placeholder="${esc(placeholder)}" ${required?'required':''} maxlength="100"></label>`
const selectField=(label,id,items,value)=>`<label>${esc(label)}<select name="${id}">${items.map(([k,v])=>`<option value="${k}" ${String(value)===String(k)?'selected':''}>${esc(v)}</option>`).join('')}</select></label>`
const row=(key,svg,title,tail='',disabled=false)=>B(key,I(svg)+elide(title)+(tail?`<small>${esc(tail)}</small>`:''),'menuRow','',disabled?'disabled':'')
function hide(restore=false){
 if(!sheet.open)return
 sheet.close();sheet.replaceChildren();onSubmit=null
 if(restore)focusAction(trigger)
}
function modal(title,body,{button,apply,cls='',anchor,danger=false}={}){
 const el=anchor||document.activeElement
 if(!sheet.open)trigger=el.dataset?.act||trigger
 sheet.className=cls+(anchor?' pop':'')
 sheet.removeAttribute('style')
 sheet.innerHTML=`<form id="form">
 <div class="modalTop"><h2 id="sheet-title">${esc(title)}</h2>${ic('dismiss','X','关闭弹窗')}</div>
 ${body}<div role="alert" id="error"></div>
 ${button?`<div class="dialogActions">${B('dismiss','取消','bordered')}<button class="${danger?'red':'fill'}">${esc(button)}</button></div>`:''}</form>`
 onSubmit=apply
 if(!sheet.open)sheet.showModal()
 sheet.scrollTop=0
 if(anchor&&!compact.matches){
  const r=anchor.getBoundingClientRect()
  sheet.style.left=Math.max(8,Math.min(innerWidth-sheet.offsetWidth-8,r.left))+'px'
  sheet.style.top=Math.max(8,Math.min(innerHeight-sheet.offsetHeight-8,r.bottom+5))+'px'
 }
 const elFocus=sheet.querySelector('input,select,.menuRow:enabled,[autofocus]')||sheet.querySelector('button')
 elFocus?.focus({preventScroll:true})
}
sheet.addEventListener('cancel',e=>{e.preventDefault();hide(true)})
sheet.addEventListener('click',e=>{if(e.target===sheet){const r=sheet.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)hide(true)}})
sheet.addEventListener('submit',e=>{
 e.preventDefault()
 if(!onSubmit)return
 const err=onSubmit(Object.fromEntries(new FormData(e.target)))
 if(err){$('error').textContent=err;return}
 hide();redraw(focusRequest||trigger);focusRequest=''
})
function confirmAction(title,body,button,apply,danger=false){
 modal(title,body,{button,apply,danger})
}
function showSpace(index){
 selected=+index;folded.delete(selected)
 if(hostFilter!==-1&&here().host!==hostFilter)hostFilter=-1
 landing=null;zoom=false
 if(compact.matches)navOpen=false
}
function reveal(n){
 const t=owner(n)
 if(!t)return false
 if(room(n).tool&&(room(n).tool==='history'||$('work').clientWidth-room(n).width<640))room(n).tool=''
 const retained=zoom&&selected===n.space&&activeTab()===t
 showSpace(n.space);zoom=retained
 const s=here()
 s.recent=[...s.recent.filter(id=>id!==t.id),t.id]
 s.active=t.id;t.focus=n.id;n.unread=false
 focusRequest='focus:'+n.id
 return true
}
function addTab(n){
 const t=tab(nextTab++,n.name,n.id)
 room(n).tabs.push(t)
 reveal(n)
}
function chooseTab(id){
 const t=here().tabs.find(t=>t.id===+id)
 if(!t)return
 reveal(find(t.focus));focusRequest='select:'+id
}
function launchLine(app,space=here(),model=''){
 const executable=app==='shell'?'':' -- '+app+(model?' --model '+model:'')
 return 'hc run --bg --json '+(space.host?'--on build ':'')+'--cwd "'+space.path+'"'+executable
}
function start(app,name='',model=''){
 const s=here(),m=host(s)
 if(model&&!/^[\w.:/-]+$/.test(model))return '模型名称含有无效字符。'
 if(!m.online||app!=='shell'&&!m.programs.includes(app))return '目标机没有可用程序，请重新核对。'
 const target=landing,t=activeTab()
 if(target&&(!t||!leafs(t.root).includes(target.replace)))return '原分栏已关闭。'
 if(nextId===42)nextId++
 const id=nextId++
 const n=create(id,selected,app,name.trim()||providers[app]+' '+id,app==='shell'?'unknown':'idle',
 {model})
 record(n,'创建 · 已回读 '+addr(n),launchLine(app,s,model))
 if(target){
   t.root=transplant(t.root,target.replace,split(target.replace,n.id,target.axis,50))
   reveal(n)
 }else addTab(n)
 record(n,'旁观 · 不发送输入或尺寸','hc attach --observe '+addr(n))
 announce('已打开 '+n.name+' · '+addr(n))
}
function newMenu(anchor){
 modal('新建会话',`<div class="path">${host(here()).name} / ${esc(here().name)} / ${esc(here().branch)}</div>${choices()}
 <div class="rule"></div>${row('custom','SlidersHorizontal','指定名称与启动参数')+row('addSpace','FolderPlus','打开工作区')+row('newBranch','GitBranch','新建检出')+row('checkout','FolderOpen','打开已有检出')}`,{anchor,cls:'picker'})
}
function custom(){
 const opts=[...host(here()).programs,'shell'].map(k=>[k,providers[k]])
 modal('启动预览',`<div class="path">${esc(here().path)}</div>
 ${selectField('CLI','app',opts,opts[0][0])}${field('会话名','name','','默认使用程序名',false)}
 <label>模型参数<input name="model" maxlength="60" placeholder="使用 CLI 默认设置"></label><pre id="command"></pre>
 <small>只创建一个会话。初始指令由你接管后再发。</small>`,{button:'启动',apply:v=>start(v.app,v.name,v.model||'')})
 const form=$('form')
 function update(){
  const a=form.elements.app.value,m=form.elements.model
  m.disabled=!['claude','codex','pi'].includes(a)
  if(m.disabled)m.value=''
  $('command').textContent=launchLine(a,here(),m.value)
 }
 form.oninput=update;update()
}
function openTerminal(n){
 if(reveal(n))return
 const online=host(room(n)).online
 if(n.state==='asleep'){
  if(!online){announce('目标机已离线');return}
  n.state='idle';record(n,'唤醒 · 核对原会话','hc get '+addr(n))
 }
 n.owned=false
 addTab(n)
 if(n.state!=='ended'&&online)record(n,'打开已有终端 · 旁观','hc attach --observe '+addr(n))
}
function commandLog(n){
 const items=n?events.filter(v=>v.id===n.id):events
 modal('Core 调用记录',`<p class="quietText">操作与调用示意 · 不执行命令。标签、排序和分栏是前端布局。</p>
 ${n?`<div class="inline">${logo(n.app)}${esc(n.name)} · ${addr(n)} ${mark(n)}</div>`:''}
 ${items.map(ev=>`<div class="event"><div class="inline"><b>${esc(ev.kind)}</b><small>${esc(ev.who)}</small></div><code>${esc(ev.line)}</code></div>`).join('')||'<p>当前没有操作记录。</p>'}
 ${n?B('log','全部终端','bordered'):''}`,{cls:'journal'})
}
function newSpace(base){
 const s=base||here()
 modal(base?'新建检出':'打开工作区',`${base?`<b>${esc(s.name)} · ${host(s).name}</b>`:
 selectField('机器','machine',machines.map((m,i)=>[i,m.name]),s.host)+field('项目名称','title','','例如，结算服务')}
 ${field('目标机目录','path',base?s.path+'-test':'',s.host?'/srv/project':'D:/Projects/example')}
 ${field('分支','branch',base?'test/refund':'main')}
 <small>仅读取示例字段，不访问本机目录或创建 Git 文件。</small>`,
 {button:base?'新建检出':'打开',apply:v=>{
 const machine=base?s.host:+v.machine, path=v.path.trim().replaceAll('\\','/').replace(/\/$/,'')
 if(!machines[machine].online)return '目标机离线，请先重连。'
 if(!(machine?/^\/[^/]/:/^[A-Za-z]:\//).test(path)||path.includes('"'))return '请填写目标机上的完整目录。'
 if(!v.branch.trim()||(!base&&!v.title.trim()))return '项目名称和分支不能为空。'
 if(locations.some(x=>x.path.toLowerCase()===path.toLowerCase()&&x.host===machine))return '该目录已经打开。'
 if(base&&locations.some(x=>x.host===s.host&&x.group===s.group&&x.branch===v.branch.trim()))return '这个分支已经有检出。'
 const id=locations.length
 locations.push({name:base?s.name:v.title.trim(),group:base?s.group:'project-'+id,code:base?s.code:v.title.trim().slice(0,1),color:base?s.color:'blue',path,host:machine,branch:v.branch.trim(),tabs:[],recent:[],tool:'',width:310})
 showSpace(id);byState=false;focusRequest='new';announce('已打开 '+here().name)
 }})
}
function chooseSpaces(checkouts=false,base=here()){
 const items=locations.map((s,i)=>!checkouts||s.group===base.group&&s.host===base.host?
 row('space:'+i,'GitBranch',s.name+' / '+s.branch,host(s).name+(s===here()?' · 当前':'')):'').join('')
 modal(checkouts?'切换检出':'工作区',items+'<div class="rule"></div>'+
 (checkouts?row('repoBranch:'+locations.indexOf(base),'GitBranch','新建检出'):row('addSpace','FolderPlus','打开工作区')))
}
function palette(){
 const options=[
 ['new','Plus','新建会话'],['addSpace','FolderPlus','打开工作区'],['newBranch','GitBranch','新建检出'],
 ['tool:files','Folder','切换文件'],['tool:changes','GitPullRequest','查看变更'],['tool:history','History','会话历史'],['log','Activity','Core 调用记录']]
 const n=focused()
 if(n)options.push(['split:'+n.id+':right','Columns2','向右分栏'],['split:'+n.id+':down','Rows2','向下分栏'],['rename:'+activeTab().id,'Pencil','重命名标签'])
 let candidates=[...terminal.values()].filter(n=>n.state!=='ended')
 modal('查找会话或命令',`<input id="search" aria-label="搜索" placeholder="输入名称、地址、分支或命令…" autocomplete="off"><div id="hits"></div>`,{cls:'palette'})
 let cursor=0
 const show=()=>{
  const term=$('search').value.trim().toLowerCase()
  const sessions=candidates.filter(n=>[n.name,providers[n.app],addr(n),room(n).name,room(n).branch,host(room(n)).name].join(' ').toLowerCase().includes(term))
  const cmds=options.filter(x=>x[2].toLowerCase().includes(term))
  $('hits').innerHTML=(sessions.length?'<div class="caption">会话</div>':'')+sessions.map(n=>B('pick:'+n.id,logo(n.app)+elide(n.name)+`<small>${esc(room(n).branch)} · ${addr(n)}</small>`,'menuRow')).join('')+
  (cmds.length?'<div class="caption">命令</div>':'')+cmds.map(v=>row(...v)).join('')||'<p>没有匹配结果。</p>'
  cursor=0;highlight(0)
 }
 const highlight=d=>{
  const buttons=$('hits').querySelectorAll('button')
  if(!buttons.length)return
  cursor=(cursor+d+buttons.length)%buttons.length
  buttons.forEach((el,i)=>el.classList.toggle('on',i===cursor))
  buttons[cursor].scrollIntoView({block:'nearest'})
 }
 $('search').oninput=show
 $('search').onkeydown=e=>{
  if(e.isComposing)return
  if(['Enter','ArrowUp','ArrowDown'].includes(e.key)){
   e.preventDefault();e.stopPropagation()
   if(e.key==='Enter')$('hits').querySelector('button.on')?.click()
   else highlight(e.key==='ArrowDown'?1:-1)
  }
 }
 show()
}
function paneMenu(n,el){
 const t=owner(n),multi=leafs(t.root).length>1,blocked=n.external||n.bound||n.state==='ended'||!host(room(n)).online
 modal(n.name,
 row('split:'+n.id+':right','Columns2','向右分栏','Ctrl ⇧ O')+row('split:'+n.id+':down','Rows2','向下分栏','Ctrl ⇧ E')+
 (multi?row('zoom:'+n.id,'Maximize2',zoom?'还原分栏':'放大分栏','Ctrl ⇧ Z')+row('swap:'+n.id,'ArrowLeftRight','交换相邻窗格')+row('detach:'+n.id,'SquareArrowOutUpRight','移到新标签'):'')+
 row('log:'+n.id,'Activity','查看调用记录',addr(n))+
 '<div class="rule"></div>'+row('interrupt:'+n.id,'Square','中断当前轮','',!writable(n)||n.state!=='working')+
 row('sleep:'+n.id,'Moon','休眠会话','',!writable(n)||n.state==='working')+row('scene:'+n.id,'SlidersHorizontal','模拟状态','',blocked||!!n.pending)+
 row('close:'+n.id,'X','关闭窗格')+
 (n.state==='ended'?'':row('terminate:'+n.id,'SquareTerminal','结束进程…',stopReason(n),!!stopReason(n))),{anchor:el,cls:'picker'})
}
function tabMenu(id,el){
 const s=here(),t=s.tabs.find(t=>t.id===+id)||activeTab()
 modal('标签与排列',s.tabs.map(tab=>row('select:'+tab.id,'PanelTop',tab.title,tab===activeTab()?'当前':'' )).join('')+
 (t?'<div class="rule"></div>'+row('rename:'+t.id,'Pencil','重命名 · '+t.title,'F2')+row('moveTab:'+t.id+':left','ArrowLeft','向左移动','',t===s.tabs[0])+row('moveTab:'+t.id+':right','ArrowRight','向右移动','',t===s.tabs.at(-1))+row('closeTab:'+t.id,'X','关闭标签'):'')+row('new','Plus','新建会话'),{anchor:el,cls:'picker'})
}
function rearrange(id,index){
 const s=here(),from=s.tabs.findIndex(t=>t.id===+id)
 if(from<0||index<0||index>=s.tabs.length)return
 s.tabs.splice(index,0,s.tabs.splice(from,1)[0])
 focusRequest='select:'+id
}
function removePane(n){
 const s=room(n),t=owner(n)
 if(!t)return
 const list=leafs(t.root),idx=list.indexOf(n.id)
 const next=transplant(t.root,n.id,null)
 if(next!==null){t.root=next;if(t.focus===n.id)t.focus=list[idx+1]??list[idx-1]}
 else{
 const pos=s.tabs.indexOf(t);s.tabs.splice(pos,1)
 s.recent=s.recent.filter(id=>s.tabs.some(tab=>tab.id===id))
 if(s.active===t.id)s.active=s.recent.at(-1)??(s.tabs[pos]||s.tabs[pos-1])?.id
 }
 if(s.active!==t.id&&landing&&list.includes(landing.replace))landing=null
 if(!activeTab(s)||leafs(activeTab(s).root).length===1)zoom=false
}
function closeView(t,single,keyboard=false){
 if(!t)return
 const active=activeTab()===t
 const ids=single?[single.id]:leafs(t.root)
 // 一次关闭当前范围，不销毁终端，也不要求控制其他端。
 if(active){landing=null;zoom=false}
 clearTimeout(noticeTimer);$('live').textContent=''
 for(const id of ids){
  const item=find(id)
  if(item.owned)record(item,'随视图归还输入权','释放当前 attach · 进程保留')
  item.owned=false
  removePane(item)
 }
 const next=activeTab()
 if(keyboard&&next)focusRequest='select:'+next.id
 else if(here().tool&&$('work').clientWidth-here().width<640)focusRequest='noTool'
 else focusRequest=next?'focus:'+next.focus:'start:shell'
}
function stopReason(n){
 if(n.state==='ended')return '已退出'
 if(n.external||n.bound)return '无终止权限'
 if(n.other)return '另一端控制中'
 if(n.pending||!host(room(n)).online)return '等待核对'
 if([...terminal.values()].some(x=>x.parent===n.id&&x.state!=='ended'))return '后代影响待核对'
 return ''
}
function endProcess(n){
 if(!owner(n)||stopReason(n))return
 const target=addr(n)
 modal('结束进程？',`<div class="closeRow">${logo(n.app)}${elide(n.name)}<code>${esc(target)}</code>${mark(n)}</div>
 <p>将结束${host(room(n)).name}上的这个进程。退出后只能从会话历史查看最后的输出。</p>`,{
  button:'结束进程',danger:true,apply:()=>{
   if(!owner(n)||target!==addr(n)||stopReason(n))return '当前状态发生变化，请重新核对。'
   closeView(owner(n),n);n.state='ended'
   record(n,'结束进程','hc kill '+target)
   record(n,'已回读退出状态','hc get '+target+' → finished')
   announce(target+' 已退出')
  }
 })
}

function scenario(n){
 const opts=['本轮结束','需要回答','等待权限','需要登录','手机接管','已提交但回执丢失','确认未提交','本轮出错','别处已答复','已完成登录']
 modal('模拟外部事件',selectField('切换 '+n.name+' 的样本','scenario',opts.map((v,i)=>[i,v]),0)+'<small>本地走查，不改变真实终端。</small>',{button:'应用',apply:v=>{
 const i=+v.scenario
 if(i===8&&!['question','permission'].includes(n.state))return '当前没有可答复的选项。'
 if(i===9&&n.state!=='auth')return '当前无需登录。'
 n.owned=false;n.other=false;n.choice=0
 if(i<4||i===7){n.state=['done','question','permission','auth',null,null,null,'error'][i];n.unread=n.state==='done'
 n.request=['','退款按下单日还是到账日计算？','pnpm exec vitest run test/refund.test.ts','请到原终端完成登录'][i]
 if(i===0)n.feed.push('本轮已结束 · 进程仍在线。')}
 else if(i===4)n.other=true
 else if(i===8||i===9){
  n.feed.push(i===8?'另一端已答复，原选项已关闭。':'已完成登录。')
  n.state=i===8?'working':'idle'
 }
 else{
 n.draft=n.draft||'保留原始记录'
 n.pending={text:n.draft,key:'send-'+nextReceipt++,accepted:i===5}
 record(n,'等待投递核对',n.pending.key+' · 未获回执')
 }
 announce(needs(n)?n.name+' · '+stateNames[n.state]:'状态已更新')
 }})
}
function submitLine(n){
 if(!writable(n)||!n.owned||!n.draft.trim())return
 n.sent.push(n.draft);n.feed.push((n.app==='shell'?'PS '+room(n).path+'> ':'› ')+n.draft);n.draft='';n.cursor=0;n.turn++;n.state=n.app==='shell'?'unknown':'working';n.unread=false
 record(n,'发送 · 已收到回执','hc send '+addr(n)+' <本次指令> · send-'+nextReceipt++)
 n.historyOffset=0
}
function verify(n){
 if(!n.pending||!host(room(n)).online)return
 const p=n.pending
 if(p.accepted){n.sent.push(p.text);n.feed.push('› '+p.text);n.draft='';n.cursor=0;n.state='working';n.turn++}else n.cursor=Array.from(n.draft).length
 const result=p.accepted?'已提交，没有重发':'未提交，草稿保留'
 record(n,'按原意图核对',p.key+' · '+result);n.pending=null;announce(result)
}
function connect(i){
 const m=machines[i];m.online=!m.online
 for(const n of terminal.values())if(room(n).host===+i){
 n.owned=false;n.other=false;n.choice=0
 if(m.online&&n.state!=='ended')record(n,'重新核对快照与原地址','hc get '+addr(n))
 }
 landing=null;announce(m.online?'已重新核对，请重新申请输入权':'已断线，保留草稿与最后画面')
}
function settings(){
 modal('工作台设置',selectField('外观','theme',['Claude','Apple','Notion','Vercel'].map(x=>[x.toLowerCase(),x]),platform.theme)+
 selectField('明暗','mode',[['light','浅色'],['dark','深色']],platform.mode)+
 selectField('界面密度','density',[['normal','标准'],['compact','紧凑'],['touch','触控']],platform.density||'normal')+
 selectField('动效','motion',[['auto','跟随系统'],['reduce','减弱动效']],platform.motion||'auto')+
 '<div class="rule"></div>'+row('reset','RotateCcw','重置演示')+'<small>仅在此页面内保存。刷新恢复初始样本。</small>',{button:'应用',apply:v=>{Object.assign(platform,v)}})
}
function act(command,el){
 const [op,a,b,c]=command.split(':'), n=find(a),s=here(),t=activeTab()
 const wasOpen=sheet.open
 if(op==='dismiss'){hide(true);return}
 if(wasOpen)hide()
 focusRequest=''
 switch(op){
 case 'nav':navOpen=!navOpen;focusRequest=navOpen?'palette':'nav';break
 case 'theme':platform.mode=platform.mode==='dark'?'light':'dark';break
 case 'settings':settings();return
 case 'reset':confirmAction('重置工作台？','本页示例、布局和未发送草稿都会清空。','重置',()=>{location.reload()});return
 case 'host':modal('筛选机器',row('filter:-1','Monitor','全部机器')+machines.map((m,i)=>row('filter:'+i,i?'Server':'Monitor',m.name,m.online?'在线':'离线')).join(''),{anchor:el});return
 case 'filter':hostFilter=+a;break
 case 'machine':modal(machines[a].name,row('connect:'+a,'RefreshCw',machines[a].online?'模拟断线':'重连并核对')+row('filter:'+a,'ListFilter','只看这台机器'));return
 case 'connect':connect(a);break
 case 'sort':byState=!!+a;break
 case 'fold':folded.has(+a)?folded.delete(+a):folded.add(+a);break
 case 'space':showSpace(a);break
 case 'repo':chooseSpaces(true,locations[+a]);return
 case 'workspaces':case 'checkout':chooseSpaces(op==='checkout');return
 case 'addSpace':newSpace();return
 case 'newBranch':case 'repoBranch':newSpace(locations[+a]||s);return
 case 'palette':palette();return
 case 'alerts':modal('需要你处理',allAlerts().map(n=>B('urgent:'+n.id,logo(n.app)+elide(n.name)+mark(n),'menuRow')).join('')||'<p>没有待处理的请求。</p>');return
 case 'newAt':showSpace(a);redraw();newMenu(findButton('newAt:'+a)||findButton('new'));return
 case 'new':if(landing){landing=null;redraw()}
 newMenu(el?.isConnected&&el.dataset.act==='new'?el:findButton('new',$('work')));return
 case 'custom':custom();return
 case 'start':{const why=start(a);if(why)announce(why);break}
 case 'tabmenu':tabMenu(a,el);return
 case 'moveTab':rearrange(a,s.tabs.findIndex(x=>x.id===+a)+(b==='left'?-1:1));break
 case 'rename':{
 const target=s.tabs.find(t=>t.id===+a)
 if(!target)return
 modal('重命名标签',field('标签名称','title',target.title),{button:'保存',apply:v=>{
 if(!v.title.trim())return '请输入标签名'
 target.title=v.title.trim();focusRequest='select:'+a
 }})
 sheet.querySelector('input').select();return}
 case 'select':if(+a===s.active&&!landing){focusAction('select:'+a);return}chooseTab(a);break
 case 'pick':case 'urgent':case 'archive':openTerminal(n);break
 case 'focus':reveal(n);break
 case 'menu':paneMenu(n,el);return
 case 'log':commandLog(n);return
 case 'tool':s.tool=s.tool===a?'':a;s.file=0;if(compact.matches)navOpen=false;focusRequest=s.tool?'noTool':'tool:'+a;break
 case 'noTool':focusRequest='tool:'+s.tool;s.tool='';break
 case 'file':s.file=+a;break
 case 'split':
 if(!n||!host(s).online){announce('请先连接目标机');return}
 if(leafs(t.root).length>=4){announce('样本每个标签最多显示 4 个窗格');return}
 t.focus=n.id;landing={replace:n.id,axis:b};zoom=false;s.tool='';focusRequest='start:shell';break
 case 'insert':{
 if(!reattachable(n)||!leafs(t.root).includes(landing.replace))return
 const pending=landing
 if(owner(n))removePane(n)
 else record(n,'旁观 · 复用已有终端','hc attach --observe '+addr(n))
 t.root=transplant(t.root,pending.replace,split(pending.replace,n.id,pending.axis,50))
 reveal(n);break}
 case 'abort':if(!landing)return;focusRequest='focus:'+landing.replace;landing=null;break
 case 'zoom':landing=null;t.focus=n.id;zoom=!zoom;focusRequest='zoom:'+a;break
 case 'swap':{
 const ids=leafs(t.root),other=ids[(ids.indexOf(n.id)+1)%ids.length]
 t.root=transplant(transplant(transplant(t.root,n.id,-2),other,n.id),-2,other)
 t.focus=n.id;focusRequest='focus:'+a;break}
 case 'detach':removePane(n);addTab(n);break
 case 'close':closeView(owner(n),n);break
 case 'closeTab':closeView(s.tabs.find(x=>x.id===+a),null,el?.classList.contains('tabName'));break
 case 'terminate':endProcess(n);return
 case 'take':
 if(!canTake(n))return
 n.owned=!n.owned;reveal(n)
 record(n,n.owned?'接管输入':'归还输入权',n.owned?'hc attach '+addr(n):'hc attach --observe '+addr(n))
 break
 case 'verify':verify(n);break
 case 'scene':scenario(n);return
 case 'return':
 if(!n.other)return
 n.other=false;n.owned=false;reveal(n);announce('已归还尺寸控制，当前只读');break
 case 'interrupt':if(!writable(n))return
 if(!n.owned){announce('请先接管输入，再中断当前轮');return}
 n.owned=false;n.state='idle';record(n,'中断当前轮','hc interrupt '+addr(n));n.feed.push('已中断本轮，会话仍在线。');break
 case 'sleep':if(!writable(n)||n.state==='working')return
 removePane(n);n.state='asleep';n.owned=false;announce('已休眠，可从侧栏唤醒');break
 default:return
 }
 redraw(focusRequest||(wasOpen?trigger:''))
 if(op==='nav'&&navOpen)findButton('palette',$('nav'))?.focus()
 if(op==='sort'&&!reduced.matches&&platform.motion!=='reduce'){
 const plate=document.querySelector('.seg i')
 plate?.animate([{transform:'translateX('+(byState?0:100)+'%)'},{transform:'translateX(50%) scaleX(1.06)'},{transform:'translateX('+(byState?100:0)+'%)'}],{duration:170,easing:'ease-in-out'})
 }
}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-act]')
 if(b&&!b.disabled){act(b.dataset.act,b);return}
 const pane=e.target.closest('[data-pane]')
 if(pane&&!landing&&focused()?.id!==+pane.dataset.pane){
 const n=find(pane.dataset.pane);activeTab().focus=n.id;n.unread=false
 document.querySelectorAll('.pane').forEach(el=>el.classList.toggle('focused',el===pane))
 const pos=$('navList').scrollTop;$('nav').innerHTML=navHtml();$('navList').scrollTop=pos
 $('foot').innerHTML=footer()
 const tabIcon=document.querySelector('.deskTab.current .tabName :is(img,svg)')
 if(tabIcon)tabIcon.outerHTML=logo(n.app,14)
 }
})
// Orca SortableTab 在 auxclick 才移除标签，按下时不切换焦点。
for(const type of ['mousedown','mouseup','auxclick'])document.addEventListener(type,e=>{
 const item=e.target.closest('[data-tab]')
 if(!item||e.button!==1||sheet.open)return
 e.preventDefault()
 if(type==='auxclick')act('closeTab:'+item.dataset.tab,item)
})
document.addEventListener('dblclick',e=>{
 const b=e.target.closest('.tabName')
 if(b)act('rename:'+b.closest('[data-tab]').dataset.tab,b)
})
document.addEventListener('contextmenu',e=>{
 const el=e.target.closest('[data-tab],.pane .paneHead')
 if(!el||sheet.open)return
 e.preventDefault()
 if(el.dataset.tab)tabMenu(el.dataset.tab,el);else paneMenu(find(el.closest('[data-pane]').dataset.pane),el)
})
document.addEventListener('dragstart',e=>{
 const item=e.target.closest('[data-tab]')
 if(item){dragTab=item.dataset.tab;e.dataTransfer.setData('text/plain',dragTab)}
})
document.addEventListener('dragover',e=>{if(dragTab&&e.target.closest('[data-tab]'))e.preventDefault()})
document.addEventListener('drop',e=>{
 const item=e.target.closest('[data-tab]')
 if(!dragTab||!item)return
 e.preventDefault();rearrange(dragTab,here().tabs.findIndex(t=>t.id===+item.dataset.tab))
 dragTab=null;redraw(focusRequest)
})
document.addEventListener('dragend',()=>{dragTab=null})
function resize(el,value){
 const kind=el.dataset.divider,limit=(min,max)=>Math.round(Math.max(min,Math.min(max,value)))
 if(kind==='sidebar'){
 sidebarPx=limit(228,400);$('desk').style.setProperty('--left',sidebarPx+'px');el.setAttribute('aria-valuenow',sidebarPx)
 }else if(kind==='tools'){
 here().width=limit(220,560);el.parentElement.style.setProperty('--panelWidth',here().width+'px');el.setAttribute('aria-valuenow',here().width)
 }else{
 const target=getSplit(activeTab().root,kind)
 if(!target)return
 target.ratio=limit(25,75);el.parentElement.style.setProperty('--share',target.ratio+'%');el.setAttribute('aria-valuenow',target.ratio)
 }
}
document.addEventListener('pointerdown',e=>{
 const el=e.target.closest('[data-divider]')
 if(!el||e.button!==0)return
 pointer={el,id:e.pointerId,rect:el.parentElement.getBoundingClientRect()}
 el.setPointerCapture(e.pointerId)
})
document.addEventListener('pointermove',e=>{
 if(!pointer||e.pointerId!==pointer.id)return
 const {el,rect:r}=pointer,kind=el.dataset.divider
 resize(el,kind==='tools'?r.right-e.clientX:kind==='sidebar'?e.clientX:
 el.parentElement.classList.contains('right')?100*(e.clientX-r.left)/r.width:100*(e.clientY-r.top)/r.height)
})
function finishResize(e){
 if(!pointer||pointer.id!==e.pointerId)return
 const key=pointer.el.dataset.divider;pointer=null
 if(isNaN(+key))redraw()
}
for(const type of ['pointerup','pointercancel','lostpointercapture'])document.addEventListener(type,finishResize)
function cycle(list,el,key){
 if(!list.length)return
 const i=list.indexOf(el)
 const j=key==='Home'?0:key==='End'?list.length-1:(i+list.length+(['ArrowLeft','ArrowUp'].includes(key)?-1:1))%list.length
 list[j].focus()
}
document.addEventListener('keydown',e=>{
 if(e.isComposing||e.keyCode===229)return
 const k=e.key,el=e.target,editing=el.closest('textarea,input,select,[contenteditable]')
 const invoke=id=>{e.preventDefault();act(id,el)}
 if(sheet.open){
 if(editing)return
 if(sheet.classList.contains('picker')&&/^[1-9tT]$/.test(k)){
 const app=k.toLowerCase()==='t'?'shell':host(here()).programs[+k-1]
 if(app&&sheet.querySelector('[data-act="start:'+app+'"]'))invoke('start:'+app)
 }
 if(['ArrowDown','ArrowUp','Home','End'].includes(k)){e.preventDefault();cycle([...sheet.querySelectorAll('.menuRow:enabled')],el,k)}
 return
 }
 if(editing||el.closest('[data-term]'))return
 if(k==='Escape'){
 if(compact.matches&&navOpen)invoke('nav')
 else if(landing)invoke('abort')
 else if(here().tool)invoke('noTool')
 else if(zoom)invoke('zoom:'+focused().id)
 return
 }
 if(e.repeat&&!k.startsWith('Arrow'))return
 if(el.closest('.landing')&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&/^[1-9tT]$/.test(k)){
  const app=k.toLowerCase()==='t'?'shell':host(here()).programs[+k-1]
  if(app&&findButton('start:'+app))invoke('start:'+app)
  return
 }
 if(el.dataset.divider&&k.startsWith('Arrow')){
 e.preventDefault()
 const num=+el.getAttribute('aria-valuenow'),kind=el.dataset.divider
 resize(el,num+(['ArrowLeft','ArrowUp'].includes(k)?-1:1)*(kind==='tools'?-16:kind==='sidebar'?16:5))
 if(isNaN(+kind)){redraw();document.querySelector('[data-divider="'+kind+'"]')?.focus()}
 return
 }
 if(el.classList.contains('tabName')&&k==='Delete'){invoke('closeTab:'+el.closest('[data-tab]').dataset.tab);return}
 if(el.classList.contains('tabName')&&['ArrowLeft','ArrowRight','Home','End'].includes(k)){
 const tabs=here().tabs,index=tabs.findIndex(t=>t.id===+el.closest('[data-tab]').dataset.tab)
 const dest=k==='Home'?0:k==='End'?tabs.length-1:(index+tabs.length+(k==='ArrowLeft'?-1:1))%tabs.length
 invoke('select:'+tabs[dest].id);return
 }
 if(el.closest('#navList')&&['ArrowDown','ArrowUp','Home','End'].includes(k)){
 e.preventDefault();cycle([...$('navList').querySelectorAll('button.agent,button.branch')],el,k);return
 }
 if(el.closest('.seg')&&k.startsWith('Arrow')){invoke('sort:'+(byState?0:1));return}
 if((e.ctrlKey||e.metaKey)&&e.shiftKey&&k.toLowerCase()==='p'){invoke('palette');return}
 const n=focused(),t=activeTab()
 if(!n||navOpen&&compact.matches)return
 if(k==='F2'){invoke('rename:'+t.id);return}
 if(e.altKey&&['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(k)){
 const ids=leafs(t.root),index=ids.indexOf(n.id)
 invoke('focus:'+ids[(index+ids.length+(['ArrowLeft','ArrowUp'].includes(k)?-1:1))%ids.length]);return
 }
 if(e.altKey&&['[',']'].includes(k)){
 const ts=here().tabs;invoke('select:'+ts[(ts.indexOf(t)+ts.length+(k===']'?1:-1))%ts.length].id);return
 }
 if(e.ctrlKey&&e.shiftKey){
 const id={o:'split:'+n.id+':right',e:'split:'+n.id+':down',z:leafs(t.root).length>1?'zoom:'+n.id:null}[k.toLowerCase()]
 if(id)invoke(id)
 }
})
compact.addEventListener('change',()=>{navOpen=!compact.matches})
window.addEventListener('resize',()=>{
 clearTimeout(resizeJob);resizeJob=setTimeout(()=>{if(!pointer)redraw()},100)
})
Promise.allSettled([
 document.fonts.load('13px "JetBrains Mono Variable"', 'CLI'),
 document.fonts.load('13px "Noto Sans SC Variable"', '工作区')
]).then(()=>{setup();redraw()})
