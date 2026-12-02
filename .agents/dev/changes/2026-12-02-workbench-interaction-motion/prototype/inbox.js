'use strict';

const groups = [['pending','待处理'],['processed','已整理'],['dismissed','已归档']];
const initialRecords = [
  ['coast','海岸踏查的取景笔记','沿着步道走到岬角，第一处开阔的视野正好能看见整条海岸线。下次整理影像时，先从这张照片开始。','现场记录','09:42','pending','jungle-coast'],
  ['guide','下次访谈前，再走一遍导览','第一次打开 Vault 时，看看哪一步需要停下来想。','快速捕获','09:18','pending'],
  ['light','补记水面的颜色','下午的水面比上午更清透，适合和岸边那张照片并排看。','现场记录','08:56','pending','watery-view'],
  ['reading','周五读书会的三个问题','带上上次没来得及展开的段落，在会前发给大家。','剪藏','昨天','pending'],
  ['map','整理这周的路线草图','把沿途停留点标在草图上，留给下一次踏查使用。','快速捕获','昨天','pending'],
  ['draft','确认手记的标题','把标题里的地点名核对一次。','快速捕获','周一','processed'],
  ['log','整理海岸步行路线','照片、录音和文字已经放回同一目录。','现场记录','周一','processed'],
  ['done','保存上一轮采访提纲','保留原始提纲，后续采访可以再回看。','剪藏','上周','dismissed']
];
const records = initialRecords.map(([id,title,body,source,time,status,photo]) => ({id,title,body,source,time,status,photo}));
const sources = ['现场记录','快速捕获','剪藏'];
let category = 0;
let sourceFilter = '';
let selected = records[0].id;
let detailOpen = false;
let sequence = 0;
let captureDraft = {title:'',body:'',source:'快速捕获'};

