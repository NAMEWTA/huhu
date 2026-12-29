"use strict";
/* Synthetic accounting model for interactive design only. All amounts are integer fen. */
const AC = [
  ["1001", "库存现金", "asset"],
  ["1002", "银行存款", "asset"],
  ["1012", "其他货币资金", "asset"],
  ["1101", "短期投资", "asset"],
  ["1121", "应收票据", "asset"],
  ["1122", "应收账款", "asset"],
  ["1123", "预付账款", "asset"],
  ["1131", "应收股利", "asset"],
  ["1132", "应收利息", "asset"],
  ["1221", "其他应收款", "asset"],
  ["1401", "材料采购", "asset"],
  ["1402", "在途物资", "asset"],
  ["1403", "原材料", "asset"],
  ["1404", "材料成本差异", "asset"],
  ["1405", "库存商品", "asset"],
  ["1407", "商品进销差价", "asset"],
  ["1408", "委托加工物资", "asset"],
  ["1411", "周转材料", "asset"],
  ["1421", "消耗性生物资产", "asset"],
  ["1501", "长期债券投资", "asset"],
  ["1511", "长期股权投资", "asset"],
  ["1601", "固定资产", "asset"],
  ["1602", "累计折旧", "asset"],
  ["1604", "在建工程", "asset"],
  ["1605", "工程物资", "asset"],
  ["1606", "固定资产清理", "asset"],
  ["1621", "生产性生物资产", "asset"],
  ["1622", "生产性生物资产累计折旧", "asset"],
  ["1701", "无形资产", "asset"],
  ["1702", "累计摊销", "asset"],
  ["1801", "长期待摊费用", "asset"],
  ["1901", "待处理财产损溢", "asset"],
  ["2001", "短期借款", "liability"],
  ["2201", "应付票据", "liability"],
  ["2202", "应付账款", "liability"],
  ["2203", "预收账款", "liability"],
  ["2211", "应付职工薪酬", "liability"],
  ["2221", "应交税费", "liability"],
  ["2231", "应付利息", "liability"],
  ["2232", "应付利润", "liability"],
  ["2241", "其他应付款", "liability"],
  ["2401", "递延收益", "liability"],
  ["2501", "长期借款", "liability"],
  ["2701", "长期应付款", "liability"],
  ["3001", "实收资本", "equity"],
  ["3002", "资本公积", "equity"],
  ["3101", "盈余公积", "equity"],
  ["3103", "本年利润", "equity"],
  ["3104", "利润分配", "equity"],
  ["4001", "生产成本", "cost"],
  ["4101", "制造费用", "cost"],
  ["4301", "研发支出", "cost"],
  ["4401", "工程施工", "cost"],
  ["4403", "机械作业", "cost"],
  ["5001", "主营业务收入", "income"],
  ["5051", "其他业务收入", "income"],
  ["5111", "投资收益", "income"],
  ["5301", "营业外收入", "income"],
  ["5401", "主营业务成本", "expense"],
  ["5402", "其他业务成本", "expense"],
  ["5403", "税金及附加", "expense"],
  ["5601", "销售费用", "expense"],
  ["5602", "管理费用", "expense"],
  ["5603", "财务费用", "expense"],
  ["5711", "营业外支出", "expense"],
  ["5801", "所得税费用", "expense"],
  ["2221.01", "应交税费 / 增值税（销项）", "liability"],
  ["2221.02", "应交税费 / 企业所得税", "liability"],
];
const typeLabel = {
  asset: "资产",
  liability: "负债",
  equity: "所有者权益",
  cost: "成本",
  income: "损益 · 收益",
  expense: "损益 · 费用",
};
const isPL = (k) => ["income", "expense"].includes(account(k)?.[2]);
const isLeaf = (k) => account(k) && !accounts().some(([id]) => id.startsWith(k + "."));
const baseCode = (k) => k.split(".")[0];
const plSign = (k) => (account(k)?.[2] === "income" ? -1 : 1);
const JUL = "2026-07";
const F = "2026-01",
  G = "2026-02";
