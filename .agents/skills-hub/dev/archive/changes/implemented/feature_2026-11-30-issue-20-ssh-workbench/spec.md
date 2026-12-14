# #20 密码优先的 SSH 远程工作台

在 Huhu Engine 只能直达 A 的环境中，用户能经 A、B、C 登录 D，打开终端、执行作业、收发文件、使用端口转发。桌面、获邀 Web、CLI 和 MCP 按各自主体使用同一配置、路由与授权。Issue §16 的 A01–G07 是逐项验收依据，分组及实施归属见[计划](plan.md) · [Issue 原文](source/issue-20.md)。

由[批次调度](../feature_2026-11-30-program-workbench-wave/program.md)统一派发、分配共享文件并组织同一候选的验收。界面采用用户确认的[原型 a7800215](prototype-review.md)。[复刻源码与绝对路径](../feature_2026-11-30-program-workbench-wave/sources.md#ssh-工作台)列出可直接读取的本机文件及对应上游固定提交。

按 [复刻源码与绝对路径](../feature_2026-11-30-program-workbench-wave/sources.md#ssh-工作台) 中的固定文件，将 Termix 的主机树、逐跳状态、分栏、冲突处理和隧道表单移植到 Huhu SSH。Huhu 现有 `SshManager`、TS/ssh2 连接、SFTP 与转发服务继续负责实际操作，具体复刻范围按各票写入来源台账。

## 1. 从密码登录到逐跳连接

| 情景 | 应看到的结果 |
| --- | --- |
| 新建、编辑或快速连接 | 地址、端口（默认 22）、用户名、密码和直连/跳板在主路径。密钥、agent、证书仍可显式选择。密码取值区分保留、替换、清空及本次输入。改名称不覆盖既存口令。受保护存储不可用时标保存失败，可明确选择仅内存临时连接。 |
| 测试编辑中的主机 | 用未保存草稿发起测试。既不保存主机，也不产生终端。修改认证或路由后旧结果失效。“保存”“保存并连接”各有明确后果。快速连接选择密码而未填时请求输入，结束后回收临时对象。 |
| 给 D 选择 C 为跳板 | 每台主机最多指定一个直接跳板，递归显示 Engine → A → B → C → D。可就地添加、替换、编辑、移除并预览。修改共享 C 时列出受影响的主机、模板和规则。提交核验相关 revision，发生冲突整笔不写。拒绝缺失、自环、间接环及超过已定义上限的链。停用路由时明示后续改为直连。 |
| 第 2 个节点 B 等待信任或认证 | 先验证 B 的身份，再提交 B 的凭据。首次与指纹变化分别展示。变化阻断，给出原/新指纹及节点。password 与多轮 keyboard-interactive 按问题、echo、OTP 分别处理。可答、拒绝、取消的 challenge 绑定主体、attempt、hop、有效期。 |
| 中途取消、某跳离线、重试 | attempt 在拨号开始即可查询。展示准确节点、阶段和失败原因，不自动走直连。迟到的 ready、stream 或 challenge 答复不得重建已取消的连接。按 D 到 A 逆序回收自有资源。配置更新仅用于后续连接，原实例保留自己的路由快照。 |

口令经 SSH 的 ModuleCredentials 与设备受保护存储管理，普通列表、布局、审计及意图记录只暴露脱敏状态。首次信任、已知密钥变化、认证失败分别返回结构化状态。非交互客户端能在相同授权下继续处理。[现有管理器](../../../../../../../plugins/ssh/src/engine/manager.ts) · [路由编辑](../../../../../../../plugins/ssh/src/engine/route-edits.ts) · [凭据配置](../../../../../../../plugins/ssh/src/engine/host-configurations.ts)

## 2. 连接、运行对象和终端输出

| 对象 | 身份、写入与回收 |
| --- | --- |
| Host / RouteSnapshot | Host 有稳定 ID 与 revision。完整链从直接跳板导出，快照保留逐跳配置、认证与信任身份。相同私网地址经不同路由访问时分别核对。 |
| Attempt / Connection | 重取原 attempt 可恢复结果。连接复用至少区分 Vault、主体、目标用户/端口、认证和路由版本。Shell、ExecJob、FileSession、Transfer 和 ForwardRun 各持独立租约。关一个 pane 释放自己的资源，显式断开才结束所属链。 |
| ExecJob | 分开 stdout、stderr、退出码/信号、起止和原因。没有可信终态时标 unknown。超时后以原意图/作业查回。取消请求和确认退出分别记录。UI 与外部作业共用有界 UTF-8 保留、字节游标、截断和 skippedBytes。 |
| 终端流 | 控制者的消费 ACK 按流代次单调推进，交接令旧 ACK 失效。只对该 shell channel 施加背压。慢观察者独立限量或出现可见 gap，全部脱离时后台仍有界消费。相同连接上的 SFTP 和隧道可继续。 |
| Rule / Template | 保存规则和布局只写配置。启动时才分配连接或监听。运行 ID 独立于 tab/pane。重启后重新核对可附着性，网络真正断开后的登录不得自动重放命令。 |

远程执行复用 Node 侧 ssh2、xterm 与既有 Engine 网关。SSH 退出自己的本机 Shell、`ssh.local.*` 及私有 `huhu-ssh-local` 装配，其他现存消费者继续持有各自的本机能力。无 HC、无原生 Agent PTY、停用 Agent 模块时须实测完整远程主流程。[ExecOutput](../../../../../../../plugins/ssh/src/engine/job-output.ts) · [terminal bridge](../../../../../../../plugins/ssh/src/engine/terminal-bridge.ts) · [与 #19 的决策](decisions.md)

## 3. 工作区与 SFTP

主机目录支持搜索、分组与最近记录。会话工具栏显示当前主机、账号、完整链和状态。四向分栏、拖动/交换、最大化、焦点、页签重排均保留运行 ID。右侧文件面板可收起与调宽，窄容器下改用抽屉或标签。独立 SFTP 视图固定到打开时的连接。切页保持原传输目标。高级密钥、Known Hosts、导入、录制、监控和工作区模板可达。初次登录页优先呈现密码流程。[Termix 分栏](https://github.com/Termix-SSH/Termix/blob/c43f799d72db2253b24568cc581cf95b8a7a18c3/src/ui/shell/split/split-tree.ts) · [工作区](../../../../../../../plugins/ssh/src/ui/WorkspaceCanvas.tsx)

- 在桌面与获邀 Web 验证真实 PTY 的 vim/top、中文 IME、宽字符、备用屏幕、Ctrl-C、resize、搜索和复制。输入只送活动且获准控制的 pane，认证答案不广播。四套主题及明暗模式、键盘、窄屏和高缩放下均可追踪焦点。首次信任与取消关闭需读出主机和具体后果，返回可用焦点。
- 文件浏览支持面包屑、历史、隐藏文件、排序、多选、权限、属性和文件/目录管理。递归及批量操作绑定 host、route 与 FileSession。文本保存前核对远端版本/权限，检测冲突保留草稿。普通 SFTP 预检与 rename 间仍存在并发写入窗口，显示恢复办法与服务器能力。目录联动只采用受信 shell 状态。
- 传输显示来源、目标、进度、速率及终态，支持覆盖/跳过/保留两者及批量范围。暂停、恢复、重试前复核源和部分目标。临时目标校验完成后才发布。关面板继续传输，真实断线显示中断。服务器缺少子系统、原子替换或续传条件时说明限制。中文路径、符号链接、零字节、大文件与目录需覆盖。[文件会话](../../../../../../../plugins/ssh/src/engine/file-sessions.ts) · [冲突交互参考](https://github.com/Termix-SSH/Plugin-File-Manager/blob/5ce2d165cf0b80b85b1b7cbf26c8e26d01447acf/src/frontend/components/NameConflictDialog.tsx)
- 区分 Engine 本机路径、桌面客户端文件、浏览器 File 和远端路径。CLI 参数中的本地文件属于运行 CLI 的机器。客户端传输开始返回 ID、上限和 offset，校验块位置、长度与摘要，重复块幂等、跳号拒绝。完成核对整份文件后发布。下载同样可有界分块，取消/过期收回临时资源。MCP 使用限量块，独立 Web 经已有宿主能力，保护 Engine 任意本机路径。[现有公开文件端口](../../../../../../../plugins/ssh/src/engine/public-files.ts) · [传输端口](../../../../../../../plugins/ssh/src/engine/public-transfers.ts)

## 4. 四种隧道

| 模式 | 监听方 | 建连与可观察结果 |
| --- | --- | --- |
| Local | Engine | 经完整链由 D 访问规则的目标服务。 |
| Remote | D | 经链返回，由 Engine 访问目标。展示请求监听地址和服务器确认的端口。有效网卡范围受服务器策略影响，按实测标注。 |
| SOCKS5 | Engine | 每个获准的 CONNECT 目标由 D 访问。动态模式无需固定目的端。 |
| HTTP CONNECT | Engine | 经 D 提供 TCP CONNECT，保留已有交互和所有权检查。 |

默认回环监听。规则保存后处于未启动状态，bind/forwardIn 成功才显示已监听，并返回实际端口。目标可达由真实流量或显式探测证明。固定端口、自动分配、冲突、服务端拒绝分别反馈。改端点按停止旧实例、保存、显式重启处理。停止后收回监听和所属流。Remote 取消服务器监听，主动停止不得被重试复活。独立 Web 明示监听发生在 Engine 或远端。长期计划在 Automations 可管理，监控增强属 P1，已有监控与高级入口纳入 P0 回归。[规则](../../../../../../../plugins/ssh/src/engine/forward-rules.ts) · [运行实例](../../../../../../../plugins/ssh/src/engine/forward-runs.ts) · [Termix 隧道表单](https://github.com/Termix-SSH/Plugin-Tunnels/blob/9e5bad65e28678a1fcb64d95515d376bf7742180/src/frontend/TunnelForm.tsx)

## 5. 授权与外部入口

保留现有“使用选定主机”的范围。新增可查看、可撤销、明确授予某主体的 Vault SSH 配置管理范围，结合工具开放、Task 委派、整条路由和当前策略分别判定。新对象尚无 ID 时用管理授权判断。新 ID/revision 返回后，同一主体可继续管理，其他主体和旧令牌不随之扩大。管理权不会代替逐跳信任或设备文件许可。策略按资源组更新、按 revision 比较并交换，由 #18 M3 提供通用保存接口，#20 08 注册 SSH 的使用与管理资源。遗漏的组保留原值，显式清空只作用于本组。[统一授权](../../../../../../../packages/kernel/src/exposure.ts) · [#18 的授权票](../feature_2026-11-29-issue-18-knowledge-memory/tasks/M03-authorization.md)

| 用户动作 | 共用领域入口及返回 |
| --- | --- |
| 新建/改密码主机、改路由、临时连接与挑战 | 复用 `ssh.hosts.*`、`ssh.routes.edit`、`ssh.resources.*`、`ssh.auth.*`，按授权补创建和编辑端点，返回版本、attempt、逐跳状态。 |
| 作业、终端、文件与传输 | `ssh.jobs.*`、`ssh.shells.*`、`ssh.fileSessions.*`、`ssh.sftp.*`、`ssh.transfers.*` 返回主体绑定的对象与真实终态。 |
| 规则、运行、布局和设置 | `ssh.forwarding.rules.*` 与 `runs.*` 区分配置及运行，支持获准的固定端口。工作区和设置提供等价领域操作。 |

沿用 CLI 与 Streamable HTTP `/mcp`。新增 schema、handler、描述符、帮助及 Agent Guide 同批更新。独立 CLI 和真实 MCP SDK 客户端各从空配置走到 D，完成无副作用的验收命令、双向传输与四类隧道中的完整管理旅程。另用受限主体、旧意图和恢复的会话验证拒绝访问及并发版本冲突。Desktop 与获邀 Web 按平台区分 OS 选择器、文件来源及宿主能力。[现有协议入口](../../../../../../../docs/mcp.md) · [CLI](../../../../../../../apps/cli/src/main.ts)

## 6. 验收和资料保全

P0 以 Issue §16 的 44 项为准，覆盖 A 密码/依赖、B 多跳、C 终端与 UI、D 文件、E 转发、F 对外、G 性能与清理。用四个独立 OpenSSH 服务及网络可达性记录验证 A→B→C→D。fake-server 用于定向回归。重复连接/关闭、插件停用、Vault 关闭后记录 socket、channel、监听与进程归属。按基线对照分段建连、RSS、事件循环、输入响应和吞吐，硬条件为缓冲有界、数据一致、可取消及资源回收。尺度与预算由 S0 记录，结果逐平台登记。[验收原文 §16–18](source/issue-20.md) · [任务覆盖](plan.md)

替换旧主机与旧 SFTP 运行分支前盘点实际资料，需要重新配置的内容先在仓库外保全。失败时原件可恢复。保留有真实消费者的 native PTY 与历史许可记录。P0 关闭条件限于本单功能与受影响回归，增强监控另行推进。[决策记录](decisions.md)
