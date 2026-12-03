# Task 07: 收件箱标签切回不重挂载（mo11 tab-inbox 长任务）
- 工作树/约束同 task04（不跑 E2E，不 commit，单测加锁单文件）。报告 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27p/report07.md`，完成输出 `DONE t27p`。
- **可写范围**：`packages/workbench/src/shell/AppShell.tsx` 中模块 pane 生命周期、`packages/ui/src/components/CrossfadeSwitch.tsx`，及对应单测。
- 背景：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27n/report05.md`。large Vault 下每次切回「收件箱」标签都有一个 120–140ms 输入任务：AppShell 只把当前普通模块放进 panes，离场 200ms 后卸载，切回重建 1,000 行 React 树。
- 要求：先查 workbench-interaction-motion 的 spec/design/decisions 对 mo01「模块保活」/标签生命周期的条文（以及 Mail 等模块已采用的保留型 pane），按条文让已打开标签的模块在切走后保留（hidden+inert，不卸载），关闭标签或切换 Vault 时释放；不改变转场时长与终态（200ms 同级交叉渐变）。若条文限定只保留特定模块，按条文给 Inbox 加入保留或说明为何不行。补单测：切走再切回不重新挂载组件、关闭标签释放、切 Vault 释放、焦点/滚动位置保留。注意内存：在报告里说明保留集合的上限与释放点（阶段二会测内存）。
