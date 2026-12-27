/* @part weather-scene */
function mountWeatherScene(canvas) {
  const ctx = canvas.getContext('2d');
  const cols = 88, rows = 47, size = cols*rows;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  // 保存当前点阵。切换途中再次操作时，直接从屏幕上的颜色和点径转向新天气。
  const strength = new Float32Array(size), tone = new Uint8Array(size);
  const target = new Float32Array(size), colors = new Uint8Array(size);
  const before = new Float32Array(size), oldColors = new Uint8Array(size);
  const bayer = [0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5];
  const palette = [
    ['#323d51','#4b586b','#788394','#acb6c3','#d2d9e3','#f0f3ff','#fff'],
    ['#683905','#93510a','#c77c11','#ef991a','#ffb02a','#ffd15d','#fff9a9'],
    ['#172c4e','#254267','#305488','#3f6ba8','#5384c6','#75aaf0','#98caff']
  ];
  const clamp = v => Math.max(0,Math.min(1,v));
  const noise = n => { const f = Math.sin(n*46.28+3)*4153.83; return f-Math.floor(f); };
  const grain = Float32Array.from({length:size},(_,i)=>
    (bayer[(i%4)+4*(Math.floor(i/cols)%4)]-7.5)/83 + (noise(i)-.5)*.11);
  function dot(x,y,v,hue=0) {
    const i = y*cols+x;
    if (x<0 || x>=cols || y<0 || y>=rows) return;
    target[i] = clamp(v);
    colors[i] = hue;
  }
  function sun(cx,cy,r,t) {
    for (let y=Math.floor(cy-r);y<=cy+r;y++) {
      for (let x=Math.floor(cx-r);x<=cx+r;x++) {
        const dx = (x-cx)/r, dy = (y-cy)/r;
        const d = dx*dx+dy*dy;
        if (d>1) continue;
        const light = Math.exp(-10*((dx-.23-.05*Math.sin(t*2))**2+(dy+.27)**2));
        dot(x,y,.2+.59*(1-d)+.38*light+.035*Math.sin(x*.8+t*3+y*.5),1);
      }
    }
  }
  function cloud(cx,base,scale,t,shade) {
    const lobes = [[-11,-4.7,6,5.7],[-5.5,-8.2,8.6,8.3],[3.7,-9,9.6,9.6],[10,-5,7.2,6]];
    const drift = .75*Math.sin(2.1*t);
    for (let y=Math.floor(base-20*scale);y<=base;y++) {
      for (let x=Math.floor(cx-19*scale);x<=cx+19*scale;x++) {
        const dx = (x-cx-drift)/scale, dy = (y-base)/scale;
        let edge = -1;
        for (const [u,v,rx,ry] of lobes) edge = Math.max(edge,1-((dx-u)/rx)**2-((dy-v)/ry)**2);
        if (edge<0 && !(Math.abs(dx)<12 && dy>-10)) continue;
        const glow = clamp((-dy-1.4)/13) + Math.abs(dx)*.009 + .07*Math.sin(t*2+dx*.32);
        dot(x,y,.1+shade*glow);
      }
    }
  }
  function rain(t,storm) {
    const count = storm ? 88 : 35;
    const phase = (t+.08)%2.12;
    const flash = storm && ((phase>.61 && phase<.78) || (phase>.84 && phase<1.06));
    for (let i=0;i<count;i++) {
      const x = Math.floor(17+54*noise(i+100));
      const y = Math.floor((noise(i)*27+t*(16+noise(i+10)*17))%27)+21;
      const v = .48+noise(i+39)*.28;
      for (let j=0;j<3;j++) dot(x,y+j,v-.1*j,flash && Math.abs(x-44)<8 ? 1 : 2);
    }
    if (flash) {
      for (let y=9;y<=24;y++) for (let x=34;x<=53;x++) {
        const d = ((x-43.5)/9.7)**2 + ((y-16.5)/8.2)**2;
        if (d<1) dot(x,y,1-.22*d,1);
      }
      for (let y=23;y<46;y++) {
        const x = 44+Math.round(Math.sin(y*.52)+noise(y)*1.4-1);
        dot(x,y,.98,1);
        dot(x-1,y,.81,1);
      }
    }
  }
  function stars(t,n) {
    for (let i=0;i<n;i++) {
      const x = Math.floor(noise(i+50)*88), y = Math.floor(noise(i+11)*39);
      if (target[y*cols+x]<.48) dot(x,y,.6+.21*Math.cos(i+2.5*t));
    }
  }
  function sunset(t) {
    stars(t,5);
    for (let y=11;y<=26;y++) for (let x=20;x<68;x++) {
      const dx = x-43.5;
      if (dx*dx+(y-27)**2<131) dot(x,y,y>21 ? 1 : .72,1);
      else if (y>=23 && Math.abs(dx)<20+(y-23)*1.25) dot(x,y,.21+(y-23)*.075,1);
      else if (((dx+10-Math.sin(t))/8.7)**2+((y-12.5)/1.55)**2<1 ||
               ((dx-13+Math.sin(t))/7.2)**2+((y-17.5)/1.6)**2<1) dot(x,y,.5);
    }
    for (let i=0;i<5;i++) {
      const width = 11-i*1.95, center = 44+1.4*Math.sin(i+t*2);
      for (let x=Math.ceil(center-width);x<center+width;x++) {
        const v = clamp(1-Math.abs(x-center)/width);
        for (let j=0;j<2;j++) dot(x,29+3*i+j,.4+.68*v-.07*i,1);
      }
    }
  }
  function night(t) {
    for (let y=9;y<=36;y++) for (let x=30;x<=57;x++) {
      const r = Math.hypot(x-43.5,y-22.5);
      if (r>13.1) continue;
      const cutout = Math.hypot(x-47,y-21.4);
      if (cutout<8.2) continue;
      dot(x,y,r<10 ? .84+.1*Math.cos(y*.3) : .36-(r-10)*.07);
    }
    stars(t,40);
    const meteor = (t+1.4)%2.65;
    if (meteor<.95) for (let i=0;i<5;i++) {
      dot(Math.round(70-meteor*53)+i,Math.round(9+meteor*19-i*.36),.92-.13*i,1);
    }
  }
  function model(scene,t) {
    target.fill(0);
    switch (scene) {
      case 'cloudy':
        sun(51,18,12.5,t);
        cloud(43,31,1,t,.89);
        break;
      case 'sunny':
        sun(43.5,22.5,16.3+.3*Math.sin(t*3),t);
        break;
      case 'shower':
        sun(33,17,8.4,t);
        for (let x=20;x<65;x++) for (let y=13;y<33;y++) {
          const r = Math.hypot(x-42,y-34);
          if (r>=16.8 && r<22.6) dot(x,y,.68+.16*Math.cos(r*3),r<19 ? 2 : 1);
        }
        cloud(50,23,.89,t,.86);
        rain(t,false);
        break;
      case 'sunset': sunset(t); break;
      case 'storm':
        cloud(44,24,1.09,t,.74);
        rain(t,true);
        break;
      case 'night': night(t); break;
    }
  }
  function paint() {
    const scale = canvas.width/cols;
    ctx.setTransform(scale,0,0,scale,0,0);
    ctx.clearRect(0,0,cols,rows+1);
    const paths = Array.from({length:21},()=>new Path2D());
    for (let i=0;i<size;i++) {
      if (!strength[i]) continue;
      const v = clamp(strength[i]+grain[i]), radius = .08+.33*v;
      if (v<.06) continue;
      const path = paths[tone[i]*7+Math.min(6,Math.floor(v*6.6))];
      const x = i%cols+.5, y = Math.floor(i/cols)+.5;
      path.moveTo(x+radius,y);
      path.arc(x,y,radius,0,Math.PI*2);
    }
    paths.forEach((path,i)=>{
      ctx.fillStyle = palette[Math.floor(i/7)][i%7];
      ctx.fill(path);
    });
  }
  let scene, start, duration, frame, last, paused = false, visible = true;
  const running = () => !paused && visible && !reduced.matches;
  function render(now) {
    const elapsed = Math.max(0,now-start);
    model(scene,reduced.matches ? 0 : elapsed/1000);
    const progress = duration ? clamp(elapsed/duration) : 1;
    for (let i=0;i<size;i++) {
      const u = clamp((progress-.18-grain[i]*.75)*1.5);
      const p = u*u*(3-2*u);
      const a = before[i]*(1-p), b = target[i]*p;
      tone[i] = a>b ? oldColors[i] : colors[i];
      strength[i] = a+b;
    }
    paint();
    last = now;
  }
  function tick(now) {
    if (!running()) { frame = 0; return; }
    if (now-last>=32 || now-start<=duration) render(now);
    frame = requestAnimationFrame(tick);
  }
  function syncLoop() {
    cancelAnimationFrame(frame);
    frame = 0;
    if (running() && scene) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
  }
  function show(name,ms=340) {
    if (!['cloudy','sunny','shower','sunset','storm','night'].includes(name)) return;
    cancelAnimationFrame(frame);
    frame = 0;
    duration = reduced.matches || !scene ? 0 : Math.max(0,ms);
    before.set(strength);
    oldColors.set(tone);
    canvas.dataset.scene = scene = name;
    start = performance.now();
    render(start);
    if (running()) frame = requestAnimationFrame(tick);
  }
  function resize() {
    canvas.width = Math.max(1,Math.round(canvas.clientWidth*Math.min(2,devicePixelRatio || 1)));
    canvas.height = Math.ceil(canvas.width*rows/cols);
    paint();
  }
  const reset = () => show(scene,0);
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  const io = typeof IntersectionObserver === 'function'
    ? new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        syncLoop();
      })
    : null;
  io?.observe(canvas);
  reduced.addEventListener('change',reset);
  resize();
  show('cloudy',0);
  return {
    show,
    pause() { paused = true; syncLoop(); },
    resume() { paused = false; syncLoop(); },
    destroy() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      io?.disconnect();
      reduced.removeEventListener('change',reset);
    }
  };
}
/* @end */

