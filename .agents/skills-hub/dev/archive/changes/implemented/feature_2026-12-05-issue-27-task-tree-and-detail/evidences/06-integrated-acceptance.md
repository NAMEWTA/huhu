# 06 桌面任务旅程与跨宿主验收

2026-12-10，在 Linux Electron 的开发构建 `9c32d34b` 上运行 tasks-layout 中分类轨道与关系图、键盘完成与只读行、分类色号分配、归属徽标与三种创建入口、父分类聚合与批选，5/5 通过。P03 的只读行由夹具替换列表响应，写请求计数来自真实浏览器。[运行日志](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/tasks-9c32-e2e.log)

在 `dc81584e` 的开发构建和已签原型以 1440×840 截取父分类 A 聚合与 T2 内联编辑，两个取证用例均通过。A 的三个未完成后代与列表一致，选择 T2 后保留左树、中间聚合和原行选中态。右侧可直接编辑正文及分类。实际产品的时间、标签及提醒按模块原有布局排列。截图用普通任务构造 T1 与 T6，T2 未配置示例提醒；截图用于布局对照。任务提醒改期的真实行为见 05。[四张原图](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/tasks-desktop-dc8158/) · [运行日志](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/tasks-desktop-dc8158.log) · [任务详情](05-inline-detail.md)

Web/H5 的 T2 过期冻结、同 Key 显式恢复、异 Key/Vault 隔离及窄屏返回仍待正式 Host。Android Chrome、iPhone Safari 真机按 G05 豁免。以上数据来自开发构建，最终同候选验收待执行。

在真实 Vault 创建根任务及评论后，以只读模式重开，同一版本的评论时间线仍可浏览。快捷键、圆圈与排期入口触发的写请求为零，任务文件字节与任务版本一致。[只读 Vault 桌面用例](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/read-probe.log)

P03 的最终夹具在可写 Vault 中实际写入未来版本的测试任务文件，Engine 回读 readOnly=true。该任务从根分类可见，键盘与鼠标均不能更改状态，详情保留原评论，评论和新建提醒控件隐去，快捷键后原文件字节保持一致。普通任务的完成仍只提交一次。用例 `ecfcf2f1` 在 `2e9256eb` 构建通过。[只读任务与键盘复验](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/task-ro.log)

2026-12-11，T7.2 在 `8213f4cf3` Linux AppImage 使用固定 Codex 完成后台派遣、原生问答、原会话继续、重试后一次结果与人工完成。另在开发桌面通过 G1 停用期间对账、AU13 受阻任务关联原派遣、NX10 从 CLI 建立任务到中心回执及人工完成。四项均通过各自的定向运行。[安装包 T7.2](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/pkg-native-unified.log) · [G1](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/g1-unified.log) · [AU13](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/au13-original-run.log) · [NX10](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/nx10-original.log)
