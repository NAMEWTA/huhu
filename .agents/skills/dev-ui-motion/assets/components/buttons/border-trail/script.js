/* @part border-trail */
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
function mountBorderTrail(node, { show = false, duration = 1450, size, busy = false } = {}) {
  const scope = new AbortController();
  const on = (el, type, fn) => el.addEventListener(type, fn, { signal: scope.signal });
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const button = node.querySelector('button');
  const light = node.querySelector('i');
  let animation;
  if (size != null) node.style.setProperty('--trail-size', typeof size === 'number' ? size + 'px' : size);
  function stop() {
    animation?.cancel();
    animation = null;
  }
  function play() {
    stop();
    if (scope.signal.aborted || reduce.matches || document.hidden) return;
    animation = light.animate([
      { offsetDistance: '0%', opacity: busy ? 1 : 0 },
      { offsetDistance: '10%', opacity: 1 },
      { offsetDistance: '90%', opacity: 1 },
      { offsetDistance: '100%', opacity: busy ? 1 : 0 }
    ], { duration, iterations: busy ? Infinity : 1 });
    animation.playbackRate = show ? 1 / 1.55 : 1;
  }
  function setBusy(value) {
    busy = !!value;
    button.setAttribute('aria-busy', String(busy));
    if (busy) play();
    else stop();
  }
  const highlight = () => {
    if (!busy && animation?.playState !== 'running') play();
  };
  on(button, 'pointerenter', highlight);
  on(button, 'focus', highlight);
  on(button, 'blur', () => { if (!busy) stop(); });
  on(button, 'pointerleave', () => { if (!busy && !button.matches(':focus-visible')) stop(); });
  on(reduce, 'change', () => setBusy(busy));
  on(document, 'visibilitychange', () => setBusy(busy));
  setBusy(busy);
  return {
    setBusy, replay: play,
    setTempo(value) {
      show = !!value;
      if (animation) animation.updatePlaybackRate(show ? 1 / 1.55 : 1);
    },
    destroy() { scope.abort(); stop(); button.removeAttribute('aria-busy'); }
  };
}
/* @end */

function mountDemo(root, params) {
  const tools = root.querySelector('.mp-tools');
  tools.hidden = params.has('embed');
  const demo = mountBorderTrail(root.querySelector('.mp-border-trail'), {show:params.has('show')});
  const button = root.querySelector('.mp-border-trail button');
  let timer;
  button.onclick = () => {
    if (timer) return;
    demo.setBusy(true);
    button.querySelector('b').textContent = '渲染中';
    timer = setTimeout(() => {
      timer = null;
      demo.setBusy(false);
      button.querySelector('b').textContent = '渲染预览';
    }, 2400);
  };
  const [replay, tempo] = tools.querySelectorAll('button');
  replay.onclick = () => demo.replay();
  tempo.setAttribute('aria-pressed', String(params.has('show')));
  tempo.onclick = () => {
    const slow = tempo.getAttribute('aria-pressed') !== 'true';
    tempo.setAttribute('aria-pressed', String(slow));
    demo.setTempo(slow);
  };
  if (params.has('replay')) demo.replay();
  return { ...demo, destroy() { clearTimeout(timer); button.onclick = replay.onclick = tempo.onclick = null; demo.destroy(); } };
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