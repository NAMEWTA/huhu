# A03 前置最小共享 UI 原语、清零过时 CSS 基线与迁出 git-history 验收报告

- **原票**：[03-shared-ui-primitives-and-css-baseline.md](../tasks/03-shared-ui-primitives-and-css-baseline.md)
- **分支与提交链**：
  - 实施分支 `feat/a03-shared-ui-primitives`（父分支 `feat/workbench-delivery-integration` 基线 `05cd30b9ebdb4fd11aa644b546be158f81107c6f`）：`9c14719d1981e93cc4c66a0ae7210668e8157e3a`（首版交付）→ 终提交 `49ddd7f7f3af22f555f505014f20da2c78e89ad8`（按独立审查关闭 S1/N1）
  - 整合双亲合并提交：`0169d534dabb672d5949a4e146a07b5797c412f2`（`parents = 793b1f9a1 49ddd7f7f`，验证树 `a836d6c308392acfdc4caf46e0255e11aa995449`）
- **实施与独立审查回执**：
  - 实施（`t1gn` / `gpt-6.3-astra` `xhigh`）：[report01.md](../../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1gn/report01.md) · [report02.md](../../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1gn/report02.md)
  - 独立审查（`t1gm` / `gpt-6.3-astra` `high`）：首审 [report01.md](../../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1gm/report01.md)（`REQUEST_CHANGES`：S1 边界规则漏拦 CJS `require` / TS 内联 `import()`；N1 无操作截断 `KeyValueGrid` 缺键盘 Tab 停靠）→ 复审 [report03.md](../../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1gm/report03.md)（**`APPROVE`**，S1/N1 全闭环；记录非阻塞 Minor N2 局部同名变量 `require` 边界）
- **平台与环境**：Windows 11 x64，Node `v24.21.0`，pnpm `12.10.1`，Vitest `3.2.7`，Oxlint `1.93.0`，空闲 RAM `34.1–34.4 GiB`。

## 交付与实测结果

1. **5 项共享 UI 原语（`@huhu/ui` 根入口单一导出，不挂 `@huhu/ui/controls`）**：
   - `<PasswordInput>`：原生 `<input>` 语义、自动填充、显隐切换与 `crypto.getRandomValues` 24 字符高熵生成（4/4 单测通过）。
   - `<ConfirmDialog>`：基于 `Dialog` 显式配置 `dismissOnBackdrop="click"`（遮罩内按外放配对校验 + Esc 精确回焦），同时保持普通 `Dialog` 原有遮罩按下关闭契约以保护 HomeCLI/SSH/Tasks 草稿弹窗（3/3 确认框 + 23/23 对话框 + 72/72 HomeCLI + 15/15 SSH + 91/91 Tasks + 12/12 删除对话框通过）。
   - `<ConflictResolver>`：字段级可视化对比、复制抢救、取消与持新版重提回调（2/2 单测通过）。
   - `<KeyValueGrid>`：支持截断、复制（复用 `CopyFeedbackButton`）、行内操作，并在无复制/操作按钮的截断行补充 `tabIndex={0}` 以支持键盘 Tab 展开完整值（3/3 单测通过）。
   - `<ShortcutKbd>`：跨平台渲染 `⌘`/`Ctrl` 与可读无障碍名称，不输出 `Mod+` 字面量（5/5 单测通过）。
   - 调用映射统计：全仓（排除 vendor）`@huhu/ui` 277 处、`@huhu/ui/controls` 83 处（交集 76 处），为后续 A15/A16 收敛提供依据。
2. **零兼容迁出共享纯逻辑并加固插件边界门禁**：
   - `packages/ui/src/git-history/read.ts` → `packages/contracts/src/git-history/read.ts`（`R100`，13 处消费者一次直替，零残留引用）。
   - 经 Lead 追加授权，同步将 `packages/ui/src/vault-time.ts` → `packages/contracts/src/vault-time.ts`（`R100`，61 处消费者一次直替，消除 `plugins/automations/src/shared` 对 `@huhu/ui` 的既有越界引用），补齐 `packages/contracts/test/vault-time.test.ts`（含 30/60 分钟 DST 回拨，3/3 通过）。
   - 新增 `scripts/lint-plugin-boundaries.mjs`（`huhu-plugin-boundaries/no-ui-dependency`）与 `oxlint.json` `no-restricted-imports` 联防，覆盖静态导入/转出、动态 `import()`、TS 导入赋值、CJS `require()` 及 TS `import("...").T` 内联类型；`scripts/check-lint-rules.mjs` 扩至 **91 项正负样例 + 单独移除规则反证全部通过**（独立审查另经 Oxlint LSP 内存探针核对 44 组样例）。
