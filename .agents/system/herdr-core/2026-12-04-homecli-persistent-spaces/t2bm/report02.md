# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- terminal_address — t2bm
- task — task02.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bm/task02.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bm/report02.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/evidences/09-shared-file-tree.md、/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/evidences/10-shared-change-graph.md
- 执行结果 — done

## 成果与运行指针

`hc/views` 检出干净。两步的提交顺序如下。

- `ea8d83aee95a7cae1f53b021808d0514fdcc3d08` 完成 hc09。笔记的 `FileTree.tsx` 接入共享渲染、字形和样式，`file-tree-extension-badge.ts` 和 `file-tree-icon-sprite.ts` 删除重复的文件夹与文件图标实现。原 Pierre 模型、菜单、拖动、保护规则和写后重定位仍由笔记宿主管理。根锁文件仅增加 `@huhu/ui` 的 Pierre 条目，版本和校验与已有 editor 依赖一致。同步了 `shell.spec.ts` 与 `homecli-workbench-tools.spec.ts` 的 `treeitem` 选择器，并更新 09 进度行。
- `26fc98f6dfcde35d1351f34149b86d3719c3bad4` 实施 hc10。共享 `CommitGraph.tsx`、`commit-graph-model.ts` 和 `commit-graph.css` 实现五列、泳道、引用筛选、列宽调整和提交详情。`git-history/read.ts` 共用只读 Git 查询与版本读取，`ReviewDiff.tsx` 增加对已有统一补丁的展示。Home CLI 从 `WorkbenchChanges.tsx` 打开图谱，本机查询接到 `workbench-changes.ts`，远端查询接到 `target-workspaces.ts` 与 `target-workspace-capabilities.ts`。`review.ts` 与 `target-machine.ts` 将只读图谱的进程环境传给各自 Git 执行入口。Vault 从 `SyncPage.tsx` 打开同一图谱，`repo.ts` 提供当前 Vault Git 对象，`sync.ts` 与 `descriptors.ts` 提供本地、远端、基线和文件版本。`ConflictView.tsx` 展开文本冲突的共同基线。版本管理原补丁视图改用共享显示。新增图谱单测与 `hc10-change-graph.spec.ts`，更新 10 进度行。

