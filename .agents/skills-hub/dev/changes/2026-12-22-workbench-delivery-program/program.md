# 双 Change 实施编排

## 本机接续

先读[交接](handoff.md)、[分项证据](evidence.md)和[分支登记](branches.tsv)。本轮各分支先逐级合入 `integrate/workbench-completion-20261226`，按精确提交回收已合且无人使用的分支。受保护的主线和整合线保留至交付。仅在本机 Windows 串行开发验证，图形界面在独立桌面运行。其他平台留到最终推送和发行。

2026-12-29 起使用 D 盘的独立检出、临时资料库、缓存和构建目录。按任务实际写入卷核对资源，系统盘的默认路径不决定 D 盘任务能否启动。开发期若另一个检出正在验证，先等其结束。三份 Change 均完成后做最终知识核对、归档和引用校验，归档前仍用原路径审核。

| 成员 | 权威记录 | 进入实施前的核对 |
| --- | --- | --- |
| A 产品重构 · 24 票 | [入口](../2026-12-22-product-perfection-overhaul/README.md) · [决定](../2026-12-22-product-perfection-overhaul/decisions.md) · [规格](../2026-12-22-product-perfection-overhaul/spec.md) · [计划](../2026-12-22-product-perfection-overhaul/plan.md) · [原型](../2026-12-22-product-perfection-overhaul/prototype/index.html) | SHA-256 `32a9bf4df833071f688711a08a8be862de0bc1465cc7a1dffd575562f0be9edd`，8 文件，原有方向 Q1–8 含 Q3-Mono，以 A 为准 |
| B 版本历史与文件 · 15 票 | [入口](../2026-12-22-git-graph-and-vault-files/README.md) · [决定](../2026-12-22-git-graph-and-vault-files/decisions.md) · [规格](../2026-12-22-git-graph-and-vault-files/spec.md) · [计划](../2026-12-22-git-graph-and-vault-files/plan.md) · [原型](../2026-12-22-git-graph-and-vault-files/prototype/index.html) | SHA-256 `60eba7ee23bf905c95878a49f0a54a5000430a8b75bd9c0b4905ae5a4767ab30`，14 文件，B2 仅精修提醒时间图与关联控件。对照[四时段](../2026-12-22-git-graph-and-vault-files/source/time-arc-B2.png) |
| 本批次 | [优先级、交接与组合验收](spec.md) · [可复制的 Goal](README.md) | 统筹实施、组合验收、全分支合回主线、推送、复盘、知识提升、清理和再次推送。各票结果仍归原票 |

## 启动和恢复

1. 先用 `git status --short --branch`、`git worktree list --porcelain` 和分支历史核实仓库、主检出、远端、各工作树与正在进行的 Git 操作。检查各树的已暂存、未暂存、未跟踪文件和必要的忽略项。核对远端主线、当前版本和 CI。记录本批负责的路径和既有修改，后续逐一结清。
2. 对 A、B 分别运行 `node .agents/skills/dev-prototype/scripts/fingerprint.mjs <成员路径>/prototype --expect <上表完整值>`。若有差异，按实际资源和确认记录核实受影响部分。读成员规格、计划、原票、实测提交与同名报告，已有有效结果直接复用，缺证只补缺口。
3. 依下表找最早就绪的原票。使用 `$dev-build` 按原契约实施，`$dev-review` 独立审查，`$dev-verify` 验收真实结果。每次交付、合并、验证或阻塞变化都刷新顶部接续点。详细进度维护在原票，有实际结果才写同名报告。受阻时继续其余已获准且输入就绪的工作。

## 实施与审查

按执行环境选择协作方式。记录原票、基线、写入范围、实际提交、验收结果及未解决问题。已有回执用于追溯，不要求恢复旧会话。并行时按 [dev-parallel](../../../../skills/dev-parallel/SKILL.md) 划分互不重叠的写入范围，逐次检查资源，同一文件只有一个写入者，不递归派发。

实施阶段只跑受影响的单测，每次一个文件。审查独立于实施，核对实际差异、原票和行为证据。相同问题两次修复未果，第三次动手前先带复现和两次尝试做独立只读诊断。整合、E2E、截图、全仓验证和验证用打包统一安排，遵守根指令的串行限制。
## 推荐的串行路径

箭头是单人可执行顺序。真正的阻塞由 A/B 原票直接依赖和本批交接条件决定，不把串行先后都解释成技术依赖。单独满足接口定义只允许编写消费者，真实联调等到提供方可运行。

