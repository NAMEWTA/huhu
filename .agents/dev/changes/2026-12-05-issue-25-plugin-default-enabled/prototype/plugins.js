"use strict";

const $ = id => document.getElementById(id);
const icon = name => '<svg class="icon" aria-hidden="true"><use href="#ico-' + name + '"></use></svg>';
const escapeText = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const action = (key, label, primary = false, disabled = false) => '<button type="button" data-action="'+key+'"'+(primary?' class="primary"':'')+(disabled?' disabled':'')+'>'+label+'</button>';
const builtins = [
  ['tasks','任务','ListTodo','跟进任务、分类与依赖。'], ['notes','知识库','BookOpen','组织文档，记录项目知识。'],
  ['automations','自动化','Timer','管理内置与自建计划。'], ['inbox','收件箱','Inbox','把待整理的内容收进 Vault。'],
  ['ledger','账本','Wallet','查看账户和收支记录。'], ['mail','邮件','Mail','管理邮箱、草稿与往来邮件。'],
  ['safe','保险箱','LockKeyhole','管理 Vault 的保密条目。'], ['homecli','Home CLI','Terminal','管理本机工作区与终端会话。'],
  ['ssh','远程连接','Cable','管理 SSH 主机与终端。'], ['versioning','版本与同步','GitFork','查看版本与同步状态。'],
  ['mcp','MCP','Plug','管理工具接入与监听。']
];
const packages = {
  weekly: {id:'weekly',title:'周报汇总',glyph:'FileClock',desc:'按项目汇总往来邮件，生成周报草稿。',deps:['mail'],grants:['读取邮件摘要'],defaultOn:false},
  archive: {id:'archive',title:'会议归档',glyph:'BookMarked',desc:'把会议纪要整理到知识库。',deps:[],grants:['写入所选知识库文档'],defaultOn:false},
  lookup: {id:'lookup',title:'资料索引',glyph:'FileSearch',desc:'在请求检索时打开演示索引。',deps:[],grants:['查询索引'],defaultOn:true,onDemand:true}
};
const reasonText = {
  'plugin-disabled':'已按当前选择停用。','dependency-disabled':'所需依赖尚未运行。','missing-dependency':'所需依赖未安装。',
  'read-only':'只读 Vault 无法启动外部扩展。','hash-mismatch':'当前包内容已更改，请核对摘要与权限。',
  'untrusted':'当前设备尚未信任这个包。','cleanup-unconfirmed':'资源回收尚待确认，已停止接单。',
  'activation-failed':'启动失败，开启意图已保存。','awaiting-activation':'等待首次获授权的能力调用。','invalid-manifest':'扩展清单无法识别。'
};
function fresh(){
  const plugins = Object.fromEntries(builtins.map(([id,title,glyph,desc],index)=>[id,{id,title,glyph,desc,defaultOn:index<3,deps:[],grants:[],builtin:true}]));
  return {plugins:{...plugins,weekly:{...packages.weekly}},overrides:{},fault:{},started:{},digest:{weekly:1},trust:{weekly:1},readonly:false,loading:false,unrecognized:false,failWrite:false};
}
let vault=fresh(),origin='builtin',selected='tasks',section='installed',filter='all',query='',announced='',scenario='normal';
const scenarios={normal:'初始 Vault',deps:'启用依赖与连带停用',demand:'按需激活',changed:'外部包摘要改变',untrusted:'本机尚未信任',failed:'启动失败',cleanup:'回收待确认',write:'下次写入失败',missing:'缺少硬依赖',invalid:'清单无效',readonly:'只读 Vault',prefs:'偏好格式异常',alloff:'全部关闭',loading:'首屏加载中'};
function reset(value){
  vault=fresh(); origin='builtin'; selected='tasks'; section='installed'; filter='all'; query=''; announced=''; scenario=value;
  if(['deps','changed','untrusted','missing','invalid'].includes(value)){origin='external';selected='weekly';}
  if(value==='changed'||value==='untrusted'){vault.overrides.weekly=true;vault.overrides.mail=true;if(value==='changed')vault.digest.weekly++;else delete vault.trust.weekly;}
  if(value==='failed'){vault.overrides.tasks=true;vault.fault.tasks='activation-failed';}
  if(value==='cleanup'){vault.overrides.tasks=false;vault.fault.tasks='cleanup-unconfirmed';}
  if(value==='missing'){vault.plugins.weekly={...vault.plugins.weekly,deps:['未安装的适配器']};vault.overrides.weekly=true;}
  if(value==='invalid')vault.fault.weekly='invalid-manifest';
  if(value==='demand'){vault.plugins.lookup={...packages.lookup};vault.digest.lookup=vault.trust.lookup=1;selected='lookup';origin='external';}
  if(value==='readonly'){vault.readonly=true;vault.overrides.weekly=vault.overrides.mail=true;}
  if(value==='alloff')Object.keys(vault.plugins).forEach(id=>vault.overrides[id]=false);
  vault.loading=value==='loading';vault.unrecognized=value==='prefs';vault.failWrite=value==='write';render();
}
const desired = id => vault.overrides[id] ?? vault.plugins[id].defaultOn;
function reason(id){
  const p=vault.plugins[id],fault=vault.fault[id];
  if(fault==='invalid-manifest'||fault==='cleanup-unconfirmed')return fault;
  if(!desired(id))return 'plugin-disabled';
  if(p.deps.some(dep=>!vault.plugins[dep]))return 'missing-dependency';
  if(p.deps.some(dep=>reason(dep)!==null))return 'dependency-disabled';
  if(!p.builtin&&vault.readonly)return 'read-only';
  if(!p.builtin&&!vault.trust[id])return 'untrusted';
  if(!p.builtin&&vault.trust[id]!==vault.digest[id])return 'hash-mismatch';
  if(fault)return fault;
  if(p.onDemand&&!vault.started[id])return 'awaiting-activation';
  return null;
}
const runtime = id => !reason(id)?'运行中':reason(id)==='activation-failed'?'启动失败':reason(id)==='awaiting-activation'?'等待按需激活':!desired(id)?'已停用':'未运行';
const badge = id => '<span class="badge '+(!reason(id)?'good':reason(id)==='activation-failed'?'bad':'')+'">'+runtime(id)+'</span>';
const titleOf = id => vault.plugins[id]?.title??id;
function matchingPlugins(){
  return Object.values(vault.plugins).filter(p=>(origin==='builtin')===!!p.builtin)
    .filter(p=>(p.title+' '+p.id).toLowerCase().includes(query.toLowerCase()) &&
      (filter==='all'||(filter==='on')===desired(p.id)));
}
function syncDirectorySelection(){
  if(section==='installed' && !matchingPlugins().some(p=>p.id===selected))selected=matchingPlugins()[0]?.id || '';
  render();
}
function sidebar(){
  const origins=Object.values(vault.plugins),visible=matchingPlugins();
  const segment=(prefix,pairs,current)=>pairs.map(([value,label])=>'<button data-action="'+prefix+value+'" aria-pressed="'+(current===value)+'">'+label+'</button>').join('');
  return '<div class="dir-head"><h2>插件与扩展</h2><span class="tiny">'+(vault.loading?'…':origins.length)+'</span></div><div class="segment">'+segment('origin-',[['builtin','内置 '+builtins.length],['external','外部 '+(origins.length-builtins.length)]],origin)+'</div><label class="search">'+icon('Search')+'<input type="search" aria-label="搜索插件" placeholder="搜索插件…" value="'+escapeText(query)+'"></label><div class="filters" data-control-toolbar>'+segment('filter-',[['all','全部'],['on','期望开启'],['off','期望关闭']],filter)+'</div><div class="rows">'+(vault.loading?'<p class="empty">正在读取 Vault…</p>':visible.map(p=>'<button class="item" data-action="select-'+p.id+'" aria-current="'+(section==='installed'&&p.id===selected)+'">'+icon(p.glyph)+escapeText(p.title)+'<span aria-hidden="true" class="state-dot '+(!reason(p.id)?'dot-active':reason(p.id)==='activation-failed'?'dot-failed':'')+'"></span></button>').join('')||'<p class="empty">没有匹配的插件</p>')+'</div><p class="hint">'+(origin==='builtin'?'随应用交付 · 可按 Vault 启停':'本机安装 · 权限按包核对')+'</p>';
}
function renderDirectory(){
  const narrow=$('drawer').open, container=narrow?$('narrow-directory'):$('directory'),input=container.querySelector('input'),editing=document.activeElement===input&&input;
  const caret=editing?input.selectionStart:0;
  container.innerHTML=sidebar();
  if(editing){const freshInput=container.querySelector('input');freshInput.focus();freshInput.setSelectionRange(caret,caret);}
}
const head=(title,sub,tools='')=>'<div class="section-head"><div><h1>'+title+'</h1><p>'+sub+'</p></div><div class="flex">'+tools+'</div></div>';
function selectedPanel(){
  const p=vault.plugins[selected];if(!p)return '<p class="empty">没有匹配的插件。</p>';
  const why=reason(p.id),report=why?reasonText[why]:'已就绪。已获授权的入口可使用此插件。';
  const deps=p.deps.map(titleOf).map(escapeText).join('、')||'无';
  let recovery='';
  if(['untrusted','hash-mismatch'].includes(why))recovery=action('trust','核对权限并重新信任',true,vault.readonly);
  if(why==='activation-failed'||why==='cleanup-unconfirmed')recovery=action('retry',why==='cleanup-unconfirmed'?'重试资源回收':'重试启动',true,vault.readonly);
  if(why==='awaiting-activation')recovery=action('activate','使用已授权的检索能力',false,vault.readonly);
  if(why==='dependency-disabled'&&p.deps.some(dep=>!desired(dep)))recovery=action('enabledeps','查看并启用依赖',false,vault.readonly);
  return '<article class="card"><div class="summary"><span class="glyph">'+icon(p.glyph)+'</span><div><h2>'+escapeText(p.title)+'</h2><span class="hint">'+p.id+' · '+(p.builtin?'内置功能':'外部扩展')+'</span></div>'+badge(p.id)+'</div><p style="margin-top:13px">'+p.desc+'</p><div class="setting"><div><h3>在此 Vault 启用</h3><small>'+('默认'+(p.defaultOn?'开启':'关闭'))+' · '+(Object.hasOwn(vault.overrides,p.id)?'用户选择':'跟随插件默认')+'</small></div><button type="button" class="switch" role="switch" aria-label="在此 Vault 启用" aria-checked="'+desired(p.id)+'" data-action="toggle" '+(vault.readonly?'disabled':'')+'></button></div><div class="'+(why&&desired(p.id)&&why!=='awaiting-activation'||why==='cleanup-unconfirmed'?'warning':'note')+'">'+report+(why?.includes('dependency')?' 所需插件：'+deps:'')+'</div><div class="actions">'+action('restore',icon('RotateCcw')+'恢复插件默认',false,vault.readonly||!Object.hasOwn(vault.overrides,p.id))+recovery+'</div></article><section class="card"><h2>权限与运行</h2><table><tbody>'+[['选择来源',Object.hasOwn(vault.overrides,p.id)?'用户选择':'清单默认'],['激活时机',p.onDemand?'首次获授权的能力调用':'打开 Vault'],['硬依赖',deps],['所需权限',p.builtin?'内置清单':p.grants.join('、')],...(p.builtin?[]:[['本机信任',vault.trust[p.id]===vault.digest[p.id]?'已核对当前包':'需重新核对']])].map(([k,v])=>'<tr><th scope="row">'+k+'</th><td>'+v+'</td></tr>').join('')+'</tbody></table></section>';
}
function render(){
  const focusAction=document.activeElement?.closest('#content button')?.dataset.action;
  if(section==='installed'&&!matchingPlugins().some(p=>p.id===selected))selected=matchingPlugins()[0]?.id || '';
  renderDirectory(); const home=section==='home',discover=section==='discover';
  document.querySelectorAll('.rail button').forEach(b=>{const isHome=b.dataset.action==='home';b.innerHTML=icon(isHome?'House':'Blocks');b.setAttribute('aria-current',(home===isHome)?'page':'false');});
  const content=$('content'),goHome=action('home','固定卡片'),goInstalled=action('installed','返回插件中心');
  if(home)content.innerHTML=head('固定卡片','演示 Vault 的工作台首页。',goInstalled)+'<div class="card"><h2>我的任务</h2><p class="note">'+(vault.loading?'正在读取 Vault…':reason('tasks')?'任务插件已停用，卡片数据暂停更新。':'任务插件运行中，卡片可用。')+'</p>'+action('manage-tasks','管理任务插件')+'</div>';
  else if(discover)content.innerHTML=head('发现外部扩展','在安装前核对这个包所需的权限。',goInstalled)+['archive','lookup','weekly'].map(id=>{const p=packages[id];return '<article class="card catalog"><div class="flex"><span class="glyph">'+icon(p.glyph)+'</span><div><h2>'+p.title+'</h2><p>'+p.desc+'</p></div></div>'+(vault.plugins[id]?action('select-'+id,'查看已安装'):action('install-'+id,'预览安装',true,vault.readonly))+'</article>';}).join('');
  else content.innerHTML=head('插件中心','管理此 Vault 的内置功能与已安装扩展。',goHome+action('discover',icon('Package')+'发现插件',true))+(vault.readonly?'<p class="warning">此 Vault 为只读，可查看当前选择与运行情况。</p>':'')+(vault.unrecognized?'<p class="warning">无法识别插件偏好，现按清单默认展示。下次手动更改将按新格式保存。</p>':'')+(vault.loading?'<div class="card"><p>正在读取插件状态…</p>'+action('loaded','模拟列表到达')+'</div>':selectedPanel());
  $('notice').textContent=announced;
  if(focusAction)content.querySelector('[data-action="'+focusAction+'"]:enabled')?.focus({preventScroll:true});
}
function update(notice=''){announced=notice;render();}
const modal=$('modal');
let returnAction;
function showDialog(title,html){
  if(!modal.open)returnAction=document.activeElement?.closest('[data-action]')?.dataset.action||document.activeElement?.id;
  $('dialog-body').innerHTML='<h2 id="dialog-title">'+title+'</h2>'+html;
  if(!modal.open)modal.showModal();
  const focusable=modal.querySelector('[data-action="cancel"]')||modal.querySelector('select,button,input');focusable?.focus();
}
modal.addEventListener('close',()=>{const dest=returnAction&&(document.querySelector('#content [data-action="'+returnAction+'"]')||document.getElementById(returnAction)||document.querySelector('#content h1'));if(dest){if(dest.tagName==='H1')dest.tabIndex=-1;dest.focus();}});
const cancel=()=>modal.close();
function commit(fn,message){
  if(vault.readonly){update('Vault 只读。');return;}
  if(vault.failWrite){vault.failWrite=false;update('写入失败，已重新读取原状态。可以重试。');return;}
  fn();vault.unrecognized=false;update(message);
}
function walk(id,reverse=false){
  const found=new Set();function visit(current){
    const next=reverse?Object.values(vault.plugins).filter(p=>p.deps.includes(current)).map(p=>p.id):vault.plugins[current]?.deps||[];
    for(const dep of next)if(!found.has(dep)){found.add(dep);visit(dep);}
  }visit(id);return [...found];
}
let pending;
function changeSelection(mode){
  const p=vault.plugins[selected],next=mode==='restore'?p.defaultOn:mode==='enabledeps'||!desired(p.id);
  const closure=walk(p.id,!next),absent=next?closure.filter(id=>!vault.plugins[id]):[];
  if(absent.length){update('缺少依赖：'+absent.join('、')+'。请先安装依赖。');return;}
  const affected=closure.filter(id=>next?!desired(id):reason(id)===null||reason(id)==='awaiting-activation');
  pending={id:p.id,next,mode,affected};
  if(affected.length){showDialog(next?'同时启用所需插件？':'以下插件将暂停运行','<p>'+escapeText(p.title)+(next?' 需要同时启用':' 的选择将影响')+'</p><ul>'+affected.map(id=>'<li>'+escapeText(titleOf(id))+'</li>').join('')+'</ul><p class="hint">'+(next?'确认后一次保存这些选择。':'依赖者保留自己的开启意图，依赖恢复后可继续运行。')+'</p><div class="actions">'+action('cancel','取消')+action('confirm-change','确认',true)+'</div>');}
  else applySelection();
}
function applySelection(){const {id,next,mode,affected}=pending;commit(()=>{if(mode==='restore')delete vault.overrides[id];else vault.overrides[id]=next;if(next)affected.forEach(dep=>vault.overrides[dep]=true);if(!next){delete vault.started[id];if(vault.fault[id]==='activation-failed')delete vault.fault[id];}},'已更新插件选择。');}
const digests = ['32a69ab1bffc735bc8ecbbd6dca6c8dd8fb51723b4768093417dfb3ab418b8e1','5fc4e2d7983cdf1ee742e02a9372482764bf52112b3dcbb5fbd90d76c323170b'];
const dig = n => digests[n-1] || 'aa771b8afae779ad'.repeat(3) + n.toString(16).padStart(16, '0');
let trustPreview;
function trustDialog(stale=false){
  const p=vault.plugins[selected];trustPreview=vault.digest[p.id];
  showDialog('核对当前扩展包','<p>'+p.title+' · 版本 1.0</p>'+(stale?'<p class="warning">内容再次变化。请重新核对下面的摘要。</p>':'')+'<p>内容摘要 <code>'+dig(trustPreview)+'</code></p><p>请求权限：'+p.grants.join('、')+'</p><div class="actions">'+action('cancel','取消')+action('trust-confirm','信任此内容',true)+'</div><details><summary>模拟包更新</summary>'+action('trust-change','在核对期间更新包')+'</details>');
}
function installDialog(id){
  const p=packages[id];pending={id};
  showDialog('安装 '+p.title,'<p>'+p.desc+'</p><p>版本 1.0 · 内容摘要 <code>'+dig(1)+'</code></p><p>申请权限：'+p.grants.join('、')+'</p><p class="note">普通安装后将跟随清单，默认'+(p.defaultOn?'开启':'关闭')+'。</p><label class="block"><span><input type="checkbox" id="after-install"> 安装后显式启用</span></label><div class="actions">'+action('cancel','取消')+action('install-confirm','授权并安装',true)+'</div>');
}
function openDemo(){
  showDialog('原型演示设置','<p class="hint">选择场景会重置当前模拟 Vault。</p><label class="block">场景<select id="scenario">'+Object.entries(scenarios).map(([key,label])=>'<option value="'+key+'" '+(scenario===key?'selected':'')+'>'+label+'</option>').join('')+'</select></label><label class="block">界面密度<select id="density">'+[['compact','紧凑'],['default','标准'],['touch','触控']].map(([v,t])=>'<option value="'+v+'" '+(document.documentElement.dataset.density===v?'selected':'')+'>'+t+'</option>').join('')+'</select></label><div class="actions">'+action('cancel','关闭')+action('apply-demo','载入场景',true)+'</div>');
}
function choose(id){
  selected=id;origin=vault.plugins[id].builtin?'builtin':'external';section='installed';filter='all';query='';if($('drawer').open)$('drawer').close();update();
}
function dispatch(key){
  if(key==='cancel'){cancel();return;}
  if(key==='apply-demo'){let mode=$('scenario').value;document.documentElement.dataset.density=$('density').value;cancel();reset(mode);return;}
  if(key==='install-confirm'){const id=pending.id,enabled=$('after-install').checked;cancel();commit(()=>{vault.plugins[id]={...packages[id]};vault.digest[id]=vault.trust[id]=1;if(enabled)vault.overrides[id]=true;choose(id);},'已安装，权限与选择已更新。');return;}
  if(key==='trust-confirm'){if(vault.digest[selected]!==trustPreview){trustDialog(true);return;}cancel();commit(()=>vault.trust[selected]=trustPreview,'已信任本次核对的包。');return;}
  if(key==='trust-change'){vault.digest[selected]++;modal.querySelector('details').open=false;return;}
  if(key==='confirm-change'){cancel();applySelection();return;}
  if(key.startsWith('select-')){choose(key.slice(7));return;}
  if(key.startsWith('install-')){installDialog(key.slice(8));return;}
  if(key.startsWith('origin-')){origin=key.slice(7);filter='all';query='';syncDirectorySelection();return;}
  if(key.startsWith('filter-')){filter=key.slice(7);syncDirectorySelection();return;}
  if(key==='toggle'||key==='restore'||key==='enabledeps'){changeSelection(key);return;}
  if(key==='trust'){trustDialog();return;}
  if(key==='retry'){commit(()=>delete vault.fault[selected],'已重新核对运行状态。');return;}
  if(key==='activate'){vault.started[selected]=true;update('模拟授权调用已执行。');return;}
  if(key==='loaded'){vault.loading=false;update('当前 Vault 的列表已就绪。');return;}
  if(key==='manage-tasks'){choose('tasks');return;}
  if(['home','installed','discover'].includes(key)){section=key;update();}
}
document.addEventListener('click',event=>{const button=event.target.closest('button[data-action]');if(button&&!button.disabled)dispatch(button.dataset.action);});
document.addEventListener('input',event=>{if(event.target.type==='search'){query=event.target.value;syncDirectorySelection();}});
$('appearance').onclick=()=>{const root=document.documentElement;root.dataset.mode=root.dataset.mode==='dark'?'light':'dark';};
$('demo').onclick=openDemo;
$('open-list').onclick=()=>{$('drawer').showModal();renderDirectory();};
$('close-list').onclick=()=>$('drawer').close();
$('drawer').addEventListener('close',()=>{renderDirectory();$('open-list').focus();});
window.matchMedia('(min-width:820px)').addEventListener('change',event=>{if(event.matches&&$('drawer').open)$('drawer').close();});
render();
