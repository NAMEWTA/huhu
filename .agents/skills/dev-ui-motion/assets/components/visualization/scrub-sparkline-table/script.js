/* @part scrub-sparkline-table */
function mountScrubSparklineTable(root, options = {}) {
  const body = root.querySelector('[data-spark-rows]');
  const weekPill = root.querySelector('[data-week-pill]');
  const syncBtn = root.querySelector('[data-sync-btn]');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const spark = root.querySelector('[data-spark]').content.firstElementChild;

  const defaultWeeks = ['Sep 8', 'Sep 15', 'Sep 22', 'Sep 29', 'Oct 6', 'Oct 13', 'Oct 20', 'Oct 27', 'Nov 3', 'Nov 10', 'Nov 17', 'Nov 24'];
  const defaultRows = [
    {
      name: 'Alder & Sons', isYou: true,
      vis: [15, 14, 14, 13, 12, 11, 14, 17, 20, 22, 24, 26],
      kw:  [42, 48, 56, 65, 74, 88, 104, 123, 142, 161, 179, 182],
      ai:  [8,  12, 15, 19, 24, 30, 35, 41, 48, 54, 59, 60]
    },
    {
      name: 'Rosewell Drain Co.',
      vis: [31, 32, 32, 33, 33, 32, 32, 31, 31, 31, 30, 30],
      kw:  [260, 272, 281, 288, 294, 298, 302, 306, 310, 314, 318, 321],
      ai:  [54, 58, 60, 62, 65, 67, 68, 70, 72, 74, 75, 76]
    },
    {
      name: 'Bridge Street',
      vis: [25, 25, 24, 24, 24, 23, 22, 22, 21, 20, 19, 19],
      kw:  [234, 231, 228, 224, 221, 218, 216, 214, 211, 209, 206, 204],
      ai:  [56, 55, 55, 54, 53, 52, 52, 51, 51, 50, 49, 49]
    },
    {
      name: 'Tidewater Pipe',
      vis: [11, 12, 12, 12, 13, 13, 12, 12, 13, 13, 12, 12],
      kw:  [84, 86, 88, 90, 91, 93, 94, 95, 96, 98, 97, 97],
      ai:  [14, 15, 16, 16, 17, 18, 19, 19, 20, 21, 21, 21]
    }
  ];

  const weeks = Array.isArray(options.data?.weeks) ? options.data.weeks : defaultWeeks;
  const rows = Array.isArray(options.data?.rows) ? options.data.rows : defaultRows;
  const state = rows.map(() => ({ idx: -1 }));
  const rowRefs = [];
  const tipResetRafs = rows.map(() => 0);
  let syncRows = !!options.sync;
  let showTempo = false;
  const timers = [];

  function svgEl(tag, attrs = {}) {
    const node = document.createElementNS(spark.namespaceURI, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
    return node;
  }

  function rankAt(rIdx, w) {
    const val = rows[rIdx].vis[w];
    let rank = 1;
    for (let i = 0; i < rows.length; i++) {
      if (i !== rIdx && rows[i].vis[w] > val) rank += 1;
    }
    return rank;
  }

  function updateHeaderPill() {
    if (!weekPill) return;
    const live = state.find(s => s.idx >= 0);
    if (!live) {
      weekPill.textContent = `Latest · ${weeks.at(-1)}`;
      weekPill.setAttribute('data-live', 'false');
    } else {
      weekPill.textContent = `Week of ${weeks[live.idx]}`;
      weekPill.setAttribute('data-live', 'true');
    }
  }

  function updateRow(rIdx, weekIdx, showTip = true) {
    const r = rows[rIdx];
    const ref = rowRefs[rIdx];
    if (!ref) return;
    state[rIdx].idx = weekIdx;
    const isScrub = weekIdx >= 0;
    const w = isScrub ? weekIdx : weeks.length - 1;
    const curRank = rankAt(rIdx, w);
    const latestRank = rankAt(rIdx, weeks.length - 1);

    ref.rowEl.setAttribute('data-scrubbing', String(isScrub));
    ref.kwEl.textContent = String(r.kw[w]);
    const pct = r.ai[w];
    ref.aiPctEl.textContent = pct + '%';
    const lit = Math.round(pct / 10);
    ref.ticks.forEach((tick, i) => tick.classList.toggle('on', i < lit));
    ref.rankEl.textContent = '#' + curRank;
    ref.rankEl.setAttribute('data-shifted', String(isScrub && curRank !== latestRank));

    if (!isScrub) {
      ref.dot.setAttribute('visibility', 'hidden');
      ref.guide.setAttribute('visibility', 'hidden');
      ref.tip.hidden = true;
      return;
    }

    const x = (w / Math.max(1, weeks.length - 1)) * 120;
    const y = 23 - ((r.vis[w] - 8) / 28) * 18;
    ref.dot.setAttribute('cx', x.toFixed(1));
    ref.dot.setAttribute('cy', y.toFixed(1));
    ref.dot.setAttribute('visibility', 'visible');
    ref.guide.setAttribute('x1', x.toFixed(1));
    ref.guide.setAttribute('x2', x.toFixed(1));
    ref.guide.setAttribute('visibility', 'visible');
    ref.cell.setAttribute('aria-valuenow', String(w + 1));
    ref.cell.setAttribute('aria-valuetext', `${r.name}, Week of ${weeks[w]}: ${r.vis[w]}% visibility, ${r.kw[w]} keywords, ${pct}% AI, rank #${curRank}`);

    if (!showTip) {
      ref.tip.hidden = true;
      return;
    }

    ref.tipVis.textContent = `${r.vis[w]}% · #${curRank}`;
    ref.tipWk.textContent = `Week of ${weeks[w]}`;
    ref.tipBar.style.width = Math.min(100, Math.round((r.vis[w] / 36) * 100)) + '%';

    const wasHidden = ref.tip.hidden;
    if (wasHidden) {
      if (tipResetRafs[rIdx]) { cancelAnimationFrame(tipResetRafs[rIdx]); tipResetRafs[rIdx] = 0; }
      ref.tip.style.transition = 'none';
      ref.tip.setAttribute('data-below', String(rIdx === 0));
      ref.tip.hidden = false;
    }
    const cellRect = ref.cell.getBoundingClientRect();
    const cardRect = root.getBoundingClientRect();
    const tipW = ref.tip.offsetWidth || 120;
    const px = (w / Math.max(1, weeks.length - 1)) * cellRect.width;
    const minLeft = cardRect.left - cellRect.left + 8;
    const maxLeft = cardRect.right - cellRect.left - tipW - 8;
    const shift = Math.max(minLeft, Math.min(maxLeft, px - tipW / 2));
    ref.tip.style.transform = `translate3d(${shift.toFixed(1)}px, 0, 0)`;
    if (wasHidden) {
      void ref.tip.offsetWidth;
      tipResetRafs[rIdx] = requestAnimationFrame(() => { ref.tip.style.transition = ''; tipResetRafs[rIdx] = 0; });
    }
  }

  function applyScrub(rIdx, weekIdx, fromUser = false) {
    if (syncRows) {
      rows.forEach((_, i) => updateRow(i, weekIdx, i === rIdx));
    } else {
      updateRow(rIdx, weekIdx, true);
    }
    updateHeaderPill();
    if (fromUser) options.onScrub?.({ row: rIdx, week: weekIdx, sync: syncRows });
  }

  function clearAll() {
    rows.forEach((_, i) => updateRow(i, -1, false));
    updateHeaderPill();
  }

  function render() {
    if (!body) return;
    rowRefs.length = 0;
    body.replaceChildren(...rows.map((r, rIdx) => {
      const rowEl = document.createElement('div');
      rowEl.className = 'sst-tbl-row';
      rowEl.setAttribute('role', 'row');

      const biz = document.createElement('span');
      biz.className = 'sst-biz';
      biz.setAttribute('role', 'cell');
      biz.textContent = r.name;
      if (r.isYou) {
        const tag = document.createElement('span');
        tag.className = 'sst-you-tag';
        tag.textContent = 'you';
        biz.append(tag);
      }

      const cell = document.createElement('div');
      cell.className = 'sst-spark-cell';
      cell.setAttribute('role', 'slider');
      cell.tabIndex = 0;
      cell.dataset.ridx = String(rIdx);
      cell.setAttribute('aria-label', `${r.name} 12-week visibility trend`);
      cell.setAttribute('aria-valuemin', '1');
      cell.setAttribute('aria-valuemax', String(weeks.length));
      cell.setAttribute('aria-valuenow', String(weeks.length));

      const svg = spark.cloneNode();
      const pts = r.vis.map((v, i) => `${((i / Math.max(1, weeks.length - 1)) * 120).toFixed(1)},${(23 - ((v - 8) / 28) * 18).toFixed(1)}`).join(' ');
      svg.append(svgEl('polyline', {
        points: pts, fill: 'none', stroke: r.isYou ? '#171a20' : '#7b8391',
        'stroke-width': r.isYou ? '1.9' : '1.45', 'stroke-linejoin': 'round', 'stroke-linecap': 'round'
      }));
      const guide = svgEl('line', { x1: '0', x2: '0', y1: '2', y2: '26', stroke: '#94a3b8', 'stroke-width': '1', 'stroke-dasharray': '2 2', visibility: 'hidden' });
      const dot = svgEl('circle', { r: '3.2', fill: '#ffffff', stroke: '#171a20', 'stroke-width': '1.8', visibility: 'hidden' });
      svg.append(guide, dot);

      const tip = document.createElement('div');
      tip.className = 'sst-spark-tip';
      tip.hidden = true;
      const tipTop = document.createElement('div');
      tipTop.className = 'sst-spark-tip-top';
      const tipLbl = document.createElement('span');
      tipLbl.textContent = 'Visibility';
      const tipVis = document.createElement('strong');
      tipTop.append(tipLbl, tipVis);
      const tipWk = document.createElement('div');
      tipWk.className = 'sst-spark-tip-wk';
      const tipBarWrap = document.createElement('div');
      tipBarWrap.className = 'sst-spark-tip-bar';
      const tipBar = document.createElement('i');
      tipBarWrap.append(tipBar);
      tip.append(tipTop, tipWk, tipBarWrap);
      cell.append(svg, tip);

      const kwEl = document.createElement('span');
      kwEl.className = 'sst-kw-val';
      kwEl.setAttribute('role', 'cell');

      const aiCell = document.createElement('div');
      aiCell.className = 'sst-ai-cell';
      aiCell.setAttribute('role', 'cell');
      const ticksWrap = document.createElement('span');
      ticksWrap.className = 'sst-ai-ticks';
      ticksWrap.setAttribute('aria-hidden', 'true');
      const ticks = Array.from({ length: 10 }, () => document.createElement('i'));
      ticksWrap.append(...ticks);
      const aiPctEl = document.createElement('span');
      aiPctEl.className = 'sst-ai-pct';
      aiCell.append(ticksWrap, aiPctEl);

      const rankEl = document.createElement('span');
      rankEl.className = 'sst-rank';
      rankEl.setAttribute('role', 'cell');

      rowEl.append(biz, cell, kwEl, aiCell, rankEl);
      rowRefs.push({ rowEl, cell, kwEl, aiPctEl, rankEl, ticks, dot, guide, tip, tipVis, tipWk, tipBar });
      updateRow(rIdx, -1, false);
      return rowEl;
    }));
    updateHeaderPill();
  }

  function stopReplay() {
    while (timers.length) clearTimeout(timers.pop());
    root.removeAttribute('data-playing');
  }

  function setSync(next, fromUser = false) {
    syncRows = !!next;
    syncBtn?.setAttribute('aria-pressed', String(syncRows));
    clearAll();
    if (fromUser) options.onSyncChange?.(syncRows);
  }

  function onClick(e) {
    if (e.target.closest('[data-sync-btn]')) {
      stopReplay();
      setSync(!syncRows, true);
    }
  }

  function onPointer(e) {
    const cell = e.target.closest('.sst-spark-cell');
    if (!cell || !body?.contains(cell)) return;
    stopReplay();
    const rIdx = Number(cell.dataset.ridx);
    const rect = cell.getBoundingClientRect();
    if (!rect.width) return;
    const idx = Math.max(0, Math.min(weeks.length - 1, Math.round(((e.clientX - rect.left) / rect.width) * (weeks.length - 1))));
    if (state[rIdx].idx === idx) return;
    applyScrub(rIdx, idx, true);
  }

  function onOut(e) {
    const cell = e.target.closest('.sst-spark-cell');
    if (!cell || cell.contains(e.relatedTarget)) return;
    if (syncRows) clearAll();
    else { updateRow(Number(cell.dataset.ridx), -1, false); updateHeaderPill(); }
  }

  function onKey(e) {
    if (e.key === 'Escape' && root.hasAttribute('data-playing')) {
      e.preventDefault();
      stopReplay();
      return;
    }
    const cell = e.target.closest('.sst-spark-cell');
    if (!cell || !body?.contains(cell)) return;
    const rIdx = Number(cell.dataset.ridx);
    const cur = state[rIdx].idx;
    if (e.key === 'ArrowRight') { e.preventDefault(); stopReplay(); applyScrub(rIdx, cur < 0 ? 0 : Math.min(weeks.length - 1, cur + 1), true); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); stopReplay(); applyScrub(rIdx, cur < 0 ? weeks.length - 1 : Math.max(0, cur - 1), true); }
    else if (e.key === 'Home') { e.preventDefault(); stopReplay(); applyScrub(rIdx, 0, true); }
    else if (e.key === 'End') { e.preventDefault(); stopReplay(); applyScrub(rIdx, weeks.length - 1, true); }
    else if (e.key === 'Escape' && cur >= 0) {
      e.preventDefault();
      if (syncRows) clearAll();
      else { updateRow(rIdx, -1, false); updateHeaderPill(); }
    }
  }

  function setTempo(show) {
    showTempo = !!show;
    root.style.setProperty('--sst-dur', showTempo ? '760ms' : '420ms');
    if (showTempo) root.setAttribute('data-tempo', 'show');
    else root.removeAttribute('data-tempo');
  }

  function replay() {
    stopReplay();
    if (reduced.matches) {
      setSync(false, false);
      applyScrub(0, 5, false);
      return;
    }
    root.setAttribute('data-playing', 'true');
    const s = showTempo ? 1.5 : 1;
    setSync(false, false);
    const plan = [
      [320,  () => applyScrub(0, 1, false)],
      [960,  () => applyScrub(0, 5, false)],
      [1620, () => applyScrub(0, 9, false)],
      [2280, () => applyScrub(0, 11, false)],
      [2940, () => { setSync(true, false); applyScrub(0, 5, false); }],
      [3720, () => applyScrub(0, 10, false)],
      [4480, () => { setSync(false, false); clearAll(); stopReplay(); }]
    ];
    for (const [ms, fn] of plan) timers.push(setTimeout(fn, Math.round(ms * s)));
  }

  const onReduced = () => { if (reduced.matches) stopReplay(); };
  root.addEventListener('click', onClick);
  root.addEventListener('keydown', onKey);
  body?.addEventListener('pointermove', onPointer);
  body?.addEventListener('pointerdown', onPointer);
  body?.addEventListener('pointerout', onOut);
  reduced.addEventListener('change', onReduced);
  syncBtn?.setAttribute('aria-pressed', String(syncRows));
  render();

  return {
    scrubRow: (rIdx, wIdx) => applyScrub(rIdx, wIdx, false),
    setSync: next => setSync(next, false),
    clearAll,
    setTempo,
    replay,
    destroy() {
      stopReplay();
      for (const id of tipResetRafs) if (id) cancelAnimationFrame(id);
      root.removeEventListener('click', onClick);
      root.removeEventListener('keydown', onKey);
      body?.removeEventListener('pointermove', onPointer);
      body?.removeEventListener('pointerdown', onPointer);
      body?.removeEventListener('pointerout', onOut);
      reduced.removeEventListener('change', onReduced);
    }
  };
}
/* @end */

function mountDemo(root, params) {
  const card = root.querySelector('.sst-card');
  const tools = root.querySelector('.sst-tools');
  if (tools) tools.hidden = params.has('embed');
  const demo = mountScrubSparklineTable(card);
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
