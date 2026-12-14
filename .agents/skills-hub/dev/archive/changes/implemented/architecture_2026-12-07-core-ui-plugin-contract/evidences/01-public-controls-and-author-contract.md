# UI01 公开按钮与外观设置

集成提交包含 `7337b45348da2b5932c00c78ef9e3bbc1e4a5f97`。插件作者可从 `@huhu/ui/controls` 使用核心 Button 的具名变体、表单事件、ref、disabled 和 loading；外观设置的重置操作已采用该入口。尺寸、颜色与焦点样式由核心提供。三个实际调用及十个 UI 插件、宿主 kernel、可选 mcp 的贡献与承接票登记在[复用清单](../reuse.md)。

单文件命令 `pnpm exec vitest run packages/ui/test/control-feedback.test.tsx` 最终 8/8 通过。首轮错误地要求空闲按钮具有字符串 false 的 aria-busy 属性，最终断言按实际省略属性的语义修正。类型反例已纳入包 tsconfig。键盘焦点宽度、两个宿主上的 Tasks/Mail/Settings 联动与类型检查待 Lead 在整合版本运行。[分票](../tasks/01-public-controls-and-author-contract.md) · [实施回执](../../../../../../tools/herdr-core/2026-12-10-seven-change-release/t2dj/report01.md)

Lead 已在带有 UI01 的 `e500985e` 桌面开发构建下，用真实 Linux Electron 运行 `pnpm e2e tests/e2e/workflows/t3-ui-01-controls.spec.ts -g 'UI01 外观重置与邮件工具栏继承核心键盘焦点宽度' --workers=1`。设置与邮件按钮的键盘焦点宽度从 2px 变为 4px 并可重置，1/1 通过；Tasks 和浏览器端仍按 UI09 验证。[运行日志](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ui01-e2e.log)

开发构建 `84ae889e` 上，Lead 对同一资料库的公共焦点宽度做一次 2px → 4px 扰动，实际验证系统外观重置、邮件工具栏和任务快捷提交。任务圆形箭头保留名称和圆形轮廓，撤去扰动恢复 2px，按回车只生成一条任务。桌面 1/1。[三处焦点与实际提交](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/three-focus.log)

12 月 11 日在 Linux Electron 与独立 Chromium Web 各复验 1/1。每端依次记录设置、邮件、任务三个真实按钮在原始、修改和恢复阶段的计算值。每个键盘焦点轮廓均为 2px → 4px → 2px，原始记录每端九组。[运行日志](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ui09-token-measurements.log) · [两端测量原件](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ui09-token-measurements/)

UI09 桌面中文输入法在私有 X11 与 D-Bus 会话中运行 IBus/libpinyin。Electron 构建 `ff291efef` 上，确认候选「你好」后创建请求数为零。首次提交故意失败后正文保留，重试使用同一 intentKey，并读回唯一的已保存任务。1/1 通过，候选窗口截图、输入事件和两次请求均已保留。[实跑](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ui09-ime-third.log) · [原件](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ui09-ime-third-results/)

开发构建 `16da5788a` 上，知识库与系统外观两个文件 4/4。覆盖四主题浅深、紧凑密度与 80ms 减动淡入、显式选择触摸密度后的 44px 按钮，以及 12px 和 32rem 临界布局。[外观实跑](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/appearance-touch.log)

UI09 AC5 在开发构建 `efd376305` 完成同一资料库的四个视口。每个视口核对十个模块、五个插件设置页和七个首页卡片，另验证停用 Versioning 后入口撤出，重新启用后恢复原卡片实例。窄屏笔记列表从实图发现的局部宽度问题已修复，320px 与 390px 都验证列表占满抽屉正文，关闭后继续下一模块。Linux Electron 1280px，独立 Chromium 1280px、390px、320px，共 88 张截图。1/1 通过。[运行日志](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ui09-contributions-drawer.log) · [逐图和实例身份](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ui09-contributions-drawer-results/)
