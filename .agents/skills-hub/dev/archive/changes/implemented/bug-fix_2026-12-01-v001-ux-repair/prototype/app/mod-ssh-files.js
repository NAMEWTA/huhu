(() => {
  'use strict';
  const {
    $, $$, escapeHtml: esc, normalizePath: normalize, icon, button, iconButton, input, field, dialog, error, fieldError,
    popup, menuItem, bindMenus, bindToolbars, bindActions, toast,
  } = App;
  const project = '/home/wta/projects/huhu';
  const home = '/home/wta';
  const newer = '2026-12-01 15:23';
  const recent = '2026-11-30 10:46';
  const parent = (path) => path.slice(0, path.lastIndexOf('/')) || '/';
  const basename = (path) => path.slice(path.lastIndexOf('/') + 1) || '/';
  const join = (directory, name) => (directory === '/' ? '' : directory) + '/' + name;
  const isUnder = (path, directory) => path.startsWith(directory === '/' ? '/' : directory + '/');

  function entry(path, kind, size = 0, extra = {}) {
    return { path, kind, size, edited: newer, ...extra };
  }

  function seed() {
    const folders = ['/home', home, home + '/projects', project, home + '/downloads', '/opt', '/tmp',
      ...['.git', 'apps', 'packages', 'plugins', 'docs', 'scripts', 'tests', 'temp', 'packages/ui', 'packages/ui/src',
        'packages/ui/src/styles', 'plugins/ssh', 'plugins/ssh/src'].map((path) => join(project, path))];
    return [
      ...folders.map((path) => entry(path, 'folder', 0, { edited: recent })),
      ...[
        ['.env', 169], ['.git/config', 172], ['AGENTS.md', 9584], ['README.md', 11600], ['package.json', 3840],
        ['pnpm-lock.yaml', 272685], ['pnpm-workspace.yaml', 324], ['scripts/verify.sh', 712], ['docs/ssh.md', 1260],
        ['packages/ui/src/styles/themes.generated.css', 38292], ['plugins/ssh/src/README.md', 490],
      ].map(([path, size]) => entry(join(project, path), 'file', size)),
      entry(join(project, 'latest'), 'link', 0, { target: join(project, 'docs') }),
      entry(join(project, 'workbench.zip'), 'zip', 4600, { contents: [entry('/SSH 记录.txt', 'file', 230)] }),
    ];
  }

  const sshFiles = {
    reset() {
      this.entries = seed();
      this.cwd = project;
      this.history = [project];
      this.cursor = 0;
      this.selected = new Set();
      this.bookmarks = new Set([project]);
      this.hidden = false;
      this.follow = false;
      this.backend = 'sftp';
      this.searching = false;
      this.query = '';
      this.address = false;
    },
    directory(path) {
      return path === '/' || this.entries.some((item) => item.path === path && item.kind === 'folder');
    },
    navigate(path, { remember = true, terminal = false } = {}) {
      const next = normalize(path, this.cwd);
      if (!this.directory(next)) return false;
      if (next !== this.cwd) {
        if (remember) {
          this.history = this.history.slice(0, this.cursor + 1);
          this.history.push(next);
          this.cursor += 1;
        }
        this.cwd = next;
        this.selected.clear();
        this.searching = false;
        this.query = '';
      }
      this.address = false;
      if (this.follow && !terminal) App.ssh.followDirectory(next);
      return true;
    },
  };

  function visibleEntries() {
    const term = sshFiles.query.trim().toLocaleLowerCase();
    return sshFiles.entries.filter((item) => {
      const relative = item.path.slice(sshFiles.cwd === '/' ? 1 : sshFiles.cwd.length + 1);
      if (!isUnder(item.path, sshFiles.cwd) || (!sshFiles.hidden && relative.split('/').some((part) => part.startsWith('.')))) return false;
      return term ? basename(item.path).toLocaleLowerCase().includes(term) : parent(item.path) === sshFiles.cwd;
    }).sort((left, right) => Number(right.kind === 'folder') - Number(left.kind === 'folder') ||
      basename(left.path).localeCompare(basename(right.path), 'zh-CN'));
  }

  function renderBreadcrumbs() {
    const crumbs = sshFiles.cwd.split('/').filter(Boolean).map((part, index, parts) => [
      '/' + parts.slice(0, index + 1).join('/'), part,
    ]);
    crumbs.unshift(['/', '/']);
    const crumbButton = ([path, name]) =>
      `<button type="button" class="crumb ellipsis" data-action="file-directory" data-path="${esc(path)}" title="${esc(path)}" ${path === sshFiles.cwd ? 'aria-current="location"' : ''}>${esc(name)}</button>`;
    const middle = popup('ssh-crumbs', '折叠的目录', (attrs) => iconButton('上级目录路径', 'more-v', attrs),
      crumbs.slice(2, -2).map(([path, name]) => menuItem(name, 'file-directory', { attrs: `data-path="${esc(path)}"` })).join(''), { align: 'start' });
    const display = crumbs.length <= 5 ? crumbs.map(crumbButton) :
      [...crumbs.slice(0, 2).map(crumbButton), `<span>${middle}</span>`, ...crumbs.slice(-2).map(crumbButton)];
    return `<nav class="ssh-crumbs" aria-label="远端路径">
      ${display.join('<span class="crumb-separator" aria-hidden="true">·</span>')}
      <button type="button" class="crumb-fill" data-action="edit-address" aria-label="编辑路径" tabindex="-1"></button>
    </nav>`;
  }

  function renderAddress() {
    return `<div class="ssh-address inline">
      <div class="inline ssh-history" role="group" aria-label="目录导航">
        ${iconButton('后退', 'arrow-left', `data-action="file-back" ${sshFiles.cursor === 0 ? 'disabled' : ''}`)}
        ${iconButton('前进', 'arrow-right', `data-action="file-forward" ${sshFiles.cursor >= sshFiles.history.length - 1 ? 'disabled' : ''}`)}
        ${iconButton('上级', 'arrow-up', `data-action="file-directory" data-path="${esc(parent(sshFiles.cwd))}" ${sshFiles.cwd === '/' ? 'disabled' : ''}`)}
      </div>
      ${sshFiles.address
        ? `<form class="ssh-address-edit" data-address-form>${input('address', `value="${esc(sshFiles.cwd)}" aria-label="远端目录路径" spellcheck="false"`)}${iconButton('取消编辑路径', 'x', 'data-action="cancel-address"')}</form>`
        : renderBreadcrumbs() + iconButton('编辑路径', 'edit', 'data-action="edit-address"')}
      ${iconButton('刷新目录', 'refresh', 'data-action="file-refresh"')}
    </div>`;
  }

  function renderFileTools() {
    const bookmarks = [...sshFiles.bookmarks];
    const bookmarkMenu = popup('ssh-bookmarks', '书签', (attrs) => iconButton('书签', 'star', attrs),
      menuItem(bookmarks.includes(sshFiles.cwd) ? '删除当前目录书签' : '添加当前目录书签', 'bookmark-toggle') +
      (bookmarks.length ? '<hr>' + bookmarks.map((path) => menuItem(path, 'file-directory', { attrs: `data-path="${esc(path)}"` })).join('') : ''));
    const moreMenu = popup('ssh-files-more', '更多文件操作', (attrs) => iconButton('更多', 'more-v', attrs),
      menuItem('新建文件', 'new-file') +
      menuItem('新建符号链接', 'new-link') +
      menuItem('回到登录目录', 'file-directory', { attrs: `data-path="${home}"` }) +
      '<hr>' +
      menuItem('显示隐藏文件', 'show-hidden', { checked: sshFiles.hidden }) +
      menuItem('终端与目录跟随', 'follow-terminal', { checked: sshFiles.follow }) +
      '<hr>' +
      menuItem('远端 ZIP 归档…', 'archive-tools') +
      menuItem('文件后端与权限…', 'file-backend') +
      (App.ssh.view() === 'files' ? '' : menuItem('在新页签打开独立文件视图', 'standalone-files')));
    return `<div class="ssh-file-tools inline" role="toolbar" aria-label="远端文件操作" focusgroup="toolbar wrap" aria-controls="ssh-file-list">
      <div class="inline" role="group" aria-label="写入">
        ${iconButton('上传', 'upload', 'data-action="upload"')}
        ${iconButton('新建文件夹', 'folder', 'data-action="new-folder"')}
      </div>
      <span class="toolbar-divider" role="separator" aria-orientation="vertical"></span>
      <div class="inline" role="group" aria-label="查找与收藏">
        ${iconButton('搜索', 'search', `data-action="file-search" aria-pressed="${sshFiles.searching}"`)}
        ${bookmarkMenu}
      </div>
      <span class="toolbar-divider" role="separator" aria-orientation="vertical"></span>
      ${moreMenu}
      <span class="ssh-file-backend meta" title="当前文件后端">${sshFiles.backend === 'sftp' ? 'SFTP' : '桌面 sudo'}</span>
    </div>`;
  }

  function formatSize(size) {
    if (size < 1024) return `${size} B`;
    return `${(size / 1024).toFixed(size < 10240 ? 1 : 0)} KB`;
  }

  function renderRowMenu(item, index) {
    const args = { attrs: `data-path="${esc(item.path)}"` };
    return popup(`ssh-file-row-${index}`, `${basename(item.path)} 的操作`, (attrs) =>
      iconButton(`操作 ${basename(item.path)}`, 'more-v', attrs),
      menuItem('重命名', 'file-rename', args) + menuItem('属性', 'file-properties', args) + '<hr>' + menuItem('删除', 'file-delete', args));
  }

  function renderFileRows(panel) {
    const items = visibleEntries();
    const tableBody = $('#ssh-file-rows', panel);
    tableBody.innerHTML = items.map((item, index) => {
      const name = basename(item.path);
      const picked = sshFiles.selected.has(item.path);
      const iconName = item.kind === 'zip' ? 'archive' : item.kind;
      return `<tr class="ssh-file-row" ${picked ? 'data-picked' : ''}>
        <td><input type="checkbox" aria-label="选择 ${esc(name)}" data-file-pick="${esc(item.path)}" ${picked ? 'checked' : ''}></td>
        <td><button class="ssh-file-label ellipsis" type="button" data-action="file-open" data-path="${esc(item.path)}" title="${esc(item.path)}">
          ${icon(iconName, 15)}<span class="ellipsis">${esc(name)}</span></button>
          ${sshFiles.query ? `<small class="meta search-parent ellipsis" title="${esc(parent(item.path))}">${esc(parent(item.path))}</small>` : ''}</td>
        <td class="ssh-file-size">${item.kind === 'folder' ? '—' : formatSize(item.size)}</td>
        <td class="ssh-file-time"><time datetime="${item.edited.replace(' ', 'T')}">${item.edited.slice(5)}</time></td>
        <td class="ssh-file-row-actions">${renderRowMenu(item, index)}</td>
      </tr>`;
    }).join('') || '<tr><td colspan="5" class="muted">没有符合条件的文件</td></tr>';
    const pickAll = $('[data-pick-all]', panel);
    const picked = items.filter(({ path }) => sshFiles.selected.has(path)).length;
    pickAll.disabled = !items.length;
    pickAll.checked = !!items.length && picked === items.length;
    pickAll.indeterminate = picked > 0 && picked < items.length;
    bindMenus(tableBody);
    renderBatchTools(panel);
  }

  function renderBatchTools(panel) {
    const toolbar = $('[data-batch-tools]', panel);
    toolbar.hidden = !sshFiles.selected.size;
    if (toolbar.hidden) {
      toolbar.replaceChildren();
      return;
    }
    const focusedAction = toolbar.contains(document.activeElement) ? document.activeElement.dataset.action : '';
    toolbar.innerHTML = `<span class="meta">已选 ${sshFiles.selected.size} 项</span>
      <div class="inline" role="group" aria-label="批量操作">
        ${button(icon('download', 14) + ' 下载', 'data-action="batch-download"', 'compact ghost')}
        ${button(icon('archive', 14) + ' 归档', 'data-action="batch-archive"', 'compact ghost')}
        ${button(icon('trash', 14) + ' 删除', 'data-action="batch-delete"', 'compact ghost danger')}
      </div>${iconButton('清除选择', 'x', 'data-action="batch-clear"')}`;
    delete toolbar.dataset.toolbarBound;
    bindToolbars(panel);
    if (focusedAction) $(`[data-action="${focusedAction}"]`, toolbar)?.focus();
  }

  function filesPanelHtml() {
    return `<section class="ssh-files" id="ssh-files-panel" aria-label="远端文件">
      ${renderAddress()}
      ${renderFileTools()}
      <div id="ssh-file-list" class="ssh-file-list">
        ${sshFiles.searching ? `<search class="ssh-search inline">${icon('search', 14)}
          ${input('file-query', `type="search" value="${esc(sshFiles.query)}" aria-label="递归搜索文件名" placeholder="递归搜索文件名"`)}
          ${iconButton('取消搜索', 'x', 'data-action="cancel-search"')}</search>` : ''}
        <div data-batch-tools class="ssh-batch inline" role="toolbar" aria-label="已选文件" focusgroup="toolbar wrap" hidden></div>
        <div class="ssh-file-scroll">
          <table class="ssh-file-table" aria-label="目录项">
            <colgroup><col class="file-col-check"><col><col class="file-col-size"><col class="file-col-time"><col class="file-col-menu"></colgroup>
            <thead><tr><th scope="col"><input type="checkbox" data-pick-all aria-label="选择全部可见文件"></th>
              <th scope="col">名称</th><th scope="col">大小</th><th scope="col">修改时间</th><th scope="col"><span class="sr-only">操作</span></th></tr></thead>
            <tbody id="ssh-file-rows"></tbody>
          </table>
        </div>
      </div>
      <input type="file" data-upload multiple hidden>
    </section>`;
  }

  function openPath(path) {
    if (!sshFiles.navigate(path)) {
      toast(`无法打开目录「${path}」`);
      return false;
    }
    App.ssh.renderPanel('edit-address');
    return true;
  }

  function editName({ title, original = '', link = false, directory = sshFiles.cwd, apply }) {
    dialog({
      title,
      submit: original ? '保存' : '创建',
      body: `${field('名称', input('filename', `value="${esc(original)}" autofocus required aria-describedby="filename-error"`))}
        ${error('filename-error')}
        ${link ? field('目标路径', input('target', 'required placeholder="/home/wta/projects/huhu/docs" aria-describedby="target-error"')) + error('target-error') : ''}`,
      onSubmit(values, form, node) {
        const name = values.get('filename').trim();
        const path = join(directory, name);
        if (!name || name.includes('/') || name === '.' || name === '..') return fieldError(form, 'filename', '请输入单个文件或文件夹名称。');
        if (name !== original && sshFiles.entries.some((item) => item.path === path)) return fieldError(form, 'filename', '这个名称已存在。');
        const target = values.get('target')?.trim();
        if (link && !target) return fieldError(form, 'target', '请输入目标路径。');
        apply(path, target);
        node.close('save');
        App.ssh.renderPanel('edit-address');
        toast(original ? `已重命名为「${name}」` : `已创建「${name}」`);
      },
    });
  }

  function addEntry(kind, title) {
    editName({ title, link: kind === 'link',
      apply: (path, target) => sshFiles.entries.push(entry(path, kind, 0, { target })),
    });
  }

  function rename(item) {
    const old = item.path;
    editName({
      title: '重命名',
      original: basename(old),
      directory: parent(old),
      apply(newPath) {
        const replacePath = (path) => path === old || isUnder(path, old) ? newPath + path.slice(old.length) : path;
        sshFiles.entries.forEach((candidate) => { candidate.path = replacePath(candidate.path); });
        sshFiles.bookmarks = new Set([...sshFiles.bookmarks].map(replacePath));
        sshFiles.selected = new Set([...sshFiles.selected].map(replacePath));
        sshFiles.history = sshFiles.history.map(replacePath);
      },
    });
  }

  function confirmDelete(paths) {
    if (!paths.length) return;
    dialog({
      title: `删除 ${paths.length} 项？`, submit: '删除', danger: true,
      body: `<ul class="file-confirm-list">${paths.map((path) => `<li>${esc(path)}</li>`).join('')}</ul>`,
      onSubmit(_values, _form, node) {
        const removed = sshFiles.entries.filter((item) => paths.some((path) => item.path === path || isUnder(item.path, path)));
        sshFiles.entries = sshFiles.entries.filter((item) => !removed.includes(item));
        const removedPaths = new Set(removed.map(({ path }) => path));
        sshFiles.selected = new Set([...sshFiles.selected].filter((path) => !removedPaths.has(path)));
        const removedBookmarks = [...sshFiles.bookmarks].filter((path) => removedPaths.has(path));
        removedBookmarks.forEach((path) => sshFiles.bookmarks.delete(path));
        node.close('save');
        App.ssh.renderPanel('edit-address');
        toast(`已删除 ${paths.length} 项`, {
          label: '撤销',
          run() {
            const existing = new Set(sshFiles.entries.map(({ path }) => path));
            const restored = removed.filter(({ path }) => !existing.has(path));
            sshFiles.entries.push(...restored);
            removedBookmarks.forEach((path) => {
              if (sshFiles.directory(path)) sshFiles.bookmarks.add(path);
            });
            App.ssh.renderPanel('edit-address');
            toast(restored.length === removed.length ? '已撤销删除' : '已恢复可用项目，同名项目保持当前版本');
          },
        });
      },
    });
  }

  function fileProperties(item) {
    const type = { folder: '文件夹', file: '文件', link: '符号链接', zip: 'ZIP 归档' };
    dialog({ title: basename(item.path), body: `<dl class="ssh-properties">
      <div><dt>位置</dt><dd class="mono">${esc(item.path)}</dd></div>
      <div><dt>类型</dt><dd>${type[item.kind]}</dd></div>
      <div><dt>大小</dt><dd>${item.kind === 'folder' ? '—' : formatSize(item.size)}</dd></div>
      <div><dt>修改时间</dt><dd>${item.edited}</dd></div>
      <div><dt>权限</dt><dd>${item.kind === 'folder' ? 'drwxr-xr-x' : '-rw-r--r--'}</dd></div>
      ${item.target ? `<div><dt>链接目标</dt><dd class="mono">${esc(item.target)}</dd></div>` : ''}
    </dl>` });
  }

  function archiveDialog(selected = []) {
    const directory = sshFiles.cwd;
    const archiveList = sshFiles.entries.filter((item) => item.kind === 'zip' && parent(item.path) === directory);
    const title = selected.length ? `归档所选 ${selected.length} 项` : '远端 ZIP 归档';
    const node = dialog({
      title,
      submit: '创建归档',
      body: `${field('归档文件名', input('archive', 'value="huhu-backup.zip" required autofocus aria-describedby="archive-error"'))}
        ${error('archive-error')}
        <p class="meta">${selected.length ? '归档内容为当前选中的文件和目录。' : '归档当前目录及其内容。'}</p>
        <section class="stack"><h2>当前目录归档</h2>
        ${archiveList.map((item, index) => `<div class="inline spread archive-row">
          <span class="inline ellipsis">${icon('archive', 14)}<span class="ellipsis">${esc(basename(item.path))}</span></span>
          ${button('列出内容', `data-action="archive-list" data-index="${index}"`, 'ghost compact')}
          ${button('解压…', `data-action="archive-extract" data-index="${index}"`, 'compact')}</div>`).join('') || '<p class="meta">目前没有 ZIP 文件。</p>'}
        <div data-archive-contents class="stack" hidden></div></section>`,
      onSubmit(values, form, currentDialog) {
        let name = values.get('archive').trim();
        if (!name || name.includes('/') || ['.', '..'].includes(name)) return fieldError(form, 'archive', '请输入有效的归档文件名。');
        if (!name.toLowerCase().endsWith('.zip')) name += '.zip';
        const path = join(directory, name);
        if (sshFiles.entries.some((item) => item.path === path)) return fieldError(form, 'archive', '同名归档已存在。');
        const contents = sshFiles.entries.filter((item) => selected.length
          ? selected.some((chosen) => item.path === chosen || isUnder(item.path, chosen))
          : isUnder(item.path, directory))
          .map((item) => ({ ...item, path: '/' + item.path.slice(directory === '/' ? 1 : directory.length + 1) }));
        sshFiles.entries.push(entry(path, 'zip', contents.reduce((total, item) => total + item.size, 0), { contents }));
        sshFiles.selected.clear();
        currentDialog.close('save');
        App.ssh.renderPanel('edit-address');
        toast(`已创建归档「${name}」`);
      },
    });
    const choose = (control) => archiveList[Number(control.dataset.index)];
    bindActions(node, {
      'archive-list': (control) => {
        const archive = choose(control);
        const contents = $('[data-archive-contents]', node);
        contents.hidden = false;
        contents.innerHTML = `<p>${esc(basename(archive.path))} · ${archive.contents.length} 项</p>
          <ul class="file-confirm-list">${archive.contents.map(({ path }) => `<li>${esc(path.slice(1))}</li>`).join('')}</ul>`;
      },
      'archive-extract': (control) => {
        const archive = choose(control);
        dialog({
          title: '解压归档？', submit: '确认解压',
          body: `<p>将 ${esc(basename(archive.path))} 解压到当前目录下的同名文件夹。</p>`,
          onSubmit(_values, _form, confirm) {
            const stem = basename(archive.path).slice(0, -4) || '归档';
            let path = join(directory, stem);
            let copy = 2;
            while (sshFiles.entries.some((item) => item.path === path)) path = join(directory, `${stem}-${copy++}`);
            const restored = new Map(archive.contents.map((item) => [path + item.path, { ...item, path: path + item.path }]));
            restored.set(path, entry(path, 'folder'));
            for (const item of restored.values()) {
              let directory = parent(item.path);
              while (isUnder(directory, path) && !restored.has(directory)) {
                restored.set(directory, entry(directory, 'folder'));
                directory = parent(directory);
              }
            }
            sshFiles.entries.push(...restored.values());
            confirm.close('save');
            node.close('save');
            App.ssh.renderPanel('edit-address');
            toast(`已解压到「${basename(path)}」`);
          },
        });
      },
    });
  }

  function backendDialog() {
    dialog({
      title: '文件后端与权限', submit: '应用',
      body: `<fieldset class="ssh-fieldset stack"><legend>文件后端</legend>
        <label class="checkline"><input name="backend" type="radio" value="sftp" ${sshFiles.backend === 'sftp' ? 'checked autofocus' : ''}>SFTP · 使用当前 SSH 用户</label>
        <label class="checkline"><input name="backend" type="radio" value="sudo" ${sshFiles.backend === 'sudo' ? 'checked autofocus' : ''}>桌面 sudo · 使用提权文件会话</label>
      </fieldset>`,
      onSubmit(values, _form, node) {
        sshFiles.backend = values.get('backend');
        node.close('save');
        App.ssh.renderPanel('edit-address');
        toast(sshFiles.backend === 'sftp' ? '已切换到 SFTP' : '已切换到桌面 sudo');
      },
    });
  }

  function bindFilesPanel(panel) {
    const render = (focus) => App.ssh.renderPanel(focus);
    renderFileRows(panel);
    bindMenus(panel);
    bindToolbars(panel);
    bindActions(panel, {
      'file-directory': (control) => openPath(control.dataset.path),
      'file-back': () => {
        const next = sshFiles.cursor - 1;
        if (sshFiles.navigate(sshFiles.history[next], { remember: false })) sshFiles.cursor = next;
        else toast('历史目录已不存在');
        render('file-back');
      },
      'file-forward': () => {
        const next = sshFiles.cursor + 1;
        if (sshFiles.navigate(sshFiles.history[next], { remember: false })) sshFiles.cursor = next;
        else toast('历史目录已不存在');
        render('file-forward');
      },
      'edit-address': () => { sshFiles.address = true; render('[name="address"]'); },
      'cancel-address': () => { sshFiles.address = false; render('edit-address'); },
      'file-refresh': () => { renderFileRows(panel); toast('目录已刷新'); },
      'file-search': () => {
        sshFiles.searching = !sshFiles.searching;
        sshFiles.query = '';
        render(sshFiles.searching ? '[name="file-query"]' : 'file-search');
      },
      'cancel-search': () => { sshFiles.searching = false; sshFiles.query = ''; render('file-search'); },
      'bookmark-toggle': () => {
        const exists = sshFiles.bookmarks.has(sshFiles.cwd);
        if (exists) sshFiles.bookmarks.delete(sshFiles.cwd);
        else sshFiles.bookmarks.add(sshFiles.cwd);
        render('#ssh-bookmarks-trigger');
        toast(exists ? '已删除当前目录书签' : '已收藏当前目录');
      },
      'show-hidden': (control) => {
        sshFiles.hidden = !sshFiles.hidden;
        control.setAttribute('aria-checked', String(sshFiles.hidden));
        if (!sshFiles.hidden) {
          const visible = new Set(visibleEntries().map(({ path }) => path));
          sshFiles.selected = new Set([...sshFiles.selected].filter((path) => visible.has(path)));
        }
        renderFileRows(panel);
        toast(sshFiles.hidden ? '已显示隐藏文件' : '已收起隐藏文件');
      },
      'follow-terminal': (control) => {
        sshFiles.follow = !sshFiles.follow;
        control.setAttribute('aria-checked', String(sshFiles.follow));
        if (sshFiles.follow) App.ssh.followDirectory(sshFiles.cwd);
        toast(sshFiles.follow ? '终端与文件目录已联动' : '已暂停目录联动');
      },
      'archive-tools': () => archiveDialog(),
      'file-backend': backendDialog,
      'standalone-files': () => App.ssh.setView('files'),
      'new-folder': () => addEntry('folder', '新建文件夹'),
      'new-file': () => addEntry('file', '新建文件'),
      'new-link': () => addEntry('link', '新建符号链接'),
      'file-open': (control) => {
        const item = sshFiles.entries.find(({ path }) => path === control.dataset.path);
        if (item.kind === 'folder') openPath(item.path);
        else if (item.kind === 'link' && sshFiles.directory(normalize(item.target, parent(item.path)))) openPath(normalize(item.target, parent(item.path)));
        else fileProperties(item);
      },
      'file-rename': (control) => rename(sshFiles.entries.find(({ path }) => path === control.dataset.path)),
      'file-properties': (control) => fileProperties(sshFiles.entries.find(({ path }) => path === control.dataset.path)),
      'file-delete': (control) => confirmDelete([control.dataset.path]),
      'batch-delete': () => confirmDelete([...sshFiles.selected]),
      'batch-archive': () => archiveDialog([...sshFiles.selected]),
      'batch-download': () => {
        const picked = sshFiles.entries.filter(({ path }) => sshFiles.selected.has(path));
        picked.forEach((item) => App.ssh.addTransfer(basename(item.path), '下载'));
        sshFiles.selected.clear();
        render('file-search');
        toast(`已将 ${picked.length} 项加入传输中心`);
      },
      'batch-clear': () => {
        sshFiles.selected.clear();
        renderFileRows(panel);
        $('[data-pick-all]', panel).focus();
      },
      upload: () => $('[data-upload]', panel).click(),
    });
    panel.addEventListener('submit', (event) => {
      if (!event.target.matches('[data-address-form]')) return;
      event.preventDefault();
      const address = event.target.elements.address;
      if (!address.value.trim() || !openPath(address.value.trim())) {
        address.setAttribute('aria-invalid', 'true');
        address.focus();
      }
    });
    panel.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      if (event.target.name === 'address') {
        sshFiles.address = false;
        render('edit-address');
      } else if (event.target.name === 'file-query') {
        sshFiles.searching = false;
        sshFiles.query = '';
        render('file-search');
      }
    });
    panel.addEventListener('input', ({ target }) => {
      if (target.name === 'file-query') {
        sshFiles.query = target.value;
        renderFileRows(panel);
      } else if (target.name === 'address') {
        target.removeAttribute('aria-invalid');
      }
    });
    panel.addEventListener('change', ({ target }) => {
      if (target.hasAttribute('data-file-pick')) {
        const path = target.dataset.filePick;
        if (target.checked) sshFiles.selected.add(path);
        else sshFiles.selected.delete(path);
        target.closest('tr').toggleAttribute('data-picked', target.checked);
        const all = $$('[data-file-pick]', panel);
        const picked = all.filter((item) => item.checked).length;
        const pickAll = $('[data-pick-all]', panel);
        pickAll.checked = picked === all.length;
        pickAll.indeterminate = picked > 0 && picked < all.length;
        renderBatchTools(panel);
      } else if (target.hasAttribute('data-pick-all')) {
        visibleEntries().forEach(({ path }) => target.checked ? sshFiles.selected.add(path) : sshFiles.selected.delete(path));
        renderFileRows(panel);
      } else if (target.hasAttribute('data-upload')) {
        const directory = sshFiles.cwd;
        for (const file of target.files) {
          App.ssh.addTransfer(file.name, '上传', () => {
            const path = join(directory, file.name);
            if (!sshFiles.directory(directory) || sshFiles.entries.some((item) => item.path === path)) return '目标文件已存在或目录不可用';
            sshFiles.entries.push(entry(path, 'file', file.size));
            return '';
          });
        }
        if (target.files.length) toast(`已将 ${target.files.length} 个文件加入传输中心`);
        target.value = '';
      }
    });
  }

  sshFiles.reset();
  Object.assign(sshFiles, {
    project, home, normalize, render: filesPanelHtml, bind: bindFilesPanel,
    ls(path) {
      return this.entries.filter((item) => parent(item.path) === path && !basename(item.path).startsWith('.'))
        .map((item) => basename(item.path) + (item.kind === 'folder' ? '/' : ''));
    },
    updateRows() {
      const panel = $('#ssh-files-panel');
      if (!panel) return;
      const focused = document.activeElement;
      const rowFocus = $('#ssh-file-rows', panel).contains(focused);
      const path = focused?.dataset.filePick || focused?.dataset.path || focused?.closest('tr')?.querySelector('[data-file-pick]')?.dataset.filePick;
      renderFileRows(panel);
      if (rowFocus && path) $$('[data-file-pick]', panel).find((item) => item.dataset.filePick === path)?.focus();
    },
  });
  App.sshFiles = sshFiles;
})();
