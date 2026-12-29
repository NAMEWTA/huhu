"use strict";
const $ = (id) => document.getElementById(id);
const P = {
  tools:
    '<path d="M14 6a5 5 0 0 0-6 6L3 17a3 3 0 0 0 4 4l5-5a5 5 0 0 0 6-6l-3 3-4-4z" transform="translate(2 -2)"/><path d="m7 16-1 1"/>',
  scan: '<path d="M8 3H4v5m12-5h4v5m0 8v5h-4m-8 0H4v-5M2 12h20M8 8h8M8 16h5"/>',
  menu: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M9 3v18"/>',
  collapse: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M9 3v18m7-12-3 3 3 3"/>',
  openBook: '<path d="M12 7c-2-2-6-2-10-2v14c4 0 8 0 10 2 2-2 6-2 10-2V5c-4 0-8 0-10 2v14"/>',
  receipt: '<path d="M5 3v18l3-2 4 2 4-2 3 2V3l-3 2-4-2-4 2zM9 10h6m-6 4h4"/>',
  save: '<path d="M4 3h12l5 5v12H3V3zm3 0v6h9V3M7 20v-7h10v7"/>',
  moon: '<path d="M20 14A9 9 0 0 1 10 3a9 9 0 1 0 10 11Z"/>',
  folder: '<path d="M3 6h7l2 2h9v11H3z"/>',
  book: '<path d="M5 4h13a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2zM8 4v16M11 9h6m-6 4h6"/>',
  home: '<path d="m3 11 9-8 9 8v9h-7v-5h-4v5H3z"/>',
  notes: '<path d="M6 3h11l3 3v15H6zM9 9h8m-8 4h8m-8 4h5"/>',
  tasks: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="m8 12 3 3 5-6"/>',
  wallet: '<rect x="3" y="6" width="18" height="14" rx="3"/><path d="M16 11h5v5h-5zM5 6l13-3"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
  terminal: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="m6 9 4 3-4 3m7 0h4"/>',
  git: '<circle cx="6" cy="4" r="2"/><circle cx="6" cy="20" r="2"/><circle cx="18" cy="7" r="2"/><path d="M6 6v12m0-3c8 0 12-2 12-6"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/>',
  settings:
    '<circle cx="12" cy="12" r="3"/><path d="M12 2v4m0 12v4M2 12h4m12 0h4M5 5l3 3m8 8 3 3M19 5l-3 3m-8 8-3 3"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l2 2m10 10 2 2m0-14-2 2M7 17l-2 2"/>',
  reset: '<path d="M3 11a9 9 0 1 1 3 7M3 5v6h6"/>',
  list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
  file: '<path d="M5 3h10l4 4v14H5zM15 3v4h4M8 11h8m-8 4h8"/>',
  check: '<path d="m5 12 4 4 10-10"/>',
  chart: '<path d="M4 3v17h17M8 16v-4m5 4V8m5 8V5"/>',
  bank: '<path d="m3 9 9-5 9 5H3zm2 3v6m5-6v6m4-6v6m5-6v6M3 21h18"/>',
  send: '<path d="m3 4 18 8-18 8 3-8zM6 12h15"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  chevron: '<path d="m8 10 4 4 4-4"/>',
  left: '<path d="m15 6-6 6 6 6"/>',
  right: '<path d="m9 6 6 6-6 6"/>',
  search: '<circle cx="10" cy="10" r="6"/><path d="m15 15 5 5"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  upload: '<path d="M12 16V4m-5 5 5-5 5 5M4 16v4h16v-4"/>',
  paperclip: '<path d="m9 15 6-6a3 3 0 1 0-4-4l-8 8a5 5 0 1 0 7 7l8-8"/>',
  link: '<path d="m10 14 4-4M8 16H6a4 4 0 0 1 0-8h4m4 0h4a4 4 0 0 1 0 8h-3"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V4H4v12h4"/>',
  print: '<path d="M7 8V3h10v5M7 17H3V8h18v9h-4M7 14h10v7H7z"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18"/>',
  alert: '<path d="m12 3 10 18H2zM12 10v4m0 3h.01"/>',
};
const I = (k) =>
  '<span class="glyph" aria-hidden="true"><svg viewBox="0 0 24 24">' + (P[k] || P.book) + "</svg></span>";
