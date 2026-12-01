# task01.md Linux 实机截图视觉验收：工作台界面修复（ux-*）与 v001 专项（v001-*）

Lead 发布前已核对全部绝对路径可达，发布后保留原文件。worker 按本文件执行。

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion
- topic — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/topic.md
- manifest — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/manifest.tsv
- terminal_address — t254
- 身份核对 — 本机 `wta-ubuntu`、默认 `herdr-core`，worker 进程 `$HC_TERMINAL_ID` 应为 `t254`
- 当前任务 — task01.md（须与 manifest 一致）
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t254/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t254/report01.md
- 业务票据和验收 — 无（pi 视觉验收 ux-* + v001-*）（`evidences/` 下同名报告由 Lead 唯一写入，worker 不改）
- Lead 回告方式 — `hc send t24v "<回执绝对路径>"`
- 工作目录 — /home/wta/projects/huhu（只读视觉审查）
- 接续依据 — 无


## 目标与输入

用户明确要求使用 pi `openai-magpie/gpt-6.2-sol` 逐对查看 Linux 实际渲染截图与已确认原型截图，确保整体产品 UI 设计效果无误、不存在「UI 未实现」「布局错乱」「控件未居中」「按钮墙/裸 details」「空白死区」等问题。

你的检查范围（全部位于 `/home/wta/projects/huhu/temp/dev/2026-12-01-v001-workbench-completion/capture`）：
- 原型图目录：`/home/wta/projects/huhu/temp/dev/2026-12-01-v001-workbench-completion/capture/proto/`（文件名 `<ID>.proto.png`）
- 实机图目录：`/home/wta/projects/huhu/temp/dev/2026-12-01-v001-workbench-completion/capture/app-after/`（文件名 `<ID>.app.png`）
- 状态说明清单：`/home/wta/projects/huhu/temp/dev/2026-12-01-v001-workbench-completion/capture/states.md`
- **你的分配前缀**：所有已生成的 `ux-*.app.png`（45 对）与 `v001-*.app.png`（20 对），共 65 对！先列出 `ls /home/wta/projects/huhu/temp/dev/2026-12-01-v001-workbench-completion/capture/app-after/ux-*.app.png /home/wta/projects/huhu/temp/dev/2026-12-01-v001-workbench-completion/capture/app-after/v001-*.app.png` 确认全部 65 个 ID。

核查规则：
1. **必须用 `read` 工具逐对实际查看每一对 `<ID>.proto.png` 与 `<ID>.app.png`**（每次可并行读取多张图加速，但 65 对全都要真正看过，不得跳看或臆断）。
2. 注意 v001（`782f1908`）对旧工作台原型（`4f8bf797`）的明确覆盖：
   - R4：任务列表行首**已刻意删除**空心完成圆圈，只保留单一三态状态菜单（不要把这当缺口）；
   - R3：表单、提醒、自动化与新建/设置账本**已刻意删除**「修改时区」「业务时区」（仅外部导入保留来源时区）；
   - R2：全仓所有下拉选择框文字与箭头必须严格垂直居中（重点盯图中的每一个下拉框！）；
   - R7：SSH 抽屉为「文件 | 隧道 | 监控 | 传输」四页签 + 单行地址栏 + 单行工具栏 + 紧凑列表。
3. 严苛把关真正的问题，分三级记录到回执 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t254/report01.md`：
   - **P0（UI 未实现 / 严重偏离原型 / 截断重叠 / 下拉框未居中 / 残余按钮墙或裸 details / 空白死区）**：必须给状态 ID、具体视觉现象、对照原型缺少或偏离了什么。
   - **P1（排版间距、对齐、样式层次、文案/图标细节瑕疵）**：给状态 ID 与具体改进点。
   - **PASS（一致或仅为样例数据不同 / 已按 v001 合法演进）**：按分组列表汇总即可。

## 读写范围与产物

- 可读范围 — `/home/wta/projects/huhu/temp/dev/2026-12-01-v001-workbench-completion/capture/**` 与仓库只读
- 可写业务范围 — **无（严格只读视觉审查，不改代码）**
- 预期产物 — 回执 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t254/report01.md`

## 验收与验证

- 65 对图全部实看并逐一归入 P0 / P1 / PASS；不得漏看任何已存在的 `.app.png`。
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

1. 读 topic 和 manifest，核对自身 `HC_TERMINAL_ID` 为 `t254`，manifest 中 `t254` 指向 `task01.md` 且为 `active`。
2. 先查回执路径，已有身份匹配的终稿只回告路径。
3. 完成后先写临时稿，核对身份后用不覆盖已有文件的方式发布终稿（如 `ln report.tmp report01.md && rm report.tmp`），格式见下。回执写明：① 提交 SHA 与关键改动文件；② 逐条对照原型/规格的完成情况（含未做与原因）；③ 实际跑过的定向单测命令与结果；④ 需 Lead 执行的 E2E spec 路径与用例名及视觉验收检查点；⑤ 遵循的 modern-web-guidance 规则；⑥ 未运行项。
4. 发布后 `hc send t24v "/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t254/report01.md"`，然后等待 Lead 下一项派发。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion
- terminal_address — t254
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t254/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t254/report01.md
- 业务验收报告 — <原票同名 evidences 路径，或无>
- 执行结果 — <done 或 blocked>

## 成果与运行指针

## 阻碍与接续

## Lead 验收

```
