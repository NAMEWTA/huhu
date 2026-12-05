function webLogin() {
  const retry = remainingRetry();
  const keyInput = input({
    id: "web-key", type: "password", autocomplete: "off", spellcheck: "false",
    autocapitalize: "none", placeholder: "输入 Web Key", required: true,
    disabled: state.loginBusy, "aria-describedby": "login-help",
  });
  const submit = button(state.loginBusy ? "正在登录…" : "登录", null, { id: "login-submit", type: "submit", variant: "primary", disabled: retry > 0 || state.loginBusy });
  const show = button("显示 Key", () => {
    const revealed = keyInput.type === "text";
    keyInput.type = revealed ? "password" : "text";
    show.textContent = revealed ? "显示 Key" : "隐藏 Key";
    show.setAttribute("aria-pressed", String(!revealed));
  }, { variant: "ghost", "aria-pressed": "false" });
  const form = node("form", {
    id: "login-form", class: "hu-stack",
    onsubmit: event => {
      event.preventDefault();
      const value = keyInput.value.trim();
      keyInput.value = "";
      startLogin(value);
    },
  }, field("Web Key", keyInput), row(show), submit);
  return node("section", { class: "shell-login" }, card(
    node("img", { src: "assets/huhu-mark.svg", class: "shell-home-mark", alt: "" }),
    node("h1", { "data-page-title": true, tabindex: "-1" }, "访问 " + vault),
    node("p", { class: "hu-muted", id: "login-help" }, "使用 Host 管理员提供的 Web Key 登录。"),
    state.loginMessage && callout(state.loginMessage, state.loginTone || "warning"),
    node("p", { id: "login-retry", class: "hu-callout", "data-tone": "warning", role: "status", hidden: !retry },
      retry ? "剩余 " + retry + " 秒可重试" : ""),
    form,
    state.route.module !== "home" && small("登录后打开 " + routeLabel()),
  ));
}

function startLogin(value) {
  if (state.loginBusy) return;
  state.loginBusy = true;
  state.loginMessage = "";
  render();
  const pending = state;
  setTimeout(() => {
    if (state !== pending) return;
    state.loginBusy = false;
    const outcome = state.hostUnavailable
      ? { error: "Host 当前未对外服务，请在本机重新开启。" }
      : loginResult(value);
    if (outcome.error) {
      state.loginMessage = outcome.error;
      state.loginTone = "danger";
      if (state.session) announce(outcome.error);
      render({ focusKey: true });
      return;
    }
    state.loginMessage = "";
    state.loginTone = "";
    if (state.foreignScope) showForeignDraftChoice();
    else if (entriesFor(outcome.key.id)?.size) {
      setNotice("已登录。找到同一把 Key 的冻结草稿，请打开笔记并选择恢复。", "warning");
    }
    render({ focusPage: true });
  }, 220);
}

function showForeignDraftChoice() {
  const prior = state.foreignScope;
  showModal("处理上一会话的草稿", close => [
    muted("当前 Web Key 与上一会话不同。上一会话的草稿仍受保护。"),
    actions(
      button("保留草稿并继续", () => { state.foreignScope = null; close(); }, { "data-initial-focus": true }),
      button("放弃上一会话草稿", () => {
        entriesFor(prior)?.clear();
        state.foreignScope = null;
        close();
        announce("已清除上一会话的本机草稿。");
      }, { variant: "danger" })
    ),
  ], { onClose: () => { state.foreignScope = null; } });
}

function logoutDialog() {
  const owner = scope();
  const drafts = [...(entriesFor(owner)?.entries() ?? [])];
  const formName = "logout-draft-policy";
  showModal("退出 Web 工作台？", close => {
    const policies = drafts.length
      ? node("fieldset", { class: "hu-stack" }, node("legend", {}, "未保存到服务器的草稿 · " + drafts.length),
        [["keep", "保留在此浏览器"], ["export", "导出草稿后退出"], ["clear", "清除此浏览器中的草稿"]].map(([value, name]) =>
          node("label", { class: "hu-check" }, input({ type: "radio", name: formName, value, checked: value === "keep" }), name)))
      : muted("当前没有尚未保存的草稿。");
    return node("form", {
      onsubmit: event => {
        event.preventDefault();
        const choice = new FormData(event.currentTarget).get(formName);
        if (choice === "export") downloadDraft(drafts.map(([id, draft]) => id + "\n\n" + draft.text).join("\n\n---\n\n"));
        if (choice === "clear") entriesFor(owner)?.clear();
        close();
        endSession("logout");
        state.loginTone = "";
        render({ focusKey: true });
      },
    }, muted("仅退出当前浏览器。其他会话和 Host 上运行的任务将继续。"),
    policies,
    drafts.length > 0 && small("导出会下载一份文本副本，浏览器中的草稿仍可恢复。"),
    actions(button("取消", close, { "data-initial-focus": true }), button("确认退出", null, { type: "submit", variant: "danger" })));
  });
}

