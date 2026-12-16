# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl
- terminal_address — t1g1
- task — task01.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\t1g1\task01.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\t1g1\report01.md
- 业务验收报告 — `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/evidences/01-surface.md`（由 Lead 创建并验收）
- 执行结果 — done（本次派发写入范围已完成，待 Lead 串行验证和业务验收）

## 成果与运行指针

工作目录为 `D:\Document\code\huhu`，基线为 `main@93ad02760`。已用 `hc get t1g1`、本地 `HC_TERMINAL_ID`、topic 和 manifest 复核 codex-impl-a 及 active 指针。改动保留在共享工作树，未提交，未改清单。新增的 `packages/ui/src/vault-time.ts` 和 `packages/ui/src/components/Disclosure.tsx` 仍为未跟踪文件，Lead 提交时一并纳入。

### 改动文件

- 字阶与文字角色涉及 `packages/ui/src/styles/{tokens,base,vendor-overrides}.css`、`styles/components/{core,small-etc,settings,record-card,metric-button,collapsible-header,content-controls,change-etc,data,feedback,file-tree,master-detail,mini-etc,review,status-tree,storage-etc,swipe-categories,swipe-row,tw,vault-resource-etc,view-etc}.css` 和 `packages/ui/src/components/file-tree-presentation.ts`。默认页面、面板、分组、正文、列表、辅助、等宽依次为 15/13/12/13/12/11/12px。正文在实际 body 上设 12px 下限，编辑器、阅读内容和终端独立。沿用现有主题与层入口。`scripts/css-duplicates-baseline.json` 仅移除 8 条旧记录，未添加例外。
- 时刻处理涉及 `packages/ui/src/vault-time.ts`、`packages/ui/src/components/{DateFields,ScheduleSummary}.tsx`、`packages/ui/src/components/host-ui.ts`、`packages/workbench/src/{PlanPreviewSave,settings/WorkbenchTimeZone}.tsx`。摘要只显示一次，编辑态带年，去掉日常界面的区名和偏移。无有效区保留草稿并限制编辑，跳时拒绝、重复时刻选较早或较晚，纯日期和设置页区名不变。沿用已有 date-time-zone 查询失效路径。计划预览区和有效库区不一致时，要求重新预览再保存，原请求核对仍可用。
- 抽屉涉及 `packages/ui/src/components/SlideDrawer.tsx` 与 `packages/ui/src/styles/components/overlays.css`。桌面以壳层带 data-platform 的标题栏下缘为准，未测得高度时取标题栏自身的 --shell-window-height 或 40px。监听标题栏、窗口及可视视口变化，Web 只保留安全区和可视视口。右侧抽屉靠右下，位移 20px，沿用原生模态、关闭和减弱动效流程。
- 披露涉及 `packages/ui/src/components/{Disclosure,Dialog}.tsx`、`packages/ui/src/styles/components/btn.css` 与导出入口 `packages/ui/src/{controls,index}.ts`。复用 Button、Badge、Lucide ChevronRight 和 controlMotion.chevron，按钮关联常驻面板。FormDialog 高级字段遇到首个原生校验错误自动展开并聚焦。其余模块仍使用 DisclosureSummary 和部分 hu-form-advanced > summary 样式，待最后一处迁出后再删除。
- 更新 `packages/ui/test/{date-fields,shared-layout,slide-drawer}.test.tsx` 和 `packages/ui/test/theme.test.ts`。工作台 appearance-density 断言针对字号设置值，未改动。

### 下游可用 API

`@huhu/ui` 导出以下时间工具。列表按库区当前年自动省略年份，编辑与授权边界用 includeYear，精确追踪可启用 seconds。字符串应为带 Z 或偏移的 ISO 绝对时刻。数值和 now 均用 Unix 毫秒。无值返回“未设置”，无有效区或时刻不确定返回“时间暂不可用”。纯日期仍走日历控件。

