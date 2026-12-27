/* @part infinite-slider */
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
function mountInfiniteSlider(node, {show = false, pixelsPerSecond = 100, speedOnHover = 24, reverse = false} = {}) {
  const life = new AbortController();
  const on = (el, type, fn) => el.addEventListener(type, fn, {signal:life.signal});
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const one = selector => node.querySelector(selector);
  const cleanup = fn => life.signal.addEventListener('abort', fn, {once:true});
  const speed = () => show ? 1.55 : 1;
  function setTempo(value) {
    show = !!value;
    node.style.setProperty('--mp-rate', show ? '1.55' : '1');
    changeTempo();
  }
  function motionChanged() {
    if (reduce.matches) {
      for (const effect of node.getAnimations({subtree:true})) effect.cancel();
    }
    changeMotion();
  }

  const track = one('.track'), view = one('.window'), group = one('.set');
  const control = one('button');
  let loop = null, clones = [], width = 0, viewWidth = 0;
  let hover = false, focused = false, paused = true, visible = true;
  let rateFrame = null, currentRate = 1;

  function clearClones() {
    clones.forEach(c => c.remove());
    clones = [];
  }
  function ensureClones(groupW, viewW) {
    const needed = groupW > 0 ? Math.max(1, Math.ceil(viewW / groupW)) : 1;
    if (clones.length === needed) return;
    clearClones();
    for (let i = 0; i < needed; i++) {
      const copy = group.cloneNode(true);
      copy.setAttribute('aria-hidden', 'true');
      copy.inert = true;
      track.append(copy);
      clones.push(copy);
    }
  }
  function targetRate() {
    const active = (hover || focused) ? speedOnHover : pixelsPerSecond;
    return Math.max(0, active / pixelsPerSecond / speed());
  }
  function syncButton() {
    if (!control) return;
    control.disabled = reduce.matches;
    control.setAttribute('aria-pressed', String(paused));
    control.setAttribute('aria-label', paused ? '继续滚动' : '暂停滚动');
  }
  function rampRate(immediate = false) {
    cancelAnimationFrame(rateFrame);
    rateFrame = null;
    if (!loop) return;
    const goal = targetRate();
    if (paused || !visible) {
      loop.pause();
      return;
    }
    if (goal <= .001 && (immediate || reduce.matches)) {
      currentRate = 0;
      loop.pause();
      return;
    }
    loop.play();
    if (immediate || reduce.matches) {
      currentRate = goal;
      loop.updatePlaybackRate(goal);
      return;
    }
    const from = currentRate || .02;
    const startTime = performance.now();
    const duration = 220 * speed();
    function tick(now) {
      if (!loop || paused) { rateFrame = null; return; }
      const t = Math.min(1, Math.max(0, (now - startTime) / duration));
      const eased = 1 - Math.pow(1 - t, 3);
      currentRate = from + (goal - from) * eased;
      if (t >= 1 && goal <= .001) {
        currentRate = 0;
        loop.pause();
        rateFrame = null;
        return;
      }
      loop.updatePlaybackRate(Math.max(.01, currentRate));
      if (t < 1) rateFrame = requestAnimationFrame(tick);
      else rateFrame = null;
    }
    rateFrame = requestAnimationFrame(tick);
  }
  function sync(immediate = false) {
    syncButton();
    rampRate(immediate);
  }
  function start(reset = false) {
    const progress = reset ? 0 : loop?.effect.getComputedTiming().progress || 0;
    cancelAnimationFrame(rateFrame);
    rateFrame = null;
    loop?.cancel();
    loop = null;
    width = group.getBoundingClientRect().width;
    viewWidth = view.getBoundingClientRect().width;
    if (reduce.matches || !width) {
      clearClones();
      syncButton();
      return;
    }
    ensureClones(width, viewWidth);
    view.scrollLeft = 0;
    const duration = width * 1000 / pixelsPerSecond;
    const frames = [{transform:'translateX(0)'}, {transform:'translateX(' + (-width) + 'px)'}];
    loop = track.animate(reverse ? frames.reverse() : frames, {duration, iterations:Infinity});
    loop.currentTime = progress * duration;
    currentRate = targetRate();
    sync(true);
  }
  const resize = new ResizeObserver(() => {
    const nextW = group.getBoundingClientRect().width;
    const nextV = view.getBoundingClientRect().width;
    if (nextW !== width || nextV !== viewWidth) start();
  });
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync(true);
  });
  observer.observe(view);
  cleanup(() => observer.disconnect());
  resize.observe(group);
  resize.observe(view);
  cleanup(() => {
    resize.disconnect();
    cancelAnimationFrame(rateFrame);
    rateFrame = null;
    loop?.cancel();
    clearClones();
  });
  on(view, 'pointerenter', () => { hover = true; sync(); });
  on(view, 'pointerleave', () => { hover = false; sync(); });
  on(view, 'focusin', () => { focused = true; sync(); });
  on(view, 'focusout', e => {
    if (!view.contains(e.relatedTarget)) { focused = false; sync(); }
  });
  if (control) on(control, 'click', () => { paused = !paused; sync(true); });
  function changeTempo() { sync(); }
  function changeMotion() { start(true); }
  function play() { paused = false; start(true); }
  start();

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
  const demo = mountInfiniteSlider(root.querySelector('.mp-infinite-slider'), {show:params.has('show')});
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