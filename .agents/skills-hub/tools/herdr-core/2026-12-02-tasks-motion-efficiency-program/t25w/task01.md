# Task 01：mo01 — 工作台外壳转场、抽屉、搜索与 packages/ui 核心原语

## 任务身份与工作区
- **共享根**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program`
- **终端地址**：`t25w`（`claude-mo-shell`）
- **派发单**：`task01.md`
- **回执路径**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25w/report01.md`
- **代码工作目录**：`/home/wta/projects/huhu/.agents/dev/worktree/wave-motion`（分支 `feat/wave-motion`）
- **关联业务票**：`.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/tasks/01-shell.md`
- **关联验收报告（只读参考，勿直接编辑，由 Lead 验收后写入）**：`.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/evidences/01-shell.md`

## 强制前置步骤（不可跳过）
1. 阅读并执行 `.agents/skills/zh-modern-web-guidance/SKILL.md`：使用 `pnpx modern-web-guidance@latest search` 与 `retrieve` 检查本票涉及的 Web 平台能力（如 Web Animations / view transition / modal dialog / inert / combobox / reduced motion / focus management），遵循回退策略（Electron 捆绑 Chromium 152，独立 Web 按 Baseline Widely available），并在 `report01.md` 末尾包含 `### Modern Web Guidance` 章节。
2. 阅读权威规格、设计与已确认原型 v2：
   - `.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/spec.md`（重点 03、04、06、08、全工作台适用规则、一致性与验收）
   - `.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/design.md`
   - `.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/prototype-review.md`
   - `.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/tasks/01-shell.md`
   - `.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/prototype/workbench.js`、`workbench.css`、`index.html`
   - `.agents/dev/archive/changes/implemented/process_2026-12-02-tasks-motion-efficiency-program/decisions.md`（重点 B1、B5、Q1、Q3）
   - `.agents/dev/notes/context/design-system.md`

## 目标与要求
交付 **mo01（工作台导航、图标与搜索）** 以及供 `mo08–10` 和 `tasks-nexttodo` 复用的 **`packages/ui` 核心原语**：

1. **`packages/ui` 共享原语**（修改 `packages/ui/src/styles/tokens.css`、`packages/ui/src/components/motion.tsx`、`packages/ui/src/styles/components/overlays.css`、`packages/ui/src/index.ts` 等，注意**不要**创建/修改 `SortableList`、`StepFlow`、`CollapsibleHeader`，它们由并行分支 `wave-motion-b` 负责）：
   - 在 `tokens.css` 补充 `--motion-peer: 200ms;`（以及 `MOTION_TOKENS.peer = 200`）。
   - 导出 **`CrossfadeSwitch`**（或通用同级/缩放切换原语，支持 `mode?: "peer" | "zoom" | "instant"` 与可选 `origin?: { x: number; y: number } | null`）：
     - `peer` 模式（03）：正常动效下，新旧两层在同一 **200ms** 区间同时淡入、淡出（linear），离场层立即设 `inert` 与 `aria-hidden="true"` 退出命中及 Tab 顺序；动画结束后清理离场层；连续快速切换时立即取消旧过渡并以最后一次意图为准；
     - `zoom` 模式（04）：以传入的触发按钮实际中心相对于内容区坐标为 `transform-origin`，按 `--motion-move`（220ms，`--ease-out`）从微缩放淡入展开填满工作区；无合法来源坐标时自动回退到 `peer` 同级切换；
     - 严格遵守 `B5`：图标展开与同级切换立即开始，不等待懒加载代码；
     - 系统减少动效（`useMotionPolicy().reduced`）或播放途中偏好切换为 reduced 时，立刻结束动画并直达终态。
   - 导出 **`SlideDrawer`**（06，供外壳左侧工作台导航、以及后续 SSH 侧栏抽屉与通知中心右侧复用）：
     - 支持 `side?: "left" | "right"`（默认 `"left"`）、`open`、`onClose`、`title`、`description`、`initialFocusRef`、`returnFocusRef`、`busy`、`className`、`testId`；
     - 基于原生 `<dialog>` 或既有模态机制，带背景遮罩、背景惰性、焦点陷阱、点遮罩/关闭按钮/Esc 关闭并恢复原触发器焦点；
     - 正常动效从对应边缘滑入（`--motion-enter` 180ms `--ease-out`）与滑出（`--motion-exit` 144ms `--ease-in-out`），减少动效直接终态；
     - 同屏互斥支持（由调用方或共享协调保证通知抽屉与导航抽屉不同时打开）。