```ts
interface VaultInstantOptions { includeYear?: boolean; seconds?: boolean; now?: number }
function formatVaultInstant(value: string | number | Date | null | undefined, zone: string | null | undefined, options?: VaultInstantOptions): string
function isValidVaultTimeZone(zone: string | null | undefined): zone is string
```

`@huhu/ui` 和 `@huhu/ui/controls` 都导出 Disclosure 与 DisclosureProps。受控模式由父级按 onOpenChange 更新 open，异步业务错误可由父级显式展开。triggerRef 可用于回焦。label 传入有可读文字的非交互内容。

```tsx
interface DisclosureProps {
  label: ReactNode
  children: ReactNode
  count?: number
  defaultOpen?: boolean
  open?: boolean
  onOpenChange?(open: boolean): void
  triggerRef?: Ref<HTMLButtonElement>
  "data-testid"?: string
}
```

### 本次核对与未运行项

已完成 Modern Web Guidance 检索与取阅。静态阅读了调用方、标题栏宿主标记、已有查询失效路径、日期消歧、共享样式入口与作者规则，并用 git diff、git status、rg 核对改动、导出和断言。没有测试或截图附件。

**未运行** 单测、E2E、类型检查、lint、CSS 和 UI 作者守护、构建、打包、视觉对比及实机验证。按本波次派发约定，以下交给 Lead 在资源允许时逐文件串行运行。

```powershell
pnpm exec vitest run packages/ui/test/theme.test.ts
pnpm exec vitest run packages/ui/test/date-fields.test.tsx
pnpm exec vitest run packages/ui/test/shared-layout.test.tsx
pnpm exec vitest run packages/ui/test/dialog-motion.test.tsx
pnpm exec vitest run packages/ui/test/slide-drawer.test.tsx
pnpm exec vitest run packages/workbench/test/appearance-density.test.tsx
pnpm exec vitest run plugins/automations/test/motion-adoption.test.tsx
```

## 阻碍与接续

本次写入范围内无阻碍。完整业务验收还有以下跨范围工作。

- 本次派发未授权修改首页、壳层、各插件、领域说明与导航或 tests/e2e。请 Lead 分配对应改动。特别是 `plugins/notes/src/ui/KnowledgeLifecycle.tsx` 的 TimeQueryField 目前未传 timeZone，instant 编辑会禁用，应接入 `useWorkbenchTimeZone().zone`。插件自行拼接的排期规则、时间和剩余披露按审计表继续迁移。全局设置页保留区名。
- `tests/e2e/workflows/window-chrome-select.spec.ts` 现有两个 P01 用例，尚无“计划抽屉与系统窗控分离”。由获授权者补入后，Lead 在独立桌面执行 `pnpm e2e tests/e2e/workflows/window-chrome-select.spec.ts -g '计划抽屉与系统窗控分离'`。用实际窗控、标题栏、关闭按钮与首项矩形及 elementFromPoint 验证，检查 Esc 回焦、全屏、缩放、软键盘和 Web。jsdom 尺寸模拟不覆盖真实命中。
- 四主题浅深、12/14/18、三密度、1366×850 与 390×844、200% 缩放、键盘、减少动效及定位 API 回退均待 Lead 核验。当前无通过结论。

## Lead 验收

- 验收结论：本派发授权范围内工作已完成，Lead 正在串行运行其 4 份核心 UI 定向单测并继续派发下游波次（`t1g1` 推进至 `task02.md` 票 08）。
- 复核内容：核对 `packages/ui/src/{vault-time.ts,components/Disclosure.tsx,components/SlideDrawer.tsx,components/Dialog.tsx,components/DateFields.tsx,components/ScheduleSummary.tsx,styles/tokens.css}` 与 `packages/workbench/src/{PlanPreviewSave.tsx,settings/WorkbenchTimeZone.tsx}`；`KnowledgeLifecycle.tsx` 传入 `useWorkbenchTimeZone().zone` 已记入票 19 交接。
