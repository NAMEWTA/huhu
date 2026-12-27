/* @part submit-ring */
function mountSubmitRing(host, options = {}) {
  const mxClamp = x => Math.min(1, Math.max(0, x));
  const mxEase = x => x * x * (3 - 2 * x);
  const mxTau = Math.PI * 2;
  const mxInk = 'currentColor';

  function mxSet(node, attrs) {
    for (const key in attrs) {
      const value = String(attrs[key]);
      if (node.getAttribute(key) !== value) node.setAttribute(key, value);
    }
  }

  function mxScene(host) {
    const svg = host.querySelector('svg');
    mxSet(svg, {
      viewBox: '-72 -45 144 90', stroke: mxInk, fill: 'none',
      'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'stroke-width': 2.2
    });
    function add(tag, attrs, parent = svg) {
      const node = document.createElementNS(svg.namespaceURI, tag);
      mxSet(node, attrs);
      parent.append(node);
      return node;
    }
    function word(label, x = 0, y = 0, size = 16, parent) {
      const node = add('text', {
        x, y, fill: mxInk, stroke: 'none', 'font-size': size,
        'text-anchor': 'middle', dy: '.35em'
      }, parent);
      node.textContent = label;
      return node;
    }
    return {
      word,
      path: (d, attrs, parent) => add('path', { d, ...attrs }, parent),
      ring: (r, attrs, parent) => add('circle', { r, ...attrs }, parent),
      box: (w, h, rx, attrs, parent) => add('rect', { x: -w / 2, y: -h / 2, width: w, height: h, rx, ...attrs }, parent)
    };
  }

  function createDraw({ box, word, ring, path }) {
    const frame = box(104, 36, 18, { 'stroke-width': 1.9 });
    const idle = word(options.label || '提交'), done = word(options.doneLabel || '已提交', 10);
    const fill = box(100, 32, 16, { fill: mxInk, stroke: 'none' });
    idle.before(fill);
    function fit(label, max) {
      if (label.getComputedTextLength() > max) mxSet(label, { textLength: max, lengthAdjust: 'spacingAndGlyphs' });
    }
    fit(idle, 90);
    fit(done, 65);
    const arc = ring(10, { pathLength: 1, stroke: 'var(--mx-surface, #171719)' });
    const tick = path('M-7 0l5 5 9-10', { pathLength: 1 });
    return (x, clock) => {
      const reveal = mxClamp((x - 1.36) / .64);
      const w = 104 - 68 * mxClamp(x) + 68 * reveal;
      mxSet(frame, { width: w, x: -w / 2 });
      mxSet(fill, { width: w - 4, x: 2 - w / 2, opacity: mxClamp(1 - Math.abs(x - 1) * 3) });
      mxSet(idle, { opacity: mxClamp(1 - x * 3) });
      mxSet(arc, { opacity: mxClamp(1 - Math.abs(1 - x) * 4), transform: `rotate(${clock * 450})`,
        'stroke-dasharray': `${.49 + .24 * Math.sin(clock * mxTau)} 1` });
      mxSet(tick, { transform: `translate(${-32 * reveal} 0)`, 'stroke-dasharray': `${mxClamp((x - 1) * 3)} 1`, opacity: x > 1 ? 1 : 0 });
      mxSet(done, { opacity: reveal });
    };
  }

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const lifetime = new AbortController();
  const listen = (node, type, fn) => node.addEventListener(type, fn, { signal: lifetime.signal });
  const scene = mxScene(host);
  const paint = createDraw(scene, options);
  let show = !!options.show, frame, current = 0, target = 0, pending = false;
  const status = document.createElement('span');
  status.className = 'mx-status';
  status.setAttribute('role', 'status');
  host.append(status);
  function stop() { cancelAnimationFrame(frame); }
  function present(next, { instant = false, busy = false } = {}) {
    stop();
    target = next;
    pending = busy;
    const from = current;
    const start = performance.now();
    const duration = reduced.matches || instant ? 0 : show ? 480 : 180;
    function tick(now) {
      const elapsed = Math.max(0, now - start);
      const p = duration && from !== next ? mxClamp(elapsed / duration) : 1;
      current = p === 1 ? next : from + (next - from) * mxEase(p);
      paint(current, busy ? elapsed / 1000 : -1, next > from);
      if (p < 1 || (busy && !reduced.matches)) frame = requestAnimationFrame(tick);
    }
    tick(start);
  }
  function announce(message) {
    if (status.textContent !== message) status.textContent = message;
  }
  const button = host.querySelector('button');
  const name = options.label || '提交';
  let request;
  function state(next, message = '') {
    host.dataset.state = next;
    button.setAttribute('aria-disabled', String(next === 'pending'));
    button.setAttribute('aria-busy', String(next === 'pending'));
    button.setAttribute('aria-label', next === 'error' ? '重试' + name : name);
    announce(message);
  }
  function cancel() {
    const previous = request;
    request = null;
    previous?.abort();
    state('idle');
    present(0, { instant: true });
  }
  async function start() {
    if (request || lifetime.signal.aborted) return;
    const task = request = new AbortController();
    state('pending', name + '中');
    present(0, { instant: true });
    present(1, { busy: true });
    try {
      if (typeof options.run !== 'function') throw Error('缺少 run');
      const pending = options.run(task.signal);
      if (typeof pending?.then !== 'function') throw Error('run 需要返回 Promise');
      await pending;
      if (request !== task) return;
      state('done', options.doneLabel || name + '成功');
      present(2);
    } catch {
      if (request !== task) return;
      state('error', name + '失败，可重试');
      present(0, { instant: true });
    } finally {
      if (request === task) request = null;
    }
  }
  cancel();
  listen(button, 'click', start);
  const api = { start, cancel, dispose: cancel };
  const restore = () => present(target, { instant: true, busy: pending });
  listen(reduced, 'change', restore);
  return {
    ...api,
    setTempo(value) { show = !!value; },
    preview(x, clock = -1, rising = true) { stop(); paint(x, clock, rising); },
    restore,
    destroy() {
      if (lifetime.signal.aborted) return;
      stop();
      lifetime.abort();
      api?.dispose?.();
      host.querySelector('svg').replaceChildren();
      status.remove();
    }
  };
}
/* @end */

