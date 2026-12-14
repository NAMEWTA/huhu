# #20 SSH 工作台决策记录

2026-11-30（台北）核对 Issue、当前实现与已归档 #7。产品决定来自原文 §0–16。跨 Issue 的合入顺序已纳入[统一调度](../feature_2026-11-30-program-workbench-wave/program.md)。用户已确认[界面基线](prototype-review.md)，性能值按 01 与 10 的相同条件测量。[来源](source/issue-20.md) · [现状](brief.md) · [规格](spec.md)

| 采用的决定 | 为什么以及修改了什么 | 验收归属 |
| --- | --- | --- |
| 沿用一个 TS/ssh2 执行层，本机 Shell 退出 SSH | 远程会话已经由 SshManager 建连。专用 Herdr 实例服务的是本机 PTY。移出它可使 SSH 在缺 HC 的机器上独立工作。保全 Agent 所需的 native PTY。 | [运行边界](tasks/02-independent-runtime.md) · [安装包与回收](tasks/10-candidate.md) |
| 每台最多一个直接跳板，由单父图计算有序链 | 让 D 引用 C 即能继承 A/B。第二份可编辑路径会使路由预览与执行不一致。修改共享节点先展示整批影响，按版本一次提交。建议沿用现有单元素 `jumpHostIds` 以减少格式改动。若 S0 确认改名，同批切完所有消费者。 | [路由求解](../../../../../../../plugins/ssh/src/shared/route.ts) · [密码与多跳](tasks/04-password-route.md) |
| 密码优先，每跳各自判断信任、密码与 KBI。秘密归 SSH | 快连空值当前会选择 agent。用显式选择和受保护存储状态区分本次输入、已保存、缺失及失败。OTP 由当前 challenge 回答。 | [密码与多跳](tasks/04-password-route.md) · [外部客户端](tasks/09-client-journey.md) |
| 终端、文件和隧道复用连接，分别持有租约及对象 ID | 切 tab、关闭文件面板与主动断线应有不同结果。慢观察者只能影响自身，控制权交接使旧流 ACK 失效。 | [终端](tasks/05-terminal-workspace.md) · [文件](tasks/06-file-transfers.md) · [隧道](tasks/07-tunnel-rules.md) |
| 大文件采用绑定来源的有界传输。隧道区分配置、监听与实际传通 | CLI 文件属于客户端机器，服务端路径不可隐式替代。SFTP 预检/改名存在并发窗口。远端请求监听地址也不足以证明实际暴露网卡。 | [文件与恢复](tasks/06-file-transfers.md) · [四类转发](tasks/07-tunnel-rules.md) |
| 外部创建和改端点须显式授予 Vault SSH 配置管理权 | 仅有旧 `ssh.hosts` 选择无法批准尚无 ID 的对象，开放全部已选主机也不代表有任意配置权。管理授权仍与工具、当前策略和 Task 委派取交集。 | [管理授权](tasks/08-management-grants.md) · [客户端矩阵](tasks/09-client-journey.md) |
| Termix 为主交互参考，既有监控回归，增强监控后置 | 现有文件/转发/监控可复用，避免额外采用 Termix 的应用壳和存储。2026-11-30 用户在 Windows 截图上批注当前 SSH 页“更加差劲”，要求按本 Issue 重新整理设计（见下节）。验收由固定源码、同状态渲染和真实协议结果共同支持。 | [原型](tasks/03-experience-prototype.md) · [整合](tasks/10-candidate.md) |

## 2026-11-30 用户补充：不做兼容

用户原话：“目前所有的change的改动都无需考虑兼容性等问题，你当我这个软件还没有正式发布，故无需任何的兼容，不需要无用冗余代码，旧代码导致整体项目的过度膨胀”。本 Change 的实现直接替换旧代码：不写旧格式读取器、迁移器、别名、双写或过渡开关，被替换的实现、样式、测试与文档在同一提交删除。用户的项目文件、外部程序的全局数据（如 `~/.config/herdr-core`、原生会话历史）不由 Huhu 删除。仓库内旧插件数据不再读取，需要时由用户重新配置。

