# #21 08 SSH 工作台下载句柄签发回执

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery`
- terminal_address — `t2cz`，Lead `t2cw`
- 任务文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2cz/task08.md`
- 回执文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2cz/report08.md`
- 原票 — [08-browser-file-transfer-and-preview](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-21-web-h5-unified-host/tasks/08-browser-file-transfer-and-preview.md)
- 执行结果 — `done`，接续 [流式传输回执](report07.md)，本票将生产 SSH 能力接到已有传输契约

## 实现

- `ssh.sftp.download.grant` 已登记到 SSH 能力描述与插件清单。输入严格为 `{ fileSessionId, remotePath, expectedRevision }`，输出 `{ handle }`。经现有 Dispatcher 接入，能力标记为工作台只读且 `exposable:false`。仅有已认证 Web caller 和 subject 的直接调用可签发。检查远端选择后重新核对会话及当前能力权限，再交宿主签发。无浏览器下载宿主端口时，该能力没有活动 handler。[能力描述](../../../../../../plugins/ssh/src/engine/capabilities.ts) · [清单](../../../../../../plugins/ssh/huhu-plugin.json) · [生产注册入口](../../../../../../plugins/ssh/src/engine/index.ts)
- 资源授权沿用同一 Vault 的 Workbench 文件会话与原 SSH 连接。外部工具自己的文件会话不属于这个工作台下载路径。多个有访问权限的工作台会话可以从共享文件会话分别签发，句柄只能由发起它的 Web 会话领取。复用既有 SSH 分块、修订、最终摘要和 SFTP 清退。停用 SSH 会取消其文件会话与相应的未领取句柄。[SSH 下载实现](../../../../../../plugins/ssh/src/engine/workbench-downloads.ts)
- SSH `apply` 第五参接收 `SshOptions.browserDownload`，含 `principal(caller, subject): WebSessionPrincipal | null` 和 `issue(download: AuthorizedDownload): string`。移除了此前 SSH `apply` 返回的临时下载绑定，保留既有 `manager` 返回值。能力直接消费授权后的资源，两步流程继续使用既有 `TransferHandles` 和公开 GET。[宿主接口](../../../../../../plugins/ssh/src/engine/index.ts)

## 定向验证

通过 `temp/dev/2026-12-05-program-issues-21-24-25/runs/unit-one <测试文件>` 串行运行，18 项通过。

| 文件 | 通过 | 证据 |
| --- | ---: | --- |
| `plugins/ssh/test/browser-transfer.test.ts` | 5 | [运行日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_ssh_test_browser-transfer.test.ts.1796479162660140332.log) |
| `plugins/ssh/test/transfer-publication.test.ts` | 13 | [运行日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_ssh_test_transfer-publication.test.ts.1796479150278095688.log) |

真实 PluginManager 启用生产 SSH，工作台登录取得真实 Web principal，Dispatcher 正常开启文件会话、查询修订并签发。用公开 GET 从本机受控 SFTP 下载 34,603,025 字节并核对 SHA-256。测试覆盖外部 Tool 目录不可见、非 Web 调用、subject 错配、额外授权字段、未知文件会话、签发前后修订变化、并列 Web 会话互相领取拒绝、同 Key 某一会话注销、停用插件、文件会话关闭和客户端取消后的 SFTP 清退。[SSH 端口回归](../../../../../../plugins/ssh/test/browser-transfer.test.ts)

## 生产接续与未验证项

- Lead 在生产 boot 将 `activeWebGeneration.principal(caller, subject)` 与同物理 Vault 的 `TransferHandles.issue` 注入 SSH `apply` 第五参。回调随当前公开监听代次变化，复用真实 Web 会话身份和撤销信号。公共 Router 继续使用上一分项的 `handlers.transfer`。
- 统一工作台从 `ssh.fileSessions.properties` 获取文件修订，调用 `ssh.sftp.download.grant`，再由同源浏览器 GET `/api/v1/transfers/<handle>`。CLI 和外部工具继续使用其现有分块入口。工作台前端、生产 boot 和公共接线由后续分项完成。
- 未运行 E2E、真实浏览器保存、生产集成、类型检查、构建或形式化检查。由 Lead 在集成版本验证「无保存器大文件与数据包」中的 SSH 下载，并随清单验收复核注册。

## Lead 验收

SSH 生产签发、清单、SFTP 分块及真实插件回归已合入 `5c49f2b9`。独立 Linux 检出的五项 SSH 真实传输用例通过。浏览器的 40 MiB 文件保存为单独的真实传输层验收。具体结果见原票证据。