function settingsShell(target) {
  const selection = ["host", "storage", "appearance"].includes(target) ? target : "host";
  const sections = [["host", "Host 与访问", "Globe"], ["storage", "数据与存储", "Database"], ["appearance", "外观", "Settings2"]];
  const links = mobile => sections.map(([id, label, icon]) => routeLink("settings", id, label, {
    icon, active: selection === id ? "page" : null, class: mobile ? "hu-btn" : "",
  }));
  const head = {
    host: ["Host 与访问", "配置当前 Vault 的访问地址与凭据。"],
    storage: ["数据与存储", "将受管内容打包，或从数据包恢复到服务器上的新 Vault。"],
    appearance: ["外观", "调整工作台的主题、字号和显示密度。"],
  }[selection];
  const body = selection === "storage" ? packageSettings() : selection === "appearance" ? appearanceSettings() : hostSettings();
  return node("section", { class: "shell-page shell-settings-page" },
    node("aside", { class: "shell-settings-nav" },
      node("strong", { class: "shell-brand" }, "设置"),
      node("nav", { class: "shell-drawer-nav", "aria-label": "设置分区" }, links(false))),
    node("div", { class: "shell-settings-content" },
      pageHead(...head),
      node("div", { class: "shell-page-body shell-settings-body hu-stack hu-stack-wide" },
        node("nav", { class: "hu-row shell-mobile-only", "aria-label": "设置分区" }, links(true)), body)));
}

function hostSettings() {
  const host = state.host;
  const readOnly = state.mode !== "desktop";
  const configured = addresses();
  const status = host.fault ? badge("启动失败", "danger") : host.enabled ? badge("运行中", "success") : badge("已停止");
  const summary = host.engine === "resident"
    ? "常驻 Engine · 桌面退出后服务继续运行。"
    : "临时 Engine · 桌面退出时对外服务一并停止。";
  const enabled = fieldsetCheck("允许浏览器访问", {
    id: "host-enabled", checked: state.form.enabled, role: "switch", disabled: readOnly,
    onchange: event => { state.form.enabled = event.target.checked; },
  });
  const port = input({
    id: "host-port", type: "number", min: "0", max: "65535", inputmode: "numeric", disabled: readOnly,
    value: state.form.port,
    oninput: event => { state.form.port = event.target.value; },
  });
  const origin = input({
    id: "host-origin", value: state.form.origin, placeholder: "https://huhu.example.invalid",
    spellcheck: "false", autocapitalize: "none", disabled: readOnly,
    oninput: event => { state.form.origin = event.target.value; },
  });
  const bind = selector(state.form.bind, bindChoices, {
    id: "host-bind", disabled: readOnly, onchange: event => { state.form.bind = event.target.value; },
  });

  const form = node("form", {
    id: "host-form", class: "hu-stack", novalidate: true,
    onsubmit: event => {
      event.preventDefault();
      if (readOnly) return;
      if (!state.form.enabled && host.enabled) {
        confirmAction("停止公开 Host？", "现有 Web 会话、公开 MCP 和连接将断开。访问 Key 和本机工作台会保留。", "停止公开 Host", applyHost);
      } else applyHost();
    },
  }, settingGroup(
    settingsRow("公开 Host", "局域网直连或使用部署者配置的 HTTPS 反代。", enabled),
    settingsRow("Engine 模式", summary, badge(host.engine === "resident" ? "resident" : "temporary")),
    node("div", { class: "hu-setting-row host-config-grid" }, field("监听地址", bind), field("端口", port), field("公开 HTTPS Origin（可选）", origin)),
  ),
  readOnly ? callout("Web 工作台可查看 Host 状态。监听地址、端口和公开 Origin 请在桌面或本机控制端修改。")
    : toolbar(button("应用设置", null, { type: "submit", id: "apply-host", variant: "primary" })),
  state.hostNotice && callout(...state.hostNotice));
  return [
    node("section", { class: "hu-stack", id: "host-settings" },
      between(node("h2", {}, "监听与连接"), status), form,
      configured.length > 0 && card(
        node("h3", {}, "工作台访问地址"),
        node("ul", { class: "host-address-list" }, configured.map(([url, network]) => node("li", {},
          row(node("a", {
            href: routeHash("home", "", "web"), class: "host-address",
            onclick: event => {
              event.preventDefault();
              state.webVia = url.startsWith("https:") ? "https" : "http";
              go("home", "", "web");
            },
          }, code(url)), badge(network)),
        ))),
        host.origin ? muted("网卡地址为直连。HTTPS 客户端使用已配置的公开 Origin。")
          : muted("HTTP 局域网连接使用明文传输。"),
      ),
      mcpStatus(),
    ),
    keyTable(),
  ];
}

