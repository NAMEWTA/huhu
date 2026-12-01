(() => {
  'use strict';

  // 图标沿用上一轮工作台原型的 24 栅格描边。
  const paths = {
    'check': '<path d="M20 6 9 17l-5-5"/>',
    'x': '<path d="M18 6 6 18M6 6l12 12"/>',
    'plus': '<path d="M12 5v14M5 12h14"/>',
    'minus': '<path d="M5 12h14"/>',
    'search': '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    'chevron-down': '<path d="m6 9 6 6 6-6"/>',
    'chevron-right': '<path d="m9 18 6-6-6-6"/>',
    'calendar': '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    'clock': '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    'trash': '<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v5M14 11v5"/>',
    'edit': '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
    'folder': '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/>',
    'folder-open': '<path d="M3 8V6a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v2"/><path d="M3 10h18l-2 8a2 2 0 0 1-2 1H5a2 2 0 0 1-2-2Z"/>',
    'file': '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z"/><path d="M14 3v5h5"/>',
    'tag': '<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8Z"/><circle cx="7.5" cy="7.5" r="1.2"/>',
    'list': '<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>',
    'circle-half': '<circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 0 18Z" fill="currentColor"/>',
    'circle-check': '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
    'circle-dash': '<circle cx="12" cy="12" r="9" stroke-dasharray="3 3.5"/>',
    'check-square': '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="m8 12 3 3 5-6"/>',
    'wallet': '<path d="M3 7a2 2 0 0 1 2-2h13v4"/><path d="M3 7v11a2 2 0 0 0 2 2h14a1 1 0 0 0 1-1V9a1 1 0 0 0-1-1H5a2 2 0 0 1-2-1Z"/><circle cx="16.5" cy="14" r="1" fill="currentColor"/>',
    'bolt': '<path d="M13 2 4 14h7l-1 8 9-12h-7Z"/>',
    'settings': '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/>',
    'star': '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9Z"/>',
    'refresh': '<path d="M21 12a9 9 0 0 1-15.5 6.2L3 16"/><path d="M3 21v-5h5"/><path d="M3 12A9 9 0 0 1 18.5 5.8L21 8"/><path d="M21 3v5h-5"/>',
    'info': '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5h.01"/>',
    'download': '<path d="M12 3v12m-5-5 5 5 5-5M4 20h16"/>',
    'external': '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
    'server': '<rect x="3" y="4" width="18" height="7" rx="2"/><rect x="3" y="13" width="18" height="7" rx="2"/><path d="M7 7.5h.01M7 16.5h.01"/>',
    'undo': '<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
    'bar-chart': '<path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/>',
    'arrow-left': '<path d="M19 12H5m6-6-6 6 6 6"/>',
    'archive': '<rect x="3" y="4" width="18" height="4" rx="1"/><path d="M5 8v11h14V8M10 12h4"/>',
    'save': '<path d="M5 3h12l4 4v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z"/><path d="M8 3v5h8M8 21v-7h8v7"/>',
    'globe': '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
    'link': '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    'bell': '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8Z"/><path d="M10 21h4"/>',
    'more-v': '<g fill="currentColor" stroke="none"><circle cx="12" cy="5" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="12" cy="19" r="1.5"/></g>',
    'panel-left': '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/>',
    'terminal': '<path d="m5 8 4 4-4 4M12 17h7"/><rect x="2" y="4" width="20" height="16" rx="2"/>',
    'arrow-up': '<path d="M12 19V5m-6 6 6-6 6 6"/>',
    'sliders': '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
    'grid': '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
    'arrow-right': '<path d="M5 12h14m-6-6 6 6-6 6"/>',
    upload: '<path d="M12 16V4m-5 5 5-5 5 5M4 20h16"/>',
    maximize: '<rect x="5" y="5" width="14" height="14"/>',
    restore: '<path d="M8 5h11v11M5 8h11v11H5z"/>',
  };

  const root = document.documentElement;
  const $ = (selector, scope = document) => scope.querySelector(selector);
  const $$ = (selector, scope = document) => Array.from(scope.querySelectorAll(selector));
  const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (char) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
  const icon = (name, size = 16) => `<svg class="hu-icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]}</svg>`;
  const iconButton = (label, name, attrs = '') => `<button type="button" class="hu-btn ghost icon" aria-label="${escapeHtml(label)}" title="${escapeHtml(label)}" ${attrs}>${icon(name)}</button>`;
  const button = (label, attrs = '', variant = '') => `<button type="button" class="hu-btn ${variant}" ${attrs}>${label}</button>`;

  function normalizePath(target, base = '/') {
    const parts = (target.startsWith('/') ? target : `${base}/${target}`).split('/');
    const result = [];
    for (const part of parts) {
      if (part === '..') result.pop();
      else if (part && part !== '.') result.push(part);
    }
    return '/' + result.join('/');
  }

  function select(name, options, value, attrs = '') {
    return `<select class="hu-select" name="${name}" ${attrs}><button type="button"><selectedcontent></selectedcontent></button>${options.map((option) => {
      const [key, label] = Array.isArray(option) ? option : [option, option];
      return `<option value="${escapeHtml(key)}"${key === value ? ' selected' : ''}>${escapeHtml(label)}</option>`;
    }).join('')}</select>`;
  }

  const field = (label, control, className = '') => `<label class="field ${className}"><span>${label}</span>${control}</label>`;
  const input = (name, attrs = '') => `<input class="hu-input" name="${name}" ${attrs}>`;
  const error = (id) => `<p class="field-error" id="${id}" role="alert" hidden></p>`;

  function fieldError(form, name, message) {
    const control = form.elements[name];
    const note = document.getElementById(control.getAttribute('aria-describedby'));
    note.textContent = message;
    note.hidden = false;
    control.setAttribute('aria-invalid', 'true');
    control.focus();
    control.addEventListener('input', () => {
      control.removeAttribute('aria-invalid');
      note.hidden = true;
      note.textContent = '';
    }, { once: true });
    return false;
  }

  let toastTimer;
  function clearToast() {
    clearTimeout(toastTimer);
    $('#toast').classList.remove('visible');
    $('#toast-text').textContent = '';
    $('#toast-action').hidden = true;
    $('#toast-action').onclick = null;
  }

  function toast(message, action) {
    clearToast();
    $('#toast-text').textContent = message;
    $('#toast').classList.add('visible');
    if (action) {
      const control = $('#toast-action');
      control.hidden = false;
      control.textContent = action.label;
      control.onclick = () => {
        clearToast();
        action.run();
      };
    }
    if (!action) toastTimer = setTimeout(clearToast, 3200);
  }

  function windowControls({ overlay = false, maximized = false } = {}) {
    const buttons = [
      ['minimize', '最小化窗口', 'minus'],
      ['maximize', maximized ? '还原窗口' : '最大化窗口', maximized ? 'restore' : 'maximize'],
      ['close', '关闭窗口', 'x'],
    ];
    return buttons.map(([action, label, glyph]) =>
      `<button class="window-control" type="button" data-window="${action}" aria-label="${label}" title="${label}" ${overlay ? 'tabindex="-1"' : ''}>${icon(glyph, 14)}</button>`
    ).join('');
  }

  let dialogId = 0;
  function dialog({ title, body, submit, onSubmit, wide = false, chrome = false, danger = false }) {
    const id = `dialog-title-${++dialogId}`;
    const node = document.createElement('dialog');
    node.className = `hu-dialog${wide ? ' wide' : ''}`;
    node.setAttribute('aria-labelledby', id);
    node.setAttribute('closedby', 'any');
    if (chrome) node.dataset.chrome = '';
    node.innerHTML = `
      ${chrome ? `<div class="window-controls wco-overlay" role="group" aria-label="模拟窗口控件">${windowControls({ overlay: true })}</div>` : ''}
      <form method="dialog" class="dialog-form" novalidate>
        <header class="dialog-head"><h1 id="${id}">${escapeHtml(title)}</h1>${iconButton('关闭对话框', 'x', 'data-dialog-close')}</header>
        <div class="dialog-body">${body}</div>
        <footer class="dialog-foot">
          ${chrome ? `<label class="checkline chrome-comparison"><input type="checkbox" data-wco-compare ${root.hasAttribute('data-wco-before') ? 'checked' : ''}>对比：修复前不透明亮框</label>` : ''}
          ${submit ? `<button type="submit" class="hu-btn ghost" value="cancel" formnovalidate ${danger ? 'autofocus' : ''}>取消</button>` : ''}
          <button type="submit" class="hu-btn ${danger ? 'danger solid' : 'primary'}" value="${submit ? 'save' : 'close'}">${submit || '完成'}</button>
        </footer>
      </form>`;
    const form = $('form', node);
    $('[data-dialog-close]', node).onclick = () => node.close();
    $('[data-window="close"]', node)?.addEventListener('click', () => node.close());
    $('[data-wco-compare]', node)?.addEventListener('change', ({ target }) => App.setWcoBefore(target.checked));
    form.addEventListener('submit', (event) => {
      if (event.submitter?.value === 'cancel' || !onSubmit) return;
      event.preventDefault();
      if (onSubmit(new FormData(form), form, node) !== false && node.open) node.close('save');
    });
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      const outside = (event) => {
        if (event.target !== node) return false;
        const rect = node.getBoundingClientRect();
        return event.clientX < rect.left || event.clientX > rect.right ||
          event.clientY < rect.top || event.clientY > rect.bottom;
      };
      let pressedOutside = false;
      node.addEventListener('pointerdown', (event) => { pressedOutside = outside(event); });
      node.addEventListener('pointerup', (event) => {
        if (pressedOutside && outside(event)) node.close();
        pressedOutside = false;
      });
    }
    node.addEventListener('close', () => node.remove(), { once: true });
    document.body.append(node);
    node.showModal();
    return node;
  }

  const hasPopover = 'showPopover' in HTMLElement.prototype;
  const hasAnchor = CSS.supports('position-area', 'block-end');
  const hasFocusGroup = 'focusGroup' in HTMLElement.prototype;
  const itemSelector = 'button:not(:disabled):not([aria-disabled="true"])';

  function popup(id, label, trigger, entries, { align = 'end' } = {}) {
    const invoker = 'commandForElement' in HTMLButtonElement.prototype
      ? `commandfor="${id}" command="toggle-popover"`
      : `popovertarget="${id}"`;
    return trigger(`id="${id}-trigger" aria-haspopup="menu" aria-expanded="false" ${invoker} data-menu-trigger="${id}"`) +
      `<div class="hu-popup" id="${id}" popover="auto" data-align="${align}">
        <div class="hu-menu" focusgroup="menu nomemory" aria-label="${escapeHtml(label)}">${entries}</div>
      </div>`;
  }

  function menuItem(text, action, { attrs = '', checked, radio = false, disabled = false, description = '' } = {}) {
    const role = checked === undefined ? '' : `role="menuitem${radio ? 'radio' : 'checkbox'}" aria-checked="${checked}"`;
    return `<button type="button" data-action="${action}" ${role} ${disabled ? 'disabled' : ''} ${attrs}><span>${escapeHtml(text)}${description ? `<small>${escapeHtml(description)}</small>` : ''}</span></button>`;
  }

  function moveFocus(items, current, key, arrows) {
    if (!items.length) return;
    let next = items.indexOf(current);
    if (key === 'Home') next = 0;
    else if (key === 'End') next = items.length - 1;
    else next = (next + arrows[key] + items.length) % items.length;
    items[next].focus();
  }

  function placePopup(panel, trigger) {
    const anchor = trigger.getBoundingClientRect();
    const popup = panel.getBoundingClientRect();
    const left = panel.dataset.align === 'start' ? anchor.left : anchor.right - popup.width;
    const top = anchor.bottom + 4 + popup.height <= innerHeight ? anchor.bottom + 4 : anchor.top - popup.height - 4;
    panel.style.left = `${Math.max(4, Math.min(left, innerWidth - popup.width - 4))}px`;
    panel.style.top = `${Math.max(4, Math.min(top, innerHeight - popup.height - 4))}px`;
  }

  let activeMenu;
  function bindMenus(scope) {
    $$('[data-menu-trigger]', scope).forEach((trigger) => {
      if (trigger.dataset.menuBound) return;
      trigger.dataset.menuBound = 'true';
      const panel = document.getElementById(trigger.dataset.menuTrigger);
      const group = $('.hu-menu', panel);
      const items = () => $$(itemSelector, group);
      const isOpen = () => hasPopover ? panel.matches(':popover-open') : panel.classList.contains('fallback-open');
      let enterAt;
      let keepCheckboxOpen = false;

      if (!hasFocusGroup) {
        group.setAttribute('role', 'menu');
        $$('button', group).forEach((item) => {
          if (!item.hasAttribute('role')) item.setAttribute('role', 'menuitem');
          item.tabIndex = -1;
        });
      }
      if (hasAnchor && (!hasPopover || !('source' in (window.ToggleEvent?.prototype ?? {})))) {
        trigger.style.anchorName = `--${panel.id}`;
        panel.style.positionAnchor = `--${panel.id}`;
      }
      function sync(open) {
        trigger.setAttribute('aria-expanded', String(open));
        if (open) {
          if (!hasAnchor || !hasPopover) placePopup(panel, trigger);
          activeMenu = { trigger, panel, close, place: () => placePopup(panel, trigger) };
          if (enterAt) items().at(enterAt === 'last' ? -1 : 0)?.focus();
        } else if (activeMenu?.panel === panel) activeMenu = undefined;
        enterAt = undefined;
      }
      function close(returnFocus = false) {
        if (returnFocus) trigger.focus({ preventScroll: true });
        if (hasPopover) {
          if (panel.isConnected && isOpen()) panel.hidePopover();
          else if (activeMenu?.panel === panel) activeMenu = undefined;
        } else {
          panel.classList.remove('fallback-open');
          sync(false);
        }
      }
      function open() {
        if (hasPopover) panel.showPopover({ source: trigger });
        else {
          activeMenu?.close();
          panel.classList.add('fallback-open');
          sync(true);
        }
      }
      trigger.addEventListener('click', (event) => {
        enterAt = event.detail === 0 ? 'first' : undefined;
        if (!hasPopover) {
          if (isOpen()) close(true);
          else open();
        }
      });
      trigger.addEventListener('keydown', (event) => {
        if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        enterAt = ['ArrowUp', 'End'].includes(event.key) ? 'last' : 'first';
        if (isOpen()) {
          items().at(enterAt === 'last' ? -1 : 0)?.focus();
          enterAt = undefined;
        } else open();
      });
      panel.addEventListener('toggle', () => sync(isOpen()));
      group.addEventListener('keydown', (event) => {
        const arrows = { ArrowDown: 1, ArrowUp: -1 };
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          close(true);
        } else if (event.key === 'Tab') {
          close(true);
        } else if (event.key === ' ' && event.target.getAttribute('role') === 'menuitemcheckbox') {
          event.preventDefault();
          keepCheckboxOpen = true;
          event.target.click();
          keepCheckboxOpen = false;
        } else if (!hasFocusGroup && (event.key in arrows || ['Home', 'End'].includes(event.key))) {
          event.preventDefault();
          moveFocus(items(), event.target, event.key, arrows);
        }
      });
      group.addEventListener('pointermove', (event) => {
        if (event.pointerType !== 'mouse') return;
        const item = event.target.closest(itemSelector);
        if (item && document.activeElement !== item) item.focus({ preventScroll: true });
      });
      group.addEventListener('click', (event) => {
        if (event.target.closest(itemSelector) && !keepCheckboxOpen) close(true);
      });
    });
  }

  document.addEventListener('focusin', ({ target }) => {
    if (activeMenu && target !== activeMenu.trigger && !activeMenu.panel.contains(target)) activeMenu.close();
  });
  if (!hasPopover) {
    document.addEventListener('pointerdown', ({ target }) => {
      if (activeMenu && !activeMenu.trigger.contains(target) && !activeMenu.panel.contains(target)) activeMenu.close();
    });
  }
  if (!hasAnchor || !hasPopover) {
    window.addEventListener('resize', () => activeMenu?.place());
    document.addEventListener('scroll', () => {
      if (activeMenu?.panel.isConnected) activeMenu.place();
    }, true);
  }

  function bindToolbars(scope) {
    if (hasFocusGroup) return;
    $$('[focusgroup~="toolbar"]', scope).forEach((bar) => {
      if (bar.dataset.toolbarBound) return;
      bar.dataset.toolbarBound = 'true';
      const items = $$('button:not(:disabled)', bar).filter((item) => item.closest('[focusgroup]') === bar);
      const activate = (current) => items.forEach((item) => { item.tabIndex = item === current ? 0 : -1; });
      activate(items[0]);
      bar.addEventListener('focusin', ({ target }) => {
        if (items.includes(target)) activate(target);
      });
      bar.addEventListener('keydown', (event) => {
        if (!items.includes(event.target)) return;
        const direction = getComputedStyle(bar).direction === 'rtl' ? -1 : 1;
        const arrows = { ArrowLeft: -direction, ArrowRight: direction };
        if (!(event.key in arrows || ['Home', 'End'].includes(event.key))) return;
        event.preventDefault();
        moveFocus(items, event.target, event.key, arrows);
      });
    });
  }

  function bindActions(scope, actions) {
    scope.addEventListener('click', (event) => {
      const control = event.target.closest('button[data-action]');
      if (!control || control.disabled || control.getAttribute('aria-disabled') === 'true') return;
      actions[control.dataset.action]?.(control, event);
    });
  }

  const segment = (label, options, current, action) =>
    `<div class="segmented" role="group" aria-label="${label}">${options.map(([key, text]) =>
      `<button type="button" data-action="${action}" data-value="${escapeHtml(key)}" aria-pressed="${current === key}">${escapeHtml(text)}</button>`).join('')}</div>`;

  window.App = {
    modules: {}, $, $$, root, escapeHtml, normalizePath, icon, iconButton, button, select, field, input, error, fieldError,
    toast, clearToast, windowControls, dialog, popup, menuItem, bindMenus, bindToolbars, bindActions, segment,
  };
})();
