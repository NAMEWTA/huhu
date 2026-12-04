# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- terminal_address — t2bk
- task — task14.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bk/task14.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bk/report14.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/evidences/08-integrated-acceptance.md（由 Lead 写，你不改）
- 执行结果 — blocked

## 成果与运行指针

提交 `084c2af2707eaa5a06d837efd5d5a24482f4dcf5`（`fix(homecli): 对齐离线窗格、会话和机器管理`），分支 `hc/core`，工作区干净。范围内的修改已提交。「受控任务」标识需要追加两个非 UI 文件的写入授权，详见阻碍与接续。

### A16

Lead 在 `0b6afcff` 的日志列出两个同名页签。第一个是「Space 工具」内用于切换视图的「终端」，第二个是终端标签条内以当前 Shell 会话命名的「终端」，其标题为「终端 · t2」。两个页签各自负责不同操作。A16 断言已限定到当前 Space 的「Space 工具」组。双分栏草稿、布局和两台 HC 的进程身份断言仍在。 [失败日志](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/t2bk-13/e2e.log:16) · [修正定位](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-core/tests/e2e/agents/hc08-integrated.spec.ts:362)

### 第三轮视觉

逐张打开并比对了本票负责的 12 张 v5／Linux 并排图。v5 确认指纹为 `fd8aa7a87fe9d71480f00c10b0bf49c6f592b3a4deacf0af00b65ad19aa07c6a`。以下为实现位置及原型依据。 [原始并排图](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/visual/pairs)

