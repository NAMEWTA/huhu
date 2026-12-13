# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment
- terminal_address — t2rn
- task — task02.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment/t2rn/task02.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment/t2rn/report02.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/changes/2026-12-12-workbench-ui-ux/evidences/02-shell.md
- 执行结果 — done

## 成果与运行指针

工作目录为 `/home/wta/projects/huhu/.agents/dev/worktree/alignment-ui`，分支为 `alignment/ui`。开工基线为 `429675fd3cbb01436078e01055377609d304f8d3`。交回时共享检出 HEAD 为 `c0a57c74f6df9d0e6725184eaa427a0740717b3a`，已读到生成的主题变量。本次 U02 的 28 个已跟踪文件改动和 2 个新文件仍在工作目录，未暂存、提交或推送。请单独收取新文件 `packages/workbench/src/shell/ModuleRail.tsx` 与 `tests/e2e/workflows/u02-shell.spec.ts`。其他并行改动不在本回执范围内。

### 实施范围

- `packages/workbench/src/launch/{LaunchPage.tsx,launch.css}` 采用双栏启动卡和小窗单栏。保留真实打开、示例、新建、导入、导览和只读恢复。最近列表同时展示名称与可换行路径，选择器和打开流程共用防重入保护。
- `packages/workbench/src/shell/{AppShell,ModuleRail,AppMenuButton,WindowTitleBar,BrandMark,VaultMenu,ShellBars}.tsx`、`shell.css`、`destination-focus.ts` 接入全高栏、宿主菜单和浏览器可用动作、分组独立滚动、键盘提示和主题联动。底片在布局后定位，近距同组移动，远距或跨组就地出现，减少动效时直接定位。未读点取已启动且有权限的邮件账号摘要，摘要不全不推断数量。桌面单行就绪时工具独占末列。多行、专注、无标签、异常及触控保留单独位置行。窄窗工具移到底部，手机用当前页按钮展开同一组标签。
- `packages/ui/src/components/SlideDrawer.tsx`、`packages/workbench/src/plugins/plugin-center.css` 与外壳统一到 `(max-width: 820px)`。保留桌面最小宽度、分隔条已调宽度和模块主从内容自己的判断。F6 在无常驻栏时可回工作台导航。抽屉释放模态层后再检查离场。
- `packages/workbench/src/shell/QuickCapture.tsx` 与 `packages/workbench-app/src/workbench.tsx` 接入同一份快捷动作与捕获草稿。按引擎、资料库只读状态、插件贡献、能力和实际命令筛选，阻止失效动作或重复打开模态层。快捷键和按钮共享保存、失败、取消与归焦。账本的记录请求在离场检查通过后发出。资料库名称与写入判断共用查询缓存。
- 单测位于 `packages/workbench/test/{app-shell-motion,plugin-center,system-motion,tour-entries}.test.tsx` 和 `packages/workbench-app/test/workbench-plugin-filter.test.tsx`。新增或调整启动防重、只读重试、未读点、底片、减少动效、启停、重连及换库条件。改动的 10 份工作流 spec 见下方命令。新增用例覆盖几何、菜单、系统明暗、短窗分组和 1280→390 至 300、320、768、819、820、821 双向变化后的节点身份、焦点和横向溢出。

### 实际执行与观察

通过 `hostname`、`HC_TERMINAL_ID`、`hc server status`、`hc get t2rn`、`pwd`、`git branch --show-current` 和 `git rev-parse HEAD` 核对 wta-ubuntu 默认 Core 0.1.22（bf341a064d4a7cf3ad684180ce76bddb）、终端与工作目录。已读 topic、manifest、任务和业务票、Change 的 J01、J02、J17–J20、M03、M05、P7 源码及整合计划。按 zh-modern-web-guidance 在 /tmp 执行 `pnpx modern-web-guidance@latest search` 和 `retrieve`，取回导航抽屉、标签、提示、动效、布局、可访问性、性能等 19 项指南。通过 `rg`、`sed`、`git show`、`git diff` 和 `git status --short` 阅读原实现、断言、实际差异和新文件，使用 Python 文本编辑。观察由终端和本回执交回，未产生测试日志、截图或运行原件。未改 P7、插件、首页内容、MasterDetailPane、Web 独占入口、E2E helpers 或业务报告。

## 阻碍与接续

本次源码派发无阻碍。以下整合与验收尚未完成。

