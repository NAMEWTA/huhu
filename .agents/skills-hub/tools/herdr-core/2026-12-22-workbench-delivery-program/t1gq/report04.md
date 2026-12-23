REQUEST_CHANGES

# A07 独立只读审查

`t1gq`（`codex-review-2`）按 `task04.md` 核对 `t1gn/task06.md`、`t1gn/report06.md` 和 `feat/a07-tasks-conflict-drafts`。比较 `de53933bdad7d6d2394f44dac42ee35c5ba1a96a..7704b669c7ecf388aa3f693b7c601d77b4c375bb`。基准为直接父提交及合并基点，以下源码行号均指目标提交。

发现 **2 项 Blocker、4 项 Major、1 项 Minor**。桌面断线后快速输入可能丢失，恢复的旧详情草稿还会清掉另一条快速输入。建议暂缓合入。以下反例来自代码路径推演，尚未在运行中的宿主复现。

## Blocker

### B1 桌面快速输入在写稿失败后仍可无保护退出

- `plugins/tasks/src/ui/task-drafts.ts:23-32,62-80`、`plugins/tasks/src/shared/write-queue.ts:5-13`、`plugins/tasks/src/ui/TaskQuickAdd.tsx:34-63,71-77,188`。桌面只调用引擎。失败后队列释放，钩子只记失败标志和提示，重试入口只针对读取。输入处理没有处理写入返回的 false，最新内容只留在组件 Map。
- `plugins/tasks/src/ui/TasksModule.tsx:96-111,118-131,492-494`、`plugins/tasks/src/ui/detail-draft.ts:79-81`。让快速输入就绪、不打开详情，令引擎不可达或让下一次草稿写入失败，再输入新文本。此时模块离开和退出只问详情，详情不存在即放行。退出或连接代次变化导致重挂载后，重新读取只能得到旧值。阻止建单不能保护这次输入。
- 应让未落盘内容跨引擎重连保留并在恢复后按库、资源、修订补写，未成功前保护退出或提供可靠的本机落点。补测写失败、无后续击键、退出及重连后回读。现有 `plugins/tasks/test/task-drafts-engine.test.ts:41-60` 是先写成功再重启，`tests/e2e/workflows/tasks-conflict-drafts.spec.ts:24-47` 全程引擎在线。

### B2 提交从存储恢复的详情 A 会删除无关的快速草稿 B

- `plugins/tasks/src/ui/TasksModule.tsx:170,672-680,1239-1248`、`plugins/tasks/src/ui/TaskEditor.tsx:314-322,395-406`、`plugins/tasks/src/ui/TaskQuickAdd.tsx:56-63,78`。
- 快速栏留空，打开新建详情，填写 A 后取消并重载。回到同一页面，在快速栏输入 B，点加号。内存中的 detailsDrafts 已空，打开动作捕获 B 当前修订的清空回调。详情加载完成后用存储中的 A 替换初值，回调仍指向 B。确认创建 A 时，B 的修订未变且没有 attempt，清空条件成立，B 也从持久层消失。
- 清理必须绑定实际带入详情的快速草稿来源和修订。独立恢复的 A 不能消费 B。两种宿主均应断言仅创建 A，快速栏当场及重载后仍显示 B。

## Major

### M1 快速创建的晚到回执可覆盖同一会话新挂载实例的草稿

`plugins/tasks/src/ui/TaskQuickAdd.tsx:37-44,56-63,84-101,185-188`、`plugins/tasks/src/ui/task-drafts.ts:9-21,115-132`、`packages/workbench/src/engine-client/client.ts:11-18`。让 A 的原键核对停在回执或任务回读，卸载后用同一有效 endpoint 重挂载，在仍可编辑的快速栏输入 B，再返回 A 的成功回执。卸载只把 writable 置为 false，第 91 行只拦截尚需发起创建的分支。旧实例仍能按旧 Map 的 A 清空同一资源并调用 onCreated，异常分支也可能回写旧值。浏览器的 endpoint 比较无法识别同一会话的不同挂载，桌面也没有浏览器失效信号。应校验挂载及当前资源所有权，晚到结果不得改写新草稿。补测延迟成功、失败及再次重开，区别于 `plugins/tasks/test/task-quick-add.test.tsx:272,294` 的先失败再重开和只读切换。

