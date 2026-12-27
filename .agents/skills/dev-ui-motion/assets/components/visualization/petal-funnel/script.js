/* @part petal-funnel */
let pfUidCounter = 0;
function mountPetalFunnel(node, options = {}) {
  const svg = node.querySelector('.pf-svg');
  const numEl = node.querySelector('[data-funnel-num]');
  const unitEl = node.querySelector('[data-funnel-unit]');
  const labelEl = node.querySelector('[data-funnel-label]');
  const noteEl = node.querySelector('[data-funnel-note]');
  const pillEl = node.querySelector('[data-funnel-pill]');
  const eyebrowEl = node.querySelector('[data-eyebrow]');
  const swatchEl = node.querySelector('[data-swatch]');
  const pillsEl = node.querySelector('[data-pills]');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const uid = 'pf-' + (++pfUidCounter);
  const NS = svg.namespaceURI;

  const defaultData = {
    all: {
      activeIds: ['scheduled', 'qualified'],
      petals: [
        { id: 'scheduled', label: 'Scheduled', val: 57, c1: '#86f660', c2: '#238b33', ink: '#0d2310', subInk: '#143318' },
        { id: 'qualified', label: 'Qualified', val: 38, c1: '#d8fb74', c2: '#75bf24', ink: '#172906', subInk: '#243c0c' },
        { id: 'followup',  label: 'Follow up', val: 12, c1: '#ffe07d', c2: '#d98a1c', ink: '#2f1a03', subInk: '#472806' },
        { id: 'pending',   label: 'Pending',   val: 8,  c1: '#85c8ff', c2: '#2563eb', ink: '#081b3b', subInk: '#102956' },
        { id: 'lost',      label: 'Lost',      val: 6,  c1: '#8d96a6', c2: '#3f4654', ink: '#f8fafc', subInk: '#e2e8f0' },
        { id: 'nocand',    label: 'No cand',   val: 4,  c1: '#ff966b', c2: '#c2410c', ink: '#fff7ed', subInk: '#ffedd5' }
      ]
    },
    q4: {
      activeIds: ['scheduled', 'qualified'],
      petals: [
        { id: 'scheduled', label: 'Scheduled', val: 75, c1: '#86f660', c2: '#238b33', ink: '#0d2310', subInk: '#143318' },
        { id: 'qualified', label: 'Qualified', val: 48, c1: '#d8fb74', c2: '#75bf24', ink: '#172906', subInk: '#243c0c' },
        { id: 'followup',  label: 'Follow up', val: 12, c1: '#ffe07d', c2: '#d98a1c', ink: '#2f1a03', subInk: '#472806' },
        { id: 'pending',   label: 'Pending',   val: 7,  c1: '#85c8ff', c2: '#2563eb', ink: '#081b3b', subInk: '#102956' },
        { id: 'lost',      label: 'Lost',      val: 5,  c1: '#8d96a6', c2: '#3f4654', ink: '#f8fafc', subInk: '#e2e8f0' },
        { id: 'nocand',    label: 'No cand',   val: 3,  c1: '#ff966b', c2: '#c2410c', ink: '#fff7ed', subInk: '#ffedd5' }
      ]
    }
  };

  function resolveData(input) {
    if (!input || typeof input !== 'object') return defaultData;
    return {
      all: input.all?.petals?.length ? input.all : defaultData.all,
      q4: input.q4?.petals?.length ? input.q4 : defaultData.q4
    };
  }

  const datasets = resolveData(options.data);
  let period = options.period === 'q4' ? 'q4' : 'all';
  let theme = options.theme === 'light' ? 'light' : 'dark';
  let showTempo = false;
  let pinned = '';
  let hovered = '';
  let raf = 0;
  let animStart = 0;
  let animDur = 460;
  let staggerBloom = false;
  const timers = [];

  const CX = 120, CY = 120, R_INNER = 16, R_MIN = 58, R_MAX = 104;
  let petalEls = [];
  let curRadii = [];
  let fromRadii = [];
  let toRadii = [];
  let curNum = 0;
  let fromNum = 0;
  let toNum = 0;

  function dur() { return showTempo ? 820 : 440; }
  function svgEl(tag, attrs = {}) {
    const el = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    return el;
  }

  function summarize(ds) {
    const total = ds.petals.reduce((s, p) => s + p.val, 0);
    const activeIds = ds.activeIds || [ds.petals[0]?.id, ds.petals[1]?.id];
    const activeSum = ds.petals.filter(p => activeIds.includes(p.id)).reduce((s, p) => s + p.val, 0);
    const convPct = total > 0 ? Math.round((activeSum / total) * 100) : 0;
    const maxVal = Math.max(1, ...ds.petals.map(p => p.val));
    return { total, activeSum, activeIds, convPct, maxVal };
  }

  function petalRadii(ds) {
    const { maxVal } = summarize(ds);
    return ds.petals.map(p => R_MIN + (R_MAX - R_MIN) * Math.sqrt(Math.max(0, p.val) / maxVal));
  }

  function pt(r, rad) {
    return [CX + Math.cos(rad) * r, CY + Math.sin(rad) * r];
  }

  function petalPath(amid, r, count) {
    const halfSpan = ((Math.PI * 2) / count) * 0.41;
    const stemHalf = halfSpan * 0.36;
    const shoulderR = Math.max(R_INNER + 8, r * 0.71);

    const [sx1, sy1] = pt(R_INNER, amid - stemHalf);
    const [sx2, sy2] = pt(R_INNER, amid + stemHalf);
    const [sh1x, sh1y] = pt(shoulderR, amid - halfSpan);
    const [sh2x, sh2y] = pt(shoulderR, amid + halfSpan);
    const [ax, ay] = pt(r, amid);

    const [lc1x, lc1y] = pt(R_INNER + (r - R_INNER) * 0.32, amid - halfSpan * 0.84);
    const [lc2x, lc2y] = pt(r * 0.52, amid - halfSpan * 1.03);
    const [cl1x, cl1y] = pt(r * 0.96, amid - halfSpan * 0.90);
    const [cl2x, cl2y] = pt(r * 1.02, amid - halfSpan * 0.38);

    const [cr1x, cr1y] = pt(r * 1.02, amid + halfSpan * 0.38);
    const [cr2x, cr2y] = pt(r * 0.96, amid + halfSpan * 0.90);
    const [rc1x, rc1y] = pt(r * 0.52, amid + halfSpan * 1.03);
    const [rc2x, rc2y] = pt(R_INNER + (r - R_INNER) * 0.32, amid + halfSpan * 0.84);

    return (
      `M ${sx1.toFixed(1)} ${sy1.toFixed(1)} ` +
      `C ${lc1x.toFixed(1)} ${lc1y.toFixed(1)} ${lc2x.toFixed(1)} ${lc2y.toFixed(1)} ${sh1x.toFixed(1)} ${sh1y.toFixed(1)} ` +
      `C ${cl1x.toFixed(1)} ${cl1y.toFixed(1)} ${cl2x.toFixed(1)} ${cl2y.toFixed(1)} ${ax.toFixed(1)} ${ay.toFixed(1)} ` +
      `C ${cr1x.toFixed(1)} ${cr1y.toFixed(1)} ${cr2x.toFixed(1)} ${cr2y.toFixed(1)} ${sh2x.toFixed(1)} ${sh2y.toFixed(1)} ` +
      `C ${rc1x.toFixed(1)} ${rc1y.toFixed(1)} ${rc2x.toFixed(1)} ${rc2y.toFixed(1)} ${sx2.toFixed(1)} ${sy2.toFixed(1)} Z`
    );
  }

  function buildSvg() {
    if (!svg) return;
    const ds = datasets[period];
    svg.replaceChildren();
    const defs = svgEl('defs');
    ds.petals.forEach((p, idx) => {
      const grad = svgEl('radialGradient', { id: `${uid}-g${idx}`, cx: '50%', cy: '50%', r: '78%' });
      grad.append(
        svgEl('stop', { offset: '0%', 'stop-color': p.c1, 'stop-opacity': '0.98' }),
        svgEl('stop', { offset: '100%', 'stop-color': p.c2, 'stop-opacity': '0.92' })
      );
      defs.append(grad);
    });
    svg.append(defs);

    for (const rr of [46, 74, 102]) {
      svg.append(svgEl('circle', { cx: CX, cy: CY, r: rr, class: 'pf-guide-ring', 'aria-hidden': 'true' }));
    }

    petalEls = ds.petals.map((p, idx) => {
      const g = svgEl('g', {
        class: 'pf-petal',
        tabindex: '0',
        role: 'button',
        'data-petal': p.id,
        'aria-pressed': 'false'
      });
      const path = svgEl('path', { class: 'pf-petal-shape', fill: `url(#${uid}-g${idx})` });
      const valText = svgEl('text', { 'text-anchor': 'middle', fill: p.ink, 'font-size': '13.5', 'font-weight': '750' });
      const subText = svgEl('text', { 'text-anchor': 'middle', fill: p.subInk, 'font-size': '8.5', 'font-weight': '600' });
      g.append(path, valText, subText);
      svg.append(g);
      return { g, path, valText, subText };
    });

    svg.append(svgEl('circle', { cx: CX, cy: CY, r: 13, class: 'pf-hub', 'aria-hidden': 'true' }));
  }

  function buildPills() {
    if (!pillsEl) return;
    const ds = datasets[period];
    if (pillsEl.children.length === ds.petals.length) {
      ds.petals.forEach((p, idx) => {
        const btn = pillsEl.children[idx];
        btn.dataset.pillId = p.id;
        btn.querySelector('i').style.background = p.c1;
        btn.querySelector('span').textContent = p.label;
        btn.querySelector('strong').textContent = String(p.val);
      });
      return;
    }
    pillsEl.replaceChildren(...ds.petals.map(p => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pf-pill-btn';
      btn.dataset.pillId = p.id;
      btn.setAttribute('aria-pressed', 'false');
      const dot = document.createElement('i');
      dot.style.background = p.c1;
      dot.setAttribute('aria-hidden', 'true');
      const name = document.createElement('span');
      name.textContent = p.label;
      const val = document.createElement('strong');
      val.textContent = String(p.val);
      btn.append(dot, name, val);
      return btn;
    }));
  }

  function paintPetals() {
    const ds = datasets[period];
    const { total } = summarize(ds);
    const n = ds.petals.length;
    ds.petals.forEach((p, idx) => {
      const el = petalEls[idx];
      if (!el) return;
      const amid = ((-90 + idx * (360 / n)) * Math.PI) / 180;
      const r = curRadii[idx] ?? R_MIN;
      el.path.setAttribute('d', petalPath(amid, r, n));
      const tr = Math.max(R_INNER + 16, r * 0.62);
      const [tx, ty] = pt(tr, amid);
      el.valText.setAttribute('x', tx.toFixed(1));
      el.valText.setAttribute('y', (ty - 1.5).toFixed(1));
      el.valText.textContent = String(p.val);
      el.subText.setAttribute('x', tx.toFixed(1));
      el.subText.setAttribute('y', (ty + 10.5).toFixed(1));
      el.subText.textContent = p.label;
      const share = total > 0 ? Math.round((p.val / total) * 100) : 0;
      el.g.setAttribute('aria-label', `${p.label}: ${p.val} consults (${share}%)`);
    });
  }

  function currentActive() { return pinned || hovered; }

  function targetHeroNumber() {
    const ds = datasets[period];
    const active = currentActive();
    const hit = ds.petals.find(p => p.id === active);
    return hit ? hit.val : summarize(ds).total;
  }

  function paintReadout(displayNum) {
    const ds = datasets[period];
    const { total, activeSum, activeIds, convPct } = summarize(ds);
    const active = currentActive();
    const hit = ds.petals.find(p => p.id === active);
    if (pillEl) pillEl.textContent = `${convPct}% active`;
    if (numEl) numEl.textContent = String(Math.round(displayNum));

    if (hit) {
      const share = total > 0 ? Math.round((hit.val / total) * 100) : 0;
      if (swatchEl) swatchEl.style.background = hit.c1;
      if (eyebrowEl) eyebrowEl.textContent = pinned === hit.id ? `${hit.label} · Pinned` : hit.label;
      if (unitEl) unitEl.textContent = hit.label.toLowerCase();
      if (labelEl) labelEl.textContent = `${share}% of total`;
      if (noteEl) noteEl.textContent = `${hit.val} of ${total} tracked consults`;
    } else {
      if (swatchEl) swatchEl.style.background = '#4ade80';
      if (eyebrowEl) eyebrowEl.textContent = period === 'q4' ? 'Q4 summary' : 'All statuses';
      if (unitEl) unitEl.textContent = 'consults';
      if (labelEl) labelEl.textContent = `${convPct}% active`;
      if (noteEl) noteEl.textContent = `${activeSum} of ${total} ${ds.petals.filter(p => activeIds.includes(p.id)).map(p => p.name || p.label).join(' or ')}`;
    }
  }

  function syncFocus(animateNumber = false) {
    const active = currentActive();
    svg?.toggleAttribute('data-focus', !!active);
    for (const { g } of petalEls) {
      const on = g.dataset.petal === active;
      g.setAttribute('data-active', String(on));
      g.setAttribute('aria-pressed', String(g.dataset.petal === pinned));
    }
    for (const btn of pillsEl?.querySelectorAll('.pf-pill-btn') || []) {
      btn.setAttribute('aria-pressed', String(btn.dataset.pillId === active));
    }
    toNum = targetHeroNumber();
    if (!animateNumber || reduced.matches) {
      curNum = toNum;
      paintReadout(curNum);
    } else if (!raf) {
      fromNum = curNum;
      fromRadii = [...curRadii];
      toRadii = [...curRadii];
      staggerBloom = false;
      animStart = performance.now();
      animDur = Math.min(260, dur());
      raf = requestAnimationFrame(step);
    }
  }

  function step(now) {
    let done = true;
    const elapsed = now - animStart;
    const tNum = animDur <= 0 ? 1 : Math.max(0, Math.min(1, elapsed / animDur));
    const eNum = 1 - Math.pow(1 - tNum, 3);
    curNum = fromNum + (toNum - fromNum) * eNum;
    if (tNum < 1) done = false;

    for (let i = 0; i < toRadii.length; i++) {
      const delay = staggerBloom ? i * (animDur * 0.08) : 0;
      const span = staggerBloom ? Math.max(180, animDur * 0.72) : Math.max(120, animDur);
      const local = Math.max(0, Math.min(1, (elapsed - delay) / span));
      if (local < 1) done = false;
      const ease = 1 - Math.pow(1 - local, 3);
      curRadii[i] = (fromRadii[i] ?? R_INNER) + (toRadii[i] - (fromRadii[i] ?? R_INNER)) * ease;
    }

    paintPetals();
    paintReadout(curNum);
    if (!done) {
      raf = requestAnimationFrame(step);
    } else {
      curRadii = [...toRadii];
      curNum = toNum;
      paintPetals();
      paintReadout(curNum);
      raf = 0;
    }
  }

  function syncControls() {
    node.setAttribute('data-theme', theme);
    for (const btn of node.querySelectorAll('[data-period]')) {
      btn.setAttribute('aria-pressed', String(btn.dataset.period === period));
    }
    const themeBtn = node.querySelector('.pf-theme-btn');
    if (themeBtn) {
      themeBtn.setAttribute('aria-pressed', String(theme === 'dark'));
      themeBtn.textContent = theme === 'dark' ? 'Dark' : 'Light';
    }
  }

  function setPeriod(nextPeriod = period, bloom = false) {
    period = nextPeriod === 'q4' ? 'q4' : 'all';
    syncControls();
    buildPills();
    const ds = datasets[period];
    toRadii = petalRadii(ds);
    toNum = targetHeroNumber();
    fromRadii = bloom ? ds.petals.map(() => R_INNER + 4) : (curRadii.length === toRadii.length ? [...curRadii] : [...toRadii]);
    fromNum = bloom ? 0 : curNum;
    staggerBloom = !!bloom;

    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    if (reduced.matches) {
      curRadii = [...toRadii];
      curNum = toNum;
      paintPetals();
      syncFocus(false);
      options.onChange?.({ period, theme });
      return;
    }
    animStart = performance.now();
    animDur = bloom ? dur() + 140 : dur();
    syncFocus(false);
    raf = requestAnimationFrame(step);
    options.onChange?.({ period, theme });
  }

  function setFocus(id) {
    pinned = id || '';
    hovered = '';
    syncFocus(true);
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
    node.style.setProperty('--pf-dur', showTempo ? '820ms' : '420ms');
    if (showTempo) node.setAttribute('data-tempo', 'show');
    else node.removeAttribute('data-tempo');
  }

  function replay() {
    if (options.onChange) return;
    stopReplay();
    if (reduced.matches) {
      theme = 'dark';
      pinned = '';
      hovered = '';
      setPeriod('all', false);
      return;
    }
    node.setAttribute('data-playing', 'true');
    const s = showTempo ? 1.45 : 1;
    theme = 'dark';
    pinned = '';
    hovered = '';
    setPeriod('all', true);
    const plan = [
      [860,  () => setFocus('scheduled')],
      [1580, () => setFocus('qualified')],
      [2300, () => { pinned = ''; hovered = ''; setPeriod('q4', false); }],
      [3100, () => setFocus('scheduled')],
      [3850, () => { pinned = ''; hovered = ''; syncFocus(true); setTheme('light'); }],
      [4700, () => { theme = 'dark'; setPeriod('all', false); stopReplay(); }]
    ];
    for (const [ms, fn] of plan) timers.push(setTimeout(fn, Math.round(ms * s)));
  }

  function onSvgOver(e) {
    const g = e.target.closest('.pf-petal');
    if (g) { hovered = g.dataset.petal; syncFocus(false); }
  }
  function onSvgLeave() { hovered = ''; syncFocus(false); }
  function onSvgClick(e) {
    const g = e.target.closest('.pf-petal');
    if (!g) return;
    stopReplay();
    pinned = pinned === g.dataset.petal ? '' : g.dataset.petal;
    syncFocus(true);
  }
  function onSvgFocusIn(e) {
    const g = e.target.closest('.pf-petal');
    if (g) { hovered = g.dataset.petal; syncFocus(false); }
  }
  function onSvgFocusOut(e) {
    if (!svg.contains(e.relatedTarget)) { hovered = ''; syncFocus(false); }
  }
  function onSvgKey(e) {
    const g = e.target.closest('.pf-petal');
    if (!g) return;
    const idx = petalEls.findIndex(item => item.g === g);
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      stopReplay();
      pinned = pinned === g.dataset.petal ? '' : g.dataset.petal;
      syncFocus(true);
    } else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      stopReplay();
      petalEls[(idx + 1) % petalEls.length]?.g.focus();
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      stopReplay();
      petalEls[(idx - 1 + petalEls.length) % petalEls.length]?.g.focus();
    } else if (e.key === 'Escape' && (pinned || hovered)) {
      e.preventDefault();
      pinned = '';
      hovered = '';
      syncFocus(true);
    }
  }

  function onNodeClick(e) {
    const pill = e.target.closest('[data-pill-id]');
    if (pill && pillsEl?.contains(pill)) {
      stopReplay();
      pinned = pinned === pill.dataset.pillId ? '' : pill.dataset.pillId;
      syncFocus(true);
      return;
    }
    const btn = e.target.closest('button');
    if (!btn || !node.contains(btn)) return;
    if (btn.dataset.period) { stopReplay(); setPeriod(btn.dataset.period, false); }
    else if (btn.classList.contains('pf-theme-btn')) { stopReplay(); setTheme(theme === 'dark' ? 'light' : 'dark'); }
  }
  function onPillOver(e) {
    const pill = e.target.closest('[data-pill-id]');
    if (pill) { hovered = pill.dataset.pillId; syncFocus(false); }
  }
  function onPillLeave() { hovered = ''; syncFocus(false); }
  function onBoardKey(e) {
    if (e.key === 'Escape' && (node.hasAttribute('data-playing') || pinned)) {
      e.preventDefault();
      stopReplay();
      pinned = '';
      hovered = '';
      syncFocus(true);
    }
  }
  const onReduced = () => {
    if (reduced.matches) {
      stopReplay();
      if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
        curRadii = [...toRadii];
        curNum = toNum;
        paintPetals();
        paintReadout(curNum);
      }
    }
  };

  svg?.addEventListener('pointerover', onSvgOver);
  svg?.addEventListener('pointerleave', onSvgLeave);
  svg?.addEventListener('click', onSvgClick);
  svg?.addEventListener('focusin', onSvgFocusIn);
  svg?.addEventListener('focusout', onSvgFocusOut);
  svg?.addEventListener('keydown', onSvgKey);
  pillsEl?.addEventListener('pointerover', onPillOver);
  pillsEl?.addEventListener('pointerleave', onPillLeave);
  node.addEventListener('click', onNodeClick);
  node.addEventListener('keydown', onBoardKey);
  reduced.addEventListener('change', onReduced);

  buildSvg();
  buildPills();
  curRadii = petalRadii(datasets[period]);
  toRadii = [...curRadii];
  curNum = summarize(datasets[period]).total;
  toNum = curNum;
  syncControls();
  paintPetals();
  syncFocus(false);

  return {
    setPeriod,
    setFocus,
    setTheme,
    setTempo,
    replay,
    destroy() {
      stopReplay();
      if (raf) cancelAnimationFrame(raf);
      svg?.removeEventListener('pointerover', onSvgOver);
      svg?.removeEventListener('pointerleave', onSvgLeave);
      svg?.removeEventListener('click', onSvgClick);
      svg?.removeEventListener('focusin', onSvgFocusIn);
      svg?.removeEventListener('focusout', onSvgFocusOut);
      svg?.removeEventListener('keydown', onSvgKey);
      pillsEl?.removeEventListener('pointerover', onPillOver);
      pillsEl?.removeEventListener('pointerleave', onPillLeave);
      node.removeEventListener('click', onNodeClick);
      node.removeEventListener('keydown', onBoardKey);
      reduced.removeEventListener('change', onReduced);
    }
  };
}
/* @end */

function mountDemo(root, params) {
  const board = root.querySelector('.pf-board');
  const tools = root.querySelector('.pf-tools');
  if (tools) tools.hidden = params.has('embed');
  const demo = mountPetalFunnel(board);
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
