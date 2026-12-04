'use strict';

const tourSlides = [
  ['FolderOpen','从一个 Vault 开始','一个文件夹承载笔记、附件和工作台设置。工作台可以在桌面打开，也可以通过邀请在浏览器使用。'],
  ['Inbox','先记到收件箱','把临时想法记下来。按来源筛选，再打开记录查看原文与关联文件。'],
  ['BookOpen','从记录回到资料','在知识库继续阅读。需要找回一张照片或一条记录时，打开顶部搜索即可。']
];
function tour(invoker) {
  let settled = 0, pending = 0, settleTimer;
  const slides = tourSlides.map(([img,title,body],i) => '<section class="slide" aria-label="' + (i+1) + ' / 3"><div class="slide-visual">' + icon(img) + '</div><h3>' + title + '</h3><p>' + body + '</p></section>').join('');
  openDialog('tour','工作台导览','<div class="pager" id="tour-pages" tabindex="0" aria-label="导览页面">' + slides + '</div><div class="pager-nav"><div class="dots">' + tourSlides.map((_,i) => '<button aria-label="转到第' + (i+1) + '页"></button>').join('') + '</div><button class="text-button" id="skip-tour">跳过</button><button class="secondary" id="prev-slide">上一页</button><button class="primary" id="next-slide">下一页</button></div>',{invoker,focus:'#tour-pages',after:() => clearTimeout(settleTimer)});
  const pager = $('#tour-pages'), dots = $$('.dots button'), pages = $$('.slide',pager);
  const index = () => Math.min(2,Math.max(0,Math.round(pager.scrollLeft / Math.max(1,pager.clientWidth))));
  function highlight(i) {
    pending = i; dots.forEach((dot,n) => dot.classList.toggle('active',n === i));
  }
  function settle(i) {
    settled = i; highlight(i);
    dots.forEach((dot,n) => { if (n === i) dot.setAttribute('aria-current','step'); else dot.removeAttribute('aria-current'); });
    pages.forEach((page,n) => { page.inert = i !== n; });
    $('#prev-slide').disabled = settled === 0; $('#next-slide').textContent = settled === 2 ? '完成导览' : '下一页';
  }
  function seek(i) { pager.scrollTo({left:pager.clientWidth * Math.min(2,Math.max(0,i)),behavior:reduced() ? 'instant' : 'smooth'}); }
  pager.addEventListener('scroll',() => {
    if (!('onscrollsnapchanging' in pager)) highlight(index());
    if (!('onscrollend' in pager) && !('onscrollsnapchange' in pager)) {
      clearTimeout(settleTimer);
      settleTimer = setTimeout(() => { if (pager.isConnected) settle(index()); },100);
    }
  },{passive:true});
  pager.addEventListener('scrollsnapchanging',e => { const i = pages.indexOf(e.snapTargetInline); if (i >= 0) highlight(i); });
  pager.addEventListener('scrollsnapchange',e => { const i = pages.indexOf(e.snapTargetInline); if (i >= 0) settle(i); });
  pager.addEventListener('scrollend',() => settle(index()));
  pager.onkeydown = e => {
    if (['ArrowLeft','ArrowRight','Home','End'].includes(e.key)) { e.preventDefault(); seek(e.key === 'Home' ? 0 : e.key === 'End' ? 2 : pending + (e.key === 'ArrowLeft' ? -1 : 1)); }
  };
  dots.forEach((dot,i) => { dot.onclick = () => seek(i); });
  $('#prev-slide').onclick = () => seek(pending-1);
  $('#next-slide').onclick = () => settled === 2 ? dismiss() : seek(pending+1);
  $('#skip-tour').onclick = () => dismiss();
  settle(0);
}

