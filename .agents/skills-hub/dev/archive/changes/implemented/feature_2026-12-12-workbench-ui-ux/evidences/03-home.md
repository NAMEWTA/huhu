# U03 · 首页布局与快捷动作

[原票](../tasks/03-home.md) · [首批交回和后续清单](../../../../../../tools/herdr-core/2026-12-13-alignment/t2rn/report03.md)

2026-12-13 在 `alignment/ui@ee0d219e1` 核对 8 个文件差异。沿用六列网格和草稿。卡片按实际宽度调整，快捷菜单消费 U02 提供的已授权动作。窄屏挂载目前在布局效应中移动节点，需验证跨断点焦点、销毁和事件。待补逐项展开和中断逆放、相邻边光，以及原票剩余验收。四个 dashboard 单测、真实快捷菜单与桌面视觉未验收。

2026-12-14 Windows 接续。已核对[首页交回](../../../../../../tools/herdr-core/2026-12-14-alignment-win/t1d7/report01.md)的身份及提交 88a325f675b2e1e4b2792272fe112e66bbd129f6，14 个文件，git show --check 无异常。新增菜单逐项展开及逆放、表单归焦、邻卡边光、任务完成预览与撤销。等待 Lead 运行回执列出的六个单测文件和真实交互。notes.new 尚待 U04 注册，跨断点、销毁及任务卡离场与并发写入未验收。

## Windows 定向测试

在 9cd086e36 上分文件运行，首轮 dashboard-catalog 9、grid-sort 5、layout 6、quick 3、home-widget 3 项通过，dashboard-draft 4 过 1 败。新建目录处于 pending，点击被阻止。模拟目录就绪后，旧测试还假定按钮在编辑期间一直存在。42ebe165bd68f841ebb1e0ea23f92e56b1634a99 移除了启动按钮恒假的按下语义，断言切换到实际保存控件、离开后回到可编辑入口且未写入。dashboard-draft 再跑 5/5。原件在 temp/skills-hub/dev/2026-12-12-workbench-ui-ux/tasks/03-home/u03-win-*，含失败的 draft 与 draft-r1 和通过的 draft-r2。仅定向共 31 项，待真实入口验收。

### Windows P7 操作

b846a126e 构建，U17 win-p7-shell 的空资料库、菜单与草稿返回通过。目录搜索未清空时 Escape 先由搜索框处理，习惯异步回写前 check 立即读取选中态。win-p7-shell-r2 操作先清空再退出，并将打卡改成点击后等待选中且重载再核对，两例复测通过。
