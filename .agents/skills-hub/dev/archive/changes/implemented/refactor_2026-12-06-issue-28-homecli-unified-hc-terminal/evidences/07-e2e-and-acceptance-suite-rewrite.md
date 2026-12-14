# 07 普通 Linux HC 终端

真实 Linux Electron 开发构建 `ae21e4b3` 以默认 Shell 和普通 Agent 环境各启动一次。界面配置的普通值由独立 Node 探针读回，核对三路 TTY、键入与粘贴、程序自己的无回显输入、终端尺寸、HC 持有的 PID 和参数。临时桌面的 Engine 确实退出，用户从工作台重启后取得新 Engine PID；原 HC 与终端进程仍在并可输入，退出码 17，探针只启动一次。该例用时 11.0 秒。实包及工具可见范围仍待最终候选。[用例及进程断言](../../../../../../../../tests/e2e/agents/linux-environment.spec.ts) · [复验日志](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/node-pty-restart.log)

首轮修正了 Agent 下拉可访问名称；第二轮发现对健康引擎调用 restart 会保持原实例，现已改为经该测试桌面的 Utility 进程身份确认故障并验证工作台恢复。[首次重启观测](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/node-pty-label.log) · [探针实施回执](../../../../../../tools/herdr-core/2026-12-10-seven-change-release/t2dx/report04.md)

## 12 月 10 日按用户定案复验

`170ca7ae3` 制品及 `8e1b40fef` 启动选项定位在真实 Linux 上核对键盘/粘贴、程序关闭回显、尺寸、Engine 进程重启后原 Core 与终端进程、退出码 17。[Electron 两条旅程](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ordinary-only-start-options.log)。同版本正式安装包尚待最终验收。

## Linux AppImage 普通终端

开发构建 `8213f4cf39650e86065ae607470062739a91814b` 的 x64 AppImage SHA-256 为 `d17168fdc9ed548a3d0bdc313d815e0fbc346347266a98dba268d0670abe891f`。使用独立桌面环境和临时资料库，普通变量、终端输出和重连读回通过。固定命令批准、单次启动与撤销另行通过。跨平台 CI 与正式补丁仍待验收。[安装包普通终端](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/appimage-editor-sheet-native.log) · [固定命令](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/appimage-editor-sheet-rule.log)

## 同一 AppImage 的六条安装包旅程

`04119c4e4` 的用例在上述 `8213f4cf3` AppImage 上串行通过 6/6，包括 CLI、SSH、任务派遣与恢复新资料库。旧用例将预览细节写入运行历史预期，同时假设 CLI 导出的数据包携带插件启用偏好。修订后的用例在各自入口核对原数据和回执。[完整 6/6](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/packaged-six-restored.log)

12 月 11 日补验桌面普通环境选中后取消，HC 清单不变；选择模板后仅在原工作区启动一次。固定命令在桌面批准、Safe 停用后仍在同一会话输出，撤销批准后保留原回执。两条分别通过 Linux Electron，PowerShell 分支仍待 Windows 验证。[普通环境与模板](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/a8-native.log) · [固定命令](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/plain-terminal-controls.log)
