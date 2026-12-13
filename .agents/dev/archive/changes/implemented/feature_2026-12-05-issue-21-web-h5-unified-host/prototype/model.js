const vault = "东港工作簿";
const bindChoices = [
  ["0.0.0.0", "所有 IPv4 网卡 · 0.0.0.0"],
  ["::", "所有 IPv6 网卡 · ::"],
  ["127.0.0.1", "仅本机 · 127.0.0.1"],
  ["192.0.2.24", "有线网卡 · 192.0.2.24"],
  ["2001:db8::24", "有线网卡 · 2001:db8::24"],
];
const modules = [
  ["home", "工作台", "House"],
  ["notes", "知识库", "NotebookPen"],
  ["tasks", "任务", "ListTodo"],
  ["inbox", "收件箱", "Inbox"],
  ["ledger", "账本", "Wallet"],
  ["mail", "邮件", "Mail"],
  ["safe", "保险箱", "LockKeyhole"],
  ["homecli", "智能体", "SquareTerminal"],
  ["ssh", "SSH", "Server"],
  ["automations", "自动化", "CalendarClock"],
  ["versioning", "版本历史", "GitBranch"],
  ["gateway", "网关", "Globe"],
  ["health", "健康", "HeartPulse"],
  ["plugins", "插件中心", "Blocks"],
  ["settings", "设置", "Settings2"],
];
const sampleKey = { a: "demo-web-a", b: "demo-web-b", tool: "demo-tool-a" };
const notePath = "东港/汛期/水位交接.md";
const notesSeed = [
  [notePath, "东港水位与设备交接", [
    "# 东港水位与设备交接",
    "12 月 5 日 · 早班交接 · 东港运维组",
    "夜雨已经停歇，清晨测得外河水位 1.62 m。泵站与水位传感器均在线。今日重点检查二号闸的限位开关，操作前先请监控值守确认告警已经解除。",
    "## 现场设备",
    "值班交接前应在现场逐一确认主泵、备用电源与闸门状态。二号闸旁的踏板昨晚有积水，进场前先检查底部防滑垫。任何测量值请同时记录观测地点和当地时间。",
    "| 设备 | 本次状态 | 复核人 |\n| --- | --- | --- |\n| 北侧水位计 | 1.62 m，趋势持平 | 林越 |\n| 蓄电池 | 62%，待补电 | 周岚 |\n| 二号闸 | 待检查限位开关 | 秦晓 |",
    "## 现场记录",
    "以巡检顺序记下观测、交接和下一次读数。下列内容用于核对手机上的长文恢复、搜索与滚动定位。",
    ...["北侧观测点", "东侧人行桥", "备用泵房", "雨量监测点", "通讯机柜", "二号闸平台", "下游护栏", "应急物资柜", "巡检终点"].map((place, index) =>
      "### " + (index + 1) + " · " + place + "\n请拍摄设备铭牌与整体环境，把观测时间、读数、异常现象及跟进者写入本节。确认当班同事看得到新版本再关闭浏览器。"
    ),
    "## 下一班",
    "把复检照片附在正文末尾，下午 16:30 前与维护人员核对变更。",
  ].join("\n\n")],
  ["东港/值班台账.md", "值班台账", "# 值班台账\n\n早班 林越 · 晚班 周岚\n\n签入前核对值班电话。"],
  ["参考/巡检模板.md", "巡检模板", "# 巡检模板\n\n## 设备名称\n\n## 检查记录\n\n## 交接"],
  ["参考/潮位示意.html", "潮位示意", '<article><h1>东港潮位</h1><p>观测点与设备交接说明</p></article>'],
];
const initialObjects = {
  tasks: [["TASK-27", "确认任务主从动线", "待处理 · 东港工作组"], ["TASK-28", "复查泵站值班安排", "进行中 · 12 月 5 日"]],
  inbox: [["cap-01", "二号闸的铭牌需要补拍", "今天 09:16"], ["cap-02", "更新东港值班电话", "昨天 16:40"]],
  mail: [["mail-01", "周岚 · 东港巡检回执", "今天 08:57"], ["mail-02", "秦晓 · 本周告警汇总", "昨天 18:05"]],
  safe: [["safe-01", "巡检后台演示条目", "登录信息 · 虚构"], ["safe-02", "内部文档演示条目", "安全备注 · 虚构"]],
  homecli: [["space-east", "东港运维 · 排查工作区", "服务端工作区 · resident"], ["space-notes", "知识库整理", "服务端工作区 · 待连接"]],
  ssh: [["east-gateway", "东港网关", "gateway.example.invalid"], ["east-monitor", "潮位监控节点", "monitor.example.invalid"]],
  automations: [["plan-east", "巡检日报提醒", "计划 · 每天 17:00"], ["plan-east/occurrences/occ-01", "巡检日报提醒 · 最近发生", "已完成 · 今天 17:00"]],
  versioning: [["rev-01", "更新东港水位交接", "v7 · 林越"], ["rev-02", "新增巡检模板", "v6 · 周岚"]],
};
const loginReason = {
  expired: "会话已到期，请输入 Web Key 重新登录。",
  revoked: "当前 Web Key 已被撤销，请使用另一把有效的 Web Key。",
  restart: "Host 已重启，请重新登录。",
  rebind: "Host 监听已更改，请重新登录。",
  stopped: "Host 已停止对外服务，会话已断开。",
  logout: "已退出当前浏览器会话。",
  capacity: "此会话已被新的会话替换，请重新登录。",
};

