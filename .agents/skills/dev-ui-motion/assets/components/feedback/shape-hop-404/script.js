/* @part shape-hop */
function mountShapeHop(node, { locked: initialLocked = false, autoplay = true, onToggle } = {}) {
  const tiles = [...node.children];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const events = new AbortController();
  const first = [0, 1, 2, 3], unpacked = [1, 0, 2, 3];
  const corners = ['50% 50% 16% 16%', '19%', '6%', '16% 16% 50% 50%'];
  const animations = new Map();
  const timers = new Set();
  const clamp = v => Math.min(1, Math.max(0, v));
  let order, locked = false, hovering = false;

  // 坐标用单块边长作单位。变换顺序保证旋转不改变落点。
  function pose(i, slot, grid = false, lift = 0, squash = 0) {
    const x = grid ? 2.1 + (i === 1 || i === 2 ? -.425 : .425) : 1.4 * slot;
    const y = grid ? (i < 2 ? -.425 : .425) : -lift * .91 + squash * .06;
    const turn = (i === 2 && !grid ? 45 : 0) + lift * (i === 2 ? -9 : 9);
    const scale = grid ? .75 : i === 2 ? .74 : 1;
    const scaleStr = squash ? 'scale('+(scale*(1+squash*.07)).toFixed(4)+','+(scale*(1-squash*.08)).toFixed(4)+')' : 'scale('+scale+')';
    return {
      transform: 'translate('+(x*100).toFixed(3)+'%,'+(y*100).toFixed(3)+'%) rotate('+turn.toFixed(2)+'deg) '+scaleStr,
      borderRadius: grid ? (i === 0 ? '17% 50% 17% 17%' : '17%') : corners[i]
    };
  }

  function move(i, frames, ms) {
    const el = tiles[i];
    const old = animations.get(el);
    if (old) {
      // 反向时取当前帧，避免从上一个目标位置重新起跳。
      if (old.playState === 'running') { try { old.commitStyles(); } catch {} }
      old.cancel();
      animations.delete(el);
    }
    const start = { transform: el.style.transform, borderRadius: el.style.borderRadius };
    Object.assign(el.style, frames.at(-1));
    if (!ms || reduced.matches) return;
    const anim = el.animate([start, ...frames], {
      duration: ms, easing: frames.length > 1 ? 'linear' : 'cubic-bezier(.24,.8,.18,1)'
    });
    animations.set(el, anim);
    anim.onfinish = () => { if (animations.get(el) === anim) animations.delete(el); };
  }

  function place(row, grid, ms) {
    order = [...row];
    node.dataset.layout = grid ? 'grid' : 'row';
    order.forEach((i, slot) => move(i, [pose(i, slot, grid)], ms));
  }
  function hop(slot, duration) {
    const a = order[slot], b = order[slot + 1];
    tiles.forEach((el, i) => { el.style.zIndex = i === a ? 1 : 0; });
    const steps = 12;
    const arcFrames = [], swapFrames = [];
    for (let k = 1; k <= steps; k++) {
      const t = k / steps;
      const easedX = t * t * (3 - 2 * t);
      arcFrames.push(pose(a, slot + easedX, false, 4 * t * (1 - t)));
      const s = clamp((t - .08) / .68);
      const slide = s * s * (3 - 2 * s);
      const duck = -.08 * Math.sin(s * Math.PI);
      const cushion = t > .76 && k < steps ? Math.sin(((t - .76) / .24) * Math.PI) : 0;
      swapFrames.push(pose(b, slot + 1 - slide, false, duck, cushion));
    }
    move(a, arcFrames, duration);
    move(b, swapFrames, duration);
    [order[slot], order[slot+1]] = [b,a];
  }
  function later(ms, fn) {
    const id = setTimeout(() => { timers.delete(id); fn(); }, ms);
    timers.add(id);
  }
  function stop() {
    timers.forEach(clearTimeout);
    timers.clear();
    node.removeAttribute('data-playing');
  }
  function jumpFrom(slot) {
    if (reduced.matches) return;
    const slow = node.dataset.tempo === 'show';
    hop(slot, slow ? 440 : 305);
    const next = (slot + 1) % 3;
    later(next ? (slow ? 600 : 430) : (slow ? 1100 : 910), () => jumpFrom(next));
  }
  function cluster(grid) {
    stop();
    const slow = node.dataset.tempo === 'show';
    place(unpacked, grid, slow ? 350 : 205);
    if (!grid && autoplay && !reduced.matches) later(slow ? 510 : 320, () => jumpFrom(0));
  }
  function lock(on, notify = false) {
    const next = Boolean(on);
    const changed = locked !== next;
    locked = next;
    node.setAttribute('aria-pressed', String(next));
    if (notify && changed) onToggle?.(next);
  }
  function setLocked(on) {
    lock(on, false);
    cluster(locked);
  }
  function reset() {
    stop();
    lock(false);
    hovering = false;
    place(first, false, 0);
    if (autoplay && !reduced.matches) later(155, () => jumpFrom(1));
  }
  function replay() {
    reset();
    stop();
    if (reduced.matches) return;
    node.setAttribute('data-playing', '');
    // 录屏从第一组跳跃中段开始，两次悬停打断了不同的图形。
    function run(start, slot = 0, count = 3) {
      for (let j = 0; j < count; j++) later(start + 600*j, () => hop(slot+j, 440));
    }
    run(155,1,2);
    run(1850);
    run(4150);
    for (const [enter, leave] of [[5980,7100],[10620,11600]]) {
      later(enter, () => place(unpacked,true,370));
      later(leave, () => place(unpacked,false,315));
    }
    run(7560);
    run(9860,0,2);
    run(12100);
    run(14400);
    run(16700);
    later(18600, stop);
  }
  function listen(name, fn) { node.addEventListener(name, fn, {signal:events.signal}); }
  listen('pointerenter', e => {
    if (e.pointerType !== 'mouse') return;
    hovering = true;
    if (!locked) cluster(true);
  });
  listen('pointerleave', () => {
    if (hovering && !locked) cluster(false);
    hovering = false;
  });
  listen('click', () => { lock(!locked, true); cluster(locked); });
  listen('keydown', e => {
    if (e.key === 'Escape' && (locked || node.hasAttribute('data-playing') || node.dataset.layout === 'grid')) {
      e.preventDefault();
      lock(false, locked);
      cluster(false);
    }
  });
  reduced.addEventListener('change', () => cluster(locked || hovering), {signal:events.signal});
  if (initialLocked) { lock(true, false); place(unpacked, true, 0); }
  else reset();
  return {
    replay, reset, setLocked,
    destroy() {
      stop();
      events.abort();
      animations.forEach(anim => anim.cancel());
      animations.clear();
    }
  };
}
/* @end */

