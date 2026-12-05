const splitModules = new Set(["notes", "tasks", "inbox", "mail", "safe", "homecli", "ssh", "automations", "versioning"]);
const detailViews = {
  notes: noteDetail,
  tasks: taskDetail,
  inbox: inboxDetail,
  mail: mailDetail,
  safe: safeDetail,
  homecli: terminalDetail,
  ssh: terminalDetail,
  automations: automationDetail,
  versioning: versionDetail,
};

function moduleData(module) {
  if (module === "notes") return [...state.notes.values()].map(note => [note.id, note.title, note.id]);
  return state.objects[module] ?? [];
}

function splitView(module, target) {
  const [, title, icon] = modules.find(entry => entry[0] === module);
  const data = moduleData(module);
  const found = data.find(record => record[0] === target);
  const special = module === "mail" && target === "accounts";
  const list = node("div", { class: "hu-stack", id: "object-results" });
  function updateList() {
    const query = (state.objectsSearch.get(module) ?? "").trim().toLowerCase();
    const matches = data.filter(parts => parts.join(" ").toLowerCase().includes(query));
    contents(list, matches.length ? matches.map(([id, name, hint]) => routeLink(module, id, [
      node("span", {}, node("strong", {}, name), hint && small(hint)),
      glyph("ChevronRight"),
    ], { class: "shell-object-row", icon, active: id === target ? "true" : null, "data-object-id": id }))
      : muted(query ? "没有匹配的内容。" : "列表为空。"));
  }
  const search = input({
    id: "object-search", type: "search", placeholder: "搜索" + title, value: state.objectsSearch.get(module) ?? "",
    oninput: event => { state.objectsSearch.set(module, event.target.value); updateList(); },
  });
  updateList();
  const listAction = {
    notes: () => button("新建笔记", createNoteDialog, { icon: "Plus", id: "new-note", variant: "primary" }),
    inbox: () => button("新建捕获", newInboxDialog, { icon: "Plus", variant: "primary" }),
    mail: () => routeLink("mail", "accounts", "邮箱账户", { class: "hu-btn", icon: "Settings2" }),
  }[module]?.();
  const listPane = node("section", { id: "module-list", class: "shell-pane-list", "data-module": module },
    pageHead(title, null, listAction),
    node("div", { class: "shell-page-body hu-stack" }, toolbar(field("搜索" + title, search)), list));
  const detailTitle = found?.[1] ?? (special ? "邮箱账户" : target ? "未找到目标" : title);
  const detailHead = () => pageHead(detailTitle, found?.[2], target && button("返回列表", () => go(module, "", state.mode, { object: target }), {
    class: "hu-btn shell-mobile-only", icon: "ArrowLeft", id: "detail-back",
  }));
  const body = found ? detailViews[module](found, module) : special ? mailAccounts()
    : target ? callout("在当前 Vault 中无法找到此目标。", "danger")
      : muted("从列表选择一项。");
  return node("div", { class: "shell-pane-layout", "data-detail": String(Boolean(target)) },
    listPane,
    node("section", { id: "module-detail", class: "shell-pane-detail" }, detailHead(),
      node("div", { class: "shell-page-body hu-stack" },
        state.mode === "web" && state.offline ? callout("连接已断开。更新尚未保存到服务器。") : null,
        takeNotice(), body)));
}

function createNoteDialog() {
  showModal("新建笔记", close => {
    const name = input({ required: true, maxlength: "80", "data-initial-focus": true });
    const error = node("p", { role: "alert", class: "hu-small" });
    return node("form", {
      onsubmit: event => {
        event.preventDefault();
        const title = name.value.trim();
        if (!title || /[\/\\\u0000-\u001f]/u.test(title)) { error.textContent = "请输入有效的文件名。"; return; }
        const problem = noteEditingError();
        if (problem) { error.textContent = problem; return; }
        const id = "笔记/" + title + ".md";
        if (state.notes.has(id)) { error.textContent = "该文件名已存在。"; return; }
        state.notes.set(id, { id, title, text: "# " + title + "\n\n", version: 1, attachments: [] });
        close();
        go("notes", id);
      },
    }, field("笔记名称", name), error, actions(button("取消", close), button("创建笔记", null, { type: "submit", variant: "primary" })));
  });
}

function resolveDraft(note, draft) {
  const entries = entriesFor(scope());
  if (draft.base === note.version) {
    draft.frozen = false;
    state.visibleNoteMode = "edit";
    setNotice("已恢复到编辑器。保存后才会写入服务器。", "warning");
    refresh("note-editor");
    return;
  }
  showModal("处理笔记版本冲突", close => [
    muted(`服务器已从 v${draft.base} 更新到 v${note.version}，请先比较，再选择继续编辑或保留服务器版。`),
    field("服务器版本", node("textarea", { readonly: true, value: note.text, rows: "4" })),
    field("冻结草稿", node("textarea", { readonly: true, value: draft.text, rows: "4" })),
    actions(
      button("稍后处理", close, { "data-initial-focus": true }),
      button("保留服务器版", () => {
        entries.delete(note.id);
        close();
        setNotice("已保留服务器版，冻结草稿已清除。");
        refresh("note-editor");
      }),
      button("继续编辑本机版本", () => {
        draft.frozen = false;
        draft.base = note.version;
        state.visibleNoteMode = "edit";
        close();
        setNotice("已恢复到编辑器，仍需手动保存。", "warning");
        refresh("note-editor");
      }, { variant: "primary" }),
    ),
  ]);
}

