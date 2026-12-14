# UX03 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release
- terminal_address — t2dv
- task — task02.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release/t2dv/task02.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release/t2dv/report02.md
- 原票 — `.agents/dev/changes/2026-12-06-whole-project-ux-and-apple-motion/tasks/03-overlays-popovers-and-interruptible-primitives.md`
- 业务验收报告 — 由 Lead 回填原票同名文件
- 执行结果 — done

## 成果与运行指针

- 工作目录 `/home/wta/projects/huhu/.agents/dev/worktree/seven-ux-motion`。实际头提交 `425677a819f7596c3fcbadb193c86b6a3d999aca`。实现提交 `025c5eb2`，后续 `c0ed460a` 清除关闭后手动复制内容并验证活跃提示跟随主题，`425677a8` 修正两条类型错误并移除遗留遮罩样式。
- 共享 `AnchoredPopover` 和 `ContextMenu` 使用原生顶层及特性检测，旧浏览器按视口预留边距翻转。标签菜单、选择框和日历均走共享实现。方向键、Home/End、Esc 与归焦仍保留；Tab 经过组合框时保持关闭。
- `Dialog` 180ms 入场、140ms 退场，反向时采样当前对话框及遮罩。保留退出中的内容和焦点保护，结束后清除手动复制内容。抽屉和主从视图支持触屏跟手、越阈退出及取消回位。页面交叉切换、分步高度与复制图标已同步。删除四个无调用的旧控件和相应样式。
- `WorkbenchToaster` 向外观控制器订阅深浅色、避开手机安全区，撤销默认 5 秒，沿用 UX02 的减动 80ms 淡变。保留现有业务焦点、表单和守卫。依据 Modern Web Guidance 处理浮层顶层能力与回退。
- `/tmp/huhu-seven-run 12 pnpm exec vitest run <单文件>` 串行核验 9 个定向文件共 114 用例。UI 为 `anchored-popover`、`control-feedback`、`crossfade-switch`、`date-fields`、`dialog-motion`、`master-detail-pane`、`slide-drawer`、`step-flow`，外部消费为 `packages/workbench/test/system-motion.test.tsx`。日期与工作台夹具有既有 React `act()` 提示，退出码均为 0。
- Lead 在集成构建 `15a38aca` 上运行 `tests/e2e/workflows/ux-overlays.spec.ts -g 'UX03 Electron'`，1/1 通过，覆盖菜单翻转、重开、键盘归焦和日历 Esc 只关闭内层。日志 `/home/wta/projects/huhu/temp/dev/2026-12-10-seven-release/ux03-electron.log`。类型检查首轮暴露的两个问题已修正，固定目标复验日志 `/home/wta/projects/huhu/temp/dev/2026-12-10-seven-release/ux03-types-fixed.log`。末次回跑 AnchoredPopover 和 SlideDrawer 共 19 例通过。

## 阻碍与接续

- 公开 Web 独立用例「UX03 公开 Web H5 抽屉拖动取消和左缘返回」待 #21 正式启动接线。未在实施者环境运行全套、构建、全仓 lint 或性能 trace。
- 全仓反馈宿主移至共享根、各业务 scope 的迁移按 program C05 交 UX04 和各模块票，菜单作者接口交 UI02。UI 依赖清单和共享锁文件不在本次写域，Radix dialog 与 presence 的直接依赖条目需由共享依赖写者移除；其他库仍有传递引用。

## Lead 验收
