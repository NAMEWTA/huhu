"use strict";
function rerender(m, e = false) {
  render();
  if (m) msg(m, e);
}
function setDirty(d) {
  st.pane = "detail";
  $("work").dataset.pane = st.pane;
  if (!st.dirty) {
    st.prior = clone(d.voucher);
    st.dirty = true;
  }
  if (!d.voucher) d.voucher = draft(d, [line(""), line("")]);
  if (["review", "approved"].includes(d.voucher.status)) {
    d.voucher.status = "draft";
    d.voucher.review = "";
  }
}
function save(silent = false) {
  let d = D();
  if (!d || d.voucher?.status === "posted" || B().closed[st.month]) return false;
  if (!d.voucher) d.voucher = draft(d, [line(""), line("")]);
  if (["review", "approved"].includes(d.voucher.status) && !st.dirty) {
    if (!silent) msg("凭证已处于复核流程，无需重存");
    return true;
  }
  d.voucher.status = "draft";
  st.dirty = false;
  st.prior = null;
  if (!silent) rerender("草稿已保存在 " + B().name + " / " + st.month + "；还未记账");
  return true;
}
function chooseBook() {
  dialog(
    "选择公司账本",
    '<input id="book-search" type="search" aria-label="搜索公司账本" placeholder="搜索公司全称或账套编号"><select id="book-filter" aria-label="筛选账套"><option value="all">全部账套</option><option value="todo">有待处理资料</option><option value="opening">待接账</option><option value="ready">已启用</option></select><div id="book-count" role="status" class="tiny muted"></div><div id="chooser" class="chooser"></div><p class="tiny muted">一个公司一本独立账。新增的账不会继承其他公司的凭证、原件或余额。</p>' +
      b("new-book", "新建公司账本", "secondary", "plus"),
    "",
    null,
  );
  renderChooser();
}
function renderChooser(page = 0) {
  const q = $("book-search").value.toLowerCase().trim(),
    mode = $("book-filter").value;
  const list = st.books.filter(
    (x) =>
      (x.name + " " + x.id).toLowerCase().includes(q) &&
      (mode === "all" ||
        (mode === "todo" && x.docs.some((d) => d.voucher?.status !== "posted")) ||
        (mode === "opening" && !x.ready) ||
        (mode === "ready" && x.ready)),
  );
  const begin = page * 30,
    end = Math.min(list.length, begin + 30);
  $("book-count").textContent =
    "匹配 " +
    list.length +
    " / " +
    st.books.length +
    " 个账套" +
    (list.length ? " · 显示 " + (begin + 1) + "–" + end : "");
  const box = $("chooser");
  box.innerHTML =
    list
      .slice(begin, end)
      .map(
        (x) =>
          '<button type="button" data-a="book:' +
          x.id +
          '"><span class="book-icon">' +
          enc(x.name.slice(0, 1)) +
          '</span><span class="grow ell" title="' +
          enc(x.name) +
          '">' +
          enc(x.name) +
          "</span>" +
          badge(x.ready ? "已启用" : "待接账", x.ready ? "ok" : "warn") +
          badge(x.id) +
          (x.id === st.selected ? I("check") : "") +
          "</button>",
      )
      .join("") || '<p class="muted">没有匹配公司。</p>';
  if (page > 0) box.insertAdjacentHTML("afterbegin", b("book-page:" + (page - 1), "上 30 户", "secondary"));
  if (end < list.length) box.insertAdjacentHTML("beforeend", b("book-page:" + (page + 1), "下 30 户", "secondary"));
  box.scrollTop = 0;
}
function switchBook(id) {
  st.selected = id;
  st.month = B().lastMonth || B().start;
  st.reportScope = "month";
  st.section = id === "006" ? "reports" : B().ready || B().docs.length ? "work" : "opening";
  st.active = null;
  ensureActive();
  render();
}
function createBook() {
  dialog(
    "新建公司账本",
    '<div class="field"><label for="new-name">公司名称（仅用虚构名称）</label><input id="new-name" maxlength="60" autofocus></div><div class="field"><label for="new-start">启用月份</label><input type="month" id="new-start" value="' +
      st.month +
      '" min="2026-01" max="2026-12"></div><p class="note-box">仅演示人民币、小企业会计准则。创建后录入上期余额及往来明细，也可以先收件。</p>',
    "创建并接账",
    () => {
      const name = $("new-name").value.trim(),
        m = $("new-start").value;
      if (!name || !/^2026-(0[1-9]|1[0-2])$/.test(m)) return dmsg("填写名称和 2026 年的启用月份。");
      if (st.books.some((x) => x.name === name)) return dmsg("已存在同名账本，请先核对。");
      const book = bookFixture(st.books.length + 1, name, null, [], m);
      st.books.push(book);
      closeDialog();
      switchBook(book.id);
    },
  );
}
function manual() {
  if (B().closed[st.month]) return msg("该月已经结账", true);
  dialog(
    "手工录入原始资料",
    '<div class="two"><div class="field"><label for="m-kind">资料类型</label><select id="m-kind">' +
      Object.entries(titles)
        .map(([k, t]) => '<option value="' + k + '">' + t + "</option>")
        .join("") +
      '</select></div><div class="field"><label for="m-date">业务日期</label><input type="date" id="m-date" value="' +
      st.month +
      '-01"></div><div class="field"><label for="m-party">往来单位/依据</label><input id="m-party" maxlength="80" placeholder="合成往来单位"></div><div class="field"><label for="m-number">发票号 / 流水号 / 内部编号</label><input id="m-number" maxlength="64" placeholder="手工填写，不自动识别"></div><div class="field"><label for="m-sum">金额 / 价税合计（元）</label><input id="m-sum" inputmode="decimal" placeholder="0.00"></div><div class="field"><label for="m-text">业务摘要</label><input id="m-text" maxlength="100" placeholder="业务说明"></div></div><div class="two"><label class="field">不含税金额（选填）<input id="m-base" inputmode="decimal"></label><label class="field">税额（选填）<input id="m-tax" inputmode="decimal"></label></div><div class="field"><label for="m-files">模拟原件名称（多份用逗号分隔）</label><input id="m-files" placeholder="示例发票.pdf,示例发票.xml"></div><label class="field">从测试资料选取名称（可多选）<input type="file" multiple id="m-pick" accept=".pdf,.ofd,.xml,.jpg,.png"></label><div class="note-box">仅登记名称，不读取原件内容。请用合成资料，原件核实和金额判断由会计完成。</div>',
    "加入本月资料",
    () => {
      let k = $("m-kind").value,
        date = $("m-date").value,
        party = $("m-party").value.trim(),
        num = $("m-number").value.trim(),
        n = parseFen($("m-sum").value),
        text = $("m-text").value.trim(),
        files = $("m-files")
          .value.split(/[,，]/)
          .map((a) => a.trim())
          .filter(Boolean);
      if (B().docs.length >= 1000) return dmsg("本演示每账套最多 1,000 项资料。");
      if (!date.startsWith(st.month + "-") || !party || !num || !text || n === null || n <= 0)
        return dmsg("日期须属于本月；往来单位、编号、摘要与正金额为必填。");
      const base = $("m-base").value,
        t = $("m-tax").value,
        net = parseFen(base),
        tax = parseFen(t);
      if ((base || t) && (!invoice({ kind: k }) || !base || !t || tax === null || net === null || net + tax !== n))
        return dmsg("发票需同时录入不含税金额和税额，两项相加应与价税合计一致。");
      if (B().docs.some((x) => identity(x.kind, x.number) === identity(k, num)))
        return dmsg("本账已有相同编号，请核对原资料；不会重复加入。");
      let d = item("M" + ++seq, k, date, party, text, n, num, files, { checked: false, ...(base ? { net, tax } : {}) });
      B().docs.push(d);
      st.active = d.id;
      st.section = "work";
      st.pane = "detail";
      st.filter = "all";
      st.statusFilter = "all";
      st.query = "";
      closeDialog();
      rerender("已加入手工资料，待核实、未记账。");
    },
  );
}

