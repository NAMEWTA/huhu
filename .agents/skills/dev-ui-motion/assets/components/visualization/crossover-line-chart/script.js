/* @part crossover-line-chart */
let clcUid = 0;
function mountCrossoverLineChart(root, options = {}) {
  const wrap = root.querySelector('.clc-wrap');
  const svg = root.querySelector('.clc-svg');
  const tip = root.querySelector('[data-line-tip]');
  const tipWeek = root.querySelector('[data-tip-week]');
  const tipList = root.querySelector('[data-tip-list]');
  const milestone = root.querySelector('[data-milestone]');
  const legendEl = root.querySelector('[data-legend]');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const uid = 'clc-' + (++clcUid);
  const NS = svg.namespaceURI;
  const W = 476, H = 194, padL = 32, padR = 82, padT = 16, padB = 24;
  const plotW = W - padL - padR, plotH = H - padT - padB;
  const defaultWeeks = ['Sep 8', 'Sep 15', 'Sep 22', 'Sep 29', 'Oct 6', 'Oct 13', 'Oct 20', 'Oct 27', 'Nov 3', 'Nov 10', 'Nov 17', 'Nov 24'];

  const defaultData = {
    google: {
      milestone: 'You passed Bridge Street',
      rivalId: 'r2',
      weeks: defaultWeeks,
      series: [
        { id: 'r1', name: 'Rosewell', color: '#6b7280', width: 1.6, vals: [31, 32, 33, 33, 33, 33, 33, 33, 32, 31, 30, 30] },
        { id: 'r2', name: 'Bridge Street', color: '#9ca3af', width: 1.6, vals: [25, 25, 24, 24, 24, 23, 22, 22, 21, 20, 19, 19] },
        { id: 'you', name: 'You', color: '#171a20', width: 2.5, vals: [15, 14, 14, 13, 12, 12, 14, 16, 19, 21, 24, 26] },
        { id: 'r3', name: 'Tidewater', color: '#c4cbd6', width: 1.5, vals: [11, 11, 12, 12, 12, 12, 12, 12, 13, 13, 12, 12] }
      ]
    },
    ai: {
      milestone: 'You passed Tidewater in AI',
      rivalId: 'r3',
      weeks: defaultWeeks,
      series: [
        { id: 'r1', name: 'Rosewell', color: '#6b7280', width: 1.6, vals: [36, 36, 35, 34, 34, 33, 32, 31, 31, 30, 29, 29] },
        { id: 'you', name: 'You', color: '#171a20', width: 2.5, vals: [9, 10, 11, 12, 13, 15, 18, 21, 24, 27, 29, 31] },
        { id: 'r2', name: 'Bridge Street', color: '#9ca3af', width: 1.6, vals: [21, 21, 20, 20, 19, 19, 18, 18, 17, 17, 16, 16] },
        { id: 'r3', name: 'Tidewater', color: '#c4cbd6', width: 1.5, vals: [16, 16, 17, 17, 17, 17, 16, 15, 15, 14, 14, 13] }
      ]
    }
  };
  const datasets = options.data && typeof options.data === 'object' ? { ...defaultData, ...options.data } : defaultData;
  let ch = datasets[options.ch] ? options.ch : Object.keys(datasets)[0];
  let active = -1;
  let isolated = '';
  let showTempo = false;
  let revealRaf = 0;
  let tipResetRaf = 0;
  let guide, dots = [], clipRect, crossHalo, crossCore;
  const timers = [];

  function svgEl(tag, attrs = {}) {
    const node = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
    return node;
  }

  function scalesFor(data) {
    const weeks = data.weeks || defaultWeeks;
    const xAt = i => padL + (i / Math.max(1, weeks.length - 1)) * plotW;
    const yAt = v => padT + (1 - v / 40) * plotH;
    return { weeks, xAt, yAt };
  }

  function smooth(vals, xAt, yAt) {
    return vals.reduce((acc, v, i) => {
      const x = xAt(i), y = yAt(v);
      if (i === 0) return `M ${x.toFixed(1)} ${y.toFixed(1)}`;
      const px = xAt(i - 1), py = yAt(vals[i - 1]), cx = (px + x) / 2;
      return `${acc} C ${cx.toFixed(1)} ${py.toFixed(1)}, ${cx.toFixed(1)} ${y.toFixed(1)}, ${x.toFixed(1)} ${y.toFixed(1)}`;
    }, '');
  }

  function crossing(data) {
    const own = data.series.find(s => s.id === 'you');
    const rival = data.series.find(s => s.id === data.rivalId);
    if (!own || !rival) return Infinity;
    let behind = false;
    for (let i = 0; i < own.vals.length; i++) {
      const gap = own.vals[i] - rival.vals[i];
      if (gap < 0) behind = true;
      if (behind && gap > 0) return i;
    }
    return Infinity;
  }

  function computeCrossoverPoint(data, xAt, yAt) {
    const you = data.series.find(s => s.id === 'you');
    const rival = data.series.find(s => s.id === data.rivalId) || data.series.find(s => s.id !== 'you');
    if (!you || !rival) return null;
    const idx = crossing(data);
    if (!Number.isFinite(idx)) return null;
    const y0 = you.vals[idx - 1], y1 = you.vals[idx];
    const r0 = rival.vals[idx - 1], r1 = rival.vals[idx];
    const denom = (y1 - y0) - (r1 - r0);
    const t = denom !== 0 ? Math.max(0, Math.min(1, (r0 - y0) / denom)) : 0.5;
    const crossVal = y0 + (y1 - y0) * t;
    return {
      x: xAt(idx - 1) + (xAt(idx) - xAt(idx - 1)) * t,
      y: yAt(crossVal)
    };
  }

  function repelLabels(series, yAt) {
    const minGap = 13.5;
    const minY = padT + 5;
    const maxY = padT + plotH - 3;
    const items = series.map(s => ({
      id: s.id,
      name: s.name,
      val: s.vals.at(-1),
      rawY: yAt(s.vals.at(-1)),
      y: yAt(s.vals.at(-1))
    })).sort((a, b) => a.rawY - b.rawY);

    for (let pass = 0; pass < 8; pass++) {
      for (let i = 1; i < items.length; i++) {
        const diff = items[i].y - items[i - 1].y;
        if (diff < minGap) {
          const push = (minGap - diff) / 2;
          items[i - 1].y -= push;
          items[i].y += push;
        }
      }
      if (items[0].y < minY) {
        const shift = minY - items[0].y;
        for (const it of items) it.y += shift;
      }
      const last = items.at(-1);
      if (last.y > maxY) {
        const shift = last.y - maxY;
        for (const it of items) it.y -= shift;
      }
    }
    for (const it of items) it.y = Math.max(minY, Math.min(maxY, it.y));
    return new Map(items.map(it => [it.id, it]));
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
    const dur = showTempo ? 920 : 520;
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

  function syncIsolation() {
    svg?.toggleAttribute('data-isolate', !!isolated);
    legendEl?.toggleAttribute('data-isolate', !!isolated);
    for (const g of svg?.querySelectorAll('.clc-series') || []) {
      g.setAttribute('data-isolated', String(g.dataset.seriesId === isolated));
    }
    for (const btn of legendEl?.querySelectorAll('.clc-leg-btn') || []) {
      btn.setAttribute('data-isolated', String(btn.dataset.seriesId === isolated));
    }
  }

  function renderLegend(series) {
    if (!legendEl) return;
    const order = ['you', 'r1', 'r2', 'r3'];
    const ordered = [...series].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
    legendEl.replaceChildren(...ordered.map(s => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'clc-leg-btn';
      btn.dataset.seriesId = s.id;
      const swatch = document.createElement('i');
      swatch.style.background = s.color;
      swatch.setAttribute('aria-hidden', 'true');
      const txt = document.createElement('span');
      txt.textContent = s.name;
      btn.append(swatch, txt);
      return btn;
    }));
    syncIsolation();
  }

  function render(animate = false) {
    if (!svg) return;
    stopReveal();
    const data = datasets[ch];
    const { weeks, xAt, yAt } = scalesFor(data);
    wrap?.setAttribute('aria-valuemax', String(weeks.length));
    if (milestone) {
      milestone.hidden = !Number.isFinite(crossing(data));
      milestone.textContent = milestone.hidden ? '' : data.milestone;
      milestone.setAttribute('data-reached', String(active >= crossing(data)));
    }
    renderLegend(data.series);
    svg.replaceChildren();

    const defs = svgEl('defs');
    const pat = svgEl('pattern', { id: `${uid}-ev`, width: '6', height: '6', patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' });
    pat.append(svgEl('line', { x1: '0', y1: '0', x2: '0', y2: '6', stroke: '#dfe3eb', 'stroke-width': '1.2' }));
    const grad = svgEl('linearGradient', { id: `${uid}-you`, x1: '0', y1: '0', x2: '0', y2: '1' });
    grad.append(
      svgEl('stop', { offset: '0%', 'stop-color': '#171a20', 'stop-opacity': '0.13' }),
      svgEl('stop', { offset: '100%', 'stop-color': '#171a20', 'stop-opacity': '0.01' })
    );
    const glow = svgEl('radialGradient', { id: `${uid}-glow`, cx: '50%', cy: '50%', r: '50%' });
    glow.append(
      svgEl('stop', { offset: '0%', 'stop-color': '#171a20', 'stop-opacity': '0.42' }),
      svgEl('stop', { offset: '100%', 'stop-color': '#171a20', 'stop-opacity': '0' })
    );
    const clip = svgEl('clipPath', { id: `${uid}-clip` });
    clipRect = svgEl('rect', { x: '0', y: '0', width: animate && !reduced.matches ? '0' : String(W), height: String(H) });
    clip.append(clipRect);
    defs.append(pat, grad, glow, clip);
    svg.append(defs);

    svg.append(svgEl('rect', {
      x: xAt(4).toFixed(1), y: String(padT), width: (xAt(6) - xAt(4)).toFixed(1), height: String(plotH),
      fill: `url(#${uid}-ev)`
    }));

    for (const tick of [0, 10, 20, 30, 40]) {
      const y = yAt(tick);
      svg.append(svgEl('line', { x1: String(padL), x2: String(W - padR), y1: y.toFixed(1), y2: y.toFixed(1), stroke: '#eef0f4', 'stroke-width': '1' }));
      const t = svgEl('text', { x: String(padL - 6), y: (y + 3).toFixed(1), 'text-anchor': 'end', fill: '#9ca3af', 'font-size': '9' });
      t.textContent = tick + '%';
      svg.append(t);
    }

    for (const i of [0, 2, 4, 6, 8, 11]) {
      if (i >= weeks.length) continue;
      const anchor = i === 0 ? 'start' : (i === weeks.length - 1 ? 'end' : 'middle');
      const t = svgEl('text', { x: xAt(i).toFixed(1), y: String(H - 6), 'text-anchor': anchor, fill: '#9ca3af', 'font-size': '9' });
      t.textContent = weeks[i];
      svg.append(t);
    }

    const gLines = svgEl('g', { 'clip-path': `url(#${uid}-clip)` });
    const repelled = repelLabels(data.series, yAt);
    const endX = W - padR;

    for (const s of data.series) {
      const sg = svgEl('g', { class: 'clc-series', 'data-series-id': s.id });
      const d = smooth(s.vals, xAt, yAt);
      if (s.id === 'you') {
        sg.append(svgEl('path', {
          d: `${d} L ${xAt(weeks.length - 1).toFixed(1)} ${(padT + plotH).toFixed(1)} L ${xAt(0).toFixed(1)} ${(padT + plotH).toFixed(1)} Z`,
          fill: `url(#${uid}-you)`
        }));
      }
      sg.append(svgEl('path', { d, fill: 'none', stroke: s.color, 'stroke-width': String(s.width), 'stroke-linecap': 'round' }));
      const pos = repelled.get(s.id);
      if (pos) {
        if (Math.abs(pos.y - pos.rawY) > 2) {
          sg.append(svgEl('line', {
            x1: (endX + 2).toFixed(1), y1: pos.rawY.toFixed(1),
            x2: (endX + 7).toFixed(1), y2: pos.y.toFixed(1),
            stroke: s.color, 'stroke-width': '1', opacity: '0.55'
          }));
        }
        const lbl = svgEl('text', {
          x: String(endX + 9), y: (pos.y + 3).toFixed(1),
          fill: s.id === 'you' ? '#171a20' : '#646c7a',
          'font-size': '8.8', 'font-weight': s.id === 'you' ? '700' : '500'
        });
        const shortName = s.name.length > 10 ? s.name.split(' ')[0] : s.name;
        lbl.textContent = `${shortName} ${s.vals.at(-1)}%`;
        sg.append(lbl);
      }
      gLines.append(sg);
    }

    crossHalo = crossCore = null;
    const cross = computeCrossoverPoint(data, xAt, yAt);
    if (cross) {
      const cg = svgEl('g', { class: 'clc-cross-marker' });
      crossHalo = svgEl('circle', {
        class: 'clc-cross-halo', cx: cross.x.toFixed(1), cy: cross.y.toFixed(1),
        r: '11', fill: `url(#${uid}-glow)`, 'data-reached': String(active >= crossing(data))
      });
      crossCore = svgEl('circle', {
        cx: cross.x.toFixed(1), cy: cross.y.toFixed(1),
        r: '4.2', fill: '#171a20', stroke: '#ffffff', 'stroke-width': '2'
      });
      cg.append(crossHalo, crossCore);
      gLines.append(cg);
    }
    svg.append(gLines);

    guide = svgEl('line', { x1: '0', x2: '0', y1: String(padT), y2: String(padT + plotH), stroke: '#94a3b8', 'stroke-width': '1.1', 'stroke-dasharray': '3 3', visibility: 'hidden' });
    svg.append(guide);
    dots = data.series.map(s => {
      const c = svgEl('circle', { r: s.id === 'you' ? '4.5' : '3.5', fill: '#ffffff', stroke: s.color, 'stroke-width': '2.1', visibility: 'hidden' });
      svg.append(c);
      return c;
    });

    if (animate) animateReveal();
    syncIsolation();
    if (active >= weeks.length) active = -1;
    syncCursor();
  }

  function syncCursor() {
    const data = datasets[ch];
    const { weeks, xAt, yAt } = scalesFor(data);
    const reached = active >= crossing(data);
    if (milestone) milestone.setAttribute('data-reached', String(reached));
    if (crossHalo) crossHalo.setAttribute('data-reached', String(reached));
    if (crossCore) crossCore.setAttribute('r', reached ? '5' : '4.2');

    if (active < 0) {
      guide?.setAttribute('visibility', 'hidden');
      for (const d of dots) d.setAttribute('visibility', 'hidden');
      if (tip) tip.hidden = true;
      return;
    }
    const x = xAt(active);
    guide?.setAttribute('x1', x.toFixed(1));
    guide?.setAttribute('x2', x.toFixed(1));
    guide?.setAttribute('visibility', 'visible');
    data.series.forEach((s, i) => {
      dots[i]?.setAttribute('cx', x.toFixed(1));
      dots[i]?.setAttribute('cy', yAt(s.vals[active]).toFixed(1));
      dots[i]?.setAttribute('visibility', 'visible');
    });

    if (tip && wrap) {
      if (tipWeek) tipWeek.textContent = `Week of ${weeks[active]}`;
      const ranked = [...data.series].sort((a, b) => b.vals[active] - a.vals[active]);
      if (tipList) {
        tipList.replaceChildren(...ranked.map(s => {
          const row = document.createElement('div');
          row.className = 'clc-tip-item';
          if (s.id === 'you') row.setAttribute('data-you', 'true');
          const sw = document.createElement('i');
          sw.style.background = s.color;
          const nm = document.createElement('span');
          nm.textContent = s.name;
          const val = document.createElement('strong');
          val.textContent = s.vals[active] + '%';
          row.append(sw, nm, val);
          return row;
        }));
      }
      const wasHidden = tip.hidden;
      if (wasHidden) {
        if (tipResetRaf) { cancelAnimationFrame(tipResetRaf); tipResetRaf = 0; }
        tip.style.transition = 'none';
        tip.hidden = false;
      }
      const rect = wrap.getBoundingClientRect();
      const tipW = tip.offsetWidth || 126;
      const px = (x / W) * rect.width;
      const left = px + tipW + 14 > rect.width
        ? Math.max(4, px - tipW - 10)
        : Math.min(Math.max(4, rect.width - tipW - 4), px + 10);
      tip.style.transform = `translate3d(${left.toFixed(1)}px, 0, 0)`;
      if (wasHidden) {
        void tip.offsetWidth;
        tipResetRaf = requestAnimationFrame(() => { tip.style.transition = ''; tipResetRaf = 0; });
      }
      const youVal = data.series.find(s => s.id === 'you')?.vals[active] ?? 0;
      wrap.setAttribute('aria-valuenow', String(active + 1));
      wrap.setAttribute('aria-valuetext', `Week of ${weeks[active]}: You ${youVal}%`);
    }
  }

  function stopReplay() {
    while (timers.length) clearTimeout(timers.pop());
    root.removeAttribute('data-playing');
  }

  function setChannel(next, animate = true, fromUser = false) {
    ch = datasets[next] ? next : Object.keys(datasets)[0];
    for (const btn of root.querySelectorAll('[data-ch]')) {
      btn.setAttribute('aria-pressed', String(btn.dataset.ch === ch));
    }
    render(animate);
    if (fromUser) options.onChange?.({ ch });
  }

  function setWeek(idx, fromUser = false) {
    const weeks = datasets[ch].weeks || defaultWeeks;
    const next = idx < 0 ? -1 : Math.max(0, Math.min(weeks.length - 1, idx));
    if (next === active) return;
    active = next;
    syncCursor();
    if (fromUser) options.onScrub?.(active);
  }

  function onClick(e) {
    const chBtn = e.target.closest('[data-ch]');
    if (chBtn && root.contains(chBtn)) {
      stopReplay();
      setChannel(chBtn.dataset.ch, true, true);
      return;
    }
    const legBtn = e.target.closest('.clc-leg-btn');
    if (legBtn && root.contains(legBtn)) {
      stopReplay();
      const id = legBtn.dataset.seriesId;
      isolated = isolated === id ? '' : id;
      syncIsolation();
    }
  }

  function onLegendOver(e) {
    const legBtn = e.target.closest('.clc-leg-btn');
    if (!legBtn) return;
    const id = legBtn.dataset.seriesId;
    if (isolated === id) return;
    isolated = id;
    syncIsolation();
  }

  function onLegendLeave() {
    if (!isolated) return;
    isolated = '';
    syncIsolation();
  }

  function onLegendFocusIn(e) {
    const legBtn = e.target.closest('.clc-leg-btn');
    if (!legBtn) return;
    isolated = legBtn.dataset.seriesId;
    syncIsolation();
  }

  function onLegendFocusOut(e) {
    if (!legendEl?.contains(e.relatedTarget) && isolated) {
      isolated = '';
      syncIsolation();
    }
  }

  function onPointer(e) {
    stopReplay();
    const rect = wrap.getBoundingClientRect();
    if (!rect.width) return;
    const weeks = datasets[ch].weeks || defaultWeeks;
    const frac = Math.max(0, Math.min(1, ((e.clientX - rect.left) / rect.width - padL / W) / (plotW / W)));
    setWeek(Math.round(frac * (weeks.length - 1)), true);
  }

  function onLeave() { setWeek(-1, false); }

  function onKey(e) {
    if (e.key === 'Escape' && root.hasAttribute('data-playing')) {
      e.preventDefault();
      stopReplay();
      return;
    }
    if (!wrap.contains(e.target)) return;
    const weeks = datasets[ch].weeks || defaultWeeks;
    const max = weeks.length - 1;
    if (e.key === 'ArrowRight') { e.preventDefault(); stopReplay(); setWeek(active < 0 ? 0 : Math.min(max, active + 1), true); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); stopReplay(); setWeek(active < 0 ? max : Math.max(0, active - 1), true); }
    else if (e.key === 'Home') { e.preventDefault(); stopReplay(); setWeek(0, true); }
    else if (e.key === 'End') { e.preventDefault(); stopReplay(); setWeek(max, true); }
    else if (e.key === 'Escape' && active >= 0) { e.preventDefault(); setWeek(-1, true); }
  }

  function setTempo(show) {
    showTempo = !!show;
    root.style.setProperty('--clc-dur', showTempo ? '820ms' : '460ms');
    if (showTempo) root.setAttribute('data-tempo', 'show');
    else root.removeAttribute('data-tempo');
  }

  function replay() {
    stopReplay();
    isolated = '';
    if (reduced.matches) {
      setChannel('google', false, false);
      setWeek(10, false);
      return;
    }
    root.setAttribute('data-playing', 'true');
    const s = showTempo ? 1.5 : 1;
    setWeek(-1, false);
    setChannel('google', true, false);
    const plan = [
      [780,  () => setWeek(4, false)],
      [1520, () => setWeek(10, false)],
      [2300, () => { setWeek(-1, false); setChannel('ai', true, false); }],
      [3150, () => setWeek(8, false)],
      [4050, () => { setWeek(-1, false); setChannel('google', true, false); stopReplay(); }]
    ];
    for (const [ms, fn] of plan) timers.push(setTimeout(fn, Math.round(ms * s)));
  }

  const onReduced = () => { if (reduced.matches) { stopReplay(); stopReveal(); clipRect?.setAttribute('width', String(W)); } };
  root.addEventListener('click', onClick);
  root.addEventListener('keydown', onKey);
  wrap?.addEventListener('pointermove', onPointer);
  wrap?.addEventListener('pointerdown', onPointer);
  wrap?.addEventListener('pointerleave', onLeave);
  wrap?.addEventListener('pointercancel', onLeave);
  legendEl?.addEventListener('pointerover', onLegendOver);
  legendEl?.addEventListener('pointerleave', onLegendLeave);
  legendEl?.addEventListener('focusin', onLegendFocusIn);
  legendEl?.addEventListener('focusout', onLegendFocusOut);
  reduced.addEventListener('change', onReduced);
  render(false);

  return {
    setChannel: (next, animate = true) => setChannel(next, animate, false),
    setWeek,
    setTempo,
    replay,
    destroy() {
      stopReplay();
      stopReveal();
      if (tipResetRaf) cancelAnimationFrame(tipResetRaf);
      root.removeEventListener('click', onClick);
      root.removeEventListener('keydown', onKey);
      wrap?.removeEventListener('pointermove', onPointer);
      wrap?.removeEventListener('pointerdown', onPointer);
      wrap?.removeEventListener('pointerleave', onLeave);
      wrap?.removeEventListener('pointercancel', onLeave);
      legendEl?.removeEventListener('pointerover', onLegendOver);
      legendEl?.removeEventListener('pointerleave', onLegendLeave);
      legendEl?.removeEventListener('focusin', onLegendFocusIn);
      legendEl?.removeEventListener('focusout', onLegendFocusOut);
      reduced.removeEventListener('change', onReduced);
    }
  };
}
/* @end */

function mountDemo(root, params) {
  const card = root.querySelector('.clc-card');
  const tools = root.querySelector('.clc-tools');
  if (tools) tools.hidden = params.has('embed');
  const demo = mountCrossoverLineChart(card);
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
