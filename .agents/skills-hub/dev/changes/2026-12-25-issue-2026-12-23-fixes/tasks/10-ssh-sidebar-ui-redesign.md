# 10 远程连接 (SSH) 左侧主机目录栏布局、图标与微动效重设计

无前置任务。界面对应[走查记录](../prototype-review.md)中的 S10，确认后再实现可见变化。

HostSidebar.tsx 与 SshModule.tsx 保持主机、跳板和 SFTP 操作。HomeCLI 机器和远控设备不进入此树。

扩展已有定向入口 `pnpm exec vitest run plugins/ssh/test/host-sidebar.test.tsx`。按[本地验收约定](../../2026-12-27-huhu-next-architecture-program/program.md)按需选择，不触发 CI。

- **优先级**：P1
- **所属规格**：[spec.md §S10](../spec.md#s10-远程连接-ssh-左侧主机目录栏布局图标与微动效重设计) · [design.md §2.9](../design.md#29-s10--远程连接-ssh-左侧主机目录栏布局图标与微动效) · [decisions.md D8](../decisions.md#d8-远程连接-ssh-左侧主机目录栏按-orca-树形层次与整行悬浮操作重设计s10)
- **来源**：[image-22-ssh-sidebar-layout.png](../source/image-22-ssh-sidebar-layout.png)
- **交互原型依据**：[prototype/index.html](../prototype/index.html)（远程连接模块，含“对比修复前缺陷”对照），须经 [prototype-review.md](../prototype-review.md) `v5` 确认后开工
- **写入边界**：
  - `plugins/ssh/src/ui/HostSidebar.tsx`
  - `plugins/ssh/src/ui/SshModule.tsx`（若调整传参）
  - `plugins/ssh/src/ui/workbench.css`（`.ssh-sidebar*`、`.ssh-host-*`、`.ssh-group-*`、`.ssh-module-status` 样式段）
  - `plugins/ssh/test/host-sidebar.test.tsx` 与对应 Playwright spec

## 实证根因

1. `HostSidebar.tsx:249` 分组折叠按钮使用 `<Button variant="ghost" layout="item" aria-expanded={expanded}>`，命中 `packages/ui/src/styles/components/btn.css:88-94` 的 `:is([aria-pressed="true"], [aria-expanded="true"]) { background: var(--selection); color: var(--accent-text); }`，把展开态 `未分组` 整条误染成暖陶土红选中块。
2. 同一主机 `172.16.105.8` 同时渲染在 `最近` 和 `未分组` 且均带 `aria-current="true"`，导致三块暖红条上下黏连。
3. `<li className="ssh-host-row">` 让 `<Button>` 与右侧隐藏态 `Play` `IconButton` 并列 flex，未 hover 时 `Play` 仍占 28px 宽，造成选中背景右侧锯齿缺口 28px。
4. `host.name === host.host` 时主副行重复打印同一 IP；缺专业主机/文件夹图标与平滑展收动效；底部状态条零散折成两行。

## 目标行为

1. **树形分组头与平滑展收（参照 Orca `FileExplorerRow.tsx` 与 `dev-ui-motion` `disclosure`）**：
   - 分组头 `.ssh-group-toggle` 清除 `[aria-expanded="true"]` 选中红底，保持透明底色 + hover `--hover` 底色；
   - 左侧 `ChevronRight`（12px，展开旋转 90°）+ `FolderOpen`/`Folder`（13px）+ 分组名 + 右对齐 `tabular-nums` 计数；
   - 子主机列表缩进配细竖向引导线（`1px solid var(--line)`），采用平滑高度/透明度展收过渡（降动效瞬时切换，折叠态保持既有键盘不可达/DOM 语义并与 `host-sidebar.test.tsx` 对齐）。
2. **去重选中高亮与 100% 通栏主机行**：
   - 选中底色与左侧 `2.5px` `--accent-strong` 圆角指示条统一落在整行 `.ssh-host-row` 上；
   - 总主机数 `≤ 3` 且单分组时不重复渲染与目录完全重合的「最近」区；多主机时「最近」区可折叠且不与主目录树双高亮，唯一 `aria-current="true"` 落于主目录树（或当前活跃会话）。
3. **悬浮叠层快捷操作（消除右侧 28px 锯齿缺口）**：
   - `Play`（一键连接）与 `Ellipsis`（更多菜单）以 `position: absolute; inset-inline-end: 4px;` 叠层 + 渐隐遮罩呈现，在 `:hover`、`:focus-within` 与 `@media (hover: none)` 下显现；未悬停时文字占满全宽、选中背景右边缘与分组头严格齐平。
4. **主机图标胶囊、去重副标题与单行底栏**：
   - 每行配 24×24 柔底图标胶囊（`Server`/`Terminal` 13px）+ 右下角带 `1.5px` 描边状态圆点（`busy` 柔和脉冲）；
   - 副行智能去重：`host.name === host.host` 时展示 `user@host:port`（如 `root@172.16.105.8:22`），有独立别名时展示 `user@host`（非 22 端口附 `:port`）；
   - `.ssh-module-status` 收敛为单行紧凑底栏（状态点 + 连接/主机计数 + 传输中心）。

## 验收标准

- **AC10.1**：单台主机（复现截图）及多分组多主机下，分组头无暖红选中污染、无双红高亮、选中行 100% 通栏无锯齿、副行不重复 IP，与确认原型 `v5` 一致；通过 `node scripts/check-ui-authors.mjs`。
- **AC10.2**：`plugins/ssh/test/host-sidebar.test.tsx` 补充对去重副标题、分组展开无选中红底及悬浮操作键盘可达性的断言并全部通过；编写对应 Playwright spec（由 Lead 串行执行）。