### M2 新建详情在空标签框按 Enter 仍可隐式建单

`plugins/tasks/src/ui/TaskEditor.tsx:802-810,854-882,903-910,1325-1334`、`packages/ui/src/components/Dialog.tsx:330-344`、`packages/ui/src/components/ui.tsx:87-90`。填合法标题后，焦点移到空标签输入框按 Enter，或添加标签后再按一次 Enter。标题框防护未覆盖这里，标签框仅在非空时阻止默认行为。原生表单可激活通过 form 属性关联的提交按钮，onSubmit 无条件调用 save，进而执行 `TaskEditor.tsx:737-741`。应阻止字段隐式提交，保留对确认按钮的键盘激活和快速栏已有的明确 Enter 发送。补真实浏览器用例，确认按键后创建数为零，激活按钮后为一。

### M3 桌面完整抢救文本超过宿主上限会误报复制成功

`plugins/tasks/src/ui/task-fields.ts:40-43`、`plugins/tasks/src/ui/TaskEditor.tsx:761,1270-1275`、`packages/ui/src/components/clipboard.tsx:9-19`、`apps/desktop/src/preload/index.ts:95`、`apps/desktop/src/main/index.ts:724-730`。正文允许超过 100000 个字符（`packages/contracts/src/dto/task.ts:84`）。例如用 100000 个普通字符作正文，拼上字段名后即超限。主进程直接返回，未写剪贴板，IPC 正常兑现，组件却显示“已复制”。用户随后放弃本地修改会丢失抢救内容。应按完整序列化文本处理上限，给出真实失败反馈和可完整取回的途径，禁止截断后报成功。补宿主边界及剪贴板内容回读，现有短文本成功与抛错模拟不能覆盖静默返回。

### M4 创建已落盘但响应丢失时，随单提醒被跳过并失去草稿

`plugins/tasks/src/ui/TasksModule.tsx:1220-1237`、`plugins/tasks/src/ui/TaskEditor.tsx:597-603,737-747,949,1340`。新任务设置未来提醒，服务端建单成功但客户端未收到响应，onCreate 在等待创建时抛出，未进入 reminder.save。重开后按原键查到成功并读回任务，直接清稿并关闭。通用“请在详情核对提醒”提示无法找回已清除的计划时间。应保留待核对的提醒意图和时间，确认提醒状态后只处理提醒，避免重建任务或重复添加提醒。补测创建成功丢响应、恢复后任务仅一条且提醒有结果或仍能按原时间继续处理。

## Minor

### N1 详情重试单测的固定键无法识别换键回归

`plugins/tasks/test/tasks-module.test.tsx:96,2512-2553` 将 createRequestId 固定为同一个字符串。即使恢复时重新生成键，原键断言仍可能通过。建议每次生成不同值，并对照首次请求、落盘、查询和重提四处实际键。新增 E2E `tests/e2e/workflows/tasks-conflict-drafts.spec.ts:95-99,112-130` 捕获真实键并检查顺序和写入次数，能弥补此盲点，但尚未运行。

## 规格与安全核对

依据任务票 07、`spec.md:15`、`plugin-experience-blueprint.md:18,34-36`、`adversarial-review-codex-r3.md:19`、根 AGENTS 及原型 `views-business.js:127`、`app.js:2018`。

