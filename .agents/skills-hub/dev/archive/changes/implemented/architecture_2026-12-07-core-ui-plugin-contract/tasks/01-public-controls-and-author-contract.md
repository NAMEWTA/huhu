# UI01 · 在三个页面复用同一控件契约

用户用键盘操作外观设置中的实际控件，插件作者能用具名变体表达同一角色。登记十个插件和宿主的生产入口、设置、卡片、辅助窗口、专业适配及现存绕行写法，为后续各票提供逐项清单。

[规格 AC1、AC4、AC6](../spec.md#实际验收) · 已签版本 `aceeaddf9a42` [P1](../prototype-review.md#p1) · [七项统一编排](../../process_2026-12-05-program-issues-21-24-25/program.md)

## 接手与写入边界

无前置实施票。以现有设置、任务快速添加与邮件工具栏中同角色操作为样本。区分 #27 圆形提交、完成操作、装饰色点与普通按钮，登记既有核心部件、所需变体、名称和可见/命中尺寸；UI03 接任务调用，UI09 实测。见[形状与命中区契约](../spec.md#插件作者的日常用法)。

以现有 ui.tsx、主题生成器和布局部件为入口。复用 AppearanceController，把公共语义、布局档位、受控 ref、aria、表单事件与只供核心的内部样式入口区分清楚。挑选外观设置里的一个实际调用先采用，向 UI07 交出文件再改其余页面。与 UX02 分开写共享类型和动效数值。需要收窄现用的大接口时，先在集成工作中完成所有调用的同批替换，UI08 负责最终删除；不发布半套 API。

当前代码入口 [index.ts](../../../../../../../../packages/ui/src/index.ts) · [ui.tsx](../../../../../../../../packages/ui/src/components/ui.tsx) · [tokens.css](../../../../../../../../packages/ui/src/styles/tokens.css) · [index.ts](../../../../../../../../packages/ui/src/themes/index.ts) · [AppearancePage.tsx](../../../../../../../../packages/workbench/src/settings/AppearancePage.tsx) · [contributions.ts](../../../../../../../../packages/workbench/src/contributions.ts)。

## 通过条件

- [ ] 在既有设置调用及复用它的组件样例中，同一普通动作能表达 label/ref/disabled/loading 与回调。无效外观参数有失败样例，普通网格合法。
- [ ] 设置实例与同参数的组件样例随核心焦点值改变。记录 Tasks、Mail、Settings 三处同角色、相同密度及状态的现状。UI03/04 接手插件真实调用，三页面联动由 UI09 在最终候选验收。
- [ ] 清单逐项列出贡献根、角色、当前所有者及承接票。十个 UI 插件之外，内核登记的可选插件 `mcp` 无独立 React 模块，按 #25 单列；宿主 `kernel` 提供始终可达的管理入口。

实施者完善受影响用例并只运行定向单测。浏览器、全仓检查及共享验收由 Lead 串行执行。已有验证入口 [control-feedback.test.tsx](../../../../../../../../packages/ui/test/control-feedback.test.tsx) · [t3-ui-01-controls.spec.ts](../../../../../../../../tests/e2e/workflows/t3-ui-01-controls.spec.ts)。
