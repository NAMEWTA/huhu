# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- terminal_address — t2bn
- task — task15.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bn/task15.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bn/report15.md
- 业务验收报告 — 无
- 执行结果 — done

## 成果与运行指针

`hc/frame` 提交 `f96882c37ffb64e821d1483f4c09c36e8deaa907`，基线 `92475f36`，工作区干净。Lead 的 vis-07 共 13 个状态先后停在同一条完整标签文本断言。正常工作台包含「需要处理」，机器管理夹具包含「运行中」，完整胶囊文本自然包含名称和状态。 [vis-07 日志](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/vis-07/e2e.log)

- 共用 `TabStrip` 按程序图标、名称、状态的 DOM 顺序渲染。Home CLI 的状态放入名称后的槽位，删除 CSS `order`。名称节点使用明确的类名，共用 CSS 只在名称上截断。标签可访问名称和状态说明仍由 `aria-label`、`title` 提供。 [共用组件](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls/packages/ui/src/components/TabStrip.tsx:345) · [名称样式](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls/packages/ui/src/styles/components/tabs.css:92) · [Home CLI 接入](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls/plugins/homecli/src/ui/HomecliModule.tsx:1065) · [v5 标签布局](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.js#L164-L178) · [v5 名称与状态顺序](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.js#L110-L116)
- 视觉夹具分别检查「开发环境 · 2 栏」和当前状态，单行与溢出检测针对名称节点。位置断言检查状态在名称右侧且两者同一行。定向单测断言状态是名称之后的直接兄弟节点。 [视觉夹具](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls/tests/e2e/visual-stage3.spec.ts:254) · [DOM 顺序单测](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls/plugins/homecli/test/workbench-motion.test.tsx:243) · [六个改动文件](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bn/task15/files.txt)

### 已运行的验证

- `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run plugins/homecli/test/workbench-motion.test.tsx`，39 项通过。 [Home CLI 单测日志](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bn/task15/workbench-motion.log)
- `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run packages/ui/test/shared-layout.test.tsx`，4 项通过。 [共享布局单测日志](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bn/task15/shared-layout.log)
- 同一共享锁下逐包执行 `volta run --node 24.22.1 pnpm --filter <包名> exec tsc --noEmit -p .`，`@huhu/ui` 与 `@huhu/plugin-homecli` 均以退出码 0 完成。首个串行脚本在两份单测通过后收到 SIGTERM，两个类型检查分别重启并确认退出。改动文件 oxfmt、TS／TSX oxlint 和 `git diff --check` 均通过。 [验证附件](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bn/task15/)
- 用 Modern Web Guidance 核对名称节点的单行截断及标签顺序。目标 Electron 44.9.1／Chromium 152.0.7977.167。

### Lead 待运行用例与重拍状态

| Spec | 用例名 |
| --- | --- |
| `tests/e2e/visual-stage3.spec.ts` | 重拍 vis-07 的 13 个失败状态。 `stage3-workbench`、`stage3-workbench-dark`、`stage3-launch`、`stage3-terminate`、`stage3-close-all`、`stage3-parked`、`stage3-files`、`stage3-files-dark`、`stage3-changes`、`stage3-graph`、`stage3-space-menu`、`stage3-machines`、`stage3-hc-check`。 |
| `tests/e2e/shell.spec.ts` | homecli：shell 里 exit 之后，会话标记为已结束（带退出码），不再提供终端；其他会话不受影响 |
| `tests/e2e/workflows/workbench-baseline.spec.ts` | 普通 Herdr 事件拆分中文与 emoji 时，工作区标签和输出仍准确 |

### 未运行的验证

E2E、截图、实际布局位置与并排验收由 Lead 在 Linux Electron 复验。构建、打包、全量单测、全仓类型检查及 lint、`pnpm knip` 未运行。

## 阻碍与接续

无。

## Lead 验收

2026-12-04 Lead：在 `f96882c3` 上 23 个截图状态全部通过。第七轮评审 PASS 3 / P1 17 / P0 3，三项 P0 均为 spec §5.2 保留的笔记与 Vault 入口。[截图](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/vis-08/summary.txt) · [评审](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/visual/reviews-r7/)。清单 done，进入最终候选。
