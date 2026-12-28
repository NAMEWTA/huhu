# 随 Huhu 源码交付的内置插件

工作台的侧栏模块、设置页和首页卡片随应用打包，在工作台启动时注册。用户要这类界面时，需要修改 Huhu 源码并交付应用构建。知识库 `plugins/notes/` 提供模块、首页卡片和 Engine 能力。设置页的注册方式可参考 `plugins/versioning/src/ui/contributions.tsx` 中的 `settingsPages`。以下路径均从 **Huhu 源码根目录** 起算。

| 接入点 | 可参照的实现 | 编写新插件时要做的事 |
| --- | --- | --- |
| 工作区包和清单 | `plugins/notes/package.json`、`plugins/notes/huhu-plugin.json` | 在 `plugins/<id>/` 创建工作区包，使用 `@huhu/plugin-<id>` 和 `origin: "builtin"`。导出 `./manifest`、`./engine`、`./ui-meta` 和 `./ui`，按需提供 `./ui-widget`、`./ui-settings` 与 `./shared`。清单的 `contributes` 列出实际提供的模块、设置页、命令、卡片或能力 ID。 |
| 内置插件登记 | `packages/contracts/src/builtin-plugin-meta.ts` | 在 `builtinPluginMeta` 登记插件 ID、包名、样式前缀、默认启用、依赖、激活与页面保留策略。核对这些值与清单及两端的登记一致。桌面打包配置从这里取内置插件包名。 |
| 业务能力 | `plugins/notes/src/engine/index.ts` | 用 `defineCapabilityDescriptor` 声明能力名、插件归属、作用域、风险、开放策略和 Zod 输入输出。在 `apply(ctx, api)` 中用 `api.defineCapability(bindCapability(描述符, 处理函数))` 绑定同一个描述符。业务逻辑可像 Notes 一样放在服务中。 |
| Engine 启动 | `apps/engine/src/builtin-engine-registry.ts`、`apps/engine/package.json` | 引入工作区依赖，登记 `meta`、`capabilities` 和 `create`。由 `create` 返回解析后的清单和 `apply`。`boot.ts` 统一声明能力并调用 `registerBuiltinPlugins`。由传入的 `api` 使用 Vault、事件和插件服务。为插件自建的监听器、定时器等用 `ctx.effect` 返回清理函数。 |
| 工作台注册 | `plugins/notes/src/ui/contributions.tsx`、`packages/workbench-app/src/builtin-ui-registry.ts` | 在 `@huhu/workbench-app` 声明插件依赖。参考 `createNotesContributions`，通过 `./ui-meta` 登记模块、命令、设置页和卡片的元数据。用 `deferredUi` 按需载入实际组件，主页面通过 `withFeatureSkin` 加载所需样式，对照同目录 `feature-skin.ts` 选择适用的样式组。 |
| 首页卡片（如需） | `plugins/notes/src/shared/home-widget.ts` | 用 `defineHomeWidget` 定义卡片 ID、归属、尺寸、配置和所用能力。在 Engine 登记项的 `homeWidget` 填写 `order` 和 `definition`，供 `registerHomeWidgets` 汇总。UI 用 `defineHomeWidgetContribution` 绑定组件，并提供解析过的清单作为 `homeWidgetSource`。 |

需要可编辑的卡片配置时，参考 `plugins/tasks/src/ui/HomeWidget.tsx` 的 `TasksHomeWidgetConfig`。读取当前实例的 `config`，遵循 `disabled`，用 `onChange` 更新看板草稿。点 **完成** 只关闭设置，整板写入交给 **保存布局**。若允许复制，用两个同名实例分别修改配置，核对取消编辑能恢复原值，保存后重开能分别读回。

## 区分启用、运行与开放

在清单中用 JSON 布尔值声明 `defaultEnabled`。省略或写 `false` 时，跟随默认的 Vault 会关闭该插件。需要开箱即用且无需额外配置的功能才写 `true`，并说明理由。当前 Vault 的手动启停优先于清单，恢复插件默认后才重新随清单取值。

`activation` 控制期望开启后的启动时机。默认 `vault-open` 会在打开 Vault 时协调启动，`on-demand` 等到获准调用插件声明的能力时才启动。在桌面端 **MCP 管理 → 工具目录 → 工具** 设置 CLI 和 MCP 共用的工具开放范围。

插件中心行尾开关和详情开关表示 `desiredEnabled`。加载失败、等待依赖和按需激活时，实际运行状态可能不同。复用工作台现有的 `plugins.setEnabled` 和 `plugins.resetToDefault` 流程，保留依赖确认、写入保护和失败原因。可从 `packages/workbench/src/plugins/usePluginCenterActions.ts` 对照。新建资料库的默认集合由 `packages/kernel/test/builtin-plugin-defaults.test.ts` 验证。十项内置插件分别在 `plugins/<id>/huhu-plugin.json` 声明自身。以 MCP 管理为例，清单位于 `plugins/mcp/huhu-plugin.json`，来源和策略由 `src/engine` 处理，管理界面由 `src/ui` 提供。插件中心和左栏共用 `packages/workbench/src/plugins/plugin-order.ts`，界面顺序独立于引擎依赖顺序。

## 约束插件边界

