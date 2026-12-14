# 04 从密码主机经 A、B、C 登录 D验收

**未验证。** 本轮交付为文档。后续按票中列出的动作记录候选版本、输入、实测结果和未覆盖环境。[实施票](../tasks/04-password-route.md)

## 实施记录

**实施完成，待 Lead 验收。**

- 实施提交 `de3db07f55c5ecaed558b608bd58ba372ffcda34`。
- 体验基线为已批准的原型 `a7800215`，U01 提交 `c0c0d1e4` 已进入此分支。
- 主机表单复用 U01 的 `FormDialog` 和 `Field`。草稿测试、保存及保存并连接各有独立入口。空密码保持密码模式，改名保留密码，替换和清空通过凭据补丁提交。显式选择「仅本次输入」时通过「仅内存临时连接」启动。受保护存储故障显示保存失败，临时连接可继续使用同一跳板链。
- 沿 A → B → C → D 分别核对主机指纹，按跳点处理密码和多轮 KBI。外部密码和 KBI 回复绑定获准主体、attempt、路由修订、hop、prompt 和有效期。夹具验证 B 密码错误只拨到 B，C 拒绝、超时和取消都回收已打开的传输，迟到回答与迟到转发流无法建立新连接。
- 修改共享路由前列出受影响主机的原链和新链及关联模板、转发规则。预览绑定主机文件和引用版本，任一变化会拒绝整笔提交。配置中的单父链最多四节点，停用状态也检查环、缺失跳板及深度。已连接实例保留原实际链，后续连接按最新配置拨号。不同跳板路径到同一私网地址分别确认指纹。
- 四节点夹具打开了目标 D 的 Exec、Shell、文件会话和同一连接上的转发租约。主动断开 B 后，A/B/C/D 对端各关闭一次，Shell 结束，文件会话断开，转发租约收到关闭事件。四个 SSH 服务各用独立账号和指纹，只有 A 开放 TCP 监听。上游映射只允许 A → B、B → C、C → D，A → D 的尝试被拒绝并标记目标跳点。

### 复用来源

