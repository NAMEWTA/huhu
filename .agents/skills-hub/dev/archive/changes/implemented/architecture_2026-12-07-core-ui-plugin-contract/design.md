# 核心 UI 插件契约的实现架构

这项改造收紧现有 React 工作台的作者接口。用户在任务页按下圆形快捷提交时，提交哪份草稿、是否可写、失败后如何重试由 Tasks 决定。动作的可访问名称由插件传入，焦点、按下反馈、忙碌态和触屏命中区由核心控件兑现。Electron 和浏览器挂载同一个工作台。以下生产边界复核于 `main@18aa6bea`。[桌面入口](https://github.com/NAMEWTA/huhu/blob/18aa6bea6be8d15c80997ef41e80649ad5c7f8d8/apps/desktop/src/renderer/main.tsx#L74) · [Web 入口](https://github.com/NAMEWTA/huhu/blob/18aa6bea6be8d15c80997ef41e80649ad5c7f8d8/apps/web/src/main.tsx#L170) · [Tasks 原有提交](https://github.com/NAMEWTA/huhu/blob/18aa6bea6be8d15c80997ef41e80649ad5c7f8d8/plugins/tasks/src/ui/TaskQuickAdd.tsx#L165)

## 从注册到用户操作

| 模式与代码所有者 | 实施落点 | 可观察边界 |
| --- | --- | --- |
| 组合根与注册表。双端入口 → `packages/workbench-app` → `@huhu/workbench` | `WorkbenchShell` 装配已知插件的贡献，`ContributionRegistry` 统一管理模块、设置、命令和首页卡片。现有 `PluginFilter` 读取 Engine 的 `plugins.list` 并更新可见集合。 | 清单尚未就绪时只有内核贡献可见。启停、切库和掉线后用当前 Vault 的投影刷新页面；业务写入的授权和撤销仍由 Engine/#25 按调用入口执行。核对“旧标签仍打开时触发操作”以及“恢复后只出现一份贡献”两条路径。[装配与过滤](https://github.com/NAMEWTA/huhu/blob/18aa6bea6be8d15c80997ef41e80649ad5c7f8d8/packages/workbench-app/src/workbench.tsx#L58-L76) · [注册表及快照](https://github.com/NAMEWTA/huhu/blob/18aa6bea6be8d15c80997ef41e80649ad5c7f8d8/packages/workbench/src/contributions.ts#L101-L199) · [#25](../feature_2026-12-05-issue-25-plugin-default-enabled/spec.md) |
| React 组合与控制反转。`plugins/<id>/src/ui/` → `@huhu/ui` | 模块组合组件、传状态和动作回调。普通操作复用 Button/IconButton、菜单、分隔条及页面骨架。核心执行焦点管理与交互反馈；插件在提交时复核业务状态，经已有能力入口产生一次副作用。 | 开菜单后权限改变、来源被停用或触发项已删除时，动作须服从最新业务状态；关闭菜单后仍有可操作的返回目标。取消、禁用、只读和快速连按的写请求次数可检验。[现有核心按钮](../../../../../../../packages/ui/src/components/ui.tsx) · [UI02](tasks/02-menus-feedback-and-focus.md) |
| 观察者与渲染适配器。主题在 `packages/ui`，单域引擎在所属模块 | `AppearanceController` 更新根外观并发出 `APPEARANCE_CHANGED`。Ledger 将语义色和动效偏好转换为 ECharts 配置，OK 映射限于编辑器内容根；HomeCLI 和 SSH 共用 `TerminalView`。 | 改主题时当前选中项、草稿及会话输出继续保留。关闭/停用时，拥有订阅或引擎实例的组件负责清理。图表浮层之外的工具栏、Dialog 与反馈沿用核心控件。[外观事件](../../../../../../../packages/ui/src/theme.ts) · [图表更新及释放](../../../../../../../plugins/ledger/src/ui/LedgerChart.tsx) · [共享终端](../../../../../../../packages/ui/src/components/TerminalView.tsx) · [编辑器映射](../../../../../../../packages/editor/src/rich/token-map.css) |

## 上游模式的取舍

- **DeepSeek Harness** 的侧栏插件按上下文生成菜单动作，选中后还会重读当前可关闭的标签。宿主 `MenuOverlay` 接受动作、焦点返回和关闭回调，渲染同一菜单。这给 UI02 一个直接可复用的分工：由业务在执行时检查目标，由宿主处理选项、键盘和焦点。在 Huhu 以现有贡献注册与 React 组合接入，避免再建立 Cordis 注册系统。[侧栏动作](https://github.com/deepseek-ai/deepseek-harness/blob/fcc0ad462172522aaf5c93a7b2e01f6b9f0b0159/packages/client/ui-sidebar-right/src/client/index.ts#L141-L163) · [菜单渲染](https://github.com/deepseek-ai/deepseek-harness/blob/fcc0ad462172522aaf5c93a7b2e01f6b9f0b0159/packages/client/ui-context-menu/src/client/View.tsx#L45-L62) · [样式所有权](https://github.com/deepseek-ai/deepseek-harness/blob/fcc0ad462172522aaf5c93a7b2e01f6b9f0b0159/docs/web-styling.md#component-rules)
- **Grafana** 的 `setPanelOptions` 接收配置构建函数，在打开选项面板时应用。Table 用同一个构建器声明显示表头的标准开关、冻结列数量，也能为分页登记专用编辑器。Huhu 采纳标准控件集中维护、局部专业区域可替换的分工：设置页继续用现有 React 设置组件，ECharts 等例外登记到具体文件、表面、主题输入与释放动作。插件作者无需引入新的设置描述语言或面板运行时。[选项构建函数](https://github.com/grafana/grafana/blob/92f1fba9b4b6700328e99e97328d6639df8ddc3d/packages/grafana-data/src/panel/PanelPlugin.ts#L226-L264) · [真实 Table 调用](https://github.com/grafana/grafana/blob/92f1fba9b4b6700328e99e97328d6639df8ddc3d/public/app/plugins/panel/table/module.tsx#L175-L224)

## 目录与交付次序

| 改动目录 | 谁写、怎样验 |
| --- | --- |
| `packages/ui/src/themes/`、`styles/`、`components/`、`src/index.ts` | UI01 盘点并明确公共语义，UX02/03 负责已定案动效与原语，UI02 接第一个业务动作。相同文件交给同一写者。主题生成物由既有生成器产生；控件、卡片、徽标、浮层按形状角色取值，普通插件只组合公开入口。 |
| `plugins/<id>/src/ui/`、`packages/workbench/`、`packages/workbench-app/`、双端入口 | UI03–07 与各域 UX 票合写。UX 票描述的按下、展开、切换、悬停和反馈经核心部件交付；业务布局使用本域容器与公开间距，专业引擎在登记的画布内适配动效。保留既有七层 CSS 的顺序，区分组件层、壳层与模块层。 |
| `scripts/`、既有 lint/CI、`skills/huhu-dev/references/` | UI08 在调用方全部切换后用现有类型、PostCSS/Stylelint/Oxlint 与夹具落实边界。覆盖真实入口及反向泄漏，诊断定位到文件和写法。UI09 与父批次在同一候选核对业务、外观与门禁。 |

UI01 就可以登记现有任意样式透传与旧选择器，按消费者分配到模块票。每次替换该调用时一并清理它的私有覆盖；最后一个消费者交接后，UI08 同批收窄公开导出、删除过宽入口并启用全仓规则。治理范围是此批的十个 UI 插件及宿主；未来插件从届时公开的作者接口接入并在其自身 Change 验收。[原型适用范围](prototype-review.md) · [项目代码约束](../../../../../../../AGENTS.md) · [现行 CSS 层与命名](../../../../notes/context/design-system.md) · [九张任务票](plan.md)
