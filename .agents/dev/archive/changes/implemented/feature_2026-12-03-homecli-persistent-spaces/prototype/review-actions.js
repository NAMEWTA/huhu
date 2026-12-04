"use strict";

function chooseReviewSample(view) {
  const s = spaceById("huhu") || state.spaces.find(x => x.branch && isConnected(hostById(x.host)));
  if (!s || !isConnected(hostById(s.host))) return false;
  selectSpace(s);
  if (s.id === "huhu" && termById("dev") && tabFor(s,"dev")) focusTerm(termById("dev"));
  ui.tool = view === "files" ? "files" : "changes";
  ui.reviewPage = view === "graph" ? "graph" : "";
  return true;
}
function applyReviewLink() {
  const view = new URLSearchParams(location.search).get("view");
  if (["files","changes","graph"].includes(view)) chooseReviewSample(view);
  if (["vault","vault-graph","notes"].includes(view)) ui.reviewPage = view;
  if (view === "space-menu" || view === "remote-menu") {
    const target = spaceById(view === "space-menu" ? "huhu" : "remote");
    if (target) selectSpace(target);
  }
  if (view === "sessions") {
    state.current = { page: "activity" };
    state.temporary = null;
  }
  return view;
}
function reviewAction(action, id, key, control) {
  let message = "";
  switch (action) {
    case "review-sample":
      if (!chooseReviewSample(id)) message = "当前没有在线示例项目，可以在走查工具中重置示例。";
      break;
    case "review-notes":
      ui.reviewPage = "notes";
      ui.sidebar = false;
      break;
    case "review-vault":
      ui.reviewPage = "vault";
      ui.sidebar = false;
      break;
    case "review-back":
      ui.reviewPage = ui.reviewPage === "vault-graph" ? "vault" : "";
      break;
    case "review-graph":
      ui.reviewPage = ui.reviewPage === "vault" ? "vault-graph" : "graph";
      break;
    case "review-folder":
      viewPrefs(key).folds.set(id,control.getAttribute("aria-expanded") !== "true");
      break;
    case "review-file":
      viewPrefs(key).selected = id;
      break;
    case "review-flat":
      viewPrefs(key).flat = !viewPrefs(key).flat;
      break;
    case "review-diff":
      viewPrefs(key).diff = id;
      break;
    case "review-commit":
    case "review-parent":
      viewPrefs(key).commit = id;
      break;
    case "review-group":
      viewPrefs(key).group = id;
      break;
    case "review-refresh":
      message = "已重新读取当前范围的示例提交 · " + new Date().toLocaleTimeString();
      break;
    default: return;
  }
  finish(message);
  if (action === "review-back") document.querySelector(".review-stage [data-act=review-graph], .review-inspector [data-act=review-graph]")?.focus();
  if (action === "review-parent") document.querySelector(".commit-subject[aria-pressed=true]")?.focus();
}
document.addEventListener("change", e => {
  if (e.target.id !== "graph-ref") return;
  viewPrefs(e.target.dataset.project).ref = e.target.value;
  draw();
  document.getElementById("graph-ref")?.focus();
});
document.addEventListener("keydown", e => {
  const b = e.target.closest("[data-review-node]");
  if (!b || !["ArrowUp","ArrowDown","ArrowRight","ArrowLeft","Home","End"].includes(e.key)) return;
  const rows = [...document.querySelectorAll("[data-review-node]")].filter(n => n.dataset.project === b.dataset.project);
  const index = rows.indexOf(b), level = Number(b.dataset.level);
  const folder = b.dataset.act === "review-folder", open = b.getAttribute("aria-expanded") === "true";
  e.preventDefault();
  switch (e.key) {
    case "Home": rows[0].focus(); break;
    case "End": rows.at(-1).focus(); break;
    case "ArrowDown": rows[Math.min(index+1, rows.length-1)].focus(); break;
    case "ArrowUp": rows[Math.max(0,index-1)].focus(); break;
    case "ArrowRight":
      if (folder && !open) b.click();
      else if (folder && Number(rows[index+1]?.dataset.level) > level) rows[index+1].focus();
      break;
    case "ArrowLeft":
      if (folder && open) b.click();
      else rows.slice(0,index).reverse().find(n => Number(n.dataset.level) < level)?.focus();
      break;
  }
});
