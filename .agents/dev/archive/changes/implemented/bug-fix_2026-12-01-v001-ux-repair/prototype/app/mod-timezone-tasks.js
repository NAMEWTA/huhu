(() => {
  'use strict';
  const {
    $, $$, escapeHtml: esc, icon, button, iconButton, select, field, input, error, fieldError,
    dialog, popup, menuItem, bindMenus, bindActions, segment, toast,
  } = App;

  const systemZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const zoneOptions = ['Asia/Taipei', 'Asia/Shanghai', 'UTC', 'America/New_York', 'Europe/London', 'Asia/Tokyo'];
  const zones = () => Array.from(new Set([...zoneOptions, systemZone]));
  const demoNow = '2026-11-30T18:00:00Z';
  const dailyRecords = [
    { instant: '2026-11-30T16:30:00Z', name: '订阅续费', amount: 78 },
    { instant: '2026-12-01T16:30:00Z', name: '交通支出', amount: 126 },
  ];
  const taskStatuses = {
    progress: ['进行中', 'circle-half'],
    pending: ['未开始', 'circle-dash'],
    done: ['已完成', 'circle-check'],
  };

  let zone, drafts, sourceOverride, importFormat, books, activeBook, tasks, nextTaskId;
  function reset() {
    zone = 'Asia/Taipei';
    sourceOverride = '';
    importFormat = 'csv';
    drafts = {
      reminder: '2026-12-01T00:00',
      followup: '2026-12-01T14:00',
      time: '09:00',
      occurrence: '',
      followupOccurrence: '',
    };
    books = [
      { id: 'personal', name: '20261201 个人账本', currency: 'CNY', account: '银行卡', records: dailyRecords },
      { id: 'family', name: '家庭日常', currency: 'CNY', account: '现金', records: [] },
    ];
    activeBook = 'personal';
    nextTaskId = 6;
    tasks = [
      { id: 1, name: '123', status: 'progress', due: '2026-12-01', tags: '反馈' },
      { id: 2, name: '整理 v0.0.1 界面反馈', status: 'progress', tags: '工作台' },
      { id: 3, name: '复查 SSH 文件抽屉', status: 'pending', agent: true },
      { id: 4, name: '同步本周账目', status: 'pending', due: '2026-12-04' },
      { id: 5, name: '归档本周发布记录', status: 'done', readOnly: true },
    ];
  }

  const clockFormatters = new Map();
  function clock(instant, timeZone) {
    if (!clockFormatters.has(timeZone)) {
      clockFormatters.set(timeZone, new Intl.DateTimeFormat('en-CA', {
        timeZone, calendar: 'gregory', numberingSystem: 'latn',
        year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
        second: '2-digit', fractionalSecondDigits: 3, hourCycle: 'h23',
      }));
    }
    const part = Object.fromEntries(clockFormatters.get(timeZone).formatToParts(new Date(instant)).map(({ type, value }) => [type, value]));
    return `${part.year.padStart(4, '0')}-${part.month}-${part.day}T${part.hour}:${part.minute}:${part.second}.${part.fractionalSecond}`;
  }

  function wallTimeCandidates(wall, timeZone) {
    if (!wall) return [];
    if (globalThis.Temporal?.ZonedDateTime) {
      try {
        const local = Temporal.PlainDateTime.from(wall);
        const candidates = ['earlier', 'later'].map((disambiguation) =>
          Temporal.ZonedDateTime.from(`${wall}[${timeZone}]`, { disambiguation }));
        return Array.from(new Set(candidates.filter((point) => point.toPlainDateTime().equals(local))
          .map((point) => point.epochMilliseconds)));
      } catch (error) {
        if (error instanceof RangeError) return [];
        throw error;
      }
    }
    // 与 ledger.ts 的 matchingClockTimes 一样，用日界两侧偏移量找回相同墙钟读数。
    const nominal = Date.parse(wall + 'Z');
    if (!Number.isFinite(nominal)) return [];
    const target = new Date(nominal).toISOString().slice(0, -1);
    const day = 86_400_000;
    const offsets = new Set([nominal - day, nominal, nominal + day].map((point) =>
      Date.parse(clock(point, timeZone) + 'Z') - point));
    return [...offsets].map((offset) => nominal - offset).filter((point) => clock(point, timeZone) === target)
      .sort((a, b) => a - b);
  }

  function localSummary(wall) {
    const [date, time] = wall.split('T');
    const [year, month, day] = date.split('-');
    return `${year}年${Number(month)}月${Number(day)}日 ${time.slice(0, 5)}`;
  }

  function describeWallTime(wall, occurrence = '') {
    if (!wall) return { summary: '未设置', next: '选择日期与时间后预览' };
    const choices = wallTimeCandidates(wall, zone);
    const summary = `一次性 · ${localSummary(wall)}（${zone}）`;
    if (!choices.length) return { summary, next: '夏令时跳时，这个本地时间不存在。请选择其他时间。', notice: 'gap' };
    if (choices.length > 1 && !occurrence) return { summary, next: '夏令时重叠，这个本地时间出现两次。请选择使用哪一次。', notice: 'overlap' };
    const instant = occurrence === 'later' ? choices.at(-1) : choices[0];
    return { summary, next: `下次触发 · ${utcLabel(instant)}`, instant, notice: choices.length > 1 ? 'overlap' : undefined };
  }

  function utcLabel(instant) {
    return new Date(instant).toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
  }

  function nextDaily(time) {
    if (!time) return null;
    let day = new Date(clock(demoNow, zone).slice(0, 10) + 'T00:00Z');
    for (let offset = 0; offset <= 2; offset += 1) {
      const wall = day.toISOString().slice(0, 10) + 'T' + time;
      // 每日规则在重叠日只执行首个同名墙钟时间，跳时日则跳过。
      const next = wallTimeCandidates(wall, zone)[0];
      if (next > Date.parse(demoNow)) return { wall, next };
      day.setUTCDate(day.getUTCDate() + 1);
    }
    return null;
  }

  function setZone(value) {
    zone = value;
    drafts.occurrence = '';
    drafts.followupOccurrence = '';
    applyZone();
    toast(`全局时区已设为 ${zone}，规则预览与账本归集已重算`);
  }

  function wallPreview(view, name, wall, occurrence = '') {
    const preview = describeWallTime(wall, occurrence);
    $(`[data-summary="${name}"]`, view).textContent = preview.summary;
    const result = $(`[data-next="${name}"]`, view);
    result.textContent = preview.next;
    result.classList.toggle('time-warning', !!preview.notice && preview.instant === undefined);
    const option = $(`[data-overlap="${name}"]`, view);
    if (option) option.hidden = preview.notice !== 'overlap';
    return preview;
  }

  function applyZone() {
    const view = $('#timezone-page');
    if (!view) return;
    $('[name="global-zone"]', view).value = zone;
    $('[name="source-zone"]', view).value = sourceOverride || zone;
    $('[name="reminder"]', view).value = drafts.reminder;
    $('[name="occurrence"]', view).value = drafts.occurrence;
    wallPreview(view, 'reminder', drafts.reminder, drafts.occurrence);
    $('[name="followup-occurrence"]', view).value = drafts.followupOccurrence;
    wallPreview(view, 'followup', drafts.followup, drafts.followupOccurrence);
    const daily = nextDaily(drafts.time);
    $('[data-summary="rule"]', view).textContent = drafts.time ? `每天 ${drafts.time}（${zone}）` : '未设置';
    $('[data-next="rule"]', view).textContent = daily ? `下次触发 · ${localSummary(daily.wall)} · ${utcLabel(daily.next)}` : '请选择执行时间';
    const imported = wallTimeCandidates('2026-12-01T16:30', sourceOverride || zone)[0];
    $('[data-import-preview]', view).textContent = `来源样例 2026-12-01 16:30 → ${utcLabel(imported)}`;
    updateLedger();
  }

  function bookOptions() {
    return books.map((book) => [book.id, book.name]);
  }

  function updateLedger() {
    const rows = $('#ledger-records');
    if (!rows) return;
    const book = books.find(({ id }) => id === activeBook);
    const money = new Intl.NumberFormat('zh-CN', { style: 'currency', currency: book.currency });
    const totals = { '2026-11': 0, '2026-12': 0 };
    rows.innerHTML = book.records.map(({ instant, name, amount }) => {
      const day = clock(instant, zone).slice(0, 10);
      totals[day.slice(0, 7)] = (totals[day.slice(0, 7)] || 0) + amount;
      return `<tr><td>${name}</td><td><time datetime="${instant}" class="mono source-timestamp">${instant}</time></td>
        <td><time datetime="${day}">${day}</time></td><td>${money.format(amount)}</td></tr>`;
    }).join('') || '<tr><td colspan="4" class="muted">这个账本暂无流水</td></tr>';
    $('#ledger-months').innerHTML = Object.entries(totals).map(([month, amount]) =>
      `<div><dt>${month} 支出</dt><dd>${money.format(amount)}</dd></div>`).join('');
    $('#ledger-book-info').textContent = `${book.account} · ${book.currency} · ${zone}`;
  }

  function openBookDialog({ chrome = false } = {}) {
    dialog({
      title: '新建账本',
      chrome,
      body: `
        ${field('账本名称', input('name', 'autofocus required maxlength="80" aria-describedby="book-name-error"'))}
        ${error('book-name-error')}
        ${field('默认币种', select('currency', App.currencies, 'CNY'))}
        ${field('首个资金账户', input('account', 'required maxlength="80" placeholder="例如银行卡" aria-describedby="account-error"'))}
        ${error('account-error')}`,
      submit: '创建账本',
      onSubmit(values, form, node) {
        const name = values.get('name').trim();
        const account = values.get('account').trim();
        if (!name) return fieldError(form, 'name', '请输入账本名称。');
        if (!account) return fieldError(form, 'account', '请输入首个资金账户。');
        const id = `book-${books.length + 1}`;
        books.push({ id, name, account, currency: values.get('currency'), records: [] });
        activeBook = id;
        node.close('save');
        if (App.route === 'timezone') {
          renderLedgerToolbar();
          updateLedger();
          $('#ledger-create')?.focus({ preventScroll: true });
        } else {
          const showcase = $('[name="book-sample"]');
          if (showcase) {
            showcase.add(new Option(name, id));
            showcase.value = id;
          }
        }
        toast(`已创建账本「${name}」`);
      },
    });
  }

  function renderLedgerToolbar() {
    const bar = $('#ledger-toolbar');
    bar.innerHTML = `${field('选择账本', select('book', bookOptions(), activeBook))}
      ${button(icon('plus') + ' 新建账本', 'id="ledger-create" data-action="new-book"', 'compact')}`;
    $('[name="book"]', bar).onchange = (event) => {
      activeBook = event.target.value;
      updateLedger();
    };
  }

  function occurrencePicker(name, summary, value = '') {
    const options = [['', '选择执行时刻'], ['earlier', '较早一次'], ['later', '较晚一次']];
    return `<div data-overlap="${summary}" hidden>${field('夏令时重叠时使用', select(name, options, value))}</div>`;
  }

  function renderTimezone(workspace) {
    workspace.innerHTML = `<section class="page" id="timezone-page">
      <header class="page-head"><div><p class="breadcrumb-label">${icon('settings', 14)} 设置 <span>›</span> 日期与时间</p><h1>日期与时间</h1></div></header>
      <section class="surface" aria-labelledby="global-zone-title">
        <header class="surface-head inline"><span>${icon('globe')}</span><h2 id="global-zone-title">工作台全局时区</h2></header>
        <div class="surface-body stack time-settings">
          ${field('时区', select('global-zone', zones(), zone))}
          ${button('恢复系统时区', 'data-action="system-zone"')}
        </div>
      </section>
      <div class="card-grid">
        <section class="surface" aria-labelledby="task-schedule-title">
          <header class="surface-head inline">${icon('bell')}<h2 id="task-schedule-title">任务提醒与跟进</h2></header>
          <div class="surface-body stack">
            ${field('任务 123 · 提醒时间', input('reminder', 'type="datetime-local"'))}
            <p class="zone-summary" data-summary="reminder"></p>
            ${occurrencePicker('occurrence', 'reminder', drafts.occurrence)}
            <p class="schedule-next meta" data-next="reminder" role="status"></p>
            ${field('跟进时间', input('followup', `type="datetime-local" value="${drafts.followup}"`))}
            <p class="zone-summary" data-summary="followup"></p>
            ${occurrencePicker('followup-occurrence', 'followup', drafts.followupOccurrence)}
            <p class="schedule-next meta" data-next="followup"></p>
          </div>
        </section>
        <section class="surface" aria-labelledby="automation-title">
          <header class="surface-head inline">${icon('bolt')}<h2 id="automation-title">自动化规则</h2></header>
          <div class="surface-body stack">
            ${field('每日提醒 · 执行时间', input('rule-time', `type="time" value="${drafts.time}"`))}
            <p class="zone-summary" data-summary="rule"></p>
            <p class="schedule-next meta" data-next="rule"></p>
            <p class="meta">预览基准 · 2026-11-30 18:00 UTC</p>
          </div>
        </section>
      </div>
      <section class="surface" aria-labelledby="ledger-title">
        <header class="surface-head page-head"><h2 id="ledger-title">账本归集</h2><span class="meta" id="ledger-book-info"></span></header>
        <div class="surface-body stack">
          <div class="inline wrap ledger-toolbar" id="ledger-toolbar"></div>
          <table class="ledger-table">
            <thead><tr><th scope="col">流水</th><th scope="col">原始时间（UTC）</th><th scope="col">归集业务日</th><th scope="col">支出</th></tr></thead>
            <tbody id="ledger-records"></tbody>
          </table>
          <dl class="ledger-months" id="ledger-months"></dl>
        </div>
      </section>
      <section class="surface" aria-labelledby="import-title">
        <header class="surface-head inline">${icon('download')}<h2 id="import-title">外部数据导入</h2></header>
        <div class="surface-body stack">
          <div id="import-format">${segment('导入类型', [['csv', 'CSV'], ['homi', 'HomiBook']], importFormat, 'import-format')}</div>
          <div class="inline wrap">${field('导入数据来源时区', select('source-zone', zones(), sourceOverride || zone, 'aria-describedby="source-help"'))}
            ${button('跟随全局', 'data-action="follow-zone"', 'ghost')}</div>
          <p id="source-help" class="meta">仅用于解释外部无时区原始记录</p>
          <p class="mono" data-import-preview></p>
        </div>
      </section>
    </section>`;
    const view = $('#timezone-page', workspace);
    renderLedgerToolbar();
    applyZone();
    bindActions(view, {
      'system-zone': () => setZone(systemZone),
      'follow-zone': () => {
        sourceOverride = '';
        applyZone();
      },
      'new-book': () => openBookDialog(),
      'import-format': (control) => {
        importFormat = control.dataset.value;
        // 每种数据来源从全局设置预填。
        sourceOverride = '';
        $$('[data-action="import-format"]', view).forEach((item) =>
          item.setAttribute('aria-pressed', String(item === control)));
        applyZone();
      },
    });
    view.addEventListener('change', ({ target }) => {
      switch (target.name) {
        case 'global-zone': setZone(target.value); return;
        case 'source-zone': sourceOverride = target.value; break;
        case 'reminder': drafts.reminder = target.value; drafts.occurrence = ''; break;
        case 'followup': drafts.followup = target.value; drafts.followupOccurrence = ''; break;
        case 'rule-time': drafts.time = target.value; break;
        case 'occurrence': drafts.occurrence = target.value; break;
        case 'followup-occurrence': drafts.followupOccurrence = target.value; break;
        default: return;
      }
      applyZone();
    });
  }

  function setDstExample(kind) {
    zone = 'America/New_York';
    drafts.reminder = kind === 'gap' ? '2027-03-14T02:30' : '2026-11-01T01:30';
    drafts.occurrence = '';
    drafts.followupOccurrence = '';
    App.navigate('timezone', () => $('[name="reminder"]')?.focus());
  }

  function openTaskDialog({ chrome = false } = {}) {
    const node = dialog({
      title: '新建任务',
      wide: true,
      chrome,
      submit: '保存任务',
      body: `<div class="task-form">
        <div class="stack">
          <div>${field('任务名称', input('name', 'required autofocus maxlength="120" placeholder="这件事要完成什么？" aria-describedby="task-name-error"'))}
          ${error('task-name-error')}</div>
          ${field('任务内容 · Markdown', '<textarea class="hu-input" name="description" placeholder="任务内容"></textarea>')}
        </div>
        <div class="stack">
          ${field('截止日期', input('due', 'type="date"'))}
          <div class="card-grid">
            ${field('项目', input('project', 'placeholder="可选项目标签"'))}
            ${field('任务执行方式', select('type', App.taskKinds, 'personal'))}
          </div>
          ${field('标签', input('tags', 'placeholder="多个标签用逗号分隔"'))}
          ${field('提醒时间', input('reminder', 'type="datetime-local" aria-describedby="task-reminder-error"'))}
          ${error('task-reminder-error')}
          <p class="meta" data-summary="task-reminder">未设置提醒（${esc(zone)}）</p>
          ${occurrencePicker('occurrence', 'task-reminder')}
          <p class="meta" data-next="task-reminder" hidden></p>
        </div>
      </div>`,
      onSubmit(values, form, currentDialog) {
        const name = values.get('name').trim();
        if (!name) return fieldError(form, 'name', '请输入任务名称。');
        const reminder = values.get('reminder');
        const preview = describeWallTime(reminder, values.get('occurrence'));
        if (reminder && preview.instant === undefined) return fieldError(form, 'reminder', preview.next);
        const id = nextTaskId++;
        tasks.push({
          id, name, status: 'pending', due: values.get('due'), tags: values.get('tags').trim(),
          agent: values.get('type') === 'agent', description: values.get('description'), project: values.get('project'),
          reminder: preview.instant,
        });
        currentDialog.close('save');
        if (App.route === 'tasks') {
          renderTaskGroups();
          $(`[data-task="${id}"] [data-menu-trigger]`)?.focus();
        }
        toast(`已新建任务「${name}」`);
      },
    });
    node.addEventListener('change', ({ target }) => {
      if (!['reminder', 'occurrence'].includes(target.name)) return;
      const form = target.form;
      if (target.name === 'reminder') form.elements.occurrence.value = '';
      $('[data-next="task-reminder"]', node).hidden = !form.elements.reminder.value;
      wallPreview(node, 'task-reminder', form.elements.reminder.value, form.elements.occurrence.value);
    });
  }

  function taskStatusMenu(task) {
    const [label, glyph] = taskStatuses[task.status];
    const title = `${task.name} 的状态 · ${label}${task.readOnly ? '（只读）' : ''}`;
    if (task.readOnly) return iconButton(title, glyph, `disabled data-status="${task.status}"`);
    const entries = ['pending', 'progress', 'done'].map((status) => {
      const blocked = task.agent && task.status === 'pending' && status === 'progress';
      return menuItem(taskStatuses[status][0], 'task-status', {
        radio: true, checked: task.status === status, disabled: blocked,
        description: blocked ? '启动 Agent 后自动进入进行中' : '',
        attrs: `data-id="${task.id}" data-value="${status}"`,
      });
    }).join('');
    return popup(`task-status-${task.id}`, title,
      (attrs) => iconButton(title, glyph, `data-status="${task.status}" ${attrs}`),
      `<div role="group" aria-label="任务状态">${entries}</div>`, { align: 'start' });
  }

  function renderTaskGroups() {
    const list = $('#task-groups');
    list.innerHTML = Object.entries(taskStatuses).map(([status, [label]]) => {
      const group = tasks.filter((task) => task.status === status);
      return `<section class="surface task-group" aria-labelledby="group-${status}">
        <h2 id="group-${status}">${label} · ${group.length}</h2>
        <ul>${group.map((task) => `<li class="task-row" data-task="${task.id}">
          <div>${taskStatusMenu(task)}</div>
          <button class="tree-entry task-name ellipsis" type="button" data-action="task-detail" data-id="${task.id}" title="${esc(task.name)}"><span class="ellipsis">${esc(task.name)}</span></button>
          <span class="inline task-meta">
            ${task.due ? `<time class="meta" datetime="${esc(task.due)}">${icon('calendar', 13)} ${esc(task.due.slice(5).replace('-', '/'))}</time>` : ''}
            ${task.tags ? `<span class="badge ellipsis" title="${esc(task.tags)}">${esc(task.tags)}</span>` : ''}
            ${task.agent ? '<span class="badge">Agent 任务</span>' : ''}
            ${task.readOnly ? '<span class="badge">只读</span>' : ''}
          </span></li>`).join('') || '<li class="task-row meta">暂无任务</li>'}</ul>
      </section>`;
    }).join('');
    bindMenus(list);
  }

  function renderTasks(workspace) {
    workspace.innerHTML = `<section class="page" id="tasks-page">
      <header class="page-head"><div><p class="breadcrumb-label">${icon('check-square', 14)} 工作台 <span>›</span> 任务</p><h1>任务</h1></div>
        ${button(icon('plus') + ' 新建任务', 'data-action="new-task"', 'primary')}</header>
      <div class="task-groups" id="task-groups"></div>
    </section>`;
    renderTaskGroups();
    bindActions($('#tasks-page', workspace), {
      'new-task': () => openTaskDialog(),
      'task-status': (control) => {
        const task = tasks.find(({ id }) => id === Number(control.dataset.id));
        const status = control.dataset.value;
        if (task.status === status) return;
        task.status = status;
        renderTaskGroups();
        $(`[data-task="${task.id}"] [data-menu-trigger]`)?.focus();
        toast(`「${task.name}」已移至${taskStatuses[status][0]}`);
      },
      'task-detail': (control) => {
        const task = tasks.find(({ id }) => id === Number(control.dataset.id));
        dialog({ title: task.name, body: `<p>${taskStatuses[task.status][0]}${task.readOnly ? ' · 只读' : ''}</p>
          ${task.description ? `<p class="wrap">${esc(task.description)}</p>` : ''}
          ${task.project ? `<p>项目 · ${esc(task.project)}</p>` : ''}
          ${task.due ? `<p>截止日期 · ${esc(task.due)}</p>` : ''}
          ${task.tags ? `<p>标签 · ${esc(task.tags)}</p>` : ''}
          ${task.reminder !== undefined ? `<p>一次性提醒 · ${localSummary(clock(task.reminder, zone))}（${esc(zone)}）</p>` : ''}` });
      },
    });
  }

  reset();
  App.modules.timezone = { render: renderTimezone, reset, setDstExample };
  App.modules.tasks = { render: renderTasks };
  Object.assign(App, { bookOptions, openBookDialog, openTaskDialog });
})();
