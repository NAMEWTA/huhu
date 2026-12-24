# 派发回执

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- terminal_address — `t1gn`
- task — `task06.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gn\task06.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gn\report06.md`
- 业务票据和验收 — `D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-22-product-perfection-overhaul\tasks\07-tasks-visual-conflict-and-host-drafts.md`（Lead 独占维护）
- 执行结果 — done（待独立复审及 Lead 验收）

## 成果与运行指针

- 工作目录 — `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-1`，`feat/a07-tasks-conflict-drafts`。
- 提交 — `7704b669c7ecf388aa3f693b7c601d77b4c375bb`，直接父提交 `de53933bdad7d6d2394f44dac42ee35c5ba1a96a`。初始、提交后工作区均干净。未推送、合并或改动业务验收材料。
- 范围 — `plugins/tasks/**` 与 `tests/e2e/workflows/tasks-conflict-drafts.spec.ts`，共 23 个文件。未改 `alignment-workbench.spec.ts`、共享原语、浏览器草稿实现、preload 或锁文件。A19 的编辑器拆解与列表虚拟化留待原票。
- 已对照 A07、规格、蓝图 B8 与第二节第 3 条、R3 M05 及离线原型 `32a9bf4d` 的任务视图与失焦事件。实施前按 Modern Web Guidance 完成检索与读取，核对表单提交、对话框焦点、复制反馈和本地存储。

### 行为和证据

1. `src/ui/TaskEditor.tsx` 与 `task-fields.ts` 复用 `ConflictResolver`、`KeyValueGrid`。按字段显示本地拟提交值和服务器最新值，保留三方合并、采用新版和重提。可通过宿主剪贴板复制完整本地草稿并查看成功或失败反馈，可取消离开、留在编辑器继续核对。冲突区不展示原始 JSON 或文本框。
2. 新建表单失焦、关闭、检查点和离开只留草稿，明确提交才调用 `tasks.create`。快速添加保留主动发送、输入法保护、分类与日历作用域。已有任务继续失焦、切换与离开受控写回，冲突、未决写入及撤权时保护本地内容。回执等待期间的新输入及撤回到原值的字段都保留。
3. `src/ui/task-drafts.ts`、`TaskQuickAdd.tsx`、`TasksModule.tsx` 对 Web 直接使用 `browserDraftStorage(endpoint, resource)`，由资料库与 `draftScopeId` 隔离，并按会话重建编辑状态。桌面复用插件引擎，不扩大 preload。`src/engine/local-drafts.ts`、`index.ts` 和 `huhu-plugin.json` 注册 `tasks.drafts.read/write`，描述符设为 `desktopOnly: true`、`exposable: false`、`defaultExposed: false`，区分读写权限，校验调用方、资料库可写性和路径。固定目录 `.huhu/local/task-drafts/`，按资源散列文件名，拒绝异常链接。将原 `WriteQueue` 移至 `src/shared`，引擎与桌面草稿复用，原路径已移除。
4. 业务写入前先留原 `intentKey` 与待送内容。原身份恢复后先用 `EngineClient.readOperation` 按能力和原键查询 `/api/v1/operations`，完成后核验任务 ID 并 `tasks.read` 取最新版本。已确认且无后续改动才清稿，未确认或回执不匹配时不重发。无已知操作 ID 且原键明确返回 `NOT_FOUND` 时，更新需确认最新版本再重提，创建需主动核对并重试，均沿用原键。
5. `TaskDispatchPanel.tsx` 移除无内容状态节点。`TaskGraphView.tsx` 在容器可测量后按实际宽度布局，首帧零宽不提交虚假尺寸。

### 验证记录

验证对象为上述提交对应的暂存内容。Windows 11 Pro 10.0.26300、Node v24.21.0、Vitest 3.2.7。按要求设置 `TEMP`、`TMP` 为 `D:\Document\code\huhu\temp\win-tmp`，`GIT_CEILING_DIRECTORIES` 为 `D:\Document\code\huhu\temp`。启动前和运行中复测内存及 C、D 卷，NTFS 无 inode 占用数据。最终一轮各步骤启动前可用物理内存 33.7–34.1 GiB，运行中抽测最低 33.0 GiB。C 卷剩余 43.1 GiB、使用率 81.8%，D 卷剩余 249.3 GiB、使用率 73.2%。

