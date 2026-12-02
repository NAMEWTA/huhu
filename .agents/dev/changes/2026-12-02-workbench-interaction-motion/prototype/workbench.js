'use strict';

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const icon = name => ICONS[name] || '';
const escapeText = value => String(value).replace(/[&<>"']/g, character => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[character]));
const modules = { home: ['首页', 'LayoutDashboard'], inbox: ['收件箱', 'Inbox'], notes: ['知识库', 'BookOpen'], mail: ['邮件', 'Mail'] };
const bench = $('#workbench');
const stage = $('#stage');
const overlay = $('#overlay');
const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
const motions = new Set();
const reduced = () => motionQuery.matches || document.documentElement.hasAttribute('data-reduce');
const narrow = () => bench.dataset.narrow === 'true';
const app = { module: 'inbox', readonly: false, outcome: 'ok', dialog: null, searchIndex: 0 };
const cssTime = name => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--motion-' + name));
const easeOut = () => getComputedStyle(document.documentElement).getPropertyValue('--ease-out').trim();
const delay = duration => new Promise(resolve => setTimeout(resolve, duration));
const announce = message => { $('#announcer').textContent = message; };
const focusAt = el => el?.focus({preventScroll: true});

function play(element, frames, duration, easing = easeOut()) {
  if (!element || reduced() || !duration) return Promise.resolve();
  const animation = element.animate(frames, {duration, easing});
  motions.add(animation);
  return animation.finished.catch(() => {}).finally(() => motions.delete(animation));
}
function stopMotion() {
  if (!reduced()) return;
  for (const animation of motions) animation.finish();
  sharedPhotoTransition?.skipTransition();
}
motionQuery.addEventListener('change', stopMotion);

const swapRuns = new WeakMap();
function swap(oldView, newView, kind, source) {
  if (oldView === newView) return;
  const parent = newView.parentElement;
  const previous = swapRuns.get(parent);
  if (previous) {
    previous.cancel();
    swapRuns.delete(parent);
  }
  oldView.hidden = false;
  oldView.inert = true;
  newView.hidden = false;
  newView.inert = false;
  oldView.style.zIndex = '1';
  newView.style.zIndex = '2';
  const clear = () => {
    if (oldView.inert) oldView.hidden = true;
    for (const view of [oldView, newView]) {
      view.style.removeProperty('z-index');
      view.style.removeProperty('transform-origin');
    }
  };
  if (reduced() || kind === 'photo' || kind === 'initial') { clear(); return; }
  let outgoing = [{opacity: 1}, {opacity: 0}];
  let incoming = [{opacity: 0}, {opacity: 1}];
  let duration = 200;
  if (kind === 'push' || kind === 'back') {
    duration = cssTime('move');
    const under = [{transform:'translateX(0)', filter:'brightness(1)'}, {transform:'translateX(-7%)', filter:'brightness(.82)'}];
    const over = [{transform:'translateX(100%)'}, {transform:'translateX(0)'}];
    outgoing = kind === 'push' ? under : over.slice().reverse();
    incoming = kind === 'push' ? over : under.slice().reverse();
    if (kind === 'back') { oldView.style.zIndex = '2'; newView.style.zIndex = '1'; }
  } else if (kind === 'zoom' && source) {
    const target = newView.getBoundingClientRect();
    newView.style.transformOrigin = (source.x - target.left) + 'px ' + (source.y - target.top) + 'px';
    incoming = [{opacity:.12,transform:'scale(.055)'},{opacity:1,transform:'scale(1)'}];
    duration = cssTime('move');
  }
  const options = {duration, easing: kind === 'peer' ? 'linear' : easeOut()};
  const animations = [oldView.animate(outgoing, options), newView.animate(incoming, options)];
  animations.forEach(animation => motions.add(animation));
  const run = {cancel() { animations.forEach(a => a.cancel()); clear(); }};
  swapRuns.set(parent, run);
  Promise.allSettled(animations.map(a => a.finished)).then(() => {
    animations.forEach(a => motions.delete(a));
    if (swapRuns.get(parent) === run) { clear(); swapRuns.delete(parent); }
  });
}
function buttonCenter(button) {
  const r = button.getBoundingClientRect();
  return {x: r.left + r.width / 2, y: r.top + r.height / 2};
}
function go(id, kind = 'peer', source) {
  closeSearch(false);
  if (!modules[id]) return;
  if (kind !== 'photo') interruptPhoto();
  const last = app.module;
  if (last !== id) {
    if (last === 'home') endGrip(true);
    app.module = id;
    swap($('#page-' + last), $('#page-' + id), kind, source);
  }
  $$('[data-open]').forEach(el => {
    if (el.dataset.open === id) el.setAttribute('aria-current','page');
    else el.removeAttribute('aria-current');
    if (el.getAttribute('role') === 'tab') {
      el.setAttribute('aria-selected',String(el.dataset.open === id));
      el.tabIndex = el.dataset.open === id ? 0 : -1;
    }
  });
  if (kind === 'initial') return;
  const target = $('#page-' + id + ' h1:not([hidden])');
  if (target?.checkVisibility?.() || target?.getClientRects().length) focusAt(target);
  else focusAt(stage);
}
function setSize() {
  const width = bench.clientWidth;
  const compact = width < 820;
  overlay.style.setProperty('--frame', width + 'px');
  if (narrow() !== compact || !bench.dataset.narrow) {
    const previouslyInReader = $('#reader').contains(document.activeElement);
    const previouslyInList = $('#inbox-master').contains(document.activeElement);
    bench.dataset.narrow = String(compact);
    setInboxLayout();
    if (previouslyInReader && $('#reader').hidden) focusAt($('.record[aria-current="true"]') || $('#new-key'));
    if (previouslyInList && $('#inbox-master').hidden) focusAt($('#record-title') || $('#reader'));
  }
  syncCategoryPosition();
}
function toggleCompact() {
  bench.classList.toggle('compact');
  $('#viewport-key').setAttribute('aria-pressed',String(bench.classList.contains('compact')));
  setSize();
}

function openDialog(kind, title, body, options = {}) {
  if (overlay.open) return;
  closeSearch(false);
  const view = {kind, invoker: options.invoker || document.activeElement, busy:false, closing:false, after:options.after};
  app.dialog = view;
  overlay.dataset.kind = kind;
  overlay.innerHTML = (kind === 'sheet' ? '<div class="sheet-handle" title="向下拖动关闭" aria-hidden="true"></div>' : '') +
    '<div class="dialog-head"><h2 id="dialog-title">' + escapeText(title) + '</h2><button class="icon dialog-close" aria-label="关闭">' + icon('X') + '</button></div><div class="dialog-body">' + body + '</div>';
  const initial = options.focus && $(options.focus, overlay);
  if (initial) initial.setAttribute('autofocus','');
  overlay.showModal();
  focusAt(initial || $('.dialog-close', overlay));
  $('.dialog-close',overlay).onclick = () => dismiss();
  const from = kind === 'sheet' ? 'translateY(100%)' : kind === 'drawer' ? 'translateX(-100%)' : 'scale(.96)';
  play(overlay,[{opacity:.5,transform:from},{opacity:1,transform:'none'}],cssTime('enter'));
  if (kind === 'sheet') sheetGesture($('.sheet-handle'));
}
async function dismiss(focus = true) {
  const view = app.dialog;
  if (view?.busy && view.cancelActivity) view.cancelActivity();
  if (!view || view.busy || view.closing) return false;
  view.closing = true;
  const target = view.kind === 'sheet' ? 'translateY(100%)' : view.kind === 'drawer' ? 'translateX(-100%)' : 'scale(.98)';
  await play(overlay,[{opacity:1,transform:overlay.style.transform || 'none'},{opacity:.1,transform:target}],cssTime('exit'));
  if (app.dialog !== view) return false;
  overlay.close();
  overlay.style.removeProperty('transform');
  overlay.replaceChildren();
  app.dialog = null;
  view.after?.();
  if (focus && view.invoker?.isConnected && view.invoker.getClientRects().length) focusAt(view.invoker);
  return true;
}
overlay.addEventListener('cancel', event => { event.preventDefault(); dismiss(); });
let outsideDown = false;
const outside = event => {
  const b = overlay.getBoundingClientRect();
  return event.clientX < b.left || event.clientX > b.right || event.clientY < b.top || event.clientY > b.bottom;
};
overlay.addEventListener('pointerdown', e => { outsideDown = e.target === overlay && outside(e); });
overlay.addEventListener('pointerup', e => {
  if (outsideDown && outside(e) && ['drawer','sheet'].includes(app.dialog?.kind)) dismiss();
  outsideDown = false;
});
function sheetGesture(handle) {
  let start = null;
  handle.onpointerdown = e => {
    if (e.button || start || app.dialog?.busy) return;
    overlay.getAnimations().forEach(a => a.finish());
    start = {id:e.pointerId,y:e.clientY};
    handle.setPointerCapture(e.pointerId);
  };
  handle.onpointermove = e => {
    if (start?.id === e.pointerId && !reduced()) overlay.style.transform = 'translateY(' + Math.max(0,e.clientY-start.y) + 'px)';
  };
  function end(e, cancelled) {
    if (start?.id !== e.pointerId) return;
    const distance = e.clientY - start.y;
    start = null;
    if (!cancelled && distance >= 64) { dismiss(); return; }
    play(overlay,[{transform:overlay.style.transform || 'none'},{transform:'none'}],cssTime('exit'));
    overlay.style.removeProperty('transform');
  }
  handle.onpointerup = e => end(e,false);
  handle.onpointercancel = handle.onlostpointercapture = e => end(e,true);
}
function drawer() {
  openDialog('drawer','工作台导航','<nav class="drawer-nav" aria-label="工作台导航">' + Object.entries(modules).map(([id,[label,img]]) =>
    '<button data-dest="' + id + '"' + (app.module === id ? ' aria-current="page"' : '') + '>' + icon(img) + label + '</button>').join('') +
    '<button id="tour-key">' + icon('Compass') + '工作台导览</button></nav>', {focus:'[aria-current="page"]'});
  $$('[data-dest]', overlay).forEach(el => { el.onclick = async () => { if (await dismiss(false)) go(el.dataset.dest); }; });
  $('#tour-key').onclick = async () => { if (await dismiss(false)) tour($('#menu-key')); };
}
function openSearch() {
  if (overlay.open) return;
  $('#search').hidden = false;
  $('#search-key').setAttribute('aria-expanded','true');
  $('#search').setAttribute('aria-expanded','true');
  $('#search-pop').hidden = false;
  focusAt($('#search'));
  searchResults();
}
function closeSearch(restore = true) {
  if ($('#search').hidden) return;
  $('#search').hidden = true;
  $('#search-pop').hidden = true;
  $('#search').value = '';
  $('#search').removeAttribute('aria-activedescendant');
  $('#search').setAttribute('aria-expanded','false');
  $('#search-key').setAttribute('aria-expanded','false');
  if (restore) focusAt($('#search-key'));
}
let matches = [];
function searchResults() {
  const q = $('#search').value.trim().toLowerCase();
  const choices = [
    ...Object.entries(modules).map(([id,[name]]) => ({name,group:'功能',open:() => go(id)})),
    ...records.map(r => ({name:r.title,group:'收件箱',open:() => openSearchRecord(r)})),
    ...photos.map(p => ({name:p.name,group:'知识库',open:() => {go('notes'); openPhoto(p.id);}}))
  ];
  matches = choices.filter(item => item.name.toLowerCase().includes(q));
  app.searchIndex = 0;
  $('#results').innerHTML = matches.length ? matches.map((r,i) => '<li role="option" id="result-' + i + '" data-result="' + i + '">' + escapeText(r.name) + ' <small>' + r.group + '</small></li>').join('') : '<li role="presentation">没有匹配结果</li>';
  highlightResult();
}
function highlightResult() {
  const options = $$('#results [role="option"]');
  options.forEach((option,i) => option.setAttribute('aria-selected',String(i === app.searchIndex)));
  const current = options[app.searchIndex];
  if (current) { $('#search').setAttribute('aria-activedescendant',current.id); current.scrollIntoView({block:'nearest'}); }
  else $('#search').removeAttribute('aria-activedescendant');
}
function chooseResult(index) {
  const match = matches[index];
  if (match) { closeSearch(false); match.open(); }
}
function initShell() {
  $$('[data-icon]').forEach(el => { el.outerHTML = icon(el.dataset.icon); });
  for (const [id,[label,img]] of Object.entries(modules)) {
    $('#rail').insertAdjacentHTML('beforeend','<button class="icon" title="' + label + '" aria-label="' + label + '" data-open="' + id + '">' + icon(img) + '</button>');
    $('#module-tabs').insertAdjacentHTML('beforeend','<button role="tab" id="module-' + id + '" aria-controls="page-' + id + '" data-open="' + id + '">' + icon(img) + label + '</button>');
    const page = $('#page-' + id);
    page.setAttribute('role','tabpanel');
    page.setAttribute('aria-labelledby','module-' + id);
  }
  $('#module-tabs').setAttribute('role','tablist');
  $('#module-tabs').onkeydown = event => {
    const tabs = $$('#module-tabs button');
    const from = tabs.indexOf(event.target);
    const to = {ArrowRight:from+1,ArrowLeft:from-1,Home:0,End:tabs.length-1}[event.key];
    if (from < 0 || to === undefined) return;
    event.preventDefault(); focusAt(tabs[(to+tabs.length)%tabs.length]);
  };
  $('#rail').insertAdjacentHTML('beforeend','<button class="icon rail-help" aria-label="工作台导览" title="工作台导览">' + icon('CircleHelp') + '</button>');
  $$('[data-open]').forEach(el => { el.onclick = () => go(el.dataset.open, el.closest('#module-tabs') ? 'peer' : 'zoom', buttonCenter(el)); });
  $('.rail-help').onclick = e => tour(e.currentTarget);
  $('#menu-key').onclick = drawer;
  $('#search-key').onclick = () => $('#search').hidden ? openSearch() : closeSearch();
  $('#search').oninput = searchResults;
  $('#results').onclick = e => { const row = e.target.closest('[data-result]'); if (row) chooseResult(Number(row.dataset.result)); };
  document.addEventListener('pointerdown',e => { if (!e.target.closest('#search-wrap')) closeSearch(false); });
  $('#search-wrap').addEventListener('focusout',e => { if (e.relatedTarget && !$('#search-wrap').contains(e.relatedTarget)) closeSearch(false); });
  document.addEventListener('keydown',e => {
    if (e.isComposing || e.keyCode === 229 || overlay.open) return;
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k' && !e.shiftKey && !e.altKey) {
      e.preventDefault(); $('#search').hidden ? openSearch() : closeSearch(); return;
    }
    if (e.target !== $('#search')) return;
    if (e.key === 'Escape') closeSearch();
    if (e.key === 'Enter') { e.preventDefault(); chooseResult(app.searchIndex); }
    if (['ArrowDown','ArrowUp'].includes(e.key) && matches.length) {
      e.preventDefault(); app.searchIndex = (app.searchIndex + (e.key === 'ArrowDown' ? 1 : -1) + matches.length) % matches.length; highlightResult();
    }
  });
  $('#viewport-key').onclick = toggleCompact;
  $('#review-key').onclick = review;
  new ResizeObserver(setSize).observe(bench);
}
