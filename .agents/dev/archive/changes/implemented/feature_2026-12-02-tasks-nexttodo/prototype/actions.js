function announce(message, undoId) {
  clearTimeout(noticeTimer);
  $("notice").innerHTML = esc(message) + (undoId ? btn("undo", "撤销", "", "", undoId) : "");
  noticeTimer = setTimeout(() => $("notice").replaceChildren(), undoId ? 5000 : 4200);
}
function dialog(title, body, submit, accept = "保存", safe = false) {
  const d = $("modal");
  if (d.open) d.close();
  modalSubmit = submit;
  $("modal-title").textContent = title;
  $("fields").innerHTML = body;
  $("problem").textContent = "";
  $("dismiss").innerHTML = icon("X");
  $("modal-actions").innerHTML =
    `<button type="button" data-action="dismiss" ${safe ? "autofocus" : ""}>${submit ? "取消" : "关闭"}</button>` +
    (submit ? `<button type="submit" class="primary">${esc(accept)}</button>` : "");
  d.showModal();
  (safe
    ? d.querySelector("footer [autofocus]")
    : d.querySelector("#fields [autofocus],#fields input:not([type=hidden]),#fields textarea,#fields select")
  )?.focus();
}
function closeModal() {
  if ($("modal").open) $("modal").close();
}
function ensureWrite() {
  if (!writable()) throw Error("当前 Vault 只读或不可用。");
  if (data.failWrite) {
    data.failWrite = false;
    throw Error("示例版本冲突，已重新读取。请核对输入后重试。");
  }
}
const fld = (label, name, control) => `<label class="formline" for="f-${name}">${esc(label)}${control}</label>`;
const input = (label, name, value = "", type = "text", opts = "") =>
  fld(label, name, `<input id="f-${name}" name="${name}" type="${type}" value="${esc(value)}" ${opts}>`);
const options = (values, chosen) =>
  values
    .map(
      ([v, label]) =>
        `<option value="${esc(v)}" ${String(v) === String(chosen) ? "selected" : ""}>${esc(label)}</option>`,
    )
    .join("");
const select = (label, name, values, value) =>
  fld(label, name, `<select name="${name}" id="f-${name}">${options(values, value)}</select>`);
const area = (label, name, value = "") =>
  fld(label, name, `<textarea name="${name}" id="f-${name}" rows="3">${esc(value)}</textarea>`);
