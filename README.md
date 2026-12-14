# HUHU

HUHU 是一个本地优先的 Electron 工作台，用本机目录作为 Vault，把知识库、任务、终端和自动化放在一起。Engine 管理 Vault 并执行插件能力，桌面端、浏览器、CLI 和 MCP 都可通过它使用同一个资料库。Codex、Claude Code 和 Pi 等外部 Agent Harness 负责运行各自的会话，可以通过 HUHU 获取工具和上下文。

## 功能

| 模块 | 可以做什么 | 入口 |
| --- | --- | --- |
| 知识库 | 用 Open Knowledge 编辑器编辑 Markdown、添加批注、管理附件和浏览日记。 | [Notes](plugins/notes/) · [编辑器](packages/editor/) |
| Tasks | 管理人工和 Agent 任务，通过评论补充信息、派遣 Agent，并查看执行回执和结果。 | [Tasks](plugins/tasks/) |
| Inbox | 快速捕获文本，整理后转成笔记或任务。 | [Inbox](plugins/inbox/) |
| 自动化中心 | 创建定时、提醒和跟进计划，在同一页面查看运行记录与异常。 | [Automations](plugins/automations/) |
| HomeCLI | CLI 工作台。通过 Herdr Core 编排工作区和分栏终端，启动本机安装的 Codex、Claude Code 或 Pi，查看历史会话。 | [HomeCLI](plugins/homecli/) · [Herdr 客户端](packages/herdr-client/) |
| SSH | 管理主机和跳板路由，打开远程终端、用 SFTP 传输文件、配置端口转发和查看监控。 | [SSH](plugins/ssh/) |
| Mail | 管理多邮箱账号，按联系人浏览邮件，撰写、发送和同步邮件。 | [Mail](plugins/mail/) |
| 账本 | 记录个人收支、导入和核对账单、管理预算及固定收支，查看日历与报表。 | [Ledger](plugins/ledger/) |
| 版本与同步 | 查看和恢复文件历史，配置 Vault 的 Git 同步。 | [Versioning](plugins/versioning/) |
| 保险箱 | 保存网站和应用账号，用标签整理登录项。 | [Safe](plugins/safe/) |
| 首页看板 | 添加插件提供的卡片，拖动或缩放卡片并保存布局。 | [首页](packages/workbench/src/home/) |
| 能力网关 | 为 CLI 和 MCP 选择可调用的内置能力，把选定的外部 MCP 工具、资源和提示通过一个 HTTP 入口提供给客户端。 | [网关](packages/workbench/src/gateway/) · [MCP 接入](docs/mcp.md) |
| Web 工作台 | 在「设置 → 网页与远程访问」开启访问并创建网页访问密钥，在本机或局域网的浏览器打开首登链接。 | [Web 入口](apps/web/) · [Engine](apps/engine/) |

## 下载与安装

