# Tasks 待办复刻实施计划

本计划交给后续获准实施的负责人。目标旅程是从 CLI 或工作台建一项待办，在「接下来」完成前置，看到同一文件夹的 Agent 后续解锁，经正常规则派发一次，最后由人勾选入完成历史。共享规则与对外输入以 [行为规格](spec.md) 为准，原件的移植位置在 [复用台账](reuse.md)，本轮完成的文档与原型见 [当前进度](progress.md)。

## 票据与直接依赖

| 可认领交付 | 直接需要的票号 | 同名证据 |
| --- | --- | --- |
| [01　把一项任务勾完，再重新打开](tasks/01-binary-completion.md) | 无 | [验收报告](evidences/01-binary-completion.md) |
| [02　用一棵多级分类树收纳任务](tasks/02-folder-library.md) | 无 | [验收报告](evidences/02-folder-library.md) |
| [03　连起前置和后续，得到可做清单](tasks/03-task-dependencies.md) | 01、02 | [验收报告](evidences/03-task-dependencies.md) |
| [04　从「接下来」快速录入、勾选与回看](tasks/04-next-workspace.md) | 03 | [验收报告](evidences/04-next-workspace.md) |
| [05　在文件夹列表和关系图中调整先后](tasks/05-relations-view.md) | 03 | [验收报告](evidences/05-relations-view.md) |
| [06　复制一套流程并批量整理任务](tasks/06-folders-and-batch.md) | 03 | [验收报告](evidences/06-folders-and-batch.md) |
| [07　等前置完成后再派发给 Agent](tasks/07-dispatch-admission.md) | 03 | [验收报告](evidences/07-dispatch-admission.md) |
| [08　按选中日建待办，再从详情管理提醒](tasks/08-calendar-reminders.md) | 01、02 | [验收报告](evidences/08-calendar-reminders.md) |
| [09　从外部创建，在打开着的待办页继续处理](tasks/09-external-entry.md) | 03 | [验收报告](evidences/09-external-entry.md) |
| [10　对照原件验收同一候选的完整闭环](tasks/10-integrated-acceptance.md) | 04、05、06、07、08、09 | [验收报告](evidences/10-integrated-acceptance.md) |

01 和 02 可以分别从「一项任务如何完成」和「一个空分类如何装入任务」开始。一旦两项契约稳定，03 才能定义跨夹可做清单，08 可以独立接入日期与统一提醒。03 交付的是可供首页、外部查询、扫描复用的同一读模型。04、05、06、07、09 依赖它，各自的验收写在对应票。10 等齐前述六个用户入口再做集成验收。现阶段所有票均为计划，界面落地以用户对具体原型的确认范围为准。[原型走查与版本](prototype-review.md)

```mermaid
flowchart LR
  A["01 完成与重开"] --> C["03 前置与可做清单"]
  B["02 多级分类"] --> C
  A --> H["08 月历与提醒"]
  B --> H
  C --> D["04 接下来与详情"]
  C --> E["05 列表轨道与关系图"]
  C --> F["06 文件夹复制与批量"]
  C --> G["07 派发准入"]
  C --> I["09 外部创建与实时刷新"]
  D --> J["10 同一候选整体验收"]
  E --> J
  F --> J
  G --> J
  H --> J
  I --> J
```

## 共享写入边界

