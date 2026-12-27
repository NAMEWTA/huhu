# C3 · 长期记忆原型走查

[打开原型](prototype/index.html) · [行为规格](spec.md) · [实施计划](plan.md) · [全部场景](../2026-12-27-huhu-next-architecture-program/prototype-review.md)

2026-12-27 候选 P1，待用户确认。资源目录 `prototype/` 的 SHA-256 为 `f0baa0f37206d200285f4a77809e76d35e42118ed28c2f7ee4d53c9f3dbc3817`。[页面行为](prototype/view.js)与总览共用[样式](../2026-12-27-huhu-next-architecture-program/prototype/ui.css)和[外壳](../2026-12-27-huhu-next-architecture-program/prototype/shell.js)。共同版本 SHA-256 为 `781c438d824d50f73a33a3b5e9287aeb0b60d7586f97cea19fa55ce7a0d71742`。两处都要匹配，恢复方式见[合并记录](../2026-12-27-huhu-next-architecture-program/prototype-review.md)。

| 走查位置 | 本地源码 | 关注行为 |
| --- | --- | --- |
| 记忆流 | `memoryView`、`results`、`recover` | 查看健康提示，补提中断轮次，搜索和新增条目。遗忘和归档分别核对。 |
| 档案与 Wiki | `#body`、`file`、`save` | 选择文件、保存、切换再读。页面内保存只涉及示例文本。 |
| 睡眠巩固与归档 | `memoryAction`、`preview`、`rollback`、`batch` | 预览变更，模拟写入失败，恢复后再次执行。按批次恢复并检查与遗忘记录的冲突。 |
| 设置 | `saveConfig`、`export` | 调整来源、检索及时间，核对导出预览，实际调度与磁盘写入另验。 |

## 已走查范围

Windows 无头 Chromium，以本地文件和模拟数据运行。补提、预览、失败与重试、整批恢复、含标签字符的纯文本输入、文件保存后切换回读、设置保存。另在 390 × 844 深色视口逐页检查主要容器横向溢出。 仅验证所列模拟操作。真实宿主、数据、权限和存储以规格及后续定向验证为准。

## 确认记录

当前没有针对本版本的用户确认。后续记录实际反馈的日期、来源、场景及对应指纹。体验变化只重核受影响范围，未表达的行为仍以规格为准。
