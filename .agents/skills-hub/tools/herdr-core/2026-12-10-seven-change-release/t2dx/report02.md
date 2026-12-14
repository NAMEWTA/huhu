# 派发回执

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release`
- terminal_address — `t2dx`
- task — `task02.md`
- 任务文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release/t2dx/task02.md`
- 回执文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release/t2dx/report02.md`
- 业务验收报告 — [#28 03 分票证据](../../../../dev/archive/changes/implemented/refactor_2026-12-06-issue-28-homecli-unified-hc-terminal/evidences/03-homecli-workbench-ui-convergence.md)（由 Lead 验收时写入）
- 执行结果 — done，仅交回 #28 03 的桌面普通环境切片。

## 成果与运行指针

- 工作树 `/home/wta/projects/huhu/.agents/dev/worktree/seven-homecli-environment`，分支 `batch/seven-homecli-environment`，基线 `8445fb04eea66992cd311a611469ff5b9e29f013`，交付提交 `1b60ace8f61ea87f505b5c64f01c2da110e2a23f`，工作树干净。
- [LaunchMenu.tsx](../../../../../../temp/skills-hub/worktree/seven-homecli-environment/plugins/homecli/src/ui/LaunchMenu.tsx#L96) 在本机桌面的既有「启动选项」中用核心 `Select` 提供「启动环境」，定位器 `launch-environment`。只列出当前 provider 对应且 `protectedNames` 为空的配置，切换程序清空选择。「不使用（默认）」提交时省略 `environment`。普通选择只带 `{ id, revision }`。
- #21 09 的交接点是 [LaunchMenu 的提交形态](../../../../../../temp/skills-hub/worktree/seven-homecli-environment/plugins/homecli/src/ui/LaunchMenu.tsx#L114) 和 [HomecliModule 的本机启动与布局对账](../../../../../../temp/skills-hub/worktree/seven-homecli-environment/plugins/homecli/src/ui/HomecliModule.tsx#L543)。`LaunchFormSelection` 继续提供 `target`、`checkoutRoot`、`provider` 与 `options`。常规分栏调用 `homecli.sessions.launchInWorkspace`，携带打开表单时绑定的 Space 修订与布局版本。提交失败在原工作区显示，原标签和布局保留。
- 含受保护变量的配置继续使用既有受保护入口。旧对话框仅列出含保护变量的配置，普通配置走单次常规提交。凭据存储、设置、SSH、Tasks 与关窗保护代码未改。
- Modern Web Guidance 用于核对核心 `Select` 的可见标签、原生键盘操作和显式表单提交。锁定的 Electron 44.9.1 对应 Chromium 152.0.7977.167。

## 验证与接续

- `/tmp/huhu-seven-run 12 pnpm exec vitest run plugins/homecli/test/workbench-motion.test.tsx` 最终 43/43 通过，启动时可用内存 26.5 GiB。覆盖按 provider 筛选和重置、普通与无配置的载荷、重复提交抑制、检出和分栏方向、错误时的原 Space 与布局版本。初次夹具缺少原终端的工作目录，补齐后复测通过。两个定向测试终端均已回收。暂存差异检查通过。
- 给 Lead 的独立 E2E 为 `pnpm e2e tests/e2e/agents/homecli-ordinary-environment.spec.ts -g '桌面键盘选择普通启动环境，版本冲突保留原工作区'`，覆盖键盘选取、窄桌面尺寸、默认与普通主题的真实 Shell 回显、并发保存造成的版本冲突及原布局对账。按派发约定只写未跑。未运行全仓类型检查、lint、构建、打包或视觉验收。
- #28 07 的既有 `linux-environment.spec.ts` 中「Linux 普通 Agent 环境可编辑并在保护服务缺席时进入真实 Core」仍从旧预览入口寻找纯普通配置。该用例需改接常规选择器，独立 E2E 已提供新入口覆盖。含受保护变量的旧流程由后续用户决策处理。

## Lead 验收
