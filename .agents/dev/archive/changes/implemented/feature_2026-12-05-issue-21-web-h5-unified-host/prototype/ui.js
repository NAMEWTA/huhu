const byId = id => document.getElementById(id);
const contents = (root, ...children) => {
  root.replaceChildren();
  append(root, children);
  return root;
};

function append(root, children) {
  for (const child of children.flat(Infinity)) {
    if (child instanceof Node || typeof child === "string" || typeof child === "number") root.append(child instanceof Node ? child : String(child));
  }
}

function node(tag, attributes = {}, ...children) {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (value === null || value === undefined || value === false) continue;
    if (name.startsWith("on")) element.addEventListener(name.slice(2), value);
    else if (name === "value") element.value = value;
    else if (name === "checked") element.checked = value;
    else element.setAttribute(name, value === true ? "" : value);
  }
  append(element, children);
  return element;
}

function glyph(name) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", "hu-icon");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "1.8");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  // This geometry comes only from the local icon table, never from input or routes.
  svg.innerHTML = icons[name] ?? icons.FileText;
  return svg;
}

function button(label, run, options = {}) {
  const { icon, variant, iconOnly, ...attributes } = options;
  return node("button", {
    type: "button", class: "hu-btn", "data-variant": variant, "data-icon-only": iconOnly,
    "aria-label": iconOnly ? label : null, title: iconOnly ? label : null, onclick: run, ...attributes,
  }, icon && glyph(icon), !iconOnly && label);
}

function routeLink(module, target, label, options = {}) {
  const { mode = state.mode, icon, active, iconOnly, ...attributes } = options;
  return node("a", {
    href: routeHash(module, target, mode), "aria-current": active,
    "aria-label": iconOnly ? label : null, title: iconOnly ? label : null,
    onclick: event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
      event.preventDefault();
      const drawer = byId("navigation");
      if (drawer.open) drawer.close("route");
      go(module, target, mode);
    }, ...attributes,
  }, icon && glyph(icon), !iconOnly && label);
}

function field(label, control, hint) {
  return node("label", { class: "hu-field" }, node("span", {}, label), control, hint && small(hint));
}

function input(attributes) {
  return node("input", attributes);
}

function selector(value, options, attributes = {}) {
  const select = node("select", attributes);
  for (const [id, text] of options) select.append(node("option", { value: id }, text));
  select.value = value;
  return select;
}

function fieldsetCheck(label, attributes) {
  return node("label", { class: "hu-check" }, input({ type: "checkbox", ...attributes }), node("span", {}, label));
}

const row = (...children) => node("div", { class: "hu-row" }, children);
const between = (...children) => node("div", { class: "hu-row hu-row-between" }, children);
const stack = (...children) => node("div", { class: "hu-stack" }, children);
const card = (...children) => node("section", { class: "hu-card hu-stack" }, children);
const small = value => node("small", { class: "hu-small hu-muted" }, value);
const muted = text => node("p", { class: "hu-muted hu-prose" }, text);
const badge = (label, tone) => node("span", { class: "hu-badge", "data-tone": tone }, label);
const callout = (label, tone = "warning") => node("p", { class: "hu-callout", "data-tone": tone, role: tone === "danger" ? "alert" : "status" }, label);
const code = value => node("code", {}, value);

function toolbar(...children) {
  return node("div", { class: "hu-row", "data-control-toolbar": true }, children);
}

function settingsRow(title, detail, controls) {
  return node("div", { class: "hu-setting-row" },
    node("div", {}, node("h3", {}, title), muted(detail)),
    row(controls));
}

function settingGroup(...children) {
  return node("div", { class: "hu-setting-group" }, children);
}

function pageHead(title, subtitle, action, attributes = {}) {
  return node("header", { class: "shell-page-head", ...attributes },
    between(node("div", {}, node("h1", { tabindex: "-1", "data-page-title": true }, title), subtitle && muted(subtitle)), action));
}

function page(title, subtitle, children, action) {
  return node("section", { class: "shell-page" }, pageHead(title, subtitle, action),
    node("div", { class: "shell-page-body hu-stack" }, children));
}

function dataTable(columns, rows, label) {
  return node("div", { class: "hu-data-scroll", tabindex: "0", role: "region", "aria-label": label },
    node("table", { class: "hu-data-table" },
      node("thead", {}, node("tr", {}, columns.map(column => node("th", { scope: "col" }, column)))),
      node("tbody", {}, rows.map(cells => node("tr", {}, cells.map(cell => node("td", {}, cell)))))));
}

