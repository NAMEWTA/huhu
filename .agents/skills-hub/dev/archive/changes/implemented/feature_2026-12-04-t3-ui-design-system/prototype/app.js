const $ = (value, root = document) => root.querySelector(value);
const $$ = (value, root = document) => [...root.querySelectorAll(value)];
const root = document.documentElement;
const preview = $("#preview");
const stage = $("#stage");
const controls = $("#controls");
const overlay = $("#overlay");
const workbench = $("#workbench");
const navigationLayer = $("#navigation-layer");
const navigationDrawer = $("#navigation-drawer");
const floating = $("#floating");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
let state = initialState();
let renderedView = "";
let overlayTrigger, afterDialog, floatingTrigger, tooltipTimer;
let requestVersion = 0;
let dialogClosing = 0;
let navigationTrigger, navigationClosing;
let navigationScene;
let drafts = {};
let sampleTrigger;
const timers = new Map();

function later(name, duration, task) {
  clearTimeout(timers.get(name));
  const version = requestVersion;
  timers.set(name,setTimeout(() => {
    timers.delete(name);
    if (version === requestVersion) task();
  },duration));
}

function change(action) {
  const previousView=state.active;
  state = reduce(state, action);
  if (previousView!==state.active || action.type==="reset") comparisonChoice=-1;
  queueComparison();
}
function update(area, values) {
  change({type:"update",area,values});
}
function announce(value) {
  $("#announcer").textContent = value;
}
function locator(el) {
  if (!el || !el.matches("button,input,select,summary,[tabindex]")) return "";
  if (el.id) return `#${CSS.escape(el.id)}`;
  const attributes = ["data-act","data-change","data-input","data-pin","data-setting","data-mode-choice","data-row-detail","data-close-session","data-close-shell","data-session","data-scene","data-host","data-room","data-dialog"];
  const attribute = attributes.find((name)=>el.hasAttribute(name));
  return attribute ? `${el.tagName}[${attribute}="${CSS.escape(el.getAttribute(attribute))}"]` : "";
}
function renderRail() {
  $("#rail").innerHTML = modules.map(([key,label,glyph],i) =>
    `${i===6||i===9?'<hr class="rail-separator">':""}<button class="rail-button" data-scene="${key}" aria-label="${label}" title="${label}" ${state.active===key?'aria-current="page"':""}>${icon(glyph,18)}</button>`).join("");
}
function renderTabs() {
  const currentSettings = viewVersion(state.preferences)==="current" && state.active==="settings";
  const settingsSidebar = currentSettings ? ib("设置分类","PanelLeft",'data-act="settings-categories"') : "";
  $("#work-tabs").innerHTML = `<div role="tablist" aria-label="功能标签">${state.shellTabs.map((key)=>{
    const [label,glyph]=moduleInfo(key);
    return tab(label,glyph,key===state.active,key,"shell",key!=="home");
  }).join("")}</div>${ib("打开功能标签","Plus",'data-act="palette" aria-haspopup="dialog"')}${settingsSidebar}`;
}
function compareMeasurements() {
  const current = viewVersion(state.preferences)==="current";
  const comparisons = [
    ["图标与文字", "7 → 8px", "T3 8 · 紧凑 6", 7, 8, "inline"],
    ["标题与说明", "5 → 4px", "T3 4 · 设置行", 5, 4, "block"],
    ["单元格", "12 → 8px", "T3 8 · 当前首列 20", 12, 8, "cell"],
    ["双表外边界", "18* → 24px", "T3 24 · *参照现有组距", 18, 24, "block"],
    ["设置组", "22 → 32px", "T3 32 · 独立组", 22, 32, "block"]
  ];
  const ruler = (distance,kind) => `<span class="ruler ruler-${kind}" style="--distance:${distance}px"><i></i><i></i></span>`;
  $("#measure-sheet").innerHTML = `<div class="measure-grid">${comparisons.map(([title,value,comment,old,next,kind])=>
    `<div><b>${title} · ${value}</b><small>${comment}</small><div class="ruler-pair" aria-hidden="true">${ruler(old,kind)}${ruler(next,kind)}</div></div>`
  ).join("")}</div>`;
  $("#measure-sheet").hidden = !state.preferences.measure;
  $$("[data-measure]",stage).forEach((el)=>{
    const text = el.dataset.measure.replace(/ · .*/,"");
    const values = {
      "图文间距":current?"7px":"8px",
      "标题与说明":current?"5px":"4px",
      "单元格内边距":current?"首列 20px":"8px",
      "双表外边界":current?"18px":"24px"
    };
    if (values[text]) el.dataset.measure = `${text} · ${values[text]}`;
  });
}
function applyPreferences() {
  const p = state.preferences;
  root.dataset.theme = p.theme;
  root.dataset.mode = p.mode;
  root.dataset.motion = p.reduced ? "reduced" : "system";
  root.style.setProperty("--font-size",`${p.size}px`);
  const version = viewVersion(p);
  const versionChanged = preview.dataset.version!==version;
  if (versionChanged) dismissNavigationDrawer({immediate:true,restoreFocus:false});
  preview.dataset.version = version;
  showComparison();
  preview.dataset.density = effectiveDensity(p);
  root.dataset.density = preview.dataset.density;
  $("#rail-trigger").innerHTML=icon(version==="current"?"LayoutGrid":"Menu");
  if (versionChanged) renderTabs();
  preview.toggleAttribute("data-measuring",p.measure);
  preview.style.setProperty("--preview-width",p.width==="auto"?"100%":`${p.width}px`);
  $("#status-view").textContent = viewVersion(p)==="current" ? "当前 huhu" : "目标设计";
  for (const [name,value] of Object.entries(p)) {
    const el = controls.elements.namedItem(name);
    if (el.type==="checkbox") el.checked=value;
    else el.value=value;
  }
}
function render({focus = "", chrome = false}={}) {
  const selected = moduleInfo(state.active)[2];
  const active = document.activeElement;
  if (navigationDrawer.open && navigationScene!==state.active) {
    dismissNavigationDrawer({immediate:true,restoreFocus:false});
  }
  const oldFocus = locator(active);
  const focusedInStage = stage.contains(active);
  const field = $("#terminal-text");
  const textSelection = field && active===field ? [field.selectionStart,field.selectionEnd] : null;
  if (field) drafts[field.dataset.draftKey] = field.value;
  const scrolls = Object.fromEntries($$("[data-table]",stage).map((el)=>[el.dataset.table,[el.scrollTop,el.scrollLeft,el.style.getPropertyValue("--name-width")]]));
  const sessionScroll=$(".session-tabs",stage)?.scrollLeft ?? 0;
  if (chrome) {
    const moduleScroll=$("#work-tabs [role=tablist]")?.scrollLeft ?? 0;
    renderRail();
    renderTabs();
    $("#work-tabs [role=tablist]").scrollLeft=moduleScroll;
    revealActiveTab($("#work-tabs [role=tablist]"));
  }
  const reuseFocus = renderedView===selected;
  stage.innerHTML = views[selected] ? views[selected](state) : simpleModuleView(state.active);
  renderedView = selected;
  renderReview(selected);
  const next = $("#terminal-text");
  if (next) {
    next.dataset.draftKey = state.homecli.active;
    next.value = drafts[state.homecli.active] ?? "";
  }
  $("#scene").value = scenes[selected] ? selected : "";
  $("#hint").textContent = scenes[selected]?.[1] ?? "A03、A04、A05 · 比较列表的长标题、尾部动作和返回焦点。";
  compareMeasurements();
  if (selected==="settings") measureSettings();
  syncSidebarTriggers();
  if (selected==="tables") {
    for (const el of $$("[data-table]",stage)) {
      const scroll = scrolls[el.dataset.table];
      if (scroll) {
        el.style.setProperty("--name-width",scroll[2]);
        el.dataset.restoreY = scroll[0];
        el.dataset.restoreX = scroll[1];
      }
      paintTable(el,true);
    }
  }
  const sessionTabs=$(".session-tabs",stage);
  if (sessionTabs) sessionTabs.scrollLeft=sessionScroll;
  revealActiveTab(sessionTabs);
  paintComparison();
  refreshNavigationDrawer();
  if (focus) $(focus)?.focus({preventScroll:true});
  else if (reuseFocus && oldFocus && (focusedInStage || chrome)) $(oldFocus,focusedInStage?stage:document)?.focus({preventScroll:true});
  if (textSelection && document.activeElement===next && !focus) next.setSelectionRange(...textSelection);
}
function go(key,{focus=true}={}) {
  if (!key) return;
  change({type:"navigate",key});
  render({chrome:true,focus:focus?"#stage h1, #stage .agent-head button":""});
}
function measureSettings() {
  const settings = $(".settings-content",stage);
  const output=$("#settings-width");
  if (!settings || !output) return;
  const width = $(".setting-group",settings).clientWidth;
  output.value = `${width}px · ${width >= 32*parseFloat(getComputedStyle(root).fontSize) ? "左右两列" : "上下排列"}`;
}
function moduleNarrow() {
  return preview.getBoundingClientRect().width<820;
}
function opensNavigationDrawer(area) {
  if (viewVersion(state.preferences)==="target") return moduleNarrow();
  if (area==="workbench") return true;
  return area==="ssh" && $(".ssh-layout",stage)?.clientWidth<=900;
}
function syncSidebarTriggers() {
  const current=preview.dataset.version==="current";
  const baselineSsh=current && opensNavigationDrawer("ssh");
  $(".ssh-layout",stage)?.toggleAttribute("data-host-directory",baselineSsh);
  for (const [area,action,open,desktop,mobile] of [
    ["homecli","homecli-left",state.homecli.left,state.homecli.left?"收起会话列表":"展开会话列表","打开会话导航"],
    ["ssh","ssh-sidebar",state.ssh.sidebar,state.ssh.sidebar?"收起主机":"展开主机",current?"主机目录":"打开主机导航"]
  ]) {
    const control=$(`[data-act="${action}"]`,stage);
    if (!control) continue;
    const drawer=opensNavigationDrawer(area);
    const label=drawer?mobile:desktop;
    control.setAttribute("aria-label",label);
    control.setAttribute("aria-expanded",String(drawer ? navigationDrawer.open && navigationLayer.dataset.area===area : open));
    if (drawer) control.setAttribute("aria-haspopup","dialog");
    else control.removeAttribute("aria-haspopup");
    const toolLabel=$("span",control);
    if (toolLabel) toolLabel.textContent=label;
  }
  if (current && state.active==="settings") {
    const expanded=state.settings.currentNav ?? preview.clientWidth>700;
    $(".settings-layout",stage)?.toggleAttribute("data-categories-collapsed",!expanded);
    const control=$('[data-act="settings-categories"]');
    const label=expanded?"收起导航":"展开导航";
    control?.setAttribute("aria-label",label);
    control?.setAttribute("title",label);
    control?.setAttribute("aria-expanded",String(expanded));
  }
  if (navigationDrawer.open && !opensNavigationDrawer(navigationLayer.dataset.area)) {
    dismissNavigationDrawer({immediate:true,restoreFocus:navigationDrawer.contains(document.activeElement)});
  }
}
new ResizeObserver(()=>{
  measureSettings();
  syncSidebarTriggers();
  revealActiveTab($("#work-tabs [role=tablist]"));
  revealActiveTab($(".session-tabs",stage));
  for (const scroller of $$("[data-table]",stage)) paintTable(scroller);
}).observe(preview);

