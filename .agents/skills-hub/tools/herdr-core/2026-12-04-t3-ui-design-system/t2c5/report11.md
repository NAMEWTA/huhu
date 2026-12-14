# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system
- terminal_address — t2c5
- task — task11.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c5/task11.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c5/report11.md
- 执行结果 — done，两例能力网关 E2E 已更新

## 成果与运行指针

在 `t3/frame` 提交 `2a63f3a0907d314e8f8dd480c1c9aef9314a7cf9`，仅更新 `tests/e2e/workflows/mcp-aggregation.spec.ts` 的两个派发用例。t2c6 先完成 #1105 和抽屉辅助函数的提交 `d6988ceb`，本提交沿用该入口。 [全量 E2E 日志](../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/final/e2e.log) · [D3、D7](../../../../dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/decisions.md)

| 编号及用例 | 根因、证据及处理 | 提交 |
| --- | --- | --- |
| #1106 · U08 统一目录多选来源与状态，开关失败回滚，混合批量与 CLI 和 MCP 结果一致 | 测试沿用原 DataTable 空态位置。日志第 2376–2397 行显示输入无匹配关键词后，用例在「MCP 能力目录」表格内找不到提示。基线 `23e6baf1` 的空态在 `tbody`，票 03 的 `c5bf3104` 把它移到表格旁。现在核对「能力名称」表头和零匹配行，在「工具开放策略」区域核对可见提示并清除筛选。保留后续来源和状态多选、失败回滚、批量保存、撤销、CLI 与 MCP 校核。 [票 03](../../../../dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/tasks/03-data-and-reading-tables.md) | `2a63f3a0` |
| #1114 · 桌面与获邀 Web 窄窗和大字号下显示来源、删除影响和诊断，键盘可取消并恢复焦点 | 测试沿用旧工作台栏。全量日志第 2401–2405 行记整例 60 秒超时，测试文件关闭了 trace。源码对照显示旧夹具在获邀 Web 的 430px 视口直接点击工作台栏的「能力网关」，而 `7b987308` 按 D3 在该宽度仅把该入口放进工作台导航抽屉。改为通过现有抽屉辅助函数进入网关，保留桌面和 Web 的大字号、键盘横向滚动、诊断、删除影响、Esc 取消及归焦断言。该例的实际停止位置和修正后的完整链路待 Lead 复跑确认。 [票 04](../../../../dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/tasks/04-shell-and-navigation.md) | `2a63f3a0` |

## 已运行的验证

- 目标文件的 oxfmt、`oxlint -c oxlint.json` 和 `git diff --check` 通过。提交仅含上述两个用例的独立修改。

待跑单测在 `2a63f3a0` 上逐文件获取 `verify.lock` 后执行。共 8 个文件、126 例通过。

| 测试文件 | 结果 | 前序回执及运行证据 |
| --- | --- | --- |
| `packages/ui/test/theme.test.ts` | 44 例通过 | [report08](report08.md) · [运行日志](../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/task11-unit/theme.log) |
| `plugins/versioning/test/workbench-motion.test.tsx` | 12 例通过 | [report09](report09.md) · [运行日志](../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/task11-unit/versioning-workbench-motion.log) |
| `packages/workbench/test/system-motion.test.tsx` | 11 例通过 | [report07](report07.md)、[report09](report09.md) · [运行日志](../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/task11-unit/system-motion.log) |
| `packages/workbench/test/appearance-density.test.tsx` | 6 例通过 | [report07](report07.md) · [运行日志](../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/task11-unit/appearance-density.log) |
| `packages/workbench/test/app-shell-motion.test.tsx` | 20 例通过 | [report07](report07.md) · [运行日志](../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/task11-unit/app-shell-motion.log) |
| `plugins/notes/test/crossfade-views.test.tsx` | 8 例通过 | [report07](report07.md) · [运行日志](../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/task11-unit/notes-crossfade-views.log) |
| `plugins/ledger/test/motion-adoption.test.tsx` | 11 例通过 | [report10](report10.md) · [运行日志](../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/task11-unit/ledger-motion-adoption.log) |
| `packages/ui/test/slide-drawer.test.tsx` | 14 例通过 | [report10](report10.md) · [运行日志](../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/task11-unit/slide-drawer.log) |

## 未运行的验证

本轮未运行 E2E、构建、打包与全仓检查。上述定向单测覆盖相关组件和交互，用例端到端结果由 Lead 复验。

## 阻碍与接续

Lead 用本次提交中的测试源码，在 `tests/e2e/workflows/mcp-aggregation.spec.ts` 定向复跑上表 #1106 与 #1114。#1114 的旧日志仅提供整例超时，复跑时应核对进入能力网关后，两个宿主的诊断、删除影响和焦点归还路径。

## Lead 验收

- 2026-12-05 Lead 复跑 49 例中 45 过（`final/e2e-rerun2.log`），manifest 记 `done`，接 task12。
