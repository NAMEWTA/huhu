# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system
- terminal_address — t2c5
- task — task05.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c5/task05.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c5/report05.md
- 执行结果 — done

## 成果与运行指针

`t3/frame` 从 `c7182eee` 推进到 `0e766fd3`，工作区干净。Lead 的 `frame-all2` 基线为 T3 12 过、2 败，回归 24 过、3 跳过。 [T3 日志](../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/frame-all2-t3.log)

### homecli 对齐、路径复制回执与真实终端保留

产品缺陷，提交 `9e03f471`。上一轮把共用的关闭断言误判为 819px 遮罩分支。两轮 `test.trace` 都只进入一次 CDP 尺寸设置，随后执行源文件第 55 行的 Escape，再直接进入关闭断言。测试实际停在 320px。 [frame-all1 trace](../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/frame-all1-t3-results/workflows-t3-ui-05-workspaces-T3-homecli-对齐、路径复制回执与真实终端保留/trace.zip) · [frame-all2 trace](../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/frame-all2-t3-results/workflows-t3-ui-05-workspaces-T3-homecli-对齐、路径复制回执与真实终端保留/trace.zip)

homecli 抽屉打开后会聚焦当前会话，该按钮由 `SpaceSessions` 的 Radix `Hint` 包裹。隔离 Chromium 152 复用了实际 `SlideDrawer`、`Hint` 及样式。修复前，首次 Escape 关闭提示，抽屉仍为 `open`，到第二次才收到原生 `cancel` 并归焦。修复后，`controls.tsx` 将当前导航抽屉内提示捕获的 Escape 交给现有的 `requestDialogClose`。首次按键产生一次 `cancel`，动画结束后关闭并归焦。合成输入期间的 Escape 留给输入法。E2E 保留原打开、归焦、真实终端保留及三种关闭方式，关闭断言增加宽度标签。 [D3](../../../../dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/decisions.md) · [规格 A05](../../../../dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/spec.md#a05) · [Radix 提示键盘行为](https://www.radix-ui.com/primitives/docs/components/tooltip#keyboard-interactions) · [原生关闭请求](https://developer.mozilla.org/en-US/docs/Web/API/HTMLDialogElement/requestClose)

探针中 819×760px 视口上的原生模态盒为 380×760px。`(599.5, 380)` 位于盒右侧，目标按原生遮罩语义报告为 `DIALOG`，点击后收到 `cancel` 并关闭、归焦。修改前后都通过。票 04 的 `slide-drawer.test.tsx` 手工提供边界，在缺少 `closedBy` 的 jsdom 验证指针回退。票 04 的 E2E 使用 Web Chromium、减少动效和工作台抽屉，点击真实遮罩；homecli 用例使用 Electron、正常动效和带会话提示的抽屉，原运行在更早的 Escape 停住。两条原生路径与回退分支均沿用现有实现。 [票 04 E2E](../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/frame-all2-t3.log)

### Tasks、Inbox、Mail 的列表操作、空态与窄屏回焦

测试定位和操作步骤错误，提交 `0e766fd3`。失败快照在「引用回复」后已有名为「回复邮件」的区域及表单，内联模式把主题与地址字段放进默认折叠的「发件人、收件人和主题」。票 06 对邮件页的改动集中在空态与复制反馈，这条回复入口和表单命名由既有 `MailComposer.tsx` 决定。E2E 按「回复邮件」定位，展开原生披露控件后读取和修改「主题」，继续断言原主题、继续编辑时的内容、真实草稿写入及返回邮件列表后的焦点。 [邮件失败快照](../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/frame-all2-t3-results/workflows-t3-ui-06-modules-T3-Tasks、Inbox、Mail-的列表操作、空态与窄屏回焦/error-context.md) · [邮件 trace](../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/frame-all2-t3-results/workflows-t3-ui-06-modules-T3-Tasks、Inbox、Mail-的列表操作、空态与窄屏回焦/trace.zip)

### 已运行的验证

逐文件检查资源门槛并运行 `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <文件>`。

| 单测文件 | 结果 |
| --- | --- |
| `packages/ui/test/slide-drawer.test.tsx` | 新增用例修复前收到零次抽屉关闭请求，修复后 14 项通过，覆盖输入法及提示打开时的一次 Escape。 |
| `packages/workbench/test/app-shell-motion.test.tsx` | 20 项通过。 |
| `plugins/homecli/test/workbench-motion.test.tsx` | 40 项通过。 |
| `plugins/mail/test/composer-attachments.test.tsx` | 1 项通过。 |

隔离探针在共享锁内以 `xvfb-run -a pnpm exec vitest run packages/ui/test/chromium152-drawer.probe.test.ts` 执行，使用 Electron 对应的 Chromium 152.0.7977.167。修复前、修复后各 1 项通过上述行为测量。首次探针启动因 Vitest 转换后的 `import.meta.resolve` 不可用而退出，改用 `createRequire` 后完成。临时探针、独立配置目录及其进程已清理。改动文件的 oxfmt、oxlint 与 `git diff --check` 通过。关闭路径和表单语义按 Modern Web Guidance 核对。

## 未运行的验证

Huhu E2E、构建、打包、视觉、类型和全仓检查未运行。本次探针使用隔离组件夹具。完整应用的两项复跑以 `0e766fd3` 的新产物为准。

## 阻碍与接续

Lead 可定向复跑 `t3-ui-05-workspaces.spec.ts` 的「T3 homecli 对齐、路径复制回执与真实终端保留」，以及 `t3-ui-06-modules.spec.ts` 的「T3 Tasks、Inbox、Mail 的列表操作、空态与窄屏回焦」。前者应从 320px Escape 继续到 390px 关闭按钮和 819px 真实遮罩，后者应继续到保存回复草稿与归焦。

## Lead 验收

- 2026-12-05 Lead 收到回执，修正将在下一次构建复跑中核对；manifest 记 `done`，接 task06（全量单测失败）。
