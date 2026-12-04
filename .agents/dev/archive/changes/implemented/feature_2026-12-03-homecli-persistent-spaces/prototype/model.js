"use strict";

const STORE = "huhu.homecli.space-review.2026-12-03.project-worktrees.review5";
const providers = { codex: "Codex", claude: "Claude Code", pi: "Pi", agy: "Antigravity CLI", shell: "Shell" };
const stateNames = { running: "运行中", action: "需要处理", idle: "待命", unverified: "待核对", ended: "已退出", replaced: "原进程已失效" };
const priorityStates = ["action", "running", "idle", "unverified"];
const live = (t) => !!t && !["ended", "replaced"].includes(t.state);
const availableRepositories = [
  {
    host: "local",
    name: "Studio",
    root: "/work/studio",
    branch: "main",
    linked: [{ root: "/work/trees/studio-ui", branch: "feat/ui" }],
  },
  {
    host: "lab",
    name: "Relay",
    root: "/srv/relay",
    branch: "main",
    linked: [{ root: "/srv/trees/relay-release", branch: "release" }],
  },
];
const demoHcVersions = ["0.1.9", "0.1.10", "0.1.11"];
const exampleHosts = () => [
  { id: "local", hcVersion: demoHcVersions[1], name: "本机", location: "本地 HC", connection: "connected", cli: ["codex", "claude", "pi", "agy", "shell"] },
  { id: "lab", hcVersion: demoHcVersions[0], name: "ubuntu26", location: "dev@192.0.2.26:2222", connection: "connected", cli: ["codex", "claude", "shell", "pi"] },
  { id: "build", hcVersion: demoHcVersions[0], failFirstUpdate: true, name: "build-02", location: "build@192.0.2.42:22", connection: "disconnected", cli: ["pi", "shell"] },
  { id: "stage", hcVersion: demoHcVersions[2], name: "staging", location: "qa@198.51.100.18:2202", connection: "failed", why: "上次连接超时。", cli: ["shell"] },
];
const isConnected = (host) => host?.connection === "connected";
const pendingConnections = new Map();
function connectionState(host) {
  return pendingConnections.has(host.id) ? "connecting" : host.connection;
}
const connectionNames = { connected: "已连接", disconnected: "未连接", failed: "连接失败", connecting: "连接中", needs_update: "需要更新" };
function setConnection(host, value, why = "") {
  clearTimeout(pendingConnections.get(host.id));
  pendingConnections.delete(host.id);
  host.connection = value;
  host.why = why;
}
function spaceData(id, host, name, root, branch = "") {
  return {
    id,
    host,
    name,
    root,
    branch,
    linked: [],
    selectedRoot: root,
    hidden: false,
    tabs: [],
    activeTab: "",
    focus: "",
  };
}
function terminalData(id, host, address, provider, name, cwd, owner, extra = {}) {
  return {
    id,
    host,
    address,
    provider,
    name,
    launchCwd: cwd,
    cwd,
    owner,
    origin: "manual",
    state: "running",
    lines: [],
    ...extra,
  };
}
function examples() {
  const huhu = spaceData("huhu", "local", "Huhu 开发", "/work/huhu", "main");
  huhu.linked = [{ root: "/work/trees/huhu-review", branch: "feat/review" }];
  huhu.selectedRoot = huhu.linked[0].root;
  huhu.tabs = [{ id: "tab-dev", tree: { axis: "columns", first: "shell", second: "dev" } }];
  huhu.activeTab = "tab-dev";
  huhu.focus = "dev";
  const remote = spaceData("remote", "lab", "Huhu 开发", "/work/huhu", "feat/review");
  remote.tabs = [{ id: "tab-remote", tree: "agent-lab" }];
  remote.activeTab = "tab-remote";
  remote.focus = "agent-lab";
  const build = spaceData("build-space", "build", "夜间构建", "/srv/build", "release");
  build.tabs = [{ id: "tab-build", tree: "builder" }];
  build.activeTab = "tab-build";
  build.focus = "builder";
  const atlas = spaceData("atlas", "local", "Atlas 服务", "/work/atlas", "main");
  atlas.linked = [{ root: "/work/trees/atlas-review", branch: "feat/review" }];
  return {
    hosts: exampleHosts(),
    spaces: [huhu, atlas, spaceData("release", "local", "发布清单", "/work/release"), remote, build].map((s, colorSlot) => ({ ...s, colorSlot })),
    nextSpaceColor: 5,
    terms: [
      terminalData("dev", "local", "t7", "codex", "接口调整", "/work/trees/huhu-review", "huhu", {
        state: "action",
        sample: "review",
        checkoutRoot: "/work/trees/huhu-review",
      }),
      terminalData("shell", "local", "t8", "shell", "开发环境", "/work/huhu", "huhu", { sample: "shell" }),
      terminalData("child", "local", "t9", "pi", "核对用例", "/work/trees/huhu-review/tests", null, {
        parent: "dev",
        origin: "task",
        state: "idle",
      }),
      terminalData("agent-lab", "lab", "t7", "claude", "远端审查", "/work/huhu", "remote"),
      terminalData("ops", "lab", "t12", "shell", "日志检查", "/srv/ops", null, { origin: "external", sample: "shell" }),
      terminalData("monitor", "lab", "t13", "pi", "部署检查", "/srv/ops", null, { origin: "external", state: "idle" }),
      terminalData("builder", "build", "t7", "pi", "构建检查", "/srv/build", "build-space", { state: "idle" }),
      terminalData("older", "local", "t3", "claude", "梳理启动流程", "/work/huhu", "huhu", { state: "ended" }),
    ],
    serial: 20,
    mode: "light",
    current: { page: "space", id: "huhu" },
    expanded: ["local", "lab", "build"],
    openProjects: ["huhu"],
    foldedTrees: [],
    temporary: null,
  };
}
let saveAvailable = true;
let state;
try {
  state = JSON.parse(localStorage.getItem(STORE)) || examples();
} catch {
  state = examples();
  saveAvailable = false;
}
const drafts = new Map();
const scrollback = new Map();
const ui = {
  reviewPage: "",
  tool: "files",
  search: "",
  filterHost: "",
  attentionOnly: false,
  filtersOpen: false,
  priority: true,
  sidebar: false,
  historyId: "",
  dialog: null,
};
function persist() {
  try {
    localStorage.setItem(STORE, JSON.stringify(state));
  } catch {
    saveAvailable = false;
  }
}
const hostById = (id) => state.hosts.find((h) => h.id === id);
const spaceById = (id) => state.spaces.find((s) => s.id === id);
const termById = (id) => state.terms.find((t) => t.id === id);
const newId = (prefix) => `${prefix}-${++state.serial}`;
const addressOf = (t) => `${t.host === "local" ? "" : hostById(t.host).name + "/"}${t.address}`;
function pathKey(value) {
  if (!value) return "";
  const parts = [];
  for (const part of value.trim().split("/")) {
    if (part === "..") parts.pop();
    else if (part && part !== ".") parts.push(part);
  }
  return "/" + parts.join("/");
}
function checkouts(s) {
  return [{ root: s.root, branch: s.branch, primary: true }, ...s.linked];
}
function contains(root, cwd) {
  return cwd === root || cwd.startsWith(root === "/" ? "/" : root + "/");
}
function treeAt(s, cwd) {
  if (!cwd) return null;
  return (
    checkouts(s)
      .filter((w) => contains(w.root, pathKey(cwd)))
      .sort((a, b) => b.root.length - a.root.length)[0] || null
  );
}
function checkoutOf(s, t) {
  if (!s || !t) return null;
  if (t.checkoutRoot) return checkouts(s).find((w) => w.root === t.checkoutRoot) || null;
  return treeAt(s, t.launchCwd);
}
const selectedCheckout = (s) => checkouts(s).find((w) => w.root === s.selectedRoot) || checkouts(s)[0];
const foldKey = (s, root) => s.id + "|" + root;
function revealProject(s, root) {
  if (!state.openProjects.includes(s.id)) state.openProjects.push(s.id);
  if (root) state.foldedTrees = state.foldedTrees.filter((key) => key !== foldKey(s, root));
}
function resolveSpace(t, seen = new Set()) {
  if (!t || seen.has(t.id)) return null;
  seen.add(t.id);
  const direct = spaceById(t.owner || t.assigned);
  if (direct?.host === t.host) return direct;
  const cwd = pathKey(t.launchCwd);
  const candidates = state.spaces
    .filter((s) => s.host === t.host)
    .map((s) => ({ s, match: treeAt(s, cwd) }))
    .filter((x) => x.match)
    .sort((a, b) => b.match.root.length - a.match.root.length);
  if (candidates.length)
    return candidates[0].match.root.length !== candidates[1]?.match.root.length ? candidates[0].s : null;
  const parent = termById(t.parent);
  if (t.origin === "task" && parent?.host === t.host && live(parent)) return resolveSpace(parent, seen);
  return null;
}
const liveFor = (s) => state.terms.filter((t) => live(t) && resolveSpace(t)?.id === s.id);
const looseFor = (host) => state.terms.filter((t) => t.host === host && live(t) && !resolveSpace(t));
const members = (tree) => (typeof tree === "string" ? [tree] : [...members(tree.first), ...members(tree.second)]);
function changeLeaf(tree, target, replacement) {
  if (typeof tree === "string") return tree === target ? replacement : tree;
  const first = changeLeaf(tree.first, target, replacement);
  const second = changeLeaf(tree.second, target, replacement);
  return first && second ? { ...tree, first, second } : first || second;
}
const tabFor = (space, id) => space?.tabs.find((tab) => members(tab.tree).includes(id));
function newTab(space, t) {
  const existing = tabFor(space, t.id);
  if (existing) {
    space.activeTab = existing.id;
    space.focus = t.id;
    return;
  }
  const id = newId("tab");
  space.tabs.push({ id, tree: t.id });
  space.activeTab = id;
  space.focus = t.id;
}
function focusTerm(t) {
  ui.reviewPage = "";
  const s = resolveSpace(t);
  const sameWorkspace = state.current.page === "space" && state.current.id === s?.id;
  const tab = tabFor(s, t.id);
  state.current = s ? { page: "space", id: s.id } : { page: "inbox", id: t.host };
  if (s) {
    s.hidden = false;
    s.treeLanding = false;
    const w = checkoutOf(s, t);
    if (w) s.selectedRoot = w.root;
    revealProject(s, w?.root);
  }
  if (!state.expanded.includes(t.host)) state.expanded.push(t.host);
  state.temporary = tab ? null : t.id;
  if (tab) {
    s.activeTab = tab.id;
    s.focus = t.id;
  }
  ui.sidebar = false;
  if (!sameWorkspace) ui.tool = "terminal";
  ui.historyId = "";
}
function selectSpace(s) {
  ui.reviewPage = "";
  ui.sidebar = false;
  ui.tool = "terminal";
  state.temporary = null;
  state.current = { page: "space", id: s.id };
  s.hidden = false;
  revealProject(s, s.selectedRoot);
  if (s.treeLanding) return;
  const tab = s.tabs.find((tab) => tab.id === s.activeTab) || s.tabs[0];
  if (tab) {
    s.activeTab = tab.id;
    if (!members(tab.tree).includes(s.focus)) s.focus = members(tab.tree)[0];
  } else {
    const t = liveFor(s).find((t) => t.id === s.focus) || liveFor(s)[0];
    if (t) state.temporary = t.id;
  }
}
function selectCheckout(s, root) {
  ui.reviewPage = "";
  revealProject(s, root);
  const list = liveFor(s).filter((t) => checkoutOf(s, t)?.root === root);
  const recent = list.find((t) => t.id === s.focus) || list[0];
  if (recent) {
    focusTerm(recent);
    return;
  }
  state.current = { page: "space", id: s.id };
  state.temporary = null;
  s.treeLanding = true;
  s.selectedRoot = root;
  ui.sidebar = false;
  ui.tool = "terminal";
}
function detach(s, id) {
  if (state.temporary === id) {
    state.temporary = null;
    if (s) {
      const w = checkoutOf(s, termById(s.focus));
      if (w) s.selectedRoot = w.root;
    }
    return;
  }
  const tab = tabFor(s, id);
  if (!tab) return;
  const tree = changeLeaf(tab.tree, id, null);
  if (tree) tab.tree = tree;
  else s.tabs = s.tabs.filter((x) => x !== tab);
  const next = s.tabs.find((x) => x.id === s.activeTab) || s.tabs[0];
  s.activeTab = next?.id || "";
  s.focus = next ? members(next.tree)[0] : "";
  const remaining = checkoutOf(s, termById(s.focus));
  if (remaining) s.selectedRoot = remaining.root;
}
function launch(s, provider, name, position, details = {}) {
  const id = newId("process");
  const cwd = details.checkoutRoot || selectedCheckout(s).root;
  const t = terminalData(id, s.host, `t${state.serial}`, provider, name || providers[provider], cwd, s.id, {
    checkoutRoot: cwd,
    ...details,
  });
  state.terms.push(t);
  const tab = tabFor(s, s.focus);
  if (position !== "tab" && tab) {
    const before = ["left", "up"].includes(position);
    tab.tree = changeLeaf(tab.tree, s.focus, {
      axis: ["left", "right"].includes(position) ? "columns" : "rows",
      first: before ? id : s.focus,
      second: before ? s.focus : id,
    });
    s.focus = id;
    s.activeTab = tab.id;
  } else newTab(s, t);
  ui.tool = "terminal";
  focusTerm(t);
  return t;
}
function activeSession() {
  if (state.temporary) return termById(state.temporary);
  const s = state.current.page === "space" && spaceById(state.current.id);
  return s && !s.treeLanding ? termById(s.focus) : null;
}
function sessionState(t) {
  if (live(t) && !isConnected(hostById(t.host))) return "unverified";
  return Object.hasOwn(stateNames, t.state) ? t.state : "unverified";
}
const statusOf = (t) => stateNames[sessionState(t)];
const controllable = (t) => live(t) && isConnected(hostById(t.host)) && t.origin !== "task" && !t.observed;
const scopeSpace = () => (state.current.page === "space" ? spaceById(state.current.id) : null);
const scopeHost = () => hostById(scopeSpace()?.host || (state.current.page === "inbox" ? state.current.id : "local"));
