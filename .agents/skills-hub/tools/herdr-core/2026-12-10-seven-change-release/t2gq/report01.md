# t2gq · UX08 / UX09 回执

提交 `fe8dff7bcd82f8b1781333461bb414a5f30eb74b`，分支 `batch/seven-web-pty-fit`。唯一改动文件为 `tests/e2e/workflows/workbench-baseline.spec.ts`。

## UX08

核对候选 `04a71205e703b16ae6cbafcf4933344a141b9dd4` 的 repaired/report.json、阶段 JSON 和 error-context。Electron 13 阶段的控制连接、渲染行数与普通 shell 的 stty 尺寸相符。Web 已写出的 8 阶段也相符。拖动前为 3 行 94 列，拖动后为 5 行 94 列，末行命中 xterm。后续 Web restored、viewport、font 尚无样本，两个 zoom 阶段只在 Electron 执行。本轮该 spec 设置 trace off，两个用例均无 trace.zip。

失败位置是还原同级分栏后的控制连接网格比较。此时原分栏已可见，激活的仍是同级分栏。窄屏输入控制条只在激活的可输入终端占用布局高度。旧比较在重新聚焦之前取得 7 行；此前的 5 行是在控制条可见时取得。此处尚未执行 restored 的 stty。已核对 ScopedTerminal 的控制条、纵向 flex、TerminalView 的 ResizeObserver、FitAddon 与控制连接的 resize。现先通过原 verify 重新聚焦并取得 restored 的真实样本，再与拖动后的完整行列数严格比较。键盘输入、普通 HC PTY、末行及光标字符和命中断言均保留。

## UX09

同轮 Web 在首个「新建会话」按钮禁用处超时，Electron 随后读到 0 个会话。启动按钮检查 HC 在线状态；桌面打开 HomeCLI 会准备 HC，Web 首先进入时缺少这一步。沿用 web-terminal-widgets 的宿主准备方式，桌面执行 homecli.runtime.prepare，Web 经现有 helper 确认同一 Core 已连接，再通过 Web 原启动器创建两个 Space 下的四个终端。双端树、标签、分栏、刷新、会话及终端身份检查保留。

## 自查

已执行 Modern Web Guidance 的 search 与 retrieve，并核对终端和控制条的实际布局。git diff --check 和 git show --check 均通过，提交后工作树干净。

## 未运行的验证

按派发约定，本次未运行单测、E2E、类型检查、构建或打包。上述阶段数据来自原候选。新提交的双端运行结果待 Lead 复核，定向入口为：

```sh
pnpm e2e tests/e2e/workflows/workbench-baseline.spec.ts -g 'UX08 实际 PTY|UX09 Space 树'
```
