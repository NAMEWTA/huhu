# 2026-12-01 工作台原型保真与实机缺陷全面修复

由 Lead（Antigravity 主会话）协调，调用全 GPT 开发团队（`.agents/dev/context/team/huhu-development-gpt.md`），按 `.agents/dev/archive/changes/implemented/feature_2026-11-30-program-workbench-wave/program.md` 统一调度，对照四份用户已确认原型（Huhu `9779354c`）与 2026-12-01 用户 Windows 实测截图批注（`temp/md.md` + 12 张唯一截图），彻底补齐四个 Change 的原型设计保真度与关键功能缺口。

## 目标与验收

- **目标** —
  1. `2026-11-30-workbench-ux-repair`（原型 `4f8bf797`）：修复首页 Dashboard 概览及全部小组件高度与空白填充；修复 React Aria 日期/区间/时刻组件在对话框内的右缘裁切、标题折行与导航布局；修复全局输入框内边距与单选/复选框样式污染；修复设置页滚动容器限宽导致的右半屏大面积留白；重构收件箱输入间距与待处理列表交互；补齐账本侧栏 9 个图标与样式并按原型重排页头与 9 页布局；对齐任务单行工具栏、自动化列表与表单、邮件三栏与扩展网关细节。
  2. `2026-11-30-issue-19-homecli`（原型 `4a87fc9c`）：默认连接宿主全局 `herdr-core`（共享用户的 `hc` 机器与运行中终端，退出不关全局 Core；测试通过显式隔离参数保持完全隔离）；按 `herdr-app` 与原型彻底重建侧栏（Spaces 按机器分组与浮动 `⋯` 菜单、Agents 仅保留时钟图标菜单且不展示已结束死项、底部固定设置与添加机器）及主区（删除自创 `✥ ← → ↑ ↓` 箭头组、统一 `TabStrip`、单行状态栏）；修复启动菜单模型选择器样式错乱；提供类似 Orca 且按当前 Space 自动切换的右侧「会话历史」栏，适配 `pi`、`codex`、`claude`、`agy` 四个 provider 并支持点击恢复启动；完善智能体设置页（含机器与运行时 `hc`、全宽布局）。
  3. `2026-11-30-issue-20-ssh-workbench`（原型 `a7800215`）：彻底删除旧版杂乱侧栏与未连接时的 6 页签，完全按已确认的 Termix/#20 原型重建主机目录侧栏、主机概览与可视化跳板链、两栏编辑对话框（递归路由/草稿测试/共用跳板影响预览）、逐跳连接与信任/OTP 挑战、终端分栏与右侧可收起/调宽的「文件 | 隧道」抽屉、传输中心及设置分页。
  4. `2026-11-29-issue-18-knowledge-memory`（原型 `a6d49fdd`）：按已确认原型彻底重构知识库顶栏（`全部资料 | Wiki | 记忆` 下划线页签与徽标、右侧整理计划入口）、Wiki 首页/目录侧栏/构建状态/页面视图及记忆全部子视图（记忆表与右侧详情抽屉、审核队列、知识检索、来源设置、核心 L0、Skills 草案、Agent 接入、遗忘报告），消除未样式化的裸 `<details>` 与错位表单，并复核 K1–K4。
- **验收** —
  1. 全部 4 个分支以双亲合并回 `main`、解决所有冲突，最终清理所有临时 worktree、分支与临时 worker。
  2. Lead 在 Linux 整合候选上实际执行 `pnpm build`、逐包串行 `typecheck`、`pnpm lint`、`pnpm knip`、`pnpm format:check`、相关与全量单测、Linux E2E，并**逐页截取真实渲染截图与四份确认原型及用户 12 张批注图逐一视觉核对**，由 `gpt-6.2-sol (medium)` 独立审查，确认无明显偏差后才宣布完成。
  3. 按用户授权，不做 Windows/macOS E2E、不做 Release 打包、不测真实 SSH/密钥/远端机器；报告单列未运行项。
- **约束** —
  - 未发布阶段不做任何兼容，直接替换并删除旧代码、旧样式、旧测试（`AGENTS.md`）。
  - 遵守本机硬限：最多 4 个 worktree（主检出 + 3）、最多 7 个存活 Agent CLI（含 Lead 与已有非本任务会话 `t23z`）、同机一次只跑 1 项验证/重负载任务（`temp/dev/verify.lock`）。
  - 实施者每次只跑一个定向单测文件，E2E 只写不跑；不运行 build/typecheck/全仓 lint/knip/截图。
  - 前端改动必须遵守 `zh-modern-web-guidance`（Lead 已在编排阶段检索并提取 `dialog`、`viewport-aware-dropdowns`、`forms`、`responsive-table`、`css-layout`、`tabs`，各 worker 修改 HTML/CSS/TS 前亦须核对并遵循）。

## 共享位置与负责人

