/* @part deadline-ring */
function mountDeadlineRing(el, options = {}) {
  const scope = new AbortController();
  const find = selector => el.querySelector(selector);
  const button = find('button');
  const on = (target, type, handler, capture = false) =>
    target.addEventListener(type, handler, { signal: scope.signal, capture });
  const setTempo = slow => el.toggleAttribute('data-slow', !!slow);
  setTempo(options.show);

  function halfRing() {
    const arc = find('circle + circle');
    return pct => {
      arc.style.strokeDashoffset = 100 - pct;
      arc.style.visibility = pct > 0 ? 'visible' : 'hidden';
    };
  }

  const seconds = options.seconds ?? 10;
  if (!Number.isFinite(seconds) || seconds <= 0) throw RangeError('seconds 需要正数');
  const arc = halfRing();
  let timer, end;
  function set(left) {
    const value = Math.ceil(left);
    find('b').textContent = value;
    button.toggleAttribute('data-low', value <= 3);
    button.setAttribute('aria-label', (timer ? '取消' : '开始') + '倒计时，' + value + ' 秒');
    arc(100 * left / seconds);
  }
  function cancel() {
    clearTimeout(timer);
    timer = 0;
    set(seconds);
    find('[role=status]').textContent = '';
  }
  function tick() {
    const left = Math.max(0, (end - Date.now()) / 1000);
    if (!left) {
      timer = 0;
      set(0);
      find('[role=status]').textContent = '时间到';
      options.onEnd?.();
      return;
    }
    timer = setTimeout(tick, Math.min(125, left * 1000));
    set(left);
  }
  function play() {
    cancel();
    end = Date.now() + seconds * 1000;
    tick();
  }
  cancel();
  on(button, 'click', () => timer ? cancel() : play());
  const api = { play, cancel, set, destroy: cancel };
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
    return mountDeadlineRing(el, { show: !preview && slow });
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
    after(0, () => clip.set(0.8));
    after(920, () => clip.set(0.35));
    after(1970, () => clip.set(0));
    after(2600, () => clip.set(10));
    after(2750, () => clip.set(8));
    after(3000, () => clip.set(5));
    after(3230, () => clip.set(3));
    after(3500, () => clip.set(2));
    after(3800, () => clip.set(1));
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