const titles = {
  sale: "销售发票",
  purchase: "采购/费用发票",
  receipt: "银行收入",
  payment: "银行支出",
  fee: "银行手续费",
  memo: "其他凭据",
};
const enc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );
const fm = (n) =>
  n == null
    ? "—"
    : (n < 0 ? "−" : "") +
      Math.floor(Math.abs(n) / 100).toLocaleString("zh-CN") +
      "." +
      String(Math.abs(n) % 100).padStart(2, "0");
const amount = (n) => (n === 0 ? "" : fm(n).replaceAll(",", "").replace("−", "-"));
function parseFen(v) {
  if (typeof v !== "string") v = String(v);
  if (v === "") return 0;
  if (!/^\d{1,10}(?:\.\d{1,2})?$/.test(v)) return null;
  const [i, frac = ""] = v.split(".");
  return Number(i) * 100 + Number(frac.padEnd(2, "0"));
}
const clone = (o) => JSON.parse(JSON.stringify(o));
const line = (acc, d = 0, c = 0) => ({ acc, d: amount(d), c: amount(c) });
const lines = (...x) => x.map((y) => line(...y));
function draft(doc, lines, status = "draft", ref = "") {
  return {
    date: doc.date,
    summary: doc.summary,
    lines,
    status,
    ref,
    review: status === "posted" ? "合成复核人（演示）" : "",
    original: "",
  };
}
function item(id, kind, date, party, summary, n, number, attach, extra = {}) {
  let doc = {
    id,
    kind,
    date,
    party,
    summary,
    n,
    number,
    attach: attach || [],
    checked: true,
    need: false,
    alloc: [],
    voucher: null,
    ...extra,
  };
  return doc;
}
function seedA() {
  const a = item(
    "A01",
    "sale",
    F + "-08",
    "启明商贸有限公司",
    "一月技术服务费",
    1060000,
    "26012000000000000121",
    ["销售发票-0121.ofd", "销售发票-0121.xml"],
    { net: 1000000, tax: 60000 },
  );
  const b = item(
    "A02",
    "receipt",
    F + "-16",
    "启明商贸有限公司",
    "收到技术服务款（第一笔）",
    600000,
    "B-20260116-001",
    ["银行回单-0116.pdf"],
  );
  const c = item("A03", "purchase", F + "-17", "云海办公用品", "办公用品采购", 120000, "26012000000000000178", [
    "办公用品-0178.pdf",
  ]);
  const d = item("A04", "purchase", F + "-18", "云海办公用品", "办公耗材采购", 60000, "26012000000000000179", [
    "办公耗材-0179.pdf",
  ]);
  const e = item("A05", "payment", F + "-20", "云海办公用品", "一次支付两笔办公费用", 180000, "B-20260120-004", [
    "银行回单-0120.pdf",
  ]);
  const f = item("A06", "fee", F + "-21", "演示银行", "银行账户手续费", 500, "B-20260121-002", ["开户行费用回单.pdf"]);
  const g = item("A07", "memo", F + "-30", "会计已确认（合成）", "本月所得税费用", 50000, "内-202601-01", [
    "会计确认单-01.pdf",
  ]);
  const h = item("A08", "receipt", G + "-05", "启明商贸有限公司", "收到技术服务尾款", 460000, "B-20260205-002", [
    "银行回单-0205.pdf",
  ]);
  a.voucher = draft(a, lines(["1122", 1060000], ["5001", 0, 1000000], ["2221.01", 0, 60000]), "draft");
  b.voucher = draft(b, lines(["1002", 600000], ["1122", 0, 600000]), "draft");
  c.voucher = draft(c, lines(["5602", 120000], ["2202", 0, 120000]), "posted", "记-0001");
  d.voucher = draft(d, lines(["5602", 60000], ["2202", 0, 60000]), "posted", "记-0002");
  e.voucher = draft(e, lines(["2202", 180000], ["1002", 0, 180000]), "draft");
  f.voucher = draft(f, lines(["5603", 500], ["1002", 0, 500]), "draft");
  g.voucher = draft(g, lines(["5801", 50000], ["2221.02", 0, 50000]), "draft");
  h.voucher = draft(h, lines(["1002", 460000], ["1122", 0, 460000]), "draft");
  return [a, b, c, d, e, f, g, h];
}

