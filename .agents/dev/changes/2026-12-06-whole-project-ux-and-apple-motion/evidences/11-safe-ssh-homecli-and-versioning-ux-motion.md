# 版本历史桌面开发验证

Linux Electron 制品 `59aa55fe` 上，用户从历史修订打开含 `#` 的原名笔记，批量暂存两个文件、取消暂存再提交，并在换主题后保留原提交选择。该旅程 1/1 通过。首次失败时界面显示零个暂存项，而 Git 索引已有两项。向无关路径追加资料库数据库排除规则导致 `git add` 以非零状态退出，修复后核实界面回执、磁盘索引及提交正文。Web 返回焦点、Safe、SSH 和 HomeCLI 的同候选验收待完成。[桌面运行](../../../../../temp/dev/2026-12-10-seven-release/git-stage-fixed.log) · [实施回执](../../../../system/herdr-core/2026-12-10-seven-change-release/t2dx/report08.md)

`6658fd8d` 的四项桌面回归均通过。覆盖同步设置中对不同 HTTPS 目标的认证配置、末次保存后切库及重开的修订序列、从历史恢复并暂存提交，以及真实本地远端生成冲突后的逐块解决与推送。[四项桌面结果](../../../../../temp/dev/2026-12-10-seven-release/versioning-shell.log)
