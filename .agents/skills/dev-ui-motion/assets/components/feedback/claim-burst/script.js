/* @part claim-burst */
function mountClaimBurst(el, options = {}) {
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

  function bindRequest(label, paint) {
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
      try {
        if (typeof options.run !== 'function') throw Error('需要 run');
        const pending = options.run(request.signal);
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

  const spray = find('.hs-spray'), pill = find('.hs-pill');
  function clear() {
    for (const child of spray.children) stop(child);
    spray.replaceChildren();
  }
  function burst(mode = options.reward) {
    clear();
    if (media.matches) return;
    animate(pill, { scale: ['1', '1.16 .83', '.88 1.12', '1.04 .96', '1'] }, 420);
    const count = Math.min(64, Math.max(1, options.count ?? (mode === 'emoji' ? 10 : 28)));
    const colors = ['orange', 'teal', 'violet', 'gold', 'ink'];
    for (let i = 0; i < count; i++) {
      const piece = document.createElement('i');
      if (mode === 'emoji') piece.textContent = ['🎉', '✨', '🥳'][i % 3];
      else piece.style.background = 'var(--hs-' + colors[i % colors.length] + ')';
      spray.append(piece);
      const vx = (i % 2 ? 1 : -1) * (9 + 47 * Math.random());
      const vy = 80 + Math.random() * 42;
      const spin = (Math.random() - .5) * 950;
      const frames = Array.from({ length: 17 }, (_, j) => {
        const t = j / 16;
        const x = vx * (1 - (1 - t) ** 2) + 1.6 * Math.sin(t * 12 + i);
        const y = 152 * t * t - vy * t;
        return {
          transform: 'translate(' + x + 'cqw,' + y + 'cqw) rotate(' + spin * t + 'deg)',
          opacity: Math.min(1, (1 - t) * 3)
        };
      });
      animate(piece, frames, 700 + Math.random() * 200, { easing: 'linear' });
      piece.getAnimations()[0]?.finished.then(() => piece.remove(), () => piece.remove());
    }
  }
  const task = bindRequest('领取', state => {
    clear();
    if (state === 'done') burst();
  });
  const api = { ...task, burst, finish: clear };
  on(media, 'change', () => {
    if (media.matches) {
      animations.forEach((_, node) => stop(node));
      api.finish?.();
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
  const emoji = page.querySelector('[data-emoji]');
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  const controller = new AbortController();
  const { signal } = controller;
  let slow = params.has('show'), previewItem = null, alarms = [];
  const tools = page.querySelector('.hs-tools');
  if (tools) tools.hidden = params.has('embed');
  function demoRun(preview) {
    return abortSignal => new Promise((resolve, reject) => {
      const duration = preview ? (75) : 75 * (slow ? 1 : .74);
      // 保留演示每 45 毫秒检查完成状态的时刻，只调度一次。
      const timer = setTimeout(resolve, Math.ceil(duration / 45) * 45);
      abortSignal.addEventListener('abort', () => { clearTimeout(timer); reject(abortSignal.reason); }, { once: true });
    });
  }
  function create(el, preview) {
    return mountClaimBurst(el, { show: !preview && slow, run: demoRun(preview), reward: emoji?.getAttribute('aria-pressed') === 'true' ? 'emoji' : 'paper' });
  }
  let live = create(node, false);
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
    after(635, () => clip.play());
    after(4100, stop);
  }
  for (const name of ['pointerdown', 'keydown', 'input', 'click'])
    slot.addEventListener(name, stop, { capture: true, signal });
  media.addEventListener('change', stop, { signal });
  page.querySelector('[data-replay]')?.addEventListener('click', replay, { signal });
  tempo?.addEventListener('click', () => { stop(); setTempo(!slow); }, { signal });
  emoji?.addEventListener('click', () => {
    stop();
    emoji.setAttribute('aria-pressed', String(emoji?.getAttribute('aria-pressed') !== 'true'));
    live.destroy();
    live = create(node, false);
    live.play();
  }, { signal });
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