图谱采用确认原型 v5 的布局和文案，复刻 Orca 的父对象泳道推进、24 px 行、11 px 泳道、分支和标签列、HEAD／合并／普通节点及详情。使用共享 Dialog 展开图谱，原工作区变更和同步预览在关闭后接续。图谱按 100 条扩展显示范围，单次浏览上限为 1,000 条，可用引用筛选缩小范围。[Orca 图谱布局](https://github.com/stablyai/orca/blob/dc9745faa8adc78519fe806936b8a83f2fe488c5/src/renderer/src/components/editor/git-graph/git-graph-tab.tsx) · [泳道模型](https://github.com/stablyai/orca/blob/dc9745faa8adc78519fe806936b8a83f2fe488c5/src/shared/git/history/git-history-graph.ts) · [SVG](https://github.com/stablyai/orca/blob/dc9745faa8adc78519fe806936b8a83f2fe488c5/src/renderer/src/components/right-sidebar/source-control/sync/git-history-graph-svg.tsx) · [提交详情](https://github.com/stablyai/orca/blob/dc9745faa8adc78519fe806936b8a83f2fe488c5/src/renderer/src/components/editor/git-graph/git-graph-details.tsx)

Modern Web Guidance 用于五列的表头语义、键盘调整、焦点可见性和状态提示。项目 Electron 44.9.1 的本机依赖映射为 Chromium 152.0.7977.167。Graph Git 读取使用现有进程入口，禁止网络协议和按需获取缺失对象。Vault 显式同步预览继续按原语义获取远端引用。[Git 只读选项与环境](https://git-scm.com/docs/git)

### 验收对应

| 条件 | 实施与证据 |
| --- | --- |
| hc09 共享树接入及原有操作 | 笔记共用已有 Pierre 和共享呈现层，Home CLI、SSH、变更列表继续使用上一提交的新树。锁文件 diff 只增 UI 条目。已验证笔记资源树写入反馈、扩展角标与外部刷新，以及共享树键盘及分页。三个入口的真实显示与操作由 hc09 专用 E2E 复核。 |
| hc10 分叉、合并、引用、父跳转、文件差异及返回 | `CommitGraph` 唯一渲染入口。真实 Git 夹具核对完整提交 ID、标签剥离、远端引用、父边、首父差异、改名原／新路径和二进制内容状态。桌面用例按 Git 读出的对象 ID 定位行，检查缩窄窗口和返回后的原选择。 |
| 未提交、历史、同步方向及只读浏览 | Home CLI 原未提交面板保留，干净和初始仓库仍可打开图谱。Vault 读取真实本地和跟踪引用，双向计数用 `rev-list --left-right --count`，跳过原因沿用同步服务。定向测试比对前后状态和引用，另验证两个目标机的同名目录各读各的提交与文件，没有新增终端。 |
| 缺失、截断、冲突和目标隔离 | 提交读接口保留浅检出对象中的真实父 ID，缺基线和版本不可读有明确状态，超限文本只显示状态。同步文件详情核对配置修订、本地和远端对象，来源变化拒绝旧预览。冲突页新增共同基线，沿用整文件和文本块确认入口。实际断线、只读邀请和主题由 Lead 结合 A11 入口复核。 |
| 保留提交与同步动作 | Home CLI 继续使用原提交预检和修订校验，Vault 原 fetch、pull、push 与冲突确认继续走原能力。定向测试覆盖 stale 确认拒绝、仅提交选定文件、分叉同步、文本及整文件冲突处理。既有笔记和版本管理两版文本沿用 `ReviewDiff`，工作区和版本管理的已有 Git 补丁共用 `ReviewPatch`。Home CLI 会话审查保留行评论。 |

### 已运行的验证

每个单测文件独立运行，并使用 `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run <文件>`。所有调用关闭了 pnpm 本次命令的自动依赖安装。编辑器 vendor 用例使用 `pnpm --filter @huhu/editor exec vitest run --config vitest.vendor.config.ts <文件>` 和同一把锁。

| 文件 | 通过 |
| --- | ---: |
| `packages/ui/test/file-tree.test.tsx` | 5 |
| `packages/editor/test/file-tree-feedback.test.tsx` | 7 |
| 编辑器 vendor `file-tree-extension-badge.dom.test.tsx` | 16 |
| 编辑器 vendor `file-tree-refresh.dom.test.tsx` | 1 |
| `packages/ui/test/commit-graph.test.ts` | 3 |
| `plugins/versioning/test/sync.test.ts` | 21 |
| `plugins/homecli/test/workbench-tools.test.ts` | 3 |
| `plugins/homecli/test/target-workspaces.test.ts` | 11 |
| `plugins/homecli/test/review.test.ts` | 11 |

hc09 的 `@huhu/ui`、`@huhu/plugin-homecli`、`@huhu/plugin-ssh`、`@huhu/plugin-versioning`、`@huhu/editor` 单包 `run typecheck` 均通过。hc10 的 UI、Home CLI 和版本管理单包检查通过。改动文件的格式检查、lint 和 `git diff --check` 通过。vendor 用例首次由根配置查询时被排除，随后用 editor 的 vendor 配置实际运行。过程及最终结果见 `/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bm/task02/`。

### 未运行的验证

`tests/e2e/agents/hc09-shared-file-tree.spec.ts` 留待 Lead 运行。

- A10 Home CLI 目录开合、文件预览、worktree 返回和变更树切换
- A10 笔记沿用文件字形，改名后保留打开文件和目录位置
- A10 SFTP 逐目录读取，保留权限提示、空目录和原文件表图标

`tests/e2e/agents/hc10-change-graph.spec.ts` 留待 Lead 运行。

- hc10 工作区图谱沿父提交审阅真实改名和二进制，返回后提交原选路径
- hc10 Vault 同步保持待推拉方向，图谱读取独立仓库，显式同步才改变引用
- hc10 Vault 文本冲突显示共同基线与两侧，预览不自动确认

受选择器或差异展示影响的既有 E2E 留待 Lead 重放。

- `tests/e2e/agents/homecli-workbench-tools.spec.ts` 中「#19 09 同一文件再次保存后，旧的提交确认会被拒绝」
- `tests/e2e/shell.spec.ts` 中「Agent 文件面板按两个 Space 开文件，并从授权仓库建立和打开 worktree」「homecli 变更审查（ACC-AG-10）：显示工作树差异，在行上加意见，发送后会话终端收到文本并标记已发送；非 Git 目录给出说明」「同步：配置本地远端 → 预览 → 同步；远端副本制造冲突 → 界面逐块解决并推送」

Linux 实际截图与 v5 对照、完整测试套件、构建、打包、全仓检查与 knip 留待 Lead 整体验收。本次验证进程均已退出。

## 阻碍与接续

实施无阻碍。下列 `tests/e2e/agents/homecli-machines.spec.ts` 行由 hc/core 负责，行号以本检出为准。

- 162 与 342 行的文件点击改为 `files.getByRole("treeitem", { name: "readme.txt", exact: true })`。
- 174 行的变更缺席断言改为 `changes.getByRole("treeitem", { name: /box-only\.txt/ })`。

## Lead 验收

2026-12-03 Lead：2026-12-04 Lead：验收未结。在 `26fc98f6` 上构建后运行 hc09、hc10、workbench-tools 与 shell 选定用例：6 通过、5 失败（hc09 笔记改名、hc09 SFTP、hc10 Vault 同步、shell ACC-AG-10、shell 同步冲突）。[运行记录](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/t2bm-02/summary.txt)。本分支未含 hc/controls 的 Core 回收修复，运行后留下 3 个临时 Core 单元，已由 Lead 按其 Vault 环境用 `hc server stop` 回收。修复转 task03。
