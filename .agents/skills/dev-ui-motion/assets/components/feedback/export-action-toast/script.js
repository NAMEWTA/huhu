/* @part export-action-toast */
function mountExportActionToast(root, options = {}) {
  const btn = root.querySelector('[data-export-btn]');
  const menu = root.querySelector('[data-export-menu]');
  const toast = root.querySelector('[data-toast]');
  const msgEl = root.querySelector('[data-toast-msg]');
  const statusEl = root.querySelector('[data-last-status]');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

  const defaultItems = [
    { id: 'pdf', label: 'PDF report', meta: 'A4 · 2 pages', message: 'q4-revenue.pdf exported · 2 pages' },
    { id: 'csv', label: 'CSV data', meta: '52 rows', message: 'q4-revenue.csv exported · 52 rows' },
    { id: 'link', label: 'Copy share link', meta: 'Read-only', message: 'Read-only share link copied' }
  ];
  const items = Array.isArray(options.data) ? options.data : (Array.isArray(options.items) ? options.items : defaultItems);
  let open = false;
  let toastOpen = false;
  let showTempo = false;
  let hideTimer = 0;
  let outTimer = 0;
  let bumpTimer = 0;
  let openRaf = 0;
  const timers = [];

  function renderMenu() {
    if (!menu) return;
    const lbl = document.createElement('div');
    lbl.className = 'eat-menu-label';
    lbl.textContent = 'EXPORT THIS VIEW';
    const buttons = items.map(it => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'eat-menu-item';
      b.setAttribute('role', 'menuitem');
      b.dataset.exp = it.id;
      const strong = document.createElement('strong');
      strong.textContent = it.label;
      const span = document.createElement('span');
      span.textContent = it.meta || '';
      b.append(strong, span);
      return b;
    });
    menu.replaceChildren(lbl, ...buttons);
  }

  function clearToastTimers() {
    clearTimeout(hideTimer); hideTimer = 0;
    clearTimeout(outTimer); outTimer = 0;
    clearTimeout(bumpTimer); bumpTimer = 0;
    if (openRaf) { cancelAnimationFrame(openRaf); openRaf = 0; }
  }

  function hideToastImmediate() {
    clearToastTimers();
    toastOpen = false;
    if (!toast) return;
    toast.removeAttribute('data-open');
    toast.removeAttribute('data-bump');
    toast.hidden = true;
  }

  function setOpen(next, focusTarget = '') {
    open = !!next;
    if (menu) menu.hidden = !open;
    btn?.setAttribute('aria-expanded', String(open));
    if (open && focusTarget) {
      const opts = [...(menu?.querySelectorAll('.eat-menu-item') || [])];
      if (focusTarget === 'first') opts[0]?.focus();
      else if (focusTarget === 'last') opts.at(-1)?.focus();
    }
  }

  function notify(text, failed = false) {
    if (!toast) return;
    clearToastTimers();
    const icon = toast.querySelector('.eat-toast-ico');
    if (icon) icon.textContent = failed ? '!' : '✓';
    toast.toggleAttribute('data-error', failed);
    if (msgEl) msgEl.textContent = text;
    if (statusEl) statusEl.textContent = text;

    if (toastOpen && !toast.hidden) {
      if (!reduced.matches) {
        toast.removeAttribute('data-bump');
        void toast.offsetWidth;
        toast.setAttribute('data-bump', 'true');
        bumpTimer = setTimeout(() => toast.removeAttribute('data-bump'), 260);
      }
    } else {
      toastOpen = true;
      toast.removeAttribute('data-bump');
      toast.hidden = false;
      if (reduced.matches) {
        toast.setAttribute('data-open', 'true');
      } else {
        openRaf = requestAnimationFrame(() => {
          toast.setAttribute('data-open', 'true');
          openRaf = 0;
        });
      }
    }

    const dur = Math.round((options.duration || 2600) * (showTempo ? 1.35 : 1));
    hideTimer = setTimeout(() => {
      toastOpen = false;
      toast.removeAttribute('data-open');
      toast.removeAttribute('data-bump');
      if (reduced.matches) {
        toast.hidden = true;
      } else {
        outTimer = setTimeout(() => { toast.hidden = true; }, showTempo ? 420 : 280);
      }
    }, dur);
  }

  let request;
  function cancelRequest() {
    const old = request;
    request = null;
    old?.abort();
    btn?.removeAttribute('aria-busy');
  }

  async function triggerExport(kind, fromUser = false) {
    const hit = items.find(i => i.id === kind);
    setOpen(false);
    if (!hit) return;
    if (!fromUser || !options.onAction) {
      notify(hit.message || 'Export complete');
      return;
    }
    cancelRequest();
    hideToastImmediate();
    const task = request = new AbortController();
    btn?.setAttribute('aria-busy', 'true');
    try {
      const message = await options.onAction(kind, task.signal);
      if (request === task) notify(typeof message === 'string' ? message : hit.message || 'Export complete');
    } catch {
      if (request === task) notify(options.errorMessage || 'Export failed. Try again.', true);
    } finally {
      if (request === task) {
        request = null;
        btn?.removeAttribute('aria-busy');
      }
    }
  }

  function stopReplay() {
    while (timers.length) clearTimeout(timers.pop());
    root.removeAttribute('data-playing');
  }

  function dismiss() {
    stopReplay();
    setOpen(false);
    hideToastImmediate();
  }

  function onClick(e) {
    const exp = e.target.closest('[data-exp]');
    if (exp && root.contains(exp)) {
      stopReplay();
      triggerExport(exp.dataset.exp, true);
      btn?.focus();
      return;
    }
    if (e.target.closest('[data-export-btn]')) {
      stopReplay();
      setOpen(!open);
      return;
    }
    if (open && !e.target.closest('.eat-export-wrap')) setOpen(false);
  }

  function onDocPointer(e) {
    if (open && !root.contains(e.target)) setOpen(false);
  }

  function onKey(e) {
    if (e.target === btn) {
      if (e.key === 'ArrowDown') { e.preventDefault(); stopReplay(); setOpen(true, 'first'); return; }
      if (e.key === 'ArrowUp') { e.preventDefault(); stopReplay(); setOpen(true, 'last'); return; }
      if ((e.key === 'Enter' || e.key === ' ') && !open) { e.preventDefault(); stopReplay(); setOpen(true, 'first'); return; }
    }
    if (open && menu?.contains(e.target)) {
      const opts = [...menu.querySelectorAll('.eat-menu-item')];
      const idx = opts.indexOf(document.activeElement);
      if (e.key === 'ArrowDown') { e.preventDefault(); opts[(idx + 1) % opts.length]?.focus(); return; }
      if (e.key === 'ArrowUp') { e.preventDefault(); opts[(idx - 1 + opts.length) % opts.length]?.focus(); return; }
      if (e.key === 'Home') { e.preventDefault(); opts[0]?.focus(); return; }
      if (e.key === 'End') { e.preventDefault(); opts[opts.length - 1]?.focus(); return; }
      if (e.key === 'Escape') { e.preventDefault(); setOpen(false); btn?.focus(); return; }
      if (e.key === 'Tab') { setOpen(false); return; }
    }
    if (e.key === 'Escape') {
      if (open) { e.preventDefault(); setOpen(false); btn?.focus(); }
      else if (root.hasAttribute('data-playing')) { e.preventDefault(); stopReplay(); }
      else if (toastOpen) { e.preventDefault(); hideToastImmediate(); }
    }
  }

  function setTempo(show) {
    showTempo = !!show;
    root.style.setProperty('--eat-dur', showTempo ? '480ms' : '280ms');
    if (showTempo) root.setAttribute('data-tempo', 'show');
    else root.removeAttribute('data-tempo');
  }

  function replay() {
    if (options.onAction) return;
    stopReplay();
    setOpen(false);
    hideToastImmediate();
    if (reduced.matches) {
      notify(items[1]?.message || 'q4-revenue.csv exported · 52 rows');
      return;
    }
    root.setAttribute('data-playing', 'true');
    const s = showTempo ? 1.45 : 1;
    const plan = [
      [280,  () => setOpen(true)],
      [1040, () => triggerExport('csv', false)],
      [2060, () => triggerExport('link', false)],
      [3450, () => stopReplay()]
    ];
    for (const [ms, fn] of plan) timers.push(setTimeout(fn, Math.round(ms * s)));
  }

  const onReduced = () => { if (reduced.matches) stopReplay(); };
  root.addEventListener('click', onClick);
  root.addEventListener('keydown', onKey);
  document.addEventListener('pointerdown', onDocPointer);
  reduced.addEventListener('change', onReduced);
  renderMenu();

  return {
    notify,
    setOpen: next => setOpen(next),
    setTempo,
    replay,
    dismiss,
    destroy() {
      cancelRequest();
      dismiss();
      root.removeEventListener('click', onClick);
      root.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onDocPointer);
      reduced.removeEventListener('change', onReduced);
    }
  };
}
/* @end */

function mountDemo(root, params) {
  const card = root.querySelector('.eat-card');
  const tools = root.querySelector('.eat-tools');
  if (tools) tools.hidden = params.has('embed');
  const demo = mountExportActionToast(card);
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
    dismiss: () => demo.dismiss(),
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
