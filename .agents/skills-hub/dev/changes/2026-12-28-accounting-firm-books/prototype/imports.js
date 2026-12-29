"use strict";
// Narrow CSV/TSV profile. Mirrors the row/token approach of d3-dsv and the ledger import limits.
// Source versions and the stricter error policy are recorded in source/reuse.md.
const columns = ["日期", "类型", "往来单位", "摘要", "金额", "编号", "附件名", "不含税额", "税额"];
const examples = {
  invoice: [
    [
      "25",
      "销售",
      "示例商行",
      "顾问服务验收",
      "530.00",
      "26310000000000009981",
      "服务票.pdf|服务票.xml",
      "500.00",
      "30.00",
    ],
    ["26", "费用", "示例供应商", "办公文具", "90.00", "26310000000000009982", "文具票.pdf", "", ""],
  ],
  bank: [
    ["26", "收款", "示例商行", "收到顾问费", "530.00", "DEMO-BANK-030", "回单-030.pdf", "", ""],
    ["27", "付款", "示例供应商", "支付办公款", "90.00", "DEMO-BANK-031", "回单-031.pdf", "", ""],
  ],
};
function exampleRows(k) {
  return examples[k].map(([day, ...r]) => [st.month + "-" + day, ...r]);
}
function readRows(text) {
  const data = [],
    sep = text.split(/\r?\n/)[0].includes("\t") ? "\t" : ",";
  let row = [],
    s = "",
    quoted = false,
    after = false;
  if (text.length > 524288) throw Error("文本超过 512 KiB，请拆批。");
  for (let i = 0; i <= text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (!c) throw Error("引号未闭合。");
      if (c !== '"') s += c;
      else if (text[i + 1] === '"') {
        s += '"';
        i++;
      } else {
        quoted = false;
        after = true;
      }
    } else if (c === sep || c === "\n" || c === "\r" || !c) {
      row.push(s.trim());
      s = "";
      after = false;
      if (row.length > 24) throw Error("请保留 24 列以内。");
      if (c !== sep) {
        if (row.some(Boolean)) data.push(row);
        row = [];
        if (c === "\r" && text[i + 1] === "\n") i++;
        if (data.length > 501) throw Error("每批最多 500 行。");
      }
    } else if (c === '"' && !s && !after) quoted = true;
    else if (after || c === '"') throw Error("检查第 " + (data.length + 1) + " 条记录的引号。");
    else s += c;
  }
  return data;
}
const bankKind = (k) => ["receipt", "payment", "fee"].includes(k);
function identity(k, no) {
  return (bankKind(k) ? "bank" : k === "memo" ? "memo" : "invoice") + "|" + no;
}
function parseImport(text) {
  const data = [],
    errors = [];
  let header, rows;
  try {
    [header, ...rows] = readRows(text.replace(/^\uFEFF/, ""));
  } catch (e) {
    return { data, errors: [e.message] };
  }
  if (
    !header ||
    !rows.length ||
    new Set(header).size !== header.length ||
    columns.slice(0, 6).some((c) => !header.includes(c))
  )
    return { data, errors: ["请填写标题行及数据，列名不可重复。必填列为 " + columns.slice(0, 6).join("、") + "。"] };
  const keys = new Map(B().docs.map((d) => [identity(d.kind, d.number), d]));
  for (const [i, r] of rows.entries()) {
    let [date, kind, party, summary, amt, number, files, base, tax] = columns.map(
      (col) => r[header.indexOf(col)] || "",
    );
    const fail = (reason) => errors.push("第 " + (i + 2) + " 行 · " + reason);
    const k = { 销售: "sale", 费用: "purchase", 收款: "receipt", 付款: "payment", 手续费: "fee", 其他: "memo" }[kind];
    if (!Object.hasOwn(titles, k) || !party || !summary || !number || r.length !== header.length) {
      fail("缺必填值、类型或列数不对");
      continue;
    }
    if (
      !/^\d{4}-\d\d-\d\d$/.test(date) ||
      !date.startsWith(st.month + "-") ||
      !(+date.slice(-2) >= 1 && +date.slice(-2) <= new Date(2026, +st.month.slice(-2), 0).getDate())
    ) {
      fail("日期无效或超出本月");
      continue;
    }
    const n = parseFen(amt),
      net = parseFen(base),
      t = parseFen(tax);
    if (
      !n ||
      ((base || tax) && (!base || !tax || net == null || t == null || net + t !== n || !invoice({ kind: k })))
    ) {
      fail("请检查正金额、两位小数和价税合计");
      continue;
    }
    if (
      [party, summary, number, files].some((x) => /^[=+@-]/.test(x) || x.length > 160) ||
      /^\d+(\.\d+)?e[+-]\d+$/i.test(number)
    ) {
      fail("核对文本编号和内容，不接受公式或科学计数");
      continue;
    }
    const key = identity(k, number),
      old = keys.get(key);
    const d = {
      kind: k,
      date,
      party,
      summary,
      n,
      number,
      attach: files.split(/[|,，]/).filter(Boolean),
      dup: !!old,
      ...(base ? { net, tax: t } : {}),
    };
    if (old && ["date", "party", "kind", "n", "net", "tax"].some((k) => old[k] !== d[k])) {
      fail("同编号要素冲突，请核对原单");
      continue;
    }
    data.push(d);
    keys.set(key, d);
  }
  return { data, errors };
}
let importRows = null,
  loadToken = 0;