function mountDemo(root, params) {
  const tools = root.querySelector('.sh-tools');
  const speed = tools.querySelector('[data-speed]');
  const play = tools.querySelector('[data-replay]');
  tools.hidden = params.has('embed');
  const node = root.querySelector('.sh-mark');
  const panel = root.querySelector('.sh-message');
  const title = panel.querySelector('h1');
  const note = panel.querySelector('p');
  const home = panel.querySelector('.sh-home');
  const initial = [title.textContent, note.textContent, home.textContent];
  const shapes = mountShapeHop(node);
  function visit(atHome) {
    panel.toggleAttribute('data-home', atHome);
    [title.textContent, note.textContent, home.textContent] = atHome
      ? ['Home', 'Local preview', 'Back to 404'] : initial;
  }
  home.onclick = () => {
    visit(!panel.hasAttribute('data-home'));
    shapes.reset();
  };
  const demo = {
    replay() { visit(false); shapes.replay(); },
    destroy() { home.onclick = null; visit(false); shapes.destroy(); }
  };
  function setTempo(show) {
    node.dataset.tempo = show ? 'show' : 'fast';
    speed.textContent = show ? '演示节奏' : '实用节奏';
    speed.setAttribute('aria-pressed', String(show));
  }
  setTempo(params.has('show'));
  speed.onclick = () => setTempo(node.dataset.tempo !== 'show');
  play.onclick = demo.replay;
  if (params.has('replay')) demo.replay();
  return {
    replay: demo.replay, setTempo,
    destroy() { speed.onclick = play.onclick = null; demo.destroy(); }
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
