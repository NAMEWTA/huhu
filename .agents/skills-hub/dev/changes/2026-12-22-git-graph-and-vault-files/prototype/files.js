"use strict";
const samples = [
  ".agents/skills/自建/SKILL.md",
  ".agents/skills/huhu-guide/SKILL.md",
  "潮汐观测.md",
  "样本清单.md",
  "现场/日志.tmp",
  "现场/读数.csv",
  "附件/海岸.jpg",
  "附件/样点 02.png",
  "附件/样点 03.png",
  "附件/样点 04.png",
  "附件/样点 05.png",
  "刷新目录.cmd",
];
const fileTags = ["工作", "参考", "工作", "学习", "学习", "参考", "工作", "学习", "工作", "参考", "工作", "参考"];
const basename = (p) => p.split("/").at(-1);
function fileData() {
  return {
    file: 2,
    selection: [2],
    filter: "",
    fold: [],
    rules: "",
    draft: "",
    show: false,
    tag: "",
    history: false,
    noteDiff: null,
    texts: [
      "# 自建技能\n\n打开本地资料，按主题整理索引。",
      "# HUHU 使用指引\n\n随库维护的技能。",
      "# 潮汐观测\n\n记录时间为 19:00\n潮位下降时记录照片。\n\n第二天复查同一处样点。",
      "# 样本清单\n\n海水样本 8 份。",
      "临时观测笔记",
      "地点,时间\n沙滩,19:00",
    ],
    wideTree: true,
  };
}
function rulesFor(text) {
  return makeIgnore({ ignorecase: false }).add(text.split("\n"));
}
function ruleError(text) {
  if (new TextEncoder().encode(text).length > 65536) return "规则总长超过 64 KiB";
  const i = text.split("\n").findIndex((l) => l.length > 1024 || /\0|(^|\/)\.\.(\/|$)|^!?[a-z]:/i.test(l));
  return i < 0 ? "" : `第 ${i + 1} 行含越界路径、盘符或超长内容`;
}
function visibleIds(s) {
  const ig = rulesFor(s.rules);
  return samples
    .map((_, i) => i)
    .filter(
      (i) =>
        (s.show || !ig.ignores(samples[i])) &&
        (!s.tag || fileTags[i] === s.tag) &&
        samples[i].toLowerCase().includes(s.filter.toLowerCase()),
    );
}
function treeHtml() {
  const s = state,
    ids = visibleIds(s),
    seen = new Set(),
    rows = [];
  for (const j of ids) {
    const path = samples[j],
      bits = path.split("/");
    let folded = false;
    for (let depth = 0; depth < bits.length - 1; depth++) {
      const dir = bits.slice(0, depth + 1).join("/");
      folded = s.fold.includes(dir);
      if (!seen.has(dir))
        rows.push(
          btn(
            "folder:" + dir,
            `${icon(folded ? "ChevronRight" : "ChevronDown")}${icon(folded ? "Folder" : "FolderOpen")}<b class="trim fill">${bits[depth]}</b><small>${ids.filter((i) => samples[i].startsWith(dir + "/")).length}</small>`,
            "",
            "row",
            `style="--indent:${depth}" aria-expanded="${!folded}"`,
          ),
        );
      seen.add(dir);
      if (folded) break;
    }
    if (!folded)
      rows.push(
        `<div class="fileRow ${on(s.selection.includes(j))}">${btn("file:" + j, `<span class="fill trim">${basename(path)}</span>`, j >= 6 && j < 11 ? "FileImage" : "FileText", "row fill", `title="${path}" data-file="${j}" style="--indent:${bits.length - 1}" aria-pressed="${s.selection.includes(j)}"`)}${tool("treeMenu:" + j, "操作 " + basename(path), "Ellipsis")}</div>`,
      );
  }
  return rows.join("") || '<p class="pad">没有匹配的文件</p>';
}
function notePane() {
  const s = state,
    i = s.file;
  const text = s.texts[i] ?? "";
  const name = basename(samples[i]);
  if (i === 11)
    return `<section class="center"><div class="stack"><div>${icon("FileCode")}</div><h2>${name}</h2><p>CMD 文件　340 B　12 月 21 日</p><small>此类型不在应用内执行。</small>${locateButton(i)}</div></section>`;
  if (s.noteDiff) return diffView(s.noteDiff);
  return `<div class="line strip"><strong class="fill trim">${name}</strong>${i === 1 ? "<small>随库维护 · 只读</small>" : btn("saveText", "保存", "Check", "", locked())}${btn("hist", "版本历史", "History", on(s.history))}</div>
    <textarea id="note" aria-label="文稿" ${!canWrite() || i === 1 ? "readonly" : ""}>${esc(text)}</textarea>
    ${s.fromTask ? btn("go:tasks", "返回任务", "ArrowLeft") : ""}`;
}
function filesView() {
  const s = state;
  const history = `<aside class="inspect stack"><div class="line"><h2 class="fill">文档详情</h2>${tool("hist", "关闭历史", "X")}</div>
    <b class="trim">${esc(basename(samples[s.file]))}</b><h3>Git 提交</h3>
    ${
      s.demo === "none"
        ? "<small>此库尚未初始化 Git</small>"
        : s.commits
            .filter((c) => c.files.includes(basename(samples[s.file])))
            .map((c) =>
              btn(
                "compare:" + c.id,
                `<span class="trim">${esc(c.msg)}</span><small>${c.id.slice(0, 7)}</small>`,
                "GitCommitHorizontal",
                "row",
              ),
            )
            .join("") || "<small>还没有项目提交</small>"
    }
    <hr><h3>HUHU 保存版本</h3>${btn("compare:save", "12 月 20 日 · 初稿", "History", "row")}</aside>`;
  return `<div class="line strip"><h1>知识库</h1>${btn("toggleTree", "文件", "Folder", on(s.wideTree))}${btn("rules", "显示规则", "Settings")}<span class="fill"></span><small>已选 ${s.selection.length} 项</small></div>
  <div class="split files ${s.wideTree ? "treeshown" : ""} ${s.history ? "hasHist" : ""} ${s.noteDiff ? "showdiff" : ""}">
    ${
      s.wideTree
        ? `<section class="tree stack"><div class="line"><h3 class="fill">文件资源管理器</h3>${tool("fold", "全部折叠", "ChevronsDownUp")}${tool("locate", "定位当前文件", "LocateFixed")}</div>
    <input id="filter" aria-label="筛选路径" placeholder="筛选名称、路径…" value="${esc(s.filter)}">
    ${s.rules ? btn("show", s.show ? "重新隐藏" : "显示隐藏项", s.show ? "EyeOff" : "Eye") : ""}
    <div class="treebody">${treeHtml()}</div>
    <div class="line">${btn("tags", s.tag ? "标签列表 · " + s.tag : "标签列表", "ListFilter", "", 'aria-expanded="false"')}${s.tag ? tool("tag:", "清除标签", "X") : ""}${btn("file:6", "图库", "Image")}</div></section>`
        : ""
    }
    <section class="canvas">${notePane()}</section>${s.history ? history : ""}
  </div>`;
}
const locateButton = (i) =>
  state.host === "desktop"
    ? btn("locateFile:" + i, "在系统文件管理器中显示", "FolderSearch")
    : btn("relOne:" + i, "复制相对路径", "Copy");
