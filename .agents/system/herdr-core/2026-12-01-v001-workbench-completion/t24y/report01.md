# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion
- terminal_address — t24y
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t24y/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t24y/report01.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/evidences/P04-homecli-derived-spaces-live-terminal.md
- 执行结果 — done

## 成果与运行指针

提交 `00986c1939a99545e4113c3d2827887b38e8af8e` 已在 `v001/remote`。工作目录为 `/home/wta/projects/huhu/.agents/dev/worktree/v001-remote`。提交包含 homecli、homecli E2E 和已获 Lead 授权的共享 `TerminalView.tsx` 可选聚焦、状态接口。

| 原型与规格检查点 | 实施与证据 |
| --- | --- |
| R6 同机归属 | `workbench-agents.ts` 生成 Spaces、Agents 和画布共用的实时清单。所有活跃终端参与，包括未上报 Agent 类型的 Shell。先按 Core 与机器分组，再按目标系统规范化路径和匹配最长祖先。相同根优先已有窗格，再按稳定 Space ID。定向用例覆盖同名异机、根目录、尾斜杠、POSIX 大小写、Windows 盘根和 UNC、`app` 与 `apple`、父子目录及无 cwd。 |
| R6 派生与保存 | `workbench-spaces.ts` 和 `WorkbenchSpaces.tsx` 将同机同 cwd 合为一行，在保存项之后显示完整路径和「运行中」。确认前不写入 Vault。保存走 `SpaceStore` 和目标目录校验，重复保存同机同根返回同一绑定。测试核对并发确认只新增一份配置。无 cwd 时可补选目录，显式选择关联当前进程，其余未知 cwd 继续独立发现。进程关联随本次 Engine 运行保留，常用 Space 持久保留。发现链路不使用 herdr-app 布局文档。 |
| R5 两入口与聚焦 | `HomecliModule.tsx` 让 Spaces 与 Agents 共用打开路径，优先当前活动终端，指定 Agent 和子项定位到选中的进程。已在布局的聚焦原 Tab/Pane，未在布局的由 `LiveWorkspaceTerminal.tsx` 在主区附着原终端。确认保存时保留当前连接并回焦原窗格。删除 `AgentPeek`、相关 CSS、实时固定/已读字段与三项旧能力及断言。历史会话收藏归原历史入口。 |
| R5 代次和租约 | `hc-machines.ts`、`sessions.ts` 与 `terminal-bridge.ts` 复核当前 Vault 绑定、Core、机器、PID 与创建时间。两端各用原流，输入与改尺寸由控制租约授权。HC 初始附着请求用零尺寸，待附着回执复核后发送尺寸，避免地址在核对期间被复用时提前改尺寸。隔离 Core 验证真实回显与尺寸，夹具覆盖双视图租约、观察者禁输、释放接管、不同 Vault 和旧 PID 拒绝。Web 沿用既有宿主权限，外部 HC 附着走桌面授权。 |
| R5/R6 关闭、重连、退出 | 临时窗格只 detach，头部只有关闭视图动作。掉线提供重新附着，沿用已绑定的同代次 ID。远端清单缺项时单独核对进程，避免部分中继失败导致误删。最后一个确认退出时派生项消失，当前窗口保留结束提示及保存入口。已保存项仍可进入。 |

### 已执行的定向验证

逐文件串行执行，使用 `flock /home/wta/projects/huhu/temp/dev/verify.lock`。

| 命令 | 结果 |
| --- | --- |
| `HUHU_TEST_HOMECLI_HC=/home/wta/.local/bin/hc flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/homecli/test/hc-machines.test.ts` | 6 通过。使用两个隔离的本机 HC 0.1.22 Core 和 `--via` 中继，验证实际外部 Shell 的初始尺寸、确认后调整尺寸、`EXTERNAL-42` 回显及 detach 后原终端存活。 |
| `pnpm exec vitest run plugins/homecli/test/terminal-bridge.test.ts` | 2 通过。 |
| `pnpm exec vitest run plugins/homecli/test/target-workspaces.test.ts` | 9 通过。 |
| `pnpm exec vitest run plugins/homecli/test/workbench-tools.test.ts` | 3 通过。 |
| `pnpm exec vitest run plugins/homecli/test/workspace-canvas.test.tsx` | 5 通过。 |
| `pnpm exec vitest run plugins/homecli/test/sessions.test.ts` | 60 通过，既有可选的真实 Core 用例因 `HUHU_HOMECLI_HC_BIN` 未设而跳过。 |
| `pnpm exec vitest run plugins/homecli/test/spaces-package.test.ts` | 3 通过。 |
| `pnpm --filter @huhu/plugin-homecli exec tsc --noEmit -p tsconfig.json` | 未通过。当前输出的 105 条诊断来自 `vendor/cordis` 和 `vendor/cosmokit`，包含 TS5097 与严格类型错误。本票路径没有 TypeScript 诊断。 |
| `git diff --check` 与本票 24 文件的 `pnpm exec oxfmt --check` | 通过。 |

### Lead 验收入口

`pnpm e2e tests/e2e/agents/homecli-machines.spec.ts -g '#19 09|P04' --workers=1`

- `#19 09 工作台在同路径双机查看文件，从 Agents 与搜索定位原终端`
- `P04 接入宿主模式的测试端点，关闭视图和窗口保留共享 Core`
- `P04 同目录派生保存与最后退出`
- `P04 外部终端交互、租约和代次重连`

以 `782f1908` 的 #homecli 原型及已有的 `07-homecli-terminal.png`、`08-homecli-after-exit.png` 复核 Linux 实机。对照项为本机及目标机分组、路径和运行标记、主区标题及机器路径、键盘焦点、保存确认与取消、最后退出后的空位和内联提示、断线重挂，以及已保存项退出后仍留在侧栏。已读过参考图 5、6 及 #19 原型布局。固定版本的 herdr-app 聚焦与输入路径和 herdr-core 附着路径已记在提交说明。

### Modern Web Guidance

- `dialog` — 我沿用基于原生 `showModal()` 的共享 Dialog 承载显式保存。目录可补选，取消前的清单和终端保持可恢复。依据为 “Use <dialog> opened as a modal”。
- `html` — 我用原生按钮承载打开、保存和关闭，使用标题与带名称的终端区域，支持键盘操作。依据为 “Use <button> for triggered actions”。
- `accessibility` — 我让附着状态在同一 `role="status"` 区域更新，用可选聚焦请求将键盘送至原 xterm。依据为 “Announce dynamic errors via live regions”。

### 未运行

Playwright E2E、生产截图和原型同状态的视觉核对、独立 Web 浏览器手测、构建、全量套件、全仓 typecheck/lint、knip 和打包均按分工交由 Lead。真实远端 HC 机器保留给用户。隔离 Core 测试已清理相应进程和临时目录。

## 阻碍与接续

实现已交回。Lead 需执行以上 E2E 和视觉验收。单包类型检查因仓库当前 vendor 诊断未通过。

## Lead 验收


- 清单决定：done（2026-12-01，Lead 核对提交 00986c19 并以双亲合并 e4cde926 合入 main，静态检查/knip/typecheck/build 通过；业务验收报告 P04-homecli-derived-spaces-live-terminal.md 将于整合 E2E 与视觉复核后统一填写）。
