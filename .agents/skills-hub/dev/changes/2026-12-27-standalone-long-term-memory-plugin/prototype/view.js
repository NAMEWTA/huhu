let facts=[
{id:3,text:'记录潮位时同时保留当地时区和 UTC。',scope:0,kind:'长期',at:'12 月 27 日'},
{id:2,text:'记录潮位时同时保留当地时区和 UTC。',scope:0,kind:'长期',at:'12 月 27 日'},
{id:1,text:'周五前寄出第二批水样。',scope:1,kind:'临时',at:'12 月 23 日'}]
const files=['USER.md','MEMORY.md','每日笔记','人物档案','主题 Wiki']
const docs=['喜欢简短的中文摘要。','海岸项目 · 保留原始数据和采样时区。','12 月 27 日 · 整理潮位记录。','林溪 · 负责沿岸水样复核。','潮位观测 · 按站点归纳记录。']
let serial=3,keyword='',scope=0,opened=0,broken=true,preview=null,archive=[],run=0,config=['继承 HomeCLI','无向量','每日 03:00'],deleted=new Set(),cursor=17
const projects=['海岸观测','水样登记']
function results(){
 const hits=facts.filter(f=>(scope===0||f.scope+1===scope)&&f.text.toLowerCase().includes(keyword.toLowerCase()))
 return hits.length?box(hits.map(f=>row(esc(f.text),projects[f.scope]+' · '+f.kind+' · 来源时间 '+f.at+' · 台北时间'+(f.scope?' · 其他项目':''),btn('edit:'+f.id,'编辑')+btn('forget:'+f.id,'遗忘','danger'))).join('')):'<div class="box stack">没有匹配的记忆。'+btn('clear','清除筛选')+'</div>'
}
function memoryView(){
 if(page===1)return head('记忆文件')+tabs('file',files,opened)+card(files[opened],`<label>内容<textarea id="body" rows="9">${esc(docs[opened])}</textarea></label><div class="actions">${btn('save','保存','primary')}</div>`)
 if(page===2)return head('睡眠巩固',btn('preview','预览本次变更','primary'))+
 box(row('下一次计划',config[2]+' · 由自动化调度',badge('已执行 '+run+' 批'))+row('已归档',archive.length+' 条 · 保留 30 天',btn('archives','查看归档')))+
 (preview===null?'<div class="note">只合并相同来源时间的重复记录。先预览，再决定是否执行。</div>':
 card('变更预览',preview.length?`<p>将归档 ${preview.length} 条重复记忆，更新「潮位观测」主题页。</p><p>${esc(preview[0].text)}</p><div class="bar">${btn('cancelPreview','取消') }${btn('rollback','模拟写入失败') }${btn('run','执行巩固','primary')}</div>`:'没有符合条件的条目。'))
 if(page===3)return head('30 天归档')+(archive.length?box(archive.map(f=>row(esc(f.text),'批次 '+f.batch+' · '+f.at,btn('restore:'+f.id,'单条恢复')+btn('batch:'+f.batch,'恢复本批'))).join('')):'<div class="box">暂无归档 · 执行巩固后可在此恢复。</div>')
 if(page===4)return head('记忆设置')+card('提取与检索',label('默认 AI CLI',select('provider',['继承 HomeCLI','Codex','Claude Code','Pi','Antigravity CLI'],config[0]))+label('嵌入模式',select('embedding',['无向量','本地模型','远程服务'],config[1]))+'<p class="note">选择远程服务会向已配置的提供方发送待嵌入文本。本页仅做模拟。</p>'+label('睡眠计划',select('schedule',['每日 03:00','仅手动'],config[2]))+btn('saveConfig','保存设置','primary'))+box(row('当前配置',config.join(' · ')))
 return head('长期记忆',btn('new','新建记忆','primary'))+
 (broken?`<div class="callout bar"><div class="flex"><b>提取受阻 · 提供方拒绝访问</b><small>上次成功停在第 ${cursor} 轮，手工写入与检索仍可用。</small></div>${btn('recover','恢复并补提')}</div>`:
 box(row('已提取至第 '+cursor+' 轮','最近一次同步成功',badge('正常','ok'))))+
 `<form id="find" class="bar"><input aria-label="搜索记忆" id="query" class="flex" value="${esc(keyword)}" placeholder="搜索记忆原文" style="flex-basis:140px"><label>项目${select('scope',['全部项目',...projects],scope)}</label><button>搜索</button>${btn('clear','清除')}</form>
 <div class="bar"><h2 class="flex">记忆流</h2>${badge(config[1]==='无向量'?'词检索':config[1])}${btn('export','导出全部')}</div>
 ${results()}<p class="note">保存时间不等于事件发生或截止时间。搜索结果只显示匹配切片。</p>`
}
document.addEventListener('submit',e=>{if(e.target.id==='find'){e.preventDefault();keyword=$('query').value.trim();scope=$('scope').selectedIndex;refresh()}})
function memoryAction(cmd,a){
 switch(cmd){
 case 'clear':keyword='';scope=0;break
 case 'new':case 'edit':{
 const item=facts.find(f=>f.id===+a)
 promptForm(item?'编辑记忆':'新建记忆',label('记忆内容',input('fact',item?.text||''))+label('项目',select('project',projects,item?.scope||0))+label('类型',select('kind',['长期','临时'],item?.kind||0)),'保存',v=>{
 if(!v.fact.trim())return '请填写记忆'
 if(deleted.has(v.fact.trim()))return '内容已被遗忘，请先核实来源'
 const data={text:v.fact.trim(),scope:$('project').selectedIndex,kind:v.kind}
 if(item)Object.assign(item,data);else facts.unshift({...data,id:++serial,at:'今天'})
 preview=null;keyword='';scope=0;feedback('已保存，可在记忆流回读')});return false}
 case 'forget':confirmAction('遗忘此条记忆？','将阻止后续自动提取相同内容。','遗忘',()=>{deleted.add(facts.find(f=>f.id===+a).text);facts=facts.filter(f=>f.id!==+a);preview=null});return false
 case 'recover':broken=false;cursor++;if(!deleted.has('待复核的样本需要保留原标签。'))facts.unshift({id:++serial,text:'待复核的样本需要保留原标签。',scope:0,kind:'长期',at:'今天'});break
 case 'file':opened=+a;break
 case 'save':docs[opened]=$('body').value;feedback('文件已保存');break
 case 'preview':preview=facts.filter((v,i)=>facts.slice(0,i).some(k=>k.text===v.text&&k.at===v.at&&k.scope===v.scope));break
 case 'rollback':feedback('写入失败，原始记录和 Wiki 均未改变');break
 case 'run':run++;archive.push(...preview.map(v=>({...v,batch:run})));facts=facts.filter(v=>!preview.includes(v));docs[4]+='\n第 '+run+' 批 · '+preview[0].text;preview=null;feedback('已巩固，可按批次恢复');break
 case 'archives':page=3;break
 case 'cancelPreview':preview=null;break
 case 'restore':case 'batch':{
 const picked=archive.filter(f=>cmd==='restore'?f.id===+a:f.batch===+a)
 if(picked.some(f=>deleted.has(f.text))){feedback('与遗忘记录冲突，未恢复');return false}
 facts.push(...picked);facts.sort((x,y)=>y.id-x.id);archive=archive.filter(f=>!picked.includes(f));preview=null;keyword='';scope=page=0;feedback('已恢复 '+picked.length+' 条');break}
 case 'saveConfig':config=[$('provider').value,$('embedding').value,$('schedule').value];feedback('设置已保存');break
 case 'export':promptForm('导出预览 · 共 '+facts.length+' 条',`<pre>${esc(facts.map(f=>f.text).join('\n'))}</pre>`,'关闭',()=>{});return false
 }}
start([['记忆流','Brain'],['档案与 Wiki','BookOpen'],['睡眠巩固','Moon'],['归档','Archive'],['设置','Settings2']],memoryView,memoryAction)
