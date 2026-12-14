# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win
- terminal_address — t1d8
- task — task12.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1d8\task12.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1d8\report12.md
- 业务验收报告 — D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-12-workbench-ui-ux\evidences\ 下的 09-terminal.md、10-remote.md、14-versioning.md（由 Lead 维护）
- 执行结果 — done（五项修复、定向单测与 Playwright 用例交回，待 Lead 验收）

## 成果与运行指针

Windows 本机 Core。已核对 HC_TERMINAL_ID=t1d8、topic.md 和 manifest.tsv 活动行。工作目录 D:\Document\code\huhu\temp\skills-hub\worktree\alignment-ui，分支 alignment/ui。提交 380e45f847b3ff856dda1ced03ebc8a320b0697f，直接父节点为派发基准 27415998a210f45a7b58a18a1916177802444137。按派发设置 TEMP、TMP、NPM_CONFIG_CACHE 和 git -c core.symlinks=false。按路径提交 15 个文件，提交后 status --short 无条目。观察从当前终端交回，无附件。未改档案、业务报告、共享 TabStrip 或其他检出。

对照 t1d9/report03.md 及主树工作台规格 J10、J11、J15、J20，交付如下。

1. U09 跨项目选择检出。侧栏把按目标 Space 工作树最长路径归组的会话传给打开动作。核对返回的 Space、修订、检出根、导航次序和会话归属，在匹配的活动会话中优先取该目录上次焦点。空工作树继续显示启动入口。
2. U09 历史返回。按目录保存筛选、页窗、列表位置和详情来源标识。仅在原窗格上下文、来源和修订仍匹配时从新授权的列表重建详情，重新读取正文。撤权、记录消失或修订变化时不恢复旧详情，原正文、确认和启动动作不进入记忆。返回列表时恢复位置和按钮焦点。
3. U10 同主机返回。按连接代次和 shell ID 记住最后工作视图，已连接列表逐个展示并恢复。监控、概况沿用该终端上次工作视图。独立文件标签和附属 SFTP 绑定逻辑未改。
4. U10 标签关闭与主动断开。关闭影响计算保留连接代次和普通终端 ID 集合，包括空集合。工作台通过 ssh.disconnect 的 expected 提交范围。引擎在同一同步处理段重新取得普通连接及运行中终端，排除模板，外部终端不进入管理器列表。代次或集合变化时在第一笔关闭前拒绝，保留标签并提示重新核对。原尝试取消和外部调用仍走各自的身份检查。
5. U14 / U09 提交图谱。两处入口共用 CommitGraph，在重新打开且异步读取命中原提交后滚动一次，焦点保留在返回按钮。图谱内部的详情与返回焦点逻辑仍按原操作执行。无需另改 versioning 调用方。

焦点和滚动处理参考了 Modern Web Guidance。

### 提交文件

- packages/ui/src/components/CommitGraph.tsx
- packages/ui/test/commit-graph-selection.test.tsx
- plugins/homecli/src/ui/HomecliModule.tsx
- plugins/homecli/src/ui/SpaceActionsMenu.tsx
- plugins/homecli/src/ui/WorkbenchSpaces.tsx
- plugins/homecli/src/ui/history/HistoryPanel.tsx
- plugins/homecli/test/workbench-motion.test.tsx
- plugins/ssh/src/engine/capabilities.ts
- plugins/ssh/src/engine/index.ts
- plugins/ssh/src/ui/SshModule.tsx
- plugins/ssh/test/preferences.engine.test.ts
- plugins/ssh/test/workbench-motion.test.tsx
- tests/e2e/agents/u01-commit-graph.spec.ts
- tests/e2e/agents/u09-homecli.spec.ts
- tests/e2e/ssh/u10-remote.spec.ts

## 阻碍与接续

无实施阻碍。剩余缺口为运行验收。请 Lead 在整合版本重点观察跨项目直达时实际的分栏、cwd、未回车输入和变更根，历史第 18 条换目录后重新读取并返回的焦点及滚动位置，以及同主机两终端往返和确认期间新增终端时两者是否仍在运行。图谱 E2E 使用真实提交和缩短的视口制造遮挡，在工作区与同步两个入口检查选中行、固定表头、滚动位置和焦点，未实际复现第 80 行。SSH 断开此次涉及引擎输入契约，请连同渲染端一并验收。未将代码推断记作实测结论。

## 未运行的验证

Lead 独占额度。本终端未运行单测、E2E、类型检查、lint、构建、安装、打包或视觉取证。下列命令供 Lead 在满足资源门槛后逐条串行运行。最后一项并入整合检查。

~~~powershell
pnpm exec vitest run plugins/homecli/test/workbench-motion.test.tsx -t '另一个项目直接选中工作树|目录历史重新授权|同一检出切换分栏|Space 选择空关联检出|本机历史的固定按钮|分类滑动|按宿主偏移|目标机历史滑动'
pnpm exec vitest run plugins/homecli/test/history-catalog.test.ts
pnpm exec vitest run plugins/ssh/test/workbench-motion.test.tsx -t 'U10 已连接|U10 关闭标签|SSH 分栏关闭和主动断开|SSH 主机目录跨共享断点'
pnpm exec vitest run plugins/ssh/test/preferences.engine.test.ts -t 'saved auto-reconnect and recording preferences'
pnpm exec vitest run plugins/ssh/test/domain-exposure.engine.test.ts
pnpm exec vitest run packages/ui/test/commit-graph-selection.test.tsx
pnpm e2e tests/e2e/agents/u09-homecli.spec.ts -g 'U09 从其他项目直达检出|U09 本机目录与项目历史|U09 整机范围隔离'
pnpm e2e tests/e2e/ssh/u10-remote.spec.ts -g 'U10 从已连接恢复终端'
pnpm e2e tests/e2e/agents/u01-commit-graph.spec.ts -g 'U01 (工作区|同步)提交图谱'
pnpm typecheck
~~~

## Lead 验收

Lead 已核实任务和源码交回，验证及余项跟踪见 [同名报告](../../../../dev/changes/2026-12-12-workbench-ui-ux/evidences/09-terminal.md)。
