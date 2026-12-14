# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- terminal_address — t2bm
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bm/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bm/report01.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/evidences/09-shared-file-tree.md
- 执行结果 — blocked

## 成果与运行指针

`hc/views` 已保存部分实施提交 `eba032dc3817621fc2ec318267fdfe0f14acf943`，检出干净。该提交的 UI 包依赖声明需要对应的根锁文件条目，笔记接入还需授权，因此本提交单独交接，暂不进入合并验收。

### 实际接入

| 入口 | 本次结果 |
| --- | --- |
| `packages/ui` | 新增 `FileTree.tsx`、`DirectoryFileTree.tsx`、`file-tree-directory.ts`、`file-tree-presentation.ts`、`ChangeFileTree.tsx` 和 `styles/components/file-tree.css`，修改入口导出、样式导入和包声明。复用现有 Pierre 模型及渲染器，接入 `FileIcon` 同源的 sprite。旧 `ReviewDiff.tsx` 目录分组渲染和 `change-etc.css` 对应样式已删除。 |
| Home CLI 文件 | `WorkspaceFilesPanel.tsx` 使用逐目录加载、分页累加和截断提示，保留预览、系统打开、刷新和 worktree 表单。由 `HomecliModule.tsx` 按库、机器、Space 与根保存展开和选择，切换来源取消旧目录请求。 |
| 笔记资源树 | 当前仍由 `ResourceTree.tsx → OkExplorer → FileTree.tsx` 使用现有 Pierre 和 Huhu sprite，菜单、拖放、保护规则、写前保存和路径重定位仍走现有逻辑。共享渲染接入补丁已起草，待授权写入编辑器供应商接入文件。 |
| SSH | `FileDirectoryTree.tsx` 用共享树逐目录列举并以当前 SFTP 路径选中目录，过滤点目录，保留进入文件表的按钮。旧递归 `details` 渲染已删除。`FileTable.tsx` 沿用 `FileIcon` 及现有列、排序和操作。 |
| 变更 | `WorkbenchChanges.tsx`、`ReviewPanel.tsx`、版本管理 `VersioningModule.tsx` 与 `sync/SyncPage.tsx` 接入 `ChangeFileTree`，保留提交确认、行评论、暂存及同步操作。会话审查和版本管理使用各自提供的原／新路径。工作区提交预检能力按原契约只提供当前路径与状态。 |
| 测试及进度 | 新增 `packages/ui/test/file-tree.test.tsx`、`tests/e2e/agents/hc09-shared-file-tree.spec.ts`，更新本票首段。 |

