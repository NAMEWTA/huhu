# 工作台第二波实施调度

本批次统一调度知识库、homecli、SSH 工作台和工作台界面修复。Lead 在同一整合版本交付四项功能、验证跨模块旅程，再按批次原定终点合入并推送 `main`。发布另行授权；发布时 CI 产出 Windows x64、macOS arm64、Linux x64 三个平台的安装包。

## 当前接续点

2026-11-30，用户确认 Huhu `9779354c80abc791e6908f9213cff149252d6a40` 的“四份均作为实施基线”。进度已进入实施派发阶段。四份原型的完整指纹、确认范围和模拟边界见下表。产品票均须按实际结果签收。[实施前审查](review.md) · [本机复刻源码](sources.md)

| 成员与票数 | 规格与片内调度 | 已确认的界面基线 | 交付结果 |
| --- | --- | --- | --- |
| #18 知识库 · 14 | [规格](../feature_2026-11-29-issue-18-knowledge-memory/spec.md) · [M0–M11 含两组 a/b](../feature_2026-11-29-issue-18-knowledge-memory/plan.md) | [a6d49fdd](../feature_2026-11-29-issue-18-knowledge-memory/prototype-review.md) | 原件、Wiki 和长期记忆共用来源修订与证据。CLI、MCP 通过 `knowledge.*` 检索、读页并回到原文。 |
| #19 homecli · 11 | [规格](../feature_2026-11-30-issue-19-homecli/spec.md) · [01–11](../feature_2026-11-30-issue-19-homecli/plan.md) | [4a87fc9c](../feature_2026-11-30-issue-19-homecli/prototype-review.md) | 在本机或所选 HC machine 上准备、启动、恢复 Agent，工作台按 herdr-app 移植。 |
| #20 SSH 工作台 · 10 | [规格](../feature_2026-11-30-issue-20-ssh-workbench/spec.md) · [01–10](../feature_2026-11-30-issue-20-ssh-workbench/plan.md) | [a7800215](../feature_2026-11-30-issue-20-ssh-workbench/prototype-review.md) | 密码与逐跳认证、Termix 式终端和文件分栏、四类隧道、按主体授予管理权。 |
| 工作台界面修复 · 10 | [规格](../bug-fix_2026-11-30-workbench-ux-repair/spec.md) · [U00–U09](../bug-fix_2026-11-30-workbench-ux-repair/plan.md) | [4f8bf797](../bug-fix_2026-11-30-workbench-ux-repair/prototype-review.md) | 标签栏、日期、表单、表格、属性与系统回收站，及任务、账本、邮件、自动化、扩展和网关页面。 |

**实施进度（Lead 持续更新）。** 2026-12-01 Linux 整合候选初版冻结于 `main@544b6629`（汇总见 [evidence.md](evidence.md)）。随后用户 Windows 实机测试指出多处界面与功能未按 `9779354c` 四份确认原型实现（12 张唯一截图 + `temp/md.md`），Lead 于同日经 Herdr Core 协作根 `.agents/system/herdr-core/2026-12-01-workbench-prototype-fidelity/` 再次调度全 GPT 团队完成四条原型保真重建分支（`wave2/ux`、`wave2/homecli`、`wave2/ssh`、`wave2/knowledge`），全部以双亲合并提交合入 `main`（`aae880c1`、`24072cbe`、`9bbc8c12`、`bf55f8f1`），并完成 25 张 Linux 实机渲染截图逐页视觉对照（`temp/dev/2026-12-01-visual-audit/after/`）及 `gpt-6.2-sol (medium)` 只读独立审查（`t24h`，5 项阻塞缺陷已全部修复并复测通过）。同一 Linux 整合候选上静态检查（lint/knip/format/devevidence/check:ok-css）、逐包串行 typecheck、build、全量 Vitest（282 文件 2794 条活跃用例，其中 2 个直接访问 `localStorage` 的 jsdom 用例在 Node 26 下经 `--no-webstorage` 复验通过）、四批 Linux E2E（187 条可运行用例，不含需外部 `HUHU_CODEX_DISPATCH_BIN` 的单条调度用例）及宿主全局 `herdr-core` 只读联调全部通过。全部临时 worker、额外 worktree 及分支已回收。按用户授权，Windows/macOS E2E、release 安装包、真实 SSH/密钥/远程 HC machine 保留为“未验证（用户自测）”，四项 Change 暂留 `.agents/dev/changes/` 待用户自测确认后归档。

