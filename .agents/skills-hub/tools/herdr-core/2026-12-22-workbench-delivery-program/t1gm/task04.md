# task04.md A04 独立只读审查（`feat/a04-mail-richtext`）

Lead 发布，发布后保留原文件。独立只读审查者按本文件严格执行。

## 定位

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- topic — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\topic.md`
- manifest — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\manifest.tsv`
- terminal_address — `t1gm`
- 身份核对 — 本机 Windows 默认 Herdr Core，`HC_TERMINAL_ID=t1gm`，`codex-review-1`（`gpt-6.3-astra` `high` Standard）
- 当前任务 — `task04.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gm\task04.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gm\report04.md`
- 工作目录 — `D:\Document\code\huhu`（只读审查，严禁改写任何工作树文件）

## 审查对象与参考契约

- 实施者：`t1gp`（`wt-slot-2`，分支 `feat/a04-mail-richtext`）
- 差异范围：`4c4800fe99c692d84eb3a25a090021156e1dc6cb..916f304046933e7d89ddba2380c0ab4cf09423e4`
- 实施任务与回执：`t1gp/task04.md`、`t1gp/report04.md`
- 权威业务契约：`D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-22-product-perfection-overhaul\tasks\04-mail-richtext-oversized-and-outbox-recovery.md`、同目录 `spec.md`、`plugin-experience-blueprint.md`（B1/B2 与第二节第 8 条）、`adversarial-review-codex-r2.md`（K06 邮件路径）与根 `AGENTS.md`。

## 独立审查维度（仅审本范围真实 diff，不得修改任何源码）

1. **规格轴（B1 / B2 / K06 / 守卫与错域 / 游离文件归位）**：
   - **B1 富文本与纯文本双轨**：检查 HTML 转义、白名单节点/属性、URL 协议白名单（拒绝 `javascript:`/`data:`/`file:` 等危险协议、不读本地文件或外网）、纯文本保留自定义链接 `href`、SMTP 信封 Bcc vs Graph MIME Bcc 语义未互串、附件/回复线程头/重试冻结不变、`Message-ID` 使用发件人域名（排查边界如无效/缺失域名时的处理）。
   - **B2 >2 MiB 大信占位与按需拉取**：核对未缓存/尺寸变化大信不会跳过游标或误报旧信新到通知；本地读返回 `download-required`；`mail.messages.downloadSource` 能力描述符、处理器、`huhu-plugin.json`、禁止外授（`exposable: false`）、串行校验（账号版本、UIDVALIDITY、UID、删除标志、字节数）；`message-cache.ts` 18 MiB 预算淘汰仅限可重抓正文，不删草稿/发件事实/同步进度；自发自收与多本机账号归组不泄漏密送/未受理收件人。
   - **K06 未知发信回查**：核对未向普通能力传 `intentKey`；发信结果未知/超时/缺 `operationId` 时保留草稿并禁用重发/定时发送；按原 `draftId + revision` 先查 `mail.outbox.list` 再查 `mail.outbox.status` 复核身份；严格区分 `committed`、`partial`（只列未达地址）、明确未投递（仅可重试集合人工重试）与仍未知/发送中；核对 `outbox-recovery.ts` 边界条件（例如分页/超过列表上限、多条同 draftId 不同 revision、取消信号、切换账号/库后防晚到响应）。
   - **离开守卫与反馈域**：草稿与分栏宽同时未决、取消离开时原状保留；`useWorkbenchFeedback("mail")` 修复完整无遗漏。
   - **6 个游离根文件迁移**：零兼容直替，`plugins/mail/src/` 根目录无 `.ts/.tsx` 游离文件，无兼容转发文件，外部引用与 `package.json` 导出一致，`oxlint` 插件边界（`engine/`、`shared/` 不引 `@huhu/ui/**`）无违规。
2. **规范与测试质量轴**：
   - 检查写入范围严格限于 `plugins/mail/**` 与 `tests/e2e/workflows/mail.spec.ts`；检查无兼容别名、无新增 `any`/静默吞错/TODO；检查新 E2E 用例和单测断言真实有效（无假通过）。

## 交付要求

- 按 `APPROVE` / `REQUEST_CHANGES` 给出明确首行结论，区分 `Blocker` / `Major` / `Minor` 并精确附 `路径:行号` 与复现/反例逻辑。
- 原子发布 `t1gm/report04.md`（留空 `## Lead 验收`），在终端输出路径后保持空闲。
- 严禁改写任何工作树源码、严禁提交、严禁派发子 Agent。
