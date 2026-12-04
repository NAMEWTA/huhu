'use strict';

const widgets = {
  focus:{title:'专注',icon:'Timer',summary:'开始专注并跟踪计时。',size:'3 × 2',owner:'工作台'},
  notes:{title:'最近笔记',icon:'BookOpen',summary:'继续阅读最近编辑的笔记。',size:'3 × 3',owner:'知识库'},
  habits:{title:'习惯',icon:'CheckCheck',summary:'查看和记录今天的习惯。',size:'3 × 2',owner:'工作台'}
};
let boardOrder = ['focus','notes','habits'], layoutDraft = null, gripGesture = null;
const boardItems = () => $$('#board-list .board-item');
function boardMarkup(id,i,order) {
  const w = widgets[id];
  return '<li class="board-item" data-widget="' + id + '">' + (layoutDraft ? '<button class="icon grip" aria-label="调整' + w.title + '的位置">' + icon('GripVertical') + '</button>' : '') +
    '<span class="widget-icon">' + icon(w.icon) + '</span><span class="item-copy"><strong>' + w.title + '</strong><small>' + w.summary + '</small></span>' +
    (layoutDraft ? '<button class="icon move-up" aria-label="上移' + w.title + '"' + (i === 0 ? ' disabled' : '') + '>' + icon('ChevronUp') + '</button><button class="icon move-down" aria-label="下移' + w.title + '"' + (i === order.length-1 ? ' disabled' : '') + '>' + icon('ChevronDown') + '</button>' : '<small>' + w.size + '</small>') + '</li>';
}
function drawBoard() {
  const order = layoutDraft || boardOrder;
  $('#board-actions').hidden = !layoutDraft; $('#edit-board').hidden = !!layoutDraft;
  $('#edit-board').disabled = app.readonly;
  $('#board-list').innerHTML = order.map((id,i) => boardMarkup(id,i,order)).join('');
  if (layoutDraft) boardItems().forEach(bindGrip);
}
function moveWidget(id,index) {
  if (!layoutDraft) return;
  const from = layoutDraft.indexOf(id);
  if (index < 0 || index >= layoutDraft.length || index === from) return;
  const nodes = boardItems();
  const oldRects = new Map(nodes.map(node => [node,node.getBoundingClientRect().top]));
  layoutDraft.splice(from,1); layoutDraft.splice(index,0,id);
  const list = $('#board-list'), el = $('[data-widget="' + id + '"]'), before = nodes[index + (index > from ? 1 : 0)] || null;
  if (list.moveBefore) list.moveBefore(el,before); else list.insertBefore(el,before);
  boardItems().forEach((node,i) => {
    node.style.transform = '';
    $('.move-up',node).disabled = i === 0;
    $('.move-down',node).disabled = i === layoutDraft.length-1;
    const delta = oldRects.get(node) - node.getBoundingClientRect().top;
    if (delta) play(node,[{transform:'translateY(' + delta + 'px)'},{transform:'none'}],cssTime('move'));
  });
  focusAt($('.grip',el));
  announce(widgets[id].title + '，第 ' + (index+1) + ' 项，共 ' + layoutDraft.length + ' 项');
}
function endGrip(cancelled) {
  const drag = gripGesture;
  if (!drag) return;
  gripGesture = null; clearTimeout(drag.timer);
  drag.node.classList.remove('lifted');
  if (drag.handle.hasPointerCapture(drag.id)) drag.handle.releasePointerCapture(drag.id);
  if (drag.active && !cancelled) moveWidget(drag.node.dataset.widget,drag.target);
  boardItems().forEach(node => { node.style.transform = ''; node.style.transition = ''; });
  if (cancelled && drag.active) announce('已取消本次移动');
}
function bindGrip(node) {
  const id = node.dataset.widget, handle = $('.grip',node);
  $('.move-up',node).onclick = () => moveWidget(id,layoutDraft.indexOf(id)-1);
  $('.move-down',node).onclick = () => moveWidget(id,layoutDraft.indexOf(id)+1);
  handle.onkeydown = e => {
    if (e.key === 'Escape') { endGrip(true); return; }
    if (!['ArrowUp','ArrowDown'].includes(e.key)) return;
    e.preventDefault(); moveWidget(id,layoutDraft.indexOf(id) + (e.key === 'ArrowUp' ? -1 : 1));
  };
  handle.onpointerdown = e => {
    if (e.button || gripGesture) return;
    const drag = {id:e.pointerId, y:e.clientY, x:e.clientX, node, handle, active:false, target:layoutDraft.indexOf(id), frame:$('#page-home').scrollTop};
    gripGesture = drag; handle.setPointerCapture(e.pointerId);
    drag.timer = setTimeout(() => {
      if (gripGesture !== drag) return;
      drag.active = true; node.classList.add('lifted');
      drag.rects = boardItems().map(item => item.getBoundingClientRect());
      announce('已拿起' + widgets[id].title);
    },280);
  };
  handle.onpointermove = e => {
    const drag = gripGesture;
    if (drag?.id !== e.pointerId) return;
    const dy = e.clientY-drag.y;
    if (!drag.active) { if (Math.abs(dy)>8 || Math.abs(e.clientX-drag.x)>8) endGrip(true); return; }
    const page = $('#page-home'), bounds = page.getBoundingClientRect();
    if (e.clientY > bounds.bottom-32) page.scrollTop += 12;
    if (e.clientY < bounds.top+32) page.scrollTop -= 12;
    const delta = dy + page.scrollTop - drag.frame;
    const source = layoutDraft.indexOf(id), rects = drag.rects;
    const center = rects[source].top + rects[source].height/2 + delta;
    const past = rects.filter(r => center >= r.top + r.height/2).length;
    const target = center >= rects[source].top + rects[source].height/2 ? past-1 : past;
    drag.target = Math.max(0,Math.min(layoutDraft.length-1,target));
    const distance = rects[1].top-rects[0].top;
    boardItems().forEach((item,i) => {
      if (i === source) { item.style.transform = 'translateY(' + delta + 'px)'; return; }
      const shift = source < i && i <= drag.target ? -distance : drag.target <= i && i < source ? distance : 0;
      item.style.transition = reduced() ? '' : 'transform ' + cssTime('fast') + 'ms ease-out';
      item.style.transform = 'translateY(' + shift + 'px)';
    });
  };
  handle.onpointerup = e => { if (gripGesture?.id === e.pointerId) endGrip(false); };
  handle.onpointercancel = handle.onlostpointercapture = e => { if (gripGesture?.id === e.pointerId) endGrip(true); };
}
function initBoard() {
  $('#edit-board').onclick = () => { layoutDraft = [...boardOrder]; drawBoard(); focusAt($('.grip')); };
  $('#cancel-board').onclick = () => { endGrip(true); layoutDraft = null; drawBoard(); focusAt($('#edit-board')); };
  $('#save-board').onclick = () => {
    if (app.outcome === 'fail') {
      noiseOutcome(); $('#board-actions span').textContent = '保存失败，当前顺序已保留，可以重试。'; return;
    }
    boardOrder = [...layoutDraft]; layoutDraft = null; drawBoard(); focusAt($('#edit-board')); announce('已保存首页布局');
    $('#board-actions span').textContent = '长按手柄拖动，或用上下方向键调整。';
  };
  $('#catalog').innerHTML = Object.values(widgets).map(w => '<button class="flip" aria-pressed="false" aria-label="查看' + w.title + '的参数"><span class="flip-inner"><span class="face">' + icon(w.icon) + '<strong>' + w.title + '</strong><small>查看卡片参数 ' + icon('ArrowRight') + '</small></span><span class="face back" aria-hidden="true"><strong>' + w.title + ' · 参数</strong><span>推荐尺寸　' + w.size + '</span><small>来源　' + w.owner + '</small></span></span></button>').join('');
  $$('.flip').forEach(button => { button.onclick = () => {
    const back = button.getAttribute('aria-pressed') !== 'true';
    button.setAttribute('aria-pressed',String(back));
    const faces = $$('.face',button);
    faces[0].setAttribute('aria-hidden',String(back)); faces[1].setAttribute('aria-hidden',String(!back));
    announce((back ? faces[1] : faces[0]).textContent);
  }; });
  drawBoard();
}
