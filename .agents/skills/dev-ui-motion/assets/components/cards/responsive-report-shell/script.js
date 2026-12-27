/* @part filter-chip-bar */
function mountFilterChipBar(root, options = {}) {
  const clearBtn = root.querySelector('[data-clear]');
  const tabs = [...root.querySelectorAll('[role="tab"][data-status]')];
  let status = options.status || 'all';
  let min1k = options.min1k !== false;
  let onlyQ3 = !!options.onlyQ3;

  function sync() {
    for (const btn of tabs) {
      const selected = btn.dataset.status === status;
      btn.setAttribute('aria-selected', String(selected));
      btn.setAttribute('tabindex', selected ? '0' : '-1');
    }
    const c1 = root.querySelector('[data-chip="min1k"]');
    const c2 = root.querySelector('[data-chip="q3"]');
    if (c1) {
      c1.setAttribute('aria-pressed', String(min1k));
      const icon = c1.querySelector('i');
      if (icon) icon.textContent = min1k ? '×' : '+';
    }
    if (c2) {
      c2.setAttribute('aria-pressed', String(onlyQ3));
      const icon = c2.querySelector('i');
      if (icon) icon.textContent = onlyQ3 ? '×' : '+';
    }
    if (clearBtn) clearBtn.hidden = status === 'all' && !min1k && !onlyQ3;
  }

  function setCounts(counts) {
    if (!counts) return;
    for (const key of ['all', 'paid', 'pending', 'overdue']) {
      const badge = root.querySelector(`[data-c-${key}]`);
      if (badge && typeof counts[key] === 'number') badge.textContent = String(counts[key]);
    }
  }

  function emit(fromUser) {
    sync();
    options.onChange?.({ status, min1k, onlyQ3, fromUser });
  }

  function onClick(e) {
    const st = e.target.closest('[data-status]');
    if (st && root.contains(st)) { status = st.dataset.status; emit(true); return; }
    const chip = e.target.closest('[data-chip]');
    if (chip && root.contains(chip)) {
      if (chip.dataset.chip === 'min1k') min1k = !min1k;
      else if (chip.dataset.chip === 'q3') onlyQ3 = !onlyQ3;
      emit(true);
      return;
    }
    if (e.target.closest('[data-clear]')) {
      status = 'all';
      min1k = false;
      onlyQ3 = false;
      emit(true);
    }
  }

  function onKey(e) {
    const tab = e.target.closest('[role="tab"][data-status]');
    if (!tab || !tabs.length) return;
    const idx = tabs.indexOf(tab);
    if (idx < 0) return;
    let nextIdx = -1;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % tabs.length;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + tabs.length) % tabs.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = tabs.length - 1;
    if (nextIdx >= 0) {
      e.preventDefault();
      const target = tabs[nextIdx];
      status = target.dataset.status;
      emit(true);
      target.focus();
    }
  }

  root.addEventListener('click', onClick);
  root.addEventListener('keydown', onKey);
  sync();

  return {
    setCounts,
    setState(next) {
      if (next.status !== undefined) status = next.status;
      if (next.min1k !== undefined) min1k = next.min1k;
      if (next.onlyQ3 !== undefined) onlyQ3 = next.onlyQ3;
      emit(false);
    },
    getState: () => ({ status, min1k, onlyQ3 }),
    destroy() {
      root.removeEventListener('click', onClick);
      root.removeEventListener('keydown', onKey);
    }
  };
}
/* @end */

