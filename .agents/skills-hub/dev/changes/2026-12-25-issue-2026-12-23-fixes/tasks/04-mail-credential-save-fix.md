# 04 邮件模块：添加邮箱本机凭据保存失败修复（P0 严重缺陷）

- **优先级**：**P0（严重阻塞缺陷）**
- **所属规格**：[spec.md §S4](../spec.md#s4-邮件模块添加邮箱本机凭据保存失败修复p0-严重缺陷) · [decisions.md D4](../decisions.md#d4-桌面端模块凭据存储升级为单主包装密钥-kek--本地加密数据密钥文件-deks4)
- **来源**：[image-17.png](../source/image-17.png)
- **直接依赖**：无（不依赖 UI 原型，可立即开工）
- **写入边界**：
  - `apps/engine/src/module-credential-host.ts`
  - `packages/kernel/src/credentials/protection.ts`（如需扩展错误原因枚举）
  - `plugins/mail/src/engine/account-setup.ts`（保留真实诊断原因而非一概吞错）
  - `apps/engine/test/` 与 `plugins/mail/test/` 回归单测

## 实机已证实根因

1. `apps/engine/src/module-credential-host.ts` 中的 `SystemCredentialProtection` 为 `LocalVersions.createKey()` 的每一个 `keyId` 都通过 `@napi-rs/keyring` 向 Windows Credential Manager 写入一条独立 Generic Credential。
2. 实机检测当前 Windows 凭据库已有 **470 条**通用凭据，其中 **436 条（92.8%）由 Huhu 写入**（`HUHU.Workbench.ModuleCredentials.v1`），已打满 Windows Credential Locker 配额上限。
3. 现场复现 `@napi-rs/keyring` 的 `setSecret`/`setPassword` 100% 抛出 `Platform failure: Windows error code 8 (ERROR_NOT_ENOUGH_MEMORY)`，被 `module-credential-host.ts:44` 静默吞为 `LocalProtectionError("unavailable")`，最终在 `account-setup.ts:291` 报“保存邮箱失败，请检查本机凭据存储后重试。”。

## 目标行为

1. **升级为 KEK/DEK 主密钥封装架构**（借鉴同仓 `apps/engine/src/server-credential-protection.ts`）：
   - 整个设备仅在系统凭据库（`@napi-rs/keyring`）中持有 **1 条固定设备主包装密钥**（`service = "HUHU.Workbench.MasterKey.v2"`, `account = "default"`，32B 随机密钥）。
   - 各模块数据密钥使用 `HKDF-SHA256(masterKey, salt=sha256(keyId), info="HUHU.Workbench.ModuleCredentials.v2")` 派生独立包装密钥，经 `AES-256-GCM`（12B nonce + 16B tag + AAD 绑定 `namespace + keyId`）封装并原子写入 `localRoot/wrapped-keys/<sha256(keyId)>.json`（`0o600` 权限，创建防覆盖，支持并发安全）。
   - 直接替换旧的逐 key 写入实现（遵守根 `AGENTS.md` 零兼容原则，不双写）。
2. **Windows 配额自愈与精准诊断**：
   - 首次初始化主包装密钥时，若 Windows `CredWriteW` 报 `Windows error code 8`，安全扫描 `findCredentials("HUHU.Workbench.ModuleCredentials.v1")` 并仅清理确已无本地活跃对应文件的历史孤立 Huhu v1 凭据（严禁触碰任何非 Huhu 凭据），再重试创建单条主密钥。
   - 底层凭据失败时记录精确诊断信息并细分错误码（如配额满/系统凭据服务不可用/权限不足），前端给出可操作提示。
3. **测试隔离核查**：确认测试套件不向真实宿主 OS keyring 写入持久化条目。

## 验收标准

- **AC4.1**：定向回归单测验证写入/读取/删除跨多 Vault 多模块的 50+ 个数据密钥仅向 OS keyring 写入 **1 条** 主密钥，全部加解密回读准确且篡改密文/AAD 均被拒绝。
- **AC4.2**：定向单测模拟 Windows `error code 8` 配额满 + 孤立 `HUHU.Workbench.ModuleCredentials.v1` 条目场景，验证自愈后成功创建主密钥并完成 `mail.accounts.save`。
- **AC4.3**：在当前 Windows 实机上验证添加邮箱通过 IMAP 测试后点击「保存邮箱」成功保存、出现在列表且刷新/重启后凭据状态正常。
