# 04 在选定机器管理工作区、文件和 Git验收

**未验证。** 本轮交付为文档。后续按票中列出的动作记录候选版本、输入、实测结果和未覆盖环境。[实施票](../tasks/04-target-workspaces.md)

## 实施记录

**实施完成，待 Lead 验收。** 代码提交 `9e3f89bfce3df6673f7b5af3248835e57c65f510`。

- 机器目录来自 HC `machine.list`。保留添加、重命名、协议重连、可见官方登录/更新终端与移除；新增通过已连接目标核对 OS/CPU，并显示 HC 上报的三种登出保活状态。安装或更新由官方机器命令处理，诊断沿用终端回执。工作区列表同时提供本机入口和远端目标。 [上游机器命令](https://github.com/herdrdev/herdr-core/blob/c0a21b938794657b4a1a02325d220c349630ef8d/crates/herdr-core/src/cli/machine.rs) · [机器资产选择](https://github.com/herdrdev/herdr-core/blob/c0a21b938794657b4a1a02325d220c349630ef8d/crates/herdr-core/src/machines.rs) · [Spaces 界面来源](https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/defaults/mods/spaces/main.js)
- 目录校验、文件、CLI 探测、Git 和 worktree 通过 `machine.exec`、`file.read` 和 `terminal.run` 定向到稳定机器 ID。目录由目标机解析，Git 先核对仓库根、分支、HEAD 与范围修订，再用显式 pathspec 提交。worktree 移除先列出脏文件和未推送的提交，再核对影响修订。离线操作反馈来自选定机器。 [固定 OpenRPC](https://github.com/herdrdev/herdr-core/blob/c0a21b938794657b4a1a02325d220c349630ef8d/schema/hc.openrpc.json) · [Files](https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/defaults/mods/files/main.js) · [Changes](https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/defaults/mods/changes/main.js) · [Worktree](https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/defaults/mods/worktree/main.js)
- Core 的布局 document 键由 Vault、目标机器、所连 Core、工作区和目标目录组成。`doc.set` 用 `doc.get` 的版本执行 CAS，冲突重读。私有镜像保留已接受布局的修订，导出核对所属键及可读 Core 文档。导出只写入可移植空间和布局，清除终端身份、机器路径、Core 标识与设备私有文件。在恢复库里重新选择目标绑定。 [固定 CAS 实现](https://github.com/herdrdev/herdr-core/blob/c0a21b938794657b4a1a02325d220c349630ef8d/crates/herdr-core/src/api/doc.rs) · [上游镜像修订](https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/src/mirror_sync.rs)

### 已运行

Linux x64，Node 24.22.1。验证锁为 `/home/wta/projects/huhu/temp/dev/verify.lock`。

| 命令（共享锁和 volta 之后） | 结果 |
| --- | --- |
| `pnpm exec vitest run plugins/agent-cli/test/target-workspaces.test.ts` | 3 项通过。双机同目录使用不同文件、CLI 和终端。两个真实 Git 仓库验证保留未选暂存文件、另一台机器 HEAD 保持原样，worktree 变更后旧确认失效。两个 CAS 写者仅一项成功，冷 ZIP 与在线投影一致，恢复后布局可读且待绑定。 |
| `HUHU_TEST_HOMECLI_HC=$(command -v hc) pnpm exec vitest run plugins/agent-cli/test/hc-machines.test.ts` | 6 项通过，包含本机两套真实官方 HC `0.1.22`，以 `--via` 核对本机协议中转、文件预览、工作目录、CAS 文档以及对同一终端的重挂。 |
| `HUHU_AGENT_LAUNCH_TEST_BIN=$(command -v hc) pnpm exec vitest run apps/engine/test/agent-workspace.test.ts` | 6 项通过，覆盖热导出、直接读取已落盘冷修订、取消/重试、布局恢复、冲突和真实 Core 中的旧修订拦截。 |
| `pnpm exec vitest run plugins/agent-cli/test/spaces-package.test.ts` | 3 项通过，覆盖 ZIP 配置、路径重新绑定和拒绝路径穿越。 |
| `pnpm --filter @huhu/plugin-agent-cli run typecheck`、`pnpm --filter @huhu/engine run typecheck` | 候选包级检查均通过，0 错误。最终核对使用已提交的 SSH 与共享 UI 基线 `869650d58cc3837c79113d36e3f51919dfefcf21`。 |

### 未运行

- Lead 在 [homecli-machines.spec.ts](../../../../../../../../tests/e2e/agents/homecli-machines.spec.ts) 运行「homecli 同路径双机各自预览、探测 CLI、启动和提交，移除 worktree 前确认影响」。
- Windows/macOS、真实 SSH/密钥、物理远程 HC machine、release 打包 **未验证（用户自测）**。
- 原始日志在 `/home/wta/projects/huhu/temp/dev/2026-11-30-issue-19-homecli/03-host-runtime/` 下的 `04-*.log`、`candidate-types-*.log` 与 `peer-typecheck-baseline/reads-complete.log`。

### 第二轮独立审查补充

实施提交 `daeddd671c3a673fc9d7aed07639dd6719a75c40`。远端移除预览绑定 Core、机器、HEAD、未推送记录、暂存索引、状态码及待删除文件的原始字节指纹。忽略文件也列入影响。确认后重新读取这些状态，同路径的再次保存会退回重新确认。链接、子模块或超出核对上限的变更会停止移除。

Linux 下持锁运行 `volta run --node 24.22.1 pnpm exec vitest run plugins/agent-cli/test/target-workspaces.test.ts`，4 项通过。夹具在两个隔离本机仓库中执行实际 Git 和内容指纹。同路径内容变化、增加文件均使旧确认失效，更新预览后才移除选中的关联目录。Lead 复核 `tests/e2e/agents/homecli-machines.spec.ts`「homecli 同路径双机各自预览、探测 CLI、启动和提交，移除 worktree 前确认影响」。物理远端和 Windows/macOS 未验证（用户自测）。 [运行附件](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-19-homecli/09-workbench-tools/review-target-workspaces-final.log)

## Lead 验收

**通过（Linux 整合候选）**（2026-12-01，Lead）`main@544b6629` 整合候选核验：`target-workspaces.test.ts` 与 `spaces-package.test.ts` 在全量 Vitest（`c12-vitest.log`）通过；`tests/e2e/agents/homecli-machines.spec.ts`（`c2-e2e-agents-1.log`）与 `tests/e2e/agents/homecli-candidate.spec.ts`（`c12-e2e-combined.log`）通过。真实远程 HC machine 为未验证（用户自测）。
