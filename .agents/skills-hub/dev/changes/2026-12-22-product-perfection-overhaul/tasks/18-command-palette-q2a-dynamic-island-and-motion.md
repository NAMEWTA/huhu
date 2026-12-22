# 18 命令面板 Q2-A、通知灵动岛手势修正与 12 类裁剪微动效及 Wave 3 视觉实机复核

规格：[spec.md](../spec.md) 第一、三节（M3）、[decisions.md](../decisions.md) Q2-A（2026-12-22 用户已选定推荐项）、[motion-and-microinteractions.md](../motion-and-microinteractions.md) 全文（M06/M12/F38/F46）。
共享上下文：[plan.md](../plan.md) 共享上下文、[01](01-perf-baselines-e1-e3.md) 的 E3 基线与 `zh-modern-web-guidance`（`animate-to-from-top-layer`、`viewport-aware-dropdowns`、`motion`）。
影响关系：根治 6 类既有交互/手势缺陷，按 Q2-A 升级全局命令面板，封装经严格裁剪的 `dev-ui-motion` 12 类离线微动效共享原语供 Wave 4 全量插件复用（特别是 `dot-progress` 仅限真实字节传输），并作为 Wave 3 里程碑完成 E3 性能复测与 Linux 真实桌面应用截图并排验收。
交付：
1. **全局命令面板 Q2-A（M06/F38）**：640px 居中模态 Spotlight（材质服从 Q3-A + 强制色/不支持模糊不透明回退，带模态焦点陷阱与遮罩内按外放关闭）；实现 `> @ # :` 四前缀体系 + 字面转义（前导空格或英文双引号）+ 空前缀默认项 + 单字汉字 + 实体专属图标 + 关键词高亮 + 保留既有候选时的持续顶部进度条 + 平台 `<kbd>`；严守按键优先级（IME 组合 → 顶层弹窗 → 编辑器链接/邮件内搜局部 `Mod+K` → 全局面板）；保留 `LatestOnly`/取消竞态保护与搜索中失权即时撤下缓存命中；375px `100dvh` 软键盘避让、失败重试与 Esc 精准回焦。
2. **通知灵动岛与统一浮层（M12）**：`SlideDrawer` `side="top"` 禁用横滑分支（0 位移），**严格限定仅从抽屉把手发起垂直上滑收起**，正文列表保留完整原生竖向滚动并始终提供显式关闭按钮；基于胶囊实时 `DOMRect` 计算 Morph 坐标；`ActionMenu` 普通动作 **0ms 同步立即派发**，二级弹窗保留 `resolveNextFocus` 焦点交接保护；全部弹窗遮罩统一 `pointerStartedOutside + pointerUp` 关闭；`FloatingActionMenu`（`+` 快捷新建）改纯 `transform/opacity` 对称进出且保留编辑器选区。
3. **12 类裁剪 `dev-ui-motion` 原语落地**：提供项目内零演示壳、纯合成原语供全站与 Wave 4 复用——`animated-background`（纯 `transform` 滑动，仅随已提交选择）、`stretch-switch`（44px 命中不动+内滑块微弹）、`submit-ring`（定宽防抖动，严分未知/部分成功）、`copy-roll`、`hinge-lock`、`sliding-number`（仅明确业务单次变更）、`check-mark`/`favorite-star`/`pin-lift`、`morphing-popover`、`toolbar-dynamic`（删 `postMessage` 桥+IME Esc 保护）、`bell-notify`/`refresh-turn`（仅真实新未读轻摆，旧信回流 0 摆动，超 10s 转静态、隐藏页停转）、`dot-progress`/`matrix-check`（**严格仅挂载真实字节传输：SFTP 与包导入导出**）；降动效（系统或手动）全员即停。
4. **Wave 3 里程碑复核**：实跑 E3（对比 [01](01-perf-baselines-e1-e3.md) 基线验证单次反馈 ≤ 16ms、INP p95 ≤ 35ms 及 `useEdgeLight` 帧耗决策）并完成 **Wave 3 Linux 真实桌面截图与固定原型并排核对**。
直接依赖：[15](15-design-system-v2-themes-and-typography.md) 的 Design System v2 token；[17](17-shell-chrome-q1a-q5a-q6a-q7a-and-launch-home.md) 的合并顶栏与中心灵动岛几何。**体验放行前提**：须待用户最终确认本 Change 与固定原型版本。
边界：唯一写入者覆盖 `packages/workbench/src/command-palette/**`、`packages/ui/src/overlays/{ActionMenu,AnchoredPopover,Dialog,SlideDrawer,FloatingActionMenu}.tsx`、`packages/ui/src/motion/**`（拟新增裁剪动效原语目录）、通知中心抽屉组件与对应单测/E2E spec；严禁在任何非字节进度场景（如插件开关、自动化计划）挂载 `dot-progress`。
体验依据：离线确认原型 SHA-256 `32a9bf4df833071f688711a08a8be862de0bc1465cc7a1dffd575562f0be9edd`——P4 命令面板 Q2-A（`views-core.js` `renderCommandPalette`、`app.js` `computeCommandResults`/`runCommandQuery`）、P5 灵动岛与把手手势（`renderIslandDrawer`、`bindIslandDragHandle`）、`motion.js` 全套裁剪原语，已验截图 `04/05`（见 [prototype-review.md](../prototype-review.md)）。
当前代码指针：`packages/workbench/src/command-palette/CommandPalette.tsx:120-233,423-440`、`packages/ui/src/overlays/{ActionMenu.tsx:60-65,82-92,AnchoredPopover.tsx:111-155,Dialog.tsx:147,260-266,SlideDrawer.tsx:176,298-316,FloatingActionMenu.tsx:153-215}`、`overlays.css:376-388`、`useEdgeLight.ts:26-50`；动效源码参考 `.agents/skills/dev-ui-motion/assets/components/`。