function paintTable(scroller,force=false) {
  const kind = scroller.dataset.table;
  const t = state.table;
  const rows = tableRows(kind,t);
  const virtual = rows.length > 200;
  const density = effectiveDensity(state.preferences);
  const rowHeight = density==="touch" ? 44 : density==="compact" ? 32 : 36;
  const restoredY = scroller.dataset.restoreY;
  const restoredX = scroller.dataset.restoreX;
  const offset = Math.floor((restoredY ?? scroller.scrollTop)/rowHeight);
  let first = virtual ? Math.max(0,Math.min(rows.length-1,offset-5)) : 0;
  let last = virtual ? Math.min(rows.length, first+Math.ceil(scroller.clientHeight/rowHeight)+12) : rows.length;
  const active = scroller.contains(document.activeElement) ? document.activeElement : null;
  const focused = active?.closest("[data-row]");
  if (virtual && focused && !force) {
    const index = rows.findIndex(({i})=>i===Number(focused.dataset.row));
    if (index >= 0) {
      first=Math.min(first,index);
      last=Math.max(last,index+1);
    }
  }
  const signature = `${first}:${last}:${rowHeight}`;
  if (!force && scroller.dataset.signature===signature) return;
  scroller.dataset.signature=signature;
  scroller.dataset.virtual=virtual;
  scroller.style.setProperty("--demo-row-height",`${rowHeight}px`);
  const table = $("table",scroller);
  table.setAttribute("aria-busy",String(t.state==="loading"));
  if (virtual) table.setAttribute("aria-rowcount",String(rows.length+1));
  else table.removeAttribute("aria-rowcount");
  $("tbody",table).innerHTML = tableBody(kind,t,rows,first,last,rowHeight,preview.dataset.version);
  $(`#${kind}-status`).textContent = rows.length ? `${rows.length} 行 · ${virtual?"窗口化演示":"完整列表"}` : "";
  if (active?.dataset.rowDetail) $(`[data-row-detail="${active.dataset.rowDetail}"]`,scroller)?.focus({preventScroll:true});
  if (restoredY!==undefined) {
    scroller.scrollTop=Number(restoredY);
    scroller.scrollLeft=Number(restoredX);
    delete scroller.dataset.restoreY;
    delete scroller.dataset.restoreX;
  }
}
stage.addEventListener("scroll",(event)=>{
  if (event.target.matches?.("[data-table]")) paintTable(event.target);
},true);

