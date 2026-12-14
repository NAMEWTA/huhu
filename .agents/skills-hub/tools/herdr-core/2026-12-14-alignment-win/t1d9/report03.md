# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win
- terminal_address — t1d9（Windows 本机默认 Core，HC_TERMINAL_ID、topic.md、manifest.tsv 当前 active 行与派发单一致）
- task — task03.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1d9\task03.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1d9\report03.md
- 业务验收报告 — 主树 D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-12-workbench-ui-ux\ 下的 review.md 与 evidences\09–14 同名票据及 04 档案关联项，由 Lead 负责
- 执行结果 — done（独立只读审查交回，建议暂缓签收此候选）

## 成果与运行指针

在 D:\Document\code\huhu\temp\skills-hub\worktree\alignment-ui 只读审查 alignment/ui。用 git -c core.symlinks=false merge-base、diff、show、grep 核对 429675fd3cbb01436078e01055377609d304f8d3...b3fd5b9e9a2a9c34205699d5372f35deb769946a，合并基点等于左端。行号取右端提交，排除工作区改动和其他分支。无附件。

依据主树 AGENTS.md、huhu-development-gpt、dev-review、上述 Change 的 spec J10–15、J19–20、档案 J05.6–8、tasks 与 evidences 09–14、P7 实体文件及动效约定。按主树 zh-modern-web-guidance 用缓存工具执行 search、retrieve，重点核对返回焦点、层级导航、隐藏视图和对话框。下文 H、S、V、N、A 分别为 plugins 下 homecli、ssh、versioning、notes、automations 的 src/ui，C 为 packages/ui/src/components，W 为 packages/workbench/src。复现均为建议步骤，未实际执行。

## 规格轴

### 高 · U09 跨项目点击检出可能让终端仍指向另一目录（J10.1、J10.5）

H/WorkbenchSpaces.tsx:174–186、229–244 按每个 Space 自己的列表展示检出和会话。H/HomecliModule.tsx:382–383、1594–1605、1609–1628 取回 B 的位置后，却以当前 toolSpace A 的 checkoutListing 过滤 B 的 Agent。A 列表存在就不会回退到目标检出。H/WorkspaceWorktrees.tsx:37–49 对不相交根返回 undefined。候选为空时只选 B，未定位目标会话，随后仍设显式检出。H/HomecliModule.tsx:348–350、401–404 和 H/pane-tools.ts:21–22 允许原 Space 焦点与显式工具目录不同。

复现用隔离桌面 Core，A、B 两个不同根的 Git 项目。B 主目录和 B2 工作树各开一个活动会话，B2 留未发送文本，最后聚焦 B 主目录。切 A，待 A 工作树列表加载，从侧栏展开 B 直接点 B2 工作树行。核对焦点窗格 ID、实际 cwd、未发送文本和变更根，再与先选 B 再点 B2 对照。代码能确认查错列表，最终焦点须实机确认。未发现自动执行命令的证据。建议按目标机器、Space 修订和根核对目标列表后再定位。

### 中 · U10 同主机多个终端共用最后工作视图（J11.4–5）

S/SshModule.tsx:357–375、738–753、879–893 逐 shell 生成已连接入口，但只维护一个 host 标签的 position，写入新 shell 时覆盖旧值。所有入口取同一 view。S/ConnectionWorkspace.tsx:225–248 在恢复时切对 shell 后仍用该共享视图。S/FileWorkspace.tsx:83–106 也只重新绑定活动 shell，不能据此认定独立 SFTP 标签丢失。

复现同主机同一连接开 X、Y 两窗格。X 选终端并留输入，Y 选并排，再切另一主机，从已连接点 X。检查 X 的 ID、data-view 和未发输入，再反向测试。预期各自回最后工作视图，当前 X 会继承并排。若产品把工作视图限定到连接级，需 Lead 对照 J11 明确该边界。监控经设置回并排符合 tests/e2e/ssh/u10-remote.spec.ts:136–144，不单列缺陷。

### 中 · U09 历史换目录后只恢复筛选，详情和返回位置丢失（J10.1、J10.3）

