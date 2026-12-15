# 01　切换外观后仍能准确操作

**P7 已确认，[提交图源码已交回](../evidences/01-controls.md)，公共控件源码交回待生成和验证。** 依据[原始要求](../source/request.md)、[行为规格](../spec.md) J16、J18、J19 · C15、D02、D05、[设计细则](../design.md)和[项目约束](../plan.md)。[用户确认记录](../prototype-review.md#用户反馈与决定)覆盖本票。

选主题、字号、密度后在页面、菜单和弹窗继续操作，控件大小与可见焦点一致。

## 开工条件和范围

- 直接依赖为本项用户确认，无其他票据前置。
- 负责共享按钮、图标、字段、弹层、导航原语、令牌及外观页。先核查主题生成源。保留角色、名称、图标、键盘、事件、覆盖和跟随系统的设置值。
- 按[整合基线](../decisions.md#d20-跨-change-的体验与功能)核对开工日入口。[packages/ui/src/styles/components/btn.css](../../../../../../../../packages/ui/src/styles/components/btn.css) · [packages/ui/src/styles/tokens.css](../../../../../../../../packages/ui/src/styles/tokens.css) · [packages/workbench/src/settings/appearance.css](../../../../../../../../packages/workbench/src/settings/appearance.css)

## 体验基准

按 [P7 资源版本与确认范围](../prototype-review.md)打开 [settings](../prototype/index.html#settings)、[theme-claude-dark](../prototype/index.html#theme-claude-dark)、[density-touch](../prototype/index.html#density-touch)。上述场景共用一个[入口](../prototype/index.html)。移动时按[操作说明](../prototype/README.md)保留完整目录。

对应文件为[layers.js](../prototype/js/core/layers.js)、[layers.css](../prototype/css/layers.css)、[tokens.css](../prototype/css/tokens.css)、[tools.js](../prototype/js/review/tools.js)、[shell.js](../prototype/js/core/shell.js)、[home.css](../prototype/css/home.css)，定位到 `modal`、`dismiss`、`closeMenu`、`restoreTrigger`、`.dialog-footer` 和 `:focus-visible`、`measure`、`setLook`、`.widget` 及 `.btn`。正式产品功能的完整边界仍依规格验收。

## 验收

- [ ] 按 [J15](../spec.md#j15版本git-和同步)与[图谱几何](../design.md#063-提交图与文件比较)，统一 [CommitGraph](../../../../../../../../packages/ui/src/components/CommitGraph.tsx) 的图线、选中节点、路径和比较区。接 U09、U14 的同一组根提交、合并、改名及二进制样例。检查键盘、明暗、窄栏返回与旧请求失效。
- [ ] 按[配色表](../design.md#全高功能栏和局部强调)在四主题各验浅色和深色。预览卡、当前页、主按钮、加号使用同一组颜色。逐项核对悬停、按压、键盘轮廓与文字对比度，再验系统切换、显式选择和恢复默认。
- [ ] 复用核心 [DisclosureSummary](../../../../../../../../packages/ui/src/components/ui.tsx) 等现行控件和作者约束。图标与细线分别量视觉尺寸和真实热区。粗指针下按[命中专项](../../../../../../../../tests/e2e/workflows/ui09-touch-targets.spec.ts)检查 44 × 44、九点命中、邻区和键盘开合。
- [ ] 按[M02、M04](../motion.md)复核已确认的交互。在浅暗色下用键盘连续换段，焦点和文字留在按钮内，底片按实际宽度移动。打开锚定菜单，核对出现方向、危险项和焦点返回。任一减少动效偏好即时生效。
- [ ] 默认 14px 下核对普通 30、图标 28、微型 24 三类目标。改触摸密度，常规操作按 44 目标核验，长文字不裁切。
- [ ] 在浅暗色打开带搜索的弹窗和二级菜单。逐层 Esc 回退，焦点可辨且正确归还。缩小窗口或减少动效后还能提交和取消。
- [ ] 同视口、主题、字号和密度与已确认设计逐项对齐。按 J18–J20 复核键盘、可访问名称、可点击区域、紧凑与触摸布局。记录未覆盖条件。

现有定向验收入口为 [t3-ui-01-controls](../../../../../../../../tests/e2e/workflows/t3-ui-01-controls.spec.ts)、[t3-ui-02-appearance](../../../../../../../../tests/e2e/workflows/t3-ui-02-appearance.spec.ts)、[ui09-focus-token](../../../../../../../../tests/e2e/workflows/ui09-focus-token.spec.ts)、[ux-overlays](../../../../../../../../tests/e2e/workflows/ux-overlays.spec.ts)。按[执行边界](../plan.md)选择相关用例，缺少的行为检查在本项补齐。
