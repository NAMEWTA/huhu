# task02.md A05 返修独立只读复审（`feat/a05-safe-master-pw-gc`）

Lead 发布，发布后保留原文件。独立只读审查者按本文件严格执行。

## 定位

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- topic — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\topic.md`
- manifest — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\manifest.tsv`
- terminal_address — `t1gq`
- 身份核对 — 本机 Windows 默认 Herdr Core，`HC_TERMINAL_ID=t1gq`，`codex-review-2`（`gpt-6.3-astra` `high` Standard）
- 当前任务 — `task02.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gq\task02.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gq\report02.md`
- 工作目录 — `D:\Document\code\huhu`（只读复审，严禁改写任何工作树文件）

## 复审范围与核对重点

- 实施者：`t1gn`（`wt-slot-1`，分支 `feat/a05-safe-master-pw-gc`）
- 返修差异范围：`89dd994a5b01b3be080db8205587f365b3b37e27..9327d60c97191208b232e97d261d99f5340505e5`
- 承接首审报告 `t1gq/report01.md` 与实施返修回执 `t1gn/report04.md`（Lead 已明确追加授权删除 `packages/workbench/src/shell/shell.css` 失效 `.hu-safe-detail` 规则）。
- 请逐项核实首审全部 6 项问题是否彻底关闭且无新引入回归或 K03 削弱：
  1. **S1（Blocker）+ N1（Major）**：`export-lease.ts` 与 `store.ts` 恢复 `WeakMap<SafeFiles, Promise<void>>` 解除跨实例死锁，同时用同进程引用计数 + 库外跨进程 PID 租约保护在途导出密文（不向只读 Vault 写入、拒绝 tmpdir 位于库内、存活 PID/`EPERM`/异常租约保守保留、仅 `ESRCH` 清理过期租约）；核实子进程测试 `export-reader.ts` 与 `safe.test.ts` 真实有效且 `plugins/mail/test/draft-attachments-engine.test.ts` 未被修改。
  2. **S2（Major）**：`authenticateManifest` 失败按 `(realRoot, manifestBytesSha256)` 登记进程内损坏指纹，加载与备份/Git 共用路径均拦截，不阻断正常锁库备份。
  3. **S3（Major）**：`clipboard-proof.ts` 与 `PersonalWorkspace.tsx` 仅存 16 字节随机盐 + 加盐 SHA-256 摘要（替换/卸载/锁定清零，无明文落存），Web 手动清空先用 `safe.entries.get` 复核权限/会话/账号而不再次 `reveal`，逐字节恒定时间比对，正确区分 A/B 密码变更与降级。
  4. **S4（Major）**：`safe.lock` 返回 `{ locked, generation }`，检查全仓所有调用方兼容（无遗漏调用方或类型破裂）；仅匹配该次离场请求的同代 `locked: false` 解除屏障，真实锁定/旧缓存/旧请求不可误放行。
  5. **N2（Minor）**：`shell.css` 仅删除 4 行失效 `.hu-safe-detail` 选择器，无残留引用。
  6. **K03 红线与规范**：`plugins/safe/src/engine/index.ts` 原访问判定与 reveal 前后复核完好；范围合规；无兼容别名、无新增 `any`/TODO。

## 交付要求

- 给出明确首行 `APPROVE` / `REQUEST_CHANGES` 结论，逐项确认 S1/S2/S3/S4/N1/N2 状态及是否发现新问题。
- 原子发布 `t1gq/report02.md`（留空 `## Lead 验收`），在终端输出路径后保持空闲。
- 严禁改写源码、提交或派发子 Agent。
