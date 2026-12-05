# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system
- terminal_address — t2c4
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c4/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c4/report01.md
- 业务票据 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/tasks/04-shell-and-navigation.md
- 执行结果 — done

## 成果与运行指针

- 分支 `t3/shell` 已提交 `7b987308f08fd3d0a09ade95a04184df530acce9`，工作树干净。提交主题为「feat(ui): 统一工作台移动导航与命令面板」，末行是 `Refs: Issue #22 票 04`。
- 产品文件为 `packages/ui/src/components/SlideDrawer.tsx`、`packages/workbench/src/shell/{AppShell.tsx,WindowTitleBar.tsx,shell.css}` 和 `packages/workbench/src/command-palette/{CommandPalette.tsx,palette-model.ts}`。单测扩充 `slide-drawer.test.tsx`、`app-shell-motion.test.tsx`、`command-palette-search.test.tsx`。新增 `tests/e2e/workflows/t3-ui-04-shell.spec.ts`，同步更新 `tests/e2e/shell.spec.ts` 和 `tests/e2e/workflows/workbench-baseline.spec.ts` 的受影响入口。
- 按用户确认的原型 `8654faf4da7942cb7e9cb9002a81129a46814f442af84968c0ac545563280877` 落位。外壳边线和命令行参照固定的 T3 Code 源码，业务交互复用 Huhu 的 AppShell、SlideDrawer 和 CommandPalette。Modern Web Guidance 用于核对原生模态、遮罩关闭的浏览器回退、容器尺寸和输入法处理。[T3 Code 固定提交](https://github.com/pingdotgg/t3code/commit/5c9b36d97d1b41777f054ab7707557b455fa5771) · [页面容器](https://github.com/pingdotgg/t3code/blob/5c9b36d97d1b41777f054ab7707557b455fa5771/apps/web/src/components/WorkspacePageContainer.tsx#L5-L25) · [命令行与快捷键](https://github.com/pingdotgg/t3code/blob/5c9b36d97d1b41777f054ab7707557b455fa5771/apps/web/src/components/ui/command.tsx#L241-L283)

### 验收条件对应位置

1. `AppShell.tsx:448` 与 `AppShell.tsx:520` 让工作台功能和设置分类共用移动左抽屉。设置分类沿用贡献数组与选中状态。宽度判据为 <820 CSS px，跨断点释放旧模态并恢复可用入口焦点。`SlideDrawer.tsx:71` 用原生模态阻止背景交互，将当前项聚焦并滚入视口，处理 Tab 边界、遮罩、Esc、关闭按钮及减少动态。移动选择关闭后回到入口。经 Lead 确认，桌面保留工作台导览入口，选择模块后聚焦目的地标签。
2. `shell.css:623` 按可用宽度下发 24／20／12px 页边距，桌面功能栏使用 56px 共享槽位，功能图形和顺序由注册表提供。`WindowTitleBar.tsx:55` 消费共享工具尺寸，沿用原生窗控覆盖区与拖动区。标题栏继续用静态 BrandMark，首页欢迎区的静态图由 06 接入。
3. `CommandPalette.tsx:74` 记录打开入口，Esc 恢复该入口。结果行使用固定图槽、可缩短的名称和对齐的 Enter 提示。方向键、输入法保护、空结果提示和现有模块／宿主搜索目的地继续可用。`shell.css:1204` 落位结果行与滚动区域。自动化补上实际入口归焦及窄屏下的回归路径。
4. `shell.css:3` 将插件说明卡和详情字阶切到共享规则，并恢复说明卡可见。来源分段的外部包围样式交付给 06 的 Segmented，来源计数、选中值和筛选重置由现有插件逻辑继续持有。05 可从 `@huhu/ui` 使用 `useNarrowNavigation()` 和 `SlideDrawer` 的 `variant="navigation"`，并传入 `open`、`onClose`、`initialFocusRef`、`returnFocusRef`，必要时用 `onClosed` 交接关后动作。桌面切换时移除移动抽屉并清除开关状态。四路实物联验待 05 接入。

### 已运行的验证

下列测试逐文件领取共享锁 `/home/wta/projects/huhu/temp/dev/verify.lock`，同一时刻仅运行一项验证。

| 命令 | 结果 |
| --- | --- |
| `pnpm exec vitest run packages/ui/test/slide-drawer.test.tsx` | 13 个用例通过 |
| `pnpm exec vitest run packages/workbench/test/app-shell-motion.test.tsx` | 20 个用例通过 |
| `pnpm exec vitest run packages/workbench/test/command-palette-search.test.tsx` | 11 个用例通过 |
| `pnpm --filter @huhu/ui typecheck` | 通过 |
| `pnpm --filter @huhu/workbench typecheck` | 失败，该检出缺少 Cordis 与 Cosmokit 的 `lib/types/index.d.ts`，TypeScript 进入 `vendor/` 源码分支。使用同一 tsconfig 和依赖，将本票五个生产 TS 文件的读取内容切换为基线 `28868215` 做诊断对照。两份结果各 105 条，新增 0 条，减少 0 条。集成时由 Lead 按仓库流程准备 vendor 类型声明后复跑。 |
| 改动文件的 `pnpm exec oxfmt`、`pnpm exec oxlint -c oxlint.json` 和 `git diff --check` | 通过 |

## 未运行的验证

- Lead 在集成候选运行 `tests/e2e/workflows/t3-ui-04-shell.spec.ts` 的「T3 工作台及设置左抽屉 819／820、归焦与减少动态」和「T3 命令面板图槽、输入法与焦点恢复」。前一例覆盖 320／390／819／820px、共享页边距、真实背景惰性、遮罩、Tab 和跨断点，后一例覆盖结果列几何、按键、空结果与归焦。
- Lead 回归 `tests/e2e/workflows/workbench-baseline.spec.ts` 的「F22 顶栏搜索支持非模态键盘导航、输入法保护与焦点恢复」，以及 `tests/e2e/shell.spec.ts` 的窄窗保险箱和 Notes 编辑态 Mod+K 用例。
- Electron 实包的原生窗控、四路抽屉联验、视觉并排对照与 A08 性能轨迹待 Lead 执行。当前未运行构建、打包、全仓类型检查、全仓 lint、全量套件和视觉取证。

## 阻碍与接续

- Lead 已将插件来源 Segmented 和首页静态 BrandMark 两项登记给 06，并约定 04 与 06 同批集成。插件来源替换删除了 `.shell-plugin-origin-tabs > button.active`、`.shell-plugin-origin-tabs small` 和自定义按钮几何。06 继续使用 `.shell-plugin-origin-tabs` 作为分段容器类。首页使用已有 `packages/workbench/src/shell/BrandMark.tsx`。
- 外壳清理删除了 700px 设置绝对定位浮侧栏、相关旧窄屏宽度覆盖和 520px 设置图标折叠规则，合并了功能栏、页边距和命令结果样式的重复几何，去掉无调用方的 `.shell-drawer-head`。02 的两块外观和密度覆盖仍由原写者清理。
- 01 的共享尺寸与 05 的模块调用在集成候选联验。SlideDrawer 的现有通配导出已包含新入口，两处 UI 入口文件由 02 持有。

## Lead 验收

- 2026-12-05 Lead 审阅 `7b987308` 通过，manifest 记 `done`。业务验收见 [evidences/04-shell-and-navigation.md](../../../../dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/evidences/04-shell-and-navigation.md)。
- Lead 已在 `t3/shell` 合入已验收的 01（`f499c113`），并复制 vendor 类型产物，`@huhu/workbench` 单包类型检查可直接运行。
- 后续：同终端接 task02 = 票 05。