- **U03** 从 `@huhu/workbench` 使用 `useQuickActions()` 返回的只读数组，按给定顺序消费 `{ id, label, open(trigger?: HTMLElement) }`。动作依次为 `inbox.capture`、`tasks.new`、`notes.new`、`ledger.record`，缺项即不可用。仅在活动首页、非编辑、非专注且有可用项时放加号。收起菜单释放模态层后传加号按钮给 `open`。桌面放首页滚动区外，窄屏可用 `createPortal` 投至外壳唯一的 `[data-quick-dock]`。标题栏「新建」仍只导航至知识库。不要再挂捕获表单。
- **U04、U05、U06、U07** 当前笔记插件未登记 `notes.new`，此项会隐藏。请 U04 以 `plugin: "notes"` 注册该命令，经离场检查进入 Notes 并打开现有 NewNoteDialog，保留取消和原焦点。任务和账本已有命令，捕获由外壳承接。各表单的取消、成功单写及返回加号由对应票与 U17 联验。
- **U16 与插件负责人** 共享导航调用 `useNarrowNavigation()`，819、820 显示抽屉，821 恢复常驻，≤560 通过 `[data-phone-tabs]` 展开页签。Web 保留退出路径，不暴露桌面目录能力。请同步 `plugins/homecli/test/workbench-motion.test.tsx` 和 `plugins/ssh/test/{host-sidebar,workbench-motion}.test.tsx` 中旧媒体查询模拟。核对 `plugins/versioning/src/ui/versioning.css:350` 与 VersioningModule 的导航换行是否需同含 820。模块内内容断点独立。桌面窗控范围外的 `tests/e2e/window-chrome.spec.ts:198–211` 仍比较旧 `--sidebar`，请结合宿主覆盖区与 P7 标题栏 `--chrome` 统一核对。
- **未运行的验证** 按派发单，Lead 独占验证名额。未执行单测、E2E、类型检查、构建、安装、项目检查、服务、截图、附件或真实资料库操作。尺寸和动画是实现目标，尚无实测结论。请 Lead 核对四主题明暗、默认与触控密度、大字号、冷启动与全关重开、桌面原生窗控和 Web 1280→390 布局预算。节点身份断言不能代替性能采样。真机键盘、旋转、安全区、回弹、缩放和系统返回均未运行。

建议 Lead 按资源门槛逐条串行选择以下命令。其余整合与全仓验收由 Lead 统一安排。

```sh
pnpm exec vitest run packages/ui/test/slide-drawer.test.tsx
pnpm exec vitest run packages/workbench/test/app-shell-motion.test.tsx
pnpm exec vitest run packages/workbench/test/tour-entries.test.tsx
pnpm exec vitest run packages/workbench/test/system-motion.test.tsx
pnpm exec vitest run packages/workbench/test/plugin-center.test.tsx
pnpm exec vitest run packages/workbench-app/test/workbench-plugin-filter.test.tsx
pnpm e2e tests/e2e/workflows/u02-shell.spec.ts
pnpm e2e tests/e2e/workflows/ux-shell-workbench.spec.ts -g 'UX04'
pnpm e2e tests/e2e/workflows/t3-ui-04-shell.spec.ts -g '工作台及设置左抽屉|命令面板'
pnpm e2e tests/e2e/workflows/h5-navigation.spec.ts -g '导航断点|HomeCLI 手机深链|手机主从与终端控制条'
pnpm e2e tests/e2e/workflows/t3-ui-05-workspaces.spec.ts
pnpm e2e tests/e2e/workflows/ui09-touch-targets.spec.ts -g '粗指针边缘命中'
pnpm e2e tests/e2e/workflows/ui09-contributions.spec.ts
pnpm e2e tests/e2e/workflows/ux-module-inputs.spec.ts
pnpm e2e tests/e2e/workflows/ux-matrix.spec.ts -g '820'
pnpm e2e tests/e2e/workflows/workbench-baseline.spec.ts -g 'F22|UX17'
pnpm e2e tests/e2e/workflows/ui09-native-ime.spec.ts
pnpm e2e tests/e2e/workflows/plugin-cold-start.spec.ts
pnpm e2e tests/e2e/workflows/web-host.spec.ts
pnpm e2e tests/e2e/workflows/window-chrome-select.spec.ts
pnpm e2e tests/e2e/window-chrome.spec.ts
pnpm e2e tests/e2e/shell.spec.ts -g '启动页|MO06'
```

## Lead 验收

已回读源码并记录 [U02](../../../../dev/changes/2026-12-12-workbench-ui-ux/evidences/02-shell.md)。六个文件通过，待集成和产品验收。
