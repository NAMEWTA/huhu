# 需求简报：Issue #21 Web / 手机 H5 统一 Host

> 本简报由 dev-intake 模板整理。原文见 [source/issue-21.md](source/issue-21.md)；代码事实见 [research.md](research.md)；复用依据见 [reuse.md](reuse.md)。现行行为契约见[正式规格](spec.md)。

## 用户目标

- 谁：Huhu 桌面用户（需要在手机和其他电脑上访问同一 Vault）、Linux 服务部署者（无桌面环境），以及通过 MCP 或 CLI 调用工作台的外部 Agent。
- 问题：目前工作台只能在 Electron 桌面窗口内使用；局域网其他设备与手机无法访问；Linux 无法运行完整工作台；MCP 只能在本机回环地址使用。
- 期望的可观察结果：同一个 Engine 对外提供一个地址与端口，承载 Web 工作台、手机 H5、Capability HTTP、工作台 WebSocket、附件传输和 /mcp；访问使用简单的访问 Key，不引入账号系统。
- 交付位置：Windows、macOS、Linux 桌面开启局域网访问；Linux 服务（前台 resident，附 Docker/systemd 示例）。

## 来源与已有决定

| 来源 | 版本 / 时间 | 相关事实或用户决定 |
| --- | --- | --- |
| [source/issue-21.md](source/issue-21.md)，原生 JSON 见 [source/issue-21.json](source/issue-21.json) | Issue 正文按 2026-12-03 用户最新决定整体重写（§0） | 唯一目标：把桌面后端扩展为可独立部署、供电脑与手机浏览器使用的同一 Host；移出 Capacitor、原生工程、手机本地 Vault、离线副本、双向文件同步、CouchDB、跨设备自动化归属、移动端领域运行时。 |
| 项目规则 AGENTS.md「未发布阶段：不做任何兼容」 | 当前 | 直接替换旧实现，被替代的代码同批删除，不保留旧格式读取、双写或过渡开关。 |
| 项目规则 AGENTS.md「复制复刻不受许可证限制」 | 2026-11-30 用户决定 | 可以直接复制 DeepSeek Harness 与 Magpie 的实现，但落地要符合 Huhu 命名与规范，并记录固定提交 URL。 |
| 项目规则 AGENTS.md「Electron 与 Web 前端」 | 当前 | 前端改动先执行 zh-modern-web-guidance；Electron 与 Web 分别按各自运行环境验证；渲染进程通过 window.huhuHost 访问桌面能力。 |

相关文档见[决策记录](decisions.md)、[架构设计](design.md)与[实施计划](plan.md)。
决策依据（已有时）：Issue §5（Key 与会话）与 §0（移出本期）已写明主要选择；§8.4 与 §8.5 是浏览器能力与文件传输的既定方向。

## 当前事实

- 公开入口未变：没有公开 Host 配置，没有 /readyz；Web 会话在内存中且无过期时间；GatewayTokens 没有用途字段。（research.md §2.3）
- Web 入口是 apps/desktop/src/web/main.tsx，复用桌面的 WorkbenchApp；不存在 apps/web 或 packages/workbench-app。（research.md §3.3）
- 深链只支持 /tasks 与 /notes，服务端 SPA 回退也只覆盖这两个模块。（research.md §3.6）
- Web 中 endpoint 不含 token，因此大量 `!!endpoint.token` 桌面判断在 Web 中为假，包括网关的 Web 分享面板、Mail 附件与复制、MCP 授权与知识代理。（research.md §3.4）
- Issue §8.4 的清单基本准确，但漏列 WebSharePanel、CliSection、ReviewDiff、homecli 的 WorkspaceDirectory 与 ScopedTerminal 等。（research.md §3.4）
- HTML 预览依赖 huhu-preview:// 协议，Web CSP 的 frame-src 只允许该协议。（research.md §3.5）
- 基线之后的 T3 设计系统已提供窄屏抽屉、控件工具条、密度与 DataTable，应复用。（research.md §2.2）

## 范围与非目标

范围（来自 Issue，实施时以规格为准）：