互斥入口 `$slot = 'D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program'`。下表每行单独串行执行 `node "$slot\with-verify-slot.mjs" -- "$slot\bin\pnpm.cmd" --config.verify-deps-before-run=false exec vitest run plugins/tasks/test/<文件>`。

| 文件 | 最终通过 | 覆盖 |
| --- | ---: | --- |
| `tasks-module.test.tsx` | 96 | 新建与既有任务、切换、撤权、版本冲突、复制、Web 身份和资料库隔离、原键查询与恢复 |
| `task-quick-add.test.tsx` | 15 | 主动发送、焦点、原键、回读、保留新输入与回查途中撤权 |
| `task-drafts-engine.test.ts` | 1 | 实际引擎、本机文件、重启、外部与只读拒写、清除、桌面串行读写及真实 HTTP 创建和更新回查 |
| `task-graph-view.test.tsx` | 30 | 初始零宽、首次可见布局与取景等 |
| `dispatch-panel.test.tsx` | 10 | 派遣状态、无空占位等 |

- 最终 5 个文件共 152 项通过，失败 0，跳过 0，仍在执行 0。结论仅覆盖所列定向场景。
- 定向检查统一用 `node "$slot\with-verify-slot.mjs" -- node <脚本及参数>`。`node_modules/oxfmt/bin/oxfmt --write <本次 TS/TSX>`、`node_modules/oxlint/bin/oxlint -c oxlint.json --format json <本次 TS/TSX>` 覆盖 22 个文件，Oxlint 零诊断。`scripts/check-css-classes.mjs` 和 `scripts/check-css-duplicates.mjs` 均通过。`git diff --cached --check`、提交后差异检查通过。
- 首次失败与修复依据 — 任务图 29/30，测试观察器错误触发第三方画布观察器，改为只触发任务容器。快速添加 12/13，发送期间禁用归属控件导致焦点丢失，保留其焦点和后续输入。工作台 89/91，新建命令早于草稿就绪，改在就绪后注册。日历重试补齐原键查询回执并核对原键与日期。Oxlint 首次报告控制字符区间及未用导入，已更正。复验通过，后续新增回归用例计入上表。
- 非阻断输出 — 包装脚本的 Node DEP0190、Vitest workspace 弃用提示，以及部分既有交互场景的 React act 提示。

## 阻碍与接续

无实施阻塞。桌面写稿依赖本机引擎可用且资料库可写，存储失败在界面提示并阻止未留存意图的业务提交。Web 需原身份及原浏览器存储仍在。真实宿主剪贴板、断线、桌面渲染和窄屏交互待 Lead 验收。

按派发约定仅编写 E2E，未运行 E2E、截图、构建、打包、全仓类型检查、全仓 lint、knip 或全量单测。请 Lead 使用隔离桌面及单 worker 串行执行以下用例。

| Spec | 用例 |
| --- | --- |
| `tests/e2e/workflows/tasks-conflict-drafts.spec.ts` | 桌面新建失焦和关闭只留本机草稿，重新打开确认后只创建一次 |
| 同上 | 任务并发编辑逐字段对比，可复制完整草稿、取消离开并基于最新版重提 |
| 同上 | Web 断线留稿切换身份不可见，原身份重连先按原意图查回执再核对新版本 |
| `tests/e2e/workflows/alignment-workbench.spec.ts` | 组合 02 新建分类任务后在窄屏编辑原任务，断线回放一次并拒绝撤权后的离线写入 |
| `tests/e2e/workflows/h5-navigation.spec.ts` | T2 会话失效后按原 Key 显式恢复正文 |

## Lead 验收

- 清单决定：已核对提交 `7704b669c` 与独立审查报告 [t1gq/report04.md](../t1gq/report04.md)（`REQUEST_CHANGES`：2 Blocker + 4 Major + 1 Minor）。暂不合入整合分支，现派发 `t1gn/task07.md` 逐项返修后复审。
