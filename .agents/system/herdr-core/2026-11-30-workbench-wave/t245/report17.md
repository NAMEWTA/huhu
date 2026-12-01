# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- terminal_address — t245
- task — task17.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t245/task17.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t245/report17.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/worktree/wave-ux/.agents/dev/archive/changes/implemented/bug-fix_2026-11-30-workbench-ux-repair/evidences/U09-windows-candidate.md
- 执行结果 — done

## 成果与运行指针

- `wave/ux` 已同步 `main@1d35470f`。代码提交 `76a32e6c83abeaf6a837d434627561dba0fbf851`，验收记录提交 `f2f8c603bdea25473013ff2082f7bfeee1a6f28f`。
- 桌面原生最小宽度改为 800px，矩阵同步验证原生内容尺寸与渲染器尺寸，保留横向边界断言。第 5 组日志里的总超时在 trace 中落到同一处 `#root` 断言。Windows 标题栏 smoke 用例读取候选的最小窗口尺寸。
- 修正文档标签菜单返回后的键盘方向、个人待办在日历关闭后继续到保存的路径及 Agent 草稿关闭确认。账本日期断言只豁免 React Aria 的隐藏 autofill 节点。
- 邮件空态添加按钮在双倍字号下自动收缩换行，矩阵通过窄窗账号栏与引用草稿关闭确认走完邮件场景。
- homecli 启动后使用工作台 F6 区域切换离开终端，保留终端 Tab 输入。SSH 矩阵在工作区列表查找并验证回环运行 ID，接续指纹、状态和标签行为。产品变更位于共享外壳及邮件布局，homecli 与 SSH 场景复用现有产品入口。
- 单测 `pnpm exec vitest run packages/workbench/test/region-cycle.test.ts` 4 项通过。包级 `typecheck` 在 `@huhu/desktop`、`@huhu/workbench`、`@huhu/plugin-mail` 均退出 0，两个变更 spec 的定向 `tsc` 退出 0，改动文件的格式、Oxlint、Stylelint 与 `git diff --check` 通过。
- Chromium 几何夹具复现 800px 时标题栏几何错配导致的 367px 溢出，对齐后归零。邮件 208px 栏的双倍字号按钮可见比例由 79.5% 提高到 100%，键盘可达。[验证目录](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate)

### Lead 复跑

在同一 Linux 桌面开发构建上串行运行 `tests/e2e/workflows/ux-matrix.spec.ts`。每组覆盖 18 格，窄窗可以先抽跑 `800×600 DPR 1 dark text 200%`。各组用例名前缀如下。

1. U09 K1–K4 W1 知识库
2. U09 T1–T2 F1 D1–D3 S1 任务与共享日期
3. U09 L1–L2 D1 D3 S1 账本总览与报表
4. U09 M1 S1 邮件
5. U09 F2 D3 S1 自动化表单
6. U09 X1 G1 W1 S1 扩展、网关与模块标签栏
7. U09 W1 homecli 工作台
8. U09 W1 S1 SSH 工作台

### 未验证

Electron E2E、候选截图对照、Linux 安装包与制品检查由 Lead 执行。Windows/macOS、真实 SSH 主机与密钥、真实远程 HC machine、发布打包与原生系统缩放未验证（用户自测）。Windows 标题栏入口为 `tests/e2e/window-chrome.spec.ts` 的 `launch and workbench share one native caption at minimum size with a long Vault name`。

## 阻碍与接续

无。

## Lead 验收

部分通过。c10 构建复跑 U09：知识库 18/18、扩展网关 18/18 通过；任务 0/18（键盘走查经过 DIV.tiptap）、账本 16/18、邮件 14/18、自动化 14/18、homecli 16/18、SSH 0/18（键盘走查经过分栏移动按钮进终端）。转 task18。
