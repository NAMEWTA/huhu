"use strict";

const spaceMenu = document.getElementById("space-menu");
const menuNativeKeys = "focusGroup" in HTMLElement.prototype;
let spaceMenuOrigin;

function spaceMenuButton(s, sidebar = false) {
  return btn("space-actions", `${s.name} 的 Space 操作`, {
    id: s.id, i: "Ellipsis", only: true, cls: sidebar ? "space-more" : "",
    attr: 'aria-haspopup="menu" aria-controls="space-menu" aria-expanded="false"',
  });
}

function renderSpaceMenu(s) {
  const h = hostById(s.host);
  const online = isConnected(h);
  const detail = hcCheckNote(h) || `机器管理 · ${h.hcVersion ? "HC " + h.hcVersion : "HC 版本待核对"}`;
  const attr = `data-project="${esc(s.id)}"`;
  const item = (action, label, glyph, disabled = false, cls = "") =>
    btn(action, label, { i: glyph, disabled, cls: "space-command " + cls, attr });
  spaceMenu.innerHTML = `
    <div class="space-menu-title">${spaceMark(s, true)}
      <div><strong class="ellipsis">${esc(s.name)}</strong><code class="ellipsis" title="${esc(s.root)}">${esc(s.root)}</code></div>
    </div>
    ${item("edit", "编辑名称与目录…", "Pencil", !online)}
    ${s.branch ? item("worktree", "新建 Git 工作树…", "GitBranch", !online) : ""}
    ${item("close-layout", "收起全部视图…", "PanelLeftClose", !online || !s.tabs.length)}
    ${item("hide", "从侧栏隐藏", "Eye")}
    <hr>
    <div class="space-menu-machine">
      <button type="button" data-act="machines" data-id="${esc(h.id)}" class="scope-machine"
        aria-label="${esc("管理机器 " + h.name)}" title="${esc("管理机器 " + h.name)}">
        ${icon(h.id === "local" ? "Monitor" : "Server")}
        <span><strong class="ellipsis">${esc(h.name)}</strong><small class="machine-menu-note${h.hcError ? " failed" : ""}">${esc(detail)}</small></span>${icon("ChevronRight")}
      </button>
      ${hcCheckButton(h)}
    </div>
    <hr>
    ${item("delete-space", "删除 Space 配置…", "Trash2", !online, "delete-command")}`;
  spaceMenu.setAttribute("aria-label", s.name + " 的 Space 操作");
  if (!menuNativeKeys) {
    spaceMenu.setAttribute("role", "menu");
    for (const button of spaceMenu.querySelectorAll("button")) {
      button.setAttribute("role", "menuitem");
      button.tabIndex = -1;
    }
  }
}

function placeSpaceMenu() {
  if (!spaceMenuOrigin) return;
  const { button, point } = spaceMenuOrigin;
  const rect = button.getBoundingClientRect();
  if (!button.isConnected || rect.bottom <= 0 || rect.top >= innerHeight) return closeSpaceMenu(false);
  const x = point ? point.x : rect.right - spaceMenu.offsetWidth;
  const below = point ? point.y : rect.bottom + 4;
  const above = (point ? point.y : rect.top - 4) - spaceMenu.offsetHeight;
  const top = below + spaceMenu.offsetHeight <= innerHeight - 8 ? below : above;
  spaceMenu.style.left = Math.max(8, Math.min(x, innerWidth - spaceMenu.offsetWidth - 8)) + "px";
  spaceMenu.style.top = Math.max(8, Math.min(top, innerHeight - spaceMenu.offsetHeight - 8)) + "px";
}

function closeSpaceMenu(restore = true) {
  if (!spaceMenuOrigin) return;
  const { button } = spaceMenuOrigin;
  spaceMenuOrigin = null;
  spaceMenu.hidden = true;
  if (button.hasAttribute("aria-haspopup")) button.setAttribute("aria-expanded", "false");
  if (restore && button.isConnected) button.focus({ preventScroll: true });
}

