/* @part like-burst */
function mountLikeBurst(host, options = {}) {
  const mxClamp = x => Math.min(1, Math.max(0, x));
  const mxEase = x => x * x * (3 - 2 * x);
  const mxPulse = x => 4 * x * (1 - x);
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
      dot: (cx, cy, r, attrs, parent) => add('circle', { cx, cy, r, fill: mxInk, stroke: 'none', ...attrs }, parent)
    };
  }

  function mxNumber({ word }, x, size) {
    const a = word('', x, 0, size), b = word('', x, 0, size);
    return value => {
      const n = Math.floor(value), p = value - n;
      if (a.textContent !== String(n)) a.textContent = n;
      if (b.textContent !== String(n + 1)) b.textContent = n + 1;
      mxSet(a, { y: -size * p, opacity: 1 - p });
      mxSet(b, { y: size * (1 - p), opacity: p });
    };
  }

  function createDraw(scene, { base = 128 }) {
    const { path, dot } = scene;
    const heart = 'M0 14C-33 -8 -10 -25 0 -11C10 -25 33 -8 0 14Z';
    const outline = path(heart), fill = path(heart, { fill: mxInk, stroke: 'none' });
    const motes = Array.from({ length: 8 }, () => dot(0, 0, 2));
    const roll = mxNumber(scene, 18, 19);
    return (x, clock, rising) => {
      const pulse = mxPulse(x);
      mxSet(outline, { transform: `translate(-25 0) scale(${1 + .16 * pulse})` });
      mxSet(fill, { transform: `translate(-25 0) scale(${x})` });
      motes.forEach((node, i) => {
        const a = mxTau * i / 8, r = 18 + 16 * x;
        mxSet(node, { cx: -25 + r * Math.cos(a), cy: r * Math.sin(a), opacity: rising ? pulse : 0, r: 2.5 - 1.6 * x });
      });
      roll(base + x);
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
  const describe = (active, { base = 128 }) => (base + Number(active)) + ' 人赞过';
  const control = host.querySelector('button');
  let active;
  function set(value, instant = false) {
    active = !!value;
    control.setAttribute('aria-pressed', String(active));
    announce(describe(active, options));
    present(Number(active), { instant });
  }
  set(options.value ?? false, true);
  listen(control, 'click', () => {
    set(!active);
    options.onChange?.(active);
  });
  const api = { set };
  const restore = () => present(target, { instant: true });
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
  const ui = mountLikeBurst(host, { show });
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
    const period = 1.714286;
    function sample(t) {
      function ramp(start, duration) {
        const x = Math.min(1, Math.max(0, (t - start) / duration));
        return x * x * (3 - 2 * x);
      }
      const x = 1 - ramp(0.14, 0.42) + ramp(0.87, 0.42);
      return [x, -1, t >= 0.87];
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
