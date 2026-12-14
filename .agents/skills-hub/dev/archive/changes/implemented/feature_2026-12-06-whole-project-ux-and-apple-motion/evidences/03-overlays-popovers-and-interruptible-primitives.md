# UX03 浮层翻转、退出和焦点归还

`425677a8` 包含共享锚定浮层、键盘菜单、对话框中断、抽屉和主从手势、全局主题提示及四项旧控件清理。实施者逐文件跑过 114 项定向用例，末次变动涉及的两份文件再跑 19 项。首次 UI 类型检查发现抽屉指针元素类型不符及测试使用了超出项目编译目标的 Promise 方法，两处已修复。Lead 在 `03de1b5d` 复验 `@huhu/ui typecheck` 通过，并重建桌面。[实施回执](../../../../../../tools/herdr-core/2026-12-10-seven-change-release/t2dv/report02.md) · [首次类型检查](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ux03-types.log) · [修复后类型检查](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ux03-types-fixed.log)

Linux Electron 上在窗口右下角打开标签菜单，连续五次打开、跳到尾项、Esc 返回原按钮。任务编辑器里的日期弹层能显示完整网格，第一次 Esc 归焦日期，第二次才退出编辑器并归焦新建按钮。最终开发构建 `03de1b5d` 的该旅程 1/1 通过。包清单与锁文件移除了已失去直接调用方的两项 Radix 依赖。390px 公开 Web 真实触摸事件仿真仍待 Host 接线。宿主统一挂载和各模块实例删除在 UX04 及后续采用票验收。[桌面日志](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ux03-final-electron.log) · [构建记录](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ux03-final-build.log)

## 公开宿主开发验证

公开工作台的触屏抽屉通过真实浏览器输入完成拖动取消、恢复和左缘返回。修复 4e837d7ad 保留纵向滚动和缩放，仅由当前持有指针的抽屉处理捕获丢失。[实跑日志](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/drag-capture.log)
