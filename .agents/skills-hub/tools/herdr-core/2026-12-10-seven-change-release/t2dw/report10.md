# UI06 保险箱、SSH 与 HomeCLI 回执

执行者 `t2dw`，任务 [task10.md](task10.md)。工作树 `seven-ux-perf`，分支 `batch/seven-ui06-author`，基线 `e2932a7b`，交付头 `a1a0aca43e6a9389713f0d86bebb65a33f8ef186`。本地已提交，工作树干净。

| 提交 | 内容 |
| --- | --- |
| `8d5883786eae331755e75fbfe646d1e7d8652f5a` | 共享窄契约覆盖原生新标签链接、按钮拖放属性、一次失败反馈和同步减少动效。紧凑 Dialog 可具名选择窄屏标题与正文内边距。 |
| `f1fe602dc34f7d2e083c4dc6a07a749675bdc303` | 三域迁移公共控件，删除过期选择器。保留 Safe 的失败文字和返焦、SSH 的原生链接与拖放、HomeCLI 的标签轨几何和连接状态。 |
| `d172b10fb5c23a49cbd52230cd5576217bbf9be6` | 收起栏 Space 标记保持居中，选中沿用 `aria-current`。 |
| `5542597354a687a99adcbd2040f35d7f6b5924bc` | HomeCLI 保留真实状态点，修正初版把状态画到伪元素后暴露的定向回归。状态点与关系图直用主题的颜色角色，强制色使用系统色，并用形状区分断开、连接中和失败。 |
| `cc39fa31e7c0264454c652411d31f6c043f5b8f3` | 保留机器管理的原真实旅程，并测 `440px` 和 `441px` 两侧标题和正文的行内内边距分别为 `10px` 和 `22px`。 |
| `a1a0aca43e6a9389713f0d86bebb65a33f8ef186` | SSH 导入迁到主机目录的现有命令入口，部分保存后从同一入口打开「补齐导入分组」。关闭后返回命令触发器，窄屏回到主机目录按钮。 |

Dialog 仅增加自己的共享样式区段并复用间距变量。工作树的 C 基线 `1664fb561051773e1b80fa5e404cdd8516c0b104` 对应 C 原提交 `e3c5412d436d7725a21dd32b888a0a13d70c8bac`，已经独立整合。新标签链接保留 `href`、`target=_blank`、`rel=noopener noreferrer`。SSH 窗格的原生拖动保留原 `DataTransfer` 和业务排序。SSH 图表保留采样值决定的 `scaleY`，动画使用公共 transform 契约。缺省供应商标记在原网格槽内使用容器单位计算字级。Safe 失败文字保留，经公共动效处理失败变化和减少动效。

SSH 导入重试保留原确认输入。专用 spec 检查八种格式、取消零写入、预览过期、现存同名与同端点冲突、同批冲突、部分保存时原目录文件、重试前后主机身份相同、嵌套分组目录回读和成功后目录命令恢复为「导入主机」。Web 同时检查普通入口和主机目录命令里没有导入。诊断使用候选制品真实失败日志及各自错误上下文。旧 spec 在已删除的 `SSH 设置分类 / 导入` 处超时，两次均未进入导入业务。[Electron 日志](../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ui06-adopted.log) · [原 trace 与错误上下文](../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ui06-adopted-results)

## 定向验证

| 测试文件 | 结果 |
| --- | --- |
| `packages/ui/test/native-author-controls.test.tsx` | 4/4，原生链接与公开参数边界、拖动、错误反馈和减少动效、具名 Dialog 样式标记。 |
| `plugins/safe/test/personal-workspace.test.tsx` | 16/16。 |
| `plugins/ssh/test/workbench-motion.test.tsx` | 15/15，含原生窗格拖放、主机目录命令补齐分组、两次确认输入相等和返焦。 |
| `plugins/ssh/test/files-panel.test.tsx` | 5/5。 |
| `plugins/ssh/test/ssh-panels.test.tsx` | 8/8。 |
| `plugins/homecli/test/workbench-motion.test.tsx` | 49/49，包含真实状态点的计算样式断言。 |

逐文件串行执行 `/tmp/huhu-seven-run 12 pnpm exec vitest run <file>`。`git diff --check e2932a7b..HEAD` 通过。部分既有用例在 JSDOM 输出 React `act` 或 `<search>` 提示，独立导入重试用例补齐了异步结算，未新增该提示。

## Lead 整合与真实宿主验证

- Lead 在 `22a860c7` 整合三域，随后在 `1f8305bf` 整合状态点与机器对话框两侧断点用例，并在 `3047d0ae` 整合 SSH 导入收尾。三域此前的作者扫描为 14 条 CSS、4 条 TSX，整合后的同范围日志无诊断。这两份日志均早于 SSH 导入收尾。 [原作者扫描](../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ui08-rail-scan.log) · [整合扫描](../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ui08-adopted.log)
- 真实 Linux Electron 已观测 HomeCLI `mo10` 四个终端标签切换保留原实例和会话（4.2 秒）、SSH `P05` 抽屉高度、菜单回焦与独立文件页签（5.6 秒）、Safe `UX11` 保存保留搜索、清除计时与四个主题的普通终端（7.3 秒）。[整合日志](../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ui06-adopted.log)
- `1f8305bf` 的真实 Linux Electron 机器管理 `hc01 A14` 通过（4.6 秒）。覆盖 `440px` 和 `441px` 两侧标题与正文的真实计算内边距及原入口的完整 SSH 目标、原因、键盘重试和行刷新。[A14 日志](../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/task-editor-ref.log)
- `3047d0ae` 的真实 Linux Electron SSH 导入组 3/3 通过（22.1 秒）。八格式写入和重开目录 12.0 秒，取消、过期、冲突、返焦和相同主机身份补齐分组 6.3 秒，既有 OpenSSH 同步 2.9 秒。[导入日志](../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ssh-import-menu.log)
- 公开 Host 接线待完成。随后由 Lead 运行 `pnpm e2e tests/e2e/ssh/import.spec.ts -g 'SSH Web 入口'`，核对已保存主机和分组可读、两个导入入口均隐藏。系统强制色、系统读屏、全仓检查及最终候选制品构建属于 Lead 验收，本 worker 未运行。
