const encode = (value) => String(value).replace(/[&<>"']/g, (char) => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" })[char]);
function icon(name, size) {
  const styles = size ? ` style="--icon-size:${size}px"` : "";
  if (name.startsWith("agent:")) return `<img class="icon" src="assets/agent-${name.slice(6)}.svg" alt=""${styles}>`;
  if (name === "Initial") return `<span class="icon initial" aria-hidden="true"${styles}>未</span>`;
  return `<svg class="icon" aria-hidden="true" focusable="false" viewBox="${name === "MarkdownMark" ? "0 0 32 32" : "0 0 24 24"}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"${styles}>${iconGeometry[name] || iconGeometry.Circle}</svg>`;
}
const icons = (names, size) => names.split(" / ").map((name) => icon(name, size)).join("");
const mark = () => `<img src="assets/huhu-mark.svg" alt="">`;
function button(label, glyph, attrs = "", kind = "secondary", size = "") {
  return `<button type="button" class="hu-btn huhu-control ${kind === "secondary" ? "" : `hu-btn-${kind}`} ${size}" ${attrs}>${glyph ? icon(glyph) : ""}<span>${label}</span></button>`;
}
function ib(label, glyph, attrs = "", size = 16, style = "") {
  return `<button type="button" class="tool ${style}" aria-label="${encode(label)}" title="${encode(label)}" ${attrs}>${icon(glyph,size)}</button>`;
}
const heading = (name, description = "", more = "") =>
  `<header class="page-title"><div><h1 tabindex="-1">${name}</h1>${description ? `<p>${description}</p>` : ""}</div>${more}</header>`;
