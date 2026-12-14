# 08 在桌面、两台 HC 与获准 Web 上做组合验收 · 验收报告

**组合验收通过（Linux）。** 最终候选为 `d16f1475`；它与跑完整套件的 `1cf89f5d` 只差两份打包验收用例。A1–A16 通过；A17、A18 的自动化部分通过，官方发行升级与系统强制颜色截图未验证。 真实独立测试服务器、实机邀请 Web 的检测更新、Windows 与 macOS 未运行。

## 候选与环境

| 项 | 值 |
| --- | --- |
| 候选 | `hc/frame` `d16f1475c4304328a05f0755ea14975d747b3af9`，以阶段二签收 `28ea5c80` 为基线，含 hc01–hc10 全部票与整合修复。逐包类型检查、Vitest、Playwright 在产品代码相同的 `1cf89f5dfa4d55204e1ebd2d71382c8ed2b05288` 上运行；之后的 `9046be45`、`d16f1475` 只改 `task-journey.spec.ts` 与 `web-terminal-widgets.spec.ts` 中需要打包验收环境的用例 |
| 主机 | `wta-ubuntu`，Linux 7.0.0-44，8 逻辑 CPU，约 30 GiB 内存；Electron 44.9.1 / Chromium 152.0.7977.167 |
| 双机 | 每个用例各起两台隔离 `herdr-core serve`（本机与“远端”各一个私有 Core），运行后 `hc-serve-*`/`hc-hold-*` 单元回到运行前数量，默认 Core 未受影响 |
| 安装包 | 在 `d16f1475` 上重新构建的 `HUHU-0.0.2-linux-x64.AppImage`，SHA-256 `bae359be0f3408a26d9d760689dbd6e59b3204500268951c7d31527fba3cbcd1`，同批产出 `.deb`。打包版会核对内嵌提交，所以每改一次用例都要重新出包 |

## 全量套件（串行一次）

[`1cf89f5d` 运行摘要](../../../../../../../../temp/skills-hub/dev/2026-12-03-homecli-persistent-spaces/runs/s3/cand/summary.txt) · [`d16f1475` 出包与验收](../../../../../../../../temp/skills-hub/dev/2026-12-03-homecli-persistent-spaces/runs/s3/cand3/summary.txt)

| 步骤 | 结果 |
| --- | --- |
| knip、格式、版本、vendor 目录、逐包类型检查、lint | 全部通过 |
| Vitest（3 worker） | 3650 通过、2 失败、33 跳过。两项都是 5 s 超时：engine「W02-01 缺文件重复读保持默认…」与 endpoint-contract「修改端口标记待重启…」；同一超时的引擎清理后又报一次 `writer.lock` ECOMPROMISED。均不在阶段三改动范围，定向复跑见下 |
| Playwright（1 worker） | 699 通过、3 失败、420 跳过（平台、打包与视觉子集按配置跳过）。失败：「C06 两篇笔记切 Vault…」「能力网关：开放/关闭能力开关…」「D01 D04 D05 Web 从客户端分块上传和下载…」，另有 2 次失败用例之后的 worker 关闭超时。性能门槛本轮全部达标 |
| 打包、Linux 冒烟、CLI 冒烟 | 两次出包均通过。修复前打包版 Engine 25 s 内起不来（`@huhu/ui` 未打进 engine.js），`6e55a899` 修正 |
| 打包后验收模式 | 16 个模式（同一安装包，各自隔离 HOME 与 Secret Service），见下方「打包验收」。 |

### 打包验收

在 `1cf89f5d` 安装包上，16 个模式中有 3 个失败。原因都在用例，产品行为符合规格：

| 模式 | 失败 | 处理 |
| --- | --- | --- |
| workspace | W8.2/W8.3 找不到审查面板的 `w8-review.md`，随后的窗格 × 仍等终止确认框；首轮另有一次分栏启动计数超时，复跑未再出现 | 审查面板改用 hc09 的共享虚拟树，只挂载可见行；根目录文件排在生成的 `.agents`、`.huhu` 目录之后，用例先滚到末尾（`9046be45`）。hc06 起窗格 × 直接收起视图，受控 Task 继续运行，用例改为核对没有确认框、会话仍在运行（`d16f1475`） |
| web-terminal | G7.2 刷新后 Web 无法输入 | hc06 在用例里加了“桌面重新打开为观察者”。按既有单写者规则（ACC-AG-09），Web 控制者离开时，等待中的桌面观察者会先接管。用例在刷新 Web 前先关闭桌面视图（`9046be45`） |
| web | #19 10 超时 75 s | 单独复跑 11 s 通过，未改代码 |

