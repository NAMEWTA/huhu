# Personal Bot 原生 Pi 接入开发计划

跟踪 [huhu #29](https://github.com/NAMEWTA/huhu/issues/29)。本文给出从一次本机握手到真实个人 Bot 的实施顺序和验收证据。行为见 [spec.md](spec.md)，架构见 [design.md](design.md)，接入新扩展的操作约定见 [extensions.md](extensions.md)。所有条目均为待实施。基线为 [huhu 2d3425a](https://github.com/NAMEWTA/huhu/tree/2d3425aa11e24e2bcfdbbe7761e40b552dbae806)，Pi 协议依据为 [Pi 00ba0b0](https://github.com/earendil-works/pi/tree/00ba0b04dd87c8b7b7db5b7c0434d327ff8f9c88/packages/coding-agent)。实施时记录实际安装版本与差异。

各工程任务以前置归档和本插件复核为共同启动条件，见[独立目标与接手条件](goal.md)。以下路径用于定位职责；实施者先核对当时 main 的注册机制、只读宿主和共享 UI 导出，再固定本 Change 的实施 SHA 与文件分工。

## 完成条件

一位用户在 Personal 创建 Bot，为它指定当前 Engine 所在机器上的 Pi、工作目录和资源。用户在网页发出一条指令，能看到 Pi 的过程、工具结果和待回答问题，关掉网页后仍可回到同一会话。一份新接入的普通 Pi 扩展只在显式启用它的 Bot 中初始化，无需为这个包修改 Huhu Engine 或 UI。交付对象为唯一的 Pi CLI/RPC 运行路径及其原生扩展接入能力。

## 仓库接入位置

| 位置 | 实施动作 |
| --- | --- |
| 工作区和契约 | 在已包含 `plugins/*` 的 pnpm workspace 中加入 `plugins/bots/`。参考现有插件导出 `./engine`、`./ui` 和 `./manifest`。按仓库习惯把跨边界 DTO、事件与 Zod 校验置于 `packages/contracts/src/`，内部进程句柄留在插件。仅新增实际被调用的能力。 [workspace](https://github.com/NAMEWTA/huhu/blob/2d3425aa11e24e2bcfdbbe7761e40b552dbae806/pnpm-workspace.yaml) · [插件包范式](https://github.com/NAMEWTA/huhu/blob/2d3425aa11e24e2bcfdbbe7761e40b552dbae806/plugins/tasks/package.json) |
| 安装清单与 Engine 装配 | 按 manifest 声明插件标识、Vault 激活策略、页面、权限及读写能力，明确默认关闭。在 `apps/engine/package.json` 引用新 workspace 包，在 `apps/engine/src/boot.ts` 装配 manifest 和 Engine 入口，沿 Cordis 作用域管理取消与资源释放。 [manifest 范式](https://github.com/NAMEWTA/huhu/blob/2d3425aa11e24e2bcfdbbe7761e40b552dbae806/plugins/tasks/huhu-plugin.json) · [Engine 装配](https://github.com/NAMEWTA/huhu/blob/2d3425aa11e24e2bcfdbbe7761e40b552dbae806/apps/engine/src/boot.ts#L380-L428) |
| 客户端 | 在 `packages/workbench-app/package.json` 引用插件 UI，沿届时的 contributions 和共享模块路由表注册，支持 Bot / session 深链与停用回到壳层。桌面和 Web/H5 共用组件、能力描述和已有传输；文件读取、Pi 启动、原生输入请求写回全部在 Engine。 [共享 UI 装配](https://github.com/NAMEWTA/huhu/blob/2d3425aa11e24e2bcfdbbe7761e40b552dbae806/packages/workbench-app/src/workbench.tsx#L191-L206) · [主从面板](https://github.com/NAMEWTA/huhu/blob/2d3425aa11e24e2bcfdbbe7761e40b552dbae806/packages/ui/src/components/MasterDetailPane.tsx) |
| 发行形态 | Windows 桌面使用现有 Electron 构建，Linux Server 包现有 esbuild 入口打包 Engine 并复制同一份 Web 静态资源。Pi 解析基于运行 Engine 的用户、其环境和所选安装位置。若 Huhu 自带一个受控扩展入口，确保两个发行包均提供可由独立 Pi 进程读取的真实文件；安装后的外部 Pi 和用户扩展保留原生所有权。 [桌面构建](https://github.com/NAMEWTA/huhu/blob/2d3425aa11e24e2bcfdbbe7761e40b552dbae806/apps/desktop/package.json) · [桌面资源清单](https://github.com/NAMEWTA/huhu/blob/2d3425aa11e24e2bcfdbbe7761e40b552dbae806/apps/desktop/electron-builder.yml) · [服务端打包](https://github.com/NAMEWTA/huhu/blob/2d3425aa11e24e2bcfdbbe7761e40b552dbae806/apps/server/scripts/package.mjs#L22-L59) |

沿用仓库的 Node.js ≥24、pnpm 12.10.1、TypeScript 5.9、React 19、Vite 8、Zod 4。Engine 使用 Node 标准子进程与管道；现有 Hono/WS 提供远程界面访问。组件、设计 token 和窗口宽度适配使用现有 workbench 与 `@huhu/ui`。协议与状态定向用例用 Vitest，浏览器操作用 Playwright，发行包检查使用实际安装包。依赖主版本是仓库基线，Pi 的可用性按实际探测和记录的支持范围判定。[根包清单](https://github.com/NAMEWTA/huhu/blob/2d3425aa11e24e2bcfdbbe7761e40b552dbae806/package.json) · [Kernel](https://github.com/NAMEWTA/huhu/blob/2d3425aa11e24e2bcfdbbe7761e40b552dbae806/packages/kernel/package.json) · [UI](https://github.com/NAMEWTA/huhu/blob/2d3425aa11e24e2bcfdbbe7761e40b552dbae806/packages/ui/package.json)

## 工程任务

六张票仅在 #29 跟踪。A、B 可在同一启动条件满足后并行准备，C、D 接续其产物，E 用已稳定的 DTO 开发并与 C、D 联验，F 对本插件的独立候选签收。下表按工作内容定位任务；实际结果写入与票据同名的 `evidences/<票名>.md`。

| 顺序 | 交付与技术决定 | 完成证据 |
| --- | --- | --- |
| [A · 身份、工作区与持久化配置](tasks/01-bot-home-and-identity.md) | 在 `Bots/homes/<botId>/` 保存配置、workspace 与 sessions，凭据保留在执行机器。创建操作可识别重试、配置修订有冲突检测。 | P01、P08。两位同名 Bot 各有独立身份与文件，重命名与重复创建仍可定位。 |
| [B · 宿主安装探测与双向 RPC](tasks/02-pi-launch-and-rpc.md) | 以当前 Engine 的运行账号探测本机 Pi 的真实启动入口、版本和诊断。区分可执行文件与需要由 Node 启动的 Pi JavaScript 入口。Windows 特别处理 npm shim 与空格路径。将命令、参数数组、cwd、环境明确交给子进程，使用 stdin/stdout 管道传 JSONL，stderr 单独作诊断。工作台显示“可用／未安装／版本或资源不满足／启动失败”及可行动原因。 | P02，T01、T02。核实真实 Pi 进程、握手、正常关闭和进程回收。 |
| [C · 会话、运行、启停与恢复](tasks/03-session-run-and-recovery.md) | 给同一会话串行提交独立工作，关联命令响应、进程事件及扩展输入请求。按 LF 分帧、限制单帧及待处理请求的资源占用，处理分片、多帧、未知事件、超时、EOF 和 stderr。用真实会话文件和 Bot 归属验证恢复。通过插件启停与活动引用管理进程。先持久登记操作 ID，再发送有副作用的工作。收到命令 ACK、工具结果、模型自动运行收束、进程退出各自更新对应状态。断线对账保留未确定的结果。 | P03、P06、P07、P11，T03、T07。将重复提交、掉线、崩溃和取消分别注入到可重放的故障位置。 |
| [D · 原生扩展与提问协议](tasks/04-native-extensions-and-dialogs.md) | 首版接入已经由 Pi 准备好的受控资源；今后按需加入实际需要的第三方包，沿用 Pi 的原生包管理流程，记录来源、版本或固定提交及解析到的资源。执行时为 Bot 显式选输入、禁默认发现，按受控工作区策略加载扩展、Skills、模板和指令。将“已安装”“已启用”“本轮已装入”“实际执行结果”分别呈现。登记失败原因与修复方式；正在运行的会话继续使用原资源版本。 | P04、P05、P09，T04–T06。以一个本地真实 Pi 扩展示范并保留入口、加载与调用来源记录；今后首次引入某个生态包时，将同一用例应用到该包的固定版本。 |
| [E · 统一工作台与手机 H5](tasks/05-workbench-web-and-h5.md) | 以[本 Change 的候选原型与走查边界](prototype-review.md)对照当期核心控件。完成新建 Bot、配置执行位置、启停扩展、打开/继续原生会话、发送、阅读流式文本与工具结果、回答扩展请求、取消及重连。把 Pi 的选择、确认、输入、多行编辑映射为现有组件；自定义终端控件注明当前支持程度。多端查看同一份事实，服务器核对操作权限、会话代次和输入请求 ID。 | P05、P06、P08、P11，T08。提交相同问题的桌面和手机演示，演示包含只读视图和一次双端抢答。 |
| [F · 发行环境联验](tasks/06-packaged-platform-acceptance.md) | 逐项验证 Windows 桌面实际发行包、Linux Server 实际发行包与浏览器/手机连接。区分纯解析测试、真实 CLI 免模型测试和实际模型端到端。回收本 Change 启动的 Pi/Engine 与测试资源。 | P10，T09。提交版本、覆盖与未覆盖清单、可复核的证据和遗留问题。 |

如新增一项 Pi 扩展，使用固定来源更新资源登记、按 Bot 启用并运行 T04–T06。只有扩展确实需要一种此前未支持的原生 UI 请求或资源类型时，才给现有 Pi 适配器增加对应映射和回归用例。[Pi 扩展资源选项](https://github.com/earendil-works/pi/blob/00ba0b04dd87c8b7b7db5b7c0434d327ff8f9c88/packages/coding-agent/docs/cli.md#L194-L219) · [RPC 交互限制](https://github.com/earendil-works/pi/blob/00ba0b04dd87c8b7b7db5b7c0434d327ff8f9c88/packages/coding-agent/docs/rpc-extension-ui.md#L3-L32)

## 验收矩阵

| 编号与条件 | 输入和预期观察 | 必须保存的证据 |
| --- | --- | --- |
| T01 · 真实 CLI，免模型 | 在真实安装下检查版本，以指定 cwd 进入 RPC，发行账号调用 `get_state`；另测入口不存在、版本不满足和含空格路径。无需为探测发送模型 prompt。 | OS、运行类型、实际 Pi 版本、脱敏的入口与 argv、进程退出结果、握手摘要或明确诊断。 |
| T02 · 协议分帧与生命周期 | 使用协议样本注入半帧、多帧、stderr 混合诊断、重复或未知事件、EOF、取消；再对真实 Pi 做至少一次双向收发。命令 id、UI id 与业务 run 分开，未知事件不造成成功或致命崩溃。 | 确定性定向测试、真实握手独立结果、故障前后运行状态。 |
| T03 · 真实 CLI，身份恢复 | 创建 A/B 两个 Bot，使用明确 sessionDir；让各自生成真实会话后重开。A 顺序办第二项工作并能定位此前会话。另提供 B 的会话文件给 A 的恢复校验，应显示归属异常且不串历史。 | 两个原生会话文件头与 Bot 绑定（脱敏），重启前后识别结果，错配页提示。 |
| T04 · 真实原生扩展，免模型 | 本地检验扩展在初始化时写入当前测试目录的标记，注册测试命令。仅 A 启用；通过真实 Pi RPC `get_commands` 和该命令核对来源与可执行性，确认 B 无初始化标记；重启后重复。另检查破损入口、版本升级和恢复已知可用的版本。用独立临时目录测试，免受开发机默认包干扰。 | 确定的包来源/版本、两份配置、实际标记、命令返回和失败诊断。命令列表只作命令证据。 |
| T05 · 真实模型与工具 | 选择实际注册模型工具的 Pi 扩展（可以使用仓库的受控验收样例），在已启用的 A 中进行真实模型运行，使其执行可核对的工具并返回结果。确认本轮工具调用事件、名字、调用 ID 与返回值可对应；同一包在 B 上不初始化。 | Pi/包/模型版本、工具开始结束事件、实际结果或产物、所属 Bot 与运行。记录模型不可用时的失败，不能据此通过 T05。 |
| T06 · 真实扩展输入，免模型可测 | 用本地测试扩展的斜杠命令真实触发 select、confirm、input、editor。两端看到同一问题，离开再回来能答；双端抢答只结算一次。原 Pi 进程重启后，旧问题显示失效。用一个仅支持 TUI 的扩展示范可见降级。 | 原请求与回写的同一 ID、一次生效的响应、进程代次、浏览器和手机截图；无需存用户输入正文。 |
| T07 · 断线与副作用 | A 的测试扩展向一次性清单追加可辨认操作。在“发送前”“Pi 已接受但 Engine 未收到确认”“工具已写结果”“Engine 正等待问题”分别断开；额外覆盖浏览器断网和用户取消。在能对账时恢复，不能对账时显示待核对，禁止盲目重复执行。 | 操作 ID、追加前后条数、各层记录与重启后的侧写；核实已完成的副作用只有一次。 |
| T08 · Web/H5、启停与权限 | 先按 P11 比较两个 Vault 默认、启用、停用与重新启用后的贡献、直调、进程和历史，再在同一 Engine 上用宽屏浏览器、窄屏浏览器及至少一台实际手机读取同一工作；关页后重连、从详情返回、上滚时接收新事件，检查深链在停用与会话过期后的恢复；再以只读身份从客户端和接口尝试写操作。 | 客户端、视口/设备、同一会话标识、界面证据、服务端拒写结果。窄屏模拟与真实手机分别报告。 |
| T09 · 发行包与回收 | 启动 Windows 桌面包，随后从局域网浏览器或手机访问；以 Linux 服务的实际运行账号启动 Server 包。在两个环境检查 Pi 定位、T01、T04、T06、关闭回收。至少在一台获准使用模型的环境完成 T05。 | 包版本/校验值、OS、真实安装路径类型、无悬挂子进程的检查；分别列出两个环境和付费模型链路的结果。 |

验收报告注明证据来源。模拟协议可覆盖异常组合，真实 Pi 免模型用例可验证启动、包加载和扩展控件，真实模型用例验证工具实际调用。若某个操作系统、手机或已授权的模型暂不可用，就在相应行记录缺口；不可用平台不能借用另一平台的结果。[Pi RPC 受理和生命周期](https://github.com/earendil-works/pi/blob/00ba0b04dd87c8b7b7db5b7c0434d327ff8f9c88/packages/coding-agent/docs/rpc.md#L22-L87) · [命令发现范围](https://github.com/earendil-works/pi/blob/00ba0b04dd87c8b7b7db5b7c0434d327ff8f9c88/packages/coding-agent/docs/rpc-commands.md#L788-L834)

开发期间沿仓库规则每次串行运行受影响的定向验证，最终由本独立 Change 在自己的候选上验收。规划阶段先保存开发文档和来源；真正执行之后，才在 Change 的 `evidences/` 中登记环境、步骤和结果。[仓库规则](https://github.com/NAMEWTA/huhu/blob/2d3425aa11e24e2bcfdbbe7761e40b552dbae806/AGENTS.md) · [Change 记录约定](https://github.com/NAMEWTA/huhu/blob/2d3425aa11e24e2bcfdbbe7761e40b552dbae806/.agents/dev/changes/AGENTS.md)