- `engine` 持有文件、授权和生命周期。不要从这里引入 React、插件界面或工作台。能力暴露和服务状态分开检查。
- `ui` 调用工作台的宿主接口和能力客户端，复用 `@huhu/ui` 的按钮、菜单、表单和反馈。颜色取主题变量，正文、列表和次要信息分别使用 `--fs-body`、`--fs-list`、`--fs-meta`。界面继承 `--font-ui`。局部布局写入 `@layer modules`，避免跨包选择器改写控件。
- 可选的 `shared` 只放两端都能使用的数据契约、规则和纯函数。跨包使用公开导出，禁止共享代码反向导入引擎、界面或 Node 模块。用根目录的 `pnpm lint` 核对这些约束。

## 保持两个宿主的操作一致

改渲染进程或共享前端前，按 Huhu 根 `AGENTS.md` 的 Web 指南核对目标环境。组件沿用 `@huhu/ui` 和工作台的 Engine 客户端。桌面专用操作走已有的 `window.huhuHost` preload 接口，共享界面通过现有宿主封装判断能力是否可用。

同一对象的操作放在同一行。少量动作可以用 `RowActions`，放不下时沿用同一份命令生成操作菜单。插件列表的手柄改变显示顺序，行尾开关才改变启用状态。新增模块时正确声明 `plugin` 归属，只有系统模块使用 `kernel`。

同一行需要选择详情和立即执行动作时，分别提供可聚焦的控件。键盘操作行尾开关不应连带选中该行。状态同时提供文字或图标含义，不能只靠底色。表单在窄屏核对换行、选项列表滚动和提交按钮可达性。涉及折叠的设置时，核对收起后提交的真实值。

## 用具名控件添加表单动作

以笔记插件为例，调用方可将下列表单的 `onCreate` 接到 `notes.create`，提供笔记名称和正文。用 `pending` 表示写入状态。

```tsx
import { Field } from "@huhu/ui";
import { Button } from "@huhu/ui/controls";
import { useId } from "react";

export function NoteForm({ onCreate, onCancel, pending }: { onCreate(body: string): void; onCancel(): void; pending: boolean }) {
  const bodyId = useId();
  return (
    <form
      className="notes-create-form"
      onSubmit={(event) => {
        event.preventDefault();
        const body = new FormData(event.currentTarget).get("body");
        if (!pending && typeof body === "string" && body.trim()) onCreate(body.trim());
      }}
    >
      <Field label="收集内容（必填）" htmlFor={bodyId}>
        <input id={bodyId} name="body" required />
      </Field>
      <div className="notes-create-actions">
        <Button type="button" variant="ghost" onClick={onCancel}>取消</Button>
        <Button type="submit" variant="primary" loading={pending}>收集</Button>
      </div>
    </form>
  );
}
```

把下面两条规则加入插件已载入的 `modules` 层。表单拥有字段间距，动作容器拥有排列和换行。

```css
@layer modules {
  .notes-create-form {
    display: grid;
    gap: var(--space-3);
  }

  .notes-create-actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: var(--space-2);
  }
}
```

文字动作使用 `Button` 的 `primary`、`secondary`、`ghost` 或 `danger`。行、导航和内容卡片使用 `ContentButton` 的 `row`、`navigation` 或 `card`。任务完成用 `CompletionButton`，圆形提交用 `RoundSubmitButton`，从同一个入口导入。只有图标的动作使用 `@huhu/ui` 的 `IconButton` 并提供说明操作的 `label`。

页面框架、设置组、弹窗和菜单使用 `@huhu/ui` 的 `PageLayout`、`SettingsGroup`、`SettingsRow`、`Dialog` 或 `ActionMenu`。异步反馈通过 `useWorkbenchFeedback` 送到工作台。手写 `<button>` 或可点击的 `<div>` 会收到 `@huhu/ui/controls Button` 的替代提示。需要调节按钮位置时修改插件自己的容器，按钮的配色、圆角、焦点和动效由共享控件提供。

## 登记专业绘图表面

专业绘图的登记精确到适配器文件、绘图库、配置操作和允许的角色。沿用 `scripts/ui-author-policy.mjs` 的 `drawingSurfaces`，在维护该规则的变更中登记新适配器。账本的 `LedgerChart.tsx` 和 `LedgerCanvas.tsx` 已登记 ECharts 的 `setOption`，可从宿主读取语义绘图色并配置图表。把图表旁的工具栏、筛选和菜单继续写成普通控件。相同绘图代码移到未登记的文件时，检查会报 `unregistered-drawing`。

## 提交前检查

改动内置插件登记时，运行 `node scripts/check-plugin-manifests.mjs` 核对清单、共享元数据和两端的实际登记。

在源码根执行 `node scripts/check-ui-authors.mjs`。检查从桌面渲染进程和 Web 工作台入口追踪可达的脚本与样式。它遇到违规会返回非零，并输出文件、行列、规则及替代写法。可单独运行该检查。根 `pnpm lint` 已包含它，CI 通过根 lint 执行。

在插件的 `test/` 下覆盖变更的业务行为，按根 `AGENTS.md` 定向运行具体测试文件。在实际入口核对清单、能力和界面能一起启用，停用后命令、视图和事件订阅均撤下。首页卡片还要核对能添加到看板，桌面与 Web 共享的行为分别从两个入口验证。
