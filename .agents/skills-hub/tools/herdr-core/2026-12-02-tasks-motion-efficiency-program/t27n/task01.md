# Task: Stage 1 Pass 4 —— 布局、焦点与知识/邮箱/账本用例收口

- **工作树**：`/home/wta/projects/huhu-program-work`（分支 `feat/tasks-motion-efficiency`，基线 `f66bd24a`）。另一名 worker 在同一工作树并行修改不相交的文件，**不得 commit、stash、reset、checkout 或格式化可写范围以外的文件**；改动留在工作区，由 Lead 统一提交。
- **报告**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27n/report01.md`
- **失败原件**：`/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass3/*.log` 与 `*.context.md`（Pass 3 在真实 Linux Electron 44.9.1 与独立 Web 下的输出和 DOM 快照）。
- **硬约束**：
  1. 未发布阶段不做兼容（根 `AGENTS.md`），直接替换旧实现，删除被替代的代码。
  2. 修改 HTML/CSS/客户端 TS 前，先按 `.agents/skills/zh-modern-web-guidance/SKILL.md` 执行 search/retrieve。
  3. 不得通过放宽、删除或跳过断言让用例变绿。用例与已确认规格/原型（`.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/`、`.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/`）一致时修产品；用例自身选择器或时序错误时修用例，并在报告写明依据。
  4. 每次只跑 1 个受影响的 Vitest 文件，且必须串行加锁：`flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <单个测试文件>`。禁止运行 E2E、构建、打包、全仓 typecheck、lint、knip。需要 E2E 复现时把精确命令写进报告，由 Lead 运行。
  5. 不派发其他 agent，不改 `.agents/`（报告除外）。
- **交付**：报告写明每项的根因（含文件:行号证据）、改动文件、定向单测命令与结果、需 Lead 复验的 E2E 用例（`pnpm e2e <spec> -g '<用例名>'`）。报告写完后在终端输出一行 `DONE t27n`。

- **可写范围**：`packages/ui/**`、`packages/workbench/src/resources/**`、`packages/workbench/src/shell/**`、`plugins/notes/**`、`plugins/mail/**`、`plugins/ledger/**`、`plugins/inbox/src/ui/**`、`tests/e2e/knowledge/**`、`tests/e2e/workflows/mail.spec.ts`、`tests/e2e/workflows/ledger.spec.ts`。

## 待修项

1. **`tests/e2e/knowledge/system-deletion.spec.ts:86`（MO03，Esc 关闭删除确认后焦点应回到「删除乙的操作」）**：已给 `SystemDeleteDialog` 传 `returnFocusRef`（Inbox 的 `deleteReturnFocus`），仍失败。疑似 `packages/ui/src/components/Dialog.tsx` 约 113 行：原生 `d.close()` 先把焦点还给打开前的触发元素（不在 dialog 内也不是 body），`isUnfocused(...)` 为 false，于是跳过 `returnFocusRef`。显式提供 `returnFocusRef` 时应优先生效。补单测。
2. **`tests/e2e/knowledge/unified-recall.spec.ts:151`（MO08）**：560px 叠放模式下 `row.dblclick()` 后焦点落到 body，加宽到 1600 后 `MasterDetailPane` 的布局切换交接拿不到焦点源，`document.activeElement === body`。查 `packages/ui/src/components/MasterDetailPane.tsx` 与 `plugins/notes/src/ui/KnowledgeMemory.tsx`：叠放打开详情时焦点应进入详情（第二次点击不应落在 inert 的 master 上），切回分栏时保持在详情或原行。补单测。
3. **`tests/e2e/knowledge/journey.spec.ts:412`（MO08 字段排序 Esc 取消）**：顺序断言已通过，但 Esc 后行的 y 与拖动前差 43.5px。查明是对话框高度/滚动/重新居中造成，还是 `SortableList` 取消后的归位错误；按规格（Esc 取消后回到原位）修复。
4. **`tests/e2e/workflows/mail.spec.ts:756`（添加邮箱三步流程）**：`sidebar.getByTestId("mail-account-row")` 得到 2 个，因为 `MailModule.tsx` 约 604 行有账户时多渲染一行「全部账号」。按原型核实「全部账号」行是否应有；若应有，用例改为只数真实账户行（如 `[data-mail-account]`）。
5. **`tests/e2e/workflows/mail.spec.ts:884`（邮箱账号行独立刷新，`resizeMail(699)` 实际 707）**：`mail-workspace` 收不到 699px，卡在 707。查是否有 `min-width`（rail、tabs、workspace）或 Electron 最小窗口尺寸导致；按窄窗规格修产品或修用例的调整尺寸方式。
6. **`tests/e2e/workflows/ledger.spec.ts:1557`（U05 桌面与 Web 组合类型和账户多选）**：快照显示 1400 宽下出现了窄态「筛选」按钮而非内联「按类型筛选」。查 `plugins/ledger/src/ui/Records.tsx:75` `useNarrowContainer(760)` 与 `primitives.tsx:45`：attach 的容器是否测错、初始值是否默认 narrow、Web 页是否走到了 580 宽步骤后超时。看 `ledger-u05.log` 定位实际卡住的步骤。
