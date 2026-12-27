/* @part dot-matrix-chart */
function mountDotMatrixChart(node, options = {}) {
  const box = node.querySelector('.dm-canvas-box');
  const canvas = node.querySelector('.dm-matrix-canvas');
  const tip = node.querySelector('.dm-tip');
  const readout = node.querySelector('[data-readout]');
  const sumEl = node.querySelector('[data-sum]');
  const titleEl = node.querySelector('[data-series-title]');
  const xaxisEl = node.querySelector('[data-xaxis]');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const forced = matchMedia('(forced-colors: active)');

  const ROWS = 11;
  const defaultDates = [
    'Mar 10', 'Mar 11', 'Mar 12', 'Mar 13', 'Mar 14', 'Mar 15', 'Mar 16',
    'Mar 17', 'Mar 18', 'Mar 19', 'Mar 20', 'Mar 21', 'Mar 22', 'Mar 23',
    'Mar 24', 'Mar 25', 'Mar 26', 'Mar 27', 'Mar 28', 'Mar 29', 'Mar 30',
    'Mar 31', 'Apr 1', 'Apr 2', 'Apr 3', 'Apr 4', 'Apr 5', 'Apr 6'
  ];
  const defaultSeries = {
    'total-daily':   [1, 3, 5, 4, 2, 1, 4, 6, 3, 7, 10, 8, 6, 3, 2, 1, 2, 4, 7, 9, 6, 4, 3, 2, 5, 6, 4, 2],
    'impact-daily':  [1, 2, 3, 2, 1, 2, 3, 4, 5, 6, 8, 6, 4, 2, 3, 4, 5, 6, 8, 7, 5, 3, 2, 4, 6, 5, 3, 2],
    'total-weekly':  [3, 4, 5, 4, 6, 5, 7, 8, 7, 9, 11, 9, 8, 6, 5, 6, 7, 8, 9, 10, 8, 7, 6, 5, 7, 8, 6, 5],
    'impact-weekly': [2, 3, 3, 4, 4, 5, 5, 6, 7, 7, 9, 8, 7, 5, 6, 7, 7, 8, 9, 8, 7, 6, 5, 6, 8, 7, 5, 4]
  };

  const seriesMap = { ...defaultSeries, ...(options.series || {}) };
  const dates = Array.isArray(options.dates) && options.dates.length ? options.dates : defaultDates;
  const unitScale = typeof options.unitScale === 'number' ? options.unitScale : 24;
  let columns;

  let metric = options.metric === 'impact' ? 'impact' : 'total';
  let gran = options.gran === 'weekly' ? 'weekly' : 'daily';
  let theme = options.theme === 'light' ? 'light' : 'dark';
  let showTempo = false;
  let active = -1;
  let raf = 0;
  let snapRaf = 0;
  let animStart = 0;
  let animDur = 440;
  const timers = [];

  function readSeries(m, g) {
    const raw = seriesMap[`${m}-${g}`] || seriesMap[m] || defaultSeries[`${m}-${g}`] || defaultSeries['total-daily'];
    columns = raw.length;
    return Array.from(raw, value => Number.isFinite(value) && value >= 0 ? value : null);
  }

  let toHeights = readSeries(metric, gran);
  let fromHeights = [...toHeights];
  let curHeights = [...toHeights];

  function totalOf(arr) {
    return arr.reduce((acc, v) => acc + (v ?? 0) * unitScale, 0);
  }

  let toSum = totalOf(toHeights);
  let fromSum = toSum;
  let curSum = toSum;

  function formatTotal(kVal) {
    if (typeof options.formatTotal === 'function') return options.formatTotal(kVal);
    return '$' + Number(kVal.toFixed(2)) + 'K';
  }

  function dur() { return showTempo ? 820 : 420; }

  function layoutMetrics(w, h) {
    const gap = Math.max(2, Math.min(5, w * 0.008));
    if (!columns) return { cell: 0, stepX: 0, stepY: 0 };
    const cellW = (w - gap * (columns - 1)) / columns;
    const cellH = (h - gap * (ROWS - 1)) / ROWS;
    const cell = Math.max(2, Math.min(cellW, cellH));
    const stepX = columns > 1 ? (w - cell) / (columns - 1) : 0;
    const stepY = ROWS > 1 ? (h - cell) / (ROWS - 1) : 0;
    const radius = Math.max(1.5, cell * 0.28);
    return { cell, stepX, stepY, radius };
  }

  function themeStyle() {
    if (forced.matches) {
      return {
        off: 'Canvas',
        offStroke: 'GrayText',
        accent: 'Highlight',
        accentHi: 'CanvasText',
        dim: 'GrayText',
        guide: 'GrayText',
        glow: 'transparent'
      };
    }
    const light = theme === 'light';
    return {
      off: light ? '#eaeef4' : '#222630',
      offStroke: '',
      accent: metric === 'impact' ? (light ? '#16a34a' : '#22c55e') : (light ? '#0b57ff' : '#1e6bff'),
      accentHi: metric === 'impact' ? (light ? '#15803d' : '#86efac') : (light ? '#3b82f6' : '#7cb2ff'),
      dim: metric === 'impact' ? (light ? '#bbf7d0' : '#164b30') : (light ? '#bfdbfe' : '#173676'),
      guide: light ? '#10182812' : '#ffffff14',
      glow: metric === 'impact' ? '#22c55e55' : '#2b70ff66'
    };
  }

  function renderXAxis() {
    node.querySelectorAll('.dm-yaxis span').forEach((label, i) => {
      const level = Math.round(ROWS * (3 - i) / 3);
      label.textContent = level ? '$' + Number((level * unitScale).toFixed(2)) + 'K' : '$0';
    });
    if (!xaxisEl) return;
    const picks = [0, Math.round((columns - 1) * 0.22), Math.round((columns - 1) * 0.48), Math.round((columns - 1) * 0.74), columns - 1];
    xaxisEl.replaceChildren(...[...new Set(columns ? picks : [])].map(i => {
      const span = document.createElement('span');
      span.textContent = dates[i] || `P${i + 1}`;
      return span;
    }));
  }

  function syncButtons() {
    node.setAttribute('data-theme', theme);
    for (const btn of node.querySelectorAll('[data-metric]')) {
      btn.setAttribute('aria-pressed', String(btn.dataset.metric === metric));
    }
    for (const btn of node.querySelectorAll('[data-gran]')) {
      btn.setAttribute('aria-pressed', String(btn.dataset.gran === gran));
    }
    const themeBtn = node.querySelector('.dm-theme-btn');
    if (themeBtn) {
      themeBtn.setAttribute('aria-pressed', String(theme === 'dark'));
      themeBtn.textContent = theme === 'dark' ? 'Dark' : 'Light';
    }
    if (titleEl) {
      titleEl.textContent = metric === 'impact' ? 'Attributed Impact' : 'Active Volume';
    }
  }

  function paintSum() {
    if (sumEl) sumEl.textContent = formatTotal(curSum);
  }

  function draw() {
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(rect.width * dpr));
    const h = Math.max(1, Math.round(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(w / rect.width, 0, 0, h / rect.height, 0, 0);
    ctx.clearRect(0, 0, rect.width, rect.height);

    const { cell, stepX, stepY, radius } = layoutMetrics(rect.width, rect.height);
    const colors = themeStyle();

    if (active >= 0) {
      const gx = active * stepX + cell / 2;
      ctx.save();
      if (forced.matches) ctx.globalAlpha = 0.25;
      ctx.fillStyle = colors.guide;
      ctx.beginPath();
      ctx.roundRect(gx - cell * 0.72, 0, cell * 1.44, rect.height, radius * 1.6);
      ctx.fill();
      ctx.restore();
    }

    for (let c = 0; c < columns; c++) {
      const val = Math.min(ROWS, curHeights[c] ?? 0);
      const fullRows = Math.floor(val);
      const frac = val - fullRows;
      const isFocus = active === c;
      const muted = active >= 0 && !isFocus;

      for (let r = 0; r < ROWS; r++) {
        const x = c * stepX;
        const y = rect.height - cell - r * stepY;
        ctx.beginPath();
        ctx.roundRect(x, y, cell, cell, radius);

        if (r < fullRows) {
          const isCrown = isFocus && r === fullRows - 1;
          ctx.fillStyle = isCrown ? colors.accentHi : (muted ? colors.dim : colors.accent);
          if (isCrown && !forced.matches) {
            ctx.save();
            ctx.shadowColor = colors.glow;
            ctx.shadowBlur = Math.max(6, cell * 0.9);
            ctx.fill();
            ctx.restore();
          } else {
            ctx.fill();
          }
        } else if (r === fullRows && frac > 0.04) {
          ctx.fillStyle = colors.off;
          ctx.fill();
          if (colors.offStroke) {
            ctx.strokeStyle = colors.offStroke;
            ctx.lineWidth = 0.8;
            ctx.stroke();
          }
          ctx.save();
          ctx.globalAlpha = frac;
          ctx.fillStyle = muted ? colors.dim : colors.accent;
          ctx.fill();
          ctx.restore();
        } else {
          ctx.fillStyle = colors.off;
          ctx.fill();
          if (colors.offStroke) {
            ctx.strokeStyle = colors.offStroke;
            ctx.lineWidth = 0.8;
            ctx.stroke();
          }
        }
      }
    }
  }

  function updateTip() {
    if (!tip || !box) return;
    if (snapRaf) { cancelAnimationFrame(snapRaf); snapRaf = 0; }
    if (active < 0) {
      tip.hidden = true;
      tip.removeAttribute('data-snap');
      if (readout) readout.textContent = `Hover or use ←/→ to inspect ${columns} periods`;
      return;
    }

    const level = toHeights[active];
    const amount = level == null ? '—' : '$' + Number((level * unitScale).toFixed(2)) + 'K';
    const prev = toHeights[active - 1];
    const chg = prev && level != null ? Math.round(((level - prev) / prev) * 100) : null;
    const label = metric === 'impact' ? 'Impact' : 'Total';
    const dStr = dates[active] || `Period ${active + 1}`;
    const date = gran === 'weekly' ? `Wk ${active + 1} · ${dStr}` : dStr;

    tip.querySelector('[data-tip-date]').textContent = date;
    tip.querySelector('[data-tip-label]').textContent = label;
    tip.querySelector('[data-tip-val]').textContent = amount;
    tip.querySelector('[data-tip-chg]').textContent = chg == null ? '—' : (chg >= 0 ? '+' : '') + chg + '%';
    const dot = tip.querySelector('[data-tip-dot]');
    if (dot) dot.style.background = metric === 'impact' ? '#22c55e' : '#1e6bff';

    const wasHidden = tip.hidden;
    if (wasHidden) {
      tip.setAttribute('data-snap', 'true');
      tip.hidden = false;
    }

    const rect = box.getBoundingClientRect();
    if (rect.width && rect.height) {
      const { cell, stepX, stepY } = layoutMetrics(rect.width, rect.height);
      const tipW = tip.offsetWidth || 108;
      const tipH = tip.offsetHeight || 54;
      const colCenterX = active * stepX + cell / 2;
      const litRows = Math.max(1, Math.min(ROWS, Math.ceil(level)));
      const topDotY = rect.height - cell - (litRows - 1) * stepY;

      const rightX = colCenterX + cell * 0.85 + 8;
      const leftX = colCenterX - cell * 0.85 - 8 - tipW;
      let tx;
      if (rightX + tipW <= rect.width - 4) tx = rightX;
      else if (leftX >= 4) tx = leftX;
      else tx = Math.max(4, Math.min(rect.width - tipW - 4, colCenterX - tipW / 2));

      let ty = topDotY - tipH * 0.35;
      if (tx < colCenterX + cell * 0.6 && tx + tipW > colCenterX - cell * 0.6) {
        ty = topDotY - tipH - 8;
      }
      ty = Math.max(4, Math.min(rect.height - tipH - 4, ty));
      tip.style.transform = `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0)`;
    }

    if (wasHidden) {
      void tip.offsetWidth;
      snapRaf = requestAnimationFrame(() => {
        snapRaf = 0;
        tip.removeAttribute('data-snap');
      });
    }

    box.setAttribute('aria-valuemax', String(columns));
    box.setAttribute('aria-valuenow', String(active + 1));
    box.setAttribute('aria-valuetext', `${date}: ${amount}`);
    if (readout) readout.textContent = `${date} · ${label} ${amount}`;
  }

  function step(now) {
    let done = true;
    const elapsed = now - animStart;
    const totalProgress = Math.max(0, Math.min(1, elapsed / Math.max(120, animDur)));
    const sumEase = 1 - Math.pow(1 - totalProgress, 3);
    curSum = fromSum + (toSum - fromSum) * sumEase;
    paintSum();

    for (let c = 0; c < columns; c++) {
      const delay = c * (animDur * 0.014);
      const local = Math.max(0, Math.min(1, (elapsed - delay) / Math.max(120, animDur * 0.62)));
      if (local < 1) done = false;
      const ease = 1 - Math.pow(1 - local, 3);
      curHeights[c] = fromHeights[c] + (toHeights[c] - fromHeights[c]) * ease;
    }
    if (totalProgress < 1) done = false;
    draw();
    if (!done) {
      raf = requestAnimationFrame(step);
    } else {
      curHeights = [...toHeights];
      curSum = toSum;
      paintSum();
      draw();
      raf = 0;
    }
  }

  function setData(nextMetric = metric, nextGran = gran, duration = dur(), fromZero = false) {
    metric = nextMetric === 'impact' ? 'impact' : 'total';
    gran = nextGran === 'weekly' ? 'weekly' : 'daily';
    syncButtons();
    toHeights = readSeries(metric, gran);
    active = Math.min(active, columns - 1);
    fromHeights = toHeights.map((_, i) => fromZero ? 0 : curHeights[i] ?? 0);
    curHeights = [...fromHeights];
    renderXAxis();
    box?.setAttribute('aria-valuemax', String(columns));
    toSum = totalOf(toHeights);
    fromSum = fromZero ? 0 : curSum;

    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    if (reduced.matches || duration <= 0) {
      curHeights = [...toHeights];
      curSum = toSum;
      paintSum();
      draw();
      updateTip();
      options.onChange?.({ metric, gran, theme });
      return;
    }
    animStart = performance.now();
    animDur = duration;
    raf = requestAnimationFrame(step);
    updateTip();
    options.onChange?.({ metric, gran, theme });
  }

  function setActive(index, fromUser = false) {
    active = index < 0 ? -1 : Math.max(0, Math.min(columns - 1, index));
    draw();
    updateTip();
    if (fromUser) {
      stopReplay();
      options.onInspect?.(active);
    }
  }

  function setTheme(nextTheme) {
    theme = nextTheme === 'light' ? 'light' : 'dark';
    syncButtons();
    draw();
    options.onChange?.({ metric, gran, theme });
  }

  function stopReplay() {
    while (timers.length) clearTimeout(timers.pop());
    node.removeAttribute('data-playing');
  }

  function setTempo(show) {
    showTempo = !!show;
    node.style.setProperty('--dm-dur', showTempo ? '820ms' : '420ms');
    if (showTempo) node.setAttribute('data-tempo', 'show');
    else node.removeAttribute('data-tempo');
  }

  function replay() {
    if (options.onChange) return;
    stopReplay();
    if (reduced.matches) {
      theme = 'dark';
      setData('total', 'daily', 0, false);
      setActive(10, false);
      return;
    }
    node.setAttribute('data-playing', 'true');
    const s = showTempo ? 1.45 : 1;
    theme = 'dark';
    setActive(-1, false);
    setData('total', 'daily', dur() + 80, true);
    const plan = [
      [620,  () => setActive(10, false)],
      [1300, () => setActive(19, false)],
      [1980, () => { setActive(-1, false); setData('impact', 'weekly', dur() + 60, false); }],
      [2800, () => setActive(18, false)],
      [3500, () => setTheme('light')],
      [4400, () => { theme = 'dark'; setData('total', 'daily', dur(), false); setActive(-1, false); stopReplay(); }]
    ];
    for (const [ms, fn] of plan) timers.push(setTimeout(fn, Math.round(ms * s)));
  }

  function onPointer(e) {
    const rect = box.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const { cell, stepX } = layoutMetrics(rect.width, rect.height);
    const localX = e.clientX - rect.left;
    const idx = stepX > 0 ? Math.round((localX - cell / 2) / stepX) : 0;
    setActive(Math.max(0, Math.min(columns - 1, idx)), true);
  }

  function onLeave() { setActive(-1, false); }

  function onBoxKey(e) {
    if (e.key === 'ArrowRight') { e.preventDefault(); setActive(active < 0 ? 0 : Math.min(columns - 1, active + 1), true); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); setActive(active < 0 ? columns - 1 : Math.max(0, active - 1), true); }
    else if (e.key === 'Home') { e.preventDefault(); setActive(0, true); }
    else if (e.key === 'End') { e.preventDefault(); setActive(columns - 1, true); }
    else if (e.key === 'Escape' && active >= 0) { e.preventDefault(); setActive(-1, true); }
  }

  function onClick(e) {
    const btn = e.target.closest('button');
    if (!btn || !node.contains(btn)) return;
    stopReplay();
    if (btn.dataset.metric) setData(btn.dataset.metric, gran);
    else if (btn.dataset.gran) setData(metric, btn.dataset.gran);
    else if (btn.classList.contains('dm-theme-btn')) setTheme(theme === 'dark' ? 'light' : 'dark');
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
      if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
        curHeights = [...toHeights];
        curSum = toSum;
        paintSum();
        draw();
      }
    }
  };
  const onForced = () => draw();

  box?.addEventListener('pointermove', onPointer);
  box?.addEventListener('pointerdown', onPointer);
  box?.addEventListener('pointerleave', onLeave);
  box?.addEventListener('pointercancel', onLeave);
  box?.addEventListener('keydown', onBoxKey);
  node.addEventListener('click', onClick);
  node.addEventListener('keydown', onBoardKey);
  reduced.addEventListener('change', onReduced);
  forced.addEventListener('change', onForced);

  const ro = new ResizeObserver(() => { draw(); updateTip(); });
  if (box) ro.observe(box);

  renderXAxis();
  syncButtons();
  paintSum();
  draw();

  return {
    setData,
    setActive,
    setTheme,
    setTempo,
    replay,
    redraw() { draw(); updateTip(); },
    destroy() {
      stopReplay();
      if (raf) cancelAnimationFrame(raf);
      if (snapRaf) cancelAnimationFrame(snapRaf);
      box?.removeEventListener('pointermove', onPointer);
      box?.removeEventListener('pointerdown', onPointer);
      box?.removeEventListener('pointerleave', onLeave);
      box?.removeEventListener('pointercancel', onLeave);
      box?.removeEventListener('keydown', onBoxKey);
      node.removeEventListener('click', onClick);
      node.removeEventListener('keydown', onBoardKey);
      reduced.removeEventListener('change', onReduced);
      forced.removeEventListener('change', onForced);
      ro.disconnect();
    }
  };
}
/* @end */

function mountDemo(root, params) {
  const board = root.querySelector('.dm-board');
  const tools = root.querySelector('.dm-tools');
  if (tools) tools.hidden = params.has('embed');
  const demo = mountDotMatrixChart(board);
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
