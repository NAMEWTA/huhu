# 24 公开文档与随包技能同步及单一验收工作树全量三平台整合验收

规格：[spec.md](../spec.md) 第三节第 6 条、[AGENTS.md](../../../../../../AGENTS.md) 文档/技能与最终验收章节、[roadmap-and-prototype-plan.md](../roadmap-and-prototype-plan.md) Wave 5 终验。
共享上下文：[plan.md](../plan.md) 共享上下文（Lead 先回收所有临时 worker，再在单一验收 worktree 对整合候选提交串行运行全量套件，不在全量验证期间另行派发；Vitest `maxWorkers ≤ 3`，Playwright `workers: 1`）。
影响关系：全 Change 唯一最终整合验收边界——汇总核对 01–23 全部跨切片组合行为、用户路径文档与随包技能、真实三平台及双宿主体验、E1–E3 前后可比实测指标，并产出 Change 根 `evidence.md` 作为发布与归档依据。
交付：
1. **公开文档、示例图与随包 `skills/` 同步**：按当前真实代码与控件名称更新 `README.md`、`docs/workbench.md`、相关手册与公开示例截图（用隔离测试资料库截新图并同批删除失效旧图，严禁泄露真实路径/账号/密钥/会话，保留历史批注与验收原件）；同步检查并更新 `skills/`（含 `skills/README.md`、入口、参考、示例、元数据与离线手册，不在用户资料库安装副本修改）。
2. **单一验收工作树全量串行套件**：回收所有临时 worker 与多余 worktree 后，在单一验收 worktree 对整合候选提交串行通过 `pnpm typecheck`、`pnpm lint`、`pnpm format:check`、`pnpm knip`、`pnpm build`、`pnpm check:ok-css`、`pnpm test`、`pnpm test:vendor` 与完整 Playwright E2E（严禁跳过任何失败项）。
3. **E1–E3 终版双侧性能对照与多平台真实界面验收**：重跑 E1/E2/E3 与 [01](01-perf-baselines-e1-e3.md) 基线双侧对比（附提交 SHA、平台、样本规模、成功/失败数、分位与总 RSS）；在 **Linux 真实桌面应用** 逐页并排截图核对经用户确认的固定原型（SHA-256 `32a9bf4df833071f688711a08a8be862de0bc1465cc7a1dffd575562f0be9edd`）；完成 Windows 隔离桌面原生命中/DPI/锁验证（不可隔离项明确交 CI 并标注）、独立 Web 真实浏览器降级验证，以及通过 CI 核验 Windows / macOS / Linux 三平台安装包与 Linux 服务端归档。
4. **Change 根 `evidence.md` 交付**：聚合 01–23 各票同名证据报告、组合测试记录、未运行/交 CI 项诚实清单与回收复核结果（`git worktree list --porcelain`、`hc ls --all`、磁盘用量），按用户后续授权决定是否提交/推送/发布。
直接依赖：[01](01-perf-baselines-e1-e3.md)、[14](14-single-graph-dual-entry-and-lazy-chunks.md)、[17](17-shell-chrome-q1a-q5a-q6a-q7a-and-launch-home.md)、[18](18-command-palette-q2a-dynamic-island-and-motion.md)、[19](19-flagship-notes-tasks-automations-polish-and-split.md)、[20](20-terminals-homecli-and-ssh-virtual-sftp-split.md)、[21](21-daily-plugins-mail-ledger-safe-plugins-center.md)、[22](22-versioning-explicit-git-sync-and-backup-polish.md)、[23](23-repo-gates-ts-coverage-and-ci-sharding.md) 的全部已验收产物（均已整合至单一验收分支）。
边界：仅由 **Lead 独占串行执行**；写作覆盖 `README.md`、`docs/workbench.md`、`docs/screenshots/**`、`skills/**` 及最终 Change 根 `evidence.md`；**未获用户明确授权前不执行 `git push` 或正式发版打标**。
体验依据：离线确认原型 SHA-256 `32a9bf4df833071f688711a08a8be862de0bc1465cc7a1dffd575562f0be9edd` 与 [prototype-review.md](../prototype-review.md)（用于 Linux 真实桌面应用终版逐页并排核对）。
当前代码指针：`README.md`、`docs/workbench.md`、`docs/screenshots/`、`skills/`、`.agents/skills-hub/ops/projects/huhu/github/runbook.md`（仅发版参考）。

## 实施要点
- 全量验收前务必核对并回收所有临时 worker（`hc ls --all` 零闲置）与临时 worktree，现场按 [environment.md](../../../context/environment.md) 复核可用内存 ≥ 20 GiB 与卷余量 ≥ 40 GiB。
- 若全量运行发现跨切片回归，保留首个失败记录与修复依据后在整合分支定位修复并按影响面重验，不掩盖首败记录。
- 截图全部采用测试资料库并存至 `temp/skills-hub/dev/2026-12-22-product-perfection-overhaul/integration/<run-id>/`，仅将核对无敏感信息的公开示例图更新进 `docs/screenshots/`。

## 验收
- [ ] `README.md`、`docs/workbench.md`、公开示例图与 `skills/` 全部与真实新界面及行为一致，无失效图片引用与真实路径/凭据泄露。
- [ ] 单一验收 worktree 串行全绿：`pnpm typecheck`、`pnpm lint`、`pnpm format:check`、`pnpm knip`、`pnpm build`、`pnpm check:ok-css`、`pnpm test`、`pnpm test:vendor`、完整 Playwright E2E（附精确提交 SHA、平台、命令与结果计数）。
- [ ] E1–E3 终版双侧性能对比表齐备（覆盖 M1/M2/M3 全部指标与成功/失败数）；Linux 真实桌面截图与固定原型 `32a9bf4d` 逐页并排核对无漂移；Windows 隔离桌面/CI 与三平台安装包 + Linux 服务端产物核验结果完整记录。
- [ ] 已写出 Change 根 `evidence.md` 并完成全部临时资源回收复核（`git worktree list --porcelain`、`hc ls --all`、`df`/卷余量）。

## 验证入口
- 由 Lead 在单一验收 worktree 严格串行运行全量套件与多平台核对，全部原始证据按运行目录留存 `temp/skills-hub/dev/2026-12-22-product-perfection-overhaul/integration/`。
