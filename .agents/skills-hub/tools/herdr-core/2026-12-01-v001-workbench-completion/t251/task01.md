# task01.md v001 整合改动独立只读 Diff 审查

Lead 发布前已核对全部绝对路径可达，发布后保留原文件。worker 按本文件执行。

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion
- topic — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/topic.md
- manifest — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/manifest.tsv
- terminal_address — t251
- 身份核对 — 本机 `wta-ubuntu`、默认 `herdr-core`，worker 进程 `$HC_TERMINAL_ID` 应为 `t251`
- 当前任务 — task01.md（须与 manifest 一致）
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t251/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t251/report01.md
- 业务票据和验收 — 无（独立审查）（`evidences/` 下同名报告由 Lead 唯一写入，worker 不改）
- Lead 回告方式 — `hc send t24v "<回执绝对路径>"`
- 工作目录 — /home/wta/projects/huhu（主检出 main，严格只读）
- 接续依据 — 无


## 目标与输入

按 `.agents/skills/dev-review/SKILL.md` 对 `main` 上 v001 完整整合改动（`e6d3017e..ff800458`，合并了 `v001/ui`、`v001/timezone`、`v001/remote` 及集成修整）进行**独立只读审查**。

核对依据：
- 规格：`/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/spec.md`（§1–§7，R1–R7）
- 决策：`/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/decisions.md`（D01–D13）
- 票据：`/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/tasks/P01-*.md` 至 `P05-*.md`
- 已确认原型：`/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/prototype/`（指纹 782f1908）
- 项目规范：根 `/home/wta/projects/huhu/AGENTS.md`（未发布不做兼容、安全边界、宿主接口、Electron/Web 分离）
- 各实施者回执：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t24w/report01.md`、`t24x/report01.md`、`t24y/report01.md`、`t24z/report01.md`

重点审查方向：
1. **规格与决策偏离 / 遗漏**：逐项对照 R1–R7 检查是否有未实现、半成品、或偷偷保留旧兼容层/旧字段/旧开关之处。特别核查：
   - R1/R2：`window-chrome.ts` 透明底色与符号色、`view-etc.css` 的 `select:where(:not([multiple], [size], [class~="ok-root"] *))` 对 82 个文件及局部 CSS 是否存在遗漏或截断风险；
   - R3：是否存在漏网的 `trigger.zone` / `book.timeZone` / 本地时区 fallback / `formatMoment` 格式拼接缺陷（如之前发现 `GMT+812:05:00` 缺空格）；调度器 T 边界、账本缓存失效与迟到旧响应竞态、两处导入例外边界；
   - R4：是否彻底清除 `CompletionCircle` 及所有列表行首旧元素；
   - R5/R6：`homecli` 派生 Space 归属边界、目录规范化（POSIX/Windows/UNC）、进程代次校验、单输入租约、断线与最后退出逻辑、是否绝对未碰 `herdr-app` docs.json、是否彻底删除 `AgentPeek` / `pinned` / `read` 及 3 项旧能力；
   - R7：SSH 文件抽屉与独立页签、`FloatingMenu` popover/锚点/键盘/回焦、`Toolbar`、`FileAddressBar`、以及五个相邻面板（`MonitorSidebar`、`TransferCenter`、`ForwardingPanel`、`WorkspaceRunView`、`SshSharedTools`）是否彻底消除裸 `<details>` 与按钮墙；并专门评估 `t24z` 在回执里提到的两项取舍（合并目录跟随两方向开关、未在抽屉新增监控/传输页签）是否违背规格或确认原型。
2. **跨边界与安全缺陷**：IPC/WS 权限边界、跨 Vault 隔离、Web 端宿主能力泄漏（如桌面 sudo/ZIP/外部 HC 暴露到独立 Web）、状态竞态与内存/事件监听器泄漏。
3. **结论分级**：严格区分「阻塞缺陷（必须修复）」「非阻塞改进建议」「已确认无问题」「未验证项（需运行/实机确认）」，每条发现必须附准确文件路径、行号与具体触发路径。

## 读写范围与产物

- 可读范围 — 整个仓库（只读）
- 可写业务范围 — **无（严格只读，不修改任何仓库业务文件，不跑 build/test/E2E）**
- 预期产物 — 回执 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t251/report01.md`

