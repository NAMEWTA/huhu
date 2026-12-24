# A03 独立 Diff 审查回执

**REQUEST_CHANGES**　1 项 Major，1 项 Minor，未发现 Blocker。当前迁出已完成，但阻止 UI 反向依赖回流的规则仍有已复现的缺口。建议修复 S1 后复审，N1 同批处理。

- 终端 `t1gm`（`codex-review-1`）。已核对 `HC_TERMINAL_ID`、`hc get t1gm`、[topic.md](../topic.md) 和 [manifest.tsv](../manifest.tsv)，派发为 [task01.md](task01.md) 且状态为 `active`。实施者为 `t1gn`。
- Windows，`feat/a03-shared-ui-primitives`。两轴均以 `05cd30b9ebdb4fd11aa644b546be158f81107c6f..9c14719d1981e93cc4c66a0ae7210668e8157e3a` 为准。合并基点等于基准，只有一个提交，102 个文件，+900 / −189。只读复核的 `wt-slot-1` 与目标 SHA 一致且干净，不含主检出和派发目录的工作区差异。
- 依据为 [A03 原票](../../../../dev/changes/2026-12-22-product-perfection-overhaul/tasks/03-shared-ui-primitives-and-css-baseline.md) 第 6、12–19 行、D-04、M11、根 `AGENTS.md` 与本次追加授权。时间模块同步迁出，只有 ConfirmDialog 采用遮罩按下和抬起配对。以下源码行号均指目标提交。

## 规格轴

### S1 · Major · engine 和 shared 仍可经 CommonJS 和内联类型引用引入 UI

`oxlint.json:48–69,105–126` 仅通过 `no-restricted-imports` 限制包名。`scripts/check-lint-rules.mjs:34–39` 新增样例覆盖静态导入、转出和允许的合同路径，缺少下表两类违规。A03 第 18 行要求拦截 engine 重新导入 UI 子路径。

使用锁定的 Oxlint 1.93.0、目标检出的 `oxlint.json` 和 `--lsp`，通过 `textDocument/didOpen` 送入未保存的内存样例。TS 分别使用 `plugins/versioning/src/engine/repo.ts` 和 `plugins/automations/src/shared/schedule-summary.ts` 的 URI，CommonJS 对照使用 `plugins/homecli/src/engine/agy-dispatch-helper.cjs`。下列结果来自诊断返回，未将样例写到源文件。

| 样例 | 实测 |
| --- | --- |
| `const b = require("@huhu/ui/controls")` | 两个 TS 路径及 CJS 均未报错，CJS 中的 `require("@huhu/ui")` 也未报错 |
| `export type C = import("@huhu/ui/controls").ButtonProps` | 两个 TS 路径均未报错，根入口的内联类型引用也未报错 |
| `import type { ButtonProps } from "@huhu/ui/controls"`、静态转出根入口及子路径 | 两个 TS 路径均报 `eslint(no-restricted-imports)` |
| `import("@huhu/ui/controls")` 作为运行时表达式 | 三个路径均报同一违规，证明相应目录已加载规则 |
| 从 `@huhu/contracts/vault-time` 转出 `formatVaultInstant` | 两个 TS 路径均允许，符合预期 |

实际仓库使用这些语法，例如 `plugins/homecli/src/engine/agy-dispatch-helper.cjs:3–7`、`plugins/homecli/src/engine/index.ts:116`。三个插件均声明 UI 依赖。后续代码能在 lint 无提示时重新建立运行时或类型依赖。**本提交的 engine、shared 未发现实际 UI 引用**，此项影响防回退验收。

建议保留现有静态和动态导入检查，补充字面量 `require` 与 TS 内联导入类型的检查。可参考 `scripts/lint-homecli-terminal.mjs:21–35` 的节点访问方式。把上表漏检样例加入 `scripts/check-lint-rules.mjs`，覆盖两个目录与实际 CJS 扩展名，并以相同语法验证 contracts 仍放行。

### 其余规格核对

- `packages/ui/src/components/PasswordInput.tsx:13–68` 在同一原生输入上切换显隐，透传 ref、表单归属、名称、约束和自动填充值。现有密码默认不生成。组合态、原生 isComposing 和 229 分支拦截确认回车，普通 Enter 保留默认行为。辅助按钮默认 `type="button"`（`ui.tsx:132–148`）。默认生成 24 字符，64 字符表每个字节取 6 位，默认 144 位，长度不足 22 时不提供生成。未改文件选择或日期输入实现。
- `ConfirmDialog.tsx:25–43` 是唯一设置 `dismissOnBackdrop="click"` 的调用方。`Dialog.tsx:106–111,143–161,176–187,206–217,245–285` 保留初焦取消、原生 cancel、关闭后还焦和忙碌保护。支持时用 `closedby="any"`，回退路径核对同一指针及两端位置并处理取消。普通 Dialog 仍默认不响应遮罩，显式 true 时按下即关，回归断言见 `packages/ui/test/dialog-motion.test.tsx:301–310`。
- `ConflictResolver.tsx:19–55` 只列差异，空值有标识，复制、取消、重提分属三个回调。复制失败处理见 `feedback.tsx:54–73`。完整草稿与重提版本由调用方持有。`KeyValueGrid.tsx:18–32` 保留零值、完整复制文本与同一行操作，键盘例外见 N1。`ShortcutKbd.tsx:7–39` 对登记串逐键映射，macOS 显示 ⌘，Win/Linux 显示 Ctrl，可访问名称也无 `Mod+`。现有向导字面量属 A17 接入范围。
- 按 `scripts/check-css-duplicates.mjs:8–35` 的分组、上下文和选择器归一方式，以 PostCSS 只读复算 79 个 CSS 文件，逐键比较两版 `scripts/css-duplicates-baseline.json`。原 88 项中删除 61 项，31 项出现一次，30 项零次。实测活重复 27 项，保留 27 项，键和计数差异均为 0。

