# 03 · 终端、SSH 与 Git

[原票](../tasks/03-sessions.md) · [U09](../../feature_2026-12-12-workbench-ui-ux/evidences/09-terminal.md) · [U10](../../feature_2026-12-12-workbench-ui-ux/evidences/10-remote.md) · [U14](../../feature_2026-12-12-workbench-ui-ux/evidences/14-versioning.md) · [操作和断言](../../../../../../../../tests/e2e/workflows/p7-sessions.spec.ts)

2026-12-14，Windows。阶段结果，未冻结。原件 temp/skills-hub/dev/2026-12-12-workbench-ui-ux/tasks/17-integration/，各轮查 head、changes、run.log 及 product。下表列出不同阶段通过的操作，不合并计作同一候选。

| 轮次 | 实测结论 |
| --- | --- |
| win-p7-sessions | 4/9。文件版本只保存一次，比较取消后原行归焦。原目录恢复、收起后定位和显式分支分开核对身份。相同目录和原生 ID 的双机历史互不混淆。Agent 列表与等待输入回原终端。 |
| r2 | 所选三条均失败。保留诊断与截图。 |
| r3 | 2/2。主机维护取消不连接或保存。两台隔离 SSH 主机切换后仍有 SFTP 子目录、草稿和连接身份。仅本次输入，系统受保护存储错误单列于 U10。 |
| r4 | 1/1。工作目录、工作树、项目及整机历史范围，缺少来源不启动。 |
| r5 | 0/2。双仓缩列时光标行被裁，机器管理取消后未归焦。 |
| r6 | 1/2。5b41be61a，双仓工作区、审阅、Git 与同步切换返回原对象，核对无提交、推拉或草稿丢失。机器管理已归焦。第三栏控制连接收到了首包，屏幕没有提示符。 |

仍须复核三分栏、接管与受限主体，以及实包工作区启动、传输中断和保险箱隔离。

### Windows R7

win-p7-sessions-r7 在主树 bd2919602 上复现双仓通过、Space 失败。第三栏 xterm 首行与局部画布的交集为零。原失败后滚动画布即可看到提示符。诊断详见 [U09](../../feature_2026-12-12-workbench-ui-ux/evidences/09-terminal.md)。

### 三栏切回实测

0adf9d232 的 U17 win-p7-sessions-r9 双仓通过，三栏切回失败。逐栏通过真实快捷键定位，三份草稿均唯一且内容完整，但绘制光标在第 1 行第 64 列，实际末尾在第 2 行第 5 列。win-p7-cursor 同版本另用临时副本，只输出隔离本地 Shell 首包的数字定位参数。64 列重连均含 CUP 1;69H，直接作用于窄网格将被截到末列。回收临时用例，原件和对照留在该目录。

### Windows 重连复验

765d1a4418f2577aa196c5aec1bb0feaf4f453e6 的 U17 `win-p7-sessions-r10/run.log` 两例通过。双仓工作区、审阅与 Git 返回原对象，未提交、未拉取或推送。取消新建工作树和关闭后，原三栏切出再切回，逐栏保留原会话和代次，各自唯一命中 68 字符，64 列时绘制光标与草稿末尾均为零基 (1,4)，第三栏持焦。此结论限于 Windows 本地 Shell。

### Windows SSH 与终端补验

freeze-92ea5b2a9 的 11-ssh820、p05 分开核对 819/820 和 380/420 宽度，Escape 后焦点回到列表。前者为正常构建，后者仅在临时测试凭据副本验证。真实系统凭据写入返回 Windows 错误 8，不能推断系统存储可用。PowerShell 中断首轮 diag-hc 调用约 10.5 秒后报 HERDR_UNAVAILABLE。按本地 Core 的 interrupt 协议指定观察上限 2 秒，本机和目标工作区共用该入口。controls-red-1 两例失败后 controls-green-1 16 通过、1 条件跳过。待复查真实进程与键盘树导航。

freeze-92ea5b2a9/probeTree 的 End 已到 756/756，真实活动行纵坐标 881.5–909.5，外层可见区却只有 426–753。按实际键盘焦点最小滚入，跳过占位行。tree-red 失败、tree-green 7/7。probePi 确认工具页签已选、面板尚未出现，改按选中状态打开。pi4 同名歧义，pi5 命中过期修订提示。pi6 Windows 本地 Pi + HC 20.6 秒通过。按原生 ID 分辨同名分支，在右栏恢复，焦点转到分支后换 Space 从整机范围定位回原分栏，保留两个运行会话。真实副本被替换时拒绝定位、恢复和再分支，普通 Pi 重放后共三个会话。测试仅在明确拒绝旧修订后按界面刷新。

### 3dffbba2f 复验

11-hc 两条无重试通过。A6 在 17.1 秒内接回原终端、中断 60 秒前台操作后同 PID 返回标记、取消终止仍运行，另行确认才结束。hc02 的 End 末行实际持焦、挂载并进入视口，ArrowUp 选择正确文件，后段工作树创建与移除仍属原 Space。该轮预览后另有脚本滚动，不能证明预览未跳顶。[独立复核](../../../../../../tools/herdr-core/2026-12-14-alignment-win/t1fq/report01.md)要求去掉补滚，并核对上一行入视口。hc10-change-graph 三条原生复验、versioning-ux11 四条常规通过。ssh-workspaces 首轮 1 条原生通过，14 条需凭据副本，另 2 条条件跳过，单列 Bash 补验。

### Windows c1732515f 的回接补验

freeze-c1732515f/11-hc 按 t1fq 的问题复验。预览后没有执行脚本滚动，上一行也在可见范围，后续仓库断言保留。22-bash 用本机 Git Bash 启用 H6.4，系统存储写入失败。bash-fixture 仅用临时保护实现持有随机测试凭据，同一 Git Bash 完成初始目录跟随、输入时取消、换栏隔离，1/1，16.1 秒。不覆盖系统存储。

### Windows 本机成品

联合原件 freeze-7ea92b923，15-packaged 指向实际 win-unpacked/HUHU.exe，4 过、1 失败、1 个 Linux 凭据场景跳过。笔记任务与导出、临时主目录准备 HC 和 Shell、CLI 与技能、自动化派遣一致性通过。SSH 在 ssh.hosts.configure 返回 SSH_AUTH_FAILED，本机受保护的凭据存储不可用，尚未发起模板导航。未将此项计为通过。

在相同二进制和独立随机密码回环主机上，沿用 P7 一次性密码。临时脚本副本在 15-one-time 中等待输入框超时，工作区需要主动点击“继续交互认证”。15-one-time-workspace 通过 1/1，执行 9.8 秒。未保存密码。核对模板可见、代次 1、运行 ID、指纹信任、终端回显、SFTP 文本、转发端口独占、断开及退出后释放。原用例和替代用例分开记录，补验用例文件与执行参数保存在同名目录。不推断此前 AppImage 超时的唯一原因。
