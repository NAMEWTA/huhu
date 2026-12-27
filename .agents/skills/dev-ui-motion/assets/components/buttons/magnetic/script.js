/* @part magnetic */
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
function mountMagnetic(node, {show = false, intensity = .6, range} = {}) {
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
  on(node, 'pointerdown', stopReplay);
  on(node, 'keydown', stopReplay);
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

  const button = one('button'), face = one('.face') || one('span'), inner = one('.inner');
  const label = one('b');
  let x = 0, y = 0, vx = 0, vy = 0, targetX = 0, targetY = 0, frame = null, last = 0;
  function getRange() {
    if (typeof range === 'number') return range;
    const box = button.getBoundingClientRect();
    return Math.max(80, Math.max(box.width, box.height) * .9);
  }
  function step(now) {
    const dt = Math.min(.032, Math.max(0, (now - last) / 1000)) / speed();
    last = now;
    vx += (26.7 * (targetX - x) - 4.1 * vx) / .2 * dt;
    vy += (26.7 * (targetY - y) - 4.1 * vy) / .2 * dt;
    x += vx * dt;
    y += vy * dt;
    if (Math.hypot(x - targetX, y - targetY, vx, vy) < .05) {
      x = targetX; y = targetY;
      vx = vy = 0;
      frame = null;
    } else frame = requestAnimationFrame(step);
    face.style.transform = 'translate3d(' + x.toFixed(2) + 'px,' + y.toFixed(2) + 'px,0)';
    if (inner) inner.style.transform = 'translate3d(' + (x * .22).toFixed(2) + 'px,' + (y * .22).toFixed(2) + 'px,0)';
  }
  function attract(dx, dy) {
    if (reduce.matches) return;
    const r = getRange();
    const factor = intensity * Math.max(0, 1 - Math.hypot(dx, dy) / r);
    targetX = dx * factor;
    targetY = dy * factor;
    if (frame == null) {
      last = performance.now();
      frame = requestAnimationFrame(step);
    }
  }
  on(node, 'pointermove', e => {
    if (e.pointerType === 'touch') return;
    stopReplay();
    const box = button.getBoundingClientRect();
    attract(e.clientX - box.left - box.width / 2, e.clientY - box.top - box.height / 2);
  });
  on(node, 'pointerleave', () => attract(0, 0));
  on(node, 'pointercancel', () => attract(0, 0));
  on(node, 'pointerup', e => {
    if (e.pointerType !== 'mouse') attract(0, 0);
  });
  on(button, 'click', () => {
    stopReplay();
    const saved = button.getAttribute('aria-pressed') !== 'true';
    button.setAttribute('aria-pressed', String(saved));
    if (label) label.textContent = saved ? '已收藏' : '收藏';
  });
  function changeMotion() {
    cancelAnimationFrame(frame);
    frame = null;
    x = y = targetX = targetY = vx = vy = 0;
    face.style.transform = '';
    if (inner) inner.style.transform = '';
  }
  cleanup(changeMotion);
  function play() {
    if (reduce.matches) return;
    const span = getRange() * .42;
    attract(span, -span * .48);
    later(440, () => attract(-span, span * .34));
    later(900, () => attract(0, 0));
  }

  setTempo(show);
  on(reduce, 'change', motionChanged);
  return {
    setTempo, replay() { stopReplay(); play(); },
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
  const demo = mountMagnetic(root.querySelector('.mp-magnetic'), {show:params.has('show')});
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