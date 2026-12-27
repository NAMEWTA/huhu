/* @part accordion */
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
function mountAccordion(node, {show = false, allowMultiple = false, initialIndex = 0, onChange = () => {}} = {}) {
  const life = new AbortController();
  const on = (el, type, fn) => el.addEventListener(type, fn, {signal:life.signal});
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const all = selector => Array.from(node.querySelectorAll(selector));
  function setTempo(value) {
    show = !!value;
    node.style.setProperty('--mp-rate', show ? '1.55' : '1');
  }
  function motionChanged() {
    if (reduce.matches) {
      for (const effect of node.getAnimations({subtree:true})) effect.cancel();
    }
  }

  const buttons = all('section > button');
  mountAccordion._uid = (mountAccordion._uid || 0) + 1;
  const uid = 'mp-acc-' + mountAccordion._uid;
  const panels = buttons.map((b, i) => {
    const panel = b.nextElementSibling;
    if (!b.id) b.id = uid + '-btn-' + i;
    if (panel) {
      if (!panel.id) panel.id = uid + '-panel-' + i;
      b.setAttribute('aria-controls', panel.id);
      panel.setAttribute('role', 'region');
      panel.setAttribute('aria-labelledby', b.id);
    }
    return panel;
  });

  const openSet = new Set();
  let index = -1;
  function sync() {
    buttons.forEach((b, n) => {
      const open = openSet.has(n);
      b.setAttribute('aria-expanded', String(open));
      if (panels[n]) panels[n].inert = !open;
    });
  }
  function select(i, notify = true) {
    if (allowMultiple) {
      if (i < 0) openSet.clear();
      else if (i < buttons.length) {
        if (openSet.has(i)) openSet.delete(i);
        else openSet.add(i);
        index = i;
      }
      sync();
      if (notify) onChange([...openSet].sort((a, b) => a - b));
      return;
    }
    openSet.clear();
    if (i >= 0 && i < buttons.length) {
      openSet.add(i);
      index = i;
    } else {
      index = -1;
    }
    sync();
    if (notify) onChange(index);
  }
  buttons.forEach((b, i) => {
    on(b, 'click', () => select(allowMultiple ? i : (openSet.has(i) ? -1 : i)));
    on(b, 'keydown', e => {
      const n = {Home:0, End:buttons.length - 1, ArrowUp:i - 1, ArrowDown:i + 1}[e.key];
      if (n == null) return;
      e.preventDefault();
      buttons[(n + buttons.length) % buttons.length].focus();
    });
  });

  if (Array.isArray(initialIndex)) {
    for (const idx of initialIndex) {
      if (idx >= 0 && idx < buttons.length) {
        openSet.add(idx);
        index = idx;
        if (!allowMultiple) break;
      }
    }
  } else if (typeof initialIndex === 'number' && initialIndex >= 0 && initialIndex < buttons.length) {
    openSet.add(initialIndex);
    index = initialIndex;
  }
  sync();

  function play() {
    if (!buttons.length) return;
    const next = (index + 1) % buttons.length;
    if (allowMultiple) {
      openSet.clear();
      openSet.add(next);
      index = next;
      sync();
      onChange([next]);
    } else {
      select(next);
    }
  }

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
  const demo = mountAccordion(root.querySelector('.mp-accordion'), {show:params.has('show')});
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