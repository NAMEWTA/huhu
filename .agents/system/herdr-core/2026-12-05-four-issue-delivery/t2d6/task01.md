# #25 02 真实 Vault 启动协调

你是单票实施者。Lead 已接收用户对所有原型与产品方案的确认。十一项实际内置清单和逐条断言现已提交 3db84558，P01/P02 位于 8edc33d4，Vault 偏好与拓扑基础在 ac85bc5e、d52828b6。直接完成 .agents/dev/changes/2026-12-05-issue-25-plugin-default-enabled/tasks/02-preferences-and-startup-reconcile.md 的剩余全部交付，覆盖 P04/05/08–12/16/41/42 的适用部分。按 spec、design 与该票证据复用已有代码。通过真实 Engine 启动，验证内置和外部在私有 listener 前后按期望及依赖协调、按需等待、重复与两 Vault 隔离；清除旧启停存储、读取与启动循环，明确写权及新夹具，不留旧别名。并行盘点并逐处更新真正受 K2 影响的 Vitest 前置，E2E 当下只交接（07 改）。请在本次完成整张 02；衔接 03/04 时先如实反馈 02 的范围、SHA 由 Lead 固化。已批准独占 apps/engine/src/boot.ts（插件协调及对应入口）、PluginManager、ExposureStore、ExternalPlugins（admission 部分）、Kernel/Engine 管理接线及相关用例与业务 Vitest 夹具；如内部 API 必须同时接上现有调用者以保编译和可用性，请一起调整。#24 worker 保有计划存储，#27 worker 保有 Tasks UI，Lead 保有 CLI 命令与服务端凭据、批次文档。无需等待产品决定。

遵循根 AGENTS.md 和实际资源约束。每次仅一个受影响 Vitest，经 temp/dev/2026-12-05-program-issues-21-24-25/runs/unit-one 串行，E2E 只写不跑。不要运行构建/类型检查/安装、提交或再派发。完成后写同目录 report01.md（含文件、测试原始日志、下游接口、未运行项），hc 回告 Lead。实际阻塞尽早回告。工作目录为当前共享主检出，不覆盖别人的改动。