function treeMenu(b) {
  const i = Number(b.dataset.file ?? b.dataset.act.split(":")[1]),
    s = state;
  if (!s.selection.includes(i)) s.selection = [i];
  s.menuSet = visibleIds(s).filter((j) => s.selection.includes(j));
  $("#page .strip small").textContent = "已选 " + s.menuSet.length + " 项";
  const title = basename(samples[i]);
  document.querySelectorAll("[data-file]").forEach((el) => {
    const yes = s.selection.includes(+el.dataset.file);
    el.closest(".fileRow").classList.toggle("selected", yes);
    el.setAttribute("aria-pressed", yes);
  });
  floatAt(
    b,
    `<small>已选 ${s.menuSet.length} 项</small>${btn("clip:rel", "复制相对路径", "Copy")}${s.host === "desktop" ? btn("clip:full", "复制完整路径", "Copy") + locateButton(i) : ""}<small class="trim">当前项 · ${title}</small>${btn("hideFile:" + i, "隐藏这个文件", "EyeOff", "", locked())}`,
    "文件操作",
  );
}
function clip(ids, absolute = false) {
  const str = ids.map((j) => (absolute ? "D:\\示例库\\" + samples[j].replaceAll("/", "\\") : samples[j])).join("\n");
  modal("模拟剪贴板 · " + ids.length + " 项", `<pre class="pad">${esc(str)}</pre>`);
}
function showPhoto(i) {
  const name = basename(samples[i]);
  modal(
    name,
    `<section class="photo"><div class="imageArea">${failure() ? problem() : `<img src="jungle-coast.jpg" alt="示例海岸">`}</div>
    <aside class="stack pad"><div class="line">${btn("zoom", "查看原图", "ZoomIn")}${btn("close", "返回目录", "ArrowLeft")}</div>
    <details open><summary>文件信息</summary><dl><dt>文件名</dt><dd>${name}</dd><dt>图像尺寸</dt><dd id="pixels">读取中</dd><dt>大小</dt><dd>186 KiB</dd><dt>位置</dt><dd>${samples[i]}</dd><dt>修改</dt><dd>12 月 22 日 14:28</dd></dl><p>海岸调查的取景位置</p></details>
    ${btn("openNote", "引用 · 潮汐观测.md", "FileText")}${locateButton(i)}${state.host === "desktop" ? btn("external", "用系统应用打开", "ExternalLink") : ""}</aside></section>`,
    "viewer",
    "file:" + i,
  );
  const im = $(".imageArea img");
  if (im) {
    const pixels = $("#pixels");
    const load = () => (pixels.textContent = im.naturalWidth + " × " + im.naturalHeight + " px");
    im.onload = load;
    if (im.complete) load();
  }
  if (innerWidth < 680) $(".photo details").open = false;
}
function openNote(i) {
  const s = state;
  if (dlg.open) dlg.close();
  s.page = "files";
  s.history = false;
  s.noteDiff = null;
  s.selection = [i];
  s.file = i;
  if (innerWidth <= 820) s.wideTree = false;
  render();
}
function fileAction(k, id, arg, b, e) {
  const s = state,
    i = Number(id);
  switch (k) {
    case "file":
      if (e.shiftKey || e.ctrlKey || e.metaKey) {
        const ids = visibleIds(s),
          first = ids.indexOf(s.selection[0]),
          last = ids.indexOf(i);
        if (e.shiftKey && first >= 0) s.selection = ids.slice(Math.min(first, last), Math.max(first, last) + 1);
        else s.selection = s.selection.includes(i) ? s.selection.filter((j) => j !== i) : [...s.selection, i];
        break;
      }
      if (i >= 6 && i < 11) {
        s.selection = [i];
        render();
        showPhoto(i);
        return true;
      }
      openNote(i);
      return true;
    case "openNote":
      openNote(2);
      return true;
    case "folder":
      s.fold = s.fold.includes(id) ? s.fold.filter((d) => d !== id) : [...s.fold, id];
      break;
    case "fold":
      s.fold = [".agents", "现场", "附件"];
      break;
    case "locate":
      s.selection = [s.file];
      s.fold = [];
      s.filter = "";
      s.tag = "";
      s.show = true;
      render();
      $('[data-file="' + s.file + '"]')?.scrollIntoView({ block: "center" });
      return true;
    case "saveText":
      s.savedText = s.texts[s.file];
      toast("已保存到演练内存");
      break;
    case "toggleTree":
      s.wideTree = !s.wideTree;
      break;
    case "hist":
      s.history = !s.history;
      s.noteDiff = null;
      if (!s.history && innerWidth <= 820) s.wideTree = false;
      break;
    case "compare": {
      const old = id === "save" ? "12:00" : "16:30";
      const original =
        s.file === 2
          ? ["# 潮汐观测", "", "记录时间为 " + old, "潮位下降时记录照片。"]
          : ["初稿 · " + basename(samples[s.file])];
      const current = s.texts[s.file].split("\n"),
        lines = [];
      for (let j = 0; j < Math.max(original.length, current.length); j++) {
        if (original[j] === current[j]) lines.push([" ", current[j]]);
        else {
          if (j < original.length) lines.push(["−", original[j]]);
          if (j < current.length) lines.push(["+", current[j]]);
        }
      }
      s.noteDiff = {
        name: basename(samples[s.file]),
        base: id === "save" ? "初稿" : id.slice(0, 7),
        to: "当前文稿（含编辑）",
        note: true,
        ref: id,
        lines,
      };
      break;
    }
    case "tags":
      floatAt(
        b,
        ["", "学习", "参考", "工作"].map((t) => btn("tag:" + t, t || "全部标签", "Hash", on(s.tag === t))).join(""),
        "标签列表",
        "tags",
      );
      return true;
    case "tag":
      s.tag = id;
      hide(true);
      break;
    case "show":
      s.show = !s.show;
      break;
    case "rules":
      s.page = "settings";
      s.settings = "rules";
      s.draft = s.rules;
      break;
    case "hideFile":
      s.rules = [s.rules, "/" + samples[i]].filter(Boolean).join("\n");
      s.draft = s.rules;
      s.show = false;
      break;
    case "treeMenu":
      treeMenu(b);
      return true;
    case "clip":
      clip(s.menuSet, id === "full");
      return true;
    case "relOne":
      clip([i]);
      return true;
    case "locateFile":
      hide();
      toast("模拟定位 · " + samples[i]);
      return true;
    case "external":
      toast("模拟用系统应用打开图片");
      return true;
    case "zoom":
      b.lastChild.textContent = $(".imageArea").classList.toggle("original") ? "适应窗口" : "查看原图";
      return true;
    default:
      return false;
  }
  render();
  return true;
}
document.addEventListener("contextmenu", (e) => {
  const el = e.target.closest("[data-file]");
  if (el) {
    e.preventDefault();
    treeMenu(el);
  }
});
document.addEventListener("input", (e) => {
  if (e.target.id === "note") state.texts[state.file] = e.target.value;
  if (e.target.id === "filter") {
    state.filter = e.target.value;
    $(".treebody").innerHTML = treeHtml();
  }
});
