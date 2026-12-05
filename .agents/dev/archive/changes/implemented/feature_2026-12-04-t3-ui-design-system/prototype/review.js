const comparisonChanges = {
  home: [
    ["页内容边线","桌面 28px／窄屏 20px","桌面 24px／窄屏 20px","a01",".home-page"],
    ["工作台导航","标题栏已有导航抽屉","复用同一套左侧导航抽屉","a05","#rail-trigger","mobile-drawer"]
  ],
  homecli: [
    ["手机侧栏","行内展开","左侧模态抽屉，选择后回原入口","a05","[data-act=homecli-left]","mobile-drawer"],
    ["Space 和会话行","项目与会话各自内缩，尾部宽度随内容","共同图标槽、标题起点和时间列","a05",".agent-space-tree","space"],
    ["正文与输入","输入框上限 530px，宽界面可见","正文、输入共用左右边线","a05",".terminal","terminal"],
    ["右侧工具","三组内容直接排进侧面板","一圈外框、组间单线、图／名称／快捷键三列","a05",".agent-extra","right"],
    ["底部终端","自然高度的输出条","有稳定高度，头部与右面板一致","a05",".agent-bottom","bottom"],
    ["关闭标签","关闭位在选中底色之外","同底色内保留关闭位","a02",".session-tabs","terminal"],
    ["路径与复制","窄屏允许换行","同一行，路径保留尾部","a05",".path-row"]
  ],
  ssh: [
    ["手机侧栏","主机目录抽屉（模块 ≤900px）","与工作台共用左侧抽屉（外壳 ≤819px）","a05","[data-act=ssh-sidebar]","mobile-drawer"],
    ["SSH 工具栏","36px 书写控件和按钮，侧栏工具 28px","同排共享高度，宽工具区 32px","a02",".ssh-tools"],
    ["图标与文字间隔","7px","普通 8px，紧凑 6px","a01",".ssh-tools"],
    ["主机概览","各行使用服务器图","主机、地址、时间用对应图","a03",".ssh-result","ssh-overview"]
  ],
  settings: [
    ["手机版导航","设置分类侧栏","左侧设置抽屉","a05","[data-act=settings-sidebar]","mobile-drawer"],
    ["界面密度","紧凑显示开关","默认／紧凑／触摸单选","a04",".setting-row:has(.density-options, [data-act=compact-list])","appearance"],
    ["分组轮廓","随主题","固定 12px，内部直角行","a01",".setting-group","appearance"],
    ["独立分组间距","22px","32px","a01",".settings-content","appearance"],
    ["标签与输入","外观页 36rem 转纵排","以 32rem 设置容器决定；列间 32px","a01",".setting-row","appearance"],
    ["标题与说明","5px","4px","a01",".setting-row:first-child","appearance"]
  ],
  tables: [
    ["表头","同数据行 36／32px","独立 40px","a01","[data-table=auto] thead"],
    ["表格首列","左 20px，其余横向 12px","各列内边距 8px","a01","[data-table=auto] tbody tr:not(.spacer):first-child td:first-child","table-normal"],
    ["两个表框","以现有局部组距 18px 为参照","独立表外边距 24px","a01",".data-pair"]
  ],
  notes: [
    ["表首末列","边框和列内缩形成独立块","首末列贴段落边线","a01",".reading-table"],
    ["表头与数据格","统一 8px 上下内距","表头 8.8px／600，数据格上下 7.2px","a04",".reading-table thead"]
  ],
  components: [
    ["按钮高度与图文","默认 36px／图文 7px","普通 36／32px、紧凑 28px、微型 20px","a02",".demo-matrix"],
    ["弹出触发器","跟随普通按压缩至 0.97","菜单触发始终保持尺寸","a02","[data-act=menu]"],
    ["内嵌圆角","内外轮廓共用半径","内圈减 1px 描边，8→7px","a02","#round-example"]
  ],
  icons: [
    ["快捷键等图案","Command 等现有映射","Keyboard 等按动作语义映射","a03",".atlas-table","atlas-settings"]
  ],
};

const embeddedReview = parent !== window && new URLSearchParams(location.search).get("pane")==="current";
let comparisonChoice = -1;
let comparisonPort;
let peerUpdateScheduled = false;
let changesScene = "";

