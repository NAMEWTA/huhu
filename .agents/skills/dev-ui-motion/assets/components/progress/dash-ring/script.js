/* @part dash-ring */
function mountDashRing(host, options = {}) {
  const svg = host.querySelector('svg');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const life = new AbortController();
  const parts = [0.32, 0.64, 1].map(opacity => {
    const arc = document.createElementNS(svg.namespaceURI, 'circle');
    arc.setAttribute('r', '19');
    arc.setAttribute('pathLength', '100');
    arc.setAttribute('opacity', opacity);
    svg.append(arc);
    return arc;
  });
  let busy = !!options.busy, slow = !!options.show, frame, previous, phase = 0;
  function paint(x) {
    const length = 34 + 13 * Math.cos(4 * Math.PI * x);
    for (const [i, arc] of parts.entries()) {
      const size = length * (i === 2 ? .6 : .2);
      arc.setAttribute('stroke-dasharray', size + ' 100');
      arc.setAttribute('transform', 'rotate(' + (360 * x + i * length * .72) + ')');
    }
  }
  function tick(now) {
    if (previous != null) phase = (phase + (now - previous) / (slow ? 2600 : 1000)) % 1;
    previous = now;
    paint(phase);
    frame = requestAnimationFrame(tick);
  }
  function restore() {
    cancelAnimationFrame(frame);
    previous = null;
    paint(phase);
    if (busy && !reduce.matches && !document.hidden && !life.signal.aborted) frame = requestAnimationFrame(tick);
  }
  function setBusy(value) {
    busy = !!value;
    host.hidden = !busy;
    host.setAttribute('aria-label', busy ? options.label || '处理中' : '');
    restore();
  }
  reduce.addEventListener('change', restore, { signal: life.signal });
  document.addEventListener('visibilitychange', restore, { signal: life.signal });
  setBusy(busy);
  return {
    setBusy, restore, setTempo(value) { slow = !!value; },
    preview(x) { cancelAnimationFrame(frame); paint(x); },
    destroy() { life.abort(); cancelAnimationFrame(frame); svg.replaceChildren(); host.hidden = true; }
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
  const ui = mountDashRing(host, { show, busy: true });
  const toggle = root.querySelector('[data-toggle]');
  toggle.addEventListener('click', () => {
    ui.setBusy(host.hidden);
    toggle.textContent = host.hidden ? '开始等待' : '结束等待';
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
    ui.setBusy(true);
    toggle.textContent = "结束等待";
    host.setAttribute('data-playing', '');
    const period = 3;
    function sample(t) {
      return [t / period];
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
