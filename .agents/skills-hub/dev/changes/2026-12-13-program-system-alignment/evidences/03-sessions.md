# 03 · 终端、SSH 与 Git

[原票](../tasks/03-sessions.md) · [U09](../../2026-12-12-workbench-ui-ux/evidences/09-terminal.md) · [U10](../../2026-12-12-workbench-ui-ux/evidences/10-remote.md) · [U14](../../2026-12-12-workbench-ui-ux/evidences/14-versioning.md) · [操作和断言](../../../../../../tests/e2e/workflows/p7-sessions.spec.ts)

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

win-p7-sessions-r7 在主树 bd2919602 上复现双仓通过、Space 失败。第三栏 xterm 首行与局部画布的交集为零。原失败后滚动画布即可看到提示符。诊断详见 [U09](../../2026-12-12-workbench-ui-ux/evidences/09-terminal.md)。

### 三栏切回实测

0adf9d232 的 U17 win-p7-sessions-r9 双仓通过，三栏切回失败。逐栏通过真实快捷键定位，三份草稿均唯一且内容完整，但绘制光标在第 1 行第 64 列，实际末尾在第 2 行第 5 列。win-p7-cursor 同版本另用临时副本，只输出隔离本地 Shell 首包的数字定位参数。64 列重连均含 CUP 1;69H，直接作用于窄网格将被截到末列。回收临时用例，原件和对照留在该目录。
