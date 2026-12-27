/* @part cart-drop */
function mountCartDrop(host, options = {}) {
  const mxClamp = x => Math.min(1, Math.max(0, x));
  const mxEase = x => x * x * (3 - 2 * x);
  const mxPulse = x => 4 * x * (1 - x);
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
      dot: (cx, cy, r, attrs, parent) => add('circle', { cx, cy, r, fill: mxInk, stroke: 'none', ...attrs }, parent),
      box: (w, h, rx, attrs, parent) => add('rect', { x: -w / 2, y: -h / 2, width: w, height: h, rx, ...attrs }, parent)
    };
  }

  let quantity = Number.isSafeInteger(options.count) && options.count > 0 ? options.count : 0;
  function createDraw({ path, box, dot, word }) {
    path('M-8 -8a8 8 0 0 1 16 0');
    const parcel = box(10, 10, 2, { fill: mxInk, stroke: 'none' });
    const bag = path('M-15 -8H15L12 16H-12Z', { fill: 'var(--mx-surface, #171719)' });
    const badge = dot(18, -13, 9), count = word('', 18, -13, 12);
    count.setAttribute('fill', 'var(--mx-surface, #171719)');
    return (x, clock) => {
      const n = clock >= 0 ? 1 : quantity;
      const label = n > 99 ? '99+' : String(n);
      if (count.textContent !== label) count.textContent = label;
      count.setAttribute('font-size', n > 99 ? 7 : n > 9 ? 9 : 11);
      const p = mxClamp(x), done = mxClamp(x - 1);
      mxSet(parcel, { opacity: mxClamp(5 * x), transform: `translate(0 ${-36 + 38 * p}) rotate(${90 * p})` });
      mxSet(bag, { transform: `translate(0 ${mxPulse(done) * 3})` });
      const visible = clock >= 0 ? done : Number(n > 0);
      mxSet(badge, { r: 9 * visible });
      mxSet(count, { opacity: visible });
    };
  }

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const lifetime = new AbortController();
  const listen = (node, type, fn) => node.addEventListener(type, fn, { signal: lifetime.signal });
  const scene = mxScene(host);
  const paint = createDraw(scene, options);
  let show = !!options.show, frame, current = 0, target = 0;
  const status = document.createElement('span');
  status.className = 'mx-status';
  status.setAttribute('role', 'status');
  host.append(status);
  function stop() { cancelAnimationFrame(frame); }
  function present(next, { instant = false } = {}) {
    stop();
    target = next;
    const from = current;
    const start = performance.now();
    const duration = reduced.matches || instant ? 0 : show ? 480 : 180;
    function tick(now) {
      const elapsed = Math.max(0, now - start);
      const p = duration && from !== next ? mxClamp(elapsed / duration) : 1;
      current = p === 1 ? next : from + (next - from) * mxEase(p);
      paint(current, -1, next > from);
      if (p < 1) frame = requestAnimationFrame(tick);
    }
    tick(start);
  }
  function announce(message) {
    if (status.textContent !== message) status.textContent = message;
  }
  const button = host.querySelector('button');
  const name = options.label || '加入购物车';
  let request;
  function state(next, message = '') {
    host.dataset.state = next;
    button.setAttribute('aria-busy', String(next === 'pending'));
    button.setAttribute('aria-label', next === 'error' ? ('重试' + name) : name + '，购物车 ' + quantity + ' 件');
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
    present(1);
    try {
      if (typeof options.run !== 'function') throw Error('缺少 run');
      const pending = options.run(task.signal);
      if (typeof pending?.then !== 'function') throw Error('run 需要返回 Promise');
      const result = await pending;
      if (request !== task) return;
      const next = result?.count ?? result;
      if (!Number.isSafeInteger(next) || next < 0) throw Error('缺少购物车件数');
      quantity = next;
      state('done', '已加入购物车，共 ' + quantity + ' 件');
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
  const restore = () => present(target, { instant: true });
  listen(reduced, 'change', restore);
  return {
    ...api,
    setTempo(value) { show = !!value; },
    preview(x, clock = -1, rising = true) { stop(); paint(x, Math.max(0, clock), rising); },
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
  let demoCount = 0;
  function simulate(abortSignal) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => resolve(++demoCount), show ? 850 : 390);
      abortSignal.addEventListener('abort', () => { clearTimeout(timer); reject(abortSignal.reason); }, { once: true });
    });
  }
  const ui = mountCartDrop(host, { show, run: simulate });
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
    const period = 1.333333;
    function sample(t) {
      function ramp(start, duration) {
        const x = Math.min(1, Math.max(0, (t - start) / duration));
        return x * x * (3 - 2 * x);
      }
      if (t < 0.41) return [2 * (1 - ramp(0.17, .22))];
      if (t < 0.77) return [ramp(0.41, Math.min(.6, 0.77 - 0.41)), t - 0.41];
      return [1 + ramp(0.77, 0.32)];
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
