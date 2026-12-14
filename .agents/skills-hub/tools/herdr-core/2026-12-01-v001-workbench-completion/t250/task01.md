# task01.md 五份确认原型与 Linux 实际渲染的同状态截图采集工具

Lead 发布前已核对全部绝对路径可达，发布后保留原文件。worker 按本文件执行。

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion
- topic — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/topic.md
- manifest — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/manifest.tsv
- terminal_address — t250
- 身份核对 — 本机 `wta-ubuntu`、默认 `herdr-core`，worker 进程 `$HC_TERMINAL_ID` 应为 `t250`
- 当前任务 — task01.md（须与 manifest 一致）
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t250/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t250/report01.md
- 业务票据和验收 — 无（Lead 协调任务）（`evidences/` 下同名报告由 Lead 唯一写入，worker 不改）
- Lead 回告方式 — `hc send t24v "<回执绝对路径>"`
- 工作目录 — /home/wta/projects/huhu（主检出 main，与 Lead 共用，只提交自己的文件）
- 接续依据 — 无


## 目标与输入

用户要求：验收时在 Linux 上实际运行并截图，确认整体产品 UI 与已确认原型一致，不能再出现「UI 未实现」。你负责建立**可重复的同状态截图采集**，供 Lead 运行、供视觉审查者逐对比较。现在用于审计四项旧 Change 的残留缺口，之后用于 v001 实施后的最终验收。

五份确认原型（均可 `file://` 离线打开）：
1. 工作台界面修复 `/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/bug-fix_2026-11-30-workbench-ux-repair/prototype/index.html`（`app/mod-*.js`：showcase、knowledge、tasks、ledger、mail、automations、extensions）及 `prototype-review.md`、`spec.md`。
2. #19 homecli `/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-11-30-issue-19-homecli/prototype/index.html`（`view.js`、`flows.js`、`actions.js`）及其 `prototype-review.md`、`spec.md`。
3. #20 SSH `/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-11-30-issue-20-ssh-workbench/prototype/index.html`（`side.js`、`hostform.js`、`connect.js`、`session.js`、`files.js`、`tunnels.js`、`settings.js`）及其 `prototype-review.md`、`spec.md`。
4. #18 知识库 `/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-11-29-issue-18-knowledge-memory/prototype/index.html`（`knowledge.js`、`wiki.js`、`memory.js`、`review.js`、`search.js`、`msearch.js`、`sources.js`、`agent.js`、`extras.js`、`dialogs.js`）及其 `prototype-review.md`、`spec.md`。
5. v001 `/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/prototype/index.html`（`#chrome`、`#timezone`、`#tasks`、`#homecli`、`#ssh`）。

## 要交付的三件东西

1. **状态清单** `/home/wta/projects/huhu/temp/dev/2026-12-01-v001-workbench-completion/capture/states.md`：逐份原型列出每个可见页面/子视图/关键弹窗与菜单状态（每份原型至少覆盖其 prototype-review 场景覆盖表中的全部行），每行给：状态 ID（如 `ux-ledger-overview`、`h19-agent-terminal`、`s20-files-drawer`、`k18-memory-detail`、`v001-ssh-more-menu`）、原型进入方式（hash/点击序列）、生产应用进入方式、所需夹具（Vault 样例数据、隔离 HC、E2E 自带 SSH 测试服务器等）、v001 实施前后是否会改变。
2. **原型采集脚本** `/home/wta/projects/huhu/temp/dev/2026-12-01-v001-workbench-completion/capture/proto-capture.mjs`：用仓库已装的 `@playwright/test` Chromium 以 `file://` 打开各原型，按状态清单驱动并截图到 `<输出目录>/<状态ID>.proto.png`，视口 1280×800，主题 claude 浅色（原型默认）。参考已有 `/home/wta/projects/huhu/temp/dev/2026-12-01-v001-ux-repair/prototype-check/verify-proto.mjs`。这个脚本你可以自己运行调试（只读静态页面），每次运行用 `flock /home/wta/projects/huhu/temp/dev/verify.lock node <脚本> <输出目录>`，输出到 `/home/wta/projects/huhu/temp/dev/2026-12-01-v001-workbench-completion/capture/proto/`。
3. **生产采集 spec** `tests/e2e/visual-audit.spec.ts`：仿照 `tests/e2e/screenshots.spec.ts`，仅当 `HUHU_SHOTS_DIR` 存在时运行；复用 `tests/e2e/helpers/**` 与各模块现有 spec 的夹具、种子数据、隔离 HC（`HUHU_HOMECLI_HC_BIN`）、SSH 测试服务器与知识库样例，按状态清单把 Electron 应用驱动到同一状态，CDP 固定 1280×800、DPR 1，截图到 `$HUHU_SHOTS_DIR/<状态ID>.app.png`。每个状态独立 `test()`（可按模块分 `describe`），一个状态失败不影响其他状态；状态进入失败时也截当时画面并命名 `<状态ID>.app.FAILED.png`，测试本身用 `test.info().annotations` 记录原因而非直接中断整组。v001 尚未实现的状态（如派生 Space、SSH 新地址栏）按新原型的入口写，实施前失败属预期。

