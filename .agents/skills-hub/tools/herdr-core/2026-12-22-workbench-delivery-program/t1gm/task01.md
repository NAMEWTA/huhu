# task01.md 独立 Diff 审查：A03（共享 UI 原语、CSS 基线与迁出 git-history/vault-time）

Lead 发布，发布后保留原文件。worker 按 `dev-review` 双轴（规格轴 + 规范轴）只读核对，严禁修改任何代码或提交。

## 定位

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- topic — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\topic.md`
- manifest — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\manifest.tsv`
- terminal_address — `t1gm`
- 身份核对 — 本机 Windows 默认 Herdr Core，`HC_TERMINAL_ID=t1gm`，`codex-review-1`（`gpt-6.3-astra` `high` Standard，独立于实施者 `t1gn`）
- 当前任务 — `task01.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gm\task01.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gm\report01.md`
- 业务票据 — `D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-22-product-perfection-overhaul\tasks\03-shared-ui-primitives-and-css-baseline.md`
- 实施回执 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gn\report01.md`
- Lead 回告方式 — 外部 Lead；完成后写终稿回执文件并在终端输出回执绝对路径后保持空闲
- 工作目录 — `D:\Document\code\huhu`（只读审查 `05cd30b9ebdb4fd11aa644b546be158f81107c6f..9c14719d1981e93cc4c66a0ae7210668e8157e3a`，可直接用 `git diff` / `git show` 或只读查看 `wt-slot-1`）
- 接续依据 — 无（首次审查派发）

## 目标与输入

对 `feat/a03-shared-ui-primitives` 的提交 `9c14719d1981e93cc4c66a0ae7210668e8157e3a`（基准 `05cd30b9ebdb4fd11aa644b546be158f81107c6f`）按 `dev-review` 双轴独立审查：

1. **规格轴**：
   - 核对 A03 原票 + 追加授权（将 `vault-time.ts` 同步迁入 `@huhu/contracts/vault-time` 消除 shared 层 `@huhu/ui` 违规；仅 `ConfirmDialog` 采用按下并抬起均在遮罩才关闭的行为，普通 `Dialog` 保持原有按下关闭）。
   - 重点查验：5 个新原语（`<PasswordInput>`、`<ConfirmDialog>`、`<ConflictResolver>`、`<KeyValueGrid>`、`<ShortcutKbd>`）的原生表单/自动填充/IME/焦点返回/遮罩防误关/高熵随机/无 `Mod+` 字面量语义；`@huhu/ui/git-history` 与 `@huhu/ui/vault-time` 零残留且零兼容重导出别名；61 条 CSS 基线清理是否误删活重复项；`vendor-overrides.css`、`.ok-root`、四主题色值与七层 `@layer` 是否完好。
2. **规范轴与跨边界影响**：
   - 核对零兼容直替原则、无 `any` / 无 `todo`/`fixme`、新增 CSS 是否符合 `@layer components` 与 `.hu-*` 命名且不触发 `check-ok-class-collisions`、`oxlint.json` 新规则对 engine 与 shared 层是否严密、全部调用方（含 `tests/`、`apps/`、`packages/`、`plugins/`）有无漏改导致编译/运行错误（注意检查 `tests/e2e`、`apps/desktop`、`apps/web` 是否还有导入 `@huhu/ui/vault-time` 或从 `@huhu/ui` 导入 `formatVaultInstant`/`isLaterDstOverlap`/`isValidVaultTimeZone` 的文件！）。

## 读写范围与产物

- 可读范围 — 全仓源码、提交图与变更规格。
- 可写业务范围 — 无（纯只读审查，严禁修改仓库代码或提交；仅允许写回执 `report01.md`）。
- 预期产物 — 在 `report01.md` 给出明确结论（**APPROVE** 或 **REQUEST_CHANGES**），分列规格轴发现、规范轴发现（注明文件行号、严重度 Blocker/Major/Minor 与直接证据）以及未验证项。

## worker 执行约定

1. 核对 `topic.md`、`manifest.tsv` 中 `t1gm` 指向 `task01.md` 且状态为 `active`。
2. 严禁修改任何源码、运行构建/全量测试或派发子 Agent。
3. 将完整审查结论写入 `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gm\report01.md`（先写临时稿再原子发布，留空 `## Lead 验收`），在终端输出回执绝对路径并保持空闲。
