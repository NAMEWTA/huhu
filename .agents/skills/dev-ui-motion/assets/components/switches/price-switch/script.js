/* @part price-switch */
function mountPriceSwitch(el, options = {}) {
  const scope = new AbortController();
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  const find = selector => el.querySelector(selector);
  const on = (target, type, handler, capture = false) =>
    target.addEventListener(type, handler, { signal: scope.signal, capture });
  const setTempo = slow => el.toggleAttribute('data-slow', !!slow);
  setTempo(options.show);

  function halfDigits(options, node, initial) {
    const fmt = new Intl.NumberFormat(options.locale || 'zh-CN', { ...options.format, numberingSystem: 'latn' });
    let value, frame, positions = new Map(), moving = [];
    const mod = n => (n % 10 + 10) % 10;
    function draw(p) {
      for (const { key, strip, from, to } of moving) {
        const n = from + (to - from) * p;
        positions.set(key, n);
        const row = Math.floor(n);
        const pair = mod(row) + '\n' + mod(row + 1);
        if (strip.textContent !== pair) strip.textContent = pair;
        strip.style.transform = 'translateY(' + (row - n) * 50 + '%)';
      }
    }
    function finish() {
      cancelAnimationFrame(frame);
      draw(1);
    }
    function set(next) {
      if (!Number.isFinite(next) || next === value) return;
      cancelAnimationFrame(frame);
      const parts = fmt.formatToParts(next);
      let integer = parts.reduce((n, p) => n + (p.type === 'integer' ? p.value.length : 0), 0);
      let fraction = 0;
      const up = next > value;
      const previous = positions;
      positions = new Map();
      moving = [];
      const fragment = document.createDocumentFragment();
      for (const part of parts) {
        if (!['integer', 'fraction'].includes(part.type)) {
          fragment.append(part.value);
          continue;
        }
        for (const char of part.value) {
          const key = part.type === 'integer' ? --integer : --fraction;
          const digit = Number(char);
          const from = previous.get(key) ?? digit;
          const delta = up ? mod(digit - from) : -mod(from - digit);
          const wheel = document.createElement('span');
          wheel.className = 'hs-wheel';
          const strip = document.createElement('i');
          wheel.append(strip);
          fragment.append(wheel);
          moving.push({ key, from, to: Math.round(from + delta), strip });
        }
      }
      node.replaceChildren(fragment);
      node.setAttribute('aria-label', fmt.format(next));
      value = next;
      if (media.matches || !previous.size) return finish();
      const start = performance.now();
      const duration = el.hasAttribute('data-slow') ? 450 : 260;
      const tick = time => {
        const t = Math.min(1, Math.max(0, time - start) / duration);
        draw(1 - (1 - t) ** 3);
        if (t < 1) frame = requestAnimationFrame(tick);
      };
      tick(start);
    }
    set(initial);
    return { set, finish, destroy: finish };
  }

  const { month = 29, year = 290 } = options;
  const group = find('[role=group]'), buttons = [...group.children];
  const config = {
    ...options,
    format: { style: 'currency', currency: 'CNY', minimumFractionDigits: 0, maximumFractionDigits: 2, ...options.format }
  };
  const digits = halfDigits(config, find('.hs-number'), month);
  function set(annual) {
    group.toggleAttribute('data-annual', !!annual);
    buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(!!i === !!annual)));
    digits.set(annual ? year : month);
    const saving = month > 0 ? Math.round(100 * (1 - year / (12 * month))) : 0;
    find('small').textContent = annual ? (saving > 0 ? '省 ' + saving + '%' : '/年') : '/月';
  }
  set(options.value);
  buttons.forEach((b, i) => on(b, 'click', () => {
    if (b.getAttribute('aria-pressed') === 'true') return;
    set(!!i);
    options.onChange?.(!!i);
  }));
  const api = { ...digits, set };
  on(media, 'change', () => {
    if (media.matches) {
      api.finish?.();
    }
  });
  return {
    ...api, setTempo,
    destroy() {
      if (scope.signal.aborted) return;
      scope.abort();
      api.destroy?.();
      for (const animation of el.getAnimations({ subtree: true })) animation.cancel();
    }
  };
}
/* @end */

function mountDemo(root, params) {
  const page = root.querySelector('.hs-stage');
  const slot = page.querySelector('.hs-slot');
  const node = slot.querySelector('.hs');
  const original = node.cloneNode(true);
  const tempo = page.querySelector('[data-tempo]');
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  const controller = new AbortController();
  const { signal } = controller;
  let slow = params.has('show'), previewItem = null, alarms = [];
  const tools = page.querySelector('.hs-tools');
  if (tools) tools.hidden = params.has('embed');
  function create(el, preview) {
    return mountPriceSwitch(el, { show: !preview && slow });
  }
  const live = create(node, false);
  function stop() {
    alarms.forEach(clearTimeout);
    alarms = [];
    if (previewItem) {
      previewItem.ui.destroy();
      previewItem.el.remove();
      previewItem = null;
    }
    slot.removeAttribute('data-playing');
  }
  function setTempo(next) {
    slow = !!next;
    live.setTempo(slow);
    tempo?.setAttribute('aria-pressed', String(slow));
    if (tempo) tempo.textContent = slow ? '演示节奏' : '实用节奏';
  }
  function replay() {
    stop();
    if (media.matches || signal.aborted) return;
    const after = (ms, fn) => alarms.push(setTimeout(fn, ms));
    const clipEl = original.cloneNode(true);
    clipEl.inert = true;
    clipEl.toggleAttribute('data-preview', true);
    slot.append(clipEl);
    const clip = create(clipEl, true);
    previewItem = { el: clipEl, ui: clip };
    slot.toggleAttribute('data-playing', true);
    after(30, () => clip.set(true));
    after(2030, () => clip.set(false));
    after(4100, stop);
  }
  for (const name of ['pointerdown', 'keydown', 'input', 'click'])
    slot.addEventListener(name, stop, { capture: true, signal });
  media.addEventListener('change', stop, { signal });
  page.querySelector('[data-replay]')?.addEventListener('click', replay, { signal });
  tempo?.addEventListener('click', () => { stop(); setTempo(!slow); }, { signal });
  setTempo(slow);
  if (params.has('replay')) replay();
  return {
    replay, setTempo,
    destroy() {
      controller.abort();
      stop();
      live.destroy();
    }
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
