/* @part light-drag */
// 画布在固定坐标系内绘图。输入的步长、边界、键盘行为和读屏值都来自同一个 range。
function mountLightRange(node, { width, height, project, unit, paint }, onInput) {
  const input = node.querySelector('input');
  const label = node.querySelector('span');
  const canvas = node.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  const events = new AbortController();
  const { signal } = events;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const forced = matchMedia('(forced-colors: active)');
  const span = Math.max(1, +input.max - +input.min);
  let pointer = null, start, settle = 0, state = [0,0,0], visualValue = null;
  let lastValue = input.valueAsNumber, lastTime = 0, lastFrame = 0, glowLevel = 0, waveAmp = 0, phase = 0;
  canvas.width = 0;

  function render() {
    const snapped = input.valueAsNumber;
    const drawn = visualValue ?? snapped;
    const text = snapped + unit;
    if (label.textContent !== text) label.textContent = text;
    if (input.getAttribute('aria-valuetext') !== text) input.setAttribute('aria-valuetext',text);
    if (!canvas.width) return;
    ctx.clearRect(0,0,width,height);
    paint(ctx,drawn,...state);
  }
  function draw(value, glow = 0, wave = 0, nextPhase = 0) {
    cancelAnimationFrame(settle);
    settle = 0;
    const clamped = Math.min(+input.max, Math.max(+input.min, value));
    input.valueAsNumber = clamped;
    visualValue = clamped;
    lastValue = input.valueAsNumber;
    glowLevel = glow;
    waveAmp = wave;
    phase = nextPhase;
    state = [glow,wave,nextPhase];
    render();
  }
  const observer = new ResizeObserver(([entry]) => {
    const scale = Math.min(2,window.devicePixelRatio || 1);
    canvas.width = Math.max(1,Math.round(entry.contentRect.width*scale));
    canvas.height = Math.max(1,Math.round(entry.contentRect.height*scale));
    ctx.setTransform(canvas.width/width,0,0,canvas.height/height,0,0);
    render();
  });
  observer.observe(node);
  // 真实输入立即决定液面位置，液波振幅随实际拖动速度响应并自然衰减。
  function tick(now) {
    const dt = Math.min(.05, Math.max(0, (now - lastFrame) / 1000));
    lastFrame = now;
    if (reduced.matches) {
      glowLevel = waveAmp = 0;
      state = [0,0,phase];
      settle = 0;
      render();
      return;
    }
    waveAmp *= Math.exp(-dt * 6.5);
    if (pointer !== null) glowLevel = 1;
    else glowLevel = Math.max(0, glowLevel - dt / .27);
    phase += dt * 9;
    state = [glowLevel, waveAmp, phase];
    render();
    if (pointer !== null || glowLevel > .005 || waveAmp > .005) {
      settle = requestAnimationFrame(tick);
    } else {
      glowLevel = waveAmp = 0;
      state = [0,0,phase];
      settle = 0;
      render();
    }
  }
  function excite(impulse = 0) {
    const now = performance.now();
    if (reduced.matches) {
      cancelAnimationFrame(settle);
      settle = 0;
      glowLevel = waveAmp = 0;
      state = [0,0,phase];
      render();
      return;
    }
    glowLevel = 1;
    if (impulse > 0) waveAmp = Math.min(1, Math.max(waveAmp, impulse));
    state = [glowLevel, waveAmp, phase];
    render();
    if (!settle) {
      lastFrame = now;
      settle = requestAnimationFrame(tick);
    }
  }
  function move(event) {
    if (pointer !== event.pointerId) return;
    const prev = input.value;
    const box = node.getBoundingClientRect();
    const fraction = project((event.clientX-box.left)/box.width,(event.clientY-box.top)/box.height);
    input.valueAsNumber = +input.min + fraction*(input.max-input.min);
    if (input.value !== prev) input.dispatchEvent(new Event('input',{ bubbles:true }));
  }
  function release(event) {
    if (pointer === null || (event && event.pointerId !== pointer)) return;
    const id = pointer;
    pointer = null;
    if (input.hasPointerCapture(id)) input.releasePointerCapture(id);
    if (event) {
      if (!settle && !reduced.matches) {
        lastFrame = performance.now();
        settle = requestAnimationFrame(tick);
      }
      if (start !== input.value) input.dispatchEvent(new Event('change',{ bubbles:true }));
    }
  }
  input.addEventListener('pointerdown', event => {
    if (forced.matches || input.disabled || event.button !== 0 || pointer !== null) return;
    event.preventDefault();
    input.focus({ preventScroll:true });
    pointer = event.pointerId;
    input.setPointerCapture(pointer);
    start = input.value;
    lastValue = input.valueAsNumber;
    lastTime = performance.now();
    excite(0);
    move(event);
  },{ signal });
  input.addEventListener('pointermove',move,{ signal });
  // Chrome 仍可能在 pointer 处理之后按原生轨道重算触点，覆盖带端距的投影。
  input.addEventListener('touchstart',event=>{ if (!forced.matches) event.preventDefault(); },{ passive:false,signal });
  for (const type of ['pointerup','pointercancel','lostpointercapture']) input.addEventListener(type,release,{ signal });
  input.addEventListener('input',() => {
    const now = performance.now();
    const next = input.valueAsNumber;
    const dt = Math.max(8, now - (lastTime || now - 16)) / 1000;
    const velocity = Math.abs(next - lastValue) / span / dt;
    lastValue = next;
    lastTime = now;
    visualValue = null;
    onInput?.(next);
    excite(Math.min(1, velocity * .45 + (pointer === null ? .32 : .08)));
  },{ signal });
  reduced.addEventListener('change',() => { if (reduced.matches) excite(0); },{ signal });
  render();
  return {
    input, draw, release,
    destroy() { release(); cancelAnimationFrame(settle); settle = 0; events.abort(); observer.disconnect(); }
  };
}
/* @end */

