# 派发回执

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system`
- terminal_address — `t2c6`，本机默认 Core，Lead 为 `t2br`
- task — `task05.md`
- 任务文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c6/task05.md`
- 回执文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c6/report05.md`
- 执行结果 — done，六例测试修正已提交，另两例记录各自缺失的运行前置，等待 Lead 复跑。

## 成果与运行指针

提交 `d6988ceb` 位于 `t3/frame`，由五份 E2E spec 与共用的工作台抽屉导航测试辅助函数组成。基线 `23e6baf1` 的 Shell 在窄窗口仍渲染功能图标栏。票 04（`7b987308`）按 D3 在外壳低于 820 CSS px 时改用工作台模态抽屉。前轮候选 `1cf89f5d` 上本批涉及八例均通过。 [本轮全量日志](../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/final/e2e.log) · [前轮候选日志](../../../../../../temp/skills-hub/dev/2026-12-03-homecli-persistent-spaces/runs/s3/cand/e2e.log) · [D3 与 A08 规格](../../../../dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/spec.md)

| 序号与用例 | 类别、证据与修正 | 提交 |
| --- | --- | --- |
| #848 · `tasks-layout.spec.ts` · 分类轨道与关系图共用依赖 | **既有测试的原生窗口环境依赖。** 原用例通过图节点、依赖编辑和已完成项断言后，请求 620px，实际 Electron 内容宽连续读回 640px，在验证图视图之前失败。基线至候选的窗口尺寸入口和测试配置一致。本用例要覆盖渲染器的窄窗竖排图，改用仓库已有的 viewport 固定在 620px。精确宽度、窄层级、图方向和节点几何仍需全部通过。 [全量失败详情](../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/final/e2e.log#L2435) | `d6988ceb` |
| #855 · `tasks-motion-combo.spec.ts` · 阶段一组合：Tasks 窄屏转场、筛选、跨夹删除收行与 Inbox 即时入列 | **D3 契约更新。** 640px 设置后，trace 停在功能图标栏的「任务」定位。窄窗通过工作台抽屉进入任务和收件箱，仍验证 200ms 转场、焦点、列表滚动、模态位置、删除副作用和转换身份。 [全量失败详情](../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/final/e2e.log#L2464) | `d6988ceb` |
| #1030 · `workbench-pages.spec.ts` · UX05：窄窗口可填写长中文、多个标签与 Agent 日期字段，保存后可重新打开 | **D3 契约更新。** trace 在缩到 460px 后找到旧图标栏按钮，开始点击时节点随响应式重排卸载。改用工作台抽屉，保留原生窗口设置、表单可达性、日期键盘、任务落盘及再编辑断言。 [全量失败详情](../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/final/e2e.log#L2491) | `d6988ceb` |
| #1033 · `workbench-pages.spec.ts` · UX07：邮件设置按需打开，三栏到窄窗继续阅读、回复草稿与逐收件人结果 | **D3 契约更新。** 480px 的首次「邮件」图标栏定位超时。首次进入和窄窗重载后均从抽屉打开邮件，保留 1500px 的直接图标栏入口和原有三栏、收件人及草稿断言。 [全量失败详情](../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/final/e2e.log#L2522) | `d6988ceb` |
| #1105 · `mcp-aggregation.spec.ts` · UX14 工具授权区分可用操作，撤销后同一 MCP 会话拒绝缓存工具名 | **D3 契约更新。** 800px 的 Web 失败快照是已加入的工作台首页，包含「工作台导航」且无功能图标栏。源码在该视口直接点旧「能力网关」按钮，等待至测试 60s 超时。改为从工作台抽屉进入。授权与撤销后的同会话结果断言保持原样。本用例关闭 trace，定位依据为快照和源码。 [全量失败详情](../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/final/e2e.log#L2370) | `d6988ceb` |
| #1035 · `motion-perf.spec.ts` · mo11 交互动效首反馈 P95、慢帧占比与长任务预算 | **D3 导致预热入口超时，尚无预算测量结果。** 全量堆栈为 small/Electron 的 `sampleHost` 预热，`shared-image-roundtrip` 已请求 640px 后仍找图标栏的「知识库」。附件只有 `small/electron`，`journeys` 长度为 0，因而没有 P95、慢帧占比和长任务计数，无法判定预算是否满足。三处 640px setup 统一走抽屉，1100/1000px 仍走功能栏。采样过程、20 次重复、60Hz、P95 ≤100ms、>33.4ms 帧占比 <5% 和 >50ms 动效长任务 0 全部保留。 [失败堆栈](../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/final/e2e.log#L1651) · [原指标附件](../../../../../../temp/skills-hub/worktree/wave-t3-settings/temp/dev/stage1-motion-perf/metrics.json) | `d6988ceb` |

## 启动环境核对

- #831 · `task-journey.spec.ts` 的「T7.2 AU13 Linux 定时与手动运行共享 Tasks 派遣」在 `task-codex.ts:46` 启动 Electron 前报缺少 `HUHU_CODEX_DISPATCH_BIN`，与 task03 的 #674、#731 同因。固定 Codex 路径、校验及宿主 HC 变量见 [report03.md](report03.md) 和 [全量失败详情](../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/final/e2e.log#L2407)。
- #1100 · `automation-linux-environment.spec.ts` 的「Linux 桌面批准 sh，CLI 和 MCP 配置及运行沿用原请求」在 `linuxProtectedPtyEnvironment()` 启动前因默认的集成检出 `native/agent-pty/bin/huhu-agent-pty` 不存在而报 ENOENT，需提供可执行的 Linux 原生 PTY helper。主检出的 `/home/wta/projects/huhu/native/agent-pty/bin/huhu-agent-pty` 已核对为可执行 x86-64 ELF，复跑可由 Lead 核对产物同源后显式传入。 [失败堆栈](../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/final/e2e.log#L2119) · [前轮运行配置](../../../../../../temp/skills-hub/dev/2026-12-03-homecli-persistent-spaces/runs/s3/run.sh#L26)

## 已运行与未运行的验证

- 六个改动文件的 `oxfmt --check`、`oxlint -c oxlint.json` 及 `git diff --check d6988ceb^ d6988ceb` 通过。按 Modern Web Guidance 核对共用模态抽屉触发器和关闭后的焦点交接。
- 原全量结束，共 628 通过、459 跳过、49 失败。验收进程退出时共享锁已释放。本次没有需定向单测的产品改动，未运行单测、E2E、构建、打包、全仓检查或截图验证。
- Lead 逐一复跑表中六例，按「分类轨道与关系图」「阶段一组合：Tasks」「UX05」「UX07」「UX14」「mo11 交互动效」筛选。mo11 使用同机固定输入和 60Hz，保存完整指标附件和逐场景 trace。另用上节的已确认环境复跑 #831、#1100。

## 阻碍与接续

- 交接时后续 Playwright 运行已重建 `test-results`，原失败轨迹和快照不再可读。回执链接指向保留的全量日志及 mo11 自己写出的同一份指标文件。
- `mcp-aggregation.spec.ts` 的 #1105 与辅助函数已提交，已将提交号 `d6988ceb` 回告 `t2c5`，其 #1106 和 #1114 可继续独立修改。

## Lead 验收

- 2026-12-05 Lead 收到；待复跑。manifest 记 `done`。