/* @part adaptive-report-table */
function mountAdaptiveReportTable(root, options = {}) {
  const tbody = root.querySelector('[data-tbody]');
  const defaultRecords = [
    { id: 1, title: 'Q3 revenue summary',    client: 'Ledgerly',       badge: 'L', col: '#181a20', cat: 'Revenue',  date: 'Oct 31, 2026', status: 'paid',    amt: 48500, q3: true },
    { id: 2, title: 'Payroll reconciliation', client: 'Northwind HR',   badge: 'N', col: '#2563eb', cat: 'Payroll',  date: 'Oct 30, 2026', status: 'pending', amt: 12400, q3: false },
    { id: 3, title: 'Stripe payouts · Oct',   client: 'Maydin Co',      badge: 'M', col: '#f97316', cat: 'Payouts',  date: 'Oct 30, 2026', status: 'paid',    amt: 31279, q3: true },
    { id: 4, title: 'Refunds & disputes',     client: 'Kite Health',    badge: 'K', col: '#ec4899', cat: 'Refunds',  date: 'Oct 28, 2026', status: 'overdue', amt: 4912,  q3: false },
    { id: 5, title: 'Atlas usage invoice',    client: 'Northwind Labs', badge: 'A', col: '#10b981', cat: 'Invoices', date: 'Oct 27, 2026', status: 'paid',    amt: 18640, q3: false },
    { id: 6, title: 'Vendor spend audit',     client: 'Moro Labs',      badge: 'V', col: '#6366f1', cat: 'Audit',    date: 'Oct 26, 2026', status: 'pending', amt: 9336,  q3: false },
    { id: 7, title: 'Brand refresh billing',  client: 'Paddock Studio', badge: 'B', col: '#8b5cf6', cat: 'Creative', date: 'Oct 25, 2026', status: 'pending', amt: 22500, q3: false },
    { id: 8, title: 'Card issuing fee',       client: 'Ledgerly',       badge: 'C', col: '#ef4444', cat: 'Fees',     date: 'Oct 24, 2026', status: 'overdue', amt: 780,   q3: false }
  ];
  const records = Array.isArray(options.records) && options.records.length ? options.records : defaultRecords;
  const labelMap = { paid: 'Paid', pending: 'Pending', overdue: 'Overdue' };

  function matchesChips(r, filter) {
    if (filter.min1k && r.amt < 1000) return false;
    if (filter.onlyQ3 && !r.q3) return false;
    return true;
  }

  function getCounts(filter = { min1k: true, onlyQ3: false }) {
    const counts = { all: 0, paid: 0, pending: 0, overdue: 0 };
    for (const r of records) {
      if (!matchesChips(r, filter)) continue;
      counts.all++;
      if (r.status in counts) counts[r.status]++;
    }
    return counts;
  }

  function makeRow(r) {
    const tr = document.createElement('tr');

    const tdRep = document.createElement('td');
    const cell = document.createElement('div');
    cell.className = 'rr-rep-cell';
    const avatar = document.createElement('span');
    avatar.className = 'rr-avatar';
    avatar.style.background = r.col || '#181a20';
    avatar.textContent = r.badge || (r.client ? r.client[0] : 'R');
    const meta = document.createElement('div');
    meta.className = 'rr-rep-meta';
    const title = document.createElement('strong');
    title.textContent = r.title;
    const sub = document.createElement('span');
    sub.className = 'rr-rep-sub';
    sub.textContent = `${r.client} · ${String(r.date || '').replace(/,\s*\d{4}$/, '')}`;
    meta.append(title, sub);
    cell.append(avatar, meta);
    tdRep.append(cell);

    const tdClient = document.createElement('td');
    tdClient.className = 'rr-col-client';
    tdClient.textContent = r.client;

    const tdCat = document.createElement('td');
    tdCat.className = 'rr-col-cat';
    tdCat.textContent = r.cat;

    const tdDate = document.createElement('td');
    tdDate.className = 'rr-col-date';
    tdDate.textContent = String(r.date || '').replace(/,\s*\d{4}$/, '');

    const tdStatus = document.createElement('td');
    tdStatus.className = 'rr-col-status';
    const stKey = labelMap[r.status] ? r.status : 'pending';
    const stSpan = document.createElement('span');
    stSpan.className = `rr-status rr-st-${stKey}`;
    const dot = document.createElement('i');
    dot.setAttribute('aria-hidden', 'true');
    stSpan.append(dot, document.createTextNode(labelMap[stKey]));
    tdStatus.append(stSpan);

    const tdAmt = document.createElement('td');
    tdAmt.className = 'rr-col-amt';
    const amtSpan = document.createElement('span');
    amtSpan.className = 'rr-amt';
    amtSpan.textContent = '$' + Number(r.amt || 0).toLocaleString('en-US');
    tdAmt.append(amtSpan);

    tr.append(tdRep, tdClient, tdCat, tdDate, tdStatus, tdAmt);
    return tr;
  }

  function render(filter = { status: 'all', min1k: true, onlyQ3: false }) {
    if (!tbody) return 0;
    const rows = records.filter(r => {
      if (!matchesChips(r, filter)) return false;
      if (filter.status && filter.status !== 'all' && r.status !== filter.status) return false;
      return true;
    });
    if (!rows.length) {
      const tr = document.createElement('tr');
      tr.className = 'rr-empty-row';
      const td = document.createElement('td');
      td.colSpan = 6;
      td.textContent = 'No reports match current filters.';
      tr.append(td);
      tbody.replaceChildren(tr);
      return 0;
    }
    tbody.replaceChildren(...rows.map(makeRow));
    return rows.length;
  }

  if (!options.deferRender) render();
  return { render, getCounts, destroy() {} };
}
/* @end */