| 阶段 | 唯一原票入口 | 离开条件 |
| --- | --- | --- |
| A 首轮采样 | [A01](../2026-12-22-product-perfection-overhaul/tasks/01-perf-baselines-e1-e3.md) | E1–3 在产品改动前采样，固定输入、平台与计时口径 |
| A 共享底座和高风险修正 | [A03](../2026-12-22-product-perfection-overhaul/tasks/03-shared-ui-primitives-and-css-baseline.md) → [A02](../2026-12-22-product-perfection-overhaul/tasks/02-desktop-minify-and-babel-scope.md) → [A04](../2026-12-22-product-perfection-overhaul/tasks/04-mail-richtext-oversized-and-outbox-recovery.md) → [A06](../2026-12-22-product-perfection-overhaul/tasks/06-notes-inline-find-plaintext-and-editor-fixes.md) → [A08](../2026-12-22-product-perfection-overhaul/tasks/08-ledger-cross-page-undo-and-q8a-derived-index.md) → [A10](../2026-12-22-product-perfection-overhaul/tasks/10-engine-vault-and-transport-hardening.md) → [A05](../2026-12-22-product-perfection-overhaul/tasks/05-safe-master-pw-gc-and-legacy-removal.md) → [A07](../2026-12-22-product-perfection-overhaul/tasks/07-tasks-visual-conflict-and-host-drafts.md) → [A09](../2026-12-22-product-perfection-overhaul/tasks/09-mcp-redacted-stderr-policy-and-reauth.md) | 03 先于 05/07/09。W1 九票落地并通过原分组验收，才进入全仓格式提交 |
| A 契约和加载 | [A11](../2026-12-22-product-perfection-overhaul/tasks/11-builtin-plugin-registry-and-format-baseline.md) → [A12](../2026-12-22-product-perfection-overhaul/tasks/12-restricted-search-bm25-and-read-models.md) → [A13](../2026-12-22-product-perfection-overhaul/tasks/13-ws-subscribe-first-and-safe-keepalive.md) → [A14](../2026-12-22-product-perfection-overhaul/tasks/14-single-graph-dual-entry-and-lazy-chunks.md) | 11 独占格式与登记基线。验证受限检索、恢复矩阵、事件和独立入口 |
| A 工作台 | [A15](../2026-12-22-product-perfection-overhaul/tasks/15-design-system-v2-themes-and-typography.md) → [A16](../2026-12-22-product-perfection-overhaul/tasks/16-css-architecture-cleanup-and-outer-scroll.md) → [A17](../2026-12-22-product-perfection-overhaul/tasks/17-shell-chrome-q1a-q5a-q6a-q7a-and-launch-home.md) → [A18](../2026-12-22-product-perfection-overhaul/tasks/18-command-palette-q2a-dynamic-island-and-motion.md) | 主题、滚动、窗口、首页、控件和原型对照已按 W3 核验 |
| A 插件 | [A19](../2026-12-22-product-perfection-overhaul/tasks/19-flagship-notes-tasks-automations-polish-and-split.md) → [A20](../2026-12-22-product-perfection-overhaul/tasks/20-terminals-homecli-and-ssh-virtual-sftp-split.md) → [A21](../2026-12-22-product-perfection-overhaul/tasks/21-daily-plugins-mail-ledger-safe-plugins-center.md) → [A22](../2026-12-22-product-perfection-overhaul/tasks/22-versioning-explicit-git-sync-and-backup-polish.md) | 交付拆分后的 Notes/Tasks、HomeCLI、日常插件和版本引擎，保留 W4 组合与视觉核验。核对下表交接，不提前把 A 整体标完成 |
| B 项目 Git | [B01](../2026-12-22-git-graph-and-vault-files/tasks/01-graph-navigation.md) → [B02](../2026-12-22-git-graph-and-vault-files/tasks/02-commit-diff.md) → [B03](../2026-12-22-git-graph-and-vault-files/tasks/03-working-tree.md) → [B04](../2026-12-22-git-graph-and-vault-files/tasks/04-push-and-sync.md) | 读图、两种差异、工作区与推送/同步共享守卫均有实际结果 |
| B 文件路径 | [B05](../2026-12-22-git-graph-and-vault-files/tasks/05-note-timeline.md) → [B06](../2026-12-22-git-graph-and-vault-files/tasks/06-agents-tree.md) → [B07](../2026-12-22-git-graph-and-vault-files/tasks/07-display-ignore.md) → [B08](../2026-12-22-git-graph-and-vault-files/tasks/08-tree-tools.md) → [B09](../2026-12-22-git-graph-and-vault-files/tasks/09-batch-paths.md) → [B10](../2026-12-22-git-graph-and-vault-files/tasks/10-attachment-viewer.md) | 文档历史、.agents、规则、菜单和图片在同一工作台回读，跨主体负例通过 |
| B 任务与设置 | [B11](../2026-12-22-git-graph-and-vault-files/tasks/11-task-links.md) → [B13](../2026-12-22-git-graph-and-vault-files/tasks/13-time-arc.md) → [B12](../2026-12-22-git-graph-and-vault-files/tasks/12-reminder-layout.md) → [B14](../2026-12-22-git-graph-and-vault-files/tasks/14-storage-layout.md) → [B15](../2026-12-22-git-graph-and-vault-files/tasks/15-card-settings.md) | 按 B2 的全天日弧接入共享时间字段，再验提醒容器，四个插件/壳层场景和所有截图来源均覆盖 |
| A 工程收口 | [A23](../2026-12-22-product-perfection-overhaul/tasks/23-repo-gates-ts-coverage-and-ci-sharding.md) | 对已含 B 的候选重新核对 TS、行数、检查、CI 和资产。不得为 B 放宽 A 的门槛 |
| 共同终验 | [A24](../2026-12-22-product-perfection-overhaul/tasks/24-docs-skills-sync-and-final-acceptance.md) | [批次规格](spec.md)的组合旅程与 A24 使用同一产品提交。完成验证用构建、主线核对与交接 |

