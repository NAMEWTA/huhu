# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win
- terminal_address — t1d8
- task — task02.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1d8\task02.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1d8\report02.md
- 业务验收报告 — D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-12-workbench-ui-ux\evidences\14-versioning.md（原票同名预定位置，交回时尚未创建，留给 Lead 维护）
- 执行结果 — done（U14 实施交回，待 Lead 验证与验收）

## 成果与运行指针

Windows 本机默认 Core，HC_TERMINAL_ID=t1d8。已核对 topic.md、manifest.tsv 的 active 行和本轮派发单。工作目录 D:\Document\code\huhu\temp\skills-hub\worktree\alignment-ui，分支 alignment/ui。派发基准 9cd086e3630fe741e2ecc4049a182b4504af9c35。共享检出在实施期间有其他提交，实际父提交 55f7bb76f6c1bba2d934e75de24ed69d26283915。本轮提交 **9ba8deaa934435fd0d2a2022e75190d693694d5d**。使用 git -c core.symlinks=false commit --only -- 逐文件列名，git show 核对本提交只有下列 11 个文件。交回时这些路径无未提交改动。源码观察经终端和本回执交回，无附件。未改业务报告、后端或共享图组件，未接触外部仓库、真实账号或凭据，未派发、合并、推送或清理。

- plugins/versioning/src/ui/VaultCommitGraph.tsx
- plugins/versioning/src/ui/VersioningModule.tsx
- plugins/versioning/src/ui/conflicts/ConflictView.tsx
- plugins/versioning/src/ui/i18n.ts
- plugins/versioning/src/ui/sync/GitAuthPanel.tsx
- plugins/versioning/src/ui/sync/SyncPage.tsx
- plugins/versioning/src/ui/sync/SyncSettingsPage.tsx
- plugins/versioning/src/ui/sync/sync-page.css
- plugins/versioning/src/ui/versioning.css
- plugins/versioning/test/workbench-motion.test.tsx
- tests/e2e/workflows/versioning-ux11.spec.ts

依据主树 U14、P7 versioning 与 git、J15 和 M01–05。已执行 Modern Web Guidance 的 search 和 retrieve，关注分栏、焦点、局部切换与减少动效。以下为代码交付范围，尚无运行结论。

- 资料库 Git 移除旧提交列表和整提交补丁读取，和同步共用 VaultCommitGraph，按当前资料库和连接隔离选择。图谱仅以取消信号调用 git.history，引用范围、检索、刷新、父节点、逐路径与旧路径比较、受限及不可用状态交由 U01 控件。Git 保留 Web 提交深链与浏览器后退。关闭图谱返回原区域和入口焦点，保留筛选、草稿或同步方向、文件与预览。
- 工作区与暂存区保留按路径读取、列表和目录树、筛选前全量暂存与取消、改名两侧。新增提交确认，展示分支和完整暂存路径，确认时重读状态并拦截可见变动。只读或权限未确认时禁用写操作。冲突可直接返回同步页，原删除确认仍保留。认证摘要沿用桌面能力，Web 引导桌面配置，界面说明显式同步预览会获取远端引用。
- 文件历史绑定版本名、路径和当前正文版本。保存后选中新快照，最早一版禁用前版比较，切换基准保留代码区滚动，显示相同正文提示。恢复确认绑定打开时的版本并检测并发变化，取消归焦。编辑操作交给 Notes 打开当前文件。M04 沿用 ChoiceSegmented、Segmented、MasterDetailPane 和既有分栏切换。M01–03 和 M05 的其他模块及全局换色实现未改。
- 已补单测和专用 E2E，涉及空历史两版、并发保护、取消、闭环归焦、只读、离线、无认证、迟到请求、桌面换色、手机 Web 与独立仓库的根提交、合并双父、增删、改名、二进制和受限路径。同步方向及冲突沿用 hc10 Vault 用例。

## 阻碍与接续

无阻碍本轮 UI 提交的事项。以下边界与整合项待 Lead 接续。

1. 现有 git.history 可以按分支或引用浏览。没有用于检出分支的 UI 能力，未实现 P7 演示中的工作树分支切换。普通 UI 调用 git.status 没有外部工具专用的 repository 基线，git.commit 也不按该基线原子校验。同路径内容替换或复查后至提交前的竞争仍需后端契约。Web 深链首次选择依照 U01 当前的 scope 序列化格式，若共享组件调整需同步核对。
2. 图谱浏览和逐文件比较无写调用。显式 sync.preview 是现有执行能力，后端会 fetch 并可能更新本地远端跟踪引用。若要求该操作也绝对不更新引用，需后端提供只读预览契约。未改变同步执行、远端配置、凭据或冲突解决的后端边界。
3. 本轮限版本插件及专用 E2E。跨模块 tests/e2e/shell.spec.ts 约 2512 行需增加确认提交并改查图谱节点，tests/e2e/helpers/ux-module-keyflows.ts 约 568 行和 ux-module-interruptions.ts 约 160–196 行需改用图谱行、aria-pressed、逐文件差异、返回图谱及 560px 容器分栏。tests/e2e/workflows/acceptance.spec.ts 约 1306 行仍将最早一版注释为与空文件比较，建议改验禁用前版并回到当前内容。上述跨模块文件均未编辑。

### 未运行的验证

按 task02.md 由 Lead 独占验证额度。本轮未运行任何单测、E2E、类型检查、格式、lint、knip、安装、构建、打包、开发服务、截图、视觉或实机验证。以下命令均待 Lead 在复核资源门槛后对整合版本逐项串行执行，仓库和远端仅用临时夹具。

```powershell
$env:TEMP = $env:TMP = 'D:\Document\code\huhu\temp\win-tmp'
$env:NPM_CONFIG_CACHE = 'D:\Document\code\huhu\temp\npm-cache'
pnpm exec vitest run plugins/versioning/test/workbench-motion.test.tsx
pnpm e2e tests/e2e/workflows/versioning-ux11.spec.ts -g '桌面版本历史|独立手机 Web|U14'
pnpm e2e tests/e2e/agents/hc10-change-graph.spec.ts -g 'hc10 Vault 同步|hc10 Vault 文本冲突'
pnpm e2e tests/e2e/agents/u01-commit-graph.spec.ts -g 'U01 同步提交图谱'
pnpm e2e tests/e2e/workflows/write-and-restore.spec.ts -g '写作与恢复'
pnpm e2e tests/e2e/workflows/acceptance.spec.ts -g '版本历史：对比基准'
```

另请按 P7 相同视口、主题、字号和密度实测 M04 过程、中断、窄宽切换、减少动效、长路径与横滚、键盘和触摸命中区、截断和失败重试。未据旧结果判定本提交通过。

## Lead 验收


Lead 已核实任务和源码交回，验证及余项跟踪见 [同名报告](../../../../dev/changes/2026-12-12-workbench-ui-ux/evidences/14-versioning.md)。
