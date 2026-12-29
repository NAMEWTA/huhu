"use strict";
function openingCheck(f = B().form) {
  const rows = f.rows,
    seen = new Set(),
    bal = {},
    year = {},
    messages = [],
    sums = [0, 0, 0, 0, 0, 0],
    first = B().start === F;
  let profit = 0,
    why = "";
  rows.forEach((r, i) => {
    const { k } = r,
      y = signed(r.y),
      d = parseFen(r.d),
      c = parseFen(r.c),
      end = signed(r.end),
      pl = signed(r.pl);
    let err = "";
    if (!isLeaf(k) || seen.has(k)) err = "科目须为不重复的末级";
    else if (
      [r.y, r.end, r.d, r.c].includes("") ||
      [y, d, c, end].includes(null) ||
      (isPL(k) && (r.pl === "" || pl == null))
    )
      err = "请填金额，零也需填写";
    else if (y + d - c !== end) err = "推算为 " + fm(y + d - c);
    else if (first && (d || c || pl)) err = "年初接账无本年发生";
    else if (isPL(k) && (y || end)) err = "上期损益须已结转";
    else if (!isPL(k) && r.pl !== "") err = "非损益科目请留空";
    else if (isPL(k) && Math.abs(pl) > Math.max(d, c)) err = "损益超出累计发生";
    else if ((["1002", "1122"].includes(k) && end < 0) || (k === "2202" && end > 0)) err = "反向余额需另核";
    else if (k === "3103" && y) err = "年初本年利润需核查";
    messages.push(err);
    seen.add(k);
    if (err && !why) why = "第 " + (i + 1) + " 行 · " + err;
    bal[k] = end;
    year[k] = y;
    if (isPL(k)) profit -= pl * plSign(k);
    [Math.max(0, y), Math.max(0, -y), d, c, Math.max(0, end), Math.max(0, -end)].forEach((n, i) => (sums[i] += n || 0));
  });
  if (!why && sums[0] !== sums[1]) why = "年初借贷差额 " + fm(sums[0] - sums[1]);
  if (!why && sums[2] !== sums[3]) why = "累计发生借贷差额 " + fm(sums[2] - sums[3]);
  if (!why && sums[4] !== sums[5]) why = "上期末差额 " + fm(sums[4] - sums[5]);
  if (!why && profit !== -family(bal, ["3103"])) why = "累计净利润与本年利润余额不符，请核对结转";
  const aux = { 1002: 0, 1122: 0, 2202: 0 },
    keys = new Set();
  for (const r of f.aux) {
    const n = parseFen(r.amt),
      tag = r.k + "|" + r.no.trim();
    if (!r.party.trim() || !r.no.trim() || keys.has(tag) || n == null || r.amt === "" || (!n && r.k !== "1002"))
      why ||= "补齐银行和往来明细，检查金额及重复单号";
    keys.add(tag);
    aux[r.k] += n || 0;
  }
  const checks = Object.keys(aux).map((k) => {
    const expected = family(bal, [k]) * (k === "2202" ? -1 : 1) || 0;
    const delta = expected - aux[k];
    if (delta) why ||= acctLabel(k) + " 明细差额 " + fm(delta);
    return [account(k)[1], expected, aux[k], delta];
  });
  if (f.aux.filter((r) => r.k === "1002").length > 1) why ||= "演示仅支持一个银行账户";
  if (!f.ref.trim()) why ||= "请补充交接清册或上期报表编号";
  return { messages, sums, profit, why, checks };
}
function chooseAccount(k, i) {
  return (
    '<select aria-label="第 ' +
    (i + 1) +
    ' 行科目" data-open="' +
    i +
    '" data-key="k"><option value="">选择科目</option>' +
    accounts()
      .filter((a) => isLeaf(a[0]))
      .map(([id, n]) => "<option " + sel(k, id) + ' value="' + id + '">' + enc(id + " " + n) + "</option>")
      .join("") +
    "</select>"
  );
}
function openCell(group, i, key, label, decimal = false) {
  const v = B().form[group][i][key];
  return (
    "<input data-" +
    (group === "rows" ? "open" : "aux") +
    '="' +
    i +
    '" data-key="' +
    key +
    '" aria-label="第 ' +
    (i + 1) +
    " 行" +
    label +
    '" value="' +
    enc(v) +
    '" ' +
    (decimal ? 'inputmode="decimal" class="amount" maxlength="15"' : 'maxlength="80"') +
    ">"
  );
}
function openingPage() {
  const bk = B(),
    f = bk.form,
    locked = bk.ready,
    first = bk.start === F;
  const title = first ? "年初建账" : "上期科目余额与本年累计";
  const prior = first ? "2025-12" : "2026-" + String(+bk.start.slice(5) - 1).padStart(2, "0");
  const rows = f.rows.map((r, i) => {
    const cell = (k, label) => (locked ? fm(signed(r[k])) : openCell("rows", i, k, label, true));
    return [
      locked ? enc(acctLabel(r.k)) : chooseAccount(r.k, i),
      cell("y", "年初余额"),
      cell("d", "累计借方"),
      cell("c", "累计贷方"),
      cell("end", "上期末余额"),
      isPL(r.k) ? cell("pl", "累计损益") : "—",
      '<span id="row-error-' + i + '"></span>',
      locked ? "" : icon("remove-open:" + i, "移除科目第 " + (i + 1) + " 行", "close"),
    ];
  });
  const detail = f.aux.map((r, i) => {
    const field = (k, n) => (locked ? enc(r[k]) : openCell("aux", i, k, n, k === "amt"));
    return [
      locked
        ? enc(acctLabel(r.k))
        : '<select data-aux="' +
          i +
          '" data-key="k" aria-label="明细 ' +
          (i + 1) +
          ' 类别">' +
          ["1002", "1122", "2202"]
            .map((k) => '<option value="' + k + '" ' + sel(k, r.k) + ">" + acctLabel(k) + "</option>")
            .join("") +
          "</select>",
      field("party", "往来单位或开户行"),
      field("no", "明细编号"),
      locked ? fm(parseFen(r.amt)) : field("amt", "未结金额"),
      locked ? "" : icon("remove-aux:" + i, "移除明细第 " + (i + 1) + " 行", "close"),
    ];
  });
  const controls = locked
    ? badge("已启用 · 只读", "ok")
    : '<div class="row wrap">' +
      b("open-paste", "从表格粘贴", "secondary", "copy") +
      b("open-add", "增加科目", "secondary", "plus") +
      "</div>";
  return (
    '<div class="fullpage handover"><div class="opening-context"><div><strong>' +
    prior +
    " 已结账 → " +
    bk.start +
    ' 启用</strong><div class="muted tiny">小企业会计准则 · 人民币元 · 单一银行账户</div></div>' +
    (locked
      ? '<span class="ell" title="' + enc(f.ref) + '">' + enc(f.ref) + "</span>"
      : '<label>交接依据 <input id="opening-ref" placeholder="移交清册 / 余额表编号" value="' +
        enc(f.ref) +
        '" maxlength="100"></label>') +
    "</div>" +
    section(
      title,
      '<p class="muted tiny guide">余额借方填正数，贷方填负数。累计借贷含结转，损益按上期利润表累计数填。无发生填 0。</p>' +
        table(
          ["末级科目", "年初余额", "累计借方", "累计贷方", "上期末余额", "累计损益", "校验", ""],
          rows,
          "open-table",
        ),
      controls,
    ) +
    section(
      "银行与未结往来",
      '<div id="aux-check" class="row wrap"></div>' +
        table(["类别", "银行账户 / 往来单位", "对账单 / 原单编号", "未结金额", ""], detail, "aux-table"),
      locked ? "" : b("aux-add", "新增明细", "secondary", "plus"),
    ) +
    '<div class="takeover-footer"><div id="trial-status" role="status"></div><div class="row wrap">' +
    (locked
      ? b("nav:work", "继续做账", "primary", "right")
      : b("opening-save", "保存草稿", "secondary") + b("opening-enable", "核对并启用", "primary", "check")) +
    "</div></div></div>"
  );
}
function refreshTrial() {
  if (!$("trial-status")) return;
  const { messages, sums, profit, why, checks } = openingCheck();
  messages.forEach((err, i) => {
    $("row-error-" + i).innerHTML = err ? '<span class="problem">' + enc(err) + "</span>" : badge("相符", "ok");
  });
  $("aux-check").innerHTML = checks
    .map(
      ([name, total, detail, diff]) =>
        "<span>" +
        name +
        " " +
        fm(detail) +
        " / " +
        fm(total) +
        " " +
        badge(diff ? "差 " + fm(diff) : "相符", diff ? "warn" : "ok") +
        "</span>",
    )
    .join("");
  $("trial-status").innerHTML =
    "<div>" +
    badge(why ? "待更正" : "试算平衡", why ? "warn" : "ok") +
    " <strong>" +
    enc(why || "上期末借贷各 " + fm(sums[4])) +
    '</strong></div><div class="tiny muted">借方 ' +
    fm(sums[4]) +
    " · 贷方 " +
    fm(sums[5]) +
    " · 累计净利润 " +
    fm(profit) +
    "</div>";
}
function openingAct(a) {
  const bk = B(),
    f = bk.form;
  if (bk.ready) return;
  if (a === "open-add" || a === "aux-add") {
    const isRow = a === "open-add",
      arr = isRow ? f.rows : f.aux;
    arr.push(isRow ? { k: "", y: "0", d: "0", c: "0", end: "0", pl: "" } : { k: "1122", party: "", no: "", amt: "" });
    render();
    document.querySelector("[data-" + (isRow ? "open" : "aux") + '="' + (arr.length - 1) + '"]').focus();
    return;
  }
  if (a.startsWith("remove-")) {
    const [key, i] = a.split(":");
    (key === "remove-open" ? f.rows : f.aux).splice(+i, 1);
    render();
    return;
  }
  if (a === "open-paste") {
    dialog(
      "粘贴上期余额表",
      '<p>从表格复制下列六列，制表符分隔，无标题。确认后替换本页科目，保留银行与往来明细。</p><label for="paste-open">科目编码、年初余额、累计借方、累计贷方、上期末余额、累计损益（非损益留空）</label><textarea id="paste-open" rows="9" autofocus>' +
        enc(f.rows.map((r) => [r.k, r.y, r.d, r.c, r.end, r.pl].join("\t")).join("\n")) +
        "</textarea>",
      "替换草稿",
      () => {
        const rows = $("paste-open")
          .value.split(/\r?\n/)
          .filter((l) => l.trim())
          .map((l) => l.split("\t").map((x) => x.trim()));
        if (
          !rows.length ||
          rows.length > 100 ||
          rows.some((r) => r.length < 5 || r.length > 6 || !isLeaf(r[0]) || (!isPL(r[0]) && r[5]))
        )
          return dmsg("检查末级科目编码、列数、损益列，最多 100 行。");
        f.rows = rows.map(([k, y, d, c, end, pl = ""]) => ({ k, y, d, c, end, pl }));
        closeDialog();
        render();
      },
    );
    return;
  }
  if (a === "opening-save") {
    msg("期初草稿已留在本账，刷新页面会重置。");
    return;
  }
  if (a === "opening-enable") {
    const x = openingCheck();
    if (x.why) return msg(x.why, true);
    dialog(
      "确认启用 " + bk.start,
      "<p><strong>" +
        enc(bk.name) +
        "</strong> · 账套 " +
        bk.id +
        "</p><p>上期末借贷各 " +
        fm(x.sums[4]) +
        "，本年累计净利润 " +
        fm(x.profit) +
        '。启用后期初只读，余额会带入后续账簿。</p><label class="row"><input id="checked-opening" type="checkbox"> 已核对交接依据、明细和累计数，未列科目均确认为零（模拟）</label>',
      "启用并做账",
      () => {
        if (!$("checked-opening").checked) return dmsg("请先核对上期来源，缺失的余额不能当作零。");
        f.confirmed = true;
        bk.ready = true;
        st.month = bk.start;
        ensureActive();
        st.section = "work";
        st.pane = "list";
        closeDialog();
        rerender("期初已启用，待处理资料未自动入账。");
      },
    );
  }
}
document.addEventListener("input", (e) => {
  const t = e.target,
    f = B().form;
  if (B().ready || st.section !== "opening") return;
  if (t.id === "opening-ref") f.ref = t.value;
  else if (t.dataset.key) {
    const r = t.dataset.open != null ? f.rows[+t.dataset.open] : f.aux[+t.dataset.aux];
    r[t.dataset.key] = t.value;
    if (t.dataset.key === "k" && t.dataset.open != null) {
      r.pl = "";
      render();
      document.querySelector('[data-open="' + t.dataset.open + '"][data-key="k"]').focus();
      return;
    }
  } else return;
  refreshTrial();
});