## 读写范围与产物

- 可写业务范围 — `tests/e2e/visual-audit.spec.ts`（及确需的 `tests/e2e/helpers/` 新增文件，不改现有 helper 行为）、`/home/wta/projects/huhu/temp/dev/2026-12-01-v001-workbench-completion/capture/**`。
- 工作目录 — 主检出 `/home/wta/projects/huhu`（分支 `main`）。Lead 也在主检出提交文档；你只用 `git commit -m "test(e2e): ..." -- tests/e2e/visual-audit.spec.ts <新增 helper>` 提交自己的文件。`temp/` 被忽略，不提交。
- **不要运行生产 spec**（E2E 由 Lead 运行）。写好后在回执给出运行命令，Lead 运行后会把失败列表发回给你修。

## 验收与验证

- 状态清单完整覆盖五份原型的 prototype-review 场景；原型截图已全部生成且无 console error；生产 spec 能通过 `pnpm exec tsc --noEmit`（若 tests 有独立 tsconfig 就单独检查该配置，否则说明）并能被 `pnpm exec playwright test tests/e2e/visual-audit.spec.ts --list` 列出。
- 运行附件 — 上述 temp 目录。

## 通用约束（全部必须遵守）

- 先读根 `/home/wta/projects/huhu/AGENTS.md`。项目未发布：直接替换旧实现，同一提交删除被替换的代码、样式、测试与文档，不写兼容、迁移、别名、开关。
- **复用优先、复制复刻优先。** 先看 Huhu 现有实现，再看 `/home/wta/projects/huhu/temp/sources` 中的参考项目（herdr-app、herdr-core、termix、netcatty、electerm、open-knowledge、orca 等），可直接复制、移植、改写源码与交互，不要按自己的想法自创交互或视觉。确认原型是可见效果与交互的唯一依据：逐个打开原型源码（HTML/CSS/JS），按原型的结构、层次、尺寸、文案与状态实现，不做表面微调。复刻时在提交信息或代码注释里写明来源固定提交 URL。
- 涉及 HTML、CSS 或客户端 TS 前，按 `/home/wta/projects/huhu/.agents/skills/zh-modern-web-guidance/SKILL.md` 执行 search 与 retrieve 并遵循结果。桌面按 Electron 44.9.1 / Chromium 152，Web 按 Baseline Widely available；桌面能力走 `window.huhuHost`。
- 落地符合 Huhu 的命名、目录、设计系统（`packages/ui` 组件与 token、样式层规则）、能力描述符和测试规范。
- **验证。** 只运行受影响的单个定向单测文件，每次一个：`flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <测试文件>`。**禁止**运行 build、全量 test、全仓 typecheck/lint、knip、Playwright E2E、打包、截图；可以对单个包运行 `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm --filter <包名> exec tsc --noEmit -p .` 之类的单包类型检查，但每次一个。E2E 只写 spec，在回执中列出需 Lead 执行的 spec 路径与 `-g` 用例名。
- **提交。** 在本工作目录的分支上按票独立提交（形如 `fix(ssh): ... (P05)`），提交前 `git status` 核对只包含本任务路径；与他人共用检出时只用 `git commit -m ... -- <自己的路径>` 提交自己的文件，不 `git add -A`、不 stash、不 reset、不改他人文件。不得修改 `.agents/dev/changes/**`、根 `AGENTS.md`、依赖锁文件（确需新依赖先在回执说明）。不得启动其他 agent。
- 遇到跨票的共享文件冲突、规格矛盾或无法判断的产品取舍，写入回执「阻碍与接续」并 `hc send t24v` 说明，不自行扩大范围。

## worker 执行约定

1. 读 topic 和 manifest，核对自身 `HC_TERMINAL_ID` 为 `t250`，manifest 中 `t250` 指向 `task01.md` 且为 `active`。
2. 先查回执路径，已有身份匹配的终稿只回告路径。
3. 完成后先写临时稿，核对身份后用不覆盖已有文件的方式发布终稿（如 `ln report.tmp report01.md && rm report.tmp`），格式见下。回执写明：① 提交 SHA 与关键改动文件；② 逐条对照原型/规格的完成情况（含未做与原因）；③ 实际跑过的定向单测命令与结果；④ 需 Lead 执行的 E2E spec 路径与用例名及视觉验收检查点；⑤ 遵循的 modern-web-guidance 规则；⑥ 未运行项。
4. 发布后 `hc send t24v "/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t250/report01.md"`，然后等待 Lead 下一项派发。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion
- terminal_address — t250
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t250/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t250/report01.md
- 业务验收报告 — <原票同名 evidences 路径，或无>
- 执行结果 — <done 或 blocked>

## 成果与运行指针

## 阻碍与接续

## Lead 验收

```
