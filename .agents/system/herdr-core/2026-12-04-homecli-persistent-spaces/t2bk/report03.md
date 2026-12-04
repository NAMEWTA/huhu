# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- terminal_address — t2bk
- task — task03.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bk/task03.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bk/report03.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/evidences/03-checkout-launch.md
- 执行结果 — done

## 成果与运行指针

在 wta-ubuntu 的 t2bk 上实施 hc03。分支为 hc/core，提交 5ad5a6722a3534058da44fa25948331c2e18d2dc（feat(homecli): 按所选工作树启动并核对原进程），提交后工作区干净。票据进度已更新，验收勾选留给 Lead。

| 验收条件 | 实现与证据 |
| --- | --- |
| A2 · 主树 Shell 与关联检出 Agent 落在原 Space | LaunchMenu 显示机器、Space、检出目录和打开位置。主树与关联检出共用程序选择，分栏可选四向。SessionsService 与 TargetWorkspaces 在目标机核实启动目录，关联检出继续用 hc02 的 Git 公共目录校验。WorkspaceLaunchView 和目标机启动结果返回 machineId、coreId、address、processGeneration、spaceId、checkoutRoot。本机单测使用真实 Git 主树和关联检出。双机协议夹具核对 box 的 /srv/app 和 /srv/review 各有一个进程，lab 的同路径没有新增进程。 |
| A7 · 重复提交、响应超时和布局冲突 | 本机从请求索引核对原尝试。目标机在布局版本、目录、CLI 探测之前读取原请求记录，按 Vault、机器、Core、Space、cwd、地址和进程代次核实。实例内合并并发同请求，写入磁盘的请求记录先于 terminal.run。布局保存冲突仍可返回已核实回执。起初未落位的目标终端复用「保留到工作区」。原终端不可核实时显示「待核对」。单测模拟 HC 已创建后响应超时、布局版本推进、机器改名、检出移除和地址被新进程占用，核对 terminal.run 计数。 |
| A8 · 模板、不可用说明和取消 | 本机模板进入 SessionsService 的普通工作区落位和恢复流程。远端继续读取目标 Core 的模板，沿用目标机启动回执。选择器显示未安装、已停用、探测失败和目录待核对的原因。模型、推理强度、Fast、附加提示词与逐行 argv 沿用同一解析器。本机启动环境沿用预览及确认，并把当前程序选项带到预览和确认；选 Shell 时仍可选已有的 Agent 环境配置。表单单测核对打开环境确认时零启动，既有原生受保护取消用例核对零交付。桌面取消用例比较协议夹具的 HC 清单。 |

### 改动文件

- plugins/homecli/src/engine 下的 capabilities.ts、hc-machines.ts、index.ts、launch-binding.ts、launch.ts、sessions.ts、target-workspace-capabilities.ts、target-workspaces.ts、workbench-templates.ts、workspace-layout.ts。
- plugins/homecli/src/shared/workspace-layout.ts 提供两端共用的回执 schema、会话名和 argv 校验。
- plugins/homecli/src/ui 下的 HomecliModule.tsx、LaunchMenu.tsx、ProtectedLaunchDialog.tsx、TargetWorkspaceCanvas.tsx、homecli.css、workbench-tools.css。HomecliModule 的改动集中在启动意图、模板、恢复提示和选择器接线。TargetWorkspaceCanvas 的改动集中在启动、重查和收起终端预览接线。workbench-tools.css 删除原弹出菜单的目录样式。
- plugins/homecli/test/fixtures 下的 hc-machine-core.ts、hc-target-workspaces.ts。新增可控的「创建后回复超时」「布局写入冲突」「暂时无法核对终端」及模板展开。
- plugins/homecli/test 下的 launch-reconcile.test.ts、target-workspaces.test.ts、workbench-motion.test.tsx，以及 tests/e2e/agents/homecli-machines.spec.ts。
- .agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/tasks/03-checkout-launch.md 的进度行。

### 原型与参考源码

