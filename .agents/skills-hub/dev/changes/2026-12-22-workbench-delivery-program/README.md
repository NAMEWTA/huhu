# HUHU 工作台云端接续

**截至 2026-12-24，开发已暂停，代码已保存到 GitHub。** 从 `NAMEWTA/huhu` 的 `main` 读取本目录。A02–A11 和整合修复已合入。A12、A13 各有一个未合入的远端分支，两者都要保留。下一步先复现 A12 删除恢复误写风险，核对 A13 与保险箱组合回归，并补齐 A01 和第一波验收缺口。

[云端恢复步骤与 CI](handoff.md) · [分支台账与原票](program.md) · [通过条件](spec.md) · [复现材料](reproduction/README.md) · [发布手册](../../../ops/projects/huhu/github/runbook.md)

## 可直接发送给云端的提示词

在能访问该仓库的云端环境中，准备恢复整批交付时复制下段。无需提供本机路径或旧会话。

```text
请从 GitHub 仓库 NAMEWTA/huhu 继续 HUHU 工作台整批交付。先执行 git status --short --branch，保护已有改动。以最新 origin/main 上 .agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/ 为入口，先读 handoff.md、program.md 和 spec.md，再核对根 AGENTS.md、实际提交、原票、验收回执及最新 CI。使用 $dev-workflow 和 $dev-program 持续更新接续点。若技能没有注册，直接读仓库 .agents/skills/ 下对应的 SKILL.md。

核对完整历史和两个未合分支 feat/a12-restricted-search-and-read-models、feat/a13-ws-subscribe-first-and-keepalive。优先沿用远端最新进展并核对其与原检查点的关系。不要从 main 重做这两票或用旧分支文档覆盖主线交接。先处理已知失败和最早未完成的验收项，已验证的结果按适用范围复用。受阻时写明证据和恢复条件，继续其他可做的工作。

我确认采用 A 的 32a9bf4d 与 B2 的 60eba7ee 所覆盖的体验，放行两份计划及全部 39 票。冲突按 2026-12-22-product-perfection-overhaul 处理。保留现有能力和用户文件，遵守根指令的零兼容、复用、资源与验证要求。你负责整合与最终验收。本次授权包含以下完整交付。

1. 用 $dev-build 按原票继续，补齐 A01 基线、A02–A22 和分波验收，再完成 B01–B15、A23、A24。保留独立审查和失败升级。按 $dev-verify 在同一产品提交上串行核验全量套件、真实界面、性能和跨 Change 场景。缺少目标宿主时使用符合条件的 CI 取证，区分通过、失败、跳过与未运行。
2. 用 $dev-worktree 逐个登记子分支、修复分支和整合分支，从叶子合回直接父分支，保留双亲合并关系。对每个最终提交逐一证明 main 和推送后的 origin/main 均包含它。盘点全部检出的已暂存、未暂存、未跟踪文件，提交所有应交付改动，保护他人未完成工作、凭据和真实资料。
3. A24 纳入合并、版本同步和正式制品核验。按执行时最新正式版只升一次补丁版本，冻结候选。终验通过后推送 main 和指向同一产品提交的新标签，回读远端。不得移动已发布标签。
4. 按发布手册用 $ops-deploy 和 $ops-execute 正式发布 GitHub Release。分别跟踪主线 CI、标签 CI 和发行工作流，核实三平台桌面包、Linux 服务端及校验和。审阅草稿后公开，回读最新正式版。不得部署到用户设备或生产服务器。
5. 发布核验后，对 A、B 和总编排一起执行 $dev-reflect、$dev-archive、$dev-personalize。把有证据的长期知识落实到 notes、技能及 AGENTS.md，更新索引、引用并归档三份 Change。提交并推送收尾记录到 origin/main，保留产品标签，回收本批资源。

最终列出 39 票结果、逐分支合并证据、产品与归档提交、发行及 CI 链接、制品校验、归档与长期知识路径、清理结果。必交项仍有失败、未验、在途或阻塞时，逐项列出恢复条件，不得报告全部完成。
```

## 已确认的体验

[A 产品重构](../2026-12-22-product-perfection-overhaul/README.md) 的 8+1 方向和 [B 版本历史与文件](../2026-12-22-git-graph-and-vault-files/README.md) 的 B2 已确认。完整指纹见 [program.md](program.md)。

[A 原型](../2026-12-22-product-perfection-overhaul/prototype/index.html) · [B2 原型](../2026-12-22-git-graph-and-vault-files/prototype/index.html) · [提醒时间图](../2026-12-22-git-graph-and-vault-files/prototype/index.html#time) · [四时段对照](../2026-12-22-git-graph-and-vault-files/source/time-arc-B2.png)
