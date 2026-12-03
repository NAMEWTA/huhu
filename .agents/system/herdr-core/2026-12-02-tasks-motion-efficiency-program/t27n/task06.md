# Task 06: 收件箱新建与筛选弹窗按原型 v2 落位（motion-05-new / motion-05-filter）
- 工作树/约束同 task04。报告 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27n/report06.md`，完成输出 `DONE t27n`。
- **可写范围**：`plugins/inbox/src/ui/**` 与对应单测（AppShell/CrossfadeSwitch 归 t27p，不改）。
- 依据：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27p/report04.md` 中 motion-05-new / motion-05-filter 两行（实际实现在 InboxModule 的 EditDialog/CaptureBodyInput 与 FilterDialog）；并排图 `/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/pairs/motion-05-{new,filter}.pair.jpg`、原型 `prototype/inbox.js:147、:170`、`workbench.css:79–87`。新建：编辑区约 82px 高、去掉原型没有的说明行（富文本能力保留）、接入 t27p 已提供的 compact Dialog；筛选：compact、Select 清晰描边与右端箭头、底部按钮间距按原型。
