# task01.md 集成修正：t3/frame 上 01/02/04 的 E2E 失败

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system
- topic — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/topic.md；manifest — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/manifest.tsv
- terminal_address — t2c5（本机 wta-ubuntu 默认 Core，`HC_TERMINAL_ID` 应为 t2c5）；Lead 为 `t2br`
- 当前任务 — task01.md；任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c5/task01.md；回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c5/report01.md
- 工作目录 — /home/wta/projects/huhu/.agents/dev/worktree/wave-t3-settings（集成分支 `t3/frame`，当前 HEAD 为 Lead 合入 01、02、04 后的提交；依赖已安装，vendor 类型产物已就位）
- Change — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system（plan.md、spec.md、decisions.md、tasks/01、02、04 票据与 evidences/01、02、04；确认原型 `/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/prototype/`，指纹 `8654faf4…`）
- 回告 — 回执发布后终端最后输出一行 `DONE t2c5 task01` 并等待；上下文高时 /compact 后继续，不换会话

## 背景

Lead 在 `t3/frame` 上构建后串行运行三份票据 E2E，6 例中 5 例失败（命令：`xvfb-run -a pnpm exec playwright test tests/e2e/workflows/t3-ui-01-controls.spec.ts tests/e2e/workflows/t3-ui-02-appearance.spec.ts tests/e2e/workflows/t3-ui-04-shell.spec.ts`）：

1. t3-ui-01-controls「T3 共享控件容器断点、焦点与粗指针命中」— SSH 主机目录内 `.hu-search-box` 定位不到（filter has ssh-directory-search）。
2. t3-ui-01-controls「T3 标签关闭槽、390px 滚入与取消归焦」— 切回已编辑标签后编辑器显示原始内容而非草稿（`暂存中的手动草稿`）。
3. t3-ui-02-appearance「T3 外观三档密度重开、换 Vault 与失败回退」— 注入写失败后状态仍显示「已保存设置。」。
4. t3-ui-02-appearance「T3 四主题设置组 12px 与 32rem 断点」— 见日志。
5. t3-ui-04-shell「T3 工作台及设置左抽屉 819／820、归焦与减少动态」— toBeGreaterThanOrEqual / toBeCloseTo 失败，见日志。

证据（只读）：完整日志 `/home/wta/projects/huhu/temp/dev/2026-12-04-t3-ui-design-system/frame-124-e2e.log`；每例的 `error-context.md`（无障碍快照）与 `trace.zip` 在 `/home/wta/projects/huhu/temp/dev/2026-12-04-t3-ui-design-system/frame-124-results/`（trace.zip 可解压查看其中的 DOM 快照与网络/控制台记录，不要启动 GUI）。早一轮（未合 04 时）的日志在 `/home/wta/projects/huhu/temp/dev/2026-12-04-t3-ui-design-system/frame-12-e2e.log`。

## 要求

- 对每一例先判定根因：产品实现缺陷、票据间集成冲突（例如 04 的外壳与 02 的设置页或 01 的工具尺寸交互）、还是测试本身的定位/夹具/时序错误。按 spec.md、decisions.md 与确认原型判断正确行为。
- 产品缺陷就修产品代码；测试错误就修测试。**不得**通过放宽断言、删除断言或加长等待去掩盖产品缺陷；修改断言时在回执写明依据（spec/原型的具体位置）。
- 第 2 例涉及草稿保留：先确认在基线 `23e6baf1` 上同样操作是否保留草稿（读代码路径），区分「测试操作序列不对」与「01 的 TabStrip 改动引入回归」。
- 第 3 例：查测试如何注入写失败，以及 02 的 `SettingsModule` 是否经过该注入点。
- 本分支后续还会由 Lead 合入票 03、05、06；只改修正所需文件，不做额外重构。被替换的代码同批删除。

## 读写范围

- 可写：`/home/wta/projects/huhu/.agents/dev/worktree/wave-t3-settings` 内为修正上述 5 例所需的产品文件与测试文件。
- 不改：其他检出、`.agents/`（除本回执）、业务票据与验收报告。
- 不用 `pkill`/`killall`。

## 产物与提交

- 在 `t3/frame` 提交，中文 conventional 信息，按根因拆提交，末尾一行 `Refs: Issue #22 集成修正`。工作区最终干净。

## 验证约束（根 AGENTS.md）

- 每次只跑一个受影响的单测文件且加锁：`flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <文件>`（先确认 MemAvailable ≥ 12 GiB）。可加锁做单包类型检查，及对改动文件 oxfmt / `oxlint -c oxlint.json`。
- **不运行 E2E**、构建、打包、全仓检查、visual。E2E 由 Lead 复跑；回执列出你认为应通过的用例及依据。
- 同一例两次修正仍判断不清就写 blocked 并说明。

## 回执

先写 `report01.md.tmp`，核对后 `ln report01.md.tmp report01.md && rm report01.md.tmp` 发布。格式：

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system
- terminal_address — t2c5
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c5/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c5/report01.md
- 执行结果 — <done 或 blocked>

## 成果与运行指针

<逐例：根因类别、证据、改动位置、提交 SHA；单测命令与结果>

## 未运行的验证

## 阻碍与接续

## Lead 验收

<worker 留空>
```
