# 01　切换外观后仍能准确操作

**待确认，未实施。** 依据[原始要求](../source/request.md)、[行为规格](../spec.md) J16、J18、J19 · C15、D02、D05、[设计细则](../design.md)和[项目约束](../plan.md)。仅在[用户确认](../prototype-review.md)覆盖本项所需的页面及状态后实施。

选主题、字号、密度后在页面、菜单和弹窗继续操作，控件大小与可见焦点一致。

## 开工条件和范围

- 直接依赖为本项用户确认，无其他票据前置。
- 负责共享按钮、图标、字段、弹层、导航原语、令牌及外观页。先核查主题生成源。保留角色、名称、图标、键盘、事件、覆盖和跟随系统的设置值。
- 现有入口以 4b3e1ad5c 为查询起点，实施时复核最新代码。[packages/ui/src/styles/components/btn.css](../../../../../packages/ui/src/styles/components/btn.css) · [packages/ui/src/styles/tokens.css](../../../../../packages/ui/src/styles/tokens.css) · [packages/workbench/src/settings/appearance.css](../../../../../packages/workbench/src/settings/appearance.css)

## 体验基准

按 [P5 资源版本与确认范围](../prototype-review.md)打开 [settings](../prototype/index.html#settings)、[theme-claude-dark](../prototype/index.html#theme-claude-dark)、[density-touch](../prototype/index.html#density-touch)。上述场景共用一个[入口](../prototype/index.html)。移动时按[操作说明](../prototype/README.md)保留完整目录。

对应文件为[layers.js](../prototype/js/core/layers.js)、[layers.css](../prototype/css/layers.css)、[tokens.css](../prototype/css/tokens.css)、[tools.js](../prototype/js/review/tools.js)、[shell.js](../prototype/js/core/shell.js)、[home.css](../prototype/css/home.css)，定位到 `modal`、`dismiss`、`closeMenu`、`restoreTrigger`、`.dialog-footer` 和 `:focus-visible`、`measure`、`setLook`、`.widget` 及 `.btn`。正式产品功能的完整边界仍依规格验收。

## 验收

- [ ] 按[M02、M04](../motion.md)复核已确认的交互。在浅暗色下用键盘连续换段，焦点和文字留在按钮内，底片按实际宽度移动。打开锚定菜单，核对出现方向、危险项和焦点返回。任一减少动效偏好即时生效。
- [ ] 默认 14px 下核对普通 30、图标 28、微型 24 三类目标。改触摸密度，常规操作按 44 目标核验，长文字不裁切。
- [ ] 在浅暗色打开带搜索的弹窗和二级菜单。逐层 Esc 回退，焦点可辨且正确归还。缩小窗口或减少动效后还能提交和取消。
- [ ] 同视口、主题、字号和密度与已确认设计逐项对齐。按 J18–J20 复核键盘、可访问名称、可点击区域、紧凑与触摸布局。记录未覆盖条件。

现有定向验收入口为 [t3-ui-01-controls](../../../../../tests/e2e/workflows/t3-ui-01-controls.spec.ts)、[t3-ui-02-appearance](../../../../../tests/e2e/workflows/t3-ui-02-appearance.spec.ts)、[ui09-focus-token](../../../../../tests/e2e/workflows/ui09-focus-token.spec.ts)、[ux-overlays](../../../../../tests/e2e/workflows/ux-overlays.spec.ts)。按[执行边界](../plan.md)选择相关用例，缺少的行为检查在本项补齐。
