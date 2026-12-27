const machines=['书房电脑','旅行笔记本']
let machine=0,profiles=['Codex','Pi','Claude Code'],branch='',step=0,conflict=false
const sessions=machines.map((m,i)=>({state:i?'离线':'等待输入',text:'',sent:[],size:90,hold:false,count:0}))
const session=()=>sessions[machine]
function homeView(){
 const s=session()
 if(page===1)return head('默认 AI CLI')+card('执行路由',`<p class="muted">插件可选择独立目标，未指定时继承此处设置。</p>
 ${['主用','日常处理','快速处理'].map((p,i)=>label(p,select('p'+i,['Codex','Claude Code','Pi','Antigravity CLI'],profiles[i]))).join('')}
 <div class="actions">${btn('save','保存路由','primary')}</div>`)+box(row('当前配置',profiles.join(' / ')))
 if(page===2)return head('多仓工作区',btn('create','新建工作区','primary'))+box(row('山海笔记','2 个子仓 · 手册、数据',badge('本机','ok'))+(branch?row(esc(branch),'手册 · '+(step?'已创建':'待创建')+'　数据 · '+(step===2?'已创建':'名称冲突'),step===2?badge('2 / 2 就绪','ok'):btn('resolve','处理冲突')):''))+
 (step===1?'<div class="callout">已保留第一个子仓的工作成果。处理第二处冲突后只继续未完成的步骤。</div>':'')
 return head('会话',badge(s.state,s.state==='等待输入'?'ok':'warn'))+`<div class="bar">${tabs('host',machines,machine)}<span class="flex"></span>${btn('offline',s.state==='离线'?'重新连接':'模拟离线')}</div>
 <section class="box stack"><div class="bar"><b>山海笔记 / Codex</b><span class="flex"></span>${badge(s.size+' 列') }${btn('borrow',s.hold?'归还尺寸':'模拟手机输入','',s.state==='离线')}</div>
 <pre class="terminal" tabindex="0">› 整理海岸观测记录\n\n已对齐 12 份表格，等待确认时区。\n${s.sent.map(x=>'\n› '+esc(x)).join('\n')}\n\n${s.state==='休眠'?'会话已休眠，保留历史。':s.state==='离线'?'连接已断开，草稿仍在本机。':'_ '}</pre>
 <label>追加指令<textarea id="draft" placeholder="输入补充说明">${esc(s.text)}</textarea></label>
 <div class="bar">${btn('sleep',s.state==='休眠'?'唤醒':'休眠','',s.state==='离线'||s.state==='待核对')}${btn('fail','模拟未提交','',s.state!=='等待输入')}<span class="flex"></span>${btn('submit',s.state==='待核对'?'核对投递':'发送','primary',s.state==='离线'||s.state==='休眠')}</div>
 <div class="small">已提交 ${s.count} 次 · 仅演示投递状态，不运行命令</div></section>`
}
document.addEventListener('input',e=>{if(e.target.id==='draft')session().text=e.target.value})
function homeAction(cmd,id){
 const s=session()
 switch(cmd){
 case 'host':machine=+id;break
 case 'borrow':s.hold=!s.hold;s.size=s.hold?42:90;break
 case 'offline':s.state=s.state==='离线'?'等待输入':'离线';s.hold=false;s.size=90;break
 case 'sleep':s.state=s.state==='休眠'?'等待输入':'休眠';break
 case 'fail':if(!s.text)s.text='保留原始潮位记录';s.state='待核对';break
 case 'submit':
 if(s.state==='待核对'){s.state='等待输入';feedback('已确认未提交，草稿保留');break}
 if(!s.text.trim()){feedback('请输入指令');$('draft').focus();return false}
 s.sent.push(s.text);s.count++;s.text='';break
 case 'save':profiles=profiles.map((_,i)=>$('p'+i).value);feedback('路由已保存');break
 case 'create':promptForm('新建多仓工作区',label('分支名',input('branch','coast-notes'))+label('模拟第二个仓库重名','<input type="checkbox" name="conflict">'),'创建',v=>{if(!v.branch.trim())return '分支名不能为空';branch=v.branch;step=v.conflict?1:2});return false
 case 'resolve':confirmAction('继续第二个仓库？','模拟重名分支已处理，不重复创建第一个仓库。','继续',()=>step=2);return false
 }
}
start([['机器与会话','SquareTerminal'],['默认 AI CLI','Settings2'],['工作区','FolderGit2']],homeView,homeAction)