function matchDialog() {
  let d = D();
  if (!d || !["receipt", "payment"].includes(d.kind) || d.voucher?.status === "posted" || B().closed[st.month]) return;
  let targets = targetsFor(d);
  dialog(
    "手工分配银行交易",
    "<p><strong>" +
      enc(d.summary) +
      "</strong> · 金额 " +
      fm(d.n) +
      ' 元</p><p class="tiny muted">同一往来单位的期初未清项和已入账往来。若清单为空，请核对名称、方向及原凭证。保存分配不改变账簿。</p>' +
      table(
        ["来源单据", "可分配余额", "本次分配（元）"],
        targets.map((x) => [
          enc(x.summary) + "<br><span class='tiny muted'>" + enc(x.party) + " · " + x.date + "</span>",
          fm(x.n - allocated(x, d.id)),
          '<input data-allocation="' +
            x.id +
            '" aria-label="' +
            enc(x.summary) +
            '本次分配" inputmode="decimal" placeholder="0.00" value="' +
            amount(d.alloc.find((a) => a.id === x.id)?.n || 0) +
            '">',
        ]),
      ) +
      '<p id="alloc-total" class="note-box">已分配 ' +
      fm(matched(d)) +
      " / " +
      fm(d.n) +
      "</p>",
    "保存关联",
    () => {
      let list = [];
      for (const e of document.querySelectorAll("[data-allocation]")) {
        let n = parseFen(e.value),
          x = targets.find((t) => t.id === e.dataset.allocation);
        if (n === null || n > x.n - allocated(x, d.id)) return dmsg("单据分配额无效或超出可分配余额。");
        if (n > 0) list.push({ id: x.id, n });
      }
      let total = list.reduce((s, a) => s + a.n, 0);
      if (total > d.n) return dmsg("分配合计超过本笔银行交易金额。");
      d.alloc = list;
      if (["review", "approved"].includes(d.voucher?.status)) {
        d.voucher.status = "draft";
        d.voucher.review = "";
      }
      closeDialog();
      rerender("手工关联已保存：分配 " + fm(total) + "；剩余 " + fm(d.n - total) + "。尚未影响账簿。");
    },
  );
}
function showVoucher(id) {
  let v = posted().find((v) => v.id === id);
  if (!v) return;
  dialog(
    v.ref + " · " + v.summary,
    "<p>" +
      v.date +
      " · " +
      enc(B().name) +
      " · 已记账（只读）</p>" +
      table(
        ["会计科目", "借方（元）", "贷方（元）"],
        v.lines.map((l) => [enc(acctLabel(l.acc)), fm(parseFen(l.d) || 0), fm(parseFen(l.c) || 0)]),
      ) +
      (v.source
        ? b("go:" + v.source.id, "查看原始资料", "secondary", "file")
        : "<span class='muted'>月末结转凭证</span>"),
    "",
    null,
  );
}
function showDrill(key) {
  dialog(acctLabel(key) + " · " + st.month, movements(key), "", null);
}
function parentUsed(k) {
  return B().form.rows.some((r) => r.k === k) || B().docs.some((d) => d.voucher?.lines.some((l) => l.acc === k));
}
function accountDialog(template = false) {
  dialog(
    template ? "新增事务所明细模板" : "新增当前账套明细",
    '<div class="field"><label for="acc-parent">上级科目</label><select id="acc-parent">' +
      AC.filter((x) => ["5602", "5603", "5001", "1122", "2202"].includes(x[0]))
        .map((x) => '<option value="' + x[0] + '">' + enc(x[0] + " " + x[1]) + "</option>")
        .join("") +
      '</select></div><div class="field"><label for="acc-code">细项编号（两位）</label><input id="acc-code" placeholder="01" maxlength="2"></div><div class="field"><label for="acc-name">明细名称</label><input id="acc-name" maxlength="40" placeholder="办公费"></div><p class="tiny muted">已录入期初、草稿或凭证的科目不能改为非末级。</p>',
    "保存明细",
    () => {
      let parent = AC.find((a) => a[0] === $("acc-parent").value),
        x = $("acc-code").value,
        n = $("acc-name").value.trim(),
        code = parent[0] + "." + x,
        list = template ? st.templates : B().extras;
      if (!/^\d\d$/.test(x) || !n || list.some((a) => a[0] === code) || AC.some((a) => a[0] === code))
        return dmsg("检查两位编号、名称及重复。");
      if (!template && parentUsed(parent[0])) return dmsg("上级科目已有余额或发生，不允许直接改为非末级。");
      list.push([code, parent[1] + " / " + n, parent[2]]);
      closeDialog();
      rerender(template ? "全局模板已保存，其他账套仍不变。" : "仅当前账套已新增。");
    },
  );
}
function nextSource(dir = 1, afterPost = false) {
  let list = afterPost ? sortedDocs() : filtered(),
    i = list.findIndex((d) => d.id === st.active),
    arr = afterPost
      ? list
          .slice(i + 1)
          .concat(list.slice(0, i))
          .filter((d) => d.voucher?.status !== "posted")
      : list;
  let target = afterPost ? arr[0] : arr[i + dir];
  if (target) {
    st.active = target.id;
    st.dirty = false;
    st.prior = null;
    if (afterPost && !filtered().includes(target)) {
      st.query = "";
      st.filter = "all";
      st.statusFilter = "all";
    }
    return true;
  }
  return false;
}
function act(a) {
  if (a.startsWith("hub:")) return hubAction(a.slice(4));
  let d = D(),
    bk = B(),
    v = d?.voucher;
  if (a.startsWith("book-page:")) {
    renderChooser(+a.split(":")[1]);
    return;
  }
  if (a.startsWith("sample-book:") || a.startsWith("book:")) {
    closeDialog();
    guard(() => {
      bk.lastMonth = st.month;
      switchBook(a.split(":")[1]);
    });
    return;
  }
  if (a.startsWith("explain:")) {
    explain(...a.split(":").slice(1));
    return;
  }
  if (a === "export") {
    exportSheets();
    return;
  }
  if (a === "get-template") {
    downloadText(
      "合成收件模板-" + st.month + ".csv",
      csvText([columns, ...exampleRows("invoice"), ...exampleRows("bank")]),
    );
    return;
  }
  if (a === "batch-draft") {
    guard(templateDrafts);
    return;
  }
  if (a.startsWith("opening-") || a.startsWith("open-") || a.startsWith("remove-") || a === "aux-add") {
    openingAct(a);
    return;
  }

  if (a === "dialog-cancel") {
    const had = !!pendingNav;
    pendingNav = null;
    closeDialog();
    if (had && $("month")) $("month").value = st.month;
    return;
  }
  if (a === "dialog-ok") {
    dialogAction?.();
    return;
  }
  if (a === "discard") {
    if (d) d.voucher = st.prior;
    st.prior = null;
    st.dirty = false;
    closeDialog();
    let cb = pendingNav;
    pendingNav = null;
    cb?.();
    return;
  }
  if (a.startsWith("nav:")) {
    let s = a.slice(4);
    closeDialog();
    guard(() => {
      st.section = s;
      st.pane = "list";
      $("workspace").scrollTop = 0;
      render();
    });
    return;
  }
  if (a.startsWith("go:")) {
    let id = a.slice(3);
    closeDialog();
    guard(() => {
      let src = bk.docs.find((x) => x.id === id);
      if (src) {
        st.month = src.date.slice(0, 7);
        st.active = id;
        st.section = "work";
        st.pane = "detail";
        st.filter = "all";
        st.statusFilter = "all";
        st.query = "";
        render();
      }
    });
    return;
  }
  if (a.startsWith("voucher:")) {
    showVoucher(a.slice(8));
    return;
  }
  if (a.startsWith("drill:")) {
    showDrill(a.slice(6));
    return;
  }
  if (a === "choose-book") {
    guard(chooseBook);
    return;
  }
  if (a === "new-book") {
    closeDialog();
    guard(createBook);
    return;
  }

  if (a === "prev" || a === "next") {
    guard(() => {
      changeMonth(a === "prev" ? -1 : 1);
    });
    return;
  }
  if (a === "source-prev" || a === "source-next") {
    guard(() => {
      nextSource(a === "source-prev" ? -1 : 1);
      render();
    });
    return;
  }
  if (a === "back-list") {
    guard(() => {
      st.pane = "list";
      render();
      const row = document.querySelector("tr[data-active=true]") || $("q");
      row.focus({ preventScroll: true });
      row.scrollIntoView({ block: "nearest" });
    });
    return;
  }
  if (a === "clear-filters" || a.startsWith("filter:")) {
    if (a === "clear-filters") {
      st.query = $("q").value = "";
      st.statusFilter = $("status-filter").value = "all";
      st.filter = "all";
      $("q").focus();
    } else {
      if (st.filter === a.slice(7)) return;
      st.filter = a.slice(7);
    }
    refreshQueue();
    return;
  }
  if (a === "manual" || a === "import") {
    guard(a === "manual" ? manual : openImport);
    return;
  }
  if (a.startsWith("sample:")) {
    appendSample(a.split(":")[1]);
    return;
  }
  if (a === "import-preview") {
    previewImport();
    return;
  }
  if (a === "bank-check") {
    if (bk.closed[st.month]) return msg("本月已锁，保留原银行核对记录。");
    let p = snapshot(),
      expected = bankStatement();
    dialog(
      "银行存款余额核对",
      "<p>账面余额 <strong>" +
        fm(p.bal[1002] || 0) +
        "</strong> 元，按流水推算期末 " +
        fm(expected) +
        ' 元。</p><div class="field"><label for="bank-end">手工确认对账单期末余额（元）</label><input inputmode="decimal" id="bank-end" placeholder="请照对账单输入"></div><p class="tiny muted">若不一致，返回流水核实，实际软件需编余额调节表。原型不自动制造差额凭证。</p>',
      "确认核对",
      () => {
        let n = parseFen($("bank-end").value);
        if (n === null || n !== expected || n !== family(snapshot().bal, ["1002"]) || $("bank-end").value === "")
          return dmsg("余额不平，请返回核对流水/凭证（没有自动补差）。");
        bk.reconciled[st.month] = true;
        closeDialog();
        rerender("银行账面与样例对账余额一致。");
      },
    );
    return;
  }
  if (a === "quality") {
    if (bk.closed[st.month]) return msg("本月已锁，保留原质控记录。");
    let x = closingIssues();
    if (!x.ready || x.remaining || x.unposted || x.unallocated || !x.recon)
      return msg("资料、匹配、记账与银行核对完成后才可登记质控", true);
    dialog(
      "独立质控记录",
      '<div class="field"><label>复核方式</label><select id="quality-person"><option value="self">项目负责人（不可兼任）</option><option value="independent">独立复核人（合成演示）</option></select></div><p class="tiny muted">演示不冒充法定签名。正式实施需真实身份和可追溯的复核记录。</p>',
      "记录复核",
      () => {
        if ($("quality-person").value === "self") return dmsg("同一项目负责人不能同时担任质量控制人员。");
        bk.quality[st.month] = true;
        closeDialog();
        rerender("已登记独立质控样例。");
      },
    );
    return;
  }
  if (a === "close-period") {
    if (bk.closed[st.month]) return msg(st.month + " 已锁账；重复结账不再产生凭证。");
    let x = closingIssues();
    if (!x.ready || x.remaining || x.unposted || x.unallocated || !x.recon || !x.quality)
      return msg("月末检查仍有待处理事项，不能结账。", true);
    dialog(
      "确认锁定 " + st.month,
      "<p>为 " + enc(bk.name) + " 生成损益结转并锁定本月。已记账凭证与报表依据保留，演示不支持反结账。</p>",
      "确认结账",
      () => {
        if (!addClosing()) return dmsg("条件发生变化，结账未执行。");
        closeDialog();
        rerender("损益结转已登记，本月锁定。");
      },
    );
    return;
  }
  if (a === "pack") {
    if (!bk.closed[st.month] || !bk.quality[st.month]) return msg("须先月结及独立质控。", true);
    let f = (bk.filing[st.month] ||= {});
    f.pack = true;
    bk.filing[st.month] = f;
    dialog(
      "申报资料包 · 示例清单",
      "<p><strong>" +
        enc(bk.name) +
        "</strong> · " +
        st.month +
        '</p><ul><li>资产负债表与利润表（底稿）</li><li>科目余额、凭证索引与原件索引</li><li>银行核对记录与差异说明</li><li>待会计核实：税会调整及社保基数</li></ul><p class="note-box">只预览清单，不发送任何文件，实际税费仍由用户人工处理。</p>',
      "完成预览",
      () => {
        closeDialog();
        rerender("资料包已预览，仍待人工办理。");
      },
    );
    return;
  }
  if (a === "file-submit" || a === "file-receipt") {
    let f = bk.filing[st.month];
    if (!f?.pack) return msg("先生成申报资料包预览。", true);
    if (a === "file-receipt" && !f.submitted) return msg("尚未记录人工提交。", true);
    dialog(
      a === "file-submit" ? "登记人工提交" : "登记受理回执",
      '<div class="field"><label for="fileref">输入演示编号（DEMO-数字）</label><input id="fileref" placeholder="DEMO-001"></div><p class="tiny muted">税局与社保各自办理，绝不输入政府网站凭据。</p>',
      "登记",
      () => {
        let z = $("fileref").value;
        if (!/^DEMO-\d{1,8}$/.test(z)) return dmsg("只允许合成 DEMO 编号。");
        if (a === "file-submit") {
          f.submitted = true;
          f.submitRef = z;
        } else f.receipt = z;
        closeDialog();
        rerender("人工记录已保存，不代表已缴款。");
      },
    );
    return;
  }
  if (a === "add-account" || a === "template-account") {
    accountDialog(a === "template-account");
    return;
  }
  if (a === "adopt") {
    let fresh = st.templates.filter((x) => !accounts().some((y) => y[0] === x[0]) && !parentUsed(x[0].split(".")[0]));
    dialog(
      "采纳全局科目明细",
      fresh.length
        ? "<p>以下细项只写入 " +
            enc(bk.name) +
            "；未选账本不会变化。</p>" +
            fresh.map((x) => "<div>" + enc(x[0] + " " + x[1]) + "</div>").join("")
        : "<p>没有可采纳的细项（或父级已发生，需另行调整）。</p>",
      fresh.length ? "采纳到本账" : "",
      () => {
        bk.extras.push(...clone(fresh));
        closeDialog();
        rerender("已采纳到本公司账本。");
      },
    );
    return;
  }
  if (a === "batch-check" || a === "batch-need") {
    if (st.dirty) return guard(() => act(a));
    if (!st.marked.length) return msg("请先勾选原始资料。", true);
    let list = docs().filter((x) => st.marked.includes(x.id) && x.voucher?.status !== "posted");
    if (bk.closed[st.month] || !list.length) return msg("已记账或已结账的资料不可更改。", true);
    dialog(
      "确认批量操作",
      "<p>仅处理当前账本当前月份的 " +
        list.length +
        " 项资料 " +
        (a === "batch-check" ? "标记原始资料已核实" : "标记待补资料") +
        "，不自动编凭证、不记账。</p>",
      "确认",
      () => {
        list.forEach((x) => {
          x.checked = a === "batch-check";
          x.need = a === "batch-need";
          if (["review", "approved"].includes(x.voucher?.status)) {
            x.voucher.status = "draft";
            x.voucher.review = "";
          }
        });
        st.marked = [];
        closeDialog();
        rerender("批量操作完成。");
      },
    );
    return;
  }
  if (!d) return;
  if (a.startsWith("file:")) {
    let i = Number(a.split(":")[1]);
    dialog(
      "附件预览 · " + d.attach[i],
      paper(d) + '<p class="tiny muted">按已录入字段生成合成预览，未读取 PDF、OFD 或 XML 原文件。</p>',
      "",
      null,
    );
    return;
  }
  if (a === "add-attach") {
    if (st.dirty) return guard(() => act(a));
    dialog(
      "关联模拟附件",
      '<div class="field"><label for="attach-name">模拟附件文件名</label><input id="attach-name" placeholder="演示补充说明.pdf"></div>',
      "关联",
      () => {
        let n = $("attach-name").value.trim();
        if (!n || d.attach.includes(n)) return dmsg("请填写不同的模拟文件名。");
        d.attach.push(n);
        if (["review", "approved"].includes(d.voucher?.status)) {
          d.voucher.status = "draft";
          d.voucher.review = "";
        }
        closeDialog();
        rerender("已关联模拟附件。");
      },
    );
    return;
  }
  if (a === "match") {
    guard(matchDialog);
    return;
  }
  if (a === "check-source" || a === "need-source") {
    if (st.dirty) return guard(() => act(a));
    d.checked = a === "check-source";
    d.need = a === "need-source";
    if (v?.status === "review" || v?.status === "approved") {
      v.status = "draft";
      v.review = "";
    }
    rerender(a === "check-source" ? "人工资料核实已记录；未记账。" : "待补事项已保留。");
    return;
  }
  if (a === "correct") {
    if (v?.status !== "posted" || bk.closed[st.month]) return;
    if (bk.docs.some((x) => x.voucher?.original === v.ref)) return msg("此凭证已有更正记录，请先核对。", true);
    dialog(
      "以更正凭证保留原分录",
      "<p>将为 " + enc(v.ref) + " 生成一张反向草稿。原已记账凭证不删除、不修改；更正仍需复核。</p>",
      "生成更正草稿",
      () => {
        let n = item("R" + ++seq, "memo", st.month + "-28", d.party, "更正 " + v.ref, d.n, "更正-" + v.ref, [], {
          checked: true,
        });
        n.voucher = draft(
          n,
          v.lines.map((l) => ({ acc: l.acc, d: l.c, c: l.d })),
        );
        n.voucher.original = v.ref;
        bk.docs.push(n);
        st.active = n.id;
        closeDialog();
        rerender("已生成反向更正草稿，未记账。");
      },
    );
    return;
  }
  if (v?.status === "posted" || bk.closed[st.month]) return;
  if (a === "add-line" || a === "copy-line" || a.startsWith("del-line:")) {
    setDirty(d);
    v = d.voucher;
    if (a === "add-line") v.lines.push(line(""));
    if (a === "copy-line") v.lines.push(line(v.lines.at(-1)?.acc || ""));
    if (a.startsWith("del-line:") && v.lines.length > 2) v.lines.splice(Number(a.split(":")[1]), 1);
    render();
    return;
  }
  if (a === "save") {
    save();
    return;
  }
  if (a === "review") {
    let e = vld(d);
    if (e) return msg(e, true);
    d.voucher.status = "review";
    delete d.voucher.reason;
    st.dirty = false;
    st.prior = null;
    rerender("已提交样例凭证复核。");
    return;
  }
  if (a === "approve" && v?.status === "review") {
    dialog(
      "记录独立凭证复核",
      '<p>查看凭证分录与原始资料后，记录复核结果。为避免演示自批，请切换合成独立复核人。</p><select id="reviewer" aria-label="复核人"><option value="self">制证会计（当前人）</option><option value="independent">独立复核会计（合成）</option></select><button type="button" class="secondary" data-a="reject">退回修改</button>',
      "记录通过",
      () => {
        if ($("reviewer").value !== "independent") return dmsg("当前制证人不能在演示中模拟独立复核。");
        let e = vld(d);
        if (e) return dmsg(e);
        v.status = "approved";
        v.review = "独立复核会计（合成）";
        closeDialog();
        rerender("已登记独立复核记录，等待记账。");
      },
    );
    return;
  }
  if (a === "reject" && v?.status === "review") {
    dialog(
      "退回凭证",
      '<label class="field">退回原因<input id="reject-note" maxlength="120"></label>',
      "退回草稿",
      () => {
        const reason = $("reject-note").value.trim();
        if (!reason) return dmsg("填写修改原因");
        v.status = "draft";
        v.reason = reason;
        closeDialog();
        rerender("凭证已退回");
      },
    );
    return;
  }
  if (a === "post") {
    let e = vld(d);
    if (e || v?.status !== "approved") return msg(e || "凭证未获审核。", true);
    v.status = "posted";
    v.ref = "记-" + String(++bk.lastSeq).padStart(4, "0");
    st.dirty = false;
    for (const m of Object.keys(bk.reconciled))
      if (m >= st.month) {
        delete bk.reconciled[m];
        delete bk.quality[m];
      }
    let ref = v.ref;
    const next = nextSource(1, true);
    rerender(ref + (next ? " 已记账，已跳到下一项待处理资料。" : " 已记账。本月资料已全部记账，可去月末结账。"));
    return;
  }
}
function openSource(id, keyboard = false) {
  const go = () => {
    st.active = id;
    st.pane = "detail";
    render();
    if (motion.stacked()) {
      const detail = document.querySelector(".detail-pane");
      detail.scrollIntoView({ block: "start" });
      if (keyboard) detail.querySelector(".back-list")?.focus({ preventScroll: true });
    } else if (keyboard) {
      const row = document.querySelector("tr[data-active=true]");
      row?.focus({ preventScroll: true });
      row?.scrollIntoView({ block: "nearest" });
    }
  };
  if (id !== st.active) guard(go);
  else if (motion.stacked()) go();
}
$("side-toggle").innerHTML = I("menu");
$("side-close").innerHTML = I("collapse");
$("theme").innerHTML = I("sun");
$("reset").innerHTML = I("reset");
document.querySelectorAll("[data-icon]").forEach((x) => (x.innerHTML = I(x.dataset.icon)));
const screenNarrow = matchMedia("(max-width: 1080px)");
function sidebar(open, moveFocus = true) {
  const app = document.querySelector(".hu-app");
  const floating = screenNarrow.matches && open;
  app.dataset.sidebar = open ? "expanded" : "collapsed";
  $("side-toggle").setAttribute("aria-expanded", String(open));
  $("scrim").hidden = !floating;
  for (const element of document.querySelectorAll(".shell-window-titlebar,#rail,#work")) element.inert = floating;
  if (moveFocus) (floating ? $("side-close") : $("side-toggle")).focus({ preventScroll: true });
}
screenNarrow.addEventListener("change", (e) => sidebar(!e.matches, false));
sidebar(!screenNarrow.matches, false);
$("side-toggle").onclick = () => sidebar($("side-toggle").getAttribute("aria-expanded") !== "true");
$("side-close").onclick = $("scrim").onclick = () => sidebar(false);
$("theme").onclick = () => {
  const dark = document.documentElement.dataset.mode !== "dark";
  document.documentElement.dataset.mode = dark ? "dark" : "light";
  $("theme").innerHTML = I(dark ? "moon" : "sun");
};
$("reset").onclick = () =>
  dialog("重置合成演示", "<p>清除本页面的试填、草稿和过账状态，恢复初始样例。不触碰真实文件。</p>", "重置", () => {
    closeDialog();
    st = initial();
    hub = newToolsDemo();
    seq = 100;
    render();
    msg("已恢复合成示例。");
  });
