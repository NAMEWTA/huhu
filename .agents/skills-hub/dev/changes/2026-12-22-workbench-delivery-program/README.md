# 工作台整批交付 Goal

**2026-12-23 · 用户因额度暂停。** A02–A11 和整合修复已合回 `main`。A12、A13 分支单独保存，尚未通过整合门禁。先读[暂停交接与恢复顺序](handoff.md)和 [program.md](program.md) 顶部。两份计划和 39 票已经放行，等用户要求继续后再恢复开发。

[批次接续点与 39 张原票](program.md) · [通过条件](spec.md) · [全 GPT 团队](../../context/team/huhu-development-gpt.md) · [正式发布手册](../../../ops/projects/huhu/github/runbook.md)

[A 产品重构](../2026-12-22-product-perfection-overhaul/README.md) 的 8+1 方向已选定。[B 版本历史与知识库](../2026-12-22-git-graph-and-vault-files/README.md) 已确认采用 B2。可核对 [A 原型](../2026-12-22-product-perfection-overhaul/prototype/index.html)、[B2 原型](../2026-12-22-git-graph-and-vault-files/prototype/index.html)、[新版时间图](../2026-12-22-git-graph-and-vault-files/prototype/index.html#time)和[四时段对照](../2026-12-22-git-graph-and-vault-files/source/time-arc-B2.png)。完整指纹以 program.md 为准。

## 原始 Goal（已放行，当前暂停）

准备好放行**实施、合回 main、推送、正式发布及归档**时，整段发送下方文本。恢复同一次执行时沿用已给授权和已有产物。

```text
现在正式执行 HUHU 工作台整批交付。你是唯一 Lead。使用 $dev-workflow 和 $dev-program，从 D:/Document/code/huhu/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/program.md 接续，逐项满足同目录 spec.md。先用 git status --short --branch 核实工作区，再核对原票、实际产物和回执，从首个未完成项继续。

我确认采用 A 的 32a9bf4d 与 B2 的 60eba7ee 两个原型覆盖的体验，放行两份计划和全部 39 张票。冲突一律以 2026-12-22-product-perfection-overhaul 为准。执行全程保留现有能力和用户文件，遵守根 AGENTS.md 的零兼容、复用、验证与资源限制。此次授权覆盖以下完整交付。

1. 严格使用 D:/Document/code/huhu/.agents/skills-hub/dev/context/team/huhu-development-gpt.md 的全 GPT 团队，调用 $tools-herdr-core 通过 Herdr Core 派发和跟踪，按 $dev-parallel 划分独立写入范围。遵循角色表、推理档位、独立审查和失败升级规则。worker 不再派发。你负责整合与最终验收。

2. 用 $dev-build 按原票推进。先采 A01 性能基线，完成 A 的前 22 票及分波验收，接入 B 的 15 票，再做 A23 和 A24。把下面的合并、版本同步和正式制品核验纳入 A24。用 $dev-verify 对同一产品提交串行核验全量套件、真实界面、性能及跨 Change 场景。受阻时记录缺口，继续不受阻的工作，持续更新接续点。

3. 无论创建或复用了多少个 worktree 和分支，本批每条分支都必须实际 merge 回 main，包括子分支、修复分支和整合分支。用 $dev-worktree 从叶子逐级合入直接父分支，保留合并关系。按登记的每个最终提交逐一证明 main 和推送后的 origin/main 都包含它。漏一条就不能宣布两项 Change 全部完成。

4. 盘点所有检出的已暂存、未暂存和未跟踪文件。完整 commit 所有应交付改动，包括启动时已有的可提交改动。保护他人未完成工作、凭据和真实资料。按执行时的正式版基线只升一次补丁版本（+0.0.1），同步版本后冻结候选。通过本地终验后，将 main 和指向同一产品提交的新标签 push 到 origin，回读远端。

5. 按发布手册用 $ops-deploy 和 $ops-execute 正式发布 NAMEWTA/huhu 的 GitHub Release。分别跟踪主线 CI、标签 CI 和发行工作流，核实三平台桌面包、Linux 服务端及校验和。审阅草稿并正式公开，回读最新正式版。不得移动已发布标签，不部署到用户设备或生产服务器。

6. 发布核验后，对 A、B 和总编排一起做一次 $dev-reflect $dev-archive $dev-personalize，把有证据的长期知识落实到 .agents/skills-hub/dev/notes/ skills AGENTS.md 等相关文件里，更新索引和引用，归档三份 Change。将归档、复盘、知识和发布记录再次提交并推送到 origin/main，保留原产品标签。回收本批资源，核对远端和全部工作区。

按 program.md 和 spec.md 的终点逐项交付。最终给出 39 票结果、逐分支合并证据、产品与归档提交、Release 和 CI 链接、制品校验、归档与长期知识路径及清理结果。任何必交项失败、未验、在途或阻塞，都明确列出恢复条件，不能报全部完成。
```

## 如何判断已经完成

- **全部分支归入主线。** 逐条核对接手、创建和已回收分支的提交历史，不能只看当前 worktree 数量。
- **正式版可取得。** 从实际发布基线只升一次补丁版本。当前仓库记录为 `0.0.23`，若执行时基线未变，目标为 `v0.0.24`。已有本批标签或草稿时先查回执，防止重复升版。
- **收尾已送达。** 发行标签指向验证过的产品提交，远端 `main` 还包含后续的归档和知识更新。两者分开报告。

## 跨工具接续

本批先后由多个工具接续。历史会话只作只读参考，当前进度、原票和验收结论以 [program.md](program.md)、各检出实际提交和 [Herdr Core 回执](../../../tools/herdr-core/2026-12-22-workbench-delivery-program/topic.md) 为准。原始会话路径索引保留在本机主检出的 `temp/skills-hub/dev/2026-12-22-workbench-delivery-program/lead-history.local.md`，不随代码发布。