function noteDetail([id]) {
  const note = state.notes.get(id);
  const draft = draftFor(id);
  const frozen = draft?.frozen;
  const html = id.endsWith(".html");
  const mode = state.visibleNoteMode;
  const editor = node("textarea", {
    id: "note-editor", rows: "12", spellcheck: "false", readonly: frozen,
    "aria-describedby": "note-save-state",
    value: draft && !frozen ? draft.text : note.text,
    oninput: event => {
      const value = event.target.value;
      recordDraft(id, value);
      preview.replaceChildren(notePreview(note, html ? note.text : value));
      message.textContent = draftFor(id) ? "尚未保存到服务器" : "已保存到服务器 · v" + note.version;
      save.disabled = !draftFor(id);
    },
  });
  const message = node("p", { id: "note-save-state", class: "hu-muted", role: "status" },
    frozen ? "会话结束前的草稿已冻结。" : draft ? "尚未保存到服务器" : "已保存到服务器 · v" + note.version);
  const preview = node("div", { id: "note-preview" }, notePreview(note, html || frozen ? note.text : editor.value));
  const save = button("保存", () => {
    const problem = noteEditingError();
    const current = draftFor(id);
    if (problem) { message.textContent = problem; return; }
    if (!current || current.frozen) return;
    if (current.base !== note.version) {
      current.frozen = true;
      refresh("recover-draft");
      return;
    }
    note.text = current.text;
    note.version++;
    entriesFor(scope()).delete(id);
    message.textContent = "已保存到服务器 · v" + note.version;
    save.disabled = true;
    contents(preview, notePreview(note, note.text));
  }, { variant: "primary", disabled: !draft || frozen, id: "note-save" });
  const insertHeading = () => {
    if (editor.readOnly) return;
    editor.setRangeText("\n\n## 小节标题\n\n", editor.selectionStart, editor.selectionEnd, "end");
    editor.dispatchEvent(new Event("input"));
    editor.focus();
  };
  const attachment = button("添加附件", () => pickNoteFile(note), { icon: "Upload", disabled: frozen });
  const more = node("details", { class: "notes-tools" },
    node("summary", {}, "更多工具"),
    row(
      button("插入小节标题", insertHeading, { disabled: frozen || mode === "preview" }),
      attachment,
      button("在笔记中查找", () => findInNote(note, editor.value), { icon: "Search" }),
    ));
  const modes = [["edit", "编辑"], ["preview", "预览"]];
  if (!narrow.matches) modes.push(["split", "分屏"]);
  const activeMode = narrow.matches && mode === "split" ? "edit" : mode;
  const editPane = field(html ? "HTML 源码" : "笔记正文", editor);
  return node("div", { class: "notes-document hu-stack" },
    frozen && stack(callout(draft.base === note.version ? "发现同一 Web Key 的冻结草稿。恢复后可继续编辑。" : "服务器版本已经变更。请选择如何处理被冻结的草稿。"),
      row(
        button(draft.base === note.version ? "恢复草稿" : "比较并恢复", () => resolveDraft(note, draft), { id: "recover-draft", variant: "primary" }),
        button("放弃草稿", () => confirmAction("放弃草稿？", "清除当前笔记的本机草稿并继续使用服务器版本。", "放弃草稿", () => {
          entriesFor(scope()).delete(id);
          refresh("note-editor");
        })),
      )),
    toolbar(segmented(modes, activeMode, value => {
      state.visibleNoteMode = value;
      refresh();
      document.querySelector('[data-segment="' + value + '"]')?.focus({ preventScroll: true });
    }, "笔记视图"), save),
    message,
    activeMode === "split" ? node("div", { class: "notes-split" }, editPane, preview) : activeMode === "preview" ? preview : editPane,
    more,
    node("section", { class: "notes-detail hu-stack" }, node("h2", {}, "附件"),
      note.attachments.length ? node("ul", { class: "notes-attachment-list" }, note.attachments.map(name => node("li", {}, name))) : muted("暂无附件。")),
  );
}