// Synthetic service company. Year start, cumulative Dr / Cr through June,
// signed closing balance and YTD profit lines before transfers, in yuan.
const julyRows = [
  ["1002", 20000, 24000, 7500, 36500],
  ["1122", 0, 30000, 24000, 6000],
  ["2202", 0, 6000, 7500, -1500],
  ["2221.02", 0, 1400, 1400, 0],
  ["3001", -20000, 0, 0, -20000],
  ["3103", 0, 9000, 30000, -21000],
  ["5001", 0, 30000, 30000, 0, 30000],
  ["5602", 0, 7500, 7500, 0, 7500],
  ["5603", 0, 100, 100, 0, 100],
  ["5801", 0, 1400, 1400, 0, 1400],
];
const openingRows = (rows) =>
  rows.map(([k, y, d, c, end, pl]) => ({
    k,
    y: String(y),
    d: String(d),
    c: String(c),
    end: String(end),
    pl: pl == null ? "" : String(pl),
  }));
const julyAux = [
  { k: "1002", party: "演示银行 · 0018", no: "对账单-0628", amt: "36500" },
  { k: "1122", party: "云浦信息服务有限公司", no: "YS-0618", amt: "6000" },
  { k: "2202", party: "南辰文印社", no: "YF-0623", amt: "1500" },
];
function seedJuly(done) {
  const rows = [
    [
      "receipt",
      "03",
      "云浦信息服务有限公司",
      "收回六月服务尾款",
      600000,
      "JUL-001",
      lines(["1002", 600000], ["1122", 0, 600000]),
      "O1",
    ],
    [
      "payment",
      "06",
      "南辰文印社",
      "付清上月印刷款",
      150000,
      "JUL-002",
      lines(["2202", 150000], ["1002", 0, 150000]),
      "O2",
    ],
    [
      "sale",
      "10",
      "青杉文化传播有限公司",
      "七月设计服务验收",
      530000,
      "26310000000000001703",
      lines(["1122", 530000], ["5001", 0, 500000], ["2221.01", 0, 30000]),
    ],
    [
      "receipt",
      "15",
      "青杉文化传播有限公司",
      "收到设计首款",
      200000,
      "JUL-003",
      lines(["1002", 200000], ["1122", 0, 200000]),
      "J3",
    ],
    ["fee", "28", "演示银行", "账户管理费", 2000, "JUL-004", lines(["5603", 2000], ["1002", 0, 2000])],
  ];
  return rows.map(([kind, day, party, summary, n, no, entries, target], i) => {
    const d = item(
      "J" + (i + 1),
      kind,
      JUL + "-" + day,
      party,
      summary,
      n,
      no,
      kind === "sale" ? [no + ".xml", no + ".pdf", "服务验收单.pdf"] : [no + ".pdf"],
      kind === "sale" ? { net: 500000, tax: 30000 } : {},
    );
    d.voucher = draft(d, entries, done ? "posted" : "draft", done ? "记-000" + (i + 1) : "");
    if (done && target) d.alloc = [{ id: target, n }];
    return d;
  });
}
function setup(rows = [], aux = [], ref = "") {
  return { rows, aux, ref, confirmed: false };
}
function bookFixture(i, name, capital, docs = [], start = F) {
  let ready = capital != null;
  const form = ready
    ? setup(
        openingRows(
          capital
            ? [
                ["1002", capital / 100, 0, 0, capital / 100],
                ["3001", -capital / 100, 0, 0, -capital / 100],
              ]
            : [],
        ),
        capital ? [{ k: "1002", party: "演示银行 · 0018", no: "年初对账单", amt: amount(capital) }] : [],
        "合成 · 年初交接表",
      )
    : setup();
  form.confirmed = ready;
  return {
    id: String(i).padStart(3, "0"),
    name,
    start,
    form,
    ready,
    docs,
    extras: [],
    closed: {},
    reconciled: {},
    quality: {},
    filing: {},
    closing: [],
    lastSeq: docs.filter((d) => d.voucher?.status === "posted").length,
  };
}
function initial() {
  const books = [
    bookFixture(1, "青禾科技服务有限公司", 2000000, seedA()),
    bookFixture(2, "禾木设计工作室", 300000),
    bookFixture(3, "白桦商贸有限公司", 800000),
    bookFixture(4, "东港咨询有限公司", 0),
  ];
  for (const done of [false, true]) {
    const bk = bookFixture(done ? 6 : 5, done ? "锦澜设计有限公司" : "松岚设计服务有限公司", null, seedJuly(done), JUL);
    bk.form = setup(openingRows(julyRows), clone(julyAux), "交接清册 06-30 · 余额表、利润表、银行与往来清单");
    if (done) {
      bk.ready = true;
      bk.form.confirmed = true;
    }
    books.push(bk);
  }
  for (let i = 7; i <= 1000; i++)
    books.push(bookFixture(i, "示例服务企业 " + String(i).padStart(4, "0"), null, [], JUL));
  return {
    books,
    templates: [],
    selected: "005",
    month: JUL,
    section: "work",
    pane: "list",
    active: "J1",
    filter: "all",
    statusFilter: "all",
    query: "",
    marked: [],
    reportScope: "month",
    dirty: false,
    prior: null,
  };
}
let st = initial(),
  seq = 100;
