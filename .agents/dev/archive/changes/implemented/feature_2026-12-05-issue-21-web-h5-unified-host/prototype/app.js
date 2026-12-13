const narrow = matchMedia("(width < 820px)");

function routeLabel() {
  return modules.find(entry => entry[0] === state.route.module)?.[1] || "未知路径";
}

function syncAppearance() {
  Object.assign(document.documentElement.dataset, state.appearance);
}

function go(module, target = "", mode = state.mode, options = {}) {
  captureScroll();
  const next = routeHash(module, target, mode);
  if (location.hash !== next) history.pushState(null, "", next);
  state.mode = mode;
  state.route = { module, target };
  if (!["notes", "mail"].includes(module)) state.notice = null;
  render({ focusPage: !options.object });
  if (options.object) {
    const link = [...document.querySelectorAll("[data-object-id]")].find(item => item.dataset.objectId === options.object);
    (link || byId("object-search"))?.focus({ preventScroll: true });
  }
}

function applyLocation() {
  captureScroll();
  const next = readLocation(location.hash);
  state.mode = next.mode;
  state.route = next.route;
  if (next.key !== undefined) startLogin(next.key);
  else render({ focusPage: true });
}

function openAccessHash(hash) {
  if (!state.host.enabled && !state.hostUnavailable) enablePreviewHost();
  if (state.mode === "desktop") state.webVia = state.host.origin ? "https" : "http";
  history.pushState(null, "", hash);
  applyLocation();
}

function brand() {
  return node("div", { class: "hu-row shell-brand" }, node("img", { src: "assets/huhu-mark.svg", alt: "" }), "Huhu");
}

function navigationLinks(iconOnly) {
  return modules.map(([id, name, icon]) => routeLink(id, id === "settings" ? "host" : "", name, {
    icon, iconOnly, active: id === state.route.module ? "page" : null,
  }));
}

function openNavigation() {
  const drawer = byId("navigation");
  const trigger = byId("nav-toggle");
  if (drawer.open) return;
  const links = navigationLinks(false);
  contents(drawer,
    node("header", { class: "hu-row hu-row-between shell-drawer-head" },
      node("h2", { id: "navigation-title" }, "工作台导航"),
      button("关闭导航", () => drawer.close(), { icon: "X", iconOnly: true, variant: "ghost" })),
    node("nav", { class: "shell-drawer-nav", "aria-label": "工作台模块" }, links));
  drawer.returnValue = "";
  drawer.showModal();
  trigger.setAttribute("aria-expanded", "true");
  (links.find(link => link.getAttribute("aria-current") === "page") || links[0]).focus();
}

const navigationDrawer = byId("navigation");
let outsidePress = false;
navigationDrawer.addEventListener("pointerdown", event => { outsidePress = event.target === navigationDrawer; });
navigationDrawer.addEventListener("pointerup", event => {
  if (outsidePress && event.target === navigationDrawer) {
    const rect = navigationDrawer.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) navigationDrawer.close();
  }
  outsidePress = false;
});
navigationDrawer.addEventListener("close", () => {
  const trigger = byId("nav-toggle");
  if (trigger) trigger.setAttribute("aria-expanded", "false");
  if (navigationDrawer.returnValue !== "route" && trigger?.getClientRects().length) trigger.focus({ preventScroll: true });
});

function render({ focusPage = false, focusKey = false } = {}) {
  const authorized = state.mode === "desktop" || Boolean(state.session && !state.loginBusy);
  const nav = button("打开工作台导航", openNavigation, {
    icon: "Menu", iconOnly: true, variant: "ghost", id: "nav-toggle", class: "hu-btn shell-mobile-only",
    "aria-controls": "navigation", "aria-expanded": "false",
  });
  const iconOnly = narrow.matches;
  const switchMode = state.mode === "desktop"
    ? button("打开 Web", () => {
      if (!state.host.enabled && !state.hostUnavailable) enablePreviewHost();
      state.webVia = state.host.origin ? "https" : "http";
      go("home", "", "web");
    }, { id: "open-web", icon: "Globe", iconOnly })
    : button("本机控制台", () => go("settings", "host", "desktop"), { id: "open-desktop", icon: "Monitor", iconOnly });
  contents(byId("titlebar"), row(authorized && nav, brand(), node("span", { class: "shell-wide-only hu-muted" }, " / " + vault)),
    node("div", { class: "hu-row shell-title-tools" },
      switchMode,
      state.mode === "web" && authorized && button("退出登录", logoutDialog, { id: "logout", variant: "ghost", icon: "LogOut", iconOnly }),
      button("演示", demoDialog, { id: "demo-open", variant: "ghost" })));
  byId("rail").hidden = !authorized;
  contents(byId("rail"), authorized && navigationLinks(true));
  const target = byId("main");
  contents(target, !authorized ? webLogin() : workbenchView());
  target.scrollTop = 0;
  const renderedList = byId("module-list");
  if (renderedList) renderedList.scrollTop = state.listScroll.get(renderedList.dataset.module) ?? 0;
  contents(byId("statusbar"), row(
    badge(connectionLabel(), state.offline && state.mode === "web" ? "warning" : authorized ? "success" : null),
    node("span", { class: "shell-session-name hu-prose" }, vault),
  ), node("span", { class: "hu-small" }, "交互原型 · 模拟数据"));
  document.title = "Huhu · " + (authorized ? routeLabel() : "Web Key 登录");
  if (focusKey && !authorized) byId("web-key")?.focus({ preventScroll: true });
  if (focusPage) {
    const detail = target.querySelector("#module-detail [data-page-title]");
    const heading = detail?.getClientRects().length && state.route.target ? detail
      : [...target.querySelectorAll("[data-page-title]")].find(item => item.getClientRects().length);
    heading?.focus({ preventScroll: true });
  }
}

