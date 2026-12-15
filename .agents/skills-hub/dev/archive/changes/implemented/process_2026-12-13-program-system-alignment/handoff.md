# 换机暂停 · Huhu 整体优化与联合验收

2026-12-14 10:15 +08:00，wta-ubuntu。**已暂停，非交付。新机先读 main 的本文件**；其他检出从较早基点分出，不含最新交接。此次用户明确要求各分支独立提交、推送，暂不合并、删分支或发布。[Goal](goal.md) 的最终单 main 要求仍在，不能在恢复时把未验收分支直接并入。当前无冻结候选，38 张成员票及组合票按 [计划](plan.md) 与原报告逐项核对。

## 恢复检出

以下适用于新机完整 clone，仓库根执行。已有检出先检查 git status -sb、git worktree list、git branch -avv；路径或分支存在时复用并核对，不覆盖。远端若已推进，先核对下表的祖先关系和增量。

```sh
git fetch origin
git switch main
git worktree list
for part in integration ui wiki; do
  git worktree add --track -b "alignment/$part" "temp/skills-hub/worktree/alignment-$part" "origin/alignment/$part" || break
done
git worktree list
git log --oneline --graph --decorate --all -30
```

| 分支 | 暂停代码位置 | 角色与第一步 |
| --- | --- | --- |
| main | 087347b99，之后另加交接资料 | Lead；开工 429675fd3 后 9 个提交，含 SSH、性能夹具、收件布局、报告。以 main 的 [批次说明](program.md)、[审查](review.md)、[共同规格](spec.md)、[验证矩阵](validation.md) 为准。 |
| alignment/integration | f31bb5925，已在 main 历史中 | 性能 A 端，先不要快进；不代表已经合入 UI 或 Wiki。 |
| alignment/wiki | 782b4baba | [先复现 3 个 Wiki 失败](../feature_2026-12-12-markdown-wiki-memory/handoff.md)，再隔离 W03 / W05。 |
| alignment/ui | 322fd662b | [U03、U09 与 P7 对照](../feature_2026-12-12-workbench-ui-ux/handoff.md)，不把旧单测当成新版本 E2E。 |

UI 和 Wiki 都从 429675fd3 分出。先按 [项目规则](../../../../../../../AGENTS.md) 和 [环境记录](../../../../context/environment.md) 重查资源、依赖与工具链（根 packageManager 为 pnpm@12.10.1），不得复制旧机 node_modules 或复用旧锁、PID、终端。保留四个检出，不开第五个。旧机检查未发现仍以这些检出为 cwd 的开发执行者；没有把旧会话或额度迁移到新机。重新确认负责人、额度与负载后再启动重任务。

## 历史证据与接续顺序

- Codex 01a26d2d-76b2-7d70-b6ca-6ccc47c067f4，旧机原生记录事件行 1954、5644–5729（2026-12-13 04:59–05:00 UTC 末段）：用户已确认所有 P7 原型，按当前宿主可运行范围测试；末次 SSH 单例通过，Web 整组仍未通过，Wiki 定向复验退出 1。末次验证不代表整个分支通过。[任务与回执](../../../../../tools/herdr-core/2026-12-13-alignment/manifest.tsv) 是旧机派发索引；done 只表示交回，旧地址不要再投递。
- 先恢复 Wiki 失败输入和 UI 断点，再按 [性能](../refactor_2026-12-08-whole-system-performance/handoff.md) 复核万篇前序超时、8 MiB 回退和 [七项补验](../process_2026-12-13-seven-integrated-verification/handoff.md) 的慢帧；按组合 01–03 联验，不同版本不得拼成一组通过结果。仅组合 04 全部满足后收尾。未授权发布。
- [本轮关键原件](source/pause-20261214.zip) 115 个文件，含 W03 日志与命令、U09 两轮、P02/P03 样本、V02 重放与 V03 初筛。解至**独立空目录**，在解压根运行 `sha256sum -c SHA256SUMS`。路径保留原相对层级，绝对路径仅作历史定位。并非整个 temp 备份；未带完整浏览器 trace、运行时、构建物及原生会话，重测用各票 evidences 和 validation.md，不能把新机重跑当作旧机原件。

## 建议使用的技能与接续提示

使用 dev-handoff 读取 .agents/skills-hub/dev/archive/changes/implemented/process_2026-12-13-program-system-alignment/handoff.md，核对四个检出与原票，再用 dev-program 继续原 Goal；按需用 dev-debug、dev-benchmark 和 dev-verify。先报告当前可复现失败与验证边界，别重开已确认的设计阶段。
