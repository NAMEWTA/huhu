# t27z 阶段一候选全量 E2E 归因与修复

候选为 `214c808b9e87ead2aeceba67417a7b069af11243`，基线为 `662f6b8f`。处理分派的 12 项失败，共 1 项 A、11 项 C（第 11、21 项的具体触发机制待 E2E 复核）。修改 9 份 E2E 与 1 份性能夹具。

| 编号 | 分类 | 根因与修复 | 改动文件 | 验证 |
| --- | --- | --- | --- | --- |
| 8 | C | 主线和候选均在分类路径之后渲染可获焦的行尾「…」，见 `plugins/tasks/src/ui/TaskRows.tsx:96` 与 `packages/ui/src/components/SwipeActionRow.tsx:220`。候选修改了点击过滤和显隐样式，焦点次序相同。测试曾期待一次 Tab 跨过「…」。现在逐步核对路径、行尾操作、下一行完成控件，保留滚动与帧间隔断言。 | `tests/e2e/perf.spec.ts:283` | 格式通过；浏览器 Tab 顺序待 E2E。 |
| 9 | C | `tests/perf/scale-vault.ts:65` 的原夹具直接把未解析对象传给 `TasksService.create`，缺少 `plugins/tasks/src/engine/service.ts:370` 消费的 `prerequisiteIds`。夹具、服务和 `packages/contracts/src/dto/task.ts:101` 的默认值在主线与候选相同。现复用同文件滚动夹具使用的 `TaskWritableSchema.parse`。 | `tests/perf/scale-vault.ts:65` | 缩小夹具 2/2 通过。主线夹具重现同一异常，修正后验证 2 条任务正文实际写入。 |
| 10 | C | `plugins/ssh/src/ui/HostDirectory.tsx:289` 在主线和候选均将 `data-layout` 放在列表的布局容器上。失败日志中的 `ul` 只提供列表语义。现核对网格标签选中、容器布局属性、选区以及桌面和 Web 的移动结果。 | `tests/e2e/ssh/host-records.spec.ts:73` | 格式通过；双端交互待 E2E。 |
| 11 | C | `plugins/ssh/src/ui/HostDirectory.tsx:314` 的右键处理器在内层内容容器，`plugins/ssh/src/ui/ssh.css:23` 的外层列表项有内边距且子项不保证覆盖整行，两处在主线和候选相同。快照保留正确选区且没打开菜单。改为右键点击 Gamma 的主机名，继续验证单项操作、置顶、焦点回归、排序和部分删除。 | `tests/e2e/ssh/host-records.spec.ts:142` | `plugins/ssh/test/workbench-motion.test.tsx` 9/9 通过，覆盖主机排序，右键路径待 E2E。 |
| 12 | C | 快照已显示凭据、截止日、有效状态和保存成功。首次失败的 `row` 定位与 `packages/workbench/src/gateway/SshHostGrants.tsx:199` 实际的 `listitem` 语义不符，该文件在主线和候选相同。现按列表项验证期限、授权落盘、撤销焦点和恢复。 | `tests/e2e/ssh/management-grants.spec.ts:30` | 格式通过；授权往返待 E2E。 |
| 13 | C | 候选快照仍停留在「分组管理」，重连文本存在于隐藏会话面板。主线和候选的 `plugins/ssh/src/ui/SshModule.tsx:614` 均在设置打开时隐藏会话，而 `:634` 在会话内显示重试。现于断线前切入真正的连接标签，在活动会话内检查第二次重试、取消和 Engine 结果。 | `tests/e2e/ssh/settings.spec.ts:147` | 格式通过；真实重连时序待 E2E。 |
| 14 | C | `plugins/ssh/src/ui/TerminalHighlightSettings.tsx:50` 与 `:95` 在主线和候选均用行尾「…」揭示删除入口，再打开确认框。旧测试在 fieldset 内找直接删除键。现按规则正文识别第三条，走揭示、确认和删除，继续验证回读、清空及保存。 | `tests/e2e/ssh/settings.spec.ts:248` | `plugins/ssh/test/workbench-motion.test.tsx` 9/9 通过，其中确认用例覆盖安全焦点、取消和删除。 |
| 15 | C | `packages/workbench/src/shell/AppShell.tsx:272` 在两版本切离时均保留打开的 SSH 页签。`plugins/ssh/src/ui/SshModule.tsx:942` 的「稍后核对」状态也相同，切回时快照显示手动核对入口。现验证切回后由该入口重新打开同一提示，保留刷新、拒绝和仅本次信任的断言。 | `tests/e2e/ssh/trust.spec.ts:469` | 格式通过；指纹提示恢复和信任存储待 E2E。 |
| 19 | A | 已确认原型 `.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/prototype/app.js:397` 和 `plugins/tasks/src/ui/TaskCalendar.tsx:59`、`:94` 改为月格里的标记点与日任务行里的纯文字。现核对单行同时展示两种可见标记、月格两个可见点与无障碍名称，保留后续提醒流程。 | `tests/e2e/workflows/automation-center.spec.ts:990` | `plugins/tasks/test/tasks-module.test.tsx` 定向 3/3 通过，含同日双标记、翻月和选日创建。 |
| 20 | C | `packages/workbench/src/gateway/McpSourcesPanel.tsx:307`、`:441` 在主线和候选均需确认才调用注销。失败快照还显示账号已绑定。现确认对话框中的目标服务后提交，再核对未绑定及完整回环只交换一次。 | `tests/e2e/workflows/mcp-aggregation.spec.ts:955` | 格式通过；带系统凭据宿主的登录和注销待 E2E。 |
| 21 | C | `plugins/ssh/src/ui/RemoteTextEditor.tsx:100` 的查找、替换通过下一帧将焦点交回正文，`:266` 的跳行依赖受控行号。该文件在主线和候选相同。失败轨迹中替换后立即填行号，随后跳行一直禁用，符合前一帧焦点回收的竞态。现先观察正文焦点及查找和替换的选区，再核对行号值与跳行及写入结果。 | `tests/e2e/workflows/ssh-workspaces.spec.ts:1040` | 格式通过；焦点竞态与写回结果待 E2E。 |
| 26 | C | `plugins/tasks/src/ui/TaskEditor.tsx:180` 的关闭分支在主线和候选相同。详细新建按 Esc 收起并保留草稿，「放弃修改」属于已有任务的编辑流程。保留选择框度量、跨年月日选择和原生回退，改为验证 Esc 收起以及重开时保留任务类型和截止日期的年份。 | `tests/e2e/workflows/window-chrome-select.spec.ts:203` | `plugins/tasks/test/tasks-module.test.tsx` 定向 3/3 通过，含详细草稿回用相关用例；本浏览器路径待 E2E。 |

