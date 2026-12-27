/* @part concentric-intent-arcs */
function mountConcentricIntentArcs(root, options = {}) {
  const svg = root.querySelector('.cia-svg');
  const rowsEl = root.querySelector('[data-arc-rows]');
  const pctEl = root.querySelector('[data-arc-pct]');
  const lblEl = root.querySelector('[data-arc-lbl]');
  const totalEl = root.querySelector('[data-intent-total]');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const NS = svg.namespaceURI;

  const defaultSets = {
    ideas: [
      { id: 'hire', name: 'Ready to hire', short: 'Hire', sub: 'emergency, near me', count: 92, color: '#20242c', r: 74 },
      { id: 'comp', name: 'Comparing', short: 'Compare', sub: 'cost, best, reviews', count: 40, color: '#6b7280', r: 57 },
      { id: 'learn', name: 'Learning', short: 'Learn', sub: 'how to, why', count: 18, color: '#aeb5c2', r: 40 }
    ],
    questions: [
      { id: 'hire', name: 'Ready to hire', short: 'Hire', sub: 'urgent repair quotes', count: 34, color: '#20242c', r: 74 },
      { id: 'comp', name: 'Comparing', short: 'Compare', sub: 'brand & warranty', count: 52, color: '#6b7280', r: 57 },
      { id: 'learn', name: 'Learning', short: 'Learn', sub: 'DIY steps & causes', count: 64, color: '#aeb5c2', r: 40 }
    ],
    saved: [
      { id: 'hire', name: 'Ready to hire', short: 'Hire', sub: 'bookmarked money terms', count: 29, color: '#20242c', r: 74 },
      { id: 'comp', name: 'Comparing', short: 'Compare', sub: 'shortlist pages', count: 12, color: '#6b7280', r: 57 },
      { id: 'learn', name: 'Learning', short: 'Learn', sub: 'supporting guides', count: 6, color: '#aeb5c2', r: 40 }
    ]
  };
  const sets = options.data && typeof options.data === 'object' ? { ...defaultSets, ...options.data } : defaultSets;
  let tab = sets[options.tab] ? options.tab : Object.keys(sets)[0];
  let hovered = '';
  let pinned = '';
  let showTempo = false;
  let pctRaf = 0;
  let curPct = 0;
  const arcRefs = [];
  const rowRefs = [];
  const timers = [];

  function svgEl(tag, attrs = {}) {
    const node = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
    return node;
  }

  function buildDom() {
    const items = sets[tab];
    if (svg && arcRefs.length !== items.length) {
      svg.replaceChildren();
      arcRefs.length = 0;
      for (const item of items) {
        const c = 2 * Math.PI * item.r;
        svg.append(svgEl('circle', { class: 'cia-track', cx: '90', cy: '90', r: String(item.r) }));
        const arc = svgEl('circle', {
          class: 'cia-fill', cx: '90', cy: '90', r: String(item.r),
          stroke: item.color, 'stroke-dasharray': c.toFixed(1), 'stroke-dashoffset': c.toFixed(1),
          'data-arc-id': item.id
        });
        svg.append(arc);
        arcRefs.push({ arc, c });
      }
    }
    if (rowsEl && rowRefs.length !== items.length) {
      rowsEl.replaceChildren();
      rowRefs.length = 0;
      for (const item of items) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'cia-row';
        btn.dataset.arcId = item.id;
        btn.setAttribute('aria-pressed', 'false');

        const dot = document.createElement('i');
        dot.style.background = item.color;
        dot.setAttribute('aria-hidden', 'true');

        const txt = document.createElement('span');
        txt.className = 'cia-row-txt';
        const strong = document.createElement('strong');
        const sub = document.createElement('span');
        txt.append(strong, sub);

        const stat = document.createElement('span');
        stat.className = 'cia-row-stat';
        const em = document.createElement('em');
        const pct = document.createElement('b');
        stat.append(em, pct);

        btn.append(dot, txt, stat);
        rowsEl.append(btn);
        rowRefs.push({ btn, dot, strong, sub, em, pct });
      }
    }
  }

  function rollCenterPct(targetPct, label, instant) {
    if (lblEl) lblEl.textContent = label;
    if (pctRaf) { cancelAnimationFrame(pctRaf); pctRaf = 0; }
    if (instant || reduced.matches) {
      curPct = targetPct;
      if (pctEl) pctEl.textContent = Math.round(curPct) + '%';
      return;
    }
    const startPct = curPct;
    const t0 = performance.now();
    const dur = showTempo ? 600 : 320;
    function tick(now) {
      const p = Math.max(0, Math.min(1, (now - t0) / dur));
      const e = 1 - Math.pow(1 - p, 3);
      curPct = startPct + (targetPct - startPct) * e;
      if (pctEl) pctEl.textContent = Math.round(curPct) + '%';
      if (p < 1) pctRaf = requestAnimationFrame(tick);
      else pctRaf = 0;
    }
    pctRaf = requestAnimationFrame(tick);
  }

  function currentFocus() { return pinned || hovered; }

  function syncFocus(instant = false) {
    const focus = currentFocus();
    const items = sets[tab];
    const total = items.reduce((s, i) => s + i.count, 0);
    svg?.toggleAttribute('data-focus', !!focus);
    rowsEl?.toggleAttribute('data-focus', !!focus);
    arcRefs.forEach((ref, i) => {
      const id = items[i]?.id || '';
      ref.arc.setAttribute('data-active', String(id === focus));
    });
    rowRefs.forEach((ref, i) => {
      const id = items[i]?.id || '';
      ref.btn.setAttribute('data-active', String(id === focus));
      ref.btn.setAttribute('aria-pressed', String(id === pinned));
    });
    const hit = items.find(i => i.id === focus) || items[0];
    const targetPct = Math.round((hit.count / (total || 1)) * 100);
    rollCenterPct(targetPct, hit.short, instant);
  }

  function applyTab(animate = true, fromZero = false) {
    buildDom();
    const items = sets[tab];
    const total = items.reduce((s, i) => s + i.count, 0);
    if (totalEl) totalEl.textContent = `${total} ${tab} by search intent`;

    items.forEach((item, i) => {
      const share = total ? item.count / total : 0;
      const pct = Math.round(share * 100);
      const aRef = arcRefs[i];
      if (aRef) {
        aRef.arc.style.visibility = share ? 'visible' : 'hidden';
        aRef.arc.style.strokeLinecap = share < .06 ? 'butt' : 'round';
        aRef.arc.dataset.arcId = item.id;
        aRef.arc.setAttribute('stroke', item.color);
        const targetOffset = aRef.c * (1 - share);
        if (fromZero && animate && !reduced.matches) {
          aRef.arc.style.transition = 'none';
          aRef.arc.setAttribute('stroke-dashoffset', aRef.c.toFixed(1));
          aRef.arc.dataset.targetOffset = targetOffset.toFixed(1);
        } else {
          aRef.arc.style.transition = '';
          aRef.arc.setAttribute('stroke-dashoffset', targetOffset.toFixed(1));
        }
      }
      const rRef = rowRefs[i];
      if (rRef) {
        rRef.btn.dataset.arcId = item.id;
        rRef.dot.style.background = item.color;
        rRef.strong.textContent = item.name;
        rRef.sub.textContent = item.sub;
        rRef.em.textContent = String(item.count);
        rRef.pct.textContent = pct + '%';
      }
    });

    if (fromZero && animate && !reduced.matches) {
      requestAnimationFrame(() => requestAnimationFrame(() => {
        for (const aRef of arcRefs) {
          aRef.arc.style.transition = '';
          aRef.arc.setAttribute('stroke-dashoffset', aRef.arc.dataset.targetOffset);
        }
      }));
    }
    syncFocus(!animate);
  }

  function stopReplay() {
    while (timers.length) clearTimeout(timers.pop());
    root.removeAttribute('data-playing');
  }

  function setTab(next, animate = true, fromUser = false) {
    tab = sets[next] ? next : Object.keys(sets)[0];
    for (const btn of root.querySelectorAll('[data-tab]')) {
      const sel = btn.dataset.tab === tab;
      btn.setAttribute('aria-selected', String(sel));
      btn.tabIndex = sel ? 0 : -1;
    }
    applyTab(animate, false);
    if (fromUser) options.onChange?.({ tab });
  }

  function setFocus(id) {
    const next = id || '';
    if (pinned === next && !hovered) return;
    pinned = next;
    hovered = '';
    syncFocus(false);
  }

  function onClick(e) {
    const tabBtn = e.target.closest('[data-tab]');
    if (tabBtn && root.contains(tabBtn)) {
      stopReplay();
      setTab(tabBtn.dataset.tab, true, true);
      return;
    }
    const arcTarget = e.target.closest('[data-arc-id]');
    if (arcTarget && root.contains(arcTarget)) {
      stopReplay();
      const id = arcTarget.dataset.arcId;
      pinned = pinned === id ? '' : id;
      syncFocus(false);
      options.onSelect?.(pinned);
    }
  }

  function onOver(e) {
    const target = e.target.closest('[data-arc-id]');
    if (!target || !root.contains(target)) return;
    const id = target.dataset.arcId;
    if (hovered === id) return;
    stopReplay();
    hovered = id;
    syncFocus(false);
  }

  function onLeave() {
    if (!hovered) return;
    hovered = '';
    syncFocus(false);
  }

  function onFocusIn(e) {
    const target = e.target.closest('[data-arc-id]');
    if (!target || !root.contains(target)) return;
    const id = target.dataset.arcId;
    if (hovered === id) return;
    hovered = id;
    syncFocus(false);
  }

  function onFocusOut(e) {
    if (!root.contains(e.relatedTarget) && hovered) {
      hovered = '';
      syncFocus(false);
    }
  }

  function onKey(e) {
    if (e.target.closest('[data-tab]')) {
      const tabs = [...root.querySelectorAll('[data-tab]')];
      const idx = tabs.indexOf(e.target);
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        stopReplay();
        const nextBtn = tabs[(idx + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length];
        nextBtn.focus();
        setTab(nextBtn.dataset.tab, true, true);
      }
      return;
    }
    if (e.key === 'Escape') {
      if (root.hasAttribute('data-playing')) { e.preventDefault(); stopReplay(); }
      else if (pinned) { e.preventDefault(); pinned = ''; syncFocus(false); }
    }
  }

  function setTempo(show) {
    showTempo = !!show;
    root.style.setProperty('--cia-dur', showTempo ? '840ms' : '480ms');
    if (showTempo) root.setAttribute('data-tempo', 'show');
    else root.removeAttribute('data-tempo');
  }

  function replay() {
    stopReplay();
    pinned = '';
    hovered = '';
    if (reduced.matches) {
      setTab('ideas', false);
      return;
    }
    root.setAttribute('data-playing', 'true');
    const s = showTempo ? 1.5 : 1;
    tab = 'ideas';
    for (const btn of root.querySelectorAll('[data-tab]')) {
      const sel = btn.dataset.tab === tab;
      btn.setAttribute('aria-selected', String(sel));
      btn.tabIndex = sel ? 0 : -1;
    }
    curPct = 0;
    applyTab(true, true);
    const plan = [
      [820,  () => setFocus('comp')],
      [1580, () => setFocus('learn')],
      [2340, () => { setFocus(''); setTab('questions', true); }],
      [3320, () => setTab('saved', true)],
      [4280, () => { setTab('ideas', true); stopReplay(); }]
    ];
    for (const [ms, fn] of plan) timers.push(setTimeout(fn, Math.round(ms * s)));
  }

  const onReduced = () => { if (reduced.matches) stopReplay(); };
  root.addEventListener('click', onClick);
  root.addEventListener('keydown', onKey);
  root.addEventListener('pointerover', onOver);
  root.addEventListener('pointerleave', onLeave);
  root.addEventListener('focusin', onFocusIn);
  root.addEventListener('focusout', onFocusOut);
  reduced.addEventListener('change', onReduced);
  applyTab(false, false);

  return {
    setTab: (next, animate = true) => setTab(next, animate, false),
    setFocus,
    setTempo,
    replay,
    destroy() {
      stopReplay();
      if (pctRaf) cancelAnimationFrame(pctRaf);
      root.removeEventListener('click', onClick);
      root.removeEventListener('keydown', onKey);
      root.removeEventListener('pointerover', onOver);
      root.removeEventListener('pointerleave', onLeave);
      root.removeEventListener('focusin', onFocusIn);
      root.removeEventListener('focusout', onFocusOut);
      reduced.removeEventListener('change', onReduced);
    }
  };
}
/* @end */

function mountDemo(root, params) {
  const card = root.querySelector('.cia-card');
  const tools = root.querySelector('.cia-tools');
  if (tools) tools.hidden = params.has('embed');
  const demo = mountConcentricIntentArcs(card);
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