3. **清零 61 条过时 CSS 重复基线**：
   - `scripts/css-duplicates-baseline.json` 由 88 条收口至 **27 条活重复**（移除 31 条仅出现一次 + 30 条未命中项），保留 `vendor-overrides.css`、`.ok-root` 作用域、4 套既有主题 token 与七层 `@layer` 首行声明。
   - Lead 整合树 `wt-integration` @ `0169d534d` 实跑复验：
     - `node scripts/check-lint-rules.mjs`：通过（91/91 样例 + 移除规则反证通过）。
     - `node scripts/check-css-classes.mjs`：通过（1,738 个类、55 个既有例外）。
     - `node scripts/check-css-duplicates.mjs`：通过（登记与实测均为 27 项）。
4. **单测总计与验证边界**：
   - `feat/a03-shared-ui-primitives` 累计定向单测 **28 个文件、404/404 通过、1 项按 Windows 平台 `test.skipIf` 跳过（`sync.test.ts` 通配符文件名 `x*`）、0 失败**（返修提交追加 `key-value-grid.test.tsx` 3/3 与 7 文件定向 Oxlint 0 诊断）。
   - 未运行项：共享样式根 `pnpm build`、真实浏览器自动填充/IME/窄列 Tab 聚焦、以及 `hc10-change-graph.spec.ts` / `shell.spec.ts` / `automation-forms.spec.ts` E2E 用例留待 Wave 1 组级门禁与 A24 终验由 Lead 串行执行。

## 结论

A03 全部交付与独立复审（`APPROVE`）达成，已双亲合入 `feat/workbench-delivery-integration`（`0169d534d`），正式解除 A05/A07/A09/A15/A22 前置依赖，**验收通过**。

### 2026-12-23 Windows 整合补验

Lead 对 `3c2a178c8ac55a0e7ced74eb0b75f715f180ec4d` 使用 w1-safe-r4-build 的产物，独立桌面运行 `playwright test tests/e2e/agents/hc10-change-graph.spec.ts tests/e2e/workflows/automation-forms.spec.ts tests/e2e/shell.spec.ts -g "hc10 |U07 |P02 设置变更|保险箱：窄窗创建|mo10 设置换页|MO06 工作台抽屉" --workers=1`，原件 w1-shared-graph-forms。10 项，7 过 3 失败 0 跳过，另有一次 worker 收尾超时，结束后未见 Electron 残留。
- 图谱两项 Vault 同步和冲突通过。工作区首屏宽度期待 324，实为 310。历史 `0ab3f4b05` 已改默认与最大值，待沿现有入口核对键盘及提交断言。
- 自动化 90 分钟间隔和设置切换重排通过。四种动作测试期待摘要包含时区，所见为“每天 09:30”。一次性提醒超时，trace 最后一步为选中任务之后的 Focus。待查控件与时区实际回读。
- 工作台抽屉、窄窗三账号和设置草稿三项通过。未由此确认系统自动填充及真实 IME。三处失败交 t1hk/task03 核实，保留原测试断言的行为要求。
### Windows 图谱和自动化复验

沿用 3c2a178c8 的 w1-safe-r4-build，隔离桌面单 worker。t1hk/report03 的两个提交仅改测试。图谱 9f94b392449cac5e26a96b11d35d5fbb220e3cb3 实跑 tests/e2e/agents/{hc10-change-graph,u01-commit-graph}.spec.ts，w1-graph-r2 共 4 过、1 失败、0 跳过。hc10 三项与同步页 U01 通过。工作区 U01 在 324px 窄栏提交按钮九点命中只得六点，左侧三点都被挡。自动化 11ca771c4ca96a551fc886a306fbeb6c85e1283d 实跑 tests/e2e/workflows/automation-forms.spec.ts -g "U07 "，w1-forms-r2 三项均过，无跳过和收尾失败，覆盖四种动作、间隔与任务一次性提醒。P02 在首轮已通过，未在此轮重复。两组交 t1hd/task11 独立复核。

t1hd/report11 接受三份测试改动与 U07 三项。图谱产品验收 REQUEST_CHANGES。Lead 在 Windows 单 worker、隔离桌面以原测试的临时副本记录命中。前两次 w1-graph-hit-diag、diag2 详情未出现，diag3 单独观察 30 秒，图谱正在读提交时消失，失败上下文已回到“工作区变更”。diag4 在图谱退出后重新用原按钮打开，仅为定位遮挡。324px 下实测提交行按钮 x1116 宽314，调宽手柄 x1112 宽9。x1118 的上中下三点顶层均为 hu-adjustable-separator，其余六点为按钮。四次均失败，不计入原测试复验。保留原九点与首次打开不退回的要求，整合线工作区宿主修复见 t1hk/task05，A20 与 B01 接手该宿主时需复核。
t1hk/report05 按用户暂停要求交回调查，未开始产品修改。两项工作区图谱缺陷留待接续。

## 2026-12-26 · Windows 目录规模、跨页撤销和入口回归

[Windows 分波](../../2026-12-22-workbench-delivery-program/source/windows-unit-067bc9379.json) 在 cae23bc33 上逐文件实跑，密码、确认框、冲突、键值、快捷键及旧入口归属分别通过 4、3、2、3、5、4 项。旧入口字面量只在禁止解析的负例保留。生产 lint 样例 91 项及移除规则的反证通过。CSS 重复首败转 A16 处理。
