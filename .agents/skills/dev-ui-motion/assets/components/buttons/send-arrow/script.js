/* @part send-arrow */
function mountSendArrow(host, options = {}) {
  const mxClamp = x => Math.min(1, Math.max(0, x));
  const mxEase = x => x * x * (3 - 2 * x);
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
      group: () => add('g', {}),
      path: (d, attrs, parent) => add('path', { d, ...attrs }, parent),
      box: (w, h, rx, attrs, parent) => add('rect', { x: -w / 2, y: -h / 2, width: w, height: h, rx, ...attrs }, parent)
    };
  }

  function mxLabel({ box, group, word, path }, before, after, width = 98) {
    const frame = box(width, 36, 18, { 'stroke-width': 1.8 });
    const first = group(), last = group();
    word(before, before === 'Send' ? -10 : 11, 0, 15, first);
    word(after, after === 'Sent' ? -10 : 10, 0, 15, last);
    const cx = after === 'Sent' ? 22 : -width / 2 + 16;
    path('M-7 0l5 5 9-10', { transform: 'translate(' + cx + ' 0)' }, last);
    return { first, render(p) {
      const w = width - 10 * (1 - p);
      mxSet(frame, { x: -w / 2, width: w, opacity: .66 + .34 * p });
      mxSet(first, { opacity: 1 - p, transform: 'translate(0 ' + (-19 * p) + ')' });
      mxSet(last, { opacity: p, transform: 'translate(0 ' + (19 * (1 - p)) + ')' });
    } };
  }

  function createDraw(scene) {
    const { first, render } = mxLabel(scene, 'Send', 'Sent');
    const arrow = scene.path('M-6 0L0 -6L6 0M0 -6V7', {}, first);
    return (x, clock) => {
      const lift = clock < 0 ? 0 : mxClamp(clock / .6);
      mxSet(arrow, { opacity: 1 - lift ** 3, transform: `translate(${22 + lift * 14} ${-31 * lift ** 3}) rotate(${30 - lift * 30})` });
      render(mxClamp(x - 1));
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
      if (p < 1 || (busy && elapsed < 640 && !reduced.matches)) frame = requestAnimationFrame(tick);
    }
    tick(start);
  }
  function announce(message) {
    if (status.textContent !== message) status.textContent = message;
  }
  const button = host.querySelector('button');
  const name = button.getAttribute('aria-label');
  let request;
  function state(next, message = '') {
    host.dataset.state = next;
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
      await options.run(task.signal);
      if (request !== task) return;
      state('done', "已发送");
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
  const ui = mountSendArrow(host, { show, run: simulate });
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
      if (t < 0.65) return [2 * (1 - ramp(0.22, .22))];
      if (t < 1.39) return [ramp(0.65, Math.min(.6, 1.39 - 0.65)), t - 0.65];
      return [1 + ramp(1.39, 0.32)];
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