- **任务格式和状态。** 01 维护任务状态、完成时间、事件和旧三态消费面。02 维护分类格式、路径和本层顺序。03 维护边、图版本及派生查询。在同一任务文件类型、DTO 或 TasksService 相遇时，由整合负责人依次合入，各票按同一份 v3 契约调整调用方。界面展示层不得另写一套「可做」或「已派发」判断。[接口契约](spec.md) · [基线与调用者](baseline.md)
- **工作台。** 04 负责 Tasks 页面框架、选择、快捷录入和详情入口。05 接文件夹列表与图，06 接分类操作与批量工具条，08 接月历和提醒区，09 接事件刷新与外部深链。各票只拥有自己的操作和数据。整合负责人统一处理共同导航、宿主读写接口和类型导出。[界面映射](design.md)
- **投递和外部来源。** 07 维护从扫描到执行器回执的实际资格、占用和对账。09 从既有能力与授权出口接入外部客户端。08 继续让 Automations 持有提醒发生和递送。涉及已派发状态、去重身份或提醒资格时以对应所有者提供的事实为准。[扫描与回执基线](baseline.md)
- **一次切换。** Lead 整合 01、02、03、07、09 的新格式、新查询和全部调用方，再将各工作台入口合入同一候选。允许中间提交留在集成分支，只有完整候选可进入验收。旧状态、项目字段、旧表单、CLI 帮助和旧能力示例在同批切换中清理。遇到用户已有旧文件，保留原字节、走已有文件问题路径。与另外两个 Change 的先后和共享组件以[批次计划](../process_2026-12-02-tasks-motion-efficiency-program/program.md)为准：视图切换与窄屏进退调用动效 Change 的原语（[B1](../process_2026-12-02-tasks-motion-efficiency-program/decisions.md#b1)），删除确认只调用 SystemDeleteDialog（[B2](../process_2026-12-02-tasks-motion-efficiency-program/decisions.md#b2)），效率 Change 排在本 Change 和动效 Change 验收之后，以两者完成后的版本为基线，不得削弱本 Change 的界面与关系图（[Q2](../process_2026-12-02-tasks-motion-efficiency-program/decisions.md#q2)），关系图依赖按需加载（[B8](../process_2026-12-02-tasks-motion-efficiency-program/decisions.md#b8)），新增的依赖图与派发不变量由效率 ef20 登记（[B7](../process_2026-12-02-tasks-motion-efficiency-program/decisions.md#b7)）。

## 从规格到可观察结果

| 条款 | 行为由谁交付 | Lead 从哪里观察 |
| --- | --- | --- |
| S1 二态与完成时间 | 01、04、07、09 | 同一 ID 在列表、详情、首页小组件、CLI 中完成/重开。核对成功事件次数，查看返回结果仍未完成的 Agent 任务。 |
| S2 分类与路径 | 02、05、06、09 | 建空夹，移入另一父夹，再复制含内部边和外部边的流程。原任务与副本的 ID、依赖、授权和运行各归其主。 |
| S3 依赖与继承截止 | 03、04、05、07 | 用线形、菱形和跨夹数据对照上游 fixture。相同图在首页、列表轨道、关系图、外部 next 与扫描预览解释一致。 |
| S4 工作台 | 02、04、05、06、08、09 | 在实际宽窄容器和浅深主题检查行首/标题/尾部命中、快速添加、搜索、完成日、日历、批量与返回位置。 |
| S5 派发 | 01、03、07 | 对比正常扫描、发生冻结、首发前重开、送达未知与复查。核对原 dispatchId/inputRevision 与实际投递次数。 |
| S6 提醒与外部入口 | 08、09、07 | CLI/MCP 与 Inbox 创建后直接在原窗口处理。沿统一计划核对提醒到点、暂停、完成跳过、重试及权限。 |
| S7 一致性与宿主 | 01、02、03、06、07、08、09，10 汇总 | 验证图竞争、部分系统删除/恢复、只读 Vault、输入再编辑和漏事件重连。检查真实磁盘、回执、UI 与授权范围。 |

## 候选与证据

实施者从票上既有入口写定向单测与对应 Playwright 场景，每次只运行一个受影响的 Vitest 文件。Lead 按 [仓库测试规则](../../../../../../../AGENTS.md) 统一排期，在资源足够时串行运行真实 E2E 和最终候选要求的套件。Playwright 用 1 个 worker，Vitest 最多 3 个 worker。复用已存在的验收检出，在报告内区分已运行结果与未运行项目。

最终以干净测试 Vault 和固定时区开启 Huhu，先打开 Tasks，再从外部写入。核对同一 ID 的首页、详情、文件夹、CLI/MCP、规则预览与发生日志。对照固定上游桌面图、实际确认的原型和实际产品相同页面状态，记录字号/层次、截断、焦点、深色及窄屏返回。每票回填同名报告，10 统一记录候选提交、命令、宿主、截图、真实副作用及剩余限制。整合验收完成才建立 Change 根级的最终证据。[验收票](tasks/10-integrated-acceptance.md) · [原型与产品证据的范围](prototype-review.md)
