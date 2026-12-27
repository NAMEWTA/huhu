/* @part workload-rings */
function mountWorkloadRings(node, options = {}) {
  const buttons = [...node.querySelectorAll('.wr-card')];
  const totalPill = node.querySelector('[data-total-pill]');
  const detailDot = node.querySelector('[data-detail-dot]');
  const detailTitle = node.querySelector('[data-detail-title]');
  const detailNote = node.querySelector('[data-detail-note]');
  const detailFill = node.querySelector('[data-detail-fill]');
  const detailPct = node.querySelector('[data-detail-pct]');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

  const stageMeta = {
    backlog: { name: 'Backlog',     color: '#94a3b8', owners: 'Maya & Jules' },
    waiting: { name: 'Not started', color: '#fb923c', owners: 'Kai' },
    active:  { name: 'Working on',  color: '#3b82f6', owners: 'Priya & Maya' },
    done:    { name: 'Completed',   color: '#22c55e', owners: 'Alex & Sam' }
  };

  const defaultData = {
    all: {
      backlog: { count: 2, pct: 28, due: 'Due 12 Nov' },
      waiting: { count: 1, pct: 45, due: 'Due 14 Nov' },
      active:  { count: 3, pct: 68, due: 'Due 12 Nov' },
      done:    { count: 4, pct: 92, due: 'Due 12 Nov' }
    },
    q4: {
      backlog: { count: 3, pct: 38, due: 'Due 18 Dec' },
      waiting: { count: 2, pct: 54, due: 'Due 20 Dec' },
      active:  { count: 5, pct: 80, due: 'Due 15 Dec' },
      done:    { count: 8, pct: 96, due: 'Shipped Q4' }
    }
  };

  function resolveData(input) {
    if (!input || typeof input !== 'object') return defaultData;
    return {
      all: { ...defaultData.all, ...(input.all || {}) },
      q4: { ...defaultData.q4, ...(input.q4 || {}) }
    };
  }

  const sets = resolveData(options.data);
  let period = options.period === 'q4' ? 'q4' : 'all';
  let theme = options.theme === 'light' ? 'light' : 'dark';
  let selected = options.stage && stageMeta[options.stage] ? options.stage : 'active';
  let showTempo = false;
  let raf = 0;
  let introRaf1 = 0;
  let introRaf2 = 0;
  let animStart = 0;
  let animDur = 420;
  const timers = [];

  function cancelIntro() {
    if (introRaf1) { cancelAnimationFrame(introRaf1); introRaf1 = 0; }
    if (introRaf2) { cancelAnimationFrame(introRaf2); introRaf2 = 0; }
    node.removeAttribute('data-instant');
  }

  const keys = buttons.map(b => b.dataset.stage);
  const curCounts = {};
  const fromCounts = {};
  const toCounts = {};
  let curDetailPct = sets[period][selected]?.pct || 0;
  let fromDetailPct = curDetailPct;
  let toDetailPct = curDetailPct;

  for (const k of keys) {
    const val = sets[period][k]?.count || 0;
    curCounts[k] = val;
    fromCounts[k] = val;
    toCounts[k] = val;
  }

  function dur() { return showTempo ? 780 : 420; }

  function syncControls() {
    node.setAttribute('data-theme', theme);
    for (const btn of node.querySelectorAll('[data-period]')) {
      btn.setAttribute('aria-pressed', String(btn.dataset.period === period));
    }
    const themeBtn = node.querySelector('.wr-theme-btn');
    if (themeBtn) {
      themeBtn.setAttribute('aria-pressed', String(theme === 'dark'));
      themeBtn.textContent = theme === 'dark' ? 'Dark' : 'Light';
    }
  }

  function paintArcs(zeroArc = false) {
    const data = sets[period];
    for (const btn of buttons) {
      const k = btn.dataset.stage;
      const item = data[k] || { count: 0, pct: 0, due: '' };
      const meta = stageMeta[k] || { name: k, color: '#3b82f6', owners: '' };
      const arc = btn.querySelector('.wr-ring-arc');
      const due = btn.querySelector('[data-due]');
      if (arc) {
        arc.style.setProperty('--wr-pct', String(zeroArc ? 0 : item.pct));
        arc.style.setProperty('--wr-col', meta.color);
      }
      if (due) due.textContent = item.due;
      btn.style.setProperty('--wr-active-col', meta.color);
      btn.setAttribute('aria-pressed', String(k === selected));
      btn.setAttribute('aria-label', `${meta.name}: ${item.count} tasks, ${item.pct}% progress, ${item.due}`);
    }
    if (zeroArc && detailFill) detailFill.style.setProperty('--wr-fill', '0%');
  }

  function paintNumbers() {
    const data = sets[period];
    let total = 0;
    for (const btn of buttons) {
      const k = btn.dataset.stage;
      const c = Math.round(curCounts[k] || 0);
      total += c;
      const num = btn.querySelector('[data-count]');
      if (num) num.textContent = String(c);
    }
    if (totalPill) totalPill.textContent = `${total} tasks`;

    const item = data[selected] || { count: 0, pct: 0, due: '' };
    const meta = stageMeta[selected] || { name: selected, color: '#3b82f6', owners: '' };
    const pct = Math.round(curDetailPct);
    const activeCount = Math.round(curCounts[selected] ?? item.count);
    if (detailDot) detailDot.style.background = meta.color;
    if (detailTitle) detailTitle.textContent = meta.name;
    if (detailNote) {
      const word = activeCount === 1 ? 'task' : 'tasks';
      detailNote.textContent = `${activeCount} ${word} · ${meta.owners} · ${item.due}`;
    }
    if (detailFill) {
      detailFill.style.setProperty('--wr-fill', item.pct + '%');
      detailFill.style.setProperty('--wr-col', meta.color);
    }
    if (detailPct) detailPct.textContent = pct + '%';
  }

  function step(now) {
    const t = animDur <= 0 ? 1 : Math.max(0, Math.min(1, (now - animStart) / animDur));
    const e = 1 - Math.pow(1 - t, 3);
    for (const k of keys) {
      curCounts[k] = fromCounts[k] + (toCounts[k] - fromCounts[k]) * e;
    }
    curDetailPct = fromDetailPct + (toDetailPct - fromDetailPct) * e;
    paintNumbers();
    if (t < 1) {
      raf = requestAnimationFrame(step);
    } else {
      for (const k of keys) curCounts[k] = toCounts[k];
      curDetailPct = toDetailPct;
      paintNumbers();
      raf = 0;
    }
  }

  function animateNumbers(duration) {
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    if (reduced.matches || duration <= 0) {
      for (const k of keys) curCounts[k] = toCounts[k];
      curDetailPct = toDetailPct;
      paintNumbers();
      return;
    }
    animStart = performance.now();
    animDur = duration;
    raf = requestAnimationFrame(step);
  }

  function setPeriod(nextPeriod = period, fromZero = false) {
    cancelIntro();
    period = nextPeriod === 'q4' ? 'q4' : 'all';
    syncControls();
    const data = sets[period];
    for (const k of keys) {
      fromCounts[k] = fromZero ? 0 : (curCounts[k] || 0);
      toCounts[k] = data[k]?.count || 0;
    }
    fromDetailPct = fromZero ? 0 : curDetailPct;
    toDetailPct = data[selected]?.pct || 0;
    if (fromZero && !reduced.matches) {
      node.setAttribute('data-instant', 'true');
      paintArcs(true);
      animateNumbers(dur());
      introRaf1 = requestAnimationFrame(() => {
        introRaf1 = 0;
        introRaf2 = requestAnimationFrame(() => {
          introRaf2 = 0;
          node.removeAttribute('data-instant');
          paintArcs(false);
          if (detailFill) detailFill.style.setProperty('--wr-fill', (sets[period][selected]?.pct || 0) + '%');
        });
      });
    } else {
      paintArcs(false);
      animateNumbers(dur());
    }
    options.onChange?.({ period, stage: selected, theme });
  }

  function select(stage, fromUser = false) {
    if (!stageMeta[stage]) return;
    selected = stage;
    const data = sets[period];
    for (const k of keys) {
      fromCounts[k] = curCounts[k];
      toCounts[k] = data[k]?.count || 0;
    }
    fromDetailPct = curDetailPct;
    toDetailPct = data[selected]?.pct || 0;
    paintArcs();
    animateNumbers(Math.min(280, dur()));
    if (fromUser) {
      stopReplay();
      options.onSelect?.(selected);
      options.onChange?.({ period, stage: selected, theme });
    }
  }

  function setTheme(nextTheme) {
    theme = nextTheme === 'light' ? 'light' : 'dark';
    syncControls();
    options.onChange?.({ period, stage: selected, theme });
  }

  function stopReplay() {
    while (timers.length) clearTimeout(timers.pop());
    node.removeAttribute('data-playing');
  }

  function setTempo(show) {
    showTempo = !!show;
    node.style.setProperty('--wr-dur', showTempo ? '780ms' : '420ms');
    if (showTempo) node.setAttribute('data-tempo', 'show');
    else node.removeAttribute('data-tempo');
  }

  function replay() {
    if (options.onChange) return;
    stopReplay();
    if (reduced.matches) {
      theme = 'dark';
      selected = 'active';
      setPeriod('all', false);
      return;
    }
    node.setAttribute('data-playing', 'true');
    const s = showTempo ? 1.45 : 1;
    theme = 'dark';
    selected = 'active';
    setPeriod('all', true);
    const plan = [
      [680,  () => select('done', false)],
      [1400, () => select('waiting', false)],
      [2150, () => { selected = 'active'; setPeriod('q4', false); }],
      [3000, () => select('done', false)],
      [3750, () => setTheme('light')],
      [4600, () => { theme = 'dark'; selected = 'active'; setPeriod('all', false); stopReplay(); }]
    ];
    for (const [ms, fn] of plan) timers.push(setTimeout(fn, Math.round(ms * s)));
  }

  function onClick(e) {
    const card = e.target.closest('.wr-card');
    if (card && node.contains(card)) {
      select(card.dataset.stage, true);
      return;
    }
    const btn = e.target.closest('button');
    if (!btn || !node.contains(btn)) return;
    if (btn.dataset.period) { stopReplay(); setPeriod(btn.dataset.period, false); }
    else if (btn.classList.contains('wr-theme-btn')) { stopReplay(); setTheme(theme === 'dark' ? 'light' : 'dark'); }
  }

  function onKey(e) {
    const card = e.target.closest('.wr-card');
    if (card) {
      const idx = buttons.indexOf(card);
      if (idx >= 0) {
        if (e.key === 'ArrowRight') { e.preventDefault(); buttons[(idx + 1) % buttons.length]?.focus(); return; }
        if (e.key === 'ArrowLeft') { e.preventDefault(); buttons[(idx - 1 + buttons.length) % buttons.length]?.focus(); return; }
        if (e.key === 'ArrowDown') { e.preventDefault(); buttons[(idx + 2) % buttons.length]?.focus(); return; }
        if (e.key === 'ArrowUp') { e.preventDefault(); buttons[(idx - 2 + buttons.length) % buttons.length]?.focus(); return; }
      }
    }
    if (e.key === 'Escape' && node.hasAttribute('data-playing')) {
      e.preventDefault();
      stopReplay();
    }
  }

  const onReduced = () => {
    if (reduced.matches) {
      stopReplay();
      cancelIntro();
      paintArcs(false);
      if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
        for (const k of keys) curCounts[k] = toCounts[k];
        curDetailPct = toDetailPct;
        paintNumbers();
      }
    }
  };

  node.addEventListener('click', onClick);
  node.addEventListener('keydown', onKey);
  reduced.addEventListener('change', onReduced);

  syncControls();
  paintArcs();
  paintNumbers();

  return {
    setPeriod,
    select,
    setTheme,
    setTempo,
    replay,
    destroy() {
      stopReplay();
      cancelIntro();
      if (raf) cancelAnimationFrame(raf);
      node.removeEventListener('click', onClick);
      node.removeEventListener('keydown', onKey);
      reduced.removeEventListener('change', onReduced);
    }
  };
}
/* @end */

function mountDemo(root, params) {
  const board = root.querySelector('.wr-board');
  const tools = root.querySelector('.wr-tools');
  if (tools) tools.hidden = params.has('embed');
  const demo = mountWorkloadRings(board);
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
