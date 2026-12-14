// Offline fixture for #29. Each captured state belongs to its original Bot.
const el = (id) => document.getElementById(id);
const getEntries = () => [...document.querySelectorAll("[data-bot]")];
const snapshot = {
  a: { name: "资料助手", initial: "资", botId: "b-42", session: "整理资料 · session-42" },
  b: { name: "私人秘书", initial: "秘", botId: "b-93", session: "尚无已保存历史" },
  c: { name: "审阅员", initial: "审", botId: "b-71", session: "尚无已保存历史" },
  d: { name: "档案员", initial: "档", botId: "b-83", session: "尚无已保存历史" }
};
let selected = "a";
let panel = "group";
let itemClosed = false;
let offer = "等待所有者决定";
let activeThread = "report";
let selectedEdge = "ab";

function exampleThreads() {
  return {
    report: { title: "季度资料汇总", posts: ["所有者：请整理季度资料并核对引文。", "A 资料助手：B 负责清点，C 核对引用。"] },
    agenda: { title: "例会安排", posts: ["所有者：请在这里确认下次例会时间。"] }
  };
}
let threads = exampleThreads();
function exampleEdges() {
  return {
    ab: { from: "A 资料助手", to: "B 私人秘书", subject: "汇总材料清单", id: "req-101", parent: null, kind: "handoff", status: "working", journal: ["已登记请求 req-101。", "B 已接收交接，负责汇总材料。"] },
    ac: { from: "A 资料助手", to: "C 审阅员", subject: "核对引文来源", id: "req-102", parent: null, kind: "question", status: "pending", journal: ["已登记问题 req-102，等待投递。"] }
  };
}
let edges = exampleEdges();
const edgeStates = { pending: "等待投递", working: "已送达 · 办理中", refused: "投递被拒", replied: "已回件", failed: "执行失败" };
let nextId = 100;
let phase = "pending";
let choice = "";
const states = { pending: "等待回答", answered: "命令已处理", unknown: "中断待核对", idle: "休眠" };

function render() {
  const bot = snapshot[selected];
  const hasRun = selected === "a";
  const current = hasRun ? phase : "idle";
  for (const button of getEntries()) {
    if (panel === "bot" && button.dataset.bot === selected) button.setAttribute("aria-current", "true");
    else button.removeAttribute("aria-current");
  }
  el("open-group").toggleAttribute("aria-current", panel === "group");
  if (panel === "group") el("open-group").setAttribute("aria-current", "true");
  el("bot-pane").hidden = panel !== "bot";
  el("group-pane").hidden = panel !== "group";
  el("offer").hidden = selected !== "a";
  el("offer-status").textContent = offer;
  el("offer-yes").disabled = el("offer-no").disabled = el("readonly").checked || offer !== "等待所有者决定";
  renderGroup();
  el("name").textContent = bot.name;
  el("initial").textContent = bot.initial;
  el("state").textContent = states[current];
  el("state").parentElement.dataset.state = current;
  el("list-status").textContent = states[phase];
  el("bot-id").textContent = bot.botId;
  el("cwd").textContent = "Bots/homes/" + bot.botId + "/workspace/";
  el("session-title").textContent = bot.session;
  el("request").textContent = hasRun ? "材料清单已生成。要将目录存入 desk/ 吗？" : "开始第一轮工作后，这里会显示会话。";
  el("actions").hidden = current !== "pending";
  const readOnly = el("readonly").checked;
  el("new-name").disabled = readOnly;
  el("create-form").querySelector("button").disabled = readOnly;
  el("answer").disabled = readOnly;
  el("decline").disabled = readOnly;
  const messages = {
    pending: readOnly ? "当前身份可阅读，回答需有写入权限。" : "",
    answered: choice,
    unknown: "Pi 已中断，原问题已失效。请先核对现有文件，本轮结果仍待确认。",
    idle: ""
  };
  el("feedback").textContent = messages[current];
  el("enabled").textContent = hasRun ? "已启用" : "未启用";
  el("loaded").textContent = hasRun ? "本轮已加载 · 资料索引 1.0" : "无运行";
  el("result").textContent = hasRun ? "list_materials · 调用 07 · 已列出三份材料" : "尚无调用记录";
  el("interrupt").disabled = panel !== "bot" || !hasRun || phase !== "pending" || readOnly;
}

