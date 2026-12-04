# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- terminal_address — t2bm
- task — task11.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bm/task11.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bm/report11.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/evidences/05-pane-context.md
- 执行结果 — done

## 成果与运行指针

`hc/views` 提交 `a2371ce5e3a3281d5ea12c53c6916f2aeb3c99c5`（`fix(homecli): 修复审查夹具与启动器焦点恢复`）及 `3003789f43a5c3aa4be047e233ad0ea441fcc8e2`（`test(homecli): 在恢复后重选原生历史并定位分栏`）。工作区干净。

1. **hc05 审查树。** Lead trace 显示首个主检出的 `review.diff` 请求和响应断言都通过，响应含 `src/same.md`，随后定位虚拟文件行超时。trace 记录了调用和断言，缺少该时刻的 DOM 快照。通过真实 Vault 启动和桌面身份重放夹具，审查返回 20 个文件，其中 19 个初始化文件排在目标前，包含 11 份随包技能文件。用实际 Pierre 树按同样的 28 像素行高模拟首屏的 12 行与 overscan，渲染 22 行且目标行尚未挂载。排除 `.agents/`、`.huhu/` 后，渲染结果为 `src/` 与 `src/same.md`。`tests/e2e/agents/homecli-workbench-tools.spec.ts` 将对应的 Git 排除规则放进两份检出的共同夹具提交，并断言两栏各自只返回测试源文件，再按树的键盘入口选它并核对两边的差异。 [Lead trace](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/t2bm-10/test-results/) · [本地探针结果](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bm/task11/review-render-final.log)
2. **Claude/Codex 历史定位。** Trace 记录了 Claude 原会话恢复后的新终端 `t2`、运行状态、原生 ID 和进程代次。恢复成功会聚焦新分栏，`HomecliModule` 按含分栏、会话及代次的 `toolKey` 重挂载历史面板，上一分栏选中的历史预览随之释放。`tests/e2e/shell.spec.ts` 等原会话终端落位并打开后，切回仍在运行的分支窗格，按原生 ID 重选恢复记录，点「前往会话」，验证恢复窗格重新获得焦点。组件测试验证同一检出切换分栏后要重选记录，并可从运行中原记录看到定位按钮。 [Lead trace](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/t2bm-10b/test-results/) · [历史面板绑定](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-views/plugins/homecli/src/ui/HomecliModule.tsx:2391)
3. **UX10 焦点。** Lead 日志显示 Electron 关闭启动器后，「新终端」在布局刷新期间仍为禁用状态，重新可用后焦点仍未回到入口。原生弹窗关闭时，禁用按钮无法获得焦点。`plugins/homecli/src/ui/HomecliModule.tsx` 在关闭本机启动器时记住原触发按钮，布局查询完成并重新启用后归还焦点。用户在等待期间已经转移焦点、导航发生变化或入口离开页面时取消归还。`plugins/homecli/test/workbench-motion.test.tsx` 覆盖入口延后可用和用户转移焦点两种情况。 [Lead 日志](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/t2bm-10b/e2e.log) · [修复前测试](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bm/task11/launch-before.log)

Modern Web Guidance 用于核对虚拟树的键盘入口与原生弹窗焦点回交。桌面目标为 Electron 44.9.1、Chromium 152.0.7977.167。

### 已运行的验证

- 在共享锁下运行 `volta run --node 24.22.1 pnpm exec vitest run plugins/homecli/test/workbench-motion.test.tsx`，30 通过。修复前定向运行 UX10 的两条焦点回归，入口恢复可用后仍无焦点的用例失败，用户转移焦点的用例通过。
- 共享锁下的临时单文件树渲染探针通过。探针源码与输出已保存到运行附件目录。
- 在共享锁下运行 `volta run --node 24.22.1 pnpm --filter @huhu/plugin-homecli exec tsc --noEmit -p .` 通过。四个改动文件的 oxfmt、oxlint 和 Git 差异检查均通过。组件测试仍输出 jsdom 对 `<search>` 的识别警告。 [运行附件](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bm/task11/)

### 需 Lead 重跑的桌面用例

| Spec | 用例 |
| --- | --- |
| `tests/e2e/agents/homecli-workbench-tools.spec.ts` | hc05 同标签跨检出切换时文件、变更、图谱和下一次启动跟随原窗格 |
| `tests/e2e/shell.spec.ts` | homecli 历史：Claude 与 Codex 在原目录创建独立分支，恢复原会话并定位分栏 |
| `tests/e2e/workflows/workbench-baseline.spec.ts` | UX10 按需启动器支持模型搜索、键盘返回和窄窗启动 |

### 未运行的验证

本次未运行桌面 E2E、视觉截图、全量单测、全仓类型检查、全仓 lint、构建、打包或 `pnpm knip`。

## 阻碍与接续

无。整合 `hc/frame` 时保留本机 `LaunchMenu` 的关闭回调，使重新布置的启动器仍能等待原按钮可用后归还焦点。

## Lead 验收

2026-12-04 Lead：收到 `a2371ce5`、`3003789f`。Lead 试合 hc/frame `e89fb70b` 时 `HomecliModule.tsx` 主区 JSX 大段冲突，已 abort。E2E 在整合后统一复跑。转 task12（合并＋第三轮视觉）。

2026-12-04 Lead：三项（hc05 审查树、shell 历史定位、UX10）在 `7c9aaa19` 全过。done。
