/* @part animated-background */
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
function mountAnimatedBackground(node, {show = false, enableHover = true, initialIndex = 0, onChange = () => {}} = {}) {
  const life = new AbortController();
  const on = (el, type, fn) => el.addEventListener(type, fn, {signal:life.signal});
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
  }

  const buttons = all('button'), plate = one('i');
  let index = -1, destination, stretch;
  function move(i, instant = false) {
    const b = buttons[i];
    if (!b || !plate) return;
    if (instant || destination !== b) {
      const scale = getComputedStyle(plate).scale;
      stretch?.cancel();
      if (!instant && !reduce.matches) {
        stretch = plate.animate([
          { scale: scale === 'none' ? '1 1' : scale },
          { scale: '1.12 1', offset: .43 },
          { scale: '1 1' }
        ], { duration: show ? 434 : 280, easing: 'ease-in-out' });
      }
      destination = b;
    }
    if (instant) plate.style.transition = 'none';
    plate.style.width = b.offsetWidth + 'px';
    plate.style.transform = 'translateX(' + b.offsetLeft + 'px)';
    if (instant) {
      plate.getBoundingClientRect();
      plate.style.transition = '';
    }
  }
  function select(i, notify = true, instant = false) {
    if (!buttons[i]) return;
    const changed = index !== i;
    index = i;
    buttons.forEach((b, n) => b.setAttribute('aria-pressed', String(i === n)));
    move(i, instant);
    if (notify && changed) onChange(i);
  }
  buttons.forEach((b, i) => {
    on(b, 'click', () => select(i));
    on(b, 'pointerenter', e => { if (enableHover && e.pointerType === 'mouse') move(i); });
    on(b, 'focus', () => { if (enableHover) move(i); });
    on(b, 'keydown', e => {
      const next = {
        ArrowLeft: (i - 1 + buttons.length) % buttons.length,
        ArrowRight: (i + 1) % buttons.length,
        Home: 0,
        End: buttons.length - 1
      }[e.key];
      if (next == null) return;
      e.preventDefault();
      buttons[next].focus();
      select(next);
    });
  });
  on(node, 'pointerleave', () => move(index));
  on(node, 'focusout', e => {
    if (!node.contains(e.relatedTarget)) move(index);
  });
  const observer = new ResizeObserver(() => move(index, true));
  observer.observe(node);
  buttons.forEach(button => observer.observe(button));
  cleanup(() => observer.disconnect());
  const startIdx = Math.max(0, Math.min(buttons.length - 1, initialIndex));
  select(startIdx, false, true);
  function play() { select(index === 0 ? buttons.length - 1 : 0, false); }

  setTempo(show);
  on(reduce, 'change', motionChanged);
  return {
    select, setTempo, replay() { play(); },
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
  const demo = mountAnimatedBackground(root.querySelector('.mp-animated-background'), {show:params.has('show')});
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