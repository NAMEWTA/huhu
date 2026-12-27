/* @part dock */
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
function mountDock(node, {show = false, magnification = 80, distance = 150} = {}) {
  const life = new AbortController();
  const on = (el, type, fn, opts) => el.addEventListener(type, fn, {signal:life.signal, ...opts});
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const one = selector => node.querySelector(selector);
  const all = selector => Array.from(node.querySelectorAll(selector));
  const cleanup = fn => life.signal.addEventListener('abort', fn, {once:true});
  const speed = () => show ? 1.55 : 1;
  const timers = new Set();
  function stopReplay() {
    for (const timer of timers) clearTimeout(timer);
    timers.clear();
  }
  function later(ms, fn) {
    const timer = setTimeout(() => { timers.delete(timer); fn(); }, ms * speed());
    timers.add(timer);
  }
  on(node, 'pointerdown', stopReplay);
  on(node, 'keydown', stopReplay);
  on(node, 'click', stopReplay);
  function setTempo(value) {
    show = !!value;
    node.style.setProperty('--mp-rate', show ? '1.55' : '1');
  }
  function motionChanged() {
    if (reduce.matches) {
      for (const effect of node.getAnimations({subtree:true})) effect.cancel();
      stopReplay();
    }
    changeMotion();
  }

  const buttons = all('button'), panel = one('.panel');
  const baseEm = 2.5, mass = 0.1, stiffness = 150, damping = 12;
  const current = buttons.map(() => baseEm);
  const velocity = buttons.map(() => 0);
  const targets = buttons.map(() => baseEm);
  let restCenters = [], unit = 16, available = Infinity;
  let frame = 0, last = 0, pointerX = null, dirty = false, lastPointerType = '';

  function isIdle() {
    return !frame && pointerX === null && current.every(v => Math.abs(v - baseEm) < 0.003);
  }
  function measureRest() {
    unit = parseFloat(getComputedStyle(node).fontSize) || 16;
    const hostWidth = node.parentElement?.clientWidth || node.clientWidth || window.innerWidth;
    available = hostWidth / unit - 4;
    if (isIdle()) {
      restCenters = buttons.map(b => {
        const box = b.getBoundingClientRect();
        return box.left + box.width / 2;
      });
      dirty = false;
    } else if (panel) {
      const box = panel.getBoundingClientRect();
      const mid = box.left + box.width / 2;
      const gap = parseFloat(getComputedStyle(panel).columnGap) || 0.42 * unit;
      const step = baseEm * unit + gap;
      restCenters = buttons.map((_, i) => mid + (i - (buttons.length - 1) / 2) * step);
      dirty = true;
    }
  }
  function render() {
    buttons.forEach((button, i) => {
      button.style.setProperty('--size', current[i].toFixed(4) + 'em');
    });
  }
  function tick(now) {
    const totalDt = Math.min(0.032, Math.max(0, (now - last) / 1000)) / speed();
    last = now;
    const steps = Math.max(1, Math.ceil(totalDt / 0.004));
    const dt = totalDt / steps;
    let moving = false;
    for (let i = 0; i < buttons.length; i++) {
      if (reduce.matches) {
        current[i] = targets[i];
        velocity[i] = 0;
        continue;
      }
      for (let s = 0; s < steps; s++) {
        const force = stiffness * (targets[i] - current[i]) - damping * velocity[i];
        velocity[i] += (force / mass) * dt;
        current[i] += velocity[i] * dt;
      }
      if (Math.abs(targets[i] - current[i]) < 0.002 && Math.abs(velocity[i]) < 0.005) {
        current[i] = targets[i];
        velocity[i] = 0;
      } else {
        moving = true;
      }
    }
    render();
    if (moving) {
      frame = requestAnimationFrame(tick);
    } else {
      frame = 0;
      if (dirty && pointerX === null) measureRest();
    }
  }
  function ensureLoop() {
    if (reduce.matches) {
      if (frame) { cancelAnimationFrame(frame); frame = 0; }
      for (let i = 0; i < buttons.length; i++) {
        current[i] = targets[i];
        velocity[i] = 0;
      }
      render();
      return;
    }
    if (!frame) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
  }
  function magnify(position, active) {
    if (!restCenters.length) measureRest();
    pointerX = Number.isFinite(position) ? position : null;
    const range = distance * unit / 16;
    const sizes = restCenters.map(center => {
      if (!Number.isFinite(position)) return 40;
      const d = Math.abs(center - position);
      const weight = d < range ? 0.5 * (1 + Math.cos(Math.PI * d / range)) : 0;
      return 40 + (magnification - 40) * weight;
    });
    const sum = sizes.reduce((a, b) => a + b, 0) || 1;
    const fit = Math.min(1, Math.max(10, available) * 16 / sum);
    buttons.forEach((button, i) => {
      targets[i] = reduce.matches ? baseEm : (sizes[i] / 16) * fit;
      button.classList.toggle('near', button === active);
    });
    ensureLoop();
  }
  function hover(button) {
    if (isIdle()) measureRest();
    const index = buttons.indexOf(button);
    if (index >= 0) magnify(restCenters[index], button);
  }
  function reset() { magnify(Infinity); }
  function select(active) {
    buttons.forEach(b => b.setAttribute('aria-pressed', String(active === b)));
  }

  const observer = new ResizeObserver(measureRest);
  observer.observe(node.parentElement || document.documentElement);
  cleanup(() => {
    observer.disconnect();
    cancelAnimationFrame(frame);
  });

  on(node, 'pointerdown', e => { lastPointerType = e.pointerType; });
  buttons.forEach(b => {
    on(b, 'focus', () => {
      if (lastPointerType === 'touch') return;
      stopReplay();
      hover(b);
    });
    on(b, 'click', () => {
      select(b);
      if (lastPointerType === 'touch') reset();
      else hover(b);
    });
  });
  on(panel, 'pointerenter', e => {
    if (e.pointerType !== 'touch' && isIdle()) measureRest();
  });
  on(panel, 'pointermove', e => {
    if (e.pointerType === 'touch') return;
    stopReplay();
    magnify(e.clientX, e.target.closest('button'));
  });
  on(panel, 'pointerup', e => {
    if (e.pointerType === 'touch') reset();
  });
  for (const name of ['pointerleave', 'pointercancel', 'focusout']) on(panel, name, reset);
  function changeMotion() { reset(); }
  function play() {
    if (reduce.matches) return;
    if (isIdle()) measureRest();
    buttons.forEach((b, i) => later(i * 210, () => hover(b)));
    later(buttons.length * 210 + 250, reset);
  }
  measureRest();
  select(buttons[0]);

  setTempo(show);
  on(reduce, 'change', motionChanged);
  return {
    setTempo, replay() { stopReplay(); play(); },
    destroy() {
      life.abort();
      stopReplay();
      cancelAnimationFrame(frame);
      for (const effect of node.getAnimations({subtree:true})) effect.cancel();
    }
  };
}
/* @end */

function mountDemo(root, params) {
  const tools = root.querySelector('.mp-tools');
  tools.hidden = params.has('embed');
  const demo = mountDock(root.querySelector('.mp-dock'), {show:params.has('show')});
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
