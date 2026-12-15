# U10 远程

[Windows 联合结论](../evidence.md) · 下文按实施和复验顺序保留各轮结果。

[原票](../tasks/10-remote.md) · [Windows 实施回执](../../../../../../tools/herdr-core/2026-12-14-alignment-win/t1d8/report03.md)

2026-12-14。已核对派遣、提交范围和 git show --check。87ed3cc2ee29d974e273f64a8e03b1d2355b677a 交回主机、会话、文件视图及断开确认等 13 个文件。需核对 prototype-workbench 旧断言及回执列出的影响。 回执中的定向单测、E2E、同视口视觉对比和独立审查均待执行，未签收。

## Windows 首轮

501122e80 将 Playwright 的 Home 下限同步到 290px。win-connection-drawer 12/12，win-workbench-motion 和 win-host-sidebar 因 SshModule.tsx 回调少右括号，收集失败。2e39e99fe 修复。-r1 分别为 12/12、16/17、4/6。三例均因窄屏媒体查询夹具仍使用小于 820px 而未进入实际组件的 max-width 分支。228e1dd50 同步两文件的媒体模拟，保留焦点、节点及工作区断言。原件在 temp/skills-hub/dev/2026-12-12-workbench-ui-ux/tasks/10-remote/。

win-workbench-motion-r2 17/17，win-host-sidebar-r2 6/6。合计三文件 35 项通过。动效中的主机目录排序、快捷命令排序与主机导入仍出现 React act 警告。实际隔离端、视觉、运行轨迹及独立审查尚未验证。

2026-12-14。[复核修复交回](../../../../../../tools/herdr-core/2026-12-14-alignment-win/t1d8/report12.md)，380e45f84，待定向和真实入口复测。

### Windows 第二次整合

43220654da9ba424a61c8a00a30487777772c2cd。原件 temp/skills-hub/dev/2026-12-13-program-system-alignment/integration/windows-1214/merge-ui2/，各子目录保留 argv、head、tree、run.log、exit。ssh-motion 选 4 过 3，另 14 项未选。失败用例取了标题栏的“关闭”，实际取消了操作。改为点击底部动作区，ssh-r1 所选 4 项通过，包括在连接变化后拒绝并保留原标签、请求未包含新增会话。ssh-pref 选 1 过 1，另 1 项未选。ssh-domain 3/3，ssh 类型通过。真实往返另验。

## Windows 具名主机初始化诊断 · 交回待验

[原票](../tasks/10-remote.md) · [Windows 实施回执](../../../../../../tools/herdr-core/2026-12-14-alignment-win/t1dc/report02.md)

2026-12-14。已核对派遣、提交范围和 git show --check。只读顾问核对两条配置路径，建议区分仅本次输入与 Windows 持久化，仍须真机验证。 回执中的定向单测、E2E、同视口视觉对比和独立审查均待执行，未签收。

### Windows 本次连接与持久化分开验证

win-p7-sessions 首轮两项在设置持久化密码时报告 SSH_AUTH_FAILED，本机受保护的凭据存储不可用。联合临时目录 integration/windows-1214/keyring-isolated 下的 check.cjs 只针对新随机命名空间和随机条目，Node 24 同安装的 @napi-rs/keyring 能加载，两个全新标识均在写入时报 Windows error code 8，均未写成。未读取用户已有条目，不据此解释系统错误的具体成因。持久化不计通过。

win-p7-sessions-r3 关闭 trace，两项均通过。针对回环夹具仅保存主机定义，每台独立随机口令，在核对指纹后本次提交，无预置秘密。创建与编辑取消不写、不连接；双主机往返保留原 SFTP 路径、终端草稿和连接身份，断开仅清理指定会话。保留相同产品交互与连接计数。

### Windows 断点、授权和隔离传输

首轮 U16 在 820px 按旧预期查常驻栏。以 821 → 820 → 819 → 820 → 821 明确检查抽屉、Esc 归焦和常驻栏，独立 Web 清楚显示授权只读，桌面修改后勾选与清除同步，dev-f1f70fe92/03-lead 两项通过。测试路径位于整体编排原件目录 integration/windows-1214 下。

四跳夹具在 Windows 尝试用文件路径监听时 EACCES。用同一临时目录标识映射本次运行的独占命名管道，仍保留各跳受限的目的映射。05-unit-0 为 6 过，两个目标端尚用文件路径，05-unit-1、2 各失败 1。复用夹具方法后 06-socket-1 为 1 过、06-socket-2 为 7 过 1 跳。02-mirror 的四跳交互通过，仅用本次临时副本与合成数据，不证明 Windows 受保护存储可用。

### Windows 面板与目录回焦 · 2026-12-15

联合 freeze-92ea5b2a9/11-ssh820，真实 Electron 819 和 820 均打开主机目录，从搜索框 Escape 关闭并回焦，821 恢复侧栏且命令面板可用。1/1。P05 按 [只读诊断](../../../../../../tools/herdr-core/2026-12-14-alignment-win/t1fn/report01.md)核对默认分栏。freeze-7eaf33526/11-synthetic 回宽后多点一次收起文件，dev-196bc2f31/p05 误等隐藏。去掉该点击，直接核对 split、已展开、停靠位置、原路径和新页签。freeze-92ea5b2a9/p05 1/1，隔离凭据副本。两档初次 38.36%，全高后 380 和 420 宽均为 297 / 387 = 76.74%，保留 75% 要求。原生凭据存取未通过。

### Windows 输入走查

freeze-c1732515f 的 walk9-fixture 已连接但测试端 /usr/bin/script 不存在。按 H6.4 的 Windows 分支，用指定 Git Bash 执行回环输入并处理回车。walk9-ssh 因用户要求避免前台干扰而主动中止，未采结果。walk9-ssh-iso 在单独 Windows 桌面重跑四宽，4/4。分栏后两会话 ID 不同，取消结束与取消断开后均保留，原终端可响应输入，确认后会话归零。使用测试保护实现，Git Bash 管道不模拟全部 TTY 特性。
