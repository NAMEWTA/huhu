# task03.md A05 二轮修复独立只读复审（`feat/a05-safe-master-pw-gc`）

Lead 发布，发布后保留原文件。独立只读审查者按本文件严格执行。

## 定位

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- topic — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\topic.md`
- manifest — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\manifest.tsv`
- terminal_address — `t1gq`
- 身份核对 — 本机 Windows 默认 Herdr Core，`HC_TERMINAL_ID=t1gq`，`codex-review-2`（`gpt-6.3-astra` `high` Standard）
- 当前任务 — `task03.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gq\task03.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gq\report03.md`
- 工作目录 — `D:\Document\code\huhu`（只读复审，严禁改写任何工作树文件）

## 复审范围与核对重点

- 实施者：`t1gn`（`wt-slot-1`，分支 `feat/a05-safe-master-pw-gc`）
- 差异范围：`9327d60c97191208b232e97d261d99f5340505e5..75524269460ca10585619eef45ae0996de00375f`（7 文件，+142 / -26）
- 承接 `t1gq/report02.md`（S2/N1/N2 已关闭，仅余 S1、S3、S4）与 `t1gn/report05.md`（Lead 追加授权更新 `tests/e2e/shell.spec.ts:1001`）。
- 请逐项复核 S1（跨环境 `os.userInfo().homedir` 账户缓存租约及链接/权限/库内边界保护）、S3（未交付 `pendingProof` 与编码缓冲区在中止/拒权/迟到完成三路径全部清零）、S4（`tests/e2e/shell.spec.ts:1001` 与全局命令测试更新），并确认无新增问题或 K03 削弱。

## 交付要求

- 给出明确首行 `APPROVE` / `REQUEST_CHANGES` 结论，原子发布 `t1gq/report03.md`（留空 `## Lead 验收`），在终端输出路径后保持空闲。
- 严禁改写源码、提交或派发子 Agent。
