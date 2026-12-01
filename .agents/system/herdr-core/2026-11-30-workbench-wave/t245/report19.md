# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- terminal_address — t245
- task — task19.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t245/task19.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t245/report19.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/worktree/wave-ux/.agents/dev/archive/changes/implemented/bug-fix_2026-11-30-workbench-ux-repair/evidences/U09-windows-candidate.md
- 执行结果 — done

## 成果与运行指针

- `wave/ux` 已同步到 `main@9425a9d1`。用例提交 `906f3b362085bf9778a22ea81df02bc5d7d4d40a`，验收记录提交 `a0a16eb7b1a81760013ef0c850c100a8a5cd3417`。
- 根因是 task18 使用精确无障碍名称查找列头。列宽调整控件的名称也包含在列头无障碍名称中，实际为 `账户 调整“账户”列宽`。Lead 常规和窄窗口截图均显示第一列头完整。[Lead 日志](/home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/u09c-3.log)
- 矩阵改以列头角色和精确可见文字“账户”定位，同时断言 `scope="col"` 和至少 95% 的视口交集。局部滚动区边界、键盘横向滚动和模块边界检查继续覆盖原行为。
- Chromium 153 夹具在 1280×800 默认字号和 800×600 双倍字号下均复现旧定位命中 0 个，新定位命中唯一完整列头。窄窗的 120px 溢出限制在命名滚动区内，ArrowRight 移动该滚动区，`#root` 溢出为 0。矩阵 spec 及桌面 `env.d.ts` 定向 `tsc --noEmit`、单文件 Oxfmt、Oxlint 和 `git diff --check` 均退出 0。[夹具日志](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/task19-ledger-header-probe.log) · [类型检查日志](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/task19-matrix-typecheck.log)

### Lead 复跑

同一 Linux 候选上串行运行 `tests/e2e/workflows/ux-matrix.spec.ts -g 'U09 L1–L2 D1 D3 S1 账本总览与报表'`。覆盖 18 格，核对 `S1-ledger-data-table`、其后的报表检查点以及 800×600 双倍字号格的局部滚动。

### 未验证

本轮为 spec 修复，未运行仓库单测、包级类型检查或 Electron E2E。候选截图对照、Linux 安装包及制品检查待 Lead。Windows/macOS、真实 SSH 主机与密钥、真实远程 HC machine 和发布打包未验证（用户自测）。

## 阻碍与接续

无。

## Lead 验收

**done**（2026-12-01，Lead）。已将 `wave/ux`（`906f3b36`、`a0a16eb7`）以双亲提交合入 `main@8cabfe32`，持共享验证锁在 Linux 候选复跑 `tests/e2e/workflows/ux-matrix.spec.ts -g 'U09 L1–L2 D1 D3 S1 账本总览与报表'`，18/18 全部通过（1.8m；日志 `/home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/u09d-3.log`）。U09 8 组共 144 格 Linux 矩阵全部通过。详见 [U09 验收报告](../../../../dev/archive/changes/implemented/bug-fix_2026-11-30-workbench-ux-repair/evidences/U09-windows-candidate.md)。回收临时 worker `t245` 及 `wave-ux` 检出。