## 需 Lead 运行的 E2E

在整合候选上使用 `pnpm e2e <spec> -g '<用例名>' --workers=1` 串行运行。第 8 项在 CI 环境用 `HUHU_PERF_STRICT=1` 启用帧间隔门槛。第 20 项沿用原验收的系统凭据宿主与 `HUHU_MCP_KEYRING_ACCEPTANCE=1`。

| 编号 | spec 路径 | `-g` 用例名 |
| --- | --- | --- |
| 8 | `tests/e2e/perf.spec.ts` | `任务列表 1,000 行滚动：没有超过 50 ms 的长任务` |
| 9 | `tests/e2e/perf.spec.ts` | `scale-vault（10,000 篇笔记 / 1,000 任务 / 1,000 档案）：打开到文件树可用 ≤ 6 s；索引在后台完成；Engine 内存 ≤ 600 MiB` |
| 10 | `tests/e2e/ssh/host-records.spec.ts` | `A01 SSH 主机目录在桌面和 Web 按账号标签筛选，网格保留选区并移动所选` |
| 11 | `tests/e2e/ssh/host-records.spec.ts` | `A01 SSH 目录右键保留选区，手动排序与部分删除可回读` |
| 12 | `tests/e2e/ssh/management-grants.spec.ts` | `SSH 网关按 MCP 凭据授予到期管理权、拒绝过期草稿并支持撤销恢复` |
| 13 | `tests/e2e/ssh/settings.spec.ts` | `H10\.2 非预期断线显示下一次重连并允许取消` |
| 14 | `tests/e2e/ssh/settings.spec.ts` | `H10\.1 保存并排序跨行终端高亮规则，命令补全和锁定工具栏仍可用` |
| 15 | `tests/e2e/ssh/trust.spec.ts` | `SSH 首次指纹可重新打开，拒绝与仅本次信任均不写记录` |
| 19 | `tests/e2e/workflows/automation-center.spec.ts` | `任务月历选日创建和统一提醒` |
| 20 | `tests/e2e/workflows/mcp-aggregation.spec.ts` | `P4 桌面来源页面完成回环 OAuth 登录并注销` |
| 21 | `tests/e2e/workflows/ssh-workspaces.spec.ts` | `H6\.3 远端编辑保持权限和文本格式，版本冲突保留两份内容` |
| 26 | `tests/e2e/workflows/window-chrome-select.spec.ts` | `P01 选择框中线、月年导航与原生回退` |

## 未完成或不确定

- 第 11 项轨迹未记录实际命中的 DOM 节点，需在 Lead 的 E2E 确认主机名右键成功打开菜单。
- 第 21 项轨迹没有 `activeElement` 采样，替换后的异步焦点回收是最符合证据的解释。新增的正文焦点、选区、行号断言能在复验时定位具体阶段。
- 已查看失败日志、error-context、归档轨迹及可用截图。第 15 项的首次指纹截图和第 26 项轨迹内的选择框截图都早于各自失败点。部分归档只包含测试步骤，第 20 项仅归档了 error-context。
- 定向 Vitest 共 14 个断言用例通过，按 `verify.lock` 串行执行。缩小夹具的临时源文件与测试已清理。SSH 单测记录了 React 的 `act` 和 `search` 标签警告。
- 10 个改动文件的 `oxfmt --check` 及 `git diff --check` 通过。E2E、构建、打包、类型检查、lint 和 knip 未运行。
