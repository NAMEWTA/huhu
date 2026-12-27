/* @part animated-group */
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
function mountAnimatedGroup(node, {show = false, preset = 'slide', stagger = 100, itemSelector = 'figure'} = {}) {
  const life = new AbortController();
  const on = (el, type, fn) => el.addEventListener(type, fn, {signal:life.signal});
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const all = selector => Array.from(node.querySelectorAll(selector));
  const cleanup = fn => life.signal.addEventListener('abort', fn, {once:true});
  const speed = () => show ? 1.55 : 1;
  function tween(el, frames, ms, delay = 0, easing = 'cubic-bezier(.22,.85,.28,1)') {
    if (reduce.matches) return;
    return el.animate(frames, {duration:ms*speed(), delay:delay*speed(), easing, fill:'backwards'});
  }
  function setTempo(value) {
    show = !!value;
    node.style.setProperty('--mp-rate', show ? '1.55' : '1');
  }
  function motionChanged() {
    if (reduce.matches) {
      for (const effect of node.getAnimations({subtree:true})) effect.cancel();
    }
  }

  const presets = {
    slide: {
      frames: [{opacity:0, transform:'translateY(1.25em)'}, {opacity:1, transform:'none'}],
      duration: 430,
      easing: 'cubic-bezier(.22,.94,.32,1)',
      origin: ''
    },
    flip: {
      frames: [{opacity:0, transform:'rotateX(-88deg)'}, {opacity:1, transform:'none'}],
      duration: 480,
      easing: 'cubic-bezier(.2,.88,.3,1)',
      origin: 'top center'
    },
    bounce: {
      frames: [
        {opacity:0, transform:'translateY(-2.4em) scale(.94)', offset:0},
        {opacity:1, transform:'translateY(.32em) scale(1.015)', offset:.58},
        {opacity:1, transform:'translateY(-.12em) scale(.996)', offset:.8},
        {opacity:1, transform:'none', offset:1}
      ],
      duration: 560,
      easing: 'cubic-bezier(.22,.61,.36,1)',
      origin: ''
    }
  };
  const triggers = all('[data-mode]');
  let mode = Object.hasOwn(presets, preset) ? preset : 'slide';
  function reveal(kind) {
    if (!Object.hasOwn(presets, kind)) return;
    mode = kind;
    const config = presets[kind];
    triggers.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === kind)));
    all(itemSelector).forEach((el, i) => {
      el.getAnimations().forEach(a => a.cancel());
      el.style.transformOrigin = config.origin;
      tween(el, config.frames, config.duration, i * stagger, config.easing);
    });
  }
  function play() { reveal(mode); }
  triggers.forEach(b => on(b, 'click', () => reveal(b.dataset.mode)));
  cleanup(() => { all(itemSelector).forEach(el => { el.style.transformOrigin = ''; }); });
  play();

  setTempo(show);
  on(reduce, 'change', motionChanged);
  return {
    reveal, setTempo, replay() { play(); },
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
  const demo = mountAnimatedGroup(root.querySelector('.mp-animated-group'), {show:params.has('show')});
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