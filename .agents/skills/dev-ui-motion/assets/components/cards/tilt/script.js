/* @part tilt */
/*
MIT License

Copyright (c) 2024 ibelick

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
function mountTilt(node, {show = false, rotationFactor = 15, reverse = false} = {}) {
  const life = new AbortController();
  const on = (el, type, fn) => el.addEventListener(type, fn, {signal:life.signal});
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const one = selector => node.querySelector(selector);
  const cleanup = fn => life.signal.addEventListener('abort', fn, {once:true});
  const speed = () => show ? 1.55 : 1;
  const timers = new Set();
  function stopReplay() {
    for (const timer of timers) clearTimeout(timer);
    timers.clear();
  }
  function later(ms, fn) {
    const timer = setTimeout(() => { timers.delete(timer); fn(); }, ms * speed());
    timers.add(timer);
  }
  function setTempo(value) {
    show = !!value;
    node.style.setProperty('--mp-rate', show ? '1.55' : '1');
  }
  function motionChanged() {
    if (reduce.matches) {
      for (const effect of node.getAnimations({subtree:true})) effect.cancel();
      stopReplay();
    }
    changeMotion();
  }

  const card = one('.paper'), region = one('button');
  let rx = 0, ry = 0, vrx = 0, vry = 0, trx = 0, try_ = 0, frame = null, last = 0;

  function render() {
    if (rx === 0 && ry === 0 && trx === 0 && try_ === 0 && frame == null) {
      card.style.transform = '';
    } else {
      card.style.transform = 'rotateX(' + rx.toFixed(2) + 'deg) rotateY(' + ry.toFixed(2) + 'deg)';
    }
  }
  function step(now) {
    const dt = Math.min(.032, Math.max(0, (now - last) / 1000)) / speed();
    last = now;
    vrx += (260 * (trx - rx) - 22 * vrx) * dt;
    vry += (260 * (try_ - ry) - 22 * vry) * dt;
    rx += vrx * dt;
    ry += vry * dt;
    if (Math.hypot(rx - trx, ry - try_, vrx, vry) < .05) {
      rx = trx; ry = try_;
      vrx = vry = 0;
      frame = null;
    } else {
      frame = requestAnimationFrame(step);
    }
    render();
  }
  function setSheen(nx, ny, visible) {
    card.style.setProperty('--gx', (50 + nx * 42).toFixed(1) + '%');
    card.style.setProperty('--gy', (50 + ny * 42).toFixed(1) + '%');
    card.style.setProperty('--sheen-o', visible && !reduce.matches ? '1' : '0');
  }
  function turn(x, y, instantKick = false) {
    const nx = Math.max(-1, Math.min(1, x));
    const ny = Math.max(-1, Math.min(1, y));
    if (reduce.matches) {
      cancelAnimationFrame(frame);
      frame = null;
      rx = ry = vrx = vry = trx = try_ = 0;
      setSheen(0, 0, false);
      render();
      return;
    }
    const a = rotationFactor * (reverse ? -1 : 1);
    trx = ny * a;
    try_ = -nx * a;
    setSheen(nx, ny, nx !== 0 || ny !== 0);
    if (instantKick && frame == null && rx === 0 && ry === 0) {
      rx = trx * .28;
      ry = try_ * .28;
      render();
    }
    if (frame == null) {
      last = performance.now();
      frame = requestAnimationFrame(step);
    }
  }
  function reset() {
    turn(0, 0);
    setSheen(0, 0, false);
  }
  function hardReset() {
    cancelAnimationFrame(frame);
    frame = null;
    rx = ry = vrx = vry = trx = try_ = 0;
    setSheen(0, 0, false);
    render();
  }

  on(region, 'pointermove', e => {
    if (e.pointerType === 'touch') return;
    stopReplay();
    const r = region.getBoundingClientRect();
    turn(2 * (e.clientX - r.left) / r.width - 1, 2 * (e.clientY - r.top) / r.height - 1, true);
  });
  for (const type of ['pointercancel', 'pointerleave', 'blur']) on(region, type, () => { stopReplay(); reset(); });
  on(region, 'keydown', e => { if (e.key === 'Escape') { stopReplay(); reset(); } });
  function changeMotion() { hardReset(); }
  function play() {
    stopReplay();
    if (reduce.matches) return;
    turn(-1, -.6, true);
    later(340, () => turn(.85, .7));
    later(740, reset);
  }
  on(region, 'click', play);
  cleanup(hardReset);

  setTempo(show);
  on(reduce, 'change', motionChanged);
  return {
    setTempo, replay() { play(); },
    destroy() {
      life.abort();
      stopReplay();
      for (const effect of node.getAnimations({subtree:true})) effect.cancel();
    }
  };
}
/* @end */

function mountDemo(root, params) {
  const tools = root.querySelector('.mp-tools');
  tools.hidden = params.has('embed');
  const demo = mountTilt(root.querySelector('.mp-tilt'), {show:params.has('show')});
  const [replay, tempo] = tools.querySelectorAll('button');
  replay.onclick = () => demo.replay();
  tempo.setAttribute('aria-pressed', String(params.has('show')));
  tempo.onclick = () => {
    const slow = tempo.getAttribute('aria-pressed') !== 'true';
    tempo.setAttribute('aria-pressed', String(slow));
    demo.setTempo(slow);
  };
  if (params.has('replay')) demo.replay();
  return { ...demo, destroy() { replay.onclick = tempo.onclick = null; demo.destroy(); } };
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