# task04.md 全量 E2E 追加失败

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system；terminal_address — t2c6；Lead 为 `t2br`
- 当前任务 — task04.md；任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c6/task04.md；回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c6/report04.md
- 工作目录、背景、要求（根因优先、共用检出只按具体文件提交、锁被全量占用时先分析修改并在回执列出待跑单测与 E2E）与回执格式同你上一份 task。

## 本次失败（全量日志 `/home/wta/projects/huhu/temp/dev/2026-12-04-t3-ui-design-system/final/e2e.log`，产物在 `/home/wta/projects/huhu/.agents/dev/worktree/wave-t3-settings/test-results/`）

邮件：
- #791 `tests/e2e/workflows/mail.spec.ts:1261`「工作台命令从首页打开邮件缓存搜索并交接焦点」（06 改了首页 HomeModule 与 MailModule）
- #794 `mail.spec.ts:1377`「窄屏 Web 工作台流式上传 9 MiB 邮件附件，重开草稿验证哈希并可取消」（可能与 D3 窄屏抽屉入口有关）

避开 t2c5 的账本文件。
