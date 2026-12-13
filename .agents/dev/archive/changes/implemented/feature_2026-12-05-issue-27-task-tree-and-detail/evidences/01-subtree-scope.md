# 01 分类范围与任务投影验收

实现提交 `d9a01b768d39900a8d3eec41c52163010830e805`。Lead 核对 7 个变更文件和真实定向日志。父分类 A 的未完成集合含 T1、T2、T4，T3 进入完成组，图只补直接相邻的 T5。根计数包含引用未知分类的任务，其原始 folderId 保留。跨分类依赖的前置项先于后续项显示。[原票](../tasks/01-subtree-scope.md) · [逐项日志与回执](../../../../../../system/herdr-core/2026-12-05-four-issue-delivery/t2cz/report01.md)

Linux 逐文件执行 Vitest，task-lists 7 项、task-graph-scene 14 项、task-board 14 项、task-folder-views 9 项通过，合计 44 项。首次 task-lists 在收集前遇到同一检出正在写入的 #24 契约文件，文件就位后原命令重跑通过。

#27 02 接手引擎分类树。#27 03 在实际分类页面、图和批选入口使用同一范围，同时移除旧的直属浏览与排序入口。桌面/Web 交互、E2E、截图、构建和全量检查待后续票与整体验收。
