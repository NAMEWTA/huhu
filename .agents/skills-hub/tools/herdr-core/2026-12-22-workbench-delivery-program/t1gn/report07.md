# 派发回执

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- terminal_address — `t1gn`
- task — `task07.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gn\task07.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gn\report07.md`
- 业务票据和验收 — `D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-22-product-perfection-overhaul\tasks\07-tasks-visual-conflict-and-host-drafts.md`（Lead 独占维护）
- 执行结果 — done（待独立复审及 Lead 验收）

## 成果与运行指针

- 审查依据 — `t1gq/report04.md` 的 B1、B2、M1、M2、M3、M4、N1。七项均已实施返修并补回归，复审结论由审查方和 Lead 给出。
- 工作目录 — `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-1`，分支 `feat/a07-tasks-conflict-drafts`。
- 追加提交 — `21c49f05fb474118fa5536ec263998c89bd4ea90`，直接父提交 `7704b669c7ecf388aa3f693b7c601d77b4c375bb`。提交树与复验差异一致，`git diff --cached --check`、`git diff --check HEAD^ HEAD` 均通过，提交前已核对清单，提交后 `git status --short` 为空。
- 改动限于 `plugins/tasks/src/ui/` 下 5 个文件、`plugins/tasks/test/` 下 2 个测试文件和 `tests/e2e/workflows/tasks-conflict-drafts.spec.ts`。无宿主、共享 UI、锁文件、业务验收资料或 alignment 用例改动。未合并、未推送。
- 实施前按 Modern Web Guidance 检索并读取了表单、输入法、剪贴板、隐私和时间处理指南。

### 七项返修及回归

| 项目 | 修复与依据 | 单测证据 |
| --- | --- | --- |
| B1 | `task-drafts.ts` 与 `TasksModule.tsx` 按桌面资料库和资源保留最新修订，跨客户端串行写入。只有当前待写记录的成功回执才释放保护。连接代次变化时立即补写，仍失败时每 3 秒重试，无需新输入。模块离开、退出与关窗在未落盘时受保护。 | `tasks-module.test.tsx:2625,2812` 验证连续失败、代次切换、守卫拦截、无按键补写、重开回读、旧修订迟到与另一资料库同资源隔离。 |
| B2 | `TaskQuickAdd.tsx`、`TasksModule.tsx`、`TaskEditor.tsx` 将实际带入的快速输入资源与唯一修订随详情留存。恢复时以原始来源覆盖本次打开时的绑定，移除重复的详情内存缓存。只有来源和修订一致且没有未决操作时才清空。 | `tasks-module.test.tsx:2657` 在桌面和 Web 分别断言仅创建 A，快速稿 B 当场和重开后都保留。原有同来源与后续新输入用例仍通过。 |
| M1 | 快速栏按挂载和资源登记操作令牌，卸载时撤销。在查询、回读、写回、错误处理及创建通知前复核所有权。 | `task-quick-add.test.tsx:310` 在同一有效 endpoint 下重挂载，分别延迟原意图查询和任务回读的成功与失败，验证新稿内容、存储、再次重开和通知次数。 |
| M2 | 在新建表单阻止原生隐式提交，空标签 Enter 不建单，非空 Enter 添加标签。确认按钮使用原生按钮激活，快速栏明确发送保留。 | `tasks-module.test.tsx:2681` 覆盖空标签、加标签后回车、原生提交与明确建单。对应桌面 E2E 加入逐次回读 0 条、确认按钮 Enter 后仅 1 条且标签正确的断言。 |
| M3 | 已核对 `apps/desktop/src/main/index.ts:724-755`。按包含字段名的完整文本判断长度。超过 100,000 字符时跳过宿主复制，提示未复制，提供 `saveTextFile` 完整另存及取消、失败、成功反馈。 | `tasks-module.test.tsx:2706` 覆盖完整文本恰好 100,000 字符的复制回读，及正文 100,000 字符拼接后超限、宿主复制零调用、取消另存后重试、导出全文相等。 |
| M4 | 建单前持久化提醒意图与原时间。查得原任务已创建后先保留任务 ID，按该任务分页核查提醒。相同时间已存在就不再添加，缺失时复用原提醒意图补写。查询或补写失败保留原稿和续办入口，已确认的任务不会再建单。 | `tasks-module.test.tsx:2749` 验证缺失、第二页已有、核对失败后重开、补写已落盘但回执丢失四种情况。均只请求一次建单，并核对最初的提醒时间、标识及实际写入次数。 |
| N1 | `createRequestId` 测试替身改为每次递增，连续不同业务操作验证不同键。 | `tasks-module.test.tsx:2528-2561` 取出首次更新请求键，逐项比对落盘草稿、原操作回查和基于新版本重提，并断言只生成过一个键。 |

