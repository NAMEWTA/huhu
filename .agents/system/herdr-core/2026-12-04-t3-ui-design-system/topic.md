# 主题：Issue #22 设计系统梳理、规格与确认原型

## 目标与验收

- 目标 — 依据 [Issue #22](https://github.com/NAMEWTA/huhu/issues/22)（快照 `.agents/dev/changes/2026-12-04-t3-ui-design-system/source/`）建立 Change `2026-12-04-t3-ui-design-system`，完成全面梳理、`spec.md` 与可完整交互的确认原型，供用户直观确认整体设计改动。
- 验收 — Lead（本机 Claude Code 主会话）审阅文档并在浏览器实际走查原型；用户确认前不进入产品实施。worker 回执不替代审阅。
- 约束 — 根 `AGENTS.md`（资源上限、测试分工、未发布不兼容、复用优先、前端先走 zh-modern-web-guidance）。本主题只写文档与原型，不改产品代码。

## 共享位置与负责人

- Lead — 本机 Claude Code 主会话，Core 终端 `t2br`（`HC_TERMINAL_ID=t2br`）；worker 完成后在终端输出 DONE 行，Lead 用 `hc wait`/`hc read` 与 `reportNN.md` 收取结果。
- Core 连接 — 本机 `wta-ubuntu` 默认 `herdr-core`（`hc 0.1.22`）。
- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system`
- 目录规则 — `encodeURIComponent(terminal_address)`
- 协调项目根 — `/home/wta/projects/huhu`（Change：`/home/wta/projects/huhu/.agents/dev/changes/2026-12-04-t3-ui-design-system`）
- 共享验证锁 — `/home/wta/projects/huhu/temp/dev/verify.lock`
- 工作目录 — 主检出 `/home/wta/projects/huhu`（`main`，基线 `ee8eb4b6`），只写 Change 目录，不开额外 worktree。

## 决定与交接

- 2026-12-04 用户指定实施者为 Codex `gpt-6.2-sol`，推理强度 `high`；Lead 负责文件与原型的最终审核。
- 2026-12-04 task01（文档与原型）→ task02（并排对照、变化清单、homecli 三种对齐等返工）→ task03（标题焦点框）均经 Lead 复审通过；候选原型指纹 `fb681de3db8a1119dcf6f56dd84c60250bd877cc2e543481a5def9f772b14dd9`，待用户确认。`t2c1` 暂留，用于按用户反馈修订。
- 2026-12-04 用户答复 D1–D7（D2/D5/D7 授权 Lead 决定，D4 虎虎动画暂缓）→ task04 按定案修订，task05 修正抽屉范围与当前侧控件；Lead 复审通过，候选指纹 `8654faf4da7942cb7e9cb9002a81129a46814f442af84968c0ac545563280877`，待用户确认。