/* @part dot-temperature */
function mountDotTemperature(canvas) {
  // 5 列 × 7 行，每行的五位分别表示五个圆点；索引 10 为度数，11 为负号，12 为窄数字 1。
  const glyphs = [
    [14,17,19,21,25,17,14],[4,12,4,4,4,4,14],[14,17,1,2,4,8,31],
    [30,1,1,14,1,1,30],[2,6,10,18,31,2,2],[31,16,16,30,1,1,30],
    [6,8,16,30,17,17,14],[31,1,2,4,8,8,8],[14,17,17,14,17,17,14],
    [14,17,17,15,1,2,12],[6,9,6],[0,0,0,28,0,0,0],[8,24,8,8,8,8,28]
  ];
  const ctx = canvas.getContext('2d'), reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const stride = 20;
  let frame, start, duration, next, previous = new Set(), viewCols = 17;
  const visible = new Set();
  function paint(now) {
    const t = duration ? Math.min(1,(now-start)/duration) : 1;
    const scale = canvas.width/viewCols;
    const yOff = (canvas.height/scale - 7)/2 + .5;
    ctx.setTransform(scale,0,0,scale,0,0);
    ctx.clearRect(0,0,viewCols,canvas.height/scale + 1);
    visible.clear();
    for (let i=0;i<stride*7;i++) {
      const lag = (i*37%101)/101;
      if (!(t>=lag*.66 ? next : previous).has(i)) continue;
      visible.add(i);
      const spark = t<1 && Math.abs(t-lag*.66)<.24;
      ctx.fillStyle = spark ? '#ffb135' : '#f6f6f6';
      ctx.beginPath();
      ctx.arc(i%stride+.5,Math.floor(i/stride)+yOff,spark ? .32 : .37,0,Math.PI*2);
      ctx.fill();
    }
  }
  function tick(now) {
    if (reduced.matches) duration = 0;
    paint(now);
    if (duration && now-start<duration) frame = requestAnimationFrame(tick);
  }
  function show(value,ms=110) {
    if (!Number.isInteger(value) || value<-99 || value>199) return;
    cancelAnimationFrame(frame);
    duration = !next || reduced.matches ? 0 : Math.max(0,ms);
    previous = new Set(visible);
    next = new Set();
    const abs = Math.abs(value);
    const wide = value>=100 || value<=-10;
    viewCols = wide ? 20 : 17;
    const tokens = [];
    if (wide) {
      tokens.push([value<0 ? 11 : 12, 0]);
      tokens.push([Math.floor((abs%100)/10), 4]);
      tokens.push([abs%10, 10]);
      tokens.push([10, 15]);
    } else {
      if (value<0) tokens.push([11, 2]);
      else if (abs>=10) tokens.push([Math.floor(abs/10), 0]);
      tokens.push([abs%10, 6]);
      tokens.push([10, 12]);
    }
    for (const [glyph, ox] of tokens) {
      glyphs[glyph].forEach((line,y)=>{
        for (let x=0;x<5;x++) if (line & (16>>x)) next.add(stride*y+ox+x);
      });
    }
    canvas.dataset.value = value;
    start = performance.now();
    tick(start);
  }
  function resize() {
    canvas.width = Math.max(1,Math.round(canvas.clientWidth*Math.min(2,devicePixelRatio || 1)));
    canvas.height = Math.ceil(canvas.width*8/17);
    if (next) paint(performance.now());
  }
  function settle() {
    if (next) show(Number(canvas.dataset.value),0);
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  reduced.addEventListener('change',settle);
  resize();
  return {
    show,
    destroy() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      reduced.removeEventListener('change',settle);
    }
  };
}
/* @end */