**第三轮收口（2026-12-01–2026-12-02，已完成 Linux 整合候选验收）。** `v0.0.1` 发布后用户 Windows 实测提出 9 张批注图，另立 [v001 反馈修复](../bug-fix_2026-12-01-v001-ux-repair/plan.md)（P00–P06，确认原型 `782f1908`，用户 2026-12-01 20:05 指令登记为实施确认），并入本批次统一调度。经协作根 `.agents/system/herdr-core/2026-12-01-v001-workbench-completion/` 完成三轮实施、独立复核（`t251` 三轮 diff 审查）、144 组全量原型对照 + 43 组修改态终审（`pi openai-magpie/gpt-6.2-sol --thinking low`），所有分支（`v001/ui`、`v001/timezone`、`v001/remote`、`v001/fix-core`、`v001/fix-ssh`、`v001/final-knowledge`、`v001/final-core`、`v001/final-ssh`）已全部双亲合并回 `main`，代码候选冻结于 `main@10e28897`。同一候选全量静态检查（format/lint/knip/devevidence）、逐包串行 typecheck（24 包）、build + `check:ok-css`、全量 Vitest（286 文件 / 2878 用例通过，11 文件 / 43 跳过，0 失败）及全仓 Linux E2E（6 批全部活跃用例通过，含桌面与独立 Web、H4.3 换窗与 H6.4 Zsh 目录跟随）均已通过，详见 [P06-linux-candidate-acceptance.md](../bug-fix_2026-12-01-v001-ux-repair/evidences/P06-linux-candidate-acceptance.md)。全部临时 worker、额外 worktree 与子分支已回收；Windows/macOS E2E、release 打包、真实 SSH/密钥/远端 hc 机器留给用户自测确认后再归档全部五项 Change。

| 成员与票数 | 规格与片内调度 | 已确认的界面基线 | 交付结果 |
| --- | --- | --- | --- |
| v001 反馈修复 · 7 | [规格](../bug-fix_2026-12-01-v001-ux-repair/spec.md) · [P00–P06](../bug-fix_2026-12-01-v001-ux-repair/plan.md) | [782f1908](../bug-fix_2026-12-01-v001-ux-repair/prototype-review.md) | 窗控与模态遮罩、全仓选择框居中、单一全局时区、任务唯一状态入口、homecli 派生 Space 与实时终端、SSH 文件面板与五个相邻面板。 |

**第一批可领的工作。** 以下六项已有各自所需的输入。Lead 优先排能交出共享组件和解除跨单阻塞的票，按下节额度发放。任务的代码前置与取证前置分别列明。

