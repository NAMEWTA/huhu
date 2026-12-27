/* @part hatched-threshold-chart */
function mountHatchedThresholdChart(node, options = {}) {
  const plot = node.querySelector('[data-plot]');
  const tracksEl = node.querySelector('[data-tracks]');
  const xlabelsEl = node.querySelector('[data-xlabels]');
  const thresh = node.querySelector('.ht-thresh');
  const threshTag = node.querySelector('[data-thresh-tag]');
  const overallEl = node.querySelector('[data-overall]');
  const metPill = node.querySelector('[data-met-pill]');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

  const defaultSets = {
    all: [
      { name: 'Refractive', pct: 74, ratio: '17/23' },
      { name: 'All cataract', pct: 82, ratio: '14/17' },
      { name: 'Basic-plus', pct: 46, ratio: '8/17' },
      { name: 'Premium', pct: 64, ratio: '9/14' }
    ],
    q4: [
      { name: 'Refractive', pct: 81, ratio: '21/26' },
      { name: 'All cataract', pct: 88, ratio: '15/17' },
      { name: 'Basic-plus', pct: 58, ratio: '11/19' },
      { name: 'Premium', pct: 79, ratio: '11/14' }
    ]
  };

  function resolveSets(input) {
    if (Array.isArray(input) && input.length) return { all: input, q4: input };
    if (input && typeof input === 'object') {
      return {
        all: Array.isArray(input.all) && input.all.length ? input.all : defaultSets.all,
        q4: Array.isArray(input.q4) && input.q4.length ? input.q4 : defaultSets.q4
      };
    }
    return defaultSets;
  }

  const sets = resolveSets(options.bars);
  let period = options.period === 'q4' ? 'q4' : 'all';
  let theme = options.theme === 'light' ? 'light' : 'dark';
  let threshold = typeof options.threshold === 'number' ? Math.max(20, Math.min(95, Math.round(options.threshold))) : 76;
  let showTempo = false;
  let draggingId = null;
  let raf1 = 0;
  let raf2 = 0;
  const timers = [];

  function cancelIntro() {
    if (raf1) { cancelAnimationFrame(raf1); raf1 = 0; }
    if (raf2) { cancelAnimationFrame(raf2); raf2 = 0; }
    node.removeAttribute('data-instant');
  }

  function ensureDom(rows) {
    if (!tracksEl || !xlabelsEl) return;
    if (tracksEl.children.length === rows.length && xlabelsEl.children.length === rows.length) return;
    const cols = `repeat(${rows.length}, minmax(0, 1fr))`;
    tracksEl.style.gridTemplateColumns = cols;
    xlabelsEl.style.gridTemplateColumns = cols;

    tracksEl.replaceChildren(...rows.map((_, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ht-bar-track';
      btn.dataset.barIndex = String(idx);

      const rail = document.createElement('span');
      rail.className = 'ht-bar-rail';
      rail.setAttribute('aria-hidden', 'true');

      const fill = document.createElement('span');
      fill.className = 'ht-bar-fill';

      const glow = document.createElement('span');
      glow.className = 'ht-bar-glow';
      fill.append(glow);
      rail.append(fill);

      const badge = document.createElement('span');
      badge.className = 'ht-bar-badge';
      const pctNode = document.createElement('span');
      pctNode.dataset.pct = '';
      const ratioNode = document.createElement('em');
      ratioNode.dataset.ratio = '';
      badge.append(pctNode, ratioNode);

      btn.append(rail, badge);
      return btn;
    }));

    xlabelsEl.replaceChildren(...rows.map(() => {
      const lbl = document.createElement('span');
      lbl.className = 'ht-xlabel';
      return lbl;
    }));
  }

  function applyBars(rows, zeroHeight = false) {
    ensureDom(rows);
    let met = 0;
    rows.forEach((item, idx) => {
      const btn = tracksEl.children[idx];
      const lbl = xlabelsEl.children[idx];
      const pct = Math.max(0, Math.min(100, Number(item.pct) || 0));
      const above = pct >= threshold;
      if (above) met++;
      const h = zeroHeight ? 4 : Math.max(6, pct);
      btn.style.setProperty('--ht-h', h + '%');
      btn.setAttribute('data-above', String(above));
      btn.setAttribute('data-low', String(pct < 26));
      btn.querySelector('[data-pct]').textContent = pct + '%';
      btn.querySelector('[data-ratio]').textContent = item.ratio || '';
      btn.setAttribute('aria-label', `${item.name}: ${pct}% (${item.ratio || ''}), ${above ? 'above' : 'below'} ${threshold}% target`);
      lbl.textContent = item.name;
      lbl.setAttribute('data-above', String(above));
    });
    if (metPill) metPill.textContent = `${met} of ${rows.length} above ${threshold}%`;
  }

  function renderBars(fromZero = false) {
    cancelIntro();
    const rows = sets[period];
    if (!fromZero || reduced.matches) {
      applyBars(rows, false);
      return;
    }
    node.setAttribute('data-instant', 'true');
    applyBars(rows, true);
    raf1 = requestAnimationFrame(() => {
      raf1 = 0;
      raf2 = requestAnimationFrame(() => {
        raf2 = 0;
        node.removeAttribute('data-instant');
        applyBars(sets[period], false);
      });
    });
  }

  function syncControls() {
    node.setAttribute('data-theme', theme);
    for (const btn of node.querySelectorAll('[data-period]')) {
      btn.setAttribute('aria-pressed', String(btn.dataset.period === period));
    }
    const themeBtn = node.querySelector('.ht-theme-btn');
    if (themeBtn) {
      themeBtn.setAttribute('aria-pressed', String(theme === 'dark'));
      themeBtn.textContent = theme === 'dark' ? 'Dark' : 'Light';
    }
  }

  function setThreshold(next, fromUser = false) {
    threshold = Math.max(20, Math.min(95, Math.round(next)));
    if (thresh) {
      thresh.style.setProperty('--ht-thresh', threshold + '%');
      thresh.setAttribute('aria-valuenow', String(threshold));
      thresh.setAttribute('aria-valuetext', threshold + '%');
    }
    if (threshTag) threshTag.textContent = threshold + '%';
    if (overallEl) overallEl.textContent = threshold + '%';
    applyBars(sets[period], false);
    if (fromUser) {
      stopReplay();
      options.onThreshold?.(threshold);
      options.onChange?.({ period, threshold, theme });
    }
  }

  function setPeriod(nextPeriod, fromZero = false) {
    period = nextPeriod === 'q4' ? 'q4' : 'all';
    syncControls();
    renderBars(fromZero);
    options.onChange?.({ period, threshold, theme });
  }

  function setTheme(nextTheme) {
    theme = nextTheme === 'light' ? 'light' : 'dark';
    syncControls();
    options.onChange?.({ period, threshold, theme });
  }

  function stopReplay() {
    while (timers.length) clearTimeout(timers.pop());
    node.removeAttribute('data-playing');
  }

  function setTempo(show) {
    showTempo = !!show;
    node.style.setProperty('--ht-dur', showTempo ? '760ms' : '420ms');
    if (showTempo) node.setAttribute('data-tempo', 'show');
    else node.removeAttribute('data-tempo');
  }

  function replay() {
    if (options.onChange) return;
    stopReplay();
    if (reduced.matches) {
      theme = 'dark';
      period = 'all';
      syncControls();
      setThreshold(76, false);
      return;
    }
    node.setAttribute('data-playing', 'true');
    const s = showTempo ? 1.45 : 1;
    theme = 'dark';
    period = 'all';
    syncControls();
    threshold = 76;
    if (thresh) {
      thresh.style.setProperty('--ht-thresh', '76%');
      thresh.setAttribute('aria-valuenow', '76');
      thresh.setAttribute('aria-valuetext', '76%');
    }
    if (threshTag) threshTag.textContent = '76%';
    if (overallEl) overallEl.textContent = '76%';
    renderBars(true);
    const plan = [
      [680,  () => setThreshold(60, false)],
      [1420, () => setThreshold(85, false)],
      [2150, () => { setThreshold(76, false); setPeriod('q4', false); }],
      [3000, () => setTheme('light')],
      [3900, () => { theme = 'dark'; period = 'all'; syncControls(); setThreshold(76, false); stopReplay(); }]
    ];
    for (const [ms, fn] of plan) timers.push(setTimeout(fn, Math.round(ms * s)));
  }

  function yToPct(clientY) {
    const rect = plot?.getBoundingClientRect();
    if (!rect || !rect.height) return threshold;
    return ((rect.bottom - clientY) / rect.height) * 100;
  }

  function onPointerDown(e) {
    if (e.button !== 0 || draggingId !== null) return;
    draggingId = e.pointerId;
    thresh.setAttribute('data-dragging', 'true');
    thresh.setPointerCapture?.(e.pointerId);
    setThreshold(yToPct(e.clientY), true);
  }
  function onPointerMove(e) {
    if (draggingId !== e.pointerId) return;
    setThreshold(yToPct(e.clientY), true);
  }
  function stopDrag(e) {
    if (draggingId !== e.pointerId) return;
    draggingId = null;
    thresh.removeAttribute('data-dragging');
    if (thresh.hasPointerCapture?.(e.pointerId)) thresh.releasePointerCapture(e.pointerId);
  }
  function onSliderKey(e) {
    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') { e.preventDefault(); setThreshold(threshold + 2, true); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') { e.preventDefault(); setThreshold(threshold - 2, true); }
    else if (e.key === 'Home') { e.preventDefault(); setThreshold(20, true); }
    else if (e.key === 'End') { e.preventDefault(); setThreshold(95, true); }
  }
  function onClick(e) {
    const barBtn = e.target.closest('[data-bar-index]');
    if (barBtn && tracksEl?.contains(barBtn)) {
      const item = sets[period][Number(barBtn.dataset.barIndex)];
      if (item) setThreshold(item.pct, true);
      return;
    }
    const btn = e.target.closest('button');
    if (!btn || !node.contains(btn)) return;
    if (btn.dataset.period) { stopReplay(); setPeriod(btn.dataset.period, false); }
    else if (btn.classList.contains('ht-theme-btn')) { stopReplay(); setTheme(theme === 'dark' ? 'light' : 'dark'); }
  }
  function onBoardKey(e) {
    if (e.key === 'Escape' && node.hasAttribute('data-playing')) {
      e.preventDefault();
      stopReplay();
    }
  }
  const onReduced = () => {
    if (reduced.matches) {
      stopReplay();
      cancelIntro();
      applyBars(sets[period], false);
    }
  };

  thresh?.addEventListener('pointerdown', onPointerDown);
  thresh?.addEventListener('pointermove', onPointerMove);
  thresh?.addEventListener('pointerup', stopDrag);
  thresh?.addEventListener('pointercancel', stopDrag);
  thresh?.addEventListener('lostpointercapture', stopDrag);
  thresh?.addEventListener('keydown', onSliderKey);
  node.addEventListener('click', onClick);
  node.addEventListener('keydown', onBoardKey);
  reduced.addEventListener('change', onReduced);

  syncControls();
  setThreshold(threshold, false);

  return {
    setPeriod,
    setThreshold,
    setTheme,
    setTempo,
    replay,
    destroy() {
      stopReplay();
      cancelIntro();
      if (draggingId !== null) stopDrag({ pointerId: draggingId });
      thresh?.removeEventListener('pointerdown', onPointerDown);
      thresh?.removeEventListener('pointermove', onPointerMove);
      thresh?.removeEventListener('pointerup', stopDrag);
      thresh?.removeEventListener('pointercancel', stopDrag);
      thresh?.removeEventListener('lostpointercapture', stopDrag);
      thresh?.removeEventListener('keydown', onSliderKey);
      node.removeEventListener('click', onClick);
      node.removeEventListener('keydown', onBoardKey);
      reduced.removeEventListener('change', onReduced);
    }
  };
}
/* @end */

function mountDemo(root, params) {
  const board = root.querySelector('.ht-board');
  const tools = root.querySelector('.ht-tools');
  if (tools) tools.hidden = params.has('embed');
  const demo = mountHatchedThresholdChart(board);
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
