# P39 插件中心导航回执

t2dp 已完成 task04，提交 `842ec64d720541515dd6e68c1c2cc5e6abe4f6ec`。仅修改 `tests/e2e/shell.spec.ts` 的 openPlugin 夹具。

## 定位

Lead 的 task-command-results 中，P39 已在启用和首次恢复后实际打开“新建任务”、核对焦点并取消。第二次停用后，测试点击工作台首页，完成停用卡片及 PLUGIN_DISABLED 断言。此后 trace 记录了 plugin-center 的 isVisible 检查，下一项直接点击“内置”来源标签并超时，其间跳过了前三次成功返回时的插件中心栏按钮点击。

CrossfadeSwitch 在退场动画中保留旧页面并设为 inert 和 aria-hidden。此时容器仍可满足 isVisible，来源 tab 已经退出可访问树。AppShell 的功能图标栏用 aria-current=page 标记当前模块。插件中心是该栏的独立入口，“插件来源”位于插件目录内。

## 修改与复验

openPlugin 读取“功能图标栏 → 插件中心”按钮的 aria-current；需要返回时点击按钮，等待其成为当前页，再通过原来源 tab 和插件行打开详情。启停、命令执行及后台投递断言全部保留。

已核对既有 trace 与实现，并通过 git diff --check。本轮仅修改 E2E 夹具，未运行单测、构建或 E2E。请 Lead 在包含 61de105b 产品构建的候选上，使用本提交的用例运行 `pnpm e2e tests/e2e/shell.spec.ts -g 'P39 插件开关与后台计数' --workers=1`。

Lead 已用含真实命令修复的 98221e20 桌面开发产物及 842ec64d 的 spec 复跑 P39，1/1 通过、耗时 40 秒。P04、P29、P38、P42、P36/P37 的 Linux 定向记录另见分票报告，P40 等待公开 Host。
