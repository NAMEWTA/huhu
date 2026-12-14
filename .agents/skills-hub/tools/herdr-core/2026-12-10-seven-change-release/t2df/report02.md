# #21 03 访问 Key 与浏览器会话交付

执行者 t2df，Lead t2dd。检出为 /home/wta/projects/huhu/.agents/dev/worktree/four-issue-linux，分支 batch/seven-host。提交 `06364d1eaca13619ca397637b63fec61179734da`，父提交 `22162b04efb2c46a75326c3c0443234bd1fb7e59`。本票已就绪部分已提交，完整 Engine 启动和浏览器验收待 Wave 3 接线。

## 修改

- 复用格式 2 的 GatewayTokens、WebSessions 和公开 Host 能力注册，移除旧 gateway.tokens 管理能力、邀请服务及旧路由。实际调用方和夹具改用 access.keys.* 并在创建时指定用途。SSH 设置只列出可授权的 Tool Key。公开 Host 的管理能力继续拒绝 Tool 身份。
- Web 操作回执和普通幂等记录按 Vault 实例与稳定 Key 主体归属。新增真实写入、重开日志、同 Key 跨会话查询及异 Key 隔离断言。私有 WS 过滤传递主体。共享 EngineClient.readOperation 供工作台重登后读取原回执。
- 共享工作流改名为 tests/e2e/workflows/web-host.spec.ts，同步 Linux 验收脚本。保留 Homecli、看板重开和刷新保护。F06 用真实任务写入模拟响应丢失，覆盖重新输入原 Key、查询回执、显式恢复草稿和通过另一把 Key 的链接切换。P40 用例与 33155400 的原用例逐字节相同，SHA-256 为 62ffbc23e2dd337601cde7ab35d07e6eca6aaef8e42b2e1616a7bc84617b2c39。
- SSH Playwright 用例补充 Web Key 不出现在 SSH 授权列表的断言。前端改动前已执行 zh-modern-web-guidance 的 search 和 retrieve，读取 forms 指南。

## 已运行

每个文件单独通过 `/tmp/huhu-seven-run 12 pnpm exec vitest run <文件>` 获取共享锁并检查资源。9 个文件共 226 项通过，最终版本的 dispatcher 已复测。

| 文件 | 通过 |
| --- | ---: |
| packages/kernel/test/kernel-exposure.test.ts | 102 |
| packages/kernel/test/dispatcher.test.ts | 30 |
| packages/kernel/test/public-workbench.test.ts | 4 |
| packages/kernel/test/public-host-http.test.ts | 10 |
| packages/kernel/test/gateway-tokens.test.ts | 18 |
| packages/kernel/test/web-sessions.test.ts | 7 |
| packages/workbench/test/engine-client.test.ts | 50 |
| packages/workbench/test/browser-drafts.test.ts | 4 |
| apps/engine/test/public-host.test.ts | 1 |

## Wave 3 接线与未运行的验证

- apps/engine/src/boot.ts 由 Wave 3 单写者维护。54–55 行仍引用已移除的 WebShareService 和 registerWebShareCapabilities；796–802 行需用 createEnginePublicHost 与统一注册替代旧服务，接入文件、邮件、终端等宿主能力，并与私有入口共享 MCP 注册和会话资源。825、891 行需接新 Host 的停机和代次清理。909 行的本地控制入口需传入 host 和 keys。接线完成前，默认 Engine 启动路径仍受阻。上表 Engine 用例直接创建公开 Host。
- Lead 接线后运行 tests/e2e/workflows/web-host.spec.ts 全部四例，分别覆盖 #19 Homecli、两把 Key 与三个会话、F06 重登查询回执并恢复草稿、P40 保持工具授权后停用插件；运行 tests/e2e/ssh/prototype-workbench.spec.ts 的「SSH 设置分别保存主机使用范围和 CLI 配置管理权」。上述 E2E 本票均未运行。模块卸载前冻结草稿和在途 ID 的工作台接线由后续 09 联验。
- 旧 SSH 场景已切换到公开 Host 夹具，apps/engine/test/web-share.test.ts 随正常 Engine 启动接线后再验证。全仓类型检查、lint、全量测试、构建和安装包重启均留待 Lead 在整合版本验收。

Lead 已核对分支 06364d1e、旧入口删除与 P40 交接。旧 boot.ts 仍依赖本票删除的模块，合同与单文件通过不能证明整合可启动。分支先保留，待同一 boot 写者完成公开 Host 接线再合入可构建候选。