function applyHost() {
  const old = state.host;
  const form = state.form;
  const port = Number(form.port);
  const fail = (message, id) => {
    state.hostNotice = [message, "danger"];
    refresh(id);
  };
  if (form.port.trim() === "" || !Number.isInteger(port) || port < 0 || port > 65535) return fail("端口应为 0 到 65535 的整数。0 代表自动选择。", "host-port");
  if (form.enabled && [21, 22, 23, 25, 69, 110, 143, 6000, 6667].includes(port)) return fail("浏览器限制了此端口。请选择可用的 HTTP 端口。", "host-port");
  if (form.enabled && port === 3000) return fail("端口 3000 已被占用。请换一个端口或使用自动端口。", "host-port");
  let origin = "";
  if (form.origin.trim()) {
    try {
      const raw = form.origin.trim();
      const url = new URL(raw);
      if (url.protocol !== "https:" || url.username || url.password || url.pathname !== "/" || /[?#]/.test(raw)) throw new Error();
      origin = url.origin;
    } catch {
      return fail("公开 Origin 必须是 HTTPS 地址，且只能包含主机名和可选端口。", "host-origin");
    }
  }
  if (form.enabled && old.fault) return fail(hostErrors[old.fault], "apply-host");
  const effectivePort = port || 42808;
  const changed = old.enabled !== form.enabled || old.bind !== form.bind || old.port !== effectivePort || old.origin !== origin;
  state.host = { ...old, enabled: form.enabled, bind: form.bind, port: effectivePort, origin, generation: old.generation + Number(changed) };
  state.form = { ...form, origin };
  if (old.enabled && changed) {
    endSession(form.enabled ? "rebind" : "stopped");
    state.peers = [];
  }
  if (old.enabled || form.enabled) state.hostUnavailable = !form.enabled;
  state.hostNotice = [form.enabled ? "公开 Host 正在监听端口 " + effectivePort + "。" : "公开 Host 已停止。", "success"];
  refresh("apply-host");
}

function mcpStatus() {
  const address = addresses()[0]?.[0];
  const base = state.host.origin || address;
  return settingGroup(
    settingsRow("公开 MCP", !state.host.mcp ? "MCP 插件已停用。" : base ? "使用 Tool Key，并受工具开放配置约束。" : "开启公开 Host 后才有对外地址。",
      base && state.host.mcp ? code(base + "/mcp") : badge("未开放")),
    settingsRow("私有 MCP", "仅本机可用。", state.mode === "desktop" ? code("http://127.0.0.1:43120/mcp") : badge("仅本机")),
  );
}

function keyTable() {
  const target = node("div", { id: "key-results" });
  const update = () => contents(target, keyRows());
  const search = input({
    type: "search", value: state.keyFilter, placeholder: "名称或 ID",
    oninput: event => { state.keyFilter = event.target.value; update(); },
  });
  const kind = selector(state.keyPurpose, [["", "全部用途"], ["web", "Web Key"], ["tool", "Tool Key"]], {
    onchange: event => { state.keyPurpose = event.target.value; update(); },
  });
  update();
  const revokedDrafts = state.mode === "desktop" && state.keys.some(key => !key.active && entriesFor(key.id)?.size);
  return node("section", { class: "hu-stack", id: "access-keys" },
    between(node("h2", {}, "访问 Key"), button("创建 Key", createKeyDialog, { icon: "Plus", variant: "primary", id: "create-key" })),
    node("div", { class: "host-key-filter", "data-control-toolbar": true }, field("搜索 Key", search), field("用途", kind)),
    target, revokedDrafts && button("清除已撤销 Key 的本机草稿", () => confirmAction(
      "清除本机草稿？", "这些草稿属于已撤销的 Key。清除后无法恢复。", "清除草稿", () => {
        for (const key of state.keys) if (!key.active) entriesFor(key.id)?.clear();
        state.hostNotice = ["已清除已撤销 Key 的本机草稿。", "success"];
        refresh();
      }
    ), { variant: "danger" }));
}

function keyRows() {
  const query = state.keyFilter.trim().toLowerCase();
  const keys = state.keys.filter(key => (!state.keyPurpose || key.purpose === state.keyPurpose)
    && (key.name + " " + key.id).toLowerCase().includes(query));
  if (!keys.length) return card(muted("未找到符合条件的 Key。"));
  return dataTable(["名称", "用途", "状态", "浏览器会话", "创建日期", "操作"],
    keys.map(key => [
      node("div", { class: "host-key-name" }, node("strong", { class: "host-key-row", title: key.name }, key.name), small(key.id)),
      badge(key.purpose === "web" ? "Web Key" : "Tool Key"),
      badge(key.active ? "有效" : "已撤销", key.active ? "success" : null),
      key.purpose === "web" ? sessionCount(key.id) : "—",
      key.date,
      key.active ? button("撤销", () => revokeKeyDialog(key), { "aria-label": "撤销 " + key.name, variant: "ghost", id: "revoke-" + key.id }) : "—",
    ]), "访问 Key 列表");
}

function createKeyDialog() {
  showModal("创建访问 Key", close => {
    const name = input({ id: "key-name", required: true, maxlength: "80", "data-initial-focus": true, "data-ephemeral": true, placeholder: "例如 手机工作台" });
    const purpose = selector("", [["", "选择用途"], ["web", "Web Key · 登录工作台"], ["tool", "Tool Key · 调用公开 API / MCP"]], { id: "key-purpose", required: true });
    return node("form", {
      onsubmit: event => {
        event.preventDefault();
        if (!name.value.trim()) {
          name.value = "";
          name.reportValidity();
          return;
        }
        const key = createKey(name.value.trim(), purpose.value);
        close();
        refresh("create-key");
        showNewKey(key);
      },
    }, field("名称", name), field("用途", purpose), muted("创建后会显示一次明文，请妥善保存。"),
    actions(button("取消", close), button("创建 Key", null, { type: "submit", variant: "primary" })));
  });
}

function showNewKey(key) {
  const link = demoAccessHash(key.value);
  showModal(key.name + " · 保存访问 Key", close => [
    callout("请现在保存明文。关闭后，Key 列表仅显示名称、用途和状态。"),
    copyTextControl(key.value, "Key 明文"),
    key.purpose === "web" && (() => {
      const host = addresses()[0]?.[0];
      return stack(host && copyTextControl(host + "/" + link, "工作台访问链接"),
        !host && muted("开启公开 Host 后可用访问地址与此 Key 组成访问链接。"),
        node("a", {
          href: link, class: "hu-btn", onclick: event => {
            event.preventDefault();
            close();
            openAccessHash(link);
          },
        }, glyph("ExternalLink"), "试用此 Web 访问链接"));
    })(),
    key.purpose === "tool" && muted("将 Tool Key 用作公开 API 或 MCP 的 Bearer 凭据。"),
    actions(button("完成", close, { variant: "primary", "data-initial-focus": true })),
  ]);
}

function revokeKeyDialog(key) {
  const impact = key.purpose === "web"
    ? `撤销「${key.name}」将结束其 ${sessionCount(key.id)} 个浏览器会话。其他 Key 不受影响。`
    : `撤销「${key.name}」将中断它对公开 API 和 MCP 的访问。`;
  confirmAction("撤销访问 Key？", impact, "确认撤销", () => {
    revokeKey(key);
    state.hostNotice = ["已撤销 " + key.name + "。", "success"];
    refresh(state.mode === "web" && !state.session ? "web-key" : "create-key");
  });
}