2. **工作台外壳 03 交叉渐变 & 04 图标展开**（`packages/workbench/src/shell/AppShell.tsx`、`packages/workbench/src/state/ui-store.ts` 及外壳 CSS）：
   - 顶部 `TabStrip` 切换已打开功能模块使用 `peer`（200ms 双层交叉渐变），标题栏与标签稳定；
   - 左侧功能图标栏（`rail`）点击或键盘激活打开模块时，读取实际按钮 `getBoundingClientRect()` 中心坐标触发 `zoom` 图标展开；来自快捷命令/深链/无来源时走 `peer` 同级切换；
   - 保留现有 `Notes` 编辑器留存、退出守卫（`registerModuleLeaveGuard`）、焦点模式、原生窗控及模块错误边界；确保离场视图不截留键盘焦点，连续切三次后只有最终目标可见且焦点可达。

3. **工作台外壳 06 侧边导航抽屉**（`packages/workbench/src/shell/WindowTitleBar.tsx`、`AppShell.tsx`、`AppMenuButton.tsx`）：
   - 顶栏左上角提供工作台导航按钮，打开左侧 `SlideDrawer`：列出全部可访问模块（标记当前 `aria-current="page"`）、点击目的地收起抽屉并将焦点移交目标模块；
   - 在抽屉底部预留「工作台导览」入口（通过可选回调 `onOpenTour` 暴露，便于 `mo06` 直接接入，未提供回调或先提供基础钩子不报错）；
   - 保持桌面原生 `appMenu` 独立通过既有宿主接口工作；独立 Web 入口无任何桌面依赖也可完整使用抽屉。

4. **工作台外壳 08 原位向左展开搜索**（`packages/workbench/src/shell/WindowTitleBar.tsx`、`packages/workbench/src/command-palette/CommandPalette.tsx` 及样式）：
   - 顶栏右侧初始为放大镜按钮，点击或按 `Mod+K` 时在原位向左展开为搜索框并自动聚焦输入（不遮住原生窗控，窗口缩窄时自适应宽度不溢出）；
   - 完整复用现有 `CommandPalette` 的查询、分组、最近记录、`LatestOnly` 异步竞态保护（旧查询与旧 Vault 响应均不能改写新查询）、中文输入法（IME `isComposing` / `keyCode === 229`）回车与 Esc 保护、编辑器快捷键保护、↑↓ 与 Enter 打开对应对象、Esc 收起返回放大镜并恢复焦点；
   - 点击外部或失焦时干净收起且清理临时高亮状态；旧的全屏居中命令面板弹窗入口直接替换为顶栏展开搜索（未发布阶段不做双份兼容）。

5. **测试与 E2E spec**：
   - 编写并运行定向单测（覆盖 `CrossfadeSwitch` 快速切换与 reduced-motion、`SlideDrawer` 焦点恢复与 Esc/遮罩、外壳 03/04 导航来源判定、08 搜索展开/IME/竞态/聚焦恢复），每次只运行一个测试文件；
   - 更新/补充 `tests/e2e/shell.spec.ts` 与 `tests/e2e/workflows/web-share.spec.ts` 中覆盖 03/04/06/08 及 Notes 编辑态 `Mod+K` 的场景（**只写不跑 E2E**）。

## 硬性约束
- 仅修改 `packages/ui`（核心动效/抽屉原语）、`packages/workbench`（shell、command-palette、ui-store 及对应测试）和上述 E2E spec；不要碰 `packages/workbench/src/home/*`、`plugins/mail/*`、`plugins/notes/*`、`plugins/tasks/*`；不要修改 `.agents/dev/changes/` 下的业务报告。
- **验证命令必须使用共享锁且每次只跑 1 个测试文件**：
  ```bash
  flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <单个测试文件路径>
  ```
  不得运行全仓 typecheck、全量单测、全仓 lint、knip、构建、打包或 Playwright E2E。单包类型检查如需要，用 `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm --filter @huhu/ui typecheck`（每次仅一个包）。
- 完成后在 `feat/wave-motion` 分支提交一个干净的 commit。
- 绝不再自行派发子 Agent。

## 交付与回执格式
完成后先在同一目录写临时稿再原子发布到：
`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25w/report01.md`
回执中须包含：
1. 任务身份核对（共享根、地址 `t25w`、`task01.md`、工作目录、分支与最终 commit SHA）
2. 执行状态（`done` 或 `blocked`）
3. 导出的 `packages/ui` 原语清单与精确 TypeScript 签名（供后续 `mo02/03/06/08–10` 与 `nx04–06` 调用）
4. 已运行的定向单测清单与通过结果
5. 未运行的验证项清单（含 E2E spec 路径与用例名）
6. `### Modern Web Guidance` 章节（按技能第 4 步格式）