const badge = (s, c = "") => '<span class="badge ' + c + '">' + enc(s) + "</span>";
const b = (a, t, c = "", ic = "", disabled = false) =>
  '<button type="button" data-a="' +
  a +
  '" class="' +
  c +
  '" ' +
  (disabled ? "disabled" : "") +
  ">" +
  (ic ? I(ic) : "") +
  t +
  "</button>";
const icon = (a, name, ic, c = "ico", disabled = false) =>
  '<button type="button" data-a="' +
  a +
  '" class="' +
  c +
  '" title="' +
  enc(name) +
  '" aria-label="' +
  enc(name) +
  '" ' +
  (disabled ? "disabled" : "") +
  ">" +
  I(ic) +
  "</button>";
const sel = (v, x) => (v === x ? "selected" : "");
const navs = [
  ["work", "月度做账", "list"],
  ["vouchers", "记账凭证", "file"],
  ["ledgers", "账簿与余额", "book"],
  ["reports", "财务报表", "chart"],
  ["closing", "月末结账", "check"],
  ["filing", "申报资料", "send"],
  ["opening", "期初接账", "copy"],
  ["chart", "会计科目", "settings"],
];
const passive = [
  ["home", "首页"],
  ["notes", "知识库"],
  ["tasks", "任务"],
  ["tools", "工具"],
  ["wallet", "个人账本"],
  ["mail", "邮件"],
  ["terminal", "终端"],
  ["git", "版本管理"],
  ["lock", "保险箱"],
];
let dialogAction = null,
  pendingNav = null;
