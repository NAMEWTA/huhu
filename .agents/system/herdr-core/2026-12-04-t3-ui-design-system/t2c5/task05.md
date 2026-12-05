# task05.md 集成修正第五轮：剩余 2 例

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system；terminal_address — t2c5；Lead 为 `t2br`
- 当前任务 — task05.md；任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c5/task05.md；回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c5/report05.md
- 工作目录 — /home/wta/projects/huhu/.agents/dev/worktree/wave-t3-settings（`t3/frame` @ `c7182eee`）
- 回告 — 回执发布后终端最后输出一行 `DONE t2c5 task05` 并等待

## Lead 复跑结果（`frame-all2`）

T3 14 例 12 过 2 败；回归 24 过 3 跳过。

1. t3-ui-05「homecli 对齐…」第 64 行 — 你改为点击抽屉右缘与视口右缘之间的遮罩（`(right+width)/2, y+height/2`）后，抽屉仍 `open`（`closedby="any"`）。这已不是标题栏拖动区问题。请核对 `SlideDrawer` 的 `<dialog>` 盒是否铺满视口（点击落在 dialog 自身盒内而非 ::backdrop 时，原生 light dismiss 不触发），以及你提到的「兼容浏览器的遮罩指针处理」在该结构下是否生效；对照 04 的 `slide-drawer.test.tsx` 与 t3-ui-04-shell 中已通过的遮罩关闭用例（工作台抽屉能关，homecli 抽屉不能关，差异在哪）。按 D3/A05 遮罩点击应关闭并归焦。
2. t3-ui-06「Tasks、Inbox、Mail…」第 93 行 — 点击「引用回复」后找不到 `form[name=写信]` 的「主题」字段（元素不存在）。判定 06 对 MailModule 的改动、窄屏下写信面板的结构/名称，还是测试。

证据：`/home/wta/projects/huhu/temp/dev/2026-12-04-t3-ui-design-system/frame-all2-t3.log`，结果 `/home/wta/projects/huhu/temp/dev/2026-12-04-t3-ui-design-system/frame-all2-t3-results/`（含 trace.zip）。

## 要求、读写范围、提交、验证约束、回执格式

同 task01（根因优先；不放宽断言掩盖产品缺陷；中文 conventional 提交，末行 `Refs: Issue #22 集成修正`；不跑 E2E/构建；单测加锁逐个；回执 .tmp 后 ln 发布，身份字段为 task05/report05）。
