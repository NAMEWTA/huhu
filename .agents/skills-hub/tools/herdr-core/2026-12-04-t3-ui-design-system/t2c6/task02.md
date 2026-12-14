# task02.md 全量 E2E 追加失败

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system；terminal_address — t2c6；Lead 为 `t2br`
- 当前任务 — task02.md；任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c6/task02.md；回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c6/report02.md
- 工作目录、背景、要求（根因优先、共用检出只按具体文件提交、锁被全量占用时先分析修改并在回执列出待跑单测与 E2E）与回执格式同你上一份 task。

## 本次失败（全量日志 `/home/wta/projects/huhu/temp/dev/2026-12-04-t3-ui-design-system/final/e2e.log`，产物在 `/home/wta/projects/huhu/.agents/dev/worktree/wave-t3-settings/test-results/`）

- #410 `tests/e2e/ssh/lifecycle.spec.ts:336`「mo10 SSH 窄窗目录返回恢复焦点，工具切换和通知抽屉保留原终端」
- #425 `tests/e2e/ssh/remaining.spec.ts:220`「H4.3 整工作区换窗和移回保留布局、全部分栏与焦点，目标分栏失败时保持原窗口」
- #649 `tests/e2e/workflows/acceptance.spec.ts:366`「ACC-AG-11 本机没有任何受支持 CLI：新建会话默认选中 Shell，未安装的智能体不可启动」

（这三例不在 knowledge 目录，但 t2c5 正处理 shell.spec.ts 三例，为并行改由你处理；避开 t2c5 的文件：主题生成器三文件与 `tests/e2e/shell.spec.ts`。）