function openDialog(title,body,trigger,{className="",onClose}={}) {
  hideFloating();
  clearTimeout(dialogClosing);
  overlay.className = className;
  if (!overlay.open) overlayTrigger = trigger;
  afterDialog = onClose;
  overlay.innerHTML = `<header><h2 id="overlay-title">${title}</h2>${ib("关闭浮层","X",'data-act="close-dialog"')}</header>${body}`;
  if (!overlay.open) overlay.showModal();
  ($("[autofocus]",overlay) ?? $("#overlay-title")).focus();
}
function dismissDialog(immediate=false) {
  if (!overlay.open) return;
  if (overlay.classList.contains("closing") && !immediate) return;
  const close = ()=>{
    clearTimeout(dialogClosing);
    if (overlay.open) overlay.close();
    overlay.classList.remove("closing");
    overlay.replaceChildren();
  
    const handoff = afterDialog;
    afterDialog = undefined;
    if (handoff) handoff();
    else restoreDialogFocus();
    overlayTrigger=undefined;
    paintComparison();
  };
  if (immediate || state.preferences.reduced || reducedMotion.matches) close();
  else {
    overlay.classList.add("closing");
    dialogClosing = setTimeout(close,200);
  }
}
overlay.addEventListener("cancel",(event)=>{
  event.preventDefault();
  dismissDialog();
});
overlay.addEventListener("click",(event)=>{
  if (event.target!==overlay) return;
  const r = overlay.getBoundingClientRect();
  if (event.clientX<r.left || event.clientX>r.right || event.clientY<r.top || event.clientY>r.bottom) dismissDialog();
});

