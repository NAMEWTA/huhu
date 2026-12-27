/* @part kpi-income-bars */
function mountKpiIncomeBars(node, options = {}) {
  const incomeCard = node.querySelector('[data-kpi="income"]');
  const ticksBox = node.querySelector('[data-ticks-box]');
  const ticksCanvas = incomeCard?.querySelector('.kinc-mini-ticks');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const forced = matchMedia('(forced-colors: active)');

  const defaultData = {
    total: {
      income: 6450,
      incomeDelta: '+3.1%',
      incomeSub: 'vs last month · 28 ticks',
      ticks: [18, 22, 19, 25, 21, 24, 20, 26, 28, 30, 34, 42, 46, 54, 62, 74, 88, 79, 95, 68, 82, 58, 72, 64, 48, 36, 28, 22],
      tickFocus: [12, 23]
    },
    impact: {
      income: 8190,
      incomeDelta: '+9.4%',
      incomeSub: 'vs last month · 28 ticks',
      ticks: [16, 20, 24, 28, 32, 36, 40, 48, 52, 58, 66, 72, 64, 58, 76, 84, 92, 86, 78, 90, 74, 66, 56, 48, 42, 36, 30, 24],
      tickFocus: [14, 21]
    }
  };

  const presets = {
    total: { ...defaultData.total, ...(options.data?.total || {}) },
    impact: { ...defaultData.impact, ...(options.data?.impact || {}) }
  };

  let metric = options.metric === 'impact' ? 'impact' : 'total';
  let theme = options.theme === 'light' ? 'light' : 'dark';
  let showTempo = false;
  let hoverTick = -1;
  let raf = 0;
  let animStart = 0;
  let animDur = 380;
  const timers = [];

  function snapshot(p) {
    return { income: p.income, ticks: [...p.ticks] };
  }

  let cur = snapshot(presets[metric]);
  let from = snapshot(presets[metric]);
  let target = snapshot(presets[metric]);

  const formatUsd = n => '$' + Math.round(n).toLocaleString('en-US');
  function dur() { return showTempo ? 760 : 380; }

  function sizeCanvas(canvas) {
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(rect.width * dpr));
    const h = Math.max(1, Math.round(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(w / rect.width, 0, 0, h / rect.height, 0, 0);
    return { ctx, width: rect.width, height: rect.height };
  }

  function draw() {
    const info = sizeCanvas(ticksCanvas);
    if (!info) return;
    const { ctx, width, height } = info;
    const p = presets[metric];
    const n = cur.ticks.length;
    const step = width / n;
    const barW = Math.max(1.5, Math.min(3.5, step * 0.48));
    const light = theme === 'light';
    const dimColor = forced.matches ? 'GrayText' : (light ? '#cfd5e0' : '#3a4150');
    const accent = forced.matches ? 'Highlight' : (metric === 'impact' ? '#22c55e' : '#2563eb');

    ctx.clearRect(0, 0, width, height);
    for (let i = 0; i < n; i++) {
      const bh = Math.max(3, (cur.ticks[i] / 100) * (height - 2));
      const x = i * step + (step - barW) / 2;
      const inFocus = hoverTick >= 0 ? i === hoverTick : (i >= p.tickFocus[0] && i <= p.tickFocus[1]);
      ctx.fillStyle = inFocus ? accent : dimColor;
      ctx.beginPath();
      ctx.roundRect(x, height - bh, barW, bh, barW / 2);
      ctx.fill();
    }
  }

  function syncButtons() {
    node.setAttribute('data-theme', theme);
    for (const btn of node.querySelectorAll('[data-metric]')) {
      btn.setAttribute('aria-pressed', String(btn.dataset.metric === metric));
    }
    const themeBtn = node.querySelector('.kinc-theme-btn');
    if (themeBtn) {
      themeBtn.setAttribute('aria-pressed', String(theme === 'dark'));
      themeBtn.textContent = theme === 'dark' ? 'Dark' : 'Light';
    }
  }

  function paintValues() {
    const p = presets[metric];
    if (incomeCard) {
      incomeCard.querySelector('[data-val]').textContent = formatUsd(cur.income);
      incomeCard.querySelector('[data-delta]').textContent = p.incomeDelta;
      const text = hoverTick >= 0
        ? `Day ${hoverTick + 1} · $${Math.round(p.ticks[hoverTick] * (p.unit ?? 4.2))} inflow`
        : p.incomeSub;
      const sub = incomeCard.querySelector('[data-sub]');
      if (sub.textContent !== text) sub.textContent = text;
      if (ticksBox) {
        ticksBox.setAttribute('aria-valuemax', String(p.ticks.length));
        ticksBox.setAttribute('aria-valuenow', String(hoverTick >= 0 ? hoverTick + 1 : Math.min(p.ticks.length, p.tickFocus[0] + 1)));
        ticksBox.setAttribute('aria-valuetext', text);
      }
    }
    draw();
  }

  function step(now) {
    const t = animDur <= 0 ? 1 : Math.max(0, Math.min(1, (now - animStart) / animDur));
    const e = 1 - Math.pow(1 - t, 3);
    cur.income = from.income + (target.income - from.income) * e;
    for (let i = 0; i < target.ticks.length; i++) {
      const start = from.ticks[i] ?? 0;
      cur.ticks[i] = start + (target.ticks[i] - start) * e;
    }
    paintValues();
    raf = t < 1 ? requestAnimationFrame(step) : 0;
  }

  function setMetric(nextMetric = metric, duration = dur(), fromZero = false) {
    metric = nextMetric === 'impact' ? 'impact' : 'total';
    syncButtons();
    const p = presets[metric];
    target = snapshot(p);
    from = fromZero ? { income: 0, ticks: p.ticks.map(() => 6) } : snapshot(cur);
    cur = snapshot(p);
    hoverTick = -1;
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
    stopReplay();
    if (reduced.matches) {
      theme = 'dark';
      setMetric('total', 0, false);
      return;
    }
    node.setAttribute('data-playing', 'true');
    const s = showTempo ? 1.45 : 1;
    theme = 'dark';
    setMetric('total', dur() + 120, true);
    const plan = [
      [1350, () => { hoverTick = Math.min(18, presets[metric].ticks.length - 1); paintValues(); }],
      [2000, () => { hoverTick = -1; paintValues(); }],
      [2650, () => setMetric('impact')],
      [3450, () => setTheme('light')],
      [4300, () => { theme = 'dark'; setMetric('total', dur(), false); stopReplay(); }]
    ];
    for (const [ms, fn] of plan) timers.push(setTimeout(fn, Math.round(ms * s)));
  }

  function bindScrub(boxEl, countFn, getIdx, setIdx) {
    if (!boxEl) return () => {};
    const onMove = e => {
      const rect = boxEl.getBoundingClientRect();
      if (!rect.width) return;
      stopReplay();
      const idx = Math.max(0, Math.min(countFn() - 1, Math.floor(((e.clientX - rect.left) / rect.width) * countFn())));
      if (idx !== getIdx()) setIdx(idx);
    };
    const onLeave = () => setIdx(-1);
    const onKey = e => {
      const n = countFn();
      const i = getIdx();
      if (e.key === 'ArrowRight') { e.preventDefault(); stopReplay(); setIdx(i < 0 ? 0 : Math.min(n - 1, i + 1)); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); stopReplay(); setIdx(i < 0 ? n - 1 : Math.max(0, i - 1)); }
      else if (e.key === 'Home') { e.preventDefault(); stopReplay(); setIdx(0); }
      else if (e.key === 'End') { e.preventDefault(); stopReplay(); setIdx(n - 1); }
      else if (e.key === 'Escape' && i >= 0) { e.preventDefault(); setIdx(-1); }
    };
    boxEl.addEventListener('pointermove', onMove);
    boxEl.addEventListener('pointerdown', onMove);
    boxEl.addEventListener('pointerleave', onLeave);
    boxEl.addEventListener('pointercancel', onLeave);
    boxEl.addEventListener('keydown', onKey);
    boxEl.addEventListener('blur', onLeave);
    return () => {
      boxEl.removeEventListener('pointermove', onMove);
      boxEl.removeEventListener('pointerdown', onMove);
      boxEl.removeEventListener('pointerleave', onLeave);
      boxEl.removeEventListener('pointercancel', onLeave);
      boxEl.removeEventListener('keydown', onKey);
      boxEl.removeEventListener('blur', onLeave);
    };
  }

  const unbind = bindScrub(ticksBox, () => presets[metric].ticks.length, () => hoverTick, idx => {
    hoverTick = idx;
    paintValues();
  });

  function onClick(e) {
    const btn = e.target.closest('button');
    if (!btn || !node.contains(btn)) return;
    stopReplay();
    if (btn.dataset.metric) setMetric(btn.dataset.metric);
    else if (btn.classList.contains('kinc-theme-btn')) setTheme(theme === 'dark' ? 'light' : 'dark');
  }
  function onKey(e) {
    if (e.key === 'Escape' && node.hasAttribute('data-playing')) {
      e.preventDefault();
      stopReplay();
    }
  }

  node.addEventListener('click', onClick);
  node.addEventListener('keydown', onKey);

  const ro = new ResizeObserver(draw);
  ro.observe(ticksCanvas);
  forced.addEventListener('change', draw);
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
      unbind();
      ro.disconnect();
      forced.removeEventListener('change', draw);
      node.removeEventListener('click', onClick);
      node.removeEventListener('keydown', onKey);
      reduced.removeEventListener('change', onReduced);
    }
  };
}
/* @end */

function mountDemo(root, params) {
  const board = root.querySelector('.kinc-board');
  const tools = root.querySelector('.kinc-tools');
  if (tools) tools.hidden = params.has('embed');
  const demo = mountKpiIncomeBars(board);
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
