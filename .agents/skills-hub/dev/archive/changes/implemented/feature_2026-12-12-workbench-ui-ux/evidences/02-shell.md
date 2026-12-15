# U02 · 外壳和主题导航

[原票](../tasks/02-shell.md) · [源码交回](../../../../../../tools/herdr-core/2026-12-13-alignment/t2rn/report02.md)

2026-12-13 在 `alignment/ui` 回读启动页、ModuleRail、抽屉、快捷动作和外壳差异。提交 `3aea5f3a6`。功能栏底色和选中态取主题变量，未读点取授权摘要，分组独立滚动。抽屉含 820px，手机标签最大宽度为 560px。U03 接收 useQuickActions 菜单和窄屏停靠位置，U04 仍须接通 notes.new。

同检出含 U01、09 在途差异。用 `pnpm exec vitest run` 逐文件验证 slide-drawer 15、app-shell-motion 23、tour-entries 3、system-motion 15、plugin-center 7、workbench-plugin-filter 1，合计 64/64。原件目录为主检出 `temp/dev/2026-12-12-workbench-ui-ux/tasks/02-shell/ui-<用例文件主干>/`。

待验收真实明暗主题、四套配色、窄屏双向切换、键盘焦点、浏览器权限、桌面窗控与 U17 动效。还须核对既有窗控颜色及所有模块的媒体查询模拟。

[独立审查](../../../../../../tools/herdr-core/2026-12-13-alignment/t2s9/report05.md)提出两个键盘及断点反例。820 到 821 切换可能取消已选动作，560 边界可见页签与 aria-expanded 可能不同步。需增加快速跨越和焦点交接测试。

### Windows P7 操作

b846a126e 构建，U17 win-p7-shell。新用户启动、三页导览、完成与跳过归焦、原生窗口下限及六档内容视口恢复通过。window-819 图片像素宽度与参考不等，未将该图计入同配置比较。