- R01 采用逐跳 `forwardOut` 到下一跳 `sock` 和逆序回收。[Termix 跳板链](https://github.com/Termix-SSH/Termix/blob/c43f799d72db2253b24568cc581cf95b8a7a18c3/src/backend/hosts/jump-host-chain.ts)
- R02 采用首次及变更指纹的节点、算法和原记录对照。[Termix 指纹对话框](https://github.com/Termix-SSH/Termix/blob/c43f799d72db2253b24568cc581cf95b8a7a18c3/src/ui/ssh/dialogs/HostKeyVerificationDialog.tsx)
- R11 沿用现有 ssh2 的 `authHandler`、`keyboard-interactive` 和转发回调，固定来源已更新到仓库台账。[ssh2 客户端实现](https://github.com/mscdex/ssh2/blob/6b10d5e721304a5ff1403c8533d641cb0ecd4607/lib/client.js) · [复用台账](../../../../../../../../docs/upstream/ledger.md)

### Linux 定向验证

以下命令逐文件串行执行，统一使用 `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1` 前缀。业务包类型检查退出码为 0，定向测试合计 67 项通过。

| 命令 | 结果 | 原始日志 |
| --- | --- | --- |
| `pnpm exec vitest run plugins/ssh/test/host-auth.engine.test.ts -t 'blank password\|protected credential failure\|keyboard-interactive rounds\|旧主机仅显示\|自有密码在 Safe\|替换失败'` | 6 通过，4 未选中 | [host-auth.engine.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/04-password-route/host-auth.engine.log) |
| `pnpm exec vitest run plugins/ssh/test/workbench-baseline.test.ts` | 6 通过 | [workbench-baseline.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/04-password-route/workbench-baseline.log) |
| `pnpm exec vitest run plugins/ssh/test/route-edits.test.ts` | 9 通过 | [route-edits.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/04-password-route/route-edits.log) |
| `pnpm exec vitest run plugins/ssh/test/draft-and-keys.test.ts -t '草稿\|停用路由'` | 3 通过，10 未选中 | [draft-and-keys.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/04-password-route/draft-and-keys.log) |
| `pnpm exec vitest run plugins/ssh/test/public-resources.engine.test.ts -t 'external one-time password\|a changed jump revision\|answers only its original SSH'` | 4 通过，60 未选中 | [public-resources.engine.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/04-password-route/public-resources.engine.log) |
| `pnpm exec vitest run plugins/ssh/test/manager.test.ts` | 37 通过 | [manager.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/04-password-route/manager.log) |
| `pnpm exec vitest run plugins/ssh/test/domain-exposure.engine.test.ts` | 2 通过 | [domain-exposure.engine.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/04-password-route/domain-exposure.engine.log) |
| `pnpm --filter @huhu/plugin-ssh run typecheck` | 通过，0 错误 | [typecheck.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/04-password-route/typecheck.log) |

`git diff --check` 通过。

### Lead 运行的 Playwright 用例

- `tests/e2e/ssh/host-records.spec.ts`
  - A02 SSH 草稿测试独立于保存和连接，空密码在首次信任后本次输入
  - B04 B05 更换共享跳板先列出目标、工作区模板和规则
  - SSH 保存版本、保持编辑失败草稿、复制与显式修改认证补丁
- `tests/e2e/ssh/trust.spec.ts`
  - A03 快连空密码在核对指纹后询问，结束时回收临时终端及连接
  - B01 B03 B04 四跳连接分别核对指纹及 C 的两轮回答，断开清理所有跳点
  - SSH 指纹变化阻断准确跳点，经已知主机核对和移除后重新确认

### 未运行的验证

- Linux Playwright 与原型同状态截图由 Lead 验收。请附四个节点的可达性和断开后的资源回收证据。
- 未验证（用户自测）真实 SSH 主机、真实密钥、真实远程机器、Windows、macOS 和 release 打包。四节点证据使用 1 个回环 TCP 服务和 3 个仅由上一跳映射访问的 Unix socket，未在独立网络命名空间运行 OpenSSH。
- 完整 CLI/MCP 端到端流程及终端、Exec、SFTP 与各转发方式的目标对照由 #20 09 验收。

### task05 回归修订

- `61a1439e8731543b79499a358470d2e31db323d5` 让主机编辑用例先展开「高级」再填写标签。Lead 原始轨迹显示该输入已匹配且处于隐藏状态。[主机编辑日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-program-workbench-wave/lead/e2e-3-11.log)
- Lead 原快连轨迹已进入「正在连接」且指纹对话框未出现。状态响应与指纹事件可能交错，本次通过连接阶段定向补读处理迟到的旧快照。Playwright 用例模拟 Engine 已产生指纹但首个状态响应迟到，继续核对指纹、空密码补答、终端打开和回收。[快连日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-program-workbench-wave/lead/e2e-3-12.log)
- `pnpm exec vitest run plugins/ssh/test/host-auth.engine.test.ts -t 'protected credential failure|blank password'`，2 通过。通过 HTTP 实测首次信任、空密码挑战、终端 ID 与关闭后查无会话。命令使用共享锁与 Node 24.22.1。[回归日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/09-client-journey/regression-quick-auth.log)
- 待 Lead 重跑 `tests/e2e/ssh/host-records.spec.ts` 的「SSH 保存版本、保持编辑失败草稿、复制与显式修改认证补丁」和 `tests/e2e/ssh/trust.spec.ts` 的「A03 快连空密码在核对指纹后询问，结束时回收临时终端及连接」。

### Modern Web Guidance

- 我按 forms 指南的 “use the `autocomplete` attribute to specify expected data” 为新密码、登录密码及已标明的 OTP 提供相应自动填充属性。
- 我按 dialog 指南的 “put `autofocus` on the safe action” 将共享路由确认框的初始焦点放在「返回编辑」。

### 路由修订回归复验

- 提交 `7325841a379534df7c626cdc3c63e5c7e904c683` 在 `wave/ux` 更新 CLI 与 MCP 的回归断言。规格 §1 与 04 票明确约定，已认证的连接继续绑定原路由，修改后的路由只用于后续连接。基线 `6811b929` 的两项旧断言都在等待原连接关闭处失败。[基线日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/08-management-grants/ssh-route-baseline.log)
- 更新后的用例通过公开能力读取原连接状态和修订，验证旧修订用于新拨号时返回 `VERSION_CONFLICT`，再通过新修订连接，分别核对跳板和目标的信任提示及实际连接数。产品代码沿用 04 的逐跳路由绑定。
- `pnpm exec vitest run plugins/ssh/test/public-resources.engine.test.ts -t 'edits SSH routes|changes only the owned SSH workspace layout|binds directory commits|runs archives'` — 10 项通过，54 项未选中。包含原失败的两项和八项相关回归。原命令使用共享验证锁及 Node 24.22.1。[定向日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/04-password-route/public-resources-route-rebind.log)
- `pnpm --filter @huhu/plugin-ssh run typecheck` — 持锁退出 0。`git diff --check` 通过。[类型检查](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/04-password-route/typecheck-route-rebind.log)
- Lead 仍按上文运行 Linux Playwright。真实 SSH 主机和密钥、真实远程 HC、Windows/macOS 和发布包未验证（用户自测）。

### task07 第二轮审查修复

实施完成，待 Lead 验收。修复提交 `ea329dd0ac210887cf5e9a957dc8983c260e9eae`。

移除旧 `HostStore`、旧主机 schema、混合目录和修复 UI。现行主机走 `ModuleCredentials`，外部目录仍使用产品自己的授权及脱敏视图。回环 Engine 夹具核对旧 JSON 不进入目录，按旧 ID 连接返回 `NOT_FOUND`，原文件字节保留。

目录、路由和配置操作继续复用现行 `ModuleCredentials`。 [凭据配置](../../../../../../../../plugins/ssh/src/engine/host-configurations.ts)

命令使用 `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1` 前缀，逐文件和逐包串行运行。

- `pnpm exec vitest run plugins/ssh/test/host-auth.engine.test.ts`，10 项通过。[task07-green-host-auth.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U07-automations/task07-green-host-auth.log)
- `pnpm exec vitest run plugins/ssh/test/route-edits.test.ts`，9 项通过。[task07-green-routes.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U07-automations/task07-green-routes.log)
- `pnpm exec vitest run plugins/ssh/test/draft-and-keys.test.ts`，13 项通过。[task07-green-draft.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U07-automations/task07-green-draft.log)
- `pnpm exec vitest run plugins/ssh/test/identity-certificate.test.ts`，9 项通过。[task07-green-identity.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U07-automations/task07-green-identity.log)
- `pnpm --filter @huhu/plugin-ssh run typecheck`，0 错误。[task07-type-ssh.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U07-automations/task07-type-ssh.log)
- 身份文件套件的两个 OpenSSH 服务端用例因未设置 `HUHU_TEST_OPENSSH_SSHD` 跳过。
- 合并基线上的新增回归复现问题。[task07-red-hosts.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U07-automations/task07-red-hosts.log)

Lead 复跑以下 Playwright 用例。

- `tests/e2e/ssh/host-records.spec.ts` · A01 SSH 主机目录在桌面和 Web 按账号标签筛选，网格保留选区并移动所选
- `tests/e2e/ssh/host-records.spec.ts` · SSH 保存版本、保持编辑失败草稿、复制与显式修改认证补丁
- `tests/e2e/ssh/trust.spec.ts` · B01 B03 B04 四跳连接分别核对指纹及 C 的两轮回答，断开清理所有跳点

未运行 Linux Playwright、截图、构建、打包和全量套件。Windows、macOS、真实 SSH 主机和密钥、真实远程 HC machine 及 release 打包未验证（用户自测）。

## Lead 验收

**通过（Linux 整合候选）**（2026-12-01，Lead）`main@544b6629` 整合候选核验：`host-auth.engine.test.ts`、`route-edits.test.ts`、`draft-and-keys.test.ts`、`workbench-baseline.test.ts` 在全量 Vitest（`c12-vitest.log`）通过；`tests/e2e/ssh/host-records.spec.ts`（`c2-e2e-ssh-1.log`）、`tests/e2e/ssh/trust.spec.ts`（`c2-e2e-ssh-2.log`）、`tests/e2e/workflows/acceptance.spec.ts` 跳板与认证方式用例（`c3-e2e-rest.log`、`c5-e2e-auth.log`）均通过。真实 OpenSSH 四节点网络、真实密码/密钥与 OTP 为未验证（用户自测）。
