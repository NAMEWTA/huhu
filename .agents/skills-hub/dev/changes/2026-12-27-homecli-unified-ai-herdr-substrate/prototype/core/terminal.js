'use strict'
// 本地终端只接收以下样本和用户输入的回显，无宿主连接。
const surfaces=new Map()
const ansi=(codes,value)=>`\x1b[${codes}m${value}\x1b[0m`
const dim=value=>ansi(90,value)
const coral=value=>ansi('1;34',value)
const cyan=value=>ansi(36,value)
const green=value=>ansi(32,value)
const yellow=value=>ansi(33,value)
const bold=value=>ansi(1,value)
const textOnly=value=>String(value).replace(/[\x00-\x1f\x7f-\x9f]/g,' ')
const commandPrompt=n=>n.app==='shell'?(room(n).host?cyan('$ '):cyan('PS '+textOnly(room(n).path)+'> ')):n.app==='claude'?coral('❯ '):cyan('› ')

function transcript(n,cols){
 const cwd=textOnly(room(n).path),branch=textOnly(room(n).branch)
 const lines=[],rule=dim('─'.repeat(Math.max(8,Math.min(82,cols-1))))
 if(n.app==='claude'){
  lines.push(coral('  ▐▛███▜▌')+'   '+bold('Claude Code'),
   coral(' ▝▜█████▛▘')+'  '+dim(n.model?textOnly(n.model):'Sonnet  ·  '+branch),
   coral('   ▘▘ ▝▝')+'    '+dim(cwd),'')
 }else if(n.app==='codex'){
  const width=Math.min(cols-3,50)
  const border=(a,z)=>dim(a+'─'.repeat(width)+z)
  const row=(s,len)=>dim('│')+s+' '.repeat(Math.max(0,width-len))+dim('│')
  const title=' >_ OpenAI Codex'
  lines.push(border('╭','╮'),row(bold(title),title.length))
  for(const [key,v] of [['model',n.model||'default'],['directory',cwd]]){
   const left=' '+key+':',val=textOnly(v)
   if(left.length+val.length+2<width&&/^[ -~]+$/.test(val))lines.push(row(dim(left)+'  '+val,left.length+val.length+2))
  }
  lines.push(border('╰','╯'),'')
 }else if(n.app==='shell'){
  if(!room(n).host)lines.push(bold('PowerShell 7'),'')
 }else{
  lines.push(cyan(n.app==='pi'?'π  pi':providers[n.app])+'  '+dim(cwd),dim('git: '+branch),'')
 }
 if(n.goal&&n.app!=='shell')lines.push(commandPrompt(n)+bold(n.goal),'')
 if(n.id===1){
  lines.push(
   green('●')+' Read '+bold('3 files')+dim(' · 1 search'),
   '  '+dim('⎿  refund.ts, ledger.ts, refund.test.ts'),
   '● 账单按下单日汇总，退款用的却是到账日。',
   '  我会统一按订单时区计算下单日。','',
   green('●')+' Update('+cyan('src/orders/refund.ts')+')',
   '  '+dim('⎿  Added 4 lines, removed 2 lines'),
   dim('  42   function refundDay(order) {'),
   ansi(31,'  43 -   return day(order.paidAt)'),
   green('  43 +   return day(order.createdAt, order.tz)'),
   dim('  44   }'),'',
   green('●')+' Update('+cyan('test/refund.test.ts')+')  '+green('+18'),'')
 }else if(n.id===2){
  lines.push('• '+bold('Explored'),
   dim('  └ ')+bold('Read')+' refund.ts, ledger.ts',
   '    '+bold('Search')+' createdAt in src/orders','',
   '• '+bold('Ran')+' git diff --stat',
   dim('  └ ')+'src/orders/refund.ts  |  6 '+green('++++')+coral('--'),
   '    test/refund.test.ts   | 18 '+green('++++++++++++++++++'),
   '    2 files changed, 22 insertions(+), 2 deletions(-)','',
   '• 账单已经按下单日分组。我会对照跨日样本，',
   '  检查两个入口使用的时区是否一致。','',
   '• '+bold('Ran')+' git diff --check  '+green('✓'),'',
   '• '+bold('Read')+' test/refund.test.ts',
   dim('  └ 23:59 → 00:04   Asia/Taipei'),'')
 }else if(n.id===3){
  lines.push(commandPrompt(n)+'git status --short',
   yellow(' M')+' src/orders/refund.ts',yellow(' M')+' test/refund.test.ts','',
   commandPrompt(n)+'git branch --show-current','fix/refund','')
 }else if(n.id===4){
  lines.push(dim('  read  test/refund.test.ts'),
   dim('  read  src/orders/refund.ts'),'',
   green('✓')+' Asia/Taipei  ·  UTC+08:00','',
   dim('  order.createdAt   ')+'2026-12-28 23:59',
   dim('  order.paidAt      ')+'2026-12-29 00:04',
   dim('  refundDay(order)  ')+green('2026-12-28'),'')
 }
 for(const line of n.feed)lines.push(textOnly(line))
 if(n.feed.length)lines.push('')
 if(n.state==='ended')lines.push(dim('[Process exited]'))
 else if(n.state==='auth')lines.push(yellow(n.request))
 else if(n.state==='permission'||n.state==='question'){
  const perm=n.state==='permission',options=perm?['允许一次','拒绝']:['下单日','到账日']
  lines.push(rule,perm?yellow(' Bash command'):yellow(' Question'), '  '+bold(textOnly(n.request)),'')
  if(perm)lines.push('  允许运行这条命令吗？','')
  options.forEach((o,i)=>{
   const item=(i+1)+'. '+o
   lines.push(i===n.choice?cyan('❯ '+item):'  '+item)
  })
  lines.push(dim('  ↑ ↓ 选择 · Enter 确认'))
 }else{
  if(n.state==='working')lines.push(yellow('• ')+dim('Working  ·  Ctrl+C to interrupt'),'')
  if(n.state==='error')lines.push(ansi(31,'Error: command failed'),'')
  if(n.app!=='shell')lines.push(rule)
  const chars=Array.from(n.draft)
  lines.push(commandPrompt(n)+chars.slice(0,n.cursor).join('')+'\x1b7'+chars.slice(n.cursor).join(''))
  if(n.app!=='shell'){
   lines.push(rule,dim(n.app==='codex'?'  '+branch+'   ·   '+cwd:'  '+branch))
  }
 }
 return lines.join('\r\n')
}
function paint(view){
 const {term,n}=view,canWrite=n.owned&&canTake(n)
 const editing=canWrite&&!needs(n)
 term.options.disableStdin=!canWrite
 term.textarea.readOnly=!canWrite
 const frame=transcript(n,term.cols)
 const cursor=editing?'\x1b8\x1b[?25h':'\x1b[?25l'
 if(view.frame===frame+cursor)return
 view.frame=frame+cursor
 term.write('\x1b[H\x1b[2J\x1b[3J'+view.frame,()=>{
  if(surfaces.get(n.id)!==view)return
  if(n.offset>0&&!canWrite)term.scrollToLine(Math.max(0,term.buffer.active.baseY-n.offset))
  else term.scrollToBottom()
 })
}
function focusTerminal(id){
 const v=surfaces.get(+id)
 if(v&&!v.el.closest('[inert]'))v.term.focus()
}
// 对照 packages/ui/src/components/terminal-display.ts，跟随工作台主题与字号。
function terminalOptions(slot){
 const style=getComputedStyle(slot)
 const color=key=>style.getPropertyValue('--term-'+key).trim()
 const theme={background:color('bg'),foreground:color('fg'),cursor:color('cursor'),selectionBackground:color('selection')}
 const keys=['black','red','green','yellow','blue','magenta','cyan','white',
             'brightBlack','brightRed','brightGreen','brightYellow','brightBlue','brightMagenta','brightCyan','brightWhite']
 keys.forEach((key,i)=>theme[key]=color('ansi-'+i))
 return {fontSize:parseFloat(style.fontSize),fontFamily:style.fontFamily,theme}
}