function readingImport(busy) {
  $("import-info").setAttribute("aria-busy", String(busy));
  for (const btn of $("dialog").querySelectorAll('[data-a="dialog-ok"],[data-a="import-preview"]')) btn.disabled = busy;
}
function invalidateImport() {
  loadToken++;
  importRows = null;
  if ($("import-info")) {
    readingImport(false);
    $("import-info").textContent = "待预览";
    $("import-rows").innerHTML = "";
    dmsg("");
  }
}
async function readFile(input) {
  const f = input.files[0];
  if (!f) return;
  invalidateImport();
  const token = loadToken,
    box = $("imp-text");
  box.value = "";
  mapBank();
  if (f.size > 524288 || !/\.(csv|tsv)$/i.test(f.name)) return dmsg("请用 512 KiB 以内的 CSV 或 TSV 合成文件。");
  readingImport(true);
  $("import-info").textContent = "读取中…";
  try {
    const value = new TextDecoder("utf-8", { fatal: true }).decode(await f.arrayBuffer());
    if (token !== loadToken || box !== $("imp-text") || !$("dialog").open) return;
    box.value = value;
    mapBank();
    previewImport();
  } catch {
    if (token === loadToken && box === $("imp-text") && $("dialog").open) {
      $("import-info").textContent = "读取失败";
      dmsg("无法解码，请另存为 UTF-8 后重选。");
    }
  } finally {
    if (token === loadToken && box === $("imp-text") && $("dialog").open) readingImport(false);
  }
}

