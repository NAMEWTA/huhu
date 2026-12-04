# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- terminal_address — t2bm
- task — task07.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bm/task07.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bm/report07.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/evidences/05-pane-context.md
- 执行结果 — done

## 成果与运行指针

1. 合并提交 `eac04dd1861a458981f2fa3c1387c5b5aa1780ec`，`merge(homecli): 整合分栏工具、外部会话与断线重连`。第一亲是 `5418239006499f5227e70994c1217ef60c97c14c`，第二亲是执行时 `hc/core` 的 `8c826de5e234ab893ceda887db86d0df645f3941`。它与派发单记录的 `bb0d1cde346f2a82e98c434bb46cdeda4b923b9a` 的双亲和文件树一致，树对象为 `335346a4c312092e7691dc6677c8a75eead843ce`，两者之间的 `git diff` 为空。
2. 同步提交 `22cced1466c1efa4a9d378d5ed308a8d43950930`，`fix(versioning): 切回时恢复 Vault 同步对比`，直接接续合并提交。交付分支 `hc/views` 的工作区干净。

### 合并冲突与组合行为

| 冲突文件 | 合并结果 |
| --- | --- |
| `plugins/homecli/src/engine/index.ts` | 保留本地检出校验和按检出读取及恢复原生历史的能力。以 hc04 外部归属索引注册 Agents 和目标工作区，保留工作树变更刷新归属、活动／待核实会话阻止 Space 删除。 |
| `plugins/homecli/src/engine/target-workspace-capabilities.ts` | 分栏查询使用 hc07 的 `ready` 和核对结果，核对结果增加进程代次。保留文件、Git 和已收起终端的检出接口。 |
| `plugins/homecli/src/engine/target-workspaces.ts` | 保留离线异常捕获和缓存布局，以及关联检出的启动、历史、Git 和已收起终端。重连时核对原进程，终端失效时撤销控制。 |
| `plugins/homecli/src/ui/HomecliModule.tsx` | 变更面板继续按焦点窗格使用检出和独立工具状态，写入口同时核对远端在线状态。工作树和历史统一沿用相同的远端状态。 |
| `plugins/homecli/src/ui/TargetWorkspaceCanvas.tsx` | 保留离线和回连时的流撤销、输入和状态显示，以及原会话定位和检出跟随。待核对时保留已有地址上下文，核实原进程失效后丢弃原代次和目录。新启动和已收起预览使用回执代次及检出。 |
| `plugins/homecli/test/target-workspaces.test.ts` | 合并 Vault 身份资料与已收起终端代次断言。补验断线、重连、改名后的同代识别，以及地址复用时失效且无代次。 |
| `plugins/homecli/test/workbench-motion.test.tsx` | 保留两栏焦点、迟到目录响应、确认目标、恢复图谱的测试，以及零标签 Space、Esc 回焦和断线 UI 回归。 |

`plugins/homecli/src/engine/hc-machines.ts` 与 `plugins/homecli/src/shared/machines.ts` 补齐核对后的代次输出。空布局后备沿用 `{ tabs: [] }`，覆盖本机和目标机。其余直接合入文件见完整清单。 [合并改动文件](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bm/task07/merge-files.tsv)

### Vault 同步恢复

`plugins/versioning/src/ui/VersioningModule.tsx` 在当前 Vault 连接中记住版本管理子页。`plugins/versioning/src/ui/sync/SyncPage.tsx` 按同步远端、分支和配置修订保存原预览、当前分组及各组所选文件，预览请求尚未完成时切回仍共用原请求。新配置和其他 Vault 使用各自的状态，迟到响应不能改写当前预览。使用连接范围内存状态，沿用 Git 差异入口及服务端原有修订校验。

新增两项组件用例于 `plugins/versioning/test/workbench-motion.test.tsx`，先复现切回后进入默认页，再验证恢复原同步组和非首个文件、请求去重、配置隔离及 Vault 隔离。新增桌面用例于 `tests/e2e/agents/homecli-workbench-tools.spec.ts`，往返两模块检查两处差异、原终端实例和草稿，并核对仅调用一次同步预览。 [同步改动文件](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bm/task07/versioning-files.tsv)

