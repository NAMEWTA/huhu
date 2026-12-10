# 05 草稿投递与账户同步

在 Linux Electron 中，以本机回环 SMTP/IMAP 和临时 Vault 验证生产 Engine 的定时动作。桌面产物的 build-info 为 `2ce0d26a9404081fa3be9fc7e9d50333d7ac4075`。以下是开发验证；冻结候选仍须整合复跑。

| 场景 | 实际结果 |
| --- | --- |
| 草稿修改、关机过窗 | 原版本失效、过窗均未发送，SMTP DATA 次数为零。 |
| 部分受理、响应丢失 | 跟随原 occurrence、Outbox ID 与逐收件人结果；局部重试只交给符合条件的收件人。 |
| 两个账户分别同步 | 空目录成功检查后 occurrence 为 no-change。记录了每台 IMAP 收到的 EXAMINE 文件夹，复核暂停、重启用与删除后的计划身份。 |

前两条由 Lead 使用 spec 提交 `64fc77b5` 运行，命令为 `pnpm e2e tests/e2e/workflows/automation-mail-chain.spec.ts --workers=1`。第三条最初因错误预期 completed 而失败，提交 `3b4b021c` 改为核对实际 no-change、效果与文件夹请求，同 spec 以 `-g '两账户各自同步'` 复跑通过。桌面使用临时解锁的 Secret Service、独立 DBus 与 Xvfb；首次无可用密钥环时保存账户失败，单独设置 XDG_RUNTIME_DIR 时继承 Wayland 也造成一次启动失败。[三例运行](../../../../../temp/dev/2026-12-10-seven-release/mail-chain-x11.log) · [第三例复验](../../../../../temp/dev/2026-12-10-seven-release/mail-two.log)

实施者单文件执行 `plugins/mail/test/automation-schedule.test.ts`（3/3）与 `plugins/mail/test/outbox-engine.test.ts`（20/20）。完整结果见[首次回执](../../../../system/herdr-core/2026-12-10-seven-change-release/t2dh/report01.md)与[修正回执](../../../../system/herdr-core/2026-12-10-seven-change-release/t2dh/report02.md)。
