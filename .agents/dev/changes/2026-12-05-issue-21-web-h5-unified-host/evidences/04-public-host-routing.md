# 04 公开 Host 的监听、恢复与配置

提交 `5126fdeb28e8ce237a5c763d76d46332766c4a57` 将现有私有入口切到共享 MCP 请求处理器，每代监听拥有独立会话，恢复存储与配额可在同一 Vault 共用。Linux 上用两个真实回环端口核对私有入口、Tool 限制、跨代恢复及独立关闭，三个定向文件共 53 项通过。[MCP 回执与日志](../../../../system/herdr-core/2026-12-05-four-issue-delivery/t2cy/report03.md)

提交 `dc37cbeef466f4cc698bc8cca5364c85d6434283` 从物理 Vault 读写公开配置，串行处理配置、绑定、重新绑定和关闭。四个定向文件共 133 项通过，其中 10 项覆盖真实 socket、占用端口、只读和损坏配置等。独立检出通过 Kernel 包类型检查。两组回执有重叠用例。[配置回执与日志](../../../../system/herdr-core/2026-12-05-four-issue-delivery/t2cz/report04.md) · [Kernel 类型检查](../../../../../temp/dev/2026-12-05-program-issues-21-24-25/runs/tree-dc37cbee-kernel-types.log)

公开协议路由与真实入口资源完整性检查在实施中。Web 登录、WS、设置面板及 Engine 启停需对应 Key 服务、P1 确认和 `boot.ts` 的 #25 → #24 → #21 交接。[原票](../tasks/04-public-host-routing.md)

公开协议分发提交 `eaf0812035f15d53d9c8a93cc43e7449b1ec7d6c`。从真实监听取得直连或保留 Host 的代理来源，根据协议分发 MCP、健康/就绪、API、静态资源和 15 个模块。当 Vite index 存在、直接引用的主脚本或 CSS 丢失时，必需模式退出并给出资源错误，可选模式记录失败。文件补回后新代次可启动。四个定向文件 119 项通过，包含 5 项公开协议与 12 项配置用例。测试使用真实 TCP、实际 MCP handler 和保留 Host 的 HTTP 请求。TLS、WS 和 Engine 生产装配仍待整合。[协议与资源回执](../../../../system/herdr-core/2026-12-05-four-issue-delivery/t2cz/report05.md)
