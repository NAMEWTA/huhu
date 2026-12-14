# 派发回执

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release`
- terminal_address — `t2dx`
- task — `task05.md`
- 任务文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release/t2dx/task05.md`
- 回执文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release/t2dx/report05.md`
- 业务验收报告 — [#28 07 分票证据](../../../../dev/archive/changes/implemented/refactor_2026-12-06-issue-28-homecli-unified-hc-terminal/evidences/07-e2e-and-acceptance-suite-rewrite.md)（由 Lead 写入）
- 执行结果 — done，修正普通 Linux 旅程的桌面定位，交 Lead 复跑。

## 修改与证据

- 分支 `batch/seven-linux-probe`，基线 `fb2f74f080c2c9c0d2d7bc6047fb0eeabf8d8b30`，交付提交 `96337c6750d5a63dd32de7572c0b91a4ac7776ad`，工作树干净。
- 首轮 Electron 在默认 Shell 退出后进入「新建启动环境」，于 `getByLabel("智能体", { exact: true })` 等待 30 秒超时。原生 `select` 原先位于可见 `label` 内，Playwright 的 label 文本匹配将选项文字拼入标签。应用的智能体目录确认选项文字为 `Codex`，值为 `codex`。[运行日志](../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/node-pty.log)
- [设置表单](../../../../../../temp/skills-hub/worktree/seven-homecli-environment/plugins/homecli/src/ui/AgentEnvironmentSettings.tsx#L225) 将可见「智能体」标签与下拉框作为同级元素放在同一个纵向布局容器内，用 `for` / `id` 原生关联。该可见文字同时提供下拉框的可访问名称。
- [普通旅程](../../../../../../temp/skills-hub/worktree/seven-homecli-environment/tests/e2e/agents/linux-environment.spec.ts#L234) 按 `combobox` 和精确名称「智能体」定位，选择时同时核对 `Codex` 和 `codex`。新增和编辑按字段组「普通变量 1」「普通变量 2」定位，名称、值和保存按钮均用精确匹配。
- 逐项对照源码及现有 E2E 用法，核对了余下定位，包括新建会话对话框、Codex 单选项、启动环境下拉框及配置 ID、启动按钮，带会话 ID 的工作区窗格、终端视图及 xterm 屏幕和输入区，知识库与 homecli 导航，以及引擎就绪状态。

## 已验证

- 完成 Modern Web Guidance 的 search 与 retrieve，采用可见文字和原生标签关联。
- 在轻量 DOM 复现中调用仓库安装的 Playwright 1.65 标签和角色名称计算代码。原标签匹配文字包含选项文本，修正后精确等于「智能体」；下拉框的可访问角色和名称为 `combobox`／「智能体」。同时核对 `Codex` 选项以及「普通变量 2」字段组下的「变量值」标签。
- 两份修改文件的 TypeScript 语法解析和 `git diff --cached --check` 通过。

## 未运行

- 本票未运行定向单测、Electron E2E 或构建。桌面实跑与首个失败点之后的旅程由 Lead 在此提交上验证。
- Lead 在既有 Electron 与 HC 验收环境中可运行 `pnpm e2e tests/e2e/agents/linux-environment.spec.ts -g 'Linux 普通 Agent 环境可编辑并在保护服务缺席时进入真实 Core' --workers=1`。