const B = () => st.books.find((b) => b.id === st.selected);
const docs = (b = B(), m = st.month) => b.docs.filter((d) => d.date.slice(0, 7) === m);
const D = () => B().docs.find((d) => d.id === st.active && d.date.slice(0, 7) === st.month);
const accounts = () => [...AC, ...B().extras];
const account = (k) => accounts().find((a) => a[0] === k);
function acctLabel(k) {
  let a = account(k);
  return a ? a[0] + " " + a[1] : k;
}
function resolved(v) {
  const list = v.lines.map((l) => ({ k: l.acc, d: parseFen(l.d), c: parseFen(l.c) }));
  const debit = list.reduce((n, l) => n + (l.d || 0), 0),
    credit = list.reduce((n, l) => n + (l.c || 0), 0);
  const valid =
    list.length >= 2 &&
    list.every((l) => isLeaf(l.k) && l.d !== null && l.c !== null && l.d > 0 !== l.c > 0) &&
    debit === credit &&
    debit > 0;
  return { list, debit, credit, valid };
}
function vld(d) {
  let v = d?.voucher;
  if (!B().ready) return "先核对并启用期初";
  if (!v) return "先编制凭证";
  if (!d.attach.length && !v.original) return "请先关联依据";
  if (!v.date || v.date.slice(0, 7) !== st.month) return "凭证日期须在当前账期";
  if (!v.summary.trim()) return "填写凭证摘要";
  if (!resolved(v).valid) return "填写末级科目并保证每行单边金额、借贷平衡";
  if (!d.checked || d.need) return "请先核实原始资料";
  if (["receipt", "payment"].includes(d.kind) && matched(d) !== d.n) return "先完成本笔流水金额分配";
  if (B().closed[st.month]) return "当前期间已经结账";
  const net = (k) =>
    resolved(v)
      .list.filter((l) => baseCode(l.k) === k)
      .reduce((n, l) => n + l.d - l.c, 0);
  if (["receipt", "payment", "fee"].includes(d.kind) && net("1002") !== (d.kind === "receipt" ? d.n : -d.n))
    return "银行科目与流水方向或金额不符";
  if (
    ["receipt", "payment"].includes(d.kind) &&
    net(d.kind === "receipt" ? "1122" : "2202") !== (d.kind === "receipt" ? -d.n : d.n)
  )
    return "往来分录与核销金额不符";
  if (invoice(d) && resolved(v).debit !== d.n) return "借方合计与票面价税合计不符";
  if (
    ["receipt", "payment"].includes(d.kind) &&
    d.alloc.some((a) => !targetsFor(d).some((x) => x.id === a.id && x.n - allocated(x, d.id) >= a.n))
  )
    return "请先记账对应的往来凭证并重新核对";
  return "";
}
function invoice(d) {
  return d.kind === "purchase" || d.kind === "sale";
}
function direction(d) {
  return d.kind === "sale" ? "receipt" : d.kind === "purchase" ? "payment" : d.kind;
}
function matched(d) {
  return d.alloc.reduce((n, a) => n + a.n, 0);
}
function allocated(d, except, postedOnly = false) {
  return B()
    .docs.filter(
      (x) => x.id !== except && (!postedOnly || (x.voucher?.status === "posted" && x.date.slice(0, 7) <= st.month)),
    )
    .reduce((n, x) => n + x.alloc.filter((a) => a.id === d.id).reduce((s, a) => s + a.n, 0), 0);
}
function matchState(d) {
  if (d.need) return ["待补", "warn"];
  if (!d.checked) return ["待核", "warn"];
  if (invoice(d)) {
    let a = allocated(d);
    return [a === d.n ? "匹配完成" : a > 0 ? "部分款" : "单据已核", a === d.n ? "ok" : "accent"];
  }
  if (["receipt", "payment"].includes(d.kind))
    return matched(d) === d.n ? ["匹配完成", "ok"] : matched(d) > 0 ? ["部分匹配", "warn"] : ["待匹配", "warn"];
  return ["已核", "ok"];
}
function voucherState(d) {
  let s = d.voucher?.status;
  return s === "posted"
    ? ["已记账", "ok"]
    : s === "approved"
      ? ["已审核", "accent"]
      : s === "review"
        ? ["待复核", "warn"]
        : s === "draft"
          ? ["草稿", ""]
          : ["未编制", ""];
}
function posted(b = B()) {
  return [
    ...b.docs
      .filter((d) => d.voucher?.status === "posted")
      .map((d) => ({ ...d.voucher, id: d.id, source: d, kind: "business" })),
    ...b.closing,
  ];
}