按 Modern Web Guidance 核对了返回视图的状态保留和焦点顺序。桌面依赖 Electron 44.9.1 对应 Chromium 152.0.7977.167。沿用本项目按引擎连接保存临时界面状态的做法，以及 v5 的既有同步对比交互和 Orca 图谱。 [项目状态保留做法](https://github.com/NAMEWTA/huhu/blob/eac04dd1861a458981f2fa3c1387c5b5aa1780ec/plugins/tasks/src/ui/useTaskStatusChanges.ts) · [v5 同步对比](../../../../dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/index.html?view=vault) · [Orca 图谱固定提交](https://github.com/stablyai/orca/blob/dc9745faa8adc78519fe806936b8a83f2fe488c5/src/renderer/src/components/editor/git-graph/git-graph-tab.tsx)

### 已运行的验证

在同一共享锁下逐文件执行 `volta run --node 24.22.1 pnpm exec vitest run <文件>`。每次取得锁后核对内存、cgroup 余量、磁盘和 inode。

| 阶段 | 文件 | 结果 |
| --- | --- | --- |
| 合并 | `plugins/homecli/test/workbench-motion.test.tsx` | 23 通过 |
| 合并 | `plugins/homecli/test/target-workspaces.test.ts` | 19 通过 |
| 合并 | `plugins/homecli/test/workbench-sessions.test.ts` | 3 通过 |
| 合并 | `plugins/homecli/test/hc-machines.test.ts` | 6 通过、1 跳过 |
| 合并 | `plugins/homecli/test/terminal-bridge.test.ts` | 6 通过 |
| 合并 | `plugins/homecli/test/workspace-lifecycle.test.ts` | 8 通过 |
| 合并 | `plugins/homecli/test/workbench-tools.test.ts` | 4 通过 |
| 合并 | `plugins/homecli/test/history-evidence-window.test.ts` | 9 通过 |
| 合并 | `apps/engine/test/agent-workspace.test.ts` | 4 通过、3 跳过 |
| 合并 | `packages/ui/test/file-tree.test.tsx` | 6 通过 |
| 同步 | `plugins/versioning/test/workbench-motion.test.tsx` | 12 通过 |

共享锁下分别执行 `volta run --node 24.22.1 pnpm --filter <包> exec tsc --noEmit -p .`，合并后的 `@huhu/plugin-homecli`、`@huhu/ui` 与同步提交的 `@huhu/plugin-versioning` 均通过。合并手工处理和配套改动的 9 个 TS／TSX 文件，以及同步提交 4 个文件通过 `oxfmt`、`oxlint -c oxlint.json` 与 Git 差异检查。 [运行日志与验证脚本](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bm/task07/)

### Lead 桌面验收

| Spec | 用例 |
| --- | --- |
| `tests/e2e/agents/homecli-workbench-tools.spec.ts` | hc05 Home CLI 与 Vault 同步对比来回切换，分别恢复差异文件和原终端 |
| `tests/e2e/agents/homecli-workbench-tools.spec.ts` | hc05 同标签跨检出切换时文件、变更、图谱和下一次启动跟随原窗格 |
| `tests/e2e/agents/homecli-workbench-tools.spec.ts` | hc05 从所选工作树恢复原生历史并按新进程定位原分栏 |
| `tests/e2e/agents/homecli-terminal-canvas.spec.ts` | hc05 窄窗收起辅助栏、键盘换栏和交换后保留终端，重载找回最后焦点 |
| `tests/e2e/agents/homecli-machines.spec.ts` | hc04 独立 HC 启动匹配同机检出，单独归入与保存目录均继续原终端 · hc04 A15 A18 全部会话组合筛选、分组计数、原终端定位与离线状态 |
| `tests/e2e/agents/homecli-machines.spec.ts` | hc07 A5 A7 断线保留布局并撤销旧输入，同代重连、改名和地址复用逐一核对 · hc07 A14 机器管理保持当前行，展示失败原因并重试到已连接 · hc07 A17 Space 菜单与机器管理共享指定机器的检测结果 |
| `tests/e2e/agents/hc09-shared-file-tree.spec.ts` | A10 Home CLI 目录开合、文件预览、worktree 返回和变更树切换 |
| `tests/e2e/agents/hc10-change-graph.spec.ts` | hc10 Vault 同步保持待推拉方向，图谱读取独立仓库，显式同步才改变引用 |
| `tests/e2e/visual-stage3.spec.ts` | `stage3-files`、`stage3-sessions`、`stage3-offline`、`stage3-reconnected`、`stage3-vault`、`stage3-vault-graph` |

### 未运行的验证

桌面 E2E、Linux 截图和原型对照、全量单测、全仓类型检查、全仓 lint、构建、打包及 `pnpm knip`。

## 阻碍与接续

无。

## Lead 验收

2026-12-03 Lead：2026-12-04 Lead：合并 `eac04dd1`、同步恢复 `22cced14` 收下；Lead 再并入 `hc/int-fix`（视觉夹具修正），得到 `a344f3d2`。在 a344f3d2 上运行五个 homecli spec：41 通过、2 失败（hc05 :90 搜索面板「转到工作区或 Agent」中找不到 hc05-main-shell；hc05 :204「会话历史」中找不到「右侧工作树原始会话」的 history-view）。[运行记录](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/int-05/summary.txt)。转 task08。
