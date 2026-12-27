/* @part upload-circle */
function mountUploadCircle(el, options = {}) {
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

  function bindRequest(label, paint, progress) {
    const status = find('[role=status]');
    let current;
    function draw(state, result) {
      el.dataset.state = state;
      const busy = state === 'pending';
      button.setAttribute('aria-busy', String(busy));
      button.setAttribute('aria-disabled', String(busy));
      const note = { idle: '', pending: '处理中', done: '已完成', error: '失败，点击重试' }[state];
      button.setAttribute('aria-label', note ? label + '，' + note : label);
      status.textContent = note;
      paint(state, result);
    }
    function cancel() {
      const old = current;
      current = null;
      old?.abort();
      draw('idle');
    }
    async function play() {
      if (current || scope.signal.aborted) return;
      const request = current = new AbortController();
      draw('pending');
      const report = value => {
        if (request === current && Number.isFinite(value)) progress?.(Math.min(100, Math.max(0, value)));
      };
      try {
        if (typeof options.run !== 'function') throw Error('需要 run');
        const pending = options.run(request.signal, report);
        if (typeof pending?.then !== 'function') throw Error('run 需要返回 Promise');
        const result = await pending;
        if (current !== request) return;
        current = null;
        draw('done', result);
      } catch {
        if (current !== request) return;
        current = null;
        draw('error');
      }
    }
    draw('idle');
    on(button, 'click', play);
    return { play, cancel, destroy: cancel };
  }

  function halfRing() {
    const arc = find('circle + circle');
    return pct => {
      arc.style.strokeDashoffset = 100 - pct;
      arc.style.visibility = pct > 0 ? 'visible' : 'hidden';
    };
  }

  const arc = halfRing(), text = find('b');
  function show(value) {
    arc(value);
    text.textContent = Math.floor(value) + '%';
    button.setAttribute('aria-label', '上传进度 ' + text.textContent);
    if (value >= 100) find('[role=status]').textContent = '等待确认';
  }
  const api = bindRequest('上传', state => {
    arc(state === 'done' ? 100 : 0);
    text.textContent = state === 'done' ? '✓' : state === 'error' ? '!' : '0%';
    if (state === 'done') animate(text, [{ scale: .5 }, { scale: 1.12 }, { scale: 1 }], 290);
  }, show);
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
  function demoUploadRun(preview) {
    let attempt = 0;
    return (abortSignal, report) => new Promise((resolve, reject) => {
      const first = ++attempt === 1;
      const duration = preview ? (first ? 970 : 2450) : 1700 * (slow ? 1 : .74);
      const start = performance.now();
      let timer;
      function tick() {
        const t = Math.min(1, (performance.now() - start) / duration);
        if (preview && first) report(t < .21 ? 99 : 100);
        else report(100 * (1 - (1 - Math.min(1, t * 1.28)) ** (preview ? 4 : 3)));
        if (t === 1) resolve();
        else timer = setTimeout(tick, 45);
      }
      abortSignal.addEventListener('abort', () => { clearTimeout(timer); reject(abortSignal.reason); }, { once: true });
      tick();
    });
  }
  function create(el, preview) {
    return mountUploadCircle(el, { show: !preview && slow, run: demoUploadRun(preview) });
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
    after(0, () => clip.play());
    after(2500, () => clip.play());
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
