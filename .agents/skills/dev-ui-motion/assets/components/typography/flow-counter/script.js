/* @part flow-counter */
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
function mountFlowCounter(el, options = {}) {
  const scope = new AbortController();
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  const find = selector => el.querySelector(selector);
  const setTempo = slow => el.toggleAttribute('data-slow', !!slow);
  setTempo(options.show);

  function halfDigits(options, node, initial) {
    const fmt = new Intl.NumberFormat(options.locale || 'zh-CN', { ...options.format, numberingSystem: 'latn' });
    let value, frame, positions = new Map(), moving = [];
    const mod = n => (n % 10 + 10) % 10;
    function draw(p) {
      for (const { key, strip, from, to } of moving) {
        const n = from + (to - from) * p;
        positions.set(key, n);
        const row = Math.floor(n);
        const pair = mod(row) + '\n' + mod(row + 1);
        if (strip.textContent !== pair) strip.textContent = pair;
        strip.style.transform = 'translateY(' + (row - n) * 50 + '%)';
      }
    }
    function finish() {
      cancelAnimationFrame(frame);
      draw(1);
    }
    let lastUpdate = -Infinity;
    function set(next, { scrubbing = false } = {}) {
      if (!Number.isFinite(next) || next === value) return;
      cancelAnimationFrame(frame);
      const parts = fmt.formatToParts(next);
      let integer = parts.reduce((n, p) => n + (p.type === 'integer' ? p.value.length : 0), 0);
      let fraction = 0;
      const up = Math.abs(next) > Math.abs(value);
      const now = performance.now();
      const continuous = scrubbing || now - lastUpdate < 160;
      if (value !== undefined) lastUpdate = now;
      const previous = positions;
      positions = new Map();
      moving = [];
      const fragment = document.createDocumentFragment();
      for (const part of parts) {
        if (!['integer', 'fraction'].includes(part.type)) {
          fragment.append(part.value);
          continue;
        }
        for (const char of part.value) {
          const key = part.type === 'integer' ? --integer : --fraction;
          const digit = Number(char);
          const from = previous.get(key) ?? digit;
          const forward = mod(digit - from);
          const delta = continuous ? (forward > 5 ? forward - 10 : forward)
            : up ? forward : -mod(from - digit);
          const wheel = document.createElement('span');
          wheel.className = 'hs-wheel';
          const strip = document.createElement('i');
          wheel.append(strip);
          fragment.append(wheel);
          moving.push({ key, from, to: Math.round(from + delta), strip });
        }
      }
      node.replaceChildren(fragment);
      const label = fmt.format(next);
      node.setAttribute('aria-label', label);
      node.style.fontSize = Math.min(20, 125 / label.length) + 'cqw';
      value = next;
      if (media.matches || !previous.size) return finish();
      const start = performance.now();
      const duration = el.hasAttribute('data-slow') ? 450 : continuous ? 220 : 260;
      const tick = time => {
        const t = Math.min(1, Math.max(0, time - start) / duration);
        draw(1 - (1 - t) ** 3);
        if (t < 1) frame = requestAnimationFrame(tick);
      };
      tick(start);
    }
    set(initial);
    return { set, finish, destroy: finish };
  }

  const api = halfDigits(options, find('.hs-number'), options.value ?? 1289);
  media.addEventListener('change', () => {
    if (media.matches) api.finish();
  }, { signal: scope.signal });
  return {
    ...api, setTempo,
    destroy() {
      if (scope.signal.aborted) return;
      scope.abort();
      api.destroy?.();
      for (const animation of el.getAnimations({ subtree: true })) animation.cancel();
    }
  };
}
/* @end */

function mountDemo(root, params) {
  const page = root.querySelector('.hs-stage');
  const slot = page.querySelector('.hs-slot');
  const node = slot.querySelector('.hs');
  const original = node.cloneNode(true);
  const tempo = page.querySelector('[data-tempo]');
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  const controller = new AbortController();
  const { signal } = controller;
  let slow = params.has('show'), previewItem = null, alarms = [];
  const tools = page.querySelector('.hs-tools');
  if (tools) tools.hidden = params.has('embed');
  function create(el, preview) {
    const ui = mountFlowCounter(el, { show: !preview && slow });
    if (!preview) {
      const hit = document.createElement('button');
      hit.type = 'button';
      hit.className = 'hs-hit';
      hit.setAttribute('aria-label', '切换示例读数');
      let value = 1289;
      hit.addEventListener('click', () => {
        value = value === 1289 ? 1290 : value === 1290 ? 1312 : 1289;
        ui.set(value);
      }, { signal });
      el.append(hit);
    }
    return ui;
  }
  const live = create(node, false);
  function stop() {
    alarms.forEach(clearTimeout);
    alarms = [];
    if (previewItem) {
      previewItem.ui.destroy();
      previewItem.el.remove();
      previewItem = null;
    }
    slot.removeAttribute('data-playing');
  }
  function setTempo(next) {
    slow = !!next;
    live.setTempo(slow);
    tempo?.setAttribute('aria-pressed', String(slow));
    if (tempo) tempo.textContent = slow ? '演示节奏' : '实用节奏';
  }
  function replay() {
    stop();
    if (media.matches || signal.aborted) return;
    const after = (ms, fn) => alarms.push(setTimeout(fn, ms));
    const clipEl = original.cloneNode(true);
    clipEl.inert = true;
    clipEl.toggleAttribute('data-preview', true);
    slot.append(clipEl);
    const clip = create(clipEl, true);
    previewItem = { el: clipEl, ui: clip };
    slot.toggleAttribute('data-playing', true);
    after(390, () => clip.set(1290));
    after(1860, () => clip.set(1312));
    after(3140, () => clip.set(1289));
    after(4100, stop);
  }
  for (const name of ['pointerdown', 'keydown', 'input', 'click'])
    slot.addEventListener(name, stop, { capture: true, signal });
  media.addEventListener('change', stop, { signal });
  page.querySelector('[data-replay]')?.addEventListener('click', replay, { signal });
  tempo?.addEventListener('click', () => { stop(); setTempo(!slow); }, { signal });
  setTempo(slow);
  if (params.has('replay')) replay();
  return {
    replay, setTempo,
    destroy() {
      controller.abort();
      stop();
      live.destroy();
    }
  };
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
