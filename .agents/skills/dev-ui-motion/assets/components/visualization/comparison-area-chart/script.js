/* @part comparison-area-chart */
let cacUid = 0;
function mountComparisonAreaChart(root, options = {}) {
  const wrap = root.querySelector('.cac-svg-wrap');
  const svg = root.querySelector('.cac-svg');
  const tip = root.querySelector('[data-area-tip]');
  const tipDate = root.querySelector('[data-tip-date]');
  const tipDiff = root.querySelector('[data-tip-diff]');
  const tipNow = root.querySelector('[data-tip-now]');
  const tipPrev = root.querySelector('[data-tip-prev]');
  const totalEl = root.querySelector('[data-total-clicks]');
  const rangeEl = root.querySelector('[data-range-label]');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const uid = 'cac-' + (++cacUid);
  const NS = svg.namespaceURI;
  const W = 460, H = 192, padL = 32, padR = 14, padT = 16, padB = 24;
  const plotW = W - padL - padR, plotH = H - padT - padB;

  const defaultSets = {
    '28d': {
      total: '4,812 clicks', sub: 'Oct 28 to Nov 24, against 28 days before',
      labels: ['Oct 28', 'Oct 30', 'Nov 1', 'Nov 3', 'Nov 5', 'Nov 7', 'Nov 9', 'Nov 11', 'Nov 13', 'Nov 15', 'Nov 17', 'Nov 19', 'Nov 21', 'Nov 22', 'Nov 23', 'Nov 24'],
      now:    [156, 148, 94, 152, 173, 165, 169, 186, 182, 164, 182, 198, 191, 178, 195, 206],
      prev:   [108, 102, 108, 98, 112, 104, 95, 108, 106, 114, 107, 118, 110, 103, 114, 121],
      weekends: [[2, 3], [6, 7], [11, 12]]
    },
    '7d': {
      total: '1,342 clicks', sub: 'Nov 18 to Nov 24, against prior 7 days',
      labels: ['Nov 18', 'Nov 18 pm', 'Nov 19', 'Nov 19 pm', 'Nov 20', 'Nov 20 pm', 'Nov 21', 'Nov 21 pm', 'Nov 22', 'Nov 22 pm', 'Nov 23', 'Nov 23 pm', 'Nov 24 am', 'Nov 24', 'Nov 24 pm', 'Now'],
      now:    [172, 178, 196, 192, 188, 194, 182, 102, 98, 174, 189, 198, 202, 210, 206, 214],
      prev:   [118, 121, 128, 125, 120, 124, 116, 118, 114, 111, 118, 122, 126, 130, 128, 134],
      weekends: [[7, 9]]
    },
    '90d': {
      total: '14,290 clicks', sub: 'Aug 27 to Nov 24, against prior quarter',
      labels: ['Aug 28', 'Sep 4', 'Sep 11', 'Sep 18', 'Sep 25', 'Oct 2', 'Oct 9', 'Oct 16', 'Oct 23', 'Oct 30', 'Nov 6', 'Nov 11', 'Nov 14', 'Nov 18', 'Nov 21', 'Nov 24'],
      now:    [118, 126, 132, 96, 141, 148, 152, 146, 158, 162, 174, 181, 178, 190, 196, 208],
      prev:   [98, 101, 106, 108, 109, 112, 115, 111, 116, 118, 121, 123, 120, 126, 129, 132],
      weekends: [[4, 5], [10, 11]]
    }
  };
  const sets = options.data && typeof options.data === 'object' ? { ...defaultSets, ...options.data } : defaultSets;
  let range = sets[options.range] ? options.range : Object.keys(sets)[0];
  let active = -1;
  let showTempo = false;
  let revealRaf = 0;
  let tipResetRaf = 0;
  let guideLine, dotNow, dotPrev, clipRect;
  const timers = [];

  function svgEl(tag, attrs = {}) {
    const node = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
    return node;
  }

  function smoothPath(pts) {
    return pts.reduce((acc, [x, y], i, arr) => {
      if (i === 0) return `M ${x.toFixed(1)} ${y.toFixed(1)}`;
      const [px, py] = arr[i - 1];
      const cx = (px + x) / 2;
      return `${acc} C ${cx.toFixed(1)} ${py.toFixed(1)}, ${cx.toFixed(1)} ${y.toFixed(1)}, ${x.toFixed(1)} ${y.toFixed(1)}`;
    }, '');
  }

  function coordsFor(data) {
    const peak = Math.max(250, ...data.now, ...data.prev);
    const maxV = Math.ceil(peak / 50) * 50;
    const xAt = i => padL + (i / Math.max(1, data.now.length - 1)) * plotW;
    const yAt = v => padT + (1 - v / maxV) * plotH;
    return {
      maxV, xAt, yAt,
      nowPts: data.now.map((v, i) => [xAt(i), yAt(v)]),
      prevPts: data.prev.map((v, i) => [xAt(i), yAt(v)])
    };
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
    const dur = showTempo ? 920 : 500;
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

  function render(animate = false) {
    if (!svg) return;
    stopReveal();
    const data = sets[range];
    const { maxV, xAt, yAt, nowPts, prevPts } = coordsFor(data);
    if (totalEl) totalEl.textContent = data.total;
    if (rangeEl) rangeEl.textContent = data.sub;
    wrap?.setAttribute('aria-valuemax', String(data.now.length));
    svg.replaceChildren();

    const defs = svgEl('defs');
    const pat = svgEl('pattern', { id: `${uid}-wk`, width: '6', height: '6', patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' });
    pat.append(svgEl('line', { x1: '0', y1: '0', x2: '0', y2: '6', stroke: '#d6dae2', 'stroke-width': '1.2' }));
    const grad = svgEl('linearGradient', { id: `${uid}-fill`, x1: '0', y1: '0', x2: '0', y2: '1' });
    grad.append(
      svgEl('stop', { offset: '0%', 'stop-color': '#181a1f', 'stop-opacity': '0.16' }),
      svgEl('stop', { offset: '100%', 'stop-color': '#181a1f', 'stop-opacity': '0.01' })
    );
    const clip = svgEl('clipPath', { id: `${uid}-clip` });
    clipRect = svgEl('rect', { x: '0', y: '0', width: animate && !reduced.matches ? '0' : String(W), height: String(H) });
    clip.append(clipRect);
    defs.append(pat, grad, clip);
    svg.append(defs);

    for (const [sIdx, eIdx] of data.weekends || []) {
      if (sIdx < data.now.length && eIdx < data.now.length) {
        svg.append(svgEl('rect', {
          x: xAt(sIdx).toFixed(1), y: String(padT),
          width: Math.max(0, xAt(eIdx) - xAt(sIdx)).toFixed(1), height: String(plotH),
          fill: `url(#${uid}-wk)`, opacity: '0.8'
        }));
      }
    }

    const steps = 5;
    for (let s = 0; s <= steps; s++) {
      const tick = Math.round((maxV / steps) * s);
      const y = yAt(tick);
      svg.append(svgEl('line', { x1: String(padL), x2: String(W - padR), y1: y.toFixed(1), y2: y.toFixed(1), stroke: '#eef0f4', 'stroke-width': '1' }));
      const t = svgEl('text', { x: String(padL - 7), y: (y + 3).toFixed(1), 'text-anchor': 'end', fill: '#9ca3af', 'font-size': '9.2' });
      t.textContent = String(tick);
      svg.append(t);
    }

    const lastIdx = data.labels.length - 1;
    const xTicks = [0, Math.round(lastIdx / 3), Math.round((lastIdx * 2) / 3), lastIdx];
    for (const i of xTicks) {
      const anchor = i === 0 ? 'start' : (i === lastIdx ? 'end' : 'middle');
      const t = svgEl('text', { x: xAt(i).toFixed(1), y: String(H - 6), 'text-anchor': anchor, fill: '#9ca3af', 'font-size': '9.2' });
      t.textContent = data.labels[i];
      svg.append(t);
    }

    const gCurves = svgEl('g', { 'clip-path': `url(#${uid}-clip)` });
    const nowD = smoothPath(nowPts);
    const prevD = smoothPath(prevPts);
    const areaD = `${nowD} L ${nowPts.at(-1)[0].toFixed(1)} ${(padT + plotH).toFixed(1)} L ${nowPts[0][0].toFixed(1)} ${(padT + plotH).toFixed(1)} Z`;
    gCurves.append(
      svgEl('path', { d: areaD, fill: `url(#${uid}-fill)` }),
      svgEl('path', { d: prevD, fill: 'none', stroke: '#9ca3af', 'stroke-width': '1.6', 'stroke-dasharray': '4 3' }),
      svgEl('path', { d: nowD, fill: 'none', stroke: '#181a1f', 'stroke-width': '2.2', 'stroke-linecap': 'round' })
    );
    svg.append(gCurves);

    guideLine = svgEl('line', { x1: '0', x2: '0', y1: String(padT), y2: String(padT + plotH), stroke: '#94a3b8', 'stroke-width': '1.1', 'stroke-dasharray': '3 3', visibility: 'hidden' });
    dotPrev = svgEl('circle', { r: '3.8', fill: '#ffffff', stroke: '#9ca3af', 'stroke-width': '2', visibility: 'hidden' });
    dotNow = svgEl('circle', { r: '4.6', fill: '#ffffff', stroke: '#181a1f', 'stroke-width': '2.3', visibility: 'hidden' });
    svg.append(guideLine, dotPrev, dotNow);

    if (animate) animateReveal();
    if (active >= data.now.length) active = -1;
    updateCursor();
  }

  function updateCursor() {
    const data = sets[range];
    if (active < 0) {
      guideLine?.setAttribute('visibility', 'hidden');
      dotNow?.setAttribute('visibility', 'hidden');
      dotPrev?.setAttribute('visibility', 'hidden');
      if (tip) tip.hidden = true;
      return;
    }
    const { xAt, yAt } = coordsFor(data);
    const x = xAt(active), yNow = yAt(data.now[active]), yPrev = yAt(data.prev[active]);
    guideLine?.setAttribute('x1', x.toFixed(1));
    guideLine?.setAttribute('x2', x.toFixed(1));
    guideLine?.setAttribute('visibility', 'visible');
    dotNow?.setAttribute('cx', x.toFixed(1));
    dotNow?.setAttribute('cy', yNow.toFixed(1));
    dotNow?.setAttribute('visibility', 'visible');
    dotPrev?.setAttribute('cx', x.toFixed(1));
    dotPrev?.setAttribute('cy', yPrev.toFixed(1));
    dotPrev?.setAttribute('visibility', 'visible');

    if (tip && wrap) {
      const nowV = data.now[active], prevV = data.prev[active];
      const diff = prevV ? Math.round(((nowV - prevV) / prevV) * 100) : 0;
      if (tipDate) tipDate.textContent = data.labels[active];
      if (tipNow) tipNow.textContent = String(nowV);
      if (tipPrev) tipPrev.textContent = String(prevV);
      if (tipDiff) {
        tipDiff.textContent = (diff > 0 ? '+' : '') + diff + '%';
        tipDiff.setAttribute('data-sign', diff > 0 ? 'pos' : (diff < 0 ? 'neg' : 'flat'));
      }
      const wasHidden = tip.hidden;
      if (wasHidden) {
        if (tipResetRaf) { cancelAnimationFrame(tipResetRaf); tipResetRaf = 0; }
        tip.style.transition = 'none';
        tip.hidden = false;
      }
      const rect = wrap.getBoundingClientRect();
      const tipW = tip.offsetWidth || 120;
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
      wrap.setAttribute('aria-valuetext', `${data.labels[active]}: ${nowV} clicks vs ${prevV} prior (${diff >= 0 ? '+' : ''}${diff}%)`);
    }
  }

  function stopReplay() {
    while (timers.length) clearTimeout(timers.pop());
    root.removeAttribute('data-playing');
  }

  function setRange(next, animate = true, fromUser = false) {
    range = sets[next] ? next : Object.keys(sets)[0];
    for (const btn of root.querySelectorAll('[data-range]')) {
      btn.setAttribute('aria-pressed', String(btn.dataset.range === range));
    }
    render(animate);
    if (fromUser) options.onChange?.({ range });
  }

  function setIndex(index, fromUser = false) {
    const len = sets[range].now.length;
    const next = index < 0 ? -1 : Math.max(0, Math.min(len - 1, index));
    if (next === active) return;
    active = next;
    updateCursor();
    if (fromUser) options.onScrub?.(active);
  }

  function onClick(e) {
    const btn = e.target.closest('[data-range]');
    if (!btn || !root.contains(btn)) return;
    stopReplay();
    setRange(btn.dataset.range, true, true);
  }

  function onPointer(e) {
    stopReplay();
    const rect = wrap.getBoundingClientRect();
    if (!rect.width) return;
    const frac = Math.max(0, Math.min(1, ((e.clientX - rect.left) / rect.width - padL / W) / (plotW / W)));
    setIndex(Math.round(frac * (sets[range].now.length - 1)), true);
  }

  function onLeave() { setIndex(-1, false); }

  function onKey(e) {
    if (e.key === 'Escape' && root.hasAttribute('data-playing')) {
      e.preventDefault();
      stopReplay();
      return;
    }
    if (!wrap.contains(e.target)) return;
    const max = sets[range].now.length - 1;
    if (e.key === 'ArrowRight') { e.preventDefault(); stopReplay(); setIndex(active < 0 ? 0 : Math.min(max, active + 1), true); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); stopReplay(); setIndex(active < 0 ? max : Math.max(0, active - 1), true); }
    else if (e.key === 'Home') { e.preventDefault(); stopReplay(); setIndex(0, true); }
    else if (e.key === 'End') { e.preventDefault(); stopReplay(); setIndex(max, true); }
    else if (e.key === 'Escape' && active >= 0) { e.preventDefault(); setIndex(-1, true); }
  }

  function setTempo(show) {
    showTempo = !!show;
    root.style.setProperty('--cac-dur', showTempo ? '820ms' : '460ms');
    if (showTempo) root.setAttribute('data-tempo', 'show');
    else root.removeAttribute('data-tempo');
  }

  function replay() {
    stopReplay();
    if (reduced.matches) {
      setRange('28d', false);
      setIndex(8, false);
      return;
    }
    root.setAttribute('data-playing', 'true');
    const s = showTempo ? 1.55 : 1;
    setIndex(-1, false);
    setRange('28d', true);
    const plan = [
      [680,  () => setIndex(2, false)],
      [1420, () => setIndex(8, false)],
      [2120, () => setIndex(11, false)],
      [2780, () => { setIndex(-1, false); setRange('7d', true); }],
      [3560, () => setIndex(8, false)],
      [4300, () => { setIndex(-1, false); setRange('28d', true); stopReplay(); }]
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
  reduced.addEventListener('change', onReduced);
  render(false);

  return {
    setRange: (next, animate = true) => setRange(next, animate, false),
    setIndex,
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
      reduced.removeEventListener('change', onReduced);
    }
  };
}
/* @end */

function mountDemo(root, params) {
  const card = root.querySelector('.cac-card');
  const tools = root.querySelector('.cac-tools');
  if (tools) tools.hidden = params.has('embed');
  const demo = mountComparisonAreaChart(card);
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
