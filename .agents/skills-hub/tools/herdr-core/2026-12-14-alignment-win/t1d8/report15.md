# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win
- terminal_address — t1d8
- task — task15.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1d8\task15.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1d8\report15.md
- 业务验收报告 — D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-12-workbench-ui-ux\evidences\ 下的 09-terminal.md、10-remote.md、14-versioning.md 和 17-integration.md（由 Lead 维护）
- 执行结果 — done（用例已提交，待集成和 Windows 实测）

## 成果与运行指针

本机 Windows Core，已核对 HC_TERMINAL_ID=t1d8、topic.md 和 manifest.tsv 的 task15.md 活动行。工作目录 D:\Document\code\huhu\temp\skills-hub\worktree\alignment-ui，分支 alignment/ui。已按派发设置 TEMP、TMP、NPM_CONFIG_CACHE，使用 git -c core.symlinks=false。已按主树 zh-modern-web-guidance 执行 search 与 retrieve。

- 基准 04a26e31ec3b481db6d6a648aeadff6c4d858329
- 提交 c95ed25676194afcc56bd44ced80d20df070d5ae
- 唯一新增文件 tests/e2e/workflows/p7-sessions.spec.ts。按路径提交后工作区干净。未改产品、公共采集助手或业务报告，未合并、推送或另行派发。无附件。

9 条 Playwright 用例按 U17 的 58 个 P7 入口键安排采集。以下均为用例中的预期行为，实测结果全部待验。使用 openApp 启动临时 Vault 的 Electron 产品，视口 1440 × 900，检查 claude 浅色、default 密度及 14px 字号。关闭采集开关仍执行交互和断言。运行时通过 Playwright 步骤标入口，JSON 测试附件记录夹具标识与操作次数。

| 范围 | 已编写的路径与核对点 |
| --- | --- |
| U09 HomeCLI，35 键 | Space、工作树、命令、三窗格放大还原和取消关闭，核对 3 次启动、原会话和窗格 ID、输入草稿。历史覆盖分页、目录、项目、整机、分组、可读对话、部分记录与来源移走。恢复后收起再定位，断言原会话、代次、叶节点与输入焦点，显式分支获得新 ID。预期启动历史 2 次、定位 1 次。 |
| U09 双机 | 通过隔离 Core 夹具模拟 box 和 lab 的同目录、同原生 ID。按 box → lab → box 核对正文和返回焦点，未核对目标时禁止恢复。另测父子 Agent、阻塞筛选、全部会话分组和未归类归入，核对附着地址和零次 terminal.run。 |
| U10 SSH，19 键 | 主机概况、快速连接、新建、编辑、更多、命令、规则与取消归焦。两台回环 SSH 服务使用不同端口与独立指纹，覆盖信任、终端、SFTP、传输中心、九类设置，经概况、设置、任务模块及第二台主机回原会话。核对连接、终端和文件会话 ID、草稿、子目录、通道数，预期连接 2 次、断开 1 次且第二台仍存活。 |
| U14 版本历史，4 键及组合 03 | 保存“校对前”一次，比较编辑前后，取消恢复并返回原条目。独立工作区与 Vault 仓库从变更、审阅、Git、同步四处进入同一提交图，核对双亲、改名、二进制、删除、根提交与返回焦点。同步用临时本地裸库，检查推拉方向、选中文件和并排模式。以预览后快照核对图谱往返，检查引用、索引、工作树、远端引用及原终端，预期预览 1 次、执行同步 0 次。 |

## 阻碍与接续

- 主树已有 tests/e2e/helpers/p7-capture.ts。本分支交回时没有该文件，按派发从 ../helpers/p7-capture.js 导入。Lead 请先把该助手与本提交集成到同一候选版本，否则用例无法加载。采集目录每次使用新路径，避免与既有 PNG、JSON 冲突。
- 仅使用隔离的测试历史、Core 夹具、本地 Git 和 127.0.0.1 SSH。Pi 用临时命令探针模拟能力与常驻进程，双机用现有目标机夹具，不接入真实 Agent、用户会话或外部主机。真实服务商恢复、远端系统和实包行为仍缺实测。
- homecli-peek 走产品中外部子任务附着、关闭并归焦父列表的路径，未覆盖独立托管会话的 workspace-session-preview。homecli-pending 只验证等待输入。当前 workbench-agents.ts 把 done 映射到待命，尚无独立未读完成样本。不能把这两项按完整语义记为通过。
- 来源移走及未确认目标分别覆盖恢复受限的两种情况。组合 03 的动态撤权、解绑、断线重连、Web 与桌面输入所有权切换、触摸与粗指针、实包代次、传输取消与完整读回、锁定遮蔽和多账号凭据隔离仍需独立联验。本次传输中心只打开、关闭并核对归焦。

## 未运行的验证

按 task15 的只写不执行约定，Lead 独占验证额度。本终端未运行单测、Playwright、类型检查、lint、安装、构建、打包或视觉取证。未生成截图、布局 JSON 和运行附件。无已执行的通过、跳过或失败记录。请 Lead 在集成后的 Windows 桌面构建上按资源门槛串行运行，保留失败步骤与未到达的入口清单。

~~~powershell
$env:TEMP = $env:TMP = 'D:\huhu-win-1214-1bcfae9'
$env:NPM_CONFIG_CACHE = 'D:\Document\code\huhu\temp\npm-cache'
$env:HUHU_P7_CAPTURE = '1'
$env:HUHU_P7_DIR = Join-Path 'D:\Document\code\huhu\temp\skills-hub\dev\2026-12-12-workbench-ui-ux\tasks\17-integration' ('p7-sessions-' + (Get-Date -Format 'yyyyMMdd-HHmmss-fff'))
pnpm e2e tests/e2e/workflows/p7-sessions.spec.ts
~~~

## Lead 验收

Lead 已核实任务和源码交回，验证及余项跟踪见 [同名报告](../../../../dev/changes/2026-12-12-workbench-ui-ux/evidences/17-integration.md)。
