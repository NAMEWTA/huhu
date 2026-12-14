# #21 Compose 启动诊断和数字 UID 修复

t2f4/task05.md 已交付。基线 cdea68b03。诊断 20c9ba648a40b7140676533bc5d8a8274fd08ccd；产品修复与回归用例 e1c354e174c0b7f691ac0da29e925682c5e5036e。

## 运行证据与修复

既有 deploy-fixed.log 中镜像构建、首次凭据初始化已成功，systemd 1/1。Compose 用宿主 UID/GID 挂载 Vault 和私有状态，入口脚本用 exec 让 Node 接管前台 PID。readReady 原先只看 stdout 里的 ready 行，进程退出时仍等待满 40 秒。当前 spec 使用 compose ps --all，轮询时 inspect 状态，已退出时仅将已知错误映射为固定类别。原始 stdout/stderr、路径或凭据均不进入报告。ready 仍要求原 schema 和轮次记录数。

Lead 合入诊断后在主检出 temp/dev/2026-12-10-seven-release/deploy-state.log 取得 state=exited exitCode=1 reason=uid-lookup-failed。boot 初始化 Vault.runtimeDir 需要 machineId()；全仓该生产入口直接调用 os.userInfo().username，数字 UID 没有 passwd 条目时 getpwuid 会失败，尚未写出 ready。初始化凭据只核对数字属主，因此此前可以成功。

产品改动在 packages/vault/src/vault.ts。POSIX 以 hostname 和进程数字 UID 派生同一宿主用户的标识，不依赖名称服务。无 POSIX UID 的平台继续以用户名派生。此选择也会改变已有具名 Unix 用户派生出的 machineId，遵循项目未发布阶段一次切换规则。Compose 仍允许用户自行指定宿主 UID/GID。回归用例模拟名称查询失败的 UID 42001 和 42002，检查稳定性与用户隔离。

## 验证结果

两个提交的 git diff --cached --check 通过。实际运行的诊断证明了修复前退出原因。Lead 在主检出串行完成以下复验。

- 新发行包的 Compose 与 systemd 用户服务均通过启动、拒绝第二写者、SIGTERM 停机和同一 Vault 重启验证。Playwright 使用 1 个 worker，2/2 通过，总用时 23.3 秒。[deploy-numeric.log](../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/deploy-numeric.log)
- Vault 定向单测 14/14 通过，总用时 2.93 秒，涵盖本次数字 UID 回归用例。[compose-numeric-owner-unit.log](../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/compose-numeric-owner-unit.log)

复验命令如下。

```sh
pnpm exec vitest run packages/vault/test/vault.test.ts
HUHU_SERVER_DEPLOYMENT=1 pnpm e2e tests/e2e/workflows/linux-server-deployment.spec.ts --workers=1
```

第二条需包含新 machineId 实现的服务发行包。可用 HUHU_SERVER_ARCHIVE 指定该版本的 tar.gz。
