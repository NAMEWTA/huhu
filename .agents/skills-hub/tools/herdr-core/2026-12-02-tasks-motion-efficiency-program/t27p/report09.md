# Task 09 · 第二轮视觉 P1

- terminal_address — t27p
- task — task09.md
- 工作区 — /home/wta/projects/huhu-program-work，feat/tasks-motion-efficiency，基线 58fcab16。
- 结果 — 范围内修改完成，75 项定向单测通过。motion-07 的收件箱调用方还需传入原始标题，接入后重采。

## 五项修改

1. **共享遮罩**。原型的 `dialog::backdrop` 使用主题 `--overlay-scrim`，Claude 浅色为 `#14141366`。移除了原生 Dialog/FormDialog 背景的模糊，也清除了共享 MotionDialog 遮罩上的模糊。沿用同一压暗令牌、原生模态和动效，遮罩保持滚动隔离。［重采］motion-05-new、motion-05-filter、motion-07-delete、motion-10-tour、motion-11-mail-account、motion-11-mail-verify、motion-11-mail-folders。[原型遮罩](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/prototype/workbench.css:78) · [共享样式](/home/wta/projects/huhu-program-work/packages/ui/src/styles/components/overlays.css:277) · [r2 审查](/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/reviews-r2/b2.md:15)
2. **motion-10-tour**。r2 所见横线是分页容器底部的原生横向滚动条。将已有 `scrollbar-width: none` 放在共享滚动条默认值所在的层，让原型的吸附滚动正常工作且隐藏滚动条。保留页点、上一页和下一页。采集块断言滚动条值、遮罩颜色与滤镜值。［重采］motion-10-tour。[原型分页](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/prototype/views.css:95) · [样式](/home/wta/projects/huhu-program-work/packages/workbench/src/shell/shell.css:3846) · [采集](/home/wta/projects/huhu-program-work/tests/e2e/visual-stage1.spec.ts:502)
3. **motion-06-drawer-dark**。当前收件箱继续用 `aria-current="page"` 标识，恢复暖色整行填充和文字色，分别对应原型的 `--accent-soft` 和 `--accent-text`。保留真实模块和导览入口。采集先选择海岸记录，再检查当前行的语义和计算颜色。［重采］motion-06-drawer-dark。[原型当前行](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/prototype/workbench.css:43) · [样式](/home/wta/projects/huhu-program-work/packages/workbench/src/shell/shell.css:3808) · [采集](/home/wta/projects/huhu-program-work/tests/e2e/visual-stage1.spec.ts:457)
4. **motion-07-delete**。共享确认框加粗展示传入的 `entries[].title`，去掉列表项目符号。普通回收站确认在有标题时只显示标题。无独立标题的文件仍以完整路径区分同名对象。系统拒收后二次确认保留原始标题和次级路径，符合 K2「将永久删除 <路径>」的规定。转换产物保留说明、取消焦点、拒收与重试流程继续有效。收件箱文件属于另一 worker。现有调用仍只传 path 和 input，需由该调用方在条目加入 `title: dialog.item.title`，再重采 motion-07-delete。采集块已按真实原始标题写好断言。[原型标题](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/prototype/inbox.js:183) · [K2](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/bug-fix_2026-11-30-workbench-ux-repair/spec.md:67) · [共享弹窗](/home/wta/projects/huhu-program-work/packages/workbench/src/resources/SystemDeleteDialog.tsx:110) · [待接入调用](/home/wta/projects/huhu-program-work/plugins/inbox/src/ui/InboxModule.tsx:759)
5. **motion-08-search**。现有 `aria-selected="true"` 直接驱动全宽浅橙背景。首条默认选中，键盘移动时颜色跟随同一个活动项。保留分组、查询排序与执行入口。采集检查首条命中、`aria-activedescendant` 指向该行和计算背景颜色。［重采］motion-08-search。[原型选中项](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/prototype/workbench.css:74) · [样式](/home/wta/projects/huhu-program-work/packages/workbench/src/shell/shell.css:3838) · [采集](/home/wta/projects/huhu-program-work/tests/e2e/visual-stage1.spec.ts:485)

三处样式调整来自同一层序问题。这个 Electron 产物先链接带有 `@layer shell` 的分块，后链接主题入口，基础按钮和滚动条样式所在的 components 因此优先。将这三处易受影响的规则放进同一 components 层，由限定到具体控件的选择器取得优先级。复用当前工作台已有的层方案。[Electron 样式链接](/home/wta/projects/huhu-program-work/apps/desktop/out/renderer/index.html) · [共享默认值](/home/wta/projects/huhu-program-work/packages/ui/src/styles/components/core.css:22)

## 验证

每次以任务规定的 flock 运行一份定向单测，串行通过。

| 文件 | 通过 |
| --- | ---: |
| `packages/workbench/test/system-delete-dialog.test.tsx` | 12 |
| `packages/ui/test/dialog-motion.test.tsx` | 16 |
| `packages/workbench/test/workbench-tour-dialog.test.tsx` | 20 |
| `packages/workbench/test/app-shell-motion.test.tsx` | 17 |
| `packages/workbench/test/command-palette-search.test.tsx` | 10 |

指定路径的 `git diff --check` 通过。未运行 E2E、构建、lint、knip 或截图，改动留在共享工作树。浏览器最终颜色、遮罩与画面待 Lead 走查。

## Lead 重跑

- 在新候选上运行 `tests/e2e/visual-stage1.spec.ts`，重采上述 9 个状态。先接入收件箱原标题，再验收 motion-07-delete。
- `tests/e2e/shell.spec.ts` 的「06 工作台导航抽屉」、「08 展开搜索」、「MO06 工作台抽屉导览」及「MO06 启动页导览」。`tests/e2e/knowledge/system-deletion.spec.ts` 的 3 个「MO03 收件箱行删除」用例，在原标题接入后运行。[抽屉 E2E](/home/wta/projects/huhu-program-work/tests/e2e/shell.spec.ts:3832) · [收件箱删除 E2E](/home/wta/projects/huhu-program-work/tests/e2e/knowledge/system-deletion.spec.ts:62)

### Modern Web Guidance

- **`dialog`** 我在现有 `::backdrop` 中统一主题压暗，保持原生对话框的滚动隔离（“style `::backdrop` and use `dialog:modal` to target modal-only styles.”）。
- **`carousel`** 我保留了原生吸附分页里的按钮和页点，隐藏了多余的横向滚动条（“Keep controls visible, operable, and clearly focused with `:focus-visible`.”）。
