/* @part granularity-spline-chart */
let gscUid = 0;
function mountGranularitySplineChart(root, options = {}) {
  const wrap = root.querySelector('.gsc-wrap');
  const svg = root.querySelector('.gsc-svg');
  const tip = root.querySelector('[data-spline-tip]');
  const stDate = root.querySelector('[data-st-date]');
  const stYou = root.querySelector('[data-st-you]');
  const stSim = root.querySelector('[data-st-sim]');
  const stSimRow = root.querySelector('[data-st-sim-row]');
  const granBtn = root.querySelector('[data-gran-btn]');
  const granLbl = root.querySelector('[data-gran-label]');
  const granMenu = root.querySelector('[data-gran-menu]');
  const simToggle = root.querySelector('[data-sim-toggle]');
  const simLeg = root.querySelector('[data-sim-leg]');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const uid = 'gsc-' + (++gscUid);
  const NS = svg.namespaceURI;
  const W = 460, H = 198, padL = 32, padR = 14, padT = 16, padB = 24;
  const plotW = W - padL - padR, plotH = H - padT - padB;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  const defaultData = {
    monthly: {
      label: 'Monthly',
      labels: months.map(m => m + ' 2026'),
      you: [2.4, 3.8, 5.2, 4.1, 6.2, 5.7, 4.9, 3.6, 4.2, 5.1, 6.4, 7.6],
      sim: [2.8, 3.1, 3.5, 3.4, 3.8, 3.0, 3.4, 3.9, 4.1, 3.7, 4.3, 4.8]
    },
    weekly: {
      label: 'Weekly',
      labels: Array.from({ length: 24 }, (_, i) => `Wk ${i * 2 + 1} · ${months[Math.floor(i / 2)]}`),
      you: [2.4, 3.1, 3.9, 4.4, 5.3, 4.6, 3.8, 4.9, 6.1, 5.8, 4.8, 5.2, 4.7, 4.1, 3.6, 3.4, 4.3, 4.0, 4.7, 5.3, 5.9, 6.5, 7.0, 7.7],
      sim: [2.7, 3.0, 3.2, 3.7, 3.5, 3.3, 3.6, 3.9, 4.2, 4.6, 4.9, 4.4, 4.1, 3.8, 4.2, 4.5, 4.3, 4.0, 3.8, 4.1, 4.5, 4.7, 4.6, 4.9]
    },
    daily: {
      label: 'Daily',
      labels: Array.from({ length: 36 }, (_, i) => `${months[Math.floor(i / 3)]} ${(i % 3) * 9 + 2}`),
      you: [2.2, 2.6, 3.1, 3.5, 4.0, 3.7, 4.5, 5.3, 5.0, 4.2, 3.8, 4.6, 5.5, 6.3, 5.9, 5.1, 4.7, 5.4, 5.0, 4.4, 3.9, 3.5, 3.3, 3.8, 4.4, 4.1, 3.9, 4.6, 5.1, 5.4, 5.8, 6.4, 6.1, 6.8, 7.3, 7.8],
      sim: [2.6, 2.9, 2.8, 3.1, 3.4, 3.6, 3.4, 3.7, 3.5, 3.2, 3.5, 3.8, 4.0, 4.3, 4.5, 4.8, 4.6, 4.3, 4.0, 3.9, 4.2, 4.4, 4.1, 3.9, 4.2, 4.5, 4.2, 3.9, 4.1, 4.4, 4.6, 4.5, 4.8, 4.7, 4.9, 5.0]
    },
    quarterly: {
      label: 'Quarterly',
      labels: ['Q1 2026', 'Q2 2026', 'Q3 2026', 'Q4 2026'],
      you: [3.8, 5.3, 4.2, 6.4],
      sim: [3.1, 3.4, 3.8, 4.3]
    }
  };
  const datasets = options.data && typeof options.data === 'object' ? { ...defaultData, ...options.data } : defaultData;
  let gran = datasets[options.gran] ? options.gran : 'monthly';
  let showSimilar = options.showSimilar !== false;
  let open = false;
  let active = -1;
  let showTempo = false;
  let revealRaf = 0;
  let tipResetRaf = 0;
  let guide, dotYou, dotSim, simPath, clipRect;
  const timers = [];

  function svgEl(tag, attrs = {}) {
    const node = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
    return node;
  }

  function syncPointCounts() {
    for (const [key, data] of Object.entries(datasets)) {
      const badge = root.querySelector(`[data-pts="${key}"]`);
      if (badge) badge.textContent = `${data.you.length} pts`;
    }
  }

  let ticks;
  function yAt(value) {
    const min = ticks[0], max = ticks.at(-1);
    return padT + (max - value) / (max - min) * plotH;
  }

  function smooth(vals) {
    const xAt = i => padL + (i / Math.max(1, vals.length - 1)) * plotW;
    return vals.reduce((acc, v, i) => {
      const x = xAt(i), y = yAt(v);
      if (i === 0) return `M ${x.toFixed(1)} ${y.toFixed(1)}`;
      const px = xAt(i - 1), py = yAt(vals[i - 1]), cx = (px + x) / 2;
      return `${acc} C ${cx.toFixed(1)} ${py.toFixed(1)}, ${cx.toFixed(1)} ${y.toFixed(1)}, ${x.toFixed(1)} ${y.toFixed(1)}`;
    }, '');
  }

  function stopReveal() {
    if (revealRaf) { cancelAnimationFrame(revealRaf); revealRaf = 0; }
  }

  function animateReveal() {
    stopReveal();
    if (!clipRect) return;
    if (reduced.matches) {
      clipRect.setAttribute('width', String(W));
      return;
    }
    const dur = showTempo ? 900 : 500;
    const t0 = performance.now();
    clipRect.setAttribute('width', '0');
    function step(now) {
      const p = Math.max(0, Math.min(1, (now - t0) / dur));
      const ease = 1 - Math.pow(1 - p, 3);
      clipRect.setAttribute('width', (W * ease).toFixed(1));
      if (p < 1) revealRaf = requestAnimationFrame(step);
      else revealRaf = 0;
    }
    revealRaf = requestAnimationFrame(step);
  }

  function syncSimilarVisibility() {
    if (simLeg) simLeg.style.opacity = showSimilar ? '1' : '0.32';
    if (simPath) simPath.style.opacity = showSimilar ? '1' : '0';
    if (simToggle) simToggle.checked = showSimilar;
    if (dotSim) dotSim.setAttribute('visibility', active >= 0 && showSimilar ? 'visible' : 'hidden');
    if (stSimRow) stSimRow.hidden = !showSimilar;
  }

  function render(animate = false) {
    if (!svg) return;
    stopReveal();
    const data = datasets[gran];
    const n = data.you.length;
    const xAt = i => padL + (i / Math.max(1, n - 1)) * plotW;
    const values = [...data.you, ...data.sim];
    const min = Math.min(0, ...values), max = Math.max(0, ...values);
    const interval = (max - min || 1) / 4;
    const unit = 10 ** Math.floor(Math.log10(interval));
    const step = Math.ceil(interval / unit) * unit;
    ticks = Array.from({ length: 5 }, (_, i) => Number((min + step * i).toPrecision(12)));
    if (granLbl) granLbl.textContent = data.label;
    wrap?.setAttribute('aria-valuemax', String(n));
    svg.replaceChildren();

    const defs = svgEl('defs');
    const grad = svgEl('linearGradient', { id: `${uid}-cf`, x1: '0', y1: '0', x2: '0', y2: '1' });
    grad.append(
      svgEl('stop', { offset: '0%', 'stop-color': '#e85d35', 'stop-opacity': '0.22' }),
      svgEl('stop', { offset: '100%', 'stop-color': '#e85d35', 'stop-opacity': '0.01' })
    );
    const clip = svgEl('clipPath', { id: `${uid}-cl` });
    clipRect = svgEl('rect', { x: '0', y: '0', width: animate && !reduced.matches ? '0' : String(W), height: String(H) });
    clip.append(clipRect);
    defs.append(grad, clip);
    svg.append(defs);

    for (const tick of ticks) {
      const y = yAt(tick);
      svg.append(svgEl('line', { x1: String(padL), x2: String(W - padR), y1: y.toFixed(1), y2: y.toFixed(1), stroke: '#f0f2f5', 'stroke-width': '1' }));
      const t = svgEl('text', { x: String(padL - 7), y: (y + 3).toFixed(1), 'text-anchor': 'end', fill: '#9ca3af', 'font-size': '9.2' });
      t.textContent = tick + '%';
      svg.append(t);
    }

    const count = Math.min(n, data.labels.some(s => String(s).length > 8) ? 3 : 5);
    for (let k = 0; k < count; k++) {
      const idx = Math.round(k * (n - 1) / Math.max(1, count - 1));
      const lbl = data.labels[idx];
      const x = xAt(idx);
      const anchor = idx === 0 ? 'start' : idx === n - 1 ? 'end' : 'middle';
      const t = svgEl('text', { x: x.toFixed(1), y: String(H - 6), 'text-anchor': anchor, fill: '#9ca3af', 'font-size': '9.2' });
      t.textContent = lbl;
      svg.append(t);
    }

    const g = svgEl('g', { 'clip-path': `url(#${uid}-cl)` });
    const youD = smooth(data.you);
    g.append(svgEl('path', {
      d: `${youD} L ${xAt(n - 1).toFixed(1)} ${(padT + plotH).toFixed(1)} L ${xAt(0).toFixed(1)} ${(padT + plotH).toFixed(1)} Z`,
      fill: `url(#${uid}-cf)`
    }));
    simPath = svgEl('path', {
      class: 'gsc-sim-line', d: smooth(data.sim), fill: 'none', stroke: '#cbd5e1',
      'stroke-width': '1.7', 'stroke-linecap': 'round'
    });
    simPath.style.opacity = showSimilar ? '1' : '0';
    g.append(
      simPath,
      svgEl('path', { d: youD, fill: 'none', stroke: '#e85d35', 'stroke-width': '2.3', 'stroke-linecap': 'round' })
    );
    svg.append(g);

    guide = svgEl('line', { x1: '0', x2: '0', y1: String(padT), y2: String(padT + plotH), stroke: '#e85d35', 'stroke-width': '1.2', 'stroke-dasharray': '3 3', opacity: '0.78', visibility: 'hidden' });
    dotSim = svgEl('circle', { r: '3.6', fill: '#ffffff', stroke: '#94a3b8', 'stroke-width': '1.9', visibility: 'hidden' });
    dotYou = svgEl('circle', { r: '4.6', fill: '#ffffff', stroke: '#e85d35', 'stroke-width': '2.3', visibility: 'hidden' });
    svg.append(guide, dotSim, dotYou);

    if (animate) animateReveal();
    if (active >= n) active = n - 1;
    syncSimilarVisibility();
    syncCursor();
  }

  function syncCursor() {
    const data = datasets[gran];
    if (active < 0) {
      guide?.setAttribute('visibility', 'hidden');
      dotYou?.setAttribute('visibility', 'hidden');
      dotSim?.setAttribute('visibility', 'hidden');
      if (tip) tip.hidden = true;
      return;
    }
    const n = data.you.length;
    const x = padL + (active / Math.max(1, n - 1)) * plotW;
    const yYou = yAt(data.you[active]);
    const ySim = yAt(data.sim[active]);
    guide?.setAttribute('x1', x.toFixed(1));
    guide?.setAttribute('x2', x.toFixed(1));
    guide?.setAttribute('visibility', 'visible');
    dotYou?.setAttribute('cx', x.toFixed(1));
    dotYou?.setAttribute('cy', yYou.toFixed(1));
    dotYou?.setAttribute('visibility', 'visible');
    dotSim?.setAttribute('cx', x.toFixed(1));
    dotSim?.setAttribute('cy', ySim.toFixed(1));
    dotSim?.setAttribute('visibility', showSimilar ? 'visible' : 'hidden');

    if (tip && wrap) {
      if (stDate) stDate.textContent = data.labels[active];
      if (stYou) stYou.textContent = data.you[active].toFixed(1) + '%';
      if (stSim) stSim.textContent = data.sim[active].toFixed(1) + '%';
      if (stSimRow) stSimRow.hidden = !showSimilar;
      const wasHidden = tip.hidden;
      if (wasHidden) {
        if (tipResetRaf) { cancelAnimationFrame(tipResetRaf); tipResetRaf = 0; }
        tip.style.transition = 'none';
        tip.hidden = false;
      }
      const rect = wrap.getBoundingClientRect();
      const tipW = tip.offsetWidth || 124;
      const px = (x / W) * rect.width;
      const left = px + tipW + 14 > rect.width
        ? Math.max(4, px - tipW - 10)
        : Math.min(Math.max(4, rect.width - tipW - 4), px + 10);
      tip.style.transform = `translate3d(${left.toFixed(1)}px, 0, 0)`;
      if (wasHidden) {
        void tip.offsetWidth;
        tipResetRaf = requestAnimationFrame(() => { tip.style.transition = ''; tipResetRaf = 0; });
      }
      wrap.setAttribute('aria-valuenow', String(active + 1));
      wrap.setAttribute('aria-valuetext', `${data.labels[active]}: Your Business ${data.you[active].toFixed(1)}%${showSimilar ? ', Similar ' + data.sim[active].toFixed(1) + '%' : ''}`);
    }
  }

  function stopReplay() {
    while (timers.length) clearTimeout(timers.pop());
    root.removeAttribute('data-playing');
  }

  function setMenu(next, moveFocus = false) {
    open = !!next;
    if (granMenu) granMenu.hidden = !open;
    granBtn?.setAttribute('aria-expanded', String(open));
    if (open && moveFocus) {
      const target = granMenu?.querySelector('[aria-checked="true"]') || granMenu?.querySelector('[data-g]');
      target?.focus();
    }
  }

  function setGranularity(next, animate = true, fromUser = false) {
    gran = datasets[next] ? next : 'monthly';
    for (const b of root.querySelectorAll('[data-g]')) {
      b.setAttribute('aria-checked', String(b.dataset.g === gran));
    }
    render(animate);
    if (fromUser) options.onChange?.({ gran, showSimilar });
  }

  function setSimilar(next, fromUser = false) {
    showSimilar = !!next;
    syncSimilarVisibility();
    if (fromUser) options.onChange?.({ gran, showSimilar });
  }

  function setIndex(idx, fromUser = false) {
    const n = datasets[gran].you.length;
    const next = idx < 0 ? -1 : Math.max(0, Math.min(n - 1, idx));
    if (next === active) return;
    active = next;
    syncCursor();
    if (fromUser) options.onScrub?.(active);
  }

  function onClick(e) {
    const gBtn = e.target.closest('[data-g]');
    if (gBtn && root.contains(gBtn)) {
      stopReplay();
      setGranularity(gBtn.dataset.g, true, true);
      setMenu(false);
      granBtn?.focus();
      return;
    }
    if (e.target.closest('[data-gran-btn]')) {
      stopReplay();
      setMenu(!open);
      return;
    }
    if (open && !e.target.closest('.gsc-pop-wrap')) setMenu(false);
  }

  function onSimChange() {
    stopReplay();
    setSimilar(!!simToggle.checked, true);
  }

  function onPointer(e) {
    stopReplay();
    const rect = wrap.getBoundingClientRect();
    if (!rect.width) return;
    const n = datasets[gran].you.length;
    const frac = Math.max(0, Math.min(1, ((e.clientX - rect.left) / rect.width - padL / W) / (plotW / W)));
    setIndex(Math.round(frac * (n - 1)), true);
  }

  function onLeave() { setIndex(-1, false); }

  function onKey(e) {
    if (e.target === granBtn && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault();
      stopReplay();
      setMenu(true, true);
      return;
    }
    if (open && granMenu?.contains(e.target)) {
      const items = [...granMenu.querySelectorAll('[data-g], [data-sim-toggle]')];
      const idx = items.indexOf(document.activeElement);
      if (e.key === 'ArrowDown') { e.preventDefault(); items[(idx + 1) % items.length]?.focus(); return; }
      if (e.key === 'ArrowUp') { e.preventDefault(); items[(idx - 1 + items.length) % items.length]?.focus(); return; }
      if (e.key === 'Home') { e.preventDefault(); items[0]?.focus(); return; }
      if (e.key === 'End') { e.preventDefault(); items[items.length - 1]?.focus(); return; }
      if (e.key === 'Escape') { e.preventDefault(); setMenu(false); granBtn?.focus(); return; }
    }
    if (e.key === 'Escape') {
      if (open) { e.preventDefault(); setMenu(false); granBtn?.focus(); return; }
      if (root.hasAttribute('data-playing')) { e.preventDefault(); stopReplay(); return; }
    }
    if (!wrap.contains(e.target)) return;
    const n = datasets[gran].you.length;
    if (e.key === 'ArrowRight') { e.preventDefault(); stopReplay(); setIndex(active < 0 ? 0 : Math.min(n - 1, active + 1), true); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); stopReplay(); setIndex(active < 0 ? n - 1 : Math.max(0, active - 1), true); }
    else if (e.key === 'Home') { e.preventDefault(); stopReplay(); setIndex(0, true); }
    else if (e.key === 'End') { e.preventDefault(); stopReplay(); setIndex(n - 1, true); }
    else if (e.key === 'Escape' && active >= 0) { e.preventDefault(); setIndex(-1, true); }
  }

  function onDocPointer(e) { if (open && !root.contains(e.target)) setMenu(false); }

  function setTempo(show) {
    showTempo = !!show;
    root.style.setProperty('--gsc-dur', showTempo ? '820ms' : '460ms');
    if (showTempo) root.setAttribute('data-tempo', 'show');
    else root.removeAttribute('data-tempo');
  }

  function replay() {
    stopReplay();
    setMenu(false);
    if (reduced.matches) {
      setSimilar(true, false);
      setGranularity('weekly', false, false);
      setIndex(10, false);
      return;
    }
    root.setAttribute('data-playing', 'true');
    const s = showTempo ? 1.5 : 1;
    setSimilar(true, false);
    setIndex(-1, false);
    setGranularity('monthly', true, false);
    const plan = [
      [740,  () => setMenu(true)],
      [1420, () => { setMenu(false); setGranularity('weekly', true, false); }],
      [2180, () => setIndex(10, false)],
      [2920, () => setSimilar(false, false)],
      [3620, () => setSimilar(true, false)],
      [4320, () => { setIndex(-1, false); setGranularity('monthly', true, false); stopReplay(); }]
    ];
    for (const [ms, fn] of plan) timers.push(setTimeout(fn, Math.round(ms * s)));
  }

  const onReduced = () => { if (reduced.matches) { stopReplay(); stopReveal(); clipRect?.setAttribute('width', String(W)); } };
  root.addEventListener('click', onClick);
  root.addEventListener('keydown', onKey);
  simToggle?.addEventListener('change', onSimChange);
  wrap?.addEventListener('pointermove', onPointer);
  wrap?.addEventListener('pointerdown', onPointer);
  wrap?.addEventListener('pointerleave', onLeave);
  wrap?.addEventListener('pointercancel', onLeave);
  document.addEventListener('pointerdown', onDocPointer);
  reduced.addEventListener('change', onReduced);
  syncPointCounts();
  render(false);

  return {
    setGranularity: (next, animate = true) => setGranularity(next, animate, false),
    setSimilar: next => setSimilar(next, false),
    setIndex,
    setTempo,
    replay,
    dismiss: () => setMenu(false),
    destroy() {
      stopReplay();
      stopReveal();
      if (tipResetRaf) cancelAnimationFrame(tipResetRaf);
      root.removeEventListener('click', onClick);
      root.removeEventListener('keydown', onKey);
      simToggle?.removeEventListener('change', onSimChange);
      wrap?.removeEventListener('pointermove', onPointer);
      wrap?.removeEventListener('pointerdown', onPointer);
      wrap?.removeEventListener('pointerleave', onLeave);
      wrap?.removeEventListener('pointercancel', onLeave);
      document.removeEventListener('pointerdown', onDocPointer);
      reduced.removeEventListener('change', onReduced);
    }
  };
}
/* @end */

function mountDemo(root, params) {
  const card = root.querySelector('.gsc-card');
  const tools = root.querySelector('.gsc-tools');
  if (tools) tools.hidden = params.has('embed');
  const demo = mountGranularitySplineChart(card);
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
