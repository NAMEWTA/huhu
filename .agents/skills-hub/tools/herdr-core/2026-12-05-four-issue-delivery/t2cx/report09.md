# #21 / 06 现有服务根下的 Mail、SSH 与 Safe 凭据

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery`
- terminal_address — `t2cx`
- task — `task09.md`
- 任务文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2cx/task09.md`
- 回执文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2cx/report09.md`
- 业务验收报告 — `.agents/dev/changes/2026-12-05-issue-21-web-h5-unified-host/evidences/06-server-credentials-and-linux-release.md`，由 Lead 更新
- 执行结果 — `done`，已有私有根文件下的模块业务验收分项完成

## 成果与运行指针

在主检出 `/home/wta/projects/huhu` 承接 `1a95ea9e731d3a2c04477d68d936d1061fc8d2df` 的文件凭据提供者。Linux x86_64、Node v26.11.1 的测试进程移除了 X11、Wayland、D-Bus 与 SSH agent 环境变量。测试使用新建临时 Vault、现有私有根文件夹具和 Engine 的 provider 注入点，经真实私有 HTTP 入口调用已有能力。首次启动显式将 Mail、SSH、Safe 设为开启。 [原票 E06](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-21-web-h5-unified-host/tasks/06-server-credentials-and-linux-release.md) · [Engine 验证](../../../../../../apps/engine/test/server-module-credentials.test.ts#L53) · [根文件夹具](../../../../../../apps/engine/test/fixtures/server-credentials.ts#L7)

| 路径 | 已核对的结果 |
| --- | --- |
| Engine 重开与宿主凭据 | 完整停止第一实例，端点描述移除、SSH 会话关闭。同进程以同一物理 Vault、同一根文件和新 `ServerCredentialProtection` 实例再次 boot，Vault ID 与本机实例绑定一致。根文件权限为 `0600`，私有目录为 `0700`，Mail、SSH 分别生成一份 `0600` 包裹文件。重开及 Safe 解锁后复核根文件和两份包裹文件内容均一致。 |
| Mail | 使用 `mail.accounts.testConnection` 和 `mail.accounts.save` 保存回环 IMAP/SMTP 配置。重开后只传账号 ID 刷新，IMAP 夹具收到新的有效密码认证，业务响应获取了停机后加入的新邮件，排除了只读缓存的结果。 |
| SMTP | 邮箱设置的连接检查走 IMAP。重开后通过草稿和 Outbox 在回环 SMTP 以已保存凭据完成认证。夹具在收件人阶段返回 550，业务状态为 `not-delivered`，DATA 次数与接收消息数均为零。 |
| SSH | 使用 `ssh.hosts.configure` 保存随机测试口令，首次连接比对并记住回环服务器公钥。重开后只传主机 ID 发起新连接，夹具收到新的密码认证，业务状态为 `connected`。 |
| Safe | Safe 用独立主密码创建并保存记录，锁住时完成 Mail 和 SSH 配置及认证，重开后这两条路径也在 Safe 锁定时通过。随后用原主密码解锁，读取此前保存的测试值。Safe 操作未添加宿主包裹文件。 |

共享原有服务根夹具，使提供者测试和 Engine 测试采用相同的私有文件创建流程。IMAP 夹具的等待信号改用项目目标支持的 `new Promise`。SSH 传输实现和 Engine 装配由原票继续负责。测试端口只监听回环，结束后关闭 Engine 和各夹具并清理临时目录。回执和断言输出均未记录密码或根文件内容。 [提供者测试复用](../../../../../../apps/engine/test/server-credential-protection.test.ts#L26) · [IMAP 夹具](../../../../../../plugins/mail/test/fixtures/imap.ts#L31)

每个文件经 `temp/dev/2026-12-05-program-issues-21-24-25/runs/unit-one <测试文件>` 串行运行，最终两次均退出 0，共 16 项通过。首次运行发现 `mail.accounts.testConnection` 不执行 SMTP 验证，随后改为通过真实 Outbox 和本地拒收夹具验证 SMTP 认证。

| 测试文件 | 通过 | 日志 |
| --- | ---: | --- |
| `apps/engine/test/server-module-credentials.test.ts` | 1 | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/apps_engine_test_server-module-credentials.test.ts.1796478529060751471.log) |
| `apps/engine/test/server-credential-protection.test.ts` | 15 | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/apps_engine_test_server-credential-protection.test.ts.1796478537255696066.log) |

## 阻碍与接续

本分项无阻碍。D05 生产根初始化、前台 `serve`／bootstrap、发行包布局及独立进程停启仍走原票 05/06 的装配和验收。此次两次 boot 由同一个定向测试进程驱动。 [D05](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-21-web-h5-unified-host/decisions.md#d05-headless-linux-server-凭据宿主)

### 未运行的验证

未运行类型检查、Lint、全量单测、E2E、构建、打包、Compose 或 systemd。本分项未新增 E2E spec，原票的发行包验收由 Lead 执行。

## Lead 验收

提交 `509777266fc64fd2f229d9ffa1a5c96f85d10d03`。Lead 在隔离检出清除图形和总线环境变量后再次通过 Mail、SSH 和独立 Safe 的重开用例，Engine 与 Mail 包的类型检查通过。
