# 03 在所选工作树可靠地启动 Agent CLI 或 Shell · 验收报告

**整合候选验收通过（Linux），原型截图对照完成；实机独立服务器上的 `hc get` 核对未验证。** 实现位于 `hc/core`：`5ad5a672`（启动回执含机器、Core、地址、进程代次、Space 和检出；幂等重试；「待核对」）、`2c2db0a5`（搜索框 Esc 关闭表单）。

## 分支定向验证（2026-12-04，Linux，Lead）

`2c2db0a5` 上通过的用例：

- 「hc03 A2 主树 Shell 与关联检出 Agent 在原 Space 分别落位」
- 「hc03 A7 超时与布局冲突核对原终端，切回 Space 和重新落位不重复启动」
- 「hc03 A8 本机模板回到发起 Space，取消受保护环境保持 HC 清单」
- 「homecli Codex 启动菜单在 1280 和 1440 宽度保留完整顶栏和原生单选控件」

[摘要](../../../../../../../../temp/skills-hub/dev/2026-12-03-homecli-persistent-spaces/lead/t2bk-05/summary.txt)

- **Esc 修复：** `7b0d186e` 上按 Esc 不关闭表单。原因是非空搜索框把 Esc 用于清空搜索。`2c2db0a5` 改为交给 `requestDialogClose`，并补了定向单测。
- **启动表单同步：** `7b0d186e` 上 acceptance 的 ACC-AG-11、「homecli 新建会话…」「homecli 智能体设置页…」和 UX10 通过。U09 矩阵与 linux-environment 在定向运行中因环境开关跳过，由最终候选覆盖。

## 整合候选验收（`1cf89f5d`，2026-12-04，Linux，Lead）

- hc08 双隔离 HC 用例和候选包 `homecli` 模式核对启动回执中的机器、Core、地址、进程代次和检出，重复请求只有一次 `terminal.run`。独立测试服务器上用 `hc get` 逐项核对 cwd 与 `huhu.space` 标签未做。
- 原型 v5 对照：`stage3-launch` P1（多出 Pi 图标，Shell 选中底色偏米色），`stage3-empty` PASS。[第八轮评审](../../../../../../../../temp/skills-hub/dev/2026-12-03-homecli-persistent-spaces/visual/reviews-r8/b1.md)
- 全量候选结果见 [08 组合验收](08-integrated-acceptance.md)。

[任务与验收条件](../tasks/03-checkout-launch.md)
