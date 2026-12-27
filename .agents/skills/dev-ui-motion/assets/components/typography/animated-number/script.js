/* @part animated-number */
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
function mountAnimatedNumber(node, {
  show = false,
  value = 9840,
  step = 500,
  stiffness = 190,
  damping = 24,
  format = n => Math.round(n).toLocaleString('zh-CN'),
  min = -Infinity,
  max = Infinity
} = {}) {
  const life = new AbortController();
  const on = (el, type, fn) => el.addEventListener(type, fn, {signal:life.signal});
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const one = selector => node.querySelector(selector);
  const all = selector => Array.from(node.querySelectorAll(selector));
  const cleanup = fn => life.signal.addEventListener('abort', fn, {once:true});
  const speed = () => show ? 1.55 : 1;
  function setTempo(value) {
    show = !!value;
    node.style.setProperty('--mp-rate', show ? '1.55' : '1');
  }
  function motionChanged() {
    if (reduce.matches) {
      for (const effect of node.getAnimations({subtree:true})) effect.cancel();
      if (frame) { cancelAnimationFrame(frame); frame = 0; }
      x = goal; v = 0;
      draw();
    }
  }

  const out = one('output'), buttons = all('button');
  const clamp = n => Math.min(max, Math.max(min, n));
  let goal = clamp(value), x = goal, v = 0, last = 0, frame = 0;
  function draw() {
    if (out) out.textContent = format(x);
  }
  function syncButtons() {
    if (buttons[0]) buttons[0].disabled = goal <= min;
    if (buttons[1]) buttons[1].disabled = goal >= max;
  }
  function tick(now) {
    const rawDt = Math.min(0.032, Math.max(0, (now - last) / 1000)) / speed();
    last = now;
    if (rawDt > 0) {
      const steps = Math.max(1, Math.ceil(rawDt / 0.008));
      const dt = rawDt / steps;
      for (let s = 0; s < steps; s++) {
        v += ((goal - x) * stiffness - v * damping) * dt;
        x += v * dt;
      }
    }
    if (Math.abs(goal - x) + Math.abs(v) < 0.1 || reduce.matches) {
      x = goal; v = 0; frame = 0;
    } else {
      frame = requestAnimationFrame(tick);
    }
    draw();
  }
  function set(n) {
    if (!Number.isFinite(n)) return;
    goal = clamp(n);
    if (out) {
      out.setAttribute('aria-label', format(goal));
      out.setAttribute('aria-live', 'off');
    }
    syncButtons();
    if (reduce.matches) {
      if (frame) { cancelAnimationFrame(frame); frame = 0; }
      x = goal; v = 0;
      draw();
    } else if (!frame && goal !== x) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
  }
  function play() { set(goal + step); }
  if (buttons[0]) on(buttons[0], 'click', () => set(goal - step));
  if (buttons[1]) on(buttons[1], 'click', play);
  set(value);
  draw();
  cleanup(() => cancelAnimationFrame(frame));

  setTempo(show);
  on(reduce, 'change', motionChanged);
  return {
    set, setTempo, replay() { play(); },
    destroy() {
      life.abort();
      cancelAnimationFrame(frame);
      for (const effect of node.getAnimations({subtree:true})) effect.cancel();
    }
  };
}
/* @end */

function mountDemo(root, params) {
  const tools = root.querySelector('.mp-tools');
  tools.hidden = params.has('embed');
  const demo = mountAnimatedNumber(root.querySelector('.mp-animated-number'), {show:params.has('show')});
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
