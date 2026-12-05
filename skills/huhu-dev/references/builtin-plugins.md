# 随 Huhu 源码交付的内置插件

工作台的侧栏模块、设置页和首页卡片随应用打包，在工作台启动时注册。用户要这类界面时，需要修改 Huhu 源码并交付应用构建。收件箱 `plugins/inbox/` 提供模块、首页卡片和 Engine 能力。设置页的注册方式可参考 `plugins/versioning/src/ui/index.tsx` 中的 `settingsPages`。以下路径均从 **Huhu 源码根目录** 起算。

| 接入点 | 可参照的实现 | 编写新插件时要做的事 |
| --- | --- | --- |
| 工作区包和清单 | `plugins/inbox/package.json`、`plugins/inbox/huhu-plugin.json` | 在 `plugins/<id>/` 创建工作区包，使用 `@huhu/plugin-<id>` 和 `origin: "builtin"`。按实际用途导出 `./manifest`、`./engine`、`./ui` 和需要共享的 `./shared`。清单的 `contributes` 列出实际提供的模块、设置页、命令、卡片或能力 ID。 |
| 业务能力 | `plugins/inbox/src/engine/index.ts` | 用 `defineCapabilityDescriptor` 声明能力名、插件归属、作用域、风险、开放策略和 Zod 输入输出。在 `apply(ctx, api)` 中用 `api.defineCapability(bindCapability(描述符, 处理函数))` 绑定同一个描述符。业务逻辑可像 Inbox 一样放在服务中。 |
| Engine 启动 | `apps/engine/src/boot.ts`、`apps/engine/package.json` | 引入工作区依赖，先用 `registry.declareDescriptors` 登记描述符，再用 `plugins.register` 注册解析后的清单及 `apply`。由传入的 `api` 使用 Vault、事件和插件服务。为插件自建的监听器、定时器等用 `ctx.effect` 返回清理函数。 |
| 工作台注册 | `plugins/inbox/src/ui/index.tsx`、`packages/workbench-app/src/workbench.tsx` | 导出与清单一致的 `contributions` 并在工作台的 `ContributionRegistry` 注册。按目标检索已有 `modules`、`settingsPages` 或 `homeWidgets` 贡献。在 `@huhu/workbench-app` 声明插件依赖，并核对 `apps/desktop/electron.vite.config.ts` 的 Engine 源码打包列表。 |
| 首页卡片（如需） | `plugins/inbox/src/shared/home-widget.ts` | 用 `defineHomeWidget` 定义卡片 ID、归属、尺寸、配置和所用能力。Engine 将共享定义传给 `registerHomeCapabilities`，UI 用 `defineHomeWidgetContribution` 绑定组件，并提供解析过的清单作为 `homeWidgetSource`。 |

在清单中用 JSON 布尔值声明 `defaultEnabled`。省略或写 `false` 时，跟随默认的 Vault 会关闭该插件。需要开箱即用且无需额外配置的功能才写 `true`，并说明理由。当前 Vault 的手动启停优先于清单，恢复插件默认后才重新随清单取值。

`activation` 控制期望开启后的启动时机。默认 `vault-open` 会在打开 Vault 时协调启动，`on-demand` 等到获准调用插件声明的能力时才启动。CLI 或 MCP 的工具开放由能力网关单独管理。

改渲染进程或共享前端前，按 Huhu 根 `AGENTS.md` 的 Web 指南核对目标环境。组件沿用 `@huhu/ui` 和工作台的 Engine 客户端。桌面专用操作走已有的 `window.huhuHost` preload 接口，共享界面通过现有宿主封装判断能力是否可用。

在插件的 `test/` 下覆盖变更的业务行为，按根 `AGENTS.md` 定向运行具体测试文件。在实际入口核对清单、能力和界面能一起启用，停用后命令、视图和事件订阅均撤下。首页卡片还要核对能添加到看板，桌面与 Web 共享的行为分别从两个入口验证。
