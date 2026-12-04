# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- terminal_address — t2bk
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bk/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bk/report01.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/evidences/01-machine-spaces.md
- 执行结果 — done

## 成果与运行指针

提交 `ca940b3f5b46280a327b3dc733479a91035534cc`，`hc/core`，`feat(homecli): 按机器保存并重开持久 Space`。工作区干净。

| 验收项 | 实现与核对 |
| --- | --- |
| A1 · 机器创建、重开 | `SpaceStore` 按机器绑定并复用本机 realpath / 目标机目录验证。同路径跨机保留各自 ID，同机重复创建打开原项。创建只保存配置。设备侧按 Vault 记 Space，按 Space 记标签和分栏；恢复时检查可见性和绑定，缺失回到可选列表。覆盖 `spaces-package`、`workbench-motion` 和 `target-workspaces` 单测。新 A1 E2E 用同路径跨本机及两个目标的协议夹具，重启 Electron 对照后台启动计数。真实双机 `hc ls` 对照由 Lead 执行。 |
| A7 · Space 配置 | 改名、换目录保留 ID 和色位。远端布局用 Vault、机器、Core 和 Space ID 寻址，远端启动回执保存 Space 归属；更改目录后布局保留，后续启动用新目录。隐藏和恢复写入同一条记录。删除前按修订和实时会话状态核对，活动、待核对和离线目标会阻止删除。删除确认只移除配置。覆盖 `spaces-package`、`target-workspaces`、`tool-exposure` 单测和 A1/A16 E2E。 |
| A12 · 分色 | 同一 Vault 的本机与远端共享颜色槽，隐藏项仍占原槽。按同步写入顺序分配，重复提交沿用原项。原型前八色的明暗值及后续 HSL 分配用于侧栏展开／折叠、标题、搜索和恢复控件。强制颜色保留文本和选中轮廓。单测覆盖 11 个不同色槽、重绑和重开。实际主题及强制颜色由 Lead 走查。 |
| A14 · 机器管理 | 从 HC 的 `machine.list` 取已登记的真实 `target`。名称、地址、状态、连接／重试同一行，展开可读取和选择完整目标与失败原因，标题「＋」打开添加表单，登录和维护沿用已有入口。覆盖 `hc-machines`、`workbench-motion` 和 A14 E2E。 |
| A16 · Space 菜单 | 标题和侧栏共用 Space 菜单，支持右键、Shift+F10、方向键和 Esc。取消编辑、删除或收起后将焦点交回触发控件。后台项目的菜单按原项目处理，确认收起只保存该项目布局。覆盖 A16 E2E。 |

采用项目未发布阶段的一次切换，Space 持久记录格式改为 3，远端布局键去除目录。颜色按原型 v5 的配色数据生成。界面复用 `@huhu/ui` 的 Dialog、FormDialog、Popover、按钮与空态，按 Modern Web Guidance 实现菜单键盘操作及截断文本的展开入口。桌面依赖已核对为 Electron 44.9.1 / Chromium 152.0.7977.167。

