# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment
- terminal_address — t2rn
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment/t2rn/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment/t2rn/report01.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/changes/2026-12-12-workbench-ui-ux/evidences/01-controls.md
- 执行结果 — done

## 成果与运行指针

工作目录为 `/home/wta/projects/huhu/.agents/dev/worktree/alignment-ui`，分支为 `alignment/ui`，开工基线为 `429675fd3cbb01436078e01055377609d304f8d3`。本次交付保存在共享工作目录，未暂存、提交或推送。请一并收取新文件 `packages/ui/src/themes/surfaces.ts`。同目录中提交图、文件比较、公共导出和其他并行改动不属于本回执。

- `packages/ui/src/themes/` 下的四个主题、`schema.ts`、`generate.ts` 和 `surfaces.ts` 定义四主题浅暗八套颜色、功能栏、主按钮、选中与交互状态。复用现有主题扩展和生成逻辑。
- `packages/ui/src/styles/` 下的 `base.css`、`tokens.css` 及 `components/` 下的 btn、content-controls、core、icon-etc、overlays、settings、storage-etc、tabs、toggle、view-etc 样式统一控件尺寸、焦点、热区和动效。14px 默认档普通、图标、微型操作目标分别为 30、28、24px，字段为 32px。触摸密度与粗指针使用 44px 下限，日历七列不足时可独立滚动。
- `packages/ui/src/components/` 下的 `controls.tsx`、`ContentButton.tsx`、`AnchoredPopover.tsx`、`ContextMenu.tsx`、`Dialog.tsx` 处理实宽分段、主题卡、锚点翻转、跨门户子菜单、逐层 Esc、焦点归还和减动。沿用当前公共入口，无需新增导出。
- `packages/workbench/src/settings/AppearancePage.tsx` 和 `appearance.css` 落地四张局部主题预览、明暗跟随、窄栏重排、恢复默认及撤销、查看工作台。导航宽度沿用产品设置的 176–300px，保留已有保存、权限及失败回退路径。
- 单测改动在 `packages/ui/test/` 的 theme、anchored-popover、dialog-motion 及 `packages/workbench/test/` 的 appearance-density、system-delete-dialog。E2E 改动在 `tests/e2e/workflows/` 的 t3-ui-01-controls、t3-ui-02-appearance、ux-overlays、ux-motion-foundation、workbench-baseline。覆盖配色和对比度、系统切换、三档密度、按压及九点命中、键盘切换和减动、翻转方向、搜索弹窗内二级菜单与焦点恢复。

已用 `hc server status`、`hc get t2rn`、`git rev-parse HEAD`、`git status --short` 核对环境与基线，用 `rg`、`sed`、`git diff` 对照原实现、现有断言、票据及确认版 P7 源文件复读差异。在 /tmp 下完成 Modern Web Guidance 的 search 和 retrieve，按项目记录的 Electron 44.9.1 / Chromium 152 与 Web Baseline 核对实现。观察从本终端交回，无测试日志、截图或验收原件。未修改 P7、业务票据、证据或外壳文件。

### 未运行的验证与 Lead 执行顺序

Lead 独占验证名额。本次未运行生成、单测、E2E、类型检查、lint、构建、打包、服务器或视觉取证。以下均待执行，未判定通过。请按项目资源门槛串行调度。

先在集成工作目录运行 `pnpm gen:themes`，接收 `packages/ui/src/styles/themes.generated.css` 等生成结果。当前检出的生成文件尚未同步，缺少新令牌，生成前不宜进行界面验收或主题漂移检查。

定向单测每次只运行一个文件。

```sh
pnpm exec vitest run packages/ui/test/theme.test.ts
pnpm exec vitest run packages/ui/test/anchored-popover.test.tsx
pnpm exec vitest run packages/ui/test/dialog-motion.test.tsx
pnpm exec vitest run packages/workbench/test/appearance-density.test.tsx
pnpm exec vitest run packages/workbench/test/system-delete-dialog.test.tsx
pnpm exec vitest run packages/ui/test/control-feedback.test.tsx
pnpm exec vitest run packages/ui/test/native-author-controls.test.tsx
pnpm exec vitest run packages/ui/test/shared-layout.test.tsx
pnpm exec vitest run packages/ui/test/motion-tokens.test.ts
pnpm exec vitest run packages/ui/test/date-fields.test.tsx
```

定向 E2E 涵盖 T3 控件及外观、P7 操作分档和系统明暗、UX03 翻转归焦、UX02 减动、U1 浮层、UX17 重排和 UI09 两端焦点、粗指针及日历命中。

```sh
pnpm e2e tests/e2e/workflows/t3-ui-01-controls.spec.ts
pnpm e2e tests/e2e/workflows/t3-ui-02-appearance.spec.ts
pnpm e2e tests/e2e/workflows/ux-overlays.spec.ts -g 'UX03 Electron 标签菜单'
pnpm e2e tests/e2e/workflows/ux-motion-foundation.spec.ts -g 'UX02 (桌面|公开 Web)'
pnpm e2e tests/e2e/workflows/workbench-baseline.spec.ts -g 'U1 Inbox|UX17 外观'
pnpm e2e tests/e2e/workflows/ui09-focus-token.spec.ts
pnpm e2e tests/e2e/workflows/ui09-touch-targets.spec.ts
pnpm e2e tests/e2e/workflows/ui09-calendar-targets.spec.ts
```

请在桌面与公开 Web 按同视口、字号和密度对照 P7 的 settings、theme-claude-dark、density-touch。逐项核对八套明暗下实际功能栏、预览卡、主按钮与加号，检查窄窗长文、搜索弹窗内二级菜单和危险项、连续 Esc、提交与取消、两种减动偏好切换。二级菜单已补单测，仍需真实宿主验收。

## 阻碍与接续

本次派发无阻碍。Lead 需先生成主题。U02 接手外壳时，请在 `packages/workbench/src/shell/shell.css` 清理原 `.shell-theme-mini*` 以及原 `.shell-appearance`、`.shell-theme-options` 和 30rem、64rem 对应旧断点。外观页已自行提供容器及四列、两列布局。功能栏可使用 `--rail-base`、`--rail-over`、`--rail-active`、`--rail-dot`、`--rail-w`、`--rail-hit`、`--rail-icon`，主操作使用 `--accent-strong` 和 `--accent-fg`。提交图和文件比较请合并对应派发另验。

## Lead 验收

已回读主题源、公共控件与外观范围并保留生成前差异。[U01](../../../../dev/changes/2026-12-12-workbench-ui-ux/evidences/01-controls.md) 的生成、单测和产品视觉检查由 Lead 继续。U02 依定义接入外壳。
