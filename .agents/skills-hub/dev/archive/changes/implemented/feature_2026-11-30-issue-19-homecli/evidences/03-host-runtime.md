# 03 首次使用时准备官方 HC 并退出随包分发验收

**未验证。** 本轮交付为文档。后续按票中列出的动作记录候选版本、输入、实测结果和未覆盖环境。[实施票](../tasks/03-host-runtime.md)

## 实施记录

**实施完成，待 Lead 验收。** 代码提交 `70387544d02409dd0288b5b51844c1a3d8c5fc65`。桌面打包入口 `fd7471b5adf9e5a93a11819eeee827545fc2d5c6`，首次启动等待和更新回归 `ac9a736605024c590191a0fb3a7c41065b401e30`。

- Engine 按显式 `HUHU_HOMECLI_HC_BIN`、Engine PATH、各平台常见安装目录、限时登录 PATH 查找。校验 `hc <semver>`，跳过同名假程序。显式路径错误给出修复字段。使用宿主二进制及实际 daemon 的各自版本，代次、方法和特性在握手核对。借用 Core 保留独立生命周期。 [herdr-app 宿主发现及更新](https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/src/core_bin.rs)
- 打开 Vault、目录和只读诊断、冷导出走现有连接或已保存文件。用户进入工作台或启动操作时，已有 HC 离线可用。缺失时检查官方稳定版元数据，按平台运行官方用户级安装器。宿主用户级可续租锁协调两个 Engine，取锁后重新发现。重试从当前安装开始，取消结束本次安装器进程。更新走官方 `hc update --json`，包管理器安装指向对应更新入口。启动原请求的等待时限覆盖安装、启动和握手。 [官方稳定版元数据](https://releases.herdr.dev/core/latest.json) · [Unix 安装器](https://github.com/herdrdev/herdr-core/blob/c0a21b938794657b4a1a02325d220c349630ef8d/distribution/install.sh) · [Windows 安装器](https://github.com/herdrdev/herdr-core/blob/c0a21b938794657b4a1a02325d220c349630ef8d/distribution/install.ps1)
- #20 02 已移除 SSH 私有本机 Shell 后，删除项目 HC 下载器、锁文件、资源、打包闭环和桌面/CLI 注入。CI 仅在测试宿主调用官方安装器。保留用户全局 Core、原生历史、Agent protected launch 和原生 PTY helper。旧工作树的生成副本移到运行附件目录，版本提交不含 HC 二进制。
- UI 在宿主状态中显示准备阶段、取消、失败原因、Engine 主机和可执行文件/daemon 版本。更新前呈现同用户宿主共享影响。

### 已运行

当前本机是 Linux x64。每项验证都经本机共享锁，Node 24.22.1。外部元数据实际返回 HC `0.1.22` 与协议代次 `1`。

| 命令（共享锁和 volta 之后） | 结果 |
| --- | --- |
| `HUHU_TEST_OFFICIAL_HC_INSTALL=1 pnpm exec vitest run plugins/agent-cli/test/hc-host-runtime.test.ts` | 6 项通过。隔离 HOME 内两个准备者共用一次真实官方安装，首跑 9.063 秒。一次复跑遇到上游 TLS 中断，重试通过，耗时 9.820 秒。夹具另验证管理器安装保持原状及官方更新指向选定 Core。 |
| `pnpm exec vitest run apps/engine/test/web-share.test.ts -t '停用 Agent 且缺少 HC 和原生 PTY'` | 1 项通过。未装 HC、停用 Agent 时 SSH 仍连接夹具并回收远端 Shell 和文件会话。 |
| `pnpm exec vitest run packages/herdr-client/test/herdr-core.test.ts`、`plugins/agent-cli/test/spaces-package.test.ts` 逐文件 | 各 3 项通过。 |
| `pnpm --filter <包> run typecheck` | `@huhu/vault`、`@huhu/herdr-client`、`@huhu/plugin-agent-cli`、`@huhu/engine`、`@huhu/desktop` 和 `@huhu/cli` 均通过，0 错误。 |

Lead 的安装与制品入口为「打包后：无随包 HC 的 Space 首次准备宿主并启动同一 shell 会话」。候选启动入口检查包内资源。E2E 由 Lead 执行。Windows/macOS、真实远程 SSH/密钥及 release 打包 **未验证（用户自测）**。 [packaged.spec.ts](../../../../../../../../tests/e2e/packaged/packaged.spec.ts)

最终包级检查使用已提交的 SSH 与共享 UI 基线 `869650d58cc3837c79113d36e3f51919dfefcf21`，以隔离同检出的后续票未提交源码。读取记录及 0 错误日志位于运行附件的 `peer-typecheck-baseline/reads-complete.log` 与 `candidate-types-*.log`。

### 独立审查补充

实施提交 `8a98c2afac4e1945b79b69fecce0d919254bdd09`。

- HC 准备和更新分别记录进行中的意图。更新在准备结束后取得宿主维护锁，运行一次官方 `hc update --json`，重新发现并返回更新后的版本。并发的同类更新共享这次结果。
- Space 只读当前便携格式。删除旧格式读取、内存投影、启动迁移与接受旧格式的夹具。桌面冷导出从通过校验的 Space 元数据生成 ZIP 条目，源文件保留在用户 Vault 中。即使停用 Agent，旧 Space 内的绝对路径与 `machineId` 也不会被复制进 ZIP，冷导出不准备 HC；导入拒绝无效的 Space 条目。 [不做兼容的决策](../decisions.md)

以下 Linux 定向验证每次一个文件，在共享锁与 Node 24.22.1 下运行。

- `pnpm exec vitest run plugins/agent-cli/test/hc-host-runtime.test.ts`，6 项通过。新回归让两个更新在首次准备期间排队，确认两次更新均得到由同一官方更新命令产生的新版本。本轮跳过需联网的官方安装用例，原实施记录保留其既有运行证据。
- `HUHU_AGENT_LAUNCH_TEST_BIN=$(command -v hc) volta run --node 24.22.1 pnpm exec vitest run apps/engine/test/agent-workspace.test.ts -t '数据包|冷导出'`，4 项通过。覆盖停用 Agent 后冷导出的格式裁剪、源文件保留、布局核对、重试和真实本机 Core 的冷热导出。整文件一次运行另有 1 项关闭用例因同检出的 #19 08 已换用 `selection` 而失败，t241 迁移三处调用后，单独复跑该关闭用例，真实本机 HC 通过 1 项。 [08 关闭用例日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-19-homecli/08-terminal-canvas/engine-agent-workspace-real-hc.log)
- `pnpm exec vitest run plugins/agent-cli/test/spaces-package.test.ts` 2 项，`plugins/agent-cli/test/agent.test.ts -t Space` 4 项，`plugins/agent-cli/test/launch-reconcile.test.ts` 17 项，`plugins/agent-cli/test/sessions.test.ts` 59 项（1 项跳过），`plugins/agent-cli/test/target-workspaces.test.ts` 3 项通过。

候选的 `@huhu/plugin-agent-cli`、`@huhu/engine` 包级类型检查均退出 0，TypeScript 读取冻结的 Git 候选源码以隔离同检出的后续票未提交内容。打包和 Playwright 仍由 Lead 验收。Windows/macOS、真实 SSH/密钥及物理远程机器 **未验证（用户自测）**。 [运行附件](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-19-homecli/05-native-history/)

## Lead 验收

**通过（Linux 整合候选）**（2026-12-01，Lead）`main@544b6629` 整合候选核验：随包 HC 下载器、锁、资源与 `apps/desktop/resources/herdr/` 已彻底移除，打包配置与 `THIRD_PARTY_NOTICES.md` 已同步；`hc-host-runtime.test.ts` 在全量 Vitest（`c12-vitest.log`）通过，`tests/e2e/agents/linux-environment.spec.ts`（`c2-e2e-agents-1.log`）与 `tests/e2e/ssh/independent-runtime.spec.ts`（`c12-e2e-combined.log`）通过。Windows/macOS 宿主发现与三平台 release 安装包为未验证（用户自测）。
