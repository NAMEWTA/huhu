# 03 在工作区、终端与实包间核对会话身份

[Windows 联验结果](../evidences/03-sessions.md)。[共同规格第 4 节](../spec.md) · [终端](../../feature_2026-12-12-workbench-ui-ux/tasks/09-terminal.md) · [远程](../../feature_2026-12-12-workbench-ui-ux/tasks/10-remote.md) · [实包](../../process_2026-12-13-seven-integrated-verification/tasks/02-traces.md)

**前置。** 本批无其他组合票前置。工作台 09、10、12、13、14、16 提供确认范围内的产品入口。Lead 提供冻结版本的隔离 Core、可控 SSH 目标、实包和凭据夹具。复用七项 02 实包原件，性能 08 交实际采用的帧与恢复行为。在本机能构建的实包上执行对应验证。确实无法执行的按[本批范围](../validation.md#本批测试范围)标明原因，继续验证开发版及其余路径，开发版结果只代表开发版。

**执行。** 沿用[输入所有权](../../../../../../../../tests/e2e/agents/homecli-control-ownership.spec.ts)、[机器](../../../../../../../../tests/e2e/agents/homecli-machines.spec.ts)、[专业分隔条](../../../../../../../../tests/e2e/workflows/ui09-professional-tracks.spec.ts)、[SSH 工作区](../../../../../../../../tests/e2e/workflows/ssh-workspaces.spec.ts)与[Web 终端](../../../../../../../../tests/e2e/workflows/web-terminal-widgets.spec.ts)。缺失时补“同路径不同机器切换后只恢复获准会话”。

- [ ] 按 [U14](../../feature_2026-12-12-workbench-ui-ux/tasks/14-versioning.md) 与 U09 用[独立仓库](../../../../../../../../tests/e2e/agents/hc10-change-graph.spec.ts)分别打开 Git、同步、工作区与审阅图谱。选提交、点文件、沿父节点返回。比对引用、索引、工作树和推拉方向不变。机器间同路径隔离，权限变化不回显旧内容。
- [ ] 按 [U10](../../feature_2026-12-12-workbench-ui-ux/tasks/10-remote.md) 从 SSH 文件子目录经主机概况、设置、另一模块、第二主机回原会话，比对连接数、目标、草稿和远端目录。断开后仅清理对应会话。
- [ ] 两台目标同路径、兄弟目录、另一个工作树各准备独立记录。多页切换工作目录、项目和机器，核对可见范围、历史修订、预览关闭与原会话定位。无权、解绑、来源变化或断线时不给出错误的恢复成功。
- [ ] 从嵌套分屏进入等待中的 Agent，切到 Web 再返回。核实键盘、粗指针和触摸不误操作邻窗，草稿、比例、焦点、输出顺序及输入所有权保持正确。重连不另起进程，显式分支获得新 ID。对照受限主体，不能因看到标题而取得输入权。
- [ ] 对照同候选 package 模式的工作区创建和“代次 1”，确认实际打开目标与回执相符。再验传输取消、完整读回、撤权与锁定遮蔽。保险箱多账号切换后无旧明文，不能把保险箱秘密带入终端环境。证据只保留脱敏的关联标识、计数和摘要。
