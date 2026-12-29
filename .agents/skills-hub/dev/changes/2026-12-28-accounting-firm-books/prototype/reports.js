"use strict";
function reportData() {
  const scope = st.reportScope === "quarter" ? "2026-Q" + Math.ceil(+st.month.slice(5) / 3) : st.month;
  const p = snapshot(scope);
  const keySet = (...types) =>
    accounts()
      .filter((a) => types.includes(a[2]))
      .map(([k]) => k);
  const byCode = (...codes) =>
    accounts()
      .filter(([k]) => codes.includes(baseCode(k)))
      .map(([k]) => k);
  const assets = keySet("asset", "cost"),
    liabilities = keySet("liability"),
    equity = keySet("equity"),
    pl = keySet("income", "expense");
  const liquid = byCode("1001", "1002", "1012"),
    receivable = byCode("1122"),
    payable = byCode("2202"),
    tax = byCode("2221");
  const capital = byCode("3001"),
    retained = byCode("3103", "3104").concat(pl);
  const sum = (o, keys) => keys.reduce((t, k) => t + (o[k] || 0), 0);
  const position = (title, keys, sign = 1, total = false) => ({
    title,
    keys,
    sign,
    total,
    values: [sum(p.year, keys) * sign, sum(p.bal, keys) * sign],
  });
  const other = (all, ...groups) => all.filter((k) => !groups.flat().includes(k));
  const separate = (keys, sign) =>
    keys.filter((k) => p.year[k] || p.bal[k]).map((k) => position(account(k)[1], [k], sign));
  const balance = [
    position("货币资金", liquid),
    position("应收账款", receivable),
    ...separate(other(assets, liquid, receivable), 1),
    position("资产总计", assets, 1, true),
    position("应付账款", payable, -1),
    position("应交税费", tax, -1),
    ...separate(other(liabilities, payable, tax), -1),
    position("负债合计", liabilities, -1, true),
    position("实收资本", capital, -1),
    ...separate(other(equity, capital, retained), -1),
    position("未分配利润", retained, -1),
    position("所有者权益合计", [...equity, ...pl], -1, true),
    position("负债和所有者权益总计", [...liabilities, ...equity, ...pl], -1, true),
  ];
  const profit = (title, keys, sign = 1, total = false) => ({
    title,
    keys,
    sign,
    total,
    values: [sum(p.flow, keys) * sign, sum(p.annual, keys) * sign],
  });
  const income = [
    profit("营业收入", byCode("5001", "5051"), -1),
    profit("营业成本", byCode("5401", "5402")),
    profit("税金及附加", byCode("5403")),
    profit("销售费用", byCode("5601")),
    profit("管理费用", byCode("5602")),
    profit("财务费用", byCode("5603")),
    profit("投资收益", byCode("5111"), -1),
    profit("营业利润", other(pl, byCode("5301", "5711", "5801")), -1, true),
    profit("营业外收入", byCode("5301"), -1),
    profit("营业外支出", byCode("5711")),
    profit("利润总额", other(pl, byCode("5801")), -1, true),
    profit("所得税费用", byCode("5801")),
    profit("净利润", pl, -1, true),
  ];
  return { p, balance, income, partial: p.start < B().start, closed: !!B().closed[p.end] };
}
function noOpening() {
  return (
    '<div class="fullpage">' +
    section(
      "期初还未启用",
      "请先录入并核对上期资料。未确认的期初数据不会按零出表。",
      b("nav:opening", "录入期初", "primary", "right"),
    ) +
    "</div>"
  );
}
function reportPage() {
  const { p, balance, income, partial, closed } = reportData();
  function sheet(title, kind, cols, rows) {
    return section(
      title,
      '<div class="full-scroll" tabindex="0" role="region" aria-label="' +
        title +
        '"><table class="hu-table report-table"><caption class="sr-only">' +
        title +
        ' · 人民币元</caption><thead><tr><th scope="col">项目</th>' +
        cols.map((c) => '<th scope="col" class="num">' + c + "</th>").join("") +
        "</tr></thead><tbody>" +
        rows
          .map(
            (r, i) =>
              '<tr class="' +
              (r.total ? "total" : "") +
              '"><th scope="row">' +
              r.title +
              "</th>" +
              r.values
                .map(
                  (v, j) =>
                    '<td class="num">' +
                    (kind === "income" && j === 0 && partial
                      ? "缺明细"
                      : b("explain:" + kind + ":" + i + ":" + j, fm(v), "link")) +
                    "</td>",
                )
                .join("") +
              "</tr>",
          )
          .join("") +
        "</tbody></table></div>",
      badge("元"),
    );
  }
  return (
    '<div class="fullpage"><div class="row wrap">' +
    badge(closed ? "已结账 · 底稿" : "未结账 · 试算稿", closed ? "ok" : "warn") +
    "<strong>" +
    p.start +
    " 至 " +
    p.end +
    '</strong><span class="grow"></span><select id="report-scope" aria-label="报表期间"><option value="month" ' +
    sel(st.reportScope, "month") +
    '>本月</option><option value="quarter" ' +
    sel(st.reportScope, "quarter") +
    ">本季度</option></select>" +
    b("export", "导出底稿 CSV", "secondary", "file", partial || !!p.issues.length) +
    b("nav:filing", "申报资料", "ghost", "right") +
    "</div>" +
    (partial ? '<p class="problem">缺少启用前分月数据，不能从年累计倒推该季发生额。</p>' : "") +
    (p.issues.length ? '<p class="problem">成本类科目待会计确认映射，暂停出表与月结。</p>' : "") +
    '<div class="reports-grid">' +
    sheet("资产负债表", "balance", ["年初余额", "期末余额"], balance) +
    sheet("利润表", "income", [st.reportScope === "month" ? "本月金额" : "本季金额", "本年累计"], income) +
    '</div><div class="note-box">点金额追溯期初或凭证。仅含已记账分录，本期损益排除结转。表内为服务业示例节选，未编制现金流量表与附注。</div></div>'
  );
}
function explain(kind, row, col) {
  const data = reportData(),
    r = data[kind][+row],
    p = data.p,
    pl = kind === "income",
    annual = +col === 1;
  const src = openingData(),
    carry = pl ? (annual ? src.ytd : {}) : annual ? src.bal : src.year;
  const rows = r.keys
    .filter((k) => carry[k])
    .map((k) => [
      b("nav:opening", pl ? "接账累计" : annual ? "启用期初" : "上年末", "link"),
      enc(acctLabel(k)),
      fm(carry[k] * r.sign),
    ]);
  if (pl || annual)
    for (const v of sortedVouchers()) {
      const m = v.date.slice(0, 7);
      if (m > p.end || (pl && (v.kind === "close" || (!annual && m < p.start)))) continue;
      for (const { k, d, c } of resolved(v).list)
        if (r.keys.includes(k))
          rows.push([
            b("voucher:" + v.id, enc(v.ref + " " + v.summary), "link"),
            enc(acctLabel(k)),
            fm((d - c) * r.sign),
          ]);
    }
  dialog(
    r.title + " · " + fm(r.values[+col]) + " 元",
    "<p>" +
      enc(B().name) +
      " · " +
      (pl ? (annual ? "本年累计" : "本期发生") : annual ? "期末余额" : "年初余额") +
      "</p>" +
      (rows.length
        ? table(["来源", "科目", "列报影响（元）"], rows, "numeric-table")
        : '<p class="muted">此项没有金额。' + b("nav:opening", "核对期初", "link") + "</p>"),
    "",
    null,
  );
}
const sortedVouchers = () => posted().sort((a, b) => a.date.localeCompare(b.date) || a.ref.localeCompare(b.ref));
function movements(k) {
  const p = snapshot(),
    rows = [];
  let n = p.begin[k] || 0;
  rows.push(["期初", b("nav:opening", "查看接账资料", "link"), "", "", fm(n)]);
  for (const v of sortedVouchers().filter((v) => v.date.startsWith(st.month)))
    for (const l of resolved(v).list.filter((x) => x.k === k)) {
      n += l.d - l.c;
      rows.push([v.date, b("voucher:" + v.id, enc(v.ref + " " + v.summary), "link"), fm(l.d), fm(l.c), fm(n)]);
    }
  return table(["日期", "凭证 / 摘要", "借方", "贷方", "余额（借正贷负）"], rows, "numeric-table");
}
const trialHead = ["科目", "期初借方", "期初贷方", "本期借方", "本期贷方", "期末借方", "期末贷方"];
function ledgerPage() {
  const rows = trialRows(),
    totals = trialTotals(rows);
  const values = rows.map(([k, ...nums]) => [b("drill:" + k, enc(acctLabel(k)), "link"), ...nums.map(fm)]);
  const pending = [
    ...sourceDetails(),
    ...B().docs.filter((d) => invoice(d) && d.voucher?.status === "posted" && d.date.slice(0, 7) <= st.month),
  ].map((x) => [
    x.carry ? b("nav:opening", enc(x.number), "link") : b("go:" + x.id, enc(x.number), "link"),
    enc(x.party),
    x.kind === "sale" ? "应收" : "应付",
    fm(x.n),
    fm(allocated(x, null, true)),
    fm(x.n - allocated(x, null, true)),
  ]);
  return (
    '<div class="fullpage">' +
    section(
      "科目余额表",
      table(trialHead, [...values, ["合计", ...totals.map(fm)]], "trial-table"),
      badge("含结转 · 仅已记账", "ok"),
    ) +
    section("银行存款日记账", movements("1002")) +
    section(
      "往来核销清单",
      table(["单号", "往来单位", "类型", "原未结额", "已核销", "未核销"], pending, "numeric-table"),
      badge("截至 " + st.month),
    ) +
    "</div>"
  );
}
function downloadText(filename, txt) {
  const url = URL.createObjectURL(new Blob(["\ufeff" + txt], { type: "text/csv;charset=utf-8" })),
    el = document.createElement("a");
  el.href = url;
  el.download = filename;
  document.body.append(el);
  el.click();
  el.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const csvText = (rows) =>
  rows
    .map((row) =>
      row
        .map((x) => {
          const value = String(x ?? "");
          return (
            '"' +
            (/^\s*[=+\-@\t\r\n]/.test(value) && !/^-\d+\.\d\d$/.test(value) ? "'" : "") +
            value.replaceAll('"', '""') +
            '"'
          );
        })
        .join(","),
    )
    .join("\r\n");
function exportSheets() {
  const { p, balance, income, partial, closed } = reportData();
  if (!B().ready || partial || p.issues.length) return;
  const val = (n) => amount(n) || "0.00",
    trial = trialRows(p);
  const lines = [
    [B().name, "账套 " + B().id, p.start, p.end, "人民币元", closed ? "合成 · 已结账底稿" : "合成 · 未结账试算稿"],
    ["资产负债表节选", "年初余额", "期末余额"],
    ...balance.map((r) => [r.title, ...r.values.map(val)]),
    [],
    ["利润表节选", st.reportScope === "month" ? "本月金额" : "本季金额", "本年累计"],
    ...income.map((r) => [r.title, ...r.values.map(val)]),
    [],
    trialHead,
    ...trial.map(([k, ...ns]) => [acctLabel(k), ...ns.map(val)]),
    ["合计", ...trialTotals(trial).map(val)],
  ];
  downloadText("合成底稿-" + B().id + "-" + p.start + "至" + p.end + ".csv", csvText(lines));
}