function freshState() {
  return {
    mode: "desktop",
    route: { module: "settings", target: "host" },
    host: { enabled: false, bind: "0.0.0.0", port: 8080, origin: "", engine: "temporary", mcp: true, generation: 1, fault: "" },
    form: { enabled: false, bind: "0.0.0.0", port: "8080", origin: "" },
    hostNotice: null,
    hostUnavailable: false,
    webVia: "http",
    keys: [
      { id: "web-01", name: "手机工作台", purpose: "web", value: sampleKey.a, active: true, date: "2026-12-05" },
      { id: "web-02", name: "备用浏览器", purpose: "web", value: sampleKey.b, active: true, date: "2026-12-05" },
      { id: "tool-01", name: "巡检工具", purpose: "tool", value: sampleKey.tool, active: true, date: "2026-12-05" },
    ],
    nextKey: 3,
    failedAt: [],
    globalFailedAt: [],
    timeOffset: 0,
    retryAt: 0,
    loginMessage: "",
    loginBusy: false,
    session: null,
    peers: [],
    nextSession: 1,
    previousScope: null,
    foreignScope: null,
    interrupted: false,
    offline: false,
    drafts: new Map(),
    notes: new Map(notesSeed.map(([id, title, text], index) => [id, { id, title, text, version: 7 - index, attachments: index === 0 ? ["交接照片.jpg"] : [] }])),
    objects: structuredClone(initialObjects),
    terminal: new Map(),
    terminalPaused: false,
    objectsSearch: new Map(),
    listScroll: new Map(),
    keyFilter: "",
    keyPurpose: "",
    visibleNoteMode: "edit",
    mailProvider: "google",
    oauthClient: false,
    oauthState: "",
    clip: "missing",
    clipboard: "",
    appearance: { theme: "claude", mode: "light", density: "default", font: "regular" },
    transferFault: "",
    packageDestination: "client",
    packageSource: "client",
    packages: [],
    packageNotice: null,
    disabledPlugins: new Set(),
    safeOwner: null,
    safeValues: new Map([["safe-01", "示例条目 · SAFE-DEMO-01"], ["safe-02", "样例备注 · DEMO-02"]]),
    inboxConverted: new Set(),
    inboxComments: new Map(),
    ledger: [["ledger-01", "传感器维护", "支出", "480.00", "东港设备", "2026-12-05"], ["ledger-02", "巡检补贴", "收入", "120.00", "现场值班", "2026-12-04"]],
    boardDone: false,
    mailOutbox: [],
    notice: null,
  };
}

let state = freshState();
const now = () => Date.now() + state.timeOffset;
const activeKey = () => state.keys.find(key => key.id === state.session?.keyId && key.active);
const scope = () => state.mode === "desktop" ? "desktop" : activeKey()?.id;
const entriesFor = owner => state.drafts.get(owner);
const draftFor = id => entriesFor(scope())?.get(id);
const connectionLabel = () => state.mode === "desktop" ? "本机工作台" : state.session ? state.offline ? "连接中断" : "Web 已连接" : "等待登录";
const simulatedFailures = [
  ["", "正常"],
  ["assets", "Web 资源缺失"],
  ["read-only", "Vault 只读"],
  ["address", "网卡地址不可用"],
];
const hostErrors = {
  assets: "Web 资源缺失。请使用包含 Web 工作台的发行包。",
  "read-only": "Vault 或私有状态不可写。请在本机检查权限。",
  address: "当前网卡没有这个监听地址。请检查网卡或改用其他绑定地址。",
};

function formatRoute(module, target = "") {
  return "/" + [module, ...target.split("/").filter(Boolean)].map(encodeURIComponent).join("/");
}

