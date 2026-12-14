# 主题：Issue #22 设计系统梳理、规格与确认原型

## 目标与验收

- 目标 — 依据 [Issue #22](https://github.com/NAMEWTA/huhu/issues/22)（快照 `.agents/dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/source/`）建立 Change `2026-12-04-t3-ui-design-system`，完成全面梳理、`spec.md` 与可完整交互的确认原型，供用户直观确认整体设计改动。
- 验收 — Lead（本机 Claude Code 主会话）审阅文档并在浏览器实际走查原型；用户确认前不进入产品实施。worker 回执不替代审阅。
- 约束 — 根 `AGENTS.md`（资源上限、测试分工、未发布不兼容、复用优先、前端先走 zh-modern-web-guidance）。本主题只写文档与原型，不改产品代码。

## 共享位置与负责人

- Lead — 本机 Claude Code 主会话，Core 终端 `t2br`（`HC_TERMINAL_ID=t2br`）；worker 完成后在终端输出 DONE 行，Lead 用 `hc wait`/`hc read` 与 `reportNN.md` 收取结果。
- Core 连接 — 本机 `wta-ubuntu` 默认 `herdr-core`（`hc 0.1.22`）。
- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system`
- 目录规则 — `encodeURIComponent(terminal_address)`
- 协调项目根 — `/home/wta/projects/huhu`（Change：`/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system`）
- 共享验证锁 — `/home/wta/projects/huhu/temp/dev/verify.lock`
- 工作目录 — 主检出 `/home/wta/projects/huhu`（`main`，基线 `ee8eb4b6`），只写 Change 目录，不开额外 worktree。

## 决定与交接

- 2026-12-04 用户指定实施者为 Codex `gpt-6.2-sol`，推理强度 `high`；Lead 负责文件与原型的最终审核。
- 2026-12-04 task01（文档与原型）→ task02（并排对照、变化清单、homecli 三种对齐等返工）→ task03（标题焦点框）均经 Lead 复审通过；候选原型指纹 `fb681de3db8a1119dcf6f56dd84c60250bd877cc2e543481a5def9f772b14dd9`，待用户确认。`t2c1` 暂留，用于按用户反馈修订。
- 2026-12-04 用户答复 D1–D7（D2/D5/D7 授权 Lead 决定，D4 虎虎动画暂缓）→ task04 按定案修订，task05 修正抽屉范围与当前侧控件；Lead 复审通过，候选指纹 `8654faf4da7942cb7e9cb9002a81129a46814f442af84968c0ac545563280877`，待用户确认。

## 实施阶段（2026-12-05 起）

用户确认文档与原型并授权按全 GPT 团队实施、合回 main、清理并发布 0.0.3。实施者 Codex `gpt-6.2-sol` `xhigh`（团队文件）。

| 检出 | 分支 | worker | 票 |
| --- | --- | --- | --- |
| `/home/wta/projects/huhu/.agents/dev/worktree/wave-t3-ui` | `t3/ui` | `t2c2` codex-t3-ui | 01 → 03 → 06 |
| `/home/wta/projects/huhu/.agents/dev/worktree/wave-t3-settings` | `t3/settings` | `t2c3` codex-t3-settings | 02 |
| `/home/wta/projects/huhu/.agents/dev/worktree/wave-t3-shell` | `t3/shell` | `t2c4` codex-t3-shell | 04 → 05 |

集成分支 `t3/frame` 由 Lead 按 01→02→03→04→05→06 合入。交接给 06 的事项：04→06：PluginCenterModule.tsx 来源两按钮改为现有 Segmented（className="shell-plugin-origin-tabs"），复用 origin/setOrigin、清空 query 与重置 filter，保留两个来源计数（04 已删旧按钮样式）。；04→06：首页欢迎区使用现有 BrandMark 静态图（首页 JSX 属 06）。

2026-12-05 `t2c1`（文档与原型）全部任务验收后回收；`t2c3` 完成 02 后回收，检出 `wave-t3-settings` 改作集成分支 `t3/frame`（自 `23e6baf1`，已合 01、02、04；04 先于 03 合入，因 03 尚在实施且两者文件不重叠）。集成修正 worker `t2c5` codex-t3-frame 在该检出处理 Lead 复跑 E2E 的失败。

2026-12-05 全量验收：`t3/frame` 上 `pnpm test`、typecheck、knip、build 通过；lint 的类名检查由 t2c5 task07 修正；全量 E2E 失败按目录分给 `t2c5`（非 knowledge）与新开 `t2c6` codex-t3-editor-fix（knowledge），两人共用集成检出、只按具体文件提交。

视觉基线 `.visual/t3-ui` 在主检出 `main` 上取（修正 `tests/visual/screens.ts` 任务页入口后）。

2026-12-05 收尾：最终候选 `55d4e8b6` 全量通过（E2E 唯一失败 B06 为基线既有），Lead 验收见 [evidence.md](../../../dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/evidence.md)。`t2c5`、`t2c6` 已回收，manifest 全部 `done`；`t3/frame` 以 `--no-ff` 合入 `main`，随后发布 v0.0.3 并回收检出与分支。

注：worker 回执里指向集成检出 `test-results/`、`temp/` 的链接是运行产物，随 `wave-t3-settings` 回收而失效；最终候选的 motion-perf 指标与视觉基线已另存到主检出 `temp/dev/2026-12-04-t3-ui-design-system/`（不入库）。Change 已归档至 `.agents/dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/`。

## 资料交接

2026-12-14，项目负责人确认原任务均已停止。原共享根的仓库相对路径为 `.agents/system/herdr-core/2026-12-04-t3-ui-design-system/`，现由 `.agents/skills-hub/tools/herdr-core/2026-12-04-t3-ui-design-system/` 保存。原连接和地址按本主题及[派发清单](manifest.tsv)查阅，派发单、回执沿用原编号和状态。业务验收仍以所属 Change 为准。
