# HUHU

HUHU 把本地文件夹当作资料库（Vault）。你可以在同一个工作台写 Markdown、整理资料、安排任务，或把任务交给本机和远端的 Agent。桌面端、浏览器、CLI 和 MCP 通过同一个 Engine 访问资料库。

[下载最新版](https://github.com/NAMEWTA/huhu/releases/latest) · [工作台图解](docs/workbench.md) · [Agent 技能](skills/README.md) · [MCP 接入](docs/mcp.md) · [Linux 服务部署](docs/linux-server.md)

![在 HUHU 知识库编辑湖畔观察，左侧是文件树和标签列表入口，右侧是笔记属性与 Markdown 正文](docs/screenshots/workbench.png)

图中是 Windows 桌面工作台里的示例资料库「山海笔记」。点文件树下方的 **标签列表**，选择 **周末**，文件树会保留原有目录，只显示带这个标签的文件。点击顶部正中胶囊的任意位置可展开[通知灵动岛](docs/workbench.md#通知灵动岛)。通知面板跟随当前主题。点击工具栏右侧的太阳或月牙可以[切换明暗主题](docs/workbench.md#切换明暗主题)。工作台、编辑器和插件界面统一使用随包提供的 Noto Sans SC。

## 下载与首次使用

[正式版 v0.0.23](https://github.com/NAMEWTA/huhu/releases/tag/v0.0.23) 提供下列文件。桌面安装包未签名。请从同一版本下载 [SHA256SUMS.txt](https://github.com/NAMEWTA/huhu/releases/download/v0.0.23/SHA256SUMS.txt)，核对文件名和摘要。升级前请先备份资料库，包括隐藏目录 `.huhu/`。项目目前不提供旧数据格式的迁移。

| 平台 | 选择文件 | 核对 SHA-256 |
| --- | --- | --- |
| Windows x64 | [安装程序](https://github.com/NAMEWTA/huhu/releases/download/v0.0.23/HUHU-0.0.23-win32-x64.exe) | PowerShell 运行 `Get-FileHash .\HUHU-0.0.23-win32-x64.exe` |
| Apple 芯片 Mac | [磁盘映像](https://github.com/NAMEWTA/huhu/releases/download/v0.0.23/HUHU-0.0.23-darwin-arm64.dmg)，将应用拖到「应用程序」 | `shasum -a 256 HUHU-0.0.23-darwin-arm64.dmg` |
| Linux x64 | [Debian 软件包](https://github.com/NAMEWTA/huhu/releases/download/v0.0.23/HUHU-0.0.23-linux-x64.deb) 或 [AppImage](https://github.com/NAMEWTA/huhu/releases/download/v0.0.23/HUHU-0.0.23-linux-x64.AppImage)，AppImage 需要执行权限 | 在下载目录运行 `sha256sum HUHU-0.0.23-linux-x64.*` |
| Linux amd64 服务器 | [服务端压缩包](https://github.com/NAMEWTA/huhu/releases/download/v0.0.23/HUHU-0.0.23-server-linux-amd64.tar.gz)，含 Node、Engine、Web 和 CLI | 按[部署指南](docs/linux-server.md)校验和解包 |

1. 打开 HUHU，选择 **打开资料库文件夹** 或 **新建空白资料库**。下次启动会直接回到[上次选择的资料库](docs/workbench.md#从上次的资料库继续)。要先试用，点 **一键体验示例资料库**。示例会保存在启动页显示的路径，日后可[另存为正式资料库](docs/workbench.md#从上次的资料库继续)。
2. 进入 **知识库**，点击 **新建笔记**。在日期后输入名称，选择空白或模板，核对保存路径。创建后直接在编辑器写正文。详情见[档案与文件树](docs/workbench.md#编辑属性和档案)。
3. 在笔记属性中填写 `tags`。点文件树底部的 **标签列表**，选中标签即可筛选。点 **清除标签** 取消筛选。要平铺结果，在列表里选 **完整标签视图**。
4. 打开 **插件中心 → 已安装**。点击插件名查看详情，点击右侧开关启停。每个资料库独立保存选择。新库默认启用任务、知识库、自动化和 MCP 管理。可用手柄[调整插件顺序](docs/workbench.md#排列和启停插件)，左侧导航同步更新。对外提供 MCP 服务还需单独配置。

从当前源码构建的工作台将模块凭据保存在打开的资料库内。要保留自动化计划数据库和 Git 历史，换机前请先关闭资料库，完整复制文件夹（含隐藏的 `.huhu/` 和已有的 `.git/`）。桌面端的 **本机备份** 只导出受管数据。整库副本和本机备份都含可用的模块凭据。详见[换机和凭据同步](docs/workbench.md#换机和凭据同步)。打开副本后，可在 **设置 → 数据与存储** [核对文件与索引](docs/workbench.md#核对文件与索引)。

## 工作台里能做什么

| 工作 | 入口和用法 |
| --- | --- |
| 写笔记、查资料 | **知识库** 支持 Markdown、双链、选区与属性批注、附件、日记和档案。用 Wiki 与记忆浏览整理后的资料，按引用回到原文。 |
| 跟进任务 | **任务** 支持分类、前置关系、提醒和讨论。Agent 任务可选择执行目标、查看派遣回执、回答问题和核对运行结果。 |
| 运行计划 | **自动化** 汇总计划、触发记录和运行结果。受阻时先看原因和来源，展开固定条件查看受管字段。 |
| 启动终端 | **HomeCLI** 按机器、Space 和会话组织分栏终端。宿主需安装 Herdr Core 的 `hc`。可按实际安装情况选择 Codex、Claude Code、Pi、Antigravity CLI 或 Shell。 |
| 维护远程主机 | [**远程连接**](docs/workbench.md#保存-ssh-主机或临时连接) 独立管理 SSH 主机、跳板、SFTP、端口转发与监控。主机配置与 HomeCLI 分开。 |
| 日常管理 | [**账本**](docs/workbench.md#用一个账本管理多个账户) 按账户记录收支、查预算和报表。**邮件** 按账号和联系人收发邮件。[**保险箱**](docs/workbench.md#管理保险箱里的账号) 管理登录项。在 [**版本历史**](docs/workbench.md#查看提交图谱和暂存内容) 查看提交、恢复文件或[选择同步范围](docs/workbench.md#区分已提交推送与按范围同步)。 |
| 组织工作区 | 在 **工作台** 添加、移动和缩放[首页卡片](docs/workbench.md#首页卡片设置)。用 **设置 → 网页与远程访问** 创建网页访问密钥，在浏览器打开首登链接。 |
| 识别文字、搜索网页 | 在插件中心启用[工具](docs/workbench.md#用-deepseek-识别文字和搜索网页)，输入自己的 DeepSeek API Key，可保存到当前资料库，随库同步。可按页核对 OCR 原文，或用 WebSearch 查看网页摘要与正文。提交会向 DeepSeek 发送文件或搜索词，可能产生费用。 |
| 接入工具 | **能力网关** 管理 CLI、服务端和桌面宿主。**MCP 管理** 提供服务配置、工具目录和外部来源。插件启用、工具开放和调用者授权分别生效。 |

[查看文件筛选、HomeCLI 启动、计划详情与插件开关的实图](docs/workbench.md)

## 让 Agent 使用这个资料库

打开可写资料库后，HUHU 会同步 [`huhu-guide`](skills/huhu-guide/SKILL.md) 和 [`huhu-dev`](skills/huhu-dev/SKILL.md) 到资料库的 `.agents/skills/`。前者指导操作，后者提供可安装的「会后跟进」插件示例。自定义技能请另建目录。

在已安装的桌面版打开 **能力网关 → CLI → 安装到终端**，核对位置后点 **确认安装**。Linux 可用 `.deb`，使用 AppImage 时先用 `--appimage-extract` 解压到固定位置，再启动解压后的应用安装 CLI。新开终端，进入目标资料库目录。macOS 或 Linux 上若仍找不到 `huhu`，请按页面提示将 `~/.local/bin` 加入 `PATH`。

```sh
huhu --version
huhu --skill
huhu capabilities list --json
```

本页描述当前源码。使用已安装版本时，以该版本的 `huhu --skill` 和同步到资料库的技能为准。`huhu --skill` 可离线阅读，无需打开资料库。要读取资料库信息，先在桌面端 **MCP 管理 → 工具目录 → 工具** 核对 `vault.info` 的开放状态。确认当前 CLI 身份可用后，运行 `huhu vault info --json`。也可以加 `--vault <路径>` 指定目标。

外部 MCP 客户端使用独立的外部工具访问密钥。按 [MCP 接入指南](docs/mcp.md) 选择端点并核对客户端实际发现的工具。共享终端可能保留程序回显，启动环境只放普通变量。

## 从源码开发

使用 [Node.js 24](.node-version) 和 [pnpm 12.10.1](package.json)。以下命令从仓库根目录依次运行。开发和验证前请读 [AGENTS.md](AGENTS.md) 的资源、桌面隔离和测试规则。

```sh
pnpm install --frozen-lockfile
pnpm dev
```

关闭开发服务器后再运行验证。开发阶段每次选一个受影响的测试文件，例如 `pnpm exec vitest run packages/workbench/test/plugin-center.test.tsx`。桌面 E2E 由 Lead 按 spec 选择。真实终端需要 `hc`，Web 旅程需要 Playwright Chromium。Linux 可用 Xvfb。模块凭据由打开的资料库保存，测试使用独立的临时资料库。参见 [CI 配置](.github/workflows/ci.yml)。

| 命令 | 作用 |
| --- | --- |
| `pnpm typecheck` | 先生成 vendor 类型声明，再串行检查工作区。 |
| `pnpm lint`、`pnpm format:check`、`pnpm knip` | 分别检查代码与样式规则、格式、未使用的依赖和导出。 |
| `pnpm build` | 构建 CLI、Web 和桌面应用并检查编辑器 CSS 类名冲突。此时 Web 产物在 `apps/web/dist`。 |
| `pnpm --filter @huhu/web build` | 独立构建 Web 资源到 `apps/web/out/standalone`。Engine 可通过 `HUHU_WEB_ASSETS_DIR` 指定资源目录。 |
| `pnpm test`、`pnpm e2e <spec 路径>` | 前者运行项目脚本测试及全量 Vitest，后者运行指定 Playwright 旅程。全量套件留到最终验收。 |

从 [apps](apps/) 找启动入口，从 [packages](packages/) 找契约、Vault、内核、编辑器、UI 和工作台。内置功能在 [plugins](plugins/)，可安装的命令扩展示例在 [examples/plugins](examples/plugins/)。[随包技能](skills/) 和 [仓库开发资料](.agents/skills-hub/dev/AGENTS.md) 分开维护。

## 来源与许可

HUHU 使用 [GPL-3.0-or-later](LICENSE)。上游代码与本地调整见 [来源台账](docs/upstream/ledger.md)、[vendor](vendor/) 和 [第三方声明](THIRD_PARTY_NOTICES.md)。