function viewVersion(p) {
  if (embeddedReview || p.version==="current") return "current";
  return "target";
}

function effectiveDensity(p) {
  return viewVersion(p)==="current" && p.density==="touch" ? "standard" : p.density;
}

function showComparison() {
  const gallery = $("#preview-gallery");
  const pane = $("#current-pane");
  const frame = $("#current-frame");
  const pair = !embeddedReview && state.preferences.version==="compare";
  gallery.toggleAttribute("data-compare",pair);
  root.toggleAttribute("data-pair-pane",pair || embeddedReview);
  root.toggleAttribute("data-embedded",embeddedReview);
  pane.hidden = !pair;
  $("#target-label").hidden = !pair;
  if (pair && !frame.getAttribute("src")) frame.src = "index.html?pane=current";
}

function sceneControls(scene) {
  const area = $("#scene-controls");
  const {homecli,settings,sample,table}=state;
  const check = (key, label, enabled) => `<label class="check"><input type="checkbox" data-change="${key}" ${enabled?"checked":""}>${label}</label>`;
  const widgets = {
    homecli: () => check("copy-fail","模拟复制失败",homecli.copyFail) + check("show-panels","同时展开底部终端和右侧工具",homecli.bottom && homecli.right),
    settings: () => `<label>设置可用宽度 <input type="range" min="300" max="880" value="${settings.width}" data-input="settings-width"></label><output id="settings-width"></output>`+check("setting-fail","模拟保存失败",settings.failure),
    tables: () => `<label>表格状态 <select class="field" data-change="table-state">${tableStates.map(([id,label])=>`<option value="${id}" ${id===table.state?"selected":""}>${label}</option>`).join("")}</select></label>
      <label>展示行数 <select class="field" data-change="table-count">${[4,199,200,201].map((n)=>`<option ${n===table.count?"selected":""}>${n}</option>`).join("")}</select></label>`,
    components: () => check("sample-error","模拟保存失败",sample.forceError),
  };
  if (changesScene!==scene) {
    area.innerHTML=widgets[scene] ? `<strong>场景控制</strong>${widgets[scene]()}` : "";
    area.hidden=!widgets[scene];
  }
  const values = {"copy-fail":homecli.copyFail,"show-panels":homecli.bottom&&homecli.right,"setting-fail":settings.failure,"sample-error":sample.forceError,"table-count":table.count,"table-state":table.state};
  for (const input of $$("[data-change]",area)) {
    if(input.type==="checkbox") input.checked=values[input.dataset.change];
    else input.value=values[input.dataset.change];
  }
  const range=$('[data-input="settings-width"]',area);
  if (range && document.activeElement!==range) range.value=settings.width;
}

function renderReview(scene) {
  if (embeddedReview) return;
  sceneControls(scene);
  if (changesScene!==scene) {
    changesScene=scene;
    const lines=comparisonChanges[scene] ?? [];
    const list=$("#changes");
    $("#change-summary").textContent=lines.length?`${lines.length} 项`:"";
    list.innerHTML = lines.length
      ? `<ul class="change-list">${lines.map(([label,before,after,id],i)=>`<li><button type="button" data-comparison="${i}" aria-pressed="false"><b>${label}</b><span class="values"><span>${before}</span><span class="change-arrow" aria-hidden="true">→</span><span>${after}</span></span></button><a href="../spec.md#${id}" target="_blank" rel="noopener" aria-label="${label} · 规格 ${id.toUpperCase()}">${id.toUpperCase()}</a></li>`).join("")}</ul>`
      : `<p class="muted change-empty">本页无可见变化。列表为模块入口演示，外壳差异可在工作台查看。</p>`;
  }
  for (const button of $$("[data-comparison]")) button.setAttribute("aria-pressed",String(Number(button.dataset.comparison)===comparisonChoice));
}

