# 04 公开 Host 的监听、恢复与配置

提交 `5126fdeb28e8ce237a5c763d76d46332766c4a57` 将现有私有入口切到共享 MCP 请求处理器，每代监听拥有独立会话，恢复存储与配额可在同一 Vault 共用。Linux 上用两个真实回环端口核对私有入口、Tool 限制、跨代恢复及独立关闭，三个定向文件共 53 项通过。[MCP 回执与日志](../../../../system/herdr-core/2026-12-05-four-issue-delivery/t2cy/report03.md)

提交 `dc37cbeef466f4cc698bc8cca5364c85d6434283` 从物理 Vault 读写公开配置，串行处理配置、绑定、重新绑定和关闭。四个定向文件共 133 项通过，其中 10 项覆盖真实 socket、占用端口、只读和损坏配置等。独立检出通过 Kernel 包类型检查。两组回执有重叠用例。[配置回执与日志](../../../../system/herdr-core/2026-12-05-four-issue-delivery/t2cz/report04.md) · [Kernel 类型检查](../../../../../temp/dev/2026-12-05-program-issues-21-24-25/runs/tree-dc37cbee-kernel-types.log)

公开协议路由与入口资源完整性检查结果见下文。Web 登录、WS、设置面板及 Engine 启停需对应 Key 服务、P1 确认和 `boot.ts` 的 #25 → #24 → #21 交接。[原票](../tasks/04-public-host-routing.md)

公开协议分发提交 `eaf0812035f15d53d9c8a93cc43e7449b1ec7d6c`。从真实监听取得直连或保留 Host 的代理来源，根据协议分发 MCP、健康/就绪、API、静态资源和 15 个模块。当 Vite index 存在、直接引用的主脚本或 CSS 丢失时，必需模式退出并给出资源错误，可选模式记录失败。文件补回后新代次可启动。四个定向文件 119 项通过，包含 5 项公开协议与 12 项配置用例。测试使用真实 TCP、实际 MCP handler 和保留 Host 的 HTTP 请求。实际 TLS 转发结果见下文，WS 和 Engine 生产装配仍待整合。[协议与资源回执](../../../../system/herdr-core/2026-12-05-four-issue-delivery/t2cz/report05.md)

在独立 Linux 检出 `6a0fd33b3d3dd30a0075b792603d485586d96af0` 从现行 Web 源码构建，再将产物交实际 PublicHostConfigService 和公开 HTTP handler。带私有测试 CA 的 HTTPS 根路径反代保留原 Host，测试客户端逐次验证证书、状态及返回字节。就绪、任务深链、主 JavaScript 和 CSS 均返回 200。另以 Linux Chromium 158.0.8127.18 走本机网卡实际 LAN 地址，`isSecureContext=false`，应用壳挂载且无页面错误。探测用受控 Engine 就绪值；真实 boot、登录业务、H5、第二台终端仍待后续验收。[网络结果](../../../../../temp/dev/2026-12-05-program-issues-21-24-25/runs/tree-6a0fd33b-public-transports.log) · [本地测试脚本](../../../../../temp/dev/2026-12-05-program-issues-21-24-25/runs/public-host-transport.mjs)

公开监听的代次已接真实 WebSessions HTTP，Linux Chromium 经本机实际 LAN 网卡、Node 经验证证书的 HTTPS 反代分别完成同源登录、引导和撤销。同一 Vault 通过两条入口获得相同 Key 的稳定草稿范围。实际桌面设置、真实部署前台生命周期及 WebSocket 仍须后续联验。[会话结果](03-access-keys-and-browser-sessions.md)
