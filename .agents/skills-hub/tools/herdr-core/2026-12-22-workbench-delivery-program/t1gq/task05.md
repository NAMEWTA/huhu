# task05.md A07 返修独立只读复审（`feat/a07-tasks-conflict-drafts`）

Lead 发布，发布后保留原文件。独立只读审查者按本文件严格执行。

## 定位

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- topic — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\topic.md`
- manifest — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\manifest.tsv`
- terminal_address — `t1gq`
- 身份核对 — 本机 Windows 默认 Herdr Core，`HC_TERMINAL_ID=t1gq`，`codex-review-2`（`gpt-6.3-astra` `high` Standard）
- 当前任务 — `task05.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gq\task05.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gq\report05.md`
- 工作目录 — `D:\Document\code\huhu`（只读复审，严禁改写任何工作树文件）

## 复审范围与核对重点

- 实施者：`t1gn`（`wt-slot-1`，分支 `feat/a07-tasks-conflict-drafts`）
- 返修差异范围：`7704b669c7ecf388aa3f693b7c601d77b4c375bb..21c49f05fb474118fa5536ec263998c89bd4ea90`（8 文件，+577 / -120）
- 承接首审报告 `t1gq/report04.md` 与实施返修回执 `t1gn/report07.md`。
- 请逐项复核首审全部 7 项问题是否彻底关闭且无新引入回归：
  1. **B1（Blocker）**：桌面快速输入写稿失败后按 `(vaultId, resource, revision)` 跨重挂载/连接代次保留、未落盘期间离开/退出守卫拦截保护、重连/周期重试无需再次击键自动补写落盘，且旧修订迟到与跨库同资源隔离。
  2. **B2（Blocker）**：从存储独立恢复的详情草稿 A 不消费/删除无关快速草稿 B（桌面与 Web 双宿主），仅实际带入来源与修订匹配且无未决操作时才清理。
  3. **M1（Major）**：快速栏按挂载与资源登记操作令牌、卸载即撤销，查询/回读/写回/错误/创建通知前均校验所有权，同一有效 `endpoint` 下晚到回执不覆盖新挂载草稿。
  4. **M2（Major）**：新建详情表单阻止原生隐式提交，空标签框/加标签后按 Enter 不建单，确认按钮原生激活与快速栏明确提交保留。
  5. **M3（Major）**：按含字段名的完整序列化文本校验桌面 100,000 字符上限，超限时跳过静默失败的 `copyText` 给出明确未复制提示，并提供 `saveTextFile` 完整无截断导出及反馈。
  6. **M4（Major）**：新任务建单前持久化提醒意图与原时间，恢复确认任务已创建后保留任务 ID 并分页核查已有提醒，已存在不重复添加、缺失时复用原提醒意图补写、失败保留原稿与续办入口且绝不重建任务。
  7. **N1（Minor）**：`createRequestId` 改用递增唯一键，四处实际键比对有效；核查改动严格在授权范围、无兼容别名、无新增 `any` / TODO。

## 交付要求

- 给出明确首行 `APPROVE` / `REQUEST_CHANGES` 结论，逐项确认 B1/B2/M1/M2/M3/M4/N1 状态及是否发现新问题。
- 原子发布 `t1gq/report05.md`（留空 `## Lead 验收`），在终端输出路径后保持空闲。
- 严禁改写源码、提交或派发子 Agent。
