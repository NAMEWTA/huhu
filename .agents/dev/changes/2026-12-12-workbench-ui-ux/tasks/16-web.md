# 16　在浏览器和手机继续同一工作

**待确认，未实施。** 依据[原始要求](../source/request.md)、[行为规格](../spec.md) J17、J18 · D01–D05、[设计细则](../design.md)和[项目约束](../plan.md)。仅在[用户确认](../prototype-review.md)覆盖本项所需的页面及状态后实施。

通过独立网页宿主和触屏抽屉访问现有模块，桌面能读取网页录入的记录。

## 开工条件和范围

- 直接依赖[01](01-controls.md)、[02](02-shell.md) 的控件及外壳尺寸，尤其是可用内容宽度、控件实际点击范围和窄屏切换条件。
- 只负责跨宿主入口与公共窄窗行为。局部模块的回流由各自票负责，网页不引入桌面依赖。共享导航由 02 交付后单点整合。
- 现有入口以 4b3e1ad5c 为查询起点，实施时复核最新代码。[apps/web](../../../../../apps/web) · [packages/workbench/src/shell](../../../../../packages/workbench/src/shell)

## 体验基准

按 [P5 资源版本与确认范围](../prototype-review.md)打开 [web](../prototype/index.html#web)、[web-tasks](../prototype/index.html#web-tasks)、[phone-drawer](../prototype/index.html#phone-drawer)、[phone-task-detail](../prototype/index.html#phone-task-detail)、[phone-settings-nav](../prototype/index.html#phone-settings-nav)。上述场景共用一个[入口](../prototype/index.html)。移动时按[操作说明](../prototype/README.md)保留完整目录。

对应文件为[scenes.js](../prototype/js/review/scenes.js)、[shell.js](../prototype/js/core/shell.js)、[layers.css](../prototype/css/layers.css)、[modules.css](../prototype/css/modules.css)，定位到 `showScene`、`setLook`、`resizeShell`、`.dialog-drawer` 和 `.details-grid`。正式产品功能的完整边界仍依规格验收。

## 验收

- [ ] 按[M03–M05](../motion.md)复核已确认的交互。在 320、390、768 和 820px 复核[触屏加号](../prototype/index.html#phone-quick)、抽屉、末卡、分段、账号返回。开合中触摸按钮保持 44px，短窗滚动能选最后一项。键盘和触摸都能到达原动作。
- [ ] 从隔离的浏览器会话登录、编辑任务，在桌面同库核对。390 与 320 下依次打开抽屉、列表、详情、设置二级导航，能返回和继续输入。
- [ ] 横竖切换、键盘弹出、放大、登录失效和不支持的能力都保留可解释状态。无全局横滚，无操作掉出不可滚动的容器，原生手势另在真机验证。
- [ ] 同视口、主题、字号和密度与已确认设计逐项对齐。按 J18–J20 复核键盘、可访问名称、可点击区域、紧凑与触摸布局。记录未覆盖条件。

现有定向验收入口为 [standalone-web](../../../../../tests/e2e/workflows/standalone-web.spec.ts)、[h5-navigation](../../../../../tests/e2e/workflows/h5-navigation.spec.ts)、[web-host](../../../../../tests/e2e/workflows/web-host.spec.ts)。按[执行边界](../plan.md)选择相关用例，缺少的行为检查在本项补齐。