function segmented(items, selected, onChange, label) {
  const tabs = node("div", { class: "hu-segmented", role: "group", "aria-label": label });
  items.forEach(([id, name]) => tabs.append(button(name, () => onChange(id), { "aria-pressed": String(id === selected), "data-segment": id })));
  tabs.addEventListener("keydown", event => {
    if (!["ArrowLeft", "ArrowRight"].includes(event.key)) return;
    const buttons = [...tabs.querySelectorAll("button")];
    const index = buttons.indexOf(event.target);
    if (index < 0) return;
    event.preventDefault();
    const next = buttons[(index + (event.key === "ArrowRight" ? 1 : -1) + buttons.length) % buttons.length];
    next.focus();
  });
  return tabs;
}

function announce(message) {
  byId("announcement").textContent = message;
}

function setNotice(message, tone = "success") {
  state.notice = [message, tone];
  announce(message);
}

function takeNotice() {
  const value = state.notice;
  state.notice = null;
  return value && callout(...value);
}

function captureScroll() {
  const pane = byId("module-list");
  if (pane?.getClientRects().length) state.listScroll.set(pane.dataset.module, pane.scrollTop);
}

function refresh(focusId) {
  captureScroll();
  const scroll = byId("main").scrollTop;
  const detailTop = byId("module-detail")?.scrollTop;
  render();
  byId("main").scrollTop = scroll;
  if (byId("module-detail")) byId("module-detail").scrollTop = detailTop ?? 0;
  if (focusId) byId(focusId)?.focus({ preventScroll: true });
}

const modalDialog = byId("modal");
let currentModal = null;

function closeModal(instance = currentModal, restoreFocus = true) {
  if (!instance || currentModal !== instance) return;
  currentModal = null;
  if (modalDialog.open) modalDialog.close();
  for (const field of modalDialog.querySelectorAll("[data-ephemeral]")) field.value = "";
  contents(modalDialog);
  instance.onClose?.();
  if (!restoreFocus || currentModal) return;
  if (instance.invoker instanceof HTMLElement && instance.invoker.isConnected) {
    instance.invoker.focus({ preventScroll: true });
  } else if (!byId("main").contains(document.activeElement)) {
    byId("main").focus();
  }
}

modalDialog.addEventListener("cancel", event => {
  event.preventDefault();
  closeModal();
});
modalDialog.addEventListener("close", () => {
  // A close event can arrive after the next dialog has already opened.
  if (!modalDialog.open) closeModal();
});

function showModal(title, build, options = {}) {
  closeModal(currentModal, false);
  const instance = { invoker: document.activeElement, onClose: options.onClose };
  const close = () => closeModal(instance);
  currentModal = instance;
  const container = node("div", { class: "hu-dialog-content" },
    between(node("h2", { id: "modal-title" }, title),
      button("关闭对话框", close, { icon: "X", iconOnly: true, variant: "ghost" })));
  append(container, [build(close)]);
  contents(modalDialog, container);
  modalDialog.showModal();
  container.querySelector("[data-initial-focus]")?.focus();
}

function actions(...children) {
  return node("div", { class: "hu-row hu-dialog-actions" }, children);
}

function confirmAction(title, description, confirmLabel, run) {
  showModal(title, close => [muted(description), actions(
    button("取消", close, { "data-initial-focus": true }),
    button(confirmLabel, () => {
      close();
      run();
    }, { variant: "danger" })
  )]);
}

function copyTextControl(value, label) {
  const box = input({ readonly: true, value, "aria-label": label, spellcheck: "false", "data-ephemeral": true });
  const status = node("span", { class: "hu-small hu-muted", role: "status" });
  const copy = button("复制", () => {
    if (state.clip === "supported") {
      state.clipboard = value;
      status.textContent = "已复制（模拟剪贴板）";
    } else {
      box.focus();
      box.select();
      status.textContent = state.clip === "denied" ? "剪贴板权限被拒绝，内容已选中，请手动复制。" : "此浏览器无剪贴板接口，内容已选中，请手动复制。";
    }
  }, { icon: "Copy", "aria-label": "复制" + label });
  return stack(node("div", { class: "hu-field host-copy-field" }, box, copy), status);
}

function downloadDraft(text) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=UTF-8" }));
  const link = node("a", { href: url, download: "huhu-demo-drafts.txt" });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1200);
}
