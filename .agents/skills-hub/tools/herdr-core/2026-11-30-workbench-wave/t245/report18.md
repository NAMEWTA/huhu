# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- terminal_address — t245
- task — task18.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t245/task18.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t245/report18.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/worktree/wave-ux/.agents/dev/archive/changes/implemented/bug-fix_2026-11-30-workbench-ux-repair/evidences/U09-windows-candidate.md
- 执行结果 — done

## 成果与运行指针

- `wave/ux` 已同步 `main@950b1374`。修复提交 `5a5d539d06ab28a3fb3607a1babe30413a62249e`，验收记录提交 `9425a9d19cb1ecfa701ff284351cb95be6a46747`。Lead 第二轮在该基线的八组矩阵有 96 通过、48 失败。[首错清单](/home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/u09b-fails.txt)
- 任务产品修复将紧凑编辑器排除在文档 `TabFocusTrap` 扩展之外，并在矩阵实际遍历正文到执行方式。邮件产品修复将筛选和联系人放进同一滚动区域，让联系人可滚动并可点击。homecli 产品修复让工具随容器和字号收缩为带名称的图标按钮，留出活动标签宽度。
- 账本矩阵核对命名局部滚动区、表头和键盘横向滚动。自动化矩阵核对保存后的详情标题与返回目录后的新行。SSH 矩阵通过现有 F6 回到功能栏再走到标签，保留回环信任、就绪和共享标签断言。
- `pnpm --filter @huhu/editor exec vitest run -c vitest.vendor.config.ts --project ok-app src/vendor/open-knowledge/app/src/editor/extensions/shared.dom.test.tsx` 通过 9 项，1 项原有跳过。`pnpm --filter @huhu/{editor,plugin-mail,plugin-homecli} run typecheck` 各包分别执行并退出 0，矩阵 spec 定向 `tsc --noEmit` 通过。改动文件的格式、Oxlint、Stylelint、`git diff --check` 通过。
- Chromium 隔离夹具证明邮件联系人滚动区从 0px 到 126px，联系人实际可点击。双倍字号 homecli 活动标签的可见比例从 39.1% 到 100%。Open Knowledge 重放、`--check-vendor-directories`、`--check` 和 `--check-catalog` 均退出 0。[验证目录](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate)

### Lead 复跑

在同一 Linux 桌面开发构建中串行执行 `tests/e2e/workflows/ux-matrix.spec.ts`。组名与优先条件如下，最终验收再覆盖组内 18 格和其余两组。

| 用例名前缀 | 优先条件 |
| --- | --- |
| U09 T1–T2 F1 D1–D3 S1 任务与共享日期 | 全部 |
| U09 L1–L2 D1 D3 S1 账本总览与报表 | 800×600、200% 文字、两色 |
| U09 M1 S1 邮件 | 800×600、两种字号、两色 |
| U09 F2 D3 S1 自动化表单 | 800×600、两种字号、两色 |
| U09 W1 homecli 工作台 | 800×600、200% 文字、两色 |
| U09 W1 S1 SSH 工作台 | 全部 |

### 未验证

Electron E2E、候选截图对照、Linux 安装包及制品检查待 Lead。Windows/macOS、真实 SSH 主机与密钥、真实远程 HC machine 和发布打包未验证（用户自测）。

## 阻碍与接续

无。

## Lead 验收

部分通过。c11 构建复跑：任务、邮件、自动化、homecli、SSH 各 18/18 通过；账本 0/18（资金账户表「账户」列头 toBeVisible 失败，task18 改的账本矩阵断言），转 task19。
