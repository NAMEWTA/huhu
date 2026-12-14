# 04 公开 Host 的监听、恢复与配置

提交 `5126fdeb28e8ce237a5c763d76d46332766c4a57` 将现有私有入口切到共享 MCP 请求处理器，每代监听拥有独立会话，恢复存储与配额可在同一 Vault 共用。Linux 上用两个真实回环端口核对私有入口、Tool 限制、跨代恢复及独立关闭，三个定向文件共 53 项通过。[MCP 回执与日志](../../../../../../tools/herdr-core/2026-12-05-four-issue-delivery/t2cy/report03.md)

提交 `dc37cbeef466f4cc698bc8cca5364c85d6434283` 从物理 Vault 读写公开配置，串行处理配置、绑定、重新绑定和关闭。四个定向文件共 133 项通过，其中 10 项覆盖真实 socket、占用端口、只读和损坏配置等。独立检出通过 Kernel 包类型检查。两组回执有重叠用例。[配置回执与日志](../../../../../../tools/herdr-core/2026-12-05-four-issue-delivery/t2cz/report04.md) · [Kernel 类型检查](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/tree-dc37cbee-kernel-types.log)

公开协议路由与入口资源完整性检查结果见下文。Web 登录、WS、设置面板及 Engine 启停需对应 Key 服务、P1 确认和 `boot.ts` 的 #25 → #24 → #21 交接。[原票](../tasks/04-public-host-routing.md)

公开协议分发提交 `eaf0812035f15d53d9c8a93cc43e7449b1ec7d6c`。从真实监听取得直连或保留 Host 的代理来源，根据协议分发 MCP、健康/就绪、API、静态资源和 15 个模块。当 Vite index 存在、直接引用的主脚本或 CSS 丢失时，必需模式退出并给出资源错误，可选模式记录失败。文件补回后新代次可启动。四个定向文件 119 项通过，包含 5 项公开协议与 12 项配置用例。测试使用真实 TCP、实际 MCP handler 和保留 Host 的 HTTP 请求。实际 TLS 转发结果见下文，WS 和 Engine 生产装配仍待整合。[协议与资源回执](../../../../../../tools/herdr-core/2026-12-05-four-issue-delivery/t2cz/report05.md)

在独立 Linux 检出 `6a0fd33b3d3dd30a0075b792603d485586d96af0` 从现行 Web 源码构建，再将产物交实际 PublicHostConfigService 和公开 HTTP handler。带私有测试 CA 的 HTTPS 根路径反代保留原 Host，测试客户端逐次验证证书、状态及返回字节。就绪、任务深链、主 JavaScript 和 CSS 均返回 200。另以 Linux Chromium 158.0.8127.18 走本机网卡实际 LAN 地址，`isSecureContext=false`，应用壳挂载且无页面错误。探测用受控 Engine 就绪值；真实 boot、登录业务、H5、第二台终端仍待后续验收。[网络结果](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/tree-6a0fd33b-public-transports.log) · [本地测试脚本](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/public-host-transport.mjs)

公开监听的代次已接真实 WebSessions HTTP，Linux Chromium 经本机实际 LAN 网卡、Node 经验证证书的 HTTPS 反代分别完成同源登录、引导和撤销。同一 Vault 通过两条入口获得相同 Key 的稳定草稿范围。实际桌面设置、真实部署前台生命周期及 WebSocket 仍须后续联验。[会话结果](03-access-keys-and-browser-sessions.md)

`8dbebdf9` 将真实 Cookie / Tool 凭据接入现有能力 HTTP，WebSocket 逐会话核对当前权限和日志。CLI 与两套 Kernel 夹具都从生产适配器经过。四个公开 WS 单测覆盖跨会话范围、动态权限与退出；六项真实 CLI 子进程回归复验通过。[接口与运行范围](../../../../../../tools/herdr-core/2026-12-05-four-issue-delivery/t2cx/report10.md) · [公开 WS](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/tree-public-ws-public-workbench.log) · [CLI](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/tree-public-ws-public-engine.log)

SSH 公开桥（`77066d22`）绑定创建普通 Shell 的会话。Homecli 公开桥（`afc5e122`）绑定新建的任务进程与实际终端代次。受控 SSH 的八项集成用例与 Homecli 的两个归属用例通过。在独立 Linux 检出 `29433cdb`，用临时 Vault、真实 `hc 0.1.22` 独占 Core、`cat` PTY 和 Chromium 158，经工作台启动能力并在公开 WebSocket 读取回显。同 Key 第二会话被拒，原会话注销后浏览器连接关闭。此轮使用临时进程 umask 0077。[SSH 交接](../../../../../../tools/herdr-core/2026-12-05-four-issue-delivery/t2cz/report09.md) · [Homecli 交接](../../../../../../tools/herdr-core/2026-12-05-four-issue-delivery/t2cx/report11.md) · [真实 Core 与浏览器](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/tree-homecli-browser-pty-native.log)

**待处理的真实启动失败。** 本机默认 umask 0002。`apps/engine/src/boot.ts` 创建本机运行目录时使用默认模式，实际 Engine 在新 Vault 上产生 0775 目录，随后公开 Host 将其判为 settings-unavailable。此次运行未调整权限。请在原定的共享启动文件交接中让首次创建显式使用 0700，保留对已存在的不安全目录的拒绝。用同一脚本确认默认 umask 时新 Vault 能启动，再运行原有不安全目录用例。生产 `boot.ts` 仍等待 #25、#24 的写者交接。[真实 Engine 失败](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/tree-real-boot-runtime-mode.log) · [重跑脚本](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/boot-runtime-permissions.mjs) · [现有权限覆盖](../../../../../../../../packages/kernel/test/public-host-config.test.ts)

## 公开监听组合与实际 Host 设置页

`677b2477` 提供 Engine 持有的公开监听组合，`938538f0ffc1050192659ae4131c0e005f84375a` 接入共享设置页和 Key 管理。Linux Chromium 在独立 Web 构建上核实监听字段只读、新 Key 只显示一次、另一个浏览器登录后列表中的使用会话数变为 1，撤销对话框显示该数并结束正确会话。真实公开 HTTP 请求另验证了 Tool 对管理入口的拒绝和重绑后的原会话失效。此处使用生产监听类与临时 Vault。统一 boot、私有附接和服务包整体验收待后续交接。 [监听用例](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/host-settings-kernel-view.log) · [实际设置画面](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/public-access-host-linux.png) · [浏览器结果](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/public-access-ui-source.log)

## 12 月 10 日接续

`ca137f92` 提供 Host 设置及前台服务的独立旅程，直接使用生产入口。04/05 共五个定向文件 33 项通过，公开 Host、私有/公开 MCP 注册表及生产停机的桌面 E2E 仍待正式接线。[实际调用方与用例](../../../../../../tools/herdr-core/2026-12-10-seven-change-release/t2dj/report03.md)

## 12 月 10 日集成实测

`f55e02d1b` 将 Engine 的两个监听器接到同一资料库。新建实例的本机运行目录权限、MCP 返回的三元组、公开反代高级设置均已修复并复验。[无桌面 CLI 与公开路由 4/4](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/public-host-schema.log)。