/* @part light-beam */
// 在当前坐标系内叠加一束光。光锥的底边跟随液面，亮斑跟随光源。
function drawLightBeam(ctx, color, surface, strength) {
  if (strength <= 0) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = strength;
  const cone = ctx.createLinearGradient(112,72,112,surface);
  cone.addColorStop(0,color+'05');
  cone.addColorStop(.78,color+'5a');
  cone.addColorStop(1,color+'0a');
  ctx.fillStyle = cone;
  ctx.beginPath();
  ctx.moveTo(112,64);
  ctx.lineTo(12,surface+12);
  ctx.lineTo(212,surface+12);
  ctx.fill();
  const source = ctx.createRadialGradient(112,86,0,112,86,108);
  source.addColorStop(0,color+'44');
  source.addColorStop(1,color+'00');
  ctx.fillStyle = source;
  ctx.fillRect(0,0,224,200);
  ctx.restore();
}
/* @end */

/* @part liquid-level */
function drawLiquidLevel(ctx, color, surface, glow, wave, phase) {
  // 拉伸径向渐变，分别画玻璃背光、液面折射与游走的高光。
  function bloom(x,y,rx,ry,tint,opacity) {
    if (opacity <= 0) return;
    ctx.save();
    ctx.translate(x,y);
    ctx.scale(rx,ry);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha *= opacity;
    const gradient = ctx.createRadialGradient(0,0,0,0,0,1);
    gradient.addColorStop(0,tint);
    gradient.addColorStop(1,tint+'00');
    ctx.fillStyle = gradient;
    ctx.fillRect(-1,-1,2,2);
    ctx.restore();
  }
  ctx.save();
  ctx.globalAlpha = Math.min(1,(504-surface)/40);
  bloom(76,surface,180,126,color,.22);
  bloom(112,surface,160,123,color,.39*glow);
  const edge = new Path2D();
  edge.moveTo(0,593);
  edge.lineTo(0,surface+32);
  edge.arcTo(0,surface,32,surface,32);
  for (let x=32; x<=192; x+=4) {
    const t = (x-32)/160;
    edge.lineTo(x,surface+wave*11*Math.sin(t*Math.PI)*Math.sin(t*8+phase));
  }
  edge.arcTo(224,surface,224,surface+32,32);
  edge.lineTo(224,593);
  const liquid = ctx.createLinearGradient(112,surface,112,592);
  liquid.addColorStop(0,color+'a3');
  liquid.addColorStop(1,color+'28');
  ctx.fillStyle = liquid;
  ctx.fill(edge);
  ctx.save();
  ctx.clip(edge);
  bloom(35,surface,145,87,color,.32);
  const reflection = 112 + 65*Math.sin(phase*.65);
  bloom(reflection,surface+10,90,Math.min(276,570-surface),color,glow*.64);
  ctx.restore();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = '#fffef9ed';
  ctx.stroke(edge);
  bloom(112,surface,88,39,'#fff8ea',glow*.37);
  bloom(reflection,surface,61,10,color,.31*glow);
  bloom(reflection,surface,15,15,'#ffffff',.5*glow);
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.roundRect(73-5*wave,surface-4.7,78+10*wave,9.4,5);
  ctx.fill();
  ctx.restore();
}
/* @end */