## 规范轴

### N1 · Minor · 只读长值截断后缺少键盘查看路径

`packages/ui/src/components/KeyValueGrid.tsx:21–30` 允许 `truncate: true` 同时省略 `copyable` 和 `action`。此时 dd 内只有带 title 的普通 span。`packages/ui/src/styles/components/shared-fields.css:35–40` 在支持悬停的精细指针设备上，仅悬停或行内获得焦点才解除截断。若长路径超过列宽，Tab 会跳过整行，纯键盘用户无法触发完整显示。依据为根 `AGENTS.md:20`。这是 DOM 与选择器的直接推导，尚未做宿主渲染复现。

建议无可聚焦操作时让长值换行，或提供键盘可达的展开方式。`packages/ui/test/key-value-grid.test.tsx:7–23` 的截断样例带复制按钮，需另覆盖无操作的长值行，并在窄列下核对 Tab 查看全文。

### 跨包与样式边界

- `packages/contracts/package.json:8–9` 提供新路径，`packages/ui/package.json:6–10` 与 `packages/ui/src/index.ts:1–17` 不再提供旧子路径、时间符号或兼容转发。两次移动前后 blob 分别为 `4220e59bd206c25d116c4a90609bd050789e0b95` 和 `0e9bf98fb042c09d52aceabd27cf135841b642fe`。Git 读取、路径授权、时间格式化实现未变。Automations 已移除 `formatMoment` 包装。
- 全仓 `git grep` 排除 `.agents` 历史资料后，两条旧 UI 子路径均零命中。枚举 apps、packages、plugins、tests 的 3,478 个 JS/TS 系列文件，以 TypeScript AST 核对候选导入。Git 历史 13 个文件，时间模块 61 个 src 文件及 1 个合同测试均直连新路径，相关工作区已声明 contracts。未发现从 UI 根引入时间函数或类型。特别复核 `tests/e2e`、`apps/desktop`、`apps/web`，无漏改证据。非 vendor 的 src 调用映射为根入口 277、controls 83、交集 76，与[实施回执](../t1gn/report01.md)迁出后统计一致。
- 新增行未见显式 any 类型、TODO 或 FIXME。`packages/ui/src/styles/index.css:4,51–52` 保持七层顺序，新增样式通过 `layer(components)` 引入，五个新增类均以 `.hu-` 开头，编辑器源码未命中同名类。Sonner 无层白名单、四套主题定义及生成色值、编辑器 `.ok-root` 作用域无差异。桌面 `apps/desktop/src/renderer/index.html:12` 与 Web `apps/web/index.html:13` 声明一致。源码检索不能证明构建产物碰撞检查通过。

## 验证边界与接续

- 本轮独立执行 `git merge-base`、`git diff --check`、`git show`、`git grep`、只读 AST 统计及上述内存诊断。已按 Modern Web Guidance 检索和读取表单、自动填充、IME、弹窗、无障碍与 CSS 指南。首次诊断客户端重复发送 shutdown，退出时报 `ERR_STREAM_WRITE_AFTER_END`。修正内存探针的关闭逻辑后经统一验证名额串行复测，三个路径正常返回并退出。无遗留验证进程。
- 实施者自报 28 个文件最终 404 通过、0 失败、1 项因 Windows 文件名限制跳过，五个原语合计 16 项通过，CSS 类、重复和 lint 夹具检查通过。首次失败与复验过程见[实施回执](../t1gn/report01.md)。本轮未重跑这些用例，未独立核验其原始日志。
- 本轮未跑构建、全仓类型检查、全仓 lint、单测、E2E、打包或截图。未验证真实密码管理器、输入法、原生遮罩、跨宿主焦点和窄屏渲染。修正后由 Lead 核对负向样例、真实宿主操作及 `pnpm build` 内的 `check-ok-class-collisions`。本轮未改源码、未提交、未派发。

## Lead 验收

- 清单决定：`done`（独立审查质量极高，已采纳 S1 Major 与 N1 Minor，派发 `t1gn/task02.md` 返修，修后将再次交 `t1gm` 复审）。
