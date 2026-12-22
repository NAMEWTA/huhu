# 双 Change 实施编排

## 当前接续点

2026-12-22 · 本轮交付到准备完成。基线 main `85b92d71173942c8f0127d5af38023515f997a15`。核对时 A 目录为前次工作区未跟踪文件，B 和本编排是本轮新增。3 个目录都要随交接保留，不能假定干净检出里已有它们。不得删除或覆盖原材料。没有产品改动、已交付实施票或本批代理预留。

**下一项是 A01**。当前可以核对两套原型、39 张原票、测试数据方案和环境。A 的 [启动清单](../2026-12-22-product-perfection-overhaul/plan.md) 与 [确认记录](../2026-12-22-product-perfection-overhaul/prototype-review.md) 要求审毕整套材料并明确放行，已有 8+1 方向决定不等于整套体验获准。B 的[确认记录](../2026-12-22-git-graph-and-vault-files/prototype-review.md)已登记用户对 B1 交互方式的认可，日期选择图被单独指出需要精修。保留该认可，B2 的[时间图](../2026-12-22-git-graph-and-vault-files/prototype/index.html#time)及关联反馈仍待查看。本次要求截止实施准备。收到后续实施指令时先核实其覆盖范围，已有明确认可直接复用，只限制实际依赖未确认体验的部分，不重复访谈。

| 成员 | 权威记录 | 进入实施前的核对 |
| --- | --- | --- |
| A 产品重构 · 24 票 | [入口](../2026-12-22-product-perfection-overhaul/README.md) · [决定](../2026-12-22-product-perfection-overhaul/decisions.md) · [规格](../2026-12-22-product-perfection-overhaul/spec.md) · [计划](../2026-12-22-product-perfection-overhaul/plan.md) · [原型](../2026-12-22-product-perfection-overhaul/prototype/index.html) | SHA-256 `32a9bf4df833071f688711a08a8be862de0bc1465cc7a1dffd575562f0be9edd`，8 文件，原有方向 Q1–8 含 Q3-Mono，以 A 为准 |
| B 版本历史与文件 · 15 票 | [入口](../2026-12-22-git-graph-and-vault-files/README.md) · [决定](../2026-12-22-git-graph-and-vault-files/decisions.md) · [规格](../2026-12-22-git-graph-and-vault-files/spec.md) · [计划](../2026-12-22-git-graph-and-vault-files/plan.md) · [原型](../2026-12-22-git-graph-and-vault-files/prototype/index.html) | SHA-256 `60eba7ee23bf905c95878a49f0a54a5000430a8b75bd9c0b4905ae5a4767ab30`，14 文件，B2 仅精修提醒时间图与关联控件。对照[四时段](../2026-12-22-git-graph-and-vault-files/source/time-arc-B2.png) |
| 本批次 | [优先级、交接与组合验收](spec.md) · [可复制的 Goal](README.md) | 只组织交付顺序，产品验收仍归各自原票，最终在一个候选上合验 |

## 启动和恢复

1. 用 `git status --short --branch` 与 `git worktree list --porcelain` 确认主检出、差异与整合点。先保护上述未跟踪资料。对 A、B 各运行 `node .agents/skills/dev-prototype/scripts/fingerprint.mjs <成员路径>/prototype --expect <上表完整值>`。如指纹已更新，回各自确认记录定位实际范围。不要把个人评审目录、源图或本机临时材料混进产品提交。
2. 查本节、各成员计划和当前原票的实际变更、同名报告、实测提交。以工作区和可回读结果核实。对已交付票只补变化和缺证，不因换会话重新实施。A 的实施与整合分支按原计划创建，B 接同一整合线。开新检出前确保接收者能读未提交的规划资料。
3. 依下表先找到最靠前且依赖已实际交付的原票。使用 dev-build 读该票、成员规格、固定原型和输出契约。按票实施、补文档和定向测试，再由 Lead 复核合入。后续票只读实际移交的符号和契约，不照旧基线重造文件。
4. 某一票受阻，记录具体未满足条件和所有者，继续已获准、可独立交付且不会踩写入范围的票。每次合入或阻塞变化更新顶部接续点，写明整合版本、刚验票及其报告、解锁项、剩余阻塞、下一动作和真实资源占用。详细进度只维护在成员自己的票或原进度位置。归档移动后同步修正引用。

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
| 共同终验 | [A24](../2026-12-22-product-perfection-overhaul/tasks/24-docs-skills-sync-and-final-acceptance.md) | [批次规格](spec.md)的组合旅程与 A24 在同一候选完成。汇总三个层次的证据 |

B 没有给 A 原票新增反向实现依赖。把 B 插在 W4 与 W5 之间是为避开格式提交和目录拆解，并让 A23、A24 直接覆盖最终产品。若 A23 已先落地，保留它，B 落地后只复核受影响的门禁与最终候选。若只收到 A 的授权，按 A 自己的终点交付并记录 B 未完成，不能以本编排阻止已授权工作。

## 交接责任

| 提供者 | 消费者 | 在提供方原票报告和整合树核实 |
| --- | --- | --- |
| A03、20、22 | B01–05 | 不再从 UI 读 Git 引擎。Vault 与 HomeCLI 各自根目录和选择隔离，统一差异核心、历史保护和 A22 同步页可用。B 新增图视图并保留 A22 原有入口 |
| A09、10、22 | B04、14 | 核对脱敏导出、外发默认关闭、持久回执、流式导入与冲突取消结果。不能让图上的“推送”略过任一步 |
| A06、07、11–13、19 | B05–12 | 真实的 DocumentSession、草稿与权限、插件清单、读取可见性、失效事件和新版组件。按 B 各票实际需要交接，禁止复制 A 的旧入口 |
| A15–18 | 所有 B 界面，特别是 B08、12–15 | 实际主题和尺寸、共享浮层及滚动所有者、首页编辑事务已核对。B 只拥有新增内容，壳层冲突按 A |
| A01、14 与 B 各票 | A23、24 | 同输入复测，确认禁用插件的代码未回首屏。检查 B 的媒体与编辑器、测试类型、临时夹具、手册和截图 |

## 资源和终点

Lead 统一遵守[根指令](../../../../../AGENTS.md)与[环境复测](../../context/environment.md)。本轮未另开工作树或代理，旧测量不代表下一轮预算。一次只运行一项验证或重负载。每次核对进程、内存、实际写入卷和缓存。定向单测等至少 12 GiB，重负载至少 20 GiB，相关卷至少 40 GiB 且使用率不超过 85%，inode 使用率不超过 90%，运行中触发根限额即停止本任务高负载。整机上限含主检出 4 worktree、含 Lead 7 个 CLI。另行派发须有相应授权、资源与独立写入边界，每次先查 `hc ls --all` 和实际进程。优先串行。

目标为两项产品实施、文档、验证与可恢复交接。没有本次以外的提交、推送、PR、发版或生产授权。结束前回收本任务临时资源，复核工作树、进程、磁盘和同名报告。组合原件归 `temp/skills-hub/dev/2026-12-22-workbench-delivery-program/`。两成员各自到达终点后写各自的 `evidence.md`。批次只在组合验收通过后写本目录的 `evidence.md`，引用两份结论及相同候选的组合结果。