- B8 冲突区使用 KeyValueGrid 和 ConflictResolver，无裸 JSON 或只读文本框。普通复制拒绝可反馈，取消离开保留比较和编辑，重提以最新版本为基线。`plugins/tasks/src/ui/detail-draft.ts:25-31` 和 `plugins/tasks/src/ui/TaskEditor.tsx:536-556,617-632,692-704,1122-1155,1262-1285` 保留非重叠修改，已完成回执可从完整草稿补回发送期间撤回原值的字段。长文本例外见 M3。
- 新建详情失焦、关闭、离开走留稿，已有标题和正文失焦走队列，切换及离开走 flush，写前复查权限（`plugins/tasks/src/ui/TaskEditor.tsx:418-486,593,648-650,681-690,1156-1160,1290-1305,1344-1346`）。未见直接破坏 `alignment-workbench.spec.ts:137-144,177-195` 或 `h5-navigation.spec.ts:180-246` 的入口及选择器。
- 既有 H5 T2 需单独验证。`tests/e2e/workflows/h5-navigation.spec.ts:257-279` 的核对和恢复按钮仍在，但第 260-261 行关闭详情后等待“继续编辑”。`plugins/tasks/src/ui/TaskDetail.tsx:202`、`TasksModule.tsx:470-486`、`TaskEditor.tsx:475-487` 的普通详情关闭路径受控保存，未找到该确认按钮。基线也有这一差异，未判为本次新增回归。请 Lead 对照基线及候选实跑，核实失效前正文确实尚未写回。
- Web 资源使用 `packages/workbench/src/state/browser-drafts.ts:7-23,43-55` 的库和身份键、活动端点检查，模块按库、身份、会话重挂载。未见跨身份直接读写。K06 通过 `packages/workbench/src/engine-client/client.ts:104-111` 及 `packages/kernel/src/dispatcher.ts:223-246` 查原回执。仅无 operationId 且查询返回 NOT_FOUND 才进入原键重试路径，未视作成功。其他查询异常或未决状态阻止重发，成功后再核对任务 ID 和最新版。同会话卸载例外见 M1。
- 桌面能力清单 `plugins/tasks/huhu-plugin.json:38-39` 与 `plugins/tasks/src/engine/index.ts:109,754`、`local-drafts.ts:7-74` 一致。描述符仅桌面、不可开放、默认不开放，处理器复查调用方、信号和授权，写前检查只读。资源名经限制和摘要映射，逐层检查目录及文件类型、硬链接和提交前状态。固定目录由 `plugins/versioning/src/engine/repo.ts:48,170`、`packages/vault/src/paths.ts:18-19`、`packages/vault/src/package/package.ts:38` 排除同步与备份。未实测链接及竞态。

## 规范与测试证据

- Windows 下对固定提交执行 git rev-parse、merge-base、diff --stat、diff --name-only、diff --check、show、grep。范围为 23 个文件，+1176 / −269，均在授权路径，diff --check 退出码 0。WriteQueue 已迁至 shared，未见旧路径、兼容别名、新增 any、TODO 或新增 UI 深层导入。原有 @huhu/ui/controls 导入未新增。TaskEditor 仍保留主流程。
- `plugins/tasks/src/ui/TaskDispatchPanel.tsx:297,455,574` 按内容挂载状态，`TaskGraphView.tsx:110-147` 等待非零宽度并监听尺寸。已核对 5 份单测差异。派发断言覆盖空状态，图测试检查零宽不布局及首次可见后布局和取景，引擎测试使用真实临时库和 HTTP，快速栏及模块测试覆盖原键、切身份、撤权、复制与撤回。新增 E2E 三例有文件、任务、表格、剪贴板及请求序列断言，未覆盖桌面真正断线重开。
- 实施者回执自报 5 文件 152 项通过。独立审查仅做静态核对，未运行单测、E2E、类型检查、构建或截图。差异检查通过，无运行中验证。返修后请 Lead 串行验收新增 spec、alignment 组合 02 和 H5 U16、T2，并补上述边界反例。

## Lead 验收

- 清单决定：`done`（采纳全部 7 项审查意见：B1/B2 Blocker + M1/M2/M3/M4 Major + N1 Minor；已派发 `t1gn/task07.md` 在 `feat/a07-tasks-conflict-drafts` 逐项返修并补齐回归测试后复审）。
