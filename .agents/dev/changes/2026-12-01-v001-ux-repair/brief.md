# v0.0.1 反馈专项：工作台交互、homecli 与 SSH 文件体验修复（需求简报）

2026-12-01，用户在 Windows 桌面端实际试用正式发布的 `v0.0.1`（`main@a0ffef81`）后，提交了 9 张带标注截图，并要求按 `dev-workflow`、`dev-grill`、`dev-prototype` 建立**独立的新 Change**，先完成决策访谈、完整规格、可交互确认原型与实施票据，确认后再组织团队修复。[原始批注转录](source/feedback-2026-12-01.md) · [技术审计](audit.md) · [产品决定](decisions.md) · [行为规格](spec.md) · [实施计划](plan.md) · [确认原型](prototype-review.md)

## 调查基线

- 代码基线：`main@a0ffef81b9f6901e734d7bb8070e0fa46cefee20`（`v0.0.1` 标签）。
- 审计方式：通过 `huhu-development-gpt.md` 团队只读调查与本机 `ubuntu26` 现场核实完成静态取证与上游对照（`herdr-app`、`herdr-core`、`open-knowledge`、`termix-file-manager`、`netcatty`、`electerm`），并按 `AGENTS.md` 执行 `zh-modern-web-guidance` 检索。
- 未复现项：Windows 实机 DPI 缩放像素与按钮命中、Chromium 152 实机计算样式留待实施验收实测。

## 用户要改变什么（7 个问题簇）

| # | 反馈截图 | 用户要求（摘要） | 代码中已查明根因 | 决策结果 |
| --- | --- | --- | --- | --- |
| 1 | 图 1 | 打开模态框时，窗口右上角 `- □ ×` 处显示异常（亮色矩形压在暗化遮罩上，下方透出按钮） | `window-chrome.ts` 为 Windows/Linux `titleBarOverlay` 传不透明侧栏色，绘制在原生 `<dialog>::backdrop` 之上；下排标签栏右侧按钮紧贴标题栏下方 | **已决（D02）**：`titleBarOverlay` 透明底色与模态遮罩和谐合成（必要时主进程同步暗化色）并复核 WCO 安全留白 |
| 2 | 图 2、8、9 | 所有下拉选择框（任务执行方式、选择账本、默认币种、业务时区等）文字与箭头均未垂直居中，全部处理 | `core.css` 对 `select` 设 `padding: 0 10px; padding-right: 25px; min-height: 36px`，而 `view-etc.css` 启用 `appearance: base-select` 时未设 `align-items: center` 与 `::picker-icon` 对齐 | **已决（D03）**：共享 `base-select` 垂直居中与箭头间距修复，覆盖全仓 82 个第一方文件 |
| 3 | 图 3、9 | 移除各表单里奇怪的「修改时区」/ 独立时区输入框；时区应在工作台设置里统一设定 | `ScheduleSummary.tsx` 在提醒/跟进/自动化处渲染裸 `<details>修改时区</details>`；账本新建弹窗另设独立「业务时区」字段，未接入工作台设置时区 | **已决（D04、D09）**：彻底单一全局时区，移除所有表单与账本设置时区项，设置变更动态重算自动化与既有账本自然日；仅外部导入保留来源时区 |
| 4 | 图 4 | 任务列表行首删除空心完成圆圈，只保留状态图标下拉（未开始/进行中/已完成） | `TaskViews.tsx:132–139` 同时渲染 `CompletionCircle` 与 `TaskStatusMenu` | **已决（D05）**：删除行首圆圈、只读仿圆与无引用 `CompletionCircle`，仅保留 `TaskStatusMenu` |
| 5 | 图 5 | homecli 点击运行中 Agent 时，不应在空白主区下方弹只读预览卡，应直接打开 `hc` 终端，与 `herdr-app` 交互一致 | `HomecliModule.tsx` 对未入布局会话回退至只读 `AgentPeek` 卡；底层 `/ws/terminal/:id` 与远端 `attachTerminal` 已存在，但外部会话被 `observed: true` 阻断输入且缺主区终端承载 | **已决（D06、D11）**：删除 `AgentPeek` 与「固定/标为已读」，点击任意运行中 Agent 直接进入所属 Space 并在主区打开真实可交互 `hc` 终端（默认可输入，关闭仅 detach） |
| 6 | 图 6 | homecli 左侧 `Spaces` 的远端机器 `ubuntu26` 实际已打开 Space，却只显示 `+ 在这里新建 Space` | Huhu `homecli` 只读本 Vault `SpaceStore` 与私有 `h-<hash>` 文档，与 `workbench-agents.ts` 活跃终端列表割裂 | **已决（D10、D13）**：不与 `herdr-app` 协作；所有活跃 `hc` 终端优先匹配已保存 Space，未匹配者按规范 `cwd` 在该机器下动态派生 Space，支持一键「保存为常用 Space」，未保存者在全部终端退出后自动收起 |
| 7 | 图 7 | SSH 文件抽屉里的「更多文件工具」按钮过多过大、嵌套折叠丑陋，须按专业审美重构 | `FilesPanel.tsx` 在紧凑抽屉塞入嵌套裸 `<details>`、大号换行按钮墙与重复路径输入，把文件列表挤出首屏 | **已决（D07、D12）**：重做 SSH 文件面板（抽屉 + 独立页签 + ZIP 归档）并同批治理 SSH 相邻 5 处高优先面板（监控、传输、转发、运行配置、共享工具） |

## 约束与边界

- **严格独立 Change**：全部产物归属 `.agents/dev/changes/2026-12-01-v001-ux-repair/`，不回改既有已完成 Change。
- **未发布不做兼容**（`AGENTS.md`）：直接替换旧实现并删除废弃组件（如 `CompletionCircle`、`AgentPeek`、旧时区折叠与旧按钮墙），不留开关或兼容分支。
- **验证与发布边界**：本轮先完成决策访谈 → 规格 → 可交互原型与用户确认 → 实施计划与票据；后续实施遵循本机资源上限与职责分工（实施者定向单测，Lead 串行 E2E 与验收）。真实 SSH 主机/密钥、Windows/macOS 实机验证与正式打包若用户未另行授权则按约定留给用户实测。