H/HomecliModule.tsx:412、428、2050–2069 按目录缓存 Options，以工具、目录及本地布局版本作为组件键。H/history/catalog.ts:10–22 只保存筛选、分组、排序与显示上限。H/history/HistoryPanel.tsx:50–78、107–112、198–205、239–254 把 chosen、滚动和触发按钮保存在组件内。换检出会重建它们，原地关闭详情的恢复逻辑无法跨重建使用。

复现 A 加载第二批，滚到第 18 条并打开详情，切 B 再回 A，重开历史。核对筛选与页窗仍在、详情身份和列表位置未恢复。建议只记来源标识及位置，重新授权、重新读取并匹配成功后再定位，不复用旧动作或正文。

### 中 · U14 / U09 图谱重新打开后深处选中行留在视口外（J15、J10.5）

C/CommitGraph.tsx:120–130、160–179、208–222、318–340 保存提交、文件、查询、范围等，未保存列表位置。仅 select 或 returnToGraph 置位后会滚到选中行。V/VersioningModule.tsx:649–660、706–710，V/sync/SyncPage.tsx:146–159 与 H/HomecliModule.tsx:2666–2686 均按条件卸载图谱。重新挂载时焦点到返回按钮，异步加载完没有重新定位。P7 prototype/js/core/git.js:222–224 显式定位目标。

复现窄栏滚到第 80 行，选提交与文件，退回图谱，再退出到变更并重开。比较同一提交按钮的 aria-pressed、可视矩形、列表 scrollTop 和焦点。预期至少让已选节点可见。tests/e2e/agents/u01-commit-graph.spec.ts:78–98 仅覆盖图谱内部返回。未据此声称内部 Escape 必然失败。

### 中 · 档案子目录跨页重名时显示普通保存成功（J05.8，按派发补查）

N/archives/ArchiveShelf.tsx:33–37、61–76、91–101、166–167 只把当前页 entries 交给 N/archives/directory.ts:28–41 判断重名。N/explorer/filesDeps.ts:40 每页 2000 项。N/attach.ts:40–53 转交 notes.attach，plugins/notes/src/engine/service.ts:376–384 对同内容返回 deduped，对不同内容取新名。调用方只取 path，统一提示已保存。没有覆盖原件的证据。

复现隔离档案子目录准备超过 2000 项，确认已有 example.txt 不在当前页。在当前页新建同名普通文件，分别用相同和不同正文。对照原文件所在页的冲突提示，核对实际路径、文件数及反馈。应在提交结果明确区分同名复用、改名和新增，不能依赖单页判重。

## 规范轴

**高影响既有差异 · SSH 标签关闭未绑定确认时的会话集合。** J11.5、J20 要求按确认范围断开。S/ConnectionWorkspace.tsx:317–345 新入口检查连接代次并传入确认的 ids。S/SshModule.tsx:424–434、442–452、954–964 的标签关闭仍只传 hostId。C/TabStrip.tsx:239–269、514 只保留标签 ID 和影响文字，执行时重新枚举并关闭当时全部符合条件的 shell。左端已有此路径，不能归因为本轮新增。隔离端令确认时只有 X，确认前让同主机新普通终端 Y 就绪，再确认，记录 shells.close 的 ID。预期集合变化应重新确认。静态可见缺少比对，尚未实证 Y 被关闭。

**中影响 · 档案类型改名没有同步重映射已打开的记录和目录。** N/archives/ArchivesViews.tsx:328–331 新增字段编辑时提交 v.name，旧单独改名入口 349–350 已有相同处理。plugins/notes/src/engine/archives/service.ts:274–289 移动类型目录后返回新类型路径。N/NotesModule.tsx:492–499、525–529、555–560、968、997–1003 与 N/tabs/shellState.ts:43–50 显示两段路径会回退到 openTarget，未走记录改名的 remapSelected。若索引含类型 index.md，还可能先打开普通 Markdown。复现打开类型 T 下 R 的子目录，另开类型标签从字段编辑改名 T2，切回 R，检查标签、目录与正文是否仍指旧路径。回调缺口确定，外部事件能否补偿待验。按 J05.6–8、J20 和项目一次替换约定核对，勿增加旧路径别名。

