const hosts=['书房电脑','旅行笔记本']
let active=0,sub=0,issued=false,requested=false,invitation='',error='',mobile='home',resident=false
let relay='https://relay.example.invalid',inviteIndex=0,denyCamera=false
const device=()=>({enabled:true,paired:true,forgotten:false,alias:'',control:true,online:true,lan:false,rtc:false,revoked:false,answered:false,done:false,submitted:'',draft:'',stopped:false,pending:'',last:'',events:[],until:0})
const states=[device(),device()]
const current=()=>states[active]
function hostPanel(s){
 const invite=s.enabled&&issued?card('等待设备配对',`<div class="row"><svg role="img" aria-label="不可扫描的示意图" width="76" height="76" viewBox="0 0 11 11">${Array.from({length:121},(_,i)=>i%4===1||i%7===3||i%5===1?`<rect x="${i%11}" y="${Math.floor(i/11)}" width="1" height="1" fill="currentColor"/>`:'').join('')}</svg><div><b>示意码 · 请点手机上的模拟扫码</b><small>一次有效 · 手动输入 ${invitation}</small></div></div>
 ${requested?`<p>小米手机希望访问「山海笔记」</p><div class="bar">${btn('reject','拒绝')}${btn('approve','只读配对','primary')}</div>`:btn('expire','模拟邀请过期')}`):''
 const devices=box(row('小米手机',s.paired?(s.control?'会话控制与任务答复':'只读'):'未绑定',
 s.paired?`<div class="bar">${btn('control',s.control?'设为只读':'允许控制','',!s.enabled)}${btn('revoke','撤销','danger')}</div>`:badge(s.revoked?'已撤销':'未配对'))+row('备用手机','只读 · 独立授权',badge(s.enabled?'已连接':'离线',s.enabled?'ok':'')))
 return `<div class="stack" id="hostPanel">
 ${head('远程访问',btn('enable',s.enabled?'停用插件':'启用插件',s.enabled?'':'primary'))}
 <div class="bar"><span class="kicker">宿主</span><strong>${hosts[active]}</strong>${badge(s.enabled?'运行中':'已停用',s.enabled?'ok':'')}</div>
 ${s.enabled?`<div class="note">当前示例已有两台手机。签发邀请后，在手机端模拟扫码或粘贴，随后回到电脑批准。</div>
 <div class="bar">${btn('invite',issued?'重新签发':'生成配对邀请','primary')}${btn('relay','配置中继')}</div>`:'<div class="callout">中继、局域网监听和探测已停止。网页访问设置不受影响。</div>'}
 ${invite}<h2>已授权设备</h2>${devices}
 ${box(row('关闭窗口后保持运行',resident?'退出应用才停止 Engine':'关闭窗口按当前宿主默认行为处理',btn('stay',resident?'已开启':'未开启',resident?'active':''))+row('局域网直连','仅向已授权手机开放',btn('lan',s.lan?'已允许':'允许','',!s.enabled))+row('WebRTC 直连','不可用时保留加密中继',btn('rtc',s.rtc?'已允许':'允许','',!s.enabled)))}
 ${page===1?diagnostics(s):btn('diagnose','查看连接诊断')}
 </div>`
}
function route(s){return !s.enabled||!s.online||!s.paired?'离线':s.lan?'局域网 · 3 ms':s.rtc?'WebRTC · 24 ms':'中继 · 68 ms'}
function diagnostics(s){return card('连接路由诊断',`<b>${route(s)}</b><small>${esc(relay)}</small>${s.events.slice(-4).map(t=>`<div class="small">${esc(t)}</div>`).join('')||'暂无切换记录'}${btn('drop',s.online?'模拟断线':'重新连接','',!s.enabled||!s.paired)}`)}
function phonePanel(s){
 const alive=s.enabled&&s.online&&s.paired
 const writable=alive&&s.control&&!s.pending
 let content=''
 if(mobile==='pair'||requested){
 content=`<h2>配对电脑</h2>${requested?`<div class="callout">${hosts[active]} · 山海笔记<br>请在电脑上批准配对</div>`:
 `${btn('scan','模拟扫码','primary',denyCamera)}${btn('camera',denyCamera?'恢复相机权限':'模拟拒绝相机权限')}
 ${denyCamera?'<small>相机不可用，可粘贴电脑上的示例码。</small>':''}
 ${label('手动输入示例码',input('pairCode','','仅接受本页生成的示例码'))}${btn('paste','核对目标')}`}
 ${error?`<div role="alert" class="danger">${error}</div>`:''}${btn('back','取消配对')}`
 }else if(!s.paired||s.forgotten){
 content=`<h2>${s.revoked?'授权已撤销':'已移除本机记录'}</h2><p>${s.revoked?'请在电脑上重新签发邀请。':'电脑上的设备授权需单独撤销。'}</p>${btn('pair','重新配对','primary')}`
 }else{
 content=`<div class="bar">${badge(route(s),alive?'ok':'warn')}${badge(s.control?'可控制':'只读')}<span class="flex"></span>${btn('drop',s.online?'断线':'重连','',!s.enabled)}</div>
 ${!alive?'<div class="callout">当前离线 · 保留草稿，不能提交新操作。</div>':''}
 ${s.pending?`<div class="callout stack tight">待核对 · ${s.pending}<small>保留原操作，恢复连接后查回执。</small>${btn('receipt','查询原回执','',!alive)}</div>`:''}
 ${tabs('tab',['待处理','会话','设备'],sub)}
 ${sub===0?`<span class="kicker">任务 #26 · ${s.done?'已完成':s.answered?'交付待确认':'等你回答'}</span>
 <h2>整理海岸观测记录</h2>
 <div class="box stack tight"><strong>Codex · ${hosts[active]}</strong>
 <p>${s.done?'交付已确认，未开启新运行。':s.answered?'已按回复补齐潮位对应的时区，等待确认。':'附表要保留当地时间吗？'}</p>
 ${s.answered?`<small>我的答复 · ${esc(s.submitted)}</small>`:''}</div>
 ${s.done?(Date.now()<s.until?btn('undo','撤销完成 · 8 秒内','',!writable):''):s.answered?btn('done','确认交付','primary',!writable):
 `<label>答复<textarea id="reply" placeholder="输入答复" ${!s.control||s.pending?'disabled':''}>${esc(s.draft)}</textarea></label>
 <div class="bar">${btn('answer','发送答复','primary',!writable)}${btn('lost','模拟提交后断线','',!writable)}</div>`}`:
 sub===1?`<h2>HomeCLI</h2><pre tabindex="0" class="terminal">山海笔记 / Codex\n› 会话 #26 · 90 列\n${s.stopped?'已停止':s.last?'已接收 · '+esc(s.last):'正在查看观测表…'}</pre>
 ${label('追加指令',input('cmd',s.command||'','输入补充说明'))}<div class="bar">${btn('send','继续会话','primary',!writable||s.stopped)}${btn('stop',s.stopped?'已停止':'停止','danger',!writable||s.stopped)}</div>`:
 `${diagnostics(s)}${btn('name','修改本机备注')}${btn('forget','移除本机记录','danger')}`}`
 }
 return `<section class="phone stack" id="phonePanel"><div class="row phoneTop"><b>09:41</b><span class="flex"></span>Android · 模拟</div>
 <div class="row"><div class="flex"><label>当前主机${select('machine',hosts.map((h,i)=>states[i].alias||h),active)}</label></div>${btn('pair','配对')}</div>${content}</section>`
}
document.addEventListener('input',e=>{
 if(e.target.id==='reply')current().draft=e.target.value
 if(e.target.id==='cmd')current().command=e.target.value
})
function cancelPair(){mobile='home';requested=false;error=''}
document.addEventListener('change',e=>{if(e.target.id==='machine'){
 active=e.target.selectedIndex;issued=false;cancelPair();sub=0;refresh()
}})
function remoteAction(cmd,a){
 const s=current()
 const log=text=>s.events.push(text)
 const answer=()=>{s.answered=true;s.submitted=s.draft;s.draft=''}
 switch(cmd){
 case 'enable':s.enabled=!s.enabled;issued=false;cancelPair();s.online=s.enabled;log(s.enabled?'插件已启动':'插件停用，已释放连接');break
 case 'invite':issued=true;requested=false;invitation='HUHU-'+(++inviteIndex+2600);mobile='pair';error='';break
 case 'expire':issued=requested=false;error='邀请已过期，请重新签发';break
 case 'pair':mobile='pair';break
 case 'camera':denyCamera=!denyCamera;break
 case 'scan':case 'paste':
 if(!issued||cmd==='paste'&&$('pairCode').value.trim()!==invitation){error='邀请无效，请核对电脑上的示例码';break}
 confirmAction('核对配对目标',hosts[active]+' · 山海笔记。批准后替换此设备原绑定。','请求配对',()=>{requested=true;error=''});return false
 case 'back':cancelPair();break
 case 'reject':issued=requested=false;error='宿主已拒绝，本次邀请失效';break
 case 'approve':Object.assign(s,{paired:true,forgotten:false,revoked:false,control:false,online:true,draft:"",command:"",pending:""});issued=false;cancelPair();sub=0;log('只读配对成功');break
 case 'control':s.control=!s.control;log(s.control?'允许会话控制和任务答复':'权限调整为只读');break
 case 'revoke':confirmAction('撤销小米手机？','立即断开该设备，备用手机不受影响。','撤销',()=>{Object.assign(s,device(),{paired:false,revoked:true,enabled:s.enabled,control:false,lan:s.lan,rtc:s.rtc});cancelPair();issued=false;log('已撤销一台设备')});return false
 case 'stay':resident=!resident;break
 case 'diagnose':page=1;break
 case 'lan':case 'rtc':s[cmd]=!s[cmd];log('路径更新 · '+route(s));break
 case 'tab':sub=+a;break
 case 'drop':s.online=!s.online;log(s.online?'5 秒内恢复，重新核对水位':'连接中断，暂停写入');break
 case 'answer':case 'lost':
 if(!s.draft.trim()){feedback('请先输入答复');$('reply').focus();return false}
 if(cmd==='lost'){s.pending='答复 #26';s.online=false;log('提交后断线')}else answer()
 break
 case 'receipt':s.pending='';answer();log('按原键查到一条回执，未重发');break
 case 'done':s.done=true;s.until=Date.now()+8000;setTimeout(()=>{if(s.done&&Date.now()>=s.until)refresh()},8050);break
 case 'undo':if(Date.now()<s.until)s.done=false;break
 case 'stop':confirmAction('停止该会话？','保留所在主机的历史。','停止',()=>s.stopped=true);return false
 case 'send':if(!s.command?.trim()){feedback('请输入指令');return false}s.last=s.command;s.command='';break
 case 'forget':confirmAction('移除本机记录？','此操作只影响手机。请在电脑上撤销对应授权。','移除',()=>{s.forgotten=true;s.alias="";s.draft='';s.command='';s.pending=''});return false
 case 'name':promptForm('主机备注',label('备注',input('alias',s.alias||hosts[active])),'保存',v=>{if(!v.alias.trim())return '请填写备注';s.alias=v.alias});return false
 case 'relay':promptForm('中继地址',label('仅演示 .invalid 地址',input('origin',relay)),'应用',v=>{if(!/^https:\/\/[\w.-]+\.invalid$/.test(v.origin))return '请使用 https://example.invalid 格式';relay=v.origin;issued=false;cancelPair();log('新中继不继承旧注册凭据')});return false
 }
}
start([['配对与设备','Smartphone'],['连接诊断','Activity']],()=>`<div class="cols remote">${hostPanel(current())}${phonePanel(current())}</div>`,remoteAction)