- Lead — Antigravity 主会话（外部 Lead，无 `$HC_TERMINAL_ID`；通过 `hc get`、`hc read`、轮询 `reportNN.md` 终稿收取回执）
- Core 连接 — 本机默认 `herdr-core` `0.1.22`（`core.id=bf341a064d4a7cf3ad684180ce76bddb`，机器 `wta-ubuntu`，默认 session）
- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-workbench-prototype-fidelity`
- 目录规则 — `encodeURIComponent(terminal_address)`
- 协调项目根 — `/home/wta/projects/huhu`（调度文档 `.agents/dev/archive/changes/implemented/feature_2026-11-30-program-workbench-wave/program.md`）
- 路径及身份核对 — 全部本地 worktree 与主检出共享同一文件系统；每个 worker 启动后以 `hc run --json` 返回的 `address` 建目录并核对 `HC_TERMINAL_ID`。

## 决定与交接

- 2026-12-01：用户反馈 Windows 实测中多处页面未按确认原型实现且出现严重 UI/功能缺陷（12 张唯一截图 + `temp/md.md`）。Lead 实跑 `screenshots.spec.ts` 并逐一对照确认原型，制定两阶段 4 分支彻底修复计划：
  - 第一批并行（3 worktrees）：`wave2/ux`（UX 原语与工作台模块）、`wave2/homecli`（全局 HC + herdr-app 重建 + Orca 式 Space 历史含 `pi/codex/claude/agy`）、`wave2/ssh`（#20 原型彻底重建）。
  - 第二批（复用已合并释放的 worktree 槽位）：`wave2/knowledge`（基于已合入的 `packages/ui` 修复彻底重建 #18 Wiki 与记忆界面）+ 只读 `gpt-6.2-sol (medium)` 独立审查。
- 2026-12-01 用户在截图批注中追加/明确两项 homecli 细则（以当前用户要求为准）：
  1. `Agents` 列表不再展示已结束且无法操作的 `hc` 死项。
  2. 会话历史采用类似 Orca 的右侧栏，切换不同 Space 自动展示该 Space 对应的会话历史并支持点击恢复启动，仅适配 `pi`、`codex`、`claude`、`agy` 四个 CLI。
  3. homecli 默认接入用户宿主的全局 `herdr-core`，让用户已有 `hc` 机器与终端与 Huhu 双向可见。
- 2026-12-01 合并、视觉审计、独立审查与收尾完成：
  1. 四条实施分支均以 `--no-ff` 双亲合并合入 `main`：`wave2/ux`（`t24c` → `aae880c1`）、`wave2/homecli`（`t24d` → `24072cbe`）、`wave2/ssh`（`t24f` → `9bbc8c12`）、`wave2/knowledge`（`t24g` → `bf55f8f1`），解决全部静态/样式/类型/E2E 集成回归（`34fa219a`、`baf663a2`、`1dc902bc`、`a5bab97a`、`0596dcd6`）。
  2. Lead 采集 25 张真实渲染截图（`temp/dev/2026-12-01-visual-audit/after/`）逐一对照用户 12 张批注图与四份确认原型，并实机验证连接宿主全局 `herdr-core`（实时展示宿主机运行中 `t23z`、不展示已结束死项、关闭 Huhu 后宿主 Core PID `637683` 保持运行未受影响）。
  3. 只读独立审查 `t24h`（`codex-review`，`gpt-6.2-sol medium`，见 `t24h/report01.md`）确认共享 Core 生命周期、AGY 只读解析与 `wiki.activity` 暴露隔离均正确，同时指出 5 项阻塞缺陷（homecli 快捷键泄漏、知识库 `catalog.observeFile` 并发重试过时写、AGY 优先读取 `transcript_full.jsonl` 并标注降级、审核队列来源仅取首 20 条分页、SSH `HostKeyDialog` `Escape`/取消连接未中止 `manager` 等待连接）；Lead 已全部修复并复测通过（含 `trust.spec.ts` 11/11、`wiki-first-build.spec.ts` 1/1、`unified-recall.spec.ts` 2/2、`homecli-machines.spec.ts` + `homecli-workbench-tools.spec.ts` 及对应单测与逐包 typecheck）。
  4. 全部临时 worker（`t24c`/`t24d`/`t24f`/`t24g`/`t24h`）、3 个额外 worktree 及 4 条临时分支均已回收，主检出 `main` 干净，未触碰既有非本任务会话 `t23z` 与宿主全局 `herdr-core`。

## 资料交接

2026-12-14，项目负责人确认原任务均已停止。原共享根的仓库相对路径为 `.agents/system/herdr-core/2026-12-01-workbench-prototype-fidelity/`，现由 `.agents/skills-hub/tools/herdr-core/2026-12-01-workbench-prototype-fidelity/` 保存。原连接和地址按本主题及[派发清单](manifest.tsv)查阅，派发单、回执沿用原编号和状态。业务验收仍以所属 Change 为准。
