# t2gn 第二票交付回执

提交 `f45029f81a40359847f8a961fff7e5e9dc2934b2`，父提交为第一票的 `857a815dbc0d1e4f2b431c4b09aeff1378b69689`。本票只修改 `tests/e2e/workflows/workbench-baseline.spec.ts` 中 HomeCLI 旅程和所需的双宿主采样顺序。提交后工作树干净。

## 两轮实际结果

已读主检出 `temp/dev/2026-12-10-seven-release` 下 `targeted-08836acc16b5d003582c425ac2e166ccd0e429ad/repaired` 及 `targeted-4e6153dd268027364d657ed00d1417dc76b7711e/repaired` 的结果与相邻的 repaired.log。后一轮已结束。baseline spec 关闭 Playwright trace，因此依其原始 error-context、环境附件和网格时间线判读。

| 旅程 | 08836acc | 4e6153dd |
| --- | --- | --- |
| 普通 Herdr 中文／emoji | 两端在实际 xterm 行中未找到完整的“中🦊” | 两端通过。保留拆分多字节、实际终端输出、工作区标签和等待状态的断言。 |
| U0 真实 PTY 分栏拖动 | 桌面通过，Web 分栏可调范围为零 | 两端通过。保留真实拖拽、末行、光标和 stty 文件。 |
| UX08 实际 PTY | Web 初始只有 1 行，分栏后变成 4 行 | 桌面 13 个几何步骤有记录。Web 初始 14×94；拆分后记录了相隔 256ms 的 5×94、3×94 两次 resize。夹具选取前者，stty 文件、屏幕与最终控制连接均为后者。 |
| UX09 两个 Space | Electron 通过。Web 对 Electron 创建的终端断言 open，实际为 lost。 | Electron 在引擎就绪前关闭，本次没有 UX09 业务采样。现有日志无法判定该退出的原因。 |
| U09 W1 HomeCLI | 18 格中 15 格通过，3 格在新建会话按钮的真实键盘焦点外观断言失败 | 原三格 1280×800 DPR 1.25 浅色、1920×1080 DPR 1.25 深色、1280×800 DPR 1 深色 200% 均通过；每格已有两次启动、菜单、多行与标签截图。本轮没有重跑其余 15 格。沿用 W1 原验收。 |

## 本票修改

- UX08 等待启动对话框完成退场，确认原分栏已激活、实际输入框有焦点，窄屏输入控制条已经出现。以焦点和最新 resize 两者中较晚的时点计算原稳定窗口，核对屏幕行位于终端容器内，再由键盘向原 PTY 输入采样命令。采样期间网格不变、实际 stty、WebSocket 网格、四向移动、拖动、缩放和末行光标仍分别断言。
- UX09 将两个 Space 的四个本地普通 Shell 终端改由获邀 Web 经原启动器创建，然后在 Web 和 Electron 上依次实走树、标签、分栏与刷新。桌面逐项核对 Web 创建的 sessionId、spaceId 和 terminalId。窄屏通过抽屉真实打开树，在检查工作区标签前关闭抽屉。依据为 `public-terminal-access.ts` 的 onLaunch / ownerOf，它按 Web 主体、资料库、会话代次和真实终端绑定校验字节流归属。无需修改该授权实现。

Modern Web Guidance 的焦点和布局指南用于核对窄屏活动控件与键盘采样时序。

## 本提交验证缺口

本执行者未运行单测、E2E、构建、类型检查或安装。表中结果均为 Lead 在列明的历史 SHA 上实跑，本提交尚待验证。Lead 定向复验可用：

```sh
pnpm e2e tests/e2e/workflows/workbench-baseline.spec.ts -g '普通 Herdr 事件拆分|U0 真实 PTY|UX08 实际 PTY|UX09 Space|UX10 按需启动器'
```

UX10 也调用了本次调整的启动对话框退场 helper。沿用既有 Linux 开发候选目录及官方宿主 HC 参数。W1 全矩阵如需同一候选证据，可单独选 `tests/e2e/workflows/ux-matrix.spec.ts -g 'U09 W1 HomeCLI 工作台'`。
