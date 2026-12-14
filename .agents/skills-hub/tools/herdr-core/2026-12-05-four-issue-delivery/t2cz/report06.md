# #21 05 公开 origin 远程 CLI 回执

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery`
- terminal_address — `t2cz`，Lead `t2cw`
- 任务文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2cz/task06.md`
- 回执文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2cz/report06.md`
- 原票 — [05-headless-cli-and-control](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-21-web-h5-unified-host/tasks/05-headless-cli-and-control.md)
- 业务验收报告 — `.agents/dev/changes/2026-12-05-issue-21-web-h5-unified-host/evidences/05-headless-cli-and-control.md`，由 Lead 汇总
- 执行结果 — `done`，从公开路由交接 `eaf0812035f15d53d9c8a93cc43e7449b1ec7d6c` 接手，按同轮最终 `webSessions` 导出复测

## 成果

- `call`、`operation`、`capabilities list`、`ssh upload`、`ssh download` 和 `ssh cancel-upload` 共用一个连接入口及 Commander 选项。公开目标复用 Host 配置的 HTTP(S) 根 origin 校验，拒绝用户信息、非根路径、query 和 fragment。公开请求只从 `HUHU_ACCESS_KEY` 取 Tool Key。原 `http://127.0.0.1:<port>` 显式隧道按原非默认端口条件使用 `HUHU_CLI_TOKEN`，HTTPS 即使指向同一回环 IP 也走公开凭据。没有 `--engine` 时沿用本地 Vault 连接。两种显式模式在发请求前选定一次，拒绝后不重新选择凭据。[connect.ts](../../../../../../apps/cli/src/connect.ts)
- 六处帮助均显示两种地址和凭据规则，`--engine` 仍与 `--vault` 互斥。SSH 分块、校验、发布、取消，以及操作回执继续走已有能力契约和 CLI 共享 HTTP 客户端。该客户端的 `redirect: "error"` 适用于发现、调用、回执查询及所有 SSH 请求。[main.ts](../../../../../../apps/cli/src/main.ts) · [call.ts](../../../../../../apps/cli/src/commands/call.ts) · [ssh-files.ts](../../../../../../apps/cli/src/commands/ssh-files.ts)

## 定向验证

使用 `temp/dev/2026-12-05-program-issues-21-24-25/runs/unit-one <测试文件>` 逐文件运行，共 25 项通过。

| 文件 | 通过 | 证据 |
| --- | ---: | --- |
| `apps/cli/test/public-engine.test.ts` | 6 | [最终接口运行日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/apps_cli_test_public-engine.test.ts.1796477382420446817.log) |
| `apps/cli/test/cli.test.ts` | 17 | [运行日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/apps_cli_test_cli.test.ts.1796477226398501398.log) |
| `apps/cli/test/ssh-client-files.test.ts` | 2 | [运行日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/apps_cli_test_ssh-client-files.test.ts.1796477163488083580.log) |

- 新测试通过真实 `apps/cli/src/bin.ts` 子进程与本机实际监听端口，复用公开 Router、`registerCapabilityHttp`、Dispatcher、持久 Tool/Web Key 和 OperationReceipts。按实际代次构造并清退 `WebSessions`，用新增的 `createPublicWebSessionHttp` 接入必填 `webSessions`。验证合法 Web Key 可登录且不能替代 Tool Key，缺 Key 时接收端无请求，错误 Key 及未开放能力失败，无本机 token 重试。验证两种操作查法、重试和原回执一致，SSH 双向字节、摘要、回执和取消，两个重定向请求均未到达目标端口。另复用仓库 TLS 夹具验证 HTTPS 入口。测试只使用本机端口和临时凭据，未打印 Key。SSH 的公开业务响应由受控能力夹具提供，已有 SSH 用例补证原隧道的真实 SSH 后端与中断清退。[public-engine.test.ts](../../../../../../apps/cli/test/public-engine.test.ts)

## 未运行的验证与接续

未运行 E2E、构建、发行包、类型检查、Lint 或全量验证。CLI 六处远程调用已可交回。公开 Host 的实际 `boot` 装配、前台 `serve`、本机 control 和 Key 管理依照后续交接。待 Lead 整合后运行 `tests/e2e/workflows/headless-control.spec.ts`「远程 CLI 的回执与重定向」，按整票验收「同一 writer 和两种 Key」。正式 CLI 由现有 `pnpm --filter @huhu/cli build` 输出 `apps/cli/dist/cli.mjs`，用 Node 24+ 及已启动的公开 Host、已开放的测试能力、有效 Tool Key 验收。当前源码测试无需构建。[CLI 构建入口](../../../../../../apps/cli/scripts/build.mjs)

## Lead 验收

六处 CLI 入口提交 `7313daf2828072d970b0678212f920954a9e0583`。Lead 在 `d4a33fe3` 复验 CLI 类型、6 个真实子进程用例和编译构建。