const bankColumns = [
  ["date", "交易日期"],
  ["number", "流水号"],
  ["party", "对方户名"],
  ["summary", "摘要"],
  ["in", "收入"],
  ["out", "支出"],
  ["end", "余额"],
  ["currency", "币种"],
  ["kind", "业务类型（选填）"],
];
function mapBank() {
  const box = $("bank-map");
  if (!box) return;
  box.innerHTML = "";
  if ($("imp-mode").value !== "bank") return;
  let header;
  try {
    header = readRows($("imp-text").value.replace(/^\uFEFF/, ""))[0];
  } catch (e) {
    dmsg(e.message);
    return;
  }
  if (!header) return;
  if (header.some((x) => !x) || new Set(header).size !== header.length) return dmsg("请给每一列填写唯一标题。");
  const opening = B().ready ? amount(family(snapshot().begin, ["1002"])) || "0.00" : "";
  box.innerHTML =
    '<div class="field"><label for="stmt-start">对账单期初（元）</label><input id="stmt-start" inputmode="decimal" value="' +
    opening +
    '"></div>' +
    bankColumns
      .map(
        ([k, label]) =>
          '<div class="field"><label for="map-' +
          k +
          '">' +
          label +
          '</label><select id="map-' +
          k +
          '"><option value="">请选择列</option>' +
          header
            .map(
              (name, j) =>
                '<option value="' + j + '" ' + sel(name, label.split("（")[0]) + ">" + enc(name) + "</option>",
            )
            .join("") +
          "</select></div>",
      )
      .join("");
}
function parseBank(text) {
  const [header, ...rows] = readRows(text.replace(/^\uFEFF/, ""));
  const fail = (m) => {
    throw Error(m);
  };
  if (!header || !rows.length || !$("stmt-start")) fail("请先选择有标题的银行对账单。");
  const pairs = bankColumns.map(([k]) => [k, $("map-" + k).value]),
    used = pairs.filter((p) => p[1] !== "").map((p) => p[1]);
  if (used.length !== new Set(used).size || pairs.some(([k, i]) => i === "" && k !== "kind"))
    fail("请选择各列，每列只能使用一次。");
  let total = parseFen($("stmt-start").value),
    prior = "",
    income = 0,
    expense = 0;
  if (total == null || !$("stmt-start").value) fail("请核实银行对账单期初。");
  if (B().ready && total !== family(snapshot().begin, ["1002"])) fail("与账面期初不符，请先核实期初及未达账。");
  const expanded = [columns];
  rows.forEach((r, i) => {
    const row = Object.fromEntries(pairs.map(([k, j]) => [k, r[j] || ""]));
    const incoming = parseFen(row.in),
      outgoing = parseFen(row.out),
      end = parseFen(row.end);
    if (r.length !== header.length || !["人民币", "CNY"].includes(row.currency) || row.date < prior)
      fail("第 " + (i + 2) + " 行 · 请检查列数、人民币币种和日期顺序。");
    if (incoming == null || outgoing == null || !!incoming === !!outgoing)
      fail("第 " + (i + 2) + " 行 · 收入、支出只填一侧正金额。");
    total += incoming - outgoing;
    income += incoming;
    expense += outgoing;
    if (!row.end || end !== total) fail("第 " + (i + 2) + " 行 · 余额应为 " + fm(total) + "，请核对漏行或方向。");
    if (row.kind && !(incoming ? ["收款"] : ["付款", "手续费"]).includes(row.kind))
      fail("第 " + (i + 2) + " 行 · 业务类型与收支方向不符。");
    prior = row.date;
    expanded.push([
      row.date,
      row.kind || (incoming ? "收款" : "付款"),
      row.party,
      row.summary,
      amount(incoming || outgoing),
      row.number,
      "对账单第 " + (i + 2) + " 行",
      "",
      "",
    ]);
  });
  const parsed = parseImport(csvText(expanded));
  parsed.summary = "收入 " + fm(income) + " · 支出 " + fm(expense) + " · 单末 " + fm(total);
  return parsed;
}
function previewImport() {
  const text = $("imp-text").value;
  let x;
  try {
    x = $("imp-mode").value === "bank" ? parseBank(text) : parseImport(text);
  } catch (e) {
    invalidateImport();
    return dmsg(e.message);
  }
  importRows = { ...x, text };
  $("import-info").textContent =
    "新增 " +
    x.data.filter((d) => !d.dup).length +
    " · 已有 " +
    x.data.filter((d) => d.dup).length +
    " · 错误 " +
    x.errors.length +
    (x.summary ? " · " + x.summary : "");
  $("import-rows").innerHTML = x.data.length
    ? table(
        ["日期", "编号 / 摘要", "金额", "处理"],
        x.data.map((d) => [
          d.date,
          enc(d.number) + "<br>" + enc(d.summary),
          fm(d.n),
          badge(d.dup ? "已有编号" : "待核实", d.dup ? "warn" : "ok"),
        ]),
      )
    : "";
  dmsg(x.errors.slice(0, 4).join("。"));
  if (!x.errors.length) $("import-info").scrollIntoView({ block: "nearest" });
}
function openImport() {
  if (B().closed[st.month]) return msg("本月已锁", true);
  importRows = null;
  dialog(
    "导入资料 · " + st.month,
    "<p><strong>" +
      enc(B().name) +
      '</strong> · 仅用合成数据，文件只在当前页面读取。</p><label for="imp-mode">来源格式</label><select id="imp-mode"><option value="list">收件清单 · 发票或流水</option><option value="bank">银行对账单 · 指定收支列</option></select><label for="imp-file">选择 UTF-8 CSV / TSV，最多 500 行、512 KiB</label><input type="file" id="imp-file" accept=".csv,.tsv"><div id="imp-samples" class="row wrap">' +
      b("sample:invoice", "填入发票样例", "secondary", "file") +
      b("sample:bank", "填入流水样例", "secondary", "bank") +
      b("get-template", "下载模板", "link") +
      '</div><label for="imp-text">或从表格粘贴（含标题，可调换列顺序）</label><p class="muted tiny" id="list-help">' +
      columns.join("、") +
      '。单号请保留文本。类型可填销售、费用、收款、付款、手续费或其他。附件名用 | 隔开。</p><textarea id="imp-text" rows="5" spellcheck="false"></textarea><p class="tiny muted hidden" id="bank-help">单户单账户，按时间升序。请逐项核实列名与对账单期初，摘要不用于推断科目。示例保留对账单行号，不保存原件。</p><div id="bank-map"></div><div class="row wrap">' +
      b("import-preview", "预览导入", "secondary", "check") +
      '<span id="import-info" role="status"></span></div><div id="import-rows"></div>',
    "确认加入资料",
    () => {
      if (!importRows || importRows.text !== $("imp-text").value || importRows.errors.length)
        return dmsg("先预览并修正错误，整批尚未写入。");
      let fresh = importRows.data.filter((x) => !x.dup);
      if (!fresh.length) return dmsg("本批没有新资料。同号附件请在原资料上关联。");
      if (B().docs.length + fresh.length > 1000) return dmsg("本演示每账套最多 1,000 项资料。");
      for (const o of fresh) {
        const x = item("I" + ++seq, o.kind, o.date, o.party, o.summary, o.n, o.number, o.attach, {
          checked: false,
          net: o.net,
          tax: o.tax,
        });
        B().docs.push(x);
      }
      st.active = B().docs.at(-fresh.length).id;
      ensureActive();
      st.section = "work";
      closeDialog();
      rerender(
        "已加入 " + fresh.length + " 项待核资料，跳过 " + (importRows.data.length - fresh.length) + " 项已有编号。",
      );
    },
  );
}
document.addEventListener("input", (e) => {
  const t = e.target;
  if (t.id === "imp-mode") {
    const bank = t.value === "bank";
    for (const id of ["imp-samples", "list-help"]) $(id).classList.toggle("hidden", bank);
    $("bank-help").classList.toggle("hidden", !bank);
    invalidateImport();
    mapBank();
  }
  if (t.id === "imp-text") {
    $("imp-file").value = "";
    mapBank();
  }
  if (t.closest("#bank-map")) invalidateImport();
});
function appendSample(k) {
  let t = $("imp-text");
  invalidateImport();
  $("imp-file").value = "";
  const rows = exampleRows(k);
  if (!t.value.trim()) t.value = csvText([columns, ...rows]);
  else t.value = t.value.trimEnd() + "\n" + csvText(rows);
}
function templateDrafts() {
  const selected = docs().filter((d) => st.marked.includes(d.id));
  if (
    !selected.length ||
    selected.some((d) => d.voucher || d.need || !d.checked || !d.attach.length) ||
    B().closed[st.month]
  )
    return msg("请选择已核实、有依据且未编制的资料，已有草稿不会覆盖。", true);
  const recipes = [
    [
      "sale",
      "赊销服务 · 借应收，贷收入和已录税额",
      (d) => (d.net ? lines(["1122", d.n], ["5001", 0, d.net], ...(d.tax ? [["2221.01", 0, d.tax]] : [])) : []),
    ],
    ["purchase", "赊购办公用品 · 全额费用化，贷应付", (d) => lines(["5602", d.n], ["2202", 0, d.n])],
    ["receipt", "收往来款 · 借银行，贷应收", (d) => lines(["1002", d.n], ["1122", 0, d.n])],
    ["payment", "付往来款 · 借应付，贷银行", (d) => lines(["2202", d.n], ["1002", 0, d.n])],
    ["fee", "银行手续费 · 借财务费用，贷银行", (d) => lines(["5603", d.n], ["1002", 0, d.n])],
  ];
  dialog(
    "按指定分录制草稿",
    "<p>" +
      enc(B().name) +
      " · " +
      st.month +
      " · 共 " +
      selected.length +
      ' 笔</p><label for="recipe">请选择已确认的业务处理方式</label><select id="recipe"><option value="">请选择</option>' +
      recipes.map((r, i) => '<option value="' + i + '">' + r[1] + "</option>").join("") +
      "</select>" +
      table(
        ["编号", "摘要", "金额"],
        selected.map((x) => [enc(x.number), enc(x.summary), fm(x.n)]),
      ) +
      '<p class="tiny muted">逐笔生成可编辑草稿。流水仍需手工分配，审核前不进账表。</p>',
    "生成草稿",
    () => {
      const rule = recipes[$("recipe").value];
      if (!rule || selected.some((d) => d.kind !== rule[0] || !resolved(draft(d, rule[2](d))).valid))
        return dmsg("请选同类资料及可用末级科目。赊销需录全价税明细。");
      for (const d of selected) d.voucher = draft(d, rule[2](d));
      st.marked = [];
      st.active = selected[0].id;
      st.pane = "detail";
      closeDialog();
      rerender("已生成 " + selected.length + " 张未记账草稿。");
    },
  );
}