function workbenchView() {
  const { module, target } = state.route;
  if (state.disabledPlugins.has(module)) return page(routeLabel(), null, [
    callout("此插件在当前 Vault 中已停用。", "warning"), code("plugin-disabled"),
    routeLink("plugins", "", "打开插件中心", { class: "hu-btn" }),
  ]);
  if (splitModules.has(module)) return splitView(module, target);
  switch (module) {
    case "home": return homeView();
    case "ledger": return ledgerView(target);
    case "gateway": return gatewayPage();
    case "health": return healthPage();
    case "plugins": return pluginPage();
    case "settings": return settingsShell(target);
    default: return page("页面找不到", null, [callout("此深链无效或未登记。", "danger"), routeLink("home", "", "返回工作台", { class: "hu-btn" })]);
  }
}

function demoDialog() {
  showModal("演示场景", close => {
    const hasSession = Boolean(state.session);
    const act = callback => () => { close(); callback(); };
    const login = value => act(() => {
      if (state.mode === "web" && !state.session) {
        const field = byId("web-key");
        if (!field) return;
        field.value = value;
        requestAnimationFrame(() => field.focus());
      } else openAccessHash(demoAccessHash(value, formatRoute("notes", notePath)));
    });
    const use = (label, callback, attributes) => button(label, act(callback), attributes);
    const focusLogin = () => render({ focusKey: state.mode === "web" });
    const scene = selector(state.offline ? "offline" : "online", [["online", "连接正常"], ["offline", "断网"]], {
      id: "demo-network", onchange: event => {
        state.offline = event.target.value === "offline";
        if (state.offline && hasSession) state.terminalPaused = true;
        close();
        refresh();
      },
    });
    const fault = selector(state.host.fault, simulatedFailures, {
      id: "demo-host-fault", onchange: event => {
        state.host.fault = event.target.value;
        close();
        refresh("demo-open");
      },
    });
    const copy = selector(state.clip, [["missing", "无剪贴板接口"], ["denied", "权限拒绝"], ["supported", "模拟剪贴板可用"]], {
      id: "demo-clipboard", onchange: event => { state.clip = event.target.value; },
    });
    const transfer = selector(state.transferFault, [["", "正常"], ["expired", "句柄已过期"], ["disk", "磁盘空间暂不足"], ["interrupted", "中途断开"]], {
      id: "demo-transfer", onchange: event => { state.transferFault = event.target.value; },
    });
    return [
      muted("所有 Key、服务器、邮箱和终端均为虚构样本。刷新会重建内存状态；当前深链留在地址栏。"),
      card(node("h3", {}, "访问与会话"), row(
        button("使用 Web Key A", login(sampleKey.a)),
        button("使用 Web Key B", login(sampleKey.b)),
        button("使用 Tool Key", login(sampleKey.tool)),
        use("带 Key 打开东港笔记", () => openAccessHash(demoAccessHash(sampleKey.a, formatRoute("notes", notePath)))),
      ), row(
        use("累计 9 次登录失败", () => {
          state.failedAt = Array(9).fill(now());
          state.retryAt = 0;
          state.loginMessage = "已模拟同期累计 9 次失败。下一次错误 Key 会触发来源限流。";
          go(state.route.module, state.route.target, "web");
        }, { disabled: hasSession }),
        use("累计 119 次全局失败", () => {
          state.globalFailedAt = Array(119).fill(now());
          state.retryAt = 0;
          state.loginMessage = "已模拟累计 119 次全局失败。";
          focusLogin();
        }, { disabled: state.mode !== "web" || hasSession }),
        use("推进 5 分钟", () => { state.timeOffset += 300_000; focusLogin(); }),
        use("使当前会话到期", () => { endSession("expired"); focusLogin(); }, { disabled: !hasSession }),
        use("重启 Host", () => {
          state.host.generation++;
          state.peers = [];
          endSession("restart");
          focusLogin();
        }),
        use("增加同 Key 的另一个浏览器", () => {
          const keyId = state.session.keyId;
          if (sessionCount(keyId) >= 16) state.peers.splice(state.peers.findIndex(peer => peer.keyId === keyId), 1);
          state.peers.push({ id: state.nextSession++, keyId });
          announce("已增加另一个模拟浏览器。");
          refresh("demo-open");
        }, { disabled: !hasSession }),
      )),
      card(node("h3", {}, "Host 与恢复"), row(
        use("切换为" + (state.host.engine === "temporary" ? "常驻 Engine" : "临时 Engine"), () => {
          state.host.engine = state.host.engine === "temporary" ? "resident" : "temporary";
          refresh("demo-open");
        }),
        use("模拟关闭桌面", () => {
          if (state.host.engine === "temporary" && state.host.enabled) {
            state.host.enabled = false;
            state.hostUnavailable = true;
            state.form.enabled = false;
            state.peers = [];
            state.host.generation++;
            endSession("stopped");
            state.hostNotice = ["桌面已关闭，临时 Engine 的对外服务停止。", "warning"];
          } else state.hostNotice = ["常驻 Engine 及其现有连接继续运行。", "success"];
          refresh("demo-open");
        }, { disabled: !state.host.enabled }),
        use("模拟服务器更新笔记", () => {
          const id = state.notes.has(state.route.target) ? state.route.target : notePath;
          const note = state.notes.get(id);
          note.text += "\n\n服务端巡检补记 · " + (note.version + 1);
          note.version++;
          if (draftFor(id)) draftFor(id).frozen = true;
          refresh("demo-open");
        }),
        use(state.terminalPaused ? "返回前台并核对连接" : "切后台 · 暂停终端连接", () => {
          state.terminalPaused = !state.terminalPaused;
          if (!state.terminalPaused) terminalResumed();
          refresh("demo-open");
        }, { disabled: !hasSession }),
      ), field("模拟网络", scene), field("Host 启动故障", fault)),
      card(node("h3", {}, "浏览器能力"),
        field("模拟剪贴板", copy), field("模拟传输故障", transfer),
        fieldsetCheck("部署方已配置 Web OAuth 客户端", {
          id: "demo-oauth-client", checked: state.oauthClient,
          onchange: event => { state.oauthClient = event.target.checked; close(); refresh("demo-open"); },
        }),
        fieldsetCheck("MCP 插件已启用", {
          id: "demo-mcp", checked: state.host.mcp,
          onchange: event => { state.host.mcp = event.target.checked; close(); refresh("demo-open"); },
        })),
      actions(use("复位原型", resetDemo, { variant: "danger" }), button("完成", close, { variant: "primary", "data-initial-focus": true })),
    ];
  });
}

