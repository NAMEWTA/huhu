;(() => {
const columns=['待分诊','待办','执行中','待确认','完成']
const groups=['待处理','执行中','稍后','已归档']
const modes=['回答提问','追加指令','回复并续跑','新建会话','仅记笔记']
const task=(id,name,status,event,area='海岸观测')=>({id,name,status,event,area,draft:'',thread:[],mode:event==="等你回答"?0:status===2?1:status===3?2:4})
const mainTask=task(27,'统一退款日期口径',2,'等你回答','订单服务')
mainTask.target='本机 / 订单服务 / Codex / Supervisor v1'
let tasks=[mainTask,
 task(26,'整理海岸观测记录',2,'等你回答'),
 task(25,'复核第二批水样',3,'交付待确认'),
 task(24,'回复采样时间调整邮件',0,'邮件动作'),
 task(23,'更新值班手册',1,'今日待办','资料整理'),
 task(22,'导出潮位对照表',2,'运行中'),
 task(21,'整理原始照片',4,'已完成','资料整理')]
let seq=27,focus=27,group=0,board=1,preset=false,mail=true,undo=null,dragId,hot=false,capture='',space=0
const currentTask=()=>tasks.find(t=>t.id===focus)
const inbox=t=>t.hidden||t.status===4?3:t.later?2:t.event==='运行中'?1:0
const countInbox=i=>tasks.filter(t=>inbox(t)===i).length
const triggers=()=>tasks.filter(t=>!inbox(t)&&t.event!=='今日待办')
function pick(t){
 return btn('pick:'+t.id,`<div class="flex"><div class="row"><span class="kicker">#${t.id}</span><span class="flex"></span>${badge((t.unread?'未读 · ':'')+(t.later?'稍后':t.event),t.event==='等你回答'?'warn':'')}</div><b class="ell" title="${esc(t.name)}">${esc(t.name)}</b><small>${t.area}</small></div>`,'pick '+(focus===t.id?'active':''))
}
let reading=false
function setGroup(t){reading=true;focus=t.id;group=inbox(t);if(active===4)page=0}
function taskDetail(t){
 const open=t.event==='等你回答',done=t.status===4,linked=t===mainTask
 return `<section id="detail" tabindex="-1" class="box stack"><div class="backlink">${btn('back',icon('ArrowLeft')+'返回收件台','linkBtn')}</div>
 <span class="kicker">${t.area} / #${t.id} · ${columns[t.status]}</span>
 <h2 class="wrap">${esc(t.name)}</h2>
 <div class="bar">${btn('finish',done?'已完成':'确认完成','primary',done||open||linked&&(t.status!==3||!order.available))}${btn('snooze',t.later?'立即唤醒':'稍后','',done)}${btn('archive',t.hidden?'取消归档':'归档通知','',open||done)}${btn('unread','标为未读')}</div>
 <details><summary>任务属性与派发目标</summary><div class="stack tight">
 <p>${esc(t.target||'尚未选择执行目标')} · ${t.area}</p><div class="bar">${btn('target','选择执行目标','',done||linked||t.status===2)}${btn('props','编辑属性')}
 ${linked||t.bound?jump(1,'在 HomeCLI 打开 ↗',linked?'order':'task'+t.id):''}</div></div></details>
 ${linked?orderCard():open?`<div class="callout stack tight" id="event-26"><b>Codex 正在等你回答</b>附表要保留当地时间吗？<div class="bar">${btn('quick:1','1 保留') }${btn('quick:2','2 改为 UTC')}</div></div>`:''}
 ${!linked&&t.status===3?'<div class="callout"><b>交付待确认</b><p>采样记录和附件已整理，请复核后确认完成。</p></div>':''}
 ${t.event==='邮件动作'?`<section class="box stack tight"><b>邮件 · 采样时间调整</b><p>能否改到周五下午采样？</p>${!mail?'<p class="danger">邮件已停用，请启用后重试。</p>':''}
 <div class="bar">${btn('mail','生成回邮草稿','primary',!mail)}${btn('disableMail',mail?'模拟停用插件':'恢复插件')}</div></section>`:''}
 ${t.later?`<p>明天 09:00 提醒</p><div class="bar">${btn('wake','模拟到期')}${linked?'':btn('question','收到新提问')}</div>`:''}
 ${!linked&&t.event==='运行中'?`<details><summary>运行中 · 已折叠 3 条进度</summary>读取资料 → 校对 → 整理结果</details><div class="bar">${btn('question','收到新提问')}${btn('delivered','收到交付')}${btn('failed','运行失败')}</div>`:''}
 ${t.thread.map(x=>`<p class="note">${esc(x)}</p>`).join('')}
 <label>回复方式${select('mode',modes,t.mode)}</label>
 <label>回复内容<textarea id="compose" placeholder="输入回复或仅记一条笔记">${esc(t.draft)}</textarea></label>
 <div class="bar">${btn('target','四级派发','',linked||done||t.status===2)}<span class="flex"></span>${btn('respond','提交','primary',linked&&!order.available&&t.mode!==4)}</div>
 </section>`
}
function inboxView(){
 const visible=tasks.filter(t=>inbox(t)===group)
 const menu=groups.map((g,i)=>g+' '+countInbox(i))
 return tabs('group',menu,group)+`<div class="cols split"><div class="stack tight">
 ${group===0?'<h3>需你拍板</h3>'+triggers().map(pick).join('')+'<h3>今日与逾期</h3>'+visible.filter(t=>t.event==='今日待办').map(pick).join(''):visible.map(pick).join('')}
 ${!visible.length?'<div class="box">这里暂时没有任务。</div>':''}
 <p class="small">J / K 选择　D 完成　H 延后<br>E 归档　U 未读　Z 撤销</p></div>
 ${currentTask()&&visible.includes(currentTask())?taskDetail(currentTask()):'<p class="note">选择任务查看详情。</p>'}</div>`
}
function taskBoard(){
 const set=tasks.filter(t=>page!==3||t.area===['海岸观测','资料整理','订单服务'][space])
 if(page===2)return card('12 月 · 计划与提醒',set.map(t=>row(t.later?'28 日 · 延后':'27 日 · 计划',esc(t.name),btn('pick:'+t.id,'查看'))).join(''))
 return (page===3?tabs('space',['海岸观测','资料整理','订单服务'],space):'')+tabs('board',['列表','看板','依赖图'],board)+
 (board===0?set.map(pick).join(''):board===2?card('前置依赖',set.map(t=>row(esc(t.name),t.id===25?'等待 #26 整理海岸观测记录':'无前置',btn('pick:'+t.id,'查看'))).join('')):
 `<div class="board" aria-label="五列看板">${columns.map((c,i)=>`<section class="lane stack tight" data-lane="${i}"><strong>${c}</strong>${set.filter(t=>t.status===i).map(t=>`<div class="stack tight" draggable="true" data-task="${t.id}">${pick(t)}${btn('move:'+t.id,'移动…')}</div>`).join('')}</section>`).join('')}</div><small>拖动到列或目标卡片之前。键盘、触控可用「移动」。</small>`)
}
function tasksView(){
 return head(['收件台','全部任务','日历','分类空间'][page],btn('notice',icon('Bell')+' 待处理 '+countInbox(0),'',!countInbox(0)))+
 `<form id="capture" class="bar"><input id="name" aria-label="新任务" class="flex" style="flex-basis:168px" placeholder="输入任务，回车记录" required value="${esc(capture)}">${btn('preset','本机 · Codex',preset?'active':'')}<button class="primary">${preset?'创建并派发':'记待办'}</button></form>`+(page?taskBoard():inboxView())
}
function patch(t,event,status){Object.assign(t,{event,status,hidden:false,later:false,mode:event==='等你回答'?0:status===2?1:status===3?2:4});setGroup(t)}
function finish(t){
 if(t===mainTask&&(order.phase!=='review'||!order.available)){feedback('请先核对根运行的交付');return}
 if(undo&&Date.now()<undo.until){feedback('上一项仍在撤销期');return}
 if(t.event==='等你回答'||t.status===4){feedback('先回答当前提问，或选择未完成的任务');return}
 const old={...t}
 undo={old,until:Date.now()+8000}
 patch(t,'已完成',4)
 if(t===mainTask){
 order.phase='undo'
 const token=undo
 setTimeout(()=>{
 if(undo!==token||order.phase!=='undo')return
 order.phase='final';undo=null;modules[3].settle()
 if(active===4&&currentTask()===t&&!$('prompt').open)refresh()
 },8001)
 }
 feedback('已完成 · 8 秒内可撤销',btn('undo','撤销'),8000)
}
function move(t,col,before){
 if(t===mainTask&&t.status!==col&&col!==4){feedback('关联的运行状态由任务回执更新');return}
 if(t.status!==col){
 if(col===4){finish(t);page=1;board=1;return}
 if(t.event==='等你回答'){feedback('请先回答当前提问');return}
 t.status=col;t.event=['等待分诊','今日待办','运行中','交付待确认'][col];t.hidden=false;t.later=false
 }
 if(before===t.id)return
 tasks=tasks.filter(x=>x!==t);let pos=tasks.findIndex(x=>x.id===before)
 tasks.splice(pos<0?tasks.length:pos,0,t)
}
function targetPicker(t){
 const levels=[['书房电脑','旅行笔记本'],['海岸 / main','海岸 / 资料校对'],['Codex · 默认','Pi · 快速','Claude Code · 默认'],['新会话','在线会话 #26','恢复历史 #19']]
 const labels=['主机','Space / Worktree','AI CLI / 模型','会话策略']
 promptForm('派发到 HomeCLI',levels.map((vs,i)=>label((i+1)+' · '+labels[i],select('step'+i,['请选择',...vs],0,i>0))).join('')+'<div id="scopeHint"></div>','确认派发',v=>{
 if($('step3').disabled||!$('step3').selectedIndex)return '请依次选择四级目标'
 t.target=Object.values(v).join(' / ');if(v.policy&&v.policy!=='单人')t.target+=' v1';if(v.step3==='新会话')t.bound=modules[1].bind(t,v);t.thread.push('已派发 · '+t.target);patch(t,'运行中',2)})
 const hint=()=>{const fresh=$('step3').selectedIndex===1,ready=$('step2').selectedIndex===1
 $('scopeHint').innerHTML=fresh&&ready?label('协作模式 · 可选',select('policy',steps,0))+'<small id="policyText">'+esc(rules[0])+'</small>':'<small>'+(!fresh?'仅新会话可选模式，恢复与已有会话沿用原绑定。':'此示例驱动仅支持单人会话。')+'</small>'
 if($('policy'))$('policy').onchange=()=>{$('policyText').textContent=rules[$('policy').selectedIndex]}}
 $('step3').onchange=hint;hint()
 for(let i=0;i<3;i++)$('step'+i).onchange=()=>{$('step3').selectedIndex=0;hint();for(let j=i+1;j<4;j++){const field=$('step'+j);field.selectedIndex=0;field.disabled=j!==i+1||!$('step'+i).selectedIndex}}
}
function tasksAction(cmd,arg){
 const t=currentTask()
 switch(cmd){
 case 'pick':setGroup(tasks.find(x=>x.id===+arg));break
 case 'notice':setGroup(tasks.find(x=>inbox(x)===0));hot=true;break
 case 'back':reading=false;refresh();focusOn('pick:'+focus);return false
 case 'group':reading=false;group=+arg;focus=tasks.find(t=>inbox(t)===group)?.id;break
 case 'board':board=+arg;break
 case 'space':space=+arg;break
 case 'preset':preset=!preset;break
 case 'undo':if(undo&&Date.now()<undo.until){const x=tasks.find(x=>x.id===undo.old.id);if(x.status===4){Object.assign(x,undo.old);if(x===mainTask)order.phase='review';setGroup(x);feedback('已恢复，未重新派发')}undo=null}break
 case 'move':{const x=tasks.find(x=>x.id===+arg);promptForm('移动任务',label('目标列',select('col',columns,x.status))+label('排序',select('order',['放到最前','放到最后'],0)),'移动',v=>{const col=columns.indexOf(v.col);move(x,col,v.order==='放到最前'?tasks.find(z=>z.status===col)?.id:null)});return false}
 default:
 if(!t)return false
 switch(cmd){
 case 'props':promptForm('编辑任务属性',label('任务标题',input('taskTitle',t.name))+label('分类',select('area',['海岸观测','资料整理','订单服务'],t.area)),'保存',v=>{if(!v.taskTitle.trim())return '标题不能为空';t.name=v.taskTitle;t.area=v.area});return false
 case 'target':if(t===mainTask||t.status===2||t.status===4)return false;targetPicker(t);return false
 case 'finish':finish(t);break
 case 'snooze':if(t.status===4)break
 if(t.later){t.later=false;setGroup(t);break}
 confirmAction('延后到明天 09:00？','新提问或运行失败会提前唤醒。','稍后提醒',()=>{t.later=true;t.hidden=false;setGroup(t)});return false
 case 'archive':if(t.event!=='等你回答'&&t.status!==4){t.hidden=!t.hidden;setGroup(t)}break
 case 'wake':t.later=false;setGroup(t);break
 case 'unread':t.unread=true;break
 case 'question':if(t===mainTask){t.later=false;setGroup(t);break}patch(t,'等你回答',2);break
 case 'delivered':patch(t,'交付待确认',3);break
 case 'failed':patch(t,'运行失败',1);break
 case 'disableMail':mail=!mail;break
 case 'mail':promptForm('生成回邮草稿',label('草稿内容',input('body','可以改到周五下午。'))+'<small>只保存草稿，不发送邮件。</small>','保存草稿',v=>{t.thread.push('动作回执 · 已生成草稿 · '+v.body);patch(t,'今日待办',1)});return false
 case 'elsewhere':remote();break
 case 'report':case 'accept':case 'redo':advance(cmd);break
 case 'quick':if(t===mainTask){answer(arg==='1'?'下单日':'到账日',false);break}if(t.event!=='等你回答')return false;t.draft=arg==='1'?'保留':'改为 UTC';t.mode=0
 case 'respond':
 if(t===mainTask&&t.mode!==4){
 if(!t.draft.trim()){feedback('请输入回复');return false}
 if(t.mode===0){answer(t.draft,false);break}
 feedback('关联任务仅在有待答问题时答复，也可以仅记笔记');return false
 }
 if(!t.draft.trim()){feedback('请输入回复');return false}
 if(t.mode===0&&t.event!=='等你回答'){feedback('没有待回答问题，请选择回复方式');return false}
 if(t.mode!==0&&t.mode!==4&&t.event==='等你回答'){feedback('请先回答当前问题');return false}
 t.thread.push(modes[t.mode]+' · '+t.draft);t.draft=''
 if(t.mode!==4)patch(t,'运行中',2);break
 }}
 if(cmd==='pick'||hot){refresh();$('detail')?.focus({preventScroll:true});$('detail')?.scrollIntoView({block:'nearest'});if(hot){const node=$('event-27')||$('event-26')||$('detail');if(node){node.tabIndex=-1;node.focus();node.scrollIntoView({block:'nearest'})}hot=false}return false}
}
document.addEventListener('input',e=>{
 if(e.target.id==='compose')currentTask().draft=e.target.value
 if(e.target.id==='name')capture=e.target.value
 if(active===4&&e.target.id==='mode'){currentTask().mode=e.target.selectedIndex;locate('respond').disabled=currentTask()===mainTask&&!order.available&&currentTask().mode!==4}
})
document.addEventListener('submit',e=>{
 if(e.target.id!=='capture')return
 e.preventDefault();if(!capture.trim())return
 const t=task(++seq,capture.trim(),preset?2:1,preset?'运行中':'今日待办')
 if(preset){t.target='本机 / 海岸 / Codex / 新会话';t.bound=modules[1].bind(t,{step0:'本机',step1:'海岸 / main',step2:'Codex'});t.mode=1}else t.mode=4
 tasks.unshift(t);capture='';preset=false;setGroup(t);refresh()
})
document.addEventListener('keydown',e=>{
 if(active!==4||mobileMenu||e.isComposing||e.repeat||e.ctrlKey||e.metaKey||e.altKey||$('prompt').open||page!==0||e.target.closest('input,select,textarea,[contenteditable]'))return
 const key=e.key.toLowerCase(),action={h:'snooze',d:'finish',e:'archive',u:'unread',z:'undo',1:'quick',2:'quick'}[key]
 if(key==='j'||key==='k'){const list=tasks.filter(t=>inbox(t)===group);if(!list.length)return;focus=list[Math.max(0,Math.min(list.length-1,list.findIndex(x=>x.id===focus)+(key==='j'?1:-1)))].id;refresh();const target=reading&&matchMedia('(max-width:1060px)').matches?$('detail'):locate('pick:'+focus);target?.focus({preventScroll:true});target?.scrollIntoView({block:'nearest'})}
 else if(action){e.preventDefault();if(tasksAction(action,key)!==false)refresh()}
})
document.addEventListener('dragstart',e=>{dragId=+e.target.closest('[data-task]')?.dataset.task})
document.addEventListener('dragover',e=>{if(e.target.closest('[data-lane]'))e.preventDefault()})
document.addEventListener('drop',e=>{const col=e.target.closest('[data-lane]'),t=tasks.find(x=>x.id===dragId);if(!col||!t)return;e.preventDefault();move(t,+col.dataset.lane,+e.target.closest('[data-task]')?.dataset.task);refresh()})

function orderCard(){
 const pending=!order.available
 return `<div class="stack tight">
 <div class="bar"><b class="flex">${icon('GitBranch')} Supervisor · v1</b>${jump(1,'查看看板 '+icon('ArrowUpRight'),'order')}</div>
 <small>根运行 R27 · ${order.sheet} · ${order.stage}</small>
 ${pending?'<p class="callout">连接待核对。草稿已保留，请回看板重新核对。</p>':''}
 ${order.blocked?`<section id="event-27" tabindex="-1" class="question"><b>Pi · 规则实现正在等你回答</b>
 <p>${order.question}</p><div class="bar">${btn('quick:1','1 下单日','',pending)}${btn('quick:2','2 到账日','',pending)}</div>
 <small>Q${order.number} · 仅答复此问题</small>${btn('elsewhere','模拟另一端先答','linkBtn',pending)}</section>`:
 order.phase==='run'?`<div class="callout">执行中 · 只有根运行能交付业务结果</div><div class="bar">${btn('report','模拟 Worker 交回','',pending)}</div>`:
 order.phase==='report'?`<p class="note">已收到同号报告，清单仍为 active。</p><div class="bar">${btn('redo','退回并再次追问','',pending||order.number>=2)}${btn('accept','模拟 Lead 验收并交付','',pending)}</div>`:
 `<div class="question"><b>${order.stage}</b><p>${esc(order.outcome?'退款按'+order.outcome+'计算，跨日用例已复核。':'退款日期口径已确认，跨日用例已复核。')}</p>${order.phase==='undo'?btn('undo','8 秒内撤销','primary'):''}${jump(3,'核对记忆来源','source')}</div>`}
 </div>`
}
function answer(text,elsewhere){
 if(!order.available||!order.blocked){feedback('原问题已处理或需重新核对，草稿保留');return}
 order.phase='run';order.receipt++;order.reply=text
 order.outcome=['下单日','到账日'].includes(text)?text:''
 mainTask.thread.push('Q'+order.number+' · '+(elsewhere?'另一端已答':'已答复')+' · '+text)
 if(!elsewhere)mainTask.draft=''
 patch(mainTask,'运行中',2)
 feedback(elsewhere?'另一端已答，未提交本地草稿':'已答复一次，原提问已关闭')
}
function remote(){answer('到账日',true)}
function advance(cmd){
 if(!order.available)return
 if(cmd==='report'&&order.phase==='run'){order.phase='report';mainTask.thread.push('已交回 · '+order.sheet+' · 等待 Lead 验收')}
 else if(cmd==='accept'&&order.phase==='report'){order.phase='review';patch(mainTask,'交付待确认',3)}
 else if(cmd==='redo'&&order.phase==='report'&&order.number<2){
 order.phase='question';order.task++;order.number++;patch(mainTask,'等你回答',2)
 }else return
 order.receipt++;feedback(order.stage)
}
modules[4]={links:[['收件台','Inbox'],['任务板','LayoutGrid'],['日历','CalendarDays'],['分类空间','FolderGit2']],
 main:()=>page===0&&reading?'task-reading':'',draw:tasksView,act:tasksAction,advance,remote,
 keys(e){if(e.key==='Escape'&&reading&&page===0)tasksAction('back')},
 enter(key){if(key==='order')setGroup(mainTask);else if(key.startsWith('task'))setGroup(tasks.find(x=>x.id===+key.slice(4)))}}
})()
