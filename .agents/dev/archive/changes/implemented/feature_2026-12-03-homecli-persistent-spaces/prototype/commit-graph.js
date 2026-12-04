"use strict";

// Adapted from stablyai/orca dc9745f, git-history-graph and git-history-graph-svg.
// Each frontier entry is a parent still to be visited in topological order.
function graphRows(rows, history) {
  const colors = new Map();
  for (const [ref,id] of Object.entries(history.refs)) {
    if (ref.startsWith("origin/")) colors.set(id, 1);
    else if (id === history.head) colors.set(id, 0);
  }
  let frontier = [], nextColor = 2;
  return rows.map(row => {
    const [id, parents] = row, incoming = frontier, outgoing = [];
    const first = incoming.findIndex(n => n.id === id);
    const lane = first < 0 ? incoming.length : first;
    let inherited = false;
    for (const n of incoming) {
      if (n.id !== id) outgoing.push(n);
      else if (!inherited && parents.length) {
        outgoing.push({id:parents[0], color:colors.get(id) ?? n.color});
        inherited = true;
      }
    }
    for (let i = inherited ? 1 : 0; i < parents.length; i++) {
      const color = colors.get(i ? parents[i] : id) ?? (nextColor++ % 5);
      outgoing.push({id:parents[i], color});
    }
    const color = parents.length ? (outgoing[lane]?.color ?? incoming[lane]?.color ?? 0) : (incoming[lane]?.color ?? colors.get(id) ?? 0);
    frontier = outgoing;
    return {row, incoming, outgoing, lane, first, color, head:id === history.head};
  });
}
function laneSvg({row, incoming, outgoing, lane, first, color, head}) {
  const [id, parents] = row, x = i => (i + 1) * 11, cx = x(lane), paths = [];
  function stroke(d, c) { paths.push(`<path d="${d}" fill="none" stroke="var(--lane-${c})" stroke-linecap="round"/>`); }
  let out = 0;
  incoming.forEach((n,i) => {
    if (n.id === id) {
      if (i !== lane) stroke(`M ${x(i)} 0 A 11 11 0 0 1 ${x(i)-11} 12 H ${cx}`,n.color);
      else if (parents.length) out++;
    } else if (out < outgoing.length && n.id === outgoing[out].id) {
      stroke(i === out ? `M ${x(i)} 0 V 24` : `M ${x(i)} 0 V 6 A 5 5 0 0 1 ${x(i)-5} 12 H ${x(out)+5} A 5 5 0 0 0 ${x(out)} 17 V 24`, n.color);
      out++;
    }
  });
  parents.slice(1).forEach(parent => {
    const i = outgoing.findIndex(n => n.id === parent);
    if (i >= 0) stroke(`M ${x(i)-11} 12 A 11 11 0 0 1 ${x(i)} 24 M ${x(i)-11} 12 H ${cx}`,outgoing[i].color);
  });
  if (first >= 0) stroke(`M ${cx} 0 V 12`,incoming[first].color);
  if (parents.length) stroke(`M ${cx} 12 V 24`,color);
  const circle = (r, fill, extra = "") => `<circle cx="${cx}" cy="12" r="${r}" fill="${fill}" ${extra}/>`;
  const ink = `var(--lane-${color})`;
  const node = head ? circle(6.5,ink,'stroke="var(--panel)" stroke-width="1.5"') + circle(1.5,"var(--panel)") :
    parents.length > 1 ? circle(4.5,ink) + circle(2,"var(--panel)") : circle(3.5,ink);
  const width = 11 * (Math.max(incoming.length, outgoing.length, 1) + 1);
  return `<svg width="${width}" height="24" viewBox="0 0 ${width} 24" aria-hidden="true">${paths.join("")}${node}</svg>`;
}
function refRows(history, filter) {
  if (filter === "*") return history.rows;
  const tip = filter === "@head" ? history.head : history.refs[filter];
  const reachable = new Set([tip]);
  return history.rows.filter(([id, parents]) => {
    if (!reachable.has(id)) return false;
    parents.forEach(parent => reachable.add(parent));
    return true;
  });
}
function refPill(ref, isCurrent) {
  const cls = isCurrent ? "head-ref" : ref.startsWith("origin/") ? "remote-ref" : "other-ref";
  return `<span class="ref-pill ${cls}" title="${esc(ref)}">${isCurrent ? "HEAD · " : ""}${esc(ref)}</span>`;
}
function graphPage(c) {
  const h = historyExample(c), key = c.key + "/graph", p = viewPrefs(key);
  const rows = refRows(h, p.ref), selected = rows.find(r => r[0] === p.commit) || rows.find(r => r[0] === h.head) || rows[0];
  p.commit = selected?.[0] || "";
  const branch = Object.keys(h.refs).find(r => h.refs[r] === h.head);
  const filter = [["*","全部分支"],["@head","当前分支"],...Object.keys(h.refs).map(ref => [ref,ref])];
  const graph = graphRows(rows,h).map(model => {
    const [id,parents,subject,author,date] = model.row;
    const refs = Object.entries(h.refs).filter(([,sha])=>sha === id).map(([r])=>refPill(r,r === branch)).join("");
    return `<tr data-commit="${id}" ${selected?.[0] === id ? 'class="picked"' : ""}>
      <td><div class="ref-list">${refs}</div></td><td class="lane-cell">${laneSvg(model)}</td>
      <td>${reviewButton("review-commit",subject,key,id,{cls:"commit-subject",attr:`aria-pressed="${selected?.[0] === id}" title="${esc(subject)}"`})}</td>
      <td>${esc(author)}</td><td><time>${esc(date)}</time></td></tr>`;
  }).join("");
  const details = selected ? commitDetails(c,key,h,selected) : "<p>当前范围没有提交。</p>";
  const location = `${icon("Folder")}<strong>${esc(c.title)}</strong><code>${esc(c.root)}</code>${icon("GitBranch")}<span>${esc(c.branch)}</span>`;
  const heading = head(c.vault ? "版本管理 / Vault 同步对比" : "Home CLI / 工作区变更","Git 提交图谱",location,btn("review-back",c.vault ? "返回同步对比" : "返回工作区变更",{i:"ArrowLeft",cls:"outlined"}),c.vault ? null : scopeHost());
  return heading + `<section class="graph-stage"><div class="graph-toolbar"><label>${icon("ListFilter")}<span>范围</span><select id="graph-ref" data-project="${esc(key)}">${filter.map(([id,name])=>`<option value="${esc(id)}" ${p.ref===id ? "selected" : ""}>${esc(name)}</option>`).join("")}</select></label><small>${rows.length} 个提交</small><span class="spacer"></span>${reviewButton("review-refresh","刷新提交",key,"",{only:true,i:"RotateCcw"})}</div>
    <div class="graph-layout"><div class="graph-list"><table class="commit-table" style="--graph-width:${p.width || 132}px" aria-label="Git 提交历史"><colgroup><col class="ref-col"><col class="lane-col"><col><col class="author-col"><col class="date-col"></colgroup><thead><tr><th scope="col">分支 / 标签</th><th scope="col" class="lane-title">图谱<span class="graph-resize" role="separator" tabindex="0" aria-label="调整图谱列宽" aria-orientation="vertical" aria-valuemin="44" aria-valuemax="220" aria-valuenow="${p.width || 132}" data-key="${esc(key)}"></span></th><th scope="col">提交说明</th><th scope="col">作者</th><th scope="col">日期</th></tr></thead><tbody>${graph}</tbody></table></div><aside class="graph-details" aria-label="所选提交详情">${details}</aside></div></section>`;
}
function commitDetails(c,key,history,row) {
  const [id,parents,subject,author,date,files] = row;
  return `<div class="commit-details"><h2>${esc(subject)}</h2><p>${esc(author)} · 2026-${esc(date)}</p><dl><dt>提交</dt><dd><code>${id}</code></dd><dt>父提交</dt><dd>${parents.length ? parents.map(sha=>reviewButton("review-parent",sha,key,sha,{cls:"parent-ref"})).join(" ") : "初始提交"}</dd></dl></div>${changeBlock(key + "/" + id,files,"文件",[parents[0] || "空树",id],{autoSelect:true})}`;
}
function resizeGraph(separator,width) {
  const p = viewPrefs(separator.dataset.key);
  p.width = Math.max(44,Math.min(220,Math.round(width)));
  separator.closest("table").style.setProperty("--graph-width", p.width + "px");
  separator.setAttribute("aria-valuenow",p.width);
}
document.addEventListener("pointerdown", e => {
  const bar = e.target.closest(".graph-resize");
  if (!bar || e.button !== 0) return;
  const origin = e.clientX, start = Number(bar.getAttribute("aria-valuenow"));
  bar.setPointerCapture(e.pointerId);
  const move = event => resizeGraph(bar,start + event.clientX - origin);
  const finishResize = () => bar.removeEventListener("pointermove",move);
  bar.addEventListener("pointermove",move);
  bar.addEventListener("lostpointercapture",finishResize,{once:true});
});
document.addEventListener("dblclick", e => {
  const bar = e.target.closest(".graph-resize");
  if (bar) resizeGraph(bar,132);
});
document.addEventListener("keydown", e => {
  const bar = e.target.closest(".graph-resize");
  const key = e.key;
  if (!bar || !["ArrowLeft","ArrowRight","Home","End"].includes(key)) return;
  e.preventDefault();
  resizeGraph(bar,key === "Home" ? 132 : key === "End" ? 220 : Number(bar.getAttribute("aria-valuenow")) + (key === "ArrowLeft" ? -11 : 11));
});