/* @part device-drag-frame */
function mountDeviceDragFrame(root, options = {}) {
  const host = root.querySelector('[data-frame-host]');
  const slot = root.querySelector('[data-frame-slot]');
  const frame = root.querySelector('[data-frame]');
  const handle = root.querySelector('[data-handle]');
  const readout = root.querySelector('[data-size-readout]');
  const MIN_W = 300, MAX_W = 780;
  let width = options.width || 740;
  const toggle = root.querySelector('.rr-sim');
  let simulation = !!options.width;
  function setSimulation(enabled) {
    simulation = enabled;
    root.toggleAttribute('data-sim', enabled);
    toggle?.setAttribute('aria-expanded', String(enabled));
    if (toggle) toggle.textContent = enabled ? 'Fit report' : 'Preview sizes';
  }
  function toggleView() {
    setSimulation(!simulation);
    applyWidth(width, true);
  }
  setSimulation(simulation);
  toggle?.addEventListener('click', toggleView);
  let currentScale = 1;
  let dragId = null, startX = 0, startW = 740, startScale = 1;

  function modeOf(w) {
    if (w >= 520) return 'desktop';
    if (w >= 370) return 'tablet';
    return 'mobile';
  }

  function hostSpace() {
    const r = host?.getBoundingClientRect();
    const availW = r && r.width > 120 ? Math.floor(r.width - (simulation ? 24 : 0)) : MAX_W;
    const vh = window.innerHeight || 600;
    const toolsEl = root.ownerDocument?.querySelector('.rr-tools:not([hidden])');
    const toolsH = toolsEl ? toolsEl.offsetHeight : 0;
    const barH = (root.querySelector('.rr-device-bar')?.offsetHeight || 0) + (toggle?.offsetHeight || 0);
    const availH = Math.max(200, Math.min(430, Math.floor(vh - toolsH - barH - 30)));
    return { availW, availH };
  }

  function maxCap() {
    const { availW } = hostSpace();
    return Math.min(MAX_W, Math.max(560, availW));
  }

  function presetWidth(name) {
    const { availW } = hostSpace();
    if (name === 'desktop') return Math.min(740, Math.max(540, availW));
    if (name === 'tablet') return 440;
    return 320;
  }

  function syncChrome(actualW) {
    const mode = modeOf(actualW);
    const label = mode[0].toUpperCase() + mode.slice(1);
    if (readout) readout.textContent = `${label} · ${actualW}px`;
    handle?.setAttribute('aria-valuemax', String(maxCap()));
    handle?.setAttribute('aria-valuenow', String(actualW));
    handle?.setAttribute('aria-valuetext', `${label} ${actualW}px`);
    for (const btn of root.querySelectorAll('[data-preset]')) {
      btn.setAttribute('aria-pressed', String(btn.dataset.preset === mode));
    }
  }

  function applyWidth(next, fromUser = false) {
    const { availW, availH } = hostSpace();
    const cap = maxCap();
    width = simulation ? Math.max(MIN_W, Math.min(cap, Math.round(next))) : Math.min(MAX_W, availW);
    currentScale = Math.min(1, availW / width);
    const layoutH = currentScale < 1
      ? Math.max(250, Math.min(340, Math.floor(availH / currentScale)))
      : availH;

    if (slot) {
      slot.style.setProperty('--rr-w', width + 'px');
      slot.style.setProperty('--rr-h', layoutH + 'px');
      slot.style.setProperty('--rr-scale', currentScale.toFixed(4));
    }
    syncChrome(width);
    if (fromUser) options.onResize?.({ width, mode: modeOf(width) });
  }

  function onPresetClick(e) {
    const btn = e.target.closest('[data-preset]');
    if (!btn || !root.contains(btn)) return;
    applyWidth(presetWidth(btn.dataset.preset), true);
  }

  function onPointerDown(e) {
    if (e.button !== 0 || dragId !== null) return;
    dragId = e.pointerId;
    startX = e.clientX;
    startW = width;
    startScale = currentScale;
    frame?.setAttribute('data-dragging', 'true');
    slot?.setAttribute('data-dragging', 'true');
    handle.setPointerCapture?.(e.pointerId);
    options.onResize?.({ width: startW, mode: modeOf(startW) });
  }
  function onPointerMove(e) {
    if (dragId !== e.pointerId) return;
    const gain = 2 / Math.max(0.55, startScale);
    applyWidth(startW + (e.clientX - startX) * gain, true);
  }
  function stopDrag(e) {
    if (dragId !== e.pointerId) return;
    dragId = null;
    frame?.removeAttribute('data-dragging');
    slot?.removeAttribute('data-dragging');
    if (handle.hasPointerCapture?.(e.pointerId)) handle.releasePointerCapture(e.pointerId);
  }
  function onKey(e) {
    if (e.key === 'ArrowRight') { e.preventDefault(); applyWidth(width + 32, true); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); applyWidth(width - 32, true); }
    else if (e.key === 'Home') { e.preventDefault(); applyWidth(MIN_W, true); }
    else if (e.key === 'End') { e.preventDefault(); applyWidth(maxCap(), true); }
  }

  root.addEventListener('click', onPresetClick);
  handle?.addEventListener('pointerdown', onPointerDown);
  handle?.addEventListener('pointermove', onPointerMove);
  handle?.addEventListener('pointerup', stopDrag);
  handle?.addEventListener('pointercancel', stopDrag);
  handle?.addEventListener('lostpointercapture', stopDrag);
  handle?.addEventListener('keydown', onKey);

  const ro = new ResizeObserver(() => {
    applyWidth(width, false);
  });
  if (host) ro.observe(host);
  const onWinResize = () => applyWidth(width, false);
  window.addEventListener('resize', onWinResize);

  applyWidth(options.width || presetWidth('desktop'), false);

  return {
    setWidth(next) { setSimulation(true); applyWidth(next, false); },
    setPreset(name) { setSimulation(true); applyWidth(presetWidth(name), false); },
    destroy() {
      if (dragId !== null) stopDrag({ pointerId: dragId });
      toggle?.removeEventListener('click', toggleView);
      root.removeEventListener('click', onPresetClick);
      handle?.removeEventListener('pointerdown', onPointerDown);
      handle?.removeEventListener('pointermove', onPointerMove);
      handle?.removeEventListener('pointerup', stopDrag);
      handle?.removeEventListener('pointercancel', stopDrag);
      handle?.removeEventListener('lostpointercapture', stopDrag);
      handle?.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onWinResize);
      ro.disconnect();
    }
  };
}
/* @end */