| 实施入口 | 第一份产物 | 后续可用者 |
| --- | --- | --- |
| [#18 M0](../feature_2026-11-29-issue-18-knowledge-memory/tasks/M00-baseline.md) | 统一读写合同、Wiki 源到目标映射、隔离测试语料与探针记录 | M1 可依来源/治理合同推进。向量探针的测量限制记入 M6。 |
| [#20 01](../feature_2026-11-30-issue-20-ssh-workbench/tasks/01-baseline.md) | 主机/租约/策略样例、四节点拓扑与同条件测量基线 | 02 移除 SSH 私有本机 Shell。03 对已确认界面补上游实机对照。 |
| [#19 01](../feature_2026-11-30-issue-19-homecli/tasks/01-baseline.md) | HC 方法矩阵、双机身份、关闭后果及源码映射 | 02 验宿主 HC 与远端接入，07 将矩阵与已确认原型对齐。 |
| [U01](../bug-fix_2026-11-30-workbench-ux-repair/tasks/U01-shared-layout.md) | 在 `packages/ui` 交付骨架、表单、表格、标签栏和 lint | 各模块按所用原语接入。 |
| [U02](../bug-fix_2026-11-30-workbench-ux-repair/tasks/U02-date-time.md) | 统一日期组件、替换原生输入与共享调用点 | U04、U05、U07 及各模块日期表单。 |
| [U00 剩余取证](../bug-fix_2026-11-30-workbench-ux-repair/evidences/U00-baseline-prototype.md) | Lead 用原版本留存 Windows 基线及参考项目同状态渲染，巡检未覆盖入口 | 为对应界面对照及 U09 签收提供原件。U01/U02 已取得所需原型。 |

## 资源与派发

每次由同一 Lead 核对本机 `hc ls`、所有 CLI 进程树及其 cwd、`git worktree list --porcelain`，同时检查 `MemAvailable`、任务各级父 cgroup 的剩余量以及仓库、产物、依赖缓存、临时卷的空间和 inode。将其他 Huhu 会话一并计数。四个成员共用最多 7 个 Agent CLI（含 Lead）、4 个 worktree（含主检出）、1 个验证或重负载名额。多张票就绪时逐批开工。原型历史 worker 不代表本轮可分配名额。[项目指令](../../../../../../../AGENTS.md) · [容量与实测方法](../../../../context/environment.md) · [实施角色](../../../../context/team/huhu-development.md)

- worker、worktree、单个定向单测启动前，系统和有限父 cgroup 各余至少 12 GiB。E2E、开发服务器、批量安装、构建、打包、全仓检查前各余至少 20 GiB。每卷至少余 40 GiB，磁盘使用率至多 85%，inode 至多 90%。运行中按项目的 6 GiB、OOM 与磁盘停机条件处置。
- 实施者逐一运行受影响的单测文件，编写对应 E2E，并把 spec 与用例名交 Lead。Lead 串行运行定向 E2E、视觉对照与打包。本批次各成员共用同一验收检出。最终全量前回收已交付 worker，各完整套件在同一候选集中跑一次。Vitest 至多 3 个 worker，Playwright 1 个，全仓类型检查由 Lead 逐包串行执行。
- 界面票开始改 HTML、CSS 或客户端 TS/JS 前，在拟改组件上执行项目指南的 `search` 和 `retrieve`。本机锁定 Electron 44.9.1，实读 Chromium 152.0.7977.167，桌面按该运行时核对，Web 按 Baseline Widely available；桌面能力走 `window.huhuHost`，共享组件走宿主接口。[前端指南](../../../../../../skills/zh-modern-web-guidance/SKILL.md)
- 每张票的实施与验收写回成员原票和完全同名的 `evidences/*.md`。Lead 每次更新本页接续点时核对前置产物、整合提交与下一批写入范围。候选全量、外部平台与真实服务的缺口写“未验证”。回收本任务的临时 worker、终端及额外检出后复查资源。

## 跨 Change 的写入归属与解除条件

| 提供方与产物 | 消费方何时使用 | Lead 核对 |
| --- | --- | --- |
| U01 维护共享骨架、标签栏、表格、表单及工作台/Notes 标签接入。U02 维护日期控件和现有日期调用点 | #19 08 接入 homecli 标签，#20 05 接入 SSH 标签并删除各自旧菜单。M4、M9a、U03–U08 及 #19/#20 的具体页面使用相应组件。日期仅约束实际使用它的部分 | 同一组件版本已在整合检出可用。U01、U02 若触及同一导出或 lint 注册，由 Lead 顺序整合。#19/#20 标签的菜单和溢出采用界面修复原型 §2.6。 |
| [#20 02](../feature_2026-11-30-issue-20-ssh-workbench/tasks/02-independent-runtime.md) 移除 Engine 的 `huhu-ssh-local` 与 SSH 私有本机入口 | [#19 03](../feature_2026-11-30-issue-19-homecli/tasks/03-host-runtime.md) 可先写宿主发现与安装，移除随包 HC 须先收到 #20 02 的产物 | SSH 在缺 HC 且停用 homecli 时仍可远程工作；随后由 #19 删除下载器、锁、包内资源及注入。用户全局 Core、原生历史及 Agent 仍用的 PTY 均有明确所有者。 |
| [#18 M3](../feature_2026-11-29-issue-18-knowledge-memory/tasks/M03-authorization.md) 维护通用资源组补丁、合并、校验及全策略 revision CAS | [#20 08](../feature_2026-11-30-issue-20-ssh-workbench/tasks/08-management-grants.md) 写 SSH 组、守卫和专用面板。[U08](../bug-fix_2026-11-30-workbench-ux-repair/tasks/U08-extensions-gateway.md) 写目录、筛选、批量操作与面板插槽。各自可先用当前契约的夹具 | 新策略交错保存两种顺序，过期写返回冲突，重读重试后其他组完好。只改资源也递增 revision。 |
| [#19 05](../feature_2026-11-30-issue-19-homecli/tasks/05-native-history.md) 提供按 machine/Core、provider/profile、原生 session 与来源修订分页的历史端口 | #18 M5 用相同合同样例先实现；真实双机读窗等 05。#19 10 在一次改名提交中更新当时所有 M5/M10 调用方，后到的票直接使用新名 | 两台机器同名会话返回不同原句，撤销一条来源即无法续读其游标。 |
| [U03](../bug-fix_2026-11-30-workbench-ux-repair/tasks/U03-knowledge.md) 维护生产 YAML 标签解析/索引、顶部属性面板与系统删除通道 | #18 M1/M2 可先在隔离夹具落实来源/提交。M9a 接入属性面板；M8 用系统回收站还原验证墓碑，M11 做整合 | 受管字段只读，字符串或字符串数组可作标签；外部还原不放宽授权，不复活遗忘内容。 |
| [#19 08](../feature_2026-11-30-issue-19-homecli/tasks/08-terminal-canvas.md) 维护 `packages/ui` 的 TerminalView 公共变更 | #20 05 使用现有组件先接 SSH，遇到公共输入、IME、焦点、尺寸需求，由 #19 08 统一修改；两插件各自维护传输协议 | 用 HC attach 和 SSH channel 分别回归控制者、观察者、输入、尺寸；关闭视图后核对各自的真实运行对象。 |

#18 首条可用路径是 M0 → M1 → M2 → M3 → M4 → M7a → M9a。M5、M6 自 M4 分支，M7b 需 M5 和 M7a，M8 需 M7b 和 M9a，随后 M9b 与 M10 按成员计划推进。#19 从 02 分出宿主运行时与目标工作区，05/06 各自交付历史与回执，08/09 接工作台，10 一次切名。#20 从 04 的四节点连接分出 05/06/07，08 交付管理授权，09 接上真实客户端。U03–U08 各自按所需共享组件领票。

## 组合验收

候选由 Lead 统一冻结。在四个成员同一份候选上，分别登记 [M11](../feature_2026-11-29-issue-18-knowledge-memory/tasks/M11-workbench-release.md)、[#19 11](../feature_2026-11-30-issue-19-homecli/tasks/11-candidate.md)、[#20 10](../feature_2026-11-30-issue-20-ssh-workbench/tasks/10-candidate.md)、[U09](../bug-fix_2026-11-30-workbench-ux-repair/tasks/U09-windows-candidate.md) 的结果，共用已取得的制品、截图和运行记录。

1. 停用 SSH 插件后，用 homecli 添加两台 HC machine、开 Agent、断线重挂并查历史。再在停用 homecli、缺 HC 的环境，用 SSH 经 A/B/C 登录 D，传输文件并验证隧道收发与回收。
2. 在两台 machine 创建同名会话，知识库只摄取获准片段。撤销一条来源后，从现有 MCP 发现能力、自动检索、读 Wiki、打开准确修订，与普通 CLI 对照并复核撤权。
3. 遗忘受管记忆、从系统回收站还原文件，检查墓碑、查询、Wiki 和导出。知识库标签只来自 YAML，属性面板对受管字段只读。
4. 从网关能力目录、SSH 主机授权、知识资源组三处交替保存，覆盖并发冲突、重试和重开 Vault。
5. 在使用相应控件的页面对照日期、表格、表单、标签和关闭后果。复制上游界面的票提供相同状态、主题、视口的上游与 Huhu 实际渲染，原型模拟只用于界面对齐。
6. Windows 11 x64 安装包覆盖 100/125/150%、明暗主题、1280×800 与 1920×1080，另查 800×600 窄窗与 200% 文字放大。macOS arm64 与 Linux x64 按成员矩阵取证。Windows 使用可交互设备或具备实际缩放能力的 runner，记录 OS、制品与缩放；缺少该环境时相应格保持未验证。

整批原件存入 `temp/dev/2026-11-30-program-workbench-wave/`。成员验收与组合场景全部有结果且达到交付终点后才写批次 `evidence.md`，引用成员报告。实施前的文档审查结论见 [review.md](review.md)。
