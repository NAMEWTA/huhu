/* @part transition-panel */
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
function mountTransitionPanel(node, {show = false, index: initialIndex = 0, onChange} = {}) {
  const life = new AbortController();
  const on = (el, type, fn) => el.addEventListener(type, fn, {signal:life.signal});
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const one = selector => node.querySelector(selector);
  const all = selector => Array.from(node.querySelectorAll(selector));
  const cleanup = fn => life.signal.addEventListener('abort', fn, {once:true});
  const speed = () => show ? 1.55 : 1;
  function tween(el, frames, ms, delay = 0, easing = 'cubic-bezier(.22,1,.36,1)') {
    if (reduce.matches) return;
    return el.animate(frames, {duration:ms * speed(), delay:delay * speed(), easing, fill:'backwards'});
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

  const header = one('header');
  const tabs = all('header button');
  const directPanels = all(':scope > div > section');
  const panels = directPanels.length ? directPanels : all('section');
  let indicator = header?.querySelector('.indicator');
  if (header && !indicator) {
    indicator = document.createElement('i');
    indicator.className = 'indicator';
    indicator.setAttribute('aria-hidden', 'true');
    header.append(indicator);
  }

  let active = -1;
  function placeIndicator(instant = false) {
    const tab = tabs[active];
    if (!indicator || !tab) return;
    if (instant) indicator.style.transition = 'none';
    indicator.style.transform = `translateX(${tab.offsetLeft}px) scaleX(${tab.offsetWidth})`;
    if (instant) {
      indicator.getBoundingClientRect();
      indicator.style.transition = '';
    }
  }
  function select(index) {
    if (!panels[index]) return;
    const previous = active;
    const initialized = previous >= 0;
    active = index;
    const dir = initialized ? Math.sign(index - previous) : 0;
    tabs.forEach((b, i) => b.setAttribute('aria-pressed', String(i === index)));
    panels.forEach((panel, i) => {
      panel.inert = i !== index;
      panel.getAnimations().forEach(a => a.cancel());
    });
    placeIndicator(!initialized);
    if (initialized && dir) {
      tween(panels[previous], [
        {visibility:'visible', opacity:1, transform:'translateX(0) scale(1)'},
        {visibility:'visible', opacity:0, transform:`translateX(${-dir * 1.5}em) scale(.985)`}
      ], 170, 0, 'cubic-bezier(.4,0,1,1)');
      tween(panels[index], [
        {opacity:0, transform:`translateX(${dir * 1.5}em) scale(.985)`},
        {opacity:1, transform:'none'}
      ], 280, 55, 'cubic-bezier(.22,1,.36,1)');
      onChange?.(index, previous);
    }
  }

  tabs.forEach((b, i) => on(b, 'click', () => select(i)));
  if (header) {
    on(header, 'keydown', e => {
      const current = tabs.indexOf(e.target);
      if (current === -1) return;
      let next = -1;
      if (e.key === 'ArrowRight') next = (current + 1) % tabs.length;
      else if (e.key === 'ArrowLeft') next = (current - 1 + tabs.length) % tabs.length;
      else if (e.key === 'Home') next = 0;
      else if (e.key === 'End') next = tabs.length - 1;
      if (next === -1) return;
      e.preventDefault();
      tabs[next].focus();
      select(next);
    });
    const observer = new ResizeObserver(() => placeIndicator(true));
    observer.observe(header);
    cleanup(() => observer.disconnect());
  }

  select(panels[initialIndex] ? initialIndex : 0);
  function play() { select((active + 1) % tabs.length); }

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
  const demo = mountTransitionPanel(root.querySelector('.mp-transition-panel'), {show:params.has('show')});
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