function notePreview(note, value) {
  if (note.id.endsWith(".html")) {
    const markup = '<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'"><style></style>'
      + '<h1>东港潮位</h1><p>观测点与设备交接说明</p>';
    return stack(callout("HTML 示例使用隔离预览。这里展示固定样本，已保存的源码可在编辑模式查看。"),
      node("iframe", { title: "潮位示意隔离样本", sandbox: "", srcdoc: markup, height: "155" }));
  }
  const blocks = value.split(/\n\s*\n/);
  return node("div", { class: "hu-stack hu-prose", "aria-label": "笔记预览" }, blocks.map(block => {
    const lines = block.split("\n");
    if (lines.length > 2 && lines[0].startsWith("|") && /^\|[\s|:-]+$/.test(lines[1])) {
      const cells = line => line.trim().replace(/^\||\|$/g, "").split("|").map(cell => cell.trim());
      return dataTable(cells(lines[0]), lines.slice(2).map(cells), "笔记内数据表");
    }
    return lines.map(line => {
      const heading = /^(#{1,3}) (.*)$/.exec(line);
      return heading ? node(heading[1].length === 1 ? "h2" : "h3", {}, heading[2]) : node("p", { class: "notes-pre" }, line);
    });
  }));
}

function findInNote(note, value) {
  showModal("在笔记中查找", close => {
    const matches = node("div", { class: "hu-stack", role: "status" });
    const search = input({
      type: "search", "data-initial-focus": true,
      oninput: event => {
        const query = event.target.value.trim().toLowerCase();
        const lines = query ? value.split("\n").filter(line => line.toLowerCase().includes(query)) : [];
        contents(matches, lines.length ? lines.slice(0, 8).map(line => node("p", { class: "hu-prose" }, line)) : muted(query ? "无匹配内容。" : note.title));
      },
    });
    return [field("查找内容", search), matches, actions(button("关闭", close))];
  });
}

function pickNoteFile(note) {
  showModal("从本机添加附件", close => {
    const file = input({ type: "file", id: "note-file" });
    const feedback = node("p", { role: "status" });
    const add = name => {
      const problem = noteEditingError();
      if (problem) { feedback.textContent = problem; return; }
      note.attachments.push(name);
      close();
      setNotice("附件已加入当前笔记（模拟）。");
      refresh();
    };
    return [field("选择本机文件", file), feedback, actions(
      button("取消", close, { "data-initial-focus": true }),
      button("使用示例照片", () => add("泵站巡检.jpg")),
      button("添加附件", () => {
        if (!file.files.length) feedback.textContent = "请先选择文件。";
        else add(file.files[0].name);
      }, { variant: "primary" }),
    )];
  });
}

function terminalDetail([id, title, target], module) {
  const owner = scope();
  const key = [owner, state.session?.id ?? "local", module, id].join(":");
  if (!state.terminal.has(key)) state.terminal.set(key, { connected: false, lines: [], ctrl: false, input: "", history: [] });
  const terminal = state.terminal.get(key);
  const paused = state.mode === "web" && (state.offline || state.terminalPaused);
  const status = () => paused && terminal.connected ? badge("连接已中断", "warning")
    : terminal.connected ? badge("已连接 · 模拟", "success") : badge("未连接");
  const output = node("pre", { id: "terminal-output", class: "terminal-output", role: "log", "aria-label": "模拟终端输出" });
  const surface = node("div", { id: "terminal-surface", class: "terminal-surface", tabindex: "0", role: "region", "aria-label": "终端输出区" }, output);
  const paint = () => {
    output.textContent = terminal.lines.length ? terminal.lines.join("\n") : "等待连接 " + title + "。";
    surface.scrollTop = surface.scrollHeight;
  };
  const write = line => {
    terminal.lines.push(line);
    if (terminal.lines.length > 70) terminal.lines.shift();
    paint();
  };
  const entry = input({
    id: "terminal-input", value: terminal.input, enterkeyhint: "send", autocomplete: "off",
    autocapitalize: "none", spellcheck: "false", disabled: paused || !terminal.connected,
    placeholder: "在模拟终端输入",
    oninput: event => { terminal.input = event.target.value; },
    onkeydown: event => {
      if (event.key !== "Enter") return;
      event.preventDefault();
      if (event.isComposing || event.keyCode === 229) return;
      sendInput();
    },
  });
  const controls = [["Ctrl", "Ctrl"], ["Esc", "Esc"], ["Tab", "Tab"], ["↑", "方向上"], ["↓", "方向下"], ["←", "方向左"], ["→", "方向右"]];
  const canSend = () => terminal.connected && !paused && (state.mode === "desktop" || Boolean(activeKey()));
  function sendInput() {
    if (!canSend() || !entry.value.trim()) return;
    const value = entry.value;
    terminal.history.push(value);
    write(terminal.ctrl ? "发送 Ctrl + " + value : "» " + value);
    if (!terminal.ctrl) write("收到模拟输入。");
    terminal.ctrl = false;
    ctrlButton.setAttribute("aria-pressed", "false");
    entry.value = "";
    terminal.input = "";
  }
  function sendKey(key, control) {
    if (!canSend()) return;
    if (key === "Ctrl") {
      terminal.ctrl = !terminal.ctrl;
      control.setAttribute("aria-pressed", String(terminal.ctrl));
      announce(terminal.ctrl ? "Ctrl 已启用，作用于下一次输入。" : "已取消 Ctrl。");
      return;
    }
    write("发送 " + (terminal.ctrl ? "Ctrl + " : "") + key);
    if (key === "方向上" && !terminal.ctrl && terminal.history.length) {
      entry.value = terminal.history.at(-1);
      terminal.input = entry.value;
    }
    terminal.ctrl = false;
    ctrlButton.setAttribute("aria-pressed", "false");
  }
  const keyButtons = controls.map(([label, name]) => {
    const control = button(label, () => sendKey(name, control), {
      disabled: !canSend(), "aria-label": name, "aria-pressed": name === "Ctrl" ? String(terminal.ctrl) : null,
    });
    return control;
  });
  const ctrlButton = keyButtons[0];
  const paste = button("粘贴", () => {
    const use = text => {
      entry.value += text;
      terminal.input = entry.value;
      entry.focus();
      announce("内容已放入输入框。");
    };
    if (state.clip === "supported" && state.clipboard) {
      use(state.clipboard.startsWith("demo-") || state.clipboard.includes("#key=") ? "" : state.clipboard);
      return;
    }
    showModal("手动粘贴到终端", close => {
      const fieldInput = node("textarea", { rows: "3", "data-initial-focus": true });
      return [muted(state.clip === "denied" ? "读取剪贴板的权限被拒绝。可在下方手动粘贴。" : "可在下方手动粘贴，或直接用键盘粘贴到输入框。"),
        field("粘贴内容", fieldInput),
        actions(button("取消", close), button("插入输入框", () => {
          close();
          requestAnimationFrame(() => use(fieldInput.value));
        }, { variant: "primary" }))];
    });
  }, { disabled: !canSend() });
  paint();
  requestAnimationFrame(() => { if (surface.isConnected) surface.scrollTop = surface.scrollHeight; });
  return node("section", { class: "hu-stack terminal-area" },
    card(between(node("h2", {}, module === "ssh" ? "远端终端" : "工作区终端"), status()),
      muted("Huhu Host · " + vault),
      muted(module === "ssh" ? "模拟远端 · " + target : "在 Huhu Host 上运行 · " + title),
      toolbar(terminal.connected && !paused
        ? button("断开连接", () => { terminal.connected = false; refresh(); })
        : button(terminal.connected ? "重新连接" : "连接终端", () => {
          if (state.mode === "web" && state.offline) return;
          state.terminalPaused = false;
          terminal.connected = true;
          terminal.lines.push(terminal.lines.length ? "连接已恢复，已核对模拟会话状态。" : "模拟连接已建立。");
          refresh("terminal-input");
        }, { variant: "primary", disabled: state.mode === "web" && state.offline })),
    ),
    surface,
    node("div", { class: "terminal-controls", id: "terminal-controls" },
      node("div", { class: "terminal-keys", role: "group", "aria-label": "终端控制键" }, keyButtons, paste),
      node("form", { class: "terminal-entry", onsubmit: event => { event.preventDefault(); sendInput(); } },
        field("终端输入", entry), button("发送", null, { type: "submit", disabled: !canSend(), variant: "primary" })),
    ),
  );
}

function homeView() {
  const move = () => {
    state.boardDone = !state.boardDone;
    announce(state.boardDone ? "卡片已移至完成。" : "卡片已移至待处理。");
    refresh("board-move");
  };
  const board = node("div", { class: "home-board", tabindex: "0", role: "region", "aria-label": "巡检看板" });
  for (const [done, name, example] of [[false, "待处理", "整理值班台账"], [true, "完成", "北岸设备复检"]]) {
    const column = card(node("h3", {}, name),
      node("article", {}, node("strong", {}, example)),
      state.boardDone === done && node("article", {},
        node("strong", {}, "确认二号闸交接"),
        small("东港运维 · 今天"),
        button(done ? "移回待处理" : "移至完成", move, { icon: "ArrowRight", id: "board-move" })));
    column.addEventListener("dragover", event => event.preventDefault());
    column.addEventListener("drop", event => {
      if (event.dataTransfer.getData("text/plain") === "huhu-demo-board-card" && state.boardDone !== done) move();
    });
    const movable = column.querySelector("#board-move")?.closest("article");
    if (movable) {
      movable.draggable = true;
      movable.addEventListener("dragstart", event => event.dataTransfer.setData("text/plain", "huhu-demo-board-card"));
    }
    board.append(column);
  }
  return page("工作台", vault + " · 数据在当前 Huhu Host", [
    card(node("img", { src: "assets/huhu-mark.svg", class: "shell-home-mark", alt: "" }),
      node("h2", {}, "继续处理东港工作簿"),
      toolbar(
        routeLink("notes", notePath, "水位交接", { class: "hu-btn", icon: "NotebookPen" }),
        routeLink("inbox", "cap-01", "待处理捕获", { class: "hu-btn", icon: "Inbox" }),
        routeLink("homecli", "space-east", "运维工作区", { class: "hu-btn", icon: "SquareTerminal" }),
      )),
    node("h2", {}, "巡检看板"), board,
  ]);
}

function taskDetail([id, title]) {
  return card(node("h2", {}, title), row(badge("待跟进"), code(id)),
    muted("可从任务列表打开此任务，或返回继续浏览。任务树和详情编辑见同批 Issue #27 确认原型。"));
}

function newInboxDialog() {
  showModal("新建捕获", close => {
    const title = input({ required: true, maxlength: "120", "data-initial-focus": true });
    const error = node("p", { role: "alert" });
    return node("form", { onsubmit: event => {
      event.preventDefault();
      const problem = noteEditingError();
      if (problem) { error.textContent = problem; return; }
      if (!title.value.trim()) { error.textContent = "请输入捕获内容。"; return; }
      const id = "cap-" + (state.objects.inbox.length + 1);
      state.objects.inbox.unshift([id, title.value.trim(), "刚刚"]);
      close();
      go("inbox", id);
    } }, field("捕获内容", title), error,
    actions(button("取消", close), button("保存捕获", null, { type: "submit", variant: "primary" })));
  });
}

function inboxDetail([id, title]) {
  const existing = state.inboxComments.get(id) || [];
  const comment = node("textarea", { rows: "3" });
  const feedback = node("p", { role: "status" });
  const converted = state.inboxConverted.has(id);
  return card(
    between(node("h2", {}, "捕获详情"), badge(converted ? "已转为任务" : "待处理", converted ? "success" : null)),
    node("p", { class: "hu-prose" }, title),
    converted ? routeLink("tasks", "from-" + id, "打开关联任务", { class: "hu-btn" }) : button("转为任务", () => {
      if (noteEditingError()) { feedback.textContent = noteEditingError(); return; }
      state.inboxConverted.add(id);
      state.objects.tasks.push(["from-" + id, title, "来自收件箱"]);
      refresh();
    }, { icon: "ListTodo" }),
    node("h3", {}, "评论"),
    existing.length > 0 && node("ul", {}, existing.map(text => node("li", { class: "hu-prose" }, text))),
    node("form", { class: "hu-stack", onsubmit: event => {
      event.preventDefault();
      if (noteEditingError()) { feedback.textContent = noteEditingError(); return; }
      if (!comment.value.trim()) { feedback.textContent = "请输入评论。"; return; }
      state.inboxComments.set(id, [...existing, comment.value.trim()]);
      refresh();
    } }, field("评论内容", comment), row(button("发表评论", null, { type: "submit", variant: "primary" })), feedback));
}

function ledgerView(target) {
  if (target) {
    const record = state.ledger.find(([id]) => id === target);
    const back = routeLink("ledger", "", "返回账本", { class: "hu-btn", icon: "ArrowLeft" });
    if (!record) return page("未找到记录", null, callout("账本中没有此记录。", "danger"), back);
    const [, title, type, amount, category, date] = record;
    return page(title, "账本 · 收支详情", settingGroup(
      settingsRow("金额", type, code(amount + " 元")),
      settingsRow("分类", date, badge(category)),
    ), back);
  }
  return page("账本", "收支记录", [
    dataTable(["摘要", "类型", "金额", "分类", "日期", "操作"], state.ledger.map(([id, title, ...columns]) => [
      title, ...columns,
      routeLink("ledger", id, "查看", { class: "hu-btn", "aria-label": "查看" + title }),
    ]), "收支记录列表"),
  ], button("记一笔", () => showModal("新增账目", close => {
    const name = input({ required: true, maxlength: "80", "data-initial-focus": true });
    const amount = input({ required: true, type: "number", min: "0.01", step: "0.01", inputmode: "decimal" });
    const kind = selector("支出", [["支出", "支出"], ["收入", "收入"]]);
    const feedback = node("p", { role: "alert" });
    return node("form", { onsubmit: event => {
      event.preventDefault();
      const problem = noteEditingError();
      if (problem || !name.value.trim()) { feedback.textContent = problem || "请输入摘要。"; return; }
      state.ledger.unshift(["ledger-" + (state.ledger.length + 1), name.value.trim(), kind.value, Number(amount.value).toFixed(2), "其他", "2026-12-05"]);
      close();
      refresh();
    } }, field("摘要", name), field("类型", kind), field("金额", amount), feedback,
    actions(button("取消", close), button("登记", null, { type: "submit", variant: "primary" })));
  }), { icon: "Plus", variant: "primary" }));
}

function safeDetail([id, title]) {
  const current = state.session?.id ?? "desktop";
  if (state.safeOwner === current) {
    const value = state.safeValues.get(id);
    return card(between(node("h2", {}, title), badge("已解锁", "success")),
      copyTextControl(value, "演示条目值"),
      row(button("锁定", () => { state.safeOwner = null; refresh(); }),
        button("编辑备注", () => showModal("编辑演示条目", close => {
          const detail = node("textarea", { value, "data-initial-focus": true });
          const feedback = node("p", { role: "alert" });
          return [field("备注", detail), feedback, actions(button("取消", close), button("保存备注", () => {
            const problem = noteEditingError();
            if (problem) { feedback.textContent = problem; return; }
            state.safeValues.set(id, detail.value);
            close();
            refresh();
          }, { variant: "primary" }))];
        }))));
  }
  const password = input({ type: "password", required: true, autocomplete: "off", id: "safe-password", placeholder: "示例：safe-demo" });
  const feedback = node("p", { role: "alert" });
  return card(node("h2", {}, "保险箱已锁定"), muted("用演示主密码解锁当前会话。"),
    node("form", { class: "hu-stack", onsubmit: event => {
      event.preventDefault();
      const accepted = password.value === "safe-demo";
      password.value = "";
      if (!accepted || state.offline) { feedback.textContent = state.offline ? "暂时无法连接 Host。" : "演示主密码错误。"; return; }
      state.safeOwner = current;
      refresh();
    } }, field("演示主密码", password), row(button("解锁", null, { type: "submit", variant: "primary" })), feedback));
}

function mailDetail([, title, metadata]) {
  return card(between(node("h2", {}, title), badge("收件箱")),
    muted(metadata + " · 巡检协作"),
    node("p", {}, "收到今日《东港水位与设备交接》。二号闸会在下午复检，结果更新到同一篇笔记。"),
    toolbar(button("回复", composeMail, { icon: "Mail", variant: "primary" }),
      routeLink("mail", "accounts", "邮箱账户", { class: "hu-btn", icon: "Settings2" })));
}

function composeMail() {
  showModal("写邮件", close => {
    const address = input({ type: "email", required: true, value: "east@example.invalid", "data-initial-focus": true });
    const text = node("textarea", { rows: "5", required: true });
    const feedback = node("p", { role: "alert" });
    return node("form", { onsubmit: event => {
      event.preventDefault();
      const problem = noteEditingError();
      if (problem || !text.value.trim()) { feedback.textContent = problem || "请输入正文。"; return; }
      state.mailOutbox.push({ address: address.value, text: text.value });
      close();
      setNotice("已加入模拟发件记录。");
      refresh();
    } }, field("收件人", address), field("正文", text), feedback,
    actions(button("取消", close), button("模拟发送", null, { type: "submit", variant: "primary" })));
  });
}

function mailAccounts() {
  const https = state.webVia === "https" && state.host.origin.startsWith("https://");
  const desktop = state.mode === "desktop";
  const ready = desktop || (https && state.oauthClient);
  const description = desktop ? "桌面使用本机回调。"
    : !https ? "当前使用 HTTP 局域网。请在桌面添加 OAuth 账户，或由部署方配置 HTTPS 公开 Origin。"
      : !state.oauthClient ? "HTTPS 已配置。请由部署方提供 Web OAuth 客户端并注册以下回调。"
        : "HTTPS 和 Web OAuth 客户端已配置，可以开始授权。";
  const callback = desktop ? "本机 loopback 回调" : https ? state.host.origin + "/mail/oauth/callback" : "HTTPS Origin + /mail/oauth/callback";
  const showAuth = () => showModal("邮箱授权 · 模拟", close => [
    muted("使用已注册的回调完成本次授权。"), code(callback),
    actions(button("取消授权", () => {
      close();
      state.oauthState = "已取消本次授权，可重新发起。";
      refresh();
    }, { "data-initial-focus": true }), button("模拟授权完成", () => {
      close();
      state.oauthState = "OAuth 账户已添加（模拟回调）。";
      refresh();
    }, { variant: "primary" })),
  ]);
  return [
    card(node("h2", {}, "当前邮箱"), muted("east@example.invalid · 已连接"),
      state.mailOutbox.length > 0 && small("模拟发件记录 · " + state.mailOutbox.length),
      row(button("写邮件", composeMail, { icon: "Mail" }))),
    card(between(node("h2", {}, "添加 OAuth 账户"), badge(ready ? "可授权" : "待配置", ready ? "success" : "warning")),
      callout(description, ready ? "success" : "warning"),
      field("邮箱提供方", selector(state.mailProvider, [["google", "Google"], ["microsoft", "Microsoft"]], {
        onchange: event => { state.mailProvider = event.target.value; },
      })),
      node("p", { class: "hu-prose" }, "回调地址　", code(callback)),
      row(button("开始 OAuth 授权", showAuth, { disabled: !ready, variant: "primary" })),
      state.oauthState && callout(state.oauthState, "success")),
    card(node("h2", {}, "IMAP 密码账户"), muted("邮箱收发和 IMAP 密码方式在 HTTP 局域网仍可使用。"),
      row(button("添加 IMAP 账户", imapDialog))),
  ];
}

function imapDialog() {
  showModal("添加 IMAP 密码账户 · 模拟", close => {
    const mail = input({ type: "email", required: true, value: "east@example.invalid", "data-initial-focus": true });
    const password = input({ type: "password", required: true, autocomplete: "off", value: "demo-imap", maxlength: "40" });
    return node("form", { onsubmit: event => {
      event.preventDefault();
      password.value = "";
      close();
      state.oauthState = "IMAP 账户已添加（模拟）。";
      refresh();
    } }, muted("请使用预填的虚构凭据。"),
    field("邮箱地址", mail), field("示例密码", password),
    actions(button("取消", close), button("添加 IMAP 账户", null, { type: "submit", variant: "primary" })));
  });
}

function automationDetail([id, title, status]) {
  return card(node("h2", {}, title), row(badge(status), code(id)),
    muted(id.includes("occurrences") ? "发生目标已恢复。最近一次提醒已按计划完成。" : "作用域　东港工作簿"),
    !id.includes("occurrences") && routeLink("automations", "plan-east/occurrences/occ-01", "查看最近发生", { class: "hu-btn", icon: "ChevronRight" }));
}

function versionDetail([id, title, metadata]) {
  return card(node("h2", {}, title), muted(metadata),
    node("pre", { class: "notes-pre" }, id === "rev-01" ? "- 外河水位 1.58 m\n+ 外河水位 1.62 m\n+ 复查二号闸限位开关" : "+ 新增巡检模板\n+ 设备名称、检查记录、交接"),
    routeLink("notes", notePath, "打开当前笔记", { class: "hu-btn" }));
}

function packageSettings() {
  const slot = selector("backup", [["backup", "/srv/huhu/backups"], ["share", "/srv/huhu/shares"]], { id: "package-server-target" });
  const source = selector("east-backup.zip", [["east-backup.zip", "east-backup.zip · /srv/huhu/backups"]], { id: "package-server-source" });
  const restoreName = input({ id: "package-restore-name", required: true, value: "东港恢复副本" });
  const picked = input({ id: "package-file", type: "file", accept: ".zip" });
  let localName = "";
  const localHint = node("p", { class: "hu-muted", role: "status" }, "尚未选择文件。");
  picked.addEventListener("change", () => {
    localName = picked.files[0]?.name || "";
    localHint.textContent = localName || "尚未选择文件。";
  });
  const exportResult = node("div", { id: "package-export-result", role: "status" });
  const importResult = node("div", { id: "package-import-result", role: "status" });
  const faultMessage = () => noteEditingError() || {
    expired: "本次传输句柄已过期，请重新发起。",
    disk: "服务器磁盘空间不足，请释放空间后重试。",
    interrupted: "传输中断。请重试，先前的临时内容已清理。",
  }[state.transferFault] || "";
  const setResult = (target, tone, message) => contents(target, callout(message, tone));
  const pending = new Map();
  function cancel(kind) {
    const timer = pending.get(kind);
    if (timer === undefined) return;
    const exporting = kind === "export";
    clearTimeout(timer);
    pending.delete(kind);
    (exporting ? exportButton : importButton).disabled = false;
    (exporting ? exportCancel : importCancel).disabled = true;
    setResult(exporting ? exportResult : importResult, "warning", "本次传输已取消。");
  }
  function startTransfer(kind) {
    if (pending.has(kind)) return;
    const exporting = kind === "export";
    const currentState = state;
    const sessionId = state.session?.id;
    const submit = exporting ? exportButton : importButton;
    const stop = exporting ? exportCancel : importCancel;
    const result = exporting ? exportResult : importResult;
    contents(result, muted(exporting ? "正在准备数据包…" : "正在校验数据包…"));
    submit.disabled = true;
    stop.disabled = false;
    const timer = setTimeout(() => {
      pending.delete(kind);
      submit.disabled = false;
      stop.disabled = true;
      if (state !== currentState) return;
      if (sessionId && state.session?.id !== sessionId) {
        setResult(result, "danger", "会话已结束，请重新发起传输。");
        return;
      }
      if (result.isConnected) transfer(kind);
    }, 850);
    pending.set(kind, timer);
  }
  function transfer(kind) {
    const exporting = kind === "export";
    const result = exporting ? exportResult : importResult;
    const direction = exporting ? state.packageDestination : state.packageSource;
    const sourceName = direction === "client" ? localName : source.value;
    const targetName = restoreName.value.trim();
    const fault = faultMessage();
    if (fault) return setResult(result, "danger", fault);
    if (!exporting && (!sourceName || !sourceName.toLowerCase().endsWith(".zip"))) return setResult(result, "danger", "请选择 ZIP 数据包。");
    if (!exporting && (!targetName || targetName === "." || targetName === ".." || /[\/\\]/u.test(targetName))) {
      return setResult(result, "danger", "请输入服务器新 Vault 的目录名。");
    }
    if (exporting && direction === "client") {
      setResult(result, "success", "浏览器已接收下载任务（模拟）：东港工作簿.zip");
    } else if (exporting) {
      const path = slot.selectedOptions[0].textContent + "/东港工作簿.zip";
      state.packages.push({ kind, path });
      setResult(result, "success", "已模拟保存到服务器：" + path);
    } else {
      const path = "/srv/huhu/restores/" + targetName;
      if (state.packages.some(item => item.kind === "import" && item.path === path)) return setResult(result, "danger", "服务器目标目录已存在，请填写新目录名。");
      state.packages.push({ kind, path, source: sourceName });
      setResult(result, "success", "已模拟从 " + sourceName + " 导入到服务器 " + path);
    }
  }

  const exportMore = field("服务器保存位置", slot);
  const importClient = stack(field("选择本机 ZIP 文件", picked),
    row(button("使用示例数据包", () => { localName = "东港示例.zip"; localHint.textContent = localName; })), localHint);
  const importServer = field("服务器上的数据包", source);
  const exportOptions = node("div", { class: "package-route" });
  const importOptions = node("div", { class: "package-route" });
  function updateOptions() {
    exportMore.hidden = state.packageDestination === "client";
    importClient.hidden = state.packageSource !== "client";
    importServer.hidden = state.packageSource === "client";
  }
  const destination = selector(state.packageDestination, [["client", "下载到本机"], ["server", "保存到服务器"]], {
    id: "package-destination", onchange: event => {
      cancel("export");
      state.packageDestination = event.target.value;
      contents(exportResult);
      updateOptions();
    },
  });
  const sourceMode = selector(state.packageSource, [["client", "从本机上传"], ["server", "从服务器导入"]], {
    id: "package-source", onchange: event => {
      cancel("import");
      state.packageSource = event.target.value;
      contents(importResult);
      updateOptions();
    },
  });
  const exportButton = button("导出数据包", () => startTransfer("export"), { icon: "Download", variant: "primary" });
  const importButton = button("导入数据包", () => startTransfer("import"), { icon: "Upload", variant: "primary" });
  const exportCancel = button("取消导出", () => cancel("export"), { disabled: true });
  const importCancel = button("取消导入", () => cancel("import"), { disabled: true });
  contents(exportOptions, field("导出去向", destination), exportMore);
  contents(importOptions, field("数据包来源", sourceMode), importClient, importServer);
  updateOptions();
  return [
    card(between(node("h2", {}, "导出数据包"), badge(vault)),
      muted("受管文件和附件可随包导出。服务器的凭据与自动化运行状态留在服务器。"),
      exportOptions,
      toolbar(exportButton, exportCancel), exportResult),
    card(node("h2", {}, "导入数据包"),
      muted("两种来源均恢复到服务器的新 Vault 目录。"), importOptions, field("服务器新目录", restoreName, "位于 /srv/huhu/restores/"),
      toolbar(importButton, importCancel), importResult),
  ];
}

function appearanceSettings() {
  const appearance = state.appearance;
  const settingSelect = (key, label, options) => selector(appearance[key], options, {
    "aria-label": label, onchange: event => {
      appearance[key] = event.target.value;
      syncAppearance();
    },
  });
  return settingGroup(
    settingsRow("主题", "沿用 Huhu 工作台配色。", settingSelect("theme", "主题", [["claude", "Claude"], ["apple", "Apple"], ["notion", "Notion"], ["vercel", "Vercel"]])),
    settingsRow("明暗模式", "可在手机和电脑上切换。", settingSelect("mode", "明暗模式", [["light", "浅色"], ["dark", "深色"]])),
    settingsRow("界面密度", "改变表格行和触摸控件的大小。", settingSelect("density", "界面密度", [["default", "默认"], ["compact", "紧凑"], ["touch", "触摸"]])),
    settingsRow("界面字号", "浏览器缩放仍可用。", settingSelect("font", "界面字号", [["regular", "14 px"], ["large", "18 px"]])),
  );
}

function pluginPage() {
  return page("插件中心", "当前 Vault 的插件状态", [
    settingGroup(...modules.filter(([id]) => splitModules.has(id) || id === "ledger").map(([id, name]) =>
      settingsRow(name, state.disabledPlugins.has(id) ? "已停用 · plugin-disabled" : "已启用",
        fieldsetCheck("启用" + name, {
          role: "switch", id: "plugin-" + id, checked: !state.disabledPlugins.has(id),
          onchange: event => {
            if (event.target.checked) state.disabledPlugins.delete(id);
            else state.disabledPlugins.add(id);
            refresh("plugin-" + id);
          },
        })))),
  ]);
}

function gatewayPage() {
  return page("网关", "公开和本机入口", [
    mcpStatus(),
    routeLink("settings", "host", "查看 Host 与访问设置", { class: "hu-btn", icon: "Settings2" }),
  ]);
}

function healthPage() {
  return page("健康", vault + " · Host 连接", [
    settingGroup(
      settingsRow("当前连接", connectionLabel(), badge(state.offline ? "连接中断" : "可用", state.offline ? "warning" : "success")),
      settingsRow("Engine", state.host.engine, badge("代次 " + state.host.generation)),
      settingsRow("对外服务", state.host.enabled ? "已启用" : "已停止", badge(state.host.enabled ? "监听中" : "本机使用")),
    ),
  ]);
}