1. 公开 Host：同一 Engine 的对外地址承载 Web、API、WS、附件与 /mcp；局域网开关、publicOrigin、Linux 前台 resident 与部署示例。
2. 独立 Web 装配：抽出薄装配包，桌面与 Web 共用 WorkbenchApp，并迁移共用的构建规则与静态资源。
3. 访问 Key：Web Key 与 Tool Key 分用途，持久化、可撤销；Web 会话使用 HttpOnly cookie，有有界有效期。
4. H5：手机布局、抽屉、深链映射、服务端 SPA 回退同步注册；触摸等价操作。
5. 浏览器能力：补齐 §8.4 的非安全上下文降级，并覆盖 §8.5 的文件上传、下载与 HTML 预览。
6. Linux 服务凭据宿主，以及部署文档与备份说明。

非目标：Capacitor 与原生工程；手机本地 Vault；离线副本与双向同步；CouchDB 或 LiveSync；跨设备自动化归属协议；多用户账号、角色、OAuth 登录中心；升级 MCP 规范版本；为此做的 kernel 与 vault 大拆分。

兼容性与交付环境：

- 按未发布阶段规则，旧的临时邀请命名、文案与配置直接替换，不加读取兼容层；需要重建 Key 的开发配置由用户明确重建。
- 首版必验环境为 Linux amd64；Windows 与 macOS 桌面的 LAN 行为需 CI 与实机补充。arm64 只有验证后才能标注支持。
- 验证范围放宽不等于交付范围放宽：发布仍须通过 CI 产出 Windows x64、macOS Apple Silicon 与 Linux x64 三个平台安装包。

## 成功条件

- 以 Issue §0「必须交付」与 §12 验收矩阵 A–F 为准；进入规格时由 dev-spec 写入同一 Change 的 spec.md，并把可观察行为列为验收用例。
- 典型可观察结果（来自 Issue §5.2 与 §9.3）：局域网手机打开访问链接后进入同一 Vault；Linux 无桌面环境完成 Web 工作台操作；MCP 客户端用 Bearer Tool Key 完成 tools/list 与一次有权限的工具调用；刷新 notes 与 tasks 深链保持原位置；会话到期或撤销后显示输入页且草稿受保护。

## 待决问题

1. 访问链接的参数名：Issue §5.2 写作 `#key=`，HEAD 实现为 `#invite=`。按未发布规则应一次切换到位，需确认采用 `#key=`。（影响 §5.2 与 web-host.ts 的改动范围）
2. 深链范围：Issue §8.2 要求所有已装配模块有 URL 映射，是否在本期全部覆盖，还是先覆盖 tasks、notes 与 homecli。（影响 §8.2 与服务端回退表）
3. Web 中 Mail OAuth 的回调方案：服务器侧回调、部署方配置公开回调地址，或本期不支持。这是产品与部署取舍，建议交 dev-grill。（阻塞 §8.5 的 Mail 部分）
4. Web 中 HTML 预览的隔离方式：独立源、子域或禁用。属于安全与技术选型，需在规格中确定。（阻塞 §8.5 的预览部分）
5. 服务宿主根密钥的位置、权限与丢失后的恢复方式。Issue §9.2 与 §9.3 只写了原则，需要明确。（阻塞 §9.2）
6. 桌面开启局域网后，桌面关闭是否同时停止服务。Issue §6.1 已写为“停止”，需确认。
7. 跨 Change 顺序：#21 的 boot 装配与 #25 的插件启停、#21 的稳定主体规则与 #24 对 task-scan-occurrences.ts 的重构，应由 program 层约定先后。
8. 上游 Magpie 固定提交 a8371c0b 不在本地，M 系列引用无法核对。属于行动项：拉取该提交或修订引用后再进入规格。（见 reuse.md §1）
9. 上游归属已核清。#25 的插件管理器与 Web 启动测试位于 DeepSeek Harness，#24 的 `apps/web/src/components/chat/ThreadAutomationsPanel.tsx` 位于 T3 Code。Huhu 的独立 Web 入口由 #21 新建。[调研 §4](research.md#4-跨-change-耦合2524)

