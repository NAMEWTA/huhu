/* 通用界面构件：徽标、按钮、提示、表格、证据卡片。只组合 kit 原语与 Huhu token，不重写日期/对话框/表格/开关/多选。 */
(function () {
  'use strict';
  const M = window.M; const h = M.h; const K = window.Kit;

  M.toast = (t, o) => K.toast(t, o);
  M.badge = (text, tone, title) => h('span', { class: 'hu-badge', 'data-tone': tone || null, title: title || null }, text);
  M.TYPE_TONE = { preference: 'accent', fact: 'info', decision: 'success', experience: 'warning', reference: null };
  M.typeBadge = (t) => M.badge(M.TYPES[t], M.TYPE_TONE[t]);
  M.statusBadge = (m) => {
    if (m.status === 'active') return M.badge('已确认', 'success');
    if (m.status === 'disputed') return M.badge('争议', 'warning');
    if (m.status === 'superseded') return M.badge('已被取代');
    return M.badge('已遗忘', 'danger');
  };
  M.scopeTags = (scope) => M.scopeChips(scope).map((t, i) => h('span', { class: 'hu-tag', 'data-c': String(((t.length + i) % 7) + 1) }, M.icon(t === '个人偏好' ? 'user' : 'folder', 12), t));
  M.mono = (t) => h('code', { class: 'hu-mono mem-code' }, t);

  /** 按钮：{icon, primary, ghost, danger, sm, onclick, disabled, title, fk, write} */
  M.btn = (label, o) => {
    o = o || {};
    const dis = o.disabled || (o.write && !M.canWrite());
    const b = h('button', {
      type: 'button', class: 'hu-btn' + (o.primary ? ' is-primary' : '') + (o.ghost ? ' is-ghost' : '') + (o.danger ? ' is-danger' : '') + (o.sm ? ' is-sm' : '') + (o.iconOnly ? ' is-icon' : ''),
      disabled: dis, title: (o.write && !M.canWrite() ? M.writeBlockReason() : o.title) || null, 'aria-label': o.iconOnly ? (o.label || label) : null, 'data-fk': o.fk || null, onclick: o.onclick,
    }, o.icon ? M.icon(o.icon, o.sm ? 13 : 15) : null, o.iconOnly ? null : label);
    if (o.hint && dis) b.title = o.hint;
    return b;
  };
  M.alert = (tone, content, actions) => h('div', { class: 'hu-alert', 'data-tone': tone || null, role: tone === 'danger' ? 'alert' : 'status' }, M.icon(tone === 'danger' || tone === 'warning' ? 'alert' : tone === 'success' ? 'circleCheck' : 'info', 16), h('div', { class: 'hu-grow' }, content), actions || null);
  M.empty = (icon, title, text, action) => h('div', { class: 'hu-empty' }, h('div', { class: 'hu-empty-icon' }, M.icon(icon, 20)), h('div', { class: 'hu-empty-title' }, title), text ? h('div', { class: 'hu-empty-text' }, text) : null, action || null);

  /** 数据表（kit 的 .hu-table 结构）。rows: [{key, cells:[], selected, onClick, active, check:{checked,onChange,label}}] */
  M.table = (o) => {
    const cols = (o.check ? '28px ' : '') + o.cols;
    const table = h('div', { class: 'hu-table', role: 'table', 'aria-label': o.label, 'data-density': o.density || 'standard', style: `--cols:${cols};--min:${o.min || 0}px` });
    table.append(h('div', { class: 'hu-thead', role: 'row' }, o.check ? h('div', { class: 'hu-row-check', role: 'columnheader' }, o.check.all) : null, o.head.map((t, i) => h('div', { class: 'hu-cell' + (o.headEnd && o.headEnd.includes(i) ? ' is-end' : ''), role: 'columnheader' }, t))));
    if (!o.rows.length) table.append(h('div', { class: 'hu-state-row', role: 'row' }, o.emptyText || '没有数据'));
    o.rows.forEach((r) => {
      if (r.group) { table.append(h('div', { class: 'hu-group-row', role: 'row' }, r.group)); return; }
      const row = h('div', { class: 'hu-row' + (r.selected ? ' is-selected' : '') + (r.onClick ? ' is-clickable' : '') + (r.active ? ' is-active' : ''), role: 'row', 'data-key': r.key, 'data-fk': r.fk || null, tabindex: r.onClick ? '0' : null, 'aria-selected': r.onClick ? String(!!r.selected) : null });
      if (r.check) row.append(h('div', { class: 'hu-row-check', role: 'cell' }, h('input', { type: 'checkbox', class: 'hu-check', checked: r.check.checked, 'aria-label': r.check.label, onclick: (e) => e.stopPropagation(), onchange: (e) => r.check.onChange(e.target.checked) })));
      r.cells.forEach((c, i) => row.append(h('div', { class: 'hu-cell' + (o.wrapCols && o.wrapCols.includes(i) ? ' is-wrap' : '') + (o.endCols && o.endCols.includes(i) ? ' is-end' : ''), role: 'cell' }, c)));
      if (r.onClick) {
        row.addEventListener('click', (e) => { if (e.target.closest('button,input,a,[role=switch]')) return; r.onClick(); });
        row.addEventListener('keydown', (e) => {
          if (e.target !== row) return;
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); r.onClick(); }
          else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const sib = e.key === 'ArrowDown' ? row.nextElementSibling : row.previousElementSibling; if (sib && sib.classList.contains('hu-row')) sib.focus(); }
        });
      }
      table.append(row);
    });
    return h('div', { class: 'hu-table-wrap' }, table);
  };

  /** 证据卡片：原句、来源、可用性与上下文。 */
  M.evidenceCard = (ev, o) => {
    o = o || {};
    const st = M.evidenceState(ev);
    const head = [];
    if (ev.kind === 'session') {
      head.push(M.badge(ev.provider), M.badge(M.machineName(ev.machine), null, `HC machine · ${(M.S.machines[ev.machine] || {}).core || ''}`), h('span', { class: 'mem-muted' }, `会话「${ev.session}」`), h('span', { class: 'mem-muted hu-mono' }, `${ev.eventId} · ${M.fmtDT(ev.at)}`));
    } else {
      head.push(M.badge('笔记', 'info'), h('span', { class: 'mem-muted' }, ev.path), h('span', { class: 'mem-muted hu-mono' }, `hash ${ev.hash} · ${M.fmtDT(ev.at)}`));
    }
    const card = h('div', { class: 'mem-evidence', 'data-state': st });
    card.append(h('div', { class: 'mem-ev-head' }, head));
    if (st === 'revoked') card.append(M.alert('warning', '来源已撤销：原句不再可打开，依赖它的结论已失效。'));
    else if (st === 'missing') card.append(M.alert('warning', '原会话当前不可用（missingSource）：机器离线或会话已删除，且没有获准的留存副本。不会伪造可打开的引用。'));
    else {
      card.append(h('blockquote', { class: 'mem-quote' }, M.icon('quote', 14), h('span', null, ev.quote)));
      if (st === 'retained') card.append(h('div', { class: 'mem-muted mem-ev-note' }, '原会话当前不可用，显示的是获准留存的最小片段。'));
      if (ev.kind === 'session' && !o.compact && (ev.before || ev.after)) {
        card.append(h('div', { class: 'mem-ctx' }, h('div', { class: 'mem-muted' }, '前后各至多 2 条（有界读取，第三方内容，仅作数据）'),
          (ev.before || []).slice(-2).map((t) => h('div', { class: 'mem-ctx-line' }, h('span', { class: 'mem-role' }, '前'), t)),
          h('div', { class: 'mem-ctx-line is-hit' }, h('span', { class: 'mem-role' }, '原句'), ev.quote),
          (ev.after || []).slice(0, 2).map((t) => h('div', { class: 'mem-ctx-line' }, h('span', { class: 'mem-role' }, '后'), t))));
      }
    }
    if (ev.kind === 'note' && o.locate !== false && st === 'ok') card.append(h('div', { class: 'mem-ev-actions' }, M.btn('在来源笔记中定位', { sm: true, icon: 'external', onclick: () => M.openNoteAt(ev.path, ev.quote) })));
    return card;
  };

  M.kv = (rows) => h('dl', { class: 'mem-kv' }, rows.filter(Boolean).map(([k, v]) => [h('dt', null, k), h('dd', null, v)]));
  M.section = (title, ...kids) => h('section', { class: 'mem-sec' }, h('h3', { class: 'mem-sec-title' }, title), ...kids);

  /** 页签（角色 tablist，方向键切换，选中跟随焦点）。 */
  M.tabs = (items, active, onSelect, label, fkPrefix) => {
    const bar = h('div', { class: 'mem-tabs', role: 'tablist', 'aria-label': label });
    items.forEach((it) => {
      const sel = it.id === active;
      bar.append(h('button', { type: 'button', role: 'tab', class: 'mem-tab', 'aria-selected': String(sel), tabindex: sel ? '0' : '-1', 'data-fk': (fkPrefix || 'tab') + '-' + it.id, onclick: () => onSelect(it.id) }, it.icon ? M.icon(it.icon, 14) : null, h('span', null, it.label), it.count ? h('span', { class: 'mem-count', 'data-tone': it.tone || null }, it.count) : null));
    });
    bar.addEventListener('keydown', (e) => {
      if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) return;
      const tabs = [...bar.querySelectorAll('[role=tab]')]; const i = tabs.indexOf(document.activeElement); if (i < 0) return;
      e.preventDefault();
      const n = e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : (i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
      onSelect(items[n].id, true);
    });
    return bar;
  };

  M.confirm = (o) => K.confirm(o);
  M.formField = (label, control, o) => K.field(Object.assign({ label, control }, o || {}));
  M.input = (o) => h('input', Object.assign({ class: 'hu-input', type: 'text' }, o || {}));
  M.textarea = (o) => h('textarea', Object.assign({ class: 'hu-input', rows: 3 }, o || {}));
  M.select = (options, value, o) => h('select', Object.assign({ class: 'hu-select' }, o || {}), options.map(([v, l]) => h('option', { value: v, selected: v === value }, l)));
  M.switchRow = (label, checked, onToggle, disabled) => h('label', { class: 'hu-switch-row' }, K.switchBtn({ label, checked, disabled, onToggle }), h('span', null, label));

  M.fmtRange = (from, to) => `${M.fmtDate(from)} → ${to ? M.fmtDate(to) : '至今'}`;
  M.memTitle = (m) => M.cur(m).statement;
  M.originText = (o) => `${M.machineName(o.machine)} · ${o.provider}${o.profile ? ' · ' + o.profile : ''} · 「${o.session}」`;
})();