- [固定 v5 原型 · 机器行与表单](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/actions.js)
- [固定 v5 原型 · Space 菜单](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/space-menu.js)
- [固定 v5 原型 · 空态与标题](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.js)
- [固定 v5 原型 · 色板](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/review-data.js)
- [既有 SpaceStore](https://github.com/NAMEWTA/huhu/blob/9b054b108a79f92a0f6e3a9ed6d1a6d22c52945b/plugins/homecli/src/engine/spaces.ts)
- [HC 机器 RPC](https://github.com/herdrdev/herdr-core/blob/779b86394f304f4b433b4db6ac9218005754857a/crates/herdr-core/src/api.rs)

### 定向验证

各文件独立执行 `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run <文件>`。共 58 通过、1 跳过。原始输出与资源检查位于 `/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bk/task01/`。

| 文件 | 结果 | 日志 |
| --- | ---: | --- |
| `plugins/homecli/test/spaces-package.test.ts` | 4 通过 | `spaces-package.log` |
| `plugins/homecli/test/target-workspaces.test.ts` | 11 通过 | `target-workspaces.log` |
| `plugins/homecli/test/workbench-motion.test.tsx` | 9 通过 | `workbench-motion.log` |
| `plugins/homecli/test/hc-machines.test.ts` | 5 通过，1 项实机 HC 用例按默认条件跳过 | `hc-machines.log` |
| `plugins/homecli/test/tool-exposure.test.ts` | 13 通过 | `tool-exposure.log` |
| `packages/ui/test/dialog-motion.test.tsx` | 16 通过 | `dialog-motion.log` |

改动文件的 `oxfmt`、`oxlint -c oxlint.json` 和 `git diff --check` 正常。按锁执行 Home CLI 单包 `pnpm --filter @huhu/plugin-homecli exec tsc --noEmit -p .` 返回 126，诊断均位于当前提交未改动的 `vendor/cordis` 和 `vendor/cosmokit`。本票改动文件无该命令诊断，单包类型检查整体未通过。日志见 `typecheck.log`。

### Lead 运行的桌面用例

路径为 `tests/e2e/agents/homecli-machines.spec.ts`。新用例可用 `-g 'hc01 A'` 选中。

- `hc01 A1 A7 A12 同路径按机器保存，重开恢复上次选择与颜色，隐藏恢复和删除只影响配置`
- `hc01 A14 窄窗的机器行展开完整 SSH 目标与原因，键盘重试一次并刷新当行`
- `hc01 A16 同名远端菜单的键盘、右键、标题与取消焦点都指向原 Space`

同文件中的「homecli 停用 SSH 后添加 HC machine 并在断线后重挂原终端」「homecli 区分机器协议重连和可见的官方登录终端」「homecli 添加机器遇到需要登录或首次指纹时可在可见终端继续」及保存常用 Space 用例已按新入口调整，纳入 Lead 串行验证。

### 未运行的验证

桌面 E2E、实际双机 HC 对照、视觉截图与原型对照、实机强制颜色和触屏、全量套件、构建打包及安装包检查、全仓类型检查、全仓 lint、knip。验收报告由 Lead 写入。

### 改动文件

- `.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/tasks/01-machine-spaces.md`
- `packages/ui/src/components/Dialog.tsx`
- `packages/ui/src/index.ts`
- `packages/ui/src/styles/components/overlays.css`
- `packages/ui/src/themes/identity-palette.ts`
- `plugins/homecli/huhu-plugin.json`
- `plugins/homecli/src/engine/capabilities.ts`
- `plugins/homecli/src/engine/hc-machines.ts`
- `plugins/homecli/src/engine/history/history-capabilities.ts`
- `plugins/homecli/src/engine/index.ts`
- `plugins/homecli/src/engine/machine-capabilities.ts`
- `plugins/homecli/src/engine/spaces.ts`
- `plugins/homecli/src/engine/target-workspace-capabilities.ts`
- `plugins/homecli/src/engine/target-workspaces.ts`
- `plugins/homecli/src/engine/workbench-agents.ts`
- `plugins/homecli/src/engine/workbench-templates.ts`
- `plugins/homecli/src/engine/workspace-package.ts`
- `plugins/homecli/src/shared/machines.ts`
- `plugins/homecli/src/shared/space.ts`
- `plugins/homecli/src/ui/HcMachinesDialog.tsx`
- `plugins/homecli/src/ui/HomecliModule.tsx`
- `plugins/homecli/src/ui/SpaceActionsMenu.tsx`
- `plugins/homecli/src/ui/SpaceDirectoryNotice.tsx`
- `plugins/homecli/src/ui/TargetWorkspaceCanvas.tsx`
- `plugins/homecli/src/ui/TargetWorkspacePanel.tsx`
- `plugins/homecli/src/ui/WorkbenchPalette.tsx`
- `plugins/homecli/src/ui/WorkbenchSpaces.tsx`
- `plugins/homecli/src/ui/space-navigation.ts`
- `plugins/homecli/src/ui/workbench-tools.css`
- `plugins/homecli/test/fixtures/hc-machine-core.ts`
- `plugins/homecli/test/fixtures/hc-target-workspaces.ts`
- `plugins/homecli/test/hc-machines.test.ts`
- `plugins/homecli/test/spaces-package.test.ts`
- `plugins/homecli/test/target-workspaces.test.ts`
- `plugins/homecli/test/workbench-motion.test.tsx`
- `tests/e2e/agents/homecli-machines.spec.ts`

## 阻碍与接续

实施已提交，整合验收尚待执行。两处既有规格文件在本票可写范围之外，整合时需同步新入口。

- `tests/e2e/workflows/acceptance.spec.ts:2397` 的 Space 改名／删除用例仍找「的操作」和编辑表单里的 `space-delete`。新流程从「的 Space 操作」直接选择「删除 Space 配置…」。
- `tests/e2e/visual-audit.spec.ts:742` 的机器截图仍找旧侧栏按钮和「HC 机器」对话框。新入口及标题均为「机器管理」，标题「添加 HC 机器」按钮展开表单。
- `HomecliModule.tsx` 与 `TargetWorkspaceCanvas.tsx` 接上按目标直接收起布局的菜单动作，删除原先为菜单先切换到目标 Space 再请求关闭的路径。合入 hc06 时核对这两处菜单接线。hc07 的「检测与更新」及会话状态交付沿用其原票。

## Lead 验收

2026-12-04 Lead：实现收下，验收未结。先构建 vendor 类型后，`@huhu/plugin-homecli` 类型检查通过（rc=0；回执中的 126 是未先构建 vendor 类型所致）。`homecli-machines.spec.ts` 运行 12 通过、2 失败：:66「停用 SSH 后添加 HC machine…」在 :78 等不到 `homecli-machine-entry` 中含「本机」的 summary；:150「同路径双机…移除 worktree 前确认影响」在 :197 右键 box 后找不到「新建 Worktree」按钮。[运行记录](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/t2bk-01/summary.txt)。修复与过期规格同步转 task02，manifest 维持 active。