**接口与授权边界。** H/WorkbenchChanges.tsx:42–58 分开本机与目标机读取。plugins/homecli/src/engine/history/history-capabilities.ts:43、113 调整启动目标，engine/index.ts:1024–1030 在无布局定位时仍限制非工作台调用方。H/history/catalog.ts:92–112、217–232 重新核对来源与翻页。未发现仅凭同路径转为本机读取的直接证据。未验证跨端真实能力和权限。历史回执的单测结果只作线索，未移植为此 SHA 的结论。

## 其他票与剩余缺口

- U11 / J12 — A/OccurrenceHistory.tsx:31–38、58–68、97–117 明示本页筛选。A/KnowledgeReceipt.tsx:39–55、72–85 与 plugins/notes/src/engine/knowledge/jobs.ts:486–503 对应 occurrenceId 和 jobId。待用同一计划对照知识库及自动化两端的门槛、无变化、重试和手动执行后排期。
- U12 / J13 — W/plugins/PluginCenterModule.tsx:100–110 按期望启用状态筛选。W/gateway/ToolPolicyCatalog.tsx:133–148、386–392 在全目录统计勾选。先选来源 A 再筛 B，检查批量确认能辨认隐藏对象，取消后策略不变。未证实越权或误写。
- U13 / J14 — plugins/safe/src/ui/PersonalWorkspace.tsx:121–144、291–339、841–920 有遮蔽与异步处理。用合成账号连续切换、弹窗、返回、锁定，延迟旧请求，核对焦点、遮蔽、剪贴板清理和减少动效。未实测，不记录真实秘密。
- J19 / M01、M04 — 同数据、字体和视口核对 P7，测 1440、819/820/821 双向、390/320 及图谱容器 560 两侧，检查键盘、输入法、抽屉、滚动、四主题与减少动效。无视觉一致性结论。

## 阻碍与接续

本轮仅只读审查。未运行单测、E2E、类型检查、lint、安装、构建、打包、截图、真实终端或远端验证。未改工作树、业务报告或其他回执。以下由 Lead 在资源允许时逐条串行执行，沿用 task03 的 TEMP、TMP 与 NPM_CONFIG_CACHE，使用隔离 Core、SSH 测试端、临时 Git 仓库及资料库。上述特殊场景需另补断言，现有用例不代表覆盖全部复现步骤。

```powershell
pnpm exec vitest run plugins/homecli/test/history-catalog.test.ts
pnpm exec vitest run plugins/homecli/test/workbench-motion.test.tsx
pnpm exec vitest run plugins/ssh/test/workbench-motion.test.tsx
pnpm exec vitest run plugins/automations/test/runs-panel.test.tsx
pnpm exec vitest run packages/workbench/test/plugin-center.test.tsx
pnpm exec vitest run plugins/safe/test/personal-workspace.test.tsx
pnpm exec vitest run plugins/versioning/test/workbench-motion.test.tsx
pnpm exec vitest run packages/ui/test/commit-graph-selection.test.tsx
pnpm exec vitest run plugins/notes/test/archive-browser.test.tsx
pnpm exec vitest run plugins/notes/test/archive-directory.test.ts
pnpm e2e tests/e2e/agents/u09-homecli.spec.ts
pnpm e2e tests/e2e/ssh/u10-remote.spec.ts
pnpm e2e tests/e2e/agents/u01-commit-graph.spec.ts
pnpm e2e tests/e2e/agents/hc10-change-graph.spec.ts
pnpm e2e tests/e2e/workflows/automations-ux09.spec.ts
pnpm e2e tests/e2e/workflows/plugin-center-layout.spec.ts
pnpm e2e tests/e2e/workflows/gateway-availability.spec.ts
pnpm e2e tests/e2e/workflows/safe-tags.spec.ts
pnpm e2e tests/e2e/workflows/versioning-ux11.spec.ts
pnpm e2e tests/e2e/workflows/u04-notes.spec.ts
```

## Lead 验收

Lead 已核实派发与交回，移交[复核记录](../../../../dev/changes/2026-12-12-workbench-ui-ux/review.md)。
