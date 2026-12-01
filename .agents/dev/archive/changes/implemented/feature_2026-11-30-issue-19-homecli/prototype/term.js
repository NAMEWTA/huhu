/* 终端输入（模拟）、脚本化的 hc machine add/login 终端、分栏拖动与落点预览、分隔条、快捷键、命令面板。 */
(function () {
  const HC = window.HC;
  const { esc, $, $$ } = HC;
  const { h } = Kit;
  const S = () => HC.S;
  const R = () => HC.render();
  const dialogOpen = () => !!document.querySelector("dialog[open]");

  /* ---------- pane 聚焦（点击） ---------- */
  document.addEventListener("click", (e) => {
    const pane = e.target.closest("#hc .hc-pane");
    if (!pane || e.target.closest("button")) return;
    const id = pane.dataset.pane;
    if (id.startsWith("peek-")) return;
    const loc = HC.locate(id);
    if (!loc || loc.tb.focus === id) { const tm = $(".hc-term", pane); tm && tm.focus({ preventScroll: true }); return; }
    HC.focusPane(id); R(); HC.focusActiveTerm();
  });

  /* ---------- 终端按键 ---------- */
  const line = (t, text, c) => t.lines.push({ t: text, c });
  function shellCommand(t, cmd) {
    const m = HC.mach(t.machine);
    const prompt = `${t.cwd.replace(/^\/home\/\w+/, "~")} $ `;
    line(t, prompt + cmd, "cmd");
    const [c, ...args] = cmd.trim().split(/\s+/);
    if (!c) return;
    if (c === "clear") { t.lines = []; return; }
    if (c === "pwd") return line(t, t.cwd);
    if (c === "whoami") return line(t, m.home.split("/").pop());
    if (c === "hostname") return line(t, m.kind === "local" ? "wta-desktop" : m.name);
    if (c === "ls") { const tr = HC.FILES[t.machine + ":" + t.cwd]; return line(t, tr ? tr.map((n) => n.name + (n.dir ? "/" : "")).join("  ") : "（空）"); }
    if (c === "hc" && args[0] === "ls") { Object.values(S().terms).filter((x) => x.machine === t.machine || t.machine === "local").forEach((x) => line(t, `${x.addr.padEnd(12)} ${HC.PROGRAMS[x.program].name.padEnd(12)} ${x.status.padEnd(8)} ${x.cwd}`, "dim")); return; }
    if (c === "hc" && args[0] === "machine" && args[1] === "ls") { S().machines.forEach((x) => line(t, `${x.name.padEnd(10)} ${HC.STATE_WORD[x.state].padEnd(8)} hc ${x.hc}  ${x.kind === "local" ? "" : x.target}`, x.state === "connected" ? "ok" : "warn")); return; }
    if (c === "git" && args[0] === "status") return line(t, "On branch main\nnothing to commit, working tree clean");
    if (c === "exit") return line(t, "（原型：请用 pane 的 ✕ 关闭终端）", "dim");
    line(t, `bash: ${c}: command not found`, "err");
  }
  function submit(t) {
    const text = t.buf;
    t.buf = "";
    if (t.script) return HC.scriptStep(t, text);
    if (HC.isAgent(t)) {
      line(t, "› " + text, "cmd");
      if (t.status === "blocked") { t.status = "working"; line(t, "（已回答，Agent 继续运行）", "dim"); R(); return; }
      line(t, "（模拟）已发送给 " + HC.PROGRAMS[t.program].name, "dim");
    } else shellCommand(t, text);
    HC.paintTerm(t.addr);
  }
  document.addEventListener("keydown", (e) => {
    const el = e.target.closest && e.target.closest("#hc .hc-term");
    if (!el || dialogOpen()) return;
    const t = HC.term(el.dataset.term);
    if (!t || t.owner === "other" || HC.mach(t.machine).state !== "connected") return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === "Enter") { e.preventDefault(); submit(t); }
    else if (e.key === "Backspace") { e.preventDefault(); t.buf = t.buf.slice(0, -1); HC.paintTerm(t.addr); }
    else if (e.key.length === 1) { e.preventDefault(); t.buf += e.key; HC.paintTerm(t.addr); }
  });

  /* ---------- 脚本化终端：模拟 hc machine add / login 的交互 ---------- */
  HC.openScriptTerminal = ({ kind, spec, machine, onDone }) => {
    const plat = S().platform;
    let sp = HC.aSpace();
    if (!sp) sp = HC.newSpace({ name: "~", machine: "local", folder: "/home/wta" });
    const target = machine ? machine.name : spec.target || spec.alias;
    const host = machine ? { outcome: "password", user: machine.target.split("@")[0], hostname: machine.target } : spec.host;
    const cmd = kind === "login" ? `hc machine login ${target}` : `hc machine add ${spec.cmdArgs}`;
    const t = HC.makeTerm("local", "shell", "/home/wta", cmd);
    t.lines = [{ t: "$ " + cmd, c: "cmd" }];
    const steps = [];
    const label = host && host.alias ? host.alias : target;
    const ip = host && host.hostname ? host.hostname : target;
    if (host.outcome === "hostkey") steps.push({ ask: `The authenticity of host '${label} (${ip})' can't be established.\nED25519 key fingerprint is SHA256:q3Zp0m1VxWmI0H7n8cD2eFhK4oPz9sYtJbUaLrNg6Ew.\nAre you sure you want to continue connecting (yes/no)? `, check: (v) => (/^yes$/i.test(v) ? true : "Host key verification failed.") });
    if (host.outcome === "password" || kind === "login") steps.push({ ask: `${host.user || "user"}@${label}'s password: `, mask: true, tries: 3, check: (v) => (v && v !== "wrong" ? true : "Permission denied, please try again.") });
    if (host.outcome === "hc_missing") steps.push({ ask: `hc is missing on ${label}. Copy hc 0.1.22 (${host.os}) there? [y/N] `, check: (v) => (/^y(es)?$/i.test(v) ? true : "hc machine add: hc is required on the other machine."), after: `copying hc 0.1.22 to ${label} … done` });
    t.script = { steps, i: 0, kind, spec, machine, onDone, tries: 0, host };
    HC.addTermLines(t, steps);
    HC.openTerm(sp, t, sp.tabs.length ? "down" : "tab");
    R(); HC.focusActiveTerm();
  };
  HC.addTermLines = (t, steps) => { const st = steps[t.script.i]; if (!st) return finish(t, true); st.ask.split("\n").forEach((l, i, a) => line(t, l, i === a.length - 1 ? "warn" : "dim")); t.script.mask = !!st.mask; };
  HC.scriptStep = (t, value) => {
    const sc = t.script, st = sc.steps[sc.i];
    const last = t.lines[t.lines.length - 1];
    if (last && !st.mask) last.t += value;
    const r = st.check(value);
    if (r === true) { if (st.after) line(t, st.after, "dim"); sc.i++; sc.tries = 0; sc.mask = false; if (sc.i >= sc.steps.length) finish(t, true); else HC.addTermLines(t, sc.steps); }
    else if (st.tries && ++sc.tries < st.tries) { line(t, r, "err"); line(t, st.ask, "warn"); }
    else { line(t, r, "err"); finish(t, false); }
    R();
  };
  function finish(t, ok) {
    const sc = t.script;
    t.script = null;
    if (ok) {
      line(t, `✓ ${sc.machine ? sc.machine.name : sc.spec.name} 已连接 · hc 0.1.22 · generation 1`, "ok");
      if (sc.onDone) sc.onDone(true); else if (sc.machine) { sc.machine.state = "connected"; sc.machine.why = ""; Kit.toast(`${sc.machine.name} 已重新登录并连接`); }
    } else { line(t, "hc: 操作未完成，机器列表没有变化。", "err"); sc.onDone && sc.onDone(false); Kit.toast("hc 操作失败，详见终端", { tone: "danger" }); }
    line(t, `${t.cwd} $ `, "dim");
  }

  /* ---------- 分隔条 ---------- */
  function nodeAt(tb, path) { let n = tb.layout; for (const c of path) n = n[c]; return n; }
  document.addEventListener("pointerdown", (e) => {
    const dv = e.target.closest("#hc .hc-divider");
    if (!dv) return;
    e.preventDefault();
    const tb = HC.aTab(), split = dv.parentElement, node = nodeAt(tb, dv.dataset.path.split("").map((c) => c));
    const row = split.dataset.dir === "row", rect = split.getBoundingClientRect();
    dv.classList.add("is-active"); dv.setPointerCapture(e.pointerId);
    const move = (ev) => {
      const r = Math.max(0.15, Math.min(0.85, row ? (ev.clientX - rect.left) / rect.width : (ev.clientY - rect.top) / rect.height));
      node.r = r; split.children[0].style.setProperty("--g", r); split.children[2].style.setProperty("--g", 1 - r); dv.setAttribute("aria-valuenow", Math.round(r * 100));
    };
    const up = () => { dv.removeEventListener("pointermove", move); dv.removeEventListener("pointerup", up); dv.classList.remove("is-active"); };
    dv.addEventListener("pointermove", move); dv.addEventListener("pointerup", up);
  });
  document.addEventListener("keydown", (e) => {
    const dv = e.target.closest && e.target.closest("#hc .hc-divider");
    if (!dv || !/^Arrow/.test(e.key)) return;
    const node = nodeAt(HC.aTab(), dv.dataset.path.split(""));
    const d = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key];
    node.r = Math.max(0.15, Math.min(0.85, node.r + d * 0.03));
    e.preventDefault(); R();
  });

  /* ---------- pane 拖动：四向落点预览，Esc / 失焦 / 取消恢复原样 ---------- */
  let D = null;
  const clean = () => { if (!D) return; D.overlay && D.overlay.remove(); D.tip && D.tip.remove(); D.ghost && D.ghost.remove(); D.src && D.src.classList.remove("is-dragging"); D = null; };
  document.addEventListener("pointerdown", (e) => {
    const head = e.target.closest("#hc .hc-phead");
    if (!head || e.target.closest("button") || e.button !== 0) return;
    const pane = head.closest(".hc-pane");
    if (pane.dataset.pane.startsWith("peek-")) return;
    D = { id: pane.dataset.pane, src: pane, sx: e.clientX, sy: e.clientY, on: false, pid: e.pointerId, head };
    try { head.setPointerCapture(e.pointerId); } catch (x) { /* 已释放 */ }
  });
  document.addEventListener("pointermove", (e) => {
    if (!D) return;
    if (!D.on) {
      if (Math.hypot(e.clientX - D.sx, e.clientY - D.sy) < 6) return;
      D.on = true; D.src.classList.add("is-dragging");
      D.layout = D.src.closest(".hc-layout");
      D.ghost = h("div", { class: "hc-ghost" }, $(".hc-pname", D.src).textContent + " · 拖到另一个 pane 的边缘");
      document.body.appendChild(D.ghost);
    }
    D.ghost.style.left = e.clientX + "px"; D.ghost.style.top = e.clientY + "px";
    const over = document.elementsFromPoint(e.clientX, e.clientY).map((x) => x.closest && x.closest(".hc-pane")).find((p) => p && p !== D.src && D.layout.contains(p));
    if (!over) { D.overlay && D.overlay.remove(); D.overlay = null; D.zone = null; return; }
    const r = over.getBoundingClientRect(), L = D.layout.getBoundingClientRect();
    const fx = (e.clientX - r.left) / r.width, fy = (e.clientY - r.top) / r.height;
    const ds = { left: fx, right: 1 - fx, up: fy, down: 1 - fy };
    const near = Object.entries(ds).sort((a, b) => a[1] - b[1])[0];
    const zone = near[1] < 0.28 ? near[0] : "center";
    D.zone = zone; D.target = over.dataset.pane;
    const box = { left: [0, 0, 0.5, 1], right: [0.5, 0, 0.5, 1], up: [0, 0, 1, 0.5], down: [0, 0.5, 1, 0.5], center: [0, 0, 1, 1] }[zone];
    if (!D.overlay) { D.overlay = h("div", { class: "hc-drop", "aria-hidden": "true" }); D.layout.appendChild(D.overlay); }
    Object.assign(D.overlay.style, { left: r.left - L.left + box[0] * r.width + "px", top: r.top - L.top + box[1] * r.height + "px", width: box[2] * r.width + "px", height: box[3] * r.height + "px" });
    D.overlay.dataset.zone = zone;
    D.ghost.textContent = { left: "放到左侧", right: "放到右侧", up: "放到上方", down: "放到下方", center: "与它交换位置" }[zone] + "（Esc 取消）";
  });
  document.addEventListener("pointerup", () => {
    if (!D) return;
    const d = D;
    if (!d.on || !d.zone) { clean(); return; }
    const tb = HC.locate(d.id).tb;
    clean();
    HC.movePane(tb, d.id, d.target, d.zone);
    tb.focus = d.id; R();
    Kit.toast(d.zone === "center" ? "已交换两个 pane 的位置" : "已移动 pane（布局按 revision 一次提交）");
  });
  document.addEventListener("pointercancel", () => clean());
  window.addEventListener("blur", () => clean());
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && D && D.on) { e.preventDefault(); e.stopPropagation(); clean(); Kit.toast("已取消，布局保持原样"); } }, true);
  HC.dragging = () => !!(D && D.on);

  /* ---------- Tab / Space 的拖动排序（HTML5） ---------- */
  let dragTab = null, dragSpace = null;
  document.addEventListener("dragstart", (e) => {
    const tab = e.target.closest && e.target.closest("#hc .hc-tab"), sp = e.target.closest && e.target.closest("#hc .hc-space[draggable]");
    if (tab) { dragTab = tab.dataset.id; e.dataTransfer.setData("text/plain", dragTab); e.dataTransfer.effectAllowed = "move"; }
    else if (sp) { dragSpace = sp.dataset.id; e.dataTransfer.setData("text/plain", dragSpace); e.dataTransfer.effectAllowed = "move"; sp.classList.add("is-dragging"); }
  });
  document.addEventListener("dragover", (e) => {
    const tab = e.target.closest && e.target.closest("#hc .hc-tab"), sp = e.target.closest && e.target.closest("#hc .hc-space[draggable]");
    $$("#hc .is-drop").forEach((x) => x.classList.remove("is-drop"));
    if (dragTab && tab && tab.dataset.id !== dragTab) { e.preventDefault(); tab.classList.add("is-drop"); }
    else if (dragSpace && sp && sp.dataset.id !== dragSpace && HC.space(sp.dataset.id).machine === HC.space(dragSpace).machine) { e.preventDefault(); sp.classList.add("is-drop"); }
  });
  document.addEventListener("drop", (e) => {
    const tab = e.target.closest && e.target.closest("#hc .hc-tab"), sp = e.target.closest && e.target.closest("#hc .hc-space[draggable]");
    if (dragTab && tab) { const s = HC.aSpace(); const a = s.tabs.findIndex((t) => t.id === dragTab), b = s.tabs.findIndex((t) => t.id === tab.dataset.id); const [m] = s.tabs.splice(a, 1); s.tabs.splice(b, 0, m); e.preventDefault(); R(); }
    else if (dragSpace && sp && sp.dataset.id !== dragSpace) { const l = S().spaces; const a = l.findIndex((t) => t.id === dragSpace), b = l.findIndex((t) => t.id === sp.dataset.id); if (l[a].machine === l[b].machine) { const [m] = l.splice(a, 1); l.splice(b, 0, m); e.preventDefault(); R(); } }
    dragTab = dragSpace = null;
  });
  document.addEventListener("dragend", () => { dragTab = dragSpace = null; $$("#hc .is-drop, #hc .is-dragging").forEach((x) => x.classList.remove("is-drop", "is-dragging")); });

  /* ---------- 键盘：焦点、交换、最大化 ---------- */
  function neighbor(id, dir) {
    const cur = $(`.hc-pane[data-pane="${id}"]`);
    if (!cur) return null;
    const c = cur.getBoundingClientRect(), cx = c.left + c.width / 2, cy = c.top + c.height / 2;
    let best = null, bd = 1e9;
    $$("#hc .hc-layout .hc-pane").forEach((p) => {
      if (p === cur) return;
      const r = p.getBoundingClientRect(), px = r.left + r.width / 2, py = r.top + r.height / 2;
      const ok = dir === "left" ? px < cx - 4 : dir === "right" ? px > cx + 4 : dir === "up" ? py < cy - 4 : py > cy + 4;
      const d = Math.hypot(px - cx, py - cy);
      if (ok && d < bd) { bd = d; best = p.dataset.pane; }
    });
    return best;
  }
  document.addEventListener("keydown", (e) => {
    if (dialogOpen()) return;
    const tb = HC.aTab();
    const k = e.key;
    if (e.ctrlKey && e.shiftKey && k.toLowerCase() === "p") { e.preventDefault(); HC.palette("commands"); return; }
    if (e.ctrlKey && !e.shiftKey && k.toLowerCase() === "k") { e.preventDefault(); HC.palette("goto"); return; }
    if (e.ctrlKey && e.shiftKey && k.toLowerCase() === "n") { e.preventDefault(); const sp = HC.aSpace(); HC.newSpaceDialog(sp ? sp.machine : "local", {}); return; }
    if (S().phase !== "ready" || !tb) return;
    if (e.ctrlKey && e.shiftKey && k.toLowerCase() === "t") { e.preventDefault(); HC.newShell(HC.aSpace(), "tab"); return; }
    if (e.ctrlKey && e.shiftKey && k.toLowerCase() === "w") { e.preventDefault(); tb.focus && HC.closePane(tb.focus); return; }
    if (e.altKey && /^Arrow/.test(k) && tb.focus) {
      const dir = k.slice(5).toLowerCase();
      const n = neighbor(tb.focus, dir);
      if (!n) return;
      e.preventDefault();
      if (e.shiftKey) { HC.swapLeaves(tb, tb.focus, n); tb.focus = n; } else tb.focus = n;
      S().focusPane = tb.focus; R(); HC.focusActiveTerm();
    } else if (e.altKey && k.toLowerCase() === "z" && tb.focus) { e.preventDefault(); tb.zoom = tb.zoom ? null : tb.focus; R(); }
    else if (k === "Escape" && S().peek) { S().peek = null; R(); HC.focusActiveTerm(); }
  });

  /* ---------- 命令面板 / 转到 ---------- */
  HC.palette = (mode, trigger) => {
    const S0 = S();
    const sp = HC.aSpace(), tb = HC.aTab();
    const cmds = [
      ["Space", "新建 Space…", "Ctrl+Shift+N", () => HC.newSpaceDialog(sp ? sp.machine : "local", {})],
      ["Tab", "新建终端 Tab", "Ctrl+Shift+T", () => sp && HC.newShell(sp, "tab")],
      ["Pane", "向右分栏", "", () => tb && HC.splitPane(tb.focus, "right")],
      ["Pane", "向下分栏", "", () => tb && HC.splitPane(tb.focus, "down")],
      ["Pane", "最大化 / 还原 pane", "Alt+Z", () => { if (tb) { tb.zoom = tb.zoom ? null : tb.focus; R(); } }],
      ["Pane", "关闭 pane…", "Ctrl+Shift+W", () => tb && HC.closePane(tb.focus)],
      ["Tab", "收起当前 Tab（settle）", "", () => { if (tb) { tb.settled = true; const v = sp.tabs.find((t) => !t.settled); sp.activeTab = v ? v.id : tb.id; R(); } }],
      ["App", "打开 Files", "", () => { S0.panel = "files"; R(); }],
      ["App", "打开 Changes", "", () => { S0.panel = "changes"; R(); }],
      ["App", "会话历史", "", () => { S0.panel = "history"; R(); }],
      ["App", "添加机器…", "", () => HC.addMachineDialog()],
      ["App", "设置", "", () => { S0.view = "settings"; R(); }],
      ["App", "收起 / 展开侧栏", "", () => { S0.collapsed = !S0.collapsed; R(); }],
    ];
    const gotos = [];
    S0.spaces.forEach((s) => { gotos.push(["Space", `${s.name} · ${HC.mLabel(HC.mach(s.machine))}${s.hidden ? "（已隐藏）" : ""}`, s.folder, () => { s.hidden = false; S0.active = s.id; S0.view = "work"; R(); HC.focusActiveTerm(); }]); s.tabs.forEach((t) => gotos.push(["Tab", `${s.name} / ${HC.tabLabel(t)}`, "", () => { S0.active = s.id; s.activeTab = t.id; t.settled = false; S0.view = "work"; R(); HC.focusActiveTerm(); }])); });
    HC.agents().forEach((a) => gotos.push(["Agent", `${a.title || a.name} · ${a.addr}`, a.status, () => HC.ACT["open-agent"]({ dataset: { a: a.addr } })]));
    const items = mode === "goto" ? gotos : cmds;
    const input = h("input", { class: "hu-input", placeholder: mode === "goto" ? "转到 Space、Tab 或 Agent…" : "输入命令…", "aria-label": mode === "goto" ? "转到" : "命令", role: "combobox", "aria-expanded": "true", "aria-controls": "hc-pal-list" });
    const list = h("div", { class: "hc-pal-list", id: "hc-pal-list", role: "listbox" });
    let sel = 0, shown = [];
    const paint = () => {
      const q = input.value.trim().toLowerCase();
      shown = items.filter((x) => !q || (x[1] + x[0] + x[2]).toLowerCase().includes(q));
      sel = Math.min(sel, Math.max(0, shown.length - 1));
      list.replaceChildren(...(shown.length ? shown.map((x, i) => h("button", { type: "button", role: "option", class: "hc-pal-item", "aria-selected": String(i === sel), onclick: () => run(i) }, h("span", { class: "hu-muted", style: { width: "48px", fontSize: "11px" } }, x[0]), h("span", null, x[1]), h("small", null, x[2]))) : [h("div", { class: "hc-pal-grp" }, "没有匹配项")]));
    };
    let api;
    const run = (i) => { const x = shown[i]; if (!x) return; api.close(); setTimeout(x[3], 0); };
    api = HC.dlg({ title: mode === "goto" ? "转到…" : "命令", main: h("div", { class: "hc-pal" }, input, list), primary: null, cancelLabel: "关闭" }, trigger);
    input.addEventListener("input", () => { sel = 0; paint(); });
    input.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown") { e.preventDefault(); sel = Math.min(shown.length - 1, sel + 1); paint(); }
      else if (e.key === "ArrowUp") { e.preventDefault(); sel = Math.max(0, sel - 1); paint(); }
      else if (e.key === "Enter") { e.preventDefault(); run(sel); }
    });
    paint(); input.focus();
  };
})();

/* 辅助栏里的输入：提交说明、历史搜索（直接改状态，不重绘输入框本身） */
(function () {
  const HC = window.HC;
  document.addEventListener("input", (e) => {
    const k = e.target.dataset && e.target.dataset.k;
    if (k === "commit-msg") { HC.S.commitMsg = e.target.value; const b = document.querySelector('[data-k="commit-btn"]'); if (b) b.disabled = !e.target.value.trim(); }
    else if (k === "hist-q") { HC.S.history.q = e.target.value; HC.render(); }
  });
})();