const folderOptions = () => [["@root", "根目录"], ...M.folderTree(data).map((f) => [f.id, M.path(data, f.id)])];
const read = (key) => String(new FormData($("dialog-form")).get(key) ?? "").trim();
const idsOf = (rows) => rows.map((t) => t.id);
function lookup(id) {
  const t = M.get(data, id);
  if (!t) throw Error("任务已不存在。");
  return t;
}
function refreshModalOrNotice(error) {
  if ($("modal").open) $("problem").textContent = error.message;
  else announce(error.message);
}
function focusOpened() {
  requestAnimationFrame(() =>
    $("detail").querySelector('.detail-head button[data-action="close-detail"]')?.focus({ preventScroll: true }),
  );
}
function openTask(id, toggle = false, fromDetail = false) {
  if (toggle && view.selected === id) return closeDetail();
  if (!fromDetail || !rowFocus) rowFocus = id;
  view.selected = id;
  view.nav = false;
  render();
  $("detail").scrollTop = 0;
  if ($("surface").clientWidth < 980) focusOpened();
}
function closeDetail() {
  const origin = rowFocus || view.selected;
  view.selected = null;
  rowFocus = null;
  render();
  requestAnimationFrame(() => {
    const buttons = [...$("scroll").querySelectorAll('button[data-action="open"],button[data-action="node"]')];
    (buttons.find((b) => b.dataset.id === origin) || $("page-title")).focus({ preventScroll: true });
  });
}
function page(name, folder = null) {
  closeModal();
  rowFocus = null;
  view.page = name;
  view.folder = folder;
  view.query = "";
  view.selected = null;
  view.nav = false;
  view.batch = false;
  view.picks.clear();
  view.connect = false;
  view.from = null;
  view.quickTarget = undefined;
  render();
  $("scroll").scrollTop = 0;
  if ($("surface").clientWidth < 680) $("page-title").focus({ preventScroll: true });
}
function exitBatch() {
  view.batch = false;
  view.picks.clear();
}
function addTask(title, fields = {}) {
  if (!title.trim() || title.trim().length > 200) throw Error("请输入 1 至 200 个字符的标题。");
  ensureWrite();
  const folderId = fields.folderId === undefined ? quickFolder() : fields.folderId;
  const t = M.task(M.nextId(data), title.trim(), folderId, {
    due: view.page === "calendar" ? view.pickDay : "",
    ...fields,
    folderId,
    order: Math.max(0, ...data.tasks.filter((t) => t.folderId === folderId).map((t) => t.order)) + 1,
  });
  data.tasks.push(t);
  return t;
}
function edit(t) {
  const source =
    t ||
    M.task("draft", view.drafts[draftKey()] || "", quickFolder(), {
      due: view.page === "calendar" ? view.pickDay : "",
    });
  dialog(
    t ? "编辑任务" : "新建任务",
    input("标题", "title", source.title, "text", "required maxlength=200 autofocus") +
      select("分类文件夹", "folder", folderOptions(), rootValue(source.folderId)) +
      select(
        "任务类型",
        "type",
        [
          ["human", "人工任务"],
          ["agent", "Agent 任务"],
        ],
        source.type,
      ) +
      input("普通标签（逗号分隔）", "tags", source.tags.join("，")) +
      input("可做时间", "start", source.start, "datetime-local") +
      input("截止日期", "due", source.due, "date") +
      area("描述", "body", source.body) +
      '<div class="stack" id="agent-fields">' +
      select(
        "Agent 执行目标（示例）",
        "setup",
        [
          ["yes", "本机 · 网站工作区 · Codex"],
          ["no", "尚未配置"],
        ],
        source.configured ? "yes" : "no",
      ) +
      input("Agent 最早派发", "earliest", source.earliest, "datetime-local") +
      "</div>",
    () => {
      const title = read("title");
      if (!title || title.length > 200) throw Error("标题应为 1 至 200 个字符。");
      const fields = {
        folderId: fromValue(read("folder")),
        type: read("type"),
        tags: [
          ...new Set(
            read("tags")
              .split(/[,，]/)
              .map((s) => s.trim())
              .filter(Boolean),
          ),
        ],
        start: read("start"),
        due: read("due"),
        body: read("body"),
        configured: read("setup") === "yes",
        earliest: read("type") === "agent" ? read("earliest") : "",
      };
      if (t) {
        ensureWrite();
        const changed = t.body !== fields.body || t.type !== fields.type || t.configured !== fields.configured;
        if (changed && t.dispatch !== "none") {
          t.history.push("之前的输入：" + M.dispatchLabel[t.dispatch]);
          if (["running", "sending", "unknown"].includes(t.dispatch))
            t.prior = t.dispatch === "sending" ? "unknown" : t.dispatch;
          t.dispatch = "none";
        }
        Object.assign(t, fields, { title });
      } else {
        const created = addTask(title, fields);
        view.drafts[draftKey()] = "";
        view.selected = created.id;
      }
      closeModal();
      render();
      announce(t ? "已保存任务" : "已创建任务");
    },
  );
  const show = () => ($("agent-fields").hidden = $("f-type").value !== "agent");
  $("f-type").addEventListener("change", show);
  show();
}
function commitDone(t, done) {
  if (!!t.done === done) return;
  t.done = done ? data.now : "";
  if (!done && ["result", "failed", "blocked"].includes(t.dispatch)) {
    t.history.push("重新打开 · 原轮次保留");
    t.dispatch = "none";
  }
}
function finishPending(id) {
  const p = pending.get(id);
  if (!p) return;
  clearTimeout(p.timer);
  pending.delete(id);
  try {
    ensureWrite();
    const t = lookup(id),
      oldReady = new Set(idsOf(M.sortedNext(data)));
    commitDone(t, true);
    view.fresh = new Set(idsOf(M.sortedNext(data)).filter((i) => !oldReady.has(i)));
    announce("已完成「" + t.title + "」" + (view.fresh.size ? "，解锁 " + view.fresh.size + " 项" : ""));
  } catch (error) {
    announce(error.message);
  }
  render();
}
function toggle(t) {
  if (pending.has(t.id)) return undo(t.id);
  if (t.done) {
    ensureWrite();
    commitDone(t, false);
    render();
    announce("已重新打开「" + t.title + "」");
    return;
  }
  function schedule() {
    closeModal();
    if (pending.has(t.id) || !writable()) return;
    pending.set(t.id, { timer: setTimeout(() => finishPending(t.id), 5000) });
    render();
    announce("「" + t.title + "」将标为完成", t.id);
    requestAnimationFrame(() => {
      const node = [...$("layout").querySelectorAll('[data-action="toggle"]')].find(
        (b) => b.dataset.id === t.id && b.offsetWidth,
      );
      node?.focus({ preventScroll: true });
    });
  }
  const wait = M.whyWait(data, t);
  if (!wait.ready)
    return dialog(
      "仍要标为完成？",
      "<p>" +
        esc(wait.waiting.length ? "还有 " + wait.waiting.length + " 项前置未完成。" : "尚未到可做时间。") +
        "只完成所选任务。</p>",
      schedule,
      "标为完成",
      true,
    );
  schedule();
}
function undo(id) {
  const p = pending.get(id);
  if (!p) return;
  clearTimeout(p.timer);
  pending.delete(id);
  render();
  announce("已撤销完成");
}
function filterDialog() {
  const all = !view.filter.length,
    ids = new Set(view.filter);
  const lines = [["@root", "全部分类"], ...folderOptions().slice(1)];
  dialog(
    "筛选任务",
    lines
      .map(
        ([id, label]) =>
          `<label class="checkline"><input type="checkbox" name="filter" value="${esc(id)}">${esc(label)}</label>`,
      )
      .join("") +
      select(
        "任务类型",
        "type",
        [
          ["", "全部"],
          ["human", "人工任务"],
          ["agent", "Agent 任务"],
        ],
        view.type,
      ) +
      input("普通标签（全部匹配）", "tags", view.tag),
    () => {
      const root = $("fields").querySelector('input[value="@root"]');
      view.filter = root.checked ? [] : [...ids];
      view.type = read("type");
      view.tag = read("tags");
      view.quickTarget = undefined;
      closeModal();
      render();
    },
    "应用",
  );
  const boxes = [...$("fields").querySelectorAll('input[name="filter"]')];
  let root = all;
  const sync = () =>
    boxes.forEach((b) => {
      if (b.value === "@root") {
        b.checked = root;
        return;
      }
      const covered = root || [...ids].some((parent) => parent !== b.value && M.within(data, b.value, parent));
      b.checked = covered || ids.has(b.value);
      b.disabled = covered;
    });
  boxes.forEach(
    (b) =>
      (b.onchange = () => {
        if (b.value === "@root") {
          root = b.checked;
          ids.clear();
        } else if (b.checked) {
          ids.add(b.value);
          for (const id of ids) if (id !== b.value && M.within(data, id, b.value)) ids.delete(id);
        } else ids.delete(b.value);
        sync();
      }),
  );
  sync();
}
function alterFolder(kind, id) {
  const f = M.getFolder(data, id),
    parent = kind === "new" ? id : f?.parent || null;
  const name = kind === "new" ? "" : f?.name || "";
  const names = { new: "新建文件夹", rename: "重命名文件夹", look: "颜色和图标" };
  const tiles = (legend, name, items, chosen) =>
    `<fieldset class="palette"><legend>${legend}</legend>${items.map(([v, label, visual]) => `<label title="${esc(label)}"><input type="radio" aria-label="${esc(label)}" name="${name}" value="${esc(v)}" ${v === chosen ? "checked" : ""}><span>${visual}</span></label>`).join("")}</fieldset>`;
  const body =
    kind === "look"
      ? tiles(
          "颜色",
          "color",
          FolderColors.map(([v, label, hex]) => [
            v,
            label,
            hex ? '<i style="background:' + hex + '"></i>' : icon("Folder"),
          ]).concat([["custom", "自定义", icon("Pencil")]]),
          f.color.startsWith("#") ? "custom" : f.color,
        ) +
        input("自定义色值", "hex", f.color.startsWith("#") ? f.color : "#678063", "color") +
        tiles(
          "图标",
          "icon",
          FolderGlyphs.map(([v, label]) => [v, label, icon(v)]),
          f.icon,
        )
      : input("名称", "name", name, "text", "required autofocus") +
        (!f || kind === "new" ? "<p class='aux'>位置：" + esc(M.path(data, parent)) + "</p>" : "");
  dialog(names[kind], body, () => {
    ensureWrite();
    if (kind === "look") {
      f.color = read("color") === "custom" ? read("hex") : read("color");
      f.icon = read("icon");
    } else {
      const n = read("name");
      if (!n || /[\\/]/.test(n) || n === "." || n === "..") throw Error("请输入不含路径分隔符的名称。");
      if (M.children(data, parent).some((x) => (kind === "new" || x.id !== id) && x.name === n))
        throw Error("同一分类下已有这个名称。");
      if (kind === "new") {
        const made = {
          id: M.nextId(data),
          parent,
          name: n,
          color: "default",
          icon: "Folder",
          order: Math.max(0, ...M.children(data, parent).map((x) => x.order)) + 1,
        };
        data.folders.push(made);
        M.ancestors(data, made.id).forEach((x) => view.collapsed.delete(x.id));
        view.collapsed.delete("@root");
        page("folder", made.id);
      } else f.name = n;
    }
    closeModal();
    render();
    announce("文件夹已保存");
  });
  if (kind === "look")
    $("f-hex").addEventListener("input", () => {
      $("fields").querySelector('input[value="custom"]').checked = true;
    });
}
function folderMenu(id) {
  const f = M.getFolder(data, id),
    r = rootValue(id),
    ro = !writable();
  let actions =
    btn("folder-new", "新建子文件夹", "FolderPlus", "action", r, ro) +
    btn("batch", "批量操作", "SquareCheck", "action", "", ro);
  if (f)
    actions +=
      btn("folder-rename", "重命名", "Pencil", "action", id, ro) +
      btn("folder-look", "颜色和图标", "Tag", "action", id, ro) +
      btn("folder-move", "移动到…", "FolderInput", "action", id, ro) +
      btn("folder-order", "同级排序", "ArrowUpDown", "action", id, ro) +
      btn("folder-copy", "复制文件夹…", "Copy", "action", id, ro) +
      btn("folder-delete", "删除文件夹", "Trash2", "action danger", id, ro);
  dialog(folderName(id), actions, null);
}
function moveFolder(f, parent) {
  if (M.within(data, parent, f.id)) throw Error("不能移入自己或子文件夹。");
  if (M.children(data, parent).some((n) => n.id !== f.id && n.name === f.name)) throw Error("目标已有同名文件夹。");
  f.order = Math.max(0, ...M.children(data, parent).map((x) => x.order)) + 1;
  f.parent = parent;
}
function chooseDestination(kind, id, ids = []) {
  const f = M.getFolder(data, id);
  dialog(
    { move: "移动文件夹", copy: "复制文件夹", tasks: "移动任务", target: "快速添加位置" }[kind],
    select(
      "目标文件夹",
      "parent",
      folderOptions(),
      rootValue(kind === "target" ? quickFolder() : kind === "tasks" ? lookup(ids[0]).folderId : f?.parent),
    ) + (kind === "copy" ? input("副本名称", "name", M.copyName(data, f.name, f.parent), "text", "required") : ""),
    () => {
      const parent = fromValue(read("parent"));
      if (kind === "target") view.quickTarget = parent;
      else {
        ensureWrite();
        if (kind === "move") moveFolder(f, parent);
        if (kind === "copy") {
          const copyId = M.copyFolder(data, id, parent, read("name"));
          page("folder", copyId);
        }
        if (kind === "tasks") {
          let end = Math.max(0, ...data.tasks.filter((t) => t.folderId === parent).map((t) => t.order));
          ids.forEach((i) => {
            const t = lookup(i);
            t.folderId = parent;
            t.order = ++end;
          });
          exitBatch();
        }
      }
      closeModal();
      render();
      announce(kind === "target" ? "已设置添加位置" : "已保存");
    },
    kind === "copy" ? "复制" : kind === "target" ? "选择" : "移动",
  );
}
function deleteItems(ids, folderId) {
  const group = folderId ? [M.getFolder(data, folderId), ...M.folderTree(data, folderId)] : [];
  const targets = folderId ? data.tasks.filter((t) => M.within(data, t.folderId, folderId)).map((t) => t.id) : ids;
  const edges = data.tasks
    .flatMap((t) => t.before.map((b) => [b, t.id]))
    .filter(([a, b]) => targets.includes(a) !== targets.includes(b)).length;
  dialog(
    folderId ? "删除文件夹及内容？" : "删除任务？",
    "<p>将移除 " + group.length + " 个文件夹、" + targets.length + " 项任务和 " + edges + " 条与其他任务的关系。</p>",
    () => {
      ensureWrite();
      const gone = new Set(targets);
      for (const i of gone) {
        const p = pending.get(i);
        if (p) {
          clearTimeout(p.timer);
          pending.delete(i);
        }
      }
      M.removeTasks(data, gone);
      if (folderId) {
        const drop = new Set(group.map((f) => f.id));
        data.folders = data.folders.filter((f) => !drop.has(f.id));
        view.filter = view.filter.filter((f) => !drop.has(f));
        page("folder", null);
      }
      if (gone.has(view.selected)) view.selected = null;
      exitBatch();
      closeModal();
      render();
      announce("已从示例中删除");
    },
    "删除",
    true,
  );
}
function attachLink(id, before) {
  const t = lookup(id),
    list = data.tasks.filter((n) => n.id !== id);
  dialog(
    before ? "添加前置" : "添加后续",
    select(
      "选择任务",
      "other",
      list.map((n) => [n.id, n.title + " · " + M.path(data, n.folderId)]),
      list[0]?.id,
    ) +
      '<p class="aux">' +
      esc(before ? "所选任务完成后，「" + t.title + "」才可做。" : "「" + t.title + "」完成后，所选任务才可做。") +
      "</p>",
    () => {
      ensureWrite();
      const other = read("other");
      M.link(data, before ? other : id, before ? id : other);
      closeModal();
      render();
      announce("已保存依赖");
    },
    "添加",
  );
}
function editReminder(id, reminderId) {
  const t = lookup(id),
    existing = t.reminders.find((r) => r.id === reminderId);
  dialog(
    existing ? "管理提醒" : "添加提醒",
    input("提醒时刻（Asia/Taipei）", "at", existing?.at || "", "datetime-local", "required autofocus") +
      (existing
        ? select(
            "计划",
            "state",
            [
              ["active", "启用"],
              ["paused", "暂停"],
            ],
            existing.paused ? "paused" : "active",
          )
        : ""),
    () => {
      ensureWrite();
      const at = read("at");
      if (!at || (!existing && at <= data.now)) throw Error("请选择未来的提醒时刻。");
      if (existing) {
        existing.at = at;
        existing.paused = read("state") === "paused";
      } else {
        if (t.done) throw Error("任务已完成。");
        t.reminders.push({ id: M.nextId(data), at, sent: false, paused: false });
      }
      closeModal();
      render();
      announce("提醒计划已保存");
    },
  );
}
function selectAll() {
  const ids = [...$("scroll").querySelectorAll('.openrow[data-action="choose"]')].map((b) => b.dataset.id);
  if (ids.length && ids.every((id) => view.picks.has(id))) ids.forEach((id) => view.picks.delete(id));
  else ids.forEach((id) => view.picks.add(id));
  render();
}
function batchAction(kind) {
  const ids = [...$("scroll").querySelectorAll('.openrow[data-action="choose"]')]
    .map((b) => b.dataset.id)
    .filter((id) => view.picks.has(id));
  if (kind === "move") return chooseDestination("tasks", null, ids);
  if (kind === "delete") return deleteItems(ids);
  const reopen = ids.every((id) => lookup(id).done);
  const title = kind === "chain" ? "按页面顺序串联任务？" : reopen ? "重新打开所选任务？" : "完成所选任务？";
  const waiting = ids.filter((id) => !lookup(id).done && !M.ready(data, lookup(id))).length;
  dialog(
    title,
    "<p>" +
      esc(ids.map((id) => lookup(id).title).join(kind === "chain" ? " → " : "、")) +
      "</p>" +
      (waiting && !reopen && kind !== "chain" ? "<p>其中 " + waiting + " 项仍在等待。</p>" : ""),
    () => {
      ensureWrite();
      if (kind === "chain") {
        const temp = structuredClone(data);
        ids.slice(1).forEach((id, i) => M.link(temp, ids[i], id));
        data = temp;
      } else ids.forEach((id) => commitDone(lookup(id), !reopen));
      closeModal();
      exitBatch();
      render();
      announce("已处理 " + ids.length + " 项");
    },
    "确认",
    true,
  );
}
function enqueue(t) {
  if (M.eligibility(data, t) !== "可派发") throw Error(M.eligibility(data, t));
  t.dispatch = "pending";
  t.history.push(data.now.slice(11) + "　Engine 已排队");
}
function deliver(result) {
  const queued = data.tasks.filter((t) => ["pending", "sending"].includes(t.dispatch));
  if (!queued.length) throw Error("请先对可派发任务执行扫描或在详情点派发。");
  let skipped = 0;
  for (const t of queued) {
    if (!M.ready(data, t) || (t.earliest && t.earliest > data.now) || !t.configured) {
      t.dispatch = "none";
      t.history.push("发送前复核：" + M.eligibility(data, t));
      skipped++;
      continue;
    }
    t.dispatch = result;
    t.history.push(result === "unknown" ? "送达待核实" : "Agent 已接收本轮输入");
  }
  const sent = queued.length - skipped;
  const label = result === "unknown" ? " 项送达待核实" : " 项已受理";
  return [sent ? sent + label : "", skipped ? skipped + " 项资格已变化，未投递" : ""].filter(Boolean).join("。");
}
function demoPanel() {
  const row = (a, label, ic) => btn(a, label, ic, "action");
  dialog(
    "原型演练",
    '<p class="aux">固定示例时钟 ' +
      esc(clockTime(data.now)) +
      " · Asia/Taipei。此处操作只改变本页示例，刷新可重置。</p>" +
      row("demo-cli", "外部 CLI 创建待办", "Inbox") +
      row("demo-inbox", "收件箱转换为待办", "Inbox") +
      row("demo-scan", "扫描预览并模拟排队", "ListChecks") +
      row("demo-ack", "模拟 Agent 受理", "Send") +
      row("demo-unknown", "模拟送达未知", "CircleHelp") +
      row("demo-result", "模拟返回结果", "CheckCheck") +
      row("demo-time", "推进一天并检查提醒", "Clock") +
      row("demo-readonly", data.readOnly ? "恢复可写" : "切换为只读", "FileText") +
      row("demo-conflict", "下一次写入模拟冲突", "CircleAlert") +
      row("demo-error", "模拟列表读取失败", "CircleAlert") +
      row("demo-reset", "重置示例", "RotateCcw"),
    null,
  );
}
function demoAction(act) {
  if (act === "reset") {
    for (const p of pending.values()) clearTimeout(p.timer);
    pending.clear();
    data = M.seed();
    view = initialView();
    scanResult = null;
    rowFocus = null;
  } else if (act === "readonly") data.readOnly = !data.readOnly;
  else if (act === "conflict") data.failWrite = true;
  else if (act === "error") {
    data.loadState = "error";
    view.selected = null;
  } else if (act === "cli" || act === "inbox") {
    const via = act === "cli" ? "外部 CLI" : "收件箱",
      t = addTask(act === "cli" ? "核对 CLI 导入的待办" : "整理收件箱里的建议", {
        source: via,
        folderId: null,
        due: data.now.slice(0, 10),
      });
    page("next");
    view.filter = [];
    view.type = "";
    view.tag = "";
    view.selected = t.id;
  } else if (act === "scan") {
    ensureWrite();
    const tasks = data.tasks.filter((t) => t.type === "agent");
    scanResult = tasks.map((t) => ({ name: t.title, reason: M.eligibility(data, t) }));
    tasks.filter((t) => M.eligibility(data, t) === "可派发").forEach(enqueue);
    render();
    dialog(
      "扫描结果",
      scanResult.map((r) => prop(r.name, r.reason === "可派发" ? "已排队" : r.reason, "Bot")).join(""),
      null,
    );
    return;
  } else if (act === "ack" || act === "unknown") {
    ensureWrite();
    const message = deliver(act === "ack" ? "running" : "unknown");
    closeModal();
    render();
    announce(message);
    return;
  } else if (act === "result") {
    ensureWrite();
    const running = (t) => t && (t.dispatch === "running" || t.prior === "running");
    const t = running(selectedTask()) ? selectedTask() : data.tasks.find(running);
    if (!t) throw Error("请先模拟 Agent 受理。");
    if (t.prior) {
      t.prior = "";
      t.history.push("上一版输入的结果已返回");
    } else {
      t.dispatch = "result";
      t.history.push("结果已返回 · 待人工勾选");
    }
  } else if (act === "time") {
    data.now = M.plusDay(data.now.slice(0, 10), 1) + data.now.slice(10);
    for (const t of data.tasks)
      for (const r of t.reminders)
        if (!r.paused && !r.sent && !t.done && r.at <= data.now) {
          r.sent = true;
          t.comments.push("已递送提醒 " + clockTime(r.at));
        }
  }
  closeModal();
  render();
  announce(
    {
      reset: "已重置示例",
      readonly: data.readOnly ? "当前为只读" : "当前可写",
      conflict: "下一次写入将显示冲突",
      error: "已模拟读取失败",
      cli: "外部 CLI 已创建待办",
      inbox: "已从收件箱创建",
      result: "结果已返回，任务仍按原完成状态显示",
      time: "示例时钟已推进一天",
    }[act],
  );
}
function onAction(a, id, button) {
  if (a.startsWith("demo-")) return demoAction(a.slice(5));
  const t = M.get(data, id);
  switch (a) {
    case "dismiss":
      closeModal();
      break;
    case "nav":
      if ($("surface").clientWidth >= 680) {
        view.sidebarHidden = !view.sidebarHidden;
        render();
        document.querySelector('#main [data-action="nav"]')?.focus();
        break;
      }
      view.nav = !view.nav;
      render();
      (view.nav ? $("search") : $("page-title"))?.focus();
      break;
    case "page":
      page(id);
      break;
    case "folder":
      page("folder", fromValue(id));
      view.tab = "list";
      render();
      break;
    case "fold-folder":
      if (view.collapsed.has(id)) view.collapsed.delete(id);
      else view.collapsed.add(id);
      render();
      break;
    case "toggle-tree":
      view.collapsed = view.collapsed.size ? new Set() : new Set(["@root", ...data.folders.map((f) => f.id)]);
      render();
      break;
    case "fold":
      if (view.closed.has(id)) view.closed.delete(id);
      else view.closed.add(id);
      render();
      break;
    case "filters":
      filterDialog();
      break;
    case "clear-filters":
      view.filter = [];
      view.type = "";
      view.tag = "";
      view.quickTarget = undefined;
      render();
      break;
    case "search-clear":
      view.query = "";
      render();
      break;
    case "open":
      openTask(id, true, !!button.closest("#detail"));
      break;
    case "close-detail":
      closeDetail();
      break;
    case "chain":
      if (view.branches.has(id)) view.branches.delete(id);
      else view.branches.add(id);
      render();
      break;
    case "chain-more":
      view.branches.add("all:" + id);
      render();
      break;
    case "toggle":
      toggle(t);
      break;
    case "undo":
      undo(id);
      break;
    case "edit-new":
      edit(null);
      break;
    case "edit":
      edit(t);
      break;
    case "resource":
      dialog(
        "相关资源",
        prop("Vault 路径", id, "FileText") + '<p class="aux">原型展示引用目标，产品由现有知识库打开文件。</p>',
        null,
      );
      break;
    case "quick-target":
      chooseDestination("target");
      break;
    case "folder-menu":
      folderMenu(fromValue(id));
      break;
    case "folder-new":
      alterFolder("new", fromValue(id));
      break;
    case "folder-rename":
      alterFolder("rename", id);
      break;
    case "folder-look":
      alterFolder("look", id);
      break;
    case "folder-move":
      chooseDestination("move", id);
      break;
    case "folder-copy":
      chooseDestination("copy", id);
      break;
    case "folder-delete":
      deleteItems([], id);
      break;
    case "folder-order": {
      const f = M.getFolder(data, id),
        siblings = M.children(data, f.parent);
      dialog(
        "同级排序",
        select(
          "排在第几位",
          "rank",
          siblings.map((n, i) => [i + 1, String(i + 1)]),
          siblings.indexOf(f) + 1,
        ),
        () => {
          ensureWrite();
          const ordered = siblings.filter((n) => n.id !== id);
          ordered.splice(Number(read("rank")) - 1, 0, f);
          ordered.forEach((n, i) => (n.order = i + 1));
          closeModal();
          render();
          announce("同级顺序已保存");
        },
      );
      break;
    }
    case "tab":
      view.tab = id;
      view.connect = false;
      view.from = null;
      render();
      break;
    case "graph-done":
      view.graphDone = !view.graphDone;
      render();
      break;
    case "connect":
      view.connect = !view.connect;
      view.from = null;
      render();
      break;
    case "node":
      if (!view.connect) openTask(id, true);
      else if (!view.from || view.from === id) {
        view.from = view.from === id ? null : id;
        render();
      } else {
        ensureWrite();
        M.link(data, view.from, id);
        view.from = null;
        render();
        announce("连线已添加");
      }
      break;
    case "link-before":
    case "link-after":
      attachLink(id, a === "link-before");
      break;
    case "unlink": {
      const [x, y] = id.split("|");
      dialog(
        "移除依赖？",
        "<p>" + esc(lookup(x).title + " → " + lookup(y).title) + "</p>",
        () => {
          ensureWrite();
          const n = lookup(y);
          n.before = n.before.filter((v) => v !== x);
          closeModal();
          render();
          announce("已移除依赖");
        },
        "移除",
        true,
      );
      break;
    }
    case "day":
      view.pickDay = id;
      render();
      break;
    case "month": {
      const [y, m] = view.month.split("-").map(Number);
      view.month = new Date(Date.UTC(y, m - 1 + Number(id), 1)).toISOString().slice(0, 7);
      view.pickDay = view.month + "-01";
      render();
      break;
    }
    case "cal-today":
      view.pickDay = data.now.slice(0, 10);
      view.month = view.pickDay.slice(0, 7);
      render();
      break;
    case "batch":
      closeModal();
      view.batch = !view.batch;
      view.picks.clear();
      view.selected = null;
      view.tab = "list";
      render();
      break;
    case "choose":
      if (view.picks.has(id)) view.picks.delete(id);
      else view.picks.add(id);
      render();
      break;
    case "select-all":
      selectAll();
      break;
    case "bulk-done":
    case "bulk-chain":
    case "bulk-move":
    case "bulk-delete":
      batchAction(a.slice(5));
      break;
    case "move-one":
      chooseDestination("tasks", null, [id]);
      break;
    case "duplicate": {
      const copy = addTask((t.title + " 副本").slice(0, 200), {
        folderId: t.folderId,
        due: t.due,
        body: t.body,
        tags: [...t.tags],
        type: t.type,
        start: t.start,
        earliest: t.earliest,
        configured: t.configured,
      });
      openTask(copy.id);
      announce("已复制任务");
      break;
    }
    case "delete-one":
      deleteItems([id]);
      break;
    case "comment":
      dialog(
        "添加评论",
        area("评论", "body"),
        () => {
          const text = read("body");
          if (!text) throw Error("请输入评论。");
          ensureWrite();
          t.comments.push(text);
          closeModal();
          render();
        },
        "发布",
      );
      break;
    case "reminder":
      editReminder(id);
      break;
    case "reminder-edit":
      editReminder(...id.split("|"));
      break;
    case "dispatch":
      ensureWrite();
      enqueue(t);
      render();
      announce("已进入派发队列");
      break;
    case "inspect":
      dialog(
        "核对原回执",
        "<p>使用同一份模拟回执核对投递结果。</p>" +
          select(
            "示例查询结果",
            "outcome",
            [
              ["unknown", "仍待核实"],
              ["running", "Agent 已受理"],
              ["blocked", "已确认未送达"],
            ],
            "unknown",
          ),
        () => {
          ensureWrite();
          const result = read("outcome");
          if (t.prior === "unknown") t.prior = result === "blocked" ? "" : result;
          else t.dispatch = result;
          t.history.push("原请求核对：" + M.dispatchLabel[result]);
          closeModal();
          render();
        },
        "核对",
      );
      break;
    case "retry-load": {
      const vault = data;
      vault.loadState = "loading";
      render();
      setTimeout(() => {
        if (data !== vault || vault.loadState !== "loading") return;
        vault.loadState = "ready";
        render();
        $("page-title").focus();
      }, 500);
      break;
    }
  }
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("button[data-action]");
  if (!b || b.disabled) return;
  const origin = b.closest("#modal")
    ? "modal"
    : b.closest("#detail")
      ? "detail"
      : b.closest("#sidebar")
        ? "sidebar"
        : "main";
  try {
    onAction(b.dataset.action, b.dataset.id || "", b);
  } catch (error) {
    refreshModalOrNotice(error);
  }
  // A rerender can replace the native invoker; restore a matching control within its original region.
  if (document.activeElement === document.body && !$("modal").open) {
    const region = $(origin);
    const candidate = [...(region?.querySelectorAll("button[data-action]") || [])].find(
      (n) => n.dataset.action === b.dataset.action && n.dataset.id === b.dataset.id && n.offsetWidth,
    );
    (candidate || $("page-title"))?.focus({ preventScroll: true });
  }
});
document.addEventListener("input", (e) => {
  if (e.target.id === "quick-title") {
    view.drafts[draftKey()] = e.target.value;
    $("quick").querySelector(".send").disabled = !writable() || !e.target.value.trim();
  }
  if (e.target.id === "search") {
    view.query = e.target.value;
    exitBatch();
    view.selected = null;
    $("detail").hidden = true;
    $("layout").classList.remove("with-detail");
    renderHeader();
    renderList();
  }
});
document.addEventListener("keydown", (e) => {
  if (e.target.id === "quick-title" && e.key === "Enter" && (e.isComposing || e.keyCode === 229)) {
    e.preventDefault();
    return;
  }
  if (e.key === "Escape" && !$("modal").open) {
    if (view.connect) {
      view.connect = false;
      view.from = null;
      render();
    } else if (view.batch) {
      exitBatch();
      render();
    } else if (view.nav) {
      view.nav = false;
      render();
    } else if (view.selected) closeDetail();
    else if (view.query) {
      view.query = "";
      render();
    }
  }
});
document.addEventListener("submit", (e) => {
  e.preventDefault();
  try {
    if (e.target.id === "dialog-form") {
      if (modalSubmit) modalSubmit();
    }
    if (e.target.id === "search-form") {
      view.nav = false;
      render();
      $("page-title").focus();
    }
    if (e.target.id === "quick") {
      const t = addTask($("quick-title").value);
      view.drafts[draftKey()] = "";
      view.fresh = new Set([t.id]);
      render();
      $("quick-title")?.focus();
      announce("已添加「" + t.title + "」");
    }
  } catch (error) {
    refreshModalOrNotice(error);
  }
});
let dragged = null;
document.addEventListener("dragstart", (e) => {
  const n = e.target.closest("[data-drag-folder],[data-drag-task]");
  if (n) {
    dragged = n.dataset.dragFolder
      ? { type: "folder", id: n.dataset.dragFolder }
      : { type: "task", id: n.dataset.dragTask };
    e.dataTransfer.setData("text/plain", dragged.id);
  }
});
document.addEventListener("dragover", (e) => {
  if (dragged && e.target.closest("[data-drop-folder],[data-drag-task]")) e.preventDefault();
});
document.addEventListener("drop", (e) => {
  const n = e.target.closest("[data-drop-folder],[data-drag-task]");
  if (!dragged || !n) return;
  e.preventDefault();
  try {
    ensureWrite();
    if (n.dataset.dropFolder) {
      const id = fromValue(n.dataset.dropFolder);
      if (dragged.type === "folder") moveFolder(M.getFolder(data, dragged.id), id);
      else {
        const t = lookup(dragged.id);
        t.folderId = id;
        t.order = Math.max(0, ...data.tasks.filter((x) => x.folderId === id).map((x) => x.order)) + 1;
      }
    } else if (dragged.type === "task" && dragged.id !== n.dataset.dragTask) {
      const dest = lookup(n.dataset.dragTask),
        t = lookup(dragged.id),
        list = data.tasks.filter((x) => x.folderId === dest.folderId && x !== t).sort((a, b) => a.order - b.order);
      list.splice(list.indexOf(dest), 0, t);
      t.folderId = dest.folderId;
      list.forEach((x, i) => (x.order = i + 1));
    }
    render();
    announce("位置已更新");
  } catch (error) {
    refreshModalOrNotice(error);
  }
  dragged = null;
});
document.addEventListener("dragend", () => (dragged = null));
document.addEventListener("contextmenu", (e) => {
  const el = e.target.closest("[data-drop-folder]");
  if (el) {
    e.preventDefault();
    folderMenu(fromValue(el.dataset.dropFolder));
  }
});
$("dismiss").onclick = closeModal;
$("demo-open").onclick = demoPanel;
$("theme").onclick = () => {
  document.documentElement.dataset.mode = document.documentElement.dataset.mode === "dark" ? "light" : "dark";
  render();
};
let previousNarrow = $("surface").clientWidth < 680;
for (const [name, [min, standard]] of Object.entries(columnBounds)) {
  const edge = $(name + "-edge");
  const sign = name === "sidebar" ? 1 : -1;
  const current = () => Number(edge.getAttribute("aria-valuenow"));
  const update = (value) => {
    view.widths[name] = Math.max(min, Math.min(Number(edge.getAttribute("aria-valuemax")), value));
    sizeColumns();
    requestAnimationFrame(drawLines);
  };
  let start = null;
  edge.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    start = { x: e.clientX, value: current() };
    edge.setPointerCapture(e.pointerId);
  });
  edge.addEventListener("pointermove", (e) => {
    if (start) update(start.value + sign * (e.clientX - start.x));
  });
  edge.addEventListener("lostpointercapture", () => {
    start = null;
  });
  edge.addEventListener("dblclick", () => update(standard));
  edge.addEventListener("keydown", (e) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
    e.preventDefault();
    if (e.key === "Home") update(standard);
    else if (e.key === "End") update(Number(edge.getAttribute("aria-valuemax")));
    else update(current() + sign * (e.key === "ArrowRight" ? 16 : -16));
  });
}
new ResizeObserver(() => {
  sizeColumns();
  const narrow = $("surface").clientWidth < 680;
  if (narrow !== previousNarrow) {
    previousNarrow = narrow;
    render();
  } else requestAnimationFrame(drawLines);
}).observe($("surface"));
const initialTask = new URLSearchParams(location.search).get("task");
if (initialTask && M.get(data, initialTask)) view.selected = initialTask;
render();
