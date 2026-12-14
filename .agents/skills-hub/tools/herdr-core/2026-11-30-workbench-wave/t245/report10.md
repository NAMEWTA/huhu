# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- terminal_address — t245
- task — task10.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t245/task10.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t245/report10.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/worktree/wave-ux/.agents/dev/archive/changes/implemented/bug-fix_2026-11-30-workbench-ux-repair/evidences/U09-windows-candidate.md
- 执行结果 — done

## 成果与运行指针

- `wave/ux@9d3b1f376053b330a0eb52d7d957452aca5e94e9` 新增 opt-in 的 U09 Linux 矩阵 spec。覆盖审计表全部 18 个 ID，8 组各 18 个条件，共 144 个用例。[Playwright spec](/home/wta/projects/huhu/.agents/dev/worktree/wave-ux/tests/e2e/workflows/ux-matrix.spec.ts)
- `wave/ux@174b488e77d92871c0a1876782d7b90ad5e56c1c` 更新 U09 实施记录，写明组合、截图输出及 Linux 分组命令。[U09 验收记录](/home/wta/projects/huhu/.agents/dev/worktree/wave-ux/.agents/dev/archive/changes/implemented/bug-fix_2026-11-30-workbench-ux-repair/evidences/U09-windows-candidate.md)
- 常规条件为 1280×800 和 1920×1080、DPR 1/1.25/1.5、明暗两色。补充条件为 DPR 1 的 800×600 窄窗、1280×800 和 800×600 的 200% 文字放大，均覆盖两色。用 Chromium CDP 检查实际 DPR 与 CSS 视口，用 Huhu 共享字号 token 模拟 200% 文字。检查横向边界、主操作的键盘可达和焦点提示，截图保存到 `testInfo.outputPath`。
- `volta run --node 24.22.1 pnpm exec oxfmt --check tests/e2e/workflows/ux-matrix.spec.ts`、`git diff --check` 均通过。持共享锁使用 Node 24.22.1 对 spec 与其导入的夹具运行严格 `tsc --noEmit`，带 `ES2024.Promise`、DOM 及最小 preload 声明，退出 0。[定向类型检查日志](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/task10-spec-typecheck.log) · [矩阵静态核对](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/task10-matrix-static.log)
- 未运行仓库单测、包级类型检查、Playwright、截图或安装包检查。Windows/macOS、真实 SSH 主机和密钥、真实远程 HC machine、发布打包及原生系统缩放未验证（用户自测）。

### Lead 运行用例

在整合检出将 `HUHU_U09_DESKTOP_APP` 指向同一 Linux 桌面开发构建，按 U09 实施记录的串行命令运行 `tests/e2e/workflows/ux-matrix.spec.ts`。homecli 使用候选自带 Core，或设置 `HUHU_HOMECLI_HC_BIN` 指向任务用 Core。各组使用独立 `--output` 以保存截图。

| 组 | `-g` 可用的用例名前缀 |
| --- | --- |
| 1 | U09 K1–K4 W1 知识库 |
| 2 | U09 T1–T2 F1 D1–D3 S1 任务与共享日期 |
| 3 | U09 L1–L2 D1 D3 S1 账本总览与报表 |
| 4 | U09 M1 S1 邮件 |
| 5 | U09 F2 D3 S1 自动化表单 |
| 6 | U09 X1 G1 W1 S1 扩展、网关与模块标签栏 |
| 7 | U09 W1 homecli 工作台 |
| 8 | U09 W1 S1 SSH 工作台 |

完整标题以 `<宽>×<高> DPR <倍率> <light 或 dark> text <100 或 200>%` 收尾。例如 `U09 K1–K4 W1 知识库 800×600 DPR 1 dark text 200%`。

## 阻碍与接续

无。

## Lead 验收

清单：t245 task10.md → done（派发层面）。矩阵在最终候选由 Lead 运行。
