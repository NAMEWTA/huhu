# A15 · 主题与字阶基础切片

## 2026-12-26 Windows 定向复验 · d84f7b3a44f833b7e6be5757fed1ef92dd63831c

Windows 独立桌面 tests/e2e/knowledge/theme-ok-tokens.spec.ts 两项通过，F08 覆盖四主题各明暗两态，每态属性、批注与树菜单三屏，残余颜色均为零。显式注入两条错误透明度的反例仍被审计捕获。OP-D05 核对编辑区域与浮层。bc6478f6a 的首次颜色失败保留。[逐态颜色和计数](../../2026-12-22-workbench-delivery-program/source/windows-a15-a16-d84f7b3a4.json)。另查出 Apple 浮动导航、命令面板和 Web 标题栏失焦时玻璃未全部回退，2c275a710 在独立分支修复，三处真实失焦及恢复仍需验证。

2026-12-24 Dot Linux，独立切片，未验收、未合入。原 W2 宿主缺口仍开，A15 原 plan 的直接 A03 底座依赖及改动边界允许先作纯主题部分，不将后续 W3 视为通过。

采用用户已确认 A 原型 `32a9bf4d`（默认七级 11/12/13/14/16/20/24 优先于旧设计表13.5/15/18；硬 px 和 rem 下限、较大 OS root字号、独立编辑器/终端保留）。旧 page-title/section 按真实角色原子替换无兼容别名，Tasks/Automations实际h1保留20。P7 主操作/前景配对不弱化，普通/Markdown --link 与 OK 主操作语义分离，未改vendor。3个真实无消费变量一次删除、4个有效消费保留。Modern Web Guidance 1.0.5 实际 search/retrieve 支持暗色、对比、文本缩放及材质/焦点/forced-colors回退。独立审查拒绝首稿 disabled cascade、opacity、Apple forced colors 特异性、普通链接/OK 主色耦合、硬下限、任务h1错映和旧半径断言；全部修正并补原正式浏览器 computed fixture（真实按钮/目录分页/分类栏）及既有双宿E2E，不用字符串冒充界面。原项目生成器在单槽独占隔离目录真实执行 exit0（约0.79s），CSS sha256 `7365722acf31191b6971fcbe74e29eece5ccc1a9abceee62a229f7210d4ab676`，不是手写产物。

**真实证据**：tests-only `18618322d` 全 theme.test 14失败、57通过；实现 `a862ef619` 同正式文件71/71，appearance-density.test 12/12，@huhu/ui typecheck exit0。均原时限、单 worker，未计任何界面假模拟为真机验收。

**尚未验收**：Chromium官方403、系统binary缺失，八态双宿真实界面、强制色/disabled/link实际 computed、OK 真实渲染与CSS构建门禁仍需同候选和合格宿主；Mono跨模块、A14分块与资产需求、A17 环形计时器大字/布局配套仍需分波原验收；后续 rowAppearance/disabled 组合也须维持明确状态优先（当前已知相关消费者无 disabled）。不勾 A15 整票、不正式合入。总编排两次主线推送、复盘、清理及不发行约束不变。

## 2026-12-26 · Windows 补充实测

b5af551d7 构建后，tests/e2e/workflows/t3-ui-02-appearance.spec.ts 的 A15 切页首败仍保留。[原 Chromium 调试接口不可用](../../2026-12-22-workbench-delivery-program/source/windows-journeys-b5af551d7.json)，改用 Playwright 自行启动的完整 Chromium 测试原生标签切换。bf55d3a90 只改测试，在独立 Windows 桌面重跑，桌面双窗与 Web 两标签完成聚焦、失焦和回焦等[46 份实测](../../2026-12-22-workbench-delivery-program/source/windows-a15-bf55d3a90.json)。此结果限定到本轮状态，不覆盖其他操作系统或最终候选。

## 2026-12-27 · Windows 进程恢复、来源和界面复验

`0690ece67` [字体及禁用视觉](../../2026-12-22-workbench-delivery-program/source/windows-journeys-0690ece67.json) 3/3。覆盖三字号、无代码登录、SSH 回环等宽字形、共享按钮和链接。[主题与动效](../../2026-12-22-workbench-delivery-program/source/windows-wave3-0690ece67.json)按文件列出。

## 2026-12-27 · 09:45 凭据迁移、派遣与界面验收

[生成与测试](../../2026-12-22-workbench-delivery-program/source/windows-a12-a16-c516846b8.json)在 c516846b8 复现 themes.generated.css 原字节，四主题八态、对比度等 79/79。[250 份 CSS](../../2026-12-22-workbench-delivery-program/source/windows-theme-audit-c516846b8.json)含 21 份外壳文件，固定像素字号清零。原七变量中 press-transform、focus-ring、label-transform 已删除，chrome-backdrop、chrome-glass、launch-backdrop、label-tracking 分别有 3、3、2、1 处引用。[真实界面](../../2026-12-22-workbench-delivery-program/source/windows-journeys-c516846b8.json)桌面与 Web 代码、TXT/JSON、无字体请求登录和 SSH 回环，JetBrains Mono 三字号 12/14/18 通过。该组另有 A16 首败。[桌面与 Web 构建](../../2026-12-22-workbench-delivery-program/source/windows-build-c516846b8.json)和样式检查通过。
