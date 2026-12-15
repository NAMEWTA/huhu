# 02　进入资料库并在模块间往返

**P7 已确认，[外壳源码](../evidences/02-shell.md)已交回，待联验。** 依据[原始要求](../source/request.md)、[行为规格](../spec.md) J01、J02 · A01、A02、A04、A12、D03、[设计细则](../design.md)和[项目约束](../plan.md)。[用户确认记录](../prototype-review.md#用户反馈与决定)覆盖本票。

打开、切换资料库，从页签或命令到达目标并返回，始终能认出当前对象。

## 开工条件和范围

- 直接依赖[01](01-controls.md) 的公共控件、表面、字级和密度定义，供本页实际布局。
- 负责启动、外壳、单行页签、状态、侧轨与快捷浮层。只在空间足够且有可替代位置提示时合并重复路径。不要改宿主窗控语义。
- 交给 03 桌面和 Web 共用的打开动作与可用条件，快速捕获复用现有挂载。按 [J17](../spec.md)统一 [Shell](../../../../../../../../packages/workbench/src/shell/shell.css) 与 [SlideDrawer](../../../../../../../../packages/ui/src/components/SlideDrawer.tsx) 相关判断，连同导航消费者和断言同批切换。模块自身内容断点单独核对。
- 按[整合基线](../decisions.md#d20-跨-change-的体验与功能)核对开工日入口。[packages/workbench/src/launch](../../../../../../../../packages/workbench/src/launch) · [packages/workbench/src/shell](../../../../../../../../packages/workbench/src/shell)

## 体验基准

按 [P7 资源版本与确认范围](../prototype-review.md)打开 [start](../prototype/index.html#start)、[home-switch](../prototype/index.html#home-switch)、[home-command](../prototype/index.html#home-command)、[home-notifications](../prototype/index.html#home-notifications)。上述场景共用一个[入口](../prototype/index.html)。移动时按[操作说明](../prototype/README.md)保留完整目录。

对应文件为[commands.js](../prototype/js/core/commands.js)、[home.css](../prototype/css/home.css)、[shell.js](../prototype/js/core/shell.js)、[shell.css](../prototype/css/shell.css)，定位到 `launchPanel`、`actions.tour`、`changeVault` 和 `.launch-card`、`header`、`nav`、`searchCommands`、`actions.capture` 及 `.tabsbar`。正式产品功能的完整边界仍依规格验收。

## 验收

- [ ] 在真实新库、全关、显式启用和重开后对照[冷启动](../../../../../../../../tests/e2e/workflows/plugin-cold-start.spec.ts)，不能闪现未启用入口。桌面最小窗宽 820 下见抽屉，821 恢复常驻，返回焦点和已调宽度不丢。
- [ ] 按[M05](../motion.md)复核已确认的交互。从 Huhu 标志开菜单再返回。量 37px 全高栏、28px 按钮、15px 图形和 30px 节距，核对上下分组、提示、短窗滚动、近距离换位与跨组定位。小屏在文字抽屉找到同一入口。
- [ ] 在外观页换主题，从设置返回工作台，核对栏底、标志、选中短线、底片、邮件点和悬停提示。系统明暗改变时保留当前项和焦点。
- [ ] 打开导览再退出。在有效演示资料库中用导航、命令、页签、关闭和恢复重走同一路径，状态按钮与最后一个页签没有重叠。
- [ ] 打开新建、捕获和切库，取消后保持原模块与输入。断开、窄窗、多行、无标签和聚焦模式能读到需要的状态，不会误拖窗口。
- [ ] 同视口、主题、字号和密度与已确认设计逐项对齐。按 J18–J20 复核键盘、可访问名称、可点击区域、紧凑与触摸布局。记录未覆盖条件。

现有定向验收入口为 [ux-shell-workbench](../../../../../../../../tests/e2e/workflows/ux-shell-workbench.spec.ts)、[t3-ui-04-shell](../../../../../../../../tests/e2e/workflows/t3-ui-04-shell.spec.ts)、[ui09-native-ime](../../../../../../../../tests/e2e/workflows/ui09-native-ime.spec.ts)、[workbench-baseline](../../../../../../../../tests/e2e/workflows/workbench-baseline.spec.ts)。按[执行边界](../plan.md)选择相关用例，缺少的行为检查在本项补齐。