function msg(text, error = false) {
  const n = $("notice");
  n.textContent = text;
  n.dataset.error = String(error);
  clearTimeout(msg.timer);
  msg.timer = setTimeout(() => {
    n.textContent = "";
  }, 2500);
}
function dmsg(t) {
  const el = $("dialog-error");
  if (el) {
    el.textContent = t;
    if (t) el.scrollIntoView({ block: "nearest" });
  }
}
function dialog(title, body, foot, cb) {
  $("notice").textContent = "";
  $("dialog-inner").innerHTML =
    '<div class="dialog-head"><h2 id="dialog-title">' +
    enc(title) +
    "</h2>" +
    icon("dialog-cancel", "关闭", "close") +
    '</div><div class="dialog-body">' +
    body +
    '<div id="dialog-error" class="notice-inline" role="alert"></div></div><div class="dialog-foot">' +
    b("dialog-cancel", "取消", "secondary") +
    (foot ? b("dialog-ok", foot, "primary") : "") +
    "</div>";
  dialogAction = cb || null;
  if (!$("dialog").open) $("dialog").showModal();
  $("dialog").scrollTop = 0;
  const focus = $("dialog").querySelector("[autofocus],input:not([type=file]):not([disabled]),select:not([disabled])");
  (focus && focus.type !== "checkbox" ? focus : $("dialog").querySelector("button")).focus({ preventScroll: true });
}
function closeDialog() {
  if ($("dialog").open) $("dialog").close();
  dialogAction = null;
}
function guard(cb) {
  if (!st.dirty) {
    cb();
    return;
  }
  pendingNav = cb;
  dialog(
    "还有未保存的凭证",
    "<p>当前账套的分录已修改。保存草稿后继续，不会改动其他公司或月份。</p>" + b("discard", "放弃此次编辑", "secondary"),
    "保存草稿并继续",
    () => {
      save(true);
      closeDialog();
      let go = pendingNav;
      pendingNav = null;
      go?.();
    },
  );
}
function head() {
  const bk = B(),
    ds = docs(),
    closed = !!bk.closed[st.month],
    work = st.section === "work";
  const postedCount = ds.filter((d) => d.voucher?.status === "posted").length;
  const checked = ds.filter((d) => d.checked && !d.need).length;
  const unmatched = ds.filter((d) => ["receipt", "payment"].includes(d.kind) && matched(d) !== d.n).length;
  const review = ds.filter((d) => d.voucher?.status === "review").length;
  const title = navs.find(([id]) => id === st.section)[1];
  $("sections").innerHTML = navs
    .map(
      ([id, name, glyph]) =>
        `<button data-a="nav:${id}" ${id === st.section ? 'aria-current="page"' : ""}>
      ${I(glyph)}<span class="ell">${name}</span>
      ${id === "work" && ds.length > postedCount ? '<span class="count">' + (ds.length - postedCount) + "</span>" : ""}
      ${id === "opening" && !bk.ready ? '<span class="flag" aria-label="待接账"></span>' : ""}</button>`,
    )
    .join("");
  $("page-head").innerHTML = `<div class="book-line">
    ${I("openBook")}<button class="secondary book-ctrl" data-a="choose-book" id="side-book" aria-haspopup="dialog" title="切换公司账本 · ${enc(bk.name)}">
      <span class="ell">${enc(bk.name)}</span>${I("chevron")}</button>
    <span class="book-no">账套 ${bk.id}</span>
    ${badge(closed ? "已结账" : bk.ready ? "记账中" : "待接账", closed ? "ok" : bk.ready ? "accent" : "warn")}
    </div><div class="page-actions">
      ${b("manual", "手工录入", "secondary", "plus", closed)}
      ${b("import", "导入资料", "primary", "upload", closed)}
    </div>`;
  $("toolbar").innerHTML = `<div class="period"><h1>${title}</h1>
      <div class="month-control">
        ${icon("prev", "上一个月", "left", "ico", st.month <= bk.start)}
        <input type="month" aria-label="当前会计月份" id="month" min="${bk.start}" max="2026-12" value="${st.month}">
        ${icon("next", "下一个月", "right", "ico", st.month === "2026-12")}
      </div></div>
    <div class="stats"><span>已核实 <b>${checked}/${ds.length}</b></span>
      <span class="${unmatched ? "pending" : ""}">待匹配 <b>${unmatched}</b></span>
      <span>待复核 <b>${review}</b></span><span>已记账 <b>${postedCount}/${ds.length}</b></span>
    </div>
    <div class="row">
    ${!work ? b("nav:work", "月度做账", "secondary", "left") : !bk.ready ? b("nav:opening", "核对上期余额", "secondary", "copy") : b("nav:closing", "检查月末", "secondary", "check")}
    </div>`;
  $("footerbook").textContent = bk.id + "  /  " + st.month;
}
function filtered() {
  let q = st.query.toLowerCase();
  return sortedDocs().filter(
    (d) =>
      (st.filter === "all" ||
        (st.filter === "inv" && invoice(d)) ||
        (st.filter === "bank" && ["receipt", "payment", "fee"].includes(d.kind)) ||
        (st.filter === "other" && d.kind === "memo")) &&
      (st.statusFilter === "all" ||
        (st.statusFilter === "todo" && d.voucher?.status !== "posted") ||
        (st.statusFilter === "unmatched" && ["receipt", "payment"].includes(d.kind) && matched(d) !== d.n) ||
        (st.statusFilter === "review" && d.voucher?.status === "review") ||
        (st.statusFilter === "posted" && d.voucher?.status === "posted") ||
        (st.statusFilter === "need" && (d.need || !d.checked))) &&
      (!q || (d.summary + " " + d.party + " " + d.number + " " + d.date).toLowerCase().includes(q)),
  );
}
function queueRows(rows = filtered()) {
  return (
    rows
      .map((d) => {
        const type = invoice(d) ? "inv" : d.kind === "memo" ? "other" : "bank";
        const [status, tone] = matchState(d),
          [stage] = voucherState(d);
        return `<tr tabindex="0" data-id="${d.id}" data-active="${d.id === st.active}" ${d.id === st.active ? 'aria-current="true"' : ""} aria-label="${enc(d.summary)}，${fm(d.n)} 元，${status}，${stage}">
      <td><label class="hit"><input type="checkbox" aria-label="选择 ${enc(d.summary)}" data-mark="${d.id}" ${st.marked.includes(d.id) ? "checked" : ""}></label></td>
      <td><div class="source-title"><span class="source-kind ${type}" title="${titles[d.kind]}">${I(type === "inv" ? "receipt" : type === "bank" ? "bank" : "file")}</span>
        <strong class="ell" title="${enc(d.summary)}">${enc(d.summary)}</strong></div>
        <div class="source-meta ell" title="${enc(d.party)}">${d.date.slice(5)} · ${enc(d.party)}</div></td>
      <td class="num"><strong>${fm(d.n)}</strong><div class="queue-status">
        <span class="${tone}">${status}</span><span>${stage}</span></div></td></tr>`;
      })
      .join("") ||
    `<tr><td colspan="3" class="empty">${docs().length ? "没有符合条件的资料" + b("clear-filters", "清除筛选", "ghost") : "本月还没有收件"}</td></tr>`
  );
}
function queue() {
  const rows = filtered();
  return `<aside class="queue-pane" aria-label="原始资料工作池">
    <div class="pane-title"><h2>本月资料 <span class="count">${docs().length}</span></h2>
      <span class="muted" id="result-count" role="status">${rows.length === docs().length ? "" : "筛选出 " + rows.length + " 项"}</span>
    </div>
    <div class="filters" role="group" aria-label="资料类型"><i aria-hidden="true"></i>
    ${[
      ["all", "全部"],
      ["inv", "发票"],
      ["bank", "银行流水"],
      ["other", "其他"],
    ]
      .map(([x, t]) => `<button data-a="filter:${x}" aria-pressed="${st.filter === x}">${t}</button>`)
      .join("")}
    </div>
    <div class="list-search"><label>${I("search")}<input type="search" id="q" aria-label="检索本月资料" placeholder="搜摘要、往来单位、单号" value="${enc(st.query)}"></label>
      <select id="status-filter" aria-label="按处理状态筛选">
        ${[
          ["all", "所有状态"],
          ["todo", "待记账"],
          ["need", "待补资料"],
          ["unmatched", "待匹配"],
          ["review", "待复核"],
          ["posted", "已记账"],
        ]
          .map(([k, name]) => `<option value="${k}" ${sel(st.statusFilter, k)}>${name}</option>`)
          .join("")}
      </select>
    </div>
    <div class="listbox" tabindex="0" role="region" aria-label="本月资料清单"><table class="hu-table queue-table"><thead><tr>
      <th scope="col"><label class="hit" title="全选筛选结果"><input id="mark-all" type="checkbox" aria-label="全选筛选结果"></label></th>
      <th scope="col">摘要 / 往来单位</th><th scope="col" class="num">金额（元） / 状态</th></tr></thead>
      <tbody id="queue-rows">${queueRows(rows)}</tbody></table></div>
    <div class="queue-foot"><span id="picked"></span><div class="row">
    ${b("batch-check", "批量核实", "ghost", "check") + b("batch-need", "标待补", "ghost") + b("batch-draft", "制草稿", "secondary")}</div></div></aside>`;
}
function refreshMarked(rows = filtered()) {
  const count = rows.filter((d) => st.marked.includes(d.id)).length;
  const all = $("mark-all");
  all.checked = count > 0 && count === rows.length;
  all.indeterminate = count > 0 && count < rows.length;
  all.disabled = !rows.length;
  $("picked").textContent = `选中 ${st.marked.length} 项`;
  document
    .querySelectorAll(".queue-foot button")
    .forEach((btn) => (btn.disabled = !st.marked.length || !!B().closed[st.month]));
}
function refreshQueue() {
  if (!st.dirty) st.pane = $("work").dataset.pane = "list";
  const rows = filtered(),
    count = rows.length;
  const visible = new Set(rows.map((d) => d.id));
  const kept = st.marked.filter((id) => visible.has(id));
  if (kept.length !== st.marked.length) msg("已取消勾选筛选范围外的 " + (st.marked.length - kept.length) + " 项资料。");
  st.marked = kept;
  if (!st.dirty && !rows.some((d) => d.id === st.active)) st.active = rows[0]?.id ?? null;
  $("queue-rows").innerHTML = queueRows(rows);
  $("result-count").textContent = count === docs().length ? "" : "筛选出 " + count + " 项";
  refreshMarked(rows);
  if (!st.dirty) {
    document.querySelector(".detail-pane").outerHTML = detail();
    updateSum();
  }
  updateStepper();
  motion.sync();
}
function paper(d) {
  const bill = invoice(d),
    memo = d.kind === "memo",
    incoming = d.kind === "receipt",
    sale = d.kind === "sale";
  const title = bill ? "电子发票" : memo ? "业务确认单" : "银行电子回单";
  const pair = (name, value) => `<div><dt>${name}</dt><dd>${enc(value)}</dd></div>`;
  const payer = bill ? (sale ? d.party : B().name) : incoming ? d.party : B().name;
  const payee = bill ? (sale ? B().name : d.party) : incoming ? B().name : d.party;
  return `<article class="proof ${bill ? "bill" : memo ? "memo" : "bank"}" aria-label="${title}合成预览">
    <header><strong>${I(bill ? "receipt" : memo ? "file" : "bank")}${title}</strong><span>${titles[d.kind]} · 合成</span></header>
    <dl>
      ${memo ? pair("往来单位", d.party) : pair(bill ? "购买方" : "付款方", payer)}
      ${pair(bill ? "发票号码" : memo ? "单据编号" : "流水号", d.number)}
      ${memo ? pair("摘要", d.summary) : pair(bill ? "销售方" : "收款方", payee)}
      ${pair(bill ? "开票日期" : "业务日期", d.date)}
      ${d.net != null ? pair("不含税额", fm(d.net)) + pair("税额", fm(d.tax)) : ""}
    </dl>
    <footer><span>${bill ? "价税合计" : memo ? "金额" : incoming ? "收入金额" : "支出金额"}</span><strong>¥ ${fm(d.n)}</strong></footer></article>`;
}
function proof(d) {
  const [status, tone] = matchState(d),
    bill = invoice(d),
    bank = ["receipt", "payment"].includes(d.kind);
  const locked = d.voucher?.status === "posted" || !!B().closed[st.month],
    verified = d.checked && !d.need;
  const match = bill
    ? `已关联 <b>${fm(allocated(d))}</b> · 未分配 ${fm(d.n - allocated(d))}`
    : bank
      ? `已分配 <b>${fm(matched(d))}</b> / ${fm(d.n)}`
      : "无需核销往来";
  const applied = d.alloc
    .map(
      (a) =>
        `<span>${enc([...B().docs, ...sourceDetails()].find((x) => x.id === a.id)?.summary || a.id)} ${fm(a.n)}</span>`,
    )
    .join("");
  return `<section class="evidence" aria-label="资料与核对">
    ${paper(d)}
    <div class="proof-tools">
      <div class="row wrap"><h3>原始资料</h3>
        ${verified ? '<span class="verified">' + I("check") + "已核实</span>" : ""}
        <span class="grow"></span>
        ${!verified ? b("check-source", "确认资料", "secondary", "check", locked) : ""}
        ${d.need ? badge("待补", "warn") : b("need-source", "标待补", "ghost", "alert", locked)}
      </div>
      <div class="file-chips">${d.attach.map((s, i) => `<button data-a="file:${i}" title="预览合成资料 · ${enc(s)}">${I("paperclip")}<span class="ell">${enc(s)}</span></button>`).join("") || "<small>无附件，须补记依据</small>"}
        ${b("add-attach", "关联附件", "ghost", "plus", locked)}</div>
      <div class="inline-match"><div class="row wrap">${badge(status, tone)}<span class="grow"></span>
        ${bank ? b("match", "手工匹配", "secondary", "link", locked || !B().ready) : ""}</div>
        <span>${match}</span>${applied}</div>
    </div></section>`;
}
function entry(d) {
  let v = d.voucher || { date: d.date, summary: d.summary, lines: [line(""), line("")], status: "new" },
    locked = v.status === "posted" || !!B().closed[st.month];
  return (
    '<section class="sheet" aria-label="记账凭证编辑"><div class="sheet-title"><h3>记账凭证 ' +
    (v.ref ? enc(v.ref) : "") +
    '</h3><span id="voucher-status">' +
    badge(...voucherState(d)) +
    '</span><span class="muted" id="edit-state"></span></div><div class="sheet-fields"><label>凭证日期<input type="date" id="v-date" value="' +
    v.date +
    '" ' +
    (locked ? "disabled" : "") +
    '></label><label>摘要<input id="v-summary" value="' +
    enc(v.summary) +
    '" ' +
    (locked ? "disabled" : "") +
    '></label></div><div class="entry-scroll" role="region" aria-label="借贷分录表" tabindex="0"><table class="hu-table entry-table"><thead><tr><th scope="col" aria-label="序号">#</th><th scope="col">会计科目</th><th scope="col">借方（元）</th><th scope="col">贷方（元）</th><th scope="col" aria-label="操作"></th></tr></thead><tbody>' +
    v.lines
      .map(
        (l, i) =>
          '<tr><td class="muted">' +
          (i + 1) +
          '</td><td><input list="accounts" data-row="' +
          i +
          '" data-col="acc" aria-label="第 ' +
          (i + 1) +
          ' 行会计科目" value="' +
          enc(l.acc ? acctLabel(l.acc) : "") +
          '" placeholder="输入编码/科目" ' +
          (locked ? "disabled" : "") +
          '></td><td><span class="amt-label" aria-hidden="true">借方</span><input inputmode="decimal" class="amount" data-row="' +
          i +
          '" data-col="d" aria-label="第 ' +
          (i + 1) +
          ' 行借方" placeholder="0.00" value="' +
          enc(l.d) +
          '" ' +
          (locked ? "disabled" : "") +
          '></td><td><span class="amt-label" aria-hidden="true">贷方</span><input inputmode="decimal" class="amount" data-row="' +
          i +
          '" data-col="c" aria-label="第 ' +
          (i + 1) +
          ' 行贷方" placeholder="0.00" value="' +
          enc(l.c) +
          '" ' +
          (locked ? "disabled" : "") +
          "></td><td>" +
          icon("del-line:" + i, "删除第 " + (i + 1) + " 行", "close", "line-del", locked || v.lines.length <= 2) +
          "</td></tr>",
      )
      .join("") +
    '</tbody><tfoot><tr><th colspan="2" scope="row">合计</th><td id="debit"></td><td id="credit"></td><td></td></tr></tfoot></table></div><datalist id="accounts">' +
    accounts()
      .filter((a) => isLeaf(a[0]))
      .map((a) => '<option value="' + enc(a[0] + " " + a[1]) + '"></option>')
      .join("") +
    '</datalist><div class="row wrap entry-actions">' +
    b("add-line", "添加分录", "ghost", "plus", locked) +
    b("copy-line", "复制上一行科目", "ghost", "copy", locked) +
    "</div></section>"
  );
}
function updateSum() {
  let d = D();
  if (!$("debit") || !d) return;
  let v = d.voucher || { lines: [line(""), line("")] },
    r = resolved(v);
  $("debit").textContent = fm(r.debit);
  $("credit").textContent = fm(r.credit);
  $("balance").textContent = r.valid
    ? "借贷平衡"
    : r.debit === r.credit
      ? "检查分录"
      : "差额 " + fm(r.debit - r.credit);
  $("balance").className = "balance " + (r.valid ? "ok" : "err");
  $("voucher-status").innerHTML = badge(...voucherState(d));
  const submit = document.querySelector('[data-a="review"]');
  if (submit) submit.disabled = !!vld(d);
  if ($("entry-hint"))
    $("entry-hint").textContent =
      v.status === "posted"
        ? "已记账，只能通过更正凭证调整。"
        : !B().ready
          ? "启用期初后可匹配往来、提交复核"
          : vld(d) || "";
  if ($("edit-state"))
    $("edit-state").textContent = st.dirty
      ? "未保存修改"
      : v.reason
        ? "退回 · " + v.reason
        : v.status === "posted"
          ? "已记账 · 只读"
          : v.status === "review"
            ? "待独立复核"
            : v.status === "approved"
              ? "待记账"
              : "";
}
function updateStepper() {
  const pos = $("source-position");
  if (!pos) return;
  const rows = filtered(),
    index = rows.findIndex((d) => d.id === st.active);
  pos.textContent = index < 0 ? "不在筛选结果中" : index + 1 + " / " + rows.length;
  document.querySelector('[data-a="source-prev"]').disabled = index <= 0;
  document
    .querySelectorAll('[data-a="source-next"]')
    .forEach((btn) => (btn.disabled = !rows.length || index === rows.length - 1));
}
function detail() {
  const d = D();
  if (!d)
    return `<div class="detail-pane"><div class="empty">
    ${
      docs().length
        ? I("search") + "<h3>没有符合条件的资料</h3>" + b("clear-filters", "清除筛选", "secondary")
        : I("file") +
          '<h3>本月尚无资料</h3><p>手工录入一笔业务，或导入本月的发票和流水。</p><div class="row wrap center-actions">' +
          b("manual", "录入一份资料", "primary", "plus", !!B().closed[st.month]) +
          b("import", "导入多份资料", "secondary", "upload", !!B().closed[st.month]) +
          "</div>"
    }
    </div></div>`;
  const v = d.voucher,
    lock = v?.status === "posted" || !!B().closed[st.month];
  return `<div class="detail-pane">
    <div class="detail-title">
      ${icon("back-list", "返回资料清单", "list", "ico back-list")}
      <h2 class="ell" title="${enc(d.summary)}">${enc(d.summary)}</h2>
      <div class="row">
        ${icon("source-prev", "上一条资料", "left")}
        <span id="source-position"></span>
        ${icon("source-next", "下一条资料", "right")}
      </div></div>
    <div class="detail-scroll">${proof(d)}${entry(d)}</div>
    <div class="detail-footer">
      <div class="sumbar" role="status"><span id="balance"></span><span id="entry-hint"></span></div>
      <div class="row wrap">
        ${
          lock
            ? b("correct", "更正凭证", "secondary", "copy", !!B().closed[st.month]) +
              b("source-next", "下一笔", "primary", "right")
            : b("save", "保存草稿", B().ready ? "secondary" : "primary", "save") +
              (v?.status === "review"
                ? b("approve", "记录独立复核", "primary", "check")
                : v?.status === "approved"
                  ? b("post", "记账并下一笔", "primary", "check")
                  : B().ready
                    ? b("review", "提交复核", "primary", "send", !!vld(d))
                    : "")
        }
      </div>
    </div>
  </div>`;
}
function table(headers, rows, cl = "ledger-table") {
  return (
    '<div class="full-scroll" role="region" tabindex="0" aria-label="' +
    enc(headers.filter(Boolean).join(" / ")) +
    '"><table class="hu-table ' +
    cl +
    '"><thead><tr>' +
    headers.map((x) => '<th scope="col">' + x + "</th>").join("") +
    "</tr></thead><tbody>" +
    rows.map((r) => "<tr>" + r.map((c) => "<td>" + c + "</td>").join("") + "</tr>").join("") +
    "</tbody></table></div>"
  );
}
const section = (title, body, action = "") =>
  '<section class="section"><div class="section-head"><h2>' +
  title +
  "</h2>" +
  action +
  '</div><div class="section-body">' +
  body +
  "</div></section>";