/* @part responsive-report */
function mountResponsiveReport(node, options = {}) {
  const countSub = node.querySelector('[data-count-sub]');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let showTempo = false;
  const timers = [];

  const table = mountAdaptiveReportTable(node.querySelector('.rr-table-wrap'), {
    records: options.records,
    deferRender: true
  });

  function syncTableAndCounts(state) {
    filters.setCounts(table.getCounts(state));
    const count = table.render(state);
    if (countSub) {
      const word = count === 1 ? 'report' : 'reports';
      countSub.textContent = `${count} matching ${word} · Oct 2026`;
    }
  }

  const filters = mountFilterChipBar(node.querySelector('[data-filters]'), {
    onChange(state) {
      if (state.fromUser) stopReplay();
      syncTableAndCounts(state);
      options.onChange?.(state);
    }
  });

  const drag = mountDeviceDragFrame(node, {
    width: options.width,
    onResize: info => { stopReplay(); options.onChange?.(info); }
  });

  function stopReplay() {
    while (timers.length) clearTimeout(timers.pop());
    node.removeAttribute('data-playing');
  }

  function onKey(e) {
    if (e.key === 'Escape' && node.hasAttribute('data-playing')) {
      e.preventDefault();
      stopReplay();
    }
  }

  function setTempo(show) {
    showTempo = !!show;
    node.style.setProperty('--rr-dur', showTempo ? '820ms' : '420ms');
    if (showTempo) node.setAttribute('data-tempo', 'show');
    else node.removeAttribute('data-tempo');
  }

  function replay() {
    if (options.onChange) return;
    stopReplay();
    if (reduced.matches) {
      filters.setState({ status: 'all', min1k: true, onlyQ3: false });
      drag.setPreset('desktop');
      return;
    }
    node.setAttribute('data-playing', 'true');
    const s = showTempo ? 1.4 : 1;
    drag.setPreset('desktop');
    filters.setState({ status: 'all', min1k: true, onlyQ3: false });
    const plan = [
      [700,  () => drag.setPreset('tablet')],
      [1600, () => drag.setPreset('mobile')],
      [2500, () => filters.setState({ status: 'paid' })],
      [3350, () => drag.setPreset('tablet')],
      [4200, () => { filters.setState({ status: 'all', min1k: true, onlyQ3: false }); drag.setPreset('desktop'); stopReplay(); }]
    ];
    for (const [ms, fn] of plan) timers.push(setTimeout(fn, Math.round(ms * s)));
  }

  node.addEventListener('keydown', onKey);
  const onReduced = () => { if (reduced.matches) stopReplay(); };
  reduced.addEventListener('change', onReduced);
  syncTableAndCounts(filters.getState());

  return {
    setTempo,
    replay,
    setPreset: p => drag.setPreset(p),
    destroy() {
      stopReplay();
      node.removeEventListener('keydown', onKey);
      reduced.removeEventListener('change', onReduced);
      filters.destroy();
      table.destroy();
      drag.destroy();
    }
  };
}
/* @end */