/* @part light-fader */
function mountLightFader(node, onInput) {
  const icon = node.querySelector('svg');
  const color = node.dataset.light;
  return mountLightRange(node,{
    width:224, height:592, unit:'%',
    project:(_,y) => (504-y*592)/414,
    paint(ctx,value,glow,wave,phase) {
      const surface = 504-value*4.14;
      const strength = glow * Math.sqrt(value/100);
      icon.style.opacity = .38 + .62*Math.min(1,value/15);
      icon.style.transform = 'rotate('+wave*10*Math.sin(phase*.47)+'deg) scale('+(1+strength*.13)+')';
      if (!value) return;
      drawLightBeam(ctx,color,surface,strength);
      drawLiquidLevel(ctx,color,surface,glow*(.4+.35*value/100+.25*wave),wave,phase);
    }
  },onInput);
}
/* @end */

/* @part kelvin-arc */
function mountKelvinArc(node, onInput) {
  const range = node.querySelector('input');
  // 光谱轨道只在尺寸变化时重画。拖动时只合成轨道、暖光和滑块。
  const track = document.createElement('canvas');
  track.width = 0;
  function renderTrack(canvas) {
    track.width = canvas.width;
    track.height = canvas.height;
    const ctx = track.getContext('2d');
    ctx.scale(track.width/1020,track.height/156);
    const spectrum = ctx.createLinearGradient(130,0,890,0);
    ['#ff795500','#ff8e60','#ffdb7a','#ffa9be','#b577ff','#9269ff00'].forEach((c,i)=>spectrum.addColorStop(i/5,c));
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = spectrum;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(130,88);
    ctx.quadraticCurveTo(510,16,890,88);
    if (typeof ctx.filter === 'string') {
      for (const [width,blur,alpha] of [[32,19,.26],[13,7,.48],[5,2,.68],[2,0,1]]) {
        ctx.lineWidth = width;
        ctx.globalAlpha = alpha;
        ctx.filter = blur ? 'blur('+blur*track.width/1020+'px)' : 'none';
        ctx.stroke();
      }
      ctx.filter = 'none';
    } else {
      for (const [width,alpha] of [[54,.06],[38,.11],[24,.18],[13,.30],[6,.52],[2,1]]) {
        ctx.lineWidth = width;
        ctx.globalAlpha = alpha;
        ctx.stroke();
      }
    }
  }
  return mountLightRange(node,{
    width:1020, height:156, unit:' K',
    project:x => (x*1020-130)/760,
    paint(ctx,value,glow) {
      const t = (value-range.min)/(range.max-range.min);
      const x = 130+760*t, y = 88-144*t*(1-t);
      if (track.width !== ctx.canvas.width || track.height !== ctx.canvas.height) renderTrack(ctx.canvas);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(track,0,0,1020,156);
      const light = ctx.createRadialGradient(x,y,0,x,y,142);
      light.addColorStop(0,'#ffd7b4');
      light.addColorStop(.32,'#ffb16d67');
      light.addColorStop(1,'#ffab5c00');
      ctx.globalAlpha = .65+glow*.35;
      ctx.fillStyle = light;
      ctx.fillRect(x-142,0,284,156);
      ctx.restore();
      ctx.beginPath();
      ctx.arc(x,y,20,0,2*Math.PI);
      const thumb = ctx.createLinearGradient(x,y-18,x+6,y+20);
      thumb.addColorStop(0,'#fff');
      thumb.addColorStop(.7,glow ? '#fff' : '#d4d8eb');
      thumb.addColorStop(1,'#fff');
      ctx.fillStyle = thumb;
      ctx.fill();
    }
  },onInput);
}
/* @end */

