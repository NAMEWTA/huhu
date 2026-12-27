/* @part drag-reorder */
function mountDragReorder(el, options = {}) {
  const scope = new AbortController();
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  const find = selector => el.querySelector(selector);
  const button = find('button');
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

  const group = find('.hs-rows'), live = find('[role=status]');
  let order = [...group.children], held, original, pointer, start, step, offset;
  const keys = () => order.map(row => row.dataset.key);
  function grab(row, e) {
    if (held) return;
    original = [...order];
    held = row;
    pointer = e?.pointerId;
    start = e?.clientY;
    step = order[1].offsetTop - order[0].offsetTop;
    offset = 0;
    row.setAttribute('aria-pressed', 'true');
    stop(row.firstElementChild);
    if (e) row.setPointerCapture(pointer);
    live.textContent = '已提起第 ' + (order.indexOf(row) + 1) + ' 项';
  }
  function move(index, dy) {
    if (!held) return;
    const old = order.indexOf(held);
    const next = Math.max(0, Math.min(order.length - 1, index));
    if (old !== next) {
      const before = [...order];
      order.splice(old, 1);
      order.splice(next, 0, held);
      order.forEach((row, i) => {
        row.style.order = i;
        if (row !== held && before[i] !== row)
          animate(row.firstElementChild, [{ translate: '0 ' + (before.indexOf(row) - i) * step + 'px' }, { translate: '0' }], 170);
      });
      live.textContent = '移到第 ' + (next + 1) + ' 项';
    }
    offset = dy === undefined ? 0 : dy - (next - original.indexOf(held)) * step;
    held.style.translate = '0 ' + offset + 'px';
  }
  function drop(commit) {
    if (!held) return;
    const row = held, id = pointer, focused = row === document.activeElement;
    const changed = original.indexOf(row) !== order.indexOf(row);
    held = null;
    if (id != null && row.hasPointerCapture(id)) row.releasePointerCapture(id);
    row.setAttribute('aria-pressed', 'false');
    row.style.translate = '';
    if (!commit) order = original;
    order.forEach(item => {
      item.style.order = '';
      if (!commit) stop(item.firstElementChild);
    });
    if (commit && changed) group.append(...order);
    if (focused && document.activeElement !== row) row.focus({ preventScroll: true });
    live.textContent = commit ? '放在第 ' + (order.indexOf(row) + 1) + ' 项' : '已取消排序';
    if (commit && changed) options.onChange?.(keys());
  }
  const cancel = () => drop(false);
  for (const row of order) {
    row.setAttribute('aria-pressed', 'false');
    on(row, 'pointerdown', e => {
      if (e.button === 0 && e.isPrimary) grab(row, e);
    });
    on(row, 'pointermove', e => {
      if (row !== held || e.pointerId !== pointer) return;
      const at = original.indexOf(held);
      const dy = Math.max(-at * step, Math.min(e.clientY - start, (order.length - at - 1) * step));
      move(at + Math.round(dy / step), dy);
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      on(row, type, e => { if (row === held && e.pointerId === pointer) drop(type === 'pointerup'); });
    }
    on(row, 'keydown', e => {
      if (pointer != null && held) return;
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        if (!e.repeat) held ? drop(true) : grab(row);
      } else if (held && ['ArrowUp', 'ArrowDown'].includes(e.key)) {
        e.preventDefault();
        move(order.indexOf(row) + (e.key === 'ArrowUp' ? -1 : 1));
      }
    });
    on(row, 'blur', () => { if (held === row && pointer == null) cancel(); });
  }
  on(document, 'keydown', e => {
    if (held && e.key === 'Escape') { e.preventDefault(); cancel(); }
  });
  on(window, 'blur', cancel);
  on(document, 'visibilitychange', () => { if (document.hidden) cancel(); });
  const api = { grab: index => grab(order[index]), move, drop, cancel, keys, destroy: cancel };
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
    return mountDragReorder(el, { show: !preview && slow });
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
    after(460, () => clip.grab(0));
    after(680, () => clip.move(1));
    after(1080, () => clip.drop(true));
    after(2700, () => clip.grab(1));
    after(2920, () => clip.move(0));
    after(3320, () => clip.drop(true));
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
