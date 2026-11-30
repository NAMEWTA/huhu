/* Huhu 共享原语（界面修复原型）：Kit.h / icon / dialog / confirm / field / menu / multiSelect / dateField / toast / switchBtn。
   纯 DOM，无依赖，file:// 直接运行。生产实现用 React Aria Components 重写日期组件，交互按这里的行为。 */
(function (root) {
  'use strict';

  /* ---------- 图标（24 栅格，描边） ---------- */
  const I = {
    check: '<path d="M20 6 9 17l-5-5"/>', x: '<path d="M18 6 6 18M6 6l12 12"/>', plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    'chevron-down': '<path d="m6 9 6 6 6-6"/>', 'chevron-up': '<path d="m18 15-6-6-6 6"/>', 'chevron-left': '<path d="m15 18-6-6 6-6"/>', 'chevron-right': '<path d="m9 18 6-6-6-6"/>',
    calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>', clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    trash: '<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v5M14 11v5"/>', edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
    more: '<g fill="currentColor" stroke="none"><circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/></g>',
    folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/>',
    'folder-open': '<path d="M3 8V6a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v2"/><path d="M3 10h18l-2 8a2 2 0 0 1-2 1H5a2 2 0 0 1-2-2Z"/>',
    file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z"/><path d="M14 3v5h5"/>',
    tag: '<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8Z"/><circle cx="7.5" cy="7.5" r="1.2"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>', circle: '<circle cx="12" cy="12" r="9"/>',
    'circle-half': '<circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 0 18Z" fill="currentColor"/>', 'circle-check': '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
    'circle-dash': '<circle cx="12" cy="12" r="9" stroke-dasharray="3 3.5"/>',
    home: '<path d="m3 11 9-8 9 8"/><path d="M5 10v10h14V10"/>', 'book-open': '<path d="M2 5h6a4 4 0 0 1 4 4v11a3 3 0 0 0-3-3H2Z"/><path d="M22 5h-6a4 4 0 0 0-4 4v11a3 3 0 0 1 3-3h7Z"/>',
    'check-square': '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="m8 12 3 3 5-6"/>',
    wallet: '<path d="M3 7a2 2 0 0 1 2-2h13v4"/><path d="M3 7v11a2 2 0 0 0 2 2h14a1 1 0 0 0 1-1V9a1 1 0 0 0-1-1H5a2 2 0 0 1-2-1Z"/><circle cx="16.5" cy="14" r="1" fill="currentColor"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>', bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7Z"/>',
    puzzle: '<path d="M10 4a2 2 0 1 1 4 0v2h4v4h-2a2 2 0 1 0 0 4h2v4h-4v-2a2 2 0 1 0-4 0v2H6v-4h2a2 2 0 1 0 0-4H6V6h4Z"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/>',
    inbox: '<path d="M3 13h5l1 3h6l1-3h5"/><path d="M5 5h14l2 8v6H3v-6Z"/>', send: '<path d="m22 2-11 11"/><path d="M22 2 15 22l-4-9-9-4Z"/>', reply: '<path d="M9 17 4 12l5-5"/><path d="M20 18v-2a4 4 0 0 0-4-4H4"/>',
    star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9Z"/>', user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2 20a7 7 0 0 1 14 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14a7 7 0 0 1 4 6"/>',
    refresh: '<path d="M21 12a9 9 0 0 1-15.5 6.2L3 16"/><path d="M3 21v-5h5"/><path d="M3 12A9 9 0 0 1 18.5 5.8L21 8"/><path d="M21 3v5h-5"/>',
    filter: '<path d="M3 5h18l-7 8v6l-4 2v-8Z"/>', alert: '<path d="M12 3 2 20h20Z"/><path d="M12 10v5M12 18h.01"/>', info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5h.01"/>',
    copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>', paperclip: '<path d="m21 11-9 9a5 5 0 0 1-7-7l9-9a3.5 3.5 0 0 1 5 5l-9 9a2 2 0 0 1-3-3l8-8"/>',
    download: '<path d="M12 3v12m-5-5 5 5 5-5M4 20h16"/>', external: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>', eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
    hash: '<path d="M5 9h14M5 15h14M10 4 8 20M16 4l-2 16"/>', text: '<path d="M4 6h16M4 12h10M4 18h14"/>', shield: '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6Z"/>',
    server: '<rect x="3" y="4" width="18" height="7" rx="2"/><rect x="3" y="13" width="18" height="7" rx="2"/><path d="M7 7.5h.01M7 16.5h.01"/>', key: '<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9m-3 3 3 3"/>',
    undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>', 'bar-chart': '<path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/>',
    'pie-chart': '<path d="M12 3a9 9 0 1 0 9 9h-9Z"/><path d="M15 3.5A9 9 0 0 1 20.5 9H15Z"/>',
    repeat: '<path d="m17 2 4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1" fill="currentColor"/>', play: '<path d="m7 4 13 8-13 8Z"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
    'arrow-left': '<path d="M19 12H5m6-6-6 6 6 6"/>', message: '<path d="M21 12a8 8 0 0 1-11.7 7L3 21l2-5.5A8 8 0 1 1 21 12Z"/>',
    archive: '<rect x="3" y="4" width="18" height="4" rx="1"/><path d="M5 8v11h14V8M10 12h4"/>', save: '<path d="M5 3h12l4 4v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z"/><path d="M8 3v5h8M8 21v-7h8v7"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>', code: '<path d="m8 8-5 4 5 4M16 8l5 4-5 4"/>',
    package: '<path d="M12 3 3 7.5v9L12 21l9-4.5v-9Z"/><path d="M3 7.5 12 12l9-4.5M12 12v9"/>', link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    flag: '<path d="M5 21V4h11l-2 4 2 4H5"/>', sliders: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
    bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8Z"/><path d="M10 21h4"/>', 'file-text': '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>',
    'more-v': '<g fill="currentColor" stroke="none"><circle cx="12" cy="5" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="12" cy="19" r="1.5"/></g>', 'panel-left': '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/>',
    wifi: '<path d="M5 12a10 10 0 0 1 14 0M8.5 15.5a5 5 0 0 1 7 0M12 19h.01"/>', terminal: '<path d="m5 8 4 4-4 4M12 17h7"/><rect x="2" y="4" width="20" height="16" rx="2"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M5 19l1.5-1.5M17.5 6.5 19 5"/>', moon: '<path d="M20 14A8 8 0 0 1 10 4a8 8 0 1 0 10 10Z"/>',
    'arrow-down': '<path d="M12 5v14m-6-6 6 6 6-6"/>', 'arrow-up': '<path d="M12 19V5m-6 6 6-6 6 6"/>', sparkle: '<path d="m12 3 2 6 6 2-6 2-2 6-2-6-6-2 6-2Z"/>',
  };
  function icon(name, size) {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('width', size || 16); s.setAttribute('height', size || 16);
    s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor'); s.setAttribute('stroke-width', '1.8');
    s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('class', 'hu-icon');
    s.innerHTML = I[name] || I.circle; return s;
  }

  /* ---------- DOM 助手 ---------- */
  function h(tag, attrs) {
    const el = document.createElement(tag);
    if (attrs) for (const k in attrs) {
      const v = attrs[k];
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style' && typeof v === 'object') { for (const sk in v) { if (sk.charAt(0) === '-') el.style.setProperty(sk, v[sk]); else el.style[sk] = v[sk]; } }
      else if (k.slice(0, 2) === 'on' && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (k === 'html') el.innerHTML = v;
      else if (k === 'value' || k === 'checked' || k === 'disabled' || k === 'selected') { if (k === 'value') el.value = v; else el[k] = !!v; if (k === 'disabled' && v) el.setAttribute('disabled', ''); }
      else if (v === true) el.setAttribute(k, '');
      else el.setAttribute(k, v);
    }
    for (let i = 2; i < arguments.length; i++) add(el, arguments[i]);
    return el;
  }
  function add(el, c) {
    if (c == null || c === false) return;
    if (Array.isArray(c)) c.forEach((x) => add(el, x));
    else if (c.nodeType) el.appendChild(c);
    else el.appendChild(document.createTextNode(String(c)));
  }
  function fill(el) { el.replaceChildren(); for (let i = 1; i < arguments.length; i++) add(el, arguments[i]); return el; }
  const uid = (() => { let n = 0; return (p) => (p || 'hu') + '-' + ++n; })();
  const pad = (n, l) => String(n).padStart(l || 2, '0');

  /* ---------- 弹层定位 ---------- */
  function host(anchor) { return (anchor && anchor.closest && anchor.closest('dialog[open]')) || document.body; }
  function place(pop, anchor, o) {
    o = o || {};
    const a = anchor.getBoundingClientRect();
    pop.style.left = '0px'; pop.style.top = '0px';
    if (o.matchWidth) pop.style.minWidth = a.width + 'px';
    const r = pop.getBoundingClientRect(), vw = innerWidth, vh = innerHeight, gap = o.gap == null ? 4 : o.gap;
    let left = o.align === 'end' ? a.right - r.width : a.left;
    left = Math.max(8, Math.min(left, vw - r.width - 8));
    let top = a.bottom + gap;
    if (top + r.height > vh - 8 && a.top - gap - r.height > 8) top = a.top - gap - r.height;
    top = Math.max(8, Math.min(top, vh - r.height - 8));
    pop.style.left = left + 'px'; pop.style.top = top + 'px';
  }
  function popover(anchor, cls, content, o) {
    o = o || {};
    const pop = h('div', { class: 'hu-pop ' + (cls || ''), popover: 'auto' }, content);
    host(anchor).appendChild(pop);
    if (anchor.tagName === 'BUTTON') anchor.setAttribute('aria-expanded', 'true');
    pop.addEventListener('toggle', (e) => {
      if (e.newState === 'closed') { if (anchor.tagName === 'BUTTON') anchor.setAttribute('aria-expanded', 'false'); pop.remove(); if (o.onClose) o.onClose(); }
    });
    pop.showPopover(); place(pop, anchor, o);
    return pop;
  }

  /* ---------- 菜单 ---------- */
  function menu(anchor, items, o) {
    o = o || {};
    const list = h('div', { role: 'menu' });
    items.forEach((it) => {
      if (it.sep) return list.appendChild(h('div', { class: 'hu-menu-sep', role: 'separator' }));
      if (it.head) return list.appendChild(h('div', { class: 'hu-menu-head' }, it.head));
      const role = it.checked != null ? 'menuitemcheckbox' : 'menuitem';
      const b = h('button', { type: 'button', role, class: 'hu-menu-item' + (it.danger ? ' is-danger' : ''), disabled: it.disabled, 'aria-checked': it.checked == null ? null : String(!!it.checked), tabindex: '-1' },
        it.icon ? icon(it.icon) : (it.checked != null ? (it.checked ? icon('check') : h('span', { style: { width: '16px' } })) : null),
        h('span', { class: 'hu-grow' }, it.label), it.kbd ? h('span', { class: 'hu-kbd' }, it.kbd) : null);
      b.addEventListener('click', () => { pop.hidePopover(); if (it.onSelect) it.onSelect(); });
      list.appendChild(b);
    });
    const pop = popover(anchor, 'hu-menu', list, { align: o.align || 'start', matchWidth: o.matchWidth });
    const btns = () => [...list.querySelectorAll('.hu-menu-item:not(:disabled)')];
    list.addEventListener('keydown', (e) => {
      const b = btns(), i = b.indexOf(document.activeElement);
      if (e.key === 'ArrowDown') { e.preventDefault(); b[(i + 1) % b.length].focus(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); b[(i - 1 + b.length) % b.length].focus(); }
      else if (e.key === 'Home') { e.preventDefault(); b[0].focus(); }
      else if (e.key === 'End') { e.preventDefault(); b[b.length - 1].focus(); }
      else if (e.key === 'Tab') pop.hidePopover();
    });
    const first = btns()[0]; if (first) first.focus();
    return { close: () => pop.hidePopover() };
  }

  /* ---------- 提示 ---------- */
  const toasts = [];
  function layoutToasts() { let y = 16; toasts.slice().reverse().forEach((t) => { t.style.bottom = y + 'px'; y += t.offsetHeight + 8; }); }
  function toast(text, o) {
    o = o || {};
    const t = h('div', { class: 'hu-toast', popover: 'manual', role: o.tone === 'danger' ? 'alert' : 'status', 'data-tone': o.tone || null }, h('span', null, text));
    let timer;
    const close = () => { clearTimeout(timer); const i = toasts.indexOf(t); if (i >= 0) toasts.splice(i, 1); try { t.hidePopover(); } catch (e) { /* 已关闭 */ } t.remove(); layoutToasts(); };
    if (o.undo) t.appendChild(h('button', { type: 'button', class: 'hu-btn', onclick: () => { close(); o.undo(); } }, '撤销'));
    t.appendChild(h('button', { type: 'button', class: 'hu-btn is-icon', 'aria-label': '关闭提示', style: { width: '26px', padding: 0 }, onclick: close }, icon('x', 14)));
    document.body.appendChild(t); toasts.push(t); t.showPopover(); layoutToasts();
    timer = setTimeout(close, o.duration || 5000);
    return { close };
  }

  /* ---------- 表单字段与对话框 ---------- */
  function field(o) {
    const id = uid('f');
    const ctl = o.control; if (ctl && ctl.setAttribute && !ctl.id) ctl.id = id;
    const err = h('div', { class: 'hu-field-error', role: 'alert', hidden: true });
    const el = h('div', { class: 'hu-field', 'data-required': o.required ? '' : null }, h('label', { for: ctl && ctl.id || id }, o.label), ctl, o.hint ? h('div', { class: 'hu-field-hint' }, o.hint) : null, err);
    el.setError = (m) => { err.textContent = m || ''; err.hidden = !m; el.classList.toggle('is-invalid', !!m); const c = el.querySelector('input,select,textarea,[role=spinbutton]'); if (c) { if (m) { c.setAttribute('aria-invalid', 'true'); c.setAttribute('aria-describedby', (err.id = err.id || uid('e'))); } else c.removeAttribute('aria-invalid'); } };
    return el;
  }
  function dialog(o) {
    const tid = uid('dt');
    const dlg = h('dialog', { class: 'hu-dialog' + (o.wide ? ' is-wide' : '') + (o.xl ? ' is-xl' : ''), 'aria-labelledby': tid });
    const form = h('form', { class: 'hu-dialog-form', novalidate: true, method: 'dialog' });
    const grid = h('div', { class: 'hu-form-grid' + (o.side ? ' has-side' : '') }, h('div', { class: 'hu-form-main' }, o.main), o.side ? h('div', { class: 'hu-form-side' }, o.side) : null);
    const body = h('div', { class: 'hu-dialog-body' }, grid);
    if (o.advanced) body.appendChild(h('details', { class: 'hu-form-advanced', open: o.advancedOpen }, h('summary', null, o.advancedLabel || '高级'), h('div', { class: 'hu-form-grid' + (o.advancedTwoCol ? ' has-side' : '') }, o.advanced)));
    const api = { el: dlg };
    const extra = h('div', { class: 'hu-foot-extra', 'aria-live': 'polite' }, o.foot);
    api.setNote = (t, tone) => { extra.textContent = t || ''; extra.dataset.tone = tone || ''; };
    const cancel = h('button', { type: 'button', class: 'hu-btn', onclick: () => dlg.requestClose ? dlg.requestClose() : dlg.close() }, o.cancelLabel || '取消');
    const primary = h('button', { type: 'submit', class: 'hu-btn is-primary' + (o.danger ? ' is-danger' : '') }, o.primary ? o.primary.label : '保存');
    const foot = h('div', { class: 'hu-dialog-foot' }, extra, o.noCancel ? null : cancel, o.primary === null ? null : primary);
    form.append(h('div', { class: 'hu-dialog-head' }, h('h1', { class: 'hu-dialog-title', id: tid }, o.title), h('button', { type: 'button', class: 'hu-btn is-ghost is-icon is-sm', 'aria-label': '关闭', onclick: () => dlg.requestClose ? dlg.requestClose() : dlg.close() }, icon('x'))), body, foot);
    dlg.appendChild(form);
    api.close = (v) => dlg.close(v);
    api.setBusy = (b) => { primary.disabled = !!b; primary.dataset.busy = b ? '1' : ''; if (b) primary.prepend(h('span', { class: 'hu-spin', style: { display: 'inline-block', width: '12px', height: '12px', border: '2px solid currentColor', borderRightColor: 'transparent', borderRadius: '50%' } })); else primary.querySelector('.hu-spin') && primary.querySelector('.hu-spin').remove(); };
    api.primary = primary;
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!o.primary || !o.primary.onSubmit) return dlg.close('ok');
      api.setBusy(true);
      let r; try { r = await o.primary.onSubmit(api); } catch (err) { r = false; api.setNote(String(err && err.message || err), 'danger'); }
      api.setBusy(false);
      if (r !== false) dlg.close('ok');
    });
    dlg.addEventListener('close', () => { if (o.onClose) o.onClose(dlg.returnValue); dlg.remove(); });
    document.body.appendChild(dlg);
    dlg.showModal();
    if (!dlg.querySelector('[autofocus]')) { const f = dlg.querySelector('.hu-form-main input:not([type=hidden]),.hu-form-main textarea,.hu-form-main select,.hu-form-main [tabindex="0"]'); if (f) f.focus(); }
    return api;
  }
  function confirm(o) {
    const msg = typeof o.message === 'string' ? h('p', { style: { margin: 0, color: 'var(--muted)', lineHeight: 1.6 } }, o.message) : o.message;
    const api = dialog({ title: o.title, main: msg, primary: { label: o.confirmLabel || '确认', onSubmit: o.onConfirm || (() => true) }, danger: o.danger, cancelLabel: o.cancelLabel, onClose: o.onClose });
    const c = api.el.querySelector('.hu-dialog-foot .hu-btn:not(.is-primary)'); if (c) c.setAttribute('autofocus', '') , c.focus();
    return api;
  }

  /* ---------- 开关 ---------- */
  function switchBtn(o) {
    const b = h('button', { type: 'button', role: 'switch', class: 'hu-switch', 'aria-checked': String(!!o.checked), 'aria-label': o.label, disabled: o.disabled });
    b.addEventListener('click', () => { if (o.onToggle) o.onToggle(b.getAttribute('aria-checked') !== 'true', b); else b.setAttribute('aria-checked', String(b.getAttribute('aria-checked') !== 'true')); });
    return b;
  }

  /* ---------- 多选筛选 ---------- */
  function multiSelect(el, o) {
    let value = (o.value || []).slice();
    el.classList.add('hu-ms');
    const trigger = h('button', { type: 'button', class: 'hu-btn', 'aria-haspopup': 'listbox', 'aria-expanded': 'false' });
    const chips = h('span', { class: 'hu-ms', 'aria-live': 'polite' });
    el.append(trigger, chips);
    const label = (v) => (o.options.find((x) => x.value === v) || {}).label || v;
    function draw() {
      fill(trigger, icon('filter', 14), o.label, value.length ? h('span', { class: 'hu-badge', 'data-tone': 'accent', style: { height: '16px', padding: '0 5px' } }, value.length) : null, icon('chevron-down', 14));
      chips.replaceChildren(...value.map((v) => h('span', { class: 'hu-chip' }, o.label + '：' + label(v), h('button', { type: 'button', 'aria-label': '移除 ' + label(v), onclick: () => set(value.filter((x) => x !== v), true) }, icon('x', 12)))));
    }
    function set(v, emit) { value = v; draw(); if (emit !== false && o.onChange) o.onChange(value.slice()); }
    trigger.addEventListener('click', () => {
      const list = h('div', { role: 'listbox', 'aria-multiselectable': 'true', 'aria-label': o.label });
      o.options.forEach((opt) => {
        const cb = h('input', { type: 'checkbox', class: 'hu-check', checked: value.includes(opt.value) });
        cb.addEventListener('change', () => set(cb.checked ? [...value, opt.value] : value.filter((x) => x !== opt.value), true));
        list.appendChild(h('label', { class: 'hu-opt', role: 'option' }, cb, h('span', null, opt.label), opt.count != null ? h('small', null, opt.count) : null));
      });
      const foot = h('div', { class: 'hu-ms-foot' }, h('button', { type: 'button', class: 'hu-btn is-ghost is-sm', onclick: () => { set([], true); pop.hidePopover(); } }, '清除'), h('button', { type: 'button', class: 'hu-btn is-ghost is-sm', onclick: () => pop.hidePopover() }, '完成'));
      const pop = popover(trigger, 'hu-ms-pop', [list, foot], { align: 'start' });
      list.addEventListener('keydown', (e) => { const cs = [...list.querySelectorAll('input')], i = cs.indexOf(document.activeElement); if (e.key === 'ArrowDown') { e.preventDefault(); cs[Math.min(i + 1, cs.length - 1)].focus(); } else if (e.key === 'ArrowUp') { e.preventDefault(); cs[Math.max(i - 1, 0)].focus(); } });
      const f = list.querySelector('input'); if (f) f.focus();
    });
    draw();
    return { get value() { return value.slice(); }, set: (v) => set(v, false) };
  }

  /* ---------- 日期 ---------- */
  const DEF = { y: { min: 1, max: 9999, len: 4, ph: '年', label: '年' }, m: { min: 1, max: 12, len: 2, ph: '月', label: '月' }, d: { min: 1, max: 31, len: 2, ph: '日', label: '日' }, h: { min: 0, max: 23, len: 2, ph: '时', label: '时' }, mi: { min: 0, max: 59, len: 2, ph: '分', label: '分' } };
  const dim = (y, m) => new Date(y, m, 0).getDate();
  const iso = (y, m, d) => pad(y, 4) + '-' + pad(m) + '-' + pad(d);
  const parseDate = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || ''); return m ? { y: +m[1], m: +m[2], d: +m[3] } : null; };
  const parseTime = (s) => { const m = /(?:T|^)(\d{2}):(\d{2})/.exec(s || ''); return m ? { h: +m[1], mi: +m[2] } : null; };
  const todayParts = () => { const n = new Date(); return { y: n.getFullYear(), m: n.getMonth() + 1, d: n.getDate(), h: n.getHours(), mi: n.getMinutes() }; };
  const WEEK = ['一', '二', '三', '四', '五', '六', '日'];

  function offsetAt(zone, utc) {
    const f = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(new Date(utc));
    const g = {}; f.forEach((p) => { g[p.type] = +p.value; });
    return Math.round((Date.UTC(g.year, g.month - 1, g.day, g.hour, g.minute, g.second) - Math.floor(utc / 1000) * 1000) / 60000);
  }
  function resolveZone(zone, p) {
    const wall = Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi);
    const offs = [...new Set([offsetAt(zone, wall - 864e5), offsetAt(zone, wall + 864e5)])];
    const ok = offs.map((off) => ({ off, utc: wall - off * 60000 })).filter((x) => offsetAt(zone, x.utc) === x.off).sort((a, b) => a.utc - b.utc);
    return ok.length === 0 ? { kind: 'gap' } : ok.length === 1 ? { kind: 'ok', ok } : { kind: 'ambiguous', ok };
  }
  const fmtOff = (m) => 'UTC' + (m < 0 ? '−' : '+') + Math.floor(Math.abs(m) / 60) + (Math.abs(m) % 60 ? ':' + pad(Math.abs(m) % 60) : '');

  function dateField(el, o) {
    const kind = o.kind || 'date';
    const isRange = kind === 'range', withTime = kind === 'datetime', timeOnly = kind === 'time';
    const segKeys = timeOnly ? ['h', 'mi'] : withTime ? ['y', 'm', 'd', 'h', 'mi'] : ['y', 'm', 'd'];
    const fields = isRange ? [{}, {}] : [{}];
    let disamb = o.disambiguation || 'earlier';
    const label = o.label || (isRange ? '日期范围' : '日期');
    const root = h('div', { class: 'hu-date-wrap' });
    const box = h('div', { class: 'hu-date', role: 'group', 'aria-label': label });
    const note = h('div', { class: 'hu-date-note', 'aria-live': 'polite', hidden: true });
    const btn = h('button', { type: 'button', class: 'hu-date-btn', 'aria-label': timeOnly ? '' : '打开日历', 'aria-haspopup': 'dialog', 'aria-expanded': 'false' }, icon(timeOnly ? 'clock' : 'calendar', 15));
    const segEls = [];
    fields.forEach((f, fi) => {
      const wrap = h('span', { class: 'hu-date-field', role: 'group', 'aria-label': isRange ? (fi ? '结束日期' : '开始日期') : label });
      segKeys.forEach((k, i) => {
        if (i > 0) wrap.appendChild(h('span', { class: 'hu-seg-lit', 'aria-hidden': 'true' }, k === 'h' ? ' ' : k === 'mi' ? ':' : '/'));
        const def = DEF[k];
        const s = h('span', { class: 'hu-seg-part', role: 'spinbutton', tabindex: '0', 'data-k': k, 'data-f': fi, 'aria-label': (isRange ? (fi ? '结束 ' : '开始 ') : '') + def.label, 'aria-valuemin': def.min, 'aria-valuemax': def.max });
        s.buf = ''; segEls.push(s); wrap.appendChild(s);
      });
      box.appendChild(wrap); if (isRange && fi === 0) box.appendChild(h('span', { class: 'hu-date-sep', 'aria-hidden': 'true' }, '–'));
    });
    if (!timeOnly) box.appendChild(btn); else btn.hidden = true;
    root.append(box, note); el.appendChild(root);
    if (o.inline) box.classList.add('is-inline');

    const maxOf = (f, k) => (k === 'd' && f.y && f.m ? dim(f.y, f.m) : k === 'd' && f.m ? dim(2024, f.m) : DEF[k].max);
    function paint() {
      segEls.forEach((s) => {
        const f = fields[+s.dataset.f], k = s.dataset.k, v = f[k], def = DEF[k];
        if (s.buf && document.activeElement === s) { s.textContent = s.buf.padStart(def.len, '0'); delete s.dataset.ph; }
        else if (v == null) { s.textContent = def.ph; s.dataset.ph = ''; s.removeAttribute('aria-valuenow'); s.setAttribute('aria-valuetext', '空'); }
        else { s.textContent = pad(v, def.len); delete s.dataset.ph; s.setAttribute('aria-valuenow', v); s.setAttribute('aria-valuetext', v + def.label); }
        s.setAttribute('aria-valuemax', maxOf(f, k));
      });
    }
    const complete = (f) => segKeys.every((k) => f[k] != null) && (!f.y || f.y >= 1000);
    const toStr = (f) => (timeOnly ? pad(f.h) + ':' + pad(f.mi) : iso(f.y, f.m, f.d) + (withTime ? 'T' + pad(f.h) + ':' + pad(f.mi) : ''));
    function currentValue() {
      if (isRange) return complete(fields[0]) && complete(fields[1]) ? { start: toStr(fields[0]), end: toStr(fields[1]) } : null;
      return complete(fields[0]) ? toStr(fields[0]) : null;
    }
    function checkZone() {
      note.hidden = true; note.dataset.tone = ''; box.removeAttribute('aria-invalid');
      if (!o.zone || !withTime) return { err: null };
      const f = fields[0];
      note.hidden = false; note.replaceChildren(h('span', null, '时区 ' + o.zone));
      if (!complete(f)) return { err: null };
      const r = resolveZone(o.zone, f);
      if (r.kind === 'gap') { note.dataset.tone = 'danger'; note.replaceChildren(h('span', null, '时区 ' + o.zone + ' · 该时刻不存在（夏令时跳过了这一小时），请改选')); box.setAttribute('aria-invalid', 'true'); return { err: 'gap' }; }
      if (r.kind === 'ambiguous') { note.dataset.tone = 'warning'; const pick = r.ok[disamb === 'later' ? 1 : 0]; note.replaceChildren(h('span', null, '时区 ' + o.zone + ' · 该时刻出现两次，已选' + (disamb === 'later' ? '较晚' : '较早') + '（' + fmtOff(pick.off) + '）'), h('button', { type: 'button', class: 'hu-btn is-sm is-ghost', onclick: () => openCal() }, '更改')); return { amb: r }; }
      note.replaceChildren(h('span', null, '时区 ' + o.zone + ' · ' + fmtOff(r.ok[0].off))); return {};
    }
    let last;
    function emit() {
      paint(); const z = checkZone(); const v = z.err ? null : currentValue(); const key = JSON.stringify([v, disamb]);
      if (key === last) return; last = key;
      if (o.onChange) o.onChange(v, { disambiguation: z.amb ? disamb : null, error: z.err || null });
    }
    function setFields(v) {
      fields.forEach((f) => segKeys.forEach((k) => { f[k] = null; }));
      const vals = isRange ? (v ? [v.start, v.end] : [null, null]) : [v];
      vals.forEach((s, i) => { if (!s) return; const d = timeOnly ? null : parseDate(s), t = (timeOnly || withTime) ? parseTime(s) : null; if (d) Object.assign(fields[i], d); if (t) Object.assign(fields[i], t); });
    }
    function setSeg(s, v) {
      const f = fields[+s.dataset.f], k = s.dataset.k; f[k] = v;
      if (f.d != null && f.m != null) { const mx = dim(f.y || 2024, f.m); if (f.d > mx) f.d = mx; }
    }
    function focusSeg(s, dir) { const i = segEls.indexOf(s) + dir; if (segEls[i]) segEls[i].focus(); }
    box.addEventListener('keydown', (e) => {
      const s = e.target.closest('.hu-seg-part'); if (!s) return;
      const f = fields[+s.dataset.f], k = s.dataset.k, def = DEF[k], mx = maxOf(f, k), now = todayParts();
      if (e.altKey && e.key === 'ArrowDown') { e.preventDefault(); return openCal(); }
      if (/^[0-9]$/.test(e.key) && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        let nb = s.buf + e.key; if (+nb > mx && k !== 'y') nb = e.key;
        s.buf = nb; const n = +nb;
        if (n >= def.min || (k === 'y' && n > 0)) setSeg(s, Math.min(n, def.max)); else f[k] = null;
        const full = nb.length >= def.len || (k !== 'y' && n * 10 > mx);
        if (full) { s.buf = ''; emit(); focusSeg(s, 1); } else emit();
        paint(); return;
      }
      s.buf = '';
      const step = (d) => { const cur = f[k] == null ? now[k] - (d > 0 ? 1 : -1) * 0 : f[k]; let v = f[k] == null ? now[k] : cur + d; if (f[k] != null) { if (v > mx) v = def.min; if (v < def.min) v = mx; } setSeg(s, v); emit(); };
      const big = { y: 10, m: 3, d: 7, h: 6, mi: 15 }[k];
      if (e.key === 'ArrowUp') { e.preventDefault(); step(1); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); step(-1); }
      else if (e.key === 'PageUp') { e.preventDefault(); step(big); }
      else if (e.key === 'PageDown') { e.preventDefault(); step(-big); }
      else if (e.key === 'Home') { e.preventDefault(); setSeg(s, def.min); emit(); }
      else if (e.key === 'End') { e.preventDefault(); setSeg(s, mx); emit(); }
      else if (e.key === 'Backspace' || e.key === 'Delete') { e.preventDefault(); f[k] = null; emit(); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); focusSeg(s, 1); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); focusSeg(s, -1); }
      else if (e.key === '/' || e.key === '-' || e.key === ':' || e.key === '.' || e.key === ' ') { e.preventDefault(); focusSeg(s, 1); }
      else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) e.preventDefault();
    });
    box.addEventListener('focusout', (e) => { const s = e.target.closest && e.target.closest('.hu-seg-part'); if (s) { s.buf = ''; paint(); } });
    box.addEventListener('mousedown', (e) => { if (e.target === box || e.target.classList.contains('hu-seg-lit') || e.target.classList.contains('hu-date-field')) { e.preventDefault(); segEls[0].focus(); } });

    /* ---- 日历弹层 ---- */
    let pop = null;
    function openCal() {
      if (pop && pop.isConnected) return;
      const sel = isRange ? [fields[0], fields[1]] : [fields[0]];
      const base = complete(sel[0]) || (sel[0].y && sel[0].m && sel[0].d) ? sel[0] : todayParts();
      let view = { y: base.y || todayParts().y, m: base.m || todayParts().m }, foc = { y: view.y, m: view.m, d: Math.min(base.d || todayParts().d, dim(view.y, view.m)) };
      let mode = 'days', pending = null, hover = null;
      const tp = todayParts();
      const body = h('div', { class: 'hu-cal-months' });
      const layout = h('div', { class: 'hu-cal-layout' });
      const dateKey = (y, m, d) => y * 10000 + m * 100 + d;
      const sKey = (f) => (f.y && f.m && f.d ? dateKey(f.y, f.m, f.d) : null);
      function monthView(vy, vm, idx, count) {
        const first = new Date(vy, vm - 1, 1), lead = (first.getDay() + 6) % 7, days = dim(vy, vm);
        const head = h('div', { class: 'hu-cal-head' },
          h('button', { type: 'button', class: 'hu-cal-nav', 'aria-label': '上个月', hidden: idx > 0, onclick: () => { shift(-1); } }, icon('chevron-left', 16)),
          h('button', { type: 'button', class: 'hu-cal-title', 'aria-live': 'polite', onclick: () => { mode = 'months'; draw(); } }, vy + '年' + vm + '月'),
          h('button', { type: 'button', class: 'hu-cal-nav', 'aria-label': '下个月', hidden: idx < count - 1, onclick: () => { shift(1); } }, icon('chevron-right', 16)));
        const grid = h('div', { class: 'hu-cal-grid', role: 'grid', 'aria-label': vy + '年' + vm + '月' });
        WEEK.forEach((w) => grid.appendChild(h('div', { class: 'hu-cal-dow', role: 'columnheader' }, w)));
        const a = isRange ? sKey(sel[0]) : null, b = isRange ? sKey(sel[1]) : null;
        for (let i = 0; i < 42; i++) {
          const dt = new Date(vy, vm - 1, 1 - lead + i), y = dt.getFullYear(), m = dt.getMonth() + 1, d = dt.getDate(), key = dateKey(y, m, d), outside = m !== vm;
          if (isRange && outside) { grid.appendChild(h('div', { role: 'gridcell' })); continue; }
          let selected, inr = false;
          if (isRange) { const s0 = pending ? dateKey(pending.y, pending.m, pending.d) : a, e0 = pending ? (hover || s0) : b; const lo = Math.min(s0 || 0, e0 || 0), hi = Math.max(s0 || 0, e0 || 0); selected = s0 && (key === lo || key === hi) && (pending ? (key === s0 || (hover && key === hover)) : true); inr = s0 && key > lo && key < hi; if (!s0) selected = false; }
          else selected = key === sKey(sel[0]);
          const cell = h('button', { type: 'button', role: 'gridcell', tabindex: key === dateKey(foc.y, foc.m, foc.d) ? '0' : '-1', 'aria-selected': selected ? 'true' : 'false', 'aria-label': y + '年' + m + '月' + d + '日' + (key === dateKey(tp.y, tp.m, tp.d) ? '，今天' : ''), 'data-key': key,
            class: 'hu-cal-day' + (outside ? ' is-outside' : '') + (key === dateKey(tp.y, tp.m, tp.d) ? ' is-today' : '') + (selected ? ' is-selected' : '') + (inr ? ' is-inrange' : ''),
            onclick: () => pick(y, m, d), onmouseenter: () => { if (isRange && pending) { hover = key; draw(true); } } }, d);
          grid.appendChild(cell);
        }
        return h('div', { class: 'hu-cal' }, head, grid);
      }
      function shift(n) { let m = view.m + n, y = view.y; while (m > 12) { m -= 12; y++; } while (m < 1) { m += 12; y--; } view = { y, m }; foc = { y, m, d: Math.min(foc.d, dim(y, m)) }; draw(); }
      function monthsPane() {
        const head = h('div', { class: 'hu-cal-head' }, h('button', { type: 'button', class: 'hu-cal-nav', 'aria-label': '上一年', onclick: () => { view.y--; draw(); } }, icon('chevron-left', 16)), h('button', { type: 'button', class: 'hu-cal-title', onclick: () => { mode = 'days'; draw(); } }, view.y + '年'), h('button', { type: 'button', class: 'hu-cal-nav', 'aria-label': '下一年', onclick: () => { view.y++; draw(); } }, icon('chevron-right', 16)));
        const g = h('div', { class: 'hu-cal-mgrid' });
        for (let m = 1; m <= 12; m++) g.appendChild(h('button', { type: 'button', 'aria-current': m === view.m ? 'true' : null, onclick: () => { view.m = m; foc = { y: view.y, m, d: Math.min(foc.d, dim(view.y, m)) }; mode = 'days'; draw(); } }, m + '月'));
        return h('div', { class: 'hu-cal' }, head, g);
      }
      function endPick(f, y, m, d) { f.y = y; f.m = m; f.d = d; }
      function pick(y, m, d) {
        if (isRange) {
          if (!pending) { pending = { y, m, d }; hover = null; draw(true); return; }
          let s = pending, e = { y, m, d }; if (dateKey(e.y, e.m, e.d) < dateKey(s.y, s.m, s.d)) [s, e] = [e, s];
          endPick(fields[0], s.y, s.m, s.d); endPick(fields[1], e.y, e.m, e.d); pending = null; emit(); close(); return;
        }
        endPick(fields[0], y, m, d); if (withTime && fields[0].h == null) { fields[0].h = 0; fields[0].mi = 0; }
        emit(); if (withTime) { view = { y, m }; foc = { y, m, d }; draw(true); } else close();
      }
      function close() { pop && pop.hidePopover(); }
      function draw(keepFocus) {
        body.replaceChildren(mode === 'months' ? monthsPane() : monthView(view.y, view.m, 0, isRange ? 2 : 1));
        if (isRange && mode === 'days') { let y = view.y, m = view.m + 1; if (m > 12) { m = 1; y++; } body.appendChild(monthView(y, m, 1, 2)); }
        timeRow.hidden = !withTime; foot.hidden = false; ambBox.replaceChildren();
        if (withTime && o.zone && complete(fields[0])) { const r = resolveZone(o.zone, fields[0]); if (r.kind === 'ambiguous') { ambBox.append(h('div', null, '该时刻在 ' + o.zone + ' 出现两次，请选择：'), h('div', { class: 'hu-radio-row', role: 'radiogroup', 'aria-label': '重复时刻' }, ['earlier', 'later'].map((v, i) => h('label', null, h('input', { type: 'radio', name: 'amb', value: v, checked: disamb === v, onchange: () => { disamb = v; last = null; emit(); } }), (i ? '较晚' : '较早') + '（' + fmtOff(r.ok[i].off) + '）')))); } else if (r.kind === 'gap') ambBox.append(h('div', null, '该时刻不存在（夏令时跳过），请调整时间。')); }
        ambBox.hidden = !ambBox.childNodes.length;
        if (keepFocus !== false && mode === 'days') { const t = body.querySelector('.hu-cal-day[tabindex="0"]'); if (t && keepFocus) t.focus(); }
        place(pop, anchorEl, { align: 'end' });
      }
      const timeSegHost = h('span');
      const timeRow = h('div', { class: 'hu-cal-time', hidden: true }, h('span', null, '时刻'), timeSegHost);
      const ambBox = h('div', { class: 'hu-cal-amb', hidden: true, 'aria-live': 'polite' });
      const foot = h('div', { class: 'hu-cal-foot' },
        timeOnly ? null : h('button', { type: 'button', class: 'hu-btn is-sm is-ghost', onclick: () => { if (isRange) { pick(tp.y, tp.m, tp.d); return; } Object.assign(fields[0], { y: tp.y, m: tp.m, d: tp.d }); if (withTime && fields[0].h == null) { fields[0].h = tp.h; fields[0].mi = tp.mi; } emit(); if (withTime) { view = { y: tp.y, m: tp.m }; foc = { y: tp.y, m: tp.m, d: tp.d }; draw(true); } else close(); } }, '今天'),
        h('button', { type: 'button', class: 'hu-btn is-sm is-ghost', onclick: () => { fields.forEach((f) => segKeys.forEach((k) => { f[k] = null; })); pending = null; emit(); close(); } }, '清除'),
        h('span', { class: 'hu-end' }, withTime ? h('button', { type: 'button', class: 'hu-btn is-sm is-primary', onclick: close }, '完成') : null));
      if (withTime) {
        const sub = dateField(timeSegHost, { kind: 'time', label: '时刻', inline: true, value: fields[0].h != null ? pad(fields[0].h) + ':' + pad(fields[0].mi) : null, onChange: (v) => { const t = parseTime(v); fields[0].h = t ? t.h : null; fields[0].mi = t ? t.mi : null; emit(); draw(false); } });
        pop_sub = sub;
      }
      fill(layout, isRange && o.presets ? h('div', { class: 'hu-cal-presets', role: 'group', 'aria-label': '快捷选择' }, o.presets.map((p) => h('button', { type: 'button', class: 'hu-btn is-sm is-ghost', style: { justifyContent: 'flex-start' }, onclick: () => { const r = p.range(); setFields({ start: r[0], end: r[1] }); emit(); close(); } }, p.label))) : null, body);
      const anchorEl = box;
      pop = popover(anchorEl, 'hu-cal-pop', [layout, timeRow, ambBox, foot], { align: 'end', onClose: () => { btn.setAttribute('aria-expanded', 'false'); } });
      pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', label + '日历');
      pop.addEventListener('keydown', (e) => {
        const c = e.target.closest && e.target.closest('.hu-cal-day'); if (!c || mode !== 'days') return;
        let dt = new Date(foc.y, foc.m - 1, foc.d), handled = true;
        const mv = (days, months) => { if (months) { const dd = dt.getDate(); dt = new Date(dt.getFullYear(), dt.getMonth() + months, 1); dt.setDate(Math.min(dd, dim(dt.getFullYear(), dt.getMonth() + 1))); } else dt.setDate(dt.getDate() + days); };
        switch (e.key) {
          case 'ArrowLeft': mv(-1); break; case 'ArrowRight': mv(1); break; case 'ArrowUp': mv(-7); break; case 'ArrowDown': mv(7); break;
          case 'PageUp': mv(0, e.shiftKey ? -12 : -1); break; case 'PageDown': mv(0, e.shiftKey ? 12 : 1); break;
          case 'Home': dt.setDate(dt.getDate() - ((dt.getDay() + 6) % 7)); break; case 'End': dt.setDate(dt.getDate() + (6 - ((dt.getDay() + 6) % 7))); break;
          default: handled = false;
        }
        if (!handled) return; e.preventDefault();
        foc = { y: dt.getFullYear(), m: dt.getMonth() + 1, d: dt.getDate() };
        const inView = body.querySelector('[data-key="' + dateKey(foc.y, foc.m, foc.d) + '"]');
        if (!inView || (isRange && false)) { view = { y: foc.y, m: foc.m }; }
        draw(true);
        if (!isRange) { const t = body.querySelector('.hu-cal-day[tabindex="0"]'); if (t) t.focus(); }
      });
      pop.addEventListener('toggle', (e) => { if (e.newState === 'closed') { pending = null; } });
      btn.setAttribute('aria-expanded', 'true');
      draw(true);
      const t = body.querySelector('.hu-cal-day[tabindex="0"]'); if (t) t.focus();
    }
    let pop_sub;
    btn.addEventListener('click', openCal);

    setFields(o.value); paint(); last = JSON.stringify([currentValue(), disamb]); checkZone();
    if (o.disabled) box.classList.add('is-disabled');
    return {
      el: root, get value() { return currentValue(); }, get disambiguation() { return disamb; },
      set(v) { setFields(v); paint(); last = JSON.stringify([currentValue(), disamb]); checkZone(); },
      setDisabled(b) { box.classList.toggle('is-disabled', !!b); },
      focus() { segEls[0].focus(); },
    };
  }


  /* ---------- 标签栏（规格 §2.6） ---------- */
  function tabStrip(el, o) {
    const KEY = o.storageKey || 'hu-tab-layout';
    let tabs = [], active = null, layout = 'single';
    try { const v = localStorage.getItem(KEY); if (v === 'single' || v === 'multi') layout = v; } catch (e) { /* 无存储时用默认 */ }
    const list = h('div', { class: 'hu-tabs-list', role: 'tablist', 'aria-label': o.label || '已打开的功能' });
    const more = h('button', { type: 'button', class: 'hu-btn is-ghost is-sm hu-tabs-more', 'aria-haspopup': 'listbox', 'aria-expanded': 'false', hidden: true });
    const lay = h('button', { type: 'button', class: 'hu-btn is-ghost is-icon is-sm', 'aria-label': '标签排列', title: '标签排列', 'aria-haspopup': 'menu', 'aria-expanded': 'false' }, icon('list', 15));
    const root = h('div', { class: 'hu-tabstrip', 'data-layout': layout }, list, h('div', { class: 'hu-tabs-tools' }, more, lay));
    el.appendChild(root);
    const tabEl = (id) => [...list.children].find((t) => t.dataset.id === id);
    const idx = (id) => tabs.findIndex((t) => t.id === id);

    function focusTab(id) { const t = tabEl(id); if (t) { t.focus({ preventScroll: true }); } }
    function requestClose(ids, then) {
      ids = tabs.filter((t) => ids.includes(t.id)).map((t) => t.id); if (!ids.length) return;
      const risky = tabs.filter((t) => ids.includes(t.id) && (t.dirty || t.running));
      const go = () => { o.onClose(ids); setTimeout(() => focusTab(active), 60); };
      if (!risky.length) return go();
      Kit.confirm({ title: ids.length > 1 ? '关闭 ' + ids.length + ' 个标签？' : '关闭「' + risky[0].title + '」？', danger: true, confirmLabel: ids.length > 1 ? '全部关闭' : '关闭',
        message: h('div', { style: { display: 'grid', gap: '8px' } }, h('p', { style: { margin: 0, color: 'var(--muted)' } }, ids.length > 1 ? '其中有 ' + risky.length + ' 个标签关闭后会受影响：' : '关闭这个标签会：'),
          h('ul', { style: { margin: 0, paddingLeft: '18px', display: 'grid', gap: '4px' } }, risky.map((t) => h('li', null, h('strong', null, t.title), h('span', { class: 'hu-muted' }, ' · ' + (t.running ? '关闭会结束运行' : '有未保存的更改，关闭后会丢失')))))), onConfirm: go });
    }
    function tabMenu(t, anchor) {
      const i = idx(t.id), n = tabs.length;
      const items = [{ label: '关闭', icon: 'x', kbd: 'Del', onSelect: () => requestClose([t.id]) }, { label: '关闭其他', disabled: n < 2, onSelect: () => requestClose(tabs.filter((x) => x.id !== t.id).map((x) => x.id)) },
        { label: '关闭左侧', disabled: i < 1, onSelect: () => requestClose(tabs.slice(0, i).map((x) => x.id)) }, { label: '关闭右侧', disabled: i >= n - 1, onSelect: () => requestClose(tabs.slice(i + 1).map((x) => x.id)) }, { label: '全部关闭', onSelect: () => requestClose(tabs.map((x) => x.id)) }];
      const extra = o.menuExtra ? o.menuExtra(t) : [];
      if (extra && extra.length) items.push({ sep: true }, ...extra);
      Kit.menu(anchor, items);
    }
    function draw() {
      const fid = document.activeElement && document.activeElement.closest && document.activeElement.closest('.hu-tab') ? document.activeElement.closest('.hu-tab').dataset.id : null;
      fill(list, tabs.map((t) => {
        const sel = t.id === active;
        const el2 = h('div', { class: 'hu-tab', role: 'tab', 'data-id': t.id, 'aria-selected': String(sel), tabindex: sel ? '0' : '-1', title: t.title + (t.dirty ? '（有未保存的更改）' : t.running ? '（运行中，关闭会结束运行）' : '') },
          t.icon ? icon(t.icon, 14) : null, h('span', { class: 'hu-tab-t' }, t.title), t.dirty || t.running ? h('span', { class: 'hu-tab-dot', 'data-k': t.running ? 'run' : 'dirty', role: 'img', 'aria-label': t.running ? '运行中' : '有未保存的更改' }) : null,
          h('button', { type: 'button', class: 'hu-tab-x', tabindex: '-1', 'aria-label': '关闭 ' + t.title, onclick: (e) => { e.stopPropagation(); requestClose([t.id]); } }, icon('x', 12)));
        el2.addEventListener('click', () => { if (t.id !== active) o.onActivate(t.id); setTimeout(() => focusTab(t.id), 0); });
        el2.addEventListener('auxclick', (e) => { if (e.button === 1) { e.preventDefault(); requestClose([t.id]); } });
        el2.addEventListener('mousedown', (e) => { if (e.button === 1) e.preventDefault(); });
        el2.addEventListener('contextmenu', (e) => { e.preventDefault(); el2.focus(); tabMenu(t, { getBoundingClientRect: () => ({ left: e.clientX, right: e.clientX, top: e.clientY, bottom: e.clientY, width: 0, height: 0 }), closest: () => null, tagName: 'X' }); });
        el2.addEventListener('keydown', (e) => {
          const i = idx(t.id);
          if (e.key === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'Home' || e.key === 'End') { e.preventDefault(); const j = e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : Math.max(0, Math.min(tabs.length - 1, i + (e.key === 'ArrowRight' ? 1 : -1))); const tt = tabEl(tabs[j].id); if (tt) { tt.focus(); reveal(tabs[j].id); } }
          else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); o.onActivate(t.id); setTimeout(() => focusTab(t.id), 0); }
          else if (e.key === 'Delete') { e.preventDefault(); requestClose([t.id]); }
          else if ((e.key === 'F10' && e.shiftKey) || e.key === 'ContextMenu') { e.preventDefault(); tabMenu(t, el2); }
        });
        return el2;
      }));
      if (fid) focusTab(fid);
      measure();
    }
    function reveal(id) {
      if (layout !== 'single') return; const t = tabEl(id); if (!t) return;
      const lr = list.getBoundingClientRect(), r = t.getBoundingClientRect();
      if (r.right > lr.right) list.scrollLeft += r.right - lr.right + 4; else if (r.left < lr.left) list.scrollLeft -= lr.left - r.left + 4;
      measure(true);
    }
    let hidden = [];
    function measure(skipReveal) {
      root.dataset.layout = layout;
      if (layout !== 'single') { hidden = []; more.hidden = true; list.scrollLeft = 0; return; }
      if (!skipReveal && active) { const t = tabEl(active); if (t) { const lr = list.getBoundingClientRect(), r = t.getBoundingClientRect(); if (r.right > lr.right + 0.5) list.scrollLeft += r.right - lr.right + 4; else if (r.left < lr.left - 0.5) list.scrollLeft -= lr.left - r.left + 4; } }
      const lr = list.getBoundingClientRect();
      hidden = tabs.filter((tt) => { const t = tabEl(tt.id); if (!t) return false; const r = t.getBoundingClientRect(); return r.left < lr.left - 0.5 || r.right > lr.right + 0.5; });
      more.hidden = !hidden.length; fill(more, icon('chevron-down', 13), String(hidden.length)); more.setAttribute('aria-label', '另有 ' + hidden.length + ' 个标签被收起');
    }
    more.addEventListener('click', () => {
      const q = h('input', { class: 'hu-input is-sm', placeholder: '过滤标签…', 'aria-label': '过滤被收起的标签' }), box = h('div', { role: 'listbox', class: 'hu-tabs-hidden' });
      const pick = (id) => { pop.hidePopover(); o.onActivate(id); setTimeout(() => { reveal(id); focusTab(id); }, 0); };
      const items = () => [...box.querySelectorAll('.hu-menu-item')];
      const drawList = () => { const k = q.value.trim().toLowerCase(), rows = hidden.filter((t) => t.title.toLowerCase().includes(k)); fill(box, rows.length ? rows.map((t) => h('button', { type: 'button', role: 'option', class: 'hu-menu-item', onclick: () => pick(t.id) }, t.icon ? icon(t.icon, 14) : null, h('span', { class: 'hu-grow' }, t.title), t.dirty ? h('span', { class: 'hu-tab-dot', 'aria-label': '有未保存的更改' }) : null)) : h('div', { class: 'hu-state-row', style: { minHeight: '48px' } }, '没有匹配的标签')); };
      q.addEventListener('input', drawList);
      const pop = popover(more, 'hu-tabs-pop', [h('div', { style: { padding: '2px 2px 6px' } }, q), box], { align: 'end' });
      pop.addEventListener('keydown', (e) => { const its = items(), i = its.indexOf(document.activeElement); if (e.key === 'ArrowDown') { e.preventDefault(); (its[i + 1] || its[0] || q).focus(); } else if (e.key === 'ArrowUp') { e.preventDefault(); if (i <= 0) q.focus(); else its[i - 1].focus(); } else if (e.key === 'Enter' && document.activeElement === q) { e.preventDefault(); if (its[0]) its[0].click(); } });
      drawList(); q.focus();
    });
    lay.addEventListener('click', () => Kit.menu(lay, [{ head: '标签排列' }, { label: '单行（放不下的标签收起）', checked: layout === 'single', onSelect: () => setLayout('single') }, { label: '多行（换行显示全部标签）', checked: layout === 'multi', onSelect: () => setLayout('multi') }], { align: 'end' }));
    function setLayout(v) { layout = v; try { localStorage.setItem(KEY, v); } catch (e) { /* 忽略 */ } measure(); setTimeout(() => measure(), 0); }
    list.addEventListener('wheel', (e) => { if (layout !== 'single') return; const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY; if (!d) return; e.preventDefault(); list.scrollLeft += d; measure(true); }, { passive: false });
    list.addEventListener('scroll', () => measure(true));
    if (window.ResizeObserver) new ResizeObserver(() => measure()).observe(list);
    return { update(n) { tabs = n.tabs; active = n.active; draw(); }, focusTab, get layout() { return layout; }, setLayout };
  }

  root.Kit = { icon, h, fill, tabStrip, uid, pad, dialog, confirm, field, menu, multiSelect, dateField, toast, switchBtn, popover, place, resolveZone, ICONS: I };
})(window);
