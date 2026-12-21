# 工作台与账本优化已交付

[HUHU v0.0.21](https://github.com/NAMEWTA/huhu/releases/tag/v0.0.21) 的产品提交是 [f80e5b5ae6](https://github.com/NAMEWTA/huhu/commit/f80e5b5ae6a1121327d0ee46e91433ffa3b28c94)，和本地候选树 `b8ac3282c50c430c1ec20d4f782003bc479fbad3` 一致。此后仅归档验收并更新下载链接，不改变标签。

- [工作台切换](evidences/01-switch.md) 覆盖录屏对应的侧栏和标签往返，以及快速切换和焦点。
- [账本报表](evidences/02-reports.md) 覆盖单笔、多期、窄屏、明暗主题与下钻。实际界面见 [工作台图解](../../../../../../../docs/workbench.md#从报表查到一笔流水)。
- [控件与导航](evidences/03-controls.md) 记录文件重选、凭证回读、恢复、账户与导航。
- [发行记录](../../../../../ops/runs/2026-12-21-huhu-v0.0.21/summary.md) 包含原始失败、定向复验、常规 CI、发行工作流、五份制品及校验值。

Windows 本次开发验证共涉及 8 个定向单测文件、110 项通过，另行复验 SSH 版本冲突 1 项。最终 39 项端到端回归全部通过。先前单独执行的 UX12 千笔流水样本也通过。`pnpm typecheck`、`pnpm build`、`pnpm lint`、`pnpm format:check`、`pnpm knip`、版本与证据检查通过。

发行五个作业全部成功。常规 CI 的 macOS 主线 SSH 用例在本次记录时间内未重跑，标签同提交单测及 Windows 定向复验通过。该 SSH 引擎行为未在此次界面任务中修改。