function openBot(id) {
  panel = "bot";
  selected = id;
  el("layout").dataset.view = "detail";
  el("resources").open = false;
  render();
  el("name").focus();
}
document.querySelector("nav").addEventListener("click", (event) => {
  const button = event.target.closest("button[data-bot]");
  if (button) openBot(button.dataset.bot);
});
el("create-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const input = el("new-name");
  const name = input.value.trim();
  if (!name || el("readonly").checked) return;
  const id = createBot(name);
  input.value = "";
  el("create").open = false;
  openBot(id);
});
function createBot(name) {
  const id = "b-" + nextId++;
  const initial = Array.from(name)[0];
  snapshot[id] = { name, initial, botId: id, session: "尚无已保存历史" };
  const entry = document.querySelector('[data-bot="b"]').cloneNode(true);
  entry.dataset.bot = id;
  entry.querySelector(".avatar").textContent = initial;
  entry.querySelector("strong").textContent = name;
  entry.querySelector("small").textContent = "休眠 · " + id;
  el("created").append(entry);
  return id;
}
el("back").addEventListener("click", () => {
  el("layout").dataset.view = "list";
  (panel === "group" ? el("open-group") : getEntries().find((button) => button.dataset.bot === selected)).focus();
});
function answer(message) {
  if (selected !== "a" || phase !== "pending" || el("readonly").checked) return;
  phase = "answered";
  choice = message;
  render();
  el("feedback").focus();
}
el("answer").addEventListener("click", () => answer("已收到一次回答。示例扩展报告已写入 desk/目录.md。"));
el("decline").addEventListener("click", () => answer("已收到一次回答。示例扩展已跳过保存。"));
el("readonly").addEventListener("change", render);
el("interrupt").addEventListener("click", () => {
  phase = "unknown";
  render();
  el("reset").focus();
});
el("reset").addEventListener("click", () => {
  for (const entry of el("created").children) delete snapshot[entry.dataset.bot];
  el("created").replaceChildren();
  el("create").open = false;
  el("new-name").value = "";
  panel = "group";
  itemClosed = false;
  selected = "a";
  activeThread = "report";
  selectedEdge = "ab";
  threads = exampleThreads();
  edges = exampleEdges();
  offer = "等待所有者决定";
  el("offer").open = false;
  el("group-feedback").textContent = "";
  el("message").value = "";
  nextId = 100;
  phase = "pending";
  choice = "";
  el("readonly").checked = false;
  el("layout").dataset.view = "list";
  el("resources").open = false;
  render();
});
el("theme").addEventListener("click", () => {
  const root = document.documentElement;
  root.dataset.mode = root.dataset.mode === "light" ? "dark" : "light";
});
function element(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

function renderTrace(keys, list) {
  for (const key of keys) {
    const edge = edges[key];
    const row = document.createElement("li");
    const button = element("button", edge.from + " → " + edge.to + " · " + edgeStates[edge.status]);
    button.type = "button";
    button.className = "trace-link";
    button.dataset.edge = key;
    if (key === selectedEdge) button.setAttribute("aria-current", "true");
    row.append(button);
    const children = Object.keys(edges).filter((id) => edges[id].parent === key);
    if (children.length) {
      const subtree = document.createElement("ul");
      renderTrace(children, subtree);
      row.append(subtree);
    }
    list.append(row);
  }
}

function renderGroup() {
  const thread = threads[activeThread];
  el("thread-title").textContent = thread.title;
  for (const button of el("threads").querySelectorAll("button")) {
    button.setAttribute("aria-pressed", String(button.dataset.thread === activeThread));
  }
  el("posts").replaceChildren(...thread.posts.map((post) => element("li", post)));
  el("message").disabled = el("post-form").querySelector("button").disabled = el("readonly").checked;
  el("dispatch").hidden = activeThread !== "report";
  const readyToClose = Object.values(edges).every((edge) => edge.status === "replied");
  el("close-item").disabled = itemClosed || !readyToClose || el("readonly").checked;
  el("item-status").textContent = itemClosed ? "已关闭 · 所有者已验收" : readyToClose ? "回件齐备 · 等待所有者验收" : "处理中 · 查看下方派遣和回件";
  const tree = el("trace");
  tree.replaceChildren();
  renderTrace(Object.keys(edges).filter((key) => !edges[key].parent), tree);
  const edge = edges[selectedEdge];
  el("request-title").textContent = edge.subject;
  const facts = [
    ["请求", edge.id],
    ["上级", edge.parent ? edges[edge.parent].id : "季度资料汇总"],
    ["类型", edge.kind === "handoff" ? "工作交接 · 办理人接手" : "问题 · 发件人保留原任务"],
    ["状态", edgeStates[edge.status]]
  ];
  el("edge-facts").replaceChildren(...facts.map(([label, value]) => {
    const row = document.createElement("div");
    row.append(element("dt", label), element("dd", value));
    return row;
  }));
  const actions = el("edge-actions");
  actions.replaceChildren();
  function add(label, action) {
    const button = element("button", label);
    button.type = "button";
    button.className = "hu-btn";
    button.dataset.action = action;
    button.disabled = el("readonly").checked;
    actions.append(button);
  }
  if (edge.status === "pending") {
    add("模拟接收", "take");
    add("模拟拒收", "refuse");
  }
  if (edge.status === "working") {
    if (selectedEdge === "ab" && !edges.bd) add("派给 D 档案员", "delegate");
    if (selectedEdge !== "ab" || !edges.bd || edges.bd.status === "replied") {
      add(edge.kind === "question" ? "发回答案" : "交回报告", "reply");
    }
    if (selectedEdge !== "ab" || !edges.bd || ["refused", "failed"].includes(edges.bd.status)) add("模拟办理失败", "fail");
  }
  el("journal").replaceChildren(...edge.journal.map((entry) => element("li", entry)));
}

el("close-item").addEventListener("click", () => {
  if (el("close-item").disabled || el("readonly").checked || itemClosed) return;
  itemClosed = true;
  threads.report.posts.push("所有者：已核对报告，关闭事项 #17。");
  renderGroup();
  el("group-feedback").textContent = "事项 #17 已关闭。";
  el("group-feedback").focus();
});
el("open-group").addEventListener("click", () => {
  panel = "group";
  el("layout").dataset.view = "detail";
  render();
  el("group-title").focus();
});
el("threads").addEventListener("click", (event) => {
  const button = event.target.closest("button[data-thread]");
  if (!button) return;
  activeThread = button.dataset.thread;
  el("message").value = "";
  el("group-feedback").textContent = "";
  renderGroup();
  el("thread-title").focus();
});
el("post-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const message = el("message").value.trim();
  if (el("readonly").checked || !message) return;
  threads[activeThread].posts.push("所有者：" + message);
  el("message").value = "";
  renderGroup();
  el("group-feedback").textContent = "回复已保存到「" + threads[activeThread].title + "」。";
});
el("trace-back").addEventListener("click", () => {
  el("trace").querySelector('[data-edge="' + selectedEdge + '"]').focus();
});
el("trace").addEventListener("click", (event) => {
  const button = event.target.closest("button[data-edge]");
  if (!button) return;
  selectedEdge = button.dataset.edge;
  el("group-feedback").textContent = "";
  renderGroup();
  el("request-title").focus();
});
el("edge-actions").addEventListener("click", (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button || button.disabled || el("readonly").checked || activeThread !== "report") return;
  const edge = edges[selectedEdge];
  let note;
  switch (button.dataset.action) {
    case "take":
      edge.status = "working";
      note = edge.to + " 已接收。";
      break;
    case "refuse":
      edge.status = "refused";
      note = "投递在交接前被拒，" + edge.from + " 收到通知。";
      break;
    case "delegate":
      edges.bd = { from: "B 私人秘书", to: "D 档案员", subject: "核对档案目录", id: "req-103", parent: "ab", kind: "question", status: "pending", journal: ["B 新建子请求 req-103，等待投递。"] };
      note = "B 已发出子请求 req-103，请 D 核对档案目录。";
      break;
    case "fail":
      edge.status = "failed";
      note = edge.to + " 已接收后执行失败，已保留已知材料和失败原因；需核对后再处理。";
      break;
    case "reply":
      edge.status = "replied";
      note = edge.to + " → " + edge.from + " · 回件 " + edge.id.replace("req", "rsp") + "：" + edge.subject + "已完成。";
      threads.report.posts.push(note);
      if (edge.parent) edges[edge.parent].journal.push(note);
      break;
  }
  if (edge.parent && ["failed", "refused"].includes(edge.status)) {
    edges[edge.parent].journal.push(edge.id + " · " + note);
  }
  edge.journal.push(note);
  renderGroup();
  el("group-feedback").textContent = note;
  el("group-feedback").focus();
});
for (const id of ["offer-yes", "offer-no"]) {
  el(id).addEventListener("click", () => {
    if (el("readonly").checked || offer !== "等待所有者决定") return;
    offer = id === "offer-yes" ? "所有者已批准，已创建校对助手 " + createBot("校对助手") + "。" : "所有者已拒绝，提案已结案。";
    render();
    el("offer").querySelector("summary").focus();
  });
}
render();
