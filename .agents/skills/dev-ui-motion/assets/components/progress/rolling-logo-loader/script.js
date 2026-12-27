/* @part wave-field */
function drawLoaderWaves(svg) {
  // 在首尾两条贝塞尔曲线之间插值。整组曲线只在挂载时生成一次。
  function family(first, last, count, fill, stroke) {
    const lines = Array.from({ length: count }, (_, index) => {
      const p = first.map((value, i) => Math.round(value + (last[i] - value) * index / (count - 1)));
      return `M0 ${p[0]}C${p.slice(1, 7).join(' ')}S${p[7]} ${p[8]} 1440 ${p[9]}`;
    });
    fill.setAttribute('d', lines[0] + 'V340H0Z');
    stroke.setAttribute('d', lines.join(' '));
  }
  const [wash, dots, threads, points] = svg.querySelectorAll('path');
  family([55,235,54,357,321,721,264,1190,36,112], [245,187,123,513,221,755,281,1230,246,201], 20, wash, threads);
  family([164,274,322,475,140,806,225,1250,283,32], [294,262,64,498,294,826,317,1202,59,258], 14, dots, points);
}
/* @end */

/* @part portal-loader */
function mountPortalLoader(stage) {
  const ball = stage.querySelector('.rl-ball');
  const waves = stage.querySelector('.rl-waves');
  if (waves) drawLoaderWaves(waves);
  stage.removeAttribute('data-stopped');

  const motions = () => ball.getAnimations({ subtree: true })
    .filter(a => a.animationName === 'rl-travel' || a.animationName === 'rl-turn');
  function endReplay() { stage.removeAttribute('data-playing'); }
  function onCycle(event) {
    if (event.animationName !== 'rl-travel' || !stage.hasAttribute('data-playing')) return;
    // 从后续循环倒回零点也会触发 animationiteration，首轮仍在播放。
    if (event.type === 'animationcancel' || motions()[0]?.effect.getComputedTiming().currentIteration > 0) endReplay();
  }
  ball.addEventListener('animationiteration', onCycle);
  ball.addEventListener('animationcancel', onCycle);

  function pause(value) {
    endReplay();
    stage.toggleAttribute('data-paused', value);
  }
  function replay() {
    pause(false);
    const active = motions();
    for (const animation of active) animation.currentTime = 0;
    stage.toggleAttribute('data-playing', active.length > 0);
  }
  function setTempo(show) {
    // 更改周期后恢复同一帧，避免球在切速时换边。
    const phase = motions()[0]?.effect.getComputedTiming().progress ?? 0;
    stage.style.setProperty('--rl-period', show ? '7.2s' : '4.8s');
    for (const animation of motions()) {
      animation.currentTime = phase * animation.effect.getComputedTiming().duration;
    }
  }
  function destroy() {
    ball.removeEventListener('animationiteration', onCycle);
    ball.removeEventListener('animationcancel', onCycle);
    pause(false);
    stage.setAttribute('data-stopped', '');
    stage.style.removeProperty('--rl-period');
  }
  return { replay, pause, setTempo, destroy };
}
/* @end */

function mountDemo(root, params) {
  const stage = root.querySelector('.rl-stage');
  const tools = root.querySelector('.rl-tools');
  const toggle = root.querySelector('.rl-toggle');
  const tempo = tools.querySelector('[data-tempo]');
  const restart = tools.querySelector('[data-replay]');
  const demo = mountPortalLoader(stage);
  tools.hidden = params.has('embed');
  function setTempo(show) {
    demo.setTempo(show);
    tempo.textContent = show ? '演示节奏' : '实用节奏';
    tempo.setAttribute('aria-pressed', String(show));
  }
  function replay() {
    demo.replay();
    toggle.setAttribute('aria-pressed', 'false');
  }
  toggle.onclick = () => {
    const paused = !stage.hasAttribute('data-paused');
    demo.pause(paused);
    toggle.setAttribute('aria-pressed', String(paused));
  };
  toggle.setAttribute('aria-pressed', 'false');
  tempo.onclick = () => setTempo(tempo.getAttribute('aria-pressed') !== 'true');
  restart.onclick = replay;
  setTempo(params.has('show'));
  if (params.has('replay')) replay();
  return {
    replay, setTempo,
    destroy() { toggle.onclick = tempo.onclick = restart.onclick = null; demo.destroy(); }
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
