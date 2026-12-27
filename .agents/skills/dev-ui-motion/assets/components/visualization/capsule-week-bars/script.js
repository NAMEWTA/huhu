/* @part capsule-week-bars */
function mountCapsuleWeekBars(root, options = {}) {
  const stage = root.querySelector('[data-cap-stage]');
  const headroom = root.querySelector('.cwb-headroom');
  const host = root.querySelector('[data-caps]');
  const tip = root.querySelector('[data-cap-tip]');
  const tipWeek = root.querySelector('[data-cap-week]');
  const tipVal = root.querySelector('[data-cap-val]');
  const tipDelta = root.querySelector('[data-cap-delta]');
  const totalEl = root.querySelector('[data-calls-total]');
  const gridTop = root.querySelector('[data-grid-top]');
  const gridMid = root.querySelector('[data-grid-mid]');
  const xaxis = root.querySelector('[data-xaxis]');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

  const defaultData = {
    recent: [
      { label: 'Sep 8', calls: 6, diff: 0 },
      { label: 'Sep 15', calls: 5, diff: -1 },
      { label: 'Sep 22', calls: 7, diff: 2 },
      { label: 'Sep 29', calls: 6, diff: -1 },
      { label: 'Oct 6', calls: 7, diff: 1 },
      { label: 'Oct 13', calls: 7, diff: 0 },
      { label: 'Oct 20', calls: 8, diff: 1 },
      { label: 'Oct 27', calls: 7, diff: -1 },
      { label: 'Nov 3', calls: 10, diff: 3 },
      { label: 'Nov 10', calls: 9, diff: -1 },
      { label: 'Nov 17', calls: 11, diff: 2 },
      { label: 'Nov 24', calls: 12, diff: 1 }
    ],
    prior: [
      { label: 'Jun 16', calls: 4, diff: 0 },
      { label: 'Jun 23', calls: 5, diff: 1 },
      { label: 'Jun 30', calls: 4, diff: -1 },
      { label: 'Jul 7', calls: 6, diff: 2 },
      { label: 'Jul 14', calls: 5, diff: -1 },
      { label: 'Jul 21', calls: 7, diff: 2 },
      { label: 'Jul 28', calls: 6, diff: -1 },
      { label: 'Aug 4', calls: 6, diff: 0 },
      { label: 'Aug 11', calls: 7, diff: 1 },
      { label: 'Aug 18', calls: 8, diff: 1 },
      { label: 'Aug 25', calls: 6, diff: -2 },
      { label: 'Sep 1', calls: 7, diff: 1 }
    ]
  };
  const datasets = options.data && typeof options.data === 'object' ? { ...defaultData, ...options.data } : defaultData;
  let period = datasets[options.period] ? options.period : Object.keys(datasets)[0];
  let active = -1;
  let focusIdx = 11;
  let showTempo = false;
  let delayTimer = 0;
  let tipResetRaf = 0;
  const bars = [];
  const timers = [];

  function clearStaggerDelays() {
    if (delayTimer) { clearTimeout(delayTimer); delayTimer = 0; }
    for (const bar of bars) bar.style.transitionDelay = '';
  }

  function ensureBars(count) {
    if (!host || bars.length === count) return;
    bars.length = 0;
    host.replaceChildren(...Array.from({ length: count }, (_, i) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cwb-cap';
      btn.dataset.capIdx = String(i);
      btn.tabIndex = i === Math.min(focusIdx, count - 1) ? 0 : -1;
      bars.push(btn);
      return btn;
    }));
  }

  function render(animate = false, fromZero = false) {
    if (!host) return;
    clearStaggerDelays();
    const weeks = datasets[period];
    ensureBars(weeks.length);
    const sum = weeks.reduce((a, b) => a + b.calls, 0);
    const maxV = Math.max(12, ...weeks.map(w => w.calls));
    if (totalEl) totalEl.textContent = `${sum} calls`;
    if (gridTop) gridTop.textContent = String(maxV);
    if (gridMid) gridMid.textContent = String(Math.round(maxV / 2));

    if (xaxis) {
      const idxs = [0, 3, 7, weeks.length - 1];
      xaxis.replaceChildren(...idxs.map(i => {
        const span = document.createElement('span');
        span.textContent = weeks[Math.min(i, weeks.length - 1)].label;
        return span;
      }));
    }

    const stepMs = showTempo ? 42 : 24;
    weeks.forEach((w, i) => {
      const btn = bars[i];
      const pct = Math.max(12, Math.round((w.calls / maxV) * 100));
      btn.toggleAttribute('data-recent', i >= weeks.length - 4);
      btn.setAttribute('aria-label', `Week of ${w.label}: ${w.calls} calls (${w.diff > 0 ? 'up ' + w.diff : (w.diff < 0 ? 'down ' + Math.abs(w.diff) : 'flat')})`);
      btn.dataset.targetH = pct + '%';
      if (fromZero && animate && !reduced.matches) {
        btn.style.transition = 'none';
        btn.style.setProperty('--cwb-h', '8%');
      } else {
        btn.style.transition = '';
        btn.style.transitionDelay = animate && !reduced.matches ? (i * stepMs) + 'ms' : '';
        btn.style.setProperty('--cwb-h', pct + '%');
      }
    });

    if (fromZero && animate && !reduced.matches) {
      requestAnimationFrame(() => requestAnimationFrame(() => {
        bars.forEach((bar, i) => {
          bar.style.transition = '';
          bar.style.transitionDelay = (i * stepMs) + 'ms';
          bar.style.setProperty('--cwb-h', bar.dataset.targetH);
        });
        delayTimer = setTimeout(clearStaggerDelays, (showTempo ? 780 : 420) + weeks.length * stepMs + 40);
      }));
    } else if (animate && !reduced.matches) {
      delayTimer = setTimeout(clearStaggerDelays, (showTempo ? 780 : 420) + weeks.length * stepMs + 40);
    }
    sync();
  }

  function sync() {
    const weeks = datasets[period];
    host?.toggleAttribute('data-focus', active >= 0);
    headroom?.setAttribute('data-active', String(active >= 0));
    bars.forEach((bar, i) => {
      bar.setAttribute('data-active', String(i === active));
      bar.tabIndex = i === focusIdx ? 0 : -1;
    });
    if (!tip || !headroom || !host) return;
    if (active < 0 || !weeks[active]) {
      tip.hidden = true;
      return;
    }
    const item = weeks[active];
    if (tipWeek) tipWeek.textContent = `Week of ${item.label}`;
    if (tipVal) tipVal.textContent = `${item.calls} calls`;
    if (tipDelta) {
      tipDelta.textContent = item.diff > 0 ? `Up ${item.diff}` : (item.diff < 0 ? `Down ${Math.abs(item.diff)}` : 'Flat');
      tipDelta.className = 'cwb-delta ' + (item.diff < 0 ? 'cwb-down' : (item.diff > 0 ? 'cwb-up' : 'cwb-flat'));
    }
    const wasHidden = tip.hidden;
    if (wasHidden) {
      if (tipResetRaf) { cancelAnimationFrame(tipResetRaf); tipResetRaf = 0; }
      tip.style.transition = 'none';
      tip.hidden = false;
    }
    const hrRect = headroom.getBoundingClientRect();
    const barRect = bars[active].getBoundingClientRect();
    const tipW = tip.offsetWidth || 156;
    const center = barRect.width ? (barRect.left + barRect.width / 2 - hrRect.left) : ((active + 0.5) / weeks.length) * hrRect.width;
    const left = Math.max(0, Math.min(Math.max(0, hrRect.width - tipW), center - tipW / 2));
    tip.style.transform = `translate3d(${left.toFixed(1)}px, -50%, 0)`;
    if (wasHidden) {
      void tip.offsetWidth;
      tipResetRaf = requestAnimationFrame(() => { tip.style.transition = ''; tipResetRaf = 0; });
    }
  }

  function stopReplay() {
    while (timers.length) clearTimeout(timers.pop());
    root.removeAttribute('data-playing');
  }

  function setPeriod(next, animate = true, fromUser = false) {
    period = datasets[next] ? next : Object.keys(datasets)[0];
    for (const btn of root.querySelectorAll('[data-period]')) {
      btn.setAttribute('aria-pressed', String(btn.dataset.period === period));
    }
    render(animate, false);
    if (fromUser) options.onChange?.({ period });
  }

  function setActive(index, fromUser = false, moveFocus = false) {
    const weeks = datasets[period];
    const next = index < 0 ? -1 : Math.max(0, Math.min(weeks.length - 1, index));
    if (next >= 0) focusIdx = next;
    if (next === active && !moveFocus) return;
    clearStaggerDelays();
    active = next;
    sync();
    if (moveFocus && next >= 0) bars[next]?.focus();
    if (fromUser) options.onInspect?.(active);
  }

  function onClick(e) {
    const pBtn = e.target.closest('[data-period]');
    if (pBtn && root.contains(pBtn)) {
      stopReplay();
      setPeriod(pBtn.dataset.period, true, true);
      return;
    }
    const bar = e.target.closest('.cwb-cap');
    if (bar && host.contains(bar)) {
      stopReplay();
      setActive(Number(bar.dataset.capIdx), true, false);
    }
  }

  function onOver(e) {
    const bar = e.target.closest('.cwb-cap');
    if (!bar || !host.contains(bar)) return;
    const idx = Number(bar.dataset.capIdx);
    if (active === idx) return;
    stopReplay();
    setActive(idx, true, false);
  }

  function onLeave() { setActive(-1, false, false); }

  function onFocusIn(e) {
    const bar = e.target.closest('.cwb-cap');
    if (!bar || !host.contains(bar)) return;
    const idx = Number(bar.dataset.capIdx);
    if (active === idx) return;
    setActive(idx, true, false);
  }

  function onFocusOut(e) {
    if (!host.contains(e.relatedTarget) && active >= 0) setActive(-1, false, false);
  }

  function onKey(e) {
    if (e.key === 'Escape' && root.hasAttribute('data-playing')) {
      e.preventDefault();
      stopReplay();
      return;
    }
    const bar = e.target.closest('.cwb-cap');
    if (!bar || !host.contains(bar)) return;
    const max = datasets[period].length - 1;
    const cur = Number(bar.dataset.capIdx);
    if (e.key === 'ArrowRight') { e.preventDefault(); stopReplay(); setActive(Math.min(max, cur + 1), true, true); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); stopReplay(); setActive(Math.max(0, cur - 1), true, true); }
    else if (e.key === 'Home') { e.preventDefault(); stopReplay(); setActive(0, true, true); }
    else if (e.key === 'End') { e.preventDefault(); stopReplay(); setActive(max, true, true); }
    else if (e.key === 'Escape' && active >= 0) { e.preventDefault(); setActive(-1, true, false); }
  }

  function setTempo(show) {
    showTempo = !!show;
    root.style.setProperty('--cwb-dur', showTempo ? '760ms' : '420ms');
    if (showTempo) root.setAttribute('data-tempo', 'show');
    else root.removeAttribute('data-tempo');
  }

  function replay() {
    stopReplay();
    if (reduced.matches) {
      setPeriod('recent', false, false);
      setActive(11, false, false);
      return;
    }
    root.setAttribute('data-playing', 'true');
    const s = showTempo ? 1.5 : 1;
    setActive(-1, false, false);
    period = 'recent';
    for (const btn of root.querySelectorAll('[data-period]')) {
      btn.setAttribute('aria-pressed', String(btn.dataset.period === period));
    }
    render(true, true);
    const plan = [
      [820,  () => setActive(8, false, false)],
      [1520, () => setActive(11, false, false)],
      [2260, () => { setActive(-1, false, false); setPeriod('prior', true, false); }],
      [3080, () => setActive(9, false, false)],
      [3900, () => { setActive(-1, false, false); setPeriod('recent', true, false); stopReplay(); }]
    ];
    for (const [ms, fn] of plan) timers.push(setTimeout(fn, Math.round(ms * s)));
  }

  const onReduced = () => { if (reduced.matches) { stopReplay(); clearStaggerDelays(); } };
  root.addEventListener('click', onClick);
  root.addEventListener('keydown', onKey);
  host?.addEventListener('pointerover', onOver);
  host?.addEventListener('focusin', onFocusIn);
  host?.addEventListener('focusout', onFocusOut);
  stage?.addEventListener('pointerleave', onLeave);
  reduced.addEventListener('change', onReduced);
  render(false, false);

  return {
    setPeriod: (next, animate = true) => setPeriod(next, animate, false),
    setActive: idx => setActive(idx, false, false),
    setTempo,
    replay,
    destroy() {
      stopReplay();
      clearStaggerDelays();
      if (tipResetRaf) cancelAnimationFrame(tipResetRaf);
      root.removeEventListener('click', onClick);
      root.removeEventListener('keydown', onKey);
      host?.removeEventListener('pointerover', onOver);
      host?.removeEventListener('focusin', onFocusIn);
      host?.removeEventListener('focusout', onFocusOut);
      stage?.removeEventListener('pointerleave', onLeave);
      reduced.removeEventListener('change', onReduced);
    }
  };
}
/* @end */

function mountDemo(root, params) {
  const card = root.querySelector('.cwb-card');
  const tools = root.querySelector('.cwb-tools');
  if (tools) tools.hidden = params.has('embed');
  const demo = mountCapsuleWeekBars(card);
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