### 验证记录

Windows 11 Pro 10.0.26300，Node v24.21.0，Vitest 3.2.7。设置 `TEMP`、`TMP` 为 `D:\Document\code\huhu\temp\win-tmp`，`GIT_CEILING_DIRECTORIES` 为 `D:\Document\code\huhu\temp`，前置派发目录的 `bin`。最后一轮每步启动前可用物理内存 33.7–33.8 GiB，运行中抽测最低 33.2 GiB。C 卷可用 43.1 GiB、使用率 81.8%，D 卷可用 249.3 GiB、使用率 73.2%。NTFS 无 inode 使用率数据。

`$slot = 'D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program'`。每行分别通过 `node "$slot\with-verify-slot.mjs" -- "$slot\bin\pnpm.cmd" --config.verify-deps-before-run=false exec vitest run plugins/tasks/test/<文件>` 互斥串行运行。

| 单测文件 | 最终通过 |
| --- | ---: |
| `tasks-module.test.tsx` | 107/107 |
| `task-quick-add.test.tsx` | 19/19 |
| `task-drafts-engine.test.ts` | 1/1 |
| `task-graph-view.test.tsx` | 30/30 |
| `dispatch-panel.test.tsx` | 10/10 |
| `task-reminder-plans.test.tsx` | 17/17 |

- 最终 184 项通过，失败 0、跳过 0、仍在执行 0。追加第六个文件是因为修改了提醒列表读取及提醒写入逻辑。
- 首轮工作台 103/105 通过。递增键暴露分类移动与批量状态两个旧断言仍期望首键，实际第二个独立操作为 `intent-2`。按实际独立意图顺序更新断言，复验 105/105，再加入跨库旧回执和提醒补写回执丢失用例后为 107/107。
- `node "$slot\with-verify-slot.mjs" -- node <脚本及参数>` 逐项运行 `node_modules/oxfmt/bin/oxfmt --write <8 个变更文件>`、`node_modules/oxlint/bin/oxlint -c oxlint.json --format json <8 个变更文件>`、`scripts/check-css-classes.mjs`、`scripts/check-css-duplicates.mjs`。Oxlint 零诊断，两项 CSS 检查通过。
- 非阻断提示包括 Node DEP0190、Vitest workspace 弃用提示和部分既有交互场景的 React act 提示。

## 阻碍与接续

没有实施阻塞。桌面写入失败期间保存在渲染进程内存中，可跨组件重挂载与引擎重连，不能保证进程被强杀或断电后的恢复。断线故障、剪贴板边界及另存文件在组件测试中使用宿主替身，真实引擎单测另行验证本地文件与回执。系统剪贴板、原生保存窗口和实际键盘操作待 Lead 验收。

按派发与仓库分工，未运行 E2E、构建、打包、截图、全仓类型检查、全仓 lint、knip 或全量单测。请 Lead 使用隔离桌面、单 worker 串行验收。独立审查还指出 H5 T2 预期的“继续编辑”与基线普通关闭路径可能不一致，建议同时核对基线与候选，确认会话失效前的正文确未写回。

| Spec | 用例 |
| --- | --- |
| `tests/e2e/workflows/tasks-conflict-drafts.spec.ts` | 桌面新建失焦和关闭只留本机草稿，重新打开确认后只创建一次 |
| 同上 | 任务并发编辑逐字段对比，可复制完整草稿、取消离开并基于最新版重提 |
| 同上 | Web 断线留稿切换身份不可见，原身份重连先按原意图查回执再核对新版本 |
| `tests/e2e/workflows/alignment-workbench.spec.ts` | 组合 02 新建分类任务后在窄屏编辑原任务，断线回放一次并拒绝撤权后的离线写入 |
| `tests/e2e/workflows/h5-navigation.spec.ts` | T2 会话失效后按原 Key 显式恢复正文 |
| 同上 | U16 网页任务草稿跨越横竖屏与导航断点，保存后桌面从同库读回 |
| `tests/e2e/workflows/tasks-layout.spec.ts` | U05 详细新建带前置和提醒，提醒结果不明只核对原提醒 |

## Lead 验收

- 清单决定：复审 [t1gq/report05.md](../t1gq/report05.md) 确认首审 7 项原反例均已修复，仅新增 R1/R2/R3 3 项 Major 与 R4 1 项 Minor。已派发 `t1gn/task08.md` 做最小外科修复后终审。
