(() => {
  'use strict';
  const { $, button, field, icon, select, bindActions } = App;
  const taskKinds = [['personal', '个人待办'], ['agent', 'Agent 任务']];
  const currencies = ['CNY', 'USD', 'EUR', 'JPY'];

  function renderChrome(workspace) {
    workspace.innerHTML = `<section class="page" id="chrome-page">
      <header class="page-head">
        <div><p class="breadcrumb-label">${icon('panel-left', 14)} 工作台 <span>›</span> 桌面界面</p><h1>桌面窗控与选择框</h1></div>
        <div class="inline wrap chrome-actions">
          ${button(icon('wallet') + ' 打开新建账本模态框', 'data-action="new-book"')}
          ${button(icon('plus') + ' 打开新建任务模态框', 'data-action="new-task"', 'primary')}
        </div>
      </header>
      <section class="surface" aria-labelledby="select-title">
        <header class="surface-head"><h2 id="select-title">选择框</h2></header>
        <div class="surface-body select-grid" id="select-showcase">
          ${field('任务执行方式', select('task-kind-sample', taskKinds, 'personal'))}
          ${field('账本页头', select('book-sample', [['', '选择账本'], ...App.bookOptions()], ''))}
          ${field('默认币种', select('currency-sample', currencies, 'CNY'))}
          ${field('紧凑密度（30 px）', select('compact-sample', [['daily', '每天 09:00'], ['once', '一次性提醒']], 'daily', 'data-density="compact"'))}
          ${field('窄宽与中英文混排', select('narrow-sample', [['long', '20261201 年末项目账本 · Personal Ledger'], ['short', '家庭日常 Home']], 'long', 'title="20261201 年末项目账本 · Personal Ledger"'), 'select-narrow')}
          ${field('禁用态', select('disabled-sample', [['read-only', '只读账本']], 'read-only', 'disabled'))}
          ${field('聚焦态', select('focus-sample', taskKinds, 'agent'), 'focus-preview')}
        </div>
      </section>
    </section>`;
    bindActions($('#chrome-page', workspace), {
      'new-book': () => App.openBookDialog({ chrome: true }),
      'new-task': () => App.openTaskDialog({ chrome: true }),
    });
    $('select[name="narrow-sample"]', workspace).onchange = (event) => {
      event.target.title = event.target.selectedOptions[0].text;
    };
  }

  Object.assign(App, { taskKinds, currencies });
  App.modules.chrome = { render: renderChrome };
})();
