# U08 扩展卡片与网关能力目录验收

**未验证。** 本轮只交付文档。实施后按票中的验收项记录候选版本、环境、操作、实测结果与未覆盖范围。[实施票](../tasks/U08-extensions-gateway.md)

## 实施记录

**实施完成，待 Lead 验收。** 工作区提交 `4ead08f5d7a43529c35dd2fb52fb9374315fab2d`。

- 发现扩展使用共享卡片。名称和版本在标题行，发布者、两行描述、分类标签、权限代码各占自己的位置，安装和已安装状态固定在底栏。安装前读取权限映射并确认，失败时保留对话框供重试。
- 工具页把内置能力与外部 MCP 工具放进同一张 DataTable。来源、状态支持多选，筛选标签可单独移除，名称与说明可搜索。行开关立即显示提交状态，失败时撤销乐观显示并复读权威状态。保留“不可开放”和“逐项开放”限制。全选匹配项位于表格上方的工具栏，沿用对可编辑行的筛选。
- 勾选行后可开放、关闭或取消选择。“更多”提供按插件、来源和筛选范围的策略。预览列出目标、变更前后状态和版本。内置选择使用 M3 的全策略 revision 与目录修订，只提交改动的 `changes`。外部 MCP 选择使用其自己的发布 CAS。混合批次中的两个范围分别保存。后一个范围冲突时，预览保留剩余目标和已保存数量，刷新后可提交剩余范围。撤销依据保存时的版本，恢复相应开关状态。
- SSH 主机授权用独立面板插槽挂载现有 `SshHostGrants`。它通过 M3 的资源组补丁提交 `ssh.hosts`，空数组清空这组。“无授权主机”提示来自当前快照。后续由 #20 08 接入专用面板。[M3 消费契约](../../feature_2026-11-29-issue-18-knowledge-memory/evidences/M03-authorization.md#实施记录)
- MCPHub 固定版本为 `f4aad3de1857385b234887bb46f81fbc2fbf8816`。移植卡片、按来源组织选择和行级开关，接入 Huhu 的共享卡片、DataTable、ChoiceSwitch、Popover 与 Dialog。[来源文件与落点](../../../../../../../../docs/upstream/ledger.md#工作台第二波待移植来源)

### Linux 已运行

以 `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1` 为共同前缀，串行运行以下命令。原始日志在 `/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U08-extensions-gateway/`。

- `pnpm exec vitest run packages/workbench/test/tool-directory.test.ts`，3 项通过。覆盖空目录、一个内置加多个外部来源、来源／状态／文本组合、逐项开放限制、两类保存的版本及补丁形状。日志为 `tool-directory-vitest.log`。
- `pnpm exec vitest run packages/kernel/test/kernel-exposure.test.ts`，100 项通过。包含 SSH 与知识资源组以两种顺序交错提交，验证过期版本被拒绝和重试后保留两组。日志为 `kernel-exposure-vitest.log`。
- `pnpm --filter @huhu/workbench run typecheck`，退出码 0。最终日志为 `typecheck-final.log`。

### 待 Lead 验收

- [mcp-aggregation.spec.ts](../../../../../../../../tests/e2e/workflows/mcp-aggregation.spec.ts) 的“U08 统一目录多选来源与状态，开关失败回滚，混合批量与 CLI 和 MCP 结果一致”和“U08 网关工具写入与独立 SSH 授权保留知识资源组”。同一文件的 UX14 和 P3 复验撤权与外部工具、资源、提示的原入口。
- [acceptance.spec.ts](../../../../../../../../tests/e2e/workflows/acceptance.spec.ts) 的“能力网关：逐项即时保存，批量预览遇版本冲突可刷新后保存”。
- [shell.spec.ts](../../../../../../../../tests/e2e/shell.spec.ts) 的“外部扩展（ACC-PL-03/04）：发现页安装快速剪藏，权限确认后运行命令写入收件箱；卸载保留数据”和“能力网关：开放/关闭能力开关、不可开放的能力无开关；创建令牌只显示一次并可撤销；MCP 开关”。
- [gateway-package-boundaries.spec.ts](../../../../../../../../tests/e2e/workflows/gateway-package-boundaries.spec.ts) 的“G8.2 同包批量授权拒绝陈旧策略，Web 缺资源和缺入口返回明确错误”。此用例由隔离候选包包装器运行。
- Linux Playwright、CLI/MCP 联验和画面对照待跑。Windows/macOS、真实 SSH 主机与密钥、真实远程 HC、发布包为未验证（用户自测）。

### task08 第四批集成复验修复

实施完成，待 Lead 验收。变更提交 `e94f37d4e805fa3ba54b19791c4f86962e0b1ea9`。原失败使用 `main@283f71b9`，修复基线为 `7eff73d3`。

使用现行 ToolPolicyCatalog、能力策略、知识 ID 生成器和公开接口。 [工具目录](../../../../../../../../packages/workbench/src/gateway/ToolPolicyCatalog.tsx)

以下为诊断结果和 Lead 复跑的用例。

- `tests/e2e/shell.spec.ts` 原 L3328 · **能力网关：开放/关闭能力开关、不可开放的能力无开关；创建令牌只显示一次并可撤销；MCP 开关**。用例。模糊标签同时命中搜索区域和输入框。按精确角色与名称使用实际文本输入，保留开关、令牌和 MCP 行为断言。 [原失败 e2e-4-3](../../../../../../../../temp/skills-hub/dev/2026-11-30-program-workbench-wave/lead/e2e-4-3.log)
- `tests/e2e/workflows/mcp-aggregation.spec.ts` 原 L153 · **U08 统一目录多选来源与状态，开关失败回滚，混合批量与 CLI 和 MCP 结果一致**。用例。原命令对默认未开放的 mcp.catalog.list 发起 CLI 查询。补充默认拒绝断言，在隔离 Vault 开放目录读取，再核对 CLI 与 MCP 的策略结果和撤销。 [原失败 e2e-4-4](../../../../../../../../temp/skills-hub/dev/2026-11-30-program-workbench-wave/lead/e2e-4-4.log)
- `tests/e2e/workflows/mcp-aggregation.spec.ts` 原 L275 · **U08 网关工具写入与独立 SSH 授权保留知识资源组**。用例。知识 Note 和 Scope ID 的后缀中有 schema 不接受的连字符。用生产 newId 建立夹具，保留 SSH、工具开关和知识组的逐次 CAS 检查。 [原失败 e2e-4-4](../../../../../../../../temp/skills-hub/dev/2026-11-30-program-workbench-wave/lead/e2e-4-4.log)
- `tests/e2e/workflows/mcp-aggregation.spec.ts` 原 L633 · **P3 正式来源页面添加服务、预览发布并访问真实资源和提示**。用例。从来源详情应用「查看此来源的目录」，让发现的工具进入当前渲染范围。保留来源许可、发布、真实工具调用、资源、模板和提示断言。 [原失败 e2e-4-4](../../../../../../../../temp/skills-hub/dev/2026-11-30-program-workbench-wave/lead/e2e-4-4.log)

逐项使用 `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1` 前缀执行下列命令。

- `pnpm exec vitest run packages/workbench/test/tool-directory.test.ts` · 3 项通过 · [task08-tools.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U05-ledger/task08-tools.log)
- `pnpm exec vitest run packages/kernel/test/kernel-exposure.test.ts -t '管理能力|管理授权'` · 3 项通过 · [task08-exposure.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U05-ledger/task08-exposure.log)
- `pnpm exec vitest run packages/kernel/test/mcp-sources.test.ts -t 'refreshing an enabled MCP source'` · 1 项通过 · [task08-mcp-catalog.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U05-ledger/task08-mcp-catalog.log)

Linux Playwright 与实际界面截图待 Lead 验收。Windows/macOS、真实 SSH 主机和密钥、真实远程机器及 release 打包未验证（用户自测）。

### task14 第七批整合复跑修复

- 状态 — 实施完成，待 Lead 验收。`wave/ux` 快进至 Lead Linux 基线 `6c19d729`。第七批复跑中任务布局 5 项通过，MCP 聚合 10 项通过、1 项跳过，失败集中在 U08 夹具的知识策略写入。[布局日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-program-workbench-wave/lead/e2e-7e-1.log) · [MCP 日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-program-workbench-wave/lead/e2e-7e-2.log)
- `a842dc652424d2c8775481b266dceeaa3a0001e9` · task13 的夹具把作用域写成 `scope-u08`。后缀只有 3 个字符，`knowledge.policy.update` 在主体授权和目录规则两个位置拒绝该 ID。现复用 `newId("scope")`，通过公开知识策略接口保存生成的同一作用域。复查同一 spec 的其余调用，知识授权、目录规则和网关资源组共用这一个 ID。这次代码变更仅涉及 Playwright spec。[知识 ID 约束](../../../../../../../../packages/contracts/src/knowledge.ts#L4) · [ID 生成器](../../../../../../../../packages/contracts/src/ids.ts#L15)
- Linux 隔离 Engine 夹具通过。使用 `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 plugins/tasks/node_modules/.bin/tsx /home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U08-extensions-gateway/task14-scope-probe.mts`。实际策略拒绝旧 ID 的两个字段，接受新 ID。写入知识资源组、授予 SSH 主机、开放 `notes.list`、撤销 SSH 主机后，修订号依次为 1、2、3、4，每次读回均保留原知识资源组。Playwright spec TypeScript 语法诊断为 0，`git diff --check` 通过。本次没有改动产品包，无包级类型检查。[探针脚本](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U08-extensions-gateway/task14-scope-probe.mts) · [探针日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U08-extensions-gateway/task14-scope-probe.log)

Lead 复跑 `tests/e2e/workflows/mcp-aggregation.spec.ts` 的「U08 网关工具写入与独立 SSH 授权保留知识资源组」。Linux Electron UI 复跑尚未执行。Windows/macOS、真实 SSH 主机和密钥、真实远程 HC machine、release 打包未验证（用户自测）。

### task15 全量 Vitest 与质量门禁修复

- 状态 — 本次派发范围实施完成，待 Lead 在整合候选复验。Lead 的 Vitest 基线为 `main@6c19d729`，派发后在 `wave/ux@0babd8fe` 执行 `git merge --no-edit main`，已是最新。四个指派失败均在各自文件单跑中复现。[全量日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-program-workbench-wave/lead/final-vitest.log)
- `c1e71cb4ab545b0dd7f31fda0aff0bcc043716ed` · MCP 来源面板夹具补齐内置能力目录并独立解析外部来源与外部目录。测试依次确认来源加载、来源空态与目录仍在加载、目录完成后所有加载提示均消失。
- `0faeab049fd8404028669ec46e416fbd48c5b2ee` · 桌面事件日志属于监听器。撤销凭据仍会终止该凭据的 socket，其他桌面凭据继续收到同一日志中的事件。获邀 Web 的事件日志仍随该邀请会话结束。补发用例建立首次连接，实际收到第 1 帧后断开，再携原 epoch 和 lastSeq 补收第 2、3 帧。未来序号、未知 epoch、非法序号均验证精确 resync 帧。
- `2b7a9810a22b55bc3e7b138622630f6989f2f95f` · AR-15 用现有系统回收站测试端口移动夹具目录，并断言档案删除回执的状态、路径、去向及实际文件内容。覆盖真实 CLI 能力调用，使用隔离目录充当回收站。
- `e0c7798b4e4762d550e638992f796e2b8befc340` · UX 矩阵用 `test.info()` 获取当前用例信息，Vault 提交 spec 删除未用的导入。账本报表在 PageLayout 槽内保留原生筛选地标及折行布局，预算汇总选择器合并为一段。移除 Knip 指出的废弃忽略项。无新增 lint disable。[静态检查输入](../../../../../../../../temp/skills-hub/dev/2026-11-30-program-workbench-wave/lead/pre-lint-t245.txt)
- `7711e53cdeda461ec00d615e5bddcd7c8ad4ba9a` · U03 的属性测试依据 K3/K4 验证真实 YAML 键、有值和空数组标签、标量标签、完整的新增按钮名称。工作台空文档的新增按钮回归测试先复现提前返回，随后由统一空态条件修复。保留独立编辑器的空态和 YAML 诊断。按固定 OK 提交 `44a2e0a6acce5952da0764746e3693fded5025b4` 刷新 `PATCHES.md`、重放清单、压缩补丁及逐文件来源目录。ORCA 来源行逐字节一致。[原失败](../../../../../../../../temp/skills-hub/dev/2026-11-30-program-workbench-wave/lead/pre-testvendor.log) · [原门禁输出](../../../../../../../../temp/skills-hub/dev/2026-11-30-program-workbench-wave/lead/pre-okpatches-t245.txt) · [补丁登记](../../../../../../../../packages/editor/src/vendor/open-knowledge/PATCHES.md)

#### Linux 已运行

以下验证使用 Node 24.22.1，并通过 `flock /home/wta/projects/huhu/temp/dev/verify.lock` 串行执行。日志在 [U08 原件目录](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U08-extensions-gateway/)。

| 命令 | 单文件结果 |
| --- | --- |
| `pnpm exec vitest run apps/desktop/test/mcp-sources-panel.test.ts` | 修复前 1 失败、4 通过，修复后 5 通过。仍有 React `act` 提示。 |
| `pnpm exec vitest run packages/kernel/test/server.test.ts` | 修复前 2 失败、18 通过，修复后 20 通过。 |
| `pnpm exec vitest run apps/engine/test/engine.test.ts` | 修复前 1 失败、48 通过、4 跳过，修复后 49 通过、4 跳过。 |
| `pnpm --filter @huhu/editor exec vitest run -c vitest.vendor.config.ts --maxWorkers=1 --project ok-app src/vendor/open-knowledge/app/src/components/PropertyPanel.test.tsx` | 新增的空态断言修复前失败，修复后 40 通过。 |

- 对 `@huhu/desktop`、`@huhu/kernel`、`@huhu/engine`、`@huhu/plugin-ledger`、`@huhu/editor` 分别执行 `pnpm --filter <包> run typecheck`，均退出 0。
- `pnpm exec oxlint -c oxlint.json` 仅检查本轮相关桌面、内核、Engine、账本和两份 Playwright spec，退出 0。`pnpm exec stylelint plugins/ledger/src/ui/ledger.css` 与 `node scripts/check-css-duplicates.mjs` 退出 0。
- `node scripts/ok-patches.mjs --check` 零漏登、零多登。用本机固定 OK 和 ORCA Git 副本执行 `--refresh-replay`、`--refresh-catalog`、`--check-vendor-directories`、`--check-catalog`、`--replay`，均退出 0。OK 从固定提交重放 1,544 个文件，文件集合和字节零差异。`git diff --check` 通过。

#### Lead 复跑

- 同一整合候选上的 `pnpm test`、`pnpm test:vendor`、`pnpm lint` 和 `pnpm knip`。
- `tests/e2e/knowledge/editor-s3-properties.spec.ts` · 「U03 标签仅来自 YAML，受管属性在富文本中只读」。
- `tests/e2e/workflows/ledger.spec.ts` · 「U05 记账后总览、流水、日历和报表对应业务日，筛选无结果保留卡片与表头」及「L6 预算进度和明细同源，复制冲突在独立 Web 中可核对」。
- `tests/e2e/workflows/ux-matrix.spec.ts` · 「U09 K1–K4 W1 知识库」及「U09 L1–L2 D1 D3 S1 账本总览与报表」里各一例 `1280×800 DPR 1 light text 100%`。
- `tests/e2e/workflows/vault-commit.spec.ts` · 「F04 获邀 Web 在系统拒收后可取消，按同一修订确认才永久删除」。

本轮未运行 Playwright、整库套件、全仓 lint 或 Knip。Windows/macOS、真实 SSH 主机和密钥、真实远程 HC machine、release 打包未验证（用户自测）。

## Lead 验收

**通过（Linux 整合候选）**（2026-12-01，Lead）`main@544b6629` 整合候选核验：网关与扩展单测在全量 Vitest（`c12-vitest.log`）通过；`tests/e2e/workflows/gateway-package-boundaries.spec.ts`（`c2-e2e-workflows-1.log`）、`tests/e2e/workflows/mcp-aggregation.spec.ts`（`c2-e2e-workflows-2.log`）、`tests/e2e/ssh/management-grants.spec.ts`（`c12-e2e-grants.log`）与 `u09b-6.log`（18/18）全通过。Windows/macOS 为未验证（用户自测）。
