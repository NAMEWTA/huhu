# A15 · 主题与字阶基础切片

## 2026-12-29 · 首帧前按 End 与外围面板滚动

`1a5d3b158` 全量失败后，在 `7134d30a7` 的测试差异上先控制首帧。`u483-tree-red` 的正常绘制组成功，首帧前组已在开放影子根中聚焦末行，但 `scrollIntoView` 记录为空。旧实现等到下一帧才监听 `focusin`。`f9ec6cd9c` 从已连接的 Pierre 宿主取得影子根，在布局阶段监听并同步行属性，卸载同时移除观察与监听。仍只处理可见的键盘焦点，排除停放行。保留 Enter 预览、受控选择及目录分页。公开操作不变。

- Windows 独立桌面，提交前对应差异。`node node_modules/vitest/vitest.mjs run packages/ui/test/file-tree.test.tsx --maxWorkers=1`，`u484-tree` 9/9。补上异步返回期间移走焦点的反例后，`u487-tree` 10/10，实际提交 `c9c7952d4`。`u486-ui` 的 ui 类型检查通过。
- `pnpm e2e tests/e2e/workflows/a15-theme-controls.spec.ts --workers=1 --forbid-only`，组件夹具使用无头 Chromium。`w485-theme` 1/1，但 Vite 扫入工作台入口，伴随无关别名报错和重载。限定到真实夹具 HTML 后 `w486-theme` 1/1，未再报扫描失败。翻页后共 41 行，将外层限高到 90 px。End 到末行、Home 回首行均核对真实焦点与至少 90% 的交叉比例，另检查外层滚动距离。不是桌面应用的证据。
- `f9ec6cd9c` 干净分离检出，桌面与独立 Web 构建、`pnpm check:ok-css` 通过。Windows 独立桌面，Playwright 1 worker，`w487-shell` 运行 `tests/e2e/shell.spec.ts -g 同步：配置本地远端`，移除测试代滚动，仍能在 End 后直接看见和选中共享文件，预览、远端冲突、解决后推送及回读均通过。`w487-graph` 运行 `tests/e2e/workflows/a15-theme-controls.spec.ts` 与 `tests/e2e/workflows/versioning-graph-integration.spec.ts`，验证上述夹具与窄屏图谱。均无跳过或重试。

| 批次 | 通过 | 失败 | 超时 | JSON 的 SHA-256 |
| --- | ---: | ---: | ---: | --- |
| w487-shell | 1 | 0 | 0 | `f29668f531d18a20ba66aeef37312e7cc021d2665f04ffd6511b270c9b26fc12` |
| w487-graph | 2 | 0 | 0 | `e11783bf7a5cbe25cb8ce146a55223ed3b12a79d605754d4966697d2154cb0f6` |

## 2026-12-26 Windows 定向复验 · d84f7b3a44f833b7e6be5757fed1ef92dd63831c

Windows 独立桌面 tests/e2e/knowledge/theme-ok-tokens.spec.ts 两项通过，F08 覆盖四主题各明暗两态，每态属性、批注与树菜单三屏，残余颜色均为零。显式注入两条错误透明度的反例仍被审计捕获。OP-D05 核对编辑区域与浮层。bc6478f6a 的首次颜色失败保留。逐态颜色和计数。另查出 Apple 浮动导航、命令面板和 Web 标题栏失焦时玻璃未全部回退，2c275a710 在独立分支修复，三处真实失焦及恢复仍需验证。

2026-12-24 Dot Linux，独立切片，未验收、未合入。原 W2 宿主缺口仍开，A15 原 plan 的直接 A03 底座依赖及改动边界允许先作纯主题部分，不将后续 W3 视为通过。

采用用户已确认 A 原型 `32a9bf4d`（默认七级 11/12/13/14/16/20/24 优先于旧设计表13.5/15/18；硬 px 和 rem 下限、较大 OS root字号、独立编辑器/终端保留）。旧 page-title/section 按真实角色原子替换无兼容别名，Tasks/Automations实际h1保留20。P7 主操作/前景配对不弱化，普通/Markdown --link 与 OK 主操作语义分离，未改vendor。3个真实无消费变量一次删除、4个有效消费保留。Modern Web Guidance 1.0.5 实际 search/retrieve 支持暗色、对比、文本缩放及材质/焦点/forced-colors回退。独立审查拒绝首稿 disabled cascade、opacity、Apple forced colors 特异性、普通链接/OK 主色耦合、硬下限、任务h1错映和旧半径断言；全部修正并补原正式浏览器 computed fixture（真实按钮/目录分页/分类栏）及既有双宿E2E，不用字符串冒充界面。原项目生成器在单槽独占隔离目录真实执行 exit0（约0.79s），CSS sha256 `7365722acf31191b6971fcbe74e29eece5ccc1a9abceee62a229f7210d4ab676`，不是手写产物。

**真实证据**：tests-only `18618322d` 全 theme.test 14失败、57通过；实现 `a862ef619` 同正式文件71/71，appearance-density.test 12/12，@huhu/ui typecheck exit0。均原时限、单 worker，未计任何界面假模拟为真机验收。

**尚未验收**：Chromium官方403、系统binary缺失，八态双宿真实界面、强制色/disabled/link实际 computed、OK 真实渲染与CSS构建门禁仍需同候选和合格宿主；Mono跨模块、A14分块与资产需求、A17 环形计时器大字/布局配套仍需分波原验收；后续 rowAppearance/disabled 组合也须维持明确状态优先（当前已知相关消费者无 disabled）。不勾 A15 整票、不正式合入。总编排两次主线推送、复盘、清理及不发行约束不变。

## 2026-12-26 · Windows 补充实测

b5af551d7 构建后，tests/e2e/workflows/t3-ui-02-appearance.spec.ts 的 A15 切页首败仍保留。原 Chromium 调试接口不可用，改用 Playwright 自行启动的完整 Chromium 测试原生标签切换。bf55d3a90 只改测试，在独立 Windows 桌面重跑，桌面双窗与 Web 两标签完成聚焦、失焦和回焦等46 份实测。此结果限定到本轮状态，不覆盖其他操作系统或最终候选。

## 2026-12-27 · Windows 进程恢复、来源和界面复验

`0690ece67` 字体及禁用视觉 3/3。覆盖三字号、无代码登录、SSH 回环等宽字形、共享按钮和链接。主题与动效按文件列出。

## 2026-12-27 · 09:45 凭据迁移、派遣与界面验收

生成与测试在 c516846b8 复现 themes.generated.css 原字节，四主题八态、对比度等 79/79。250 份 CSS含 21 份外壳文件，固定像素字号清零。原七变量中 press-transform、focus-ring、label-transform 已删除，chrome-backdrop、chrome-glass、launch-backdrop、label-tracking 分别有 3、3、2、1 处引用。真实界面桌面与 Web 代码、TXT/JSON、无字体请求登录和 SSH 回环，JetBrains Mono 三字号 12/14/18 通过。该组另有 A16 首败。桌面与 Web 构建和样式检查通过。
