# Task 07 · 收件箱标签保活

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program
- terminal_address — t27p
- task — task07.md
- 执行结果 — 范围内实现及定向单测已完成。窄栏详情的全局 Esc 待 Lead 修正后合入。
- 工作区 — /home/wta/projects/huhu-program-work，feat/tasks-motion-efficiency，核对基线 58fcab16c41c1c77f9c1cf7bed2fefe1d0919cb6。

## 依据与实现

- MO03 要求平级新旧内容同时做 200ms 交叉渐变，离场立即退出命中和 Tab 顺序。MO01、MO15 约定保留收件记录的选择、滚动和焦点上下文。设计限制工作台常驻节点和合成层，规格对 PTY、编辑器有专门约定。因此这次新增保活的范围是一份收件箱，沿用 Notes、SSH 和 HomeCLI 原有生命周期。Mail 的阅读视图复用同一个交叉渐变原语，撰写面板已经订阅激活状态以处理离场。[规格](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/spec.md:11) · [布局](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/spec.md:38) · [设计](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/design.md:40) · [决定](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/decisions.md:16) · [Mail](/home/wta/projects/huhu-program-work/plugins/mail/src/ui/MailModule.tsx:150)
- 工作台只为当前 Vault 已打开并访问过的收件箱标签挂载内容，复用相同的 React 子树。离场立即 inert，200ms 同级线性交叉渐变结束后追加 hidden。关闭标签即释放组件，动画中的旧 pane 也会响应关闭。切换 Vault 或引擎离开就绪状态时，现有 CrossfadeSwitch 的 key 变化，释放旧 Vault 的内容。[生命周期](/home/wta/projects/huhu-program-work/packages/workbench/src/shell/AppShell.tsx:66) · [收件箱 pane](/home/wta/projects/huhu-program-work/packages/workbench/src/shell/AppShell.tsx:228) · [Vault 边界](/home/wta/projects/huhu-program-work/packages/workbench/src/shell/AppShell.tsx:530)
- 保留的节点继续持有输入、选择和滚动状态。切回时，如果导航尚未把焦点交给其他控件，恢复 pane 内上次聚焦的控件，并通过 preventScroll 保住滚动位置。顶部标签保持现有的标签焦点。焦点引用随目标脱离 pane 或 pane 移除而清除。[焦点恢复](/home/wta/projects/huhu-program-work/packages/ui/src/components/CrossfadeSwitch.tsx:84) · [标签激活](/home/wta/projects/huhu-program-work/packages/ui/src/components/TabStrip.tsx:167)
- 保留集合上限为当前工作台、当前 Vault 内额外 1 份收件箱，关闭或更换 Vault 释放本任务保留的 React 树和 DOM。行及组件内订阅的内存仍随收件箱数据规模增长，查询缓存按现有生命周期管理。此前每次切回都重建树，独立首反馈 P95 为 Electron 140.3ms、Web 120.3ms。阶段二仍需测切回长任务和隐藏期间的内存增量。[基线与分帧实现](/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27n/report05.md)

## 已验证

- 加锁串行执行 `pnpm exec vitest run packages/workbench/test/app-shell-motion.test.tsx`，17 项通过。覆盖初次访问挂载、切回保持节点与组件状态、保持输入选择和滚动、无其他焦点目标时恢复、顶部标签焦点、离场中和隐藏后关闭、切换 Vault 和引擎停止的释放。[外壳测试](/home/wta/projects/huhu-program-work/packages/workbench/test/app-shell-motion.test.tsx:206)
- 加锁执行 `pnpm exec vitest run packages/ui/test/crossfade-switch.test.tsx`，9 项通过。包含 200ms 双层渐变、迅速切换取消旧动画、减少动效与复用 pane。
- 指定文件的格式检查与 git diff --check 通过。

## 待验收

- 窄窗口打开收件记录详情后，切到首页，再按 Esc。`MasterDetailPane` 仍在 document 上监听该键，可能拦截其他页面的 Esc 并在后台退回收件列表。此处超出 task07 可写范围。合入前需让这段监听订阅 `useCrossfadePaneActive()` 并仅在 pane 活动时注册。用同一路径复验返回收件箱仍停在原记录，且当前模块先获得 Esc。[全局监听](/home/wta/projects/huhu-program-work/packages/ui/src/components/MasterDetailPane.tsx:233)
- Lead 需更新 shell E2E 的图标循环断言。切到知识库后应只有一层 active、没有 leaving，并有一层 hidden+inert 的收件箱。用 Electron 和 Web 的真实 Tab 键、聚焦与滚动复验。JSDOM 测到了元素身份和受控的焦点恢复，实际浏览器在隐藏期间的 Tab 顺序和滚动布局仍需验证。[03/04 E2E](/home/wta/projects/huhu-program-work/tests/e2e/shell.spec.ts:3738)
- 未运行 E2E、构建、打包、全仓类型检查、lint、knip 或截图。mo11 大 Vault 的 Electron/Web 性能和内存未复测。[mo11 E2E](/home/wta/projects/huhu-program-work/tests/e2e/motion-perf.spec.ts:288)

### Modern Web Guidance

我沿用检索指南的 “DO NOT unconditionally cache every view” 原则，把新增保活限定为一个访问过的收件箱。按 “Use the `inert` attribute to ensure interface elements in the hidden content are not included in the keyboard tab order.” 的指导，离场时立即设置 inert，渐变结束后使用任务约定的 hidden。