function signed(v) {
  let sign = v.startsWith("-") ? -1 : 1,
    n = parseFen(v.replace(/^-/, ""));
  return n == null || v === "-" ? null : n * sign || 0;
}
function sourceDetails() {
  if (!B().ready) return [];
  return B().form.aux.flatMap(({ k, party, no, amt }, i) =>
    k === "1002"
      ? []
      : [
          {
            id: "O" + i,
            kind: k === "1122" ? "sale" : "purchase",
            date: "启用期初",
            party,
            number: no,
            n: parseFen(amt),
            summary: "期初" + (k === "1122" ? "应收" : "应付") + " · " + no,
            carry: true,
          },
        ],
  );
}
function targetsFor(d) {
  return sourceDetails()
    .concat(
      B().docs.filter((x) => {
        if (!invoice(x) || x.date > d.date || x.voucher?.status !== "posted") return false;
        const due = resolved(x.voucher)
          .list.filter((l) => baseCode(l.k) === (x.kind === "sale" ? "1122" : "2202"))
          .reduce((n, l) => n + (x.kind === "sale" ? l.d - l.c : l.c - l.d), 0);
        return due === x.n;
      }),
    )
    .filter((x) => direction(x) === d.kind && x.party === d.party);
}
const sumBy = (o, fn) => Object.entries(o).reduce((n, [k, v]) => (fn(k) ? n + v : n), 0);
const family = (o, roots) => sumBy(o, (k) => roots.includes(baseCode(k)));
function openingData() {
  const year = {},
    bal = {},
    ytd = {};
  if (B().ready)
    for (const r of B().form.rows) {
      year[r.k] = signed(r.y);
      bal[r.k] = signed(r.end);
      if (isPL(r.k)) ytd[r.k] = signed(r.pl) * plSign(r.k);
    }
  return { year, bal, ytd };
}
function snapshot(scope = st.month) {
  const b = B(),
    { year, bal, ytd: annual } = openingData(),
    flow = {},
    dr = {},
    cr = {},
    begin = { ...bal };
  const q = scope.split("-Q")[1],
    month = (i) => "2026-" + String(i).padStart(2, "0");
  let start = q ? month(+q * 3 - 2) : scope,
    end = q ? month(+q * 3) : scope;
  for (const v of posted(b)) {
    const m = v.date.slice(0, 7);
    if (m > end) continue;
    for (const { k, d, c } of resolved(v).list) {
      const net = d - c;
      bal[k] = (bal[k] || 0) + net;
      if (m < start) begin[k] = (begin[k] || 0) + net;
      else {
        dr[k] = (dr[k] || 0) + d;
        cr[k] = (cr[k] || 0) + c;
      }
      if (v.kind !== "close") {
        if (m >= start) flow[k] = (flow[k] || 0) + net;
        if (isPL(k)) annual[k] = (annual[k] || 0) + net;
      }
    }
  }
  const group = (o, ...groups) => sumBy(o, (k) => groups.includes(account(k)?.[2]));
  const unclosed = -sumBy(bal, isPL) || 0;
  const issues = Object.keys(bal).filter(
    (k) => (bal[k] || dr[k] || cr[k] || year[k]) && ["cost"].includes(account(k)?.[2]),
  );
  return {
    year,
    bal,
    begin,
    dr,
    cr,
    flow,
    annual,
    issues,
    assets: group(bal, "asset", "cost"),
    liabilities: -group(bal, "liability") || 0,
    equity: -group(bal, "equity") + unclosed || 0,
    profit: -sumBy(flow, isPL) || 0,
    ytd: -sumBy(annual, isPL) || 0,
    start,
    end,
    unclosed,
  };
}
function trialRows(p = snapshot()) {
  return accounts()
    .filter(([k]) => p.begin[k] || p.dr[k] || p.cr[k] || p.bal[k])
    .map(([k]) => [
      k,
      Math.max(0, p.begin[k] || 0),
      Math.max(0, -p.begin[k] || 0),
      p.dr[k] || 0,
      p.cr[k] || 0,
      Math.max(0, p.bal[k] || 0),
      Math.max(0, -p.bal[k] || 0),
    ]);
}
function trialTotals(rows) {
  return [1, 2, 3, 4, 5, 6].map((col) => rows.reduce((sum, r) => sum + r[col], 0));
}
function bankStatement(b = B(), m = st.month) {
  return (
    family(openingData().bal, ["1002"]) +
    b.docs
      .filter((d) => d.date.slice(0, 7) <= m)
      .reduce((sum, d) => sum + (d.kind === "receipt" ? d.n : ["payment", "fee"].includes(d.kind) ? -d.n : 0), 0)
  );
}
function priorClosed(m = st.month) {
  return m === B().start || !!B().closed["2026-" + String(+m.slice(-2) - 1).padStart(2, "0")];
}
function closingIssues() {
  let b = B(),
    p = snapshot(),
    ds = docs(),
    remaining = ds.filter((d) => d.need || !d.checked).length,
    unposted = ds.filter((d) => d.voucher?.status !== "posted").length,
    unallocated = ds.filter((d) => ["receipt", "payment"].includes(d.kind) && matched(d) !== d.n).length;
  let ready = b.ready && priorClosed() && !p.issues.length && p.assets === p.liabilities + p.equity;
  return { remaining, unposted, unallocated, ready, recon: !!b.reconciled[st.month], quality: !!b.quality[st.month] };
}
function addClosing() {
  let b = B(),
    s = snapshot(),
    x = closingIssues();
  if (!x.ready || x.remaining || x.unposted || x.unallocated || !x.recon || !x.quality || b.closed[st.month])
    return false;
  let ls = [];
  for (const a of accounts()) {
    if (!["income", "expense"].includes(a[2])) continue;
    let n = s.bal[a[0]] || 0;
    if (n < 0) ls.push(line(a[0], -n, 0));
    if (n > 0) ls.push(line(a[0], 0, n));
  }
  if (ls.length) {
    let d = ls.reduce((n, l) => n + parseFen(l.d) - parseFen(l.c), 0);
    if (d) ls.push(line("3103", d < 0 ? -d : 0, d > 0 ? d : 0));
    let date = st.month + "-" + new Date(+st.month.slice(0, 4), +st.month.slice(5, 7), 0).getDate();
    b.closing.push({
      date,
      summary: "本月损益结转",
      lines: ls,
      status: "posted",
      ref: "记-" + String(++b.lastSeq).padStart(4, "0"),
      review: "独立质控（演示）",
      id: "close-" + st.month,
      kind: "close",
    });
  }
  b.closed[st.month] = true;
  return true;
}
function ensureActive() {
  st.pane = "list";
  if (!D()) st.active = docs()[0]?.id || null;
  st.marked = [];
  st.query = "";
  st.filter = "all";
  st.statusFilter = "all";
  st.drill = null;
}
function sortedDocs() {
  return docs()
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
}
function selectMonth(m) {
  if (m < B().start || m > "2026-12") {
    render();
    msg("演示期间为 " + B().start + " 至 2026-12。", true);
    return;
  }
  st.month = m;
  ensureActive();
  render();
}
function changeMonth(delta) {
  let [year, month] = st.month.split("-").map(Number);
  let date = new Date(year, month - 1 + delta, 1);
  selectMonth(date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0"));
}