function mountTerminals(){
 const slots=[...document.querySelectorAll('[data-term]')]
 const visible=new Set(slots.map(el=>Number(el.dataset.term)))
 for(const [id,v] of surfaces){
  if(visible.has(id))continue
  const b=v.term.buffer.active
  v.n.offset=b.baseY-b.viewportY
  v.resize.disconnect();v.term.dispose();surfaces.delete(id)
 }
 for(const slot of slots){
  const n=find(slot.dataset.term)
  let v=surfaces.get(n.id)
  if(!v){
   const el=document.createElement('div')
   el.className='tty'
   slot.append(el)
   const term=new Terminal({
    ...terminalOptions(slot),allowTransparency:false,lineHeight:1,letterSpacing:0,
    minimumContrastRatio:4.5,scrollback:5000,cursorBlink:false,
    disableStdin:true,ariaLabel:providers[n.app]+' · '+addr(n)+' 终端输入'
   })
   const fit=new FitAddon.FitAddon()
   term.loadAddon(fit);term.open(el)
   const adjust=()=>{
    if(!el.isConnected||!el.clientWidth||!el.clientHeight)return
    const previous=term.rows
    fit.fit()
    if(previous!==term.rows)v.frame=null
    paint(v)
   }
   v={n,el,term,resize:new ResizeObserver(adjust),adjust}
   surfaces.set(n.id,v)
   term.onData(data=>typeIn(v,data))
   term.attachCustomKeyEventHandler(event=>event.key!=='Tab')
   v.resize.observe(el)
  }else{
   slot.append(v.el)
   v.term.options.theme=terminalOptions(slot).theme
  }
  v.adjust()
 }
}
function typeIn(v,data){
 const {term,n}=v
 if(surfaces.get(n.id)!==v||document.activeElement!==term.textarea||!n.owned||!canTake(n)||sheet.open||v.el.closest('[inert]')||!owner(n))return
 if(needs(n)){
  if(data==='\x1b[A'||data==='\x1b[B')n.choice=1-n.choice
  else if(data==='1'||data==='2')n.choice=Number(data)-1
  else if(data==='\r'){
   const source=(n.state==='permission'?['允许一次','拒绝']:['下单日','到账日'])[n.choice]
   record(n,'当前终端按键 · '+source,'hc keys '+addr(n)+' enter')
   n.feed.push(n.request+'  →  '+source)
   n.state=source==='拒绝'?'idle':'working';n.choice=0;n.owned=false
   record(n,'原问题已关闭 · 归还控制','hc get '+addr(n))
   redraw('focus:'+n.id);return
  }else return
  record(n,'当前终端按键','hc keys '+addr(n)+' '+({'\x1b[A':'up','\x1b[B':'down'}[data]||data))
 }else if(data==='\r'){
  if(!n.draft.trim())return
  submitLine(n);redraw('focus:'+n.id);return
 }else if(data==='\x03'){
  if(n.draft){n.draft='';n.cursor=0}
  else if(n.state==='working')act('interrupt:'+n.id,v.el)
 }else{
  const c=Array.from(n.draft)
  if(data==='\x7f'||data==='\b'){if(n.cursor)c.splice(--n.cursor,1)}
  else if(data==='\x1b[3~')c.splice(n.cursor,1)
  else if(data==='\x1b[D')n.cursor=Math.max(0,n.cursor-1)
  else if(data==='\x1b[C')n.cursor=Math.min(c.length,n.cursor+1)
  else if(data==='\x01'||data==='\x1b[H')n.cursor=0
  else if(data==='\x05'||data==='\x1b[F')n.cursor=c.length
  else if(data==='\x1b[A'||data==='\x1b[B'){
   n.historyOffset=Math.min(n.sent.length,Math.max(0,(n.historyOffset||0)+(data==='\x1b[A'?1:-1)))
   n.draft=n.sent.at(-n.historyOffset)||''
   if(!n.historyOffset)n.draft=''
   n.cursor=Array.from(n.draft).length
   paint(v);return
  }else if(!/[\x00-\x09\x0b\x0c\x0e-\x1f\x7f-\x9f]/.test(data)){
   const added=Array.from(textOnly(data)).slice(0,2048-c.length)
   c.splice(n.cursor,0,...added);n.cursor+=added.length
  }else return
  n.draft=c.join('')
 }
 n.offset=0;term.scrollToBottom();paint(v)
}
