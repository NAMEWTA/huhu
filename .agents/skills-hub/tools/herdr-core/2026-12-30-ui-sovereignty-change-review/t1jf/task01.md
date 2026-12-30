# task01.md 对抗性审查 `2026-12-30-unified-ui-sovereignty-and-design-iron-laws` 完整 Change

## 定位

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-30-ui-sovereignty-change-review`
- topic — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-30-ui-sovereignty-change-review\topic.md`
- manifest — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-30-ui-sovereignty-change-review\manifest.tsv`
- terminal_address — `t1jf`
- 身份核对 — 本机 Windows Herdr Core `0.1.23` 默认上下文，worker 进程内 `HC_TERMINAL_ID = t1jf`
- 当前任务 — `task01.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-30-ui-sovereignty-change-review\t1jf\task01.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-30-ui-sovereignty-change-review\t1jf\report01.md`
- 业务票据和验收 — 所属 Change：`2026-12-30-unified-ui-sovereignty-and-design-iron-laws`（设计阶段对抗性审查，无实施票；结果由 Lead 验收并据以修订 Change）
- Lead 回告方式 — 外部 Lead（无 `HC_TERMINAL_ID`），请写完审查产物与终稿回执 `report01.md` 后，在终端输出简要结论与报告绝对路径并结束本轮即可。
- 工作目录 — `D:\Document\code\huhu`
- 接续依据 — 无（首轮对抗性审查）

## 目标与输入

你担任独立、严苛的对抗性审查专家（`gpt-6.3-astra`, `max`），对新建的完整 Change：
`D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-30-unified-ui-sovereignty-and-design-iron-laws\`（共 22 份 Markdown 文档）进行深度核查、挑刺与事实对齐。

**用户原始目标摘要**：
1. 虽保留内置插件的后端高内聚组织，但全部内置插件均由同一作者维护，需将**全部前端 UI 与样式收回至 `D:\Document\code\huhu\packages\ui`** 统一管控，消除视觉与交互割裂。
2. 全面深度参考 GitHub T3 Code（本机已浅克隆至 `D:\Document\code\huhu\temp\sources\t3code`，提交 `a0f0224f053bc1bab4e0479a58e897f01dbd134f`），建立 Huhu 的前端架构铁律、多入口闭环与跨端零欠账铁律、产品设计铁律，并按 Theo 的“`AGENTS.md` = 全局环境变量、`SKILL.md` = 按需执行脚本”重构文档与 SKILL。
3. 零兼容、直接替换，相关文档、代码、SKILL、项目规则与 Lint 均可彻底重构；特别要求配合当前仓库最新 Lint 工具链（`oxlint 1.93.0`、`stylelint 16.26.1`、PostCSS 等）形成可执行铁律。
4. 当前仅打磨完整 Change，**严禁实施任何产品代码**。

**必须核对的 8 个对抗审查维度**：
1. **代码库事实核验（零放水）**：对照当前工作区（HEAD `baee3560`）真实源码，核查 Change 中引用的全部文件数量、超限文件清单与行数、依赖边、脚本清单、`oxlint 1.93.0` 规则名与配置字段、Electron main/preload 导入、插件导出（特别是跨插件运行时桥接如 `TaskAutomationViewsContext`、`@huhu/plugin-mail/desktop-attachments`、`@huhu/plugin-notes/ui-runtime`、`@huhu/plugin-ledger/ui-runtime`、`@huhu/plugin-tasks/ui-runtime`、`@huhu/plugin-automations/ui-runtime`、`@huhu/plugin-ssh/ui-file-window` 等）、测试与 E2E 入口是否准确、有无遗漏或错算！
2. **T3 Code 参考深度与适配准确性**：核查 `temp/sources/t3code`（`AGENTS.md`、`docs/internals/{01,10,11,16,18}_*.md`、`oxlint-plugin-t3code/`、`vite.config.ts`、`ComposerBanner.tsx`、`shared-tooltip.tsx`、`observeResize.ts`、`textDirection.ts`），检查是否有 T3 Code 中关键的前端设计/产品/Lint 机制被遗漏、误读或生搬硬套。
3. **目标架构与依赖 DAG 闭环**：严格审查 `packages/client-runtime`（无 React/DOM、无根 barrel）、`packages/ui` 五层单向依赖（`themes`/`primitives`/`layout`/`surfaces`/`shell`/`features`/`app`/`vendor`）、解散 `packages/workbench` 与 `packages/workbench-app`、保留 `packages/editor`、迁移 `orca/pdf` 是否存在隐藏循环依赖、首屏打包膨胀、桌面代码渗入 Web（`renderer-projection.mjs`）、主进程误引 React、或外部依赖未归位（如 `react-grid-layout`、`@tanstack/react-query`、`zustand`、`@xyflow/react`、`elkjs`、`echarts`、`pdfjs-dist`）等架构漏洞！
4. **Lint 与 CSS 门禁工程可行性**：逐条拷问 22 条 `huhu/*` 自定义 Oxlint 规则、内置 `react`/`unicorn`/`jsx-a11y` 规则与 10 项 `check-css-governance.mjs` 规则：是否存在真实 AST/PostCSS 无法可靠静态判定、或会在 Huhu 真实代码中造成严重误报/死锁的规则（如 `no-prose-em-dash`、`require-bidi-on-truncate`、`no-outset-state-indicators`、`no-static-inline-style`、`no-unreasoned-state-sync`、`max-settings-description-length`、`no-raw-control` 对原生 `<input>` / `<label>` / 编辑器 / 专业表面的边界、CSS 零重复选择器与 `primitives` 层零交集、以及 `check:ok-css` 与 Vite CSS 分块顺序）？给出精确修订建议！
5. **14 张票据的 DAG、并行边界与可交付性**：检查票 01–14 是否存在隐性依赖倒置、共享文件写冲突（如 `packages/ui/package.json`、`packages/client-runtime/package.json`、`themes.generated.css`、`oxlint.json`、测试夹具）、遗漏的超限文件（如票 08 标了 18 个 vs 实际 19+1 个！）、遗漏的脚本/配置文件、或过渡期单测无法运行的问题！
6. **产品设计铁律与多入口闭环完整性**：检查 7 条产品设计铁律、控件选型表、五态、分级确认、IME/焦点、多入口闭环（含 `check-surface-parity.mjs` 可静态检查 vs 不可静态检查边界）是否存在空泛或与 Huhu 实际场景（如 4 主题、通知岛、看板、终端单写者、Mail/Tasks 离场守卫）冲突之处。
7. **文档、SKILL 与在途 Change 衔接**：检查 Theo 分层落地（`AGENTS.md` vs 新建 `huhu-frontend-iron-laws` vs 存量 SKILL vs 随包 `skills/huhu-dev/` & `apps/engine/src/bundled-skills.ts` 同步清单 vs `notes/`）是否有遗漏的受影响文件；核查与在途 `2026-12-27-huhu-next-architecture-program`（C0–C5）及 `2026-12-28-accounting-firm-books` 的衔接风险。
8. **零兼容原则审查**：检查 Change 中是否暗藏任何不必要的兼容层、过渡开关、历史豁免或旧包残留。

## 读写范围与产物

- 可读范围 — 整个仓库 `D:\Document\code\huhu`（含 `temp/sources/t3code` 与本 Change 全部 22 份文档）。
- 可写业务范围 — **仅允许写入以下两个文件**：
  1. `D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-30-unified-ui-sovereignty-and-design-iron-laws\adversarial-review-codex-r1.md`
  2. `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-30-ui-sovereignty-change-review\t1jf\report01.md`
- 禁止改动 — 严禁修改任何其他文件（包括产品代码、配置、脚本及本 Change 的既有 22 份文档）；严禁启动子 Agent；严禁运行构建、安装、Vitest 或 Playwright。
- 预期产物 —
  1. `adversarial-review-codex-r1.md`：包含总体裁决（`GO` / `NO-GO`）、按严重度分级（`Blocker` / `Major` / `Minor` / `Suggestion`）并带唯一编号（如 `B01`、`M01`、`N01`）的全部发现（每条必须给出：精确问题、代码库/Change/T3Code 实证文件路径与行号、为什么会失败或产生隐患、具体可落地的修订方案），以及核验覆盖范围说明。
  2. `report01.md`：按下方完整报告格式填写并发布。

## 验收与验证

- 所有结论必须基于对工作区真实源码、脚本、配置、`temp/sources/t3code` 与本 Change 22 份文档的直接只读核查，不凭印象猜测。
- 运行附件 — 无（审查正文直接落盘到 `adversarial-review-codex-r1.md`）。

## worker 执行约定

1. 读 topic 和 manifest，核对实际 Core、Lead 侧共享根、完整地址与任务文件名，核对自身 `HC_TERMINAL_ID = t1jf`。
2. 先查 `report01.md`；无终稿且 manifest 当前行匹配且为 `active` 时开始执行。
3. 严禁修改除两个指定输出文件外的任何文件；保留 topic、manifest、task 不变。
4. 先写完 `adversarial-review-codex-r1.md`，再在回执同目录写完整临时稿并核对身份后，用不覆盖已有文件的操作发布 `report01.md`。
5. 发布后在终端简明回告审查结论与两个输出文件的绝对路径，等待 Lead 后续指示。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-30-ui-sovereignty-change-review
- terminal_address — t1jf
- task — task01.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-30-ui-sovereignty-change-review\t1jf\task01.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-30-ui-sovereignty-change-review\t1jf\report01.md
- 业务验收回执 — 2026-12-30-unified-ui-sovereignty-and-design-iron-laws 首轮对抗性审查待 Lead 验收
- 执行结果 — done

## 成果与运行指针

<列出审查产物路径、工作目录、核验基准 SHA 与核心裁决摘要（Blocker/Major/Minor 计数）。>

## 阻碍与接续

<无阻碍写无；否则给出阻碍与恢复条件。>

## Lead 验收

<worker 留空。>
```