function visibleRecords(index = category) {
  return records.filter(r => r.status === groups[index][0] && (!sourceFilter || r.source === sourceFilter));
}
function setInboxLayout() {
  const master = $('#inbox-master'), reader = $('#reader');
  master.hidden = narrow() && detailOpen;
  reader.hidden = narrow() && !detailOpen;
  master.inert = master.hidden;
  reader.inert = reader.hidden;
  const back = $('#back-inbox');
  if (back) back.hidden = !narrow();
}
function syncCategoryPosition() { paintCategories(category,false); }
function paintCategories(progress, animate) {
  const line = $('#status-line');
  const ms = animate && !reduced() ? cssTime('move') : 0;
  [line,...$$('.status-page')].forEach((node,i) => {
    node.style.transition = ms ? 'transform ' + ms + 'ms ' + easeOut() : 'none';
    node.style.transform = 'translateX(' + (i === 0 ? 1 : -1) * 100 * progress + '%)';
  });
}
function selectCategory(index, animate = true) {
  category = Math.min(groups.length - 1, Math.max(0,index));
  const visible = visibleRecords();
  if (!visible.some(r => r.id === selected)) selected = visible[0]?.id || null;
  detailOpen = false;
  $$('#status-tabs [role="tab"]').forEach((tab,i) => {
    tab.setAttribute('aria-selected',String(i === category));
    tab.tabIndex = i === category ? 0 : -1;
  });
  $$('.status-page').forEach((page,i) => { page.inert = i !== category; });
  paintCategories(category,animate);
  markSelection();
  renderReader();
  setInboxLayout();
}
function makeRecord(r) {
  const title = escapeText(r.title), id = escapeText(r.id);
  return '<div class="capture-row" data-row="' + id + '"><div class="swipe-row"><div class="row-face">' +
    '<button class="record" data-record="' + id + '"><span class="meta"><span>' + escapeText(r.source) + '</span><time>' + escapeText(r.time) + '</time></span><strong>' + title + '</strong><span class="excerpt">' + escapeText(r.body || r.title) + '</span></button>' +
    '<button class="icon reveal" aria-label="' + title + '的操作" aria-expanded="false">' + icon('MoreHorizontal') + '</button></div>' +
    '<button class="row-delete" tabindex="-1" aria-hidden="true" aria-label="删除' + title + '"' + (app.readonly ? ' disabled' : '') + '>' + icon('Trash2') + '删除</button></div></div>';
}
function renderRecords() {
  groups.forEach((group,i) => {
    const page = $('#status-' + group[0]);
    const items = visibleRecords(i);
    page.innerHTML = items.length ? items.map(makeRecord).join('') : '<p class="empty">' + (sourceFilter ? '这个来源没有匹配记录' : '这里暂无记录') + '</p>';
  });
  $$('.swipe-row').forEach(scroller => {
    const more = $('.reveal',scroller), action = $('.row-delete',scroller);
    const update = () => {
      const expanded = scroller.scrollLeft > action.offsetWidth / 2;
      more.setAttribute('aria-expanded',String(expanded));
      action.tabIndex = expanded && !app.readonly ? 0 : -1;
      action.setAttribute('aria-hidden',String(!expanded));
    };
    more.onclick = () => {
      const show = more.getAttribute('aria-expanded') !== 'true';
      scroller.scrollTo({left:show ? scroller.scrollWidth : 0,behavior:reduced() ? 'instant' : 'smooth'});
      if (show && !app.readonly && more.matches(':focus-visible')) { action.tabIndex = 0; focusAt(action); }
    };
    scroller.addEventListener('scroll',update,{passive:true});
    const id = scroller.closest('[data-row]').dataset.row;
    $('.record',scroller).onclick = () => selectRecord(id);
    action.onclick = () => confirmRemoval(id,more);
  });
  $('#new-key').disabled = app.readonly;
  $('#new-key').title = app.readonly ? '当前 Vault 为只读' : '';
  $('#filter-key span').textContent = sourceFilter || '筛选';
  markSelection();
}
function markSelection() {
  $$('.record').forEach(el => el.setAttribute('aria-current',String(el.dataset.record === selected)));
  $('#capture-count').textContent = visibleRecords().length + ' 条' + groups[category][1] + '记录';
}
function renderReader() {
  const reader = $('#reader'), r = records.find(item => item.id === selected);
  const back = '<button id="back-inbox" class="text-button"' + (narrow() ? '' : ' hidden') + '>' + icon('ArrowLeft') + '收件箱</button>';
  if (!r) {
    reader.innerHTML = '<div class="read-measure">' + back + '<p class="empty">选择一条收集记录</p></div>';
  } else {
    const photo = photos.find(p => p.id === r.photo);
    reader.innerHTML = '<article class="read-measure">' + back + '<div class="crumb">' + icon('Inbox') + '收件箱 ' + icon('ChevronRight') + ' 收集记录</div>' +
      '<div class="read-head"><span class="pill">' + groups.find(g => g[0] === r.status)[1] + '</span><span class="meta">' + escapeText(r.source) + ' · ' + escapeText(r.time) + '</span></div>' +
      '<h2 id="record-title" tabindex="-1">' + escapeText(r.title) + '</h2><p class="body-copy">' + escapeText(r.body) + '</p>' +
      (photo ? '<button class="photo-link" aria-label="打开关联图片' + photo.name + '"><img src="assets/' + photo.id + '.jpg" alt="' + photo.alt + '"><span class="file-caption"><span>' + icon('Paperclip') + photo.file + '</span><small>JPG ' + icon('ArrowUpRight') + '</small></span></button>' : '') +
      '<div class="reader-actions"><button class="secondary" id="archive-record"' + (app.readonly ? ' disabled' : '') + '>' + icon(r.status === 'dismissed' ? 'RotateCcw' : 'Archive') + (r.status === 'dismissed' ? '放回收件箱' : '归档记录') + '</button><button class="icon" id="remove-record" aria-label="删除收集记录"' + (app.readonly ? ' disabled' : '') + '>' + icon('Trash2') + '</button></div></article>';
    if (photo) $('.photo-link').onclick = () => openPhoto(photo.id,'inbox');
    $('#remove-record').onclick = e => confirmRemoval(r.id,e.currentTarget);
    $('#archive-record').onclick = () => {
      const next = r.status === 'dismissed' ? 'pending' : 'dismissed';
      r.status = next;
      renderRecords(); renderReader(); focusAt($('#record-title'));
      announce(next === 'dismissed' ? '已归档记录' : '已放回收件箱');
    };
  }
  $('#back-inbox').onclick = backInbox;
}
function selectRecord(id) {
  if (!records.some(r => r.id === id)) return;
  const reader = $('#reader');
  const wasOpen = detailOpen;
  if (id === selected && (!narrow() || wasOpen)) { detailOpen = true; return; }
  selected = id; detailOpen = true; markSelection(); renderReader(); reader.scrollTop = 0;
  if (narrow() && !wasOpen) swap($('#inbox-master'),reader,'push');
  focusAt(narrow() ? $('#record-title') : $('.record[aria-current="true"]'));
}
function backInbox() {
  detailOpen = false;
  if (narrow()) swap($('#reader'),$('#inbox-master'),'back');
  focusAt($('.record[aria-current="true"]') || $('#new-key'));
}
function openSearchRecord(record) {
  go('inbox'); sourceFilter = ''; renderRecords(); selectCategory(groups.findIndex(g => g[0] === record.status),false); selectRecord(record.id);
  focusAt($('#record-title'));
}
function noiseOutcome() {
  const outcome = app.outcome;
  app.outcome = 'ok';
  return outcome;
}
function createSheet() {
  if (app.readonly) return;
  openDialog('sheet','新建收集记录','<form id="capture-form"><label class="field">标题<input id="capture-title" required maxlength="160"></label><label class="field">内容<textarea id="capture-body" rows="3"></textarea></label><label class="field">来源<select id="capture-source">' + sources.map(s => '<option>' + s + '</option>').join('') + '</select></label><p class="form-error" role="alert"></p><div class="dialog-foot"><button type="button" class="secondary" id="cancel-sheet">收起草稿</button><button class="primary">保存记录</button></div></form>',{focus:'#capture-title'});
  const title = $('#capture-title'), body = $('#capture-body'), source = $('#capture-source'), form = $('#capture-form');
  title.value = captureDraft.title; body.value = captureDraft.body; source.value = captureDraft.source;
  form.oninput = () => { captureDraft = {title:title.value,body:body.value,source:source.value}; title.setCustomValidity(''); };
  $('#cancel-sheet').onclick = () => dismiss();
  form.onsubmit = async e => {
    e.preventDefault();
    if (app.dialog.busy || app.dialog.closing) return;
    if (!title.value.trim()) { title.setCustomValidity('请输入标题'); title.reportValidity(); return; }
    app.dialog.busy = true; const submit = $('button.primary',form); submit.disabled = true; submit.textContent = '正在保存…';
    const draft = {...captureDraft,title:title.value.trim(),body:body.value.trim(),source:source.value};
    title.readOnly = body.readOnly = source.disabled = true;
    await delay(180); app.dialog.busy = false;
    if (app.outcome === 'fail') {
      title.readOnly = body.readOnly = source.disabled = false;
      noiseOutcome(); $('.form-error',form).textContent = '保存失败，草稿已保留。请重试。'; submit.disabled = false; submit.textContent = '重新保存'; return;
    }
    const r = {...draft,id:'new-' + (++sequence),time:'刚刚',status:'pending'};
    records.unshift(r); captureDraft = {title:'',body:'',source:'快速捕获'};
    await dismiss(false); selected = r.id; sourceFilter = ''; renderRecords(); selectCategory(0,false);
    focusAt($('.record[aria-current="true"]')); announce('已保存 ' + r.title);
  };
}
function filterSheet() {
  openDialog('sheet','按来源筛选','<form id="filter-form"><label class="field">来源<select id="filter-source"><option value="">全部来源</option>' + sources.map(s => '<option>' + s + '</option>').join('') + '</select></label><div class="dialog-foot"><button type="button" id="filter-cancel" class="secondary">取消</button><button class="primary">应用筛选</button></div></form>',{focus:'#filter-source'});
  $('#filter-source').value = sourceFilter;
  $('#filter-cancel').onclick = () => dismiss();
  $('#filter-form').onsubmit = async e => {
    e.preventDefault(); const value = $('#filter-source').value;
    if (await dismiss()) { sourceFilter = value; renderRecords(); selectCategory(category,false); announce($('#capture-count').textContent); }
  };
}
function confirmRemoval(id, invoker) {
  const r = records.find(item => item.id === id);
  if (!r || app.readonly) return;
  let permanent = false;
  openDialog('confirm','移到系统回收站？','<p id="delete-copy">将这条收集记录移到系统回收站。</p><p class="field"><strong>' + escapeText(r.title) + '</strong></p><p class="form-error" role="alert"></p><div class="dialog-foot"><button class="secondary" id="keep">取消</button><button class="danger" id="remove">移到系统回收站</button></div>',{invoker,focus:'#keep'});
  $('#keep').onclick = () => dismiss();
  $('#remove').onclick = async () => {
    const view = app.dialog;
    if (view.busy || view.closing) return;
    view.busy = true;
    const commit = $('#remove'), keep = $('#keep');
    commit.disabled = keep.disabled = true; commit.textContent = '正在处理…';
    const outcome = noiseOutcome();
    await delay(200);
    view.busy = false; commit.disabled = keep.disabled = false;
    if (outcome === 'refusal' && !permanent) {
      permanent = true; $('#dialog-title').textContent = '永久删除？'; $('#delete-copy').textContent = '回收站不可用。永久删除这条记录后无法撤销。';
      $('#delete-copy').className = 'danger-note'; commit.textContent = '永久删除'; focusAt(keep); return;
    }
    if (outcome === 'fail') {
      $('.form-error',overlay).textContent = '删除失败。记录仍在原处，可以重试。';
      commit.textContent = permanent ? '永久删除' : '移到系统回收站'; focusAt(keep); return;
    }
    const row = $('[data-row="' + id + '"]');
    const visible = visibleRecords();
    const position = visible.findIndex(item => item.id === id);
    const successor = visible[position + 1] || visible[position - 1];
    records.splice(records.indexOf(r),1);
    if (selected === id) selected = successor?.id || null;
    if (row) row.inert = true;
    await dismiss(false);
    if (row?.isConnected) await play(row,[{height:row.offsetHeight + 'px',opacity:1},{height:'0px',opacity:0}],cssTime('exit'));
    renderRecords(); renderReader(); detailOpen = false; setInboxLayout();
    focusAt($('.record[aria-current="true"]') || $('#new-key')); announce('已删除 ' + r.title);
  };
}
function initInbox() {
  groups.forEach(([id,label],i) => {
    $('#status-tabs').insertAdjacentHTML('beforeend','<button role="tab" id="tab-' + id + '" aria-controls="status-' + id + '">' + label + '</button>');
    $('#status-pages').insertAdjacentHTML('beforeend','<div class="status-page" id="status-' + id + '" role="tabpanel" aria-labelledby="tab-' + id + '"></div>');
    $('#tab-' + id).onclick = () => selectCategory(i);
  });
  const tabs = $('#status-tabs');
  tabs.onkeydown = e => {
    const next = {ArrowLeft:category-1, ArrowRight:category+1, Home:0, End:2}[e.key];
    if (next === undefined) return;
    e.preventDefault(); selectCategory((next + 3) % 3); focusAt($('#tab-' + groups[category][0]));
  };
  let drag = null, suppress = false;
  tabs.onpointerdown = e => {
    if (e.button || drag) return;
    const line = $('#status-line').getBoundingClientRect();
    const start = (line.left - tabs.getBoundingClientRect().left) / Math.max(1,line.width);
    drag = {id:e.pointerId,x:e.clientX,from:category,start,value:start};
  };
  tabs.onpointermove = e => {
    if (drag?.id !== e.pointerId) return;
    const dx = e.clientX - drag.x;
    if (Math.abs(dx) < 6 && !drag.moved) return;
    drag.moved = true; tabs.setPointerCapture(e.pointerId);
    drag.value = Math.max(0,Math.min(2,drag.start + dx / (tabs.clientWidth / 3)));
    paintCategories(drag.value,false);
  };
  function finish(e, cancelled) {
    if (drag?.id !== e.pointerId) return;
    const old = drag; drag = null;
    if (old.moved) { suppress = true; selectCategory(cancelled ? old.from : Math.round(old.value)); setTimeout(() => { suppress = false; },0); }
  }
  tabs.onpointerup = e => finish(e,false);
  tabs.onpointercancel = tabs.onlostpointercapture = e => finish(e,true);
  tabs.addEventListener('pointerleave',e => { if (!tabs.hasPointerCapture(e.pointerId) && !drag?.moved) drag = null; });
  tabs.addEventListener('click',e => { if (suppress) e.stopImmediatePropagation(); },true);
  $('#new-key').onclick = createSheet; $('#filter-key').onclick = filterSheet;
  renderRecords(); selectCategory(0,false);
}