function homeView() {
  return `<article class="page home-page" data-view="home">
    ${heading("工作台","田野手记")}
    <section class="welcome card">
      ${mark()}
      <div class="tool-sizing"><h2>欢迎使用 huhu</h2><p>继续整理田野手记，或打开一个工作区。</p>
        <div class="tools">${button("打开 homecli","SquareTerminal",'data-scene="homecli"',"primary")}</div>
      </div>
    </section>
    <div class="home-widgets">
      ${[["notes","NotebookPen","笔记","东港水位观察记录"],["homecli","SquareTerminal","会话","设计系统走查"],["tables","Workflow","运行记录","备份与同步"]].map(([key,glyph,name,desc]) =>
      `<button class="card home-tile" data-scene="${key}">${icon(glyph)}<span><b>${name}</b><small>${desc}</small></span>${icon("ChevronRight",14)}</button>`).join("")}
    </div>
  </article>`;
}
function tab(label, glyph, selected, key, type, closable = true) {
  const isSession = type === "session";
  return `<div class="tab-item" data-selected="${selected}"><button type="button" class="tool" role="tab" aria-selected="${selected}" aria-controls="${isSession ? "terminal-view" : "stage"}" data-${isSession ? "session" : "scene"}="${key}" tabindex="${selected ? 0 : -1}">${icon(glyph,14)}<span title="${encode(label)}">${label}</span></button>${closable ? ib(`关闭 ${label}`,"X",`data-close-${type}="${key}"`,12,"tab-close") : ""}</div>`;
}
function spaceTree({homecli:h},sessionsId="space-sessions") {
  return `<div class="agent-space-tree">
      <button class="space-toggle tool" data-act="space" aria-expanded="${h.expanded}" aria-controls="${sessionsId}">${icon("ChevronDown",12)}${icon("FolderOpen",14)}<strong class="ellipsis">田野手记</strong><small class="space-meta">3 个会话</small></button>
      <div id="${sessionsId}" ${h.expanded ? "" : "hidden"} aria-label="会话列表">
        ${sessions.map(([key,title,vendor,when]) => {
          const pinned = h.pinned.includes(key);
          return `<div class="space-row" ${h.active===key ? "data-selected" : ""}>
              <button class="row-open" data-session="${key}" aria-label="${encode(title)}" title="${encode(title)}" ${h.active===key ? 'aria-current="true"' : ""}>
                ${icon(`agent:${vendor}`,14)}<span class="ellipsis">${title}</span>
              </button><span class="row-tail">${pinned ? icon("Pin",12) : ""}<time>${when}</time>${ib(`${pinned ? "取消固定" : "固定"} ${title}`,pinned?"PinOff":"Pin",`data-pin="${key}" aria-pressed="${pinned}"`,14,"row-action")}</span>
            </div>`;
        }).join("")}
      </div>
      </div>`;
}
function homecliView(state) {
  const h = state.homecli;
  const active = sessions.find(([key]) => key === h.active);
  const lastSlash=projectPath.lastIndexOf("/")+1;
  const groups=[
    ["FolderOpen","工作区文件","3",["田野手记","外观记录.md","spacing-review.ts"]],
    ["GitBranch","Git 变更","+2 −1",["main · UI 走查","workbench.css · 已修改"]],
    ["FileText","预览与审查","Alt R",["界面规格.md","两处待确认"]]
  ];
  return `<section class="agent-workbench" data-view="homecli" data-focus="${h.focus}" data-list="${h.left}">
    <aside class="module-sidebar agent-sidebar">
      <header class="sidebar-head"><b>homecli</b>${ib("搜索会话","Search",'data-act="palette" aria-haspopup="dialog"')}</header>
      ${spaceTree(state)}
    </aside>
    <div class="agent-main">
      <header class="agent-head tool-sizing"><div class="tools">
        ${ib(h.left ? "收起会话列表" : "展开会话列表",h.left?"PanelLeftClose":"PanelLeft",'data-act="homecli-left" aria-expanded="'+h.left+'"')}
        <b class="ellipsis">田野手记</b><span class="branch">${icon("GitBranch",14)}main</span>
      </div><div class="tools">
        ${ib("底部终端","PanelBottom",`data-act="homecli-bottom" aria-pressed="${h.bottom}" data-press`)}
        ${ib("右侧面板","PanelRight",`data-act="homecli-right" aria-pressed="${h.right}" data-press`)}
        ${ib(h.focus ? "退出专注模式":"专注模式",h.focus?"Minimize2":"Maximize2",`data-act="homecli-focus" aria-pressed="${h.focus}" data-press`)}
      </div></header>
      <div class="path-row">
        <code title="${projectPath}"><span class="path-prefix">${projectPath.slice(0,lastSlash)}</span><span class="path-tail">${projectPath.slice(lastSlash)}</span></code>
        ${ib("复制路径",copyMarks[h.copy],`data-act="copy" ${h.copy==="pending"?'aria-disabled="true"':""}`,12,h.copy==="pending"?"is-spinning":"")}
        <small class="inline-feedback copy-status" role="status">${{idle:"",pending:"复制中…",success:"已复制",error:"剪贴板写入失败，可重试"}[h.copy]}</small>
      </div>
      <div class="session-tabs" role="tablist" aria-label="会话标签">${h.tabs.map((key) => {
        const [, title, vendor] = sessions.find(([id]) => id === key);
        return tab(title,`agent:${vendor}`,key===h.active,key,"session");
      }).join("")}</div>
      <div class="agent-body">
        <section class="terminal" id="terminal-view" role="tabpanel" aria-label="${active ? encode(active[1]) : "会话预览"}">
          ${active ? `<div class="terminal-output"><p><b>${active[1]}</b></p><p class="mono"><span>❯</span> git status --short</p><p class="mono muted">M  workbench.css<br>M  外观记录.md<br>?? spacing-review.ts</p></div><label class="terminal-input">终端输入<input class="field" id="terminal-text" placeholder="输入命令" spellcheck="false"></label>` : `<div class="empty"><h2>暂无开放会话</h2><p>从会话列表打开一个会话。</p>${button("打开示例会话","SquareTerminal",'data-session="review"',"primary")}</div>`}
        </section>
        <aside class="agent-extra" ${h.right ? "" : "hidden"} aria-label="右侧工作区工具">
          <div class="right-tools">
            ${panelHeader("PanelRight","工作区工具","close-right")}
            ${groups.map(([glyph,label,meta,items])=>`<section class="tool-group">
              <header class="tool-group-head">${icon(glyph,14)}<strong>${label}</strong><kbd>${meta}</kbd></header>
              <ul>${items.map((item)=>`<li>${item}</li>`).join("")}</ul>
            </section>`).join("")}
          </div>
        </aside>
        <section class="agent-bottom" ${h.bottom ? "" : "hidden"} aria-label="底部终端">
          ${panelHeader("PanelBottom","终端输出","close-bottom")}
          <div class="panel-terminal mono"><p>田野手记 · main</p><p>❯ 工作区已就绪</p></div>
        </section>
      </div>
    </div>
  </section>`;
}
function panelHeader(glyph,label,action) {
  return `<header class="pane-head">${icon(glyph,14)}<strong>${label}</strong>${ib(`收起${label}`,"X",`data-act="${action}"`,12)}</header>`;
}
const sshHosts = ["东港采样主机","海岸照片备份服务器","本地开发机"];
function hostNavigation(selected) {
  return sshHosts.map((host) => `<button type="button" class="row-open ssh-host" data-host="${host}" ${host===selected?'aria-current="true"':""}>${icon("Server",14)}<span>${host}</span></button>`).join("");
}
function sshView(state) {
  const s = state.ssh;
  return `<section class="ssh-layout" data-view="ssh" data-list="${s.sidebar}">
    <aside class="module-sidebar ssh-sidebar">
      <div class="sidebar-head"><b>远程连接</b>${ib("快速连接","Zap",'data-dialog="ssh-connect" aria-haspopup="dialog"')}${ib("新建主机","Plus",'data-dialog="ssh-host" aria-haspopup="dialog"')}</div>
      ${hostNavigation(s.host)}
    </aside>
    <div class="page tool-sizing">
      ${heading("SSH",s.host)}
      <div class="tools ssh-tools" role="group" aria-label="SSH 工具">
        ${button(s.sidebar ? "收起主机":"展开主机","PanelLeft",'data-act="ssh-sidebar" aria-expanded="'+s.sidebar+'"',"ghost")}
        ${button("连接主机","Play",'data-dialog="ssh-connect" aria-haspopup="dialog" data-measure="图文间距"',"primary")}
        <select class="field huhu-control" aria-label="主机" data-change="ssh-host">${sshHosts.map((host) => `<option ${s.host===host?"selected":""}>${host}</option>`).join("")}</select>
        <label class="tool-search"><span class="sr-only">搜索主机或文件</span>${icon("Search",14)}<input type="search" class="field huhu-control" data-input="ssh-query" placeholder="搜索主机或文件" value="${encode(s.query)}"></label>
        ${button("SFTP","FolderOpen",`data-act="ssh-files" aria-pressed="${s.files}"`,s.files?"primary":"secondary")}
      </div>
      <section class="card ssh-result">
        <h2>${s.files?"SFTP 文件":"主机概览"}</h2>
        <div id="ssh-results">${sshResults(s,viewVersion(state.preferences))}</div>
      </section>
    </div>
  </section>`;
}
function sshResults(s,version) {
  const entries = s.files
    ? [["/srv/田野照片/2026-12","Folder"],["外观记录.md","MarkdownMark"],["sample-backup.tar.gz","FileArchive"]]
    : [[s.host,"Server"],["test-host.example · SSH 22","Globe"],["最近连接：今天 09:42","Clock"]];
  const matching = entries.filter(([label])=>label.toLowerCase().includes(s.query.trim().toLowerCase()));
  return matching.length
    ? matching.map(([label,glyph])=>`<div class="detail-row" data-detail-icon="${s.files||version==="target"?glyph:"Server"}">${icon(s.files||version==="target"?glyph:"Server",14)}<span>${encode(label)}</span></div>`).join("")
    : `<p class="muted">找不到符合条件的${s.files?"文件":"主机信息"}。</p>`;
}
function densitySelector(selected) {
  return `<fieldset class="density-options"><legend class="sr-only">界面密度</legend>
    ${densityOptions.map(([value,label])=>`<label class="density-option"><input type="radio" name="appearance-density" data-change="density-choice" value="${value}" ${value===selected?"checked":""}><span>${label}</span></label>`).join("")}
  </fieldset>`;
}
function settingsNavigation(state) {
  const current=viewVersion(state.preferences)==="current";
  return settingsTabs.map(([,label,existing,target])=>`<button type="button" data-setting="${label}" class="row-open" ${label===state.settings.selected?'aria-current="page"':""}>${icon(current?existing:target)}<span>${label}</span></button>`).join("");
}
const settingsExamples = {
  "当前 Vault": ["工作区","Vault 名称","用于窗口标题与工作台状态栏。",["田野手记","海岸调查"]],
  "编辑器": ["文档编辑","编辑器字号","更改正文阅读和编辑时的字号。",["16 px","18 px","20 px"]],
  "日期与时间": ["地区格式","日期格式","用于日志、列表和财务记录。",["年-月-日","月/日/年"]],
  "快捷键": ["工作台快捷键","打开命令面板","例如 Ctrl+K 可在当前原型中打开命令面板。",["Ctrl+K","Alt+K"]],
  "数据与存储": ["本地存储","备份频率","定期保留测试 Vault 的恢复点。",["每日","每周"]],
  "关于": ["Huhu","产品信息","Huhu 工作台 · 本地预览。",[]],
  "保险箱": ["锁定","自动锁定时间","根据保险箱闲置时间锁定测试凭据。",["5 分钟","15 分钟"]],
  "版本与同步": ["版本保留","保留期限","为当前 Vault 保留可查看的历史。",["7 天","30 天"]],
  "SSH 设置": ["远程连接","主机排序","更改主机列表的显示顺序。",["按名称","最近连接"]],
  "智能体": ["智能体环境","默认入口","为示例会话指定一个 Agent。",["Codex","Claude","Shell"]],
  "自动化": ["计划运行","通知","选择示例运行记录的通知方式。",["仅失败","全部"]]
};
function settingsView(state) {
  const s = state.settings;
  const current = viewVersion(state.preferences) === "current";
  const compact = effectiveDensity(state.preferences)==="compact";
  const density = current
    ? `<button type="button" class="toggle hu-switch ${compact?"is-on":""}" role="switch" aria-label="紧凑显示" aria-checked="${compact}" data-act="compact-list"><span></span></button>`
    : densitySelector(state.preferences.density);
  const row = (title, blurb, control, attrs="") => `<div class="setting-row" ${attrs}><div><strong>${title}</strong><p>${blurb}</p></div><div class="setting-control">${control}</div></div>`;
  return `<section class="settings-layout" data-view="settings">
    <aside class="module-sidebar settings-sidebar">
      <div class="sidebar-head"><b>设置</b></div>
      ${settingsNavigation(state)}
    </aside>
    <article class="page tool-sizing">
      ${heading(s.selected, s.selected==="外观"?"调整工作台的主题、文字和反馈。":"沿用模块设置入口与分组。",current?"":button("打开设置导航","PanelLeft",'data-act="settings-sidebar" aria-haspopup="dialog" aria-expanded="false"',"ghost","mobile-settings-nav"))}
      <div class="settings-content" style="--settings-width:${s.width}px">
        ${s.selected!=="外观" ? settingsExample(s,row) : `<section data-measure="${current?"组距 22px":"组距 32px"}">
          <h2>主题与色彩</h2>
          <div class="setting-group">
            ${row("明暗","日期弹层、表格与编辑区域同步切换。",`<div class="segmented" role="group" aria-label="明暗">${[["system","跟随系统"],["light","浅色"],["dark","深色"]].map(([id,label])=>button(label,id==="system"?"":id==="light"?"Sun":"Moon",`data-mode-choice="${id}" aria-pressed="${s.mode===id}"`,"secondary","compact")).join("")}</div>`,'data-measure="标题与说明"')}
            ${row("使用主题","调整面板、边界和焦点反馈。",`<select class="field huhu-control" data-change="theme" aria-label="使用主题">${["vercel","claude","apple","notion"].map((theme)=>`<option value="${theme}" ${theme===state.preferences.theme?"selected":""}>${theme[0].toUpperCase()+theme.slice(1)}</option>`).join("")}</select>`)}
          </div>
        </section>
        <section>
          <h2>字体与密度</h2>
          <div class="setting-group">
            ${current ? "" : row("界面密度","调节控件和列表的可见尺寸。",density)}
            ${row("界面字号","按外观选择 12 至 18 px。",`<select class="field huhu-control" data-change="size" aria-label="界面字号">${[12,14,18].map((size)=>`<option ${String(size)===state.preferences.size?"selected":""}>${size}</option>`).join("")}</select>`)}
            ${current ? row("紧凑显示","减少列表行的纵向留白。",density) : ""}
          </div>
          <p class="setting-feedback ${s.message.includes("失败") ? "error-text" : "muted"}" role="status">${s.message}</p>
        </section>
        `}
      </div>
    </article>
  </section>`;
}
function settingsExample(state,row) {
  const [heading,title,description,options] = settingsExamples[state.selected];
  const selected = state.examples[state.selected];
  const values = options.length
    ? `<select class="field huhu-control" aria-label="${title}" data-change="setting-example">${options.map((value)=>`<option ${selected===value?"selected":""}>${value}</option>`).join("")}</select>`
    : "";
  return `<section><h2>${heading}</h2><div class="setting-group">${row(title,description,values)}</div></section>`;
}
function badge(text, tone = "neutral") {
  return `<span class="badge" data-tone="${tone}">${text}</span>`;
}
function tablePage(state) {
  const t = state.table;
  return `<article class="page table-page tool-sizing" data-view="tables">
    ${heading("运行记录与账本流水","同级业务表 · 田野手记")}
    <div class="tools table-tools">
      <label class="tool-search"><span class="sr-only">筛选记录</span>${icon("ListFilter",14)}<input class="field huhu-control" data-input="table-query" type="search" placeholder="筛选记录" value="${encode(t.query)}"></label>
    </div>
    <div id="business-tables" class="data-pair" data-measure="双表外边界">
      ${tableBlock("auto","自动化运行记录",t)}${tableBlock("ledger","账本流水",t)}
    </div>
  </article>`;
}
function tableBlock(kind,label,t) {
  const auto = kind === "auto";
  return `<section class="table-section">
    <div class="table-label"><h2>${label}</h2><small id="${kind}-status"></small></div>
    <div class="table-scroll hu-data-table-scroll" data-table="${kind}" tabindex="0" role="region" aria-label="滚动查看${label}">
      <table class="hu-table hu-data-table" aria-label="${label}" aria-describedby="${kind}-status">
        <colgroup><col class="name-col"><col><col><col class="action-col"></colgroup>
        <thead><tr><th scope="col">名称<button class="resize-column" type="button" aria-label="调整${label}名称列宽度" title="拖动或用左右方向键调整列宽">${icon("Ellipsis",12)}</button></th><th scope="col">时间</th><th scope="col" class="${auto?"":"numeric"}">${auto?"状态":"金额"}</th><th scope="col" class="numeric">操作</th></tr></thead><tbody></tbody>
      </table>
    </div>
  </section>`;
}
function tableRows(kind,t) {
  const names = kind==="auto" ? autoNames : amountNames;
  if (t.state!=="normal") return [];
  return Array.from({length:t.count},(_,i) => ({ i, name: names[i % names.length] + (t.count>4 ? ` · ${String(i+1).padStart(3,"0")}` : "") }))
    .filter(({name}) => name.toLowerCase().includes(t.query.trim().toLowerCase()));
}
function tableBody(kind,t,rows,first,last,rowHeight,version) {
  if (!rows.length) {
    if (version==="current") {
      const messages={empty:kind==="auto"?"暂无运行记录。":"还没有流水。",loading:"正在读取记录…",error:"暂时无法读取记录。",filtered:kind==="auto"?"没有符合筛选的发生记录。":"没有匹配的流水。",normal:"没有匹配的记录。"};
      return `<tr class="table-state"><td colspan="4"><p role="status">${messages[t.state]}</p></td></tr>`;
    }
    const messages={empty:kind==="auto"?"尚无运行记录。":"尚无账本流水。",loading:"正在读取记录…",error:"读取失败，示例连接暂不可用。",filtered:"没有匹配的记录。",normal:"没有匹配的记录。"};
    const action = t.state==="empty"
      ? kind==="auto" ? button("新建计划","Plus",'data-dialog="automation-plan" aria-haspopup="dialog"',"ghost","compact")
        : button("记一笔","Plus",'data-dialog="ledger-record" aria-haspopup="dialog"',"ghost","compact")
      : t.state==="error" ? button("重试","RotateCcw",'data-act="table-retry"',"ghost","compact")
      : t.state==="filtered" || t.state==="normal" && t.query ? button("清除筛选","X",'data-act="table-clear"',"ghost","compact") : "";
    return `<tr class="table-state"><td colspan="4"><div class="inline-empty" role="status">${icon(t.state==="loading"?"LoaderCircle":t.state==="error"?"CircleAlert":"Inbox",16)}<b>${messages[t.state]}</b>${action}</div></td></tr>`;
  }
  const space = (count) => count ? `<tr aria-hidden="true" class="spacer"><td colspan="4" style="height:${count*rowHeight}px"></td></tr>` : "";
  return space(first) + rows.slice(first,last).map(({i,name},offset) => {
    const status = i%5 === 3 ? badge("失败","danger") : i%5 === 2 ? badge("执行中","warning") : badge("成功","success");
    const amount = (i%3===2 ? "+" : "−")+"¥"+(i%3===2?16320.25+i*7:42.5+i*13.47).toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2});
    return `<tr data-row="${i}" ${first||last<rows.length ? `aria-rowindex="${first+offset+2}"` : ""} ${i===rows.at(-1).i?"data-last":""} ${t.selected===`${kind}-${i}`?"data-selected":""}>
      <td ${i===0?'data-measure="单元格内边距"':""}><span class="ellipsis" title="${encode(name)}">${encode(name)}</span></td>
      <td class="mono tabular">12-${String(4-i%4).padStart(2,"0")} ${String(9+i%12).padStart(2,"0")}:${String((42+i*3)%60).padStart(2,"0")}</td>
      <td class="${kind==="ledger"?"numeric mono tabular":""}">${kind==="auto"?status:amount}</td>
      <td class="numeric">${button("查看","ArrowUpRight",`data-row-detail="${kind}-${i}" aria-label="查看 ${encode(name)}"`,"ghost","compact")}</td>
    </tr>`;
  }).join("") + space(rows.length-last);
}
function notesView() {
  return `<article class="page notes-page" data-view="notes">
    ${heading("笔记","田野手记／观察记录")}
    <section class="reading">
      <h2>东港水位与设备交接</h2>
      <p>沿堤北上时，依序记录潮位标尺、移动电源与离线备份位置。当天的两次读数都已写入田野手记。</p>
      <div class="reading-scroll" role="region" tabindex="0" aria-label="观察记录表"><table class="reading-table">
        <thead><tr><th scope="col">观察点</th><th scope="col">记录</th><th scope="col">确认</th></tr></thead>
        <tbody><tr><th scope="row">东港北堤</th><td>潮位约 1.42 m，下午重新对齐标尺和照片顺序。</td><td>已核对</td></tr>
        <tr><th scope="row">离线目录</th><td>相片按日期保存于 <code>/data/田野手记/2026-12-04</code>，保留原始时间信息。</td><td>已同步</td></tr>
        <tr><th scope="row">移动电源</th><td>下次使用前查看备用电源记录及设备交接内容。</td><td>待检查</td></tr></tbody>
      </table></div>
      <p>如果下次在手机上记录，请先查看上一行的确认状态，再续写观察。</p>
      <details><summary>展开交接补充</summary><p>设备清单共三件。第一件已随现场照片核对，另两件留在储藏室。</p></details>
    </section>
  </article>`;
}
function componentView(state) {
  const s = state.sample;
  const current = viewVersion(state.preferences)==="current";
  const states = [["default","普通"],["hover","悬停"],["focus","键盘焦点"],["pressed","按下"],["selected","选中"],["disabled","禁用"],["loading","加载"],["success","成功"],["failure","失败"]];
  return `<article class="page component-page tool-sizing" data-view="components">
    ${heading("组件样板","工具、浮层和反馈")}
    <section>
      <h2>按钮尺寸与状态</h2>
      <div class="demo-matrix" tabindex="0" role="region" aria-label="滚动查看按钮矩阵">
        ${[["standard",current?"普通 · 36":"普通 · 36／32"],["compact","紧凑 · 28"],["micro","微型 · 20"]].map(([size,label]) => `<div class="matrix-row">
          <b>${label}</b>${states.map(([id,name])=> `<div class="matrix-cell"><small>${name}</small>${size==="micro"
            ? `<button class="hu-btn huhu-control micro icon-only" aria-label="${name}微型样例" data-demo="${id}" ${id==="selected"?'aria-pressed="true"':""} ${id==="disabled"||id==="loading"?"disabled":'data-act="sample-note"'}>${icon(id==="success"?"Check":id==="failure"?"CircleAlert":id==="loading"?"LoaderCircle":"Plus")}</button>`
            : button(name,id==="success"?"Check":id==="failure"?"CircleAlert":id==="loading"?"LoaderCircle":"Plus",`data-demo="${id}" ${id==="selected"?'aria-pressed="true"':""} ${id==="disabled"||id==="loading"?"disabled":'data-act="sample-note"'}`,"secondary",size)}</div>`).join("")}
        </div>`).join("")}
      </div>
      <div class="tools demo-actions">
        ${button("普通按压","Check",'data-act="sample-note"',"secondary")}
        ${button("弹出菜单","ChevronDown",'data-act="menu" aria-haspopup="menu" aria-expanded="false"',"secondary")}
        ${button(s.selected?"已选中":"可选中","Pin",`data-act="sample-select" aria-pressed="${s.selected}"`,"ghost")}
        ${button(s.saving==="loading"?"保存中…":"保存示例",s.saving==="loading"?"LoaderCircle":"Check",`data-act="sample-save" ${s.saving==="loading"?'aria-disabled="true" aria-busy="true"':""}`,"primary")}
        <small class="inline-feedback" role="status">${{loading:"正在保存…",success:"已保存",error:"保存失败，可重试"}[s.saving]||""}</small>
      </div>
    </section>
    <section>
      <h2>共边与圆角</h2>
      <div class="tools demo-actions">
        <div class="segmented" role="group" aria-label="记录范围">${[["all","全部"],["mine","我的"],["done","已完成"]].map(([id,label])=>button(label,"",`data-room="${id}" aria-pressed="${s.room===id}"`)).join("")}</div>
        ${button("放大圆角","Search",'data-act="radius" aria-expanded="false"',"ghost")}
      </div>
      <div class="round-example" id="round-example">
        <div class="corner-pair"><div>8 → 7 px</div></div>
        <div class="corner-pair themed"><div>主题外角 − 1 px</div></div>
      </div>
    </section>
    <section>
      <h2>浮层与空态</h2>
      <div class="tools demo-actions">
        ${button("打开对话框","Plus",'data-dialog="component" aria-haspopup="dialog"')}
        ${button("打开抽屉","PanelRight",'data-dialog="drawer" aria-haspopup="dialog"',"ghost")}
        ${button("路径提示","CircleHelp",'data-act="tooltip" data-tooltip="/home/wta/projects/田野手记/workbench-ui-review" aria-describedby="tooltip-description"',"ghost")}
        <span id="tooltip-description" class="sr-only">${projectPath}</span>
      </div>
      ${current ? `<div class="card empty">${icon("Inbox",22)}<p>没有匹配的记录。</p></div>` : `<div class="empty-pair">
        <section><h3>紧凑空态 <small>列表、表格、侧栏或面板</small></h3>
          <div class="card empty compact-empty">${icon("Inbox",22)}<p>没有匹配的记录。</p>${button("清除筛选","X",'data-act="sample-note"',"ghost","compact")}</div></section>
        <section><h3>整页空态 <small>首次使用或整个工作区为空</small></h3>
          <div class="card empty">${icon("FolderOpen",30)}<h4>暂无工作区</h4>${button("打开 homecli","SquareTerminal",'data-scene="homecli"',"primary")}</div></section>
      </div>`}
    </section>
  </article>`;
}
function iconRows(group,version) {
  return registry.filter(([g]) => group==="全部" || group===g).map(([g,label,old,next,size,path,status,reason,ref]) => {
    const isAsset = g==="文件图标"||g==="Agent 图标";
    const decided=old!==next||g==="功能栏";
    return `<tr>
      <td><div class="hit-demo"><span class="icon-box" style="--box:${size===18?36:size===16?32:size===14?28:20}px">${icons(version==="current"?old:next,size)}</span></div></td>
      <td><strong>${label}</strong><small>${g} · ${path}</small></td>
      <td><span>${old===next?next:`${old} → ${next}`}</span><small>${size}px 图形${isAsset?" · 装饰":""}</small></td>
      <td>${decided?'<span class="badge">已定</span> ':""}${status}<small>${reason}</small></td>
    </tr>`;
  }).join("");
}
function iconView(state) {
  const groups = ["全部",...new Set(registry.map(([g])=>g))];
  return `<article class="page icon-page tool-sizing" data-view="icons">
    ${heading("图标图谱","入口、操作与资源图标")}
    <div class="tools icon-tools"><label>分组 <select class="field huhu-control" data-change="icon-group">${groups.map((g)=>`<option ${g===state.atlas.group?"selected":""}>${g}</option>`).join("")}</select></label><label class="check"><input type="checkbox" data-change="show-target" ${state.atlas.hits?"checked":""}>显示 44px 命中边界</label></div>
    <div class="atlas-scroll" tabindex="0" role="region" aria-label="滚动查看图标图谱"><table class="atlas-table" ${state.atlas.hits?"data-hit":""}><thead><tr><th scope="col">图形</th><th scope="col">名称与位置</th><th scope="col">图案与尺寸</th><th scope="col">状态与理由</th></tr></thead><tbody>${iconRows(state.atlas.group,viewVersion(state.preferences))}</tbody></table></div>
  </article>`;
}
function simpleModuleView(key) {
  const [label,glyph] = moduleInfo(key);
  const [first,second,action] = moduleSamples[key];
  return `<article class="page simple-module" data-view="${key}">${heading(label)}
    <div class="card compact-list">
      ${[first,second].map((name,i)=>`<button class="row-open" data-module-item="${key}-${i}">${icon(glyph,16)}<span>${name}</span>${icon("ChevronRight",14)}</button>`).join("")}
    </div><section class="card module-detail" hidden aria-labelledby="module-item-title"><h2 id="module-item-title"></h2><p>田野手记 · 示例记录</p>
      <div class="tools">${button(action,"Check",'data-act="module-action"',"primary")}${button("返回列表","ArrowLeft",'data-act="module-back"',"ghost")}</div>
    </section>
  </article>`;
}
const views = {home:homeView,homecli:homecliView,ssh:sshView,settings:settingsView,tables:tablePage,notes:notesView,components:componentView,icons:iconView};

