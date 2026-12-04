# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- terminal_address — t2bk
- task — task08.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bk/task08.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bk/report08.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/evidences/04-external-sessions.md、/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/evidences/07-host-reconnect.md
- 执行结果 — done

## 成果与运行指针

`hc/core` 在 `0b1ea847f52332dd2377ae9f273d54cd743fbb3c` 上依次提交下列两项，工作树干净。

1. `b7f5d96a9cd13d6904b40f586544669cfac47838` — `fix(homecli): 关联归入 Space 的目标选择标签`
2. `ffba41e45995aba7387deff8a1ced429562f2e15` — `feat(homecli): 核对远端进程并恢复原工作区`

### hc04 余项

Lead 日志显示「归入 Space」对话框已经打开，等待 `getByLabel("同机 Space")` 超时。原入口的 `Field` 缺少 `htmlFor`，可见文字由 `span` 呈现，旁边的原生 `select` 没有相应的可访问名称。现在由 `useId` 关联标签和控件，采用 v5 的「这台机器上的 Space」和「继续」，同步更新单测和桌面选择器。日志中 hc02 的失败由 t2bn 处理。[Lead E2E 日志](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/t2bk-07/e2e.log) · [v5 归入 Space](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/actions.js#L162-L172)

改动文件为 `plugins/homecli/src/ui/AssignSessionDialog.tsx`、`plugins/homecli/test/workbench-motion.test.tsx`、`tests/e2e/agents/homecli-machines.spec.ts`。

### hc07 逐项核对

| 验收条件 | 实现位置与验证方式 |
| --- | --- |
| 1. 断线保留原布局、归属和地址，撤销旧输入 | `target-workspaces.ts` 复用按设备采纳的布局缓存，按 Vault、机器和 Core 查回当前工作区。`workbench-agents.ts` 保留最后可见归属并标待核对。`hc-machines.ts` 在机器列表确认断开、改名、移除或主动重连时撤销对应流。`terminal-bridge.ts` 同时处理 HC 跨帧断流通知，关闭旧流和旧 WebSocket 并释放控制租约。离线场景的启动、布局写入、文件访问、Git 提交和旧输入拒绝由 `target-workspaces.test.ts` 覆盖，跨帧断流由 `terminal-bridge.test.ts` 覆盖。 |
| 2. 同一代取得新输入权，拒绝复用地址 | `hc-machines.ts` 核对受管回执、Vault／Core／机器与创建时间和 PID。`TargetWorkspaceCanvas.tsx` 保留布局、标签和窗格，确认原进程后重新附着。`LiveWorkspaceTerminal.tsx` 在临时附着失联时收掉输入，重连后等待新控制租约。`workbench-agents.ts` 让不同代的可见进程走正常发现。`target-workspaces.test.ts` 与 `workbench-motion.test.tsx` 覆盖原地址、新租约、地址复用和断线输入不重放。 |
| 3. 改名、登录、移除、复制 Vault 及收回旧归属 | `hc-machines.ts` 可按稳定机器 ID、短地址与同一进程代次确认改名。`workbench-agents.ts` 收回已结束、换代、移除或改属其他 Vault 的旧条目及临时附着。`MachineOfflineNotice.tsx` 区分协议重连与需登录、指纹确认的机器管理入口。沿用仅携带可移植布局的数据包及目的地显式重绑。相关证据见 `target-workspaces.test.ts`、`hc-machines.test.ts` 和 `spaces-package.test.ts`。 |
| 4. A14 连接反馈、失败重试和授权维护 | `HcMachinesDialog.tsx` 在原行展示连接中、已连接或失败原因，保留展开详情，并刷新侧栏。`hc-machines.ts` 合并同机在途重连。授权登录和指纹确认继续用官方终端，写能力沿用桌面权限。`target-workspaces.test.ts` 核对重复请求，`hc-machines.test.ts` 核对登录和原始错误，`tool-exposure.test.ts` 核对工具边界。桌面结果待 Lead 运行。 |
| 5. A17 按目标检测和更新 | `SpaceActionsMenu.tsx` 与 `HcMachinesDialog.tsx` 使用 `HcUpdateControl.tsx` 共享各机器进度和实测版本。缺少绑定的远端 Space 不显示更新入口。`hc-machine-updates.ts` 合并同机在途请求，本机使用现有运行时更新及安装来源判断，远端在已核对的目标上执行官方 `hc update` 并重读版本。需要修复协议时先核对原维护命令退出结果，再连接并检测。定向测试核对两台目标同版时仅操作所选机器、更新后中继重启、超前、已最新、查询失败后重试、需登录、包管理器托管和无绑定保护。桌面用例使用固定发行回执验证两个入口的显示，实际发行升级及同进程恢复留给 Lead 联验。 |

`terminal-bridge.ts` 的改动仅接入远端撤流和释放控制租约。保留阶段二本机会话点查及 versioning，继续使用已有终端与 `packages/ui` 交互原语。

复用依据为原型 v5 的断线提示和重连入口、机器管理和 Space 菜单，及上游 HC 的所选目标执行、协议修复、官方发行更新。Modern Web Guidance 已执行连接状态、原生下拉标签的 search 和 forms、accessibility、select-menu-interaction 的 retrieve。Electron 核对版本为 44.9.1，捆绑 Chromium 为 152.0.7977.167。[v5 离线画面](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.js#L125-L131) · [v5 Space 菜单](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/space-menu.js) · [herdr-app 机器级反馈](https://github.com/herdrdev/herdr-app/blob/a020822f51e4c0d9834df0f1e37bf89bda53d435/defaults/frame/settings/main.js#L730-L836) · [指定目标执行](https://github.com/herdrdev/herdr-core/blob/81a2cb67c8bd6d3bb6cf777ce5eeab457aee8543/docs/commands.md#L121-L140) · [协议修复](https://github.com/herdrdev/herdr-core/blob/81a2cb67c8bd6d3bb6cf777ce5eeab457aee8543/docs/commands.md#L422-L433) · [官方发行更新](https://github.com/herdrdev/herdr-core/blob/81a2cb67c8bd6d3bb6cf777ce5eeab457aee8543/crates/herdr-core/src/cli.rs#L588-L641)

第二个提交的改动文件如下。

- `plugins/homecli/src/engine/` 下的 `hc-host-runtime.ts`、`hc-machine-updates.ts`、`hc-machines.ts`、`index.ts`、`machine-capabilities.ts`、`target-workspace-capabilities.ts`、`target-workspaces.ts`、`terminal-bridge.ts`、`workbench-agents.ts`。
- `plugins/homecli/src/shared/` 下的 `machines.ts`、`workbench-agents.ts`。
- `plugins/homecli/src/ui/` 下的 `HcMachinesDialog.tsx`、`HcUpdateControl.tsx`、`HomecliModule.tsx`、`LiveWorkspaceTerminal.tsx`、`MachineOfflineNotice.tsx`、`SpaceActionsMenu.tsx`、`TargetWorkspaceCanvas.tsx`、`WorkbenchSpaces.tsx`、`WorkspaceCanvas.tsx`、`workbench-tools.css`。
- `plugins/homecli/test/` 下的 `fixtures/hc-machine-core.ts`、`hc-machines.test.ts`、`target-workspaces.test.ts`、`terminal-bridge.test.ts`、`workbench-motion.test.tsx`。
- `tests/e2e/agents/homecli-machines.spec.ts`、`.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/tasks/07-host-reconnect.md` 的进度行。

### 已运行

定向单测逐文件串行执行，命令为 `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run plugins/homecli/test/<文件>`。第一步的 `workbench-motion.test.tsx` 为 18 通过。第二步的定向结果为 80 通过、2 跳过。

| 文件 | 结果 |
| --- | --- |
| `target-workspaces.test.ts` | 19 通过 |
| `terminal-bridge.test.ts` | 6 通过 |
| `hc-machines.test.ts` | 6 通过，1 跳过 |
| `workbench-motion.test.tsx` | 20 通过 |
| `workspace-canvas.test.tsx` | 6 通过 |
| `hc-host-runtime.test.ts` | 6 通过，1 跳过 |
| `spaces-package.test.ts` | 4 通过 |
| `tool-exposure.test.ts` | 13 通过 |

HomeCLI 包类型检查通过，命令为 `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm --filter ./plugins/homecli exec tsc --noEmit -p .`。改动文件的 `oxfmt`、`oxlint -c oxlint.json` 及 `git diff --check` 通过。Vitest 输出 workspace 配置弃用提示，JSDOM 在既有会话筛选测试中提示不识别 `<search>`。[运行附件](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bk/task08)

### 需 Lead 运行的 E2E

Spec 为 `tests/e2e/agents/homecli-machines.spec.ts`。

- `hc04 独立 HC 启动匹配同机检出，单独归入与保存目录均继续原终端`
- `hc07 A5 A7 断线保留布局并撤销旧输入，同代重连、改名和地址复用逐一核对`
- `hc07 A14 机器管理保持当前行，展示失败原因并重试到已连接`
- `hc07 A17 Space 菜单与机器管理共享指定机器的检测结果`

### 未运行

- E2E、构建、打包、全量套件、全仓类型检查和 lint、`pnpm knip`、视觉截图。
- 需要 `HUHU_TEST_HOMECLI_HC` 的真实双 Core `--via` 用例，以及需要 `HUHU_TEST_OFFICIAL_HC_INSTALL=1` 的真实官方安装用例，由测试条件跳过。
- 真实远端发行更新、真实 SSH 登录和指纹交互，以及更新后远端实测版本和原业务进程的桌面联合验收。

## 阻碍与接续

无。

## Lead 验收

2026-12-03 Lead：2026-12-04 Lead：分支验收通过。Lead 把 `hc/int-fix` 并入 `hc/core`，合并提交 `8c826de5` 的双亲为 ffba41e4 与 d9895b11，`target-workspaces.ts` 的冲突按零标签后备与 hc07 的离线 try/catch 合并。之后运行 homecli 五个 spec，39 项全部通过，其中 hc04、hc07 A5/A7、A14、A17 用例均在内，单元数前后均为 2。[运行记录](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/core-01/summary.txt)。t2bk 暂无后续分支任务，保留到 hc08 联验修复。