`d16f1475` 重新出包后，16 个模式一次跑完：14 个通过；package 的「无随包 HC 的 Space 首次准备宿主」超时一次，rule 的自动化运行 25 s 内未结束一次，两者各自单独复跑均通过。[package 复跑](../../../../../../../../temp/skills-hub/dev/2026-12-03-homecli-persistent-spaces/lead/acc-pkg1/log.txt) · [rule 复跑](../../../../../../../../temp/skills-hub/dev/2026-12-03-homecli-persistent-spaces/lead/acc-rule1/log.txt)

### 失败项定向复跑（持锁单项，`d16f1475`）

- E2E：「C06 两篇笔记切 Vault…」「能力网关…」「D01 D04 D05 Web…」3 项全部通过，运行前后 `hc-serve-*`/`hc-hold-*` 单元数不变，默认 Core PID 未变。[运行](../../../../../../../../temp/skills-hub/dev/2026-12-03-homecli-persistent-spaces/lead/fx-final/summary.txt)
- Vitest：`engine.test.ts` 49 项通过。`endpoint-contract.test.ts` 首次单独运行仍超时，随后连续 4 次通过（3.2–3.7 s，上限 5 s）；在阶段二基线 `88d9ec50` 的主检出上，同一用例首次运行也超时（5023 ms），属于既有的冷启动计时问题，不是阶段三回归。[记录](../../../../../../../../temp/skills-hub/dev/2026-12-03-homecli-persistent-spaces/lead/fx-unit/summary.txt)

## A1–A18 逐项结论

| 编号 | 结论 | 依据（同一候选上的通过用例） |
| --- | --- | --- |
| A1 | 通过（隔离 HC） | 「hc08 A1 A12 双机同路径建空 Space，并发越过八色后重开保留身份与色位」比对两台 HC 的 `hc ls`，重开前后进程数不变；「hc01 A1 A7 A12 …」「ACC-AG-01」。真实独立服务器未做。 |
| A2 | 通过 | 「hc03 A2 主树 Shell 与关联检出 Agent 在原 Space 分别落位」、「homecli 的启动响应丢失后，用原请求找回原终端及目标分栏」（同一请求只一个进程）、ACC-AG-04、hc05 键盘换栏与交换。 |
| A3 | 通过 | 「hc08 A3 A6 A9 归入目录外的远端 Shell 后，文件等待明确检出且继续原进程」、「hc04 独立 HC 启动匹配同机检出，单独归入与保存目录均继续原终端」；最深匹配与另 Vault 不可见由 [04](04-external-sessions.md) 的定向单测覆盖。 |
| A4 | 通过 | 「hc08 A4 保存远端同目录后重试原回执，自然退出只收起未保存组」。 |
| A5 | 通过 | 「hc07 A5 A7 断线保留布局并撤销旧输入，同代重连、改名和地址复用逐一核对」、「P04 外部终端交互、租约和代次重连」。 |
| A6 | 通过 | 「A6 收起接回原 Shell，中断前台后单独确认终止」「A6 批量终止显示原 Shell 的逐项退出结果」；Web 观察、接管与刷新（G7.2）在 `web-terminal` 打包验收中通过；受控任务保护在整合中修回原规则（`6e55a899`，TW6 复验）。 |
| A7 | 通过 | 「hc03 A7 超时与布局冲突核对原终端…」「hc07 A5 A7 …改名…」「hc01 A1 A7 A12 …」。目标机程序缺失与 Vault 只读由 [03](03-checkout-launch.md)、[07](07-host-reconnect.md) 的定向用例覆盖。 |
| A8 | 通过 | 全局会话与搜索（hc04 A15 A18、#19 09）、历史（hc05 原生历史、shell「homecli 历史」三项）、Files/Changes（hc05 跨检出、ACC-AG-10）、worktree（hc02 标题入口）、模板与环境（hc03 A8）、Tasks/Automations（「自动化中心可切换 HC 观察目标」）、邀请 Web（web-share #19 10、`web`/`web-terminal` 验收模式）、命令面板（F22 顶栏搜索）。 |
| A9 | 通过 | 「hc08 A3 A6 A9 …」、「hc05 同标签跨检出切换时文件、变更、图谱和下一次启动跟随原窗格」、「hc02 同机独立项目保留同名检出…」。 |
| A10 | 通过 | hc09 的三项 A10（Home CLI、笔记、SFTP），SSH 目录相关用例。 |
| A11 | 通过 | hc10 三项（工作区图谱改名与二进制、Vault 同步方向与独立仓库、文本冲突三方）、shell「同步：配置本地远端 → 预览 → 同步…」。 |
| A12 | 通过；强制颜色仅核对 CSS | 「hc08 A1 A12 …并发越过八色…」「hc01 A1 A7 A12 …隐藏恢复…」；明暗截图见视觉对照。 |
| A13 | 通过 | 「hc02 文件标题工作树入口保留所在检出和文件，创建、取消及移除都沿用原 Space」。 |
| A14 | 通过 | 「hc01 A14 窄窗的机器行…键盘重试一次…」「hc07 A14 机器管理保持当前行…」「homecli 区分机器协议重连和可见的官方登录终端」。 |
| A15 | 通过 | 「hc04 A15 A18 全部会话组合筛选、分组计数、原终端定位与离线状态」。 |
| A16 | 通过 | 「hc08 A16 取消远端同名 Space 操作保留本机双分栏草稿与两台 HC 进程」「hc01 A16 同名远端菜单的键盘、右键、标题与取消焦点…」「A16 从非当前 Space 收起全部视图…」。 |
| A17 | 部分通过 | 「hc07 A17 Space 菜单与机器管理共享指定机器的检测结果」（路由夹具）。官方发行查询、真实升级、两机同版落后／超前、包管理器托管、断网重试与邀请 Web 权限未验证。 |
| A18 | 部分通过 | 「hc04 A15 A18 …」核对四组标题与计数、父子行各自状态、断线待核对到重连；明暗截图对照完成。系统强制颜色截图与读屏实测未做。 |

