# 03 桌面启动菜单选择普通环境

集成构建 `f4d10822` 含菜单提交 `1b60ace8` 和引擎提交 `8445fb04`。启动菜单按所选程序列出普通配置，携带配置 ID 和修订提交。43 项组件断言通过。普通 Shell 的键盘用例在真实 Linux Electron 选择主题后读到相同的普通输出，另一窗口改动配置后，原工作区和布局保留。默认项、窄窗口与修订冲突均在这条用例中跑通。此票仍有已存凭据配置的入口待定。[实施回执](../../../../../../tools/herdr-core/2026-12-10-seven-change-release/t2dx/report02.md) · [桌面运行](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/menu-desktop.log)

Linux 普通 Agent 用例由 `21f51a80` 改接可见表单。选择 Codex 时产品已展开启动选项。隔离 HOME 只从系统目录查找命令，并使用指定的 HC 与测试程序绝对路径。一次早期运行继承了宿主版本管理器的 PATH，版本探测反复创建子进程。Lead 已停止该测试的进程并清理两份残留临时 HOME。修正后在独立桌面、无 Secret Service 的条件下，编辑普通变量，点击一次启动，进程报告三路 TTY、收到新值，随后从工作台键入 q 并观察到同一终端以 17 退出。该用例 1/1 通过。实包验收和共享工具访问矩阵留在 07/08。[真实 HC 与键盘结果](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/plain-launch.log)

## 12 月 10 日按用户定案复验

启动环境选择在工作区的启动选项中，冲突保留原工作区。[组件 49/49](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ordinary-only-ui.log)，[Electron 实际选择与重连 2/2](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ordinary-only-start-options.log)。
