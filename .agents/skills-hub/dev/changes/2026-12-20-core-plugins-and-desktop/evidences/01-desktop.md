# Windows 桌面、通知和顺序验收

Windows 11，基线 82ebca80 加本次产品差异，独立桌面、临时资料库。使用实际安装的 0.0.15 和工作区生成的 Electron 桌面版进行对照。无界面服务与客户端验证串行执行。

## 两次打开资料库

通过启动页所用的 `window.huhuHost.vault.open` 连续打开同一测试库两次，每次等待约 2.6 秒后关闭。HomeCLI 和自动化均启用。用 Toolhelp 进程快照和窗口枚举观察引擎子树，排除 Playwright 自己启动应用所用的 cmd。

| 版本 | 打开成功 / 失败 | Watchman 查询 | 版本和历史探测 |
| --- | --- | --- | --- |
| 已安装 0.0.15 | 2 / 0 | 2 次，伴随 conhost | 两次均观察到提供方和批处理启动 |
| 本次桌面构建 | 2 / 0 | 0 | 未观察到 |

基线命令为 `cmd.exe /c watchman --output-encoding=bser get-sockname`。Windows 直接使用文件监听原生后端。未捕获可见控制台帧，无法从采样推断用户桌面上的闪烁时长。该验证不覆盖用户显式运行的命令。未做启动耗时比较。

## 命中与回读

- 相同 1280 × 800 窗口，通知按钮宽 84、高 30。在高度中点沿水平方向采样，x 分别为 600、608、622、640、650、667、679。初始原生返回 1、1、2、2、2、2、2。修复后均为 1，外侧 525 和 708 仍为 2。两个构建的 CDP 点击都能触发，说明必须单独保留原生命中验证。
- `pnpm exec vitest run packages/vault/test/watcher.test.ts` 11 通过，3 个平台条件跳过。覆盖外写、删除、目录变化、回收站还原与轮询。
- `pnpm e2e tests/e2e/workflows/notification-island.spec.ts --workers=1` 1 通过。大屏鼠标与 320 像素触控分别点左中右、键盘切换、未读回读、主题、字形、大字号、滚动和刷新。
- 独立桌面单 worker 运行 `tests/e2e/window-chrome.spec.ts` 的 launch and workbench 用例及 `tests/e2e/workflows/plugin-center-layout.spec.ts` 两项，3 通过。96 DPI、最小窗口、长库名、标题栏拖拽与系统按钮、插件列表明暗六种密度组合、窄窗、停启后次序和快捷操作同步均通过。
- 首轮根 `pnpm lint` 发现迁入插件的按钮样式违反共享控件规则。删除该覆盖后复验通过。

- 临时库「山海笔记」中，先读取 10 项真实顺序，聚焦 MCP 管理的排序手柄按上箭头，刷新后复查 MCP 仍位于远程连接之前。公开图解使用操作前截图。