function openPalette(trigger) {
  const pool = [...modules.map(([key,title,glyph])=>[key,title,glyph]),["components","组件样板","Blocks"],["icons","图标图谱","SlidersHorizontal"]];
  const shortcut = (key) => ({home:"Alt 1",homecli:"Alt 2",ssh:"Alt 3",settings:"Alt 4"})[key] ?? "";
  openDialog("搜索与命令",`<div class="palette">
    <label class="tool-search">${icon("Search")}<span class="sr-only">搜索模块</span><input id="command-search" class="field" autofocus role="combobox" type="search" placeholder="搜索模块、功能或设置…" aria-autocomplete="list" aria-controls="command-options" aria-expanded="true"></label>
    <ul id="command-options" role="listbox" aria-label="匹配命令"></ul><small><kbd>↑ ↓</kbd> 选择　<kbd>Enter</kbd> 打开　<kbd>Esc</kbd> 关闭</small>
  </div>`,trigger,{className:"command-overlay"});
  const search = $("#command-search");
  const list = $("#command-options");
  let matches = pool;
  let active = 0;
  const redraw = ()=>{
    list.innerHTML = matches.length ? matches.map(([key,title,glyph],i)=>`<li role="option" id="command-${key}" aria-selected="${i===active}" data-command="${key}">${icon(glyph)}<span>${title}</span><kbd>${shortcut(key)}</kbd></li>`).join("") : `<li class="muted">没有匹配的命令</li>`;
    const option = list.children[active];
    if (option?.id) {
      search.setAttribute("aria-activedescendant",option.id);
      option.scrollIntoView({block:"nearest"});
    } else search.removeAttribute("aria-activedescendant");
  };
  search.addEventListener("input",()=>{
    const q = search.value.trim().toLowerCase();
    matches = pool.filter(([key,title])=>`${key} ${title}`.toLowerCase().includes(q));
    active=0;
    redraw();
  });
  search.addEventListener("keydown",(event)=>{
    if (event.isComposing || event.keyCode===229 || !matches.length) return;
    if (["ArrowDown","ArrowUp"].includes(event.key)) {
      event.preventDefault();
      active=(active+(event.key==="ArrowDown"?1:-1)+matches.length)%matches.length;
      redraw();
    } else if (event.key==="Enter") {
      event.preventDefault();
      selectCommand(matches[active][0]);
    }
  });
  redraw();
}
function selectCommand(key) {
  afterDialog=()=>go(key);
  dismissDialog();
}
const navigationDrawers = {
  workbench: ["工作台导航",() => modules.map(([key,name,glyph])=>button(name,glyph,`data-command="${key}" ${state.active===key?'aria-current="page"':""}`,"ghost")).join("")],
  homecli: ["会话导航",() => spaceTree(state,"drawer-sessions")],
  ssh: ["主机导航",() => hostNavigation(state.ssh.host)],
  settings: ["设置导航",() => settingsNavigation(state)],
};