## 实施要点
- `SlideDrawer` `side="top"` 严禁因 `scrollTop === 0` 接管列表正文上滑——用户在首行上滑滚动长通知列表时抽屉绝不得误关，仅从专用把手发起的上滑才响应关闭与取消回弹。
- `ActionMenu` 取消 `onClosed`（140ms/80ms）等待后，必须对“菜单项打开二级 Dialog/Popover”编写自动化焦点断言，验证旧弹层 `onCloseAutoFocus` 不夺走新弹窗焦点且不双触发。
- `spotlight` 卡片微聚光属可选低优项，如保留必须为纯 `translate3d` 且单卡精细指针生效，若 E3 绘制超预算直接移除。

## 验收
- [ ] CommandPalette Q2-A 完整通过四前缀、字面转义、单字汉字、保留候选时的持续进度指示、先慢后快丢旧响应、搜索中失权即时撤命中、IME/顶层弹窗/局部编辑器与邮件 `Mod+K` 让位、375px 适配与 Esc 回焦测试；由单测与 Lead 跑 E2E spec 验证。
- [ ] Notification 顶抽屉横滑 0 位移、正文首行上滑正常滚屏、仅把手支持上滑收起与取消、显式关闭可用、新未读轻摆 vs 历史回流 0 摆动；`ActionMenu` 普通项 0ms 派发且二级弹窗焦点交接正确；遮罩内按外放不误关；由单测及 E2E spec 验证。
- [ ] 12 类裁剪动效在系统降动效与手动降动效下均立刻静止；重跑 E3 对比 [01](01-perf-baselines-e1-e3.md) 基线（分列单次首次反馈与整轮 INP p95 及 6 态空闲采样）；Lead 在 Linux 真实桌面应用完成 Wave 3 并排截图核对（截图留存 `temp/skills-hub/dev/`，不提交原件）。

## 验证入口
- 实施者逐文件运行 `packages/workbench` 与 `packages/ui` 新增/受影响单测并交付 E2E spec 名单。
- Lead 串行执行 E2E、E3 性能复测与 Wave 3 Linux 实机截图核对（RAM ≥ 20 GiB）。
