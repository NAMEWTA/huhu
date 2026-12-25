# HUHU 工作台云端接续

**当前有效范围（2026-12-25 09:56 UTC+8）**：恢复全部 39 票。完成本文两次开发/收尾主线推送及相应 CI 后，用户要求从正式 `main` 作一次 patch（+0.0.1）正式发行；再安全回收本批 worktree 及已经证明由 `main` 包含的其余分支，最终只留 `main`。未通过之前仍禁止发行，不部署、不预览；三份 Change 保留原目录。旧回执内“不发行”指原阶段或历史授权，不是新终点。以 [program](program.md)、[spec](spec.md) 和 [handoff](handoff.md) 最新条款为准。

**历史快照（2026-12-24，不是当前状态）：当时开发已暂停，代码已保存到 GitHub。** 从 `NAMEWTA/huhu` 的 `main` 读取本目录。A02–A11 和整合修复已合入。A12、A13 各有一个未合入的远端分支，两者都要保留。下一步先复现 A12 删除恢复误写风险，核对 A13 与保险箱组合回归，并补齐 A01 和第一波验收缺口。

[云端恢复步骤与 CI](handoff.md) · [分支台账与原票](program.md) · [通过条件](spec.md) · [复现材料](reproduction/README.md)

**分两次推送 `main`。** 第一次完成开发验收，第二次保存复盘、知识和清理。再按最新授权从 main 做正式 patch 发行并回收已合并分支；三份 Change 留在原目录待审核，不归档、不部署。

## 可直接发送给云端的提示词

下段是 2026-12-24 的原始提示，保留作为来源。恢复工作时必须同时采用本页顶端和 program 第 7 步的最新授权，不能把旧提示中“不发版”作为当前终点。

```text
请从 GitHub 仓库 NAMEWTA/huhu 继续 HUHU 工作台整批交付。先执行 git status --short --branch，保护已有改动。以最新 origin/main 上 .agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/ 为入口，先读 handoff.md、program.md 和 spec.md，再核对根 AGENTS.md、实际提交、原票、验收回执及最新 CI。使用 $dev-workflow 和 $dev-program 持续更新接续点。若技能没有注册，直接读仓库 .agents/skills/ 下对应的 SKILL.md。

核对完整历史和两个未合分支 feat/a12-restricted-search-and-read-models、feat/a13-ws-subscribe-first-and-keepalive。优先沿用远端最新进展并核对其与原检查点的关系。不要从 main 重做这两票或用旧分支文档覆盖主线交接。先处理已知失败和最早未完成的验收项，已验证的结果按适用范围复用。受阻时写明证据和恢复条件，继续其他可做的工作。

我确认采用 A 的 32a9bf4d 与 B2 的 60eba7ee 所覆盖的体验，放行两份计划及全部 39 票。冲突按 2026-12-22-product-perfection-overhaul 处理。保留现有能力和用户文件，遵守根指令的零兼容、复用、资源与验证要求。你负责整合与最终验收。本次授权覆盖开发、验收、合并、推送、复盘、知识提升和临时资料清理。以下范围优先于旧计划、历史回执及原票中的发布与归档安排。

1. 用 $dev-build 按原票继续，补齐 A01 基线、A02–A22 和分波验收，再完成 B01–B15、A23、A24。保留独立审查和失败升级。按 $dev-verify 在同一产品提交上串行核验全量套件、真实界面、性能和跨 Change 场景。缺少目标宿主时使用符合条件的 CI 取证，区分通过、失败、跳过与未运行。
2. 用 $dev-worktree 逐个登记子分支、修复分支和整合分支，从叶子合回直接父分支，保留双亲合并关系。对每个最终提交逐一证明 main 和推送后的 origin/main 均包含它。盘点全部检出的已暂存、未暂存、未跟踪文件，提交所有应交付改动，保护他人未完成工作、凭据和真实资料。
3. 第一次推送。全部开发分支逐级合回 main 后，用 A24 对同一产品提交完成终验，包括三平台桌面包和 Linux 服务端的非发布构建与检查。验收通过后将 main 推送到 origin，回读远端并核对主线 CI。记录产品提交和各分支合并证据，不能在此停止。
4. 复盘与提升。对 A、B 和总编排一起执行 $dev-reflect 和 $dev-personalize。根据实际问题、审查、首败和复验结果总结经验，说明采纳、拒绝或待办的理由。将有证据的长期改进落实到 .agents/skills-hub/dev/notes/、相关技能或 AGENTS.md，更新索引和引用。补齐三份 Change 的 evidence.md 和审核入口。
5. 清理临时交接材料。开发和验收期间保留本目录的 reproduction/。整批开发、验收及复盘取证完成后，必须删除整个 2026-12-22-workbench-delivery-program/reproduction/，同时清理三份 Change 内同类临时脚本、探针副本、调试输出及失效引用。先将必要结论、复现步骤和证据出处写入正式报告。保留原票、规格、原型、来源、正式测试及验收证据，不得仅忽略或改名转存临时文件。
6. 第二次推送。将复盘、长期知识、审核记录和清理删除项一起 commit，若使用新分支也须合回 main。再次 push main 到 origin，回读远端并核对 CI。证明最终主线包含产品提交及全部分支提交，确认本地和 origin/main 均无上述临时目录，三份 Change 的审核链接有效。回收本批资源。
7. 完成后停在待用户审核状态。全程不升版，不创建、推送或移动标签，不触发发行工作流，不创建草稿或发布 GitHub Release，不部署。不归档 A、B 和总编排，三份 Change 保留在 .agents/skills-hub/dev/changes/ 原目录。

最终列出 39 票结果、逐分支合并证据、两次推送的提交和 CI 链接、复盘与知识更新路径、清理核验结果及三份 Change 的审核入口。必交项仍有失败、未验、在途或阻塞时，逐项列出恢复条件，不得报告全部完成。
```

## 已确认的体验

[A 产品重构](../2026-12-22-product-perfection-overhaul/README.md) 的 8+1 方向和 [B 版本历史与文件](../2026-12-22-git-graph-and-vault-files/README.md) 的 B2 已确认。完整指纹见 [program.md](program.md)。

[A 原型](../2026-12-22-product-perfection-overhaul/prototype/index.html) · [B2 原型](../2026-12-22-git-graph-and-vault-files/prototype/index.html) · [提醒时间图](../2026-12-22-git-graph-and-vault-files/prototype/index.html#time) · [四时段对照](../2026-12-22-git-graph-and-vault-files/source/time-arc-B2.png)
