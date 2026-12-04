# 实施与验收计划

本轮交付需求、设计和可离线操作的候选原型。产品实施以用户实际走查的版本为可见行为依据。规格解释数据、宿主与权限，票据给出真实接入位置。[交互规格](spec.md) · [原型与版本](prototype-review.md) · [现状与参考源码](reuse.md)

| 实施票 | 用户能走通的完整路径 | 请求编号 | 上游产物 | 当前产品证据 |
| --- | --- | --- | --- | --- |
| [01 工作台外壳](tasks/01-shell.md) | 从功能图标、标签、导航抽屉和搜索进入正确目的地，返回后焦点可用 | 03/04/06/08 | 现有外壳、搜索与动效策略 | [未验证](evidences/01-shell.md) |
| [02 收件箱导航](tasks/02-inbox-navigation.md) | 宽屏读一组记录，缩窄后进入/返回，滑动同级分类 | 01/09/15 | 现有 Inbox 选中与状态组 | [未验证](evidences/02-inbox-navigation.md) |
| [03 收件箱操作](tasks/03-inbox-actions.md) | 新建、筛选，滑出删除，按实际回执取消/重试/收行 | 05/07/13 | 02 的行身份、焦点落点及列表区域 | [未验证](evidences/03-inbox-actions.md) |
| [04 图片阅读](tasks/04-photo.md) | 打开照片、滚动头图、返回来源，缺图时恢复 | 02/16 | Notes 文件查看器与已有读取权限 | [未验证](evidences/04-photo.md) |
| [05 首页布局](tasks/05-home.md) | 查看卡片参数，手动调序、取消或保存，重开核对 | 12/14 | 首页当前的实例与布局草稿 | [未验证](evidences/05-home.md) |
| [06 初次导览](tasks/06-tour.md) | 滑动或按键翻页，跳过或完成后继续使用 Vault | 10 | 启动页及 01 的抽屉帮助入口 | [未验证](evidences/06-tour.md) |
| [07 邮箱接入](tasks/07-mail.md) | 三步验证账户，失败返回修改，通过后选择目录并保存 | 11 | 现有 Mail setup 流程 | [未验证](evidences/07-mail.md) |
| [08 知识库与档案](tasks/08-notes.md) | 档案进退、知识记忆分栏、分区渐变、居中新建与筛选、字段排序 | 01/03/05/07/13/14/15 | 01、02、03、05 的原语 | [未验证](evidences/08-notes.md) |
| [09 邮件、自动化、账本、保险箱](tasks/09-mail-automations-ledger-safe.md) | 各列表宽窄进退、新建与筛选、导入分步、行删除与排序 | 01/03/05/07/09/11/13/14/15 | 01、02、03、05、07 的原语 | [未验证](evidences/09-mail-automations-ledger-safe.md) |
| [10 SSH、HomeCLI 与系统页](tasks/10-ssh-homecli-system.md) | 主机目录进退与排序、面板渐变、抽屉合并、导入分步、补确认 | 01/03/05/06/07/09/11/13/14/15 | 01、02、03、05、07 的原语 | [未验证](evidences/10-ssh-homecli-system.md) |
| [11 产品整合](tasks/11-integration.md) | 在全部模块、Electron/独立 Web、明暗与减少动效下核对视觉、业务和性能 | 01–16 | 01–10 及 tasks-nexttodo 04–06 的同一整合候选 | [未验证](evidences/11-integration.md) |

### 开工与整合

原型 v2 已于 2026-12-02 确认（[批次 Q1](../process_2026-12-02-tasks-motion-efficiency-program/decisions.md#q1)）。01、02、04、05、07 可独立实施。优先从 01 的同级切换和 02 的收件箱进退采集基线，便于尽早判断高频操作的收益。02 确定行身份和焦点落点后接入 03。01 提供导航抽屉的帮助入口后，由 06 把同一份导览接到启动页与抽屉，验收两个入口都能回到原任务。01、02、03、05、07 把各自的交互交付为 `packages/ui` 原语，之后 08、09、10 按[适用规则](spec.md#全工作台适用规则)接入其余模块，三张票互不依赖。

整合负责人按[全工作台矩阵与性能预算](design.md)从两端真实入口执行。优先用定向用例覆盖 820px 两侧、键盘和触控、重入、错误与恢复，Linux 真实渲染逐场景与确认原型并排。对长列表、切库、终端、编辑器和敏感视图检查生命周期。遵守项目资源上限，同机一次一项验证，E2E 由 Lead 运行。全量验证集中在最后的同一候选。

与另外两个 Change 的交汇以[批次计划](../process_2026-12-02-tasks-motion-efficiency-program/program.md)为准：01 把同级渐变和推入/返回导出为 `packages/ui` 原语供 Tasks 调用（[B1](../process_2026-12-02-tasks-motion-efficiency-program/decisions.md#b1)），03 改 SystemDeleteDialog 时保持调用接口（[B2](../process_2026-12-02-tasks-motion-efficiency-program/decisions.md#b2)），图标展开不等模块代码加载（[B5](../process_2026-12-02-tasks-motion-efficiency-program/decisions.md#b5)）。11 把交互旅程追加到 `tests/e2e/perf.spec.ts`，沿用效率 Change 的测量协议；效率 Change 在本 Change 验收后以此为基线，不得删减或削弱这里的任何动效（[Q2](../process_2026-12-02-tasks-motion-efficiency-program/decisions.md#q2)）。

各票的同名报告记录生产结果，原型走查证据单列在[走查记录](prototype-review.md)。产品整体验收完成后，负责人汇总测量条件、实际 P95/慢帧、数据回执、通过与未覆盖项到根 evidence.md。
