// C1 · 无真实文件、进程或输入，终端、派发和业务状态分别展示。
;(() => {
const spaces=[
 {name:'订单服务',host:'本机',branch:'main',color:'#b05b3c'},
 {name:'订单服务',host:'构建机',branch:'review',color:'#437b69'},
 {name:'运维手册',host:'本机',branch:'docs',color:'#6e70ac'},
 {name:'未归类',host:'本机',branch:'未知',color:'#898983'}
]
const groupIds=[1,2,7]
const clients=['Codex','Claude Code','Pi','OpenCode','Antigravity CLI']
const nodes=[
 {id:1,cli:'Codex',name:'负责人',space:0,goal:'复核退款口径，协调实现与独立审查。',info:'等待规则实现的交回。'},
 {id:2,cli:'Pi',name:'规则实现',space:0,branch:'fix/refund',goal:'根据审查意见统一退款日期口径，补充跨日用例。'},
 {id:7,cli:'Claude Code',name:'独立审查',space:1,goal:'独立核对订单与到账跨日时的统计规则。',info:'审查已交回。日期口径待明确。',state:'finished'},
 {id:3,cli:'Claude Code',name:'发布记录',space:2,goal:'更新本周发布记录。',info:'已比对两个版本的差异。',state:'idle'},
 {id:4,cli:'OpenCode',name:'外部会话',space:3,info:'未挂载到已保存的工作区。',state:'unknown',external:true}
]
const statuses={idle:['待命',''],working:['工作中','work'],blocked:['等你回答','warn'],permission:['等待授权','warn'],auth:['需要登录','warn'],done:['本轮结束','ok'],error:['本轮出错','danger'],finished:['已退出',''],unknown:['状态未知',''],offline:['待核对','warn'],sleep:['休眠','']}
const isTopic=n=>groupIds.includes(n.id)
const address=n=>n.id===7?'build/t7':'t'+n.id
const state=n=>n.offline||isTopic(n)&&!order.available?'offline':n.state||(n.id===2?order.state:order.delivered?'done':'working')
const light=n=>{const [word,color]=statuses[state(n)];return dot(color,word)}
const token=n=>`<span class="toolIcon t${clients.indexOf(n.cli)}" aria-hidden="true">${['›_','✳','π','◧','A'][clients.indexOf(n.cli)]}</span>`
const meta=n=>spaces[n.space]
const node=id=>nodes.find(n=>n.id===id)
const activeNode=()=>node(selected)
const current=()=>spaces[space]
const workName=n=>n.branch||meta(n).branch
const managed=n=>isTopic(n)||!!n.taskId
const locked=n=>n.external||managed(n)||['finished','offline','sleep'].includes(state(n))||n.hold||n.pending
const summary=n=>n.id===2?order.blocked?order.question:order.report?'已提交日期规则与跨日用例。':'正在更新跨日用例。':n.id===1&&order.delivered?'汇总已交给任务 #27。':n.info
let space=0,selected=2,inspect=!matchMedia('(max-width:1088px)').matches,tab=0,relation=0,scale=0,folded=false,filter=0,readFile=0
let history=false,layoutError=false,seq=8,lastTrigger='node:2',profiles=['Codex','Pi','Claude Code']
let expanded=new Set([0,1,2]),templates=steps.map((name,i)=>({name,body:rules[i],version:1,builtin:true})),template=4
let branch='',step=0,focusNext=false
const topicView=()=>filter===0&&space===0
const showing=()=>nodes.filter(n=>(topicView()?isTopic(n):n.space===space)&&(history||topicView()||state(n)!=='finished'))
const reasons=n=>n.external?'外部发现 · 仅可旁观':n.taskId?'任务 #'+n.taskId+' 管理输入':isTopic(n)?'任务 #27 管理输入':n.pending?'投递结果待核对':n.hold?'手机正在控制':state(n)==='offline'?'连接中断':n.control?'已接管':'只读旁观'
function sidebar(){
 if(page!==0)return ''

 const issues=nodes.filter(n=>['permission','auth'].includes(state(n))||n.id===2&&order.blocked)
 return `<section class="tree stack tight" aria-label="工作区会话">
 <div class="cap">需要你处理 <span>${issues.length}</span></div>
 ${issues.map(n=>btn('attention:'+n.id,icon('CircleAlert')+`<span class="flex ell">${esc(n.name)}</span>`+light(n),'alertLine')).join('')||'<small>暂无阻塞</small>'}
 <div class="cap">工作区 ${ico('mount','FolderOpen','打开工作区')}</div>
 ${spaces.map((s,i)=>`<div><div class="row folder">${ico('expand:'+i,expanded.has(i)?'ChevronDown':'ChevronRight',(expanded.has(i)?'收起':'展开')+s.name)}
 ${btn('space:'+i,`<i style="background:${s.color}"></i><b class="flex ell" title="${esc(s.name)}">${esc(s.name)}</b><small>${s.host}</small>`,'flex '+(space===i?'selected':''))}</div>
 ${expanded.has(i)?nodes.filter(n=>n.space===i&&(history||state(n)!=='finished'||topicView()&&isTopic(n))).map(n=>btn('tree:'+n.id,token(n)+`<span class="flex ell" title="${esc(n.cli+' · '+n.name)}">${esc(n.name)}</span>`+light(n),'treeItem '+(selected===n.id?'active':''))).join(''):''}</div>`).join('')}
 <div class="treeBottom">${activeButton('history',icon('History')+'含已结束',history)}
 ${btn('unread',icon('Bell')+'未读完成 · '+order.unread,'',!order.unread)}</div></section>`
}
function graphNode(n,x,y,old=false){
 const title=old?'首次实现':n.name
 return `<button type="button" data-do="${old?'oldReport':'node:'+n.id}" style="--x:${x}px;--y:${y}px" class="node ${selected===n.id&&!old?'chosen':''} ${!old&&state(n)==='blocked'?'blocked':''}" aria-label="${esc(title)}，${old?'已退回':statuses[state(n)][0]}">
 <span class="row">${token(n)}<b class="flex ell" title="${esc(title)}">${esc(title)}</b><code>${address(n)}</code></span>
 <span class="row"><small class="flex">${n.cli}</small>${old?dot('','已退回'):light(n)}</span>
 <span class="nodeFoot ell">${old?'task01 · 保留原报告':n.id===7?'构建机 · 审查已验收':n.id===2?order.sheet.slice(0,-3)+' · '+(order.delivered?'已验收':'返工'):n.id===1?'Supervisor · 根会话':esc(workName(n))}</span></button>`
}
function dispatchList(root){
 const children=nodes.filter(n=>n.parent===root.id)
 const branch=n=>btn('node:'+n.id,token(n)+`<span class="flex ell" title="${esc(n.name)}">${esc(n.name)} · ${address(n)}</span>`+light(n),'pick '+(selected===n.id?'active':''))
 return `<section class="stack pad" data-scroll="related"><div class="bar"><b class="flex">${esc(root.method.name)} · v${root.method.version}</b>${btn('dispatch','模拟派生', '',children.length>=2||state(root)!=='working'&&state(root)!=='idle')}</div>
 ${branch(root)}
 ${children.length?children.map(n=>`<div class="row childBranch">${icon('GitBranch')}${branch(n)}</div>`).join(''):'<p class="note">目前只有主会话。收到派生事件后再展示分工。</p>'}
 <small>${sampleRoot.replace('order-review','session-'+root.id)}</small>
 <b>manifest.tsv</b>${sheetView('terminal_address\ttask\tstatus'+children.map(n=>'\n'+address(n)+'\ttask01.md\tactive').join(''))}
 <small>本轮最多展示两名在途 worker。模拟已核实的父指针与派单，只更新当前样本。</small></section>`
}
function graph(){
 const list=showing(),topic=topicView(),dep=topic&&relation===1
 const currentRoot=node(activeNode()?.parent)||activeNode()
 if(currentRoot?.method&&currentRoot.method.name!=='单人'&&!topic)return dispatchList(currentRoot)
 if(!list.length)return card('没有可见会话',btn('launch','新建会话','primary',space===3)+btn('history','切换历史'))
 if(layoutError||relation===2||!topic)return `<div class="stack tight pad">${layoutError?'<p class="warn">图形布局不可用，仍可从列表打开现场。</p>'+btn('layout','恢复图形'):''}${list.map(n=>btn('node:'+n.id,token(n)+`<span class="flex ell">${esc(n.name)} · ${address(n)}</span>`+light(n),'pick '+(n.id===selected?'active':''))).join('')}</div>`
 const lines=dep?'M230 87H292Q307 87 307 102V159Q307 174 322 174H361 M460 230V266Q460 280 446 280H145Q130 280 130 295V315':'M230 122H360'
 const size=scale||1
 return `<div class="canvas ${dep?'dependencies':''} ${scale?'manual':''}" data-scroll="canvas" tabindex="0" aria-label="${dep?'任务依赖':'已验证的派生关系'}，可切换为列表">
 <div id="bounds" style="width:${598*size}px;height:${458*size}px"><div id="drawing" style="transform:scale(${size})">
 ${!folded?`<svg width="598" height="458" viewBox="0 0 598 458" aria-hidden="true"><defs><marker id="head" markerWidth="7" markerHeight="8" refX="6" refY="4" orient="auto"><path d="M0 0L7 4L0 8Z" fill="currentColor"/></marker></defs>${lines.split(' M').map((line,i)=>`<path d="${i?'M':''}${line}" stroke="currentColor" fill="none" stroke-width="1.6" marker-end="url(#head)"/>`).join('')}</svg>`:''}
 ${dep?graphNode(node(2),30,32,true)+(folded?'':graphNode(node(7),362,119)+graphNode(node(2),30,316)+'<small class="edgeLabel review">审查意见</small>'):
 `<div class="localLabel">${icon('Monitor')} 本机 · main / fix/refund</div>${graphNode(node(1),30,68)}
 ${!folded?'<small class="edgeLabel">派生</small>'+graphNode(node(2),362,68):''}
 <div class="remoteFrame">${icon('Server')} 构建机 · review</div>${graphNode(node(7),30,285)}
 <div class="remoteText"><b>跨机审查</b><small>通过共享主题交回<br>未上报本机父节点</small>${btn('relation:1','查看任务依赖 '+icon('ArrowRight'),'linkBtn')}</div>`}
 </div></div></div>`
}
function board(){
 const graphMode=relation!==2&&topicView()&&!layoutError
 return `<section class="graphPanel">
 <div class="graphBar bar">${topicView()?tabs('relation',['派生关系','任务依赖','列表'],relation):'<b>此工作区的会话</b>'}
 <div class="bar">${graphMode?ico('zoom:out','Minus','缩小')+btn('zoom:fit',scale?Math.round(scale*100)+'%':'适应','quiet')+ico('zoom:in','Plus','放大')+ico('locate','LocateFixed','定位所选节点')+ico('foldGraph',folded?'ChevronRight':'ChevronDown',folded?'展开派生':'收起派生'):''}${ico('lab','SlidersHorizontal','场景模拟')}</div></div>
 ${graph()}
 ${topicView()?`<div class="historyStrip"><div class="bar"><b class="flex">协作动态</b>${btn('files',icon('FileText')+'共享目录','quiet')}${jump(2,'CLI 查询','progress','quiet')}</div>
 <div class="trailRow"><time>11:10</time>${dot(order.blocked?'warn':'ok',order.stage)}<span class="ell">${esc(order.blocked?order.question:order.reply||'核对回执')}</span></div>
 <div class="trailRow"><time>11:08</time>${dot('','退回')}<span class="ell">负责人 → 规则实现 · ${order.sheet}</span></div>
 <div class="trailRow"><time>11:04</time>${dot('ok','审查')}<span class="ell">build/t7 · 统一退款日期口径</span></div></div>`:''}
 </section>`
}
function sideControls(n){
 if(n.taskId)return jump(4,'查看业务任务 #'+n.taskId,'task'+n.taskId)
 if(n.parent)return btn('node:'+n.parent,'查看主会话')
 const st=state(n)
 if(isTopic(n))return `<div class="stack tight">${n.id===7||n.id===1?btn('tree:2','定位规则实现 '+icon('ArrowRight')):order.blocked?`<div class="question"><b>${icon('CircleHelp')} 等你回答 · Q${order.number}</b><p>${order.question}</p>${jump(4,'到原问题回复 '+icon('ArrowRight'),'order','primary')}</div>`:jump(4,'查看任务 #27','order')}
 ${n.id===7||!order.available?'':order.phase==='run'?btn('report','模拟 Worker 交回'):order.phase==='report'?btn('accept','模拟 Lead 验收并交付'):''}</div>`
 if(n.external)return btn('claim','登记工作区 · 仅归类')
 if(n.offline)return btn('offline','重新连接')
 if(n.pending)return btn('reconcile','核对原投递','primary')
 if(n.hold)return btn('borrow','归还尺寸')
 if(st==='sleep')return btn('sleep','唤醒')
 if(st==='finished')return '<small>进程已经退出，保留最后一次记录。</small>'
 if(st==='permission')return card('允许写入发布记录？',btn('permit','核对并授权一次','primary')+btn('remoteAnswer','模拟别处已答'))
 if(st==='auth')return btn('login','到原终端登录')
 return `<div class="bar">${btn('control',n.control?'结束接管':'接管输入',n.control?'':'primary')}${btn('interrupt','中断本轮')}${btn('terminate','结束进程','danger')}</div>`
}
function inspector(n){
 return `<section class="inspector stack" data-scroll="inspect-${n.id}" aria-label="会话检视"><div class="row">${token(n)}<h2 class="flex">${esc(n.name)}</h2>${ico('close','X','关闭检视')}</div>
 <div class="bar">${light(n)}<span class="flex"></span><code>${address(n)}</code><small>${n.cli}</small></div>
 <small>${meta(n).host} / ${esc(workName(n))} · ${state(n)==='finished'?'已退出 · 0':state(n)==='offline'?'上次在线 11:10':'在线'} · ${reasons(n)}</small>
 ${sideControls(n)}
 <section class="stack tight"><h3>初始目标</h3><p>${esc(n.goal||'未记录')}</p>
 ${isTopic(n)?`<div class="facts"><span>业务任务</span>${jump(4,'#27 退款日期口径','order','linkBtn')}<span>派发</span><b>${n.id===1?'Lead · 根会话':n.id===7?'task01 · 已验收':order.sheet+' · '+order.item}</b><span>报告</span><b>${n.id===1?'由负责人汇总':n.id===7||order.report?'已交回':'尚未交回'}</b></div>`:''}</section>
 <div class="stack tight"><div class="bar"><b class="flex">最近输出</b>${ico('session','Maximize2','在会话中查看')}</div>
 <pre tabindex="0" class="terminal preview">› ${esc(n.goal||'未记录')}\n\n${esc(summary(n))}</pre>
 <div class="bar"><small class="flex">${icon('Clock3')} 11:10 · ${n.hold?42:90} 列</small>${btn('session','查看现场')}</div></div>
 ${isTopic(n)?btn('impact','查看结束影响'):btn('lab','场景模拟')}</section>`
}
function session(n){
 return `<div class="stack console" data-scroll="console"><div class="bar">
 ${token(n)}<b class="flex ell" title="${esc(n.name)}">${esc(n.name)}</b> ${light(n)}${badge(reasons(n))}${badge((n.hold?42:90)+' 列')}${ico('lab','SlidersHorizontal','场景模拟')}</div>
 <pre class="terminal" tabindex="0">${esc(n.cli)}   ·   ${esc(meta(n).name+' / '+workName(n))}   ·   ${address(n)}\n\n› ${esc(n.goal||'初始目标未记录')}\n\n${esc(summary(n))}${(n.sent||[]).map(x=>'\n\n› '+esc(x)).join('')}\n\n${n.control?'▍':'─ '+reasons(n)+' ─'}</pre>
 ${sideControls(n)}
 ${n.method&&n.method.name!=='单人'?btn('tab:0','查看本轮派发 '+icon('ArrowRight')):''}
 ${!managed(n)&&!n.parent&&!n.external?`<label>追加指令<textarea id="draft" ${n.pending?'readonly':''} placeholder="草稿只保留在这个会话">${esc(n.draft)}</textarea></label><div class="bar">${btn('sleep','休眠','',!!locked(n)||['permission','auth'].includes(n.state))}${n.offline?'':btn('offline','模拟离线')}<small class="flex">已提交 ${n.sent?.length||0} 次</small>${btn('send',icon('Send')+'发送','primary',!!locked(n)||!n.control||['auth','permission'].includes(state(n)))}</div>`:''}</div>`
}
function homeView(){
 if(page===1)return head('默认 AI CLI')+card('执行路由',`<p class="muted">插件未指定独立目标时继承此处设置。</p>${['主用','日常处理','快速处理'].map((p,i)=>label(p,select('p'+i,clients,profiles[i]))).join('')}<div class="actions">${btn('save','保存路由','primary')}</div>`)+box(row('当前配置',profiles.join(' / ')))
 if(page===2)return head('工作区',btn('mount','打开文件夹')+btn('create','新建多仓工作区','primary'))+box(spaces.slice(0,3).concat(spaces.slice(4)).map(s=>row(esc(s.name),s.host+' · '+esc(s.branch),btn('space:'+spaces.indexOf(s),'打开'))).join('')+
 row('山海笔记','2 个子仓 · 手册、数据',badge('本机','ok'))+(branch?row(esc(branch),'手册 · 已创建　数据 · '+(step===2?'已创建':'名称冲突'),step===2?badge('2 / 2 就绪','ok'):btn('resolve','处理冲突')):''))+(step===1?'<p class="callout">保留第一个子仓，解决重名后仅继续第二个。</p>':'')
 if(page===3)return modesView()
 const n=activeNode()
 return `<div class="spaceLine bar"><div class="row flex"><h2 class="ell" title="${esc(current().name)}">${esc(current().name)}</h2>${badge(current().host)}<small class="ell">${icon('GitBranch')} ${esc(current().branch)}</small></div>${btn('launch',icon('Plus')+'新建会话','primary',space===3)}</div>
 <div class="stageLine bar">${tabs('tab',['Agent 看板','会话'],tab)}
 ${space===0?`<select id="topic" aria-label="筛选主题"><option>退款口径 · Supervisor</option><option ${filter?'selected':''}>工作区全部会话</option></select>`:''}</div>
 ${!order.available&&space===0?`<div class="callout bar">${order.online?'终端已换代':'已断线'} · 保留上次快照，暂停写入 ${btn('recheck','重新核对')}</div>`:''}
 ${tab&&n?session(n):`<div class="stage ${inspect&&n?'inspecting':''}">${board()}${inspect&&n?inspector(n):''}</div>`}`
}

function modesView(){
 const t=templates[template]
 return head('协作模式',btn('newMode','新建自定义模式','primary'))+
 tabs('template',templates.map(t=>t.name),template)+card(esc(t.name)+' · v'+t.version,
 `<small>${t.builtin?'内置只读':'本机自定义'} · SKILL.md</small><pre>${esc(t.body)}</pre><div class="bar">${btn('editMode',t.builtin?'另存为自定义模式':'编辑版本')}${btn('launch','用此模式新建会话','primary',space===3)}</div>`)+
 '<p class="note">保存仅更新本地样本。已启动的会话保留启动时使用的版本。</p>'+
 box(nodes.filter(n=>n.method).map(n=>row(esc(n.name),esc(n.method.name)+' · v'+n.method.version,btn('tree:'+n.id,'查看会话'))).join('')||row('当前主题','退款日期口径 · Supervisor v1',btn('tree:2','查看')))
}
function launch(){
 const s=current()
 promptForm('新建会话',`<div class="cols">${label('工作区 · '+s.host,select('checkout',space===0?['main','fix/refund']:[s.branch],0))}${label('主 CLI',select('client',clients,profiles[0]))}</div>
 ${label('任务目标',input('goal','','例如，复核退款规则'))}${label('协作模式',select('method',templates.map(t=>t.name),page===3?template:0))}<div id="policy" class="stack tight"></div>`,'启动主会话',v=>{
 if(!v.goal.trim())return '请填写任务目标'
 const method={...templates[$('method').selectedIndex]}
 const n={id:seq++,space,goal:v.goal.trim(),name:v.goal.trim(),cli:v.client,branch:v.checkout,method,info:method.name+' v'+method.version+' · '+method.body,state:'idle'}
 nodes.push(n);showNode(n,'tree:'+n.id);tab=1;feedback('已启动一个主会话')
 })
 const preview=()=>{
 const i=$('method').selectedIndex,t=templates[i]
 $('policy').innerHTML=`<small>${esc(s.name)} / ${esc($('checkout').value)} · ${esc(t.name)} v${t.version}</small>
 <p class="note">${esc(t.body)}</p>${i?`<small>仅当前检出可写 · 根深度 0 · 最深 3 层 · 全组 2 名 worker · 最多返工 2 次。仅 Lead 可派发。</small><code>${sampleRoot.replace('order-review','session-'+seq)}</code>`:''}`}
 $('method').onchange=$('checkout').onchange=preview;preview()
}
function files(){
 const fileMap={'topic.md':'退款日期口径 · order-review\nLead t1 · Supervisor v1\n任务 #27 · 仅 Lead 更新清单。','manifest.tsv':order.manifest,
 't2/task01.md':'首次实现 · 已交回','t2/report01.md':'已输出原始规则。审查退回，保留此版。',
 'build%2Ft7/task01.md':'只读核验首次实现','build%2Ft7/report01.md':'审查已交回 · 跨日订单的日期口径需要明确。'}
 for(let i=2;i<=order.task;i++){
 const suffix='0'+i+'.md'
 fileMap['t2/task'+suffix]='返工 '+(i-1)+' · 引用上次交回与审查意见。统一退款口径并覆盖跨日用例。'
 if(i<order.task||order.report)fileMap['t2/report'+suffix]='已交回 · 待 Lead 核对同号派发。'
 }
 const names=Object.keys(fileMap)
 promptForm('共享目录 · '+order.version,`<code>${sampleRoot}</code>${label('只读文件',select('fileName',names,readFile||1))}<div id="fileBody" class="stack tight"></div>
 <small>清单只列当前派发。已交回不代表已验收。${order.available?'':'显示上次记录。'}</small><code>${cliRead}</code>`,'关闭',()=>{})
 const update=()=>{
 const key=$('fileName').value,body=`<pre id="fileText" class="tsv">${esc(fileMap[key])}</pre>`
 $('fileBody').innerHTML=key==='manifest.tsv'?sheetView(fileMap[key])+'<details><summary>查看原始 TSV</summary>'+body+'</details>':body
 }
 $('fileName').onchange=update;update();readFile=0;$('prompt').querySelector('[data-do=cancel]').hidden=true
}
function showNode(n,id){
 page=0;selected=n.id;lastTrigger=id;inspect=true;focusNext=true
 if(isTopic(n)){space=0;filter=0}else{space=n.space;filter=1}
 expanded.add(n.space)
 if(n.state==='finished'&&!isTopic(n))history=true
 if(n.method&&!id.startsWith('node:'))tab=1
}
function lab(n){
 const options=isTopic(n)?['断开连接','同址换代','图形排版失败','模拟另一端答复','查看结束影响']:
 ['切换手机输入','投递结果未知','投递未提交','收到权限选择','需要登录','本轮出错','断开连接']
 promptForm('场景模拟',label('状态',select('scenario',options,0))+'<small>只作用于当前样本。收回输入权时保留草稿。</small>','应用',()=>{
 const i=$('scenario').selectedIndex
 if(isTopic(n)){
 if(i===0)order.online=false
 if(i===1)order.known=false
 if(i===2){layoutError=true;tab=0;inspect=false}
 if(i===3){if(!order.blocked||!order.available)return '当前没有可答复的问题';modules[4].remote()}
 if(i===4){queueMicrotask(impactDialog)}
 }else{
 if(n.external||n.parent||n.taskId||n.state==='finished')return '已退出或未托管的会话仅可查看'
 if(n.pending)return '请先核对待处理投递'
 n.control=false;n.hold=false
 if(i===0)n.hold=true
 if(i===1||i===2){n.pending=i;n.draft=n.draft||'保留原始记录'}
 if(i>=3&&i<=5)n.state=['permission','auth','error'][i-3]
 if(i===6)n.offline=true
 }
 })
}
function impactDialog(){
 promptForm('结束负责人会话？',box(row('t1 · 负责人','将结束当前进程')+row('t2 · 规则实现','能否独立存活仍待核对',badge('影响未知','warn'))+row('build/t7 · 审查','跨机 · 已退出'))+
 '<p class="note">当前任务由受控驱动管理，影响未核实，不能批量结束。关闭检视不会停止进程。</p>','返回',()=>{})
}
function homeAction(cmd,a,b){
 const n=activeNode()
 switch(cmd){
 case 'tree':case 'attention':case 'node':showNode(node(+a),b.dataset.do);break
 case 'space':page=0;space=+a;filter=space?1:0;expanded.add(space);selected=showing()[0]?.id;inspect=false;tab=0;break
 case 'expand':expanded.has(+a)?expanded.delete(+a):expanded.add(+a);break
 case 'history':history=!history;if(!history&&n&&!isTopic(n)&&n.state==='finished'){inspect=false;tab=0;selected=showing()[0]?.id}break
 case 'unread':promptForm('未读完成',box(row('首次实现','t2 · 第 2 轮')+row('独立审查','build/t7 · 已退出'))+'<small>已读不改变清单或业务验收。</small>','标为已读',()=>{order.unread=0});return false
 case 'close':inspect=false;refresh();focusOn(modeNarrow.matches?'node:'+selected:lastTrigger);return false
 case 'session':tab=1;break
 case 'tab':tab=+a;if(tab===0&&modeNarrow.matches)inspect=false;if(!n){tab=0;feedback('请先选择或新建会话')}break
 case 'relation':relation=+a;folded=false;break
 case 'zoom':scale=a==='fit'?0:Math.min(1.6,Math.max(.6,(scale||1)+(a==='in' ? .2 : -.2)));break
 case 'locate':folded=false;refresh();{const target=locate('node:'+selected)||document.querySelector('.node');target?.focus();target?.scrollIntoView({block:'center',inline:'center'})}return false
 case 'foldGraph':folded=!folded;break
 case 'layout':layoutError=false;break
 case 'lab':lab(n||node(1));return false
 case 'impact':impactDialog();return false
 case 'files':case 'oldReport':if(cmd==='oldReport')readFile=3;files();return false
 case 'recheck':order.online=order.known=true;order.receipt++;feedback('已核对新快照与原问题，未重放输入');break
 case 'report':case 'accept':if(!order.available){feedback('先重新核对连接');return false}modules[4].advance(cmd);break
 case 'dispatch':{
 const root=node(n.parent)||n
 const children=nodes.filter(x=>x.parent===root.id)
 if(children.length>=2||!root.method||root.method.name==='单人')return false
 promptForm('模拟派发',label('角色',input('role',children.length?'只读核验':'整理规则'))+
 label('工具',select('worker',clients,2))+'<small>样本由 Lead 代为派发，创建一条 task01.md。不会启动真实终端。</small>','加入看板',v=>{
 if(!v.role.trim())return '请填写角色'
 const child={id:seq++,parent:root.id,space:root.space,branch:root.branch,name:v.role.trim(),goal:root.goal,cli:v.worker,state:'working',info:'task01.md · '+root.method.name+' v'+root.method.version}
 nodes.push(child);root.state='working';expanded.add(root.space);tab=0;feedback('已收到 '+address(child)+' 的父指针与派单')})
 return false}
 case 'launch':launch();return false
 case 'mount':promptForm('打开工作区',label('示例本地文件夹',input('folder','退款服务'))+label('主检出',input('branch','main'))+'<small>只保存到本次预览，无需选择真实目录。</small>','打开',v=>{
 if(!v.folder.trim()||!v.branch.trim())return '请填写文件夹与检出'
 if(spaces.some(s=>s.name===v.folder.trim()&&s.host==='本机'))return '本机已打开同名样本'
 spaces.push({name:v.folder.trim(),host:'本机',branch:v.branch.trim(),color:'#58779c'});homeAction('space',spaces.length-1)});return false
 case 'claim':promptForm('登记归属',label('本机工作区',select('dest',spaces.filter(s=>s.host==='本机'&&s!==spaces[3]).map(s=>s.name),0))+'<small>登记归属不开放输入。</small>','登记',v=>{n.space=spaces.findIndex(s=>s.name===v.dest&&s.host==='本机');showNode(n,'tree:'+n.id)});return false
 case 'template':template=+a;break
 case 'newMode':case 'editMode':{
 const t=cmd==='newMode'?null:templates[template],edit=t&&!t.builtin
 promptForm(edit?'编辑自定义模式':'新建自定义模式',label('模式名',input('modeName',edit?t.name:'我的协作模式'))+`<label>SKILL.md<textarea name="policy" rows="6" required>${esc(t?.body||'')}</textarea></label>`,'保存',v=>{
 if(!v.modeName.trim()||!v.policy.trim())return '名称和规则不能为空'
 if(templates.some(x=>(!edit||x!==t)&&x.name===v.modeName.trim()))return '名称已存在'
 const next={name:v.modeName.trim(),body:v.policy.trim(),version:edit?t.version+1:1}
 if(edit)templates[template]=next;else template=templates.push(next)-1
 feedback('已保存 v'+next.version+'，运行中的会话不变')});return false}
 case 'control':if(!locked(n)){n.control=!n.control;tab=1}break
 case 'permit':confirmAction('允许写入一次？','仅授权当前发布记录，不授予后续写入。','允许一次',()=>{if(n.state==='permission'){n.state='working';n.info='已收到本次授权。'}});return false
 case 'remoteAnswer':n.state='working';n.info='另一端已处理，原选项失效。';break
 case 'login':tab=1;n.state='idle';n.info='已在原终端完成登录演示。';break
 case 'interrupt':n.state='idle';n.info='本轮已中断，会话仍在线。';break
 case 'terminate':if(nodes.some(x=>x.parent===n.id)){promptForm('结束影响待核对',nodes.filter(x=>x.parent===n.id).map(x=>row(esc(x.name),address(x)+' · 独立存活情况未知')).join('')+'<p class="note">本次不结束任何进程。</p>','返回',()=>{});return false}
 confirmAction('结束 '+esc(n.name)+'？','此会话没有已知子进程。结束后无法继续输入。','结束此进程',()=>{n.control=false;n.state='finished';history=true;n.info='已结束 · 已回读退出状态'});return false
 case 'reconcile':if(n.pending===1)(n.sent??=[]).push(n.draft)
 if(n.pending===1)n.draft=''
 feedback(n.pending===2?'已核实未提交，草稿保留':'已查到原回执，没有重发');n.pending=0;break
 case 'send':if(locked(n)||!n.control||!n.draft?.trim()){feedback('请接管并填写指令');return false}
 ;(n.sent??=[]).push(n.draft);n.draft='';n.state='working';break
 case 'sleep':n.control=false;n.state=n.state==='sleep'?'idle':'sleep';break
 case 'borrow':n.hold=false;break
 case 'offline':n.offline=!n.offline;n.hold=false;n.control=false;break
 case 'save':profiles=profiles.map((_,i)=>$('p'+i).value);feedback('路由已保存');break
 case 'create':promptForm('新建多仓工作区',label('分支名',input('branch','coast-notes'))+label('模拟第二个仓库重名','<input type="checkbox" name="conflict">'),'创建',v=>{if(!v.branch.trim())return '分支名不能为空';branch=v.branch;step=v.conflict?1:2});return false
 case 'resolve':confirmAction('继续第二个仓库？','重名分支已处理，不重复创建第一个仓库。','继续',()=>step=2);return false
 }
}
document.addEventListener('input',e=>{if(active===1&&e.target.id==='draft')activeNode().draft=e.target.value})
document.addEventListener('change',e=>{if(e.target.id==='topic'){filter=e.target.selectedIndex;selected=filter?1:2;tab=0;inspect=false;refresh();$('topic').focus()}})
function resize(){
 const canvas=document.querySelector('.canvas')
 if(!canvas||scale||canvas.clientWidth<548)return
 const ratio=Math.max(.88,Math.min(1,canvas.clientWidth/600,canvas.clientHeight/460))
 $('bounds').style.width=598*ratio+'px';$('bounds').style.height=458*ratio+'px';$('drawing').style.transform='scale('+ratio+')'
}
window.addEventListener('resize',resize)
modules[1]={
 links:[['工作台','SquareTerminal'],['默认 AI CLI','Settings2'],['工作区管理','FolderGit2'],['协作模式','Workflow']],
 sidebar,draw:homeView,act:homeAction,main:()=>page?'':'studio',
 enter(key){if(key.startsWith('task')){const n=nodes.find(n=>n.taskId===+key.slice(4));if(n){showNode(n,'tree:'+n.id);tab=1}}if(key==='order'){tab=0;relation=0;showNode(node(2),'tree:2')}},
 bind(t,v){
 let i=spaces.findIndex(s=>s.name==='海岸'&&s.host===v.step0)
 if(i===-1)i=spaces.push({name:'海岸',host:v.step0,branch:'main',color:'#58779c'})-1
 const mode=steps.indexOf(v.policy||'单人')
 const n={id:seq++,space:i,taskId:t.id,name:t.name,goal:t.name,branch:v.step1.split(' / ')[1],cli:v.step2.split(' · ')[0],method:{...templates[mode]},state:'working',info:'已接收任务 #'+t.id+' · '+steps[mode]+' v1'}
 nodes.push(n);expanded.add(i);return n.id
 },
 after(){resize();document.querySelectorAll('.tree .folder').forEach((row,i)=>{row.querySelector('button').setAttribute('aria-expanded',String(expanded.has(i)))})
 if(focusNext){focusNext=false;const panel=document.querySelector('.inspector');if(panel){panel.classList.add('enter');panel.scrollTop=0;if(getComputedStyle(document.querySelector('.graphPanel')).display==='none')focusOn('close')}}},
 keys(e){
 if(e.key==='Escape'){if(tab){tab=0;refresh();focusOn('session')}else if(inspect)homeAction('close');return}
 if(!e.target.closest('.tree,.canvas')||!e.key.startsWith('Arrow'))return
 const id=e.target.dataset.do||''
 if(/^expand:/.test(id)&&['ArrowRight','ArrowLeft'].includes(e.key)){e.preventDefault();const i=+id.split(':')[1];if(expanded.has(i)!==(e.key==='ArrowRight')){homeAction('expand',i);refresh()}return}
 const list=[...e.target.closest('.tree,.canvas').querySelectorAll('button:enabled')]
 e.preventDefault();list[Math.max(0,Math.min(list.length-1,list.indexOf(e.target)+(['ArrowLeft','ArrowUp'].includes(e.key)?-1:1)))]?.focus()
 }
}
})()
