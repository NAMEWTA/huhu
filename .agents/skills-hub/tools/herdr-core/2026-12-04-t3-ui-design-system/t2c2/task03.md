# task03.md 实施票 06-module-adoption-and-standards

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system
- topic — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/topic.md；manifest — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/manifest.tsv
- terminal_address — t2c2（本机 wta-ubuntu 默认 Core，`HC_TERMINAL_ID` 应为 t2c2）；Lead 为 `t2br`
- 当前任务 — task03.md；任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c2/task03.md；回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c2/report03.md
- 业务票据 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/tasks/06-module-adoption-and-standards.md（以主检出中的这份为准；你的检出基于 `28868215`，尚无 plan/tasks 文件，请用绝对路径读取主检出的 Change 目录）
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/evidences/06-module-adoption-and-standards.md（Lead 唯一写入，worker 不改）
- 工作目录 — /home/wta/projects/huhu/.agents/dev/worktree/wave-t3-ui（分支 `t3/ui`，已 `pnpm install` 或正在由 Lead 排队安装；若 `node_modules` 尚缺，等待并在回执说明，不自行安装）
- 回告 — 回执发布后终端最后输出一行 `DONE t2c2 task03` 并等待；上下文高时 /compact 后继续，不换会话

## 必读

1. 项目规则 `/home/wta/projects/huhu/AGENTS.md`、`/home/wta/projects/huhu/.agents/skills/dev-huhu-mode/SKILL.md`（复刻优先、按确认原型落位、未发布不兼容、被替换代码同批删除）。
2. 加载 `dev-build` 技能并按其方法实施。前端改动前先按 `/home/wta/projects/huhu/.agents/skills/zh-modern-web-guidance/SKILL.md` 执行 search 与 retrieve；Electron 按捆绑 Chromium 152 核对，Web 按 Baseline Widely available。
3. Change：`/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/` 的 `plan.md`（尤其“接口约定”“文件归属与交接”）、`spec.md`、`design.md`、`decisions.md`（D1–D7 已定）、`research.md`、`reuse.md`；**已确认原型** `/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/prototype/`（指纹 `8654faf4…`，用户 2026-12-05 确认，见 `prototype-review.md`）。界面版式、尺寸、文案与交互以原型目标侧为准，不自创控件。
4. 参考源码：T3 Code 固定提交 `/home/wta/projects/huhu/temp/sources/t3code-pin-5c9b36d`（`5c9b36d`）；huhu 现有实现优先复用。

## 本次补充

- `t3/ui` 现含 01、03，以及 Lead 合入的集成分支 `t3/frame@3f8c29aa`（02 外观与密度、04 外壳与导航、btn.css 的 OK 选择器修正）。本票在此基础上做八模块采用、首页与剩余图标及长期文档。
- **04 → 06 交接（必须完成）**：
  1. `PluginCenterModule.tsx` 的来源两按钮改为现有 `Segmented`（`className="shell-plugin-origin-tabs"`），复用 `origin`/`setOrigin`，切换时清空 query 并重置 filter，保留两个来源计数。04 已删除旧按钮样式 `.shell-plugin-origin-tabs > button.active`、`.shell-plugin-origin-tabs small`。
  2. 首页欢迎区使用现有 `packages/workbench/src/shell/BrandMark.tsx` 静态图（D4 虎虎动画暂缓）。
- 集成修正 worker `t2c5` 正在 `t3/frame` 处理 01/02/04 的 5 例 E2E 失败（SSH 目录搜索框、标签草稿、密度写失败、设置组、左抽屉几何）。本票不要改这些用例与其直接产品点；如 06 的模块采用需要碰同一文件，在回执说明，由 Lead 合并。
- 05（homecli、SSH 工作区）在 `t3/shell` 并行实施，homecli/SSH 的 UI 文件属 05。
- 写排除 OK 编辑器作用域的选择器时用 `:where(:not([class~="ok-root"] *))`（守护只豁免直接位于 `:not()` 内的作用域属性）。

## 读写范围

- 可写：票据“写入与清理”列出的文件，以及本票新增的单测与 E2E spec；票据进度行不要改（Lead 维护）。
- 不改：其他票独占的文件（见 plan.md 文件归属）、其他检出、`.agents/`（除本回执）、业务验收报告。确需越界时停下在回执说明。
- 不用 `pkill`/`killall` 按名匹配结束进程。

## 产物与提交

- 在分支 `t3/ui` 提交，中文 conventional 提交信息（如 `feat(ui): …`），按逻辑拆成少量提交，末尾加一行 `Refs: Issue #22 票 06`。工作区最终干净。
- 被替换的样式、组件、设置键、测试和文档同批删除，所有生产调用方同批更新。

## 验证约束（根 AGENTS.md）

- 每次只跑一个受影响的单测文件且必须加锁：`flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <文件>`（运行前确认 `MemAvailable` ≥ 12 GiB）。
- 允许对改动包做单包类型检查（同样加锁），以及对改动文件运行 `pnpm exec oxfmt <文件>`、`pnpm exec oxlint -c oxlint.json <文件>`。
- 不运行 E2E、构建、打包、全仓类型检查/lint、`pnpm knip`、visual 或截图取证。E2E spec 只写不跑，回执列出 spec 路径与用例名。
- 回执单列未运行的验证，不得记为通过。同一 Bug 两次修复仍失败就暂停并在回执写 blocked。

## 回执

先写 `report03.md.tmp`，核对后 `ln report03.md.tmp report03.md && rm report03.md.tmp` 发布。格式：

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system
- terminal_address — t2c2
- task — task03.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c2/task03.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c2/report03.md
- 业务票据 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/tasks/06-module-adoption-and-standards.md
- 执行结果 — <done 或 blocked>

## 成果与运行指针

<提交 SHA 列表、改动文件、实现要点（含复刻来源固定提交 URL）、验收条件逐条对应的实现位置、定向单测命令与结果、需 Lead 运行的 E2E spec 与用例名>

## 未运行的验证

## 阻碍与接续

## Lead 验收

<worker 留空>
```
