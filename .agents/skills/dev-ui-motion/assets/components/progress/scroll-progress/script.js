/* @part scroll-progress */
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
function mountScrollProgress(node, {show = false, target, output} = {}) {
  const life = new AbortController();
  const on = (el, type, fn, opts) => el.addEventListener(type, fn, {signal:life.signal, ...opts});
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
      if (frame) { cancelAnimationFrame(frame); frame = 0; }
      x = goal; v = 0;
      draw();
    }
  }

  const scroller = target ?? one('article');
  const bar = one('i');
  const track = one('.line') || bar?.parentElement;
  const out = output === undefined ? one('output') : output;
  if (out) out.setAttribute('aria-live', 'off');
  if (track) {
    if (!track.hasAttribute('role')) track.setAttribute('role', 'progressbar');
    track.setAttribute('aria-valuemin', '0');
    track.setAttribute('aria-valuemax', '100');
  }

  const isWindow = scroller === window || scroller === document || scroller === document.documentElement || scroller === document.body;
  const listenTarget = isWindow ? window : scroller;
  const scrollEl = isWindow ? (document.scrollingElement || document.documentElement) : scroller;
  const stiffness = 200, damping = 50;
  let goal = 0, x = 0, v = 0, last = 0, frame = 0;

  function draw() {
    if (bar) bar.style.transform = 'scaleX(' + Math.max(0, Math.min(1, x)) + ')';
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
    if ((Math.abs(goal - x) < 0.001 && Math.abs(v) < 0.001) || reduce.matches) {
      x = goal; v = 0; frame = 0;
    } else {
      frame = requestAnimationFrame(tick);
    }
    draw();
  }
  function update(instant = false) {
    if (!scrollEl) return;
    const viewHeight = isWindow ? window.innerHeight : scrollEl.clientHeight;
    const scrollTop = isWindow ? window.scrollY : scrollEl.scrollTop;
    const range = scrollEl.scrollHeight - viewHeight;
    goal = range > 0 ? Math.min(1, Math.max(0, scrollTop / range)) : 0;
    const pct = Math.round(goal * 100);
    if (out) out.value = pct + '%';
    if (track) track.setAttribute('aria-valuenow', String(pct));
    if (instant || reduce.matches) {
      if (frame) { cancelAnimationFrame(frame); frame = 0; }
      x = goal; v = 0;
      draw();
    } else if (!frame && Math.abs(goal - x) >= 0.001) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
  }

  if (listenTarget) on(listenTarget, 'scroll', () => update(false), {passive:true});
  if (isWindow) on(window, 'resize', () => update(false), {passive:true});
  const observer = new ResizeObserver(() => update(false));
  if (scrollEl instanceof Element) observer.observe(scrollEl);
  const inner = !isWindow && scrollEl?.firstElementChild;
  if (inner instanceof Element) observer.observe(inner);
  cleanup(() => {
    observer.disconnect();
    cancelAnimationFrame(frame);
  });

  function play() {
    if (!scrollEl) return;
    const currentTop = isWindow ? window.scrollY : scrollEl.scrollTop;
    const nextTop = currentTop > 2 ? 0 : scrollEl.scrollHeight * 0.54;
    (isWindow ? window : scrollEl).scrollTo({top:nextTop, behavior:reduce.matches ? 'instant' : 'smooth'});
  }
  update(true);

  setTempo(show);
  on(reduce, 'change', motionChanged);
  return {
    setTempo, replay() { play(); },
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
  const demo = mountScrollProgress(root.querySelector('.mp-scroll-progress'), {show:params.has('show')});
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
