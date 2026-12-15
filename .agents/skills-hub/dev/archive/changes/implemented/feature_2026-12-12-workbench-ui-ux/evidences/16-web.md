# U16 浏览器与触屏

[Windows 联合结论](../evidence.md) · 下文按实施和复验顺序保留各轮结果。

[原票](../tasks/16-web.md) · [Windows 实施回执](../../../../../../tools/herdr-core/2026-12-14-alignment-win/t1d8/report09.md)

2026-12-14。已核对派遣、提交范围和 git show --check。9bcee6ea5 已交回窄窗输入、抽屉、焦点与触屏边界。移动真机原生行为不在本机范围。 回执中的定向单测、E2E、同视口视觉对比和独立审查均待执行，未签收。

2026-12-14，Windows，temp/skills-hub/dev/2026-12-12-workbench-ui-ux/tasks/16-web/。win-viewport 2/2、win-host 3/3、win-shell 选中 5/5。仍需实际网页、桌面读回及触摸模拟，未测真机。

### Windows 独立浏览器

构建 b846a126ee978a9c8099fb5674f5bfb3b973acf7，U17 临时目录 win-p7-web-r2，17/17，独立 Chromium，触屏仅仿真。真实 Host 配对，桌面浏览器工作台与任务历史回退，320、390、768，抽屉、导览、快捷操作、通知、卡片参数、14 个非首页模块进出。任务录入后由桌面查询唯一同名任务，核 ID 再触屏打开，双账号逐层返回并手动锁定，终端展开 Agents 空列表后从隔离历史打开并返回。首轮 win-p7-web 16/17，笔记列表遮挡导航，补等文件树及点击原抽屉关闭。33 个入口已保存实图和元数据，详见 [U17](17-integration.md)。不外推到实体设备、LAN 或安装包。
