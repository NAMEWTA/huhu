"use strict";
function gitData() {
  const subjects = [
    "合并海岸调查笔记",
    "补充潮汐观测时间",
    "追踪两处样点的盐度",
    "统一样本编号的写法",
    "更新岛屿路线图",
    "归档本月采样手册",
    "合并灯塔拍摄计划",
    "补全灯塔开放时间",
    "整理拍摄器材清单",
    "更新航线说明",
    "修正图例对照",
    "加入日落时刻",
    "同步海湾水文数据",
    "整理考察照片",
    "标注浅水区",
    "合并雨季出行清单",
    "增加雨天备用路线",
    "补充轮渡时刻表",
    "整理出发前准备事项",
    "更新站点编号",
    "导入起始记录",
    "校正坐标格式",
    "归档观测记录",
    "创建资料库",
  ];
  const commits = subjects.map((msg, i) => ({
    msg,
    id: ((139782382 + i * 7531859).toString(16) + "0fb27ac45cc8e56123450bf1f4ab29b1ab0fa").slice(0, 40),
    files: [["潮汐观测.md", "样本清单.md", "手册.md", "行程计划.md"][i % 4], i === 4 ? "路线图.png" : "索引.md"],
    by: ["林遥", "徐川", "周玥"][i % 3],
    at: "12 月 " + (22 - Math.floor(i / 2)) + " 日",
    lane: [1, 3, 7, 8, 16].includes(i) ? 1 : 0,
    parents: { 0: [2, 1], 1: [3], 2: [4], 6: [9, 7], 15: [17, 16], 16: [18], 23: [] }[i] || [i + 1],
    ref: { 1: "survey", 3: "v1.3", 7: "light", 9: "v1.2", 16: "rain", 18: "v1.1" }[i],
  }));

  for (const c of commits) c.parents = c.parents.map((n) => commits[n].id);
  return {
    commits,
    selected: commits[0].id,
    remote: commits[2].id,
    parent: 0,
    diff: null,
    detail: innerWidth > 820,
    files: ["潮汐观测.md", "样本清单.md", "地图说明.md"],
    staged: [],
    message: "",
    query: "",
    branch: "全部引用",
    limit: 18,
    gitTab: "git",
    scope: [false, false, false],
    scroll: 0,
  };
}
function gitRows() {
  const s = state,
    rows = s.commits;
  const all = [{ msg: "工作区", lane: 0, id: "work", parents: [rows[0].id], by: "", at: "", files: s.files }, ...rows];
  const map = new Map(all.map((c, i) => [c.id, { ...c, i }]));
  const reachable = new Set();
  function walk(id) {
    if (!id || reachable.has(id)) return;
    reachable.add(id);
    map.get(id)?.parents.forEach(walk);
  }
  if (s.branch === "全部引用" || s.branch === "main") walk("work");
  else walk(rows.find((c) => c.ref === s.branch)?.id);
  const list = all.filter((c) => reachable.has(c.id));
  const X = (c) => 16 + c.lane * 19;
  const links = list.flatMap((c, i) =>
    c.parents.map((id) => ({
      first: i,
      last: list.findIndex((x) => x.id === id),
      x: X(c),
      y: X(map.get(id)),
      work: !i && c.id === "work",
    })),
  );
  return list
    .slice(0, s.limit)
    .map((c, i) => {
      let paths = "";
      for (const { first, last, x, y, work } of links) {
        if (i < first || i > last) continue;
        let edge = Math.max(x, y);

        let d =
          i === first
            ? `M${x} 18 Q${x} 29 ${(x + edge) / 2} 32 T${edge} 37`
            : i === last
              ? `M${edge} -1 Q${edge} 5 ${(edge + y) / 2} 7 T${y} 18`
              : `M${edge} -1 V37`;
        paths += `<path d="${d}" stroke="var(--lane${edge === 16 ? 0 : 1})" stroke-width="1.8" ${work ? 'stroke-dasharray="3 3"' : ""}/>`;
      }
      const isSel = s.selected === c.id,
        work = c.id === "work",
        head = c === rows[0];
      const node = `<svg class="lane" viewBox="0 0 60 36" preserveAspectRatio="none" fill="none" aria-hidden="true">${paths}<circle cx="${X(c)}" cy="18" r="${isSel ? 6 : 4.3}" stroke="var(--lane${c.lane})" stroke-width="2" fill="${work || head || c.parents.length > 1 ? "var(--panel)" : "var(--lane" + c.lane + ")"}"/>${head ? '<circle cx="16" cy="18" r="2.3" fill="var(--lane0)"/>' : ""}</svg>`;
      const ref = head ? "main" : c.id === s.remote ? "origin/main" : c.ref;
      const name = work ? `工作区 · ${s.files.length} 个更改` : c.msg.split("\n")[0];
      const title = esc(name);
      const mark = s.query && (name + c.id + c.by).toLowerCase().includes(s.query.toLowerCase());
      return `<tr class="${on(isSel)} ${mark ? "hit" : ""}"><td colspan="5">${btn(
        "pick:" + c.id,
        `<span class="refs" title="${esc(ref)}">${ref ? "<b>" + esc(ref) + "</b>" : ""}${head && s.remote === c.id ? "<small> origin/main</small>" : ""}</span>${node}<span class="subject">${title}</span><span class="author">${c.by}</span><span class="date">${c.at}</span>`,
        "",
        "commit",
        `aria-pressed="${isSel}" title="${title}"`,
      )}</td></tr>`;
    })
    .join("");
}
function gitView() {
  const s = state,
    c = s.commits.find((x) => x.id === s.selected),
    missing = s.demo === "none";
  const ahead = s.commits.findIndex((x) => x.id === s.remote);
  const bar = `<div class="line strip"><h1>版本与同步</h1>${tab("gitTab:history", "文件历史", s.gitTab === "history")}${tab("gitTab:git", "Git", s.gitTab === "git")}${tab("gitTab:sync", "同步", s.gitTab === "sync")}<span class="fill"></span>${tool("refresh", "刷新", "RefreshCw")}</div>`;
  if (s.gitTab === "history" || missing)
    return (
      bar +
      `<section class="reading stack">${missing ? "<p>此资料库尚未初始化 Git。仍可查看文件历史。</p>" + btn("retry", "初始化示例仓库", "GitBranch") : ""}<h2>文件历史</h2>${btn("fromHistory", "潮汐观测.md · 查看版本与差异", "History")}</section>`
    );
  if (s.gitTab === "sync")
    return (
      bar +
      `<section class="reading stack"><h2>同步 · origin/main</h2><p>先预览范围，再决定是否提交本地文件、拉取和推送。</p>${btn("remote:sync", "预览同步", "RefreshCw", "primary", locked())}${btn("remote:push", "仅推送已有提交", "CloudUpload", "", locked())}${btn("storage:2", "导出与迁移", "Database")}</section>`
    );
  const side = `<aside class="inspect stack"><div class="line">${tool("backGraph", "返回提交图", "ArrowLeft", "backSmall")}${tab("pick:" + (c?.id || s.commits[0].id), "提交详情", !!c)}${tab("pick:work", "更改 · " + s.files.length, !c)}<span class="fill"></span>${tool("hideSide", "收起面板", "PanelRightClose")}</div>${c ? commitPane(c) : changesPane()}</aside>`;
  return (
    bar +
    `<div class="line strip">
    ${icon("GitBranch")}<b>main</b><small>↑ ${ahead}　↓ ${s.demo === "conflict" ? 1 : 0}</small>
    <select id="ref" aria-label="筛选引用">${["全部引用", "main", "survey", "light", "rain"].map((t) => `<option ${s.branch === t ? "selected" : ""}>${t}</option>`).join("")}</select>
    <form id="search" class="line"><input aria-label="查找提交" id="query" placeholder="查找消息、作者或提交" value="${esc(s.query)}">${tool("find", "查找下一条", "Search")}</form>
    <span class="fill"></span>${btn("remote:push", "推送", "CloudUpload", "", locked())}${btn("remote:sync", "同步", "RefreshCw", "", locked())}${tool("toggleSide", "切换右栏", "PanelRight")}
  </div>
  ${!canWrite() ? '<div class="banner">只读资料库 · 可以查看历史和差异</div>' : ""}
  ${failure() ? problem() : ""}
  <div class="split graph ${s.detail ? "open" : ""} ${s.diff ? "showdiff" : ""}">
  <section class="canvas">${
    s.diff
      ? diffView(s.diff)
      : `<div class="gt" tabindex="0"><table aria-label="Git 提交历史"><thead><tr><th colspan="5"><div class="headings"><span>分支 / 标签</span><span>图</span><span>消息</span><span class="author">作者</span><span class="date">日期</span></div></th></tr></thead>
  <tbody>${gitRows()}</tbody></table>${s.limit <= s.commits.length && s.branch === "全部引用" ? btn("more", "加载更早的提交", "ChevronDown", "wide") : ""}</div>`
  }</section>${s.detail ? side : ""}</div>`
  );
}
function commitPane(c) {
  const s = state;
  return `<h2>${esc(c.msg)}</h2><small>${c.by} · 2026 年 ${c.at}　14:28</small>
  <div class="line nowrap"><code class="fill">${c.id}</code>${tool("copy", "复制提交标识", "Copy")}</div>
  <div class="line"><small>${c.parents.length ? "比较基准" : "根提交 · 空树"}</small>${c.parents.map((id, i) => tab("parent:" + i, id.slice(0, 7), s.parent === i)).join("")}</div>
  ${c.parents.length ? btn("pick:" + c.parents[s.parent], "前往父提交", "GitCommitHorizontal") : ""}
  <hr><div class="line"><h3 class="fill">文件 · ${c.files.length}</h3>${btn("cdiff:0", "打开差异", "FileDiff")}</div>
  <div>${c.files.map((f, i) => btn("cdiff:" + i, `<span class="fill trim">${f}</span>${f.endsWith("png") ? "二进制" : `<em>+${c.parents.length ? 1 + s.parent : 2}</em> <em class="red">−${c.parents.length ? 1 : 0}</em>`}`, "FileText", "row " + on(s.diff?.name === f))).join("")}</div>`;
}
function changesPane() {
  const s = state;
  return `<h2>工作区 · main</h2><label>提交说明<textarea rows="3" id="message" placeholder="描述本次更改" ${locked()}>${esc(s.message)}</textarea></label>
    ${btn("commit", "提交已暂存更改", "Check", "primary", s.staged.length && s.message.trim() ? locked() : "disabled")}
    ${[true, false]
      .map((st) => {
        const files = s.files.filter((f) => s.staged.includes(f) === st);
        const act = st ? "取消暂存" : "暂存";
        return `<div class="line"><h3 class="fill">${st ? "已暂存" : "未暂存"} · ${files.length}</h3>${btn("stageAll:" + Number(st), "全部" + act, "", "", files.length ? locked() : "disabled")}</div>
      <div>${
        files
          .map((f) => {
            const j = s.files.indexOf(f);
            return `<div class="line nowrap">${btn("wdiff:" + j, esc(f), "FileText", "fill trim")}${tool("stage:" + j, act + " " + f, st ? "Minus" : "Plus", "", locked())}</div>`;
          })
          .join("") || "<small>无文件</small>"
      }</div>`;
      })
      .join("")}
      <hr><div class="line">${btn("remote:push", "推送", "CloudUpload", "", locked())}${btn("remote:sync", "同步", "RefreshCw", "", locked())}</div>`;
}
function diffView(d) {
  const rows = d.lines || [
    [" ", "# 海岸观测"],
    [" ", ""],
    ["−", "记录时间为 " + (d.old || "16:30")],
    ["+", "记录时间为 " + (d.now || "19:00")],
    [" ", "同步水位和风向。"],
  ];
  let a = 0,
    b = 0;
  return `<article class="diff"><div class="line strip">${btn("exitDiff", d.note ? "返回文稿" : "返回", "ArrowLeft")}<b class="trim fill" title="${esc(d.name)}">${esc(d.name)}</b>${tool("prev", "上一个差异", "ChevronLeft")}${tool("next", "下一个差异", "ChevronRight")}</div>
  <div class="caption">${esc(d.base)} → ${esc(d.to)}</div>
  ${d.name.endsWith("png") ? '<p class="pad">二进制文件，无法显示文本差异。</p>' : `<div class="codepane" tabindex="0">${rows.map(([kind, str]) => `<div class="codeLine ${kind === "+" ? "add" : kind === "−" ? "del" : ""}"><i>${kind === "+" ? "" : ++a}</i><i>${kind === "−" ? "" : ++b}</i><b>${kind}</b><code>${esc(str).replace(/\d\d:\d\d/g, "<mark>$&</mark>")}</code></div>`).join("")}</div>`}</article>`;
}
function revealGit() {
  const el = $(".gt");
  if (!$("#ref")) return;
  if (el) el.scrollTop = state.scroll;
  if (el) el.onscroll = () => (state.scroll = el.scrollTop);
  $("#ref").onchange = (e) => {
    state.branch = e.target.value;
    state.scroll = 0;
    state.detail = false;
    state.diff = null;
    render();
  };
  $("#search").onsubmit = (e) => {
    e.preventDefault();
    gitAction("find");
  };
  const t = $("#message");
  if (t)
    t.oninput = () => {
      state.message = t.value;
      $('[data-act="commit"]').disabled = !t.value.trim() || !state.staged.length;
    };
}
