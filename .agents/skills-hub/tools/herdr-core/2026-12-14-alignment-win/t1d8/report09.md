# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win
- terminal_address — t1d8
- task — task09.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1d8\task09.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1d8\report09.md
- 业务验收报告 — D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-12-workbench-ui-ux\evidences\16-web.md（预定位置，留给 Lead 维护）
- 执行结果 — done（U16 代码及定向用例已交回，待 Lead 验证和验收）

## 成果与运行指针

Windows 本机 Core，HC_TERMINAL_ID=t1d8。已核对 topic.md、manifest.tsv 中的 active 记录和 task09.md。代码目录 D:\Document\code\huhu\temp\skills-hub\worktree\alignment-ui，分支 alignment/ui。派发基准 12054126f907efe61f847322fc4004fe614fdd4a，提交 9bcee6ea5d328d961c374b7319c481ee14e10e01。按任务指定的环境变量和 git -c core.symlinks=false 工作。提交前对本票列名路径执行 diff --check、diff --cached --check，均通过。使用 commit --only 提交，提交后本票 13 个路径无未提交改动。无附件。未改桌面窗口下限、模块局部布局、工作台加号实现、设置等 U15 代码、tests/e2e/shell.spec.ts 或业务报告。未派发、合并、推送或清理。

按主树 tasks/16-web.md、J17–J20、D01–D05、设计 06.3–06.5、M03–M05 及 P7 的 scenes.js、shell.js、layers.css、modules.css 核对场景和范围。实现前依 zh-modern-web-guidance 使用本机缓存的 Modern Web Guidance 完成 search 及 retrieve，查阅响应式布局、导航抽屉、焦点、触摸目标、表单和缩放。复用现有 useNarrowNavigation、SlideDrawer、功能栏、分段、离场守卫、Web 会话和本机草稿边界。

- 网页入口请求软键盘弹出时调整布局视口。在仅缩小可视区的浏览器中，按实际可视高度调整根容器并将正在编辑的字段滚入可见区域。双指缩放时不跟着缩小布局，没有 VisualViewport 时保留原生尺寸。登录页可独立滚动，短窗减少顶部占用。错误与密钥输入关联，失焦时归还输入焦点。保留原密钥处理与会话退出流程，未增加桌面依赖。
- 外壳保留 ≤820px 抽屉和 >820px 常驻栏。抽屉退出时跨越断点，已确认动作只消费一次，单纯打开或取消不触发跳转。抽屉尺寸变化时让焦点项保持可见。工作台和二级导航统一使用栏底色、正文色、选中底片、图标与末端圆点。长标签可折行，底行动作在可用宽度不足时可换行。
- 单测覆盖视觉视口缩放、软键盘高度变化、无接口回退、监听清理，以及抽屉开合中跨断点对选择和取消的影响。Playwright 补齐 Web 快速录入、未保存标题跨宽度继续输入、同库桌面回读、两级导航与浏览器返回、四主题浅暗对比度、侧栏调宽保留、登录失败和短窗菜单。用例保留真实入口和可见性断言。

### 提交文件

- apps/web/index.html
- apps/web/src/main.tsx
- apps/web/src/session-screen.css
- apps/web/src/session-screen.tsx
- apps/web/src/viewport.ts
- apps/web/test/viewport.test.ts
- packages/workbench/src/shell/AppShell.tsx
- packages/workbench/src/shell/shell.css
- packages/workbench/test/app-shell-motion.test.tsx
- tests/e2e/workflows/h5-navigation.spec.ts
- tests/e2e/workflows/t3-ui-04-shell.spec.ts
- tests/e2e/workflows/ui09-touch-targets.spec.ts
- tests/e2e/workflows/ux-shell-workbench.spec.ts

## 阻碍与接续

- 实施范围内无待合并共享文件。未实跑产品，尚无对比度数值、命中测量、截图、浏览器会话或同库回读的通过结论。
- Lead 按 P7 固定视口、数据、字体、缩放与滚动位置，对照 web、web-tasks、phone-drawer、phone-task-detail、phone-settings-nav、phone-quick 和 window-820。按 819 → 820 → 821 → 820 → 819 双向，回到 1440 再核对页签、侧栏宽度、选中项与焦点。保留 Electron 最小宽 820，较窄在 Web 检查。四主题浅暗、系统跟随、字号放大、紧凑与触摸密度、减少动效、中文输入法、键盘和读屏、离线与撤权均待实测。
- 三组局部布局由对应模块控制。整合后在 390、820、821、1280 及内容宽度 560、720、768 两侧分别核对图谱逐级返回、SSH 终端与文件均可达、档案目录下钻及返回。U17 联验 M03 快捷操作与最后一张卡片、M04 分段和账号返回、M05 主题与位置。未对模块内部另设外壳断点。
- 浏览器触摸模拟未运行。移动设备原生软键盘、横竖旋转、安全区、回弹、双指缩放和系统返回均未运行，须与模拟结果分开记录。

## 未运行的验证

task09 规定 Lead 独占验证额度。除指定 Git 差异检查外，未跑单测、E2E、类型检查、lint、截图、安装、构建或打包。以下为 Lead 在资源门槛满足、同一候选版本的桌面和 Web 资源准备完毕后逐条串行执行的建议命令。

~~~powershell
pnpm exec vitest run apps/web/test/viewport.test.ts
pnpm exec vitest run apps/web/test/web-host.test.ts
pnpm exec vitest run packages/workbench/test/app-shell-motion.test.tsx -t '工作台抽屉退出|手机工作台和设置|工作台导航|选择目的地|侧栏拖动预览'
pnpm e2e tests/e2e/workflows/standalone-web.spec.ts -g '独立资源与桌面共用工作台'
pnpm e2e tests/e2e/workflows/h5-navigation.spec.ts -g 'U16 网页任务草稿|手机主从在|模块深链与中文路径|T2 会话失效|手机主从与终端控制条|HomeCLI 手机深链'
pnpm e2e tests/e2e/workflows/ux-shell-workbench.spec.ts -g 'UX04 Electron 窗口下限|UX04 公开 Web|U16 触屏底行加号'
pnpm e2e tests/e2e/workflows/t3-ui-04-shell.spec.ts -g 'T3 工作台及设置左抽屉|U16 四主题浅暗|T3 命令面板'
pnpm e2e tests/e2e/workflows/ui09-touch-targets.spec.ts -g 'UI09 (H5|Web|Electron).*粗指针'
pnpm e2e tests/e2e/workflows/web-host.spec.ts -g '两把 Key 与三个会话|F06 浏览器刷新|P40 保持工具授权'
pnpm e2e tests/e2e/workflows/u02-shell.spec.ts -g 'U02 Web 双向跨越'
pnpm e2e tests/e2e/workflows/u03-home.spec.ts -g 'U03 触屏跨断点|U03 快捷操作逐项展开'
pnpm e2e tests/e2e/agents/u01-commit-graph.spec.ts -g '提交图谱在 560px 分栏'
pnpm e2e tests/e2e/workflows/versioning-ux11.spec.ts -g '独立手机 Web 全宽读提交差异'
pnpm e2e tests/e2e/ssh/u10-remote.spec.ts -g 'U10 从已连接恢复终端'
pnpm e2e tests/e2e/knowledge/journey.spec.ts -g 'MO08 档案列表'
pnpm typecheck
~~~

## Lead 验收
Lead 已核实任务和源码交回，验证及余项跟踪见 [同名报告](../../../../dev/changes/2026-12-12-workbench-ui-ux/evidences/16-web.md)。
