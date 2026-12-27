/* @part kpi-balance-dots */
function mountKpiBalanceDots(node, options = {}) {
  const balanceCard = node.querySelector('[data-kpi="balance"]');
  const dotsBox = node.querySelector('[data-dots-box]');
  const dotsCanvas = balanceCard?.querySelector('.kbdot-mini-dots');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const forced = matchMedia('(forced-colors: active)');

  const defaultData = {
    total: {
      balance: 24580,
      balanceDelta: '↑ 8.2%',
      balanceSub: 'Total balance · Focus peak',
      dots: [2, 3, 2, 1, 3, 2, 2, 1, 2, 4, 5, 3, 4, 3, 2, 3, 2, 2],
      dotFocus: [9, 13],
    },
    impact: {
      balance: 31420,
      balanceDelta: '↑ 12.4%',
      balanceSub: 'Net attributed · Peak cluster',
      dots: [1, 2, 2, 3, 2, 3, 4, 3, 2, 3, 3, 5, 5, 4, 5, 3, 3, 2],
      dotFocus: [11, 15],
    }
  };

  const presets = {
    total: { ...defaultData.total, ...(options.data?.total || {}) },
    impact: { ...defaultData.impact, ...(options.data?.impact || {}) }
  };

  let metric = options.metric === 'impact' ? 'impact' : 'total';
  let theme = options.theme === 'light' ? 'light' : 'dark';
  let showTempo = false;
  let hoverDot = -1;
  let raf = 0;
  let animStart = 0;
  let animDur = 380;
  const timers = [];

  function snapshot(p) {
    return { balance: p.balance, dots: [...p.dots] };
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
    const info = sizeCanvas(dotsCanvas);
    if (!info) return;
    const { ctx, width, height } = info;
    const p = presets[metric];
    const cols = cur.dots.length;
    const rows = 5;
    const gap = Math.max(2, width * 0.018);
    const size = Math.max(2, Math.min((width - gap * (cols - 1)) / cols, (height - gap * (rows - 1)) / rows));
    const totalW = cols * size + (cols - 1) * gap;
    const ox = (width - totalW) / 2;
    const light = theme === 'light';
    const offColor = forced.matches ? 'Canvas' : (light ? '#e8ebf2' : '#252934');
    const dimColor = forced.matches ? 'GrayText' : (light ? '#c1c7d4' : '#4a5262');
    const accent = forced.matches ? 'Highlight' : (metric === 'impact' ? '#22c55e' : '#ff6b1a');

    ctx.clearRect(0, 0, width, height);
    for (let c = 0; c < cols; c++) {
      const lit = cur.dots[c];
      const full = Math.floor(lit);
      const frac = lit - full;
      const inFocus = hoverDot >= 0 ? c === hoverDot : (c >= p.dotFocus[0] && c <= p.dotFocus[1]);
      for (let r = 0; r < rows; r++) {
        const y = height - (r + 1) * size - r * gap;
        const x = ox + c * (size + gap);
        ctx.beginPath();
        ctx.arc(x + size / 2, y + size / 2, size * 0.43, 0, Math.PI * 2);
        if (r < full) {
          ctx.fillStyle = inFocus ? accent : dimColor;
          ctx.fill();
        } else if (r === full && frac > 0.05) {
          ctx.fillStyle = offColor;
          ctx.fill();
          ctx.save();
          ctx.globalAlpha = frac;
          ctx.fillStyle = inFocus ? accent : dimColor;
          ctx.fill();
          ctx.restore();
        } else {
          ctx.fillStyle = offColor;
          ctx.fill();
          if (forced.matches) {
            ctx.strokeStyle = 'GrayText';
            ctx.lineWidth = 0.7;
            ctx.stroke();
          }
        }
      }
    }
  }

  function syncButtons() {
    node.setAttribute('data-theme', theme);
    for (const btn of node.querySelectorAll('[data-metric]')) {
      btn.setAttribute('aria-pressed', String(btn.dataset.metric === metric));
    }
    const themeBtn = node.querySelector('.kbdot-theme-btn');
    if (themeBtn) {
      themeBtn.setAttribute('aria-pressed', String(theme === 'dark'));
      themeBtn.textContent = theme === 'dark' ? 'Dark' : 'Light';
    }
  }

  function paintValues() {
    const p = presets[metric];
    if (balanceCard) {
      balanceCard.querySelector('[data-val]').textContent = formatUsd(cur.balance);
      balanceCard.querySelector('[data-delta]').textContent = p.balanceDelta;
      const text = hoverDot >= 0
        ? `Bucket ${hoverDot + 1}/${p.dots.length} · Level ${p.dots[hoverDot]}/5`
        : p.balanceSub;
      const sub = balanceCard.querySelector('[data-sub]');
      if (sub.textContent !== text) sub.textContent = text;
      if (dotsBox) {
        dotsBox.setAttribute('aria-valuemax', String(p.dots.length));
        dotsBox.setAttribute('aria-valuenow', String(hoverDot >= 0 ? hoverDot + 1 : Math.min(p.dots.length, p.dotFocus[0] + 1)));
        dotsBox.setAttribute('aria-valuetext', text);
      }
    }
    draw();
  }

  function step(now) {
    const t = animDur <= 0 ? 1 : Math.max(0, Math.min(1, (now - animStart) / animDur));
    const e = 1 - Math.pow(1 - t, 3);
    cur.balance = from.balance + (target.balance - from.balance) * e;
    for (let i = 0; i < target.dots.length; i++) {
      const start = from.dots[i] ?? 0;
      cur.dots[i] = start + (target.dots[i] - start) * e;
    }
    paintValues();
    raf = t < 1 ? requestAnimationFrame(step) : 0;
  }

  function setMetric(nextMetric = metric, duration = dur(), fromZero = false) {
    metric = nextMetric === 'impact' ? 'impact' : 'total';
    syncButtons();
    const p = presets[metric];
    target = snapshot(p);
    from = fromZero ? { balance: 0, dots: p.dots.map(() => 0) } : snapshot(cur);
    cur = snapshot(p);
    hoverDot = -1;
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
      [700, () => { hoverDot = Math.min(10, presets[metric].dots.length - 1); paintValues(); }],
      [1350, () => { hoverDot = -1; paintValues(); }],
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

  const unbind = bindScrub(dotsBox, () => presets[metric].dots.length, () => hoverDot, idx => {
    hoverDot = idx;
    paintValues();
  });

  function onClick(e) {
    const btn = e.target.closest('button');
    if (!btn || !node.contains(btn)) return;
    stopReplay();
    if (btn.dataset.metric) setMetric(btn.dataset.metric);
    else if (btn.classList.contains('kbdot-theme-btn')) setTheme(theme === 'dark' ? 'light' : 'dark');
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
  ro.observe(dotsCanvas);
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
  const board = root.querySelector('.kbdot-board');
  const tools = root.querySelector('.kbdot-tools');
  if (tools) tools.hidden = params.has('embed');
  const demo = mountKpiBalanceDots(board);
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
