# A15 · 主题与字阶基础切片

2026-12-24 Dot Linux，独立切片，未验收、未合入。原 W2 宿主缺口仍开，A15 原 plan 的直接 A03 底座依赖及改动边界允许先作纯主题部分，不将后续 W3 视为通过。

采用用户已确认 A 原型 `32a9bf4d`（默认七级 11/12/13/14/16/20/24 优先于旧设计表13.5/15/18；硬 px 和 rem 下限、较大 OS root字号、独立编辑器/终端保留）。旧 page-title/section 按真实角色原子替换无兼容别名，Tasks/Automations实际h1保留20。P7 主操作/前景配对不弱化，普通/Markdown --link 与 OK 主操作语义分离，未改vendor。3个真实无消费变量一次删除、4个有效消费保留。Modern Web Guidance 1.0.5 实际 search/retrieve 支持暗色、对比、文本缩放及材质/焦点/forced-colors回退。独立审查拒绝首稿 disabled cascade、opacity、Apple forced colors 特异性、普通链接/OK 主色耦合、硬下限、任务h1错映和旧半径断言；全部修正并补原正式浏览器 computed fixture（真实按钮/目录分页/分类栏）及既有双宿E2E，不用字符串冒充界面。原项目生成器在单槽独占隔离目录真实执行 exit0（约0.79s），CSS sha256 `7365722acf31191b6971fcbe74e29eece5ccc1a9abceee62a229f7210d4ab676`，不是手写产物。

**真实证据**：tests-only `18618322d` 全 theme.test 14失败、57通过；实现 `a862ef619` 同正式文件71/71，appearance-density.test 12/12，@huhu/ui typecheck exit0。均原时限、单 worker，未计任何界面假模拟为真机验收。

**尚未验收**：Chromium官方403、系统binary缺失，八态双宿真实界面、强制色/disabled/link实际 computed、OK 真实渲染与CSS构建门禁仍需同候选和合格宿主；Mono跨模块、A14分块与资产需求、A17 环形计时器大字/布局配套仍需分波原验收；后续 rowAppearance/disabled 组合也须维持明确状态优先（当前已知相关消费者无 disabled）。不勾 A15 整票、不正式合入。总编排两次主线推送、复盘、清理及不发行约束不变。