B 没有给 A 原票新增反向实现依赖。把 B 插在 W4 与 W5 之间是为避开格式提交和目录拆解，并让 A23、A24 直接覆盖最终产品。若 A23 已先落地，保留它，B 落地后只复核受影响的门禁与最终候选。若只收到 A 的授权，按 A 自己的终点交付并记录 B 未完成，不能以本编排阻止已授权工作。

## 交接责任

| 提供者 | 消费者 | 在提供方原票报告和整合树核实 |
| --- | --- | --- |
| A03、20、22 | B01–05 | 不再从 UI 读 Git 引擎。Vault 与 HomeCLI 各自根目录和选择隔离，统一差异核心、历史保护和 A22 同步页可用。B 新增图视图并保留 A22 原有入口 |
| A09、10、22 | B04、14 | 核对脱敏导出、外发默认关闭、持久回执、流式导入与冲突取消结果。不能让图上的“推送”略过任一步 |
| A06、07、11–13、19 | B05–12 | 真实的 DocumentSession、草稿与权限、插件清单、读取可见性、失效事件和新版组件。按 B 各票实际需要交接，禁止复制 A 的旧入口 |
| A15–18 | 所有 B 界面，特别是 B08、12–15 | 实际主题和尺寸、共享浮层及滚动所有者、首页编辑事务已核对。B 只拥有新增内容，壳层冲突按 A |
| A01、14 与 B 各票 | A23、24 | 同输入复测，确认禁用插件的代码未回首屏。检查 B 的媒体与编辑器、测试类型、临时夹具、手册和截图 |

## 从分支到主线交付

以下步骤属于完整 Goal，贯穿上面的票据顺序。A24 在同一产品候选上完成终验。所有步骤由 Lead 对照[批次通过条件](spec.md)核验。

### 1. 逐条合回 main

**无论累计使用多少个 worktree，本批每一条分支都必须 merge 回 `main`。** 允许按直接父分支逐级合入。每次创建、接手、复用或交回工作树，随原票或本节记录路径、分支、直接父分支、基线和最终提交。保留已回收分支记录，复用同一路径时另记新分支。临时 detached 检出若产生交付提交，先建立可追溯引用再合入。

1. 交回前按路径核对差异和暂存清单，完整提交各检出的可交付改动。包含启动时已有的改动、本轮规划与配置、实现、测试、文档和验收记录。排除凭据、真实用户资料、受忽略的运行原件与生成物。其他会话尚在写入或归属不清的内容先保护、核实并单列，禁止用清空、藏匿差异或强删工作树制造干净状态。
2. 从叶子开始，按[逐级合并方法](../../../../skills/dev-worktree/references/parent-merge.md)在独立集成树逐条合并。记录父分支原提交、子分支最终提交、验证通过的双亲合并提交以及测试依据。用 `git rev-list --parents -n 1 <合并提交>` 核对顺序，确认父分支未变后再推进。已有祖先关系时回读证明即可。冲突按 A 优先与 `$dev-merge-conflict` 处理，保留 B 未冲突能力并复验。
3. 每条子分支含后续返修都要进入直接父分支，整合分支最终合回 `main`。对登记的每个最终 SHA 执行 `git merge-base --is-ancestor <SHA> main`，刷新远端引用后再逐一查 `origin/main`。补交的新提交要重新核验。回收前保存对应关系。仅有 PR、squash、cherry-pick、文件内容相同或分支已删除都不能替代合并证明。

### 2. 固定验收提交

A23、A24 的产品、文档及随包技能整合后，保留当前版本，用 `node scripts/sync-version.mjs --check` 检查版本一致性。记录主线上待验收的提交。回收空闲资源，在一个干净检出中按 A24 和[批次规格](spec.md)串行终验。使用不发布的构建或 CI 取得安装包及服务端验证证据。缺少环境时记录缺口，不得以发版取得证据。若产品变化，明确影响并复验。

### 3. 合回主线并推送开发成果

