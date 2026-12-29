;(() => {
const tools='vault_info notes_search notes_read memory_search notes_write memory_add tasks_list tasks_upsert memory_grep memory_context tasks_dispatch automations_list sessions_list sessions_interact automations_run tasks_respond memory_forget'.split(' ')
const presets=['只读知识库','个人助理','开发工作台','高级自定义']
let engine=true,reply=null,reference=false,enabled=false,mode=0,limit=16,preset=1,custom=new Set(tools.slice(0,4)),external=false,granted=false,revoked=false,host=false,sources=[],log=[],port=39801,allow=true
const chosen=()=>preset===3?[...custom]:tools.slice(0,[4,8,14][preset])
const count=()=>allow?chosen().length+(external?sources.filter(x=>x.published&&x.auth).length*12:0):0
const progressive=()=>mode===2||mode===0&&count()>limit
function gatewayView(){
 if(page===1)return head('资源授权')+box(row('当前主体 · 个人助手','只影响这个主体的可见集合',btn('allow',allow?'暂停授权':'恢复授权'))+row('SSH 主机 · 观测站','更改选择后保存，下次打开可回读',`<label><input id="hosts" type="checkbox" ${host?'checked':''}>授权访问</label>${btn('saveHost','保存')}`))+
 card('Vault SSH 配置管理权',`<div class="bar"><span class="flex">本地 CLI</span>${badge(granted?'已授权 · 本次会话':'未授权',granted?'ok':'')}${btn('grant',granted?'撤销':'授予管理权',granted?'danger':'primary')}</div>
 ${revoked?`<div class="callout bar">已撤销管理权 ${btn('restore','恢复管理权')}</div>`:''}`)+
 '<h2>各主体的实际权限</h2>'+box(row('本地 CLI',granted?'可管理配置':'无配置管理权',badge(host?'可访问观测站':'未授权主机'))+row('个人助手','不能修改配置或连接 SSH',badge(count()+' 个可见工具')))
 if(page===2)return head('外部 MCP',btn('external',external?'停用插件':'启用插件',external?'':'primary'))+(!external?'<div class="callout">插件默认关闭。启用后可管理外部来源，内置 MCP 仍由 AI 网关单独控制。</div>':
 `<div class="bar">${btn('add','添加服务','primary')}${btn('import','导入 JSON')}${btn('export','脱敏导出')}</div>
 ${sources.length?box(sources.map((s,i)=>row(`<span class="ell" title="${esc(s.name)}">${esc(s.name)}</span>`,`<span class="ell" title="${esc(s.url)}">${esc(s.url)}</span>`,badge(s.auth?s.published?'已发布 12 项':'已连接':'等待许可',s.auth?'ok':'warn')+btn('detail:'+i,'详情'))).join('')):'<div class="box">暂无来源，请先添加服务或导入配置。</div>'}
 <p class="note">每个示例上游提供 12 项工具。只有完成认证并明确发布才会进入授权目录。</p>`)
 if(page===3)return cliPanel()
 return head('AI 网关',btn('enable',enabled?'关闭 MCP':'开启 MCP',enabled?'':'primary'))+
 box(row('本机 MCP 服务','127.0.0.1:'+port+' /mcp',badge(enabled?'运行中':'未开启',enabled?'ok':'')+btn('config','设置'))+row('发现方式',['自动切换 · 超过 '+limit+' 项启用渐进发现','直接列出','渐进发现'][mode],badge(count()+' 项授权工具')+btn('test','测试目录','',!enabled)))+
 '<h2>工具开放范围</h2>'+`<div class="cols">${presets.map((p,i)=>btn('preset:'+i,`<div class="flex"><strong>${p}</strong><small>${['查看资料库、搜索笔记和记忆','新增与编辑笔记、记忆和任务','派发任务、查看计划和控制会话','逐项选择与授权'][i]}</small></div>${badge(([4,8,14,custom.size][i])+' 项')}`,'pick '+(preset===i?'active':''))).join('')}</div>
 ${preset===3?card('选择允许开放的工具',`<div class="cols">${tools.map((t,i)=>label(t,`<input type="checkbox" data-tool="${i}" ${custom.has(t)?'checked':''}>`)).join('')}</div>`):''}
 ${card('当前主体可发现的工具',`<p class="muted">示例资料库已启用记忆、任务、自动化与 HomeCLI。外部来源独立授权。</p><pre>${!enabled?'请先开启 MCP':!count()?'没有可用工具':progressive()?'huhu_tools_search\nhuhu_tools_invoke':chosen().join('  ')+(count()>chosen().length?'\n另有 '+(count()-chosen().length)+' 项外部工具':'')}</pre>`)}`
}
document.addEventListener('change',e=>{if(active!==2)return;const i=e.target.dataset.tool;if(i!==undefined){const name=tools[+i];e.target.checked?custom.add(name):custom.delete(name);reply=null;refresh();document.querySelector('[data-tool="'+i+'"]').focus()}})
function gatewayAction(cmd,a){
 const record=t=>{reply=null;log.push(t);feedback(t)}
 switch(cmd){
 case 'allow':allow=!allow;record(allow?'主体授权已恢复':'主体授权已暂停');break
 case 'preset':preset=+a;record('已选择'+presets[preset]);break
 case 'config':promptForm('发现设置',label('本机端口',input('port',port))+label('发现方式',select('mode',['自动切换','直接列出','渐进发现'],mode))+label('自动切换阈值',input('threshold',limit)),'保存',v=>{
 if(!Number.isInteger(+v.port)||v.port<1024||v.port>65535)return '请输入 1024 至 65535 的有效端口'
 if(!Number.isInteger(+v.threshold)||v.threshold<1||v.threshold>100)return '阈值应为 1 至 100 的整数'
 mode=$('mode').selectedIndex;limit=+v.threshold;port=+v.port;record('发现设置已保存')});return false
 case 'enable':enabled=!enabled;record(enabled?'MCP 已开启':'MCP 已关闭');break
 case 'test':confirmAction('目录测试',!count()?'当前主体没有可见工具':(progressive()?'渐进发现 · 两项元工具':'直接返回工具')+'，共 '+count()+' 项已授权。','记入审计',()=>record('已测试目录'));return false
 case 'external':external=!external;record(external?'外部 MCP 已启用':'外部 MCP 已停止');break
 case 'add':case 'import':
 promptForm(cmd==='add'?'添加服务':'导入 JSON',cmd==='add'?label('服务名称',input('name','观测资料 '+(sources.length+1)))+label('示例地址',input('url','https://example.invalid/mcp')):'<label>配置 JSON<textarea name="config">[{"name":"资料目录","url":"https://catalog.invalid/mcp"}]</textarea></label>','加入列表',v=>{
 let items;try{items=cmd==='add'?[v]:JSON.parse(v.config)}catch{return 'JSON 无效，请检查括号和引号'}
 if(!Array.isArray(items)||!items.length||items.some(x=>!x||typeof x.name!=='string'||!x.name.trim()||!/^https:\/\/[\w.-]+\.invalid(\/[\w/-]*)?$/.test(x.url)))return '请输入名称和 .invalid 示例地址'
 sources.push(...items.map(x=>({name:x.name,url:x.url,auth:false,published:false})));record('来源已添加，尚未开放')});return false
 case 'export':promptForm('脱敏导出',`<pre>${esc(JSON.stringify(sources.map(({name})=>({name,url:'https://example.invalid/mcp'})),null,2))}</pre>`,'完成',()=>{});return false
 case 'detail':{
 const s=sources[+a]
 promptForm('服务详情',`<b>${esc(s.name)}</b><span class="wrap">${esc(s.url)}</span>
 <label><input type="checkbox" name="permit" ${s.auth?'checked':''}>允许本机执行并模拟 OAuth</label>
 <label><input type="checkbox" name="publish" ${s.published?'checked':''}>发布 12 项工具</label>
 <label><input type="checkbox" name="remove">移除该服务</label>`,'保存',v=>{
 if(v.remove)sources.splice(+a,1)
 else{if(v.publish&&!v.permit)return '请先授权此来源';s.auth=!!v.permit;s.published=!!v.publish}record('来源状态已更新')});return false}
 case 'saveHost':host=$('hosts').checked;record('主机授权已保存');break
 case 'grant':case 'restore':if(granted){revoked=true;granted=false;record('管理权已撤销');break}
 confirmAction('授予配置管理权？','仅为本地 CLI 开放本次会话的 SSH 配置管理。','授予',()=>{granted=true;revoked=false;record('管理权已授予')});return false
 case 'read':readProgress();break
 case 'copy':copyPreview();return false
 case 'localEngine':engine=!engine;reply=null;break
 case 'skill':reference=!reference;break
 }}

function allowed(){return allow&&chosen().includes('sessions_list')}
function readProgress(){
 if(!engine||!order.available){reply='unavailable';log.push('查询未完成 · 服务不可用');return}
 if(!allowed()){reply='denied';log.push('访问被拒绝 · 未返回主题内容');return}
 reply=order.projection;log.push('sessions_list · progress · '+reply.revision)
}
function copyPreview(){
 const b=locate('copy')
 if(b.getAttribute('aria-busy')==='true')return
 b.setAttribute('aria-busy','true');b.textContent='复制中'
 // 只写入原型内的可选中文本，离开页面即丢弃这次反馈。
 setTimeout(()=>{
 if(!b.isConnected)return
 $('copyText').hidden=false;$('copyText').value=cliRead
 b.setAttribute('aria-busy','false');b.innerHTML='<span>'+icon('Check')+' 已复制</span>';b.classList.add('copied')
 feedback('已放入页内复制区，未改系统剪贴板')
 },220)
}
function cliPanel(){
 const stale=reply?.revision&&(!order.available||order.version!==reply.revision)
 return head('CLI 与审计',btn('localEngine',engine?'模拟 Engine 离线':'恢复 Engine'))+
 `<div class="bar">${badge('个人助手')}${badge(presets[preset])}${dot(engine?'ok':'warn',engine?'Engine 在线':'Engine 离线')}${badge(enabled?'MCP 已开启':'MCP 已关闭')}</div>`+
 box(row('读取随包说明','<code>huhu skills get huhu-homecli --reference collaboration</code>',btn('skill',reference?'收起说明':'读取说明'))+
 (reference?'<div class="item"><b>协作进度</b><p>从 Lead 所在宿主查询。离线时只可读取获准的 topic.md、manifest.tsv 和同号交回，无法确认实时进度。</p></div>':'')+
 row('查询主题进度','通过 sessions_list 读取 · 本地 CLI 与 MCP 独立启停',btn('section:0','工具开放')+btn('section:1','资源授权'))) +
 card('命令预览',`<pre>${cliRead}</pre><div class="bar">${dot(allowed()?'ok':'warn',!allow?'当前主体已暂停':allowed()?'可读取主题':'未开放 sessions_list')}<span class="flex"></span>${btn('copy',icon('Copy')+'模拟复制','roll')}${btn('read','查询进度','primary')}</div>
 <textarea hidden readonly id="copyText" aria-label="页内复制区"></textarea>
 ${reply==='denied'?'<p class="callout">访问被拒绝。需同时开放会话列表和当前主体授权。</p>':
 reply==='unavailable'?'<p class="callout">服务不可用，请核对连接后重查。未切换宿主。</p>':
 reply&&allowed()?`<div class="bar">${dot(stale?'warn':'ok',stale?'旧快照，请重新查询':'读取成功')}${badge(reply.revision)}${jump(1,'对照看板','order')}</div><pre>${esc(JSON.stringify(reply,null,2))}</pre>`:'<small>仅对演示数据执行只读查询。默认助理预设未开放会话列表，可到工具开放选择开发工作台。</small>'}`)+
 box(row('最近操作','当前资料库 · 不记录原始输出')+log.slice().reverse().map(x=>row(esc(x),'本地 CLI · 山海笔记')).join(''))
}
modules[2]={links:[['工具开放','Waypoints'],['资源授权','ShieldCheck'],['外部 MCP','Plug'],['CLI 与审计','SquareTerminal']],draw:gatewayView,act:gatewayAction,enter(key){if(key==='progress')page=3}}
})()
