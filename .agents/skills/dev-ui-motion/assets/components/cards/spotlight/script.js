/* @part spotlight */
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
function mountSpotlight(node, {show = false, size = 200} = {}) {
  const life = new AbortController();
  const on = (el, type, fn) => el.addEventListener(type, fn, {signal:life.signal});
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const one = selector => node.querySelector(selector);
  const cleanup = fn => life.signal.addEventListener('abort', fn, {once:true});
  const speed = () => show ? 1.55 : 1;
  function setTempo(value) {
    show = !!value;
    node.style.setProperty('--mp-rate', show ? '1.55' : '1');
  }
  function motionChanged() {
    if (reduce.matches) {
      for (const effect of node.getAnimations({subtree:true})) effect.cancel();
    }
    changeMotion();
  }

  const button = one('button');
  const light = one('.glow') || one('i');
  const rimLight = one('.rim i');
  node.style.setProperty('--diameter', size + 'px');
  let x = 0, y = 0, tx = 0, ty = 0, placed = false;
  let frame = null, sweepFrame = null, last = 0;

  function place(px, py) {
    x = px; y = py; placed = true;
    const t = 'translate3d(' + px.toFixed(2) + 'px,' + py.toFixed(2) + 'px,0)';
    light.style.transform = t;
    if (rimLight) rimLight.style.transform = t;
  }
  function setSweepOpacity(val) {
    light.style.opacity = val;
    if (rimLight) rimLight.style.opacity = val;
  }
  function stopLerp() {
    cancelAnimationFrame(frame);
    frame = null;
  }
  function stopSweep() {
    if (sweepFrame != null) {
      cancelAnimationFrame(sweepFrame);
      sweepFrame = null;
      button.classList.remove('sweeping');
      setSweepOpacity('');
    }
  }
  function getCenter() {
    const box = button.getBoundingClientRect();
    return [box.width / 2, box.height / 2];
  }
  function step(now) {
    const dt = Math.min(.05, Math.max(0, (now - last) / 1000)) / speed();
    last = now;
    const k = 1 - Math.exp(-16 * dt);
    const nx = x + (tx - x) * k;
    const ny = y + (ty - y) * k;
    if (Math.hypot(tx - nx, ty - ny) < .25) {
      place(tx, ty);
      frame = null;
    } else {
      place(nx, ny);
      frame = requestAnimationFrame(step);
    }
  }
  function follow(nx, ny, snap = false) {
    tx = nx; ty = ny;
    if (snap || reduce.matches || !placed) {
      stopLerp();
      place(nx, ny);
      return;
    }
    if (frame == null) {
      last = performance.now();
      frame = requestAnimationFrame(step);
    }
  }
  function placeCenter(snap = false) {
    const [cx, cy] = getCenter();
    follow(cx, cy, snap);
  }
  function leave() {
    stopSweep();
    button.classList.remove('lit');
  }
  function move(e) {
    if (reduce.matches || button.getAttribute('aria-pressed') === 'true') return;
    stopSweep();
    const box = button.getBoundingClientRect();
    const nx = e.clientX - box.left;
    const ny = e.clientY - box.top;
    const fresh = !button.classList.contains('lit');
    button.classList.add('lit');
    follow(nx, ny, fresh);
  }

  on(button, 'pointermove', move);
  on(button, 'pointerleave', leave);
  on(button, 'pointercancel', leave);
  on(button, 'focus', () => { if (!placed) placeCenter(true); });
  on(button, 'click', () => {
    stopSweep();
    const pinned = button.getAttribute('aria-pressed') !== 'true';
    button.setAttribute('aria-pressed', String(pinned));
    if (pinned) {
      button.classList.remove('lit');
      placeCenter(reduce.matches);
    } else {
      button.classList.remove('lit');
    }
  });

  const resize = new ResizeObserver(() => {
    if (!placed || button.getAttribute('aria-pressed') === 'true') placeCenter(true);
  });
  resize.observe(button);
  cleanup(() => {
    resize.disconnect();
    stopLerp();
    stopSweep();
  });

  function changeMotion() {
    stopLerp();
    stopSweep();
    button.classList.remove('lit');
    placeCenter(true);
  }
  function play() {
    stopLerp();
    stopSweep();
    button.classList.remove('lit');
    if (reduce.matches) { placeCenter(true); return; }
    const box = button.getBoundingClientRect();
    if (!box.width) return;
    const start = performance.now();
    const duration = 1250 * speed();
    button.classList.add('sweeping');
    function tick(now) {
      const t = Math.min(1, Math.max(0, (now - start) / duration));
      const eased = t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      const px = box.width * (.12 + .76 * eased);
      const py = box.height * (.52 - .12 * Math.sin(Math.PI * eased));
      place(px, py);
      setSweepOpacity(Math.sin(Math.PI * t).toFixed(3));
      if (t < 1) sweepFrame = requestAnimationFrame(tick);
      else { sweepFrame = null; button.classList.remove('sweeping'); setSweepOpacity(''); }
    }
    sweepFrame = requestAnimationFrame(tick);
  }

  placeCenter(true);
  setTempo(show);
  on(reduce, 'change', motionChanged);
  return {
    setTempo, replay() { play(); },
    destroy() {
      life.abort();
      for (const effect of node.getAnimations({subtree:true})) effect.cancel();
    }
  };
}
/* @end */

function mountDemo(root, params) {
  const tools = root.querySelector('.mp-tools');
  tools.hidden = params.has('embed');
  const demo = mountSpotlight(root.querySelector('.mp-spotlight'), {show:params.has('show')});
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