const accounts = [];
let accountDraft = null;
function showAccounts() {
  $('#accounts').innerHTML = accounts.length ? accounts.map(a => '<article class="account-row"><div class="row">' + icon('Mail') + '<strong>' + escapeText(a.label || a.email) + '</strong></div><p>' + escapeText(a.email) + '</p><small>已选文件夹 · ' + a.folders.map(escapeText).join('、') + '</small></article>').join('') : '<div class="mail-empty"><span class="widget-icon">' + icon('Mail') + '</span><h2>还没有邮箱账户</h2><p class="muted">添加账户后，在这里查看已接入的邮箱。</p></div>';
  $('#add-account').disabled = app.readonly;
}
function accountWizard() {
  if (app.readonly) return;
  const draft = accountDraft ||= {step:0,email:'',label:'',verified:false,folders:['收件箱']};
  let attempt = 0;
  openDialog('account','添加邮箱账户','<p class="meta" id="step-counter"></p><div class="step-progress" aria-hidden="true"><span></span><span></span><span></span></div><div id="step-host"><form id="step-fields"></form></div>',{invoker:$('#add-account')});
  function paint(direction = 0) {
    const step = draft.step, host = $('#step-host');
    let form = $('#step-fields');
    $('.step-previous',host)?.remove();
    if (direction && !reduced()) {
      const previous = form;
      previous.removeAttribute('id');
      $$('[id]',previous).forEach(el => el.removeAttribute('id'));
      previous.inert = true; previous.setAttribute('aria-hidden','true');
      previous.className = 'step-previous';
      form = document.createElement('form'); form.id = 'step-fields'; host.append(form);
      play(previous,[{transform:'translateX(0)'},{transform:'translateX(' + (-direction*100) + '%)'}],cssTime('move')).then(() => previous.remove());
    }
    const labels = ['账户信息','验证连接','选择文件夹'];
    $('#step-counter').textContent = (step + 1) + '/3 · ' + labels[step];
    $$('.step-progress span').forEach((s,i) => s.classList.toggle('done',i <= step));
    const actions = '<div class="dialog-foot"><button type="button" class="secondary" id="prev-step">' + (step ? '上一步' : '收起') + '</button><button class="primary" id="next-step">' + ['下一步','验证并继续','添加账户'][step] + '</button></div>';
    const content = [
      '<label class="field">邮箱地址<input id="email" type="email" required placeholder="name@example.com" autocomplete="off"></label><label class="field">显示名称<input id="account-label" maxlength="60" placeholder="例如：工作邮箱"></label>',
      '<h3>测试连接</h3><p class="subhead">使用示例凭据验证 ' + escapeText(draft.email) + '。本原型在本地模拟连接。</p>',
      '<h3>订阅文件夹</h3>' + ['收件箱','已发送','归档'].map(f => '<label class="folder-choice"><input type="checkbox" value="' + f + '"' + (draft.folders.includes(f) ? ' checked' : '') + '>' + f + '</label>').join('')
    ][step];
    form.innerHTML = content + '<p class="form-error" role="alert"></p>' + actions;
    if (step === 0) {
      $('#email').value = draft.email; $('#account-label').value = draft.label;
      form.oninput = () => { draft.email = $('#email').value; draft.label = $('#account-label').value; draft.verified = false; };
    } else if (step === 2) form.oninput = () => { draft.folders = $$('input:checked',form).map(c => c.value); };
    else form.oninput = null;
    if (direction) play(form,[{transform:'translateX(' + (direction * 100) + '%)'},{transform:'none'}],cssTime('move'));
    focusAt($('input',form) || $('#next-step'));
    $('#prev-step').onclick = () => { if (app.dialog.busy) return; if (step) { draft.step--; paint(-1); } else dismiss(); };
    form.onsubmit = async e => {
      e.preventDefault(); const view = app.dialog;
      if (!view || view.busy || view.closing) return;
      if (step === 0) { draft.email = $('#email').value.trim(); draft.label = $('#account-label').value.trim(); draft.step++; paint(1); return; }
      if (step === 2 && !draft.folders.length) { $('.form-error',form).textContent = '至少选择一个文件夹。'; focusAt($('input',form)); return; }
      if (step === 2 && accounts.some(a => a.email.toLowerCase() === draft.email.toLowerCase())) { $('.form-error',form).textContent = '此账户已经接入。请返回修改邮箱。'; return; }
      view.busy = true; $('#next-step').disabled = $('#prev-step').disabled = true; $('#next-step').textContent = step === 1 ? '正在验证…' : '正在添加…';
      const request = ++attempt;
      if (step === 1) view.cancelActivity = () => { ++attempt; draft.verified = false; view.busy = false; };
      await delay(260);
      if (request !== attempt || view.closing || app.dialog !== view) return;
      view.cancelActivity = null; view.busy = false;
      if (app.outcome === 'fail') {
        noiseOutcome(); $('.form-error',form).textContent = step === 1 ? '连接失败。可重试或上一步修改。' : '账户未保存，可重试。';
        $('#next-step').disabled = $('#prev-step').disabled = false; $('#next-step').textContent = '重试'; return;
      }
      if (step === 1) { draft.verified = true; draft.step++; paint(1); return; }
      if (!draft.verified) { draft.step = 1; paint(-1); return; }
      accounts.push({email:draft.email,label:draft.label,folders:[...draft.folders]}); accountDraft = null;
      await dismiss(); showAccounts(); announce('已添加邮箱账户 ' + draft.email);
    };
  }
  paint();
}