function openSpaceMenu(s, button, point, enter = false) {
  if (!s || !button) return;
  closeSpaceMenu(false);
  button.focus({ preventScroll: true });
  spaceMenuOrigin = { id: s.id, button, point };
  if (button.hasAttribute("aria-haspopup")) button.setAttribute("aria-expanded", "true");
  renderSpaceMenu(s);
  spaceMenu.hidden = false;
  placeSpaceMenu();
  if (enter) spaceMenu.querySelector("button:not(:disabled)")?.focus({ preventScroll: true });
}

function refreshOpenSpaceMenu(hostId) {
  const s = spaceMenuOrigin && spaceById(spaceMenuOrigin.id);
  if (!s || s.host !== hostId) return;
  const previous = spaceMenu.contains(document.activeElement) && document.activeElement.dataset.act;
  renderSpaceMenu(s);
  placeSpaceMenu();
  if (previous && !spaceMenu.hidden) {
    const next = [...spaceMenu.querySelectorAll("button:not(:disabled)")].find(b => b.dataset.act === previous);
    (next || spaceMenu.querySelector('[data-act="machines"]')).focus({ preventScroll: true });
  }
}

function redrawAfterHcReconnect(h) {
  const origin = spaceMenuOrigin;
  const focusedAction = spaceMenu.contains(document.activeElement) && document.activeElement.dataset.act;
  const surface = origin?.button.closest("#sidebar, #workspace");
  closeSpaceMenu(false);
  if (scopeSpace() && scopeSpace().host !== h.id) sidebar();
  else draw();
  if (!surface || !origin) return;
  const selector = `[data-act="${origin.button.dataset.act}"][data-id="${CSS.escape(origin.id)}"]`;
  const replacement = surface.querySelector(selector);
  if (!replacement?.offsetWidth) return;
  openSpaceMenu(spaceById(origin.id), replacement, origin.point);
  if (focusedAction) spaceMenu.querySelector(`[data-act="${focusedAction}"]:not(:disabled)`)?.focus({preventScroll: true});
}

document.addEventListener("contextmenu", event => {
  const button = event.target.closest('.space-line [data-act="space"]');
  if (!button) return;
  event.preventDefault();
  openSpaceMenu(spaceById(button.dataset.id), button, { x: event.clientX, y: event.clientY }, true);
});
document.addEventListener("pointerdown", event => {
  if (spaceMenuOrigin && !spaceMenu.contains(event.target) && !spaceMenuOrigin.button.contains(event.target)) closeSpaceMenu(false);
});
document.addEventListener("focusin", event => {
  if (spaceMenuOrigin && !spaceMenu.contains(event.target) && spaceMenuOrigin.button !== event.target) closeSpaceMenu(false);
});
document.addEventListener("keydown", event => {
  const opener = event.target.closest('[data-act="space-actions"], .space-line [data-act="space"]');
  const contextual = event.key === "ContextMenu" || (event.shiftKey && event.key === "F10");
  if (opener && (contextual || (opener.dataset.act === "space-actions" && event.key === "ArrowDown"))) {
    event.preventDefault();
    openSpaceMenu(spaceById(opener.dataset.id), opener, null, true);
    return;
  }
  if (!spaceMenuOrigin) return;
  if (event.key === "Escape" || event.key === "Tab") {
    if (event.key === "Escape") event.preventDefault();
    closeSpaceMenu();
    return;
  }
  if (menuNativeKeys && spaceMenu.contains(event.target)) return;
  if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
  const items = [...spaceMenu.querySelectorAll("button:not(:disabled)")];
  const index = items.indexOf(document.activeElement);
  const next = event.key === "Home" ? 0 : event.key === "End" ? items.length - 1
    : event.key === "ArrowDown" ? (index + 1) % items.length : (index <= 0 ? items.length : index) - 1;
  items[next]?.focus({ preventScroll: true });
  event.preventDefault();
});
window.addEventListener("resize", placeSpaceMenu);
document.addEventListener("scroll", event => {
  if (spaceMenuOrigin && !spaceMenu.contains(event.target)) placeSpaceMenu();
}, true);
