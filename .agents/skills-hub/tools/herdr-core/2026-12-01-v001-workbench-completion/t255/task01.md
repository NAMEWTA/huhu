# task01.md Linux 实机截图视觉验收：homecli（h19-*）与 SSH 工作台（s20-*）

Lead 发布前已核对全部绝对路径可达，发布后保留原文件。worker 按本文件执行。

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion
- topic — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/topic.md
- manifest — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/manifest.tsv
- terminal_address — t255
- 身份核对 — 本机 `wta-ubuntu`、默认 `herdr-core`，worker 进程 `$HC_TERMINAL_ID` 应为 `t255`
- 当前任务 — task01.md（须与 manifest 一致）
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t255/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t255/report01.md
- 业务票据和验收 — 无（pi 视觉验收 h19-* + s20-*）（`evidences/` 下同名报告由 Lead 唯一写入，worker 不改）
- Lead 回告方式 — `hc send t24v "<回执绝对路径>"`
- 工作目录 — /home/wta/projects/huhu（只读视觉审查）
- 接续依据 — 无


## 目标与输入

用户明确要求使用 pi `openai-magpie/gpt-6.2-sol` 逐对查看 Linux 实际渲染截图与已确认原型截图，确保整体产品 UI 设计效果无误、不存在「UI 未实现」「布局错乱」「控件未居中」「按钮墙/裸 details」「空白死区」等问题。

你的检查范围（全部位于 `/home/wta/projects/huhu/temp/dev/2026-12-01-v001-workbench-completion/capture`）：
- 原型图目录：`/home/wta/projects/huhu/temp/dev/2026-12-01-v001-workbench-completion/capture/proto/`（文件名 `<ID>.proto.png`）
- 实机图目录：`/home/wta/projects/huhu/temp/dev/2026-12-01-v001-workbench-completion/capture/app-after/`（文件名 `<ID>.app.png`）
- 状态说明清单：`/home/wta/projects/huhu/temp/dev/2026-12-01-v001-workbench-completion/capture/states.md`
- **你的分配前缀**：所有已生成的 `h19-*.app.png`（9 对）与 `s20-*.app.png`（28 对），共 37 对！先列出 `ls /home/wta/projects/huhu/temp/dev/2026-12-01-v001-workbench-completion/capture/app-after/h19-*.app.png /home/wta/projects/huhu/temp/dev/2026-12-01-v001-workbench-completion/capture/app-after/s20-*.app.png` 确认全部 ID。

核查规则：
1. **必须用 `read` 工具逐对实际查看每一对 `<ID>.proto.png` 与 `<ID>.app.png`**（每次可并行读取多张图，但 37 对全都要真正看过）。
2. 注意 v001（`782f1908`）对旧 #19/#20 原型的明确升级：
   - homecli：已刻意删除只读预览卡 `AgentPeek` 与「固定/标为已读」，新增按目录自动派生的 Space 与主区直开实时终端，新增右侧 Orca 式会话历史栏（仅适配 pi/codex/claude/agy）；
   - SSH：已刻意删除旧「更多文件工具」嵌套折叠与按钮墙，改为单行地址栏 + 单行工具栏 + `⋮` 更多菜单 + 抽屉四页签「文件 | 隧道 | 监控 | 传输」，以及 5 个相邻面板（监控/传输/转发/运行配置/共享工具）轻量化重做。
3. 严苛把关真正的问题，分三级记录到回执 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t255/report01.md`：
   - **P0（UI 未实现 / 严重偏离原型 / 截断重叠 / 下拉框未居中 / 残余按钮墙或裸 details / 空白死区）**：给状态 ID、具体视觉现象、对照原型缺少或偏离了什么。
   - **P1（排版间距、对齐、样式层次、图标细节瑕疵）**：给状态 ID 与具体改进点。
   - **PASS（一致或仅为样例数据不同 / 已按 v001 合法演进）**：汇总列出。

## 读写范围与产物

- 可读范围 — `/home/wta/projects/huhu/temp/dev/2026-12-01-v001-workbench-completion/capture/**` 与仓库只读
- 可写业务范围 — **无（严格只读视觉审查，不改代码）**
- 预期产物 — 回执 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t255/report01.md`

## 验收与验证

- 37 对图全部实看并逐一归入 P0 / P1 / PASS。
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

1. 读 topic 和 manifest，核对自身 `HC_TERMINAL_ID` 为 `t255`，manifest 中 `t255` 指向 `task01.md` 且为 `active`。
2. 先查回执路径，已有身份匹配的终稿只回告路径。
3. 完成后先写临时稿，核对身份后用不覆盖已有文件的方式发布终稿（如 `ln report.tmp report01.md && rm report.tmp`），格式见下。回执写明：① 提交 SHA 与关键改动文件；② 逐条对照原型/规格的完成情况（含未做与原因）；③ 实际跑过的定向单测命令与结果；④ 需 Lead 执行的 E2E spec 路径与用例名及视觉验收检查点；⑤ 遵循的 modern-web-guidance 规则；⑥ 未运行项。
4. 发布后 `hc send t24v "/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t255/report01.md"`，然后等待 Lead 下一项派发。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion
- terminal_address — t255
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t255/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t255/report01.md
- 业务验收报告 — <原票同名 evidences 路径，或无>
- 执行结果 — <done 或 blocked>

## 成果与运行指针

## 阻碍与接续

## Lead 验收

```
