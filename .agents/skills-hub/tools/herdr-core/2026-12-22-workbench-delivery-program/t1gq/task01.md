# task01.md A05 独立只读审查（`feat/a05-safe-master-pw-gc`）

Lead 发布，发布后保留原文件。独立只读审查者按本文件严格执行。

## 定位

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- topic — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\topic.md`
- manifest — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\manifest.tsv`
- terminal_address — `t1gq`
- 身份核对 — 本机 Windows 默认 Herdr Core，`HC_TERMINAL_ID=t1gq`，`codex-review-2`（`gpt-6.3-astra` `high` Standard）
- 当前任务 — `task01.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gq\task01.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gq\report01.md`
- 工作目录 — `D:\Document\code\huhu`（只读审查，严禁改写任何工作树文件）

## 审查对象与参考契约

- 实施者：`t1gn`（`wt-slot-1`，分支 `feat/a05-safe-master-pw-gc`）
- 差异范围：`0169d534dabb672d5949a4e146a07b5797c412f2..89dd994a5b01b3be080db8205587f365b3b37e27`
- 实施任务与回执：`t1gn/task03.md`、`t1gn/report03.md`（注：Lead 在执行期间额外明确授权修改 `packages/workbench-app/src/workbench.tsx` 与 `packages/workbench-app/test/settings-pages.test.ts`，将静态 `safeUi` 改为同仓一致的 `createSafeContributions` 工厂以支持跨页全局 `safe.lock` 命令）
- 权威业务契约：`D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-22-product-perfection-overhaul\tasks\05-safe-master-pw-gc-and-legacy-removal.md`、同目录 `spec.md`、`decisions.md`（D-02 / K03）、`plugin-experience-blueprint.md`（B3/B4 与第二节第 9 条）与根 `AGENTS.md`。

## 独立审查维度（仅审本范围真实 diff，不得修改任何源码）

1. **K03 安全红线与 B4 零兼容 / GC**：
   - **绝对红线**：核实 `plugins/safe/src/engine/index.ts` 原访问判定与 reveal 前后风险复核（原 138-151 行）未被删除或削弱，且 `safe.entries.summaryList` 严禁返回密码明文、严禁对外暴露（`exposable: false`）、同步更新描述符/处理器/`huhu-plugin.json`。
   - **零兼容移除 `legacyRing` 与损坏拒绝**：核实 `store.ts` 已删除旧环读取器；核实“仅旧环”、“新旧环并存”、“清单损坏”三种输入均显式拒绝解锁、初始化、修改与导出，磁盘原文件字节零变更，不初始化成空库。
   - **安全对象 GC**：核实发布新清单后仅回收可确证属于本库且未被当前清单、在途发布、包导出、Git/同步留存及硬链接引用的孤儿 `.bin`，归属不明一律保守保留，且回收失败不回滚已发布清单；排查路径遍历、锁顺序或跨实例互斥缺陷。
2. **B3 改密双框、密码框与剪贴板诚实契约**：
   - `SafeSettingsPage.tsx` 改密双框校验与强度提示，不一致或强度不足阻断提交；`UnlockScreen` 仅在认证真正成功后才清空密码输入。
   - `EntryEditor.tsx` 接入 `@huhu/ui` 的 `<PasswordInput>` 与 `<ConfirmDialog>`，严守留存/设置/清空语义，显隐切换绝不跳过重新授权，存量明文不泄露进编辑框或读屏文本（`aria-label`/`role="status"`）。
   - 桌面端 30s 串行防误清（连续复制不同文本不误清最新剪贴板）与 Web 端如实说明 + 手动清空（拒权或内容已变绝不报清空成功）。
3. **全局 `safe.lock`、代次清敏与样式**：
   - `createSafeContributions` 绑定当前引擎，切换 Vault 或停用 Safe 插件后不锁错库、不向已卸载引擎发请求；`SafeModule.tsx` 仅在解锁态保留断流兜底且仅失效 `safe.status`；锁定前先同步卸载敏感 DOM 与内存、递增代次，丢弃旧代次晚到响应。
   - `safe-*` 类名统一未破坏样式层级；未拆解 `PersonalWorkspace.tsx` 巨石；无越界改动、无兼容别名、无新增 `any` / TODO。

## 交付要求

- 按 `APPROVE` / `REQUEST_CHANGES` 给出明确首行结论，区分 `Blocker` / `Major` / `Minor` 并精确附 `路径:行号` 与复现/反例逻辑。
- 原子发布 `t1gq/report01.md`（留空 `## Lead 验收`），在终端输出路径后保持空闲。
- 严禁改写任何工作树源码、严禁提交、严禁派发子 Agent。