function voucherPage() {
  let rows = posted().filter((v) => v.date.slice(0, 7) === st.month),
    pending = docs().filter((d) => d.voucher?.status !== "posted");
  return (
    '<div class="fullpage">' +
    section(
      "待记账凭证",
      table(
        ["日期", "摘要", "状态", "操作"],
        pending.map((d) => [
          d.date,
          enc(d.summary),
          badge(...voucherState(d)),
          b("go:" + d.id, "继续编制", "secondary", "right"),
        ]),
      ),
      badge(pending.length + " 张"),
    ) +
    section(
      "已记账凭证",
      rows.length
        ? table(
            ["凭证号", "日期", "摘要", "借方合计", "贷方合计", "操作"],
            rows.map((v) => [
              enc(v.ref),
              v.date,
              enc(v.summary),
              '<span class="num">' + fm(resolved(v).debit) + "</span>",
              fm(resolved(v).credit),
              b("voucher:" + v.id, "查看分录", "ghost", "right"),
            ]),
          )
        : '<p class="muted">尚无已记账凭证。</p>',
      badge(rows.length + " 张", "ok"),
    ) +
    "</div>"
  );
}

function checkRow(label, desc, ok, action, ct) {
  return (
    '<div class="check-row"><div><div class="check-name">' +
    label +
    '</div><p class="check-desc">' +
    desc +
    '</p></div><div class="check-right">' +
    badge(ok ? "通过" : "待处理", ok ? "ok" : "warn") +
    b(action, ct, "ghost", "right") +
    "</div></div>"
  );
}
function closePage() {
  let bk = B(),
    x = closingIssues(),
    p = snapshot(),
    statement = bankStatement(),
    book = family(p.bal, ["1002"]),
    locked = !!bk.closed[st.month];
  return (
    '<div class="fullpage">' +
    section(
      "月末检查 · " + st.month,
      checkRow(
        "期初、上期结账与映射",
        !priorClosed() ? "请先结清上月" : p.issues.length ? "成本项目缺少列报映射" : "期初与上期已衔接",
        x.ready,
        "nav:opening",
        "查看",
      ) +
        checkRow("资料齐全", x.remaining + " 项缺件或未核实", !x.remaining, "nav:work", "查看") +
        checkRow("银行往来匹配", x.unallocated + " 项流水还未分配", !x.unallocated, "nav:work", "核对") +
        checkRow("凭证全部记账", x.unposted + " 项资料的凭证未记账", !x.unposted, "nav:vouchers", "去处理") +
        checkRow(
          "银行余额核对",
          "流水推算 " + fm(statement) + " / 账面 " + fm(book) + " · 差额 " + fm(statement - book),
          x.recon,
          "bank-check",
          "核实",
        ) +
        checkRow("项目独立质控", "摘要和审定版本由不同会计人员确认（仅演示）", x.quality, "quality", "登记记录") +
        checkRow(
          "资产负债勾稽",
          "资产 " + fm(p.assets) + " = 负债及权益 " + fm(p.liabilities + p.equity),
          p.assets === p.liabilities + p.equity,
          "nav:reports",
          "查看报表",
        ),
      badge(locked ? "已锁账" : "进行中", locked ? "ok" : "warn"),
    ) +
    section(
      "损益结转与锁月",
      '<p class="muted">本月净利润 <strong>' +
        fm(p.profit) +
        '</strong>。检查全部通过后，生成一次独立结转凭证并锁定当月；以前的凭证不允许反记账。</p><div class="row wrap spaced">' +
        b("close-period", locked ? "已结账" : "确认结转并结账", "primary", "check", locked) +
        b("nav:reports", "查看报表", "secondary", "chart") +
        "</div>",
    ) +
    "</div>"
  );
}
function filingPage() {
  let bk = B(),
    f = bk.filing[st.month] || { pack: false, submitted: false, receipt: "", paid: false };
  return (
    '<div class="fullpage">' +
    section(
      "本月申报资料（人工办理）",
      '<p class="muted">仅整理该公司本月工作底稿，不联网、不自动填报、不计算申报税额。</p>' +
        table(
          ["项目", "状态", "资料"],
          [
            [
              "财报与科目余额",
              badge(bk.closed[st.month] ? "已结账" : "待结账", bk.closed[st.month] ? "ok" : "warn"),
              b("nav:reports", "查看两张表", "link"),
            ],
            [
              "税费申报",
              badge(f.receipt ? "已记录受理" : f.submitted ? "已记录提交" : "待办理", f.receipt ? "ok" : "warn"),
              enc(f.receipt || "外部申报回执待录"),
            ],
            ["社保申报", badge("待人工核对", "warn"), "需外部工资基数与属地要求"],
            ["税费缴款", badge("未确认", "warn"), "另需银行/税局实缴凭据"],
          ],
        ),
      b("pack", "预览申报资料包", "primary", "file"),
    ) +
    section(
      "办理记录",
      "<p>" +
        enc(f.pack ? "资料包预览已生成（仅本地合成示意）。" : "请先完成月末和人工复核。") +
        '</p><div class="row wrap spaced">' +
        b("file-submit", "登记人工提交", "secondary", "check") +
        b("file-receipt", "登记受理回执", "secondary", "file") +
        "</div>",
    ) +
    "</div>"
  );
}
function chartPage() {
  return (
    '<div class="fullpage">' +
    section(
      "会计科目 · 基础 66 项及明细",
      table(
        ["编码", "名称", "类别"],
        accounts().map((a) => [enc(a[0]), enc(a[1]), typeLabel[a[2]] + (isLeaf(a[0]) ? "" : " · 非末级")]),
      ),
      b("add-account", "新增科目明细", "primary", "plus"),
    ) +
    section(
      "全局明细模板",
      '<p class="muted">事务所模板不会直接修改各公司账套。以下只展示已手工定义的细项。</p><div class="row wrap">' +
        (st.templates.map((a) => badge(a[0] + " " + a[1])).join("") || '<span class="muted">无模板细项</span>') +
        '</div><div class="row wrap spaced">' +
        b("template-account", "新增全局细项", "secondary", "plus") +
        b("adopt", "预览采纳到本账", "secondary", "copy") +
        "</div>",
    ) +
    "</div>"
  );
}
function render() {
  $("notice").textContent = "";
  const restore = motion.beforeRender();
  if (renderModule()) {
    restore();
    return;
  }
  if (st.section === "work" && !st.dirty) {
    const rows = filtered();
    if (!rows.some((d) => d.id === st.active)) st.active = rows[0]?.id ?? null;
    if (!st.active) st.pane = "list";
    const included = new Set(rows.map((d) => d.id));
    st.marked = st.marked.filter((id) => included.has(id));
  }
  $("work").dataset.pane = st.section === "work" ? st.pane : "page";
  head();
  let html =
    st.section === "opening"
      ? openingPage()
      : !B().ready && ["reports", "ledgers", "closing", "filing"].includes(st.section)
        ? noOpening()
        : st.section === "work"
          ? '<div class="workgrid">' + queue() + detail() + "</div>"
          : st.section === "vouchers"
            ? voucherPage()
            : st.section === "ledgers"
              ? ledgerPage()
              : st.section === "reports"
                ? reportPage()
                : st.section === "closing"
                  ? closePage()
                  : st.section === "filing"
                    ? filingPage()
                    : chartPage();
  $("workspace").innerHTML = html;
  if (st.section === "work") {
    updateSum();
    updateStepper();
    refreshMarked();
  }
  if (st.section === "opening") refreshTrial();
  restore();
}