function restoreDialogFocus() {
  const target = overlayTrigger?.isConnected ? overlayTrigger : $(locator(overlayTrigger)||"#stage");
  (target ?? stage).focus({preventScroll:true});
}
function openNavigationDrawer(area,trigger) {
  if (navigationDrawer.open) return;
  hideFloating();
  if (area==="homecli" && !state.homecli.expanded) update("homecli",{expanded:true});
  const current=preview.dataset.version==="current";
  const [name,items]=navigationDrawers[area];
  const title=current && area==="ssh" ? "主机目录" : name;
  navigationTrigger=trigger;
  navigationScene=state.active;
  navigationLayer.dataset.area=area;
  navigationDrawer.innerHTML=`<header><h2 id="navigation-title">${title}</h2>${ib("关闭"+title,"X",'data-act="close-navigation"')}</header><nav class="nav-drawer" aria-label="${title}">${items()}</nav>`;
  navigationLayer.hidden=false;
  for (const sibling of workbench.children) {
    if (sibling!==navigationLayer) sibling.inert=true;
  }
  trigger.setAttribute("aria-expanded","true");
  navigationDrawer.show();
  focusNavigationItem($(".nav-drawer [aria-current]",navigationDrawer) ?? $("button",navigationDrawer));
  paintComparison();
}
function focusNavigationItem(item) {
  item.focus({preventScroll:true});
  const panel=navigationDrawer.getBoundingClientRect();
  const row=item.getBoundingClientRect();
  if (row.bottom>panel.bottom) navigationDrawer.scrollTop+=row.bottom-panel.bottom;
  if (row.top<panel.top) navigationDrawer.scrollTop+=row.top-panel.top;
}
function dismissNavigationDrawer({activate,immediate=false,restoreFocus=true}={}) {
  if (!navigationDrawer.open || (navigationClosing && !immediate)) return;
  const close=()=>{
    clearTimeout(navigationClosing);
    navigationClosing=undefined;
    const trigger=navigationTrigger;
    const selector=locator(trigger);
    const focused=document.activeElement;
    const returnFocus=restoreFocus && (focused===document.body || navigationDrawer.contains(focused));
    navigationTrigger=undefined;
    navigationDrawer.close();
    navigationLayer.hidden=true;
    navigationLayer.classList.remove("closing");
    navigationDrawer.replaceChildren();
    for (const sibling of workbench.children) {
      if (sibling!==navigationLayer) sibling.inert=false;
    }
    (trigger.isConnected ? trigger : $(selector))?.setAttribute("aria-expanded","false");
    activate?.();
    if (returnFocus) {
      const target=trigger.isConnected ? trigger : $(selector);
      if (target?.getClientRects().length) target.focus({preventScroll:true});
      else stage.focus({preventScroll:true});
    }
    paintComparison();
  };
  if (immediate || state.preferences.reduced || reducedMotion.matches) close();
  else {
    navigationLayer.classList.add("closing");
    navigationClosing=setTimeout(close,200);
  }
}
navigationLayer.addEventListener("click",(event)=>{
  if (event.target===navigationLayer) dismissNavigationDrawer();
});
navigationDrawer.addEventListener("keydown",(event)=>{
  if (event.isComposing) return;
  if (event.key==="Escape") {
    event.preventDefault();
    event.stopPropagation();
    dismissNavigationDrawer();
  }
  if (event.key==="Tab") {
    const buttons=$$("button:not(:disabled)",navigationDrawer).filter(el=>el.getClientRects().length);
    const edge=event.shiftKey ? buttons[0] : buttons.at(-1);
    if (event.target===edge) {
      event.preventDefault();
      (event.shiftKey ? buttons.at(-1) : buttons[0]).focus();
    }
  }
});
function refreshNavigationDrawer() {
  if (!navigationDrawer.open || navigationClosing) return;
  const nav=$(".nav-drawer",navigationDrawer);
  const focused=nav.contains(document.activeElement) ? locator(document.activeElement) : "";
  nav.innerHTML=navigationDrawers[navigationLayer.dataset.area][1]();
  if (focused) focusNavigationItem($(focused,nav) ?? $("button",nav));
}
function selectNavigationItem(trigger,activate) {
  if (navigationDrawer.contains(trigger)) dismissNavigationDrawer({activate});
  else activate();
}
function openSampleDialog(which,trigger) {
  const config = {
    component:["保存布局","将当前筛选与列宽保存为示例视图。","保存"],
    drawer:["查看工作区","右侧展示工作区文件和记录。","关闭"],
    "ssh-connect":["连接主机",`连接「${state.ssh.host}」的演示。`,"连接"],
    "ssh-host":["新建主机","输入主机的显示名称。","保存"],
    "automation-plan":["新建计划","输入自动化计划的名称。","创建"],
    "ledger-record":["记一笔","输入这笔流水的名称。","保存"]
  };
  const [title,desc,confirm] = config[which];
  openDialog(title,`<div class="dialog-body"><p>${desc}</p>${["ssh-host","automation-plan","ledger-record"].includes(which)?'<label>名称 <input class="field" aria-label="名称"></label>':""}</div>
    <footer class="dialog-actions">${button("取消","",'data-act="close-dialog" autofocus',"secondary")}${button(confirm,"Check",`data-confirm="${which}"`,"primary")}</footer>`,trigger,{className:which==="drawer"?"drawer-overlay":""});
}
function showFloating(trigger,kind) {
  hideFloating();
  floatingTrigger=trigger;
  floating.className=kind;
  floating.hidden=false;
  if (kind==="popup-menu") {
    floating.id="floating";
    floating.setAttribute("role","menu");
    floating.setAttribute("aria-label","示例操作");
    floating.innerHTML = [["Pencil","编辑","E"],["Copy","复制","Ctrl C"],["Archive","归档",""]].map(([glyph,label,key])=>
      `<button role="menuitem" tabindex="-1" data-menu-choice="${label}" type="button">${icon(glyph)}<span>${label}</span><kbd>${key}</kbd></button>`).join("");
    trigger.setAttribute("aria-expanded","true");
  } else {
    floating.setAttribute("role","tooltip");
    floating.removeAttribute("aria-label");
    floating.textContent=trigger.dataset.tooltip;
  }
  if (typeof floating.showPopover==="function") {
    floating.setAttribute("popover","manual");
    floating.showPopover();
  }
  const r=trigger.getBoundingClientRect();
  const width=floating.offsetWidth;
  const x=Math.max(8,Math.min(r.left,innerWidth-width-8));
  const below=r.bottom+5;
  const y=below+floating.offsetHeight>innerHeight ? Math.max(8,r.top-floating.offsetHeight-5) : below;
  floating.style.left=`${x}px`;
  floating.style.top=`${y}px`;
  if (kind==="popup-menu") $("button",floating).focus();
}
function hideFloating(restore=false) {
  clearTimeout(tooltipTimer);
  if (floating.hidden) return;
  if (typeof floating.hidePopover==="function" && floating.matches(":popover-open")) floating.hidePopover();
  floating.removeAttribute("popover");
  floating.hidden=true;
  if (floatingTrigger?.getAttribute("aria-haspopup")==="menu") floatingTrigger.setAttribute("aria-expanded","false");
  if (restore) floatingTrigger?.focus({preventScroll:true});
  floatingTrigger=undefined;
}

