/* @part otp-entry */
function mountOtpEntry(el, options = {}) {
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

  const input = find('input'), fields = [...el.querySelectorAll('span')];
  const digits = text => text.normalize('NFKC').replace(/\D/g, '').slice(0, fields.length);
  let previous;
  function paint() {
    const start = input.selectionStart, end = input.selectionEnd;
    fields.forEach((field, i) => {
      const next = input.value[i] || '';
      if (next && next !== field.textContent) animate(field, [{ scale: .82 }, { scale: 1.08 }, { scale: 1 }], 190);
      field.textContent = next;
      field.toggleAttribute('data-active', i === start && start === end);
      field.toggleAttribute('data-selected', i >= start && i < end);
    });
    find('label').toggleAttribute('data-full', input.value.length === fields.length);
  }
  function set(value) {
    previous = input.value = digits(String(value));
    input.setSelectionRange(previous.length, previous.length);
    paint();
  }
  function read() {
    const pos = digits(input.value.slice(0, input.selectionStart)).length;
    const value = digits(input.value);
    if (input.value !== value) {
      input.value = value;
      input.setSelectionRange(pos, pos);
    }
    paint();
    if (value === previous) return;
    previous = value;
    options.onChange?.(value);
    if (value.length === fields.length) options.onComplete?.(value);
  }
  set(options.value ?? input.value);
  on(input, 'input', e => { if (!e.isComposing) read(); });
  on(input, 'compositionend', read);
  on(input, 'selectionchange', paint);
  on(input, 'paste', e => {
    const value = digits(e.clipboardData.getData('text'));
    if (value.length === fields.length) {
      e.preventDefault();
      input.value = value;
      read();
    }
  });
  on(input, 'click', e => {
    if (!e.detail || input.selectionStart !== input.selectionEnd) return;
    const r = input.getBoundingClientRect();
    const pos = Math.min(input.value.length, Math.floor((e.clientX - r.left) / r.width * fields.length));
    input.setSelectionRange(pos, pos < input.value.length ? pos + 1 : pos);
    paint();
  });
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
    return mountOtpEntry(el, { show: !preview && slow });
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
    after(0, () => clip.set('2046'));
    after(300, () => clip.set(''));
    after(1080, () => clip.set('2'));
    after(1500, () => clip.set('20'));
    after(1920, () => clip.set('204'));
    after(2340, () => clip.set('2046'));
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
