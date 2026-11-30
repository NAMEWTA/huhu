# Huhu 共享原语 kit（界面修复原型）

`themes.generated.css`、`tokens.css`、`base.css` 取自 `packages/ui/src/styles/`，不要修改。`primitives.css` + `primitives.js` 是原型的唯一原语来源，其他 Change 的原型把整个 `kit/` 目录复制过去使用。

页面要求：`<html data-theme="claude" data-mode="light">`，按顺序链接 `themes.generated.css`、`tokens.css`、`base.css`、`primitives.css`，再 `<script src="kit/primitives.js">`。全局 `Kit` 由 `primitives.js` 提供。

## 类名

| 原语 | 用法 |
| --- | --- |
| 页面骨架 | `.hu-page` > `.hu-page-head`（`.hu-page-title`、`.hu-page-sub`、`.hu-page-actions`）+ `.hu-toolbar`（`.hu-toolbar-start`、`.hu-toolbar-end`）+ `.hu-page-body`（`.is-flush` 无内边距）。页头、工具栏、内容区共用 `--hu-gutter`，文字起点对齐。 |
| 卡片 | `.hu-card` > `.hu-card-head`（`.hu-card-title`、`.hu-end`）/ `.hu-card-body` / `.hu-card-foot`；`.hu-card-grid` 自适应网格；`.hu-stat` 汇总数字。 |
| 分区 / 空态 / 提示条 | `.hu-section` + `.hu-section-title`（紧挨内容，分区间距 24px）；`.hu-empty`（`.hu-empty-icon/-title/-text`）；`.hu-alert[data-tone]`。 |
| 按钮与输入 | `.hu-btn`（`.is-primary .is-ghost .is-danger .is-icon .is-sm`）、`.hu-input`、`.hu-select`、`.hu-search`、`.hu-check`、`.hu-badge[data-tone]`、`.hu-tag[data-c=1..8]`、`.hu-chip`、`.hu-segmented`、`.hu-kbd`、`.hu-avatar`、`.hu-skel`。控件高 32px（小号 26px）。 |
| 表单字段 | `Kit.field({label, control, hint, required})` → `.hu-field`；`el.setError(msg)` 在字段下方显示错误；`.hu-field-row` 两个短字段并排。 |
| 数据表 | `.hu-table-wrap` > `.hu-table[data-density=compact\|standard]`（行高 32 / 36）；列由 `--cols`（grid-template-columns）给出；`.hu-thead`、`.hu-row`、`.hu-group-row`（跨整行）、`.hu-state-row`（空/加载，`.is-sub` 组内空态）、`.hu-row-actions`（悬停或聚焦显露，固定槽位）、`.hu-row-check`；多选时在工具栏放 `.hu-bulkbar`。 |
| 开关 | `Kit.switchBtn({label, checked, onToggle(next, btn)})` → `<button class="hu-switch" role="switch" aria-checked>`；调用方在异步期间加 `.is-busy`。 |

## 脚本 API

- `Kit.h(tag, attrs, ...children)`、`Kit.icon(name, size)`、`Kit.fill(el, ...children)`。
- `Kit.dialog({title, main, side?, advanced?, advancedLabel?, advancedOpen?, primary: {label, onSubmit(api)}, wide?, xl?, danger?, foot?, onClose?})`：原生 `<dialog>` + `showModal()`，Esc 关闭，焦点回到触发处。`>=560px` 的对话框内容区自动两栏（容器查询，按对话框自身宽度）。`onSubmit` 返回 `false` 或抛错则保持打开；`api.setNote(text, 'danger')` 在底栏显示提示，`api.close()` 关闭。底栏固定在对话框底边。
- `Kit.confirm({title, message, confirmLabel, danger, onConfirm})`：安全动作（取消）默认聚焦。
- `Kit.menu(anchor, items)`：`items` 为 `{label, icon?, onSelect, danger?, disabled?, checked?, kbd?}`、`{sep:true}`、`{head:'分组名'}`；方向键、Home/End、Esc。
- `Kit.multiSelect(el, {label, options:[{value,label,count?}], value, onChange(values)})`：触发按钮 + 已选项 `.hu-chip`（可单独移除）。
- `Kit.dateField(el, {kind:'date'|'datetime'|'time'|'range', value, zone?, presets?, label?, onChange(value, meta)})`
  - 值：`'YYYY-MM-DD'`、`'YYYY-MM-DDTHH:mm'`、`'HH:mm'`、`{start, end}`；未填全时 `onChange(null)`。
  - 分段（年/月/日/时/分）：直接键入数字自动跳段，↑↓ 增减，PageUp/Down 大步，Home/End，Backspace 清空，←→ 换段，Alt+↓ 打开日历。
  - 日历：周一为一周首日，今天带点，方向键/PageUp/PageDown（Shift 为年）/Home/End 移动，Enter 选择，Esc 关闭并回到按钮；标题可进入月份选择；“今天”“清除”；区间用双月历与 `presets: [{label, range: () => [start, end]}]`。
  - `zone`（仅 datetime）：字段下方显示时区；夏令时重复时刻在日历弹层给“较早 / 较晚”单选，`meta.disambiguation` 返回选择；不存在的时刻显示错误并返回 `null`（`meta.error === 'gap'`）。
- `Kit.toast(text, {undo?, tone?, duration?})`：5 秒，带“撤销”按钮；弹层在顶层，不被对话框遮挡。
- `Kit.popover(anchor, cls, content, {align})`：锚定弹层，在模态对话框内会挂到该对话框内部。