function copyPath() {
  if (state.homecli.copy==="pending") return;
  clearTimeout(timers.get("copy-reset"));
  const failure=state.homecli.copyFail;
  update("homecli",{copy:"pending"});
  render();
  later("copy",120,()=>{
    // Mock result. file:// reviews must not overwrite the viewer's clipboard.
    const copy=failure?"error":"success";
    update("homecli",{copy});
    if (state.active==="homecli") render();
    if (copy==="success") later("copy-reset",1000,()=>{
      update("homecli",{copy:"idle"});
      if (state.active==="homecli") render();
    });
  });
}
function saveDensity(value) {
  const failed=state.settings.failure;
  if (!failed) change({type:"preference",values:{density:value}});
  update("settings",{message:failed?"保存失败，示例存储暂不可用，已恢复原值。":"已保存设置。"});
  applyPreferences();
  const focus=preview.dataset.version==="current" ? '[data-act="compact-list"]'
    : `[data-change="density-choice"][value="${state.preferences.density}"]`;
  render({focus});
}
function saveSample() {
  if (state.sample.saving==="loading") return;
  update("sample",{saving:"loading"});
  render();
  later("sample",520,()=>{
    update("sample",{saving:state.sample.forceError?"error":"success"});
    if (state.active==="components") render();
  });
}
function toggleSidebar(area,trigger) {
  if (opensNavigationDrawer(area)) {
    openNavigationDrawer(area,trigger);
    return;
  }
  const prop = area==="homecli"?"left":"sidebar";
  update(area,{[prop]:!state[area][prop]});
  render();
}
function handleAction(name,trigger) {
  const h = state.homecli;
  switch(name) {
    case "palette": openPalette(trigger); break;
    case "close-dialog": dismissDialog(); break;
    case "close-navigation": dismissNavigationDrawer(); break;
    case "compact-list": saveDensity(effectiveDensity(state.preferences)==="compact"?"standard":"compact"); break;
    case "settings-categories": update("settings",{currentNav:trigger.getAttribute("aria-expanded")!=="true"}); render(); break;
    case "space":
      update("homecli",{expanded:!h.expanded}); render(); break;
    case "homecli-left": toggleSidebar("homecli",trigger); break;
    case "homecli-bottom":
    case "homecli-right":
    case "homecli-focus": {
      const panel=name.split("-")[1];
      update("homecli",{[panel]:!h[panel]}); render(); break;
    }
    case "close-right":
    case "close-bottom": {
      const panel=name.split("-")[1];
      update("homecli",{[panel]:false});
      render({focus:`[data-act="homecli-${panel}"]`}); break;
    }
    case "copy": copyPath(); break;
    case "ssh-sidebar": toggleSidebar("ssh",trigger); break;
    case "ssh-files": update("ssh",{files:!state.ssh.files,query:""}); render(); break;
    case "settings-sidebar": openNavigationDrawer("settings",trigger); break;
    case "table-retry":
      update("table",{state:"loading"}); render();
      later("table-retry",420,()=>{
        update("table",{state:"normal",query:""});
        if (moduleInfo(state.active)[2]==="tables") render({focus:"#stage input[data-input=table-query]"});
      }); break;
    case "table-clear":
      update("table",{state:"normal",query:""}); render({focus:"#stage input[data-input=table-query]"}); break;
    case "menu":
      if (floatingTrigger===trigger && !floating.hidden) hideFloating(true); else showFloating(trigger,"popup-menu"); break;
    case "tooltip":
      if (floatingTrigger===trigger && !floating.hidden) hideFloating(true); else showFloating(trigger,"tooltip"); break;
    case "radius": {
      const expanded=trigger.getAttribute("aria-expanded")==="true";
      trigger.setAttribute("aria-expanded",String(!expanded));
      $("#round-example").classList.toggle("expanded",!expanded); break;
    }
    case "sample-select": update("sample",{selected:!state.sample.selected}); render(); break;
    case "sample-save": saveSample(); break;
    case "sample-note": {
      const feedback=$(".demo-actions .inline-feedback",stage);
      feedback.textContent="已操作样例。"; break;
    }
    case "module-action":
      $(".module-detail p",stage).textContent="示例操作已完成。"; break;
    case "module-back":
      $(".module-detail",stage).hidden=true; sampleTrigger?.focus(); break;
  }
}

