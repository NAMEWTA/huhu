/* @part error-shake */
function mountErrorShake(el, options = {}) {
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

  const input = find('input'), message = find('[role=status]');
  function error(text) {
    input.setAttribute('aria-invalid', String(!!text));
    message.textContent = text || '';
    if (text) animate(input, { translate: ['0', '-7px', '6px', '-4px', '3px', '0'] }, 300, { easing: 'linear' });
    else stop(input);
  }
  on(input, 'input', () => error(''));
  on(input, 'keydown', e => {
    if (e.key === 'Enter' && !e.isComposing && options.onCheck) {
      e.preventDefault();
      error(options.onCheck(input.value));
    }
  });
  error('');
  const api = { error };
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
    el.querySelector('input').value = 'hello';
    return mountErrorShake(el, { show: !preview && slow, onCheck: () => '密码不对，再试一次' });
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
    after(0, () => clip.error('密码不对，再试一次'));
    after(2380, () => clip.error(''));
    after(4100, stop);
  }
  for (const name of ['pointerdown', 'keydown', 'input', 'click'])
    slot.addEventListener(name, stop, { capture: true, signal });
  media.addEventListener('change', stop, { signal });
  page.querySelector('[data-replay]')?.addEventListener('click', replay, { signal });
  tempo?.addEventListener('click', () => { stop(); setTempo(!slow); }, { signal });
  node.querySelector('input').addEventListener('click', () => live.error('密码不对，再试一次'), { signal });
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
