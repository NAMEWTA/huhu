/* @part kpi-budget-meter */
function mountKpiBudgetMeter(node, options = {}) {
  const spendCard = node.querySelector('[data-kpi="spending"]');
  const spendBox = node.querySelector('[data-spend-box]');
  const spendFill = spendCard?.querySelector('.kbud-glow-fill');
  const spendTarget = spendCard?.querySelector('.kbud-glow-target');
  const capLabel = spendCard?.querySelector('[data-cap-label]');
  const maxLabel = spendCard?.querySelector('[data-max-label]');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

  const defaultData = {
    total: {
      income: 6450,
      spend: 3920,
      targetPct: 75,
    },
    impact: {
      income: 8190,
      spend: 4180,
      targetPct: 70,
    }
  };

  const presets = {
    total: { ...defaultData.total, ...(options.data?.total || {}) },
    impact: { ...defaultData.impact, ...(options.data?.impact || {}) }
  };

  let metric = options.metric === 'impact' ? 'impact' : 'total';
  let theme = options.theme === 'light' ? 'light' : 'dark';
  let showTempo = false;
  let pinned = false, spendInspect = false;
  let raf = 0;
  let animStart = 0;
  let animDur = 380;
  const timers = [];

  function snapshot(p) {
    return { spend: p.spend, ratio: p.income > 0 ? Math.max(0, p.spend / p.income * 100) : 0 };
  }

  let cur = snapshot(presets[metric]);
  let from = snapshot(presets[metric]);
  let target = snapshot(presets[metric]);

  const formatUsd = n => '$' + Math.round(n).toLocaleString('en-US');
  const formatCompact = n => '$' + (n / 1000).toFixed(1) + 'K';
  function dur() { return showTempo ? 760 : 380; }

  function syncButtons() {
    node.setAttribute('data-theme', theme);
    for (const btn of node.querySelectorAll('[data-metric]')) {
      btn.setAttribute('aria-pressed', String(btn.dataset.metric === metric));
    }
    const themeBtn = node.querySelector('.kbud-theme-btn');
    if (themeBtn) {
      themeBtn.setAttribute('aria-pressed', String(theme === 'dark'));
      themeBtn.textContent = theme === 'dark' ? 'Dark' : 'Light';
    }
  }

  function paintValues() {
    const p = presets[metric];
    if (spendCard) {
      const pct = Math.round(cur.ratio);
      const capUsd = Math.round(p.income * (p.targetPct / 100));
      const underCap = capUsd - p.spend;
      spendCard.querySelector('[data-val]').textContent = formatUsd(cur.spend);
      spendCard.querySelector('[data-pct]').textContent = p.income > 0 ? pct + '%' : '—';
      const subText = p.income <= 0 ? 'Ratio unavailable · no income'
        : underCap === 0 ? 'At ' + p.targetPct + '% cap'
        : spendInspect || underCap < 0
        ? (underCap >= 0
          ? `${formatUsd(underCap)} under ${p.targetPct}% cap`
          : `${formatUsd(-underCap)} over ${p.targetPct}% cap`)
        : `of ${formatUsd(p.income)} income spent`;
      const sub = spendCard.querySelector('[data-sub]');
      if (sub.textContent !== subText) sub.textContent = subText;
      spendFill?.style.setProperty('--kbud-ratio', Math.min(100, pct) + '%');
      spendTarget?.style.setProperty('--kbud-target', p.targetPct + '%');
      if (capLabel) capLabel.textContent = `${p.targetPct}% cap`;
      if (maxLabel) maxLabel.textContent = formatCompact(p.income);
      spendBox?.setAttribute('aria-label', p.income > 0 ? `${pct}% spent, ${subText}` : formatUsd(p.spend) + ', ' + subText);
      spendBox?.setAttribute('aria-pressed', String(pinned));
      spendBox?.setAttribute('data-active', String(spendInspect));
    }
  }

  function step(now) {
    const t = animDur <= 0 ? 1 : Math.max(0, Math.min(1, (now - animStart) / animDur));
    const e = 1 - Math.pow(1 - t, 3);
    cur.spend = from.spend + (target.spend - from.spend) * e;
    cur.ratio = from.ratio + (target.ratio - from.ratio) * e;
    paintValues();
    raf = t < 1 ? requestAnimationFrame(step) : 0;
  }

  function setMetric(nextMetric = metric, duration = dur(), fromZero = false) {
    metric = nextMetric === 'impact' ? 'impact' : 'total';
    syncButtons();
    const p = presets[metric];
    target = snapshot(p);
    from = fromZero ? { spend: 0, ratio: 0 } : { ...cur };
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    if (reduced.matches || duration <= 0) {
      cur = snapshot(p);
      paintValues();
      options.onChange?.({ metric, theme });
      return;
    }
    animStart = performance.now();
    animDur = duration;
    raf = requestAnimationFrame(step);
    options.onChange?.({ metric, theme });
  }

  function setTheme(nextTheme) {
    theme = nextTheme === 'light' ? 'light' : 'dark';
    syncButtons();
    paintValues();
    options.onChange?.({ metric, theme });
  }

  function stopReplay() {
    while (timers.length) clearTimeout(timers.pop());
    node.removeAttribute('data-playing');
  }

  function setTempo(show) {
    showTempo = !!show;
    if (showTempo) node.setAttribute('data-tempo', 'show');
    else node.removeAttribute('data-tempo');
  }

  function replay() {
    if (options.onChange) return;
    pinned = false;
    stopReplay();
    if (reduced.matches) {
      theme = 'dark';
      spendInspect = false;
      setMetric('total', 0, false);
      return;
    }
    node.setAttribute('data-playing', 'true');
    const s = showTempo ? 1.45 : 1;
    theme = 'dark';
    spendInspect = false;
    setMetric('total', dur() + 120, true);
    const plan = [
      [2000, () => { spendInspect = true; paintValues(); }],
      [2650, () => { spendInspect = false; setMetric('impact'); }],
      [3450, () => setTheme('light')],
      [4300, () => { theme = 'dark'; setMetric('total', dur(), false); stopReplay(); }]
    ];
    for (const [ms, fn] of plan) timers.push(setTimeout(fn, Math.round(ms * s)));
  }

  const onSpendEnter = () => { stopReplay(); spendInspect = true; paintValues(); };
  const onSpendLeave = () => { spendInspect = pinned; paintValues(); };
  const onSpendClick = () => { stopReplay(); pinned = !pinned; spendInspect = pinned; paintValues(); };
  const onSpendKey = e => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSpendClick(); }
    else if (e.key === 'Escape' && spendInspect) { e.preventDefault(); pinned = false; onSpendLeave(); }
  };
  spendBox?.addEventListener('pointerenter', onSpendEnter);
  spendBox?.addEventListener('pointerleave', onSpendLeave);
  spendBox?.addEventListener('focus', onSpendEnter);
  spendBox?.addEventListener('blur', onSpendLeave);
  spendBox?.addEventListener('click', onSpendClick);
  spendBox?.addEventListener('keydown', onSpendKey);

  function onClick(e) {
    const btn = e.target.closest('button');
    if (!btn || !node.contains(btn)) return;
    stopReplay();
    if (btn.dataset.metric) setMetric(btn.dataset.metric);
    else if (btn.classList.contains('kbud-theme-btn')) setTheme(theme === 'dark' ? 'light' : 'dark');
  }
  function onKey(e) {
    if (e.key === 'Escape' && node.hasAttribute('data-playing')) {
      e.preventDefault();
      stopReplay();
    }
  }

  node.addEventListener('click', onClick);
  node.addEventListener('keydown', onKey);

  const onReduced = () => {
    if (reduced.matches) {
      stopReplay();
      if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
        cur = snapshot(presets[metric]);
        paintValues();
      }
    }
  };
  reduced.addEventListener('change', onReduced);
  syncButtons();
  paintValues();

  return {
    setMetric, setTheme, setTempo, replay,
    destroy() {
      stopReplay();
      cancelAnimationFrame(raf);
      spendBox?.removeEventListener('pointerenter', onSpendEnter);
      spendBox?.removeEventListener('pointerleave', onSpendLeave);
      spendBox?.removeEventListener('focus', onSpendEnter);
      spendBox?.removeEventListener('blur', onSpendLeave);
      spendBox?.removeEventListener('click', onSpendClick);
      spendBox?.removeEventListener('keydown', onSpendKey);
      node.removeEventListener('click', onClick);
      node.removeEventListener('keydown', onKey);
      reduced.removeEventListener('change', onReduced);
    }
  };
}
/* @end */

function mountDemo(root, params) {
  const board = root.querySelector('.kbud-board');
  const tools = root.querySelector('.kbud-tools');
  if (tools) tools.hidden = params.has('embed');
  const demo = mountKpiBudgetMeter(board);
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