/* @part scene-switch */
function mountLighting(root, {
  rooms = ['Studio','Office','Loft'],
  presets = [[25,70,40,85,15,3200],[75,46,24,32,94,5400],[18,18,10,5,25,2450]],
  initialScene = 0,
  onChange,
  onSave
} = {}) {
  const find = selector => root.querySelector(selector);
  const power = find('.lc-power'), room = find('.lc-room'), save = find('.lc-save');
  const plus = find('.lc-plus'), more = find('.lc-more'), options = find('.lc-options');
  const scenes = [...root.querySelectorAll('.lc-scenes button')];
  const lights = [...root.querySelectorAll('.lc-fader')].map(node => mountLightFader(node,manual));
  const kelvin = mountKelvinArc(find('.lc-kelvin'),manual);
  const ranges = [...lights,kelvin];
  const roomList = Array.isArray(rooms) && rooms.length ? rooms : ['Studio','Office','Loft'];
  const presetList = Array.isArray(presets) && presets.length ? presets : [[25,70,40,85,15,3200]];
  const startScene = Number.isInteger(initialScene) && presetList[initialScene] ? initialScene : 0;
  const saved = new Map();
  const events = new AbortController();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const long = () => root.dataset.tempo === 'show';
  const current = () => ranges.map(control => control.input.valueAsNumber);
  const key = () => locationIndex+'-'+scene;
  const listen = (el,type,fn,capture=false) => el.addEventListener(type,fn,{ capture,signal:events.signal });
  let scene = startScene, locationIndex = 0, enabled = true, goal = presetList[startScene];
  let frame, feedback;

  function emitChange() {
    if (!onChange || root.hasAttribute('data-playing')) return;
    const count = lights.length;
    onChange({
      room: roomList[locationIndex],
      roomIndex: locationIndex,
      scene,
      power: enabled,
      levels: enabled ? goal.slice(0, count) : goal.slice(0, count).map(() => 0),
      goal: goal.slice(0, count),
      kelvin: goal[count]
    });
  }
  function animate(el,frames,duration) {
    if (!reduced.matches) el.animate(frames,{duration,easing:'ease-out'});
  }
  function flash(button) {
    animate(button,[
      {transform:'scale(.95)',boxShadow:'inset 0 0 1.3em #a4eaffb0'},
      {transform:'scale(1.035)',boxShadow:'inset 0 0 .6em #badfff55',offset:.45},
      {transform:'scale(1)',boxShadow:'inset 0 0 0 transparent'}
    ],long() || root.hasAttribute('data-playing') ? 520 : 280);
  }
  function select(index) {
    scene = index;
    scenes.forEach((button,i) => button.setAttribute('aria-pressed',String(i === scene)));
  }
  function changeRoom(index) {
    locationIndex = index;
    const text = room.querySelector('span');
    if (text.textContent === roomList[index]) return;
    text.textContent = roomList[index];
    animate(text,[{opacity:0,transform:'translateY(70%)'},{opacity:1,transform:'none'}],320);
    animate(room.lastElementChild,[{rotate:'0deg'},{rotate:'90deg'},{rotate:'0deg'}],600);
  }
  function setPower(on) {
    enabled = on;
    power.setAttribute('aria-checked',String(on));
    for (const lamp of lights) lamp.input.disabled = !on;
    plus.disabled = find('[data-dim]').disabled = !on;
  }
  function showSaved(done) {
    if (save.hasAttribute('data-saved') === done) return;
    save.toggleAttribute('data-saved',done);
    const text = save.querySelector('span');
    text.textContent = done ? 'Saved' : 'Save scene';
    animate(text,[{opacity:0,transform:'translateY(55%)'},{opacity:1,transform:'none'}],230);
  }
  function menu(open) {
    options.hidden = !open;
    more.setAttribute('aria-expanded',String(open));
  }
  function draw(values, glow = 0, waves = [], seconds = 0) {
    ranges.forEach((control,i) => control.draw(values[i],glow,waves[i] || 0,seconds*8+i*1.7));
  }
  function stop() {
    cancelAnimationFrame(frame);
    frame = null;
    clearTimeout(feedback);
    root.removeAttribute('data-playing');
    showSaved(false);
  }
  function takeOver() {
    if (root.hasAttribute('data-playing')) manual();
  }
  function manual() {
    const moving = frame != null;
    stop();
    const values = current();
    const count = lights.length;
    goal = enabled ? values : [...goal.slice(0,count),values[count]];
    if (moving) draw(enabled ? values : [...Array(count).fill(0),values[count]]);
    emitChange();
  }
  // 从当下亮度接管，目标另存。关灯尚未结束时再次开灯也能恢复。
  function transition(target, reverse = false) {
    stop();
    ranges.forEach(control => control.release());
    if (reduced.matches) { draw(target); return; }
    const before = current(), start = performance.now();
    const duration = long() ? 1080 : 300, delay = long() ? 145 : 27;
    function step(now) {
      const elapsed = Math.max(0,now-start);
      const end = duration+delay*4;
      const progress = elapsed/end;
      if (progress >= 1) { frame = null; draw(target); return; }
      const waves = [];
      const values = before.map((v,i) => {
        const offset = i === lights.length ? 0 : delay*(reverse ? lights.length-1-i : i);
        const t = Math.max(0,Math.min(1,(elapsed-offset)/duration));
        const delta = target[i]-v;
        const ripple = Math.sin(t*Math.PI);
        waves[i] = ripple*Math.min(1,Math.abs(delta)/18);
        const ease = t*t*(3-2*t) + .5*ripple*ripple*t;
        return v + delta*(target[i] === 0 ? t*t*(3-2*t) : ease);
      });
      draw(values,Math.min(1,progress*6,(1-progress)*5),waves,elapsed/1000);
      frame = requestAnimationFrame(step);
    }
    frame = requestAnimationFrame(step);
  }
  function recall(index) {
    select(index);
    setPower(true);
    goal = saved.get(key()) ?? presetList[index] ?? presetList[0];
    transition(goal,index === 2);
    flash(scenes[index]);
    emitChange();
  }
  function adjust(delta) {
    if (!enabled) return;
    goal = goal.map((v,i) => i === lights.length ? v : Math.max(0,Math.min(100,v+delta)));
    transition(goal);
    flash(delta > 0 ? plus : more);
    emitChange();
  }
  listen(root,'pointerdown',event => {
    takeOver();
    if (!more.contains(event.target) && !options.contains(event.target)) menu(false);
  },true);
  listen(root,'keydown',event => {
    takeOver();
    if (event.key === 'Escape' && !options.hidden) {
      event.preventDefault();
      menu(false);
      more.focus();
    }
  },true);
  listen(root,'click',takeOver,true);
  scenes.forEach((button,i) => listen(button,'click',()=>recall(i)));
  listen(power,'click',() => {
    setPower(!enabled);
    const count = lights.length;
    transition(enabled ? goal : [...Array(count).fill(0),goal[count]],enabled);
    flash(power);
    emitChange();
  });
  listen(room,'click',() => {
    changeRoom((locationIndex+1)%roomList.length);
    goal = saved.get(key()) ?? presetList[scene] ?? presetList[0];
    const count = lights.length;
    transition(enabled ? goal : [...Array(count).fill(0),goal[count]]);
    emitChange();
  });
  listen(plus,'click',()=>adjust(5));
  listen(more,'click',()=>menu(options.hidden));
  listen(root,'focusout',event => {
    if (!options.contains(event.relatedTarget) && event.relatedTarget !== more) menu(false);
  });
  listen(find('[data-dim]'),'click',() => { menu(false); more.focus(); adjust(-5); });
  listen(find('[data-reset]'),'click',() => {
    menu(false);
    more.focus();
    saved.delete(key());
    recall(scene);
  });
  listen(save,'click',() => {
    saved.set(key(),goal.slice());
    clearTimeout(feedback);
    showSaved(true);
    flash(save);
    onSave?.({ room: roomList[locationIndex], roomIndex: locationIndex, scene, values: goal.slice() });
    feedback = setTimeout(()=>showSaved(false),1100);
  });
  listen(reduced,'change',() => {
    if (!reduced.matches) return;
    if (root.hasAttribute('data-playing')) replay();
    else { stop(); const count = lights.length; draw(enabled ? goal : [...Array(count).fill(0),goal[count]]); }
    root.getAnimations({subtree:true}).forEach(animation => animation.cancel());
  });

  // 秒、从左到右的五路百分比、开尔文。保留两次 Read 的不同色温与回弹。
  const demoPresets = [[25,70,40,85,15,3200],[75,46,24,32,94,5400],[18,18,10,5,25,2450]];
  const path = [
    [0,...demoPresets[0]], [.25,...demoPresets[0]],
    [.5,34,69,40,85,15,3400], [.75,49,63,38,84,15,3900],
    [1,65,55,33,72,22,4500], [1.25,77,48,28,56,44,5100],
    [1.5,75,45,24,38,69,5500], [1.75,75,46,24,30,93,5450],
    [2,75,46,24,32,96,5400], [2.25,75,46,24,32,93,5400],
    [2.5,...demoPresets[1]], [2.75,...demoPresets[1]],
    [3,75,46,24,31,83,5100], [3.25,75,45,23,25,63,4450],
    [3.5,70,40,19,17,40,3650], [3.75,53,31,15,8,23,2900],
    [4,28,21,12,5,24,2350], [4.13,11,13,10,5,25,2350],
    [4.3,1,4,5,3,17,2450], [4.5,0,0,0,0,3,2500],
    [4.63,0,0,0,0,0,2450], [5,0,0,0,0,0,2450],
    [5.25,1,3,3,3,13,2500], [5.5,8,18,11,6,25,2800],
    [5.75,18,38,18,12,25,3300], [6,24,55,27,32,23,3850],
    [6.25,26,70,36,58,20,4250], [6.5,25,71,41,82,17,4250],
    [6.75,25,70,40,87,15,4000], [7,25,70,40,84,15,3500],
    [7.25,25,70,40,85,15,2950], [7.5,25,70,40,85,15,2900],
    [7.75,25,70,40,85,18,2900], [8,25,70,40,79,36,3150],
    [8.25,25,68,37,64,61,3950], [8.5,33,62,32,47,87,4900],
    [8.75,48,54,26,32,97,5850], [9,65,47,23,31,93,6200],
    [9.25,77,45,24,32,94,6050], [9.5,75,46,24,32,94,6050],
    [9.75,74,46,24,32,94,6050], [10,63,48,24,32,94,5750],
    [10.25,48,55,27,35,94,5100], [10.5,31,62,32,48,83,4350],
    [10.75,23,70,37,65,60,3600], [11,25,71,41,82,34,3100],
    [11.25,25,70,40,87,13,3150], [11.5,25,70,40,84,14,3250],
    [11.75,...demoPresets[0]], [12,...demoPresets[0]]
  ];
  function replay() {
    ranges.forEach(control => control.release());
    replayEnd(0);
    root.getAnimations({subtree:true}).forEach(animation => animation.cancel());
    if (reduced.matches) return;
    root.setAttribute('data-playing','');
    const choose = i => { select(i); flash(scenes[i]); };
    const toggle = on => { setPower(on); flash(power); };
    const cues = [
      [.25,()=>choose(1)], [2.43,()=>changeRoom(1 % roomList.length)], [2.75,()=>choose(2)],
      [3.88,()=>{ goal=demoPresets[2]; toggle(false); }], [4.8,()=>changeRoom(2 % roomList.length)],
      [5,()=>toggle(true)], [5.18,()=>choose(0)], [7.68,()=>choose(1)],
      [8.48,()=>{ showSaved(true); flash(save); }], [9.48,()=>changeRoom(0)],
      [9.62,()=>showSaved(false)], [9.73,()=>choose(0)]
    ];
    const start = performance.now();
    function play(now) {
      const time = Math.max(0,(now-start)/1000);
      if (time >= 12) { replayEnd(0); return; }
      while (cues.length && time >= cues[0][0]) cues.shift()[1]();
      const i = path.findIndex(row => row[0]>time);
      const a = path[i-1], b = path[i];
      const ratio = (time-a[0])/(b[0]-a[0]);
      const values = a.slice(1).map((v,j)=>v+(b[j+1]-v)*ratio);
      const waves = lights.map((_,j) => {
        const speed = k => {
          const left = path[Math.max(0,k-1)], right = path[Math.min(path.length-1,k+1)];
          return Math.min(1,Math.abs(right[j+1]-left[j+1])/((right[0]-left[0])*52));
        };
        return (1-ratio)*speed(i-1)+ratio*speed(i);
      });
      draw(values,Math.min(1,time*2.6,(12-time)*2.3),waves,time);
      frame = requestAnimationFrame(play);
    }
    frame = requestAnimationFrame(play);
  }
  function replayEnd(targetScene = startScene) {
    stop();
    menu(false);
    changeRoom(0);
    select(targetScene);
    setPower(true);
    goal = presetList[targetScene] ?? presetList[0];
    draw(goal);
  }
  replayEnd(startScene);
  return {
    replay,
    destroy() {
      stop();
      events.abort();
      ranges.forEach(control => control.destroy());
      root.getAnimations({subtree:true}).forEach(animation => animation.cancel());
    }
  };
}
/* @end */

function mountDemo(root, params) {
  const panel = root.querySelector('.lc-panel');
  const controls = root.querySelector('.lc-controls');
  const tempo = controls.querySelector('[data-speed]');
  const replayButton = controls.querySelector('[data-replay]');
  const lighting = mountLighting(panel);
  controls.hidden = params.has('embed');
  function setTempo(show) {
    panel.dataset.tempo = show ? 'show' : 'fast';
    tempo.textContent = show ? '演示节奏' : '实用节奏';
    tempo.setAttribute('aria-pressed',String(show));
  }
  setTempo(params.has('show'));
  tempo.onclick = () => setTempo(panel.dataset.tempo !== 'show');
  replayButton.onclick = lighting.replay;
  if (params.has('replay')) lighting.replay();
  return {
    replay:lighting.replay, setTempo,
    destroy() { tempo.onclick = replayButton.onclick = null; lighting.destroy(); }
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
