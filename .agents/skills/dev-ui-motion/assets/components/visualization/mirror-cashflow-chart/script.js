/* @part mirror-cashflow-chart */
function mountMirrorCashflowChart(root, options = {}) {
  const wrap = root.querySelector('.mcc-wrap');
  const svg = root.querySelector('.mcc-svg');
  const tip = root.querySelector('[data-cash-tip]');
  const cfDate = root.querySelector('[data-cf-date]');
  const cfNet = root.querySelector('[data-cf-net]');
  const cfIn = root.querySelector('[data-cf-in]');
  const cfOut = root.querySelector('[data-cf-out]');
  const netBadge = root.querySelector('[data-net-badge]');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const NS = svg.namespaceURI;
  const W = 476, H = 198, padL = 40, padR = 12, padT = 16, padB = 24;
  const plotW = W - padL - padR;
  const midY = padT + (H - padT - padB) / 2;
  const halfH = (H - padT - padB) / 2 - 4;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  const defaultData = {
    daily: [
      { date: 'Jan 12', inflow: 6.4, outflow: 4.8 },
      { date: 'Jan 24', inflow: 5.2, outflow: 6.1 },
      { date: 'Feb 6',  inflow: 8.6, outflow: 5.4 },
      { date: 'Feb 19', inflow: 7.8, outflow: 6.2 },
      { date: 'Mar 4',  inflow: 9.4, outflow: 5.1 },
      { date: 'Mar 18', inflow: 4.9, outflow: 6.5 },
      { date: 'Apr 2',  inflow: 10.6, outflow: 6.8 },
      { date: 'Apr 15', inflow: 8.2, outflow: 7.1 },
      { date: 'Apr 28', inflow: 5.6, outflow: 7.4 },
      { date: 'May 11', inflow: 9.8, outflow: 5.9 },
      { date: 'May 24', inflow: 11.4, outflow: 6.3 },
      { date: 'Jun 7',  inflow: 7.6, outflow: 8.2 },
      { date: 'Jun 20', inflow: 8.9, outflow: 5.5 },
      { date: 'Jul 4',  inflow: 6.8, outflow: 4.9 },
      { date: 'Jul 18', inflow: 10.2, outflow: 6.1 },
      { date: 'Aug 1',  inflow: 5.4, outflow: 6.8 },
      { date: 'Aug 15', inflow: 9.1, outflow: 5.3 },
      { date: 'Sep 1',  inflow: 11.8, outflow: 7.0 },
      { date: 'Sep 16', inflow: 7.9, outflow: 8.5 },
      { date: 'Oct 2',  inflow: 10.4, outflow: 6.2 },
      { date: 'Oct 18', inflow: 12.6, outflow: 7.4 },
      { date: 'Nov 3',  inflow: 9.5, outflow: 6.1 },
      { date: 'Nov 17', inflow: 11.9, outflow: 6.8 },
      { date: 'Nov 29', inflow: 13.1, outflow: 7.2 }
    ],
    weekly: [
      { date: 'Wk 2 · Jan',  inflow: 11.6, outflow: 10.9 },
      { date: 'Wk 6 · Feb',  inflow: 16.4, outflow: 11.6 },
      { date: 'Wk 10 · Mar', inflow: 14.3, outflow: 11.6 },
      { date: 'Wk 14 · Apr', inflow: 15.8, outflow: 13.9 },
      { date: 'Wk 18 · May', inflow: 12.4, outflow: 14.2 },
      { date: 'Wk 22 · Jun', inflow: 16.5, outflow: 13.7 },
      { date: 'Wk 26 · Jul', inflow: 17.0, outflow: 11.0 },
      { date: 'Wk 30 · Aug', inflow: 11.9, outflow: 13.1 },
      { date: 'Wk 34 · Sep', inflow: 15.9, outflow: 12.4 },
      { date: 'Wk 38 · Oct', inflow: 17.4, outflow: 11.8 },
      { date: 'Wk 42 · Nov', inflow: 14.8, outflow: 10.5 },
      { date: 'Wk 46 · Dec', inflow: 17.8, outflow: 11.2 }
    ]
  };
  const datasets = options.data && typeof options.data === 'object' ? { ...defaultData, ...options.data } : defaultData;
  const maxPool = Math.max(...Object.values(datasets).map(list => list.length));
  let mode = datasets[options.mode] ? options.mode : Object.keys(datasets)[0];
  let active = -1;
  let showTempo = false;
  let morphRaf = 0;
  let tipResetRaf = 0;
  let topLbl, botLbl, guide, xAxisGroup;
  const pool = [];
  let curStates = [];
  const timers = [];

  function svgEl(tag, attrs = {}) {
    const node = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
    return node;
  }

  function formatNet(val) {
    const abs = Math.abs(val).toFixed(1);
    if (val > 0.04) return `+$${abs}K`;
    if (val < -0.04) return `-$${abs}K`;
    return '$0.0K';
  }

  function signOf(val) {
    return val > 0.04 ? 'pos' : (val < -0.04 ? 'neg' : 'flat');
  }

  function computeLayout(rows) {
    const peak = Math.max(10, ...rows.map(r => Math.max(r.inflow, r.outflow)));
    const maxV = Math.ceil(peak / 2) * 2;
    const step = plotW / rows.length;
    const barW = Math.max(6, Math.min(18, step * 0.56));
    const states = Array.from({ length: maxPool }, (_, i) => {
      if (i < rows.length) {
        const cx = padL + (i + 0.5) * step;
        const inH = Math.max(3, (rows[i].inflow / maxV) * halfH);
        const outH = Math.max(3, (rows[i].outflow / maxV) * halfH);
        return { cx, w: barW, inH, outH, active: true };
      }
      return { cx: padL + plotW, w: 0, inH: 0, outH: 0, active: false };
    });
    return { maxV, states };
  }

  function paintPool(states) {
    states.forEach((st, i) => {
      const node = pool[i];
      if (!node) return;
      const x = st.cx - st.w / 2;
      const rx = Math.min(st.w / 2, 5);
      node.rIn.setAttribute('x', x.toFixed(1));
      node.rIn.setAttribute('y', (midY - st.inH - 1.5).toFixed(1));
      node.rIn.setAttribute('width', Math.max(0, st.w).toFixed(1));
      node.rIn.setAttribute('height', Math.max(0, st.inH).toFixed(1));
      node.rIn.setAttribute('rx', rx.toFixed(1));
      node.rIn.setAttribute('visibility', st.w > 0.3 && st.inH > 0.2 ? 'visible' : 'hidden');

      node.rOut.setAttribute('x', x.toFixed(1));
      node.rOut.setAttribute('y', (midY + 1.5).toFixed(1));
      node.rOut.setAttribute('width', Math.max(0, st.w).toFixed(1));
      node.rOut.setAttribute('height', Math.max(0, st.outH).toFixed(1));
      node.rOut.setAttribute('rx', rx.toFixed(1));
      node.rOut.setAttribute('visibility', st.w > 0.3 && st.outH > 0.2 ? 'visible' : 'hidden');
    });
  }

  function buildSvg() {
    if (!svg) return;
    svg.replaceChildren();
    pool.length = 0;

    svg.append(
      svgEl('line', { x1: String(padL), x2: String(W - padR), y1: String(padT + 4), y2: String(padT + 4), stroke: '#f0f2f5', 'stroke-width': '1' }),
      svgEl('line', { x1: String(padL), x2: String(W - padR), y1: midY.toFixed(1), y2: midY.toFixed(1), stroke: '#cbd5e1', 'stroke-width': '1.1' }),
      svgEl('line', { x1: String(padL), x2: String(W - padR), y1: String(H - padB - 4), y2: String(H - padB - 4), stroke: '#f0f2f5', 'stroke-width': '1' })
    );

    topLbl = svgEl('text', { x: String(padL - 7), y: String(padT + 7), 'text-anchor': 'end', fill: '#9ca3af', 'font-size': '9.2' });
    const zeroLbl = svgEl('text', { x: String(padL - 7), y: (midY + 3).toFixed(1), 'text-anchor': 'end', fill: '#6b7280', 'font-size': '9.2', 'font-weight': '600' });
    zeroLbl.textContent = '0';
    botLbl = svgEl('text', { x: String(padL - 7), y: String(H - padB - 1), 'text-anchor': 'end', fill: '#9ca3af', 'font-size': '9.2' });
    svg.append(topLbl, zeroLbl, botLbl);

    xAxisGroup = svgEl('g');
    svg.append(xAxisGroup);

    const barsGroup = svgEl('g');
    for (let i = 0; i < maxPool; i++) {
      const rIn = svgEl('rect', { class: 'mcc-bar', fill: '#e85d35', visibility: 'hidden' });
      const rOut = svgEl('rect', { class: 'mcc-bar', fill: '#3b6fd8', visibility: 'hidden' });
      barsGroup.append(rIn, rOut);
      pool.push({ rIn, rOut });
    }
    svg.append(barsGroup);

    guide = svgEl('line', { x1: '0', x2: '0', y1: String(padT), y2: String(H - padB), stroke: '#94a3b8', 'stroke-width': '1.1', 'stroke-dasharray': '3 3', visibility: 'hidden' });
    svg.append(guide);
  }

  function renderXAxis() {
    if (!xAxisGroup) return;
    xAxisGroup.replaceChildren();
    const ticks = [[0, 'Jan'], [2, 'Mar'], [4, 'May'], [6, 'Jul'], [8, 'Sep'], [10, 'Nov']];
    for (const [idx, m] of ticks) {
      const x = padL + (idx / 10) * plotW;
      const anchor = idx === 0 ? 'start' : (idx === 10 ? 'end' : 'middle');
      const t = svgEl('text', { x: x.toFixed(1), y: String(H - 5), 'text-anchor': anchor, fill: '#9ca3af', 'font-size': '9.2' });
      t.textContent = m;
      xAxisGroup.append(t);
    }
  }

  function updateHeaderNet() {
    if (!netBadge) return;
    const rows = datasets[mode];
    if (active >= 0 && rows[active]) {
      const net = rows[active].inflow - rows[active].outflow;
      netBadge.textContent = `Net ${formatNet(net)}`;
      netBadge.setAttribute('data-sign', signOf(net));
    } else {
      const sumIn = rows.reduce((s, r) => s + r.inflow, 0);
      const sumOut = rows.reduce((s, r) => s + r.outflow, 0);
      const avgNet = (sumIn - sumOut) / Math.max(1, rows.length);
      netBadge.textContent = `Avg Net ${formatNet(avgNet)}`;
      netBadge.setAttribute('data-sign', signOf(avgNet));
    }
  }

  function applyMode(animate = true, fromZero = false) {
    const rows = datasets[mode];
    const { maxV, states: targetStates } = computeLayout(rows);
    if (topLbl) topLbl.textContent = `+${maxV}K`;
    if (botLbl) botLbl.textContent = `-${maxV}K`;
    wrap?.setAttribute('aria-valuemax', String(rows.length));
    renderXAxis();
    if (active >= rows.length) active = -1;

    if (morphRaf) { cancelAnimationFrame(morphRaf); morphRaf = 0; }
    if (!animate || reduced.matches || curStates.length !== maxPool) {
      if (fromZero && animate && !reduced.matches) {
        curStates = targetStates.map(st => ({ ...st, inH: 0, outH: 0 }));
      } else {
        curStates = targetStates.map(st => ({ ...st }));
        paintPool(curStates);
        syncCursor();
        return;
      }
    } else if (fromZero) {
      curStates = targetStates.map(st => ({ ...st, inH: 0, outH: 0 }));
    }

    const startStates = curStates.map(st => ({ ...st }));
    const t0 = performance.now();
    const dur = showTempo ? 820 : 440;
    function step(now) {
      const p = Math.max(0, Math.min(1, (now - t0) / dur));
      const e = 1 - Math.pow(1 - p, 3);
      curStates = targetStates.map((dst, i) => {
        const src = startStates[i];
        return {
          cx: src.cx + (dst.cx - src.cx) * e,
          w: src.w + (dst.w - src.w) * e,
          inH: src.inH + (dst.inH - src.inH) * e,
          outH: src.outH + (dst.outH - src.outH) * e,
          active: dst.active
        };
      });
      paintPool(curStates);
      if (p < 1) morphRaf = requestAnimationFrame(step);
      else morphRaf = 0;
    }
    morphRaf = requestAnimationFrame(step);
    syncCursor();
  }

  function syncCursor() {
    const rows = datasets[mode];
    pool.forEach((node, i) => {
      const op = active < 0 || active === i ? '1' : '0.24';
      node.rIn.setAttribute('opacity', op);
      node.rOut.setAttribute('opacity', op);
    });
    updateHeaderNet();

    if (active < 0 || !rows[active]) {
      guide?.setAttribute('visibility', 'hidden');
      if (tip) tip.hidden = true;
      return;
    }
    const item = rows[active];
    const net = item.inflow - item.outflow;
    const step = plotW / rows.length;
    const cx = padL + (active + 0.5) * step;
    guide?.setAttribute('x1', cx.toFixed(1));
    guide?.setAttribute('x2', cx.toFixed(1));
    guide?.setAttribute('visibility', 'visible');

    if (tip && wrap) {
      if (cfDate) cfDate.textContent = item.date;
      if (cfIn) cfIn.textContent = `$${item.inflow.toFixed(1)}K`;
      if (cfOut) cfOut.textContent = `$${item.outflow.toFixed(1)}K`;
      if (cfNet) {
        cfNet.textContent = formatNet(net);
        cfNet.setAttribute('data-sign', signOf(net));
      }
      const wasHidden = tip.hidden;
      if (wasHidden) {
        if (tipResetRaf) { cancelAnimationFrame(tipResetRaf); tipResetRaf = 0; }
        tip.style.transition = 'none';
        tip.hidden = false;
      }
      const rect = wrap.getBoundingClientRect();
      const tipW = tip.offsetWidth || 130;
      const px = (cx / W) * rect.width;
      const left = px + tipW + 14 > rect.width
        ? Math.max(4, px - tipW - 10)
        : Math.min(Math.max(4, rect.width - tipW - 4), px + 10);
      tip.style.transform = `translate3d(${left.toFixed(1)}px, 0, 0)`;
      if (wasHidden) {
        void tip.offsetWidth;
        tipResetRaf = requestAnimationFrame(() => { tip.style.transition = ''; tipResetRaf = 0; });
      }
      wrap.setAttribute('aria-valuenow', String(active + 1));
      wrap.setAttribute('aria-valuetext', `${item.date}: Inflow $${item.inflow.toFixed(1)}K, Outflow $${item.outflow.toFixed(1)}K, Net ${formatNet(net)}`);
    }
  }

  function stopReplay() {
    while (timers.length) clearTimeout(timers.pop());
    root.removeAttribute('data-playing');
  }

  function setMode(next, animate = true, fromUser = false) {
    mode = datasets[next] ? next : Object.keys(datasets)[0];
    for (const b of root.querySelectorAll('[data-cf]')) {
      b.setAttribute('aria-pressed', String(b.dataset.cf === mode));
    }
    applyMode(animate, false);
    if (fromUser) options.onChange?.(mode);
  }

  function setIndex(idx, fromUser = false) {
    const n = datasets[mode].length;
    const next = idx < 0 ? -1 : Math.max(0, Math.min(n - 1, idx));
    if (next === active) return;
    active = next;
    syncCursor();
    if (fromUser) options.onScrub?.(active);
  }

  function onClick(e) {
    const btn = e.target.closest('[data-cf]');
    if (!btn || !root.contains(btn)) return;
    stopReplay();
    setMode(btn.dataset.cf, true, true);
  }

  function onPointer(e) {
    stopReplay();
    const rect = wrap.getBoundingClientRect();
    if (!rect.width) return;
    const n = datasets[mode].length;
    const frac = Math.max(0, Math.min(0.999, ((e.clientX - rect.left) / rect.width - padL / W) / (plotW / W)));
    setIndex(Math.floor(frac * n), true);
  }

  function onLeave() { setIndex(-1, false); }

  function onKey(e) {
    if (e.key === 'Escape' && root.hasAttribute('data-playing')) {
      e.preventDefault();
      stopReplay();
      return;
    }
    if (!wrap.contains(e.target)) return;
    const n = datasets[mode].length;
    if (e.key === 'ArrowRight') { e.preventDefault(); stopReplay(); setIndex(active < 0 ? 0 : Math.min(n - 1, active + 1), true); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); stopReplay(); setIndex(active < 0 ? n - 1 : Math.max(0, active - 1), true); }
    else if (e.key === 'Home') { e.preventDefault(); stopReplay(); setIndex(0, true); }
    else if (e.key === 'End') { e.preventDefault(); stopReplay(); setIndex(n - 1, true); }
    else if (e.key === 'Escape' && active >= 0) { e.preventDefault(); setIndex(-1, true); }
  }

  function setTempo(show) {
    showTempo = !!show;
    root.style.setProperty('--mcc-dur', showTempo ? '820ms' : '460ms');
    if (showTempo) root.setAttribute('data-tempo', 'show');
    else root.removeAttribute('data-tempo');
  }

  function replay() {
    stopReplay();
    if (reduced.matches) {
      setMode('daily', false, false);
      setIndex(10, false);
      return;
    }
    root.setAttribute('data-playing', 'true');
    const s = showTempo ? 1.5 : 1;
    setIndex(-1, false);
    mode = 'daily';
    for (const b of root.querySelectorAll('[data-cf]')) {
      b.setAttribute('aria-pressed', String(b.dataset.cf === mode));
    }
    applyMode(true, true);
    const plan = [
      [740,  () => setIndex(10, false)],
      [1480, () => setIndex(8, false)],
      [2260, () => { setIndex(-1, false); setMode('weekly', true, false); }],
      [3080, () => setIndex(4, false)],
      [3820, () => setIndex(9, false)],
      [4580, () => { setIndex(-1, false); setMode('daily', true, false); stopReplay(); }]
    ];
    for (const [ms, fn] of plan) timers.push(setTimeout(fn, Math.round(ms * s)));
  }

  const onReduced = () => { if (reduced.matches) stopReplay(); };
  root.addEventListener('click', onClick);
  root.addEventListener('keydown', onKey);
  wrap?.addEventListener('pointermove', onPointer);
  wrap?.addEventListener('pointerdown', onPointer);
  wrap?.addEventListener('pointerleave', onLeave);
  wrap?.addEventListener('pointercancel', onLeave);
  reduced.addEventListener('change', onReduced);
  buildSvg();
  applyMode(true, true);

  return {
    setMode: (next, animate = true) => setMode(next, animate, false),
    setIndex,
    setTempo,
    replay,
    destroy() {
      stopReplay();
      if (morphRaf) cancelAnimationFrame(morphRaf);
      if (tipResetRaf) cancelAnimationFrame(tipResetRaf);
      root.removeEventListener('click', onClick);
      root.removeEventListener('keydown', onKey);
      wrap?.removeEventListener('pointermove', onPointer);
      wrap?.removeEventListener('pointerdown', onPointer);
      wrap?.removeEventListener('pointerleave', onLeave);
      wrap?.removeEventListener('pointercancel', onLeave);
      reduced.removeEventListener('change', onReduced);
    }
  };
}
/* @end */

function mountDemo(root, params) {
  const card = root.querySelector('.mcc-card');
  const tools = root.querySelector('.mcc-tools');
  if (tools) tools.hidden = params.has('embed');
  const demo = mountMirrorCashflowChart(card);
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