## Linux 视觉对照（原型 v5 `fd8aa7a8…`）

23 个状态在同一视口与主题下并排截图，第八轮评审：PASS 4（`stage3-close-all`、`stage3-empty`、`stage3-parked`、`stage3-space-menu`），P1 16，P0 3。[评审一](../../../../../../../../temp/skills-hub/dev/2026-12-03-homecli-persistent-spaces/visual/reviews-r8/b1.md) · [评审二](../../../../../../../../temp/skills-hub/dev/2026-12-03-homecli-persistent-spaces/visual/reviews-r8/b2.md) · [评审三](../../../../../../../../temp/skills-hub/dev/2026-12-03-homecli-persistent-spaces/visual/reviews-r8/b3.md) · [并排图](../../../../../../../../temp/skills-hub/dev/2026-12-03-homecli-persistent-spaces/visual/pairs/)

- 第一至七轮发现的布局差异已逐轮改实现（Space 行、机器行四态点、离线提示条、会话色标、启动表单等），各票报告分别记录。
- 保留的 P1 是既有工作台能力（窗格分栏／最大化／查找、标签状态与关闭）或细微尺寸差，不改变原型确认的结构与操作。
- 3 项 P0 是入口位置：原型把笔记与 Vault 同步画在 Home CLI 壳内供走查，规格 §5.1、§5.2 规定笔记仍在知识库、Vault 同步仍在「版本管理 → 同步」，两处复用共享文件树与图谱，未搬进 Home CLI。

## 整合中修复的问题

| 提交 | 问题与修复 |
| --- | --- |
| `cccf8ef2` | 全仓 lint 与 vendor 检查：图谱泳道改用主题标签色。 |
| `6e55a899` | 打包版 Engine 缺 `@huhu/ui`；选中 Space 行对比度 3.93:1；受控会话一律拒绝结束（TW6）；终端查找栏挤压网格；Web 分栏无拖动余量（窗格最小高度 150px）；相关用例同步。 |
| `1cf89f5d` | 画布滚动单测按新最小高度更新。 |
| `9046be45`、`d16f1475` | 打包验收用例按共享虚拟树、观察者接管顺序和窗格 × 只收起视图更新。 |

## 收尾

全量 E2E 中有两次 worker 关闭超时（C06 切 Vault 失败之后，以及「自动化终端命令」与 D01 Web 之后），对应用例的夹具清理没有执行，留下 3 个私有 `herdr-core serve`（含 2 个 holder）。它们的工作目录是已删除的验收检出，Vault 位于 `/tmp/huhu-e2e-*`、`/tmp/huhu-auto-*`。Lead 按单元名与 PID 停止了这些进程，`hc-serve-*`/`hc-hold-*` 回到运行前的 2 个，默认 Core（PID 6109）未受影响。

推送 `main` 后，GitHub CI 的 ubuntu 单测发现 hc05 新增的跨检出提交用例依赖本机全局 Git 身份，已由 `282f968e` 改为在夹具仓库内配置身份。之后 ubuntu 单测只剩 `engine.test.ts` 中两项派遣候选用例失败，原因是运行器上没有 Agent CLI（`cli-missing`）。这两项在阶段二合入的 CI（run 47187028680）中已经失败，因此 ubuntu 的 E2E 与打包步骤没有在 CI 上执行；macOS 类型检查异常退出、Windows 单测失败也是阶段二起就存在的问题。CI 三平台出包需要另行修复，本次未处理。

## 未验证

- 真实独立测试服务器（本轮以两台隔离 HC 代替）上的 A1、A3、A9 与 `hc get` 核对。
- A17 官方发行与真实升级、包管理器托管、邀请 Web 中的检测更新权限。
- A12、A18 的系统强制颜色截图与读屏。
- Windows、macOS 全部验证（发布仍由 CI 出三平台安装包）。

[任务与验收条件](../tasks/08-integrated-acceptance.md)
