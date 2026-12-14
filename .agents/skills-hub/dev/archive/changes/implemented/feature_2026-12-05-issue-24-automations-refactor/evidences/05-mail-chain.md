# 05 草稿投递与账户同步

在 Linux Electron 中，以本机回环 SMTP/IMAP 和临时 Vault 验证生产 Engine 的定时动作。桌面产物的 build-info 为 `2ce0d26a9404081fa3be9fc7e9d50333d7ac4075`。以下是开发验证；冻结候选仍须整合复跑。

| 场景 | 实际结果 |
| --- | --- |
| 草稿修改、关机过窗 | 原版本失效、过窗均未发送，SMTP DATA 次数为零。 |
| 部分受理、响应丢失 | 跟随原 occurrence、Outbox ID 与逐收件人结果；局部重试只交给符合条件的收件人。 |
| 两个账户分别同步 | 空目录成功检查后 occurrence 为 no-change。记录了每台 IMAP 收到的 EXAMINE 文件夹，复核暂停、重启用与删除后的计划身份。 |

前两条由 Lead 使用 spec 提交 `64fc77b5` 运行，命令为 `pnpm e2e tests/e2e/workflows/automation-mail-chain.spec.ts --workers=1`。第三条最初因错误预期 completed 而失败，提交 `3b4b021c` 改为核对实际 no-change、效果与文件夹请求，同 spec 以 `-g '两账户各自同步'` 复跑通过。桌面使用临时解锁的 Secret Service、独立 DBus 与 Xvfb；首次无可用密钥环时保存账户失败，单独设置 XDG_RUNTIME_DIR 时继承 Wayland 也造成一次启动失败。[三例运行](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/mail-chain-x11.log) · [第三例复验](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/mail-two.log)

实施者单文件执行 `plugins/mail/test/automation-schedule.test.ts`（3/3）与 `plugins/mail/test/outbox-engine.test.ts`（20/20）。完整结果见[首次回执](../../../../../../tools/herdr-core/2026-12-10-seven-change-release/t2dh/report01.md)与[修正回执](../../../../../../tools/herdr-core/2026-12-10-seven-change-release/t2dh/report02.md)。

开发构建 `2e9256eb` 修复同一邮箱收到新邮件时的计划回执。之前只用邮箱身份切换判断目录更新，能读到新邮件但发生仍记作 no-change。现在比较可见邮件的增删、摘要及正文变化，分别保留身份切换和游标推进的语义。实际两次自然调度均记作 completed，第二封邮件在同一 INBOX 按 UID 读回。停用插件、替换账户、SSH 面板删除、切库、外机归属与原库只读重开后的同一条三分钟 Electron 旅程通过。[首次复现](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/diag.log) · [完整复验](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/switch-2e92.log)

同一 `2e9256eb` 桌面构建再跑完整邮件专用文件，四条用例 4/4。消息缓存第一次定向复验发现独立邮箱夹具缺少可选服务订阅，`e8796fdf` 对齐无 Automations 的夹具后 5/5，Gmail/Graph 的 OAuth 定向文件 16/16。来源类型对齐提交 `ace908cc` 上，Mail 调度 3/3、Tasks 动作链 11/11。Mail 包类型检查仍在引用的 Engine serve.ts 报三个错误，分别涉及启动参数 moduleCredentialRoot、返回的 publicHost 和 Host URL 类型，均待正式启动接线。[邮件桌面 4/4](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/mail-2e92-e2e.log) · [消息缓存](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/mail-2e92-imap-rerun.log) · [OAuth](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/mail-2e92-oauth-unit.log) · [类型检查余项](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/mail-types-final.log)
