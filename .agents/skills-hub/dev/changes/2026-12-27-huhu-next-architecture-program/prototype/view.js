// 总编排是评审导航，C0 与 C5 保持原有独立原型。
;(() => {
const tours=[
 ['实机反馈','标签、网页访问、附件、账单与 SSH 主机','切换顶部场景。S3 定位到网关授权。'],
 ['HomeCLI','工作区与 Agent 看板','对照派生关系、任务依赖和共享目录。打开规则实现，查看原始提问。'],
 ['AI 网关','工具开放与主体授权','选择开发工作台，在 CLI 与审计中查询同一主题。暂停授权后重查。'],
 ['长期记忆','来源、巩固与恢复','比较撤销前后的来源状态。恢复补提，预览重复条目并按批恢复。'],
 ['任务','收件台与业务确认','回答 Q1，模拟交回和验收。按 D 确认，8 秒内按 Z 撤销。'],
 ['远程访问','电脑与 Android 联动','生成邀请、核对设备与控制权，断线后查回执。']
]
function overview(){
 const ids=[[1,4,2,3,0,5],[1,2,3,0],[4,5]][page]
 const at=order.phase==='final'?3:order.blocked?1:4
 return head(['原型走查','工作台与资料库','从任务到手机'][page],badge('P2 · 待评审'))+
 `<div class="case stack"><div class="bar"><span class="kicker">订单服务 / #27</span>${dot(order.blocked?'warn':'ok',order.stage)}<span class="flex"></span>${badge('Supervisor v1')}</div>
 <h2>统一退款日期口径</h2><p>${order.blocked?order.question:'当前派发 '+order.sheet+' · '+order.stage}</p>
 <div class="steps">${['答复问题','交回报告','负责人验收','人工结案','记忆来源'].map((s,i)=>{const idx=['question','run','report','review','final'].indexOf(order.phase==='undo'?'review':order.phase);return `<span class="${i===idx?'now':i<idx?'passed':''}">${i<idx?icon('Check'):i+1} ${s}</span>`}).join('')}</div>
 <div class="bar">${jump(at,at===1?'打开 Agent 看板':at===4?'继续处理任务':'查看记忆来源',at===3?'source':'order','primary')}${jump(2,'查看 CLI 查询','progress')}<span class="flex"></span><small>同一页面共享进度 · 刷新重置</small></div></div>`+
 box(ids.map(i=>`<div class="item tour">${icon(symbols[i])}<div class="flex"><strong>${tours[i][0]} · ${tours[i][1]}</strong><small>${tours[i][2]}</small></div>${i===0||i===5?`<a class="btn" href="${link(i)}" target="_blank" rel="noopener">独立打开 ${icon('ArrowUpRight')}</a>`:jump(i,'打开 '+icon('ArrowRight'))}</div>`).join(''))+
 '<small>实机反馈和远程访问使用独立样本。所有操作仅供评审，不访问设备、服务或资料库。</small>'
}
modules[6]={links:[['全部场景','LayoutGrid'],['工作台','PanelsTopLeft'],['跨端操作','Smartphone']],draw:overview,act:()=>false}
boot()
})()
