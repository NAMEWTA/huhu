/* @part date-range */
function mountDateRange(el, options = {}) {
  const scope = new AbortController();
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  const find = selector => el.querySelector(selector);
  const on = (target, type, handler, capture = false) =>
    target.addEventListener(type, handler, { signal: scope.signal, capture });
  const animations = new Map();
  function stop(node) {
    animations.get(node)?.cancel();
    animations.delete(node);
  }
  function animate(node, frames, ms, timing = {}) {
    stop(node);
    if (media.matches || scope.signal.aborted) return;
    const animation = node.animate(frames, {
      duration: ms * (el.hasAttribute('data-slow') ? 1.55 : 1),
      easing: 'cubic-bezier(.2,.72,.28,1)', ...timing
    });
    animations.set(node, animation);
    animation.onfinish = () => {
      if (animations.get(node) === animation) animations.delete(node);
    };
  }
  const setTempo = slow => el.toggleAttribute('data-slow', !!slow);
  setTempo(options.show);

  const group = find('.hs-dates');
  const days = options.days ?? Array.from({ length: 21 }, (_, i) => String(i + 1));
  if (!Array.isArray(days) || !days.length || days.length > 42) throw RangeError('days 需要 1 到 42 个日期');
  group.replaceChildren();
  const disabled = new Set(options.disabled ?? []);
  const month = options.month ?? '';
  const weekdays = options.weekdays ?? ['一', '二', '三', '四', '五', '六', '日'];
  find('.hs-month').textContent = month;
  for (const day of weekdays) {
    const label = document.createElement('span');
    label.textContent = day;
    group.append(label);
  }
  let range = [], cursor = 1;
  function focus(day, move) {
    const step = day === 1 ? 1 : day === days.length ? -1 : day < cursor ? -1 : 1;
    let next = Math.min(days.length, Math.max(1, day));
    while (next >= 1 && next <= days.length && disabled.has(next)) next += step;
    if (next < 1 || next > days.length) return;
    cursor = next;
    buttons.forEach((b, i) => b.tabIndex = i + 1 === cursor ? 0 : -1);
    if (move) buttons[cursor - 1].focus();
  }
  function set(values) {
    if (values.length > 2 || values.some(n => !Number.isInteger(n) || n < 1 || n > days.length)) return;
    if (values.length && [...disabled].some(day => day >= Math.min(...values) && day <= Math.max(...values))) {
      find('[role=status]').textContent = '区间包含不可选日期';
      return false;
    }
    range = [...values].sort((a, b) => a - b);
    const [a, b = a] = range;
    buttons.forEach((btn, i) => {
      const day = i + 1, active = day >= a && day <= b;
      if (active && btn.getAttribute('aria-pressed') === 'false')
        animate(btn, [{ opacity: .45, scale: .74 }, { opacity: 1, scale: 1 }], 165, { delay: (day - a) * 12 });
      btn.setAttribute('aria-pressed', String(active));
      btn.toggleAttribute('data-start', day === a);
      btn.toggleAttribute('data-end', day === b);
    });
    find('[role=status]').textContent = range.map(n => days[n - 1]).join(' 至 ');
    focus(range.at(-1) || 1);
  }
  const buttons = days.map((label, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = options.labels?.[i] ?? label;
    b.disabled = disabled.has(i + 1);
    b.setAttribute('aria-label', month ? month + ' ' + label + ' 星期' + weekdays[i % 7] : String(label));
    group.append(b);
    on(b, 'click', () => {
      if (set(range.length === 1 ? [range[0], i + 1] : [i + 1]) === false) return;
      focus(i + 1);
      options.onChange?.([...range]);
    });
    on(b, 'keydown', e => {
      const next = { ArrowLeft: i, ArrowRight: i + 2, ArrowUp: i - 6, ArrowDown: i + 8, Home: 1, End: days.length }[e.key];
      if (next !== undefined) { e.preventDefault(); focus(next, true); }
      if (e.key === 'Escape' && range.length === 1) {
        e.preventDefault();
        set([]);
        focus(i + 1);
        options.onChange?.([]);
      }
    });
    return b;
  });
  set([]);
  set(options.value ?? (days.length >= 13 ? [9, 13] : []));
  const api = { set };
  on(media, 'change', () => {
    if (media.matches) {
      animations.forEach((_, node) => stop(node));
    }
  });
  return {
    ...api, setTempo,
    destroy() {
      if (scope.signal.aborted) return;
      scope.abort();
      api.destroy?.();
      animations.forEach((_, node) => stop(node));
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
    return mountDateRange(el, { show: !preview && slow, month: '2026 年 6 月', disabled: [19], value: [9, 13] });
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
    after(2270, () => clip.set([]));
    after(3070, () => clip.set([9]));
    after(3600, () => clip.set([9,11]));
    after(3730, () => clip.set([9,13]));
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
