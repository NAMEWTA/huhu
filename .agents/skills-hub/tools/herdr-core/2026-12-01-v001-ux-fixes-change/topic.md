# 2026-12-01 v0.0.1 实机反馈新 Change 调研、规划、原型与实施

由 Lead（Antigravity 主会话）指挥全 GPT 开发团队（`.agents/dev/context/team/huhu-development-gpt.md`），遵循 `dev-workflow`、`dev-grill`、`dev-prototype`、`dev-huhu-mode`、`zh-modern-web-guidance` 与 `system-herdr-core`，基于用户安装 `HUHU v0.0.1` 后的 9 张批注实测截图，新建独立 Change（不写入已有 Change），完成全面代码/参考源码调查、决策访谈（如存在未决产品取舍）、完整 Change 文档、可交互确认原型，并在确认后组织实施与验证。

## 目标与验收

- **目标** —
  针对 9 张 Windows `v0.0.1` 实测截图覆盖的 7 类问题：
  1. 窗口顶栏 `titleBarOverlay` 在模态 `<dialog>` 打开时右上角亮白方块与顶部布局冲突（图 0）；
  2. 全应用所有下拉选择框 `<Select>` / `.hu-select` 文字与箭头未垂直居中（图 1、图 7、图 8）；
  3. 统一在设置中配置时区，移除各任务提醒/自动化/表单上重复且突兀的「修改时区 / 时区」输入，并评估账本 `业务时区` 的产品取舍（图 2、图 8）；
  4. 任务列表行删除冗余的左侧勾选圆圈 `CompletionCircle`，仅保留统一状态切换菜单（未开始 / 进行中 / 已完成）（图 3）；
  5. `homecli` 点击 `Agents` 中正在运行的会话应直接像 `herdr-app` 一样在主区域打开真实交互式 `hc` 终端，移除浮出的只读预览卡片（固定 / 标为已读）（图 4）；
  6. `homecli` 远端机器（如 `ubuntu26`）已有打开/运行的 Space 与终端，但侧栏 `Spaces` 下为空只显示 `+ 在这里新建 Space`，须查清 `herdr-app` / `herdr-core` 的 Space 发现与映射机制（图 5）；
  7. SSH 右侧「文件」抽屉中 `▼ 更多文件工具` 裸 `<details>` 与超大堆叠按钮墙重构为高审美、紧凑专业的文件浏览器交互，并全仓巡检同类难看的按钮墙/裸 `<details>` 交互（图 6）。
- **验收** —
  1. 新建独立 Change 目录 `.agents/dev/changes/2026-12-01-v001-feedback-polish/`（不改动已有 4 个 Change），补全 `brief.md`、`decisions.md`、`spec.md`、`plan.md`、`prototype/`、`prototype-review.md`、`tasks/*.md` 与同名 `evidences/*.md`，且 `node scripts/check-development-evidence.mjs` 通过。
  2. 涉及产品取舍之处先查清事实，经 `dev-grill` 与用户对齐；涉及可见布局/交互之处按 `dev-prototype` 交付真实可交互 HTML 原型供用户确认。
- **约束** —
  - 严格遵守 `AGENTS.md`（未发布不做兼容、资源硬限、测试分工、`zh-modern-web-guidance`）与 `huhu-development-gpt.md` 模型分工。
  - 只读调查 worker 不改任何业务代码。

## 共享位置与负责人

- Lead — Antigravity 主会话（外部 Lead，无 `$HC_TERMINAL_ID`）
- Core 连接 — 本机默认 `herdr-core`
- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-ux-fixes-change`
- 目录规则 — `encodeURIComponent(terminal_address)`
- 协调项目根 — `/home/wta/projects/huhu`（拟新建 Change：`.agents/dev/changes/2026-12-01-v001-feedback-polish/`）
- 路径及身份核对 — 共享本地文件系统 `/home/wta/projects/huhu`；`t24r`（`codex-v001-audit`，`gpt-6.2-sol medium`）为首轮只读调查员。

## 决定与交接

- 2026-12-01：先启动 `t24r`（`gpt-6.2-sol medium`）做全量代码与 `temp/sources` 参考源码只读调查，摸清全部 7 类问题的真实代码位置、根因、影响范围与潜在产品取舍点，再由 Lead 汇总开展 `dev-grill`（仅针对真正需要用户拍板的产品取舍）并建立新 Change 完整文档与确认原型。

## 资料交接

2026-12-14，项目负责人确认原任务均已停止。原共享根的仓库相对路径为 `.agents/system/herdr-core/2026-12-01-v001-ux-fixes-change/`，现由 `.agents/skills-hub/tools/herdr-core/2026-12-01-v001-ux-fixes-change/` 保存。原连接和地址按本主题及[派发清单](manifest.tsv)查阅，派发单、回执沿用原编号和状态。业务验收仍以所属 Change 为准。
