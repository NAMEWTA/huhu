# task01.md 全量 E2E 失败修正（`tests/e2e/knowledge/**`（编辑器 S3 工具栏/矩阵/选择、批注、紧凑编辑成本等））

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system；topic、manifest 同主题
- terminal_address — t2c6（本机默认 Core）；Lead 为 `t2br`
- 当前任务 — task01.md；任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c6/task01.md；回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c6/report01.md
- 工作目录 — /home/wta/projects/huhu/.agents/dev/worktree/wave-t3-settings（集成分支 `t3/frame`，六票与集成修正、0.0.3 版本号均已在内）。Change：/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system（spec、decisions D1–D7、tasks 01–06、evidences、确认原型 `prototype/` 指纹 `8654faf4…`）。
- 回告 — 回执发布后终端最后输出一行 `DONE t2c6 task01` 并等待；上下文高时 /compact 继续

## 背景

Lead 正在本检出上用已构建产物串行运行**全量 E2E**（1136 例，约 2 小时，持有验证锁 `/home/wta/projects/huhu/temp/dev/verify.lock`），日志实时写在 `/home/wta/projects/huhu/temp/dev/2026-12-04-t3-ui-design-system/final/e2e.log`。失败用例的 `error-context.md`（无障碍快照）与 `trace.zip` 实时出现在 `/home/wta/projects/huhu/.agents/dev/worktree/wave-t3-settings/test-results/<用例目录>/`（只读，不要删除或移动；trace.zip 可复制到 /tmp 自己的目录后解压读取 `test.trace` 与 attachments）。list reporter 的错误详情要等全量结束才打印在日志尾部，在那之前请用 error-context.md 与 trace。

**本任务范围：`tests/e2e/knowledge/**`（编辑器 S3 工具栏/矩阵/选择、批注、紧凑编辑成本等）。** 其余目录（a11y、agents、workflows、ssh、shell）由 `t2c5` 负责。先看共同根因：例如 editor-s3-toolbar 的 F07 多宽度 × 缩放用例几乎都在 31s 超时，可能是同一个定位或工具栏布局变化（01 的控件尺寸 / 容器断点、04 的页边距、03 的 Notes 样式）。

## 要求

- 对每个失败先判定根因：本 Change（六票 + 集成修正）引入的产品回归 / 既有用例需按新契约（spec、D1–D7、确认原型）更新定位或断言 / 与本 Change 无关的既有失败（用 `git log`、基线 `23e6baf1` 源码对照说明）。
- 产品回归修产品；契约变更改测试并写明依据；不放宽断言、不删用例、不加长等待去掩盖缺陷。
- 只改修正所需文件。**与另一位修正 worker 共用本检出**：只 `git add <具体文件>` 后提交，禁止 `git add -A`/`git add .`/`git commit -a`、`git stash`、`git reset`、`git checkout -- <别人的文件>`；遇到 `index.lock` 等几秒重试。不要改对方范围内的文件，确需改共享文件（如 `packages/ui`）时先在终端用 hc 告知 Lead（`hc send t2br "…"`）。
- 中文 conventional 提交，末行 `Refs: Issue #22 全量 E2E 修正`。
- **验证**：全量 E2E 结束前验证锁被占用，单测会长时间排队——可以先完成分析与修改并提交，回执中列出需要运行的单测文件与需 Lead 复跑的 E2E 用例；锁释放后（`flock -n /home/wta/projects/huhu/temp/dev/verify.lock true` 成功）再逐个加锁跑受影响单测并补写回执。不运行 E2E、构建、打包、全仓检查。
- 全量结束后 Lead 会追加剩余失败为新任务；本任务覆盖到你开始时 test-results 中已出现、属于你范围的失败，并在回执列出你处理的用例清单。

## 回执

先写 `report01.md.tmp`，核对后 `ln report01.md.tmp report01.md && rm report01.md.tmp`。格式同主题既有回执（身份字段、执行结果 done/blocked、成果与运行指针（逐用例：根因类别、证据、改动、提交）、未运行的验证、阻碍与接续、Lead 验收留空）。
