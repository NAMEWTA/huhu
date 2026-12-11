# 12 整合亲手走查、性能实测、独立 GPT 审查与合并上线收尾

规格：[spec.md](../spec.md#验收标准)、[design.md](../design.md#五性能预算与样式架构护栏)、[decisions.md](../decisions.md)（D14、D15、D16）
共享上下文：[guide.md](../guide.md#五亲手走查动效实测与性能取证指南票-12-a)、`.agents/dev/context/environment.md`、`.agents/dev/context/team/huhu-development-gpt.md`
交付：在单一整合候选版本上完成全部静态/单元/E2E/视觉回归、真实桌面+Web/H5 全路径亲手走查、1,000 条夹具 60Hz/120Hz 性能 trace 测量、独立 GPT（`gpt-6.3-astra high`）两轴审查与缺陷闭环、三平台 CI 产物验证、合并上线、`dev-archive` 知识提炼与本机资源彻底回收，并交付最终根 `evidence.md`。
直接依赖：[04](04-shell-chrome-home-and-web-h5-ergonomics.md)、[05](05-settings-plugins-health-and-gateway-ux.md)、[06](06-tasks-ux-and-state-motion.md)、[07](07-notes-editor-and-knowledge-ux-motion.md)、[08](08-inbox-ux-and-state-motion.md)、[09](09-automations-ux-and-state-motion.md)、[10](10-mail-and-ledger-ux-motion.md)、[11](11-safe-ssh-homecli-and-versioning-ux-motion.md) 全部在整合分支合入并交回各自票据证据报告。
边界：仅由 Lead 在单一整合 worktree 串行执行重负载验证与合并收尾；独立 GPT 审查使用隔离只读 Codex 会话；过程截图、录像与 trace 存 `temp/dev/2026-12-06-whole-project-ux-and-apple-motion/`（不入 Git）。

## 实施要点
1. **整合与资源清理（执行任何重负载前）**：
   - 将 `02`–`11` 全部合入整合分支；回收全部已完成 worker 的 CLI 会话与多余 worktree；核对 `MemAvailable ≥ 20 GiB`、磁盘可用 ≥ 40 GiB（`df -h` / `df -i`）。
2. **串行全量自动化验证（同机每次仅跑 1 项）**：
   - 全仓 `pnpm lint`（含 `check-css-layers`/`check-css-classes`/`check-ui-colors`/`check-ok-class-collisions`/stylelint）；
   - 逐包串行 `typecheck`（禁止根 `--parallel` 并发防 OOM）；
   - 全量单测（`maxWorkers <= 3`）与全量 Playwright E2E（`workers: 1`，覆盖所有新增 spec）；
   - A09 视觉比对（`pnpm visual:compare`：4 主题 × 深浅色 × 3 密度 × 3 字号 × 窄/中/宽 × 减少动效），逐项确认有意改善并更新基线。
3. **亲手端到端走查 + 性能实测（12-A）**：
   - 启动真实 Electron 桌面与独立 Web/H5（320px/390px/820px/1280px），用鼠标、纯键盘、触屏仿真逐一亲手操作 10 大模块 + 壳层全流程，并执行快速连点打断、中途切换 `prefers-reduced-motion: reduce` / `data-motion="reduced"`、窗口拖拽跨断点压测。
   - 在固定 1,000 条记录夹具上按 [guide.md 测量协议](../guide.md#2-动效正常播放与性能-trace-测量协议固定-1000-条夹具) 录制 Chromium Performance trace 与正常播放连续帧，核验：60Hz 首次反馈 P95 ≤ 100ms、>33.4ms 慢帧 < 5%、动效引发 >50ms 长任务 = 0，并另报 120Hz 采样结果。
   - 将实机对比、走查记录与相应候选 SHA 一并交付独立终审。
4. **独立 GPT 两轴审查与闭环（12-B）**：
   - 派发独立只读 Codex 会话（`gpt-6.3-astra high`），传入 `source/request.md`、现行 D14 和批次 C10、`spec.md`、`design.md`、完整 diff SHA 及上述运行/性能证据，不预设结论；
   - 对 GPT 发现的每条真实缺陷逐一修复，回到同一整合版本补跑受影响验证并由 GPT 独立复核最终 HEAD SHA。
5. **合并、三平台 CI 与收尾归档（12-C）**：
   - 按 `dev-pr` 合并并推送至 `origin/main`，核对三平台（Windows x64、macOS Apple Silicon、Linux x64）安装包及 Linux Standalone Web CI 全绿；
   - 编写本 Change 唯一根 `evidence.md`（引用全部票据报告、性能数据、独立 GPT 审查身份与结论、以及明确单列 Linux 本机未覆盖的 Windows/macOS 真机项）；
   - 运行 `dev-archive` 提炼长期知识回 `.agents/dev/notes/context/{design-system.md,workbench.md}`；清理多余分支/worktree/残留进程并用 `git worktree list --porcelain`、`hc ls --all`、`df -h` 复核。

## 验收
- [ ] 全仓 `pnpm lint`、逐包串行 `typecheck`、全量单测、全量 E2E 与 A09 视觉矩阵全部通过，无遗留回归。
- [ ] 真实 1,000 条夹具 Chromium Performance trace 实测达标（P95 ≤ 100ms、慢帧 < 5%、动效长任务 = 0），且正常播放连续帧验证无抖动/闪烁/溢出，减少动效下 Spinner 正常运转。
- [ ] 独立 Codex `gpt-6.3-astra high` 两轴审查完成，所有实质问题已修复并获终版 SHA 复核通过。
- [ ] 改动已合并推送至 `origin/main` 且三平台 + Standalone Web CI 全绿；根 `evidence.md` 完备；多余 worktree、分支与 worker 会话已全部回收清零。

## 验证入口
- 静态与自动化：`pnpm lint`、逐包 `tsc --noEmit`、`pnpm exec vitest run`、`pnpm e2e`、`pnpm visual:compare`。
- 真机走查与性能：真实桌面与 Web/H5 入口 + Chromium DevTools Performance trace（证据归 `temp/dev/2026-12-06-whole-project-ux-and-apple-motion/`）。
- 独立审查：隔离 Codex `gpt-6.3-astra high` 会话 + GitHub CI 三平台工作流。