function mountDemo(root, params) {
  const host = root.querySelector('.mx');
  const tools = root.querySelector('.mx-tools');
  const speed = root.querySelector('[data-speed]');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const lifetime = new AbortController();
  const { signal } = lifetime;
  let show = params.has('show'), frame;
  if (tools) tools.hidden = params.has('embed');
  function simulate(abortSignal) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(resolve, show ? 850 : 390);
      abortSignal.addEventListener('abort', () => { clearTimeout(timer); reject(abortSignal.reason); }, { once: true });
    });
  }
  const ui = mountSubmitRing(host, { show, run: simulate });
  host.addEventListener('keydown', event => {
    if (event.key === 'Escape' && host.dataset.state === 'pending') {
      event.preventDefault();
      ui.cancel();
    }
  }, { signal });
  function setTempo(next) {
    show = !!next;
    if (speed) speed.textContent = show ? '演示节奏' : '实用节奏';
    speed?.setAttribute('aria-pressed', String(show));
    ui.setTempo(show);
  }
  function stop() {
    cancelAnimationFrame(frame);
    if (!host.hasAttribute('data-playing')) return;
    host.removeAttribute('data-playing');
    ui.restore();
  }
  function replay() {
    stop();
    if (reduced.matches) return;
    host.setAttribute('data-playing', '');
    const period = 2.4;
    function sample(t) {
      function ramp(start, duration) {
        const x = Math.min(1, Math.max(0, (t - start) / duration));
        return x * x * (3 - 2 * x);
      }
      if (t < 0.55) return [2 * (1 - ramp(0.12, .22))];
      if (t < 1.43) return [ramp(0.55, Math.min(.6, 1.43 - 0.55)), t - 0.55];
      return [1 + ramp(1.43, 0.49)];
    }
    const start = performance.now();
    function render(now) {
      const t = Math.max(0, now - start) / 1000;
      if (t >= 12) return stop();
      ui.preview(...sample(t % period));
      frame = requestAnimationFrame(render);
    }
    render(start);
  }
  setTempo(show);
  for (const type of ['pointerdown', 'keydown', 'click', 'focusin', 'input']) {
    host.addEventListener(type, stop, { capture: true, signal });
  }
  reduced.addEventListener('change', stop, { signal });
  speed?.addEventListener('click', () => setTempo(!show), { signal });
  root.querySelector('[data-replay]')?.addEventListener('click', replay, { signal });
  if (params.has('replay')) replay();
  return {
    setTempo, replay,
    destroy() {
      stop();
      lifetime.abort();
      ui.destroy();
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
