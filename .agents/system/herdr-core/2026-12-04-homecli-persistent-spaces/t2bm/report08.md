# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- terminal_address — t2bm
- task — task08.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bm/task08.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bm/report08.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/evidences/05-pane-context.md
- 执行结果 — done

## 成果与运行指针

`hc/views` 在整合候选 `a344f3d29b84350b942e16eadf3937708898db1d` 后提交 `ccb20fd0eee1bc2ad2b2bdfbcfe220156b186d24`，`test(homecli): 校准跨检出搜索与 Pi 历史验收`。工作区干净。

- **跨检出搜索。** 原用例查询启动时的 `hc05-main-shell`。活跃树投影在 HC 提供实时终端标题时优先显示该标题，搜索按钮的标题和地址来自同一条活跃终端记录。按原型 v5 的走查步骤改用启动回执中的完整 HC 地址，选中结果后继续断言原会话、原分栏和文件内容。同时补验启动名与实时标题不同时，地址查询仍能回到原分栏并恢复文件树。 [活跃终端投影](https://github.com/NAMEWTA/huhu/blob/a344f3d29b84350b942e16eadf3937708898db1d/plugins/homecli/src/engine/workbench-agents.ts#L108) · [原型走查约定](../../../../dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype-review.md)
- **关联检出历史。** 用同一份 Pi 原生记录和真实 Git 关联工作树，通过桌面调用身份直接验证了 `homecli.history.local.list`。携带右栏检出时返回可恢复记录和原工作子目录，查询主树时结果为空。原 E2E 依赖 Electron 子进程从启动环境继承 Pi 历史目录，标题超时未记录历史请求或响应。Lead 保存的轨迹只有测试步骤及源码附件，旧超时的确切触发条件仍待桌面重跑核对。现在通过 Vault 的 Pi 设置显式指定资料目录，隔离无关 CLI，并直接断言历史面板发出的 `checkoutRoot`、响应里的记录身份、原目录和可恢复性。恢复得到新会话后切回原 Shell，再从历史定位新会话的原分栏。 [检出历史入口](https://github.com/NAMEWTA/huhu/blob/a344f3d29b84350b942e16eadf3937708898db1d/plugins/homecli/src/engine/index.ts#L659) · [Lead 原始桌面日志](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/int-05/e2e.log)

核对了 Modern Web Guidance 中对话框名称和可访问操作名的约定。桌面依赖 Electron 44.9.1 对应 Chromium 152.0.7977.167。

### 改动文件

- `tests/e2e/agents/homecli-workbench-tools.spec.ts` 使用完整地址搜索，显式配置 Pi 历史目录并校验真实历史请求和响应。
- `plugins/homecli/test/workbench-motion.test.tsx` 覆盖实时标题与启动名不同时，按地址搜索仍能回到原分栏。
- `apps/engine/test/agent-workspace.test.ts` 使用真实 Git 工作树和 Pi 记录，核对桌面历史按检出隔离。

### 已运行的验证

每次在共享锁下逐文件执行 `volta run --node 24.22.1 pnpm exec vitest run <文件>`。

| 文件 | 结果 |
| --- | --- |
| `plugins/homecli/test/workbench-motion.test.tsx` | 23 通过 |
| `apps/engine/test/agent-workspace.test.ts` | 5 通过，3 跳过 |

共享锁下的 `@huhu/plugin-homecli`、`@huhu/engine` 单包类型检查通过。三个改动文件的 `oxfmt`、`oxlint -c oxlint.json` 和 Git 差异检查通过。组件测试仍输出测试 DOM 对 `<search>` 的识别警告。 [定向验证日志](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bm/task08/)

### 需 Lead 重跑的桌面用例

| Spec | 用例 |
| --- | --- |
| `tests/e2e/agents/homecli-workbench-tools.spec.ts` | hc05 同标签跨检出切换时文件、变更、图谱和下一次启动跟随原窗格 |
| `tests/e2e/agents/homecli-workbench-tools.spec.ts` | hc05 从所选工作树恢复原生历史并按新进程定位原分栏 |

### 未运行的验证

桌面 E2E、Linux 截图和原型对照、全量单测、全仓类型检查、全仓 lint、构建、打包及 `pnpm knip`。

## 阻碍与接续

worker 侧的定向验证已完成。历史旧超时的确切桌面触发条件需用新版用例的请求和响应断言核对。

## Lead 验收

2026-12-03 Lead：2026-12-04 Lead：在 `ccb20fd0` 上运行 `homecli-workbench-tools.spec.ts`：3 通过、2 失败。:90 已越过搜索步骤，停在 :175 `review-panel` 中找不到 `review-file` same.md（共享变更树虚拟行或定位）；:201 恢复后等不到新会话 `sess-…` 的 workspace-pane（未落位到分栏）。[运行记录](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/t2bm-08/summary.txt)。转 task09。