- 新建会话对照确认的原型 v5，目录 SHA-256 为 fd8aa7a87fe9d71480f00c10b0bf49c6f592b3a4deacf0af00b65ad19aa07c6a。复用 Huhu 的 FormDialog、原生单选与现有模型搜索。[固定原型的 launchForm](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/actions.js#L89)
- 官方 HC 将模板名解析为实际启动命令，模板回执依据原请求标签、Core、进程身份和目录核实。Shell 交给目标 Core 选默认程序。[固定 Core 实现](https://github.com/herdrdev/herdr-core/blob/779b86394f304f4b433b4db6ac9218005754857a/crates/herdr-core/src/api/run.rs#L5-L20)
- 已执行 Modern Web Guidance 的 search 和 retrieve，采用共享原生模态、表单提交、可读的程序禁用状态及启动选项折叠区。本机 Electron 44.9.1 捆绑 Chromium 152.0.7977.167。

### 已运行验证

每次只验证一个文件，使用同一把锁。

    flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run plugins/homecli/test/<文件>
    flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm --filter @huhu/plugin-homecli exec tsc --noEmit -p .

| 定向单测 | 通过 | 跳过 |
| --- | ---: | ---: |
| launch-reconcile.test.ts | 19 | 0 |
| target-workspaces.test.ts | 15 | 0 |
| hc-machines.test.ts | 5 | 1 |
| sessions.test.ts | 61 | 1 |
| protected-launch.test.ts | 2 | 1 |
| tool-exposure.test.ts | 13 | 0 |
| workbench-motion.test.tsx | 10 | 0 |
| agent.test.ts | 27 | 1 |
| 合计 | 152 | 4 |

Home CLI 单包类型检查、改动文件的 oxfmt 和 oxlint、git diff --check 均通过。工作台测试有历史分类的 jsdom search 元素提示。日志和 Modern Web Guidance 输出在 /home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bk/task03/。本任务的验证进程已退出。

### 未运行验证与 Lead 接续

桌面 E2E、真实双机 HC 与 Shell pwd、Linux 原型视觉对照、构建、打包、全仓类型检查、全仓 lint 和 knip 交由 Lead 按集成验证范围执行。测试文件的四项条件跳过按表记录。协议夹具的地址、目录和进程代次证据用于定向验证。

桌面用例位于 tests/e2e/agents/homecli-machines.spec.ts。可用 pnpm e2e tests/e2e/agents/homecli-machines.spec.ts -g '^hc03 ' 选取前三项。

- hc03 A2 主树 Shell 与关联检出 Agent 在原 Space 分别落位
- hc03 A7 超时与布局冲突核对原终端，切回 Space 和重新落位不重复启动
- hc03 A8 本机模板回到发起 Space，取消受保护环境保持 HC 清单
- homecli Codex 启动菜单在 1280 和 1440 宽度保留完整顶栏和原生单选控件。本票已把该既有测试接到新对话框。

验收取证用 hc get 分别核对主树 Shell、关联检出 Agent 与模板，保存各自的 cwd、地址、pid、created_ms 和 huhu.space 标签，并与 capability 返回的机器、Core、Space、检出及进程代次对照。布局冲突取回后通过现有入口重新落位，再比较两机进程清单。视觉用例名为 h19-launch-menu，可补拍第一个会话和选中分栏方向的状态。

集成测试需同步启动表单的旧定位。tests/e2e/workflows/acceptance.spec.ts、workbench-baseline.spec.ts、ux-matrix.spec.ts 仍有「启动 Agent」对话框定位。新的可访问名称是「新建会话」，选择 Agent 改为在「程序」内选单选控件，模型与参数位于「启动选项」，主按钮为「启动会话」。tests/e2e/agents/linux-environment.spec.ts 的 preview helper 先展开「启动选项」再打开「使用启动环境…」。这些路径由 Lead 或原写者处理。

## 阻碍与接续

无实施阻碍。hc04 可复用本机 SessionRecord 的 spaceId 与 launchReceipt.checkoutRoot，以及 HcMachines.matchingLaunch 所验证的目标机记录。hc05 可用回执的进程代次和布局的 sessionId 定位原分栏。合并 HomecliModule、TargetWorkspaceCanvas、workbench-tools.css 时沿用其他票据的文件工具、关闭与焦点改动。

## Lead 验收

2026-12-03 Lead：2026-12-04 Lead：实现收下，E2E 将与 task04 修复合并后一起运行（hc02 余 4 项失败需先修）。
