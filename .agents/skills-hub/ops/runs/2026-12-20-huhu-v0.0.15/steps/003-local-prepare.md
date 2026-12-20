---
format: ops-step-v1
run_id: 2026-12-20-huhu-v0.0.15
step_id: 003-local-prepare
recorded_at: 2026-12-20T06:20:46.417Z
writer: codex
---

# Windows 覆盖更新准备

当前电脑仅有一套面向所有用户的 HUHU v0.0.14。现场用注册记录和文件版本分别复核，手动安装需要 Windows 管理员授权。没有修改用户资料库或账户配置。原始安装程序先备份，摘要与上一版已核对的清单一致。

新版使用 [v0.0.15 的 Windows 安装程序](https://github.com/NAMEWTA/huhu/releases/tag/v0.0.15)。再次计算本机 SHA-256，与五份制品清单中的相应值相符。14:18 正常请求应用关闭，经原有保存退出流程结束，另行备份随包演示库 9 个文件，逐个核对内容。

14:18:16 通过 Windows RunAs 请求本次覆盖安装。授权窗口等待约两分钟后返回操作取消，安装未执行。回读程序与注册项仍为 v0.0.14，无安装程序残留。关闭后的 Preferences 和 Local State 内容均未变化。已告知用户需在系统弹窗进行管理员授权。
