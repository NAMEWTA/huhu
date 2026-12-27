# 04 邮箱保存与资料库凭据回读

无前置任务。

临时库验证成功写回、只读拒绝、换库与失败后重试，沿用 VaultCredentialProtection。

扩展已有定向入口 `pnpm exec vitest run plugins/mail/test/accounts-engine.test.ts`。按[本地验收约定](../../2026-12-27-huhu-next-architecture-program/program.md)按需选择，不触发 CI。

[S4 与验收标准](../spec.md) · [D4 决定](../decisions.md) · [原反馈](../source/image-17.png)

P0。先验证现有实现，只在复现缺口时修复。沿 `plugins/mail/src/engine/account-setup.ts` → `packages/kernel/src/credentials/{module-credentials,versions,protection}.ts` → `apps/engine/src/module-credential-host.ts` 检查验证、落盘与失败清理。`VaultCredentialProtection` 与本机 `deviceState` 归属分开。

- [ ] 在 `apps/engine/test/module-credential-host.test.ts` 核对独占创建、完整复制和设备审批隔离。使用临时目录，不写真实系统凭据。
- [ ] 在 `plugins/mail/test/accounts-engine.test.ts` 以假传输分别验证保存后重开、重复提交、只读与密钥创建失败。拒绝时原账号状态不变，明确未提交才可再次保存。
- [ ] 若修改错误反馈，在 `plugins/mail/test/account-dialog.test.tsx` 核对定位、脱敏和恢复。核对 `docs/workbench.md` 的换机说明。保留故障原件，不恢复旧凭据库实现。