function paintComparison(scroll = false) {
  for (const marker of $$("[data-change-highlight]")) marker.removeAttribute("data-change-highlight");
  const item=comparisonChanges[moduleInfo(state.active)[2]]?.[comparisonChoice];
  if (!item) return;
  const visible=(el)=>el && el.getClientRects().length;
  const stageTarget=$$(item[4],workbench).find(el=>!navigationDrawer.contains(el) && visible(el));
  const dialogTarget=navigationDrawer.open ? $(item[4],navigationDrawer) : null;
  const target=visible(dialogTarget) ? dialogTarget : visible(stageTarget) ? stageTarget
    : item[5]==="space" ? $("[data-act=homecli-left]",stage)
      : item[5]==="mobile-drawer" && state.active==="settings" ? $("[data-act=settings-categories]") : null;
  if (!visible(target)) return;
  target.dataset.changeHighlight=item[0];
  if (scroll) {
    const box=target.getBoundingClientRect();
    if (box.left<0 || box.right>innerWidth || box.top<0 || box.top>innerHeight-50) {
      target.scrollIntoView({block:"nearest",inline:"nearest",behavior:"instant"});
    }
  }
}

function chooseComparison(i) {
  comparisonChoice=i===comparisonChoice ? -1 : i;
  const item=comparisonChanges[moduleInfo(state.active)[2]]?.[comparisonChoice];
  const option=item?.[5];
  if (option==="right" || option==="bottom") update("homecli",{[option]:true,focus:false});
  if (option==="space") update("homecli",{left:true,focus:false,expanded:true});
  if (option==="terminal" && !state.homecli.active) change({type:"open-session",key:"review"});
  if (option==="appearance") update("settings",{selected:"外观"});
  if (option==="mobile-drawer" && !moduleNarrow()) {
    change({type:"preference",values:{width:"390"}});
    applyPreferences();
  }
  if (option==="table-normal") update("table",{state:"normal",query:""});
  if (option==="ssh-overview") update("ssh",{files:false,query:""});
  if (option==="atlas-settings") update("atlas",{group:"设置"});
  render();
  paintComparison(true);
  queueComparison(true);
}

function queueComparison(scroll=false) {
  if (!comparisonPort) return;
  if (scroll) {
    comparisonPort.postMessage({state,drafts,choice:comparisonChoice,scroll:true});
    return;
  }
  if (peerUpdateScheduled) return;
  peerUpdateScheduled=true;
  queueMicrotask(()=>{
    peerUpdateScheduled=false;
    comparisonPort?.postMessage({state,drafts,choice:comparisonChoice});
  });
}

function receiveComparison({data}) {
  if (data && typeof data.height==="number" && !embeddedReview) {
    $("#current-frame").style.height=`${Math.max(650,data.height)}px`;
    return;
  }
  if (!data?.state) return;
  const activeChanged=state.active!==data.state.active;
  state=data.state;
  const field=$("#terminal-text");
  if (data.drafts) {
    drafts=data.drafts;
    if (field) field.value=drafts[field.dataset.draftKey] ?? "";
  }
  comparisonChoice=data.choice;
  applyPreferences();
  render({chrome:activeChanged});
  paintComparison(data.scroll && !embeddedReview);
}

function setupComparison() {
  if (embeddedReview) {
    addEventListener("message",(event)=>{
      if (event.source!==parent || event.data!=="huhu-comparison" || !event.ports[0]) return;
      if (location.protocol!=="file:" && event.origin!==location.origin) return;
      comparisonPort?.close();
      comparisonPort=event.ports[0];
      comparisonPort.onmessage=receiveComparison;
      const publishHeight = () => {
        comparisonPort?.postMessage({height:Math.ceil(preview.getBoundingClientRect().height)+2});
      };
      publishHeight();
      new ResizeObserver(publishHeight).observe(preview);
    });
  } else {
    const frame=$("#current-frame");
    frame.addEventListener("load",()=>{
      if (!frame.getAttribute("src")) return;
      comparisonPort?.close();
      const channel=new MessageChannel();
      comparisonPort=channel.port1;
      comparisonPort.onmessage=receiveComparison;
      frame.contentWindow.postMessage("huhu-comparison",location.protocol==="file:"?"*":location.origin,[channel.port2]);
      queueComparison();
    });
    $("#changes").addEventListener("click",(event)=>{
      const button=event.target.closest("[data-comparison]");
      if(button) chooseComparison(Number(button.dataset.comparison));
    });
  }
}

