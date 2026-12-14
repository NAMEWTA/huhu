# Issue #21 实施计划

**已签原型**　`9ea7d6ddbf62`，2026-12-06 用户确认。[原型入口](prototype/index.html) · [签收范围](prototype-review.md#用户确认)

**交付点**　桌面开启 LAN 与 Linux 独立前台服务都能让手机、电脑和外部工具使用同一 Vault。最终交付包含三平台桌面安装包、Linux amd64 服务包、Web assets 和可实走的部署/恢复说明。43 项是冻结候选的终验矩阵，已完成与待补的分票证据见下方接续记录。[来源](source/issue-21.md) · [行为规格](spec.md) · [架构](design.md) · [决定](decisions.md) · [基线调查](research.md) · [复用台账](reuse.md)

**2026-12-07 接续。** 01/02 已验收，07 代码已入待补端到端证据，03–06、08–09 部分实现，10 待开工。按 #24 07 的 boot.ts 及 #27 05 的内联详情分头接线。09 的导航及窄屏返回供 UI03、05、06、07 采用，10 与七项在同一候选验收。[01 证据](evidences/01-shared-principal-and-contracts.md) · [批次现状](../process_2026-12-05-program-issues-21-24-25/handoff.md)

## 票据与直接依赖

原始规划基线为 `main@b391f0a6`。每行对应一张票，数字依赖指向同表的票号。以票内指定的实际产物解除依赖。原型确认只约束对应的界面，单机资源由 Lead 统一安排。

| 票据与唯一主责 | 交付给调用者的结果 | 直接依赖与所需产物 |
| --- | --- | --- |
| [01 共享主体与契约](tasks/01-shared-principal-and-contracts.md) | 稳定主体函数/向量、配置/bootstrap 与 15 模块登记契约 | 无，可先于 #24 合入 |
| [02 独立 Web 装配](tasks/02-standalone-web-assembly.md) | 两宿主共用 App、Web dist 及桌面资源定位 | 已完成。Lead 按原票接 `0cd957c9` 的首屏过滤，在 `85858721` 验过两个宿主及 Linux 包内资源 |
| [03 Key 与浏览器会话](tasks/03-access-keys-and-browser-sessions.md) | 登录、注销、撤销、稳定回执与草稿恢复 | 01 主体/用途和 02 BrowserRoot，Dispatcher 接 `#24 02`，`web-share.spec.ts` 改名接 `#25 07` 交接 |
| [04 同端口公开 Host](tasks/04-public-host-routing.md) | 同一配置、桌面设置及 HTTP/WS/MCP 生命周期 | 03 Key/Session 真源与实际认证主体；`boot.ts` 接线接 `#25 04` 与 `#24 07` 交接 |
| [05 前台服务与本机控制](tasks/05-headless-cli-and-control.md) | 一份前台 Engine、受限管理 CLI、公开工具 CLI | 04 配置写者、required 启动和公开协议 |
| [06 Linux 凭据与发行](tasks/06-server-credentials-and-linux-release.md) | 可安装的服务包、显式凭据初始化及运维说明 | 05 前台 runner、本机管理与包入口 |
| [07 普通 LAN 浏览器能力](tasks/07-http-lan-browser-capabilities.md) | 一次切换 endpoint 消费者、UUID/剪贴板和宿主分支 | 04 实际 LAN 与最终 Host/Key 面板 |
| [08 浏览器文件与预览](tasks/08-browser-file-transfer-and-preview.md) | 会话授权流、数据包双向、隔离 HTML、邮箱回调 | 04 专用路由与授权，07 宿主/设备能力，数据包接 `#24 02` 排除规则 |
| [09 深链与手机工作台](tasks/09-deep-links-and-h5.md) | 全模块历史/回退及真机 H5、终端控制条 | 03 冻结与回执，04 SPA 与 WS，07 终端/宿主能力；Tasks 返回接 [#27 05](../feature_2026-12-05-issue-27-task-tree-and-detail/tasks/05-inline-detail.md) 的详情草稿交接 |
| [10 整合、清理与验收](tasks/10-integration-cleanup-and-acceptance.md) | 同候选矩阵、平台制品、文档与清理结果 | 06 服务包，08 文件/回调，09 H5 用户旅程。最终冻结还接 #24 09 的合入产物，包含 #24 08 与 #25 07，并接 [#27 06](../feature_2026-12-05-issue-27-task-tree-and-detail/tasks/06-integrated-acceptance.md) 的跨端 Tasks 证据 |

```mermaid
flowchart LR
  T01["01"] --> T03["03"]
  T02["02"] --> T03
  T03 --> T04["04"]
  T04 --> T05["05"]
  T04 --> T07["07"]
  T05 --> T06["06"]
  T04 --> T08["08"]
  T07 --> T08
  T03 --> T09["09"]
  T04 --> T09
  T07 --> T09
  T06 --> T10["10"]
  T08 --> T10
  T09 --> T10
```

首屏过滤与独立 Web 装配已有提交。当前可清 03 旧入口，待 #24 07 的交接 SHA 终接 boot.ts，再验证 04–08 已进入的代码。09 已有纯 URL 解析，接 #27 05 后补导航与实际 H5。资源、共享文件及发布范围按[七项编排](../process_2026-12-05-program-issues-21-24-25/program.md)执行。

## 写入边界和批次衔接

| 共享处 | 唯一写者与交接条件 |
| --- | --- |
| `@huhu/contracts` 与计划意图 | 01 提供 `stablePrincipal`，#24 的 `TaskScanOccurrences/PlanService/Occurrence` 直接消费。#21 在 03 改 Dispatcher，04 接实际 registry。推荐先落 01，再按 #25 → #24 → #21 整合。若 #24 已交非 Web 分支，Lead 将同一代码位置交 01 补完，保留既有测试。 |
| `apps/engine/src/boot.ts` | 严格按 `#25`（02→03→04，内置偏好/激活与外部协调）→ `#24`（02/03→04→05/06→07，内置/获准外部动作注册与 `ensureBuiltin`）→ `#21`（04→05→06，公开监听、`McpRegistries`、启动选项与凭据根）交接唯一写者。04 落地 `boot.ts` 须取得 `#25 04` 与 `#24 07` 交接提交。 |
| 插件和计划状态 | #25 已确认十一项默认矩阵。tasks、notes、automations 默认开启，inbox、ledger、mail、safe、homecli、ssh、versioning、mcp 默认关闭。只消费 `plugins.list` 的 `desiredEnabled/selectionSource/runtimeState/reasonCode`、Dispatcher 拒绝与工具开放。#24 保有 `blocked / plugin-disabled` 的计划与用户参数。#25 负责原子写/只读保护，#24 负责替换旧读取与 Notes 调用 `ensureBuiltin`。#21 不引入另一套默认/授权表。 |
| 工作台与 E2E 入口 | 基础 `packages/workbench/src/contributions.ts` 留在 `@huhu/workbench` 原包。#25 03 完成首屏隐藏与 `PluginFilter` 改动后，02 仅将 `WorkbenchApp`、`PluginFilter` 与 `appearance.bindVault` 搬入 `packages/workbench-app`。03 在 `#25 07` 合入 P40 用例后独占 `web-share.spec.ts → web-host.spec.ts` 改名，保全 #25 及已有断言。其他票的新增场景另用独立 spec，10 核对完整性。 |
| 公开接点 | 03 拥有 Session、Key 和草稿逻辑。04 在它之上拥有唯一 Host 配置服务、外层 handler、MCP 聚合与设置页。05 拥有本机 control/远程 CLI。08 向 04 的专用路径接传输、预览与 OAuth，09 接登记路径的 SPA 回退。回调精确匹配先于 Mail 深链。 |
| UI/包文件 | 02 持包移动、Vite helper 与桌面/Web 资源定位。05 持 runner/CLI。06 接 `init-credentials`、server 私有路径及运行包/部署文档。07 独占全仓 endpoint/UUID/剪贴板替换。08 拥有文件/数据包/OAuth 组件，09 拥有 H5 壳/终端。各自组件在共同调用处由 Lead 串行接线，10 汇总 release/旧引用。 |

跨 Change 的原始决定及默认开关由各自所有者维护。[#25 决定](../feature_2026-12-05-issue-25-plugin-default-enabled/decisions.md) · [#24 决定](../feature_2026-12-05-issue-24-automations-refactor/decisions.md) · [本 Change 接口](decisions.md#d11)

## 原型、默认值与上游前提

- **P1 访问与 Host**　本轮已交付可操作候选，覆盖 03 的登录、错误/限流、草稿冻结/恢复、注销保留/导出/清除，以及 04 的 Host/Key 设置、一次性明文、撤销及公开 MCP 地址，上述可见状态按已签 P1 实施。
- **P2 手机 H5**　同一候选的 P2 覆盖 08 的数据包去向、Web OAuth 提示和 09 的主从/返回、抽屉、Notes 小屏、触摸等价、SSH/Homecli 控制条与软键盘。P1/P2 已分别签收，后续改变相应可见行为时核对受影响的版本。Lead 以相同状态/主题/视口在 Linux 并排视觉核对，另做 Android/iPhone 真机实走。
- 所有相关前端票实施前执行 `zh-modern-web-guidance` 的 search 与 retrieve，桌面按捆绑 Chromium，Web 按 Baseline Widely available/目标真机。01、后端、CLI、凭据、部署和纯装配不受原型阻塞。D02、D05、D07 已确认，Android/iPhone 真机覆盖依批次 G05 收口。Magpie `a8371c0b` 的七个文件和 DeepSeek Harness `841f76d3` 的九个路径均已有固定版本核验。[D09](decisions.md#d09) · [D10](decisions.md#d10)

<a id="coverage"></a>

## 从原 Issue 反查 43 项规格

每一行链接到规格中的原判据。「实施票」列给出实现及必要前置。「Lead 验证入口」列为 10 在同一候选版本负责的观察。开发期定向用例与拟新增 spec 名在各票内。A/B/C/D/E/F 各为 7/9/7/6/7/7 条。[原始矩阵](source/issue-21.md#12-验收矩阵)

| Issue §12 | 实施票 | Lead 验证入口 |
| --- | --- | --- |
| [A01](spec.md#a01) | 02、03、04 | 桌面与另一台电脑及手机连实际 LAN IP，跨端双向写同一 Vault。 |
| [A02](spec.md#a02) | 02、03、05、06 | 无图形栈 Linux amd64 从发行包首启、本机建 Key，逐个打开已启用模块。 |
| [A03](spec.md#a03) | 04、08 | 同一个公开 origin 上核对 Web、Capability、事件/终端 WS、附件与 MCP。 |
| [A04](spec.md#a04) | 04、05 | 先运行 resident 再 attach 桌面，核对插件、计划、listen 数与第二写者拒绝。 |
| [A05](spec.md#a05) | 04、05、06 | 逐项触发占端口、缺资源、不可写，查 ready、退出码及锁/socket/端口释放。 |
| [A06](spec.md#a06) | 04、06 | 关闭全部浏览器仍观测到常驻计划运行，退出桌面托管实例后 LAN 停止。 |
| [A07](spec.md#a07) | 05、06 | 实跑 Compose 与 systemd，核对主 PID、SIGTERM、重启、配置与 amd64 架构。 |
| [B01](spec.md#b01) | 03、04、05 | 验证链接、输入框、地址栏、存储与日志，CLI/UI 明文只返回一次。 |
| [B02](spec.md#b02) | 03、04 | Web/Tool、cookie、本机和任务凭据走各端点验证用途隔离。 |
| [B03](spec.md#b03) | 03、04、08 | 两个 Key 三个会话，逐一注销/到期/撤销，观察活动 HTTP、WS、附件和旁路会话。 |
| [B04](spec.md#b04) | 01、03 | 重启后旧 cookie 失效，同 Key 能查原操作，另一 Key 查不到。 |
| [B05](spec.md#b05) | 01、03（接 #24） | 丢写响应后重登，核对任务/派发恰一次。不确定的发信/SSH 显示结果未知。 |
| [B06](spec.md#b06) | 03、04、08、09 | 同一 Key 两会话分别持有 journal、上传和终端。断开一个仍保全另一个及后台作业。 |
| [B07](spec.md#b07) | 01、03、04、08 | 同一主体的知识 HTTP、WS 和下载做相同资源授权，改变授权后再读。 |
| [B08](spec.md#b08) | 03、04、05 | 公开端口请求 control/attach/stop 被拒。Tool 调用 `access.keys.{list,create,revoke}` 全部被拒。 |
| [B09](spec.md#b09) | 03、05 | 错/过期 Key、限流、上限和坏凭据文件分别给可观察错误，比较原件内容。 |
| [C01](spec.md#c01) | 04（接 #24/#25） | 真实 SDK 记录协议，完成 list、允许/禁用工具、取消/断线和一次获授权任务扫描。 |
| [C02](spec.md#c02) | 04 | 通过两入口建立独立 registry，关公开 Host 后查询存活主体和私有任务通道。 |
| [C03](spec.md#c03) | 04、08、09 | 检查未知 API、关闭/错误 MCP、精准回调路径、缺资源及已登记模块不同响应。 |
| [C04](spec.md#c04) | 03、04 | 直连/反代分别验 Host、Origin、转发头、凭据歧义及合法无 Origin 工具。 |
| [C05](spec.md#c05) | 04、06、08、09 | HTTPS 根反代实际走登录、深链刷新、终端、MCP 流与上传下载，检查 Secure cookie。 |
| [C06](spec.md#c06) | 05 | 用公开 --engine 发现/调用/查回执，禁用工具失败。接收端确认无 cliToken 和跨源跳转。 |
| [C07](spec.md#c07) | 02、04（接 #25/#24） | 变更插件、工具开放和 MCP 监听，核对 UI/HTTP/MCP 发现、即时拒绝和计划状态。 |
| [D01](spec.md#d01) | 02 | 分别独立构建 Web 与桌面，检查实际 UI/静态资源、插件可见性和无环导入。 |
| [D02](spec.md#d02) | 03、07、08 | 真实非安全 LAN 记录 isSecureContext，实际登录、Notes 中文与附件、Tasks 读写。 |
| [D03](spec.md#d03) | 07 | 在同一 LAN 走 Safe 服务端解锁/显示、Ledger 固定收支与 SSH 高亮 UUID。 |
| [D04](spec.md#d04) | 07、08 | 剪贴板与 FilePicker 缺失或拒绝时，实际手动复制与浏览器下载，核对成功/取消反馈。 |
| [D05](spec.md#d05) | 01、03、04、09 | 15 个模块入口逐一直接打开、刷新与前进后退，中文路径及重新登录回原目标。 |
| [D06](spec.md#d06) | 03、09 | 弱网、撤销、重启和多 Key 情形，核对冻结、版本冲突、显式恢复与隔离。 |
| [E01](spec.md#e01) | 08 | 手机选择照片/文件，完成 Notes/Mail/SSH 上传并核对模块限制、版本、hash。 |
| [E02](spec.md#e02) | 08 | 实际下载大于 32 MiB 的文件并量页面内存，服务端/本机数据包导入和导出分别实走。 |
| [E03](spec.md#e03) | 03、08 | 取消、过期、跨会话、磁盘满、撤权/断流、未授权路径均不发布空文件或成功回执。 |
| [E04](spec.md#e04) | 02、08 | Web/直接打开的 HTML 沙箱及相对授权资源，同时实载 PDF/CMap/标准字体/WASM/emoji。 |
| [E05](spec.md#e05) | 07、08、09 | 显式启用相关插件，在各模块走代表性读写，核对桌面专用限制及 Web 对应操作。 |
| [E06](spec.md#e06) | 06 | 无 Secret Service 服务包保存/重用模块凭据，错误根、权限和解密失败均保全密文。 |
| [E07](spec.md#e07) | 07、09 | 从手机发起 Agent/SSH/邮件操作，检查显示的执行 Host/目标与实际处理端。 |
| [F01](spec.md#f01) | 09 | Android Chrome、iPhone Safari 真机在 360–430px 竖屏和横屏导航、返回并查溢出。 |
| [F02](spec.md#f02) | 09 | 两台真机测试中文输入、软键盘、选区、确认、缩放、暗色、安全区、触摸等价操作。 |
| [F03](spec.md#f03) | 07、09 | 两类终端真机输入、粘贴、Ctrl/Esc/Tab/方向、resize、断线重连，核对原会话。 |
| [F04](spec.md#f04) | 03、09 | 锁屏、后台及换网后补取数据/查回执，记录未确认写入的处理。 |
| [F05](spec.md#f05) | 08、09、10 | 固定设备/浏览器/样本与网络，量启动、列表/编辑、事件重连、上传下载时间和资源。 |
| [F06](spec.md#f06) | 02、06、10 | 核对 CI 三平台安装包与 server/web 发行包、校验值、说明和实际安装环境。 |
| [F07](spec.md#f07) | 02、03、07、10 | 查现行调用、产物、样式、测试与文档，确认旧入口和临时邀请随替换清除。 |

<a id="verification"></a>

## 整合执行与证据

1. **开发期间。** 每个实施者只运行受影响的一份定向单测（仓库根 `pnpm exec vitest run <文件>`，每次一个文件），编写 Playwright spec 并提交路径/用例名。Lead 以 `pnpm e2e <spec 路径> -g '<用例名>'` 安排定向 E2E。Linux/浏览器/桌面应用实走、截图、构建、安装包检查、全仓类型/lint/knip 均由 Lead 负责。旧接口在同一整合批次移除，批次中间结果不作发布候选。
2. **资源。** Lead 按实际机器/父 cgroup 可用量控制全项目最多 4 棵 worktree、7 个 CLI 会话、同机同刻 1 项验证或重负载。启动会话、worktree 或定向单测至少 12 GiB，E2E、服务、构建/打包、批量安装或全仓检查至少 20 GiB。相关卷至少剩余 40 GiB，使用率 ≤85%，inode ≤90%。降至 6 GiB 以下、出现 OOM 或磁盘跌破门槛时停止本任务高负载进程，保全日志。最终验收前回收空闲 worker，串行逐包 typecheck，Vitest ≤3 workers，Playwright 1 worker。完整套件仅在同一整合候选各集中跑一次。[本机规则](../../../../../../../AGENTS.md) · [环境记录](../../../../context/environment.md)
3. **验实际入口。** 在干净 amd64 Linux 上从发行制品运行，另从桌面开启 LAN。外部浏览器/手机、Tool Key SDK 与 CLI 使用同一公开端口。普通 LAN 必须是实际 IP、`isSecureContext=false`，HTTPS 实跑根反代。Android Chrome/iPhone Safari 记录系统/浏览器、设备、方向、软键盘等条件。记录 P1/P2 的原型指纹、同视口实际界面与操作结果。性能记录固定输入与采样方法，上传下载记录长度/hash、耗时/内存。
4. **交付。** 记录代码/制品 SHA、所测 SDK/协议/客户端、CI jobs 与三平台安装包，同版 server/web 和部署命令实际执行结果。明确每个平台是 CI 产物、已安装、真机还是未验证。服务器新增架构、外部授权或真机若未取得，单列未运行与原因。所有 43 项均有实施与验证归属，实施通过率取决于实际证据。开发原件存 `temp/dev/<change-id>/`，首次取得结果时才写同名正式报告，整体验收后才写根验收结论。
