# task03.md A05 保险箱改密双框校验、移除 legacyRing、安全对象 GC 与代次清敏

Lead 发布，发布后保留原文件。worker 按本文件严格执行。

## 定位

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- topic — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\topic.md`
- manifest — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\manifest.tsv`
- terminal_address — `t1gn`
- 身份核对 — 本机 Windows 默认 Herdr Core，`HC_TERMINAL_ID=t1gn`，`codex-impl-1`（`gpt-6.3-astra` `xhigh` Standard）
- 当前任务 — `task03.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gn\task03.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gn\report03.md`
- 业务票据和验收 — `D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-22-product-perfection-overhaul\tasks\05-safe-master-pw-gc-and-legacy-removal.md`（验收报告由 Lead 维护）
- 工作目录 — `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-1`（当前分支 `feat/a05-safe-master-pw-gc`，直接父分支 `feat/workbench-delivery-integration`，已合入 A03 共享原语 `<PasswordInput>` 与 `<ConfirmDialog>`）
- 接续依据 — 新票 A05（前置 A03 已就位）。

## 目标与输入

按 A05 原票（`05-safe-master-pw-gc-and-legacy-removal.md`）、`spec.md`、`decisions.md`（D-02 / K03）、`plugin-experience-blueprint.md`（B3/B4 与第二节第 9 条）与固定原型 `32a9bf4d`（`views-business.js` `renderSafeView`、`app.js` `lockSafeSync`）完整交付：

1. **前置现代 Web 规范核查**：涉及表单/密码框/剪贴板/无障碍控件前，先按 `.agents/skills/zh-modern-web-guidance/SKILL.md` 核对密码自动填充、剪贴板与无障碍指南。
2. **B3 改主密码双框校验、密码辅助与剪贴板诚实契约**：
   - `SafeSettingsPage.tsx` 修改主密码强制“新主密码 + 确认新主密码”双框一致校验与强度提示，不一致或强度不达标时阻断提交并明确提示，一致时正常更新。
   - `EntryEditor.tsx` 接入来自 `@huhu/ui` 的 `<PasswordInput>`（支持显隐切换与高熵随机生成），严守留存/设置/清空语义，**显隐切换绝不跳过重新授权**；同步接入 `<ConfirmDialog>` 替换对应高风险确认。
   - 桌面端复制密码保留 30s 串行防误清倒计时（连续复制不同文本后旧定时器绝不误清最新剪贴板）；Web 端如实告知无法保证关页或拒权后自动清空、剪贴板拒权绝不报假成功，并提供一键手动清空按钮；读屏文本（`aria-label` / `role="status"`）绝不含密码明文。
   - `UnlockScreen` 仅在认证真正成功后才清空密码输入。
3. **B4 零兼容移除 `legacyRing` 与安全孤儿 `.bin` 回收（严守 K03 高危红线）**：
   - **绝对红线**：**严禁删除或削弱 `plugins/safe/src/engine/index.ts:138-151` 的访问判定与 reveal 前后风险复核！** 必须为该复核保留并补充回归单测。
   - 同批删除 `plugins/safe/src/engine/store.ts` 中的 `legacyRing` 旧环读取器与 `plugins/safe/test/safe.test.ts` 中旧环解锁测试（零兼容直替）。
   - 遇“仅有旧环文件”、“新旧混合代”、“清单损坏”三种异常输入时，**显式拒绝读取并返回清晰错误，磁盘原文件字节零变更，绝不当空库初始化或删除**；补充三种情形的回归单测。
   - 发布新清单后执行安全对象 GC：**仅回收能确证属于本保险箱对象且未被当前清单、在途发布、导出快照与 `sync.ts` 本地留存引用的孤儿 `.bin`**，归属不明一律保留；补齐上述保护场景单测。
4. **`safe.entries.summaryList`、全局 `safe.lock` UI 命令与代次清敏**：
   - 新增不含密码明文的 `safe.entries.summaryList` 能力（同步更新能力描述符、处理器、`huhu-plugin.json` 清单与单测），完整保留按标题、账号、标签、备注搜索等价体验（不泄漏明文）。
   - 在 `plugins/safe/src/ui/index.tsx` 注册全局 `safe.lock` UI 命令供命令面板调用（确保与 `huhu-plugin.json` 一致）。
   - `SafeModule.tsx` 仅保留解锁态断流兜底且仅失效 `safe.status`；**锁定时先同步卸载/清空一切明文 DOM 与内存，递增实例代次**，再执行视觉锁定过渡，拦截并丢弃任何旧代次晚到详情响应。
   - 统一 `safe-*` 类名清理历史混杂类（不破坏现有样式层级与 CSS 检查）。
   - 补充/扩展对应 Playwright E2E spec（仅编写不运行，在回执中列名供 Lead 串行执行）。

## 读写范围与产物

- 可写业务范围 — 仅限 `wt-slot-1` 内的 `plugins/safe/**` 与新增/更新的 `tests/e2e/workflows/` 对应 Safe E2E spec 文件。
- 禁止改动 —
  - **严禁删除或削弱 `plugins/safe/src/engine/index.ts:138-151` 权限/reveal 复核**；
  - 暂不拆解 `PersonalWorkspace.tsx` 巨石（归 A21）；
  - 严禁修改 `packages/ui/**`、`pnpm-lock.yaml`、`.agents/skills-hub/dev/changes/**`；
  - 严禁运行 `pnpm build`/`typecheck`/`lint`/`knip`/`e2e` 或多文件全量 `vitest`、严禁派发子 Agent。
- 预期产物 — 在 `feat/a05-safe-master-pw-gc` 分支形成干净提交（`git status --short` 为空），原子发布 `t1gn/report03.md`（留空 `## Lead 验收`），列出需由 Lead 执行的 E2E spec 与用例名。

## 验收与验证

- 所有单测在 `wt-slot-1` 通过互斥锁逐文件执行（将临时目录重定向到 D 盘保护 C 盘，并隔离 Git 向上探测）：
  - `$env:TEMP = $env:TMP = 'D:\Document\code\huhu\temp\win-tmp'; $env:GIT_CEILING_DIRECTORIES = 'D:\Document\code\huhu\temp'`
  - `node D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\with-verify-slot.mjs -- D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\bin\pnpm.cmd --config.verify-deps-before-run=false exec vitest run plugins/safe/test/<单个文件>`
  - 如改了 CSS 类名，同时跑 `node ...\with-verify-slot.mjs -- node scripts/check-css-classes.mjs` 与 `check-css-duplicates.mjs`。
- 运行附件 — 无。

## worker 执行约定

1. 核对 `manifest.tsv` 中 `t1gn` 指向 `task03.md` 且状态为 `active`。
2. 遵循零兼容直替与 K03 红线，完成后提交干净改动，原子发布 `t1gn/report03.md`，在终端输出路径后保持空闲。