function terminalResumed() {
  if (!state.session || state.offline) return;
  const prefix = state.session.keyId + ":" + state.session.id + ":";
  for (const [id, terminal] of state.terminal) {
    if (id.startsWith(prefix) && terminal.connected) terminal.lines.push("已返回前台，重连并核对模拟会话状态。");
  }
}

function resetDemo() {
  state = freshState();
  history.replaceState(null, "", "#desktop=/settings/host");
  syncAppearance();
  render({ focusPage: true });
  announce("原型已复位。");
}

function updateSessionStatus() {
  if (state.session && state.session.expires <= now()) {
    endSession("expired");
    closeModal(currentModal, false);
    if (navigationDrawer.open) navigationDrawer.close();
    refresh("web-key");
  }
  const retry = byId("login-retry");
  const submit = byId("login-submit");
  if (!retry || !submit) return;
  const remaining = remainingRetry();
  retry.hidden = remaining === 0;
  retry.textContent = remaining ? "剩余 " + remaining + " 秒可重试" : "";
  submit.disabled = state.loginBusy || remaining > 0;
}

window.addEventListener("popstate", applyLocation);
window.addEventListener("hashchange", () => {
  const expected = routeHash(state.route.module, state.route.target);
  if (location.hash !== expected && location.hash !== "#/") applyLocation();
});
narrow.addEventListener("change", () => {
  if (!narrow.matches && navigationDrawer.open) navigationDrawer.close();
  refresh();
});
document.addEventListener("visibilitychange", () => {
  updateSessionStatus();
  if (!state.session || state.mode !== "web") return;
  if (document.visibilityState === "hidden") state.interrupted = true;
  else if (state.interrupted) {
    state.interrupted = false;
    state.terminalPaused = false;
    terminalResumed();
    if (["homecli", "ssh"].includes(state.route.module)) refresh();
  }
});

function updateKeyboard() {
  const viewport = window.visualViewport;
  if (!viewport) return;
  const gap = Math.max(0, document.documentElement.clientHeight - viewport.height - viewport.offsetTop);
  const terminalKeyboard = document.activeElement?.id === "terminal-input" && viewport.scale === 1 && gap > 100;
  document.documentElement.dataset.keyboard = terminalKeyboard ? "visible" : "hidden";
  document.documentElement.style.setProperty("--terminal-inset", (terminalKeyboard ? gap : 0) + "px");
  if (terminalKeyboard) byId("terminal-input")?.scrollIntoView({ block: "nearest" });
}
window.visualViewport?.addEventListener("resize", updateKeyboard);
document.addEventListener("focusin", updateKeyboard);
document.addEventListener("focusout", () => requestAnimationFrame(updateKeyboard));

function enablePreviewHost() {
  state.host.enabled = true;
  state.form.enabled = true;
}

syncAppearance();
if (location.hash && !location.hash.startsWith("#desktop=")) enablePreviewHost();
applyLocation();
setInterval(updateSessionStatus, 1000);