复用来源为 Huhu 基线的文件图标与笔记 Pierre 字形接入，保留笔记宿主原有操作。参考确认原型 v5 的 `shared-views.js`、`file-icons.js` 与 `shared-views.css`。[Huhu FileIcon](https://github.com/NAMEWTA/huhu/blob/9b054b108a79f92a0f6e3a9ed6d1a6d22c52945b/packages/ui/src/components/FileIcon.tsx) · [Huhu 笔记字形接入](https://github.com/NAMEWTA/huhu/blob/9b054b108a79f92a0f6e3a9ed6d1a6d22c52945b/packages/editor/src/vendor/open-knowledge/app/src/components/file-tree-extension-badge.ts) · [Open Knowledge 文件树源码](https://github.com/inkeep/open-knowledge/blob/44a2e0a6acce5952da0764746e3693fded5025b4/packages/app/src/components/FileTree.tsx)

Modern Web Guidance 的无障碍与 HTML 指南用于焦点高亮、实时状态和树的方向键导航。项目 Electron 44.9.1 在本机依赖映射中对应 Chromium 152.0.7977.167。实际渲染由 Lead 的 E2E 和截图验收确认。[WAI-ARIA 树控件模式](https://www.w3.org/WAI/ARIA/apg/patterns/treeview/) · [Electron 44.9.1](https://github.com/electron/electron/releases/tag/v44.9.1)

### 票据验收对应

1. 图标与显示规则。共享 sprite、目录优先、开合、相对路径和选中已接入 Home CLI、SSH 和变更树。定向测试覆盖层级、目录图标与选择，专用 E2E 比对三处文件类型和已有隐藏规则。笔记的共享渲染接入待授权，真实截图待验收。
2. 动作与加载。Home CLI 保存浏览状态并保留原预览、worktree 入口。SSH 的原文件表仍接收真实目录选择。定向单测覆盖逐目录加载、分页保留已读条目、分页失败重试、截断及拒收迟到结果。专用 E2E 覆盖笔记改名、Home CLI 返回与 SFTP 读目录失败、空目录及文件表。跨分栏的焦点检出由 hc05 接入。
3. 变更树。目录和完整路径列表共用选择，支持状态、原／新路径、键盘与强制颜色样式。定向单测覆盖选择、Tab 停靠点、方向键、Enter、切树／列表与重命名路径。主题和强制颜色实际渲染待 Lead 复核。

### 已运行的验证

每个文件独立运行，使用 `PNPM_CONFIG_VERIFY_DEPS_BEFORE_RUN=false flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run <文件>`。本机定向验证复用了已安装的 Pierre 1.0.0-beta.4。第一次带 pnpm 默认配置的单包检查自动生成了 UI 包锁文件条目。该条目已从工作树撤回，后续命令关闭了本次调用的自动安装。

| 文件 | 结果 |
| --- | --- |
| `packages/ui/test/file-tree.test.tsx` | 5 通过 |
| `packages/ui/test/file-icon.test.tsx` | 4 通过 |
| `plugins/ssh/test/files-panel.test.tsx` | 5 通过 |

`@huhu/ui` 加锁运行 `pnpm --filter @huhu/ui exec tsc --noEmit -p .` 通过。改动文件的 `oxfmt`、`oxlint -c oxlint.json` 和 `git diff --check` 通过。对 Home CLI、SSH 与版本管理运行的单包 `tsc` 未通过，最终输出的错误位于本票未改的 `vendor/cordis` 与 `vendor/cosmokit`。相关日志在 `/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bm/task01/`。

### 未运行的验证

Lead 运行 `tests/e2e/agents/hc09-shared-file-tree.spec.ts` 中的以下三项。

- A10 Home CLI 目录开合、文件预览、worktree 返回和变更树切换
- A10 笔记沿用文件字形，改名后保留打开文件和目录位置
- A10 SFTP 逐目录读取，保留权限提示、空目录和原文件表图标

Linux 实际截图与 v5 比对、整套 E2E、构建、打包、全仓类型检查、全仓 lint 与 knip 留待 Lead 整体验收。worker 验证进程均已退出。

## 阻碍与接续

笔记现有的 Pierre 配置与行渲染在 `packages/editor/src/vendor/open-knowledge/app/src/components/`，根锁文件也不在 task01 明列的可写路径内。等待 Lead 扩大范围或接手这两处。草案 `/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bm/task01/待授权的笔记接入与锁文件.patch` 已通过 `git apply --check`，尚待实际应用和验证。

文件节点现在使用 `treeitem` 角色。Lead 合并时需将 `tests/e2e/shell.spec.ts`、`tests/e2e/agents/homecli-workbench-tools.spec.ts` 及其他写者负责的 `tests/e2e/agents/homecli-machines.spec.ts` 中对应文件节点的按钮选择器切换为树项选择器，并重跑受影响的用例。

## Lead 验收

2026-12-03 Lead：2026-12-04 Lead：阻碍已处理，扩大授权转 task02，manifest 标 blocked 后由 task02 接续。Lead 已在三个检出先构建 vendor 类型（`pnpm --workspace-concurrency=1 --filter "./vendor/*" run build:types`，rc=0），之后单包 `tsc` 不再出现 vendor/cordis、cosmokit 诊断。hc09 的 E2E 待 task02 完成后连同选择器更新一并运行。
