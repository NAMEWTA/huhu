# 10 一次切换 homecli 名称、权限和所有调用方验收

**未验证。** 本轮交付为文档。后续按票中列出的动作记录候选版本、输入、实测结果和未覆盖环境。[实施票](../tasks/10-cutover.md)

## 实施记录

### 切换前盘点

盘点使用 wave/remote 的 `b4363550` 工作树。当时 `main@7eff73d3` 合并尚未提交。全仓搜索得到 154 个生产、测试、文档与锁文件路径，合计 1,130 条引用。完整调用点以源文件路径和行号保存于 `/home/wta/projects/huhu/temp/dev/2026-11-30-issue-19-homecli/10-cutover/before-rename.references.txt`。

| 范围 | 有命中的路径数 |
| --- | ---: |
| 插件目录本身 | 51 |
| CLI、Desktop、Engine | 23 |
| Contracts、Kernel、Vault、Workbench | 15 |
| Tasks、Automations、Inbox、Notes、Mail、SSH、Versioning | 37 |
| Playwright | 22 |
| README、上游台账、样式检查、锁文件 | 6 |

同目录的 `before-rename.files.txt` 保存逐文件清单，`before-rename.ui.tsv` 保存盘点中识别出的 91 个样式类和 20 个静态测试标识。`before-rename.capabilities.tsv` 逐项列出 manifest 的 103 个名称及目标名称，全部目标名称唯一。

跨机器原生历史沿用 `homecli.history.list/read/pin`。本机历史投影使用 `homecli.history.local.*`，与共享原生历史服务支持不同输入。布局、Space 目录和 Git 变更也分别为当前的本机操作和目标机操作保留各自契约。

### 代码切换与数据边界

- 在合并提交 `898777f3` 之后切换目录、工作区包、插件 ID、能力与授权名、Engine 服务、桌面及 Web 入口、命令、首页卡片、导航、查询与事件、持久化路径、布局文档、打包路径和锁文件。Task、Automations 与 Notes 已使用新注册名。manifest 的 104 个能力和运行时描述符逐项一致。
- CLI 和 MCP 从同一权限与描述符目录发现能力。邀请 Web 使用同一 Dispatcher 和已认证会话。已有 Task 和固定需求计划继续按原始目标校验。失效的观察目标在目录显示待重建，原记录保留。可用观察继续调度。
- 代码切换使用独立的 homecli 工作区目录和布局键。冷导出跳过整个已退役的 .huhu/agent-cli，重算当前 Space 目录和布局快照。保留源文件、用户项目、全局 HC 和 CLI 原生历史。
- 本票更新 Orca、herdr-app、herdr-core 和 Pi 的本项目台账链接。上游固定提交与原生协议字段沿用真实术语。归档与来源快照保持历史记录。

### 部署前排空

本轮在 wave/remote 提交源代码。运行探针记录在 `before-deployment.tasks.txt`，该工作树没有正在运行的候选 Engine、Electron 或 Core。已有部署中的 Task 和 Automations 与其真实用户目录由 Lead 在部署时核对。

部署前暂停发起新派遣的计划和入口。保持当前版本运行，等待已受理 attempt 返回可信终态，或按现有停止流程核对结果。通过 `tasks.dispatch.resources` 检查待派遣、活跃与等待原生过程，逐条记录无法确认的 attempt、原绑定和回执。只有已收尾的运行记为完成。保留待核对证据，再启用新版本并让失效目标重新绑定后运行。

### 界面核对

按 Modern Web Guidance 的 navbar 和 accessibility 指南核对模块名称、可访问名称和测试定位。桌面与获邀 Web 使用同一名称和同一工作区入口。

### 验证与交回

**实施完成，待 Lead 验收。** 代码提交为 `fa029f8096fac7011688af95c25b28048bbdbd8c`。该提交移动插件的 139 个文件并同步插件目录之外的 117 个调用及辅助路径。M11 的 `knowledge-combined.spec.ts` 尚未进入本分支，已告知 t240 新夹具路径 `plugins/homecli/test/fixtures/hc-history-core.ts`。

在 Linux 使用 `volta run --node 24.22.1 pnpm` 按共享验证锁逐项串行。执行 `--filter @huhu/<包> run typecheck`，Contracts、Kernel、Vault、Workbench、homecli、Agent Guide、Automations、Inbox、Mail、Notes、SSH、Tasks、Versioning、CLI、Engine 和 Desktop 共 16 个包通过。SSH 复验见 `typecheck-plugin-ssh-final.log`。

