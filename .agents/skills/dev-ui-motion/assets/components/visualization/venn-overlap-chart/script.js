/* @part venn-overlap-chart */
let vocUid = 0;
function mountVennOverlapChart(root, options = {}) {
  const svg = root.querySelector('.voc-svg');
  const kickerEl = root.querySelector('[data-v-kicker]');
  const titleEl = root.querySelector('[data-v-title]');
  const countEl = root.querySelector('[data-v-count]');
  const pctEl = root.querySelector('[data-v-pct]');
  const subEl = root.querySelector('[data-v-sub]');
  const fillEl = root.querySelector('[data-v-fill]');
  const chipsEl = root.querySelector('[data-v-chips]');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const uid = 'voc-' + (++vocUid);
  const NS = svg.namespaceURI;

  const defaultData = {
    google: {
      summaryTitle: '203 searches to go after',
      summaryMetric: '385 total terms',
      summaryPct: 53,
      summarySub: 'Hover, click, or press Enter on any zone to inspect overlap',
      zones: {
        you:  { n: 64,  short: 'Only you', title: 'Your unique edge', count: '64 unique', sub: 'Only your site ranks on these queries', pct: 32 },
        both: { n: 118, short: 'Both', title: 'Head-to-head', count: '71 ahead of 118', sub: 'Both sites rank; you lead on 60%', pct: 60 },
        them: { n: 203, short: 'Only them', title: 'Easy to win', count: '31 of 203', sub: 'Only Rosewell ranks; 31 low-difficulty gaps', pct: 16 }
      }
    },
    ai: {
      summaryTitle: '142 AI prompts to capture',
      summaryMetric: '274 cited prompts',
      summaryPct: 52,
      summarySub: 'Hover, click, or press Enter on any zone to inspect AI citations',
      zones: {
        you:  { n: 48,  short: 'Only you', title: 'Your AI edge', count: '48 unique', sub: 'Only your brand is cited in AI answers', pct: 34 },
        both: { n: 84,  short: 'Both', title: 'Shared citations', count: '49 ahead of 84', sub: 'Both brands cited; you appear first 58%', pct: 58 },
        them: { n: 142, short: 'Only them', title: 'Fast gap', count: '44 of 142', sub: 'Only Rosewell cited; 44 quick-win prompts', pct: 31 }
      }
    }
  };
  const datasets = options.data && typeof options.data === 'object' ? { ...defaultData, ...options.data } : defaultData;
  const zoneOrder = ['you', 'both', 'them'];
  let ch = datasets[options.ch] ? options.ch : Object.keys(datasets)[0];
  let pinned = '';
  let hovered = '';
  let showTempo = false;
  let raf = 0;
  const timers = [];

  function svgEl(tag, attrs = {}) {
    const node = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
    return node;
  }

  function renderChips() {
    if (!chipsEl) return;
    const data = datasets[ch];
    chipsEl.replaceChildren(...zoneOrder.map(key => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'voc-chip';
      btn.dataset.zoneChip = key;
      btn.setAttribute('aria-pressed', String(pinned === key));
      btn.textContent = data.zones[key].short;
      return btn;
    }));
  }

  function updatePanel() {
    const data = datasets[ch];
    const focus = pinned || hovered;
    svg?.toggleAttribute('data-focus', !!focus);
    for (const z of svg?.querySelectorAll('.voc-zone') || []) {
      const hit = z.dataset.zone === focus;
      z.setAttribute('data-active', String(hit));
      z.setAttribute('aria-pressed', String(z.dataset.zone === pinned));
    }
    for (const chip of chipsEl?.querySelectorAll('.voc-chip') || []) {
      chip.setAttribute('aria-pressed', String(chip.dataset.zoneChip === pinned));
    }
    if (!focus) {
      if (kickerEl) kickerEl.textContent = 'OPPORTUNITY GAP';
      if (titleEl) titleEl.textContent = data.summaryTitle;
      if (countEl) countEl.textContent = data.summaryMetric;
      if (pctEl) pctEl.textContent = data.summaryPct + '%';
      if (subEl) subEl.textContent = data.summarySub;
      fillEl?.style.setProperty('--voc-share', data.summaryPct + '%');
      return;
    }
    const info = data.zones[focus];
    if (kickerEl) kickerEl.textContent = (pinned === focus ? 'LOCKED · ' : '') + info.short.toUpperCase();
    if (titleEl) titleEl.textContent = info.title;
    if (countEl) countEl.textContent = info.count;
    if (pctEl) pctEl.textContent = info.pct + '%';
    if (subEl) subEl.textContent = info.sub;
    fillEl?.style.setProperty('--voc-share', info.pct + '%');
  }

  function render(animate = false) {
    if (!svg) return;
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    const data = datasets[ch];
    renderChips();
    svg.replaceChildren();

    const lx = 94, ly = 83, lr = 56;
    const rx = 166, ry = 83, rr = 66;

    const defs = svgEl('defs');
    const maskLeft = svgEl('mask', { id: `${uid}-ml` });
    maskLeft.append(
      svgEl('rect', { x: '0', y: '0', width: '264', height: '166', fill: '#ffffff' }),
      svgEl('circle', { cx: String(rx), cy: String(ry), r: String(rr), fill: '#000000' })
    );
    const maskRight = svgEl('mask', { id: `${uid}-mr` });
    maskRight.append(
      svgEl('rect', { x: '0', y: '0', width: '264', height: '166', fill: '#ffffff' }),
      svgEl('circle', { cx: String(lx), cy: String(ly), r: String(lr), fill: '#000000' })
    );
    const clipLeft = svgEl('clipPath', { id: `${uid}-cl` });
    clipLeft.append(svgEl('circle', { cx: String(lx), cy: String(ly), r: String(lr) }));
    defs.append(maskLeft, maskRight, clipLeft);
    svg.append(defs);

    const gLeft = svgEl('g', {
      class: 'voc-zone', tabindex: '0', role: 'button', 'aria-pressed': String(pinned === 'you'),
      'data-zone': 'you', 'aria-label': `Only you: ${data.zones.you.n}`
    });
    gLeft.append(
      svgEl('circle', { class: 'voc-zone-shape', cx: String(lx), cy: String(ly), r: String(lr), fill: '#d6dce6', mask: `url(#${uid}-ml)` }),
      svgEl('circle', { class: 'voc-zone-ring', cx: String(lx), cy: String(ly), r: String(lr), mask: `url(#${uid}-ml)` })
    );

    const gRight = svgEl('g', {
      class: 'voc-zone', tabindex: '0', role: 'button', 'aria-pressed': String(pinned === 'them'),
      'data-zone': 'them', 'aria-label': `Only them: ${data.zones.them.n}`
    });
    gRight.append(
      svgEl('circle', { class: 'voc-zone-shape', cx: String(rx), cy: String(ry), r: String(rr), fill: '#eceff4', mask: `url(#${uid}-mr)` }),
      svgEl('circle', { class: 'voc-zone-ring', cx: String(rx), cy: String(ry), r: String(rr), mask: `url(#${uid}-mr)` })
    );

    const gMid = svgEl('g', {
      class: 'voc-zone', tabindex: '0', role: 'button', 'aria-pressed': String(pinned === 'both'),
      'data-zone': 'both', 'aria-label': `Both: ${data.zones.both.n}`
    });
    gMid.append(
      svgEl('circle', { class: 'voc-zone-shape', cx: String(rx), cy: String(ry), r: String(rr), fill: '#b3bccb', 'clip-path': `url(#${uid}-cl)` }),
      svgEl('circle', { class: 'voc-zone-ring', cx: String(rx), cy: String(ry), r: String(rr), 'clip-path': `url(#${uid}-cl)` })
    );

    const outlines = svgEl('g', { 'pointer-events': 'none' });
    outlines.append(
      svgEl('circle', { cx: String(lx), cy: String(ly), r: String(lr), fill: 'none', stroke: '#3f4654', 'stroke-width': '1.2', opacity: '0.8' }),
      svgEl('circle', { cx: String(rx), cy: String(ry), r: String(rr), fill: 'none', stroke: '#9ca3af', 'stroke-width': '1.15', opacity: '0.9' })
    );

    const labels = [
      { key: 'you', x: 67, y: 80, sub: 'only you', parent: gLeft },
      { key: 'both', x: 124, y: 80, sub: 'both', parent: gMid },
      { key: 'them', x: 191, y: 80, sub: 'only them', parent: gRight }
    ];
    const numNodes = {};
    for (const l of labels) {
      const nEl = svgEl('text', { x: String(l.x), y: String(l.y), 'text-anchor': 'middle', fill: '#171a20', 'font-size': '18', 'font-weight': '700' });
      nEl.textContent = String(animate && !reduced.matches ? 0 : data.zones[l.key].n);
      const sEl = svgEl('text', { x: String(l.x), y: String(l.y + 15), 'text-anchor': 'middle', fill: '#4b5563', 'font-size': '9.5' });
      sEl.textContent = l.sub;
      l.parent.append(nEl, sEl);
      numNodes[l.key] = nEl;
    }

    const headYou = svgEl('text', { x: String(lx - 10), y: '18', 'text-anchor': 'middle', fill: '#171a20', 'font-size': '10', 'font-weight': '650' });
    headYou.textContent = 'You';
    const headThem = svgEl('text', { x: String(rx + 12), y: '18', 'text-anchor': 'middle', fill: '#6b7280', 'font-size': '10', 'font-weight': '600' });
    headThem.textContent = 'Rosewell';

    svg.append(gLeft, gRight, gMid, outlines, headYou, headThem);
    updatePanel();

    if (animate && !reduced.matches) {
      const t0 = performance.now();
      const dur = showTempo ? 920 : 520;
      function tick(now) {
        const p = Math.max(0, Math.min(1, (now - t0) / dur));
        const e = 1 - Math.pow(1 - p, 3);
        for (const k of zoneOrder) {
          numNodes[k].textContent = String(Math.round(data.zones[k].n * e));
        }
        if (p < 1) raf = requestAnimationFrame(tick);
        else raf = 0;
      }
      raf = requestAnimationFrame(tick);
    }
  }

  function stopReplay() {
    while (timers.length) clearTimeout(timers.pop());
    root.removeAttribute('data-playing');
  }

  function setChannel(next, animate = true, fromUser = false) {
    ch = datasets[next] ? next : Object.keys(datasets)[0];
    for (const btn of root.querySelectorAll('[data-ch]')) {
      btn.setAttribute('aria-pressed', String(btn.dataset.ch === ch));
    }
    render(animate);
    if (fromUser) options.onChange?.({ ch });
  }

  function setFocus(zone) {
    const next = zoneOrder.includes(zone) ? zone : '';
    pinned = next;
    hovered = '';
    updatePanel();
  }

  function onClick(e) {
    const chBtn = e.target.closest('[data-ch]');
    if (chBtn && root.contains(chBtn)) {
      stopReplay();
      setChannel(chBtn.dataset.ch, true, true);
      return;
    }
    const chip = e.target.closest('[data-zone-chip]');
    if (chip && root.contains(chip)) {
      stopReplay();
      const z = chip.dataset.zoneChip;
      pinned = pinned === z ? '' : z;
      updatePanel();
      return;
    }
    const zoneEl = e.target.closest('.voc-zone');
    if (zoneEl && svg?.contains(zoneEl)) {
      stopReplay();
      const z = zoneEl.dataset.zone;
      pinned = pinned === z ? '' : z;
      updatePanel();
    }
  }

  function onOver(e) {
    const z = e.target.closest('.voc-zone');
    if (!z) return;
    const next = z.dataset.zone;
    if (hovered === next) return;
    stopReplay();
    hovered = next;
    updatePanel();
  }

  function onLeave() {
    if (!hovered) return;
    hovered = '';
    updatePanel();
  }

  function onFocusIn(e) {
    const z = e.target.closest('.voc-zone');
    if (!z) return;
    const next = z.dataset.zone;
    if (hovered === next) return;
    hovered = next;
    updatePanel();
  }

  function onFocusOut(e) {
    if (!svg?.contains(e.relatedTarget) && hovered) {
      hovered = '';
      updatePanel();
    }
  }

  function onKey(e) {
    if (e.key === 'Escape' && root.hasAttribute('data-playing')) {
      e.preventDefault();
      stopReplay();
      return;
    }
    const z = e.target.closest('.voc-zone');
    if (z && svg?.contains(z)) {
      const idx = zoneOrder.indexOf(z.dataset.zone);
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        stopReplay();
        pinned = pinned === z.dataset.zone ? '' : z.dataset.zone;
        updatePanel();
        return;
      }
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        const nextKey = zoneOrder[(idx + (e.key === 'ArrowRight' ? 1 : -1) + zoneOrder.length) % zoneOrder.length];
        svg.querySelector(`[data-zone="${nextKey}"]`)?.focus();
        return;
      }
      if (e.key === 'Escape' && (pinned || hovered)) {
        e.preventDefault();
        pinned = '';
        hovered = '';
        updatePanel();
        return;
      }
    }
    if (e.key === 'Escape' && pinned) {
      e.preventDefault();
      pinned = '';
      updatePanel();
    }
  }

  function setTempo(show) {
    showTempo = !!show;
    root.style.setProperty('--voc-dur', showTempo ? '760ms' : '420ms');
    if (showTempo) root.setAttribute('data-tempo', 'show');
    else root.removeAttribute('data-tempo');
  }

  function replay() {
    stopReplay();
    pinned = '';
    hovered = '';
    if (reduced.matches) {
      setChannel('google', false, false);
      setFocus('them');
      return;
    }
    root.setAttribute('data-playing', 'true');
    const s = showTempo ? 1.5 : 1;
    setChannel('google', true, false);
    const plan = [
      [780,  () => setFocus('you')],
      [1540, () => setFocus('both')],
      [2300, () => setFocus('them')],
      [3100, () => { setFocus(''); setChannel('ai', true, false); }],
      [3920, () => setFocus('them')],
      [4720, () => { setFocus(''); setChannel('google', true, false); stopReplay(); }]
    ];
    for (const [ms, fn] of plan) timers.push(setTimeout(fn, Math.round(ms * s)));
  }

  const onReduced = () => { if (reduced.matches) stopReplay(); };
  root.addEventListener('click', onClick);
  root.addEventListener('keydown', onKey);
  svg?.addEventListener('pointerover', onOver);
  svg?.addEventListener('pointerleave', onLeave);
  svg?.addEventListener('focusin', onFocusIn);
  svg?.addEventListener('focusout', onFocusOut);
  reduced.addEventListener('change', onReduced);
  render(false);

  return {
    setChannel: (next, animate = true) => setChannel(next, animate, false),
    setFocus,
    setTempo,
    replay,
    destroy() {
      stopReplay();
      if (raf) cancelAnimationFrame(raf);
      root.removeEventListener('click', onClick);
      root.removeEventListener('keydown', onKey);
      svg?.removeEventListener('pointerover', onOver);
      svg?.removeEventListener('pointerleave', onLeave);
      svg?.removeEventListener('focusin', onFocusIn);
      svg?.removeEventListener('focusout', onFocusOut);
      reduced.removeEventListener('change', onReduced);
    }
  };
}
/* @end */

function mountDemo(root, params) {
  const card = root.querySelector('.voc-card');
  const tools = root.querySelector('.voc-tools');
  if (tools) tools.hidden = params.has('embed');
  const demo = mountVennOverlapChart(card);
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
