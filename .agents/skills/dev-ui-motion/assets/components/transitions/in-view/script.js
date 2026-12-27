/* @part in-view */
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
function mountInView(node, {show = false, once = false, root, targets, threshold = 0, rootMargin = '0px'} = {}) {
  const life = new AbortController();
  const on = (el, type, fn, opts) => el.addEventListener(type, fn, {signal:life.signal, ...opts});
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const one = selector => node.querySelector(selector);
  const all = selector => Array.from(node.querySelectorAll(selector));
  const cleanup = fn => life.signal.addEventListener('abort', fn, {once:true});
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

  const scroller = root === undefined ? one('.scroll') : root;
  const rows = targets ? (typeof targets === 'string' ? all(targets) : Array.from(targets)) : all('section');
  const seen = new Set();
  const minRatio = Array.isArray(threshold) ? threshold[0] : threshold;
  let raf = 0, ioCallbacks = 0, ioScrollActive = false;

  function update(row, visible) {
    if (visible && once) seen.add(row);
    row.classList.toggle('waiting', !reduce.matches && !visible && !seen.has(row));
  }
  function measure() {
    raf = 0;
    const area = scroller ? scroller.getBoundingClientRect() : {top:0, bottom:window.innerHeight};
    for (const row of rows) {
      const box = row.getBoundingClientRect();
      const overlap = Math.max(0, Math.min(box.bottom, area.bottom) - Math.max(box.top, area.top));
      const ratio = box.height > 0 ? overlap / box.height : (overlap > 0 ? 1 : 0);
      const visible = minRatio > 0 ? ratio >= minRatio : (box.bottom > area.top && box.top < area.bottom);
      update(row, visible);
    }
  }
  function scheduleMeasure() {
    if (ioScrollActive || raf) return;
    raf = requestAnimationFrame(measure);
  }

  rows.forEach(row => row.classList.add('waiting'));
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      ioCallbacks++;
      if (ioCallbacks >= 2) {
        ioScrollActive = true;
        if (raf) { cancelAnimationFrame(raf); raf = 0; }
      }
      for (const entry of entries) update(entry.target, entry.isIntersecting);
    }, {root:scroller || null, threshold, rootMargin});
    rows.forEach(row => observer.observe(row));
    cleanup(() => observer.disconnect());
  }
  // 部分本地预览器保留观察器接口，却不发送滚动通知；仅在未确认回调前以 rAF 节流兜底。
  on(scroller || window, 'scroll', scheduleMeasure, {passive:true});
  on(window, 'resize', () => {
    ioScrollActive = false;
    scheduleMeasure();
  }, {passive:true});
  cleanup(() => cancelAnimationFrame(raf));

  function changeMotion() { measure(); }
  function play() {
    const targetEl = scroller || window;
    const top = scroller ? scroller.scrollTop : window.scrollY;
    const bottom = scroller ? scroller.scrollHeight : document.documentElement.scrollHeight;
    targetEl.scrollTo({top:top ? 0 : bottom, behavior:reduce.matches ? 'instant' : 'smooth'});
  }
  measure();

  setTempo(show);
  on(reduce, 'change', motionChanged);
  return {
    setTempo, replay() { play(); },
    destroy() {
      life.abort();
      cancelAnimationFrame(raf);
      for (const effect of node.getAnimations({subtree:true})) effect.cancel();
    }
  };
}
/* @end */

function mountDemo(root, params) {
  const tools = root.querySelector('.mp-tools');
  tools.hidden = params.has('embed');
  const demo = mountInView(root.querySelector('.mp-in-view'), {show:params.has('show')});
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
