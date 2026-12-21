# 01 再次启动回到资料库

[来源](../source/annotations.md)和[规格](../spec.md)覆盖图 1，A。依赖已有运行环境与[原型 v1](../prototype/index.html)，不依赖其他票的新增接口。由本轮负责人在同一任务树串行完成。

## 实施和边界

桌面进程、vault-session、LaunchPage、启动页样式与导览。成功回执后原子记录一个路径、ID 和打开模式。明确关闭时清除。 直接替换旧路径并检查所有消费者，权限和原数据保持不变。

## 验收

vault-session、tour-entries、隔离桌面同配置两次启动，替换路径、关闭、只读与显式覆盖。更新 README 的启动说明。 对照规格中的保留操作和错误恢复，用测试资料库记录实际结果与未覆盖范围。报告归 evidences/01-vault.md，原件按 Change 名保存在忽略目录。
