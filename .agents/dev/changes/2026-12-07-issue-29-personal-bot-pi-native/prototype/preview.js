// Offline fixture for #29. Each captured state belongs to its original Bot.
const el = (id) => document.getElementById(id);
const getEntries = () => [...document.querySelectorAll("[data-bot]")];
const snapshot = {
  a: { name: "资料助手", initial: "资", botId: "b-42", session: "整理资料 · session-42" },
  b: { name: "私人秘书", initial: "秘", botId: "b-93", session: "尚无已保存历史" }
};
let selected = "a";
let nextId = 100;
let phase = "pending";
let choice = "";
const states = { pending: "等待回答", answered: "命令已处理", unknown: "中断待核对", idle: "休眠" };

function render() {
  const bot = snapshot[selected];
  const hasRun = selected === "a";
  const current = hasRun ? phase : "idle";
  for (const button of getEntries()) {
    if (button.dataset.bot === selected) button.setAttribute("aria-current", "true");
    else button.removeAttribute("aria-current");
  }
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
  el("interrupt").disabled = !hasRun || phase !== "pending";
}

function openBot(id) {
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
  const id = "b-" + nextId++;
  const initial = Array.from(name)[0];
  snapshot[id] = { name, initial, botId: id, session: "尚无已保存历史" };
  const entry = document.querySelector('[data-bot="b"]').cloneNode(true);
  entry.dataset.bot = id;
  entry.querySelector(".avatar").textContent = initial;
  entry.querySelector("strong").textContent = name;
  entry.querySelector("small").textContent = "休眠 · " + id;
  el("created").append(entry);
  input.value = "";
  el("create").open = false;
  openBot(id);
});
el("back").addEventListener("click", () => {
  el("layout").dataset.view = "list";
  getEntries().find((button) => button.dataset.bot === selected).focus();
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
  selected = "a";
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
render();
