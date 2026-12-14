# task01.md 终轮收口（#18 知识库与记忆 + #19 homecli）：审查阻塞 + pi 视觉缺口 + shell.spec 2 例

Lead 发布前已核对全部绝对路径可达，发布后保留原文件。worker 按本文件执行。

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion
- topic — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/topic.md
- manifest — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/manifest.tsv
- terminal_address — t25g
- 身份核对 — 本机 `wta-ubuntu`、默认 `herdr-core`，worker 进程 `$HC_TERMINAL_ID` 应为 `t25g`
- 当前任务 — task01.md（须与 manifest 一致）
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t25g/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t25g/report01.md
- 业务票据和验收 — 终轮收口：#18 knowledge + #19 homecli（`evidences/` 下同名报告由 Lead 唯一写入，worker 不改）
- Lead 回告方式 — `hc send t24v "<回执绝对路径>"`
- 工作目录 — /home/wta/projects/huhu/.agents/dev/worktree/final-knowledge（分支 v001/final-knowledge）
- 接续依据 — 无


## 目标与输入

先读独立复核报告 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t251/report02.md`（#1 残留、新阻塞 #2）与 `pi` 视觉验收报告 `/home/wta/projects/huhu/temp/dev/2026-12-01-v001-workbench-completion/pi-reviews/k18-b1.md`、`k18-b2.md`、`h19-b1.md`、`h19-b2.md`、`ux-b1.md`（`ux-knowledge-properties`），并对照原型源码（`/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-11-29-issue-18-knowledge-memory/prototype/` 与 `2026-11-30-issue-19-homecli/prototype/`）及并排图 `/home/wta/projects/huhu/temp/dev/2026-12-01-v001-workbench-completion/capture/pairs/k18-*.pair.png`、`h19-*.pair.png`，在分支 `v001/final-knowledge` 彻底修复以下全部问题：

### A. #19 homecli 审查阻塞与 E2E/视觉收口（`plugins/homecli/**`、`tests/e2e/shell.spec.ts`）
1. **`t251` #1 残留（`plugins/homecli/src/engine/workbench-agents.ts:67-72,220-224,313-354`）**：
   - 根因：曾合法显示的远端进程若在同一代次内更改 `huhu.vault` 归属，初筛过滤后 `missing` 路径经 `terminal.get` 取回最新事实，仅检查身份与 live 未复核 `ownsTerminal(latest, vaultId)`，导致旧标题/目录作为 offline 被重新塞回投影。
   - 修复：在 `missing` 复核路径对 `terminal.get` 结果也用同一 `ownsTerminal` 校验；归属变为其他 Vault 时立即移除不保留。仅在真正读取失败时才保留仍授权的旧事实。在 `plugins/homecli/test/target-workspaces.test.ts` 补充同代次运行中归属变更的单测！
2. **`t251` 新阻塞 #2（`plugins/homecli/src/engine/workbench-agents.ts:344-354,383-394`）**：
   - 根因：已退出派生 Space 保存成功后立即删掉 `openedSpaces`；若响应丢失前端按原参数重试，会在查 `SpaceStore` 已有绑定前就报错「工作目录需要重新确认」。
   - 修复：保存入口先按（machineId, 规范目录）或有界保存回执缓存检查 `SpaceStore` 是否已存在对应持久 Space，若存在则幂等返回该 Space，确保断网/丢回执重试符合规格 §6.4。补充单测！
3. **`shell.spec.ts` 剩余 2 条 homecli 失败（`tests/e2e/shell.spec.ts:2469,2578`）**：
   - 2469 行 `workspace-split-up` 与 2578 行 `workspace-pane-move` 都在分栏「分栏更多操作」菜单内，更新为先点开该分栏的更多菜单再点击对应项（同 2750 行的修复方式，保留全部业务断言）。
4. **`pi` homecli 视觉打磨（`h19-b1.md`、`h19-b2.md`）**：
   - `h19-changes-confirm`：提交确认对话框内显示即将提交的提交说明预览（对照 `2026-11-30-issue-19-homecli/prototype/flows.js`）；
   - `h19-gate`：当宿主未安装 `hc`（missing）时，确保首屏显眼提供「安装 hc」/ 官方安装入口（与原型一致，不只是「重新检测 HC」）；
   - `h19-goto` 与 `h19-commands`：为快速跳转和命令面板输入框补清晰占位提示（如「搜索 Space、终端或会话历史…」「输入命令或快捷键…」）。

### B. #18 知识库与记忆 `pi` 视觉验收真实 UI 缺陷（`plugins/notes/**`）
5. **`k18-forget` P0 裁切缺陷（`plugins/notes/src/ui/KnowledgeMemory.tsx` 或对应遗忘对话框）**：
   - 对照 `/home/wta/projects/huhu/temp/dev/2026-12-01-v001-workbench-completion/capture/pairs/k18-forget.pair.png`：遗忘对话框高度超出 800px 视口，底部取消/确认按钮与外部副本说明被裁切出首屏，选项卡外还多一层多余方框。改用共享 `.hu-modal` 标准结构（`max-block-size: min(85dvh, ...)`、可滚动 `.hu-modal-body`、底部固定 `.hu-modal-footer`），去除多余外框，确保 1280×800 与 800×600 下底部操作始终可见！
6. **`k18-evidence` / `k18-memory-detail` / `k18-timeline` P0 工具栏换行缺陷（`plugins/notes/src/ui/KnowledgeMemory.tsx` 与 `notes.css`）**：
   - 对照 `/home/wta/projects/huhu/temp/dev/2026-12-01-v001-workbench-completion/capture/pairs/k18-memory-detail.pair.png` 与 `k18-evidence.pair.png`：右侧详情抽屉打开时，记忆工具栏里的「时点」按钮被孤立挤到第二行左侧。修复筛选条容器布局（适当压缩控件最小宽/间距、允许搜索框收缩 `min-inline-size`、或与原型一致将主操作与筛选分组对齐），避免打开抽屉时单个「时点」按钮孤零零掉到第二行左侧！
7. **`k18-automation` P0 表格挤压换行（`plugins/notes/src/ui/` 整理计划表）**：
   - 对照 `/home/wta/projects/huhu/temp/dev/2026-12-01-v001-workbench-completion/capture/pairs/k18-automation.pair.png`：整理计划表中「每 60 分钟」被挤成四行竖排并产生横向滚动条。调整列宽与 `white-space: nowrap`，消除竖排挤压与多余横向滚动条。
8. **`k18-correct` P0 弹窗双栏失衡（`plugins/notes/src/ui/KnowledgeMemory.tsx` 更正弹窗）**：
   - 对照 `/home/wta/projects/huhu/temp/dev/2026-12-01-v001-workbench-completion/capture/pairs/k18-correct.pair.png` 与 `#18` 原型 `dialogs.js`：当前左列堆满全部输入，右列只有一张卡下留大片空白。按原型均衡左右两列（左列正文陈述与证据/原因，右列生效时间/范围/新旧版本说明卡片）。
9. **`k18-core`、`k18-wiki-empty`、`k18-wiki-build`、`ux-knowledge-properties` 视觉对齐**：
   - `k18-core`：核心记忆 L0 预算进度条改用主题暖强调色（`var(--accent)` 而非蓝色），收紧条目紧凑度与原型一致；
   - `k18-wiki-empty`：Wiki 尚无页面且未配置/未构建时，对照 `#18` 原型 `wiki.js` 提供聚焦的居中空态与直接行动按钮（「配置知识模型」/「立即生成」），不把空态埋在全零指标卡下面（注意保留既有 `wiki-first-build.spec.ts` 和 `knowledge` E2E 的测试入口/testid！）；
   - `k18-wiki-build`：构建状态阶段列表改为每阶段左名右状态的对齐行，不再挤在窄左列；
   - `ux-knowledge-properties`：检查 `plugins/notes/src/ui/notes.css` 中属性面板区域是否存在横向溢出滚动条并修复，保证笔记视图不出现满宽横向滚动条。

## 读写范围与产物

- 可写业务范围 — 仅 `plugins/notes/**`、`plugins/homecli/**`、`tests/e2e/shell.spec.ts`（仅 2469/2578 两处 homecli 分栏菜单）与对应单测。**禁止改动 `packages/**`、`apps/**`、`plugins/ssh/**`、`plugins/tasks/**`、`plugins/ledger/**`、`plugins/automations/**`、`plugins/mail/**`。**
- 预期产物 — 在 `v001/final-knowledge` 上干净提交（homecli 与 notes 分别提交），回执 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t25g/report01.md`。

## 验收与验证

- 逐文件运行受影响单测（`flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <文件>`），改动文件通过 `oxfmt --check`、`oxlint` 与 CSS 检查脚本。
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

1. 读 topic 和 manifest，核对自身 `HC_TERMINAL_ID` 为 `t25g`，manifest 中 `t25g` 指向 `task01.md` 且为 `active`。
2. 先查回执路径，已有身份匹配的终稿只回告路径。
3. 完成后先写临时稿，核对身份后用不覆盖已有文件的方式发布终稿（如 `ln report.tmp report01.md && rm report.tmp`），格式见下。回执写明：① 提交 SHA 与关键改动文件；② 逐条对照原型/规格的完成情况（含未做与原因）；③ 实际跑过的定向单测命令与结果；④ 需 Lead 执行的 E2E spec 路径与用例名及视觉验收检查点；⑤ 遵循的 modern-web-guidance 规则；⑥ 未运行项。
4. 发布后 `hc send t24v "/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t25g/report01.md"`，然后等待 Lead 下一项派发。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion
- terminal_address — t25g
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t25g/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t25g/report01.md
- 业务验收报告 — <原票同名 evidences 路径，或无>
- 执行结果 — <done 或 blocked>

## 成果与运行指针

## 阻碍与接续

## Lead 验收

```