| 状态 | 修改与依据 |
| --- | --- |
| `stage3-offline` | 离线条放在 Space 元数据与工具页签之间，紧跟说明的描边小按钮触发重连，另行显示真实失败原因。临时附着在没有 Space 页头时仍能看到离线提示。 [HomecliModule](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-core/plugins/homecli/src/ui/HomecliModule.tsx:1587) · [MachineOfflineNotice](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-core/plugins/homecli/src/ui/MachineOfflineNotice.tsx) · [v5 离线条](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.js#L124-L155) |
| `stage3-workbench`、`stage3-workbench-dark`、`stage3-files`、`stage3-files-dark`、`stage3-reconnected` | 窗格首行显示名称、状态、HC 地址及操作，次行显示 Git 分支和检出根。普通目录显示实际 cwd。活动窗格用顶边强调色，强制颜色采用系统 Highlight。 [WorkspaceCanvas](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-core/plugins/homecli/src/ui/WorkspaceCanvas.tsx:367) · [窗格样式](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-core/plugins/homecli/src/ui/homecli.css:121) · [v5 窗格结构](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.js#L111-L116) · [v5 窗格顶边](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.css#L537-L549) |
| `stage3-space-menu`、`stage3-remote-menu` | 修正危险项颜色选择器的优先级，使「删除 Space 配置…」在本地与远端菜单使用项目危险色，键盘与悬停仍可识别。 [菜单样式](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-core/plugins/homecli/src/ui/workbench-tools.css:481) · [v5 删除项](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.css#L1064-L1065) |
| `stage3-sessions`、`stage3-sessions-dark` | 「筛选」加描边并在应用条件时着色，子会话用 ↳ 与缩进表达层级，侧栏「全部会话」从 `aria-current` 取得强调背景、文字色和字重。「受控任务」标识待补归属字段。 [会话筛选](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-core/plugins/homecli/src/ui/SessionBrowser.tsx:88) · [子会话](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-core/plugins/homecli/src/ui/WorkbenchAgentTree.tsx:75) · [侧栏选择样式](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-core/plugins/homecli/src/ui/workbench-tools.css:71) · [v5 会话结构](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.js#L92-L109) · [v5 筛选](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.css#L999-L1001) |
| `stage3-unclassified` | 页眉右侧跟随该机器的实时连接状态，列表末尾显示该机器的 HC 会话数，离线时标为上次可见。保留工作台命令面板入口。 [未归类页](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-core/plugins/homecli/src/ui/SessionBrowser.tsx:170) · [v5 外部发现页](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.js#L204-L226) |
| `stage3-machines` | 展开的失败行用轻底色和行内失败指示，键盘焦点仍有焦点环。行末恢复连接／重试和检测更新的紧凑图标。添加机器是现有正式功能，由标题栏「＋」展开同一表单并聚焦首项，关闭时收起底部表单。 [机器管理](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-core/plugins/homecli/src/ui/HcMachinesDialog.tsx:397) · [检测与更新](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-core/plugins/homecli/src/ui/HcUpdateControl.tsx) · [v5 添加与机器行](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/actions.js#L285-L310) |
| `stage3-reconnected` | 连接复核前显示「待核对」，复核后优先呈现会话真实活动。清单先到且带 `done:` 时显示「待命」，新活动报告为运行时改为「运行中」。单测核对三态及同一终端实例。重拍使用相应 HC 状态的夹具。 [远端窗格状态](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-core/plugins/homecli/src/ui/TargetWorkspaceCanvas.tsx:666) · [v5 状态依据](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/model.js#L334-L338) |

### 实际验证

- 在共享验证锁下用 Node 24.22.1 串行运行 `pnpm exec vitest run plugins/homecli/test/workbench-motion.test.tsx` 和 `pnpm exec vitest run plugins/homecli/test/workspace-canvas.test.tsx`，分别通过 32 项、8 项。覆盖提示条顺序、真实活动映射、终端实例、会话分组、机器状态、添加入口和双行窗格内容。Vitest 沿用旧 workspace 配置警告，JSDOM 提示无法识别 `search` 标签。 [工作台单测](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bk/task14/workbench-motion.log) · [窗格单测](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bk/task14/workspace-canvas.log)
- 持同一共享锁，Home CLI 单包 tsc 与指定 A16 文件的 tsc 通过。改动文件 `oxfmt`、定向 `oxlint` 与 `git diff --cached --check` 通过。Playwright 仅执行指定 spec 的 `--list`，发现 4 个用例。 [发现输出](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bk/task14/playwright-list.log)
- 已按 Modern Web Guidance 核对菜单危险色、焦点和截断文字等规则，并从本机实际捆绑版本读得 Electron 44.9.1、Chromium 152.0.7977.167。

### Lead 待跑用例与重拍状态

- `tests/e2e/agents/hc08-integrated.spec.ts`「hc08 A16 取消远端同名 Space 操作保留本机双分栏草稿与两台 HC 进程」。筛选 `-g 'hc08 A16'`。
- `tests/e2e/visual-stage3.spec.ts` 重拍 `stage3-offline`、`stage3-workbench`、`stage3-workbench-dark`、`stage3-files`、`stage3-files-dark`、`stage3-reconnected`、`stage3-space-menu`、`stage3-remote-menu`、`stage3-sessions`、`stage3-sessions-dark`、`stage3-unclassified`、`stage3-machines`。重连画面对照同状态终端，已核实待命在两侧均显示蓝色方形。会话标识待归属字段及受控进程夹具齐备后重拍核验。

### 未运行的验证

E2E 用例本身、第三轮修复后实机截图、真实 Web 联验、构建、打包、全量套件、全仓类型检查和 lint、`pnpm knip`。活动窗格强制颜色和窄窗口的最终视觉对照待 Lead 取证。

## 阻碍与接续

「受控任务」仍待授权。引擎已按当前 Vault 和进程代次核实 `controlled`／`dispatchOwned`，但向会话浏览器投影行时未传出该布尔事实。现有 `external` 只能区分外部来源，普通手动启动也可能是非外部，无法推断受控状态。已提出仅追加 `plugins/homecli/src/engine/workbench-agents.ts` 与 `plugins/homecli/src/shared/workbench-agents.ts` 的最小写入权限，交付时仍待答复。获准后只投影已核实布尔值，并在行上显示真实受控标识，由 t2bn 用受控进程夹具复验。 [引擎已核实归属](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-core/plugins/homecli/src/engine/workbench-agents.ts:326) · [会话输出结构](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-core/plugins/homecli/src/shared/workbench-agents.ts:12)

## Lead 验收

2026-12-04 Lead：收到 `084c2af2`，Lead 合入整合头 `ef20331c`（hc/views），hc/core 与 hc/frame 均快进到该提交。授权「受控任务」所需的两个非 UI 文件，转 task15。

2026-12-04 Lead：已由 task15–17 接续并通过。done。