全部开发分支逐级合回 `main`，终验通过后推送 `main`。刷新远端引用，记录产品提交、主线 CI 和分支合入证明。处理首败并保留复验依据。产品提交变化后重新确认相关验收范围。第一次推送后继续完成以下步骤。

### 4. 复盘与长期改进

用 [dev-reflect](../../../../skills/dev-reflect/SKILL.md) 对 A、B 和总编排共同复盘一次。根据原始决定、审查、首败、修复与反例说明采纳、拒绝和待办的理由。按 [dev-personalize](../../../../skills/dev-personalize/SKILL.md) 和[知识导航](../../notes/AGENTS.md)查重，把可复用的结论写入相关笔记、技能或根指令，注明适用条件、操作和核验依据，更新索引和引用。单次授权不提升为长期规则。

补齐三份 Change 的 `evidence.md`。总编排链接两份成员报告、组合验收、产品提交和分支合并记录。更新各自入口，方便用户直接审核。保留正式证据，不依赖已清理的脚本或旧电脑路径。

### 5. 删除临时交接材料

按 2026-12-27 的要求，整合时即移除本编排下的 `source` 和 `reproduction` 两个目录。正式结论归入证据页，后续不再创建临时交接目录、日志或探针副本。三份 Change 中其余临时材料在终验后清理。保护成员原型、来源、原票、测试、正式证据和用户文件，核对审核入口及本地和远端树。

### 6. 再次提交并推送主线

把复盘、知识更新、正式报告、索引和清理删除项提交，收尾分支也逐级合回 `main`。再次推送并刷新 `origin/main`，核对远端头、CI 和所有分支的祖先关系。确认产品提交仍为最终主线祖先。以下命令应无输出，同时核实本地没有未跟踪或忽略的残留。

```sh
git ls-tree -r --name-only origin/main -- .agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/{source,reproduction}
```

记录产品与收尾两次主线推送的提交、普通 CI、长期知识路径、清理结果及三份 Change 的审核入口。直到两次 CI 真实结束、A24 全部通过且清理验证成立前，不升版、不打标签、不触发发行工作流。

### 7. 验收完成后正式发行补丁并核对剩余分支

自 2026-12-25 09:56 UTC+8 起，本批在两次主线推送之后**不停止**。核对当时最新公开稳定 Release、标签实际指向与 main 版本，再按仓库正式[发行技能](../../../../skills/ops-deploy/SKILL.md)提升一个 patch，不能硬编码降版。以 2026-12-25 的远端快照 v0.0.23 为例，若发行时基线仍相同，下一版是 v0.0.24。提交版本变化到 main、推送回读，确保版本同步、普通 CI 和最终版本化提交的构建/必要复验通过，然后从该提交走正式发行流程；不移动已有标签。记录签出提交、实际 tag 解引用、workflow URL/终态、Release ID/链接以及公开、非预发行、latest 状态。下载并核验正式检查清单中的每个安装包和服务包、校验文件及 SHA-256；不把裸构建或较旧版本包当作正式成品。不得把发行流程作 A24 的替代，也不部署或预览。

逐个列出分支、worktree、父、子和两父合并提交，核对收尾期间新出现的分支、开放 PR、保护规则及未提交工作。每个候选（含 CI-only、handoff 和修复叶）须在 main 和最新 origin/main 都通过祖先检查；只把当前应交付内容带到产品树，临时诊断仍要保留真实合并历史并在收尾还原非产品配置。先验证备份和权属、对每个远端头做并发变更保护，再收回已合并分支及自有 worktree。不要用强推、重置用户主检出或销毁未合并的他人工作来实现“只剩 main”。若新分支、在用检出或既有用户修改阻塞，应记录保护状态和恢复条件。最终复点远端与本地 branch 仅 main、全批最终提交均可达、用户原有未交付修改保持原状、三份 Change 在完成后统一归档且审核文件和链接仍有效。未完整满足任一项，不签全批完成。

## 资源和证据

Lead 统一遵守[根指令](../../../../../AGENTS.md)与[环境复测](../../context/environment.md)。旧测量不代表下一轮预算。一次只运行一项验证或重负载。每次核对进程、内存、实际写入卷和缓存。定向单测等至少 12 GiB，重负载至少 20 GiB，相关卷至少 40 GiB 且使用率不超过 85%，inode 使用率不超过 90%，运行中触发根限额即停止本任务高负载。整机上限含主检出 4 worktree、含 Lead 7 个 CLI。另行派发须有相应授权、资源与独立写入边界，先核对实际会话、进程和预留。优先串行。

运行输出仅用于本机核对。结束时复核 `git worktree list --porcelain`、活动会话、进程和磁盘。已验收且不再复用的临时终端、集成树、分支及可再生文件依归属安全回收。保留的对象记路径、占用、原因和恢复条件。
