# #21 / 06 服务端模块凭据存取回执

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery`
- terminal_address — `t2cx`
- task — `task04.md`
- 任务文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2cx/task04.md`
- 回执文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2cx/report04.md`
- 业务验收报告 — `.agents/dev/changes/2026-12-05-issue-21-web-h5-unified-host/evidences/06-server-credentials-and-linux-release.md`，由 Lead 写入
- 执行结果 — `done`，本次已提供根文件的存取分项完成。06 仍待启动策略和发行验收。

## 成果与运行指针

工作目录为 `/home/wta/projects/huhu`。从 `ac85bc5e284d37a20415d223bd7d267600ae8435` 开始，复核时 HEAD 为 `fa803a5a0d15c5b710d63b4650e56dd63eafb7e1`。以下两个实现和验证文件待 Lead 保存提交。 [06 原票](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-21-web-h5-unified-host/tasks/06-server-credentials-and-linux-release.md)

- `new ServerCredentialProtection(stateRoot, rootKeyFile)` 接收两个绝对路径，实现现有 `LocalCredentialProtection` 的 `read/create/remove`。沿用 `createModuleCredentialHost(vault, stateRoot, protection)` 的 Vault 外状态目录检查。根文件从文件描述符校验普通文件、当前 UID、最多 `0600` 与精确 32 字节，拒绝文件符号链接。状态根由当前 UID 持有且禁止其他用户写入，模块凭据目录和包裹条目目录使用 `0700`。 [实现](../../../../../../apps/engine/src/server-credential-protection.ts)
- 条目路径为 `module-credentials/protected/<sha256(keyId)>.json`。格式 1 记录 nonce、tag 和密文。HKDF-SHA256 的 info 与 AES-256-GCM 的附加认证数据均绑定 `HUHU.Workbench.ModuleCredentials.v1` 和该 keyId 的 SHA-256。每次创建使用独立的随机 nonce。根和派生密钥缓冲区用后清零。 [Node.js 24 Crypto](https://nodejs.org/docs/latest-v24.x/api/crypto.html)
- 文件以 `0600` 独占暂存并同步后，复核根密钥并通过硬链接发布。并发创建同一项只有一个成功，发布被拒时已有项保有原字节。读和撤销先验证根密钥，遇错根、篡改、非合法路径或权限返回 `LocalProtectionError("unavailable")`。撤销在验证包裹后删除匹配项，同一项已缺失时可以重复调用。 [Node.js 24 File system](https://nodejs.org/docs/latest-v24.x/api/fs.html)
- 真实用例使用临时 Vault 调 `createModuleCredentialHost` 与 `ModuleCredentials` 保存、重开、读取、撤销，并检查另一模块条目及根文件的字节。其余用例覆盖真实同名创建竞争、注入链接失败、暂存期间根变更、路径及权限拒绝、错根、篡改和同目录复制密文。UID 不符由测试注入文件描述符的属主信息。密钥断言只比较结果布尔值或状态，运行日志没有秘密值。 [定向单测](../../../../../../apps/engine/test/server-credential-protection.test.ts)

执行 `temp/dev/2026-12-05-program-issues-21-24-25/runs/unit-one apps/engine/test/server-credential-protection.test.ts`。串行入口资源检查通过，最终运行 Vitest 退出码 0，1 个文件的 15 个用例通过。 [最终运行日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/apps_engine_test_server-credential-protection.test.ts.1796474999219981399.log)

## 阻碍与接续

本分项无阻碍。启动和发行接线依赖 D05 用户确认及 05 的前台 runner。调用方负责解析 `stateRoot`、`credential-root.key` 或 `HUHU_CREDENTIAL_KEY_FILE`，再传给 provider。根文件初始化、启动错误和清理、boot 接线、服务包、反代和备份恢复教程由后续票实施。

### 未运行的验证

真实 `huhu serve`、Mail/SSH 业务入口、Linux 运行包、容器、systemd、反代和恢复演练待集成验证。本分项没有独立 E2E spec。未运行 E2E、全量单测、构建、打包、类型检查、Lint 或截图。

## Lead 验收

已审查两个文件、模块接口及真实 Vault 运行证据，分项提交 `1a95ea9e731d3a2c04477d68d936d1061fc8d2df`。完整服务生命周期和发行包留待 05、06 的装配与验收。
