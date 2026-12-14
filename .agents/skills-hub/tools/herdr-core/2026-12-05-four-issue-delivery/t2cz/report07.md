# #21 08 流式文件传输与 SSH 领域接点回执

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery`
- terminal_address — `t2cz`，Lead `t2cw`
- 任务文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2cz/task07.md`
- 回执文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2cz/report07.md`
- 原票 — [08-browser-file-transfer-and-preview](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-21-web-h5-unified-host/tasks/08-browser-file-transfer-and-preview.md)
- 执行结果 — `done`，覆盖通用流式传输、生产 SSH 领域适配及定向验证。基于 `eaf08120` 和 `20bef4a2` 的公开路由和会话，按 [传输与 SSH 接口交接](transfer-integration.md) 对齐最终接口。

## 实现

- `TransferHandles` 直接持有当前物理 Vault 的真实 Web principal 和模块的资源撤销信号。UUID v4 句柄按方向在同步领取时消费，仅签发会话能领取。同会话并发请求至多一个领取成功。默认在签发后十分钟内有效，过期、注销、撤销 Key 或原资源关闭会使未领取句柄失效。领取后的请求由会话、资源与 HTTP 连接的取消信号控制。[transfer-handles.ts](../../../../../../packages/kernel/src/server/transfer-handles.ts)
- `GET` 按 HTTP 写入背压拉取模块字节。已知大小时设置 Content-Length，保留最后一块直到模块的 EOF 核验完成，写出部分响应后的错误会中止连接。附件名写入 ASCII 和 UTF-8 参数，缺少可信 MIME 或遇到可执行文档类型时使用通用二进制类型。传输响应带 `no-store` 和 `nosniff`。`PUT` 检查 octet-stream、声明和实收长度，在私有目录独占暂存，完整写入后才调用模块提交。结束、拒绝或断开均清理本次暂存。[transfer-http.ts](../../../../../../packages/kernel/src/server/transfer-http.ts)
- SSH 的 `prepareBrowserDownload(session, { fileSessionId, remotePath, expectedRevision }, signal)` 使用已存在的 Workbench 文件会话，签发前获取远端普通文件的名称、大小和修订，沿用 512 MiB 上限。开始传输时检查签发修订，沿用同一条实际 SFTP 通道的分页、取消和整文件摘要核验。适配器逐块解码已有分页的 Base64，HTTP 端传送二进制。关闭原文件会话会撤销相关下载。[workbench-downloads.ts](../../../../../../plugins/ssh/src/engine/workbench-downloads.ts) · [SSH Engine 入口](../../../../../../plugins/ssh/src/engine/index.ts)

## 定向验证

通过 `temp/dev/2026-12-05-program-issues-21-24-25/runs/unit-one <测试文件>` 一次一个文件运行，22 项通过。

| 文件 | 通过 | 证据 |
| --- | ---: | --- |
| `packages/kernel/test/transfer-http.test.ts` | 6 | [运行日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_kernel_test_transfer-http.test.ts.1796478638281707582.log) |
| `plugins/ssh/test/browser-transfer.test.ts` | 3 | [运行日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_ssh_test_browser-transfer.test.ts.1796478651373410342.log) |
| `plugins/ssh/test/transfer-publication.test.ts` | 13 | [运行日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_ssh_test_transfer-publication.test.ts.1796478620240238383.log) |

- 实际公开 HTTP 与 Web 登录用同一物理实例和监听代次，测试通过 `generation.principal(caller, subject)` 得到与 cookie 认证相同的活动对象。覆盖并发一次性、交叉会话、方向、过期、撤销、UTF-8、安全 MIME、暂停读取产生的背压、复核失败及上传超限和断开。用真实 ZIP 导入核对文件哨兵和暂存清理。另用故障注入验证 ENOSPC 映射为 507 及暂存清理。[HTTP 回归](../../../../../../packages/kernel/test/transfer-http.test.ts) · [真实会话夹具](../../../../../../packages/kernel/test/fixtures/public-transfer.ts)
- 受控 SFTP 通过真实监听端口传输 34,603,025 字节，收到的 SHA-256 与源一致，值为 `fb2dd30ddb0973d78101cf2d53ddf7520ee4fbfaf185768f5d6e41aa3f24daea`。客户端逐块增量校验，观测到的单块低于 512 KiB。真实 SFTP 用例还验证签发前和签发后修订变化、原文件会话关闭，以及浏览器请求取消后通道归还。[SSH 回归](../../../../../../plugins/ssh/test/browser-transfer.test.ts)

## 生产接线

- Lead 从 Kernel 根导出 `TransferHandles`、`createTransferHttpHandler`、`AuthorizedDownload`、`AuthorizedUpload`、`StagedUpload` 与 `TransferHttpOptions`。每个物理 Vault 构造一个 `TransferHandles(vaultInstance)`，外层 Router 传入 `handlers.transfer = createTransferHttpHandler({ handles, webSessions, stagingRoot })`。暂存根由 Engine 提供，使用现有私有运行目录，公开请求只有句柄与字节。
- SSH 继续由工作台 `ssh.fileSessions.open` 获取文件会话，`ssh.fileSessions.properties({ fileSessionId, path })` 获取原修订。已授权的 Web 工作台句柄签发入口从当前监听代次按已认证 `caller`／`subject` 取得 principal，调用已运行的 `ssh.apply(...).prepareBrowserDownload(principal, { fileSessionId, remotePath, expectedRevision }, invocationSignal)`，将返回的授权对象交 `handles.issue` 并返回句柄。该入口沿用既有工作台文件会话权限与插件启停，不加入 Tool 开放目录。原 CLI 和外部工具继续使用 `ssh.sftp.download` 的分块入口。
- 数据包生产签发留给受控的导入入口。校验会话、目的地、授权与允许上传的大小后签发 `AuthorizedUpload`，`complete({ path, size }, signal)` 仅消费该次已完成暂存，交现有数据包业务及其 KnowledgeAccess、staging 钩子和 #24 排除规则。当前测试使用实际包导入核心，生产 Web 数据包能力及工作台按钮仍等接线。

## 未运行的验证

未运行 E2E、真实浏览器保存、正式数据包工作台入口、真实磁盘耗尽、类型检查、构建、全量或形式化验收。后续由 Lead 在 boot 接线后验证 `tests/e2e/workflows/web-file-transfer.spec.ts` 的「无保存器大文件与数据包」。同票的预览和邮箱回调依其原分项验收。
