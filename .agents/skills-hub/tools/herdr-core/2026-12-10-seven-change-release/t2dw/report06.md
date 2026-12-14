# UX08 / UI03 收件箱回执

任务 06，执行者 `t2dw`。指定检出 `seven-ux-perf`，分支 `batch/seven-inbox-ui`。接续 `89c91f8a` 的整合版，核对其中已包含 `e558bcb1` 的 Inbox 根级反馈接口与资料库切换归属。

| 提交 | 交付 |
| --- | --- |
| `815997269aed7fae90a0af6e95e25a5fb52ebf91` | 单独扩展计划弹窗的可控 `open` 和 `onClosed`，动作目录加载期间也能完整退场。保留中心入口默认打开、两栏、初始焦点、模板、草稿确认与进行中保护。 |
| `272488317ea47e7f7a1e93a47ebc43557e9e2fcd` | Inbox UX08 与 UI03 业务切片、定向用例及专用真实入口旅程。 |
| `2486065f1b1bc7e6cadd0753ae43e418800e5fa6` | 单独更新获准的旧 Inbox E2E 消费断言，保留原键盘、草稿、内容和转换核对。 |

| `e7e802ef3e196522177012f32604f243fb4e6bb3` | Electron 真实写入后，仅统一 Markdown 末尾的单个 LF，再逐字核对正文。原文未修改时仍校验原字节。Web 新增复选框到记录标题的 Tab。 |

## 改动

- 行内快速收集为主入口，使用共享提交按钮并保护 IME 与在途写入。完整编辑保留草稿，正文可独立保存，标题由现有服务取首行，系统标注手动捕获来源。筛选、收件详情和首页卡片统一来源显示，`homecli` 显示为「Agent 终端」。头部菜单承载整理提醒。
- 单条、勾选组归档在取得版本化回执后更新列表与计数，通过根 Workbench 唯一宿主提供五秒撤销。复用现有每条写入端点，分批限制并发，每次组合操作手动精准失效 `[vaultId, "inbox.list"]` 一次，包含首页子查询。引擎仍发送原业务变更事件。部分成功时只撤销成功项，恢复以归档回执版本为前提。写入较早到达的引擎事件不提前拆散收行动画。已整理项可直接撤销处理，现有目标保留。
- 三种转换使用同一富文本正文输入。任务按任务 ID 取标题，笔记按稳定笔记 ID 在目录读取中解析当前路径与标题，档案按服务回执路径读取真实名称。详情深链使用现有跨模块导航，无档案类型时可直达档案首页。已撤销或无法读取的关联不展示裸标识。
- 使用共享焦点和动效原语。补齐待处理折叠、宽屏详情淡入淡出、收行、筛选和选中组显隐、加载骨架、变动计数和完成对勾，收窄 Inbox CSS 作用域。窄屏返回优先还给原记录，记录离组时落相邻行或快速收集。转换与提醒弹窗受控退出，系统删除弹窗沿既有受控实现，撤销处理动作直接提交。

## 定向验证

- `plugins/inbox/test/inbox-actions.test.tsx` 21/21。包含正文首行、批量重复提交、早期读刷新、部分成功后只撤销成功项、精确失效、归档回执版本、三种深链、单步撤销处理、来源筛选与首页来源。
- `plugins/inbox/test/inbox-navigation.test.tsx` 14/14，含宽屏稳定行身份、分批挂载、窄屏返焦、读图区滚动与跨断点。
- `plugins/inbox/test/inbox-image-origin.test.tsx` 5/5，含收件记录与图片详情来回打开和焦点。
- `plugins/automations/test/motion-adoption.test.tsx` 9/10。创建表单选择器的 DOM 顺序断言失败，字段名称均存在。用 `89c91f8a` 原基线对同一用例运行 `-t '创建弹窗的动作、目标、排期与领域选择器由可见标签精确命名'`，复现完全相同的顺序差异。顺序断言归任务 07。
- 各单测逐文件通过 `/tmp/huhu-seven-run 12 pnpm exec vitest run <file>` 全机锁执行。工作树 `git diff --check` 通过。

## 已观察的真实运行

Lead 在构建 `114beeb3` 上实跑，F28 真实共享计划入口与 Inbox 整理提醒返焦两项通过。Electron 千条用例已观察到归档与撤销成功，以及任务和笔记的转换、真实链接打开。用例停在笔记文件末尾多一个 LF 的逐字断言，档案及用例末尾步骤仍待串行复跑。上述 LF 由 `e7e802ef` 修正，主检出后续补充 `56810d7b`。公开 Web 用例未包含在首轮筛选中。[Lead 原始运行日志](../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ux08-integrated.log)

Modern Web Guidance 用于待处理原生折叠、模态退场与列表返焦。

## 交 Lead 验收

[专用 E2E](../../../../../../tests/e2e/workflows/inbox-ux08.spec.ts) 使用 `pnpm e2e tests/e2e/workflows/inbox-ux08.spec.ts`，三个独立用例。

- 「UX08 Electron 千条定位、归档撤销和任务／笔记／档案直达」。核对实际存储、未挂载末条经筛选到达、精准来源、收行、各目标编辑与链接以及直接撤销处理。
- 「UX08 公开 Web 窄屏命中、键盘返焦与批量撤销」。公开 Web 会话在 320／390 CSS px 检查粗指针命中区，使用原生 Tab/Enter/Esc 路径，逐条校准批量范围和持久化。
- 「UX08 整理提醒从头部菜单打开，目录到达与草稿关闭均返焦」。核对目录在途关闭、计划初始焦点、草稿确认与返焦。

`2486065f` 调整的旧用例在 `compact-cost.spec.ts`、`compact-inbox.spec.ts`、`visual-stage1.spec.ts`、`workbench-baseline.spec.ts`、`workbench-pages.spec.ts` 和 `t3-ui-06-modules.spec.ts`。worker 未运行 E2E、打包、构建、全仓检查、视觉取证、真实系统读屏或 UX12 性能 trace。真实 Electron 与浏览器结果由 Lead 按全机锁串行核对。

## 上一票与实验

[report05.md](report05.md) 已按任务 06 补齐并送交 Lead。原实验 `004528d95f60edc91cad37a58b186fe43387f768` 原地保留，生产列表沿原生行。Lead 报告实测实验整合 `1329d504` 三密度、Chromium AX、Tab、批选通过，打开与关闭明确呈现 120/120 与 118/120，P95 77.264–85.683 与 53.099–62.007 ms。慢帧仍为 50%，开详情仍出现非 GC 长任务，UX12 慢帧门槛未通过。Lead 已返回生产分支。


## 后续真实验收

- `e17bad9a1bf25a1205f791c662b9697f43ef5ab5` 把归档和转换动作固定在当前收件记录的详情，动作布局先于异步 Markdown 正文。千条验收同时核对实际归档请求的目标与预期版本、服务接收回执和精确状态读。无分页假设。补丁后的 `inbox-actions.test.tsx` 21/21。
- Lead 实跑该候选的 Linux Electron 千条用例 1/1，约 50 秒。可见记录准确归档、撤销，并分别直接打开真实任务、笔记、档案。整理提醒关闭与回焦已单独通过。[实跑日志](../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ux08-e17bad9a.log)
- 保留首轮终止 LF 与后续档案按钮定位失败的现存原件。Playwright 两份早期 trace 只有测试步骤，未记录当时的浏览器网络和 DOM 点击。最新归档步骤已加实际目标与回执关联。[原件副本](../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/worker-originals/seven-ux-perf/temp/dev/ux08-task06/failure-originals)
