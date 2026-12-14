# 10 清理旧入口，在同一候选版本完成端到端验收

**交付**　Lead 能从桌面、干净 Linux 运行包各走完整条用户旅程，把 43 项的实际结果、发行物及环境限制关联到同一候选提交。[完整 A01–F07 验收判据](../spec.md#acceptance) · [逐项实施/验证归属](../plan.md#coverage)

## 直接依赖

- [06 服务凭据与发行](06-server-credentials-and-linux-release.md) 提供可安装的独立运行包和部署/恢复步骤。
- [08 浏览器文件与预览](08-browser-file-transfer-and-preview.md) 提供真实二进制通道、数据包、隔离预览与邮箱回调。
- [09 深链和 H5](09-deep-links-and-h5.md) 提供全模块壳、导航、移动终端和已确认的 P2 范围。三条上游链应含 01–07 实际交付，P1/P2 的确认与版本可回读。

- 最终取证还须接收 [#24 09](../../feature_2026-12-05-issue-24-automations-refactor/tasks/09-registration-scale-e2e.md) 的合入提交，包含 #24 08 的正式工作台、09 的注册/恢复/规模夹具与综合 spec，以及上游 #25 07 的回归断言。Lead 核对这些产物及本票 06/08/09 都在同一候选 SHA 后冻结版本。#24 09 留给 Web Key/公开 MCP 的组合断言在此 SHA 补齐。可先准备环境和脚本。

- [#27 06](../../feature_2026-12-05-issue-27-task-tree-and-detail/tasks/06-integrated-acceptance.md) 提供父分类聚合、颜色、直接编辑及窄屏返回证据。同一候选补齐批次第七条任务、来源计划与 Web 会话组合旅程。

## 版本、清理与外部前提

以包含 #25、#24、#27 和 #21 交接产物的单一 SHA 为候选。确认插件选择、`plugin-disabled`、停止/恢复、`ensureBuiltin`、唯一 `stablePrincipal`、registry 登记与退出顺序贯通。保全 #25 新增的 Web 首屏断言。复核旧 `apps/desktop/src/web`、`out/web`、`build:web`、`#invite=`、`WebInvitations`、`web.invitations.*`、`gateway.tokens.*`、旧 Key 读取/测试和重复配置/样式/文案均已随对应切片替换。搜生产、构建、部署文档、能力描述和测试引用，保全历史 Issue 快照、用户文件及其他 Change。更新实际架构/接口资料、发布说明及 `docs/upstream/ledger.md` 的固定版本来源。Magpie 若确需复制，先拉取核验固定提交。[D10](../decisions.md#d10) · [D11](../decisions.md#d11)

## 六组整合旅程

| 矩阵 | 由 Lead 在同一候选上的操作与证据 |
| --- | --- |
| A01–A07 | 桌面打开 Vault、LAN 开关、创建 Key，在另一台电脑和手机双向读写。桌面 attach resident 验单写者和调度次数。干净 Linux amd64 按包、Compose 和 systemd 逐一启动，观测 PID/ready、端口冲突/缺资源/只读失败、SIGTERM 与重启。关所有浏览器仍有调度，退出 temporary 才停止其 LAN。 |
| B01–B09 | 同一 Key 两浏览器和不同 Key 第三浏览器，链接/键入、检查 URL/持久存储和脱敏日志，注销/到期/撤销时观测 HTTP、WS、附件与后台作业。损坏凭据保留原件。重启以同 Key 查同意图并处理跨版本草稿，其他 Key 不可读。知识事件/下载与 HTTP 同授权。验证公开 control 隔离。 |
| C01–C07 | 在已启用的 mcp 插件与监听上，以真实 SDK 1.32.2/协商协议完成工具发现、允许/拒绝调用、任务扫描、取消/恢复。关闭公开 registry 后复查原私有任务。直接 LAN 与保留 Host 的 HTTPS 反代分别验证 Origin、Web/API/MCP 错误、升级、流和文件。远程 CLI 检查 Bearer/重定向与本机凭据隔离。再切插件和工具开关。 |
| D01–D06 | 独立 Web 和桌面包打开同一工作台与资源。在另一设备访问真实 LAN IP，记录 `isSecureContext=false` 及无安全来源例外参数。走 Notes 中文及附件、Tasks、Safe、Ledger、SSH、手动复制/下载、各模块深链与重登/草稿冲突。 |
| E01–E07 | 手机上选文件、发邮件附件、SSH 分块上传。无 FilePicker 实际下载 >32 MiB 样本，核对长度、hash 和页内存。逐个走两种数据包去向、失败/取消、知识拒绝、HTML 沙箱、PDF 等离线资源和 OAuth。无钥匙串验证 server 凭据及异常保全。显式启用涉及插件，从 UI 走代表性读写并记录真实执行 Host。 |
| F01–F07 | Android Chrome、iPhone Safari 真机竖/横屏、键盘/选区/暗色、终端粘贴和控制键、后台/锁屏/换网恢复。固定设备、网络、Vault 样本/文件哈希，量启动、列表/编辑、事件恢复、上传下载的耗时、字节与内存。记录样本数量/条件，不外推收益。核对桌面三平台 CI 安装包、server/web 运行包及安装手册，完成旧入口反查。 |

## 运行职责与完成条件

- 实施者补齐定向单测和 Playwright 场景，每次仅跑一个受影响的单测文件。E2E、截图、全仓检查、构建、打包、安装检查均由 Lead。已有入口含 `tests/e2e/workflows/web-terminal-widgets.spec.ts`、`external-task-web.spec.ts`、`playwright.packaged.config.ts`，新场景与用例名见各票。
- Lead 先验 Linux 与确认原型同状态/主题/视口视觉对照，再验 Android/iPhone 的实际输入、传输、后台恢复。真实账号授权、反代、真机、不同平台和 arm64 环境分别记。对于每项留候选 SHA、样本、条件、动作、观察与原件位置。失败/未运行写明缺口，不计入通过。
- 最终回收空闲 worker，在一个验收 worktree 串行运行所需套件，各套在同一候选集中一次。Vitest ≤3 workers，Playwright 1。全仓类型检查逐包串行。按根资源门槛启动/监控。检查三平台安装包 Windows x64、macOS Apple Silicon、Linux x64 及独立 Linux amd64/Web 产物，并记录 CI job、校验值和已实装平台。
- 两条整体验收旅程、43 项判据和交付物都具备可复查结果后才能写 Change 的正式整体验收。实施产生实证时才写对应同名报告。未运行的必验项保持待验。本轮产出为文档。[根项目指令](../../../../../../../../AGENTS.md) · [验证安排](../plan.md#verification)