## 验收与验证

- 逐条给出文件路径、行号与规格条款号；不重复猜测，用实际 `git diff e6d3017e..ff800458` 与源码核实。
- 运行附件 — 无。

## 通用约束（全部必须遵守）

- 先读根 `/home/wta/projects/huhu/AGENTS.md`。项目未发布：直接替换旧实现，同一提交删除被替换的代码、样式、测试与文档，不写兼容、迁移、别名、开关。
- **复用优先、复制复刻优先。** 先看 Huhu 现有实现，再看 `/home/wta/projects/huhu/temp/sources` 中的参考项目（herdr-app、herdr-core、termix、netcatty、electerm、open-knowledge、orca 等），可直接复制、移植、改写源码与交互，不要按自己的想法自创交互或视觉。确认原型是可见效果与交互的唯一依据：逐个打开原型源码（HTML/CSS/JS），按原型的结构、层次、尺寸、文案与状态实现，不做表面微调。复刻时在提交信息或代码注释里写明来源固定提交 URL。
- 涉及 HTML、CSS 或客户端 TS 前，按 `/home/wta/projects/huhu/.agents/skills/zh-modern-web-guidance/SKILL.md` 执行 search 与 retrieve 并遵循结果。桌面按 Electron 44.9.1 / Chromium 152，Web 按 Baseline Widely available；桌面能力走 `window.huhuHost`。
- 落地符合 Huhu 的命名、目录、设计系统（`packages/ui` 组件与 token、样式层规则）、能力描述符和测试规范。
- **验证。** 只运行受影响的单个定向单测文件，每次一个：`flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <测试文件>`。**禁止**运行 build、全量 test、全仓 typecheck/lint、knip、Playwright E2E、打包、截图；可以对单个包运行 `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm --filter <包名> exec tsc --noEmit -p .` 之类的单包类型检查，但每次一个。E2E 只写 spec，在回执中列出需 Lead 执行的 spec 路径与 `-g` 用例名。
- **提交。** 在本工作目录的分支上按票独立提交（形如 `fix(ssh): ... (P05)`），提交前 `git status` 核对只包含本任务路径；与他人共用检出时只用 `git commit -m ... -- <自己的路径>` 提交自己的文件，不 `git add -A`、不 stash、不 reset、不改他人文件。不得修改 `.agents/dev/changes/**`、根 `AGENTS.md`、依赖锁文件（确需新依赖先在回执说明）。不得启动其他 agent。
- 遇到跨票的共享文件冲突、规格矛盾或无法判断的产品取舍，写入回执「阻碍与接续」并 `hc send t24v` 说明，不自行扩大范围。

## worker 执行约定

1. 读 topic 和 manifest，核对自身 `HC_TERMINAL_ID` 为 `t251`，manifest 中 `t251` 指向 `task01.md` 且为 `active`。
2. 先查回执路径，已有身份匹配的终稿只回告路径。
3. 完成后先写临时稿，核对身份后用不覆盖已有文件的方式发布终稿（如 `ln report.tmp report01.md && rm report.tmp`），格式见下。回执写明：① 提交 SHA 与关键改动文件；② 逐条对照原型/规格的完成情况（含未做与原因）；③ 实际跑过的定向单测命令与结果；④ 需 Lead 执行的 E2E spec 路径与用例名及视觉验收检查点；⑤ 遵循的 modern-web-guidance 规则；⑥ 未运行项。
4. 发布后 `hc send t24v "/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t251/report01.md"`，然后等待 Lead 下一项派发。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion
- terminal_address — t251
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t251/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t251/report01.md
- 业务验收报告 — <原票同名 evidences 路径，或无>
- 执行结果 — <done 或 blocked>

## 成果与运行指针

## 阻碍与接续

## Lead 验收

```