## 跨 Issue 的合入安排

**与 homecli 分开（2026-11-30 用户决定）。** 用户明确：homecli 的远程机器（herdr-app 式、以 Agent CLI 为中心）与 SSH 插件（运维服务）是两个东西，两条线并行推进。SSH 不向 homecli 提供主机、凭据、信任或连接，也不为它开 relay 端口。homecli 不读取 SSH 的任何数据。[#19 的同一决定](../feature_2026-11-30-issue-19-homecli/decisions.md#2026-11-30-用户决定homecli-远程机器与-ssh-插件分开)

**本机入口。** [02](tasks/02-independent-runtime.md) 移除 SSH 自带的本机 Shell、专用 `huhu-ssh-local` 装配与入口，保全 Agent 在用的 PTY。[#19 03](../feature_2026-11-30-issue-19-homecli/tasks/03-host-runtime.md) 据此删除随包 HC。两边在各自插件停用场景回归。[当前装配](../../../../../../../apps/engine/src/boot.ts)

**授权资源组。** [#18 M3](../feature_2026-11-29-issue-18-knowledge-memory/tasks/M03-authorization.md) 提供当前 schema 的通用按组比较、合并及 CAS。08 唯一负责 SSH 组的守卫与授权面板，U08 负责目录布局及挂载。用全新策略、只选主机、管理授权、两个保存顺序和一次过期 revision 核对结果。本次替换旧策略格式，用户可重新配置。[当前设置 UI](../../../../../../../packages/workbench/src/gateway/SshHostGrants.tsx)

**共享终端组件。** #19 08 维护 TerminalView 的公共输入、IME、焦点与尺寸，05 维护 SSH 适配器与 channel ACK。两插件共用界面修复 U01 的标签栏，05 接入 SSH 工作区。

## 2026-11-30 用户截图反馈：信息架构

[截图 14](../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/source-screenshots/14-ssh-module.png) 的批注原文：“这里的就更加差劲了，请你认真查看，随后进行跟我所对应ISSUE SSH提出的重构调整要求进行重新整理设计”。对照 [SshModule.tsx](../../../../../../../plugins/ssh/src/ui/SshModule.tsx) 可确认的问题：

| 现象 | 代码位置 | 处理 |
| --- | --- | --- |
| 侧栏同时列 4 个视图入口、主机目录和 9 个工具入口，共十几项平铺，没有分组层级 | L480–L582 | 侧栏只保留主机目录（搜索、分组、最近），工具收进设置页或命令面板，按 Termix 的主机侧栏照搬 |
| 同一功能出现两次：“已知主机”在侧栏和主区页签各一个，“全部连接审计”和主区“审计”页签重复 | L551 与 L665，L580 与 L720 | 每个功能只保留一个入口 |
| 视图入口文字居中，其余项左对齐；“连接配置”小标题左侧被裁切；“本机 SSH 认证 / 连接、PTY 与 Exec 独立管理”两行说明夹在列表中间 | L482–L511、L542 | 统一左对齐的导航行，删除夹在列表里的说明文字 |
| 主区再用 6 个页签（连接概览/交互终端/Exec/文件/审计/已知主机）切换，未连接时也全部显示 | L660–L665 | 连接后才出现会话相关页签。终端与文件按规格 §3 放在同一工作区分栏，不再拆成页签 |
| “本地终端”入口 | L575 | 随 02 票移除 |

03 已按上表重排，用户确认的版本与实际待补对照见[原型记录](prototype-review.md)。

## 待实施验证

S0 固定深度、块/缓冲限额、能力字段与错误、基线机器和测量预算。S2 在逐段隔离网络验证四个不同账号及指纹。S4 在真实服务器验证替换、续传、远端监听与拒绝的语义。原型确认、吞吐/延迟、跨平台和真实远端覆盖均保持待验证。[基线票](tasks/01-baseline.md) · [计划](plan.md)