function parseRoute(raw) {
  try {
    const parts = raw.replace(/^\//, "").split("/").filter(Boolean).map(decodeURIComponent);
    if (parts.some(part => [".", ".."].includes(part) || /[\/\\\u0000-\u001f]/u.test(part))) return { module: "missing", target: "" };
    const [module = "home", ...target] = parts;
    if (!modules.some(entry => entry[0] === module)) return { module: "missing", target: "" };
    return { module, target: target.join("/") };
  } catch {
    return { module: "missing", target: "" };
  }
}

function readLocation(hash) {
  if (!hash) return { mode: "desktop", route: { module: "settings", target: "host" } };
  const raw = hash.slice(1);
  if (raw.startsWith("key=")) {
    const params = new URLSearchParams(raw);
    const target = params.get("route") || "/home";
    const route = parseRoute(target);
    history.replaceState(null, "", "#" + formatRoute(route.module, route.target));
    return { mode: "web", route, key: params.get("key") || "" };
  }
  const desktop = raw.startsWith("desktop=");
  return { mode: desktop ? "desktop" : "web", route: parseRoute(desktop ? raw.slice(8) : raw) };
}

function routeHash(module, target = "", mode = state.mode) {
  return "#" + (mode === "desktop" ? "desktop=" : "") + formatRoute(module, target);
}

function demoAccessHash(key, route = "/home") {
  const params = new URLSearchParams({ key, route });
  return "#" + params.toString();
}

function addresses() {
  if (!state.host.enabled) return [];
  const hosts = {
    "0.0.0.0": [["192.0.2.24", "有线网卡"], ["192.0.2.48", "Wi-Fi"], ["127.0.0.1", "仅本机"]],
    "::": [["[2001:db8::24]", "有线网卡 IPv6"], ["[::1]", "仅本机 IPv6"]],
    "127.0.0.1": [["127.0.0.1", "仅本机"]],
    "192.0.2.24": [["192.0.2.24", "有线网卡"]],
    "2001:db8::24": [["[2001:db8::24]", "有线网卡 IPv6"]],
  };
  const list = hosts[state.host.bind].map(([address, name]) => [`http://${address}:${state.host.port}`, name]);
  return state.host.origin ? [[state.host.origin, "HTTPS 反代"], ...list] : list;
}

function recordDraft(id, text) {
  const owner = scope();
  const note = state.notes.get(id);
  if (!owner || !note) return;
  if (!entriesFor(owner)) state.drafts.set(owner, new Map());
  const entries = entriesFor(owner);
  const previous = entries.get(id);
  if (previous?.frozen) return;
  if (note.text === text) entries.delete(id);
  else entries.set(id, { text, base: previous?.base ?? note.version, frozen: false });
}

function freezeScope(owner) {
  for (const draft of entriesFor(owner)?.values() ?? []) draft.frozen = true;
}

function sessionCount(id) {
  return (state.session?.keyId === id ? 1 : 0) + state.peers.filter(peer => peer.keyId === id).length;
}

function endSession(reason) {
  if (!state.session) return false;
  const owner = state.session.keyId;
  freezeScope(owner);
  state.previousScope = owner;
  state.session = null;
  state.safeOwner = null;
  state.foreignScope = null;
  state.terminalPaused = false;
  state.loginMessage = loginReason[reason];
  return true;
}

function remainingRetry() {
  return Math.max(0, Math.ceil((state.retryAt - now()) / 1000));
}

function loginResult(value) {
  if (!value) return { error: "请输入 Web Key。" };
  if (remainingRetry()) return { error: "尝试次数过多（429）。请等待后重试。" };
  if (state.offline) return { error: "暂时连不上 Host，请恢复连接后重试。" };
  const key = state.keys.find(entry => entry.value === value);
  if (!key?.active || key.purpose !== "web") {
    const time = now();
    state.failedAt = state.failedAt.filter(at => at > time - 300_000);
    state.globalFailedAt = state.globalFailedAt.filter(at => at > time - 60_000);
    state.failedAt.push(time);
    state.globalFailedAt.push(time);
    if (state.failedAt.length >= 10) state.retryAt = Math.max(state.retryAt, state.failedAt[0] + 300_000);
    if (state.globalFailedAt.length >= 120) state.retryAt = Math.max(state.retryAt, state.globalFailedAt[0] + 60_000);
    if (remainingRetry()) return { error: "尝试次数过多（429）。请等待后重试。" };
    if (key?.purpose === "tool") return { error: "Tool Key 只用于公开 API 或 MCP，无法登录工作台。" };
    return { error: key ? "此 Web Key 已撤销。" : "Web Key 无效，请核对后重试。" };
  }
  if (state.peers.length >= 256) return { error: "Host 的浏览器会话已达上限，请稍后重试。" };
  if (sessionCount(key.id) >= 16) {
    const oldest = state.peers.findIndex(peer => peer.keyId === key.id);
    if (oldest >= 0) state.peers.splice(oldest, 1);
  }
  const previous = state.session?.keyId;
  if (previous) {
    state.previousScope = previous;
    freezeScope(previous);
    state.safeOwner = null;
    state.terminalPaused = false;
  }
  state.session = { id: state.nextSession++, keyId: key.id, expires: now() + 86_400_000 };
  state.foreignScope = state.previousScope !== key.id && entriesFor(state.previousScope)?.size ? state.previousScope : null;
  state.failedAt = [];
  return { key };
}

function createKey(name, purpose) {
  const index = state.nextKey++;
  const id = purpose + "-" + String(index).padStart(2, "0");
  const value = "demo-" + purpose + "-new-" + index;
  const created = { id, value, name, purpose, active: true, date: "2026-12-05" };
  state.keys.push(created);
  return created;
}

function revokeKey(key) {
  key.active = false;
  state.peers = state.peers.filter(peer => peer.keyId !== key.id);
  if (state.session?.keyId === key.id) endSession("revoked");
}

function noteEditingError() {
  if (state.mode === "web" && !activeKey()) return "当前会话无法写入。";
  if (state.offline && state.mode === "web") return "未保存到服务器：连接已断开。";
  if (state.host.fault === "read-only") return "Vault 为只读，无法保存。";
  return "";
}