function mountDemo(root, params) {
  const board = root.querySelector('.rr-canvas');
  const tools = root.querySelector('.rr-tools');
  if (tools) tools.hidden = params.has('embed');
  const demo = mountResponsiveReport(board);
  let show = params.has('show');
  const tempoBtn = tools?.querySelector('[data-tempo]');
  const replayBtn = tools?.querySelector('[data-replay]');
  function setTempo(next) {
    show = !!next;
    demo.setTempo(show);
    if (tempoBtn) {
      tempoBtn.setAttribute('aria-pressed', String(show));
      tempoBtn.textContent = show ? '演示节奏' : '实用节奏';
    }
  }
  const toolsLife = new AbortController();
  const { signal } = toolsLife;
  tempoBtn?.addEventListener('click', () => setTempo(!show), { signal });
  replayBtn?.addEventListener('click', () => demo.replay(), { signal });
  setTempo(show);
  if (params.has('replay')) demo.replay();
  return {
    replay: () => demo.replay(),
    setTempo,
    destroy() { toolsLife.abort(); demo.destroy(); }
  };
}

{
  const demo = mountDemo(document, new URLSearchParams(location.search));
  if (parent !== window) {
    addEventListener('message', e => {
      if (e.source !== parent || !e.data || typeof e.data !== 'object') return;
      if (e.data.motion === 'replay') demo.replay?.();
      else if (e.data.motion === 'tempo') demo.setTempo?.(!!e.data.show);
      else if (e.data.motion === 'dismiss') demo.dismiss?.();
    });
    addEventListener('pointerdown', () => parent.postMessage({ motion: 'focus' }, '*'), true);
    addEventListener('keydown', e => {
      if (e.key === 'Escape' && !e.defaultPrevented && !e.isComposing) parent.postMessage({ motion: 'escape' }, '*');
    });
    parent.postMessage({ motion: 'ready' }, '*');
  }
}
