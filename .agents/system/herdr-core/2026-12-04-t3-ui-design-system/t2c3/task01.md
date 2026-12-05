# task01.md 实施票 02-appearance-settings

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system
- topic — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/topic.md；manifest — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/manifest.tsv
- terminal_address — t2c3（本机 wta-ubuntu 默认 Core，`HC_TERMINAL_ID` 应为 t2c3）；Lead 为 `t2br`
- 当前任务 — task01.md；任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c3/task01.md；回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c3/report01.md
- 业务票据 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/tasks/02-appearance-settings.md（以主检出中的这份为准；你的检出基于 `28868215`，尚无 plan/tasks 文件，请用绝对路径读取主检出的 Change 目录）
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/evidences/02-appearance-settings.md（Lead 唯一写入，worker 不改）
- 工作目录 — /home/wta/projects/huhu/.agents/dev/worktree/wave-t3-settings（分支 `t3/settings`，已 `pnpm install` 或正在由 Lead 排队安装；若 `node_modules` 尚缺，等待并在回执说明，不自行安装）
- 回告 — 回执发布后终端最后输出一行 `DONE t2c3 task01` 并等待；上下文高时 /compact 后继续，不换会话

## 必读

1. 项目规则 `/home/wta/projects/huhu/AGENTS.md`、`/home/wta/projects/huhu/.agents/skills/dev-huhu-mode/SKILL.md`（复刻优先、按确认原型落位、未发布不兼容、被替换代码同批删除）。
2. 加载 `dev-build` 技能并按其方法实施。前端改动前先按 `/home/wta/projects/huhu/.agents/skills/zh-modern-web-guidance/SKILL.md` 执行 search 与 retrieve；Electron 按捆绑 Chromium 152 核对，Web 按 Baseline Widely available。
3. Change：`/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/` 的 `plan.md`（尤其“接口约定”“文件归属与交接”）、`spec.md`、`design.md`、`decisions.md`（D1–D7 已定）、`research.md`、`reuse.md`；**已确认原型** `/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/prototype/`（指纹 `8654faf4…`，用户 2026-12-05 确认，见 `prototype-review.md`）。界面版式、尺寸、文案与交互以原型目标侧为准，不自创控件。
4. 参考源码：T3 Code 固定提交 `/home/wta/projects/huhu/temp/sources/t3code-pin-5c9b36d`（`5c9b36d`）；huhu 现有实现优先复用。
5. 你是检出 B 的唯一写者。01（共享控件）与 04（外壳）正并行开发：按 plan.md 接口约定消费 `data-density` 与 `--control-*` 变量（01 尚未合入时按约定名实现，变量缺省时有合理回退）。`shell.css` 中两处与外观相关的旧覆盖（plan.md「外壳 CSS」所述，基线约 2351、3617 行）由 Lead 移交你本票处理，只改这两处，不扩展。`packages/ui/src/index.ts` 与 `styles/index.css` 的入口登记由你写。

## 读写范围

- 可写：票据“写入与清理”列出的文件，以及本票新增的单测与 E2E spec；票据进度行不要改（Lead 维护）。
- 不改：其他票独占的文件（见 plan.md 文件归属）、其他检出、`.agents/`（除本回执）、业务验收报告。确需越界时停下在回执说明。
- 不用 `pkill`/`killall` 按名匹配结束进程。

## 产物与提交

- 在分支 `t3/settings` 提交，中文 conventional 提交信息（如 `feat(ui): …`），按逻辑拆成少量提交，末尾加一行 `Refs: Issue #22 票 02`。工作区最终干净。
- 被替换的样式、组件、设置键、测试和文档同批删除，所有生产调用方同批更新。

## 验证约束（根 AGENTS.md）

- 每次只跑一个受影响的单测文件且必须加锁：`flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <文件>`（运行前确认 `MemAvailable` ≥ 12 GiB）。
- 允许对改动包做单包类型检查（同样加锁），以及对改动文件运行 `pnpm exec oxfmt <文件>`、`pnpm exec oxlint -c oxlint.json <文件>`。
- 不运行 E2E、构建、打包、全仓类型检查/lint、`pnpm knip`、visual 或截图取证。E2E spec 只写不跑，回执列出 spec 路径与用例名。
- 回执单列未运行的验证，不得记为通过。同一 Bug 两次修复仍失败就暂停并在回执写 blocked。

## 回执

先写 `report01.md.tmp`，核对后 `ln report01.md.tmp report01.md && rm report01.md.tmp` 发布。格式：

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system
- terminal_address — t2c3
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c3/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c3/report01.md
- 业务票据 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/tasks/02-appearance-settings.md
- 执行结果 — <done 或 blocked>

## 成果与运行指针

<提交 SHA 列表、改动文件、实现要点（含复刻来源固定提交 URL）、验收条件逐条对应的实现位置、定向单测命令与结果、需 Lead 运行的 E2E spec 与用例名>

## 未运行的验证

## 阻碍与接续

## Lead 验收

<worker 留空>
```