按平台选择安装包，并下载同一版本的校验清单。发行版本与附件见 [GitHub Releases](https://github.com/NAMEWTA/huhu/releases)。

将安装包和 `SHA256SUMS.txt` 下载到同一目录。在 Linux 上，用 `sha256sum` 校验该文件的对应条目。若已下载校验清单中的全部制品，可一并执行 `sha256sum -c SHA256SUMS.txt`。也可以运行 `sha256sum <安装包文件名>`，将结果与清单中同名条目比对。

- **Linux x64。** 可以使用 Debian 软件包管理器安装 `.deb`，或给下载的 AppImage 添加执行权限后启动。
- **Windows x64。** 若所选版本提供 `.exe`，用它安装应用。遇到 SmartScreen 提示时，核对摘要后选择「仍要运行」。
- **macOS Apple Silicon。** 若所选版本提供 `.dmg`，打开磁盘映像并将 HUHU 拖到「应用程序」。遇到首次启动拦截，可右键选择「打开」，或执行 `xattr -dr com.apple.quarantine /Applications/HUHU.app`。

各版本的安装包、CI 结果和实际验收平台见[发布记录](.agents/skills-hub/dev/deploy/github/releases/)。

## 打开资料库并接入工具

新资料库默认启用笔记、任务和自动化。其他功能可在插件中心按需启用。每个资料库单独保存你的选择。使用共享终端前先启用 HomeCLI，启动环境只接受普通变量。前台程序回显的内容会留在终端历史中，授权读取会话输出的工具也能看到这些内容。

1. 启动 HUHU，选择「打开资料库文件夹」、「新建空白资料库」或「打开示例资料库」。
2. 在已安装的桌面版中，打开能力网关的「CLI 命令行」，选择「安装到终端」。Linux 上可用 `.deb`，或先将 AppImage 用 `--appimage-extract` 解压到固定目录，再启动解压后的应用安装 CLI。
3. 在能力网关的「Tools」中开放 `vault.info`，允许 CLI 调用。然后在 Vault 目录中打开一个新终端，用下面的命令查看帮助和读取 Vault 信息。也可在 `vault info` 或 `call` 后加 `--vault <路径>` 指定 Vault。

   ```sh
   huhu --help
   huhu vault info --json
   huhu call vault.info --input-json '{}' --json
   ```

4. 要从外部 Agent 接入 MCP，在插件中心启用 MCP，打开能力网关的 MCP 服务并选择开放的能力。在「设置 → 网页与远程访问」为客户端创建外部工具访问密钥。端点、客户端和外部来源配置见 [MCP 接入指南](docs/mcp.md)。

Linux amd64 服务发行包自带 Node 和 Web 工作台，可通过前台 CLI、systemd 用户服务或 Docker Compose 运行。首次登录、反代、备份及恢复步骤见 [Linux 服务部署](docs/linux-server.md)。

## 从源码开发

需要 Node.js 24 或更高版本（[`.node-version`](.node-version) 指定 24）和 pnpm 12.10.1。用下面的命令安装依赖并启动 Electron 开发版。

```sh
pnpm install --frozen-lockfile
pnpm dev
```

HomeCLI 的交互终端由 Herdr Core 托管。验证真实终端旅程时，请安装可执行的 `hc`。Linux 桌面 E2E 可在 Xvfb 中运行，浏览器旅程还需安装 Playwright Chromium。依赖本机凭据存储的旅程需可用的 Secret Service。环境准备可参照 [CI 配置](.github/workflows/ci.yml)。

| 命令 | 用途 |
| --- | --- |
| `pnpm build` | 构建 CLI、Web 和桌面应用，检查桌面编辑器 CSS 类名冲突。 |
| `pnpm --filter @huhu/web build` | 独立构建 `apps/web/dist`。Engine 通过 `HUHU_WEB_ASSETS_DIR` 取得资源，桌面安装包将它放在 `resources/web`。 |
| `pnpm typecheck` | 生成 vendor 类型声明，再逐包检查类型。 |
| `pnpm lint` | 运行 JavaScript、TypeScript 和 CSS 检查及项目规则。 |
| `pnpm format:check` | 检查仓库配置覆盖的文件格式。 |
| `pnpm test` | 运行 CSS 类名检查脚本的测试和 Vitest 套件。 |
| `pnpm e2e <spec 路径>` | 运行指定 Playwright 旅程。 |

开发阶段按改动运行定向检查。完整套件、资源预算和验证分工见 [AGENTS.md](AGENTS.md)。脚本定义见 [package.json](package.json)。

| 目录 | 内容 |
| --- | --- |
| [`apps/`](apps/) | Electron 桌面端及 Web 入口、Engine 与 CLI。 |
| [`packages/`](packages/) | 共享契约、Vault、Kernel、编辑器、UI、[基础工作台](packages/workbench/)与[两端共用的工作台装配](packages/workbench-app/)，以及 Herdr 客户端。 |
| [`plugins/`](plugins/) | 知识库、任务、自动化、SSH、账本等内置模块。 |
| [`skills/`](skills/) | 随应用分发的 Agent 技能，包含 CLI / MCP 操作指南和带可运行示例的插件开发指南。 |
| [`vendor/`](vendor/) | 保留来源和许可的上游源码。 |
| [`docs/`](docs/) | MCP 接入与上游来源文档。 |

## 上游来源与许可证

HUHU 优先复用现有实现。项目将适合的成熟上游实现按其许可证引入，并记录对应版本与本地改动。见[上游来源台账](docs/upstream/ledger.md)和[第三方许可声明](THIRD_PARTY_NOTICES.md)。

项目按 GPL-3.0-or-later 发布。见 [LICENSE](LICENSE)。
