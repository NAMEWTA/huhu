# #21 04 Homecli 工作台终端的会话归属

接上票 `8dbebdf9e09c35617f36b5351f7f8dcdb9916027` 的公开 WS 接口、`6d29cf13` 的 WebSessionGeneration.principal。补[原票](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-21-web-h5-unified-host/tasks/04-public-host-routing.md)实际终端的所有者证明。沿 Homecli 的真实工作台启动/工作区启动等已有业务检查，只有由当前认证 Web 会话合法创建的业务终端，才能提供对应会话的 caller/subject、当前具体终端与活跃 session signal 的归属证明。防止把列表发现、别人启动的同一 requestId 的复用结果、session recover 或原始 Core terminal id 当作所有权。会话注销只撤回它的公开附着资格，保全现有受管工作进程和桌面工作流。若某条入口本已明确由桌面独占，保留实际限制。不得添加任何通用执行入口。

唯一写者为 plugins/homecli 的相关 engine 与定向用例。给出可供 boot 注入的真实 PublicTerminalAccess，采用既有依赖/服务注册，Boot、Kernel、其他插件与 UI 不在本次写入。请在受控的本机记录或现有测试核心上验证从正常工作台能力取得的真实 session、当前会话认可、同 Key 的另一会话拒绝、注销清退、既有私有工作台仍能使用。每次仅一份定向单测，用既有 runs/unit-one。回执标实际核心与受控夹具的边界，列具体接线、产出和未运行项。不要再派发。
