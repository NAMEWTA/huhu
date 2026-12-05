# task11.md 全量 E2E 追加失败

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system；terminal_address — t2c5；Lead 为 `t2br`
- 当前任务 — task11.md；任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c5/task11.md；回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c5/report11.md
- 工作目录、背景、要求（根因优先、共用检出只按具体文件提交、锁被全量占用时先分析修改并在回执列出待跑单测与 E2E）与回执格式同你上一份 task。

## 本次失败（全量日志 `/home/wta/projects/huhu/temp/dev/2026-12-04-t3-ui-design-system/final/e2e.log`，产物在 `/home/wta/projects/huhu/.agents/dev/worktree/wave-t3-settings/test-results/`）

- #1106 `tests/e2e/workflows/mcp-aggregation.spec.ts:151`「U08 统一目录多选来源与状态，开关失败回滚，混合批量与 CLI 和 MCP 结果一致」
- #1114 `mcp-aggregation.spec.ts:725`「桌面与获邀 Web 窄窗和大字号下显示来源、删除影响和诊断，键盘可取消并恢复焦点」

（t2c6 正处理同文件 #1105 UX14，改同一 spec 文件时按具体 hunk 协调：先 `hc send t2c6` 告知你要改的测试块，避免冲突。）全量 E2E 已结束，验证锁已释放：你此前回执列出的待跑定向单测现在可逐个加锁运行并补记（theme.test.ts、versioning workbench-motion、system-motion 等）。