function click(event) {
  const trigger=event.target.closest("button,[data-command]");
  if (!trigger) return;
  const d=trigger.dataset;
  if (trigger.id==="palette-trigger") return openPalette(trigger);
  if (trigger.id==="rail-trigger") return openNavigationDrawer("workbench",trigger);
  if (d.command) return navigationDrawer.contains(trigger)
    ? selectNavigationItem(trigger,()=>go(d.command,{focus:false}))
    : selectCommand(d.command);
  if (d.scene) return go(d.scene);
  if (d.closeShell) {
    change({type:"close-shell",key:d.closeShell});
    render({chrome:true,focus:'#work-tabs [aria-selected="true"]'}); return;
  }
  if (d.session) return selectNavigationItem(trigger,()=>{
    change({type:"open-session",key:d.session});
    const focus=trigger.classList.contains("row-open") ? locator(trigger) : '.session-tabs [aria-selected="true"]';
    render({focus});
  });
  if (d.closeSession) {
    change({type:"close-session",key:d.closeSession});
    render({focus:state.homecli.active?'.session-tabs [aria-selected="true"]':'#terminal-view button'}); return;
  }
  if (d.pin) {
    change({type:"pin",key:d.pin});
    render(); return;
  }
  if (d.setting) return selectNavigationItem(trigger,()=>{
    update("settings",{selected:d.setting});
    render();
  });
  if (d.host) return selectNavigationItem(trigger,()=>{
    update("ssh",{host:d.host,query:""});
    render();
  });
  if (d.modeChoice) {
    update("settings",{mode:d.modeChoice});
    change({type:"preference",values:{mode:d.modeChoice==="system"?(matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"):d.modeChoice}});
    applyPreferences();
    render(); return;
  }
  if (d.room) {
    update("sample",{room:d.room});
    render(); return;
  }
  if (d.menuChoice) {
    $(".demo-actions .inline-feedback",stage).textContent=`已选择${d.menuChoice}。`;
    hideFloating(true); return;
  }
  if (d.dialog) return openSampleDialog(d.dialog,trigger);
  if (d.confirm) {
    announce("示例操作已完成。");
    dismissDialog(); return;
  }
  if (d.rowDetail) {
    update("table",{selected:d.rowDetail});
    const label=trigger.closest("tr").querySelector("td").textContent;
    trigger.closest("tr").toggleAttribute("data-selected",true);
    openDialog("记录详情",`<div class="dialog-body"><h3>${encode(label)}</h3><p>示例行 · ${trigger.closest("tr").cells[1].textContent}</p></div><footer class="dialog-actions">${button("返回表格","",'data-act="close-dialog" autofocus')}</footer>`,trigger);
    return;
  }
  if (d.moduleItem) {
    sampleTrigger=trigger;
    $(".module-detail",stage).hidden=false;
    const title=$("#module-item-title");
    title.textContent=trigger.querySelector("span").textContent;
    title.tabIndex=-1;
    title.focus(); return;
  }
  if (d.act) handleAction(d.act,trigger);
}
document.addEventListener("click",click);
document.addEventListener("pointerdown",(event)=>{
  if (!floating.hidden && !floating.contains(event.target) && !floatingTrigger?.contains(event.target)) hideFloating();
});
function changeControl(event) {
  const input = event.target;
  if (input.form===controls) {
    change({type:"preference",values:{[input.name]:input.type==="checkbox"?input.checked:input.value}});
    applyPreferences();
    if (input.name==="measure") compareMeasurements();
    else if (input.name==="width") measureSettings();
    else render();
    return;
  }
  const fields = {
    "copy-fail":["homecli","copyFail",input.checked],
    "setting-fail":["settings","failure",input.checked],
    "sample-error":["sample","forceError",input.checked],
    "ssh-host":["ssh","host",input.value],
    "table-state":["table","state",input.value],
    "table-count":["table","count",Number(input.value)]
  };
  const key=input.dataset.change;
  if (key==="show-panels") {
    update("homecli",{bottom:input.checked,right:input.checked,focus:false});
    render(); return;
  }
  if (fields[key]) {
    const [area,field,value]=fields[key];
    const values = {[field]:value};
    if (key==="copy-fail") values.copy="idle";
    if (key==="table-state"||key==="table-count") {
      values.selected="";
      for (const el of $$("[data-table]",stage)) el.scrollTop=0;
    }
    update(area,values);
    if (input.type!=="checkbox" || key==="copy-fail") render();
  } else if (key==="density-choice") {
    saveDensity(input.value);
  } else if (key==="setting-example") {
    update("settings",{examples:{...state.settings.examples,[state.settings.selected]:input.value}});
  } else if (["theme","size"].includes(key)) {
    change({type:"preference",values:{[key]:input.value}});
    applyPreferences(); render();
  } else if (key==="icon-group") {
    update("atlas",{group:input.value});
    $(".atlas-table tbody").innerHTML=iconRows(input.value,viewVersion(state.preferences));
  } else if (key==="show-target") {
    update("atlas",{hits:input.checked});
    $(".atlas-table").toggleAttribute("data-hit",input.checked);
  }
}
document.addEventListener("change",changeControl);
document.addEventListener("input",(event)=>{
  const input=event.target;
  if (input.id==="terminal-text") {
    drafts[input.dataset.draftKey]=input.value;
    queueComparison();
    return;
  }
  switch (input.dataset.input) {
    case "ssh-query":
      update("ssh",{query:input.value}); $("#ssh-results").innerHTML=sshResults(state.ssh,viewVersion(state.preferences)); break;
    case "table-query":
      update("table",{query:input.value,state:"normal"});
      for (const el of $$("[data-table]",stage)) {
        el.scrollTop=0;
        paintTable(el,true);
      }
      renderReview("tables"); break;
    case "settings-width":
      update("settings",{width:Number(input.value)});
      $(".settings-content",stage)?.style.setProperty("--settings-width",`${input.value}px`);
      measureSettings(); break;
  }
});
$("#scene").addEventListener("change",(event)=>go(event.target.value));
controls.addEventListener("reset",(event)=>{
  event.preventDefault();
  if (overlay.open) dismissDialog(true);
  dismissNavigationDrawer({immediate:true,restoreFocus:false});
  hideFloating();
  requestVersion++;
  for (const timer of timers.values()) clearTimeout(timer);
  timers.clear();
  drafts={};
  $("#terminal-text")?.remove();
  change({type:"reset"});
  applyPreferences(); render({chrome:true});
});

function revealActiveTab(strip) {
  if (!strip) return;
  const selected=$('[role="tab"][aria-selected="true"]',strip)?.closest(".tab-item");
  if (!selected) return;
  const rect=strip.getBoundingClientRect();
  const item=selected.getBoundingClientRect();
  const padding=4;
  if (item.left<rect.left+padding || item.right>rect.right-padding) {
    strip.scrollLeft+=item.left-rect.left-padding;
  }
  markLeadingTabs(strip);
}
function markLeadingTabs(strip) {
  const edge=strip.getBoundingClientRect().left;
  for (const item of $$(".tab-item",strip)) {
    const clip=edge-item.getBoundingClientRect().left;
    item.toggleAttribute("data-leading-clip",clip>1);
    if (clip>1) item.style.setProperty("--tab-clip",`${clip}px`);
    else item.style.removeProperty("--tab-clip");
  }
}
document.addEventListener("scroll",(event)=>{
  if (event.target.matches?.(".tabbar [role=tablist],.session-tabs")) markLeadingTabs(event.target);
},true);
function stepTabs(event,strip) {
  const tabs=$$('[role="tab"]',strip);
  const i=tabs.indexOf(event.target);
  if (i<0) return;
  const key=event.key;
  if (key==="Delete") {
    const close=event.target.nextElementSibling;
    if (close) close.click();
    event.preventDefault(); return;
  }
  if (!["ArrowRight","ArrowLeft","Home","End"].includes(key)) return;
  event.preventDefault();
  const next=key==="Home"?0:key==="End"?tabs.length-1:(i+(key==="ArrowRight"?1:-1)+tabs.length)%tabs.length;
  const target=tabs[next];
  if (target.dataset.scene) {
    go(target.dataset.scene,{focus:false});
    $('#work-tabs [aria-selected="true"]')?.focus();
  } else target.click();
}
document.addEventListener("keydown",(event)=>{
  if (event.isComposing || event.keyCode===229 || navigationDrawer.contains(event.target)) return;
  const {key}=event;
  if ((event.ctrlKey||event.metaKey) && key.toLowerCase()==="k") {
    event.preventDefault();
    if (overlay.open && $(".palette",overlay)) dismissDialog();
    else if (!overlay.open) openPalette(document.activeElement);
    return;
  }
  if (event.altKey && !overlay.open && /[1-4]/.test(key) && key.length===1) {
    event.preventDefault();
    go(["home","homecli","ssh","settings"][Number(key)-1]); return;
  }
  if (key==="Escape" && !floating.hidden) {
    event.preventDefault();
    hideFloating(true); return;
  }
  if (key==="Escape" && overlay.open) {
    event.preventDefault();
    dismissDialog(); return;
  }
  if (floating.contains(event.target) && ["ArrowDown","ArrowUp","Home","End","Tab"].includes(key)) {
    if (key==="Tab") {hideFloating(true);return;}
    const options=$$('[role="menuitem"]',floating);
    const i=options.indexOf(event.target);
    const next=key==="Home"?0:key==="End"?options.length-1:(i+(key==="ArrowDown"?1:-1)+options.length)%options.length;
    event.preventDefault(); options[next]?.focus(); return;
  }
  if (event.target.matches(".resize-column") && ["ArrowLeft","ArrowRight"].includes(key)) {
    const table=event.target.closest(".table-scroll");
    setColWidth(table,$("th",table).offsetWidth+(key==="ArrowRight"?12:-12));
    event.preventDefault(); return;
  }
  const strip=event.target.closest('[role="tablist"]');
  if (strip) stepTabs(event,strip);
});
function setColWidth(scroller,width) {
  scroller.style.setProperty("--name-width",`${Math.max(122,Math.min(width,560))}px`);
}
stage.addEventListener("pointerdown",(event)=>{
  const handle=event.target.closest(".resize-column");
  if (!handle || event.button!==0) return;
  const table=handle.closest(".table-scroll");
  const startX=event.clientX;
  const width=handle.closest("th").offsetWidth;
  handle.setPointerCapture(event.pointerId);
  const move=(next)=>setColWidth(table,width+next.clientX-startX);
  handle.addEventListener("pointermove",move);
  handle.addEventListener("lostpointercapture",()=>handle.removeEventListener("pointermove",move),{once:true});
});
stage.addEventListener("pointerover",(event)=>{
  const trigger=event.target.closest("[data-tooltip]");
  if (trigger && !trigger.contains(event.relatedTarget)) {
    clearTimeout(tooltipTimer);
    tooltipTimer=setTimeout(()=>showFloating(trigger,"tooltip"),400);
  }
});
stage.addEventListener("pointerout",(event)=>{
  const trigger=event.target.closest("[data-tooltip]");
  if (trigger && !trigger.contains(event.relatedTarget)) {
    clearTimeout(tooltipTimer);
    tooltipTimer=setTimeout(()=>hideFloating(),250);
  }
});
floating.addEventListener("pointerenter",()=>clearTimeout(tooltipTimer));
floating.addEventListener("pointerleave",()=>{
  if (floating.getAttribute("role")==="tooltip") hideFloating();
});
stage.addEventListener("focusin",(event)=>{
  if (event.target.matches("[data-tooltip]:focus-visible")) showFloating(event.target,"tooltip");
});
stage.addEventListener("focusout",(event)=>{
  if (event.target===floatingTrigger && floating.getAttribute("role")==="tooltip") hideFloating();
});
addEventListener("resize",()=>hideFloating());
$("#scene").innerHTML = `<option value="" disabled>其他模块</option>${Object.entries(scenes).map(([key,[label]])=>`<option value="${key}">${label}</option>`).join("")}`;
$("#palette-trigger").insertAdjacentHTML("afterbegin",icon("Search"));
$(".window-controls").innerHTML=["Minus","Square","X"].map((glyph)=>icon(glyph,12)).join("");
setupComparison();
applyPreferences();
render({chrome:true});

