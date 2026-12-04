'use strict';

function review() {
  const scenes = [['inbox','Inbox','收件箱'],['notes','Image','知识库图片'],['home','LayoutDashboard','首页布局'],['mail','Mail','添加邮箱'],['tour','Compass','工作台导览']];
  openDialog('review','走查设置','<div class="review-grid">' + scenes.map(([id,glyph,title]) => '<button class="secondary" data-scene="' + id + '">' + icon(glyph) + title + '</button>').join('') +
    '</div><div class="lab-options"><label class="field">主题<select id="theme-choice"><option value="claude">Claude</option><option value="apple">Apple</option><option value="notion">Notion</option><option value="vercel">Vercel</option></select></label><label class="field">外观<select id="mode-choice"><option value="light">浅色</option><option value="dark">深色</option></select></label></div>' +
    '<label class="field">模拟下一次操作结果<select id="outcome"><option value="ok">正常完成</option><option value="fail">保存、验证或删除失败一次</option><option value="refusal">回收站拒收，要求永久删除确认</option></select></label>' +
    '<label class="folder-choice"><input id="reduce-motion" type="checkbox">减少动效（系统偏好优先）</label><label class="folder-choice"><input id="read-only" type="checkbox">只读 Vault</label>' +
    '<div class="dialog-foot"><button class="secondary" id="reset-demo">重置示例</button><button class="primary" id="finish-review">完成</button></div>',{invoker:$('#review-key'),focus:'[data-scene]'});
  const root = document.documentElement;
  $('#theme-choice').value = root.dataset.theme; $('#mode-choice').value = root.dataset.mode;
  $('#theme-choice').onchange = e => { root.dataset.theme = e.target.value; };
  $('#mode-choice').onchange = e => { root.dataset.mode = e.target.value; };
  $('#outcome').value = app.outcome; $('#outcome').onchange = e => { app.outcome = e.target.value; };
  $('#reduce-motion').checked = reduced(); $('#reduce-motion').disabled = motionQuery.matches;
  $('#reduce-motion').onchange = e => { root.toggleAttribute('data-reduce',e.target.checked); stopMotion(); };
  $('#read-only').checked = app.readonly; $('#read-only').onchange = e => {
    app.readonly = e.target.checked; endGrip(true); if (app.readonly) layoutDraft = null;
    $('#vault-mode').textContent = app.readonly ? '只读 Vault' : '示例 Vault';
    renderRecords(); renderReader(); showAccounts(); drawBoard();
  };
  $('#reset-demo').onclick = () => location.reload();
  $('#finish-review').onclick = () => dismiss();
  $$('[data-scene]',overlay).forEach(el => { el.onclick = async () => {
    if (!await dismiss(false)) return;
    if (el.dataset.scene === 'tour') tour($('#review-key'));
    else {
      if (el.dataset.scene === 'notes' && activePhoto) { $('#photo-detail').hidden = true; $('#gallery').hidden = false; activePhoto = null; }
      go(el.dataset.scene);
    }
  }; });
}
initInbox(); initLibrary(); initBoard(); showAccounts(); initShell();
$('#add-account').onclick = accountWizard;
setSize();
const entry = location.hash.slice(1);
if (entry === 'compact') toggleCompact();
go(modules[entry] ? entry : 'inbox','initial');
if (entry === 'tour') tour($('#menu-key'));
