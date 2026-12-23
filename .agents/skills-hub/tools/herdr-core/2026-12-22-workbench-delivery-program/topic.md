# 2026-12-22-workbench-delivery-program

由 Lead 维护。承接 HUHU 工作台整批交付（Change A `2026-12-22-product-perfection-overhaul` 24 票 + Change B `2026-12-22-git-graph-and-vault-files` 15 票 + 总编排 `2026-12-22-workbench-delivery-program`）。

## 目标与验收

- 目标 — 在保持 100% 现有能力、零兼容直接替换旧实现、绝不损用户文件及不静默扩大外发授权的前提下，按 `program.md` 与 `spec.md` 完成全部 39 张原票实施、独立 Diff 审查、分波验收、全分支逐级合回 `main`、补丁升版（`v0.0.24`）、本地与 CI 终验、GitHub 正式发布、三 Change 联合复盘/知识沉淀/归档回推与资源回收。
- 验收 — 39 票同名报告与根 `evidence.md`、组合五场景、A01 vs 最终候选 E1–E3 性能对照、逐分支双亲合并与 `origin/main` 祖先证明、主线 CI / 标签 CI / Release 链接及 5 个制品摘要一致、归档提交推送回读与零本批遗留资源。
- 约束 — 严格使用 `.agents/skills-hub/dev/context/team/huhu-development-gpt.md` 全 GPT 团队（Codex `gpt-6.3-astra` Standard：实现/顾问 `xhigh`、多因/多约束顾问 `max`、独立 Diff 审查与调查协助 `high`）；worker 不再派发；worker 每次仅跑单文件定向单测、E2E 只写不跑；Lead 独占合并、构建、E2E、全仓检查与发布；全机硬上限 4 worktree / 7 存活会话 / 1 项验证或重负载。

## 共享位置与负责人

- Lead — Antigravity CLI 主会话（外部 Lead，无 `HC_TERMINAL_ID`；worker 完成后写终稿回执并通过终端输出报告绝对路径，Lead 经 `hc wait` / `hc get` / `hc read` 核对并读取回执）
- Core 连接 — 本机 Windows 默认 Herdr Core（`hc 0.1.23`，`\\.\pipe\herdr-core-cdewta-default`）
- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- 目录规则 — `encodeURIComponent(terminal_address)`
- 协调项目根 — `D:\Document\code\huhu`（Change A/B/Program 在 `.agents/skills-hub/dev/changes/`；工作树在 `D:\Document\code\huhu\temp\skills-hub\worktree\`）
- 路径及身份核对 — 本机共享文件系统，Lead 与所有本机 Codex worker 使用相同绝对路径；Windows 上运行 pnpm 12.10.1 时前置 `D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\bin` 到 `PATH`（经 `node ...\pnpm\bin\pnpm.mjs` 避开 `@pnpm/exe` 卡死与版本切换 shim 报错，并可加 `--config.verify-deps-before-run=false` 加速 `exec`），重定向 `TEMP`/`TMP` 到 `D:\Document\code\huhu\temp\win-tmp` 保护 C 盘空间。单测务必经 `node D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\with-verify-slot.mjs -- ...` 串行执行，严守全机单验证名额。

## 决定与交接

- 2026-12-22 启动：用户发出完整 Goal 授权，确认采用 A 原型 `32a9bf4df833071f688711a08a8be862de0bc1465cc7a1dffd575562f0be9edd` 与 B2 原型 `60eba7ee23bf905c95878a49f0a54a5000430a8b75bd9c0b4905ae5a4767ab30`（均已用 `fingerprint.mjs --expect` 校验匹配），放行全部 39 票、全分支合回 `main`、补丁发版 `v0.0.24`、联合复盘/归档/个人化更新与推送。冲突一律以 A 为准。
- 启动基线提交：`main` 在 `f5f3dffdc50ebf0f5f20c0ab55171cbfc08716b5`（已提交启动时 4 份工作区规划与团队配置差异；产品源码与 `v0.0.23` / `81ed9dc1d` 零差异）。
- 已知环境提示：Windows 上向 Codex TUI 执行 `hc send` 后须立刻用 `hc get` / `hc read` 核对，若指令停在输入栏（`status=idle`），补发 `hc keys <id> enter` 触发执行。
