/* 通用辅助：转义、图标、焦点记忆、对话框/菜单/提示的薄封装（实际控件来自 kit/primitives.js） */
(function () {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const ICONS = {
    server: '<rect x="3" y="4" width="18" height="6" rx="2"/><rect x="3" y="14" width="18" height="6" rx="2"/><path d="M7 7h.01M7 17h.01"/>',
    terminal: '<path d="m5 8 4 4-4 4M12 17h7"/>',
    folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    file: '<path d="M7 3h7l5 5v11a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path d="M14 3v5h5"/>',
    link: '<path d="M9 15 6 18a3 3 0 0 1-4-4l3-3M15 9l3-3a3 3 0 0 1 4 4l-3 3M9 15l6-6"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    search: '<circle cx="11" cy="11" r="6"/><path d="m20 20-4-4"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    chevR: '<path d="m9 6 6 6-6 6"/>',
    chevD: '<path d="m6 9 6 6 6-6"/>',
    play: '<path d="M7 5v14l12-7z"/>',
    stop: '<rect x="6" y="6" width="12" height="12" rx="1.5"/>',
    pause: '<path d="M8 5v14M16 5v14"/>',
    refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/>',
    upload: '<path d="M12 16V4m0 0-4 4m4-4 4 4M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/>',
    download: '<path d="M12 4v12m0 0-4-4m4 4 4-4M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/>',
    key: '<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9M16 7l3 3"/>',
    shield: '<path d="M12 3 5 6v6c0 4 3 7 7 9 4-2 7-5 7-9V6z"/>',
    eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    eyeOff: '<path d="M3 3l18 18M10.6 5.1A9.7 9.7 0 0 1 12 5c6 0 10 7 10 7a17 17 0 0 1-3 3.7M6.6 6.7C3.7 8.6 2 12 2 12s4 7 10 7c1.5 0 2.9-.4 4.1-1"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-12M9 7V4h6v3"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
    split: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M12 4v16"/>',
    max: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
    swap: '<path d="M7 4 3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7"/>',
    more: '<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>',
    check: '<path d="m5 12 5 5 9-10"/>',
    alert: '<path d="M12 4 2.5 20h19z"/><path d="M12 10v4M12 17.5v.01"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8v.01"/>',
    lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
    network: '<rect x="9" y="3" width="6" height="5" rx="1"/><rect x="3" y="16" width="6" height="5" rx="1"/><rect x="15" y="16" width="6" height="5" rx="1"/><path d="M12 8v4M6 16v-4h12v4"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    panelR: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M15 4v16"/>',
    home: '<path d="M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>',
    book: '<path d="M5 4h10a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M5 17a3 3 0 0 1 3-3h10"/>',
    list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
    moon: '<path d="M20 14A8 8 0 1 1 10 4a6.5 6.5 0 0 0 10 10z"/>',
    bell: '<path d="M6 16V11a6 6 0 1 1 12 0v5l2 2H4zM10 21h4"/>',
    zap: '<path d="M13 3 5 14h6l-1 7 8-11h-6z"/>',
    cmd: '<path d="M9 9h6v6H9zM9 9V6a3 3 0 1 0-3 3zM15 9V6a3 3 0 1 1 3 3zM9 15v3a3 3 0 1 1-3-3zM15 15v3a3 3 0 1 0 3-3z"/>',
    sort: '<path d="M8 5v14m0 0-3-3m3 3 3-3M16 19V5m0 0-3 3m3-3 3 3"/>',
    star: '<path d="m12 4 2.4 5 5.6.7-4.1 3.8 1.1 5.5L12 16.4 7 19l1.1-5.5L4 9.7 9.6 9z"/>',
    ghost: '<path d="M6 20V10a6 6 0 1 1 12 0v10l-3-2-3 2-3-2z"/><path d="M10 10h.01M14 10h.01"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M4 16V6a2 2 0 0 1 2-2h10"/>',
    unplug: '<path d="m19 5-3 3M5 19l3-3M14 4l6 6-3 3-6-6zM4 14l6 6 3-3-6-6z"/>',
  };
  const icon = (name, size = 16, cls = '') =>
    `<svg class="ssh-ic ${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`;

  /* ---- 焦点记忆：重绘后回到触发处 ---- */
  let focusKey = null;
  function rememberFocus(el) {
    const t = (el || document.activeElement)?.closest?.('[data-fk]');
    focusKey = t ? t.dataset.fk : null;
  }
  function restoreFocus(key = focusKey) {
    if (!key) return false;
    const t = document.querySelector(`[data-fk="${CSS.escape(key)}"]`);
    if (t) { t.focus({ preventScroll: true }); return true; }
    return false;
  }

  /* ---- 对话框：封装 Kit.dialog（onSubmit(api) 返回 false 保持打开），补足次要按钮与关闭后的焦点 ---- */
  function dialog(opts) {
    const trigger = document.activeElement;
    const tkey = trigger?.closest?.('[data-fk]')?.dataset.fk || null;
    let dlg = null;
    const api = window.Kit.dialog({
      title: opts.title, main: opts.main, side: opts.side, advanced: opts.advanced, wide: opts.wide, xl: opts.xl, danger: opts.danger,
      noCancel: opts.noCancel, cancelLabel: opts.cancelLabel, foot: opts.foot, advancedLabel: opts.advancedLabel,
      primary: opts.primary === null ? null : { label: opts.primary?.label || '确定', onSubmit: opts.primary?.onSubmit ? (kapi) => opts.primary.onSubmit(kapi, dlg) : undefined },
      onClose: (rv) => {
        if (opts.onClose) opts.onClose(rv);
        queueMicrotask(() => { if (!trigger?.isConnected && !(tkey && restoreFocus(tkey))) opts.fallbackFocus?.(); });
      },
    });
    dlg = { el: api.el, kit: api, close: (v) => api.close(v), note: api.setNote };
    const foot = api.el.querySelector('.hu-dialog-foot');
    if (foot && opts.extra?.length) {
      const anchor = foot.querySelector('.hu-btn:not(.is-primary)') || foot.querySelector('.is-primary');
      opts.extra.forEach((x) => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'hu-btn' + (x.primary ? ' is-primary' : '') + (x.ghost ? ' is-ghost' : '');
        b.textContent = x.label; if (x.id) b.id = x.id;
        b.addEventListener('click', () => x.onClick(dlg, b));
        foot.insertBefore(b, anchor);
      });
    }
    return dlg;
  }
  /* ---- 数据表：Kit 的 .hu-table 是 div 网格（--cols 指定列宽） ---- */
  function gtable(o) {
    const cell = (c, tag) => { const x = typeof c === 'string' ? { html: c } : c; return `<div class="hu-cell ${x.cls || ''}" role="${tag}" ${x.attrs || ''}>${x.html ?? ''}</div>`; };
    return `<div class="hu-table ${o.cls || ''}" role="table" aria-label="${esc(o.label)}" data-density="${o.density || 'compact'}" style="--cols:${o.cols}${o.min ? `;--min:${o.min}` : ''}">
      <div class="hu-thead" role="row">${o.head.map((c) => cell(c, 'columnheader')).join('')}</div>
      ${o.rows.map((r) => `<div class="hu-row ${r.cls || ''}" role="row" ${r.attrs || ''}>${r.cells.map((c) => cell(c, 'cell')).join('')}</div>`).join('')}
    </div>`;
  }
  const toast = (text, o) => window.Kit.toast(text, o);
  const menu = (anchor, items) => window.Kit.menu(anchor, items);

  /* ---- 小工具 ---- */
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const node = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
  const fmtSize = (n) => {
    if (n === 0) return '0 B';
    const u = ['B', 'KB', 'MB', 'GB', 'TB']; let i = 0;
    while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; }
    return (n >= 100 || i === 0 ? Math.round(n) : n.toFixed(1)) + ' ' + u[i];
  };
  const fmtRate = (bps) => fmtSize(bps) + '/s';
  const pad = (n) => String(n).padStart(2, '0');
  const nowStr = () => { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`; };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  window.U = { gtable, esc, icon, rememberFocus, restoreFocus, dialog, toast, menu, $, $$, node, fmtSize, fmtRate, nowStr, sleep, pad };
})();
