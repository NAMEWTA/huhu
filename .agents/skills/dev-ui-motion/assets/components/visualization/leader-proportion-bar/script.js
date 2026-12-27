/* @part leader-proportion-bar */
function mountLeaderProportionBar(node, options = {}) {
  const card = node.querySelector('[data-mix-card]') || node;
  const leadersEl = node.querySelector('[data-mix-leaders]');
  const trackEl = node.querySelector('[data-mix-track]');
  const legendEl = node.querySelector('[data-mix-legend]');
  const totalEl = node.querySelector('[data-mix-total]');
  const utilEl = node.querySelector('[data-util]');
  const readoutDot = node.querySelector('[data-readout-dot]');
  const readoutTitle = node.querySelector('[data-readout-title]');
  const readoutSub = node.querySelector('[data-readout-sub]');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

  const defaultData = {
    all: {
      unit: 'consults',
      items: [
        { id: 'ref',  name: 'Refractive',    pct: 54, count: 108, color: '#28d04a' },
        { id: 'cat',  name: 'Std. cataract', pct: 22, count: 44,  color: '#ff8a1f' },
        { id: 'bas',  name: 'Basic-plus',    pct: 14, count: 28,  color: '#3b82f6' },
        { id: 'open', name: 'Open capacity', pct: 10, count: 20,  color: '#6b7280', hatched: true }
      ]
    },
    q4: {
      unit: 'consults',
      items: [
        { id: 'ref',  name: 'Refractive',    pct: 40, count: 48,  color: '#28d04a' },
        { id: 'cat',  name: 'Std. cataract', pct: 30, count: 36,  color: '#ff8a1f' },
        { id: 'bas',  name: 'Basic-plus',    pct: 15, count: 18,  color: '#3b82f6' },
        { id: 'open', name: 'Open capacity', pct: 15, count: 18,  color: '#6b7280', hatched: true }
      ]
    }
  };

  function resolveData(input) {
    if (!input || typeof input !== 'object') return defaultData;
    return {
      all: input.all?.items?.length ? input.all : defaultData.all,
      q4: input.q4?.items?.length ? input.q4 : defaultData.q4
    };
  }

  const sets = resolveData(options.data);
  let period = options.period === 'q4' ? 'q4' : 'all';
  let theme = options.theme === 'light' ? 'light' : 'dark';
  let showTempo = false;
  let pinnedId = '';
  let hoverId = '';
  let raf = 0;
  let animStart = 0;
  let animDur = 420;
  const timers = [];

  let leaderNodes = [];
  let segNodes = [];
  let legNodes = [];
  let curPcts = sets[period].items.map(i => i.pct);
  let curCounts = sets[period].items.map(i => i.count);
  let fromPcts = [...curPcts];
  let fromCounts = [...curCounts];
  let toPcts = [...curPcts];
  let toCounts = [...curCounts];

  function dur() { return showTempo ? 780 : 420; }
  function activeId() { return pinnedId || hoverId; }

  function ensureDom(items) {
    if (segNodes.length === items.length && leaderNodes.length === items.length && legNodes.length === items.length) {
      return;
    }
    if (leadersEl) {
      leaderNodes = items.map(item => {
        const el = document.createElement('div');
        el.className = 'lp-leader';
        el.dataset.segId = item.id;
        const copy = document.createElement('div');
        copy.className = 'lp-leader-copy';
        const pctEl = document.createElement('strong');
        pctEl.dataset.lPct = '';
        const cntEl = document.createElement('span');
        cntEl.dataset.lCnt = '';
        copy.append(pctEl, cntEl);
        el.append(copy);
        return el;
      });
      leadersEl.replaceChildren(...leaderNodes);
    }
    if (trackEl) {
      segNodes = items.map(item => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'lp-seg';
        btn.dataset.segId = item.id;
        btn.setAttribute('aria-pressed', 'false');
        return btn;
      });
      trackEl.replaceChildren(...segNodes);
    }
    if (legendEl) {
      legNodes = items.map(item => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'lp-leg-btn';
        btn.dataset.segId = item.id;
        btn.setAttribute('aria-pressed', 'false');
        const dot = document.createElement('i');
        dot.setAttribute('aria-hidden', 'true');
        const name = document.createElement('span');
        name.className = 'lp-leg-name';
        const cnt = document.createElement('strong');
        cnt.dataset.gCnt = '';
        btn.append(dot, name, cnt);
        return btn;
      });
      legendEl.replaceChildren(...legNodes);
    }
  }

  function applyLayoutTracks(items) {
    ensureDom(items);
    items.forEach((item, idx) => {
      const leader = leaderNodes[idx];
      const seg = segNodes[idx];
      const leg = legNodes[idx];
      const isNarrow = item.pct <= 18;
      const prevNarrow = idx > 0 && items[idx - 1].pct <= 18;
      const tier = isNarrow && !prevNarrow && idx < items.length - 1 ? 'high' : 'low';

      if (leader) {
        leader.dataset.segId = item.id;
        leader.style.flexGrow = String(Math.max(2, item.pct));
        leader.style.setProperty('--lp-seg-col', item.color);
        leader.setAttribute('data-tier', tier);
      }
      if (seg) {
        seg.dataset.segId = item.id;
        seg.style.flexGrow = String(Math.max(2, item.pct));
        seg.style.setProperty('--lp-seg-col', item.color);
        seg.toggleAttribute('data-hatched', !!item.hatched);
        seg.setAttribute('aria-label', `${item.name}: ${item.pct}% (${item.count} ${sets[period].unit || 'consults'})`);
      }
      if (leg) {
        leg.dataset.segId = item.id;
        leg.style.setProperty('--lp-seg-col', item.color);
        leg.toggleAttribute('data-hatched', !!item.hatched);
        leg.querySelector('.lp-leg-name').textContent = item.name;
      }
    });
  }

  function paintNumbers() {
    const data = sets[period];
    const items = data.items;
    const unit = data.unit || 'consults';
    const total = Math.round(curCounts.reduce((s, n) => s + n, 0));
    const bookedPct = Math.round(items.reduce((s, item, idx) => s + (item.hatched ? 0 : (curPcts[idx] || 0)), 0));

    if (totalEl) totalEl.textContent = `${total} ${unit}`;
    if (utilEl) utilEl.textContent = `${bookedPct}% booked`;

    items.forEach((item, idx) => {
      const p = Math.round(curPcts[idx] || 0);
      const c = Math.round(curCounts[idx] || 0);
      const leader = leaderNodes[idx];
      const leg = legNodes[idx];
      if (leader) {
        leader.querySelector('[data-l-pct]').textContent = p + '%';
        leader.querySelector('[data-l-cnt]').textContent = String(c);
      }
      if (leg) {
        leg.querySelector('[data-g-cnt]').textContent = String(c);
      }
    });
    updateReadout();
  }

  function updateReadout() {
    const data = sets[period];
    const unit = data.unit || 'consults';
    const id = activeId();
    const hit = data.items.find(i => i.id === id);
    if (hit) {
      if (readoutDot) readoutDot.style.background = hit.color;
      if (readoutTitle) readoutTitle.textContent = hit.name;
      if (readoutSub) {
        const suffix = hit.hatched ? 'open slots' : unit;
        readoutSub.textContent = `${hit.pct}% share · ${hit.count} ${suffix}${pinnedId === hit.id ? ' · Pinned' : ''}`;
      }
    } else {
      if (readoutDot) readoutDot.style.background = '#28d04a';
      if (readoutTitle) readoutTitle.textContent = period === 'q4' ? 'Q4 Allocation' : 'Channel Allocation';
      if (readoutSub) readoutSub.textContent = 'Hover, click or ←/→ to inspect';
    }
  }

  function syncFocus() {
    const id = activeId();
    card.setAttribute('data-focus', String(!!id));
    for (const el of node.querySelectorAll('[data-seg-id]')) {
      const on = el.dataset.segId === id;
      el.setAttribute('data-active', String(on));
      if (el.tagName === 'BUTTON') el.setAttribute('aria-pressed', String(el.dataset.segId === pinnedId));
    }
    updateReadout();
  }

  function step(now) {
    const t = animDur <= 0 ? 1 : Math.max(0, Math.min(1, (now - animStart) / animDur));
    const e = 1 - Math.pow(1 - t, 3);
    for (let i = 0; i < toPcts.length; i++) {
      curPcts[i] = (fromPcts[i] || 0) + (toPcts[i] - (fromPcts[i] || 0)) * e;
      curCounts[i] = (fromCounts[i] || 0) + (toCounts[i] - (fromCounts[i] || 0)) * e;
    }
    paintNumbers();
    if (t < 1) {
      raf = requestAnimationFrame(step);
    } else {
      curPcts = [...toPcts];
      curCounts = [...toCounts];
      paintNumbers();
      raf = 0;
    }
  }

  function syncControls() {
    node.setAttribute('data-theme', theme);
    for (const btn of node.querySelectorAll('[data-period]')) {
      btn.setAttribute('aria-pressed', String(btn.dataset.period === period));
    }
    const themeBtn = node.querySelector('.lp-theme-btn');
    if (themeBtn) {
      themeBtn.setAttribute('aria-pressed', String(theme === 'dark'));
      themeBtn.textContent = theme === 'dark' ? 'Dark' : 'Light';
    }
  }

  function setPeriod(nextPeriod = period, animate = true) {
    period = nextPeriod === 'q4' ? 'q4' : 'all';
    syncControls();
    const items = sets[period].items;
    applyLayoutTracks(items);
    toPcts = items.map(i => i.pct);
    toCounts = items.map(i => i.count);
    fromPcts = curPcts.length === toPcts.length ? [...curPcts] : [...toPcts];
    fromCounts = curCounts.length === toCounts.length ? [...curCounts] : [...toCounts];

    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    if (!animate || reduced.matches) {
      curPcts = [...toPcts];
      curCounts = [...toCounts];
      paintNumbers();
      syncFocus();
      options.onChange?.({ period, theme });
      return;
    }
    animStart = performance.now();
    animDur = dur();
    syncFocus();
    raf = requestAnimationFrame(step);
    options.onChange?.({ period, theme });
  }

  function setFocus(id) {
    pinnedId = id || '';
    hoverId = '';
    syncFocus();
  }

  function setTheme(nextTheme) {
    theme = nextTheme === 'light' ? 'light' : 'dark';
    syncControls();
    options.onChange?.({ period, theme });
  }

  function stopReplay() {
    while (timers.length) clearTimeout(timers.pop());
    node.removeAttribute('data-playing');
  }

  function setTempo(show) {
    showTempo = !!show;
    node.style.setProperty('--lp-dur', showTempo ? '780ms' : '420ms');
    if (showTempo) node.setAttribute('data-tempo', 'show');
    else node.removeAttribute('data-tempo');
  }

  function replay() {
    if (options.onChange) return;
    stopReplay();
    if (reduced.matches) {
      theme = 'dark';
      pinnedId = '';
      hoverId = '';
      setPeriod('all', false);
      return;
    }
    node.setAttribute('data-playing', 'true');
    const s = showTempo ? 1.45 : 1;
    theme = 'dark';
    pinnedId = '';
    hoverId = '';
    setPeriod('all', true);
    const plan = [
      [580,  () => setFocus('cat')],
      [1300, () => setFocus('open')],
      [2050, () => { setFocus(''); setPeriod('q4', true); }],
      [2950, () => setFocus('bas')],
      [3700, () => { setFocus(''); setTheme('light'); }],
      [4550, () => { theme = 'dark'; setPeriod('all', true); stopReplay(); }]
    ];
    for (const [ms, fn] of plan) timers.push(setTimeout(fn, Math.round(ms * s)));
  }

  function onOver(e) {
    const el = e.target.closest('[data-seg-id]');
    if (el && card.contains(el)) { hoverId = el.dataset.segId; syncFocus(); }
  }
  function onLeave() { hoverId = ''; syncFocus(); }
  function onFocusIn(e) {
    const el = e.target.closest('[data-seg-id]');
    if (el && card.contains(el)) { hoverId = el.dataset.segId; syncFocus(); }
  }
  function onFocusOut(e) {
    if (!card.contains(e.relatedTarget)) { hoverId = ''; syncFocus(); }
  }
  function onClick(e) {
    const segBtn = e.target.closest('button[data-seg-id]');
    if (segBtn && card.contains(segBtn)) {
      stopReplay();
      pinnedId = pinnedId === segBtn.dataset.segId ? '' : segBtn.dataset.segId;
      syncFocus();
      return;
    }
    const btn = e.target.closest('button');
    if (!btn || !node.contains(btn)) return;
    if (btn.dataset.period) { stopReplay(); setPeriod(btn.dataset.period, true); }
    else if (btn.classList.contains('lp-theme-btn')) { stopReplay(); setTheme(theme === 'dark' ? 'light' : 'dark'); }
  }
  function onKey(e) {
    const segBtn = e.target.closest('button[data-seg-id]');
    if (segBtn && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
      const list = trackEl?.contains(segBtn) ? segNodes : legNodes;
      const idx = list.indexOf(segBtn);
      if (idx >= 0) {
        e.preventDefault();
        stopReplay();
        const next = list[(idx + (e.key === 'ArrowRight' ? 1 : -1) + list.length) % list.length];
        next?.focus();
        return;
      }
    }
    if (e.key === 'Escape' && (node.hasAttribute('data-playing') || pinnedId || hoverId)) {
      e.preventDefault();
      stopReplay();
      pinnedId = '';
      hoverId = '';
      syncFocus();
    }
  }
  const onReduced = () => {
    if (reduced.matches) {
      stopReplay();
      if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
        curPcts = [...toPcts];
        curCounts = [...toCounts];
        paintNumbers();
      }
    }
  };

  card.addEventListener('pointerover', onOver);
  card.addEventListener('pointerleave', onLeave);
  card.addEventListener('focusin', onFocusIn);
  card.addEventListener('focusout', onFocusOut);
  node.addEventListener('click', onClick);
  node.addEventListener('keydown', onKey);
  reduced.addEventListener('change', onReduced);

  syncControls();
  applyLayoutTracks(sets[period].items);
  paintNumbers();
  syncFocus();

  return {
    setPeriod,
    setFocus,
    setTheme,
    setTempo,
    replay,
    destroy() {
      stopReplay();
      if (raf) cancelAnimationFrame(raf);
      card.removeEventListener('pointerover', onOver);
      card.removeEventListener('pointerleave', onLeave);
      card.removeEventListener('focusin', onFocusIn);
      card.removeEventListener('focusout', onFocusOut);
      node.removeEventListener('click', onClick);
      node.removeEventListener('keydown', onKey);
      reduced.removeEventListener('change', onReduced);
    }
  };
}
/* @end */

function mountDemo(root, params) {
  const board = root.querySelector('.lp-board');
  const tools = root.querySelector('.lp-tools');
  if (tools) tools.hidden = params.has('embed');
  const demo = mountLeaderProportionBar(board);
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
