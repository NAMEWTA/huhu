/* @part brick-attribution-bars */
function mountBrickAttributionBars(root, options = {}) {
  const filterBtn = root.querySelector('[data-filter-btn]');
  const filterLabel = root.querySelector('[data-filter-label]');
  const popover = root.querySelector('[data-popover]');
  const bricksHost = root.querySelector('[data-bricks]');
  const shareName = root.querySelector('[data-share-name]');
  const sharePct = root.querySelector('[data-share-pct]');
  const shareFill = root.querySelector('[data-share-fill]');
  const totalEl = root.querySelector('[data-total-lost]');
  const rowsHost = root.querySelector('[data-rows]');
  const tableStatus = root.querySelector('[data-table-status]');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

  const defaultCauses = [
    { id: 'all', name: 'Every cause', desc: 'Show all 5 pages that lost clicks', bars: 4 },
    { id: 'ranking', name: 'Lost ranking', desc: 'Page dropped below its old spot', lost: 184, bricks: 15, bars: 4 },
    { id: 'ai', name: 'AI took click', desc: 'Same rank, fewer direct visits', lost: 121, bricks: 10, bars: 3 },
    { id: 'demand', name: 'Less demand', desc: 'Fewer searches this month', lost: 58, bricks: 5, bars: 2 },
    { id: 'rival', name: 'Another page', desc: 'Two of your pages compete', lost: 39, bricks: 3, bars: 2 },
    { id: 'index', name: 'Out of index', desc: 'Search engine skipped page', lost: 26, bricks: 2, bars: 1 }
  ];
  const defaultPages = [
    { path: '/burst-pipe-repair', lost: 184, ticks: 11, cause: 'ranking' },
    { path: '/water-heater', lost: 121, ticks: 8, cause: 'ai' },
    { path: '/outdoor-faucet', lost: 58, ticks: 4, cause: 'demand' },
    { path: '/drain-cleaning', lost: 39, ticks: 3, cause: 'rival' },
    { path: '/sump-pump-guide', lost: 26, ticks: 2, cause: 'index' }
  ];

  const causes = Array.isArray(options.data?.causes) ? options.data.causes : defaultCauses;
  const pages = Array.isArray(options.data?.pages) ? options.data.pages : defaultPages;
  const items = causes.filter(c => c.id !== 'all');
  const totalLost = items.reduce((s, c) => s + (c.lost || 0), 0) || 1;
  const drafted = new Set();

  let selected = options.cause || 'all';
  let hovered = '';
  let open = false;
  let showTempo = false;
  let delayTimer = 0;
  let shareRaf = 0;
  const timers = [];

  function clearStaggerDelays() {
    if (delayTimer) { clearTimeout(delayTimer); delayTimer = 0; }
    for (const s of bricksHost?.querySelectorAll('.bab-brick-stack') || []) {
      s.style.transitionDelay = '';
    }
  }

  function renderBricks(animate = false) {
    if (!bricksHost) return;
    if (totalEl) totalEl.textContent = `${totalLost} lost`;
    clearStaggerDelays();
    bricksHost.replaceChildren(...items.map((item, idx) => {
      const share = Math.round(((item.lost || 0) / totalLost) * 100);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'bab-brick-col';
      btn.dataset.cause = item.id;
      btn.setAttribute('aria-pressed', String(selected === item.id));
      btn.setAttribute('aria-label', `${item.name}: -${item.lost} clicks (${share}%)`);
      const val = document.createElement('span');
      val.className = 'bab-brick-val';
      val.textContent = '-' + item.lost;
      const stack = document.createElement('div');
      stack.className = 'bab-brick-stack';
      stack.setAttribute('aria-hidden', 'true');
      if (animate && !reduced.matches) {
        stack.style.transform = 'scaleY(0)';
        stack.style.transitionDelay = (idx * (showTempo ? 75 : 48)) + 'ms';
      }
      for (let b = 0; b < (item.bricks || 2); b++) stack.append(document.createElement('i'));
      const lbl = document.createElement('span');
      lbl.className = 'bab-brick-lbl';
      lbl.textContent = item.name;
      btn.append(val, stack, lbl);
      return btn;
    }));
    if (animate && !reduced.matches) {
      requestAnimationFrame(() => requestAnimationFrame(() => {
        for (const s of bricksHost.querySelectorAll('.bab-brick-stack')) s.style.transform = 'scaleY(1)';
        delayTimer = setTimeout(clearStaggerDelays, showTempo ? 950 : 620);
      }));
    }
    syncFocus();
  }

  function renderPopover() {
    if (!popover) return;
    popover.replaceChildren(...causes.map(c => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'bab-opt';
      btn.setAttribute('role', 'option');
      btn.dataset.optCause = c.id;
      btn.setAttribute('aria-selected', String(c.id === selected));
      const ico = document.createElement('span');
      ico.className = 'bab-opt-ico';
      ico.setAttribute('aria-hidden', 'true');
      for (let i = 0; i < (c.bars || 1); i++) ico.append(document.createElement('i'));
      const txt = document.createElement('span');
      txt.className = 'bab-opt-txt';
      const title = document.createElement('strong');
      title.textContent = c.name;
      const desc = document.createElement('span');
      desc.textContent = c.desc || '';
      txt.append(title, desc);
      btn.append(ico, txt);
      return btn;
    }));
  }

  function renderRows() {
    if (!rowsHost) return;
    const focus = hovered || (selected !== 'all' ? selected : '');
    let shown = 0;
    let shownClicks = 0;
    rowsHost.replaceChildren(...pages.map(p => {
      const dim = !!focus && p.cause !== focus;
      const hit = !!focus && p.cause === focus;
      if (!dim) { shown += 1; shownClicks += p.lost; }
      const row = document.createElement('div');
      row.className = 'bab-row';
      if (dim) row.setAttribute('data-dim', 'true');
      if (hit) row.setAttribute('data-hit', 'true');

      const pathEl = document.createElement('span');
      pathEl.className = 'bab-path';
      pathEl.textContent = p.path;

      const lostEl = document.createElement('span');
      lostEl.className = 'bab-lost-num';
      lostEl.textContent = '-' + p.lost;

      const meterEl = document.createElement('span');
      meterEl.className = 'bab-meter';
      meterEl.setAttribute('aria-hidden', 'true');
      for (let i = 0; i < 12; i++) {
        const tick = document.createElement('i');
        if (i < p.ticks) tick.className = 'on';
        meterEl.append(tick);
      }

      const isDrafted = drafted.has(p.path);
      const fixBtn = document.createElement('button');
      fixBtn.type = 'button';
      fixBtn.className = 'bab-fix-btn';
      fixBtn.dataset.draftPath = p.path;
      fixBtn.dataset.draftCause = p.cause;
      fixBtn.setAttribute('aria-pressed', String(isDrafted));
      fixBtn.textContent = isDrafted ? 'Drafted ✓' : 'Draft fix';

      row.append(pathEl, lostEl, meterEl, fixBtn);
      return row;
    }));
    if (tableStatus) {
      tableStatus.textContent = !focus
        ? `${pages.length} pages · ${totalLost} clicks`
        : `${shown} match · -${shownClicks} clicks`;
    }
  }

  function syncFocus() {
    const focus = hovered || (selected !== 'all' ? selected : '');
    bricksHost?.toggleAttribute('data-has-focus', !!focus);
    for (const col of bricksHost?.querySelectorAll('.bab-brick-col') || []) {
      col.setAttribute('data-active', String(col.dataset.cause === focus));
      col.setAttribute('aria-pressed', String(col.dataset.cause === selected));
    }
    const item = items.find(i => i.id === focus);
    if (shareRaf) { cancelAnimationFrame(shareRaf); shareRaf = 0; }
    if (!item) {
      if (shareName) shareName.textContent = `All ${items.length} loss causes`;
      if (sharePct) sharePct.textContent = '100%';
      shareFill?.style.setProperty('--bab-share', '100%');
    } else {
      const pct = Math.round(((item.lost || 0) / totalLost) * 100);
      if (shareName) shareName.textContent = item.name;
      if (sharePct) sharePct.textContent = `${pct}% (-${item.lost})`;
      shareFill?.style.setProperty('--bab-share', pct + '%');
    }
    renderRows();
  }

  function setMenu(nextOpen, moveFocus = false) {
    open = !!nextOpen;
    if (popover) popover.hidden = !open;
    filterBtn?.setAttribute('aria-expanded', String(open));
    if (open && moveFocus) {
      const target = popover?.querySelector('[aria-selected="true"]') || popover?.querySelector('.bab-opt');
      target?.focus();
    }
  }

  function setCause(next, fromUser = false) {
    selected = causes.some(c => c.id === next) ? next : 'all';
    const hit = causes.find(c => c.id === selected) || causes[0];
    if (filterLabel) filterLabel.textContent = hit.name;
    renderPopover();
    syncFocus();
    if (fromUser) options.onSelect?.(selected);
  }

  function stopReplay() {
    while (timers.length) clearTimeout(timers.pop());
    root.removeAttribute('data-playing');
  }

  function onClick(e) {
    const opt = e.target.closest('[data-opt-cause]');
    if (opt && root.contains(opt)) {
      stopReplay();
      setCause(opt.dataset.optCause, true);
      setMenu(false);
      filterBtn?.focus();
      return;
    }
    const brick = e.target.closest('.bab-brick-col');
    if (brick && root.contains(brick)) {
      stopReplay();
      clearStaggerDelays();
      const id = brick.dataset.cause;
      setCause(selected === id ? 'all' : id, true);
      return;
    }
    const fix = e.target.closest('[data-draft-path]');
    if (fix && root.contains(fix)) {
      stopReplay();
      const p = fix.dataset.draftPath;
      if (drafted.has(p)) drafted.delete(p);
      else drafted.add(p);
      renderRows();
      options.onDraft?.({ path: p, cause: fix.dataset.draftCause, drafted: drafted.has(p) });
      return;
    }
    if (e.target.closest('[data-filter-btn]')) {
      stopReplay();
      setMenu(!open);
      return;
    }
    if (open && !e.target.closest('.bab-filter-wrap')) setMenu(false);
  }

  function onBrickOver(e) {
    const col = e.target.closest('.bab-brick-col');
    if (!col) return;
    const id = col.dataset.cause;
    if (hovered === id) return;
    clearStaggerDelays();
    hovered = id;
    syncFocus();
  }

  function onBrickLeave() {
    if (!hovered) return;
    hovered = '';
    syncFocus();
  }

  function onBrickFocusIn(e) {
    const col = e.target.closest('.bab-brick-col');
    if (!col) return;
    const id = col.dataset.cause;
    if (hovered === id) return;
    clearStaggerDelays();
    hovered = id;
    syncFocus();
  }

  function onBrickFocusOut(e) {
    if (!bricksHost?.contains(e.relatedTarget) && hovered) {
      hovered = '';
      syncFocus();
    }
  }

  function onDocPointer(e) {
    if (open && !root.contains(e.target)) setMenu(false);
  }

  function onKey(e) {
    if (e.target === filterBtn && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault();
      stopReplay();
      setMenu(true, true);
      return;
    }
    if (open && popover?.contains(e.target)) {
      const opts = [...popover.querySelectorAll('.bab-opt')];
      const idx = opts.indexOf(document.activeElement);
      if (e.key === 'ArrowDown') { e.preventDefault(); opts[(idx + 1) % opts.length]?.focus(); return; }
      if (e.key === 'ArrowUp') { e.preventDefault(); opts[(idx - 1 + opts.length) % opts.length]?.focus(); return; }
      if (e.key === 'Home') { e.preventDefault(); opts[0]?.focus(); return; }
      if (e.key === 'End') { e.preventDefault(); opts[opts.length - 1]?.focus(); return; }
      if (e.key === 'Escape') { e.preventDefault(); setMenu(false); filterBtn?.focus(); return; }
    }
    if (e.key === 'Escape') {
      if (open) { e.preventDefault(); setMenu(false); filterBtn?.focus(); }
      else if (root.hasAttribute('data-playing')) { e.preventDefault(); stopReplay(); }
      else if (selected !== 'all') { e.preventDefault(); setCause('all', true); }
    }
  }

  function setTempo(show) {
    showTempo = !!show;
    root.style.setProperty('--bab-dur', showTempo ? '760ms' : '420ms');
    if (showTempo) root.setAttribute('data-tempo', 'show');
    else root.removeAttribute('data-tempo');
  }

  function replay() {
    stopReplay();
    drafted.clear();
    if (reduced.matches) {
      setMenu(false);
      setCause('ranking', false);
      return;
    }
    root.setAttribute('data-playing', 'true');
    const s = showTempo ? 1.5 : 1;
    setMenu(false);
    hovered = '';
    setCause('all', false);
    renderBricks(true);
    const plan = [
      [780,  () => setMenu(true)],
      [1480, () => { setMenu(false); setCause('ranking', false); }],
      [2260, () => { drafted.add('/burst-pipe-repair'); renderRows(); }],
      [2960, () => setCause('index', false)],
      [3760, () => { drafted.clear(); setCause('all', false); stopReplay(); }]
    ];
    for (const [ms, fn] of plan) timers.push(setTimeout(fn, Math.round(ms * s)));
  }

  const onReduced = () => { if (reduced.matches) { stopReplay(); clearStaggerDelays(); } };
  root.addEventListener('click', onClick);
  root.addEventListener('keydown', onKey);
  bricksHost?.addEventListener('pointerover', onBrickOver);
  bricksHost?.addEventListener('pointerleave', onBrickLeave);
  bricksHost?.addEventListener('focusin', onBrickFocusIn);
  bricksHost?.addEventListener('focusout', onBrickFocusOut);
  document.addEventListener('pointerdown', onDocPointer);
  reduced.addEventListener('change', onReduced);
  renderPopover();
  renderBricks(false);

  return {
    setCause: next => setCause(next, false),
    setTempo,
    replay,
    dismiss: () => setMenu(false),
    destroy() {
      stopReplay();
      clearStaggerDelays();
      if (shareRaf) cancelAnimationFrame(shareRaf);
      root.removeEventListener('click', onClick);
      root.removeEventListener('keydown', onKey);
      bricksHost?.removeEventListener('pointerover', onBrickOver);
      bricksHost?.removeEventListener('pointerleave', onBrickLeave);
      bricksHost?.removeEventListener('focusin', onBrickFocusIn);
      bricksHost?.removeEventListener('focusout', onBrickFocusOut);
      document.removeEventListener('pointerdown', onDocPointer);
      reduced.removeEventListener('change', onReduced);
    }
  };
}
/* @end */

function mountDemo(root, params) {
  const card = root.querySelector('.bab-card');
  const tools = root.querySelector('.bab-tools');
  if (tools) tools.hidden = params.has('embed');
  const demo = mountBrickAttributionBars(card);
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
    dismiss: () => demo.dismiss(),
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
