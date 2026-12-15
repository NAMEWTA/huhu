# 16　在浏览器和手机继续同一工作

**P7 已确认，待实施。** 依据[原始要求](../source/request.md)、[行为规格](../spec.md) J17、J18 · D01–D05、[设计细则](../design.md)和[项目约束](../plan.md)。[用户确认记录](../prototype-review.md#用户反馈与决定)覆盖本票。

通过独立网页宿主和触屏抽屉访问现有模块，桌面能读取网页录入的记录。

## 开工条件和范围

- 直接依赖[01](01-controls.md)、[02](02-shell.md) 的控件及外壳尺寸，尤其是可用内容宽度、控件实际点击范围和窄屏切换条件。
- 只负责跨宿主入口与公共窄窗行为。局部模块的回流由各自票负责，网页不引入桌面依赖。共享导航由 02 交付后单点整合。
- 按[整合基线](../decisions.md#d20-跨-change-的体验与功能)核对开工日入口。[apps/web](../../../../../../../../apps/web) · [packages/workbench/src/shell](../../../../../../../../packages/workbench/src/shell)

## 体验基准

按 [P7 资源版本与确认范围](../prototype-review.md)打开 [web](../prototype/index.html#web)、[web-tasks](../prototype/index.html#web-tasks)、[phone-drawer](../prototype/index.html#phone-drawer)、[phone-task-detail](../prototype/index.html#phone-task-detail)、[phone-settings-nav](../prototype/index.html#phone-settings-nav)。上述场景共用一个[入口](../prototype/index.html)。移动时按[操作说明](../prototype/README.md)保留完整目录。

对应文件为[scenes.js](../prototype/js/review/scenes.js)、[shell.js](../prototype/js/core/shell.js)、[layers.css](../prototype/css/layers.css)、[modules.css](../prototype/css/modules.css)，定位到 `showScene`、`setLook`、`resizeShell`、`.dialog-drawer` 和 `.details-grid`。正式产品功能的完整边界仍依规格验收。

## 验收

- [ ] 按[三组布局](../design.md#063-提交图与文件比较)在 390、820、821、1280px 及实际容器断点两侧切换。检查图谱能逐级返回、并排时终端与文件均可达、档案下钻不串目录。触屏、键盘及浏览器后退按已有路由恢复，页面无非预期横向溢出。
- [ ] Web 按 819 → 820 → 821 → 820 → 819 双向验。820 仍为抽屉，821 恢复常驻。检查焦点、草稿、导航和宽度，联改 [H5 导航](../../../../../../../../tests/e2e/workflows/h5-navigation.spec.ts)、[外壳](../../../../../../../../tests/e2e/workflows/ux-shell-workbench.spec.ts)、[T3](../../../../../../../../tests/e2e/workflows/t3-ui-04-shell.spec.ts) 与[触摸](../../../../../../../../tests/e2e/workflows/ui09-touch-targets.spec.ts)旧断言，保留桌面窗口下限。
- [ ] 按[M03–M05](../motion.md)复核已确认的交互。在 320、390、768 和 820px 复核[触屏加号](../prototype/index.html#phone-quick)的可用空间、抽屉和分段。开合中触摸按钮保持 44px，短窗滚动能选最后一项。03 的真实菜单、末卡与 13 的账号返回交 17 跨页联验。键盘和触摸都能到达原动作。
- [ ] 在 820 与 821px 间双向切换，核对抽屉与常驻栏的主题底色和当前位置。抽屉正文与选中背景至少 4.5∶1，必要图标至少 3∶1。
- [ ] 从隔离的浏览器会话登录、编辑任务，在桌面同库核对。390 与 320 下依次打开抽屉、列表、详情、设置二级导航，能返回和继续输入。
- [ ] 横竖切换、键盘弹出、放大、登录失效和不支持的能力都保留可解释状态。无全局横滚，无操作掉出不可滚动的容器，原生手势另在真机验证。
- [ ] 同视口、主题、字号和密度与已确认设计逐项对齐。按 J18–J20 复核键盘、可访问名称、可点击区域、紧凑与触摸布局。记录未覆盖条件。

现有定向验收入口为 [standalone-web](../../../../../../../../tests/e2e/workflows/standalone-web.spec.ts)、[h5-navigation](../../../../../../../../tests/e2e/workflows/h5-navigation.spec.ts)、[web-host](../../../../../../../../tests/e2e/workflows/web-host.spec.ts)。按[执行边界](../plan.md)选择相关用例，缺少的行为检查在本项补齐。
