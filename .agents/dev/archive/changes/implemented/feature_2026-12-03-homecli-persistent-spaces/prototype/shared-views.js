"use strict";

const reviewPrefs = new Map();
function viewPrefs(key) {
  if (!reviewPrefs.has(key)) reviewPrefs.set(key, { folds: new Map(), selected: "", flat: false, diff: "unified", ref: "*", commit: "", group: "push" });
  return reviewPrefs.get(key);
}
function fileGlyph(path, dir = false, open = false) {
  const name = path.split("/").at(-1), dot = name.lastIndexOf(".");
  const ext = dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
  const kind = dir ? (open ? "folder-open" : "folder") : Object.hasOwn(reviewFileTypes,ext) ? reviewFileTypes[ext] : "file";
  return `<svg class="file-glyph" aria-hidden="true"><use href="#huhu-tree-${kind}"></use></svg>`;
}
function reviewButton(action, label, key, id, options = {}) {
  return btn(action, label, { ...options, id, attr: `data-project="${esc(key)}" ${options.attr || ""}` });
}
function pathTree(key, entries, emptyText, flat = false) {
  if (!entries.length) return `<p class="review-empty">${esc(emptyText)}</p>`;
  const prefs = viewPrefs(key);
  function row(path, name, isDir, depth, data) {
    const open = prefs.folds.get(path) ?? (depth < 2);
    const picked = !isDir && prefs.selected === path;
    const status = data?.status || "";
    const hint = status ? (changeNames[status] || status) : "";
    return `<button type="button" data-review-node data-act="${isDir ? "review-folder" : "review-file"}" data-project="${esc(key)}" data-id="${esc(path)}" data-level="${depth}" class="file-node${picked ? " picked" : ""}" style="--depth:${depth}" ${isDir ? `aria-expanded="${open}"` : `aria-pressed="${picked}"`} title="${esc(path)}">${isDir ? icon(open ? "ChevronDown" : "ChevronRight") : '<span class="twisty"></span>'}${fileGlyph(path, isDir, open)}<span class="file-name">${esc(name)}</span>${status ? `<span class="file-status st-${esc(status)}" aria-label="${esc(hint)}" title="${esc(hint)}">${esc(status)}</span>` : ""}</button>`;
  }
  if (flat) return `<ul class="file-tree">${entries.filter(e => !e.dir).map(e => `<li>${row(e.path, e.path, false, 0, e)}</li>`).join("")}</ul>`;
  const root = new Map();
  for (const entry of entries) {
    let children = root, path = "";
    const parts = entry.path.split("/");
    for (let index = 0; index < parts.length; index++) {
      const name = parts[index];
      path += (path ? "/" : "") + name;
      if (!children.has(name)) children.set(name, { path, name, children: new Map(), dir: false });
      const node = children.get(name);
      node.dir ||= index < parts.length - 1 || !!entry.dir;
      if (index === parts.length - 1) node.data = entry;
      children = node.children;
    }
  }
  function list(nodes, depth) {
    const sorted = [...nodes.values()].sort((a,b) => Number(b.dir) - Number(a.dir) || a.name.localeCompare(b.name));
    return `<ul class="file-tree">${sorted.map(n => {
      const open = prefs.folds.get(n.path) ?? (depth < 2);
      const children = !n.dir || !open ? "" : n.children.size ? list(n.children, depth + 1) : `<small class="empty-folder" style="--depth:${depth + 1}">空目录</small>`;
      return `<li>${row(n.path, n.name, n.dir, depth, n.data)}${children}</li>`;
    }).join("")}</ul>`;
  }
  return list(root, 0);
}
function mixedLines(entry) {
  const lines = str => str == null || str === "" ? [] : str.split("\n");
  const left = lines(entry.before), right = lines(entry.after);
  let start = 0, end = 0;
  while (start < left.length && start < right.length && left[start] === right[start]) start++;
  while (end < left.length - start && end < right.length - start && left[left.length-1-end] === right[right.length-1-end]) end++;
  return { common: left.slice(0, start), removed: left.slice(start, left.length - end), added: right.slice(start, right.length - end), tail: end ? left.slice(-end) : [] };
}
function delta(entries) {
  const totals = entries.filter(x => !x.binary && !x.info).map(mixedLines);
  if (!totals.length) return "";
  return `<span class="delta" aria-label="增加与删除的行数"><b>+${totals.reduce((n,x) => n+x.added.length,0)}</b> <b>−${totals.reduce((n,x) => n+x.removed.length,0)}</b></span>`;
}
function renderDiff(key, entry, labels = ["原版本", "新版本"]) {
  if (!entry) return "";
  let body;
  if (entry.info || entry.binary) {
    body = `<p class="review-empty">${esc(entry.info || "二进制文件，可查看路径和状态。")}</p>`;
  } else {
    const prefs = viewPrefs(key), part = mixedLines(entry);
    const line = (prefix, str, cls) => `<div class="diff-line ${cls}"><span aria-hidden="true">${prefix}</span><code>${esc(str)}</code></div>`;
    const same = rows => rows.map(s => line(" ",s,"")).join("");
    const minus = part.removed.map(s => line("−",s,"removed")).join("");
    const plus = part.added.map(s => line("+",s,"added")).join("");
    const version = (title, rows) => `<section class="diff-side"><h4>${esc(title)}</h4>${rows || '<small>无此文件</small>'}</section>`;
    const control = m => reviewButton("review-diff", m === "split" ? "并排" : "统一", key, m, {attr:`aria-pressed="${prefs.diff === m}"`});
    const base = entry.base !== undefined ? `<details class="diff-base"><summary>共同基线</summary><pre>${esc(entry.base)}</pre></details>` : "";
    body = `${base}<div class="diff-modes"><small>${esc(labels.join(" → "))}</small>${control("unified")}${control("split")}</div>${prefs.diff === "split" ? `<div class="split-diff">${version(labels[0],same(part.common)+minus+same(part.tail))}${version(labels[1],same(part.common)+plus+same(part.tail))}</div>` : `<div class="patch">${same(part.common)}${minus}${plus}${same(part.tail)}</div>`}`;
  }
  return `<section class="diff-preview" aria-label="所选文件的差异"><header>${fileGlyph(entry.path)}<strong>${esc(entry.path)}</strong>${entry.status ? `<small>${esc(changeNames[entry.status])}</small>` : ""}</header>${body}</section>`;
}
function treeToggle(key) {
  const p = viewPrefs(key);
  return reviewButton("review-flat", p.flat ? "切换为目录树" : "切换为路径列表", key, "", {only: true, i: p.flat ? "Folder" : "ListFilter"});
}
function changeBlock(key, entries, title, labels, options = {}) {
  const p = viewPrefs(key);
  if (options.autoSelect && !entries.some(e => e.path === p.selected)) p.selected = entries[0]?.path || "";
  return `<div class="review-section"><div class="review-heading"><strong>${esc(title)}</strong><small>${entries.length}</small><span class="spacer"></span>${delta(entries)}${treeToggle(key)}${options.actions || ""}</div>${pathTree(key, entries, options.empty || "没有符合条件的文件。", p.flat)}${renderDiff(key, entries.find(e => e.path === p.selected), labels)}</div>`;
}
function checkoutInspector(s, w) {
  const c = workContext(s), key = c.key + "/" + ui.tool, p = viewPrefs(key);
  const scope = `<div class="review-scope"><strong>${esc(ui.tool === "files" ? "工作区文件" : "工作区变更")}</strong><code title="${esc(c.root)}">${esc(c.root)}</code></div>`;
  if (ui.tool === "files") {
    const entries = workFiles(c), picked = entries.find(e => e.path === p.selected && !e.dir);
    const preview = picked ? `<section class="diff-preview"><header>${fileGlyph(picked.path)}<strong>${esc(picked.path)}</strong></header><pre class="read-file">${esc(picked.binary ? "二进制文件，无法显示文本预览。" : picked.text)}</pre></section>` : "";
    return `<section class="page-scroll review-inspector">${scope}${pathTree(key, entries, "此示例目录为空。")}${preview}</section>`;
  }
  if (!w.branch) return `<section class="page-scroll review-inspector">${scope}<p>此目录未关联 Git 仓库。</p></section>`;
  return `<section class="page-scroll review-inspector">${scope}<div class="source-branch">${icon("GitBranch")}<strong>${esc(w.branch)}</strong></div>${changeBlock(key,workChanges(c),"未提交变更",["HEAD","工作树"],{empty:"工作树干净，没有未提交的变更。",actions:btn("review-graph","打开图谱",{i:"GitBranch",cls:"outlined"})})}</section>`;
}
function vaultPage() {
  const c = vaultExample, p = viewPrefs(c.key), group = p.group, entries = vaultChanges(group);
  const groups = [["push","待推送",2],["pull","待拉取",2],["skip","已跳过",1],["conflict","冲突示例",1]];
  const title = groups.find(x => x[0] === group)[1];
  const labels = group === "pull" ? ["共同基线","远端"] : group === "conflict" ? ["本地","远端"] : ["本地 HEAD","待同步文件"];
  return head("版本管理", "Vault 同步对比", `${icon("Folder")}<b>${esc(c.title)}</b><code>${esc(c.root)}</code>`,btn("review-back","返回 Home CLI",{i:"ArrowLeft",cls:"outlined"})) +
    `<section class="review-stage"><div class="vault-source"><div>${icon("GitBranch")} <strong>main</strong> <span class="muted">↔ origin/main</span></div><div class="vault-ahead">本地领先 1 · 远端领先 1</div>${btn("review-graph","打开图谱",{i:"GitBranch",cls:"outlined"})}</div><div class="vault-review"><nav class="group-tabs" aria-label="同步预览范围">${groups.map(([id,l,n])=>reviewButton("review-group",`${l} · ${n}`,c.key,id,{attr:`aria-pressed="${id === group}"`})).join("")}</nav>${changeBlock(c.key + "/" + group,entries,title,labels,{autoSelect:true})}</div></section>`;
}

function notesExamplePage() {
  const key = vaultExample.key + "/notes", prefs = viewPrefs(key);
  const files = [
    { path: "README.md", text: "# 研究笔记" },
    { path: "notes/agenda.md", text: "# 议程\\n周三 10:00" },
    { path: "notes/plan.md", text: "# 计划\\n完成第一轮评审" },
    { path: "notes/review.md", text: "# 评审\\n待讨论" },
    { path: "assets/cover.png", binary: true },
    { path: "index.md", text: "# 索引\\n- [[notes/plan]]" },
  ];
  const selected = files.find(e => e.path === prefs.selected) || files[0];
  prefs.selected = selected.path;
  return head("笔记", "Vault 文件", `${icon("Folder")}<strong>研究笔记</strong><code>/vaults/research</code>`, btn("review-back","返回 Home CLI",{i:"ArrowLeft",cls:"outlined"})) +
    `<section class="review-stage notes-sample"><nav aria-label="Vault 文件树">${pathTree(key,files,"目录为空。")}</nav><section class="diff-preview"><header>${fileGlyph(selected.path)}<strong>${esc(selected.path)}</strong></header><pre class="read-file">${esc(selected.text || "图片文件 · cover.png")}</pre></section></section>`;
}
