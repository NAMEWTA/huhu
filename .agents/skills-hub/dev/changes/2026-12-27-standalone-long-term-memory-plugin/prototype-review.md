# C3 · 长期记忆原型走查

[打开原型](prototype/index.html) · [行为规格](spec.md) · [实施计划](plan.md) · [全部场景](../2026-12-27-huhu-next-architecture-program/prototype-review.md)

## 2026-12-29 · P2 候选，待用户评审

本目录 `prototype/` 的 SHA-256 为 `5b73cf1de6ed535a3be0126e2e5d109a65a31427fb0a73f045530d071d24f5eb`。打开任一入口会同时加载总览与 C1–C4 的脚本。五个目录共同确定版本，见[资源、动效与走查证据](../2026-12-27-huhu-next-architecture-program/prototype-review.md#p2-候选)。切换顶部标签保留示例状态，刷新重置。

### 看清记忆来源与恢复边界

| 入口 | [页面源码](prototype/view.js) | 走查要点 |
| --- | --- | --- |
| 来源与健康 | `originStatus`、`originView`、`consume` | 从 #27 跳入，比较交付待确认、8 秒撤销期、已撤销和稳定结案。暂停来源后不提取。模式、worker、报告与审批不作为用户事实。 |
| 记忆流 | `results`、`recover`、`forget` | 403 时停在原游标，恢复补提，重复消费不新增相同完成事件。按项目或原文筛选，可手工新建、编辑和遗忘。 |
| 档案与 Wiki | `fileDrafts`、`save` | 查看用户档案、长期摘要、每日笔记、人物和主题。保存后切换文件再回读。 |
| 睡眠巩固、归档、设置 | `preview`、`rollback`、`batch`、`saveConfig` | 预览后模拟失败，记录和 Wiki 保持原状。重新执行，按批恢复或提示遗忘冲突。设置与导出只作用于样本。 |

演示使用固定的业务摘要，展示授权和来源判断。没有推理、文件操作、索引、嵌入、真实调度、跨进程重放或磁盘回滚。

### 本次检查

Windows 本地文件，覆盖撤销前后、到期、403 恢复、重放去重、文本保存回读、巩固失败与恢复、单批恢复、搜索与遗忘。截图 `review-03.png`、`narrow-m.png`。

## 历史候选 P1

下列链接现指向工作区文件。原内容以总编排 P1 快照为准。

2026-12-27 候选 P1，待用户确认。资源目录 `prototype/` 的 SHA-256 为 `f0baa0f37206d200285f4a77809e76d35e42118ed28c2f7ee4d53c9f3dbc3817`。[页面行为](prototype/view.js)与总览共用[样式](../2026-12-27-huhu-next-architecture-program/prototype/ui.css)和[外壳](../2026-12-27-huhu-next-architecture-program/prototype/shell.js)。共同版本 SHA-256 为 `781c438d824d50f73a33a3b5e9287aeb0b60d7586f97cea19fa55ce7a0d71742`。两处都要匹配，恢复方式见[合并记录](../2026-12-27-huhu-next-architecture-program/prototype-review.md)。

| 走查位置 | 本地源码 | 关注行为 |
| --- | --- | --- |
| 记忆流 | `memoryView`、`results`、`recover` | 查看健康提示，补提中断轮次，搜索和新增条目。遗忘和归档分别核对。 |
| 档案与 Wiki | `#body`、`file`、`save` | 选择文件、保存、切换再读。页面内保存只涉及示例文本。 |
| 睡眠巩固与归档 | `memoryAction`、`preview`、`rollback`、`batch` | 预览变更，模拟写入失败，恢复后再次执行。按批次恢复并检查与遗忘记录的冲突。 |
| 设置 | `saveConfig`、`export` | 调整来源、检索及时间，核对导出预览，实际调度与磁盘写入另验。 |

### P1 已走查范围

Windows 无头 Chromium，以本地文件和模拟数据运行。补提、预览、失败与重试、整批恢复、含标签字符的纯文本输入、文件保存后切换回读、设置保存。另在 390 × 844 深色视口逐页检查主要容器横向溢出。 仅验证所列模拟操作。真实宿主、数据、权限和存储以规格及后续定向验证为准。

### P1 确认记录

P1 没有用户确认。后续记录实际反馈的日期、来源、场景及对应指纹。体验变化只重核受影响范围，未表达的行为仍以规格为准。
