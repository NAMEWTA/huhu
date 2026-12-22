"use strict";
function workData() {
  return {
    settings: "storage",
    storage: 1,
    board: ["版本与同步", "采样计划"],
    sizes: [1, 1],
    minutes: 1140,
    snap: true,
    reminders: [],
    index: 188,
  };
}
function taskView() {
  const s = state;
  return `<div class="line strip"><h1>任务</h1><small>接下来 · 12 月 22 日</small></div>
  <div class="taskgrid pad"><section class="stack"><h2>接下来</h2><div class="selected pad">复核潮汐观测时间</div></section>
  <section class="stack pad"><div class="line">${icon("SquareCheck")}<h2 class="fill">复核潮汐观测时间</h2><small>个人待办</small></div>
  <div class="panel"><div class="line"><b>分类</b><span class="fill"></span>现场</div><hr>
  ${btn("reminders", `<span class="fill">提醒</span><small>${s.reminders.length} 个计划</small>${icon("ChevronRight")}`, "Bell", "row", 'aria-expanded="false"')}</div>
  <h3>任务内容</h3><div class="panel"><p>请核对当天的观测记录。</p>${btn("taskLink", "潮汐观测.md", "FileText", "link")}<br><small>${failure() ? "暂时无法验证页面" : "已找到笔记"}</small></div>
  <h3>相关资源</h3>${btn("taskLink", "潮汐观测.md", "NotebookPen", "row")}${failure() ? problem() : ""}</section></div>`;
}
function reminders(b) {
  const s = state;
  floatAt(
    b,
    `<h3>提醒 · ${s.reminders.length} 个计划</h3>
    ${
      s.reminders
        .map(
          (r, i) => `<div class="line"><b>${r.date} ${clock(r.time)}</b><small>${r.rule}</small>
    ${btn("editTime:" + i, "编辑", "", "", locked())}${btn("pause:" + i, r.paused ? "继续" : "暂停", "", "", locked())}${tool("remove:" + i, "删除提醒", "Trash2", "", locked())}</div>`,
        )
        .join("") || "<p>还没有提醒计划</p>"
    }
    ${btn("editTime:new", "添加提醒", "Plus", "", locked())}`,
    "提醒计划",
    "reminder",
  );
}
function clock(m) {
  return [Math.floor(m / 60), m % 60].map((n) => String(n).padStart(2, "0")).join(":");
}
function editTime(index) {
  const s = state,
    plan = s.reminders[index];
  s.minutes = plan?.time ?? 1140;
  s.edit = index;
  modal(
    plan ? "编辑提醒" : "添加提醒",
    `<div id="time" class="stack pad">
    <div class="time-row"><label for="date">日期</label><input id="date" type="date" value="${plan?.date || "2026-12-23"}" required><small>Asia/Taipei</small></div>
    ${timeCard(s.snap)}
    <div class="time-row"><label for="repeat">重复</label><select id="repeat"><option>不重复</option><option>每天</option><option>每周</option></select></div>
    <div class="line end">${btn("close", "取消")}${btn("saveTime", "保存提醒", "Check", "primary")}</div></div>`,
    "time-dialog",
    "reminders",
  );
  $("#repeat").value = plan?.rule || "不重复";
  mountTimeArc(s);
}
function preview(text) {
  const error = ruleError(text);
  if (error) return `<span class="red">${error}</span>`;
  const ig = rulesFor(text),
    items = samples.filter((path) => ig.ignores(path));
  return `<strong>示例中隐藏 ${items.length} 项</strong><p>${items.map(esc).join("、") || "所有示例文件可见"}</p>`;
}
function settingsView() {
  const s = state;
  const sections = ["文件结构", "索引与恢复", "导出与迁移", "存储规则"];
  const grid = [
    `<section class="panel stack"><h2>文件结构</h2>${samples
      .slice(2, 6)
      .map((p, i) => btn("storageFile:" + (i + 2), p, "FileText", "row"))
      .join("")}</section><section class="panel"><h2>预览</h2><pre>${esc(s.texts[s.preview ?? 2])}</pre></section>`,
    `<section class="panel stack"><h2>索引与恢复</h2><b>${s.index} 篇笔记已建立索引</b><p>索引可从原始文件重建。清除索引会暂时影响搜索结果。</p>
    <div class="line">${btn("reindex", s.building ? "取消重建" : "从原始文件重建索引", "RefreshCw", "", locked())}${btn("clearIndex", "清除搜索索引", "", "", locked())}</div></section>
    <section class="panel stack"><h2>未完成的操作</h2><b>没有未完成的操作</b><p>中断的多文件操作会出现在这里，启动时会先尝试回滚。</p></section>
    <section class="panel span"><h2>保存与恢复的边界</h2><p>先检测外部修改。保存时校验文件版本，冲突时保留当前草稿。</p></section>`,
    `<section class="panel stack"><h2>导出数据包</h2><p>包含可移植资料。排除运行状态与计划数据库。</p>${btn("package:out", "导出示例包", "ArrowUp")}<label><input id="ask" type="checkbox" ${s.ask ? "checked" : ""}> 关闭前提示导出数据包</label></section>
    <section class="panel stack"><h2>导入数据包</h2><p>仅导入至新目录，不覆盖同名资料库。</p>${btn("package:in", "导入示例包", "ArrowDown", "", locked())}</section>`,
    `<section class="panel span"><h2>存储规则</h2><p>笔记保存在 Markdown 文件中。文件树的显示规则不会删除或更改原始文件。</p>${btn("rules", "知识库显示规则", "Settings")}</section>`,
  ];
  const isRules = s.settings === "rules";
  return `<div class="line strip"><h1>设置</h1>${tab("storage:1", "数据与存储", !isRules, "Database")}${tab("rules", "插件 · 知识库", isRules, "NotebookPen")}</div>
    <div class="scroll"><section class="reading stack">${
      isRules
        ? `<h2>文件显示忽略规则</h2>
      <label for="rules">.notesshowignore</label>
      <small>每行一条，使用 .gitignore 语法。仅影响“文件”显示，不改变搜索和同步范围。</small>
      <textarea id="rules" rows="7" placeholder="*.tmp&#10;/附件/*&#10;!/附件/海岸.jpg" ${locked()}>${esc(s.draft)}</textarea>
      <div class="line">${btn("example", "填入示例", "", "", locked())}${btn("empty", "清空", "", "", locked())}<span class="fill"></span>${btn("undoRules", "取消")}${btn("saveRules", "保存", "Check", "primary", locked())}</div>
      <div class="panel" id="preview" role="status">${preview(s.draft)}</div>${btn("viewFiles", "查看文件树", "Folder")}`
        : `<h2>数据与存储</h2><div class="line panel">${icon("HardDrive")}<b class="fill">岛屿笔记</b><small>195 个资料库文件　7.5 MB</small></div>
      <div class="line">${sections.map((t, i) => tab("storage:" + i, t, s.storage === i)).join("")}</div>
      <div class="cards">${grid[s.storage]}</div>`
    }${failure() ? problem() : ""}</section></div>`;
}
function homeView() {
  const s = state;
  return `<div class="line strip"><h1 class="fill">工作台</h1>${s.editBoard ? btn("cancelBoard", "取消编辑") + btn("saveBoard", "保存看板", "Check", "primary") : btn("editBoard", "编辑看板", "Pencil", "", locked())}</div>
  <section class="reading stack"><h2>岛屿笔记</h2><div class="cards">${
    s.board
      .map(
        (
          v,
          i,
        ) => `<article class="panel stack ${s.sizes[i] === 2 ? "span" : ""}"><div class="line"><h3 class="fill trim">${esc(v)}</h3>${s.editBoard ? tool("card:" + i, "设置 " + esc(v), "Settings") : ""}</div>
  ${i ? "<p>安排水位观测与测量记录</p>" : btn("go:git", "查看版本历史", "History")}</article>`,
      )
      .join("") || "<p>看板暂无卡片。</p>"
  }</div>${s.editBoard ? "<small>当前更改保存在看板草稿。取消编辑可以恢复整板。</small>" : ""}</section>`;
}
function card(i) {
  const s = state;
  modal(
    "设置 " + s.board[i],
    `<div class="stack pad"><label>标题<input id="cardName" value="${esc(s.board[i])}" autofocus></label>
    <div class="line">${btn("resize:" + i, "切换宽度", "PanelRight")}${btn("defaultSize:" + i, "恢复推荐尺寸", "RotateCcw")}${i ? btn("duplicate:" + i, "复制卡片", "Copy") : ""}</div>
    <hr><div class="line">${btn("drop:" + i, "移除卡片", "Trash2", "danger")}<span class="fill"></span>${btn("close", "完成", "Check", "primary")}</div></div>`,
  );
  $("#cardName").oninput = (e) => {
    s.board[i] = e.target.value;
    render();
  };
}
function workAction(k, id, arg, b) {
  const s = state,
    i = +id;
  switch (k) {
    case "taskLink":
      if (failure()) {
        toast("暂时无法验证，未创建页面");
        return;
      }
      s.fromTask = true;
      openNote(2);
      return;
    case "reminders":
      reminders(b);
      return;
    case "editTime":
      editTime(id);
      return;
    case "step":
      $("#day").value = id === "hour" ? Math.floor(s.minutes / 60) * 60 : s.minutes + i;
      $("#day").dispatchEvent(new Event("input"));
      return;
    case "saveTime": {
      if (!$("#date").reportValidity() || !$("#hour").reportValidity()) return;
      const plan = { date: $("#date").value, time: s.minutes, rule: $("#repeat").value };
      if (s.edit === "new") s.reminders.push(plan);
      else Object.assign(s.reminders[+s.edit], plan);
      dlg.close();
      toast("提醒已保存");
      break;
    }
    case "pause":
      s.reminders[i].paused = !s.reminders[i].paused;
      break;
    case "remove":
      modal(
        "删除这条提醒？",
        `<div class="pad line end">${btn("close", "取消")}${btn("removeNow:" + i, "删除提醒", "Trash2", "danger")}</div>`,
        "",
        "reminders",
      );
      return;
    case "removeNow":
      s.reminders.splice(i, 1);
      dlg.close();
      break;
    case "storage":
      s.page = "settings";
      s.settings = "storage";
      s.storage = i;
      break;
    case "storageFile":
      s.preview = i;
      break;
    case "example":
      s.draft = "*.tmp\n/附件/*\n!/附件/海岸.jpg";
      break;
    case "empty":
      s.draft = "";
      break;
    case "undoRules":
      s.draft = s.rules;
      break;
    case "viewFiles":
      s.page = "files";
      s.wideTree = true;
      s.show = false;
      break;
    case "saveRules":
      if (failure() || ruleError(s.draft)) {
        $("#rules").focus();
        toast("未保存，原规则仍有效");
        return;
      }
      s.rules = s.draft;
      s.show = false;
      toast("规则已保存");
      break;
    case "clearIndex":
      modal(
        "清除索引？",
        `<div class="pad stack"><p>清除后搜索暂时没有结果，原始文件不变。</p>${btn("clearNow", "清除索引", "", "danger")}${btn("close", "取消")}</div>`,
      );
      return;
    case "clearNow":
      s.index = 0;
      dlg.close();
      break;
    case "reindex": {
      if (s.building) {
        s.building = null;
        toast("已取消，保留原索引");
        break;
      }
      const t = (s.building = Date.now());
      setTimeout(() => {
        if (s === state && s.building === t) {
          s.index = 188;
          s.building = null;
          render();
          toast("已从示例文件重建索引");
        }
      }, 2400);
      break;
    }
    case "package":
      modal(
        "示例数据包",
        `<p class="pad">${id === "in" ? "目标为新的空目录，未写入磁盘。" : "已生成示例清单，未写入磁盘。"}<br>笔记 · 附件 · 配置</p>`,
      );
      return;
    case "editBoard":
      s.editBoard = { board: [...s.board], sizes: [...s.sizes] };
      break;
    case "cancelBoard":
      Object.assign(s, s.editBoard);
      s.editBoard = null;
      break;
    case "saveBoard":
      s.editBoard = null;
      toast("已保存示例看板");
      break;
    case "card":
      card(i);
      return;
    case "resize":
      s.sizes[i] = s.sizes[i] === 1 ? 2 : 1;
      dlg.close();
      break;
    case "defaultSize":
      s.sizes[i] = 1;
      dlg.close();
      break;
    case "duplicate":
      s.board.push(s.board[i]);
      s.sizes.push(s.sizes[i]);
      dlg.close();
      break;
    case "drop":
      s.board.splice(i, 1);
      s.sizes.splice(i, 1);
      dlg.close();
      break;
  }
  render();
}
document.addEventListener("input", (e) => {
  if (e.target.id === "rules") {
    state.draft = e.target.value;
    $("#preview").innerHTML = preview(state.draft);
  }
  if (e.target.id === "ask") state.ask = e.target.checked;
});
