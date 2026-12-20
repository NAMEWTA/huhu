# 核心插件验收

Windows 11，82ebca80 加本次工作区差异。定向单测按文件逐一运行 `pnpm exec vitest run <路径>`。以下结果按文件去重。

| 测试路径 | 通过 | 覆盖 |
| --- | ---: | --- |
| packages/kernel/test/builtin-plugin-defaults.test.ts | 1 | 十个目录的清单和默认启停 |
| plugins/mcp/test/mcp-routing.test.ts | 15 | 末次路由复核、授权与取消 |
| plugins/mcp/test/mcp-sources.test.ts | 27 | 27 项声明一致，真实传输、OAuth、审批、策略与回读 |
| plugins/mcp/test/tool-directory.test.ts | 5 | 筛选、预览、恢复与保存 |
| plugins/mcp/test/mcp-sources-panel.test.ts | 6 | 目录失败、删除预览及过期响应 |
| packages/workbench-app/test/system-motion.test.tsx | 22 | 网关切换、管理界面草稿、焦点与撤销 |
| packages/workbench/test/plugin-order.test.ts | 2 | 默认顺序、过滤留位与已保存偏好 |
| packages/workbench/test/plugin-center.test.tsx | 10 | 排序、开关和回读 |
| plugins/notes/test/links-rewrite.test.ts | 13 | 链接改写 |
| plugins/tasks/test/shared.test.ts | 9 | 输入指纹、日期及任务分类 |
| apps/engine/test/plugin-startup.test.ts | 6 | 不启动预热、按库启停、按需激活与冷声明 |

本表 116 项，另有文件监听 11 项通过、3 项受平台限制跳过。合计 127 通过，无失败。部分 React 测试有 act 警告。首轮 MCP 包类型检查发现从桌面移入的 Promise.withResolvers 测试需要支持相应的类型库，补充 ES2024.Promise 后全仓 `pnpm typecheck` 通过。

隔离桌面以 Playwright 单 worker 运行 `tests/e2e/workflows/mcp-aggregation.spec.ts` 的 P3 来源添加与发布、P7 未支持客户端能力、桌面与 Web 窄窗大字号、P4 Web 预览导入导出，4 项通过。与桌面验收记录合计 8 项端到端测试通过。没有在本机运行全量套件。

`pnpm build` 为两个宿主独立输出 McpSection 的 JS 与 CSS。只有打开对应页面才加载管理视图。不会在其他网关分区启动这组目录、凭据与授权查询。未对比冷启动耗时。首轮 Electron 本地环境准备未命中缓存，停止该下载后改用已缓存的 44.9.1 安装文件。`pnpm knip` 通过。
