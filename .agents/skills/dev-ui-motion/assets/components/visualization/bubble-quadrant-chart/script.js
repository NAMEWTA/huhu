/* @part bubble-quadrant-chart */
let bqcUid = 0;
function mountBubbleQuadrantChart(root, options = {}) {
  const wrap = root.querySelector('.bqc-wrap');
  const svg = root.querySelector('.bqc-svg');
  const tip = root.querySelector('[data-btip]');
  const nameEl = root.querySelector('[data-b-name]');
  const searchEl = root.querySelector('[data-b-searches]');
  const diffEl = root.querySelector('[data-b-diff]');
  const cpcEl = root.querySelector('[data-b-cpc]');
  const easyEl = root.querySelector('[data-easy-count]');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const uid = 'bqc-' + (++bqcUid);
  const NS = svg.namespaceURI;
  const W = 460, H = 212, padL = 42, padR = 14, padT = 14, padB = 26;
  const plotW = W - padL - padR, plotH = H - padT - padB;

  const defaultData = {
    ideas: [
      { name: 'drain jetting', x: 10, y: 1200, r: 9, cpc: 16, tier: 'easy' },
      { name: 'sump pump fix', x: 16, y: 1950, r: 12, cpc: 22, tier: 'easy' },
      { name: 'water heater leaking', x: 19, y: 1650, r: 15, cpc: 24, tier: 'easy' },
      { name: 'tankless install', x: 25, y: 2500, r: 19, cpc: 31, tier: 'easy' },
      { name: 'emergency plumber', x: 29, y: 3150, r: 15, cpc: 28, tier: 'easy' },
      { name: 'pipe burst repair', x: 32, y: 1520, r: 11, cpc: 19, tier: 'easy' },
      { name: 'water heater repair cost', x: 44, y: 2200, r: 16, cpc: 19, tier: 'mid' },
      { name: 'sewer line camera', x: 52, y: 3250, r: 19, cpc: 25, tier: 'mid' },
      { name: 'outdoor faucet drip', x: 58, y: 1280, r: 12, cpc: 12, tier: 'mid' },
      { name: 'slab leak detection', x: 64, y: 2650, r: 14, cpc: 21, tier: 'mid' },
      { name: 'repipe house cost', x: 76, y: 3450, r: 18, cpc: 27, tier: 'hard' },
      { name: 'plumbing services', x: 88, y: 2400, r: 15, cpc: 18, tier: 'hard' }
    ],
    questions: [
      { name: 'why water heater ticks', x: 14, y: 1850, r: 13, cpc: 15, tier: 'easy' },
      { name: 'how to flush tank', x: 21, y: 2750, r: 17, cpc: 19, tier: 'easy' },
      { name: 'how long tankless lasts', x: 28, y: 2150, r: 14, cpc: 23, tier: 'easy' },
      { name: 'cost to unclog main line', x: 42, y: 2950, r: 18, cpc: 29, tier: 'mid' },
      { name: 'is copper better than pex', x: 56, y: 2450, r: 15, cpc: 16, tier: 'mid' },
      { name: 'do i need permit', x: 74, y: 1800, r: 13, cpc: 14, tier: 'hard' },
      { name: 'best tankless brand', x: 84, y: 3300, r: 17, cpc: 24, tier: 'hard' }
    ],
    saved: [
      { name: 'tankless install', x: 25, y: 2500, r: 19, cpc: 31, tier: 'easy' },
      { name: 'water heater leaking', x: 19, y: 1650, r: 15, cpc: 24, tier: 'easy' },
      { name: 'water heater repair cost', x: 44, y: 2200, r: 16, cpc: 19, tier: 'mid' },
      { name: 'sewer line camera', x: 52, y: 3250, r: 19, cpc: 25, tier: 'mid' },
      { name: 'slab leak detection', x: 64, y: 2650, r: 14, cpc: 21, tier: 'mid' }
    ]
  };
  const datasets = options.data && typeof options.data === 'object' ? { ...defaultData, ...options.data } : defaultData;
  let tab = datasets[options.tab] ? options.tab : Object.keys(datasets)[0];
  let active = -1;
  let showTempo = false;
  let haloEl = null;
  let haloVisible = false;
  let numRaf = 0;
  let haloRaf = 0;
  let tipResetRaf = 0;
  let haloResetRaf = 0;
  let delayTimer = 0;
  let curNums = { searches: 2500, diff: 25, cpc: 31 };
  let curHaloR = 24;
  const timers = [];

  function svgEl(tag, attrs = {}) {
    const node = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
    return node;
  }

  function pos(item) {
    return {
      cx: padL + (item.x / 100) * plotW,
      cy: padT + (1 - item.y / 4000) * plotH
    };
  }

  function clearStaggerDelays() {
    if (delayTimer) { clearTimeout(delayTimer); delayTimer = 0; }
    for (const s of svg?.querySelectorAll('.bqc-sphere') || []) {
      s.style.transitionDelay = '';
    }
  }

  function render(animate = false) {
    if (!svg) return;
    clearStaggerDelays();
    const rows = datasets[tab];
    const easyCount = rows.filter(r => r.tier === 'easy').length;
    if (easyEl) easyEl.textContent = `${easyCount} easy wins`;
    wrap?.setAttribute('aria-valuemax', String(rows.length));
    svg.replaceChildren();
    haloVisible = false;

    const defs = svgEl('defs');
    const pat = svgEl('pattern', { id: `${uid}-hatch`, width: '7', height: '7', patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' });
    pat.append(svgEl('line', { x1: '0', y1: '0', x2: '0', y2: '7', stroke: '#e7ebf1', 'stroke-width': '0.8' }));
    defs.append(pat);
    const grads = [
      ['easy', '#424853', '#232730', '#111318'],
      ['mid', '#b4bac4', '#8a919e', '#5d6370'],
      ['hard', '#f4f6fb', '#e4e8f0', '#c2c8d4']
    ];
    for (const [k, c0, c1, c2] of grads) {
      const g = svgEl('radialGradient', { id: `${uid}-${k}`, cx: '34%', cy: '28%', r: '72%' });
      g.append(
        svgEl('stop', { offset: '0%', 'stop-color': c0 }),
        svgEl('stop', { offset: '55%', 'stop-color': c1 }),
        svgEl('stop', { offset: '100%', 'stop-color': c2 })
      );
      defs.append(g);
    }
    svg.append(defs);

    const x35 = padL + 0.35 * plotW, x68 = padL + 0.68 * plotW;
    svg.append(svgEl('rect', { x: x68.toFixed(1), y: String(padT), width: (padL + plotW - x68).toFixed(1), height: String(plotH), fill: `url(#${uid}-hatch)` }));

    for (const tick of [0, 1000, 2000, 3000, 4000]) {
      const y = padT + (1 - tick / 4000) * plotH;
      svg.append(svgEl('line', { x1: String(padL), x2: String(W - padR), y1: y.toFixed(1), y2: y.toFixed(1), stroke: '#eef0f4', 'stroke-width': '1' }));
      const t = svgEl('text', { x: String(padL - 7), y: (y + 3).toFixed(1), 'text-anchor': 'end', fill: '#9ca3af', 'font-size': '9.2' });
      t.textContent = tick.toLocaleString('en-US');
      svg.append(t);
    }

    svg.append(
      svgEl('line', { x1: x35.toFixed(1), x2: x35.toFixed(1), y1: String(padT), y2: String(padT + plotH), stroke: '#9ca3af', 'stroke-width': '1', 'stroke-dasharray': '3 3' }),
      svgEl('line', { x1: x68.toFixed(1), x2: x68.toFixed(1), y1: String(padT), y2: String(padT + plotH), stroke: '#d1d5db', 'stroke-width': '1', 'stroke-dasharray': '3 3' })
    );

    for (const [label, xp] of [['Easy', padL + 0.175 * plotW], ['Takes work', padL + 0.515 * plotW], ['Hard', padL + 0.84 * plotW]]) {
      const t = svgEl('text', { x: xp.toFixed(1), y: String(H - 6), 'text-anchor': 'middle', fill: '#6b7280', 'font-size': '9.5' });
      t.textContent = label;
      svg.append(t);
    }

    const stepMs = showTempo ? 42 : 26;
    rows.forEach((item, idx) => {
      const { cx, cy } = pos(item);
      const g = svgEl('g', { class: 'bqc-sphere', 'data-bidx': String(idx) });
      g.style.transformOrigin = `${cx.toFixed(1)}px ${cy.toFixed(1)}px`;
      if (animate && !reduced.matches) {
        g.style.transform = 'scale(0.05)';
        g.style.opacity = '0';
        g.style.transitionDelay = (idx * stepMs) + 'ms';
      }
      g.append(
        svgEl('ellipse', { cx: (cx + 1.5).toFixed(1), cy: (cy + item.r * 0.72).toFixed(1), rx: (item.r * 0.88).toFixed(1), ry: (item.r * 0.34).toFixed(1), fill: '#0f172a', opacity: item.tier === 'hard' ? '0.07' : '0.13' }),
        svgEl('circle', { cx: cx.toFixed(1), cy: cy.toFixed(1), r: String(item.r), fill: `url(#${uid}-${item.tier})` })
      );
      svg.append(g);
    });

    haloEl = svgEl('circle', { class: 'bqc-halo', cx: '0', cy: '0', r: '18', opacity: '0' });
    svg.append(haloEl);

    if (animate && !reduced.matches) {
      requestAnimationFrame(() => requestAnimationFrame(() => {
        for (const s of svg.querySelectorAll('.bqc-sphere')) {
          s.style.transform = 'scale(1)';
          s.style.opacity = '1';
        }
        const totalMs = (showTempo ? 780 : 420) + rows.length * stepMs + 40;
        delayTimer = setTimeout(clearStaggerDelays, totalMs);
      }));
    }
    if (active >= rows.length) active = -1;
    updateActive();
  }

  function animateHaloRadius(targetR, instant) {
    if (haloRaf) { cancelAnimationFrame(haloRaf); haloRaf = 0; }
    if (instant || reduced.matches) {
      curHaloR = targetR;
      haloEl?.setAttribute('r', targetR.toFixed(1));
      return;
    }
    const startR = curHaloR;
    const t0 = performance.now();
    const dur = showTempo ? 380 : 210;
    function tick(now) {
      const p = Math.max(0, Math.min(1, (now - t0) / dur));
      const e = 1 - Math.pow(1 - p, 3);
      curHaloR = startR + (targetR - startR) * e;
      haloEl?.setAttribute('r', curHaloR.toFixed(1));
      if (p < 1) haloRaf = requestAnimationFrame(tick);
      else haloRaf = 0;
    }
    haloRaf = requestAnimationFrame(tick);
  }

  function animateTipNums(target, instant) {
    if (numRaf) { cancelAnimationFrame(numRaf); numRaf = 0; }
    const paint = v => {
      if (searchEl) searchEl.textContent = Math.round(v.searches).toLocaleString('en-US');
      if (diffEl) diffEl.textContent = String(Math.round(v.diff));
      if (cpcEl) cpcEl.textContent = '$' + Math.round(v.cpc);
    };
    if (instant || reduced.matches) {
      curNums = { ...target };
      paint(curNums);
      return;
    }
    const start = { ...curNums };
    const t0 = performance.now();
    const dur = showTempo ? 400 : 210;
    function tick(now) {
      const p = Math.max(0, Math.min(1, (now - t0) / dur));
      const e = 1 - Math.pow(1 - p, 3);
      curNums = {
        searches: start.searches + (target.searches - start.searches) * e,
        diff: start.diff + (target.diff - start.diff) * e,
        cpc: start.cpc + (target.cpc - start.cpc) * e
      };
      paint(curNums);
      if (p < 1) numRaf = requestAnimationFrame(tick);
      else numRaf = 0;
    }
    numRaf = requestAnimationFrame(tick);
  }

  function updateActive() {
    const rows = datasets[tab];
    if (active < 0 || !rows[active]) {
      haloVisible = false;
      haloEl?.setAttribute('opacity', '0');
      if (tip) tip.hidden = true;
      for (const s of svg?.querySelectorAll('.bqc-sphere') || []) {
        s.style.opacity = '1';
        s.style.transform = 'scale(1)';
      }
      return;
    }
    clearStaggerDelays();
    const item = rows[active];
    const { cx, cy } = pos(item);
    const wasHaloHidden = !haloVisible;
    haloVisible = true;
    if (haloEl) {
      if (wasHaloHidden) {
        if (haloResetRaf) { cancelAnimationFrame(haloResetRaf); haloResetRaf = 0; }
        haloEl.style.transition = 'none';
      }
      haloEl.style.transform = `translate(${cx.toFixed(1)}px, ${cy.toFixed(1)}px)`;
      animateHaloRadius(item.r + 6, wasHaloHidden);
      haloEl.setAttribute('opacity', '1');
      if (wasHaloHidden) {
        haloResetRaf = requestAnimationFrame(() => requestAnimationFrame(() => {
          if (haloEl) haloEl.style.transition = '';
          haloResetRaf = 0;
        }));
      }
    }
    for (const s of svg?.querySelectorAll('.bqc-sphere') || []) {
      const hit = Number(s.dataset.bidx) === active;
      s.style.opacity = hit ? '1' : '0.68';
      s.style.transform = 'scale(1)';
    }
    if (tip && wrap) {
      if (nameEl) nameEl.textContent = item.name;
      const wasHidden = tip.hidden;
      if (wasHidden) {
        if (tipResetRaf) { cancelAnimationFrame(tipResetRaf); tipResetRaf = 0; }
        tip.style.transition = 'none';
        tip.hidden = false;
      }
      animateTipNums({ searches: item.y, diff: item.x, cpc: item.cpc }, wasHidden);
      const rect = wrap.getBoundingClientRect();
      const tipW = tip.offsetWidth || 124, tipH = tip.offsetHeight || 82;
      const px = (cx / W) * rect.width, py = (cy / H) * rect.height;
      const lx = px + item.r + tipW + 14 > rect.width
        ? Math.max(4, px - tipW - item.r - 8)
        : Math.min(Math.max(4, rect.width - tipW - 4), px + item.r + 10);
      const ly = Math.max(4, Math.min(Math.max(4, rect.height - tipH - 4), py - tipH / 2));
      tip.style.transform = `translate3d(${lx.toFixed(1)}px, ${ly.toFixed(1)}px, 0)`;
      if (wasHidden) {
        void tip.offsetWidth;
        tipResetRaf = requestAnimationFrame(() => { tip.style.transition = ''; tipResetRaf = 0; });
      }
      wrap.setAttribute('aria-valuenow', String(active + 1));
      wrap.setAttribute('aria-valuetext', `${item.name}, ${item.y} searches, difficulty ${item.x}, $${item.cpc} per click`);
    }
  }

  function stopReplay() {
    while (timers.length) clearTimeout(timers.pop());
    root.removeAttribute('data-playing');
  }

  function setTab(next, animate = true, fromUser = false) {
    tab = datasets[next] ? next : Object.keys(datasets)[0];
    for (const btn of root.querySelectorAll('[data-tab]')) {
      const sel = btn.dataset.tab === tab;
      btn.setAttribute('aria-selected', String(sel));
      btn.tabIndex = sel ? 0 : -1;
    }
    active = -1;
    render(animate);
    if (fromUser) options.onChange?.({ tab });
  }

  function setActive(index, fromUser = false) {
    const rows = datasets[tab];
    const next = index < 0 ? -1 : Math.max(0, Math.min(rows.length - 1, index));
    if (next === active) return;
    active = next;
    updateActive();
    if (fromUser) options.onInspect?.(active);
  }

  function onClick(e) {
    const btn = e.target.closest('[data-tab]');
    if (!btn || !root.contains(btn)) return;
    stopReplay();
    setTab(btn.dataset.tab, true, true);
  }

  function onPointer(e) {
    stopReplay();
    const target = e.target.closest('.bqc-sphere');
    if (target) {
      const idx = Number(target.dataset.bidx);
      if (active === idx) return;
      setActive(idx, true);
      return;
    }
    const rect = wrap.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const mx = ((e.clientX - rect.left) / rect.width) * W;
    const my = ((e.clientY - rect.top) / rect.height) * H;
    let best = -1, bestD = Infinity;
    datasets[tab].forEach((item, i) => {
      const { cx, cy } = pos(item);
      const d = Math.hypot(mx - cx, my - cy);
      if (d > Math.max(item.r, 16 * W / rect.width)) return;
      if (d < bestD) { bestD = d; best = i; }
    });
    if (active === best) return;
    setActive(best, true);
  }

  function onLeave() { setActive(-1, false); }

  function onKey(e) {
    if (e.target.closest('[data-tab]')) {
      const tabs = [...root.querySelectorAll('[data-tab]')];
      const idx = tabs.indexOf(e.target);
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        stopReplay();
        const nextBtn = tabs[(idx + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length];
        nextBtn.focus();
        setTab(nextBtn.dataset.tab, true, true);
      }
      return;
    }
    if (e.key === 'Escape' && root.hasAttribute('data-playing')) {
      e.preventDefault();
      stopReplay();
      return;
    }
    if (!wrap.contains(e.target)) return;
    const max = datasets[tab].length - 1;
    if (e.key === 'ArrowRight') { e.preventDefault(); stopReplay(); setActive(active < 0 ? 0 : Math.min(max, active + 1), true); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); stopReplay(); setActive(active < 0 ? max : Math.max(0, active - 1), true); }
    else if (e.key === 'Home') { e.preventDefault(); stopReplay(); setActive(0, true); }
    else if (e.key === 'End') { e.preventDefault(); stopReplay(); setActive(max, true); }
    else if (e.key === 'Escape' && active >= 0) { e.preventDefault(); setActive(-1, true); }
  }

  function setTempo(show) {
    showTempo = !!show;
    root.style.setProperty('--bqc-dur', showTempo ? '780ms' : '420ms');
    if (showTempo) root.setAttribute('data-tempo', 'show');
    else root.removeAttribute('data-tempo');
  }

  function replay() {
    stopReplay();
    if (reduced.matches) {
      setTab('ideas', false);
      setActive(3, false);
      return;
    }
    root.setAttribute('data-playing', 'true');
    const s = showTempo ? 1.5 : 1;
    setTab('ideas', true);
    const plan = [
      [780,  () => setActive(3, false)],
      [1520, () => setActive(2, false)],
      [2260, () => setActive(7, false)],
      [3020, () => { setActive(-1, false); setTab('questions', true); }],
      [3880, () => setActive(3, false)],
      [4640, () => { setActive(-1, false); setTab('ideas', true); stopReplay(); }]
    ];
    for (const [ms, fn] of plan) timers.push(setTimeout(fn, Math.round(ms * s)));
  }

  const onReduced = () => { if (reduced.matches) { stopReplay(); clearStaggerDelays(); } };
  root.addEventListener('click', onClick);
  root.addEventListener('keydown', onKey);
  wrap?.addEventListener('pointermove', onPointer);
  wrap?.addEventListener('pointerdown', onPointer);
  wrap?.addEventListener('pointerleave', onLeave);
  wrap?.addEventListener('pointercancel', onLeave);
  reduced.addEventListener('change', onReduced);
  render(false);

  return {
    setTab: (next, animate = true) => setTab(next, animate, false),
    setActive,
    setTempo,
    replay,
    destroy() {
      stopReplay();
      clearStaggerDelays();
      if (numRaf) cancelAnimationFrame(numRaf);
      if (haloRaf) cancelAnimationFrame(haloRaf);
      if (tipResetRaf) cancelAnimationFrame(tipResetRaf);
      if (haloResetRaf) cancelAnimationFrame(haloResetRaf);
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
  const card = root.querySelector('.bqc-card');
  const tools = root.querySelector('.bqc-tools');
  if (tools) tools.hidden = params.has('embed');
  const demo = mountBubbleQuadrantChart(card);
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