| `pnpm exec vitest run <文件>` | 结果 |
| --- | --- |
| `plugins/homecli/test/tool-exposure.test.ts` | 13 项通过。四个入口对同一 Space 使用同一契约，核对旧名称、当前授权、版本冲突和撤权后的同意图重试。 |
| `apps/engine/test/agent-workspace.test.ts -t '停用 Agent 后冷导出'` | 1 项通过。旧空间目录和机器相关内容未进入 ZIP，源文件仍可读，导出未启动 Core。 |
| `plugins/automations/test/hc-observation-plans.test.ts` | 2 项通过。已失效计划保留并提示重建，当前 HC 观察继续执行。 |
| `plugins/notes/test/knowledge-ingestion.test.ts` | 10 项通过。Notes 从共享服务读取原生历史证据。 |
| `packages/vault/test/package.test.ts` | 18 项通过。 |
| `packages/workbench/test/engine-client.test.ts` | 38 项通过。 |
| `plugins/homecli/test/remote-task-dispatch.test.ts` | 1 项通过。丢失原生响应时按同一主机与 attempt 核对，worker 继续承接下一项任务。 |

原始日志位于 `/home/wta/projects/huhu/temp/dev/2026-11-30-issue-19-homecli/10-cutover/`。`staged-retired-references.txt` 记录旧能力名称在负向测试中的剩余引用。退役目录另有冷导出排除规则与夹具。

**Lead 待运行的 E2E**

- `tests/e2e/workflows/web-share.spec.ts` — 「#19 10 桌面、获邀 Web、CLI 和 MCP SDK 发现同一 homecli 工作区并按入口撤权」。
- `tests/e2e/workflows/task-journey.spec.ts` — 「T7.2 AU13 Linux 定时与手动运行共享 Tasks 派遣，待处理可定位受阻子运行」和「停用时已受理的手动和定时运行继续收尾，未受理队列重启不派发」。

**未运行的验证**

- Playwright、真实部署前排空和 Linux 候选安装包交由 Lead 验收。
- Windows/macOS、真实 SSH 主机与密钥、真实远端 HC machine、发布打包未验证（用户自测）。

### 第六批 E2E 后续修复（2026-12-01）

实现提交 `b1868c5f`。四入口用例原先在 Vault 根重复创建 Space，触发 `NAME_CONFLICT`。现在在该用例的独立 Vault 下创建专用项目目录，桌面、获邀 Web、普通 CLI 与 MCP SDK 继续核对同一个新建 Space。

Linux、Node 24.22.1 持共享锁运行 `pnpm exec vitest run plugins/homecli/test/tool-exposure.test.ts -t '四种入口共享 homecli'`，1 项通过。Lead 复跑 [web-share.spec.ts](../../../../../../../../tests/e2e/workflows/web-share.spec.ts) 的「#19 10 桌面、获邀 Web、CLI 和 MCP SDK 发现同一 homecli 工作区并按入口撤权」。整批指针见 [11 候选](11-candidate.md#第六批-e2e-后续修复2026-12-01)。

### 整合候选命名与静态检查（2026-12-01）

看板恢复夹具使用现行 `widget:homecli:entry` 卡片，继续核对恢复与落盘后的实例 ID、布局、配置及隐藏状态，也继续覆盖 Tasks、Notes 和 Inbox 已有的 v1 业务卡恢复行为。Linux、Node 24.22.1 持共享锁单跑 `pnpm exec vitest run apps/engine/test/dashboard-recovery.test.ts`，修复前 1 项失败，修复后 6 项全部通过。

CSS 检查器的插件前缀登记由 `agent-` 切换为 `homecli-`。定向探针确认两份 homecli 样式中的 91 个现行类名全部通过。Knip 在 homecli 工作区登记宿主 Windows 自带的 `taskkill.exe`，并清掉没有消费者的类型导出。全仓检查由 Lead 执行。 [提交与验证记录](11-candidate.md#全量-vitest-与静态检查后续修复2026-12-01)

## Lead 验收

**通过（Linux 整合候选）**（2026-12-01，Lead）`main@544b6629` 整合候选核验：全仓切换为 `homecli` 命名与 104 项能力描述符，`tool-exposure.test.ts`、`packages/vault/test/package.test.ts`、`apps/engine/test/dashboard-recovery.test.ts` 在全量 Vitest（`c12-vitest.log`）通过；`tests/e2e/workflows/web-share.spec.ts`（`c2-e2e-workflows-2.log`）、`c12-static.log`（lint/knip/notices 0 错误）与 `c12-typecheck.log`（0 错误）通过。Windows/macOS 安装包与真实外部历史迁移验证为未验证（用户自测）。