document.addEventListener("click", (e) => {
  let x = e.target.closest("[data-a]");
  if (x) {
    if (screenNarrow.matches && x.closest("#module-nav")) sidebar(false);
    act(x.dataset.a);
    return;
  }
  let tr = e.target.closest("tr[data-id]");
  if (tr && !e.target.closest("input,label")) openSource(tr.dataset.id);
});
document.addEventListener("input", (e) => {
  let t = e.target;
  if (t.id === "q") {
    st.query = t.value;
    refreshQueue();
    return;
  }
  if (t.id === "book-search") {
    renderChooser();
    return;
  }
  if (t.id === "imp-text") {
    invalidateImport();
    return;
  }
  if (t.dataset.allocation) {
    let xs = [...document.querySelectorAll("[data-allocation]")].map((x) => parseFen(x.value));
    $("alloc-total").textContent = xs.some((n) => n === null)
      ? "金额格式有误"
      : "已分配 " + fm(xs.reduce((s, n) => s + n, 0)) + " / " + fm(D().n);
    return;
  }
  let d = D();
  if (!d || d.voucher?.status === "posted" || B().closed[st.month]) return;
  if (t.id === "v-date" || t.id === "v-summary" || t.dataset.row != null) {
    setDirty(d);
    let v = d.voucher;
    if (t.id === "v-date") v.date = t.value;
    else if (t.id === "v-summary") v.summary = t.value;
    else {
      let l = v.lines[+t.dataset.row],
        k = t.dataset.col;
      if (k === "acc") {
        let value = t.value.trim(),
          a = accounts().find((a) => value === a[0] || value === a[0] + " " + a[1] || value === a[1]);
        l.acc = a ? a[0] : value;
        t.setAttribute("aria-invalid", String(!a && !!value));
      } else {
        l[k] = t.value;
        t.setAttribute("aria-invalid", String(parseFen(t.value) === null));
      }
    }
    if (!document.querySelector('[data-a="review"]') && v.status === "draft") {
      const x = document.querySelector('[data-a="approve"],[data-a="post"]');
      if (x) {
        x.dataset.a = "review";
        x.textContent = "重新送审";
      }
    }
    updateSum();
  }
});
document.addEventListener("change", (e) => {
  let t = e.target;
  if (t.id === "m-pick") {
    $("m-files").value = Array.from(t.files, (f) => f.name).join("，");
    return;
  }
  if (t.id === "imp-file") {
    readFile(t);
    return;
  }
  if (t.id === "book-filter") {
    renderChooser();
    return;
  }
  if (t.id === "month") {
    let value = t.value;
    if (!/^20\d\d-(0[1-9]|1[0-2])$/.test(value)) {
      render();
      return;
    }
    guard(() => {
      selectMonth(value);
    });
    return;
  }
  if (t.id === "status-filter") {
    st.statusFilter = t.value;
    refreshQueue();
    return;
  }
  if (t.id === "report-scope") {
    st.reportScope = t.value;
    render();
    return;
  }
  if (t.id === "mark-all") {
    const rows = filtered();
    const marked = new Set(st.marked);
    for (const d of rows) t.checked ? marked.add(d.id) : marked.delete(d.id);
    st.marked = [...marked];
    document.querySelectorAll("[data-mark]").forEach((input) => (input.checked = t.checked));
    refreshMarked(rows);
    return;
  }
  if (t.dataset.mark) {
    let id = t.dataset.mark;
    if (t.checked && !st.marked.includes(id)) st.marked.push(id);
    else if (!t.checked) st.marked = st.marked.filter((x) => x !== id);
    refreshMarked();
  }
});
document.addEventListener("keydown", (e) => {
  if (e.isComposing || e.keyCode === 229 || $("dialog").open) return;
  if (!$("scrim").hidden) {
    if (e.key === "Escape") sidebar(false);
    return;
  }
  if (hub.app !== "books") return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
    e.preventDefault();
    act("choose-book");
    return;
  }
  if (
    e.key === "Escape" &&
    st.section === "work" &&
    motion.stacked() &&
    st.pane === "detail" &&
    !e.target.closest("input,select,textarea")
  ) {
    act("back-list");
    return;
  }
  if (e.ctrlKey && e.key === "Enter" && st.section === "work" && (!motion.stacked() || st.pane === "detail")) {
    e.preventDefault();
    save();
    return;
  }
  let t = e.target;
  if (t.matches(".filters button")) {
    const items = Array.from(t.parentNode.querySelectorAll("button")),
      i = items.indexOf(t);
    const index = {
      ArrowLeft: (i + items.length - 1) % items.length,
      ArrowRight: (i + 1) % items.length,
      Home: 0,
      End: items.length - 1,
    }[e.key];
    if (index !== undefined) {
      e.preventDefault();
      items[index].focus();
      items[index].click();
    }
    return;
  }
  if (t.matches("tr[data-id]")) {
    const target =
      e.key === "ArrowUp"
        ? t.previousElementSibling
        : e.key === "ArrowDown"
          ? t.nextElementSibling
          : ["Enter", " "].includes(e.key)
            ? t
            : null;
    if (!target) return;
    e.preventDefault();
    if (motion.stacked() && target !== t) target.focus();
    else openSource(target.dataset.id, true);
    return;
  }
  if (t.dataset.open != null && t.matches("input") && e.key === "Enter") {
    const next = document.querySelector(
      '[data-open="' + (+t.dataset.open + 1) + '"][data-key="' + t.dataset.key + '"]',
    );
    if (next) {
      e.preventDefault();
      next.focus();
      next.select();
    }
    return;
  }
  if (t.dataset.row != null && ["Enter", "ArrowDown", "ArrowUp"].includes(e.key) && !e.altKey) {
    let row = +t.dataset.row + (e.key === "ArrowUp" ? -1 : 1),
      q = document.querySelector('[data-row="' + row + '"][data-col="' + t.dataset.col + '"]');
    if (q) {
      e.preventDefault();
      q.focus();
      q.select();
    }
  }
});
$("dialog").addEventListener("cancel", () => {
  const had = !!pendingNav;
  pendingNav = null;
  dialogAction = null;
  if (had && $("month")) $("month").value = st.month;
});
render();