/* @part hourly-weather */
function mountDitherWeather(node,{forecast,location,high,low,index=0,unit='C',onChange}={}) {
  const defaultForecast = [
    { hour:'09h', condition:'Partly cloudy', scene:'cloudy', tempC:19, precip:10, humidity:54, wind:'12 km/h', uv:4 },
    { hour:'12h', condition:'Clear sky', scene:'sunny', tempC:24, precip:5, humidity:42, wind:'10 km/h', uv:8 },
    { hour:'15h', condition:'Sun shower', scene:'shower', tempC:21, precip:30, humidity:64, wind:'15 km/h', uv:5 },
    { hour:'18h', condition:'Golden sunset', scene:'sunset', tempC:18, precip:15, humidity:61, wind:'9 km/h', uv:1 },
    { hour:'21h', condition:'Thunderstorm', scene:'storm', tempC:15, precip:85, humidity:86, wind:'28 km/h', uv:0 },
    { hour:'00h', condition:'Clear night', scene:'night', tempC:12, precip:10, humidity:72, wind:'6 km/h', uv:0 }
  ];
  const items = (Array.isArray(forecast) && forecast.length ? forecast : defaultForecast).map(entry =>
    Array.isArray(entry)
      ? { hour:entry[0], condition:entry[1], scene:entry[2], tempC:entry[3], precip:entry[4],
          humidity:entry[5], wind:entry[6], uv:entry[7] }
      : entry
  );
  const temps = items.map(item => item.tempC);
  const minTemp = Math.min(...temps), maxTemp = Math.max(...temps);
  const highC = Number.isFinite(high) ? high : forecast ? maxTemp : 27;
  const lowC = Number.isFinite(low) ? low : forecast ? minTemp : 16;
  const find = cls => node.querySelector('.dw-'+cls);
  const place = node.querySelector('header strong');
  if (location != null && place) place.textContent = location;
  const metrics = node.querySelectorAll('dl dd');
  const sky = mountWeatherScene(find('sky'));
  const digits = mountDotTemperature(find('digits'));
  const toggle = find('unit'), hours = find('hours'), live = find('live');
  const events = new AbortController(), reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const listen = (el,name,fn) => el.addEventListener(name,fn,{signal:events.signal});
  const count = items.length;
  const valid = i => Number.isInteger(i) && i>=0 && i<count;
  let selected = valid(index) ? index : 0, fahrenheit = unit==='F', timer;
  const temp = c => fahrenheit ? Math.round(c*1.8+32) : c;
  function stop() {
    clearTimeout(timer);
    node.removeAttribute('data-playing');
  }
  function update(changeScene,reset=false) {
    const { hour:time, condition:name, scene, tempC:c, precip:rain, humidity, wind, uv } = items[selected];
    const scaleUnit = fahrenheit ? 'F' : 'C';
    const slow = node.hasAttribute('data-playing') || node.dataset.tempo==='show';
    const shown = temp(c);
    find('condition').textContent = name+' · '+time;
    find('range').textContent = 'H '+temp(highC)+'° · L '+temp(lowC)+'°';
    find('precip').textContent = rain+'% precip · '+time;
    find('summary').textContent = name+', '+shown+'°'+scaleUnit;
    toggle.dataset.temp = shown+'°';
    toggle.querySelector('span').textContent = scaleUnit;
    toggle.setAttribute('aria-label',shown+'°'+scaleUnit+', switch to '+(fahrenheit?'Celsius':'Fahrenheit'));
    if (metrics.length >= 3) {
      metrics[0].textContent = typeof humidity === 'number' ? humidity+'%' : (humidity ?? '—');
      metrics[1].textContent = typeof wind === 'number' ? wind+' km/h' : (wind ?? '—');
      metrics[2].textContent = uv != null ? String(uv) : '—';
    }
    live?.setAttribute('aria-disabled', String(selected === 0));
    buttons.forEach((button,i)=>{
      const { hour, condition, tempC:degrees } = items[i];
      button.setAttribute('aria-pressed',String(i===selected));
      button.setAttribute('aria-label',hour+' '+condition+', '+temp(degrees)+'°'+scaleUnit);
      button.lastChild.textContent = temp(degrees)+'°';
    });
    digits.show(shown,reset ? 0 : slow ? 145 : 105);
    if (changeScene) sky.show(scene,reset ? 0 : slow ? 470 : 250);
  }
  function select(i,imperial,auto=false) {
    if (!valid(i)) return;
    if (!auto) stop();
    const changed = i!==selected;
    if (!changed && fahrenheit===imperial) return;
    selected = i;
    fahrenheit = imperial;
    update(changed);
    if (!auto) onChange?.({index:selected,unit:fahrenheit?'F':'C'});
  }
  hours.replaceChildren();
  hours.style.gridTemplateColumns = count === 6 ? '' : 'repeat('+count+',1fr)';
  const span = Math.max(1, maxTemp - minTemp);
  const buttons = items.map(({ hour, tempC:c },i)=>{
    const button = document.createElement('button');
    button.type = 'button';
    const label = document.createElement('span'), bar = document.createElement('i');
    label.textContent = hour;
    bar.style.height = (.6 + (c - minTemp) / span * 1.92) + 'cqw';
    button.append(label,bar,document.createTextNode(''));
    hours.append(button);
    listen(button,'click',()=>select(i,fahrenheit));
    listen(button,'keydown',e=>{
      const j = {ArrowLeft:(i+count-1)%count,ArrowRight:(i+1)%count,Home:0,End:count-1}[e.key];
      if (!valid(j)) return;
      e.preventDefault();
      buttons[j].focus();
      select(j,fahrenheit);
    });
    return button;
  });
  listen(toggle,'click',()=>select(selected,!fahrenheit));
  if (live) listen(live,'click',()=>select(0,fahrenheit));
  listen(node,'keydown',e=>{
    if (e.key==='Escape' && node.hasAttribute('data-playing')) {
      e.preventDefault();
      stop();
    }
  });
  listen(reduced,'change',stop);
  update(true,true);
  return {
    replay() {
      if (onChange) return;
      stop();
      selected = 0;
      fahrenheit = false;
      update(true,true);
      if (reduced.matches) return;
      node.setAttribute('data-playing','');
      const track = [[2270,1],[4270,2],[6060,3],[8060,4],[10655,5],[13910,0],[16005,0,true],[17255,0]];
      const start = performance.now();
      function queue(n) {
        const entry = track[n];
        timer = setTimeout(()=>{
          if (!entry) return stop();
          select(entry[1],!!entry[2],true);
          queue(n+1);
        },(entry?.[0] ?? 19733)+start-performance.now());
      }
      queue(0);
    },
    destroy() {
      stop();
      events.abort();
      digits.destroy();
      sky.destroy();
    }
  };
}
/* @end */

function mountDemo(root, params) {
  const tools = root.querySelector('.dw-tools');
  const speed = tools.querySelector('[data-speed]');
  const play = tools.querySelector('[data-replay]');
  tools.hidden = params.has('embed');
  const node = root.querySelector('.dw-card');
  const demo = mountDitherWeather(node);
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
