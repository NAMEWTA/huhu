"use strict";
function publishLocal(files, message) {
  const s = state;
  const id = ((s.commits.length * 104729).toString(16) + s.commits[0].id).slice(0, 40);
  s.commits.unshift({ id, parents: [s.commits[0].id], lane: 0, files: [...files], msg: message, by: "我", at: "刚刚" });
  s.staged = s.staged.filter((f) => !files.includes(f));
  s.files = s.files.filter((f) => !files.includes(f));
  s.selected = id;
  s.scroll = 0;
  s.branch = "全部引用";
  s.diff = null;
  s.parent = 0;
  s.detail = true;
}
function remoteView(mode) {
  const s = state,
    push = mode === "push";
  const ahead = s.commits.slice(
    0,
    s.commits.findIndex((c) => c.id === s.remote),
  );
  const scope = ["账本正文", "账本附件", "MCP 可移植字段"];
  const block = s.demo === "conflict";
  modal(
    push ? "推送已有提交" : "同步预览",
    `<div class="pad stack">
    <strong>main → origin/main</strong><small>示例远端 · 不建立网络连接</small>
    <h3>待推送 · ${ahead.length} 个提交</h3>${ahead.map((c) => `<div><code>${c.id.slice(0, 7)}</code> ${esc(c.msg)}<br><small>${c.files.join("、")}</small></div>`).join("")}
    ${
      push
        ? `<p>保留 ${s.files.length} 个本地更改，不暂存、不提交。</p>`
        : `<h3>按范围产生本地提交，再拉取并推送</h3><p>${s.files.join("、") || "无待提交文件"}</p>
    ${scope.map((t, i) => `<label><input type="checkbox" name="scope" ${s.scope[i] ? "checked" : ""}> ${t}</label>`).join("")}<div id="scopeNote"></div>
    <small>跳过本机配置、运行日志、缓存、密钥和授权。此处只模拟候选清单。</small>`
    }
    ${block ? '<p class="warn">示例远端已分叉，请先处理合并冲突。没有发出推送。</p>' + btn("retry", "重读已解决的示例") : ""}
    <div class="line end">${btn("close", "取消")}${btn("send:" + mode, push ? "确认推送" : "确认同步", "", "primary", block || (push && !ahead.length) ? "disabled" : locked())}</div></div>`,
  );
  if (!push) {
    const refresh = () =>
      ($("#scopeNote").textContent =
        "额外纳入 · " + (scope.filter((_, i) => dlg.querySelectorAll("[name=scope]")[i].checked).join("、") || "无"));
    dlg.querySelectorAll("[name=scope]").forEach((el) => (el.onchange = refresh));
    refresh();
  }
}
function gitAction(k, id) {
  const s = state,
    c = s.commits.find((x) => x.id === s.selected);
  switch (k) {
    case "gitTab":
      s.gitTab = id;
      break;
    case "fromHistory":
      s.page = "files";
      s.history = true;
      break;
    case "refresh":
      toast("图和更改已刷新");
      break;
    case "find": {
      s.query = $("#query").value.trim();
      s.limit = 100;
      s.diff = null;
      render();
      const matches = [...document.querySelectorAll("tr.hit button")];
      if (!matches.length) {
        toast(s.query ? "没有匹配的提交" : "请输入关键词");
        break;
      }
      const j = matches.findIndex((b) => b.dataset.act === "pick:" + s.selected);
      const next = matches[(j + 1) % matches.length];
      next.click();
      $(".selected .commit")?.scrollIntoView({ block: "nearest" });
      return true;
    }
    case "pick":
      s.selected = id;
      s.parent = 0;
      s.detail = true;
      s.diff = null;
      if (!$(".gt") || !document.querySelector('[data-act="pick:' + id + '"]')) s.limit = 100;
      render();
      $(".selected .commit")?.scrollIntoView({ block: "nearest" });
      if (innerWidth <= 820) $(".inspect button")?.focus();
      return true;
    case "more":
      s.limit += 20;
      break;
    case "toggleSide":
      s.detail = !s.detail;
      break;
    case "hideSide":
    case "backGraph":
      s.detail = false;
      s.diff = null;
      render();
      focusAction("pick:" + s.selected);
      return true;
    case "parent":
      s.parent = Number(id);
      s.diff = null;
      break;
    case "cdiff": {
      const base = c.parents[s.parent]?.slice(0, 7) || "空树";
      s.diff = {
        name: c.files[id],
        base,
        to: c.id.slice(0, 7),
        old: s.parent ? "15:00" : "16:30",
        now: id === "0" ? "19:00" : "18:00",
      };
      if (!c.parents.length)
        s.diff.lines = [
          ["+", "# 海岸观测"],
          ["+", "记录时间为 19:00"],
        ];
      if (s.parent)
        s.diff.lines = [
          ["−", "原计划 15:00"],
          ["+", "观测 19:00"],
          ["+", "潮位下降时记录照片"],
        ];
      break;
    }
    case "wdiff":
      s.diff = {
        name: s.files[id],
        base: s.staged.includes(s.files[id]) ? "HEAD" : "暂存区",
        to: s.staged.includes(s.files[id]) ? "暂存区" : "工作副本",
      };
      break;
    case "exitDiff": {
      const note = s.noteDiff,
        selected = s.diff?.name;
      s.diff = null;
      s.noteDiff = null;
      render();
      if (note) focusAction("compare:" + note.ref);
      else focusAction(c ? "cdiff:" + c.files.indexOf(selected) : "wdiff:" + s.files.indexOf(selected));
      return true;
    }
    case "prev":
    case "next": {
      const lines = [...document.querySelectorAll(".add,.del")];
      s.line = ((s.line ?? -1) + (k === "next" ? 1 : -1) + lines.length) % lines.length;
      lines.forEach((l, i) => l.classList.toggle("current", s.line === i));
      lines[s.line]?.scrollIntoView({ block: "nearest" });
      return true;
    }
    case "stage": {
      let f = s.files[id];
      s.staged = s.staged.includes(f) ? s.staged.filter((x) => x !== f) : [...s.staged, f];
      s.diff = null;
      break;
    }
    case "stageAll":
      s.staged = id === "1" ? [] : [...s.files];
      s.diff = null;
      break;
    case "commit":
      modal(
        "确认提交到 main",
        `<div class="pad stack"><p>${esc(s.message)}</p><pre>${s.staged.join("\n")}</pre><div class="line end">${btn("close", "取消")}${btn("createCommit", "确认提交", "Check", "primary")}</div></div>`,
      );
      return true;
    case "createCommit":
      publishLocal(s.staged, s.message);
      s.message = "";
      dlg.close();
      toast("已在示例 main 创建提交");
      break;
    case "remote":
      remoteView(id);
      return true;
    case "send":
      if (id === "sync") {
        s.scope = [...dlg.querySelectorAll("[name=scope]")].map((el) => el.checked);
        const files = [...s.files, ...["账本正文", "账本附件", "MCP 可移植字段"].filter((_, i) => s.scope[i])];
        if (files.length) publishLocal(files, "HUHU 同步");
      }
      s.remote = s.commits[0].id;
      dlg.close();
      s.gitTab = "git";
      toast(id === "push" ? "示例远端已指向当前提交" : "已按预览同步到示例远端");
      break;
    default:
      return false;
  }
  render();
  return true;
}
