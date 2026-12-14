# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system
- terminal_address — t2c5
- task — task06.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c5/task06.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c5/report06.md
- 执行结果 — done

## 成果与运行指针

`t3/frame` 从 `0e766fd3` 推进到 `6bfa5b3a`，工作区干净。Lead 的全量运行基于 `c7182eee`，353 个文件中 5 个失败，3707 项用例中 6 项失败。已更新其中五项测试对当前产品契约的断言。任务图超时在独立运行中连续三次通过。 [全量单测日志](../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/frame-unit1.log)

| 用例 | 根因与修正 | 提交 |
| --- | --- | --- |
| 删除对话框取消与退出动画 | 旧动效断言。票 01 的统一契约为 200ms、透明度 0 到 1、缩放 .98 到 1。现在验证新首尾帧与时长，并继续验证动画结束前调用方未收到关闭通知、结束后只通知一次和取消无写入。 [规格](../../../../dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/spec.md) · [票 01](../../../../dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/tasks/01-shared-controls.md) | `5aec6452` · `system-delete-dialog.test.tsx` |
| SSH、通知中心与工作台导航的抽屉互斥和归焦 | 夹具只设置了元素宽度，SSH 在票 04／05 后按视口 `(width < 820px)` 决定是否提供「主机目录」抽屉入口。对本用例补 650px 对应的媒体查询，仍通过实际按钮打开三个抽屉，并核对前一个已关闭、原生模态只有一个和 Escape 归还焦点。 [D3](../../../../dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/decisions.md) · [规格 A05](../../../../dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/spec.md#a05) | `b4e7f204` · `system-motion.test.tsx` |
| 卸载扩展的写入冻结、错误及重试 | 旧位置选择器。票 06 的「插件来源」分段控件在选项前渲染指示条，第二个子节点是「内置」按钮。现在按命名 tablist 找到「外部 1」，确认已选中后打开卸载，保留忙碌、重复提交、错误和带清理选项的重试断言。 [票 06](../../../../dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/tasks/06-module-adoption-and-standards.md) | `0a1773ac` · `system-motion.test.tsx` |
| 只读收件箱的详情删除与空列表捕获 | 旧空态断言。票 06 只在可写 Vault 的待处理空态提供「捕获新想法」。只读模式的主栏新建、快速输入和提交继续禁用，详情删除仍禁用。测试现在核对空态文字、空态捕获入口省略、实际入口禁用，以及点击后无弹窗和无捕获请求。 [D7](../../../../dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/decisions.md) · [票 06](../../../../dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/tasks/06-module-adoption-and-standards.md) | `362cada8` · `inbox-actions.test.tsx` |
| 静默 Worker 超时回退，含环布局保留两条边 | 全量运行在 30s 达到测试限时。相同文件在共享锁内独立运行三次，每次 7 项全过，测试执行耗时分别为 256ms、247ms、239ms。定向运行未重现超时，现有实现、断言和超时设置均保留。全量时的具体延迟来源仍待确认。 [全量单测日志](../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/frame-unit1.log) | 仅记录 |
| MCP 来源加载及空目录 | 旧状态选择器。来源列表先结束读取并显示空态时，独立的能力目录仍显示可读的 `role="status"`「正在读取记录…」，具名表格同时标记 `aria-busy="true"`。测试按目录范围验证这两项，目录响应后再验证空态及加载状态清除，保留来源列表的独立断言。 [规格 A02](../../../../dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/spec.md#a02) · [票 03](../../../../dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/tasks/03-data-and-reading-tables.md) | `6bfa5b3a` · `mcp-sources-panel.test.ts` |

### 已运行的验证

检查内存、cgroup、磁盘和 inode 后，逐文件执行 `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <文件>`。

| 文件 | 结果 |
| --- | --- |
| `packages/workbench/test/system-delete-dialog.test.tsx` | 12 项通过 |
| `packages/workbench/test/system-motion.test.tsx` | 11 项通过 |
| `plugins/inbox/test/inbox-actions.test.tsx` | 13 项通过 |
| `plugins/tasks/test/task-graph-layout.test.ts` | 三次独立运行均为 7 项通过 |
| `apps/desktop/test/mcp-sources-panel.test.ts` | 5 项通过 |

改动文件的 oxfmt、`oxlint -c oxlint.json` 和 `git diff --check 0e766fd3..HEAD` 通过。个别 jsdom 用例仍输出原有的 `<search>` 与 React `act` 提示。加载状态和抽屉语义按 Modern Web Guidance 核对。

## 未运行的验证

全量单测、E2E、构建、打包、视觉、全仓检查及类型检查未运行。定向通过与 Lead 在整合版本上的全量结果分别记录。

## 阻碍与接续

五个指定文件的定向检查已完成。Lead 可在 `6bfa5b3a` 上复跑全量单测，确认任务图回退在全量运行下的结果。

## Lead 验收

- 2026-12-05 Lead 在 `0559f477`（含本轮与 0.0.3 版本号）加锁全量 `pnpm test`：342 文件通过、11 跳过；3665 通过、43 跳过、0 失败（`temp/dev/2026-12-04-t3-ui-design-system/final/unit.log`）。typecheck、knip 通过。manifest 记 `done`，接 task07（lint 的 CSS 类名检查）。
