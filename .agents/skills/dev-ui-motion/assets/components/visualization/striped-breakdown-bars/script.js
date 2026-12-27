/* @part striped-breakdown-bars */
function mountStripedBreakdownBars(root, options = {}) {
  const listEl = root.querySelector('[data-vol-list]');
  const totalEl = root.querySelector('[data-vol-total]');
  const dimBtn = root.querySelector('[data-dim-btn]');
  const dimLbl = root.querySelector('[data-dim-label]');
  const dimPill = root.querySelector('[data-dim-pill]');
  const dimMenu = root.querySelector('[data-dim-menu]');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

  const palette = ['#e85d35', '#3b6fd8', '#2c8c6c'];
  const defaultData = {
    channel: {
      label: 'Channel',
      items: [
        { name: 'Online Payments', amount: 26800, color: palette[0] },
        { name: 'Subscriptions', amount: 16400, color: palette[1] },
        { name: 'In-Store Sales', amount: 12200, color: palette[2] }
      ]
    },
    payment: {
      label: 'Payment method',
      items: [
        { name: 'Card', amount: 31600, color: palette[0] },
        { name: 'ACH transfer', amount: 14900, color: palette[1] },
        { name: 'Digital Wallets', amount: 8900, color: palette[2] }
      ]
    },
    country: {
      label: 'Country',
      items: [
        { name: 'United States', amount: 36200, color: palette[0] },
        { name: 'United Kingdom', amount: 11800, color: palette[1] },
        { name: 'Canada & EU', amount: 7400, color: palette[2] }
      ]
    }
  };
  const datasets = options.data && typeof options.data === 'object' ? { ...defaultData, ...options.data } : defaultData;
  let dim = datasets[options.dim] ? options.dim : Object.keys(datasets)[0];
  let open = false;
  let hoveredIdx = -1;
  let showTempo = false;
  let raf = 0;
  let curTotal = 0;
  let curAmounts = [];
  let curPcts = [];
  const rowRefs = [];
  const timers = [];

  function ensureDom(count) {
    if (!listEl || rowRefs.length === count) return;
    rowRefs.length = 0;
    listEl.replaceChildren(...Array.from({ length: count }, (_, idx) => {
      const row = document.createElement('div');
      row.className = 'sbb-row';
      row.setAttribute('role', 'listitem');
      row.tabIndex = 0;
      row.dataset.ridx = String(idx);

      const meta = document.createElement('div');
      meta.className = 'sbb-meta';
      const nameWrap = document.createElement('span');
      nameWrap.className = 'sbb-name-wrap';
      const swatch = document.createElement('i');
      swatch.className = 'sbb-swatch';
      swatch.setAttribute('aria-hidden', 'true');
      const nameEl = document.createElement('span');
      nameEl.className = 'sbb-name';
      nameWrap.append(swatch, nameEl);

      const vals = document.createElement('span');
      vals.className = 'sbb-vals';
      const pctEl = document.createElement('span');
      pctEl.className = 'sbb-pct';
      const amtEl = document.createElement('strong');
      amtEl.className = 'sbb-amt';
      vals.append(pctEl, amtEl);
      meta.append(nameWrap, vals);

      const track = document.createElement('div');
      track.className = 'sbb-track';
      track.setAttribute('aria-hidden', 'true');
      const fill = document.createElement('div');
      fill.className = 'sbb-fill';
      track.append(fill);

      row.append(meta, track);
      rowRefs.push({ row, swatch, nameEl, pctEl, amtEl, fill });
      return row;
    }));
  }

  function syncHover() {
    listEl?.toggleAttribute('data-focus', hoveredIdx >= 0);
    rowRefs.forEach((ref, i) => {
      ref.row.setAttribute('data-active', String(i === hoveredIdx));
    });
  }

  function apply(nextDim, animate = true, fromUser = false, fromZero = false) {
    dim = datasets[nextDim] ? nextDim : Object.keys(datasets)[0];
    const group = datasets[dim];
    const items = group.items;
    const total = items.reduce((s, it) => s + it.amount, 0);
    const targetPcts = items.map(it => total ? (it.amount / total) * 100 : 0);
    ensureDom(items.length);

    if (dimLbl) dimLbl.textContent = group.label;
    if (dimPill) dimPill.textContent = `by ${group.label}`;
    for (const b of root.querySelectorAll('[data-dim]')) {
      b.setAttribute('aria-checked', String(b.dataset.dim === dim));
    }

    if (curAmounts.length !== items.length) {
      curAmounts = items.map(it => it.amount);
      curPcts = [...targetPcts];
      curTotal = total;
    }

    items.forEach((item, i) => {
      const ref = rowRefs[i];
      const col = item.color || palette[i % palette.length];
      ref.nameEl.textContent = item.name;
      ref.swatch.style.setProperty('--sbb-col', col);
      ref.fill.style.setProperty('--sbb-col', col);
      ref.row.setAttribute('aria-label', `${item.name}: $${item.amount.toLocaleString('en-US')}, ${Math.round(targetPcts[i])}% of total`);
      if (fromZero && animate && !reduced.matches) {
        ref.fill.style.transition = 'none';
        ref.fill.style.setProperty('--sbb-w', '2%');
      } else {
        ref.fill.style.transition = '';
        ref.fill.style.setProperty('--sbb-w', targetPcts[i].toFixed(2) + '%');
      }
    });

    if (fromZero && animate && !reduced.matches) {
      requestAnimationFrame(() => requestAnimationFrame(() => {
        rowRefs.forEach((ref, i) => {
          ref.fill.style.transition = '';
          ref.fill.style.setProperty('--sbb-w', targetPcts[i].toFixed(2) + '%');
        });
      }));
    }

    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    if (!animate || reduced.matches) {
      curTotal = total;
      curAmounts = items.map(it => it.amount);
      curPcts = [...targetPcts];
      if (totalEl) totalEl.textContent = '$' + Math.round(total).toLocaleString('en-US');
      items.forEach((item, i) => {
        rowRefs[i].amtEl.textContent = '$' + item.amount.toLocaleString('en-US');
        rowRefs[i].pctEl.textContent = Math.round(targetPcts[i]) + '%';
      });
    } else {
      const startTotal = fromZero ? 0 : curTotal;
      const startAmounts = fromZero ? items.map(() => 0) : [...curAmounts];
      const startPcts = fromZero ? items.map(() => 0) : [...curPcts];
      const t0 = performance.now();
      const dur = showTempo ? 740 : 380;
      function step(now) {
        const p = Math.max(0, Math.min(1, (now - t0) / dur));
        const e = 1 - Math.pow(1 - p, 3);
        curTotal = startTotal + (total - startTotal) * e;
        if (totalEl) totalEl.textContent = '$' + Math.round(curTotal).toLocaleString('en-US');
        items.forEach((item, i) => {
          curAmounts[i] = startAmounts[i] + (item.amount - startAmounts[i]) * e;
          curPcts[i] = startPcts[i] + (targetPcts[i] - startPcts[i]) * e;
          rowRefs[i].amtEl.textContent = '$' + Math.round(curAmounts[i]).toLocaleString('en-US');
          rowRefs[i].pctEl.textContent = Math.round(curPcts[i]) + '%';
        });
        if (p < 1) raf = requestAnimationFrame(step);
        else raf = 0;
      }
      raf = requestAnimationFrame(step);
    }
    if (fromUser) options.onChange?.(dim);
  }

  function stopReplay() {
    while (timers.length) clearTimeout(timers.pop());
    root.removeAttribute('data-playing');
  }

  function setMenu(next, moveFocus = false) {
    open = !!next;
    if (dimMenu) dimMenu.hidden = !open;
    dimBtn?.setAttribute('aria-expanded', String(open));
    if (open && moveFocus) {
      const target = dimMenu?.querySelector('[aria-checked="true"]') || dimMenu?.querySelector('[data-dim]');
      target?.focus();
    }
  }

  function onClick(e) {
    const opt = e.target.closest('[data-dim]');
    if (opt && root.contains(opt)) {
      stopReplay();
      apply(opt.dataset.dim, true, true, false);
      setMenu(false);
      dimBtn?.focus();
      return;
    }
    if (e.target.closest('[data-dim-btn]')) {
      stopReplay();
      setMenu(!open);
      return;
    }
    if (open && !e.target.closest('.sbb-pop-wrap')) setMenu(false);
  }

  function onListOver(e) {
    const row = e.target.closest('.sbb-row');
    if (!row) return;
    const idx = Number(row.dataset.ridx);
    if (hoveredIdx === idx) return;
    hoveredIdx = idx;
    syncHover();
  }

  function onListLeave() {
    if (hoveredIdx < 0) return;
    hoveredIdx = -1;
    syncHover();
  }

  function onListFocusIn(e) {
    const row = e.target.closest('.sbb-row');
    if (!row) return;
    const idx = Number(row.dataset.ridx);
    if (hoveredIdx === idx) return;
    hoveredIdx = idx;
    syncHover();
  }

  function onListFocusOut(e) {
    if (!listEl?.contains(e.relatedTarget) && hoveredIdx >= 0) {
      hoveredIdx = -1;
      syncHover();
    }
  }

  function onDocPointer(e) { if (open && !root.contains(e.target)) setMenu(false); }

  function onKey(e) {
    if (e.target === dimBtn && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault();
      stopReplay();
      setMenu(true, true);
      return;
    }
    if (open && dimMenu?.contains(e.target)) {
      const opts = [...dimMenu.querySelectorAll('[data-dim]')];
      const idx = opts.indexOf(document.activeElement);
      if (e.key === 'ArrowDown') { e.preventDefault(); opts[(idx + 1) % opts.length]?.focus(); return; }
      if (e.key === 'ArrowUp') { e.preventDefault(); opts[(idx - 1 + opts.length) % opts.length]?.focus(); return; }
      if (e.key === 'Home') { e.preventDefault(); opts[0]?.focus(); return; }
      if (e.key === 'End') { e.preventDefault(); opts[opts.length - 1]?.focus(); return; }
      if (e.key === 'Escape') { e.preventDefault(); setMenu(false); dimBtn?.focus(); return; }
    }
    if (e.key === 'Escape') {
      if (open) { e.preventDefault(); setMenu(false); dimBtn?.focus(); }
      else if (root.hasAttribute('data-playing')) { e.preventDefault(); stopReplay(); }
    }
  }

  function setTempo(show) {
    showTempo = !!show;
    root.style.setProperty('--sbb-dur', showTempo ? '780ms' : '440ms');
    if (showTempo) root.setAttribute('data-tempo', 'show');
    else root.removeAttribute('data-tempo');
  }

  function replay() {
    stopReplay();
    setMenu(false);
    hoveredIdx = -1;
    syncHover();
    if (reduced.matches) {
      apply('payment', false, false, false);
      return;
    }
    root.setAttribute('data-playing', 'true');
    const s = showTempo ? 1.5 : 1;
    apply('channel', true, false, true);
    const plan = [
      [840,  () => setMenu(true)],
      [1520, () => { setMenu(false); apply('payment', true, false, false); }],
      [2520, () => { hoveredIdx = 0; syncHover(); }],
      [3200, () => { hoveredIdx = -1; syncHover(); apply('country', true, false, false); }],
      [4220, () => { apply('channel', true, false, false); stopReplay(); }]
    ];
    for (const [ms, fn] of plan) timers.push(setTimeout(fn, Math.round(ms * s)));
  }

  const onReduced = () => { if (reduced.matches) stopReplay(); };
  root.addEventListener('click', onClick);
  root.addEventListener('keydown', onKey);
  listEl?.addEventListener('pointerover', onListOver);
  listEl?.addEventListener('pointerleave', onListLeave);
  listEl?.addEventListener('focusin', onListFocusIn);
  listEl?.addEventListener('focusout', onListFocusOut);
  document.addEventListener('pointerdown', onDocPointer);
  reduced.addEventListener('change', onReduced);
  apply(dim, false, false, false);

  return {
    setDimension: (next, animate = true) => apply(next, animate, false, false),
    setTempo,
    replay,
    dismiss: () => setMenu(false),
    destroy() {
      stopReplay();
      if (raf) cancelAnimationFrame(raf);
      root.removeEventListener('click', onClick);
      root.removeEventListener('keydown', onKey);
      listEl?.removeEventListener('pointerover', onListOver);
      listEl?.removeEventListener('pointerleave', onListLeave);
      listEl?.removeEventListener('focusin', onListFocusIn);
      listEl?.removeEventListener('focusout', onListFocusOut);
      document.removeEventListener('pointerdown', onDocPointer);
      reduced.removeEventListener('change', onReduced);
    }
  };
}
/* @end */

function mountDemo(root, params) {
  const card = root.querySelector('.sbb-card');
  const tools = root.querySelector('.sbb-tools');
  if (tools) tools.hidden = params.has('embed');
  const demo = mountStripedBreakdownBars(card);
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
