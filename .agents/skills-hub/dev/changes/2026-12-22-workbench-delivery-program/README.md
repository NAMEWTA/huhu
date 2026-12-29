# HUHU 工作台本机接续

在 `D:/Document/code/huhu` 打开新会话，复制下方目标。整合期间从 `integrate/workbench-completion-20261226` 和[最新交接](handoff.md)接续。已回收的分支和工作树不重建。核对[39 票分项证据](evidence.md)、[分支登记](branches.tsv)、[执行顺序](program.md)与[组合验收](spec.md)，以本机提交图与远端回读为准。

## 可直接复制的目标

```text
/goal 在 D:/Document/code/huhu 继续 HUHU 工作台整批开发，完成 39 票、合并与两轮主线推送、知识沉淀、一次补丁正式发行及分支回收。直接开始执行，持续推进到逐项验收或有明确的外部阻塞。可以派遣 subagent 进行并行开发。具体的 subagent 相关任务（是执行审核还是其他），由你自己指定；模型使用 GPT-6.3-astra-high

先运行 git status --short --branch，盘点 git worktree list --porcelain、各检出暂存和未暂存的改动、未跟踪文件与 stash。保护用户文件、凭据、真实资料和他人的在途工作。保留共享提交、现有标签和 stash。清理仅限当前目录、已合分支和可安全回收的对象，不改写历史。刷新 origin 的全部分支和标签，逐项比对本地 main、origin/main、其他机器的新提交及未合分支。以当前 Git 和远端回读为准，不重建已回收的旧工作树。

开发和测试只用本机 Windows。项目检出、依赖、下载缓存、临时目录、测试用户目录和构建产物均写入 D 盘，图形界面运行在独立桌面。Linux 与 macOS 留到最终推送和正式发行阶段。不为试验推送分支、创建标签或手动触发 Actions。两次主线交付、版本提交、标签和发行的必要工作流分别回读。

使用 $dev-workflow 和 $dev-program。读取根 AGENTS.md 和 .agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/ 下的 README.md、handoff.md 最新条目、evidence.md、branches.tsv、program.md 和 spec.md。核对原票、实物、失败记录及最新 CI。已确认 A 的 32a9bf4d 与 B2 的 60eba7ee 覆盖的体验，两份计划和全部 39 票均放行。冲突以 2026-12-22-product-perfection-overhaul 为准。保留现有能力，遵守零兼容、复用、资源上限、独立审查、失败升级和桌面隔离要求。

1. 核对 branches.tsv 和实际父链，所有待合分支逐级合回 integrate/workbench-completion-20261226，按登记的精确提交回收已合、未在用的分支。总编排下的 source、reproduction 已清理，不重建。凭据保存在打开的 Vault，SSH 密码可保存，设备信任指纹除外。复核整合线与主线的差异，按交接核对最新 CI 首败和任务编辑器、SSH、资料库索引的冲突处理结果，复验 A14、A16、A19 和 HomeCLI。用 $dev-merge-conflict 对照双方行为解决冲突，不能整树覆盖或因已经有报告就跳过失败项。按 $dev-build 从首个未完成项接续，核对 A01 同口径基线、A02–A22 和分波验收，再完成 B01–B15、A23、A24。有效证据仅在对应提交及适用范围内复用。同步更新 handoff.md 和台账，遇阻先记录证据与恢复条件，再推进独立项。
2. 用 $dev-worktree 登记每条开发、修复、验收、整合和收尾分支的最终 SHA。从叶子逐级实际 merge 回直接父分支和 main，保留双亲关系。完成可交付改动的 commit，核对暂存清单。用 $dev-verify 在同一产品提交上串行完成全量套件、真实界面与宿主、性能、跨 Change 场景和非发布构建核验。通过后 push main，回读远端与普通 CI，逐条证明 main 和 origin/main 都包含各分支最终 SHA。整理时的检查点推送不抵扣终验。
3. 整体开发验收后，对 A、B 和总编排一起执行 $dev-reflect 和 $dev-personalize。依据首败、修复、反例和复验，将可复用的长期经验落实到 .agents/skills-hub/dev/notes/、相关技能或 AGENTS.md，更新索引与引用，补齐三份 Change 的证据和审核入口。正式记录保全后，复查总编排清理结果并移除三份 Change 中其余临时交接文件、探针副本、调试输出和失效引用。保留原票、原型、来源、正式测试与证据。将知识、总结、清理及审核记录 commit 并再次 push main，回读远端，核验目录确已删除和主线 CI 通过。三份 Change 全部完成前保留在原目录供审核。
4. 以上全部通过后，用 $ops-deploy 和 $ops-execute 按发布手册核对 NAMEWTA/huhu 最新稳定 Release、标签指向和 main 的版本。只升一次补丁版本（+0.0.1），同步全部版本文件，commit 并冻结候选。复验版本化提交和正式构建，push main 并核对 CI，再推指向同一提交的新标签，不移动旧标签。分别跟踪主线 CI、标签 CI 与发行工作流，下载并校验 Windows、macOS、Linux 桌面包、Linux 服务端及校验和，审阅草稿后正式公开一次非预发行 GitHub Release，回读 latest 和标签。不部署到设备或生产服务器。
5. 已完成且两端均可达的分支可分批回收。每次先确认检出不在使用、用户文件已保护、合并和回执可恢复、远端头未变化。先回收额外 worktree，再按精确提交删除已合入的本地及远端分支。最终仅保留主检出和本地、远端各自的 main。未合、冲突、在用或新增提交先保留，查清并完成后再回收，不强删。若需补写正式发行记录，提交并推回 main，保留原产品标签。

6. 三份 Change 全部验收、正式发行及分支回收均完成后，核对永久知识和发行回读记录，使用 $dev-archive 统一归档。修正索引、跨 Change 引用和审核入口，提交并推送到 main，回读远端，确认产品标签仍指向原候选。

最终逐项列出 39 票结果、合并与两端包含证明、产品和知识提交、版本与 Release、CI 和制品校验、知识路径、清理结果以及三份 Change 审核入口。逐项区分通过、失败、跳过、未验、在途、阻塞和恢复条件。任何必交项未满足均不得宣布完成。
```

## 已确认的体验

[A 产品重构](../2026-12-22-product-perfection-overhaul/README.md) 的 8+1 方向和 [B 版本历史与文件](../2026-12-22-git-graph-and-vault-files/README.md) 的 B2 已确认。完整指纹见 [program.md](program.md)。

[A 原型](../2026-12-22-product-perfection-overhaul/prototype/index.html) · [B2 原型](../2026-12-22-git-graph-and-vault-files/prototype/index.html) · [提醒时间图](../2026-12-22-git-graph-and-vault-files/prototype/index.html#time) · [四时段对照](../2026-12-22-git-graph-and-vault-files/source/time-arc-B2.png)
