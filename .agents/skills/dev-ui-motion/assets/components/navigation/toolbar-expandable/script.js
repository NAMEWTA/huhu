/* @part toolbar-expandable */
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
function mountToolbarExpandable(node, {show = false} = {}) {
  const life = new AbortController();
  const on = (el, type, fn) => el.addEventListener(type, fn, {signal:life.signal});
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const one = selector => node.querySelector(selector);
  const all = selector => Array.from(node.querySelectorAll(selector));
  const cleanup = fn => life.signal.addEventListener('abort', fn, {once:true});
  const speed = () => show ? 1.55 : 1;
  function tween(el, frames, ms, delay = 0, easing = 'cubic-bezier(.22,1,.36,1)', fill = 'backwards') {
    if (reduce.matches) return null;
    return el.animate(frames, {duration:ms * speed(), delay:delay * speed(), easing, fill});
  }
  function setTempo(value) {
    show = !!value;
    node.style.setProperty('--mp-rate', show ? '1.55' : '1');
  }
  function motionChanged() {
    if (reduce.matches) {
      for (const effect of node.getAnimations({subtree:true})) effect.cancel();
      sections.forEach((sec, i) => {
        sec.hidden = i !== active;
        sec.inert = i !== active;
      });
    }
  }

  const row = one('.row'), content = one('.content');
  const buttons = all('.row button'), sections = all('.content > section');
  const prefix = 'mp-te-' + Math.random().toString(36).slice(2, 7) + '-';
  buttons.forEach((button, i) => {
    const sec = sections[i];
    if (!sec) return;
    if (!sec.id) sec.id = prefix + i;
    button.setAttribute('aria-controls', sec.id);
    sec.inert = sec.hidden;
  });

  let active = -1, closingAnim = null;
  function size() {
    const target = active >= 0 ? sections[active] : null;
    content.style.height = (target ? target.offsetHeight : 0) + 'px';
  }
  function select(index) {
    const previous = active;
    active = sections[index] ? index : -1;
    if (closingAnim) { closingAnim.cancel(); closingAnim = null; }
    buttons.forEach((button, i) => button.setAttribute('aria-expanded', String(i === active)));

    if (active === -1) {
      const closing = sections[previous];
      sections.forEach((sec, i) => {
        sec.inert = true;
        if (i !== previous) sec.hidden = true;
      });
      size();
      if (closing && !reduce.matches) {
        closing.getAnimations().forEach(a => a.cancel());
        const anim = tween(closing, [{opacity:1, transform:'none'}, {opacity:0, transform:'translateY(4px)'}], 180, 0, 'ease-out', 'forwards');
        closingAnim = anim;
        anim?.finished.then(() => {
          if (closingAnim === anim) {
            closingAnim = null;
            closing.hidden = true;
            anim.cancel();
          }
        }).catch(() => {});
      } else if (closing) {
        closing.hidden = true;
      }
      return;
    }

    sections.forEach((sec, i) => {
      sec.getAnimations().forEach(a => a.cancel());
      sec.hidden = i !== active;
      sec.inert = i !== active;
    });
    size();
    tween(sections[active], [{opacity:0, transform:'translateY(4px)'}, {opacity:1, transform:'none'}], 220);
  }
  const observer = new ResizeObserver(size);
  sections.forEach(el => observer.observe(el));
  cleanup(() => observer.disconnect());
  buttons.forEach((b, i) => on(b, 'click', () => select(active === i ? -1 : i)));
  on(row, 'keydown', e => {
    const index = buttons.indexOf(e.target);
    if (index === -1) return;
    let next = -1;
    if (e.key === 'ArrowRight') next = (index + 1) % buttons.length;
    else if (e.key === 'ArrowLeft') next = (index - 1 + buttons.length) % buttons.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = buttons.length - 1;
    if (next === -1) return;
    e.preventDefault();
    buttons[next].focus();
  });
  on(document, 'pointerdown', e => {
    if (active !== -1 && !e.composedPath().includes(node)) select(-1);
  });
  on(node, 'keydown', e => {
    if (active !== -1 && e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      buttons[active]?.focus();
      select(-1);
    }
  });
  function play() { select(active === buttons.length - 1 ? -1 : active + 1); }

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
  const demo = mountToolbarExpandable(root.querySelector('.mp-toolbar-expandable'), {show:params.has('show')});
  const [replay, tempo] = tools.querySelectorAll('button');
  replay.onclick = () => demo.replay();
  tempo.setAttribute('aria-pressed', String(params.has('show')));
  tempo.onclick = () => {
    const slow = tempo.getAttribute('aria-pressed') !== 'true';
    tempo.setAttribute('aria-pressed', String(slow));
    demo.setTempo(slow);
  };
  if (params.has('replay')) demo.replay();
  return { ...demo, dismiss() { demo.select(-1); }, destroy() { replay.onclick = tempo.onclick = null; demo.destroy(); } };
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
