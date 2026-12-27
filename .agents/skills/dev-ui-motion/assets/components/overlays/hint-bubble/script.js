/* @part hint-bubble */
function mountHintBubble(el, options = {}) {
  const scope = new AbortController();
  const find = selector => el.querySelector(selector);
  const button = find('button');
  const on = (target, type, handler, capture = false) =>
    target.addEventListener(type, handler, { signal: scope.signal, capture });
  const setTempo = slow => el.toggleAttribute('data-slow', !!slow);
  setTempo(options.show);

  const tip = find('[role=tooltip]');
  tip.id = 'hs-tip-' + Math.random().toString(36).slice(2);
  tip.textContent = options.text || '点按查看提示';
  button.setAttribute('aria-describedby', tip.id);
  let pinned = false;
  function set(open) {
    tip.hidden = !open;
    tip.classList.toggle('hs-enter', open);
    button.setAttribute('aria-expanded', String(open));
    if (!open) pinned = false;
  }
  const dismiss = () => set(false);
  dismiss();
  on(button, 'pointerenter', e => { if (e.pointerType !== 'touch') set(true); });
  on(el, 'pointerleave', () => { if (!pinned && !button.matches(':focus-visible')) dismiss(); });
  on(button, 'focus', () => { if (button.matches(':focus-visible')) set(true); });
  on(button, 'blur', dismiss);
  on(button, 'click', () => { pinned = !pinned; set(pinned); });
  on(document, 'pointerdown', e => { if (!el.contains(e.target)) dismiss(); }, true);
  on(document, 'keydown', e => {
    if (!tip.hidden && e.key === 'Escape') { e.preventDefault(); dismiss(); }
  });
  const api = { set, dismiss, destroy: dismiss };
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
    return mountHintBubble(el, { show: !preview && slow, text: '嗨，见到你真好' });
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
    after(740, () => clip.set(true));
    after(2930, () => clip.dismiss());
    after(4100, stop);
  }
  const dismiss = () => live.dismiss?.();
  for (const name of ['pointerdown', 'keydown', 'input', 'click'])
    slot.addEventListener(name, stop, { capture: true, signal });
  media.addEventListener('change', stop, { signal });
  page.querySelector('[data-replay]')?.addEventListener('click', replay, { signal });
  tempo?.addEventListener('click', () => { stop(); setTempo(!slow); }, { signal });
  setTempo(slow);
  if (params.has('replay')) replay();
  return {
    replay, setTempo, dismiss,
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
